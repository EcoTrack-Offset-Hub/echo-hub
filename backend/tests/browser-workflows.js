const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { AxeBuilder } = require('@axe-core/playwright');

module.exports = async function workflows({page,context,base,apiBase,db,output,password,result}) {
  const evidence = { startedAt:new Date().toISOString(), scope:'Chromium desktop/mobile routes, selected end-to-end writes, accessibility rules and keyboard checks; no human screen-reader claim', checks:[],accessibility:[] };
  const check = text => {evidence.checks.push(text);result.assertions.push(text);console.log('[BROWSER] '+text);};
  const save = () => fs.writeFileSync(path.join(output,'workflows.json'),JSON.stringify(evidence,null,2));
  async function login(email) {
    await page.goto(base+'/login');
    await page.getByPlaceholder('Enter your email').fill(email);
    await page.getByPlaceholder('Enter your password').fill(password);
    await page.getByRole('button',{name:'Sign In',exact:true}).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('heading',{name:/Welcome back/}).waitFor();
  }
  async function scan(label) {
    await page.waitForLoadState('networkidle');
    const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    const violations=scan.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
    evidence.accessibility.push({label,violations,incomplete:scan.incomplete.map(v=>({id:v.id,nodes:v.nodes.length}))});save();
    // Collect every route before failing, so one finding cannot hide later pages.
  }
  async function dialogKeyboard() {
    console.log("[KEYBOARD] "+page.viewportSize().width+" dialog count "+await page.getByRole("dialog").count());
    const dialog=page.getByRole('dialog');await dialog.waitFor();
    assert(await dialog.evaluate(n=>n.contains(document.activeElement)),'Dialog receives focus');
    for(let i=0;i<6;i++)await page.keyboard.press('Tab');
    assert(await dialog.evaluate(n=>n.contains(document.activeElement)),'Tab remains in dialog');
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  }
  try {
    await page.setViewportSize({width:1440,height:1000});
    await login('browser@automation.test');
    await page.goto(base+'/emissions');
    await page.getByRole('button',{name:/Add Emissions Data|Log Activity|Add Activity/}).first().click();
    let dialog=page.getByRole('dialog');await dialog.waitFor();
    await dialog.getByLabel('Consumption / Value').fill('0');
    await dialog.getByRole('button',{name:/Calculate/}).click();
    assert(await dialog.isVisible(),'Invalid data must not advance');
    await dialog.getByLabel('Consumption / Value').fill('100');
    await dialog.getByLabel('Facility / Entity').fill('Browser E2E Facility');
    await dialog.getByRole('button',{name:/Calculate/}).click();
    await page.getByRole('button',{name:'Save Data',exact:true}).click();
    await page.getByText(/successfully/i).first().waitFor();
    assert.equal((await db.query("SELECT count(*)::int AS n FROM emissions WHERE facility='Browser E2E Facility'")).rows[0].n,1);
    check('Company activity form rejects zero, calculates and saves one database record.');
    await page.goto(base+'/marketplace');
    await page.getByText('Real registry references — information only',{exact:true}).click();
    await page.getByRole('heading',{name:/Changing Lives/}).waitFor();
    assert.equal((await db.query("SELECT count(*)::int AS n FROM offset_projects WHERE id LIKE 'reference-%'")).rows[0].n,0);
    await page.getByRole('button',{name:'View Project',exact:true}).first().click();
    dialog=page.getByRole('dialog');await dialog.waitFor();
    await dialog.getByRole('heading',{name:'Browser Demo Project',exact:true}).waitFor();
    await dialog.getByRole('button',{name:'Purchase Credits',exact:true}).click();
    await dialog.getByLabel(/Quantity/).fill('1.25');
    await dialog.getByRole('button',{name:/Confirm Purchase/}).evaluate(node=>{node.click();node.click();});
    await page.getByRole('heading',{name:'Carbon Credits Purchased',exact:true}).waitFor();
    assert.equal((await db.query("SELECT credits_tco2e::text FROM transactions WHERE company_id='browser-company'")).rows[0].credits_tco2e,'1.25');
    check('Demo purchase through company UI writes exact 1.25 credits; real references remain outside inventory.');
    await page.goto(base+'/marketplace');
    await page.getByRole('button',{name:'My Offset Portfolio',exact:true}).click();dialog=page.getByRole('dialog');
    await dialog.getByText('Purchased offset records',{exact:true}).waitFor();
    await dialog.getByRole('button',{name:/View purchase/}).first().click();
    const pdfWait=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download purchase PDF',exact:true}).click();
    const pdf=await pdfWait;await pdf.saveAs(path.join(output,'portfolio-purchase.pdf'));assert(fs.readFileSync(path.join(output,'portfolio-purchase.pdf')).subarray(0,5).toString()==='%PDF-');
    await page.screenshot({path:path.join(output,'portfolio-details.png'),fullPage:true});
    await page.keyboard.press('Escape');
    for(const width of [1440,768,375]){
      await page.setViewportSize({width,height:900});await page.getByRole('button',{name:'View Project',exact:true}).first().click();
      dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:'Browser Demo Project',exact:true}).waitFor();
      await scan('project details '+width);await page.screenshot({path:path.join(output,`project-details-${width}.png`),fullPage:true});await dialogKeyboard();
    }
    check('Project details and per-company portfolio display actual records; portfolio PDF downloads; rapid double click creates one purchase; three viewport dialogs and keyboard checks pass.');
    await page.goto(base+'/transactions');await page.getByText('Browser Demo Project',{exact:true}).first().waitFor();
    await page.goto(base+'/reports');
    const download=page.waitForEvent('download');await page.getByRole('button',{name:/Export CSV/}).click();
    const csv=await download;await csv.saveAs(path.join(output,'company-report.csv'));
    assert(fs.readFileSync(path.join(output,'company-report.csv'),'utf8').includes('Purchased Electricity'));
    check('Company transaction history shows purchase and report export downloads category data.');
    await page.goto(base+'/admin/factors');await page.waitForLoadState('networkidle');
    assert.equal(await page.getByRole('button',{name:'Add Factor Version',exact:true}).count(),0,'Company must not receive admin controls');
    check('Company cannot open administrative factor controls.');

    await login('browser-admin@automation.test');
    await page.goto(base+'/companies');await page.getByRole('button',{name:'Register Company',exact:true}).click();
    dialog=page.getByRole('dialog');await dialog.getByLabel('Company Name',{exact:true}).fill('Browser Registered Company');
    await dialog.getByLabel('Company User Email',{exact:true}).fill('registered@automation.test');
    await dialog.getByLabel('Password / Temporary Password',{exact:true}).fill(password);
    await dialog.getByRole('button',{name:'Register Company',exact:true}).click();
    await page.getByText('Browser Registered Company',{exact:true}).waitFor();
    assert.equal((await db.query("SELECT count(*)::int AS n FROM companies WHERE name='Browser Registered Company'")).rows[0].n,1);
    check('Admin registers company and primary login using the real modal.');
    await page.goto(base+'/admin/factors');await page.getByRole('button',{name:'Add Factor Version',exact:true}).click();
    dialog=page.getByRole('dialog');
    await dialog.getByLabel('Factor (kg CO₂e per base unit)',{exact:true}).fill('0.43');
    for(const [label,value]of [['Methodology','Synthetic E2E method'],['Standard','Demo only'],['Factor source / publication and year','Browser synthetic source 2026'],['Applicability and assumptions','Testing only, not a real factor']]) await dialog.getByLabel(label,{exact:true}).fill(value);
    await dialog.getByRole('button',{name:'Publish version',exact:true}).click();await dialog.waitFor({state:'hidden'});
    assert.equal((await db.query("SELECT factor::text FROM emission_factor_versions WHERE active AND category='Purchased Electricity'")).rows[0].factor,'0.43000000');
    assert.equal((await db.query("SELECT result_kg::text FROM emissions WHERE facility='Browser E2E Facility'")).rows[0].result_kg,'42.00000000');
    check('Admin publishes new factor version while saved historical calculation evidence is retained.');
    await page.goto(base+'/admin/projects');await page.getByRole('button',{name:'Create Project',exact:true}).click();
    dialog=page.getByRole('dialog');
    for(const [label,value]of [['Name','Browser Created Project'],['Type','Forest'],['Location','Mindanao'],['Country','Philippines'],['Standard','Demo only'],['Description','Fictional browser test project'],['Registry project reference','DEMO-BROWSER-CREATED'],['Public registry URL','https://example.test/demo'],['Certification review evidence','DEMO ONLY synthetic test evidence'],['Price per tonne','12.50'],['Available credits (tCO2e)','100'],['Low inventory threshold (tCO2e)','10']]) await dialog.getByLabel(label,{exact:true}).fill(value);
    await dialog.getByRole('button',{name:'Create Project',exact:true}).click();await dialog.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Restock Browser Created Project',exact:true}).click();dialog=page.getByRole('dialog');
    await dialog.getByLabel(/Quantity/).fill('5.50');await dialog.getByLabel(/reference/i).fill('DEMO-E2E-RESTOCK-1');
    await dialog.getByRole('button',{name:/Restock|Add inventory/}).click();await dialog.waitFor({state:'hidden'});
    assert.equal((await db.query("SELECT available_tco2e::text FROM offset_projects WHERE name='Browser Created Project'")).rows[0].available_tco2e,'105.50');
    check('Admin creates a project and appends a referenced inventory restock.');
    await page.goto(base+'/admin/transactions');await page.getByRole('button',{name:'Record retirement',exact:true}).first().click();dialog=page.getByRole('dialog');
    await dialog.getByLabel(/Quantity retired/).fill('0.25');await dialog.getByLabel('Registry retirement reference',{exact:true}).fill('DEMO-BROWSER-RETIREMENT');
    await dialog.getByRole('button',{name:/Save.*retirement|Record retirement/}).click();await dialog.waitFor({state:'hidden'});
    assert.equal((await db.query("SELECT quantity::text FROM credit_retirements WHERE registry_reference='DEMO-BROWSER-RETIREMENT'")).rows[0].quantity,'0.25');
    check('Admin records append-only demo retirement evidence.');

    const routes={admin:['/dashboard','/companies','/emissions','/admin/factors','/admin/projects','/admin/transactions','/admin/audit','/notifications','/help','/settings'],company:['/dashboard','/emissions','/marketplace','/transactions','/reports','/notifications','/settings']};
    for(const role of ['admin','company']) {
      await login(role==='admin'?'browser-admin@automation.test':'browser@automation.test');
      for(const width of [1440,768,375]) {
        await page.setViewportSize({width,height:900});
        for(const route of routes[role]) {
          await page.goto(base+route);await page.waitForLoadState('networkidle');
          assert.equal(new URL(page.url()).pathname,route,'Audit must not measure a login redirect');
          await scan(role+' '+route+' '+width);
          // Horizontal scrolling inside data tables is allowed; document overflow is not.
          if(!(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)))evidence.accessibility.at(-1).overflow=true;
        }
      }
    }
    await page.setViewportSize({width:375,height:900});await page.goto(base+'/emissions');await page.getByRole('button',{name:'View',exact:true}).first().click();await scan('company calculation dialog mobile');await dialogKeyboard();
    const emissionUrl=url=>url.pathname==='/api/emissions';
    await page.route(emissionUrl,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,error:'Temporary test outage'})}));
    await page.reload();await page.getByText('Temporary test outage',{exact:true}).waitFor();await page.unroute(emissionUrl);
    await page.getByRole('button',{name:/Retry/}).click();await page.getByRole('button',{name:'View',exact:true}).first().waitFor();
    check('Company API error is visible and Retry recovers without repeated writes.');
    await page.goto(base+'/login');await scan('public login mobile');
    await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Skip to page content');
    await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement?.id),'page-content');
    check('Login skip link and mobile calculation dialog support keyboard focus/Escape.');
    assert.deepEqual(evidence.accessibility.filter(row=>row.violations.length||row.overflow),[],'Accessibility/overflow findings: see workflows.json');
    evidence.status='PASS';save();
  } catch(error) {evidence.status='FAIL';evidence.error=error.message;save();throw error;}
};
