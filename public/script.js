const API_BASE = 'http://localhost:3000';

// ---------- helpers for per‑user localStorage ----------
function getCurrentUserEmail() {
  return localStorage.getItem('loginEmail') || '';
}
function uKey(key) {
  const email = getCurrentUserEmail() || 'guest';
  return email + '_' + key;
}

// ===================================================
//                AUTH: SIGN UP & LOGIN
// ===================================================

const registerForm = document.getElementById('registerForm');
const loginForm    = document.getElementById('loginForm');
const logoutBtn    = document.getElementById('logoutBtn');

if (registerForm) {
  registerForm.addEventListener('submit', function (e) {
    e.preventDefault();

    const name   = document.getElementById('regFullName').value.trim();
    const email  = document.getElementById('regEmail').value.trim();
    const phone  = document.getElementById('regPhone').value.trim();
    const dob    = document.getElementById('regDob').value;
    const gender = document.getElementById('regGender').value;
    const pass   = document.getElementById('regPassword').value.trim();

    if (!name || !email || !phone || !dob || !gender || !pass) {
      alert('Please fill all fields.');
      return;
    }

    localStorage.setItem('registeredEmail', email);
    localStorage.setItem('registeredPass', pass);
    localStorage.setItem('registeredName', name);

    alert('Registered successfully. Please login.');
    window.location = 'index.html';
  });
}

if (loginForm) {
  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();

    const u = document.getElementById('loginUsername').value.trim();
    const p = document.getElementById('loginPassword').value.trim();

    const ru = localStorage.getItem('registeredEmail');
    const rp = localStorage.getItem('registeredPass');

    if (u === ru && p === rp) {
      localStorage.setItem('loggedIn', 'true');
      localStorage.setItem('loginUser', localStorage.getItem('registeredName') || u);
      localStorage.setItem('loginEmail', u);
      window.location = 'welcome.html';
    } else {
      alert('Wrong email or password.');
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', function (e) {
    e.preventDefault();
    localStorage.removeItem('loggedIn');
    localStorage.removeItem('loginUser');
    localStorage.removeItem('loginEmail');
    alert('You have been logged out successfully.');
    window.location = 'index.html';
  });
}

// session guard
const publicPages = ['index.html', 'register.html'];
const currentPage = window.location.pathname.split('/').pop() || 'index.html';
if (!publicPages.includes(currentPage)) {
  if (localStorage.getItem('loggedIn') !== 'true') {
    window.location = 'index.html';
  }
}

// ===================================================
//                    WELCOME QUOTES
// ===================================================

const quotes = [
  'Budgeting is the first step toward financial freedom.',
  'Every rupee saved today grows into wealth tomorrow.',
  'Track your expenses and your money will obey you.',
  'Small savings every day make a big difference.',
  'A goal without a budget is just a wish.',
  'Control your money, or it will control you.'
];

function showRandomQuote() {
  const box = document.getElementById('quoteBox');
  const nameSpan = document.getElementById('welcomeusername');
  if (!box) return;

  const q = quotes[Math.floor(Math.random() * quotes.length)];
  box.textContent = q;
  if (nameSpan) {
    const u = localStorage.getItem('loginUser') || 'User';
    nameSpan.textContent = u;
  }
}

if (document.getElementById('quoteBox')) {
  showRandomQuote();  // quote on welcome page [web:333]
}

// ===================================================
//                  BUDGET & REMAINING
// ===================================================

const budgetForm    = document.getElementById('budget-form');
const budgetMessage = document.getElementById('budgetMessage');

function updateRemainingFromStorage(totalExpenses = null) {
  const income = Number(localStorage.getItem(uKey('monthlyIncome')) || 0);
  const budget = Number(localStorage.getItem(uKey('monthlyBudget')) || 0);
  let spent    = Number(localStorage.getItem(uKey('totalExpenses')) || 0);

  if (totalExpenses !== null) {
    spent = totalExpenses;
    localStorage.setItem(uKey('totalExpenses'), String(spent));
  }

  const remaining = budget - spent;

  if (budgetMessage) {
    budgetMessage.textContent =
      `Income: ₹${income.toFixed(2)} | Budget: ₹${budget.toFixed(2)} | ` +
      `Spent: ₹${spent.toFixed(2)} | Remaining: ₹${remaining.toFixed(2)}`;
  }
}

