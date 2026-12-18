import { useServices } from '../../hooks/useServices.js';
import { fillTemplate, meetsRequirements } from '../../lib/template.js';
import Callout from './Callout.jsx';
import RichText from './RichText.jsx';

// Callout whose text lives in content.json.
export default function ContentCallout({ id, vars, className }) {
  const callout = useServices().repositories.content.callout(id);
  if (!callout) return null;
  // Items listing "requires" appear only when those vars are set and non-zero.
  const items = callout.items?.filter((item) => meetsRequirements(item, vars));
  return (
    <Callout tone={callout.tone} title={callout.title && fillTemplate(callout.title, vars)} className={className}>
      {callout.text && <p className="mb-2"><RichText text={callout.text} vars={vars} /></p>}
      {items?.length > 0 && (
        <ul>
          {items.map((item, i) => <li key={i}><RichText text={item.text} vars={vars} /></li>)}
        </ul>
      )}
    </Callout>
  );
}
