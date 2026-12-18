import Icon from './Icon.jsx';
import { faCircleExclamation } from './icons.js';

export default function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} className="m-0 flex items-center gap-2 text-sm font-semibold text-danger">
      <Icon icon={faCircleExclamation} />
      {children}
    </p>
  );
}