// clear current user’s data for new month
async function resetAllDataForNewBudget() {
  const email = getCurrentUserEmail();
  localStorage.setItem(uKey('totalExpenses'), '0');

  try {
    await fetch(`${API_BASE}/api/transactions/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userEmail: email })
    });                                                   
  } catch (err) {
    console.warn('Backend reset failed:', err.message);
  }
}

if (budgetForm) {
  budgetForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    const income = Number(document.getElementById('monthlyIncome').value || 0);
    const budget = Number(document.getElementById('monthlyBudget').value || 0);

    if (!income || !budget) {
      alert('Please enter both income and budget.');
      return;
    }

    localStorage.setItem(uKey('monthlyIncome'), String(income));
    localStorage.setItem(uKey('monthlyBudget'), String(budget));

    await resetAllDataForNewBudget();

    alert('Budget saved successfully for a new month.');
    updateRemainingFromStorage(0);
  });

  updateRemainingFromStorage();
}

// will a new expense exceed this user’s budget?
function willExceedBudget(newExpenseAmount) {
  const budget = Number(localStorage.getItem(uKey('monthlyBudget')) || 0);
  const currentSpent = Number(localStorage.getItem(uKey('totalExpenses')) || 0);
  if (!budget) return false;
  return currentSpent + newExpenseAmount > budget;
}

// ===================================================
//          TRANSACTIONS, TABLE, PIE CHART
// ===================================================

const addTxnForm     = document.getElementById('transaction-form');
const recentTxBody   = document.getElementById('recentTxBody');
const pieCanvas      = document.getElementById('pieChart');
const categoryLegend = document.getElementById('categoryLegend');

async function fetchTransactions() {
  const email = getCurrentUserEmail();
  const url = `${API_BASE}/api/transactions?userEmail=${encodeURIComponent(email)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch transactions');
  return await res.json();                                   
}

function formatDate(isoDate) {
  const d = new Date(isoDate);
  const day   = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year  = d.getFullYear();
  return `${day}-${month}-${year}`;
}

async function loadRecentTransactions() {
  if (!recentTxBody) return;

  const txns = await fetchTransactions();
  recentTxBody.innerHTML = '';

  txns.slice(-10).reverse().forEach(t => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${formatDate(t.date)}</td>
      <td>${t.description || ''}</td>
      <td>${t.category || ''}</td>
      <td>₹${Number(t.amount).toFixed(2)}</td>
      <td>${t.type === 'expense' ? 'Yes' : ''}</td>
    `;
    recentTxBody.appendChild(row);
  });

  const totalExpenses = txns
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0);
  updateRemainingFromStorage(totalExpenses);
}

async function drawPieChart() {
  if (!pieCanvas || !categoryLegend) return;

  const txns = await fetchTransactions();
  const ctx = pieCanvas.getContext('2d');

  const allCategories = ['Rent', 'Food', 'Transport', 'Entertainment', 'Healthcare', 'Shopping', 'Utilities', 'Other'];
  const byCat = {};
  allCategories.forEach(c => byCat[c] = 0);

  txns.forEach(t => {
    if (t.type !== 'expense') return;
    const cat = allCategories.includes(t.category) ? t.category : 'Other';
    byCat[cat] += Number(t.amount);
  });

  const labels = allCategories;
  const values = labels.map(c => byCat[c]);
  const total  = values.reduce((a, b) => a + b, 0) || 1;

  const colors = ['#ff6384', '#36a2eb', '#ffce56', '#8bc34a', '#ff9800', '#9c27b0', '#00bcd4', '#795548'];

  let startAngle = 0;
  ctx.clearRect(0, 0, pieCanvas.width, pieCanvas.height);
  labels.forEach((label, i) => {
    const sliceAngle = 2 * Math.PI * (values[i] / total);
    ctx.beginPath();
    ctx.moveTo(pieCanvas.width / 2, pieCanvas.height / 2);
    ctx.arc(
      pieCanvas.width / 2,
      pieCanvas.height / 2,
      Math.min(pieCanvas.width, pieCanvas.height) / 2 - 5,
      startAngle,
      startAngle + sliceAngle
    );
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    startAngle += sliceAngle;
  });

  categoryLegend.innerHTML = '';
  labels.forEach((label, i) => {
    const value = values[i];
    if (!value) return;
    const percent = ((value / total) * 100).toFixed(1);

    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.alignItems = 'center';
    li.style.marginBottom = '4px';

    const box = document.createElement('span');
    box.style.display = 'inline-block';
    box.style.width = '12px';
    box.style.height = '12px';
    box.style.marginRight = '6px';
    box.style.borderRadius = '2px';
    box.style.backgroundColor = colors[i % colors.length];

    const text = document.createElement('span');
    text.textContent = `${label} - ₹${value.toFixed(2)} (${percent}%)`;

    li.appendChild(box);
    li.appendChild(text);
    categoryLegend.appendChild(li);
  });
}

// Add Transaction
if (addTxnForm) {
  addTxnForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const date        = document.getElementById('txnDate').value;
    const description = document.getElementById('txnDesc').value;
    const category    = document.getElementById('txnCat').value;
    const amount      = parseFloat(document.getElementById('txnAmount').value);
    const email       = getCurrentUserEmail();

    if (!date || !category || !amount || amount <= 0) {
      alert('Please fill all fields correctly.');
      return;
    }

    if (!email) {
      alert('User not logged in.');
      return;
    }

    if (willExceedBudget(amount)) {
      alert('Warning: This transaction will exceed your monthly budget!');
    }

    try {
      const res = await fetch(`${API_BASE}/api/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          amount,
          type: 'expense',
          category,
          description,
          userEmail: email
        })
      });

      if (!res.ok) {
        alert('Error saving transaction. Status: ' + res.status);
        return;
      }

      alert('Transaction added successfully.');
      addTxnForm.reset();
      window.location = 'transactions.html';
    } catch (err) {
      alert('Could not connect to server: ' + err.message);
    }
  });
}

// Load data on Transactions page
window.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadRecentTransactions();
    await drawPieChart();
  } catch (err) {
    // ignore on non-transactions pages
  }
});