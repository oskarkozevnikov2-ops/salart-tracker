/* ============================================================
   Личный Бюджет — основной скрипт приложения
   ============================================================ */

// ==================== КОНСТАНТЫ ====================

const API_URL = '/api/transactions';
const THEME_KEY = 'finance_app_theme';
const RECENT_LIMIT = 5;

const BI_COLORS = {
    blue: '#4a90e2',
    orange: '#ec8d5b',
    purple: '#a389d4',
    teal: '#2ec4b6'
};

const CATEGORIES = {
    income: [
        { value: 'salary',        label: 'Зарплата',               icon: '💼' },
        { value: 'freelance',     label: 'Подработка / Фриланс',   icon: '💻' },
        { value: 'bonus',         label: 'Премия',                 icon: '🎁' },
        { value: 'gift',          label: 'Подарки',                icon: '🎂' },
        { value: 'investment',    label: 'Инвестиции / Дивиденды', icon: '📈' },
        { value: 'other_income',  label: 'Другое',                 icon: '💰' }
    ],
    expense: [
        { value: 'rent',          label: 'Аренда / Жилье',         icon: '🏠' },
        { value: 'utilities',     label: 'Коммунальные услуги',    icon: '💡' },
        { value: 'groceries',     label: 'Продукты',               icon: '🛒' },
        { value: 'subscriptions', label: 'Подписки',               icon: '📺' },
        { value: 'transport',     label: 'Транспорт / Топливо',    icon: '🚗' },
        { value: 'entertainment', label: 'Развлечения / Кафе',     icon: '🎬' },
        { value: 'health',        label: 'Здоровье / Аптеки',      icon: '💊' },
        { value: 'other_expense', label: 'Другое',                 icon: '📦' }
    ]
};

// ==================== СОСТОЯНИЕ ====================

let transactions = [];
let currentType = 'income';
let analyticsPeriod = 'month';
let currentUser = null;

const filters = {
    type: 'all',
    category: 'all',
    search: '',
    sort: 'date_desc',
    dateFrom: '',
    dateTo: ''
};

// ==================== ИНИЦИАЛИЗАЦИЯ ====================

document.addEventListener('DOMContentLoaded', init);

async function init() {
    initTheme();

    const page = document.body.dataset.page || 'home';
    currentUser = await fetchCurrentUser();

    if (page === 'auth') {
        if (currentUser) {
            window.location.href = 'index.html';
            return;
        }
        initAuthPage();
        return;
    }

    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }

    setupUserBar(currentUser);
    await loadTransactions();

    if (page === 'home') initHomePage();
    if (page === 'transactions') initTransactionsPage();
    if (page === 'analytics') initAnalyticsPage();
}

// ==================== АВТОРИЗАЦИЯ ====================

async function fetchCurrentUser() {
    try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) return null;
        const data = await res.json();
        return data.user || null;
    } catch {
        return null;
    }
}

function setupUserBar(user) {
    const badge = document.getElementById('current-username');
    const logoutBtn = document.getElementById('logout-btn');

    if (badge) {
        badge.textContent = `👤 ${user.username}`;
        badge.hidden = false;
    }

    if (logoutBtn) {
        logoutBtn.hidden = false;
        logoutBtn.addEventListener('click', async () => {
            try {
                await fetch('/api/auth/logout', { method: 'POST' });
            } finally {
                window.location.href = 'login.html';
            }
        });
    }
}

function initAuthPage() {
    const tabs = document.querySelectorAll('.auth-tab');
    const form = document.getElementById('auth-form');
    const usernameInput = document.getElementById('auth-username');
    const passwordInput = document.getElementById('auth-password');
    const submitBtn = document.getElementById('auth-submit-btn');
    const errorEl = document.getElementById('auth-error');

    let mode = 'login';

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            mode = tab.dataset.authMode;
            submitBtn.textContent = mode === 'register' ? 'Зарегистрироваться' : 'Войти';
            passwordInput.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
            clearError(errorEl);
        });
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearError(errorEl);

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        if (username.length < 3) {
            return showError(errorEl, 'Имя пользователя должно быть не короче 3 символов.');
        }
        if (password.length < 4) {
            return showError(errorEl, 'Пароль должен содержать минимум 4 символа.');
        }

        const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return showError(errorEl, data.error || 'Ошибка авторизации.');
            }
            window.location.href = 'index.html';
        } catch {
            showError(errorEl, 'Не удалось связаться с сервером.');
        }
    });
}

