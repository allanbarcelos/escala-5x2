// Writes and reads .xlsx files in the browser with ExcelJS, loaded only when the user exports
// or imports (it is large). Nothing leaves the browser: files are built and parsed in memory.
//
// Models come from SpreadsheetService: { sheets: [{ name, columns: [{ header, width, type,
// validation, note }], rows, blankRows, kind, landscape }] }. A row is an array of values or of
// { value, style } cells, or { heading: true, cells } for a section line.

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const FILLS = {
  header: 'FF1D4F91',
  heading: 'FFE2EBF8',
  work: 'FFE2EBF8',
  rest: 'FFEEF1F6',
  closed: 'FFF5F7FA',
  overtime: 'FFFFF3D6',
  short: 'FFFDECEA',
};

async function loadExcel() {
  const module = await import('exceljs');
  return module.default ?? module;
}

export async function writeXlsx(model) {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Escala 5x2';
  workbook.created = new Date();

  for (const sheet of model.sheets) {
    const ws = workbook.addWorksheet(sheet.name, {
      views: [{ state: 'frozen', ySplit: sheet.kind === 'notes' ? 0 : 1 }],
      pageSetup: sheet.landscape ? { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } : undefined,
    });
    ws.columns = sheet.columns.map((c) => ({ header: c.header, width: c.width ?? 14 }));
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: sheet.kind === 'notes' ? 'FF141A24' : 'FFFFFFFF' }, size: sheet.kind === 'notes' ? 14 : 11 };
    if (sheet.kind !== 'notes') header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILLS.header } };
    header.alignment = { vertical: 'middle', wrapText: true };
    header.height = 32;
    sheet.columns.forEach((c, i) => { if (c.note) ws.getCell(1, i + 1).note = c.note; });

    for (const row of sheet.rows) {
      if (row.heading) {
        const added = ws.addRow(row.cells);
        added.font = { bold: true };
        added.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILLS.heading } }; });
        continue;
      }
      const added = ws.addRow(row.map((cell) => (cell && typeof cell === 'object' && 'value' in cell ? cell.value : cell)));
      row.forEach((cell, i) => {
        if (cell && typeof cell === 'object' && cell.style && FILLS[cell.style]) {
          added.getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILLS[cell.style] } };
        }
      });
    }

    // Formats and dropdown lists on the filled rows and on blank rows left for the user.
    const lastRow = 1 + sheet.rows.length + (sheet.blankRows ?? 0);
    sheet.columns.forEach((c, i) => {
      const column = ws.getColumn(i + 1);
      if (c.type === 'text') column.numFmt = '@';
      if (c.type === 'money') column.numFmt = '#,##0.00';
      if (!c.validation) return;
      for (let r = 2; r <= lastRow; r += 1) ws.getCell(r, i + 1).dataValidation = validationOf(c.validation);
    });
    if (sheet.kind === 'notes') ws.getColumn(1).alignment = { wrapText: true, vertical: 'top' };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: XLSX_TYPE });
}

function validationOf(v) {
  const error = { showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Valor fora da lista', error: 'Escolha um valor da lista ou siga o modelo.' };
  if (v.type === 'list') {
    const formula = v.range ?? `"${v.values.join(',')}"`;
    return { type: 'list', allowBlank: true, formulae: [formula], ...error };
  }
  return { type: v.type, operator: 'between', allowBlank: true, formulae: [v.min, v.max], ...error, error: `Use um número entre ${v.min} e ${v.max}.` };
}

// { [sheetName]: rows } with plain values. Formulas give their result; rich text its text.
export async function readXlsx(arrayBuffer) {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(arrayBuffer);
  } catch {
    throw new Error('Não foi possível abrir o arquivo. Use uma planilha do Excel (.xlsx).');
  }
  const book = {};
  workbook.eachSheet((ws) => {
    const rows = [];
    ws.eachRow({ includeEmpty: true }, (row, number) => {
      const values = [];
      for (let c = 1; c <= Math.max(row.cellCount, ws.columnCount); c += 1) values.push(plain(row.getCell(c).value));
      rows[number - 1] = values;
    });
    book[ws.name] = Array.from(rows, (r) => r ?? []);
  });
  return book;
}

function plain(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value !== 'object') return value;
  if ('result' in value) return plain(value.result);
  if ('richText' in value) return value.richText.map((p) => p.text).join('');
  if ('text' in value) return value.text;
  return null;
}

export const XLSX_ACCEPT = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
