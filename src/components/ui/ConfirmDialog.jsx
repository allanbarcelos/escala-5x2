import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { faTriangleExclamation } from './icons.js';

// Native modal <dialog>: traps focus, closes with Esc and returns focus to where it was.
export default function ConfirmDialog({ request, onClose }) {
  const ref = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) {
      dialog.showModal();
      // The safe choice gets focus when the action cannot be undone.
      (request.danger ? dialog.querySelector('[data-cancel]') : confirmRef.current)?.focus();
    }
    if (!request && dialog.open) dialog.close();
  }, [request]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl motion-safe:animate-slide-up"
      onCancel={(e) => { e.preventDefault(); onClose(false); }}
    >
      {request && (
        <div className="grid gap-4 p-6">
          <h2 id="confirm-title" className="flex items-center gap-2 text-xl">
            {request.danger && <Icon icon={faTriangleExclamation} className="text-danger" />}
            {request.title}
          </h2>
          <p id="confirm-text" className="m-0 text-muted">{request.message}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" data-cancel className="btn btn-ghost" onClick={() => onClose(false)}>{request.cancelLabel ?? 'Cancelar'}</button>
            <button ref={confirmRef} type="button" className={`btn ${request.danger ? 'bg-danger text-on-brand hover:opacity-90' : 'btn-primary'}`} onClick={() => onClose(true)}>
              {request.confirmLabel ?? 'Confirmar'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
