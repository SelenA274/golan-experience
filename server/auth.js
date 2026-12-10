// Password hashing with Node's built-in scrypt (no native bcrypt build needed) and simple session tokens.
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { RuleError } from './rules.js';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = scryptSync(password, salt, 64);
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

export function login(db, email, password) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email ?? '').trim().toLowerCase());
  if (!user || !verifyPassword(String(password ?? ''), user.password_hash)) throw new RuleError('invalid_credentials', 401);
  const token = randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, user.id, new Date().toISOString());
  return { token, user: publicUser(user) };
}

export function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}

/** Express middleware: attaches req.user from the Bearer token; requires one of `roles`. */
export function requireRole(db, ...roles) {
  return (req, res, next) => {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const row = token && db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token);
    if (!row) return res.status(401).json({ error: 'not_logged_in' });
    if (!roles.includes(row.role)) return res.status(403).json({ error: 'forbidden' });
    req.user = row;
    req.token = token;
    next();
  };
}
