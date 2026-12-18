# 📋 Техническая спецификация (Technical Specification)
## Приложение: "Личный Бюджет" (Personal Finance Tracker)

> **Назначение документа:** Полное ТЗ для генерации кода. Модель должна создать ровно три файла: `index.html`, `style.css`, `script.js`. Никаких внешних зависимостей, фреймворков, CDN-библиотек и бэкенда. Все данные хранятся в `localStorage`.

---

## 1. Обзор проекта

### 1.1. Цель
Создать полнофункциональное клиентское веб-приложение для учёта личных финансов (доходы/расходы) с ручным вводом данных, категориями, балансом и месячной аналитикой.

### 1.2. Ключевые функции
- Добавление доходов и расходов с выбором категории
- Автоматический расчёт текущего баланса
- Сводка доходов/расходов за текущий месяц
- История транзакций с удалением
- Сохранение данных между сессиями через `localStorage`
- Адаптивный интерфейс (Mobile First)

### 1.3. Технологический стек
```
Frontend:
- HTML5 (семантическая разметка)
- CSS3 (CSS Variables, Flexbox, Grid, Media Queries)
- JavaScript ES6+ (без модулей, без build-шага)
- localStorage API

Запрещено:
- React / Vue / Angular / Svelte
- jQuery / Bootstrap / Tailwind CDN
- Любые внешние шрифты и иконки (только Unicode-эмодзи)
- Fetch / XMLHttpRequest / WebSocket
```

---

## 2. Структура файлов

```
project-root/
├── index.html    # Разметка
├── style.css     # Стили
└── script.js     # Логика
```

Правила:
- Кодировка UTF-8 во всех файлах.
- `<link rel="stylesheet" href="style.css">` в `<head>`.
- `<script src="script.js" defer></script>` перед `</body>`.
- Имена файлов в нижнем регистре.

---

## 3. HTML-спецификация (`index.html`)

### 3.1. Полный код

```html
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="Веб-приложение для учёта личных доходов и расходов">
    <title>Личный Бюджет</title>
    <link rel="stylesheet" href="style.css">
</head>
<body>
    <div class="app-container">

        <!-- Шапка и баланс -->
        <header class="app-header">
            <h1 class="app-title">💰 Личный Бюджет</h1>
            <div class="balance-card">
                <p class="balance-label">Текущий баланс</p>
                <p class="balance-amount" id="current-balance">0,00 ₽</p>
            </div>
        </header>

        <!-- Сводка за месяц -->
        <section class="summary-section" aria-label="Сводка за месяц">
            <div class="summary-card income-card">
                <p class="summary-label">Доходы (месяц)</p>
                <p class="summary-amount" id="monthly-income">0,00 ₽</p>
            </div>
            <div class="summary-card expense-card">
                <p class="summary-label">Расходы (месяц)</p>
                <p class="summary-amount" id="monthly-expense">0,00 ₽</p>
            </div>
        </section>

        <!-- Форма добавления операции -->
        <section class="form-section">
            <h2 class="section-title">Добавить операцию</h2>
            <form id="transaction-form" class="transaction-form" novalidate>

                <div class="form-group">
                    <span class="form-label">Тип операции</span>
                    <div class="type-toggle" role="group" aria-label="Тип операции">
                        <button type="button" class="type-btn active" data-type="income">Доход</button>
                        <button type="button" class="type-btn" data-type="expense">Расход</button>
                    </div>
                </div>

                <div class="form-group">
                    <label for="amount" class="form-label">Сумма</label>
                    <input type="number" id="amount" class="form-input"
                           placeholder="0.00" step="0.01" min="0.01" required>
                </div>

                <div class="form-group">
                    <label for="category" class="form-label">Категория</label>
                    <select id="category" class="form-select" required>
                        <option value="">Выберите категорию</option>
                    </select>
                </div>

                <div class="form-group">
                    <label for="description" class="form-label">Описание (необязательно)</label>
                    <input type="text" id="description" class="form-input"
                           placeholder="Например: Зарплата за декабрь" maxlength="100">
                </div>

                <div class="form-group">
                    <label for="date" class="form-label">Дата</label>
                    <input type="date" id="date" class="form-input" required>
                </div>

                <button type="submit" class="submit-btn">Добавить операцию</button>
                <p class="form-error" id="form-error" role="alert" hidden></p>
            </form>
        </section>

        <!-- История операций -->
        <section class="history-section">
            <h2 class="section-title">История операций</h2>
            <div class="transactions-list" id="transactions-list">
                <p class="empty-state">Пока нет операций. Добавьте первую!</p>
            </div>
        </section>

    </div>

    <script src="script.js" defer></script>
</body>
</html>
```