// ==================== ТЕМА ОФОРМЛЕНИЯ ====================

function initTheme() {
    const toggleBtn = document.getElementById('theme-toggle');
    let saved = 'light';
    try {
        saved = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch (e) {
        saved = 'light';
    }

    applyTheme(saved, toggleBtn);

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            applyTheme(next, toggleBtn);
            try {
                localStorage.setItem(THEME_KEY, next);
            } catch (e) {
                console.error('Ошибка сохранения темы:', e);
            }
        });
    }
}

function applyTheme(theme, toggleBtn) {
    document.documentElement.dataset.theme = theme;
    if (toggleBtn) {
        toggleBtn.textContent = theme === 'dark' ? '☀️ Светлая' : '🌙 Тёмная';
    }
}

// ==================== СТРАНИЦА: ГЛАВНАЯ ====================

function initHomePage() {
    const form = document.getElementById('transaction-form');
    const amount = document.getElementById('amount');
    const category = document.getElementById('category');
    const description = document.getElementById('description');
    const date = document.getElementById('date');
    const error = document.getElementById('form-error');
    const typeButtons = document.querySelectorAll('.type-btn');
    const recentList = document.getElementById('recent-transactions-list');

    setDefaultDate(date);
    updateCategories(category);

    typeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            typeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentType = btn.dataset.type;
            updateCategories(category);
            clearError(error);
        });
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearError(error);

        const amountVal = parseFloat(amount.value);
        const categoryVal = category.value;
        const descriptionVal = description.value;
        const dateVal = date.value;

        if (isNaN(amountVal) || amountVal <= 0) {
            return showError(error, 'Введите корректную сумму больше нуля.');
        }
        if (!categoryVal) {
            return showError(error, 'Выберите категорию.');
        }
        if (!dateVal) {
            return showError(error, 'Выберите дату.');
        }

        try {
            await addTransaction({
                type: currentType,
                amount: amountVal,
                category: categoryVal,
                description: descriptionVal,
                date: dateVal
            });
            form.reset();
            setDefaultDate(date);
            amount.focus();
            renderHomePage();
        } catch (err) {
            showError(error, err.message || 'Не удалось сохранить операцию.');
        }
    });

    recentList.addEventListener('click', async (e) => {
        const btn = e.target.closest('.delete-btn');
        if (btn && await deleteTransaction(btn.dataset.id)) {
            renderHomePage();
        }
    });

    renderHomePage();
}

function renderHomePage() {
    const balanceEl = document.getElementById('current-balance');
    const monthlyIncomeEl = document.getElementById('monthly-income');
    const monthlyExpenseEl = document.getElementById('monthly-expense');
    const monthlyNetEl = document.getElementById('monthly-net');
    const recentListEl = document.getElementById('recent-transactions-list');

    const balance = calculateBalance();
    const monthInc = calculateMonthlyTotal('income');
    const monthExp = calculateMonthlyTotal('expense');
    const monthNet = monthInc - monthExp;

    balanceEl.textContent = formatCurrency(balance);
    balanceEl.classList.toggle('negative', balance < 0);

    monthlyIncomeEl.textContent = formatCurrency(monthInc);
    monthlyExpenseEl.textContent = formatCurrency(monthExp);
    monthlyNetEl.textContent = formatCurrency(monthNet);
    monthlyNetEl.classList.toggle('negative', monthNet < 0);

    const expPct = monthInc > 0 ? Math.min(100, Math.round((monthExp / monthInc) * 100)) : (monthExp > 0 ? 100 : 0);
    const netPct = monthInc > 0 ? Math.max(0, Math.min(100, Math.round((monthNet / monthInc) * 100))) : 0;

    setKpiProgress('bar-income', 'pct-income', monthInc > 0 ? 100 : 0);
    setKpiProgress('bar-balance', 'pct-balance', netPct);
    setKpiProgress('bar-expense', 'pct-expense', expPct);
    setKpiProgress('bar-net', 'pct-net', netPct);

    const series = getMonthlySeries(6);
    renderSparkline(document.getElementById('spark-income'), series.map(m => m.income), BI_COLORS.blue);
    renderSparkline(document.getElementById('spark-expense'), series.map(m => m.expense), BI_COLORS.purple);
    renderSparkline(document.getElementById('spark-net'), series.map(m => m.income - m.expense), BI_COLORS.teal);
    renderDonut(document.getElementById('donut-savings'), netPct, BI_COLORS.orange);

    if (transactions.length === 0) {
        recentListEl.innerHTML = '<p class="empty-state">Пока нет операций. Добавьте первую!</p>';
        return;
    }

    const recent = [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, RECENT_LIMIT);

    recentListEl.innerHTML = recent.map(renderTransactionMarkup).join('');
}

