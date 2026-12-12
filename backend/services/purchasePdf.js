const PDFDocument=require('pdfkit');
const path=require('node:path');

// Only accepts a server-selected, ownership-checked database row.
function purchasePdf(row){
 return new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:'A4',margin:48,bufferPages:true,info:{Title:'EcoTrack Offset Purchase Confirmation',Author:'EcoTrack Offset Hub'}});
  const buffers=[];doc.on('data',chunk=>buffers.push(chunk));doc.on('error',reject);doc.on('end',()=>resolve(Buffer.concat(buffers)));
  doc.font(path.join(__dirname,'../assets/fonts/Inter.ttf'));
  doc.fillColor('#2E7D32').fontSize(23).text('EcoTrack Offset Hub');
  doc.fillColor('#172117').fontSize(17).text('Offset Purchase Confirmation');
  doc.moveDown().fontSize(10).fillColor('#7C2D12').text('Application ledger record. No registry issuance, transfer, settlement or official retirement is certified by this document. Demo projects represent simulated purchases only.');
  doc.moveDown().fontSize(9).fillColor('#5F6B61').text(row.snapshot_preserved ? 'Project and purchaser identity preserved at purchase time.' : 'Legacy record: project and purchaser identity are current database metadata; a purchase-time identity snapshot is unavailable.');
  doc.moveDown();
  const fields=[['Transaction reference',row.transaction_id],['Purchase receipt reference',row.certificate_id],['Purchaser / organization',row.company_name],['Project',row.project_name],['Project standard (recorded)',row.standard],['Registry reference (recorded)',row.registry_ref || 'Not recorded'],['Project evidence',row.certification_evidence ? row.certification_evidence.slice(0,5000) + (row.certification_evidence.length>5000 ? ' [excerpt; consult project evidence for the full record]' : '') : 'No independent evidence recorded'],['Purchased quantity',`${row.credits_tco2e} tCO2e`],['Unit price',`USD ${row.price_per_tonne}`],['Subtotal',`USD ${row.subtotal}`],['Service fee',`USD ${row.service_fee}`],['Total',`USD ${row.total_amount}`],['Purchase date (UTC)',new Date(row.created_at).toISOString()],['Status',row.status]];
  for(const [label,value] of fields){
   doc.fontSize(9).fillColor('#5F6B61').text(label);doc.fontSize(11).fillColor('#172117').text(String(value));doc.moveDown(.55);
  }
  const count=doc.bufferedPageRange().count;
  for(let i=0;i<count;i++){doc.switchToPage(i);doc.fontSize(8).fillColor('#5F6B61').text(`EcoTrack purchase ledger • Page ${i+1} of ${count}`,48,doc.page.height-34,{lineBreak:false});}
  doc.end();
 });
}
module.exports={purchasePdf};