### 3.2. Требования к HTML
- Все ключевые элементы имеют `id` для JS-селекторов.
- Семантические теги: `<header>`, `<section>`, `<form>`.
- Кнопки-переключатели типа имеют атрибут `data-type`.
- Поле даты заполняется текущей датой через JS.
- Блок ошибок формы `#form-error` скрыт по умолчанию (`hidden`).
- Атрибут `novalidate` на форме — валидация полностью на JS.

---

## 4. CSS-спецификация (`style.css`)

### 4.1. Переменные и база

```css
:root {
    /* Цвета */
    --color-primary: #3498db;
    --color-primary-dark: #2980b9;
    --color-income: #2ecc71;
    --color-income-light: #d4edda;
    --color-expense: #e74c3c;
    --color-expense-light: #f8d7da;
    --color-text: #2c3e50;
    --color-text-light: #7f8c8d;
    --color-bg: #ecf0f1;
    --color-white: #ffffff;
    --color-border: #bdc3c7;

    /* Отступы */
    --spacing-xs: 0.5rem;
    --spacing-sm: 1rem;
    --spacing-md: 1.5rem;
    --spacing-lg: 2rem;

    /* Размеры */
    --border-radius: 8px;
    --border-radius-lg: 12px;
    --max-width: 800px;

    /* Тени */
    --shadow-sm: 0 2px 4px rgba(0, 0, 0, 0.1);
    --shadow-md: 0 4px 8px rgba(0, 0, 0, 0.15);

    /* Шрифты */
    --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
                   Oxygen, Ubuntu, Cantarell, sans-serif;
    --font-size-sm: 0.875rem;
    --font-size-base: 1rem;
    --font-size-lg: 1.25rem;
    --font-size-xl: 1.5rem;
    --font-size-2xl: 2rem;
}

* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

body {
    font-family: var(--font-family);
    background-color: var(--color-bg);
    color: var(--color-text);
    line-height: 1.6;
    min-height: 100vh;
    padding: var(--spacing-sm);
}

.app-container {
    max-width: var(--max-width);
    margin: 0 auto;
}
```

### 4.2. Шапка и баланс

```css
.app-header {
    text-align: center;
    margin-bottom: var(--spacing-lg);
}

.app-title {
    font-size: var(--font-size-xl);
    margin-bottom: var(--spacing-md);
    color: var(--color-primary);
}

.balance-card {
    background: linear-gradient(135deg, var(--color-primary), var(--color-primary-dark));
    color: var(--color-white);
    padding: var(--spacing-lg);
    border-radius: var(--border-radius-lg);
    box-shadow: var(--shadow-md);
}

.balance-label {
    font-size: var(--font-size-sm);
    opacity: 0.9;
    margin-bottom: var(--spacing-xs);
}

.balance-amount {
    font-size: var(--font-size-2xl);
    font-weight: bold;
}

.balance-amount.negative {
    color: #ffe0e0;
}
```

### 4.3. Сводка

