const crypto = require('node:crypto');
const digest = token => crypto.createHash('sha256').update(token).digest('hex');
async function isSessionCurrent(token, user) {
  const { rows } = await (await require('../config/db').getDb()).query(
    `SELECT NOT EXISTS(SELECT 1 FROM auth_revoked_tokens WHERE token_digest=$1 AND expires_at>now())
      AND COALESCE((SELECT version FROM auth_session_versions WHERE user_id=$2),0)=$3 AS valid`,
    [digest(token), user.sub, user.sv || 0]);
  return rows[0]?.valid === true;
}
async function revokeSession(token, expiry) {
  const db = await require('../config/db').getDb();
  await db.query('INSERT INTO auth_revoked_tokens(token_digest,expires_at) VALUES($1,to_timestamp($2)) ON CONFLICT(token_digest) DO NOTHING', [digest(token), expiry]);
  // Bound retained security data without requiring another scheduler/service.
  await db.query('DELETE FROM auth_revoked_tokens WHERE expires_at<=now()');
}
module.exports = { isSessionCurrent, revokeSession };
