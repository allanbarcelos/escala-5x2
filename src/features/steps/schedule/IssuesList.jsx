import { Icon, RichText } from '../../../components/ui/index.js';
import { faCircleCheck, faCircleInfo, faCircleXmark, faTriangleExclamation } from '../../../components/ui/icons.js';
import { useFormText } from '../../../hooks/useFormText.js';
import { useServices } from '../../../hooks/useServices.js';
import { formatDuration } from '../../../lib/time.js';

const ORDER = { error: 0, warning: 1, info: 2 };
const STYLE = {
  error: { icon: faCircleXmark, box: 'border-danger bg-danger-soft', text: 'text-danger' },
  warning: { icon: faTriangleExclamation, box: 'border-warn bg-warn-soft', text: 'text-warn' },
  info: { icon: faCircleInfo, box: 'border-info bg-info-soft', text: 'text-info' },
};
const VISIBLE = 8;

export default function IssuesList({ issues }) {
  const content = useServices().repositories.content;
  const t = useFormText();
  if (!issues.length) {
    return (
      <p className="m-0 flex items-center gap-3 rounded-xl border border-ok bg-ok-soft p-4 font-semibold">
        <Icon icon={faCircleCheck} className="text-xl text-ok" />
        Escala dentro das regras: repousos, limites diários e semanais, 11 horas entre jornadas e rodízio de domingos.
      </p>
    );
  }
  const sorted = [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  const render = (issue, i) => {
    const vars = {
      ...issue.vars,
      week: issue.week !== undefined ? issue.week + 1 : undefined,
      day: issue.day !== undefined ? t.dayLong(issue.day).toLowerCase() : undefined,
      minutes: issue.vars?.minutes !== undefined ? formatDuration(issue.vars.minutes) : undefined,
    };
    const s = STYLE[issue.severity];
    return (
      <li key={i} className={`flex items-start gap-3 rounded-lg border-l-4 px-3 py-2 text-sm ${s.box}`}>
        <Icon icon={s.icon} className={`mt-0.5 ${s.text}`} />
        <span>
          <strong className={`mr-1 ${s.text}`}>{content.label(`severity_${issue.severity}`)}:</strong>
          <RichText text={content.issue(issue.code)} vars={vars} />
        </span>
      </li>
    );
  };
  const counts = Object.keys(ORDER).map((k) => [k, issues.filter((i) => i.severity === k).length]).filter(([, n]) => n);
  return (
    <section aria-labelledby="issues-title" className="grid gap-3">
      <h3 id="issues-title" className="m-0 text-xl">
        Pontos de atenção <span className="text-base font-normal text-muted">({counts.map(([k, n]) => `${n} ${content.label(`severity_${k}`).toLowerCase()}`).join(', ')})</span>
      </h3>
      <ul className="m-0 grid list-none gap-2 p-0">{sorted.slice(0, VISIBLE).map(render)}</ul>
      {sorted.length > VISIBLE && (
        <details className="group">
          <summary className="btn btn-ghost btn-sm w-fit list-none [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Ver mais {sorted.length - VISIBLE}</span>
            <span className="hidden group-open:inline">Ver menos</span>
          </summary>
          <ul className="m-0 mt-2 grid list-none gap-2 p-0">{sorted.slice(VISIBLE).map((issue, i) => render(issue, i + VISIBLE))}</ul>
        </details>
      )}
    </section>
  );
}
