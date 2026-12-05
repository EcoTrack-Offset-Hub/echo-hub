const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const frontend=path.join(__dirname,'../../frontend');
fs.mkdirSync(path.join(frontend,'../reports/components'),{recursive:true});
const run=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--reporter=default','--reporter=json','--outputFile=../reports/components/latest.json'],{cwd:frontend,stdio:'inherit',windowsHide:true});
if(run.error)console.error(run.error.message);
process.exitCode=run.status===0?0:1;
