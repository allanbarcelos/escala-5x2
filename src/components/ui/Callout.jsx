import Icon from './Icon.jsx';
import { faCircleCheck, faCircleInfo, faCircleXmark, faShieldHalved, faTriangleExclamation } from './icons.js';

const TONES = {
  info: { box: 'border-info bg-info-soft', icon: faCircleInfo, iconClass: 'text-info', name: 'Informação' },
  warning: { box: 'border-warn bg-warn-soft', icon: faTriangleExclamation, iconClass: 'text-warn', name: 'Atenção' },
  success: { box: 'border-ok bg-ok-soft', icon: faCircleCheck, iconClass: 'text-ok', name: 'Tudo certo' },
  privacy: { box: 'border-ok bg-ok-soft', icon: faShieldHalved, iconClass: 'text-ok', name: 'Privacidade' },
  danger: { box: 'border-danger bg-danger-soft', icon: faCircleXmark, iconClass: 'text-danger', name: 'Problema' },
};

export default function Callout({ tone = 'info', title, children, className = '' }) {
  const t = TONES[tone] ?? TONES.info;
  return (
    <div className={`flex gap-3 rounded-xl border-l-4 p-4 ${t.box} ${className}`} role={tone === 'warning' || tone === 'danger' ? 'note' : undefined}>
      <Icon icon={t.icon} className={`mt-1 shrink-0 text-lg ${t.iconClass}`} />
      <div className="min-w-0 [&_p:last-child]:mb-0 [&_ul]:m-0 [&_ul]:grid [&_ul]:gap-1.5 [&_ul]:pl-5 [&_ul]:list-disc">
        <span className="sr-only">{t.name}: </span>
        {title && <p className="mb-1 font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
