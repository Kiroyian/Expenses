const form = document.querySelector('#expense-form');
const titleInput = document.querySelector('#title');
const amountInput = document.querySelector('#amount');
const listEl = document.querySelector('#expense-list');
const totalEl = document.querySelector('#total');
const filterEl = document.querySelector('#filters');
const targetInput = document.querySelector('#monthly-target');
const warningEl = document.querySelector('#target-warning');
const progressFill = document.querySelector('#progress-fill');
const progressTrack = document.querySelector('.progress-track');
const progressLabel = document.querySelector('#progress-label');
const progressAmounts = document.querySelector('#progress-amounts');
const borrowPanel = document.querySelector('#borrow-panel');
const borrowSourceInput = document.querySelector('#borrow-source');
const borrowAmountInput = document.querySelector('#borrow-amount');
const addBorrowButton = document.querySelector('#add-borrow-btn');
const borrowSummary = document.querySelector('#borrow-summary');
const BORROW_STORAGE_KEY = 'expense_tracker_borrowed_funds';

let borrowedEntries = [];
try {
    const savedBorrowedEntries = localStorage.getItem(BORROW_STORAGE_KEY);
    borrowedEntries = savedBorrowedEntries ? JSON.parse(savedBorrowedEntries) : [];
    if (!Array.isArray(borrowedEntries)) borrowedEntries = [];
} catch {
    borrowedEntries = [];
}
let items = loadItems();
let activeFilter = 'all';

function saveItems() {
    localStorage.setItem('tracker_items', JSON.stringify(items));
}

function loadItems() {
    try {
        const savedItems = localStorage.getItem('tracker_items');
        return savedItems ? JSON.parse(savedItems) : [];
    } catch {
        return [];
    }
}

function renderItems() {
    if (!listEl) return;

    listEl.innerHTML = '';
    const visibleItems = items.filter((item) => {
        if (activeFilter === 'active') return !item.done;
        if (activeFilter === 'done') return item.done;
        return true;
    });

    visibleItems.forEach((item) => {
        const li = document.createElement('li');
        li.dataset.id = item.id;

        const title = document.createElement('span');
        title.textContent = item.title;
        if (item.done) title.classList.add('done');

        const amount = document.createElement('span');
        amount.textContent = `$${Number(item.amount).toFixed(2)}`;

        const toggleButton = document.createElement('button');
        toggleButton.type = 'button';
        toggleButton.dataset.action = 'toggle';
        toggleButton.textContent = item.done ? 'Undo' : 'Done';

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.dataset.action = 'delete';
        deleteButton.textContent = 'Delete';

        li.append(title, amount, toggleButton, deleteButton);
        listEl.appendChild(li);
    });

    const total = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
    updateTargetWarning(total);
    updateProgressBar(total);
    updateBorrowPanel(total);
}

if (form) {
    form.addEventListener('submit', (event) => {
        event.preventDefault();

        const title = titleInput?.value.trim();
        const amount = Number(amountInput?.value) || 0;
        if (!title) return;

        items.push({ id: Date.now(), title, amount, done: false });
        saveItems();
        renderItems();
        form.reset();
    });
}

if (listEl) {
    listEl.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const li = button.closest('li[data-id]');
        if (!li) return;

        const id = Number(li.dataset.id);
        if (button.dataset.action === 'toggle') {
            const item = items.find((entry) => entry.id === id);
            if (item) item.done = !item.done;
        } else if (button.dataset.action === 'delete') {
            items = items.filter((entry) => entry.id !== id);
        }

        saveItems();
        renderItems();
    });
}

if (filterEl) {
    filterEl.addEventListener('click', (event) => {
        const filter = event.target.closest('[data-filter]');
        if (!filter) return;
        activeFilter = filter.dataset.filter;
        renderItems();
    });
}

function getDaysLeftInMonth() {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return lastDay - now.getDate(); // 0 on the last day of the month
}

