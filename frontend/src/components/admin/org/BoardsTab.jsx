import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import { notify, confirmAction } from '../../../utils/dialog';
import { MODAL_FIELD_STYLE, MODAL_LABEL_STYLE } from './orgShared';

export default function BoardsTab({ ref, boards, onReload }) {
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
      orderIndex: boards.length + 1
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
      notify('Vui lòng nhập Tên Ban / Bộ phận!');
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
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message || 'Đã lưu thông tin Ban thành công!'}`);
        setEditingBoard(null);
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu Ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBoard = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa "${name}" khỏi cơ cấu tổ chức? Các cán bộ thuộc Ban này sẽ được giữ lại nhưng không thuộc ban nào.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/organizations/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        notify('Đã xóa Ban thành công!');
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa Ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  useImperativeHandle(ref, () => ({
    openAdd: openAddBoardModal
  }));

  return (
    <>
      <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
        <div style={{ padding: '14px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: '600', color: '#0B4F9C', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-shield-halved" style={{ color: '#0B4F9C' }} />
            Danh sách các ban / hội đồng Công đoàn
          </div>
          <button
            type="button"
            onClick={openAddBoardModal}
            style={{ background: '#0B4F9C', color: 'white', border: 'none', padding: '7px 14px', borderRadius: '6px', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <i className="fa-solid fa-plus" /> Thêm Ban Mới
          </button>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
          <thead>
            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
              <th style={{ padding: '14px 16px', width: '60px', textAlign: 'center' }}>STT</th>
              <th style={{ padding: '14px 16px', minWidth: '220px' }}>Tên Ban / Cơ Quan</th>
              <th style={{ padding: '14px 16px', width: '180px' }}>Nhiệm Kỳ</th>
              <th style={{ padding: '14px 16px', minWidth: '260px' }}>Chức Năng &amp; Quyền Hạn</th>
              <th style={{ padding: '14px 16px', width: '90px', textAlign: 'center' }}>Thứ Tự</th>
              <th style={{ padding: '14px 16px', width: '130px', textAlign: 'center' }}>Trạng Thái</th>
              <th style={{ padding: '14px 16px', width: '140px', textAlign: 'center' }}>Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            {boards.map((b, index) => (
              <tr
                key={b.id || b.MaToChuc}
                style={{ borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                onMouseLeave={e => e.currentTarget.style.background = '#FFF'}
              >
                <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '600', color: '#52627A' }}>
                  {index + 1}
                </td>
                <td style={{ padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-shield-halved" style={{ color: '#0B4F9C' }} />
                    <strong style={{ color: '#0B4F9C', fontSize: '14px', fontWeight: '600' }}>{b.name || b.TenToChuc}</strong>
                  </div>
                </td>
                <td style={{ padding: '14px 16px', fontSize: '12.5px', color: '#475569' }}>
                  <span style={{ background: '#F1F5F9', padding: '3px 8px', borderRadius: '4px', fontWeight: '600' }}>
                    {b.tenure || b.NhiemKy || 'Nhiệm kỳ 2023 - 2028'}
                  </span>
                </td>
                <td style={{ padding: '14px 16px', fontSize: '12.5px', color: '#334155' }}>
                  {b.description || b.MoTaChucNang || 'Chức năng, quyền hạn theo Điều lệ Công đoàn.'}
                </td>
                <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C' }}>
                  {b.orderIndex !== undefined ? b.orderIndex : (b.ThuTuHienThi || (index + 1))}
                </td>
                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                  <span style={{ background: '#DEF7EC', color: '#03543F', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <i className="fa-solid fa-circle-check" /> Hoạt động
                  </span>
                </td>
                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                  <RowActionMenu
                    label={`Tác vụ ban ${b.name || b.TenToChuc}`}
                    items={[
                      {
                        label: 'Chỉnh sửa Ban',
                        icon: 'fa-solid fa-pen-to-square',
                        onClick: () => openEditBoardModal(b)
                      },
                      { divider: true },
                      {
                        label: 'Xóa Ban',
                        icon: 'fa-solid fa-trash',
                        danger: true,
                        onClick: () => handleDeleteBoard(b.id || b.MaToChuc, b.name || b.TenToChuc)
                      }
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingBoard && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '540px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '600' }}>
                <i className="fa-solid fa-shield-halved me-2" aria-hidden="true" />
                {editingBoard.id ? `Chỉnh Sửa Ban: ${formBoard.name}` : 'Thêm Ban / Hội Đồng Mới'}
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingBoard(null)} style={{ background: 'none', border: 'none', color: '#E2E7EE', fontSize: '18px', cursor: 'pointer', padding: '4px 6px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveBoard} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Tên Ban / Cơ Quan (*):</label>
                  <input
                    type="text"
                    required
                    value={formBoard.name}
                    onChange={e => setFormBoard({ ...formBoard, name: e.target.value })}
                    placeholder="Nhập tên ban chuyên môn"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Thứ Tự:</label>
                  <input
                    type="number"
                    value={formBoard.orderIndex}
                    onChange={e => setFormBoard({ ...formBoard, orderIndex: parseInt(e.target.value, 10) || 0 })}
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Nhiệm Kỳ Hoạt Động:</label>
                <input
                  type="text"
                  value={formBoard.tenure}
                  onChange={e => setFormBoard({ ...formBoard, tenure: e.target.value })}
                  placeholder="Nhiệm kỳ 2023 - 2028"
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Chức Năng &amp; Quyền Hạn:</label>
                <textarea
                  rows="3"
                  value={formBoard.description}
                  onChange={e => setFormBoard({ ...formBoard, description: e.target.value })}
                  placeholder="Mô tả chức năng, quyền hạn hoạt động của Ban..."
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEditingBoard(null)}
                  style={{ padding: '8px 16px', border: '1px solid #CBD3DE', borderRadius: '6px', background: 'white', color: '#475569', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ padding: '8px 20px', border: 'none', borderRadius: '6px', background: '#0B4F9C', color: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingBoard.id ? 'Lưu Thay Đổi' : 'Thêm Ban Mới')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
