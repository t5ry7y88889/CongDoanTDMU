import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminEmptyState,
  AdminStatusBadge
} from '../common';
import { notify, confirmAction } from '../../../utils/dialog';
import { belongsToBoard } from './orgShared';

export default function BoardsTab({ ref, boards, allBoardsCount, cadres = [], loading = false, onReload }) {
  const [editingBoard, setEditingBoard] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formBoard, setFormBoard] = useState({
    name: '',
    tenure: 'Nhiệm kỳ 2023 - 2028',
    description: '',
    orderIndex: 1
  });

  const openAddBoardModal = () => {
    setFormBoard({
      name: '',
      tenure: 'Nhiệm kỳ 2023 - 2028',
      description: '',
      orderIndex: (allBoardsCount ?? boards.length) + 1
    });
    setEditingBoard({});
  };

  const openEditBoardModal = (b) => {
    setFormBoard({
      name: b.name || b.TenToChuc || '',
      tenure: b.tenure || b.NhiemKy || 'Nhiệm kỳ 2023 - 2028',
      description: b.description || b.MoTaChucNang || '',
      orderIndex: b.orderIndex !== undefined ? b.orderIndex : (b.ThuTuHienThi || 0)
    });
    setEditingBoard(b);
  };

  const handleSaveBoard = async (e) => {
    e.preventDefault();
    if (!formBoard.name.trim()) {
      notify('Vui lòng nhập tên ban / bộ phận!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingBoard && (editingBoard.id || editingBoard.MaToChuc));
      const boardId = editingBoard.id || editingBoard.MaToChuc;
      const url = isEdit ? `/api/organizations/${boardId}` : '/api/organizations';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formBoard)
      }).then((r) => r.json());

      if (res.success) {
        notify(`${res.message || 'Đã lưu thông tin ban thành công!'}`);
        setEditingBoard(null);
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu thông tin ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBoard = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa "${name}" khỏi cơ cấu tổ chức? Các cán bộ thuộc ban này sẽ được giữ lại nhưng không thuộc ban nào.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/organizations/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        notify('Đã xóa ban thành công!');
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  useImperativeHandle(ref, () => ({
    openAdd: openAddBoardModal
  }));

  const countCadresForBoard = (board) => {
    const bId = Number(board.id || board.MaToChuc);
    if (!bId) return 0;
    return cadres.filter((c) => belongsToBoard(c, bId, null)).length;
  };

  const isEditMode = Boolean(editingBoard && (editingBoard.id || editingBoard.MaToChuc));

  return (
    <>
      <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflowX: 'auto' }}>
        <div style={{ padding: '14px 18px', background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-shield-halved" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Danh sách các ban và hội đồng Công đoàn</span>
          </div>
          <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
            Hiển thị {boards.length} ban
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '20px' }}>
            <AdminLoadingState message="Đang tải danh sách các ban chuyên đề..." rows={4} />
          </div>
        ) : boards.length === 0 ? (
          <div style={{ padding: '20px' }}>
            <AdminEmptyState
              title="Không tìm thấy ban chuyên đề nào"
              description="Chưa có ban nào phù hợp với từ khóa tìm kiếm hiện tại."
              actionLabel={(allBoardsCount ?? 0) === 0 ? 'Thêm ban mới' : undefined}
              onAction={(allBoardsCount ?? 0) === 0 ? openAddBoardModal : undefined}
            />
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                <th style={{ padding: '12px 16px', width: '60px', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '12px 16px', minWidth: '220px' }}>Tên ban / cơ quan</th>
                <th style={{ padding: '12px 16px', width: '175px' }}>Nhiệm kỳ</th>
                <th style={{ padding: '12px 16px', minWidth: '250px' }}>Chức năng và quyền hạn</th>
                <th style={{ padding: '12px 16px', width: '90px', textAlign: 'center' }}>Thứ tự</th>
                <th style={{ padding: '12px 16px', width: '130px', textAlign: 'center' }}>Số cán bộ</th>
                <th style={{ padding: '12px 16px', width: '96px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {boards.map((b, index) => {
                const cadreCount = countCadresForBoard(b);
                return (
                  <tr
                    key={b.id || b.MaToChuc || index}
                    style={{ borderBottom: '1px solid #DCE6F2', transition: 'background 0.12s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#F4F7FB'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
                  >
                    <td style={{ padding: '13px 16px', textAlign: 'center', fontWeight: '600', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                      {index + 1}
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <i className="fa-solid fa-shield-halved" style={{ color: '#154E8A' }} aria-hidden="true" />
                        <strong style={{ color: '#0F3D6E', fontSize: '14px', fontWeight: '600' }}>{b.name || b.TenToChuc}</strong>
                      </div>
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: '12.5px', color: '#475569' }}>
                      <span style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', padding: '3px 8px', borderRadius: '4px', fontWeight: '600', fontSize: '12px' }}>
                        {b.tenure || b.NhiemKy || 'Nhiệm kỳ 2023 - 2028'}
                      </span>
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: '12.5px', color: '#334155', lineHeight: 1.45 }}>
                      {b.description || b.MoTaChucNang || 'Chức năng, quyền hạn theo Điều lệ Công đoàn.'}
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center', fontWeight: '600', color: '#154E8A', fontVariantNumeric: 'tabular-nums' }}>
                      {b.orderIndex !== undefined ? b.orderIndex : (b.ThuTuHienThi || (index + 1))}
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                      <AdminStatusBadge tone={cadreCount > 0 ? 'info' : 'neutral'}>
                        {cadreCount} cán bộ
                      </AdminStatusBadge>
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                      <RowActionMenu
                        label={`Tác vụ ban ${b.name || b.TenToChuc}`}
                        items={[
                          {
                            label: 'Chỉnh sửa ban',
                            icon: 'fa-solid fa-pen-to-square',
                            onClick: () => openEditBoardModal(b)
                          },
                          { divider: true },
                          {
                            label: 'Xóa ban',
                            icon: 'fa-solid fa-trash',
                            danger: true,
                            onClick: () => handleDeleteBoard(b.id || b.MaToChuc, b.name || b.TenToChuc)
                          }
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <AdminModal
        isOpen={Boolean(editingBoard)}
        onClose={() => setEditingBoard(null)}
        title={isEditMode ? `Chỉnh sửa ban: ${formBoard.name}` : 'Thêm ban / hội đồng mới'}
        subtitle="Cập nhật tên ban chuyên đề, nhiệm kỳ và mô tả chức năng nhiệm vụ."
        width={540}
        footer={(
          <>
            <button type="button" onClick={() => setEditingBoard(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="board-editor-form" disabled={saving} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : (isEditMode ? 'Lưu thay đổi' : 'Thêm ban mới')}
            </button>
          </>
        )}
      >
        <form id="board-editor-form" onSubmit={handleSaveBoard} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="board-name" className="admin-label">Tên ban / cơ quan (*)</label>
              <input
                id="board-name"
                type="text"
                required
                value={formBoard.name}
                onChange={(e) => setFormBoard({ ...formBoard, name: e.target.value })}
                placeholder="Nhập tên ban chuyên môn"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="board-order" className="admin-label">Thứ tự hiển thị</label>
              <input
                id="board-order"
                type="number"
                value={formBoard.orderIndex}
                onChange={(e) => setFormBoard({ ...formBoard, orderIndex: parseInt(e.target.value, 10) || 0 })}
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="board-tenure" className="admin-label">Nhiệm kỳ hoạt động</label>
            <input
              id="board-tenure"
              type="text"
              value={formBoard.tenure}
              onChange={(e) => setFormBoard({ ...formBoard, tenure: e.target.value })}
              placeholder="Nhiệm kỳ 2023 - 2028"
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="board-description" className="admin-label">Chức năng và quyền hạn</label>
            <textarea
              id="board-description"
              rows={3}
              value={formBoard.description}
              onChange={(e) => setFormBoard({ ...formBoard, description: e.target.value })}
              placeholder="Mô tả chức năng, quyền hạn hoạt động của ban..."
              className="admin-textarea"
            />
          </div>
        </form>
      </AdminModal>
    </>
  );
}
