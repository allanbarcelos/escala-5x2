import { useState } from 'react';
import { Icon, NumberField, SelectField } from '../../../components/ui/index.js';
import { faUserPlus } from '../../../components/ui/icons.js';

export default function QuickAdd({ roles, onAdd }) {
  const [roleId, setRoleId] = useState(roles[0]?.id ?? '');
  const [count, setCount] = useState(1);
  const selected = roles.some((r) => r.id === roleId) ? roleId : roles[0]?.id;
  return (
    <fieldset className="panel">
      <legend>Adicionar funcionários</legend>
      <p className="hint">Adicione as pessoas de cada função e depois ajuste nome, jornada e restrições de cada uma. Não precisa do nome completo: um apelido basta.</p>
      <div className="grid items-end gap-3 sm:grid-cols-[8rem_1fr_auto]">
        <NumberField id="quick-count" label="Quantos" value={count} min={1} max={50} integer onChange={(v) => setCount(Math.max(1, v))} />
        <SelectField id="quick-role" label="Na função" value={selected} onChange={setRoleId} options={roles.map((r) => ({ value: r.id, label: r.name }))} />
        <button type="button" className="btn btn-primary min-h-11" onClick={() => onAdd(selected, count)}>
          <Icon icon={faUserPlus} />
          Adicionar
        </button>
      </div>
    </fieldset>
  );
}