```css
.summary-section {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-lg);
}

.summary-card {
    background: var(--color-white);
    padding: var(--spacing-md);
    border-radius: var(--border-radius);
    box-shadow: var(--shadow-sm);
    text-align: center;
}

.income-card { border-left: 4px solid var(--color-income); }
.expense-card { border-left: 4px solid var(--color-expense); }

.summary-label {
    font-size: var(--font-size-sm);
    color: var(--color-text-light);
    margin-bottom: var(--spacing-xs);
}

.summary-amount {
    font-size: var(--font-size-lg);
    font-weight: bold;
}

.income-card .summary-amount { color: var(--color-income); }
.expense-card .summary-amount { color: var(--color-expense); }
```

### 4.4. Форма

```css
.form-section,
.history-section {
    background: var(--color-white);
    padding: var(--spacing-md);
    border-radius: var(--border-radius);
    box-shadow: var(--shadow-sm);
    margin-bottom: var(--spacing-lg);
}

.section-title {
    font-size: var(--font-size-lg);
    margin-bottom: var(--spacing-md);
    color: var(--color-text);
}

.form-group { margin-bottom: var(--spacing-md); }

.form-label {
    display: block;
    font-size: var(--font-size-sm);
    font-weight: 600;
    margin-bottom: var(--spacing-xs);
    color: var(--color-text);
}

.form-input,
.form-select {
    width: 100%;
    padding: var(--spacing-sm);
    border: 2px solid var(--color-border);
    border-radius: var(--border-radius);
    font-size: var(--font-size-base);
    font-family: inherit;
    background: var(--color-white);
    color: var(--color-text);
    transition: border-color 0.3s;
}

.form-input:focus,
.form-select:focus {
    outline: none;
    border-color: var(--color-primary);
}

.type-toggle {
    display: flex;
    gap: var(--spacing-xs);
}

.type-btn {
    flex: 1;
    padding: var(--spacing-sm);
    border: 2px solid var(--color-border);
    background: var(--color-white);
    border-radius: var(--border-radius);
    font-size: var(--font-size-base);
    font-family: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.3s;
    color: var(--color-text);
}

.type-btn:hover { background: var(--color-bg); }

.type-btn.active[data-type="income"] {
    background: var(--color-income);
    border-color: var(--color-income);
    color: var(--color-white);
}

.type-btn.active[data-type="expense"] {
    background: var(--color-expense);
    border-color: var(--color-expense);
    color: var(--color-white);
}

.submit-btn {
    width: 100%;
    padding: var(--spacing-md);
    background: var(--color-primary);
    color: var(--color-white);
    border: none;
    border-radius: var(--border-radius);
    font-size: var(--font-size-base);
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    transition: background 0.3s, transform 0.1s;
}

.submit-btn:hover { background: var(--color-primary-dark); }
.submit-btn:active { transform: scale(0.98); }

.form-error {
    margin-top: var(--spacing-sm);
    padding: var(--spacing-xs) var(--spacing-sm);
    background: var(--color-expense-light);
    color: var(--color-expense);
    border-radius: var(--border-radius);
    font-size: var(--font-size-sm);
}
```

### 4.5. Список транзакций

```css
.transactions-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
}

.transaction-item {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    padding: var(--spacing-sm);
    border-radius: var(--border-radius);
    background: var(--color-bg);
    transition: transform 0.2s, box-shadow 0.2s;
}

.transaction-item:hover {
    transform: translateX(4px);
    box-shadow: var(--shadow-sm);
}

.transaction-item.income { border-left: 4px solid var(--color-income); }
.transaction-item.expense { border-left: 4px solid var(--color-expense); }

.transaction-icon {
    font-size: var(--font-size-xl);
    min-width: 32px;
    text-align: center;
}

.transaction-info { flex: 1; min-width: 0; }

.transaction-category {
    font-weight: 600;
    margin-bottom: 0.25rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.transaction-description {
    font-size: var(--font-size-sm);
    color: var(--color-text-light);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.transaction-date {
    font-size: var(--font-size-sm);
    color: var(--color-text-light);
    margin-top: 0.25rem;
}

.transaction-amount {
    font-size: var(--font-size-lg);
    font-weight: bold;
    white-space: nowrap;
}

.transaction-amount.income { color: var(--color-income); }
.transaction-amount.expense { color: var(--color-expense); }

.delete-btn {
    background: transparent;
    border: none;
    font-size: var(--font-size-lg);
    cursor: pointer;
    padding: var(--spacing-xs);
    border-radius: var(--border-radius);
    transition: background 0.3s, transform 0.2s;
}

.delete-btn:hover {
    background: var(--color-expense-light);
    transform: scale(1.1);
}

.empty-state {
    text-align: center;
    color: var(--color-text-light);
    padding: var(--spacing-lg);
    font-style: italic;
}
```

