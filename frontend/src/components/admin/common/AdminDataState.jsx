export function AdminLoadingState({
  message = 'Đang tải dữ liệu...',
  rows = 3
}) {
  const rowCount = Math.max(1, Math.min(8, Number(rows) || 3));

  return (
    <div className="admin-state-box" role="status" aria-live="polite">
      <div className="admin-state-box__skeleton-list" aria-hidden="true">
        {Array.from({ length: rowCount }).map((_, idx) => (
          <div
            key={idx}
            className={`admin-skeleton-row${idx === rowCount - 1 ? ' admin-skeleton-row--short' : ''}`}
          />
        ))}
      </div>
      <p className="admin-state-box__desc">{message}</p>
    </div>
  );
}

export function AdminErrorState({
  title = 'Không thể tải dữ liệu',
  message = 'Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng kiểm tra lại và thử lại.',
  onRetry,
  retryLabel = 'Thử lại'
}) {
  return (
    <div className="admin-state-box admin-state-box--error" role="alert">
      <i className="fa-solid fa-circle-exclamation admin-state-box__icon" aria-hidden="true" />
      <h2 className="admin-state-box__title">{title}</h2>
      {message && <p className="admin-state-box__desc">{message}</p>}
      {typeof onRetry === 'function' && (
        <button
          type="button"
          className="admin-btn admin-btn--secondary"
          onClick={onRetry}
        >
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

export function AdminEmptyState({
  title = 'Chưa có dữ liệu',
  description = 'Chưa ghi nhận mục nào phù hợp với bộ lọc hiện tại.',
  actionLabel,
  onAction,
  icon = 'fa-regular fa-folder-open'
}) {
  return (
    <div className="admin-state-box">
      {icon && <i className={`${icon} admin-state-box__icon`} aria-hidden="true" />}
      <h2 className="admin-state-box__title">{title}</h2>
      {description && <p className="admin-state-box__desc">{description}</p>}
      {actionLabel && typeof onAction === 'function' && (
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
