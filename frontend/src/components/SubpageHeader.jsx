import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Shared institutional subpage header band (V7 Unified University Portal).
 * Provides consistent breadcrumb, H1, concise description, and optional right slot (search / stats).
 */
const SubpageHeader = ({ breadcrumbs = [], title, description, rightSlot = null }) => {
  return (
    <section className="subpage-banner">
      <div className="container">
        <nav className="subpage-breadcrumb" aria-label="Đường dẫn trang">
          <Link to="/">Trang chủ</Link>
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              <span className="subpage-breadcrumb-sep" aria-hidden="true">/</span>
              {crumb.to ? (
                <Link to={crumb.to}>{crumb.label}</Link>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>

        <div className="subpage-banner-row">
          <div className="subpage-banner-copy">
            <h1 className="subpage-banner-title">{title}</h1>
            {description && <p className="subpage-banner-desc">{description}</p>}
          </div>
          {rightSlot && <div className="subpage-banner-slot">{rightSlot}</div>}
        </div>
      </div>
    </section>
  );
};

export default SubpageHeader;
