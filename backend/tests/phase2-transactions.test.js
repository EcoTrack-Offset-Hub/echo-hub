const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
async function run(){
 const db=new PGlite();let server;
 try{
  for(const f of fs.readdirSync(path.join(__dirname,'../migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',f),'utf8'));
  process.env.DATABASE_URL='postgresql://isolated-phase2';process.env.AUTH_JWT_SECRET='isolated-phase2-secret-of-at-least-32-characters';
  require('pg').Pool=class{query(s,a){return db.query(s,a);}async connect(){return{query:(s,a)=>db.query(s,a),release(){}};}};
  await db.query("INSERT INTO companies(id,name) VALUES('a','Phase2 A'),('b','Phase2 B')");
  await db.query("INSERT INTO offset_projects(id,name,location,country,type,standard,description,price_per_tonne,available_tco2e,lifecycle_status,registry_url,certification_evidence,certification_reviewed_at) VALUES('p','Demo project','PH','PH','Forest','Demo only','Fictional',12.5,10,'Active','https://example.test/demo','DEMO ONLY',now())");
  const {app}=require('../server');const {signToken}=require('../middleware/auth');const data=require('../config/db');server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
  const token=signToken({id:'a-user',role:'COMPANY_USER',companyId:'a'}),other=signToken({id:'b-user',role:'COMPANY_USER',companyId:'b'}),admin=signToken({id:'admin',role:'ADMIN',companyId:null});
  const buy=async(body,t=token)=>{const r=await fetch(base+'/api/marketplace/purchase',{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  const input={projectId:'p',quantityTCO2e:'1.25',idempotencyKey:'phase2-intent-1'};
  const first=await buy(input);assert.equal(first.status,200);assert.equal(first.body.data.order.total,15.94);
  assert.deepEqual((await buy({...input,quantityTCO2e:'1.250'})).body.data,first.body.data);
  assert.equal((await buy({...input,quantityTCO2e:'2'})).status,409);
  assert.equal((await buy({projectId:'p',quantityTCO2e:1})).status,400);
  assert.equal((await buy({...input,idempotencyKey:'different-intent'},admin)).status,403);
  assert.equal((await buy(input,null)).status,401);
  assert.equal((await buy({...input,quantityTCO2e:'100',idempotencyKey:'phase2-too-large'})).status,422);
  assert.equal((await buy({...input,quantityTCO2e:'0.001',idempotencyKey:'phase2-too-precise'})).status,422);
  assert.equal((await data.getCompanyPortfolio('a')).totalCreditsPurchased,1.25);
  assert.equal((await data.getTransactions('b')).length,0);
  const second=await buy(input,other);assert.equal(second.status,200);assert.notEqual(second.body.data.order.id,first.body.data.order.id);
  const before=(await db.query("SELECT available_tco2e FROM offset_projects WHERE id='p'")).rows[0].available_tco2e;
  await db.exec("CREATE FUNCTION reject_fixture_purchase() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Injected ledger failure'; END $$; CREATE TRIGGER reject_fixture_purchase BEFORE INSERT ON transactions FOR EACH ROW EXECUTE FUNCTION reject_fixture_purchase()");
  assert.equal((await buy({...input,idempotencyKey:'rollback-request'})).status,500);
  assert.equal((await db.query("SELECT available_tco2e FROM offset_projects WHERE id='p'")).rows[0].available_tco2e,before);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM purchase_requests WHERE idempotency_key='rollback-request'")).rows[0].n,0);
  console.log('PASS Phase 2: replay, normalized quantity, conflicts, per-organization keys, missing-key validation, access boundaries, inventory/portfolio and injected post-deduction ledger rollback.');
 } finally{if(server)await new Promise(r=>server.close(r));await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
