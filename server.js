// server.js
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const mysql = require('mysql2/promise');

const app = express();
const PORT = 3000;

// ---------- MySQL connection pool ----------
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

// ---------- Middleware ----------
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Simple in‑memory users ----------
let users = []; // { email, password }

// register
app.post('/api/register', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }
  const exists = users.find(u => u.email === email);
  if (exists) {
    return res.status(409).json({ error: 'User already exists' });
  }
  users.push({ email, password });
  res.status(201).json({ message: 'Registered successfully' });
});

// login
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  res.json({ message: 'Login successful' });
});

// ---------- Transactions using MySQL ----------

// get all transactions for a user
app.get('/api/transactions', async (req, res) => {
  const userEmail = req.query.userEmail;
  if (!userEmail) {
    return res.status(400).json({ error: 'userEmail query is required' });
  }
  try {
    const [rows] = await pool.query(
      'SELECT * FROM transactions WHERE userEmail = ? ORDER BY date',
      [userEmail]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /api/transactions error', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// add a new transaction
app.post('/api/transactions', async (req, res) => {
  const { date, amount, type, category, description, userEmail } = req.body;

  if (!date || !amount || !type || !userEmail) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO transactions (userEmail, date, amount, type, category, description) VALUES (?, ?, ?, ?, ?, ?)',
      [userEmail, date, amount, type, category || '', description || '']
    );

    res.status(201).json({
      id: result.insertId,
      userEmail,
      date,
      amount: Number(amount),
      type,
      category: category || '',
      description: description || ''
    });
  } catch (err) {
    console.error('POST /api/transactions error', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------- Serve pages ----------
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/welcome.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'welcome.html'));
});

// ---------- Start server ----------
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});