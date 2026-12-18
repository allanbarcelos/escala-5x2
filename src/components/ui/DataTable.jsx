// Generic table driven by a column definition: { key, label, rowHeader?, numeric? }.
export default function DataTable({ caption, columns, rows, footer, captionHidden = false }) {
  const align = (column) => (column.numeric ? 'text-right tabular whitespace-nowrap' : 'text-left');
  const cell = (column, row) => (column.rowHeader
    ? <th key={column.key} scope="row" className={`border-b border-line px-3 py-2 font-semibold ${align(column)}`}>{row[column.key]}</th>
    : <td key={column.key} className={`border-b border-line px-3 py-2 ${align(column)}`}>{row[column.key]}</td>);

  return (
    <div className="overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full min-w-[560px] border-collapse text-sm">
        {caption && <caption className={captionHidden ? 'sr-only' : 'p-3 text-left font-bold'}>{caption}</caption>}
        <thead className="bg-surface-2">
          <tr>
            {columns.map((c) => <th key={c.key} scope="col" className={`px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted ${align(c)}`}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => <tr key={row.id ?? i} className="hover:bg-surface-2">{columns.map((c) => cell(c, row))}</tr>)}
        </tbody>
        {footer && <tfoot><tr className="font-bold">{columns.map((c) => cell(c, footer))}</tr></tfoot>}
      </table>
    </div>
  );
}