function updateTargetWarning(currentTotal) {
    if (!targetInput || !warningEl) return;

    const target = getEffectiveTarget();
    const daysLeft = getDaysLeftInMonth();

    if (target <= 0 || currentTotal < target) {
        warningEl.hidden = true;
        warningEl.textContent = '';
        warningEl.classList.remove('exceeded');
        return;
    }

    const timeNote = daysLeft > 0
        ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left this month`
        : 'today is the last day of the month';
    const exceeded = currentTotal > target;

    warningEl.textContent = exceeded
        ? `Warning: You have exceeded your $${target.toFixed(2)} target, with $${currentTotal.toFixed(2)} spent and ${timeNote}.`
        : `Notice: You have reached your $${target.toFixed(2)} target, with $${currentTotal.toFixed(2)} spent and ${timeNote}.`;
    warningEl.classList.toggle('exceeded', exceeded);
    warningEl.hidden = false;
}

if (targetInput) {
    const savedTarget = localStorage.getItem('monthly_target');
    if (savedTarget !== null) targetInput.value = savedTarget;

    targetInput.addEventListener('input', () => {
        localStorage.setItem('monthly_target', targetInput.value);
        const currentTotal = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        updateTargetWarning(currentTotal);
        updateProgressBar(currentTotal);
        updateBorrowPanel(currentTotal)
    });
}

function updateProgressBar(currentTotal) {
    if (!targetInput || !progressFill || !progressTrack || !progressLabel || !progressAmounts) return;

    const target = getEffectiveTarget();

    if (target <= 0) {
        progressFill.style.width = '0%';
        progressTrack.setAttribute('aria-valuenow', '0');
        progressFill.classList.remove('near-limit', 'over-limit');
        progressLabel.textContent = 'Set a target to track %';
        progressAmounts.textContent = `$${currentTotal.toFixed(2)} spent`;
        return;
    }

    const rawPercent = (currentTotal / target) * 100;
    const clampedWidth = Math.min(Math.max(rawPercent, 0), 100);

    progressFill.style.width = `${clampedWidth}%`;
    progressTrack.setAttribute('aria-valuenow', String(clampedWidth));
    progressFill.classList.toggle('over-limit', rawPercent > 100);
    progressFill.classList.toggle('near-limit', rawPercent >= 80 && rawPercent <= 100);

    progressLabel.textContent = `${rawPercent.toFixed(1)}% of target used`;
    progressAmounts.textContent = `$${currentTotal.toFixed(2)} / $${target.toFixed(2)}`;
}


function getTotalBorrowed() {
    return borrowedEntries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
}

function getEffectiveTarget() {
    const target = Number(targetInput?.value) || 0;
    return target > 0 ? target + getTotalBorrowed() : 0;
}

function savedBorrowed() {
    localStorage.setItem(BORROW_STORAGE_KEY, JSON.stringify(borrowedEntries));
}

function updateBorrowPanel(currentTotal) {
    if (!borrowPanel || !targetInput) return;

    const target = Number(targetInput.value) || 0;
    const totalBorrowed = getTotalBorrowed();
    const shouldShow = target > 0 && (currentTotal >= target || totalBorrowed > 0);
    borrowPanel.classList.toggle('hidden', !shouldShow);

    if (borrowSummary && totalBorrowed > 0) {
        const latest = borrowedEntries[borrowedEntries.length - 1];
        const effectiveLimit = target + totalBorrowed;
        borrowSummary.textContent = `Borrowed so far: $${totalBorrowed.toFixed(2)} (latest: $${Number(latest.amount).toFixed(2)} from ${latest.source}). New effective limit: $${effectiveLimit.toFixed(2)}.`;
    } else if (borrowSummary) {
        borrowSummary.textContent = '';
    }
}

if (addBorrowButton) addBorrowButton.addEventListener('click', () => {
    const amount = Number(borrowAmountInput.value);
    if (!Number.isFinite(amount) || amount <= 0) return;

    borrowedEntries.push({
        source: borrowSourceInput.value,
        amount,
        date: new Date().toISOString().slice(0, 10),
    });

    savedBorrowed();
    borrowAmountInput.value = '';
    const currentTotal = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    updateTargetWarning(currentTotal);
    updateProgressBar(currentTotal);
    updateBorrowPanel(currentTotal);
});

renderItems();