### 4.6. Адаптивность

```css
@media (max-width: 480px) {
    .transaction-item { flex-wrap: wrap; }
    .transaction-amount { order: 3; width: 100%; text-align: right; }
    .delete-btn { order: 4; }
}

@media (min-width: 768px) {
    body { padding: var(--spacing-lg); }
    .app-title { font-size: var(--font-size-2xl); }
    .balance-amount { font-size: 2.5rem; }
    .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--spacing-md);
    }
}
```

---

## 5. JavaScript-спецификация (`script.js`)

### 5.1. Полный код

```javascript
/* ============================================================
   Личный Бюджет — основной скрипт приложения
   ============================================================ */

// ==================== КОНСТАНТЫ ====================

const STORAGE_KEY = 'finance_app_data';

const CATEGORIES = {
    income: [
        { value: 'salary',        label: 'Зарплата',              icon: '💼' },
        { value: 'freelance',     label: 'Подработка / Фриланс',  icon: '💻' },
        { value: 'bonus',         label: 'Премия',                icon: '🎁' },
        { value: 'gift',          label: 'Подарки',               icon: '🎂' },
        { value: 'investment',    label: 'Инвестиции / Дивиденды',icon: '📈' },
        { value: 'other_income',  label: 'Другое',                icon: '💰' }
    ],
    expense: [
        { value: 'rent',          label: 'Аренда / Жилье',        icon: '🏠' },
        { value: 'utilities',     label: 'Коммунальные услуги',   icon: '💡' },
        { value: 'groceries',     label: 'Продукты',              icon: '🛒' },
        { value: 'subscriptions', label: 'Подписки',              icon: '📺' },
        { value: 'transport',     label: 'Транспорт / Топливо',   icon: '🚗' },
        { value: 'entertainment', label: 'Развлечения / Кафе',    icon: '🎬' },
        { value: 'health',        label: 'Здоровье / Аптеки',     icon: '💊' },
        { value: 'other_expense', label: 'Другое',                icon: '📦' }
    ]
};

// ==================== СОСТОЯНИЕ ====================

let transactions = [];
let currentType = 'income';

// ==================== DOM-ССЫЛКИ ====================

const els = {
    balance:        document.getElementById('current-balance'),
    monthlyIncome:  document.getElementById('monthly-income'),
    monthlyExpense: document.getElementById('monthly-expense'),
    form:           document.getElementById('transaction-form'),
    amount:         document.getElementById('amount'),
    category:       document.getElementById('category'),
    description:    document.getElementById('description'),
    date:           document.getElementById('date'),
    list:           document.getElementById('transactions-list'),
    error:          document.getElementById('form-error'),
    typeButtons:    document.querySelectorAll('.type-btn')
};

// ==================== ИНИЦИАЛИЗАЦИЯ ====================

document.addEventListener('DOMContentLoaded', init);

function init() {
    loadTransactions();
    setDefaultDate();
    updateCategories();
    setupEventListeners();
    renderAll();
}

// ==================== РАБОТА С ДАННЫМИ ====================

function loadTransactions() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        transactions = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(transactions)) transactions = [];
    } catch (e) {
        console.error('Ошибка чтения localStorage:', e);
        transactions = [];
    }
}

function saveTransactions() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch (e) {
        console.error('Ошибка записи в localStorage:', e);
        showError('Не удалось сохранить данные. Возможно, хранилище переполнено.');
    }
}

function addTransaction(data) {
    const transaction = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
        type: data.type,
        amount: Math.round(parseFloat(data.amount) * 100) / 100,
        category: data.category,
        description: (data.description || '').trim(),
        date: data.date
    };
    transactions.unshift(transaction);
    saveTransactions();
    renderAll();
}

function deleteTransaction(id) {
    if (!confirm('Удалить эту операцию?')) return;
    transactions = transactions.filter(t => t.id !== id);
    saveTransactions();
    renderAll();
}

// ==================== РАСЧЁТЫ ====================

function calculateBalance() {
    return transactions.reduce((acc, t) =>
        t.type === 'income' ? acc + t.amount : acc - t.amount, 0);
}

function calculateMonthlyTotal(type) {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    return transactions
        .filter(t => {
            if (t.type !== type) return false;
            const d = new Date(t.date);
            return d.getMonth() === month && d.getFullYear() === year;
        })
        .reduce((sum, t) => sum + t.amount, 0);
}

// ==================== РЕНДЕРИНГ ====================

function renderAll() {
    renderBalance();
    renderSummary();
    renderTransactions();
}

function renderBalance() {
    const balance = calculateBalance();
    els.balance.textContent = formatCurrency(balance);
    els.balance.classList.toggle('negative', balance < 0);
}

function renderSummary() {
    els.monthlyIncome.textContent  = formatCurrency(calculateMonthlyTotal('income'));
    els.monthlyExpense.textContent = formatCurrency(calculateMonthlyTotal('expense'));
}

function renderTransactions() {
    if (transactions.length === 0) {
        els.list.innerHTML = '<p class="empty-state">Пока нет операций. Добавьте первую!</p>';
        return;
    }

    els.list.innerHTML = transactions.map(t => {
        const info = getCategoryInfo(t.type, t.category);
        const sign = t.type === 'income' ? '+' : '−';
        return `
            <div class="transaction-item ${t.type}">
                <div class="transaction-icon">${info.icon}</div>
                <div class="transaction-info">
                    <div class="transaction-category">${escapeHtml(info.label)}</div>
                    ${t.description
                        ? `<div class="transaction-description">${escapeHtml(t.description)}</div>`
                        : ''}
                    <div class="transaction-date">${formatDate(t.date)}</div>
                </div>
                <div class="transaction-amount ${t.type}">
                    ${sign}${formatCurrency(t.amount)}
                </div>
                <button class="delete-btn" data-id="${t.id}" title="Удалить" aria-label="Удалить операцию">🗑️</button>
            </div>
        `;
    }).join('');
}

// ==================== ОБРАБОТЧИКИ СОБЫТИЙ ====================

function setupEventListeners() {
    els.typeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            els.typeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentType = btn.dataset.type;
            updateCategories();
            clearError();
        });
    });

    els.form.addEventListener('submit', handleSubmit);

    els.list.addEventListener('click', (e) => {
        const btn = e.target.closest('.delete-btn');
        if (btn) deleteTransaction(btn.dataset.id);
    });
}

function handleSubmit(e) {
    e.preventDefault();
    clearError();

    const amount = parseFloat(els.amount.value);
    const category = els.category.value;
    const description = els.description.value;
    const date = els.date.value;

    if (isNaN(amount) || amount <= 0) {
        return showError('Введите корректную сумму больше нуля.');
    }
    if (!category) {
        return showError('Выберите категорию.');
    }
    if (!date) {
        return showError('Выберите дату.');
    }

    addTransaction({ type: currentType, amount, category, description, date });

    els.form.reset();
    setDefaultDate();
    els.amount.focus();
}

// ==================== УТИЛИТЫ ====================

function setDefaultDate() {
    const today = new Date();
    const iso = today.getFullYear() + '-' +
                String(today.getMonth() + 1).padStart(2, '0') + '-' +
                String(today.getDate()).padStart(2, '0');
    els.date.value = iso;
    els.date.max = iso; // запрет будущих дат
}

function updateCategories() {
    const list = CATEGORIES[currentType];
    els.category.innerHTML =
        '<option value="">Выберите категорию</option>' +
        list.map(c =>
            `<option value="${c.value}">${c.icon} ${c.label}</option>`
        ).join('');
}

function getCategoryInfo(type, value) {
    const found = CATEGORIES[type]?.find(c => c.value === value);
    return found || { label: 'Неизвестно', icon: '❓' };
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: 'RUB',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

function formatDate(dateString) {
    const d = new Date(dateString + 'T00:00:00');
    return d.toLocaleDateString('ru-RU', {
        day: '2-digit', month: '2-digit', year: 'numeric'
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function showError(message) {
    els.error.textContent = message;
    els.error.hidden = false;
}

function clearError() {
    els.error.textContent = '';
    els.error.hidden = true;
}
```

