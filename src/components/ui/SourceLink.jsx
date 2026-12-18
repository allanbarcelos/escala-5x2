import { useServices } from '../../hooks/useServices.js';
import Icon from './Icon.jsx';
import { faArrowUpRightFromSquare } from './icons.js';

export default function SourceLink({ id, children }) {
  const source = useServices().repositories.sources.get(id);
  return (
    <a className="break-words" href={source.url} target="_blank" rel="noreferrer">
      {children ?? source.title}
      <Icon icon={faArrowUpRightFromSquare} className="ml-1 text-[0.7em]" />
      <span className="sr-only"> (abre em nova aba, fonte: {source.org})</span>
    </a>
  );
}
