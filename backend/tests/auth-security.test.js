const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { hashPassword, verifyPassword, signToken, requireAuth, requireAdmin } = require('../middleware/auth');
const { createLoginLimiter } = require('../middleware/loginLimiter');
process.env.AUTH_JWT_SECRET = 'isolated-security-regression-secret-at-least-32';

(async () => {
  const password = 'TestingOnly!2026';
  const hash = hashPassword(password);
  assert(verifyPassword(password, hash));
  assert(!verifyPassword('incorrect', hash));
  assert.notEqual(hashPassword(password), hash, 'Each password needs a fresh salt');
  for (const malformed of [null, '', 'scrypt$short$bad', hash + '$extra', hash.replace('scrypt$', 'bcrypt$'), hash.slice(0,-2)]) {
    assert.equal(verifyPassword(password, malformed), false, 'Malformed hashes must fail closed without throwing');
  }
  const app = express();
  const db = new (require('@electric-sql/pglite').PGlite)();
  const fs = require('node:fs'), path = require('node:path');
  for (const name of ['001_auth_company_emissions.sql','011_shared_auth_security.sql']) await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
  require('../config/db').getDb = async () => db;
  const limiter = createLoginLimiter({ limit: 2, windowMs: 60000 });
  app.post('/login', limiter, (req,res) => res.status(req.query.ok ? 200 : 401).json({success: !!req.query.ok}));
  app.get('/protected', requireAuth, requireAdmin, (req,res) => res.json({id:req.user.sub}));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base = 'http://127.0.0.1:'+server.address().port;
  try {
    // Successful logins do not consume the failed-attempt quota.
    for (let i=0;i<3;i++) assert.equal((await fetch(base+'/login?ok=1',{method:'POST'})).status,200);
    assert.equal((await fetch(base+'/login',{method:'POST'})).status,401);
    assert.equal((await fetch(base+'/login',{method:'POST'})).status,401);
    const blocked = await fetch(base+'/login',{method:'POST',headers:{'X-Forwarded-For':'203.0.113.20'}});
    assert.equal(blocked.status,429);
    assert(Number(blocked.headers.get('retry-after'))>0);
    assert(blocked.headers.get('ratelimit'));
    assert.equal((await blocked.json()).success,false);
    await limiter.resetKey('127.0.0.1');
    assert.equal((await fetch(base+'/login',{method:'POST'})).status,401);
    const claims = {sub:'real-admin',role:'ADMIN',companyId:null,exp:Math.floor(Date.now()/1000)+60};
    const forged = [
      '', 'not-a-token',
      jwt.sign(claims,'wrong-secret'),
      jwt.sign(claims,process.env.AUTH_JWT_SECRET,{algorithm:'HS384'}),
      jwt.sign({...claims,exp:1},process.env.AUTH_JWT_SECRET),
      jwt.sign({...claims,role:'SUPERUSER'},process.env.AUTH_JWT_SECRET),
      jwt.sign({...claims,sub:''},process.env.AUTH_JWT_SECRET),
      jwt.sign({...claims,companyId:'unrelated-company'},process.env.AUTH_JWT_SECRET),
      jwt.sign({sub:'admin',role:'ADMIN',companyId:null},process.env.AUTH_JWT_SECRET),
      signToken({id:'admin',role:'ADMIN',companyId:null})+'.extra',
    ];
    for(const token of forged) {
      assert.equal((await fetch(base+'/protected',{headers:{Authorization:'Bearer '+token,'x-user-id':'real-admin'}})).status,401);
    }
    const valid = await fetch(base+'/protected',{headers:{Authorization:'Bearer '+signToken({id:'real-admin',role:'ADMIN',companyId:null}),'x-user-id':'forged-admin'}});
    assert.equal(valid.status,200);
    assert.equal((await valid.json()).id,'real-admin','Spoofed identity headers must not replace verified claims');
    console.log('PASS: password salt and malformed-hash handling; login throttling/recovery; signature, expiry, algorithm and claim boundaries; spoofed identity headers.');
  } finally { await new Promise(resolve=>server.close(resolve)); await db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
