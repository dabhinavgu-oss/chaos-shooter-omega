const express = require('express');
const { dbRun, dbGet, dbAll } = require('../db');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

// A logged-in player can only retrieve their own private account profile.
router.get('/profile/:userId', verifyToken, async (req, res) => {
  if (Number(req.params.userId) !== req.userId) {
    return res.status(403).json({ error: 'You can only view your own account profile.' });
  }
  try {
    const user = await dbGet('SELECT id, username, created_at FROM users WHERE id = ?', [req.userId]);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const profile = await dbGet(
      'SELECT color, bio, total_wins, total_kills, total_score, total_games FROM profiles WHERE user_id = ?',
      [req.userId]
    );
    res.set('Cache-Control', 'no-store');
    res.json({ ...user, ...(profile || {}) });
  } catch (err) {
    console.error('Profile read failed:', err);
    res.status(500).json({ error: 'Could not load profile.' });
  }
});

router.post('/profile/update', verifyToken, async (req, res) => {
  const color = req.body.color;
  const bio = req.body.bio;
  if (color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(String(color))) {
    return res.status(400).json({ error: 'Color must be a six-digit hex color.' });
  }
  if (bio !== undefined && (typeof bio !== 'string' || bio.length > 160)) {
    return res.status(400).json({ error: 'Bio must be 160 characters or fewer.' });
  }

  try {
    if (color !== undefined) await dbRun('UPDATE profiles SET color = ? WHERE user_id = ?', [color, req.userId]);
    if (bio !== undefined) await dbRun('UPDATE profiles SET bio = ? WHERE user_id = ?', [bio, req.userId]);
    res.json({ success: true });
  } catch (err) {
    console.error('Profile update failed:', err);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

router.get('/leaderboard', async (req, res) => {
  try {
    const leaderboard = await dbAll(
      `SELECT u.username, p.total_wins, p.total_kills, p.total_score, p.total_games
       FROM profiles p
       JOIN users u ON p.user_id = u.id
       ORDER BY p.total_score DESC LIMIT 100`
    );
    res.json(leaderboard);
  } catch (err) {
    console.error('Leaderboard read failed:', err);
    res.status(500).json({ error: 'Could not load leaderboard.' });
  }
});

// Stats cannot safely be accepted from a browser: the client can forge every value.
// Re-enable this only when the server records and validates completed match results.
router.post('/stats/record', verifyToken, (req, res) => {
  res.status(403).json({ error: 'Match statistics are recorded by the game server only.' });
});

module.exports = router;
