import React from 'react';
import { monoStyle } from './dashboardLabels';

export default function PriorityQueue({ stats, pendingEditorial, onOpenSection }) {
  return (
    <section aria-label="Đầu việc cần xử lý" className="admin-priority-grid">
      <div className="admin-priority-cell">
        <div>
          <div className="admin-priority-top">
            <span className="admin-ledger-label">Bài viết chờ thẩm định</span>
            <span className={`admin-priority-num ${pendingEditorial > 0 ? 'is-alert' : ''}`}>
              {pendingEditorial}
            </span>
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
            <span style={monoStyle}>{stats.pendingReviewCount}</span> chờ duyệt · <span style={monoStyle}>{stats.revisionCount}</span> cần chỉnh sửa
          </div>
        </div>
        <div>
          <button type="button" onClick={() => onOpenSection('articles')} className="action-btn studio-btn-secondary">
            <span>Mở hàng đợi kiểm duyệt</span>
            <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="admin-priority-cell">
        <div>
          <div className="admin-priority-top">
            <span className="admin-ledger-label">Thư góp ý chưa phản hồi</span>
            <span className={`admin-priority-num ${stats.pendingFeedbackCount > 0 ? 'is-alert' : ''}`}>
              {stats.pendingFeedbackCount}
            </span>
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
            Tổng cộng <span style={monoStyle}>{stats.feedbackCount}</span> thư đoàn viên đã tiếp nhận
          </div>
        </div>
        <div>
          <button type="button" onClick={() => onOpenSection('feedback')} className="action-btn studio-btn-secondary">
            <span>Phản hồi đoàn viên</span>
            <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="admin-priority-cell">
        <div>
          <div className="admin-priority-top">
            <span className="admin-ledger-label">Xuất bản đa kênh</span>
            <span className="admin-priority-num">{stats.publishedCount}</span>
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
            Web <span style={monoStyle}>{stats.publishedCount}</span> · FB <span style={monoStyle}>{stats.fbDispatched}</span> · Zalo <span style={monoStyle}>{stats.zaloDispatched}</span>
          </div>
        </div>
        <div>
          <button type="button" onClick={() => onOpenSection('ai-creator')} className="action-btn studio-btn-primary">
            <i className="fa-solid fa-pen-nib" style={{ fontSize: '12px' }} aria-hidden="true" />
            <span>Soạn tin bài mới</span>
          </button>
        </div>
      </div>
    </section>
  );
}