// ==================== СТРАНИЦА: ТРАНЗАКЦИИ ====================

function initTransactionsPage() {
    const filterType = document.getElementById('filter-type');
    const filterCategory = document.getElementById('filter-category');
    const filterSearch = document.getElementById('filter-search');
    const filterSort = document.getElementById('filter-sort');
    const filterDateFrom = document.getElementById('filter-date-from');
    const filterDateTo = document.getElementById('filter-date-to');
    const resetBtn = document.getElementById('reset-filters-btn');
    const listEl = document.getElementById('transactions-list');

    updateFilterCategories(filterCategory);

    filterType.addEventListener('change', () => {
        filters.type = filterType.value;
        filters.category = 'all';
        updateFilterCategories(filterCategory);
        renderFilteredTransactions();
    });

    filterCategory.addEventListener('change', () => {
        filters.category = filterCategory.value;
        renderFilteredTransactions();
    });

    filterSearch.addEventListener('input', () => {
        filters.search = filterSearch.value;
        renderFilteredTransactions();
    });

    filterSort.addEventListener('change', () => {
        filters.sort = filterSort.value;
        renderFilteredTransactions();
    });

    filterDateFrom.addEventListener('change', () => {
        filters.dateFrom = filterDateFrom.value;
        renderFilteredTransactions();
    });

    filterDateTo.addEventListener('change', () => {
        filters.dateTo = filterDateTo.value;
        renderFilteredTransactions();
    });

    resetBtn.addEventListener('click', () => {
        filters.type = 'all';
        filters.category = 'all';
        filters.search = '';
        filters.sort = 'date_desc';
        filters.dateFrom = '';
        filters.dateTo = '';

        filterType.value = 'all';
        filterSearch.value = '';
        filterSort.value = 'date_desc';
        filterDateFrom.value = '';
        filterDateTo.value = '';
        updateFilterCategories(filterCategory);
        renderFilteredTransactions();
    });

    listEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('.delete-btn');
        if (btn && await deleteTransaction(btn.dataset.id)) {
            renderFilteredTransactions();
        }
    });

    renderFilteredTransactions();
}

function getFilteredTransactions() {
    const query = filters.search.trim().toLowerCase();

    const filtered = transactions.filter(t => {
        if (filters.type !== 'all' && t.type !== filters.type) return false;
        if (filters.category !== 'all' && t.category !== filters.category) return false;
        if (filters.dateFrom && t.date < filters.dateFrom) return false;
        if (filters.dateTo && t.date > filters.dateTo) return false;

        if (query) {
            const info = getCategoryInfo(t.type, t.category);
            const inDesc = (t.description || '').toLowerCase().includes(query);
            const inCat = info.label.toLowerCase().includes(query);
            if (!inDesc && !inCat) return false;
        }
        return true;
    });

    filtered.sort((a, b) => {
        switch (filters.sort) {
            case 'date_asc':
                return a.date.localeCompare(b.date);
            case 'amount_desc':
                return b.amount - a.amount;
            case 'amount_asc':
                return a.amount - b.amount;
            case 'date_desc':
            default:
                return b.date.localeCompare(a.date);
        }
    });

    return filtered;
}

function renderFilteredTransactions() {
    const countEl = document.getElementById('filter-count');
    const incomeEl = document.getElementById('filter-income');
    const expenseEl = document.getElementById('filter-expense');
    const listEl = document.getElementById('transactions-list');

    const filtered = getFilteredTransactions();

    let incomeSum = 0;
    let expenseSum = 0;
    filtered.forEach(t => {
        if (t.type === 'income') incomeSum += t.amount;
        else expenseSum += t.amount;
    });

    countEl.textContent = String(filtered.length);
    incomeEl.textContent = formatCurrency(incomeSum);
    expenseEl.textContent = formatCurrency(expenseSum);

    if (transactions.length === 0) {
        listEl.innerHTML = '<p class="empty-state">Пока нет операций. Добавьте первую на главной странице!</p>';
        return;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = '<p class="empty-state">Нет операций, подходящих под выбранные фильтры.</p>';
        return;
    }

    listEl.innerHTML = filtered.map(renderTransactionMarkup).join('');
}