### 5.2. Ключевые алгоритмы

**Баланс:** `Σ(income.amount) − Σ(expense.amount)` по всем транзакциям.

**Месячная сумма:** фильтр по `type` + совпадению месяца и года с текущей датой, затем `reduce` по `amount`.

**Добавление:** создать объект с уникальным `id` (`Date.now()` + случайный суффикс), `unshift` в массив, сохранить, перерисовать.

**Удаление:** `confirm` → `filter` по `id` → сохранить → перерисовать.

**Смена типа:** обновить `currentType`, перестроить `<select>` категорий, сбросить ошибку.

### 5.3. Валидация

| Поле | Правило | Сообщение об ошибке |
|------|---------|---------------------|
| amount | число > 0 | «Введите корректную сумму больше нуля.» |
| category | непустая строка | «Выберите категорию.» |
| date | непустая, ≤ сегодня | «Выберите дату.» |
| description | ≤ 100 символов (ограничение HTML) | — |

Ошибки выводятся в блок `#form-error`, не через `alert`.

---

## 6. Модель данных

### 6.1. Интерфейс Transaction

```typescript
interface Transaction {
    id: string;                       // уникальный ключ
    type: 'income' | 'expense';       // тип операции
    amount: number;                   // положительное число, 2 знака
    category: string;                 // ключ из CATEGORIES
    description: string;              // может быть ''
    date: string;                     // 'YYYY-MM-DD'
}
```

