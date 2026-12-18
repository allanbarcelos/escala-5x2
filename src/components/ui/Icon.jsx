import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

// Decorative by default: the text next to it says what it means. Pass `label` when the icon
// stands alone, so screen readers announce it.
export default function Icon({ icon, label, className = '', ...rest }) {
  return (
    <FontAwesomeIcon
      icon={icon}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
      {...rest}
    />
  );
}