// ==================== СТРАНИЦА: АНАЛИТИКА ====================

function initAnalyticsPage() {
    const periodButtons = document.querySelectorAll('.period-btn');

    periodButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            periodButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            analyticsPeriod = btn.dataset.period;
            renderAnalytics();
        });
    });

    renderAnalytics();
}

function getAnalyticsTransactions() {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    return transactions.filter(t => {
        if (analyticsPeriod === 'all') return true;

        const d = parseLocalDate(t.date);
        const y = d.getFullYear();
        const m = d.getMonth();

        if (analyticsPeriod === 'month') {
            return y === curYear && m === curMonth;
        }
        if (analyticsPeriod === 'prev_month') {
            const prev = new Date(curYear, curMonth - 1, 1);
            return y === prev.getFullYear() && m === prev.getMonth();
        }
        if (analyticsPeriod === 'quarter') {
            const start = new Date(curYear, curMonth - 2, 1);
            return d >= start;
        }
        return true;
    });
}

function renderAnalytics() {
    const incomeEl = document.getElementById('analytics-income');
    const expenseEl = document.getElementById('analytics-expense');
    const netEl = document.getElementById('analytics-net');
    const savingsEl = document.getElementById('analytics-savings');
    const expenseBreakdownEl = document.getElementById('analytics-expense-categories');
    const incomeBreakdownEl = document.getElementById('analytics-income-categories');
    const monthlyChartEl = document.getElementById('analytics-monthly-chart');
    const lineChartEl = document.getElementById('analytics-line-chart');

    const items = getAnalyticsTransactions();

    const incomeTotal = items
        .filter(t => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0);

    const expenseTotal = items
        .filter(t => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0);

    const net = incomeTotal - expenseTotal;
    const savingsRate = incomeTotal > 0
        ? Math.round((net / incomeTotal) * 100)
        : 0;
    const savingsClamped = Math.max(0, Math.min(100, savingsRate));
    const expenseShare = incomeTotal > 0
        ? Math.min(100, Math.round((expenseTotal / incomeTotal) * 100))
        : (expenseTotal > 0 ? 100 : 0);

    incomeEl.textContent = formatCurrency(incomeTotal);
    expenseEl.textContent = formatCurrency(expenseTotal);
    netEl.textContent = formatCurrency(net);
    netEl.classList.toggle('negative', net < 0);
    savingsEl.textContent = `${savingsRate}%`;

    setKpiProgress('analytics-bar-savings', 'analytics-pct-savings', savingsClamped);
    setKpiProgress('analytics-bar-expense', 'analytics-pct-expense', expenseShare);
    setKpiProgress('analytics-bar-net', 'analytics-pct-net', savingsClamped);

    const series = getMonthlySeries(6);
    renderSparkline(document.getElementById('analytics-spark-income'), series.map(m => m.income), BI_COLORS.blue);
    renderSparkline(document.getElementById('analytics-spark-expense'), series.map(m => m.expense), BI_COLORS.purple);
    renderSparkline(document.getElementById('analytics-spark-net'), series.map(m => m.income - m.expense), BI_COLORS.teal);
    renderDonut(document.getElementById('analytics-donut-savings'), savingsClamped, BI_COLORS.orange);

    renderLineChart(lineChartEl, series);
    renderCategoryBreakdown(expenseBreakdownEl, items, 'expense', expenseTotal, 'Нет данных о расходах за выбранный период.');
    renderCategoryBreakdown(incomeBreakdownEl, items, 'income', incomeTotal, 'Нет данных о доходах за выбранный период.');
    renderMonthlyChart(monthlyChartEl, series);
}

function renderCategoryBreakdown(container, items, type, total, emptyText) {
    const grouped = {};
    items
        .filter(t => t.type === type)
        .forEach(t => {
            grouped[t.category] = (grouped[t.category] || 0) + t.amount;
        });

    const entries = Object.entries(grouped).sort((a, b) => b[1] - a[1]);

    if (entries.length === 0 || total <= 0) {
        container.innerHTML = `<p class="empty-state">${emptyText}</p>`;
        return;
    }

    const maxAmount = entries[0][1];

    container.innerHTML = entries.map(([catValue, amount]) => {
        const info = getCategoryInfo(type, catValue);
        const widthPct = Math.max(3, Math.round((amount / maxAmount) * 100));
        return `
            <div class="breakdown-item">
                <span class="breakdown-name" title="${escapeHtml(info.label)}">${info.icon} ${escapeHtml(info.label)}</span>
                <div class="breakdown-bar-bg">
                    <div class="breakdown-bar-fill ${type}" style="width: ${widthPct}%"></div>
                </div>
                <span class="breakdown-val">${formatCompactCurrency(amount)}</span>
            </div>
        `;
    }).join('');
}

