const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Загружаем .env, если файл существует (встроено в Node.js >= 20.12)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
}

const {
    initDb,
    createUser,
    findUserByUsername,
    createSession,
    findSessionUser,
    deleteSession,
    getAllTransactions,
    createTransaction,
    deleteTransactionById
} = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const SESSION_COOKIE = 'sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css':  'text/css; charset=utf-8',
    '.js':   'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg':  'image/svg+xml',
    '.png':  'image/png',
    '.ico':  'image/x-icon'
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        ...extraHeaders
    });
    res.end(body);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', chunk => {
            raw += chunk;
            if (raw.length > 1024 * 64) {
                reject(new Error('Слишком большой размер запроса'));
                req.destroy();
            }
        });
        req.on('end', () => {
            if (!raw) return resolve({});
            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new Error('Некорректный JSON'));
            }
        });
        req.on('error', reject);
    });
}

function parseCookies(req) {
    const header = req.headers.cookie || '';
    const cookies = {};
    header.split(';').forEach(part => {
        const idx = part.indexOf('=');
        if (idx > 0) {
            const key = part.slice(0, idx).trim();
            const val = decodeURIComponent(part.slice(idx + 1).trim());
            cookies[key] = val;
        }
    });
    return cookies;
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    const [salt, key] = String(storedHash).split(':');
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(key, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
}

function buildSessionCookie(token, maxAgeSec) {
    return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

async function getAuthenticatedUser(req) {
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;
    return findSessionUser(token);
}

function validateTransactionInput(body) {
    const type = body.type;
    const amount = Number(body.amount);
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 100) : '';
    const date = typeof body.date === 'string' ? body.date.trim() : '';

    if (type !== 'income' && type !== 'expense') {
        return { error: 'Некорректный тип операции (income или expense).' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        return { error: 'Сумма должна быть числом больше нуля.' };
    }
    if (!category) {
        return { error: 'Категория обязательна.' };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return { error: 'Дата должна быть в формате YYYY-MM-DD.' };
    }

    return {
        data: {
            id: crypto.randomUUID(),
            type,
            amount: Math.round(amount * 100) / 100,
            category,
            description,
            date
        }
    };
}

function serveStaticFile(res, pathname) {
    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safePath = path.resolve(ROOT_DIR, relPath);

    if (!safePath.startsWith(ROOT_DIR + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
    }

    fs.readFile(safePath, (err, content) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        const ext = path.extname(safePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
        });
        res.end(content);
    });
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
        if (pathname === '/api/health' && req.method === 'GET') {
            return sendJson(res, 200, {
                status: 'ok',
                db: process.env.TURSO_DATABASE_URL ? 'turso' : 'local-sqlite'
            });
        }

        // ==================== АВТОРИЗАЦИЯ ====================

        if (pathname === '/api/auth/register' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const username = typeof body.username === 'string' ? body.username.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';

            if (username.length < 3 || username.length > 32) {
                return sendJson(res, 400, { error: 'Имя пользователя должно быть от 3 до 32 символов.' });
            }
            if (password.length < 4) {
                return sendJson(res, 400, { error: 'Пароль должен содержать минимум 4 символа.' });
            }

            const existing = await findUserByUsername(username);
            if (existing) {
                return sendJson(res, 409, { error: 'Пользователь с таким именем уже существует.' });
            }

            const user = await createUser({
                id: crypto.randomUUID(),
                username,
                passwordHash: hashPassword(password)
            });

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
            await createSession({ token, userId: user.id, expiresAt });

            return sendJson(
                res,
                201,
                { user },
                { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
            );
        }

        if (pathname === '/api/auth/login' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const username = typeof body.username === 'string' ? body.username.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';

            if (!username || !password) {
                return sendJson(res, 400, { error: 'Введите имя пользователя и пароль.' });
            }

            const user = await findUserByUsername(username);
            if (!user || !verifyPassword(password, user.passwordHash)) {
                return sendJson(res, 401, { error: 'Неверное имя пользователя или пароль.' });
            }

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
            await createSession({ token, userId: user.id, expiresAt });

            return sendJson(
                res,
                200,
                { user: { id: user.id, username: user.username } },
                { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
            );
        }

        if (pathname === '/api/auth/logout' && req.method === 'POST') {
            const cookies = parseCookies(req);
            if (cookies[SESSION_COOKIE]) {
                await deleteSession(cookies[SESSION_COOKIE]);
            }
            return sendJson(
                res,
                200,
                { ok: true },
                { 'Set-Cookie': buildSessionCookie('', 0) }
            );
        }

        if (pathname === '/api/auth/me' && req.method === 'GET') {
            const user = await getAuthenticatedUser(req);
            if (!user) {
                return sendJson(res, 401, { error: 'Не авторизован' });
            }
            return sendJson(res, 200, { user });
        }

        // ==================== ТРАНЗАКЦИИ ПОЛЬЗОВАТЕЛЯ ====================

        if (pathname === '/api/transactions' && req.method === 'GET') {
            const user = await getAuthenticatedUser(req);
            if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
            const items = await getAllTransactions(user.id);
            return sendJson(res, 200, items);
        }

        if (pathname === '/api/transactions' && req.method === 'POST') {
            const user = await getAuthenticatedUser(req);
            if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
            const body = await readJsonBody(req);
            const { data, error } = validateTransactionInput(body);
            if (error) {
                return sendJson(res, 400, { error });
            }
            const created = await createTransaction({ ...data, userId: user.id });
            return sendJson(res, 201, created);
        }

        if (pathname.startsWith('/api/transactions/') && req.method === 'DELETE') {
            const user = await getAuthenticatedUser(req);
            if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
            const id = decodeURIComponent(pathname.slice('/api/transactions/'.length));
            if (!id) {
                return sendJson(res, 400, { error: 'ID операции не указан.' });
            }
            const deleted = await deleteTransactionById(id, user.id);
            if (!deleted) {
                return sendJson(res, 404, { error: 'Операция не найдена.' });
            }
            return sendJson(res, 200, { ok: true, id });
        }

        if (pathname.startsWith('/api/')) {
            return sendJson(res, 404, { error: 'Маршрут не найден.' });
        }

        if (req.method === 'GET') {
            return serveStaticFile(res, pathname);
        }

        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
    } catch (err) {
        console.error('Ошибка сервера:', err);
        sendJson(res, 500, { error: err.message || 'Внутренняя ошибка сервера' });
    }
});

initDb()
    .then(() => {
        server.listen(PORT, () => {
            const mode = process.env.TURSO_DATABASE_URL ? 'Turso' : 'local SQLite (budget.db)';
            console.log(`FinTracker server running at http://localhost:${PORT} [${mode}]`);
        });
    })
    .catch((err) => {
        console.error('Не удалось инициализировать базу данных:', err);
        process.exit(1);
    });
