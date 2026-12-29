import React from 'react';
import { formatNumber } from './dashboardLabels';

export default function TopArticlesCard({ topArticles, onOpenSection }) {
  return (
    <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="admin-panel-head">
        <h3 className="admin-panel-title">Top 6 bài viết nổi bật</h3>
        <button
          type="button"
          onClick={() => onOpenSection('articles')}
          style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
        >
          Quản lý bài →
        </button>
      </div>
      {topArticles.length === 0 ? (
        <div style={{ padding: '28px 18px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
          Chưa có bài viết xuất bản để xếp hạng.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569' }}>
                <th style={{ textAlign: 'left', padding: '10px 14px', fontWeight: '600' }}>Tiêu đề</th>
                <th style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '600', whiteSpace: 'nowrap' }}>Xem</th>
                <th style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '600', whiteSpace: 'nowrap' }}>Thích</th>
                <th style={{ textAlign: 'center', padding: '10px 12px', fontWeight: '600', whiteSpace: 'nowrap' }}>Kênh</th>
              </tr>
            </thead>
            <tbody>
              {topArticles.slice(0, 6).map((art) => (
                <tr key={art.id} style={{ borderBottom: '1px solid #EDF2F7' }}>
                  <td style={{ padding: '10px 14px', maxWidth: '280px' }}>
                    <a
                      href={`/bai-viet?id=${art.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#182230', fontWeight: '600', textDecoration: 'none', display: 'block', lineHeight: 1.35 }}
                    >
                      {art.title}
                    </a>
                    <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                      {art.category || 'Tin hoạt động'}
                      {art.publishedAt ? ` · ${String(art.publishedAt).slice(0, 10)}` : ''}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '700', color: '#0D3B6E', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {formatNumber(art.views)}
                  </td>
                  <td style={{ textAlign: 'right', padding: '10px 10px', color: '#475569', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {formatNumber(art.likes)}
                  </td>
                  <td style={{ textAlign: 'center', padding: '10px 12px', whiteSpace: 'nowrap' }}>
                    <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                      {art.hasFacebook && (
                        <span title="Đã đăng Facebook" style={{ background: '#EDF4FC', color: '#165699', border: '1px solid #BFDBFE', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                          FB
                        </span>
                      )}
                      {art.hasZalo && (
                        <span title="Đã đăng Zalo" style={{ background: '#F0F9FF', color: '#0369A1', border: '1px solid #BAE6FD', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                          Zalo
                        </span>
                      )}
                      {!art.hasFacebook && !art.hasZalo && (
                        <span title="Chỉ đăng Website" style={{ background: '#F1F5F9', color: '#475569', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                          Web
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
