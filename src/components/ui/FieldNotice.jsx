import Icon from './Icon.jsx';
import { faCircleCheck, faTriangleExclamation } from './icons.js';

// Informative note under a field. Never blocks input.
export default function FieldNotice({ id, notice }) {
  if (!notice) return null;
  return (
    <p id={id} className={`m-0 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold ${notice.differs ? 'bg-warn-soft text-ink' : 'bg-ok-soft text-ok'}`}>
      <Icon icon={notice.differs ? faTriangleExclamation : faCircleCheck} />
      {notice.text}
    </p>
  );
}