### 6.2. Пример значения в localStorage

```json
[
  {
    "id": "1702540800000x7k2",
    "type": "income",
    "amount": 50000,
    "category": "salary",
    "description": "Зарплата за декабрь",
    "date": "2026-12-14"
  },
  {
    "id": "1702540900000p3m1",
    "type": "expense",
    "amount": 3500.5,
    "category": "groceries",
    "description": "Продукты на неделю",
    "date": "2026-12-13"
  }
]
```

### 6.3. Ключ хранилища
`finance_app_data` — значение: `JSON.stringify(transactions)`.

---

## 7. Бизнес-логика и правила отображения

- Баланс может быть отрицательным — тогда добавляется класс `.negative`.
- Доходы: префикс `+`, зелёный цвет.
- Расходы: префикс `−`, красный цвет.
- Даты: формат `ДД.ММ.ГГГГ` (русская локаль).
- Суммы: формат `1 234,56 ₽` через `Intl.NumberFormat`.
- Будущие даты запрещены (`input.max = сегодня`).
- Пустой список → сообщение «Пока нет операций».

---

## 8. UI/UX требования

- **Hover:** кнопки, карточки, элементы списка.
- **Focus:** видимая рамка на всех input/select.
- **Transitions:** 0.2–0.3s на интерактивных элементах.
- **Отзывчивость:** ошибка формы показывается inline, без `alert`.
- **Подтверждение:** `confirm()` только при удалении.
- **Доступность:** `aria-label`, `role="group"`, `role="alert"`, контраст ≥ 4.5:1.

