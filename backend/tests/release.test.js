const assert = require('node:assert/strict');
const { once } = require('node:events');
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL = 'postgresql://isolated.invalid';
process.env.FRONTEND_URL = ' https://one.example/ , https://two.example, http://insecure.example, *';
const { app } = require('../server');
const { verifyReleaseSchema } = require('../config/db');

(async () => {
  await assert.rejects(verifyReleaseSchema({query:async () => ({rows:[{factors:false,requests:true,receipts:true}]})}), /schema mismatch/);
  const server = app.listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const url = 'http://127.0.0.1:'+server.address().port;
    const get = origin => fetch(url+'/api/dashboard',{headers:origin?{origin}:{}});
    const preflight = origin => fetch(url+'/api/marketplace/purchase',{method:'OPTIONS',headers:{
      origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,idempotency-key'
    }});
    for (const origin of ['https://one.example','https://two.example']) {
      const res = await preflight(origin);
      assert.equal(res.status,204);
      assert.equal(res.headers.get('access-control-allow-origin'),origin);
      assert.equal(res.headers.get('access-control-allow-credentials'),'true');
      assert.match(res.headers.get('access-control-allow-methods'),/POST/);
      assert.match(res.headers.get('access-control-allow-headers'),/Content-Type,Authorization,Idempotency-Key/i);
      const unauthorized = await get(origin);
      assert.equal(unauthorized.status,401);
      assert.equal(unauthorized.headers.get('access-control-allow-origin'),origin);
    }
    for (const origin of ['null','https://one.example.invalid','https://one.example/path','http://localhost:3000','http://insecure.example','bad']) {
      for (const request of [get,preflight]) {
        const res = await request(origin);
        assert.equal(res.status,403);
        assert.equal(res.headers.get('access-control-allow-origin'),null);
      }
    }
    assert.equal((await get()).status,401);
    console.log('PASS production CORS, authorization and mismatched schema rejection');
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
