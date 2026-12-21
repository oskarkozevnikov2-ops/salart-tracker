const crypto = require('node:crypto');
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
} = require('../../db');

const SESSION_COOKIE = 'sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let dbReadyPromise = null;
function ensureDb() {
    if (!dbReadyPromise) {
        dbReadyPromise = initDb();
    }
    return dbReadyPromise;
}

function jsonResponse(statusCode, payload, extraHeaders = {}) {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders
        },
        body: JSON.stringify(payload)
    };
}

function parseCookies(headers) {
    const header = headers.cookie || headers.Cookie || '';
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
    return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=${maxAgeSec}`;
}

async function getAuthenticatedUser(headers) {
    const cookies = parseCookies(headers);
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

function normalizeApiPath(rawPath) {
    let p = rawPath || '/';
    if (p.startsWith('/.netlify/functions/api')) {
        p = p.slice('/.netlify/functions/api'.length) || '/';
    } else if (p.startsWith('/api')) {
        p = p.slice('/api'.length) || '/';
    }
    return p.startsWith('/') ? p : '/' + p;
}

exports.handler = async (event) => {
    try {
        await ensureDb();

        const method = event.httpMethod;
        const route = normalizeApiPath(event.path);
        const body = event.body ? JSON.parse(event.body) : {};

        if (route === '/health' && method === 'GET') {
            return jsonResponse(200, {
                status: 'ok',
                db: process.env.TURSO_DATABASE_URL ? 'turso' : 'local-sqlite'
            });
        }

        if (route === '/auth/register' && method === 'POST') {
            const username = typeof body.username === 'string' ? body.username.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';

            if (username.length < 3 || username.length > 32) {
                return jsonResponse(400, { error: 'Имя пользователя должно быть от 3 до 32 символов.' });
            }
            if (password.length < 4) {
                return jsonResponse(400, { error: 'Пароль должен содержать минимум 4 символа.' });
            }

            const existing = await findUserByUsername(username);
            if (existing) {
                return jsonResponse(409, { error: 'Пользователь с таким именем уже существует.' });
            }

            const user = await createUser({
                id: crypto.randomUUID(),
                username,
                passwordHash: hashPassword(password)
            });

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
            await createSession({ token, userId: user.id, expiresAt });

            return jsonResponse(
                201,
                { user },
                { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
            );
        }

        if (route === '/auth/login' && method === 'POST') {
            const username = typeof body.username === 'string' ? body.username.trim() : '';
            const password = typeof body.password === 'string' ? body.password : '';

            if (!username || !password) {
                return jsonResponse(400, { error: 'Введите имя пользователя и пароль.' });
            }

            const user = await findUserByUsername(username);
            if (!user || !verifyPassword(password, user.passwordHash)) {
                return jsonResponse(401, { error: 'Неверное имя пользователя или пароль.' });
            }

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
            await createSession({ token, userId: user.id, expiresAt });

            return jsonResponse(
                200,
                { user: { id: user.id, username: user.username } },
                { 'Set-Cookie': buildSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) }
            );
        }

        if (route === '/auth/logout' && method === 'POST') {
            const cookies = parseCookies(event.headers || {});
            if (cookies[SESSION_COOKIE]) {
                await deleteSession(cookies[SESSION_COOKIE]);
            }
            return jsonResponse(
                200,
                { ok: true },
                { 'Set-Cookie': buildSessionCookie('', 0) }
            );
        }

        if (route === '/auth/me' && method === 'GET') {
            const user = await getAuthenticatedUser(event.headers || {});
            if (!user) {
                return jsonResponse(401, { error: 'Не авторизован' });
            }
            return jsonResponse(200, { user });
        }

        if (route === '/transactions' && method === 'GET') {
            const user = await getAuthenticatedUser(event.headers || {});
            if (!user) return jsonResponse(401, { error: 'Требуется авторизация.' });
            const items = await getAllTransactions(user.id);
            return jsonResponse(200, items);
        }

        if (route === '/transactions' && method === 'POST') {
            const user = await getAuthenticatedUser(event.headers || {});
            if (!user) return jsonResponse(401, { error: 'Требуется авторизация.' });
            const { data, error } = validateTransactionInput(body);
            if (error) {
                return jsonResponse(400, { error });
            }
            const created = await createTransaction({ ...data, userId: user.id });
            return jsonResponse(201, created);
        }

        if (route.startsWith('/transactions/') && method === 'DELETE') {
            const user = await getAuthenticatedUser(event.headers || {});
            if (!user) return jsonResponse(401, { error: 'Требуется авторизация.' });
            const id = decodeURIComponent(route.slice('/transactions/'.length));
            if (!id) {
                return jsonResponse(400, { error: 'ID операции не указан.' });
            }
            const deleted = await deleteTransactionById(id, user.id);
            if (!deleted) {
                return jsonResponse(404, { error: 'Операция не найдена.' });
            }
            return jsonResponse(200, { ok: true, id });
        }

        return jsonResponse(404, { error: 'Маршрут не найден.' });
    } catch (err) {
        console.error('Netlify function error:', err);
        return jsonResponse(500, { error: err.message || 'Внутренняя ошибка сервера' });
    }
};
