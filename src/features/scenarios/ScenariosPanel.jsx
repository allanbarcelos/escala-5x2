import { useState } from 'react';
import { Icon } from '../../components/ui/index.js';
import { faCheck, faPen, faPlus, faRotate, faTrashCan, faXmark } from '../../components/ui/icons.js';
import { useFeedback } from '../../hooks/useFeedback.js';
import { useServices } from '../../hooks/useServices.js';
import { MAX_SCENARIO_NAME, MAX_SCENARIOS } from '../../lib/backup.js';
import BackupPanel from './BackupPanel.jsx';
import ScenarioCompare from './ScenarioCompare.jsx';
import { addScenario, removeScenario, renameScenario } from './scenarioStore.js';
import { useScenarios } from './useScenarios.js';

const MAX_COMPARED = 3;
const savedAtLabel = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
const peopleOf = (s) => (Array.isArray(s.data?.employees) ? s.data.employees.length : 0);

// Enter inside the wizard's <form> would go to the next step; here it confirms the field.
const onEnter = (run) => (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    run();
  }
};

// Save the form under a name, come back to it later and compare alternatives side by side.
export default function ScenariosPanel({ result, data, set }) {
  const { formState } = useServices();
  const { confirm, notify } = useFeedback();
  const [scenarios, setScenarios] = useScenarios();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const [compared, setCompared] = useState([]);

  const save = () => {
    try {
      setScenarios(addScenario(scenarios, { name, data }));
      notify(`Cenário "${name.trim() || `Cenário ${scenarios.length + 1}`}" salvo neste navegador.`);
      setName('');
    } catch (e) {
      notify(e.message, { tone: 'warning' });
    }
  };

  const restore = async (s) => {
    if (!(await confirm({
      title: `Abrir o cenário "${s.name}"?`,
      message: 'O formulário atual será substituído por este cenário. Salve o atual antes se quiser guardá-lo (você pode desfazer logo depois).',
      confirmLabel: 'Abrir cenário',
    }))) return;
    const before = data;
    set(() => formState.restore(s.data));
    notify(`Cenário "${s.name}" aberto.`, { action: { label: 'Desfazer', run: () => set(() => before) } });
  };

  const remove = async (s) => {
    if (!(await confirm({ title: `Excluir o cenário "${s.name}"?`, message: 'O cenário será apagado deste navegador.', confirmLabel: 'Excluir', danger: true }))) return;
    setScenarios(removeScenario(scenarios, s.id));
    setCompared((list) => list.filter((id) => id !== s.id));
  };

  const finishRename = () => {
    if (editing) setScenarios(renameScenario(scenarios, editing.id, editing.name));
    setEditing(null);
  };

  const toggleCompare = (id) => setCompared((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-MAX_COMPARED)));
  const chosen = compared.map((id) => scenarios.find((s) => s.id === id)).filter(Boolean);

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <label htmlFor="scenario-name" className="label">Salvar o formulário atual como cenário</label>
        <p id="scenario-name-hint" className="hint">Teste alternativas (outro horário, mais uma pessoa, outro regime) sem perder o que já fez. Até {MAX_SCENARIOS} cenários, guardados só neste navegador.</p>
        <div className="flex flex-wrap gap-2">
          <input
            id="scenario-name"
            type="text"
            className="input max-w-xs"
            value={name}
            maxLength={MAX_SCENARIO_NAME}
            placeholder={`Cenário ${scenarios.length + 1}`}
            aria-describedby="scenario-name-hint"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onEnter(save)}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={scenarios.length >= MAX_SCENARIOS}>
            <Icon icon={faPlus} />
            Salvar cenário
          </button>
        </div>
      </div>

      {scenarios.length > 0 ? (
        <div className="grid gap-2">
          <p className="hint">Marque até {MAX_COMPARED} cenários para comparar com o atual.</p>
          <ul className="m-0 grid list-none gap-2 p-0" aria-label="Cenários salvos">
            {scenarios.map((s) => {
              const isEditing = editing?.id === s.id;
              const checked = compared.includes(s.id);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2.5">
                  <input
                    type="checkbox"
                    id={`compare-${s.id}`}
                    className="size-4 cursor-pointer"
                    checked={checked}
                    onChange={() => toggleCompare(s.id)}
                    aria-label={`Comparar ${s.name}`}
                  />
                  {isEditing ? (
                    <input
                      type="text"
                      className="input max-w-xs flex-1"
                      value={editing.name}
                      maxLength={MAX_SCENARIO_NAME}
                      aria-label="Novo nome do cenário"
                      autoFocus
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditing(null);
                        else onEnter(finishRename)(e);
                      }}
                    />
                  ) : (
                    <span className="grid min-w-40 flex-1">
                      <strong>{s.name}</strong>
                      <span className="text-xs text-muted">Salvo em {savedAtLabel(s.savedAt)} · {peopleOf(s)} {peopleOf(s) === 1 ? 'funcionário' : 'funcionários'}</span>
                    </span>
                  )}
                  <span className="flex flex-wrap gap-1.5">
                    {isEditing ? (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" onClick={finishRename}><Icon icon={faCheck} />Salvar nome</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}><Icon icon={faXmark} />Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => restore(s)}><Icon icon={faRotate} />Abrir<span className="sr-only"> {s.name}</span></button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: s.id, name: s.name })}><Icon icon={faPen} />Renomear<span className="sr-only"> {s.name}</span></button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(s)}><Icon icon={faTrashCan} />Excluir<span className="sr-only"> {s.name}</span></button>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="hint">Nenhum cenário salvo ainda.</p>
      )}

      {chosen.length > 0 && <ScenarioCompare result={result} scenarios={chosen} />}

      <div className="grid gap-2 border-t border-line pt-4">
        <h4 className="m-0 text-base">Backup completo</h4>
        <BackupPanel data={data} set={set} scenarios={scenarios} setScenarios={setScenarios} />
      </div>
    </div>
  );
}
