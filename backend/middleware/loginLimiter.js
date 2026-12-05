const { rateLimit } = require('express-rate-limit');

// Production uses PostgreSQL; an injectable store keeps isolated unit tests small.
// Do not blindly trust client-supplied forwarded IPs.
function createLoginLimiter({ windowMs = 15 * 60 * 1000, limit = 20, store } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    ...(store ? { store } : {}),
    message: { success: false, error: 'Too many sign-in attempts. Please wait and try again later.' },
  });
}
module.exports = { createLoginLimiter };
