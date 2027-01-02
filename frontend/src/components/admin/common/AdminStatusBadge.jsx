const VALID_TONES = new Set(['success', 'danger', 'info', 'neutral']);

export default function AdminStatusBadge({
  tone = 'neutral',
  icon,
  children,
  className = ''
}) {
  const safeTone = VALID_TONES.has(tone) ? tone : 'neutral';
  const classes = `admin-badge admin-badge--${safeTone}${className ? ` ${className}` : ''}`;

  return (
    <span className={classes}>
      {icon && <i className={icon} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
