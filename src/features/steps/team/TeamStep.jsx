import { useState } from 'react';
import { ContentCallout, Icon } from '../../../components/ui/index.js';
import { faUsers } from '../../../components/ui/icons.js';
import { useFeedback } from '../../../hooks/useFeedback.js';
import { useServices } from '../../../hooks/useServices.js';
import { norm } from '../../../services/SpreadsheetService.js';
import EmployeeCard from './EmployeeCard.jsx';
import QuickAdd from './QuickAdd.jsx';
import SpreadsheetPanel from './SpreadsheetPanel.jsx';

const SEARCH_FROM = 8;

export default function TeamStep({ data, set, setData, onReset }) {
  const { formDefaults, calculator } = useServices();
  const { notify } = useFeedback();
  const { limits } = calculator.context(data);
  const [openId, setOpenId] = useState(null);
  const [query, setQuery] = useState('');

  const updateEmployee = (id, patch) => set((d) => ({ employees: d.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const removeEmployee = (employee) => {
    const index = data.employees.findIndex((e) => e.id === employee.id);
    set((d) => ({ employees: d.employees.filter((e) => e.id !== employee.id) }));
    notify(`${employee.name || 'Funcionário'} removido.`, {
      action: {
        label: 'Desfazer',
        run: () => set((d) => ({ employees: [...d.employees.slice(0, index), employee, ...d.employees.slice(index)] })),
      },
    });
  };
  const addEmployees = (roleId, count) => {
    const role = data.roles.find((r) => r.id === roleId);
    set((d) => {
      const taken = d.employees.filter((e) => e.roleId === roleId).length;
      const added = Array.from({ length: count }, (_, i) => formDefaults.newEmployee(d, { roleId, name: `${role?.name ?? 'Funcionário'} ${taken + i + 1}` }));
      return { employees: [...d.employees, ...added] };
    });
    notify(`${count} ${count === 1 ? 'pessoa adicionada' : 'pessoas adicionadas'} em ${role?.name ?? 'função'}.`);
  };

  const q = norm(query);
  const visible = (e) => !q || norm(e.name).includes(q);

  return (
    <>
      <ContentCallout id="privacy" />
      <SpreadsheetPanel data={data} setData={setData} onReset={onReset} />
      <QuickAdd roles={data.roles} onAdd={addEmployees} />

      {data.employees.length >= SEARCH_FROM && (
        <div className="grid gap-1.5">
          <label htmlFor="team-search" className="label">Procurar funcionário</label>
          <input id="team-search" type="search" className="input" value={query} placeholder="Digite parte do nome" onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {data.roles.map((role) => {
        const members = data.employees.filter((e) => e.roleId === role.id);
        const shown = members.filter(visible);
        if (q && !shown.length) return null;
        return (
          <section key={role.id} className="grid gap-2" aria-labelledby={`group-${role.id}`}>
            <h3 id={`group-${role.id}`} className="m-0 flex items-center gap-2 text-lg">
              <Icon icon={faUsers} className="text-brand" />
              {role.name}
              <span className="badge bg-brand-soft text-brand">{members.length} {members.length === 1 ? 'pessoa' : 'pessoas'}</span>
            </h3>
            {members.length === 0 && <p className="hint">Ninguém cadastrado nesta função.</p>}
            <ul className="m-0 grid list-none gap-2 p-0">
              {shown.map((e) => (
                <EmployeeCard
                  key={e.id}
                  employee={e}
                  roles={data.roles}
                  limits={limits}
                  open={openId === e.id}
                  onToggle={() => setOpenId((id) => (id === e.id ? null : e.id))}
                  onChange={(patch) => updateEmployee(e.id, patch)}
                  onRemove={() => removeEmployee(e)}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {q && !data.employees.some(visible) && <p className="hint" role="status">Ninguém com “{query}” no nome.</p>}
    </>
  );
}
