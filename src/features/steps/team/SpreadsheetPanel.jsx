import { useRef, useState } from 'react';
import { Callout, Icon } from '../../../components/ui/index.js';
import { faFileArrowDown, faFileArrowUp, faFileExcel, faTrashCan } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { useServices } from '../../../hooks/useServices.js';
import { downloadFile } from '../../../lib/download.js';
import { readXlsx, writeXlsx, XLSX_ACCEPT } from '../../../lib/xlsx.js';
import { undoImport } from '../../wizard/undo.js';

const MAX_BYTES = 5 * 1024 * 1024;

// Template, import and export of the registration as an Excel file. The file is built and read
// in this browser: it is never uploaded.
export default function SpreadsheetPanel({ data, setData, onReset }) {
  const { spreadsheets } = useServices();
  const { confirm, notify } = useFeedback();
  const input = useRef(null);
  const [busy, setBusy] = useState(null);
  const [report, setReport] = useState(null);

  const run = async (kind, task) => {
    setBusy(kind);
    try {
      await task();
    } catch (error) {
      setReport({ failed: error.message });
    } finally {
      setBusy(null);
    }
  };

  const download = (template) => run(template ? 'template' : 'export', async () => {
    const blob = await writeXlsx(spreadsheets.registrationModel(data, { template }));
    downloadFile(template ? 'escala-5x2-modelo.xlsx' : 'escala-5x2-cadastro.xlsx', blob);
    notify(template ? 'Modelo baixado. Preencha e importe aqui.' : `Cadastro exportado com ${data.employees.length} ${data.employees.length === 1 ? 'funcionário' : 'funcionários'}.`);
  });

  const importFile = (file) => run('import', async () => {
    input.current.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) throw new Error('Arquivo grande demais (máximo de 5 MB).');
    if (!/\.xlsx$/i.test(file.name)) throw new Error('Use uma planilha do Excel (.xlsx). Se ela está em .xls ou .csv, abra no Excel e salve como .xlsx.');
    const { data: imported, report: result } = spreadsheets.parseRegistration(await readXlsx(await file.arrayBuffer()), data);
    if (!result.employees) {
      setReport(result);
      return;
    }
    if (data.employees.length && !(await confirm({
      title: 'Substituir o cadastro atual?',
      message: `A planilha tem ${result.employees} ${result.employees === 1 ? 'funcionário' : 'funcionários'}. Os ${data.employees.length} cadastrados agora serão substituídos (você pode desfazer logo depois).`,
      confirmLabel: 'Substituir',
    }))) return;
    const before = data;
    setData(imported);
    setReport(result);
    notify(`Planilha importada: ${result.employees} ${result.employees === 1 ? 'funcionário' : 'funcionários'}.`, {
      action: { label: 'Desfazer', run: () => { setData((now) => undoImport(before, imported, now)); setReport(null); } },
    });
  });

  const eraseAll = async () => {
    if (!(await confirm({
      title: 'Apagar todos os dados?',
      message: 'Ramo, horários, funções e funcionários serão apagados deste navegador. Exporte a planilha antes se quiser guardar uma cópia.',
      confirmLabel: 'Apagar tudo',
      danger: true,
    }))) return;
    onReset();
    setReport(null);
  };

  return (
    <section className="panel" aria-labelledby="sheet-title" aria-busy={busy ? 'true' : undefined}>
      <div className="flex items-start gap-3">
        <Icon icon={faFileExcel} className="mt-1 text-2xl text-ok" />
        <div className="grid gap-1">
          <h3 id="sheet-title" className="m-0 text-lg">Prefere usar planilha do Excel?</h3>
          <p className="hint">
            Baixe o modelo, preencha uma linha por funcionário e importe aqui. O modelo já vem com as funções, os horários e os feriados que você informou e tem listas para escolher função, turno, folga e os demais campos. As colunas são lidas pelo título, então a ordem pode mudar. A planilha é lida no seu navegador e não é enviada a nenhum servidor.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => download(true)} disabled={Boolean(busy)}>
          <Icon icon={faFileArrowDown} spin={busy === 'template'} />
          Baixar modelo (.xlsx)
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => input.current.click()} disabled={Boolean(busy)}>
          <Icon icon={faFileArrowUp} />
          {busy === 'import' ? 'Lendo a planilha…' : 'Importar planilha'}
        </button>
        <input ref={input} type="file" accept={XLSX_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => importFile(e.target.files[0])} />
        {data.employees.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => download(false)} disabled={Boolean(busy)}>
            <Icon icon={faFileExcel} />
            Exportar cadastro (.xlsx)
          </button>
        )}
        {(data.activityId || data.employees.length > 0) && (
          <button type="button" className="btn btn-danger btn-sm" onClick={eraseAll}>
            <Icon icon={faTrashCan} />
            Apagar todos os dados
          </button>
        )}
      </div>
      <ImportReport report={report} onClose={() => setReport(null)} />
    </section>
  );
}

function ImportReport({ report, onClose }) {
  if (!report) return null;
  if (report.failed) return <div role="alert"><Callout tone="danger" title="Não foi possível importar"><p>{report.failed}</p></Callout></div>;
  const notes = [...report.errors, ...report.warnings];
  const where = (n) => (n.row ? `${n.sheet}, linha ${n.row}: ` : `${n.sheet}: `);
  const tone = !report.employees ? 'danger' : notes.length ? 'warning' : 'success';
  const title = !report.employees
    ? 'Nenhum funcionário importado'
    : `${report.employees} ${report.employees === 1 ? 'funcionário importado' : 'funcionários importados'}${notes.length ? `, com ${notes.length} ${notes.length === 1 ? 'ajuste' : 'ajustes'}` : ''}`;
  return (
    <div role="status" className="grid gap-2 motion-safe:animate-slide-up">
      <Callout tone={tone} title={title}>
        {notes.length > 0 && (
          <ul className="max-h-56 overflow-auto">
            {notes.slice(0, 50).map((n, i) => <li key={i}>{where(n)}{n.message}</li>)}
          </ul>
        )}
        {notes.length > 50 && <p>E mais {notes.length - 50}.</p>}
      </Callout>
      <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={onClose}>Fechar relatório</button>
    </div>
  );
}
