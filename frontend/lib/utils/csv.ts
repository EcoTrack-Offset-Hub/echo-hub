// Quoted CSV text must also remain text when opened by spreadsheet software.
export function csvCell(value:unknown):string {
  let text=value==null?'':String(value);
  if(typeof value!=='number' && /^[\s]*[=+@\-\t\r]/.test(text))text="'"+text;
  return `"${text.replace(/"/g,'""')}"`;
}
