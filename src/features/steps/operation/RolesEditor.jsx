import { Icon, NumberField, TextField } from '../../../components/ui/index.js';
import { faClock, faPlus, faTrashCan, faXmark } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { newId } from '../../../lib/id.js';
import { MAX_BANDS, MAX_ROLES } from '../../../services/FormStateService.js';
import { undoRoleRemoval } from '../../wizard/undo.js';

const MAX_STAFF = 50;

export default function RolesEditor({ roles, employees, errors = { roles: {}, bands: {} }, onChange }) {
  const { confirm, notify } = useFeedback();
  const update = (id, patch) => onChange({ roles: roles.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const remove = async (role) => {
    if (roles.length === 1) return;
    const count = employees.filter((e) => e.roleId === role.id).length;
    const fallback = roles.find((r) => r.id !== role.id);
    if (count && !(await confirm({
      title: `Remover a função “${role.name}”?`,
      message: `${count} ${count > 1 ? 'funcionários estão' : 'funcionário está'} nesta função e ${count > 1 ? 'passarão' : 'passará'} para “${fallback.name}”.`,
      confirmLabel: 'Remover função',
    }))) return;
    const index = roles.findIndex((r) => r.id === role.id);
    const movedIds = employees.filter((e) => e.roleId === role.id).map((e) => e.id);
    onChange({
      roles: roles.filter((r) => r.id !== role.id),
      employees: employees.map((e) => (e.roleId === role.id ? { ...e, roleId: fallback.id } : e)),
    });
    // Undo puts back only this role and its people; edits made meanwhile stay.
    notify(`Função “${role.name}” removida.`, { action: { label: 'Desfazer', run: () => onChange((d) => undoRoleRemoval(d, { role, index, movedIds, fallbackId: fallback.id })) } });
  };

  const add = () => {
    const id = newId('role');
    const taken = new Set(roles.map((r) => r.name.trim().toLocaleLowerCase('pt-BR')));
    let name = 'Nova função';
    for (let n = 2; taken.has(name.toLocaleLowerCase('pt-BR')); n += 1) name = `Nova função ${n}`;
    onChange({ roles: [...roles, { id, name, minStaff: 1, bands: [] }] });
    // Focus the new name so the user can type it right away.
    requestAnimationFrame(() => document.getElementById(`role-${id}`)?.select());
  };

  return (
    <fieldset className="panel">
      <legend>Funções e quantas pessoas precisam estar presentes ao mesmo tempo</legend>
      <p className="hint">Ex.: “2 operadores de caixa” significa que, durante todo o horário de funcionamento, sempre há 2 no caixa. Use 0 para funções sem mínimo. Se em parte do dia precisa de outro número (3 no almoço, 1 de madrugada), adicione uma faixa de horário: a escala distribui as pessoas entre os turnos para cobrir o máximo possível.</p>
      <ul className="m-0 grid list-none gap-3 p-0">
        {roles.map((r) => (
          <li key={r.id} className="grid gap-3 rounded-xl border border-line bg-surface p-3">
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
              <TextField id={`role-${r.id}`} label="Função" value={r.name} error={errors.roles[r.id]} onChange={(name) => update(r.id, { name })} />
              <NumberField label="Mínimo ao mesmo tempo" value={r.minStaff} max={MAX_STAFF} integer onChange={(v) => update(r.id, { minStaff: v })} suffix="pessoas" />
              <button type="button" className="btn btn-danger btn-sm min-h-11" onClick={() => remove(r)} disabled={roles.length === 1}>
                <Icon icon={faTrashCan} />
                <span>Remover<span className="sr-only"> a função {r.name}</span></span>
              </button>
            </div>
            <BandsEditor role={r} errors={errors.bands} onChange={(bands) => update(r.id, { bands })} />
          </li>
        ))}
      </ul>
      {roles.length < MAX_ROLES && (
        <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={add}>
          <Icon icon={faPlus} />
          Adicionar função
        </button>
      )}
    </fieldset>
  );
}

// Parts of the day when the role needs another number of people than its minimum.
function BandsEditor({ role, errors = {}, onChange }) {
  const bands = role.bands ?? [];
  const update = (id, patch) => onChange(bands.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const add = () => {
    const id = newId('band');
    onChange([...bands, { id, from: '11:00', to: '14:00', staff: role.minStaff + 1 }]);
    requestAnimationFrame(() => document.getElementById(`band-from-${id}`)?.focus());
  };
  return (
    <div className="grid gap-2">
      {bands.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0" aria-label={`Faixas de horário de ${role.name}`}>
          {bands.map((b) => {
            const error = errors[b.id];
            const invalid = Boolean(error);
            return (
              <li key={b.id} className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 p-2">
                  <Icon icon={faClock} className="text-muted" />
                  <label htmlFor={`band-from-${b.id}`}>Das</label>
                  <input id={`band-from-${b.id}`} type="time" className="input min-h-10 w-32 py-1" value={b.from} onChange={(e) => e.target.value && update(b.id, { from: e.target.value })} aria-invalid={invalid || undefined} aria-describedby={invalid ? `band-error-${b.id}` : undefined} />
                  <label htmlFor={`band-to-${b.id}`}>às</label>
                  <input id={`band-to-${b.id}`} type="time" className="input min-h-10 w-32 py-1" value={b.to} onChange={(e) => e.target.value && update(b.id, { to: e.target.value })} aria-invalid={invalid || undefined} aria-describedby={invalid ? `band-error-${b.id}` : undefined} />
                  <label htmlFor={`band-staff-${b.id}`}>precisa de</label>
                  <input
                    id={`band-staff-${b.id}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_STAFF}
                    className="input min-h-10 w-20 py-1"
                    value={b.staff}
                    onChange={(e) => update(b.id, { staff: Math.max(0, Math.min(MAX_STAFF, Math.round(Number(e.target.value) || 0))) })}
                  />
                  <span>{b.staff === 1 ? 'pessoa' : 'pessoas'}</span>
                  <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => onChange(bands.filter((x) => x.id !== b.id))}>
                    <Icon icon={faXmark} />
                    <span>Remover<span className="sr-only"> a faixa das {b.from} às {b.to}</span></span>
                  </button>
                </div>
                {invalid && <p id={`band-error-${b.id}`} className="m-0 text-sm font-semibold text-danger">{error}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {bands.length < MAX_BANDS && (
        <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={add}>
          <Icon icon={faPlus} />
          Faixa de horário com outro número de pessoas<span className="sr-only"> para {role.name}</span>
        </button>
      )}
    </div>
  );
}
