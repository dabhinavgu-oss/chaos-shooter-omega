const { dbRun, dbGet, dbAll } = require('../db');

const MAPS = [
  ['delta', 'Crimson Delta', 12345],
  ['frost', 'Frost Haven', 23456],
  ['inferno', 'Inferno Peaks', 34567],
  ['void', 'Void Canyon', 45678],
  ['sanctuary', 'Sanctuary', 56789],
  ['neon', 'Neon Foundry', 67890],
  ['ruins', 'Ancient Ruins', 78901],
  ['harbor', 'Storm Harbor', 89012],
  ['mine', 'Blackrock Mine', 90123],
  ['lab', 'Omega Lab', 11223],
  ['swamp', 'Rotten Swamp', 22334],
  ['sky', 'Sky Citadel', 33445],
].map(([id, name, seed]) => ({ id, name, seed, mode: 'both' }));

class MapManager {
  constructor() {
    this.activeMaps = {};
  }

  async initializeMaps() {
    for (const map of MAPS) {
      await dbRun(
        'INSERT OR IGNORE INTO maps (id, name, seed, mode) VALUES (?, ?, ?, ?)',
        [map.id, map.name, map.seed, map.mode]
      );
    }
  }

  async getAllMaps() {
    return dbAll('SELECT * FROM maps ORDER BY name ASC');
  }

  // One current vote per player per session. Changing a vote replaces it.
  async voteForMap(sessionId, userId, mapId) {
    const selected = MAPS.find(map => map.id === String(mapId));
    if (!selected) throw new Error('Unknown map.');
    await dbRun(
      'DELETE FROM map_votes WHERE session_id = ? AND user_id = ?',
      [sessionId, userId]
    );
    return dbRun(
      'INSERT INTO map_votes (session_id, user_id, map_id) VALUES (?, ?, ?)',
      [sessionId, userId, selected.id]
    );
  }

  async getVoteCounts(sessionId) {
    const rows = await dbAll(
      'SELECT map_id, COUNT(*) AS votes FROM map_votes WHERE session_id = ? GROUP BY map_id',
      [sessionId]
    );
    return Object.fromEntries(rows.map(row => [row.map_id, Number(row.votes)]));
  }

  async getWinningMap(sessionId) {
    // MAX(voted_at) is when a map reached its final vote count. For equal
    // counts, the map that reached that count first wins the tie.
    const winner = await dbGet(
      `SELECT map_id, COUNT(*) AS votes, MAX(voted_at) AS reached_at
       FROM map_votes
       WHERE session_id = ?
       GROUP BY map_id
       ORDER BY COUNT(*) DESC, MAX(voted_at) ASC, map_id ASC
       LIMIT 1`,
      [sessionId]
    );
    if (!winner) {
      const maps = await this.getAllMaps();
      return maps[0] || null;
    }
    return dbGet('SELECT * FROM maps WHERE id = ?', [winner.map_id]);
  }
}

module.exports = { MapManager, MAPS };
