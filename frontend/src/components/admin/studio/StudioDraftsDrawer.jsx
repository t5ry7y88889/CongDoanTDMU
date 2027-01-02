import React, { useEffect } from 'react';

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
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('.admin-modal-backdrop')) return;
      onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Tủ bản thảo"
      style={{
        width: '248px',
        background: '#FFFFFF',
        borderRight: '1px solid #DCE6F2',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        zIndex: 20
      }}
    >
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid #DCE6F2',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#F4F7FB'
        }}
      >
        <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <i className="fa-solid fa-box-archive" aria-hidden="true" />
          <span>Tủ bản thảo ({draftsList.length})</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: '#FFFFFF',
            color: '#475569',
            border: '1px solid #94A3B8',
            borderRadius: '6px',
            padding: '4px 8px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px'
          }}
          title="Thu gọn tủ bản thảo (Esc)"
        >
          <i className="fa-solid fa-chevron-left" aria-hidden="true" />
          <span>Thu gọn</span>
        </button>
      </div>

      <div style={{ padding: '8px', borderBottom: '1px solid #DCE6F2' }}>
        <button
          type="button"
          onClick={onStartNew}
          style={{
            width: '100%',
            padding: '7px 10px',
            borderRadius: '6px',
            background: isStartingNewArticle ? '#EAF2FB' : '#FFFFFF',
            border: isStartingNewArticle ? '1.5px solid #154E8A' : '1px solid #94A3B8',
            color: isStartingNewArticle ? '#0F3D6E' : '#334155',
            fontWeight: 700,
            fontSize: '12px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px'
          }}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          <span>Tạo bài mới</span>
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {draftsLoading ? (
          <div style={{ fontSize: '12px', color: '#526277', textAlign: 'center', padding: '20px 0' }}>
            Đang tải danh sách bản thảo...
          </div>
        ) : draftsList.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#526277', textAlign: 'center', padding: '28px 8px', lineHeight: 1.55 }}>
            Chưa có bản thảo nào.
            <br />
            Bấm &quot;Tạo bài mới&quot; để bắt đầu soạn thảo.
          </div>
        ) : (
          draftsList.map((d) => {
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
                  background: isActive ? '#EAF2FB' : (isRev ? '#FEF2F2' : '#FFFFFF'),
                  border: isActive ? '1px solid #154E8A' : (isRev ? '1px solid #FECACA' : '1px solid #DCE6F2'),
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
                      fontSize: '12.5px',
                      fontWeight: isActive ? 700 : 600,
                      color: isActive ? '#0F3D6E' : (isRev ? '#B91C1C' : '#1E293B'),
                      lineHeight: 1.4,
                      cursor: 'pointer'
                    }}
                  >
                    {d.title || 'Bản thảo chưa đặt tên'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa bản thảo ${d.title || d.id}`}
                    onClick={(e) => onDeleteDraft(d.id, e)}
                    style={{ background: 'none', border: 'none', color: '#526277', cursor: 'pointer', fontSize: '12px', padding: '2px 4px', flexShrink: 0 }}
                    title="Xóa bản thảo"
                  >
                    <i className="fa-solid fa-trash-can" aria-hidden="true" />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '5px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11.5px', background: '#F1F5F9', color: '#334155', padding: '1px 5px', borderRadius: '4px', border: '1px solid #CBD5E1' }}>Web</span>
                  {hasFb && <span style={{ fontSize: '11.5px', background: '#EAF2FB', color: '#154E8A', padding: '1px 5px', borderRadius: '4px', border: '1px solid #BFDBFE' }}>FB</span>}
                  {hasZalo && <span style={{ fontSize: '11.5px', background: '#F0FDF4', color: '#15803D', padding: '1px 5px', borderRadius: '4px', border: '1px solid #BBF7D0' }}>Zalo</span>}
                  {isRev && <span style={{ fontSize: '11.5px', background: '#FEF2F2', color: '#B91C1C', padding: '1px 5px', borderRadius: '4px', border: '1px solid #FECACA', fontWeight: 700 }}>Cần sửa</span>}
                  {isPend && <span style={{ fontSize: '11.5px', background: '#EAF2FB', color: '#154E8A', padding: '1px 5px', borderRadius: '4px', border: '1px solid #BFDBFE', fontWeight: 700 }}>Chờ duyệt</span>}
                  {isAppr && <span style={{ fontSize: '11.5px', background: '#F0FDF4', color: '#15803D', padding: '1px 5px', borderRadius: '4px', border: '1px solid #BBF7D0', fontWeight: 700 }}>Đã duyệt</span>}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', fontSize: '11.5px', color: '#526277' }}>
                  <span>
                    {(() => {
                      try {
                        const dt = new Date(d.updatedAt || d.createdAt);
                        return Number.isNaN(dt.getTime()) ? 'Bản nháp' : dt.toLocaleDateString('vi-VN');
                      } catch {
                        return 'Bản nháp';
                      }
                    })()}
                  </span>
                  <span style={{ background: isActive ? '#FFFFFF' : '#F1F5F9', padding: '1px 5px', borderRadius: '4px', color: isActive ? '#0F3D6E' : '#475569', fontWeight: 700 }}>
                    #{d.id}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
