import { Icon, NumberField, TextField } from '../../../components/ui/index.js';
import { faPlus, faTrashCan } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { newId } from '../../../lib/id.js';

const MAX_STAFF = 50;

export default function RolesEditor({ roles, employees, onChange }) {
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
    const before = { roles, employees };
    onChange({
      roles: roles.filter((r) => r.id !== role.id),
      employees: employees.map((e) => (e.roleId === role.id ? { ...e, roleId: fallback.id } : e)),
    });
    notify(`Função “${role.name}” removida.`, { action: { label: 'Desfazer', run: () => onChange(before) } });
  };

  const add = () => {
    const id = newId('role');
    onChange({ roles: [...roles, { id, name: 'Nova função', minStaff: 1 }] });
    // Focus the new name so the user can type it right away.
    requestAnimationFrame(() => document.getElementById(`role-${id}`)?.select());
  };

  return (
    <fieldset className="panel">
      <legend>Funções e quantas pessoas precisam estar presentes ao mesmo tempo</legend>
      <p className="hint">Ex.: “2 operadores de caixa” significa que, durante todo o horário de funcionamento, sempre há 2 no caixa. Use 0 para funções sem mínimo.</p>
      <ul className="m-0 grid list-none gap-3 p-0">
        {roles.map((r) => (
          <li key={r.id} className="grid items-end gap-3 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_12rem_auto]">
            <TextField id={`role-${r.id}`} label="Função" value={r.name} onChange={(name) => update(r.id, { name })} />
            <NumberField label="Mínimo ao mesmo tempo" value={r.minStaff} max={MAX_STAFF} integer onChange={(v) => update(r.id, { minStaff: v })} suffix="pessoas" />
            <button type="button" className="btn btn-danger btn-sm min-h-11" onClick={() => remove(r)} disabled={roles.length === 1}>
              <Icon icon={faTrashCan} />
              <span>Remover<span className="sr-only"> a função {r.name}</span></span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={add}>
        <Icon icon={faPlus} />
        Adicionar função
      </button>
    </fieldset>
  );
}
