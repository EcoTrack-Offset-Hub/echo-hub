const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path');
async function run(){
 const db=new PGlite();let server;
 try {
  for(const f of fs.readdirSync(path.join(__dirname,'../migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',f),'utf8'));
  process.env.DATABASE_URL='postgresql://isolated-phase1';process.env.AUTH_JWT_SECRET='isolated-phase1-secret-at-least-32-characters';
  require('pg').Pool=class{query(s,a){return db.query(s,a);}async connect(){return{query:(s,a)=>db.query(s,a),release(){}};}};
  const data=require('../config/db');const {calculateEmissions}=require('../services/calculationEngine');
  await data.verifyReleaseSchema(db);
  await db.query("INSERT INTO companies(id,name) VALUES('p1-a','Phase1 A'),('p1-b','Phase1 B')");
  const factor=(await db.query("INSERT INTO emission_factor_versions(category,factor,unit,methodology,standard,default_scope) VALUES('Purchased Electricity',0.42,'kg CO2e/kWh','Illustrative','Test','Scope 2') RETURNING id")).rows[0].id;
  for(const [id,company,month,quantity] of [['jan','p1-a','2026-01','1000'],['mar','p1-a','2026-03','2000'],['zero','p1-a','2026-02','0.00000001'],['other','p1-b','2026-01','9000']]){
   const calc=calculateEmissions({category:'Purchased Electricity',unit:'kWh',consumption:quantity,reportingPeriod:month,facility:'HQ'},{factor:'0.42',unit:'kg CO2e/kWh',defaultScope:'Scope 2',id:factor,methodology:'Fixture'});
   await data.insertEmissionRecord({id,companyId:company,date:month+'-01',activity:id,scope:'Scope 2',category:'Purchased Electricity',quantity:quantity+' kWh',emissions:calc.resultKgExact+' kg CO2e',status:'Pending'},calc);
  }
  const {monthlyHistory}=require('../services/emissionsHistory');
  const history=await monthlyHistory(await data.getDb(),'p1-a',{month:'2026-04',range:'6M'});
  const jan=history.series.find(p=>p.period==='2026-01');assert.equal(jan.emissionsExact,'0.42');
  const feb=history.series.find(p=>p.period==='2026-02');assert.equal(feb.hasData,true);assert.equal(feb.emissionsExact,'0');
  assert.equal(history.series.find(p=>p.period==='2026-04').hasData,false);
  assert.deepEqual((await data.getDashboardData('p1-a','April 2026','6M')).trend,history.series);
  assert.equal((await monthlyHistory(await data.getDb(),'p1-a',{month:'2026-04',range:'3M',facility:'Unknown'})).series.every(p=>!p.hasData),true);
  assert.equal((await data.getAllEmissions({companyId:'p1-a',fromMonth:'2026-03',toMonth:'2026-03'})).length,1);
  const tiny=calculateEmissions({category:'Purchased Electricity',consumption:'0.12345678',unit:'MWh'});assert.equal(tiny.resultKgExact,'51.8518476');assert.match(tiny.factorMetadata.verificationStatus,/ILLUSTRATIVE/);
  for(const value of ['-1','0','NaN','Infinity','1.000000001','1000000000000'])assert.throws(()=>calculateEmissions({category:'Purchased Electricity',consumption:value,unit:'kWh'}));
  assert.throws(()=>calculateEmissions({category:'Purchased Electricity',consumption:'1',unit:'L'}));
  await db.query('UPDATE emission_factor_versions SET active=false WHERE id=$1',[factor]);
  await db.query("INSERT INTO emission_factor_versions(category,factor,unit,methodology,standard,default_scope) VALUES('Purchased Electricity',0.9,'kg CO2e/kWh','New fixture','Test','Scope 2')");
  assert.equal((await data.getAllEmissions({companyId:'p1-a',record:'jan'}))[0].calculationDetails.conversionFactorExact,'0.42');
  const {app}=require('../server');server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const token=require('../middleware/auth').signToken({id:'phase1',role:'COMPANY_USER',companyId:'p1-a'});const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(base+'/api/emissions/history?companyId=p1-b',{headers:{Authorization:'Bearer '+token}})).status,403);
  assert.equal((await fetch(base+'/api/emissions/history')).status,401);
  assert.equal((await fetch(base+'/api/emissions/history?month=2026-13',{headers:{Authorization:'Bearer '+token}})).status,400);
  for(const uri of ['/api/emissions?fromMonth=bad','/api/emissions?fromMonth=2026-03&toMonth=2026-01','/api/emissions/history?fromMonth=2026-03&toMonth=2026-01'])assert.equal((await fetch(base+uri,{headers:{Authorization:'Bearer '+token}})).status,400);
  assert.equal((await fetch(base+'/api/emissions/other',{method:'DELETE',headers:{Authorization:'Bearer '+token}})).status,403);
  assert.equal((await fetch(base+'/api/emissions/zero',{method:'DELETE',headers:{Authorization:'Bearer '+token}})).status,200);
  assert.equal((await data.getAllEmissions({companyId:'p1-a',record:'zero'})).length,0);
  for(const [month,end]of [['2024-02','2024-02-29'],['2025-02','2025-02-28'],['2026-04','2026-04-30'],['2026-12','2026-12-31']]){const r=await fetch(base+'/api/reports?month='+month,{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,200);assert.equal((await r.json()).data.period.to,end);}
  console.log('PASS Phase 1: monthly SQL/dashboard agreement, UTC order, zero vs missing, filters, tenant boundaries, decimals, conversions and historical factor snapshots.');
 } finally {if(server)await new Promise(r=>server.close(r));await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
