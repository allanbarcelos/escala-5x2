import { useId, useRef } from 'react';

// WAI-ARIA tabs: arrow keys, Home and End move between tabs; only the active tab is in the
// tab order. tabs = [{ id, label }]; children(activeId) renders the panel.
export default function Tabs({ label, tabs, active, onChange, children }) {
  const base = useId();
  const refs = useRef([]);
  const index = Math.max(0, tabs.findIndex((t) => t.id === active));

  const onKeyDown = (e) => {
    const last = tabs.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5 border-b border-line no-print" onKeyDown={onKeyDown}>
        {tabs.map((t, i) => {
          const selected = i === index;
          return (
            <button
              key={t.id}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={`-mb-px rounded-t-lg border-b-3 px-4 py-2 text-sm font-semibold transition-colors ${selected ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${tabs[index]?.id}`} tabIndex={0} className="pt-4 motion-safe:animate-fade-in" key={tabs[index]?.id}>
        {children(tabs[index]?.id)}
      </div>
    </div>
  );
}