---

## 9. Тестовые сценарии

1. **Добавить доход.** Тип «Доход» → сумма 50000 → категория «Зарплата» → дата сегодня → submit. Ожидаем: баланс +50 000 ₽, «Доходы (месяц)» = 50 000 ₽, запись в списке с зелёной полосой.
2. **Добавить расход.** Тип «Расход» → сумма 3500.50 → категория «Продукты». Ожидаем: баланс 46 499,50 ₽, «Расходы (месяц)» = 3 500,50 ₽.
3. **Валидация пустой суммы.** Submit с пустым amount → inline-ошибка, транзакция не добавлена.
4. **Валидация без категории.** Submit без категории → inline-ошибка.
5. **Удаление.** Клик по 🗑️ → confirm OK → запись исчезает, баланс пересчитан.
6. **Отмена удаления.** Confirm Cancel → ничего не изменилось.
7. **Перезагрузка страницы.** Данные сохранены, UI восстановлен.
8. **Пустое состояние.** После удаления всех записей — сообщение «Пока нет операций».
9. **Отрицательный баланс.** Расход больше всех доходов → баланс красный.
10. **Смена типа переключает категории.** Клик «Расход» → в `<select>` появляются расходные категории.
11. **Защита от XSS.** Описание `<script>alert(1)</script>` → отображается как текст.
12. **Корректная работа `localStorage`.** Очистка хранилища → приложение стартует с пустым списком, без ошибок.

---

## 10. Критерии приёмки (Definition of Done)

- [ ] Три файла (`index.html`, `style.css`, `script.js`) открываются двойным кликом и работают без сервера.
- [ ] Нет ошибок в консоли браузера.
- [ ] Данные сохраняются после F5.
- [ ] Все 6 доходов и 8 расходов категорий доступны.
- [ ] Баланс и месячные суммы пересчитываются мгновенно.
- [ ] Удаление работает с подтверждением.
- [ ] Валидация не даёт добавить пустую/отрицательную сумму.
- [ ] Интерфейс не ломается на ширине 360px.
- [ ] Никаких внешних библиотек и CDN.

---

## 11. Этапы реализации (Roadmap)

1. **Этап 1 — Каркас.** Создать три файла, минимальная разметка, подключить CSS и JS.
2. **Этап 2 — UI.** Сверстать header, summary, form, history по CSS-спеке.
3. **Этап 3 — Логика.** Реализовать `CATEGORIES`, `loadTransactions`, `saveTransactions`, `addTransaction`, `deleteTransaction`.
4. **Этап 4 — Расчёты.** `calculateBalance`, `calculateMonthlyTotal`.
5. **Этап 5 — Рендеринг.** `renderBalance`, `renderSummary`, `renderTransactions`.
6. **Этап 6 — События.** Переключатель типа, submit формы, делегирование удаления.
7. **Этап 7 — Валидация и UX.** Inline-ошибки, экранирование, форматирование.
8. **Этап 8 — Адаптивность.** Медиа-запросы, проверка на 360px / 768px / 1024px.
9. **Этап 9 — Тестирование.** Прогнать все 12 сценариев из раздела 9.

---

## 12. Инструкция для модели-генератора

> Сгенерируй ровно три файла: `index.html`, `style.css`, `script.js`, строго следуя разделам 3, 4 и 5 настоящей спецификации. Не добавляй внешних зависимостей, не меняй имена `id`/классов, не удаляй функции. После генерации выведи краткую сводку: какие функции реализованы, как запустить (открыть `index.html` в браузере), и какие тестовые сценарии из раздела 9 покрываются.