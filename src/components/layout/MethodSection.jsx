import { useServices } from '../../hooks/useServices.js';
import RichText from '../ui/RichText.jsx';
import InfoSection from './InfoSection.jsx';

export default function MethodSection() {
  const cards = useServices().repositories.content.method();
  return (
    <InfoSection id="como-calculamos" title="Como a escala é montada">
      <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c, i) => (
          <li key={c.title} className="card grid content-start gap-2">
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-brand-soft font-bold text-brand">{i + 1}</span>
            <h3 className="m-0 text-lg">{c.title}</h3>
            <p className="m-0 text-muted"><RichText text={c.text} /></p>
          </li>
        ))}
      </ol>
    </InfoSection>
  );
}
