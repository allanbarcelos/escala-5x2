import { useServices } from '../../hooks/useServices.js';
import { fillTemplate, meetsRequirements } from '../../lib/template.js';
import DataTable from './DataTable.jsx';
import Icon from './Icon.jsx';
import { faChevronDown } from './icons.js';
import RichText from './RichText.jsx';
import SourcesInline from './SourcesInline.jsx';

// Collapsible "how does this rule work" block, entirely defined in content.json.
export default function Explainer({ id, vars, open = false }) {
  const explainer = useServices().repositories.content.explainer(id);
  if (!explainer) return null;
  const items = explainer.items.filter((item) => meetsRequirements(item, vars));

  return (
    <details className="group rounded-xl border border-line bg-surface" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold text-brand [&::-webkit-details-marker]:hidden">
        {fillTemplate(explainer.title, vars)}
        <Icon icon={faChevronDown} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t border-line p-4">
        {explainer.kind === 'terms' ? (
          <dl className="grid gap-4 text-[0.95rem] sm:grid-cols-2">
            {items.map((item, i) => (
              <div key={i}>
                <dt className="font-bold">{fillTemplate(item.title, vars)}</dt>
                <dd className="mt-0.5 text-muted"><RichText text={item.text} vars={vars} /></dd>
              </div>
            ))}
          </dl>
        ) : (
          <ol className="grid list-decimal gap-2 pl-5 text-[0.95rem]">
            {items.map((item, i) => <li key={i}>{item.title && <strong>{fillTemplate(item.title, vars)} </strong>}<RichText text={item.text} vars={vars} /></li>)}
          </ol>
        )}
        {explainer.table && <DataTable {...explainer.table} />}
        {explainer.footnote && <p className="hint"><RichText text={explainer.footnote} vars={vars} /></p>}
        <SourcesInline sources={explainer.sources} />
      </div>
    </details>
  );
}
