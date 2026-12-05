const fs=require('node:fs'),path=require('node:path');
const output=path.resolve(__dirname,'../../reports/accessibility');fs.mkdirSync(output,{recursive:true});
const tasks=[
  'Use NVDA or VoiceOver on the login form: verify field names, password visibility control, errors and submission state.',
  'Use only Tab, Shift+Tab, Enter, Space and Escape to log in, open navigation and select a workspace.',
  'Read both dashboards: verify heading order, chart descriptions, threshold values, units and reporting period.',
  'Open an add/view/review dialog: verify announced title, initial focus, focus containment and return to trigger.',
  'Submit invalid activity inputs: verify each error is announced and associated with its field.',
  'Save an activity: verify confirmation is announced once and the new record is discoverable.',
  'Browse demo projects and real references: verify their different purpose is understandable without color.',
  'Complete a demo purchase: verify quantity, price, pending state and success, then find its transaction.',
  'Use company registration, factor publishing, project create/edit/restock and retirement dialogs as admin.',
  'Use filters and pagination in emissions, transactions and audit logs, confirming focus is not lost.',
  'At 200% and 400% zoom and narrow width, verify no lost content or controls; allow internal table scrolling.',
  'Disconnect/reconnect the network, verify error and Retry, and confirm no automatic purchase resubmission.',
  'Read notifications and mark one as read; verify state changes are communicated.',
  'Sign out and verify return to login; confirm a copied token no longer authorizes requests.'
];
fs.writeFileSync(path.join(output,'manual-review.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EcoTrack manual accessibility review</title><style>body{font:16px system-ui;margin:32px auto;padding:0 20px;max-width:900px;line-height:1.6}label{display:block;padding:12px;border-bottom:1px solid #ddd}input{margin-right:12px}textarea{width:100%;min-height:140px}</style><main><h1>Manual accessibility review — not yet signed off</h1><p>Automated axe checks and browser keyboard interactions do not establish screen-reader accessibility. Run these tasks for both roles using synthetic accounts. Record browser, assistive technology/version, reviewer and date. Checkboxes are a review aid, not automatically generated passing evidence.</p><p><label>Reviewer / date / browser / screen reader<input style="width:100%" placeholder="Complete during the manual review"></label></p>${tasks.map(t=>`<label><input type="checkbox">${t}</label>`).join('')}<h2>Findings and follow-up</h2><textarea aria-label="Findings and follow-up"></textarea><p>Print or save this completed review with the tested release commit. Leave unchecked items as pending.</p><button onclick="window.print()">Print review</button></main></html>`);
console.log('Manual checklist: '+path.join(output,'manual-review.html'));
