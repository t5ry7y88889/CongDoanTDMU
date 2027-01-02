export default function AdminPageHeader({ title, subtitle, actions }) {
  return (
    <header className="admin-page-header">
      <div className="admin-page-header__heading">
        <h1 className="admin-page-title">{title}</h1>
        {subtitle && <p className="admin-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </header>
  );
}
