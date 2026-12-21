const path = require('node:path');

const LOCAL_DB_URL = 'file:' + path.join(__dirname, 'budget.db').replace(/\\/g, '/');
const dbUrl = process.env.TURSO_DATABASE_URL || LOCAL_DB_URL;

// Для удалённого Turso используем pure-JS HTTP-клиент (без нативных бинарников под Linux/Windows)
const { createClient } = dbUrl.startsWith('file:')
    ? require('@libsql/client')
    : require('@libsql/client/http');

const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined
});

/**
 * Инициализирует таблицы users, sessions и transactions в Turso / SQLite.
 */
async function initDb() {
    if (dbUrl.startsWith('file:')) {
        await client.execute('PRAGMA journal_mode = WAL;');
    }

    await client.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    await client.execute(`
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    await client.execute(`
        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT '',
            type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
            amount REAL NOT NULL CHECK (amount > 0),
            category TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            date TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    // Безопасная миграция для уже существующей таблицы transactions без user_id
    try {
        await client.execute(`ALTER TABLE transactions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''`);
    } catch {
        // Колонка уже существует
    }
}

function mapTransactionRow(row) {
    return {
        id: String(row.id),
        userId: String(row.user_id ?? ''),
        type: String(row.type),
        amount: Number(row.amount),
        category: String(row.category),
        description: String(row.description ?? ''),
        date: String(row.date)
    };
}

// ==================== ПОЛЬЗОВАТЕЛИ И СЕССИИ ====================

async function createUser({ id, username, passwordHash }) {
    await client.execute({
        sql: `INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)`,
        args: [id, username, passwordHash]
    });
    return { id, username };
}

async function findUserByUsername(username) {
    const result = await client.execute({
        sql: `SELECT id, username, password_hash FROM users WHERE lower(username) = lower(?) LIMIT 1`,
        args: [username]
    });
    const row = result.rows[0];
    if (!row) return null;
    return {
        id: String(row.id),
        username: String(row.username),
        passwordHash: String(row.password_hash)
    };
}

async function createSession({ token, userId, expiresAt }) {
    await client.execute({
        sql: `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`,
        args: [token, userId, expiresAt]
    });
}

async function findSessionUser(token) {
    const result = await client.execute({
        sql: `
            SELECT u.id, u.username, s.expires_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            LIMIT 1
        `,
        args: [token]
    });
    const row = result.rows[0];
    if (!row) return null;

    if (new Date(String(row.expires_at)) <= new Date()) {
        await deleteSession(token);
        return null;
    }

    return {
        id: String(row.id),
        username: String(row.username)
    };
}

async function deleteSession(token) {
    await client.execute({
        sql: `DELETE FROM sessions WHERE token = ?`,
        args: [token]
    });
}

// ==================== ТРАНЗАКЦИИ ПОЛЬЗОВАТЕЛЯ ====================

async function getAllTransactions(userId) {
    const result = await client.execute({
        sql: `
            SELECT id, user_id, type, amount, category, description, date
            FROM transactions
            WHERE user_id = ?
            ORDER BY date DESC, created_at DESC
        `,
        args: [userId]
    });
    return result.rows.map(mapTransactionRow);
}

async function createTransaction({ id, userId, type, amount, category, description, date }) {
    await client.execute({
        sql: `
            INSERT INTO transactions (id, user_id, type, amount, category, description, date)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [id, userId, type, amount, category, description, date]
    });

    const result = await client.execute({
        sql: `
            SELECT id, user_id, type, amount, category, description, date
            FROM transactions
            WHERE id = ? AND user_id = ?
        `,
        args: [id, userId]
    });

    return result.rows[0] ? mapTransactionRow(result.rows[0]) : null;
}

async function deleteTransactionById(id, userId) {
    const result = await client.execute({
        sql: 'DELETE FROM transactions WHERE id = ? AND user_id = ?',
        args: [id, userId]
    });
    return result.rowsAffected > 0;
}

module.exports = {
    initDb,
    createUser,
    findUserByUsername,
    createSession,
    findSessionUser,
    deleteSession,
    getAllTransactions,
    createTransaction,
    deleteTransactionById
};
