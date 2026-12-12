import {describe,it,expect} from 'vitest';
import {csvCell} from '@/lib/utils/csv';
describe('spreadsheet-safe exports',()=>{
 it('preserves quoted company names and line breaks as one CSV field',()=>{expect(csvCell('Acme, "Eco"\nHQ')).toBe('"Acme, ""Eco""\nHQ"');});
 it('keeps untrusted formula prefixes as literal text',()=>{for(const input of ['=HYPERLINK("https://example.test")',' +SUM(1,2)','\t=1+1','@SUM(1,2)','-1+2'])expect(csvCell(input)).toMatch(/^"'/);});
 it('retains numeric amounts and empty values',()=>{expect(csvCell(15.94)).toBe('"15.94"');expect(csvCell(-2)).toBe('"-2"');expect(csvCell(null)).toBe('""');});
});
