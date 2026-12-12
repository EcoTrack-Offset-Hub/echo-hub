const { decimal } = require('./precision');

// Both chart surfaces use reporting_month (UTC-normalized by the schema trigger),
// never the entry date or a client-created sequence of sample observations.
async function monthlyHistory(db, companyId, { month = new Date().toISOString().slice(0, 7), range = '12M', scope, category, facility, quality, record, fromMonth, toMonth } = {}) {
  if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) || !['3M','6M','12M'].includes(range)) throw new Error('Use a valid YYYY-MM month and 3M, 6M or 12M range.');
  if(fromMonth && toMonth && fromMonth>toMonth) throw new Error('Date bounds must be chronological.');
  const end = new Date(month + '-01T00:00:00Z');
  const months = Array.from({ length: Number(range.slice(0,-1)) }, (_, i) => {
    const d = new Date(end); d.setUTCMonth(d.getUTCMonth() - Number(range.slice(0,-1)) + 1 + i); return d.toISOString().slice(0,7);
  });
  const params = [companyId || null, months[0] + '-01', month + '-01'];
  const where = ['($1::text IS NULL OR company_id=$1)', 'reporting_month BETWEEN $2::date AND $3::date'];
  for (const [column, value] of [['scope',scope],['category',category],['facility',facility],['id',record]]) {
    if (value && !String(value).startsWith('All ')) { params.push(value); where.push(`${column}=$${params.length}`); }
  }
  for (const [value, op] of [[fromMonth,'>='],[toMonth,'<=']]) {
    if (value) { if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Date bounds must use YYYY-MM.'); params.push(value+'-01'); where.push(`reporting_month ${op} $${params.length}::date`); }
  }
  if (quality && ['validated','review','incomplete'].includes(quality)) { params.push(quality); where.push(`(${require('../config/adminDashboard').QUALITY_SQL})=$${params.length}`); }
  const { rows } = await db.query(`SELECT to_char(reporting_month,'YYYY-MM') AS month, count(*)::int AS records, count(result_tonnes)::int AS calculated,
    COALESCE(sum(result_tonnes),0)::text AS total FROM emissions WHERE ${where.join(' AND ')} GROUP BY reporting_month ORDER BY reporting_month`, params);
  const found = new Map(rows.map(row => [row.month,row]));
  const series = months.map(period => {
    const row = found.get(period); const d = new Date(period+'-01T00:00:00Z');
    return { period, month: d.toLocaleDateString('en-US',{ month:'short',year:'numeric',timeZone:'UTC' }), shortMonth:d.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'}),
      emissions: decimal(row?.total || 0).toNumber(), emissionsExact: decimal(row?.total || 0).toFixed(), recordCount:row?.records || 0, hasData:(row?.calculated || 0)>0 };
  });
  return { range, month, series, hasEnoughData:series.filter(p=>p.hasData).length>=2, emptyMessage:'Add calculated activity in another reporting month to compare history. Months without activity are marked as missing, not measured zero.' };
}
module.exports = { monthlyHistory };
