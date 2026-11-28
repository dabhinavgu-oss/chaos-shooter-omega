const express = require('express');
const bcrypt = require('bcryptjs');
const { dbRun, dbGet } = require('../db');
const { signToken, verifyToken } = require('../middleware/auth');

const router = express.Router();

const cleanEmail = value => String(value || '').trim().toLowerCase();
const cleanUsername = value => String(value || '').trim();

router.post('/register', async (req, res) => {
  const username = cleanUsername(req.body.username);
  const email = cleanEmail(req.body.email);
  const password = String(req.body.password || '');

  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    return res.status(400).json({ error: 'Username must be 3–16 characters using letters, numbers, or underscores.' });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (password.length < 10 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be 10–128 characters.' });
  }

  try {
    const existing = await dbGet(
      'SELECT id FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?) LIMIT 1',
      [username, email]
    );
    if (existing) return res.status(409).json({ error: 'Username or email already exists.' });

    const hashed = await bcrypt.hash(password, 12);
    const result = await dbRun(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hashed]
    );
    await dbRun(
      'INSERT INTO profiles (user_id, color) VALUES (?, ?)',
      [result.lastID, '#1e90ff']
    );
    const token = signToken({ id: result.lastID, username });
    res.set('Cache-Control', 'no-store');
    res.status(201).json({ token, userId: result.lastID, username });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Username or email already exists.' });
    }
    console.error('Registration failed:', err);
    res.status(500).json({ error: 'Could not create account. Please try again.' });
  }
});

router.post('/login', async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!identifier || !password || identifier.length > 254 || password.length > 128) {
    return res.status(400).json({ error: 'Enter your username/email and password.' });
  }

  try {
    const user = await dbGet(
      'SELECT id, username, email, password FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?) LIMIT 1',
      [identifier, identifier]
    );
    const match = user ? await bcrypt.compare(password, user.password) : false;
    if (!match) return res.status(401).json({ error: 'Invalid username/email or password.' });

    const token = signToken({ id: user.id, username: user.username });
    await dbRun('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
    res.set('Cache-Control', 'no-store');
    res.json({ token, userId: user.id, username: user.username });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Could not log in. Please try again.' });
  }
});

router.get('/verify', verifyToken, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ valid: true, userId: req.authUser.id, username: req.authUser.username });
});

module.exports = router;
