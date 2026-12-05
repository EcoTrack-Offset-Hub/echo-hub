const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const backend=path.join(__dirname,'..');
fs.mkdirSync(path.join(backend,'../reports/acceptance'),{recursive:true});
const run=spawnSync(process.execPath,['--use-system-ca','node_modules/@cucumber/cucumber/bin/cucumber.js','--format','html:../reports/acceptance/latest.html','--format','json:../reports/acceptance/latest.json'],{cwd:backend,stdio:'inherit',windowsHide:true});
if(run.error)console.error(run.error.message);
process.exitCode=run.status===0?0:1;