function renderMonthlyChart(container, months) {
    if (transactions.length === 0) {
        container.innerHTML = '<p class="empty-state">Недостаточно данных для построения графика.</p>';
        return;
    }

    const maxVal = Math.max(
        1,
        ...months.map(m => Math.max(m.income, m.expense))
    );

    container.innerHTML = months.map(m => {
        const incHeight = m.income > 0 ? Math.max(4, Math.round((m.income / maxVal) * 100)) : 2;
        const expHeight = m.expense > 0 ? Math.max(4, Math.round((m.expense / maxVal) * 100)) : 2;
        return `
            <div class="chart-month">
                <div class="chart-bars">
                    <div class="chart-bar income" style="height: ${incHeight}%"
                         title="Доходы: ${formatCurrency(m.income)}"></div>
                    <div class="chart-bar expense" style="height: ${expHeight}%"
                         title="Расходы: ${formatCurrency(m.expense)}"></div>
                </div>
                <span class="chart-month-label">${escapeHtml(m.label)}</span>
            </div>
        `;
    }).join('');
}

// ==================== SVG ВИЗУАЛИЗАЦИИ (BI СТИЛЬ) ====================

function renderSparkline(svgEl, values, color) {
    if (!svgEl) return;
    const w = 80;
    const h = 36;
    const pad = 4;
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = max - min || 1;

    const points = values.map((val, i) => {
        const x = pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
        const y = h - pad - ((val - min) / range) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    const midY = (h / 2).toFixed(1);
    svgEl.innerHTML = `
        <line x1="${pad}" y1="${midY}" x2="${w - pad}" y2="${midY}" stroke="var(--color-border)" stroke-width="1" stroke-dasharray="2,2" />
        <polyline fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${points}" />
    `;
}

function renderDonut(svgEl, percent, color) {
    if (!svgEl) return;
    const clamped = Math.max(0, Math.min(100, percent));
    const r = 18;
    const c = 2 * Math.PI * r;
    const offset = c - (clamped / 100) * c;

    svgEl.innerHTML = `
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--color-border)" stroke-width="5" />
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="${color}" stroke-width="5"
                stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
                stroke-linecap="round" transform="rotate(-90 24 24)" />
        <text x="24" y="27" text-anchor="middle" font-size="10" font-weight="600" fill="var(--color-text)">${clamped}%</text>
    `;
}

function renderLineChart(container, months) {
    if (!container) return;
    if (transactions.length === 0) {
        container.innerHTML = '<p class="empty-state">Недостаточно данных для построения графика.</p>';
        return;
    }

    const w = 520;
    const h = 210;
    const padL = 48;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const incomes = months.map(m => m.income);
    const expenses = months.map(m => m.expense);
    const nets = months.map(m => m.income - m.expense);

    const allVals = [...incomes, ...expenses, ...nets, 0];
    const maxVal = Math.max(...allVals, 100);
    const minVal = Math.min(...allVals, 0);
    const range = maxVal - minVal || 1;

    const toX = (i) => padL + (i / Math.max(1, months.length - 1)) * plotW;
    const toY = (v) => padT + plotH - ((v - minVal) / range) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
        const val = minVal + ratio * range;
        const y = toY(val).toFixed(1);
        return `
            <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--color-gridline)" stroke-width="1" />
            <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" font-size="10" fill="var(--color-text-light)">${formatAxisVal(val)}</text>
        `;
    }).join('');

    const makePolyline = (arr, color) => {
        const pts = arr.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
        return `<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" />`;
    };

    const labels = months.map((m, i) =>
        `<text x="${toX(i).toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="var(--color-text-muted)">${escapeHtml(m.shortLabel)}</text>`
    ).join('');

    container.innerHTML = `
        <svg class="line-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
            ${gridLines}
            ${makePolyline(incomes, BI_COLORS.blue)}
            ${makePolyline(expenses, BI_COLORS.purple)}
            ${makePolyline(nets, BI_COLORS.orange)}
            ${labels}
        </svg>
    `;
}

// ==================== РАБОТА С ДАННЫМИ ====================

