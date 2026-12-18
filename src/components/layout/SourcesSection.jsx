import { useServices } from '../../hooks/useServices.js';
import { formatDate } from '../../lib/format.js';
import SourceLink from '../ui/SourceLink.jsx';
import InfoSection from './InfoSection.jsx';

export default function SourcesSection() {
  const { meta, repositories } = useServices();
  return (
    <InfoSection
      id="fontes"
      title="Fontes oficiais"
      intro={`Leis, decretos e portarias que fundamentam cada regra. Última revisão: ${formatDate(meta.lastReview)}. A regulamentação da EC 141/2026 ainda está em andamento: confira sempre o texto oficial.`}
    >
      <div className="grid gap-4 md:grid-cols-3">
        {repositories.sources.groups().map((group) => (
          <div key={group.title} className="card">
            <h3 className="mb-3 mt-0 text-lg">{group.title}</h3>
            <ul className="m-0 grid list-none gap-3 p-0">
              {group.ids.map((id) => (
                <li key={id} className="grid gap-0.5">
                  <SourceLink id={id} />
                  <span className="text-sm text-muted">{repositories.sources.get(id).org}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </InfoSection>
  );
}
