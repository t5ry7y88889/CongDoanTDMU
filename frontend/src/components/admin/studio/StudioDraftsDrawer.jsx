import React from 'react';

export default function StudioDraftsDrawer({
  isOpen,
  onClose,
  draftsList,
  draftsLoading,
  activeArticleId,
  isStartingNewArticle,
  onStartNew,
  onSelectDraft,
  onDeleteDraft
}) {
  if (!isOpen) return null;

  return (
    <aside style={{ width: '240px', background: '#FFF', borderRight: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', flexShrink: 0, zIndex: 20 }}>
      <div style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC' }}>
        <span style={{ fontSize: '11.5px', fontWeight: '800', color: '#002855' }}><i className="fa-solid fa-box-archive" style={{ marginRight: '5px' }} />Tủ Bản Thảo ({draftsList.length})</span>
        <button onClick={onClose} style={{ background: '#F1F5F9', color: '#475569', border: '1px solid #CBD5E1', borderRadius: '4px', padding: '3px 7px', fontSize: '10px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }} title="Thu gọn Tủ Bản Thảo">
          <i className="fa-solid fa-chevron-left" /> Thu gọn
        </button>
      </div>
      <div style={{ padding: '8px', borderBottom: '1px solid #F1F5F9' }}>
        <button
          onClick={onStartNew}
          style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', background: isStartingNewArticle ? '#F7F8FA' : '#FFF', border: isStartingNewArticle ? '1.5px solid #002855' : '1px dashed #CBD5E1', color: isStartingNewArticle ? '#002855' : '#475569', fontWeight: '700', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
        >
          <i className="fa-solid fa-plus" /> Tạo Bài Mới (Khởi động)
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
        {draftsLoading ? (
          <div style={{ fontSize: '11px', color: '#94A3B8', textAlign: 'center', padding: '20px 0' }}>Đang tải...</div>
        ) : draftsList.length === 0 ? (
          <div style={{ fontSize: '11px', color: '#94A3B8', textAlign: 'center', padding: '30px 8px', lineHeight: '1.5' }}>Chưa có bài nào.<br />Bấm &quot;+ Bài mới&quot; để bắt đầu!</div>
        ) : draftsList.map(d => {
          const isActive = activeArticleId === d.id && !isStartingNewArticle;
          const isRev = d.status === 'requires_revision';
          const isPend = d.status === 'pending_review';
          const isAppr = d.status === 'approved';
          const hasFb = Boolean(d.noi_dung_fb || d.NoiDungFB || d.packageData?.facebook?.caption);
          const hasZalo = Boolean(d.noi_dung_zalo || d.NoiDungZalo || d.packageData?.zalo?.message);

          return (
            <div
              key={d.id}
              id={`draft-item-${d.id}`}
              data-draft-id={d.id}
              style={{
                padding: '9px 10px',
                borderRadius: '6px',
                background: isActive ? '#F7F8FA' : (isRev ? '#FEF2F2' : 'transparent'),
                border: isActive ? '1px solid #CBD5E1' : (isRev ? '1px solid #FECACA' : '1px solid transparent'),
                position: 'relative'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => onSelectDraft(d)}
                  title={`Bản thảo #${d.id} - ${d.title || 'Chưa đặt tên'}${d.reviewNotes ? ' - ' + d.reviewNotes : ''}`}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    textAlign: 'left',
                    flex: 1,
                    fontSize: '12px',
                    fontWeight: isActive ? '800' : '600',
                    color: isActive ? '#002855' : (isRev ? '#B91C1C' : '#1E293B'),
                    lineHeight: '1.4',
                    cursor: 'pointer'
                  }}
                >
                  {d.title || 'Bản thảo chưa đặt tên'}
                </button>
                <button
                  type="button"
                  aria-label={`Xóa bản thảo ${d.title || d.id}`}
                  onClick={e => onDeleteDraft(d.id, e)}
                  style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '11px', padding: '2px 4px', flexShrink: 0 }}
                  title="Xóa bản thảo"
                >
                  <i className="fa-solid fa-trash-can" aria-hidden="true" />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <span style={{ fontSize: '9px', background: '#E2E8F0', color: '#475569', padding: '1px 4px', borderRadius: '2px' }}>Web</span>
                {hasFb && <span style={{ fontSize: '9px', background: '#E2E8F0', color: '#002855', padding: '1px 4px', borderRadius: '2px' }}>FB</span>}
                {hasZalo && <span style={{ fontSize: '9px', background: '#DCFCE7', color: '#15803D', padding: '1px 4px', borderRadius: '2px' }}>Zalo</span>}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px', fontSize: '10px', color: '#475569' }}>
                <span>
                  {isRev && <span style={{ color: '#B91C1C', fontWeight: '700' }}>Cần sửa | </span>}
                  {isPend && <span style={{ color: '#B45309', fontWeight: '700' }}>Chờ duyệt | </span>}
                  {isAppr && <span style={{ color: '#15803D', fontWeight: '700' }}>Đã duyệt | </span>}
                  {(() => { try { const dt = new Date(d.updatedAt || d.createdAt); return isNaN(dt) ? 'Bản nháp' : dt.toLocaleDateString('vi-VN'); } catch { return 'Bản nháp'; } })()}
                </span>
                <span style={{ background: isActive ? '#CBD5E1' : '#E2E8F0', padding: '1px 4px', borderRadius: '3px', color: isActive ? '#002855' : '#475569', fontWeight: '700' }}>#{d.id}</span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