async function loadTransactions() {
    try {
        const res = await fetch(API_URL);
        if (res.status === 401) {
            window.location.href = 'login.html';
            return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        transactions = Array.isArray(data) ? data : [];
    } catch (e) {
        console.error('Ошибка загрузки транзакций с сервера:', e);
        transactions = [];
    }
}

async function addTransaction(data) {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(payload.error || 'Ошибка сохранения операции на сервере.');
    }
    transactions.unshift(payload);
    return payload;
}

async function deleteTransaction(id) {
    if (!confirm('Удалить эту операцию?')) return false;
    try {
        const res = await fetch(`${API_URL}/${encodeURIComponent(id)}`, {
            method: 'DELETE'
        });
        if (!res.ok) {
            const payload = await res.json().catch(() => ({}));
            throw new Error(payload.error || 'Ошибка удаления операции.');
        }
        transactions = transactions.filter(t => t.id !== id);
        return true;
    } catch (e) {
        console.error('Ошибка удаления транзакции:', e);
        alert(e.message || 'Не удалось удалить операцию.');
        return false;
    }
}

// ==================== РАСЧЁТЫ И УТИЛИТЫ ====================

function getMonthlySeries(count) {
    const now = new Date();
    const months = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
            year: d.getFullYear(),
            month: d.getMonth(),
            label: d.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' }),
            shortLabel: d.toLocaleDateString('ru-RU', { month: 'short' }),
            income: 0,
            expense: 0
        });
    }

    transactions.forEach(t => {
        const d = parseLocalDate(t.date);
        const slot = months.find(m => m.year === d.getFullYear() && m.month === d.getMonth());
        if (slot) {
            if (t.type === 'income') slot.income += t.amount;
            else slot.expense += t.amount;
        }
    });

    return months;
}

function setKpiProgress(barId, pctId, percent) {
    const bar = document.getElementById(barId);
    const pct = document.getElementById(pctId);
    const clamped = Math.max(0, Math.min(100, percent));
    if (bar) bar.style.width = `${clamped}%`;
    if (pct) pct.textContent = `${clamped}%`;
}

function parseLocalDate(dateStr) {
    return new Date(dateStr + 'T00:00:00');
}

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
            const d = parseLocalDate(t.date);
            return d.getMonth() === month && d.getFullYear() === year;
        })
        .reduce((sum, t) => sum + t.amount, 0);
}

function renderTransactionMarkup(t) {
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
}

function setDefaultDate(dateInput) {
    const today = new Date();
    const iso = today.getFullYear() + '-' +
                String(today.getMonth() + 1).padStart(2, '0') + '-' +
                String(today.getDate()).padStart(2, '0');
    dateInput.value = iso;
    dateInput.max = iso;
}

function updateCategories(selectEl) {
    const list = CATEGORIES[currentType];
    selectEl.innerHTML =
        '<option value="">Выберите категорию</option>' +
        list.map(c =>
            `<option value="${c.value}">${c.icon} ${c.label}</option>`
        ).join('');
}

function updateFilterCategories(selectEl) {
    let options = '<option value="all">Все категории</option>';
    if (filters.type === 'all') {
        options += '<optgroup label="Доходы">' +
            CATEGORIES.income.map(c => `<option value="${c.value}">${c.icon} ${c.label}</option>`).join('') +
            '</optgroup>';
        options += '<optgroup label="Расходы">' +
            CATEGORIES.expense.map(c => `<option value="${c.value}">${c.icon} ${c.label}</option>`).join('') +
            '</optgroup>';
    } else {
        options += CATEGORIES[filters.type]
            .map(c => `<option value="${c.value}">${c.icon} ${c.label}</option>`)
            .join('');
    }
    selectEl.innerHTML = options;
    selectEl.value = filters.category;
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

function formatCompactCurrency(amount) {
    return new Intl.NumberFormat('ru-RU', {
        maximumFractionDigits: 0
    }).format(amount) + ' ₽';
}

function formatAxisVal(val) {
    if (Math.abs(val) >= 1000) {
        return Math.round(val / 1000) + 'k';
    }
    return String(Math.round(val));
}

function formatDate(dateString) {
    const d = parseLocalDate(dateString);
    return d.toLocaleDateString('ru-RU', {
        day: '2-digit', month: '2-digit', year: 'numeric'
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function showError(errorEl, message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
}

function clearError(errorEl) {
    errorEl.textContent = '';
    errorEl.hidden = true;
}
