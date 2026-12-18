import Icon from './Icon.jsx';
import { faCircleCheck, faCircleInfo, faTriangleExclamation, faXmark } from './icons.js';

const ICONS = { success: faCircleCheck, info: faCircleInfo, warning: faTriangleExclamation };
const COLORS = { success: 'text-ok', info: 'text-info', warning: 'text-warn' };

// Short messages after an action. The region is polite and always present, so screen readers
// announce each new message; an action (e.g. "Desfazer") stays reachable by keyboard.
export default function Toasts({ toasts, onDismiss }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 no-print">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-line bg-surface p-3 pl-4 shadow-lg motion-safe:animate-slide-up">
          <Icon icon={ICONS[t.tone] ?? faCircleInfo} className={COLORS[t.tone] ?? 'text-info'} />
          <p className="m-0 flex-1 text-sm font-medium">{t.message}</p>
          {t.action && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { t.action.run(); onDismiss(t.id); }}>
              {t.action.label}
            </button>
          )}
          <button type="button" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2" onClick={() => onDismiss(t.id)}>
            <Icon icon={faXmark} label="Fechar aviso" />
          </button>
        </div>
      ))}
    </div>
  );
}
