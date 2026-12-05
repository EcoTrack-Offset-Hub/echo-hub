// Authentication helpers: password hashing and signed Bearer-token checks.
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const TOKEN_TTL_SECONDS = 60 * 60 * 8;
// Read the signing secret only on the server and reject weak configuration.
const secret = () => {
  if (!process.env.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET.length < 32) {
    throw new Error("AUTH_JWT_SECRET must be set to a value of at least 32 characters.");
  }
  return process.env.AUTH_JWT_SECRET;
};

// Store passwords as scrypt$salt$hash; never store plain-text passwords.
function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const digest = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${digest}`;
}
// Compare a login password with its stored scrypt hash.
function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 1024) return false;
  const [scheme, salt, digest, extra] = String(stored).split("$");
  if (scheme !== 'scrypt' || extra !== undefined || !/^[a-f0-9]{32}$/i.test(salt || '') || !/^[a-f0-9]{128}$/i.test(digest || '')) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(actual, Buffer.from(digest, "hex"));
  } catch { return false; }
}
function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

// Create the signed token returned after successful login.
function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: user.id, email: user.email, role: user.role, companyId: user.companyId, sv: user.sessionVersion || 0, jti: crypto.randomUUID(), iat: now, exp: now + TOKEN_TTL_SECONDS };
  const body = `${base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64url(JSON.stringify(payload))}`;
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}
// Verify token structure, signature, and expiry before trusting its user claims.
function verifyToken(token) {
  try {
    const payload = jwt.verify(String(token || ''), secret(), { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || typeof payload.sub !== 'string' || !payload.sub.trim() || !Number.isFinite(payload.exp)) return null;
    if (!['ADMIN', 'COMPANY_USER'].includes(payload.role)) return null;
    if (payload.role === 'COMPANY_USER' && (typeof payload.companyId !== 'string' || !payload.companyId.trim())) return null;
    if (payload.role === 'ADMIN' && payload.companyId != null) return null;
    if (payload.sv !== undefined && (!Number.isSafeInteger(payload.sv) || payload.sv < 0)) return null;
    return payload;
  } catch { return null; }
}
// Express middleware used by every protected API route.
async function requireAuth(req, res, next, { allowInactiveCompany = false } = {}) {
  try {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    const user = verifyToken(token);
    if (!user) return res.status(401).json({ success: false, error: "Authentication is required." });
    if (!(await require('../services/authSessions').isSessionCurrent(token, user))) return res.status(401).json({ success: false, error: 'Your session has ended. Sign in again.' });
    if (user.role === 'COMPANY_USER' && !allowInactiveCompany) {
      const db = await require('../config/db').getDb();
      const { rows } = await db.query('SELECT status FROM companies WHERE id=$1', [user.companyId]);
      if (!rows.length || rows[0].status !== 'Active') return res.status(403).json({ success: false, error: 'This company account is inactive or no longer exists.' });
    }
    req.user = user;
    req.authToken = token;
    next();
  } catch {
    return res.status(503).json({success:false,error:"Session verification is temporarily unavailable. Try again shortly."});
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({ success: false, error: "Forbidden: Admin access required." });
  }
  next();
}

module.exports = { hashPassword, verifyPassword, signToken, requireAuth, requireAdmin };
