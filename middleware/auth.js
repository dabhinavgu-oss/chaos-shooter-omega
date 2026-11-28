const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random secret of at least 32 characters.');
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d', issuer: 'chaos-shooter-omega', audience: 'cso-web' });
}

function verifyClaims(token) {
  const decoded = jwt.verify(token, JWT_SECRET, {
    issuer: 'chaos-shooter-omega',
    audience: 'cso-web',
    algorithms: ['HS256']
  });
  if (!Number.isSafeInteger(Number(decoded.id)) || Number(decoded.id) < 1) {
    throw new Error('Invalid token subject');
  }
  return { id: Number(decoded.id), username: String(decoded.username || '') };
}

function verifyToken(req, res, next) {
  const header = req.get('authorization') || '';
  const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(header);
  if (!match) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.authUser = verifyClaims(match[1]);
    req.userId = req.authUser.id;
    res.set('Cache-Control', 'no-store');
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function verifySocketToken(socket, next) {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (typeof token !== 'string' || !token) return next(new Error('Authentication required'));
  try {
    socket.data.authUser = verifyClaims(token);
    next();
  } catch {
    next(new Error('Invalid or expired token'));
  }
}

module.exports = { signToken, verifyToken, verifySocketToken };
