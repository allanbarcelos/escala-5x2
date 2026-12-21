import { useRef, useState } from 'react';
import { Callout, Icon } from '../../components/ui/index.js';
import { faFileArrowDown, faFileArrowUp } from '../../components/ui/icons.js';
import { useFeedback } from '../../hooks/useFeedback.js';
import { useServices } from '../../hooks/useServices.js';
import { MAX_BACKUP_BYTES, createBackup, parseBackup, serializeBackup } from '../../lib/backup.js';
import { downloadFile } from '../../lib/download.js';
import { todayInBrazil } from '../../lib/referenceDate.js';

// Everything this site keeps in the browser (form and scenarios) in one JSON file, to move
// to another computer or keep a copy. Built and read locally.
export default function BackupPanel({ data, set, scenarios, setScenarios }) {
  const { formState } = useServices();
  const { confirm, notify } = useFeedback();
  const input = useRef(null);
  const [error, setError] = useState(null);

  const download = () => {
    downloadFile(`escala-5x2-backup-${todayInBrazil()}.json`, serializeBackup(createBackup({ data, scenarios })), 'application/json');
    notify(`Backup baixado com o formulário e ${scenarios.length} ${scenarios.length === 1 ? 'cenário' : 'cenários'}.`);
    setError(null);
  };

  const importFile = async (file) => {
    input.current.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('Arquivo grande demais (máximo de 5 MB).');
      const backup = parseBackup(await file.text(), (stored) => formState.restore(stored));
      setError(null);
      if (!(await confirm({
        title: 'Restaurar o backup?',
        message: `O formulário atual e os cenários salvos serão substituídos pelos do arquivo (${backup.scenarios.length} ${backup.scenarios.length === 1 ? 'cenário' : 'cenários'}). Você pode desfazer logo depois.`,
        confirmLabel: 'Restaurar',
      }))) return;
      const before = { data, scenarios };
      set(() => backup.data);
      setScenarios(backup.scenarios);
      notify('Backup restaurado.', { action: { label: 'Desfazer', run: () => { set(() => before.data); setScenarios(before.scenarios); } } });
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="grid gap-3">
      <p className="hint">Guarde uma cópia de tudo (formulário e cenários) em um arquivo, ou leve para outro computador. O arquivo fica com você; nada é enviado.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={download}>
          <Icon icon={faFileArrowDown} />
          Baixar backup completo (.json)
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => input.current.click()}>
          <Icon icon={faFileArrowUp} />
          Restaurar backup
        </button>
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => importFile(e.target.files[0])} />
      </div>
      {error && <div role="alert"><Callout tone="danger" title="Não foi possível restaurar"><p>{error}</p></Callout></div>}
    </div>
  );
}
