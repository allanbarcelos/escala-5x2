import { Icon } from '../../components/ui/index.js';
import { faCheck } from '../../components/ui/icons.js';

export default function Stepper({ steps, current, onSelect }) {
  return (
    <nav className="no-print" aria-label="Etapas do montador de escala">
      <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={active ? 'step' : undefined}
                className={`flex w-full items-center gap-2 rounded-xl border-2 p-2 text-left text-sm font-semibold transition-colors sm:p-2.5 ${active ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-muted hover:border-brand hover:text-ink'}`}
              >
                <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done || active ? 'bg-brand text-on-brand' : 'bg-surface-2'}`}>
                  {done ? <Icon icon={faCheck} /> : i + 1}
                </span>
                <span className="hidden min-w-0 truncate sm:inline">{s.title}</span>
                <span className="sr-only">Etapa {i + 1} de {steps.length}: {s.title}{done ? ' (concluída)' : ''}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(current / (steps.length - 1)) * 100}%` }} />
      </div>
    </nav>
  );
}
