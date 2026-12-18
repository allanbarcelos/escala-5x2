import { Fragment } from 'react';
import { useServices } from '../../hooks/useServices.js';
import SourceLink from './SourceLink.jsx';

// "Fonte: A · B · C". sources = [{ id, label? }]; without a label, the source's short name is used.
export default function SourcesInline({ sources, prefix = 'Fonte:' }) {
  const repository = useServices().repositories.sources;
  if (!sources?.length) return null;
  return (
    <p className="hint">
      {prefix}{' '}
      {sources.map((s, i) => (
        <Fragment key={`${s.id}-${i}`}>
          {i > 0 && ' · '}
          <SourceLink id={s.id}>{s.label ?? repository.get(s.id).short}</SourceLink>
        </Fragment>
      ))}
    </p>
  );
}
