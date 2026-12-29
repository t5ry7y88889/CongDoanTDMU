import React from 'react';
import { formatNumber } from './dashboardLabels';

export default function FacebookInsightsCard({ insights }) {
  return (
    <div className="admin-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="admin-panel-head">
        <h3 className="admin-panel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
          <i className="fa-brands fa-facebook" style={{ color: '#165699', fontSize: '14px' }} aria-hidden="true" />
          <span>Tương tác Fanpage Facebook (Meta Graph API)</span>
        </h3>
        <span style={{ fontSize: '12px', color: insights.available ? '#15803D' : '#475569', fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
          {insights.available
            ? `${formatNumber(insights.fetchedPosts)} bài có dữ liệu`
            : 'Đọc trực tiếp từ Meta'}
        </span>
      </div>
      <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
        {insights.available ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
              {[
                { label: 'Lượt cảm xúc', value: insights.totalReactions, color: '#0D3B6E', bg: '#EDF4FC' },
                { label: 'Bình luận', value: insights.totalComments, color: '#165699', bg: '#F8FAFC' },
                { label: 'Chia sẻ', value: insights.totalShares, color: '#15803D', bg: '#F0FDF4' }
              ].map((metric) => (
                <div key={metric.label} style={{ background: metric.bg, border: '1px solid #E2E8F0', borderRadius: '6px', padding: '10px 8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '19px', fontWeight: '700', color: metric.color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
                    {formatNumber(metric.value)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px', fontWeight: '500' }}>
                    {metric.label}
                  </div>
                </div>
              ))}
            </div>
            {Array.isArray(insights.posts) && insights.posts.length > 0 && (
              <div style={{ borderTop: '1px solid #EDF2F7', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {insights.posts.slice(0, 3).map((post) => (
                  <div key={post.fbPostId || post.articleId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                    <a
                      href={post.permalinkUrl || `/bai-viet?id=${post.articleId}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#182230', fontWeight: '600', textDecoration: 'none', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {post.title}
                    </a>
                    <span style={{ color: '#475569', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                      {formatNumber(post.reactions)} cảm xúc · {formatNumber(post.comments)} bình luận · {formatNumber(post.shares)} chia sẻ
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: '#475569', lineHeight: 1.55 }}>
            {insights.pageSummary && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                <div style={{ background: '#EDF4FC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '16px', fontWeight: '700', color: '#0D3B6E', fontVariantNumeric: 'tabular-nums' }}>
                    {formatNumber(insights.pageSummary.followersCount)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Người theo dõi</div>
                </div>
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '16px', fontWeight: '700', color: '#165699', fontVariantNumeric: 'tabular-nums' }}>
                    {formatNumber(insights.pageSummary.fanCount)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Lượt thích Trang</div>
                </div>
                <div style={{ background: '#F0FDF4', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '16px', fontWeight: '700', color: '#15803D', fontVariantNumeric: 'tabular-nums' }}>
                    {formatNumber(insights.totalPosts)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Bài đã đăng FB</div>
                </div>
              </div>
            )}
            {Array.isArray(insights.publishedPosts) && insights.publishedPosts.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {insights.publishedPosts.slice(0, 2).map((post) => (
                  <a
                    key={post.fbPostId || post.articleId}
                    href={post.permalinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', color: '#0D3B6E', fontWeight: '600', textDecoration: 'none', fontSize: '12px', padding: '6px 8px', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '5px' }}
                  >
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{post.title}</span>
                    <span style={{ whiteSpace: 'nowrap', flexShrink: 0, color: '#165699' }}>Xem trên FB ↗</span>
                  </a>
                ))}
              </div>
            )}
            <div>
              {insights.missingPermission === 'pages_read_user_content'
                ? 'Fanpage đã kết nối thành công. Để đọc chi tiết cảm xúc/bình luận từng bài viết, cần bổ sung quyền pages_read_user_content cho Page Token trên Meta Developer.'
                : insights.configured
                  ? (insights.totalPosts > 0
                    ? 'Chưa lấy được số liệu tương tác chi tiết từng bài từ Meta Graph API.'
                    : 'Chưa có bài viết nào được gắn mã bài đăng Fanpage Facebook để đo tương tác.')
                  : 'Chưa cấu hình mã truy cập Fanpage Facebook để đồng bộ lượt cảm xúc, bình luận và chia sẻ.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
