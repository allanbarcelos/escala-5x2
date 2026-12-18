import { ContentCallout, Explainer } from '../ui/index.js';
import InfoSection from './InfoSection.jsx';

export default function RulesSection() {
  return (
    <InfoSection id="regras" title="O que diz a lei">
      <Explainer id="law" open />
      <ContentCallout id="agreementFirst" />
    </InfoSection>
  );
}
