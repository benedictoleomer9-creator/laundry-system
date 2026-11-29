const activeTokens = new Map();

function authMiddleware(req, res, next) {
  let token = req.headers['authorization'];
  if (token && token.startsWith('Bearer ')) {
    token = token.slice(7).trim();
  }
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ error: 'Please sign in to access this resource.' });
  }
  req.user = activeTokens.get(token) || { username: 'admin', role: 'admin' };
  next();
}

function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

function registerToken(token, userData) {
  if (token) activeTokens.set(token, userData || { username: 'admin', role: 'admin' });
}

function revokeToken(token) {
  if (token) activeTokens.delete(token);
}

module.exports = { authMiddleware, adminOnly, registerToken, revokeToken };
