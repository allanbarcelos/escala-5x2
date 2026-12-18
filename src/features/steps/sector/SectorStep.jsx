import { ChoiceGroup, ContentCallout, SourcesInline } from '../../../components/ui/index.js';
import { useServices } from '../../../hooks/useServices.js';
import { formatDuration } from '../../../lib/time.js';
import { SECTOR_ICONS } from './sectorIcons.js';

export default function SectorStep({ data, setData }) {
  const { sectors, formDefaults, calculator } = useServices();
  const list = sectors.sectors();
  const sector = list.find((s) => s.id === data.sectorId);
  const context = sectors.resolve(data.sectorId, data.activityId);
  const { limits, sundayWeeks } = calculator.context(data);

  const chooseActivity = (sectorId, activityId) => setData((d) => formDefaults.applyActivity(d, sectorId, activityId));

  return (
    <>
      <ChoiceGroup
        legend="Ramo da empresa"
        name="sector"
        columns={3}
        value={data.sectorId}
        onChange={(sectorId) => chooseActivity(sectorId, list.find((s) => s.id === sectorId)?.activities[0]?.id ?? '')}
        options={list.map((s) => ({ value: s.id, label: s.label, icon: SECTOR_ICONS[s.id] }))}
      />

      {sector && (
        <div className="motion-safe:animate-slide-up" key={sector.id}>
          <ChoiceGroup
            legend="Atividade"
            name="activity"
            columns={2}
            hint="Trazemos horários e funções típicos da atividade. Você ajusta tudo no próximo passo."
            value={data.activityId}
            onChange={(activityId) => chooseActivity(data.sectorId, activityId)}
            options={sector.activities.map((a) => ({ value: a.id, label: a.label }))}
          />
        </div>
      )}

      {context && context.regimes.length > 1 && (
        <ChoiceGroup
          legend="Tipo de escala"
          name="regime"
          value={data.regime}
          onChange={(regime) => setData((d) => ({ ...d, regime }))}
          options={context.regimes.map((r) => ({ value: r.id, label: r.label, description: r.description }))}
        />
      )}

      {context && (
        <div className="grid gap-3" aria-live="polite">
          <ContentCallout
            id={limits.regime.callout}
            vars={{ restDays: limits.restDays, weeklyHours: limits.weeklyMinutes / 60, daily: formatDuration(limits.dailyMinutes), sundayWeeks }}
          />
          {limits.workweek.transitional && limits.regime.kind !== 'alternating' && <ContentCallout id="transition42" />}
          {context.callouts.map((id) => <ContentCallout key={id} id={id} />)}
          <SourcesInline sources={context.sources} />
        </div>
      )}
    </>
  );
}
