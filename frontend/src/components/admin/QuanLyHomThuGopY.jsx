import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';

export default function QuanLyHomThuGopY() {
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'resolved'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);

  // Form state for reply
  const [replyText, setReplyText] = useState('');
  const [signerTitle, setSignerTitle] = useState('Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một');
  const [emailSubject, setEmailSubject] = useState('');
  const [sendEmailNotify, setSendEmailNotify] = useState(true);
  const [activeModalTab, setActiveModalTab] = useState('compose'); // 'compose' | 'preview'
  const [saving, setSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  const fetchFeedbacks = async () => {
    try {
      const res = await fetch('/api/feedback').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setFeedbacks(res.data);
      }
    } catch (e) {
      console.error('Lỗi nạp góp ý:', e);
    } finally {
      setLoading(false);
    }
  };

  const loadFeedbacks = () => {
    setLoading(true);
    return fetchFeedbacks();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchFeedbacks(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const openReplyModal = (item) => {
    setSelectedItem(item);
    const existingReply = item.response || item.reply || item.TraLoi || '';
    setReplyText(existingReply);
    setSignerTitle('Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một');
    const title = item.title || item.TieuDe || 'Ý kiến đóng góp công đoàn';
    setEmailSubject(`[Công Đoàn TDMU] Phản hồi ý kiến: "${title}"`);
    setSendEmailNotify(Boolean(item.email || item.Email));
    setActiveModalTab('compose');
    setSaveSuccessMsg('');
  };

  // Quick reply templates
  const applyTemplate = (tplType) => {
    const sender = selectedItem?.sender_name || selectedItem?.fullname || selectedItem?.HoTen || 'Quý Thầy/Cô, Đoàn viên';
    switch (tplType) {
      case 'received':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một đã tiếp nhận ý kiến đóng góp của Thầy/Cô. Nội dung này đã được chuyển đến Ban Chuyên môn liên quan để thẩm định và phối hợp giải quyết theo đúng quy chế.\n\nKết quả chi tiết sẽ được thông tin lại đến Thầy/Cô trong thời gian sớm nhất.\n\nTrân trọng cảm ơn Thầy/Cô đã luôn đồng hành và đóng góp xây dựng tổ chức Công đoàn.`);
        break;
      case 'policy':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nVề nội dung kiến nghị liên quan đến chế độ, chính sách và quyền lợi đoàn viên, Ban Thường Vụ Công Đoàn Trường xin giải đáp cụ thể như sau:\n\n1. Công đoàn Trường luôn thực hiện chi trả và bảo đảm đầy đủ các chế độ phúc lợi theo đúng Thỏa ước lao động tập thể và Quy chế chi tiêu nội bộ hiện hành.\n2. Trường hợp cụ thể của Thầy/Cô, Văn phòng Công đoàn sẽ chủ động liên hệ trực tiếp để hướng dẫn hoàn thiện các thủ tục hồ sơ thụ hưởng theo quy định.\n\nTrân trọng thông tin đến Thầy/Cô!`);
        break;
      case 'facilities':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường Vụ Công Đoàn xin ghi nhận kiến nghị rất xác đáng của Thầy/Cô về việc nâng cấp cơ sở vật chất, điều kiện làm việc và giảng dạy. Công đoàn Trường đã có văn bản đề xuất chính thức gửi Ban Giám hiệu và Phòng Quản trị để sớm tiến hành kiểm tra thực tế và có phương án khắc phục, cải thiện trong thời gian tới.\n\nTrân trọng cảm ơn tinh thần trách nhiệm của Thầy/Cô!`);
        break;
      case 'resolved':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường Vụ Công Đoàn Trường xin trân trọng thông báo: Nội dung kiến nghị, nguyện vọng của Thầy/Cô đã được các bộ phận chức năng xử lý hoàn tất.\n\nNếu Thầy/Cô cần trao đổi thêm thông tin, xin vui lòng liên hệ trực tiếp Văn phòng Công đoàn (Lầu 1, Dãy A, Cổng 1) hoặc hotline để được hỗ trợ kịp thời.\n\nKính chúc Thầy/Cô luôn nhiều sức khỏe và công tác tốt!`);
        break;
      default:
        break;
    }
  };

  const handleSaveReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) {
      notify('Vui lòng nhập nội dung phản hồi!');
      return;
    }
    setSaving(true);
    setSaveSuccessMsg('');
    try {
      const res = await fetch(`/api/feedback/${selectedItem.id || selectedItem.MaGopY}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response: replyText.trim(),
          reply: replyText.trim(),
          status: 'resolved',
          resolved_by: signerTitle,
          send_email: sendEmailNotify,
          email_subject: emailSubject
        })
      }).then(r => r.json());

      if (res.success) {
        setSaveSuccessMsg(res.message || 'Đã lưu phản hồi vào CSDL và gửi email thành công!');
        setTimeout(() => {
          setSelectedItem(null);
          loadFeedbacks();
        }, 1200);
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu phản hồi'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc muốn xóa thư góp ý "${title}" khỏi hệ thống?`)) return;
    try {
      const res = await fetch(`/api/feedback/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setFeedbacks(prev => prev.filter(f => (f.id || f.MaGopY) !== id));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  // Filter list
  const filtered = feedbacks.filter(f => {
    const st = (f.status || f.TrangThai || '').toLowerCase();
    const hasReply = Boolean(f.response || f.reply || f.TraLoi);

    if (filterStatus === 'pending' && (st === 'resolved' || hasReply)) return false;
    if (filterStatus === 'resolved' && (st !== 'resolved' && !hasReply)) return false;

    if (selectedCategory !== 'all') {
      const cat = (f.category || f.ChuDe || '').toLowerCase();
      if (!cat.includes(selectedCategory.toLowerCase())) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const name = (f.sender_name || f.fullname || f.HoTen || '').toLowerCase();
      const email = (f.email || f.Email || '').toLowerCase();
      const unit = (f.unit || f.DonVi || '').toLowerCase();
      const title = (f.title || f.TieuDe || '').toLowerCase();
      const content = (f.content || f.NoiDung || '').toLowerCase();
      if (!name.includes(q) && !email.includes(q) && !unit.includes(q) && !title.includes(q) && !content.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const totalCount = feedbacks.length;
  const pendingCount = feedbacks.filter(f => !f.response && !f.reply && !f.TraLoi).length;
  const resolvedCount = totalCount - pendingCount;
  const resolveRateLabel = totalCount > 0 ? `${Math.round((resolvedCount / totalCount) * 100)}%` : 'Chưa có';

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '25px', fontWeight: '600', color: '#182230', margin: '0 0 4px 0' }}>
            Hòm thư góp ý &amp; nguyện vọng đoàn viên
          </h1>
          <p style={{ fontSize: '13.5px', color: '#424750', margin: 0 }}>
            Ưu tiên xử lý thư chưa phản hồi, soạn công văn trả lời theo mẫu chuẩn và gửi email xác nhận tự động.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#5C6370', fontSize: '12.5px' }} />
            <input
              type="text"
              aria-label="Tìm thư góp ý theo họ tên, đơn vị, email hoặc nội dung"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm người gửi, đơn vị, nội dung..."
              style={{
                width: '100%',
                height: '36px',
                padding: '6px 28px 6px 32px',
                borderRadius: '4px',
                border: '1px solid #E2E7EE',
                background: '#FFFFFF',
                fontSize: '13px',
                boxSizing: 'border-box'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#5C6370', cursor: 'pointer', padding: 0 }}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={loadFeedbacks}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Làm mới
          </button>
        </div>
      </header>

      {/* Interactive Triage Ledger Strip */}
      <div className="admin-ledger-strip" role="tablist" aria-label="Phân loại xử lý hòm thư góp ý">
        <button
          type="button"
          role="tab"
          aria-selected={filterStatus === 'all'}
          onClick={() => setFilterStatus('all')}
          className={`admin-ledger-cell ${filterStatus === 'all' ? 'is-active' : ''}`}
        >
          <span className="admin-ledger-label">Tất cả thư tiếp nhận</span>
          <span className="admin-ledger-value" style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>{totalCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filterStatus === 'pending'}
          onClick={() => setFilterStatus('pending')}
          className={`admin-ledger-cell ${filterStatus === 'pending' ? 'is-active' : ''}`}
        >
          <span className="admin-ledger-label">Chờ phản hồi</span>
          <span className="admin-ledger-value" style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums', color: pendingCount > 0 ? '#0B4F9C' : '#475569' }}>{pendingCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filterStatus === 'resolved'}
          onClick={() => setFilterStatus('resolved')}
          className={`admin-ledger-cell ${filterStatus === 'resolved' ? 'is-active' : ''}`}
        >
          <span className="admin-ledger-label">Đã phản hồi &amp; gửi mail</span>
          <span className="admin-ledger-value" style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums', color: '#15803D' }}>{resolvedCount}</span>
        </button>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tỷ lệ giải quyết</span>
          <span className="admin-ledger-value" style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>{resolveRateLabel}</span>
        </div>
      </div>

      {/* ─── 3. FEEDBACK DATA TABLE ─── */}
      <div className="admin-panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px', color: '#0B4F9C', marginBottom: '12px' }} />
            <div>Đang tải hòm thư góp ý từ CSDL...</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-regular fa-envelope" style={{ fontSize: '40px', color: '#CBD3DE', marginBottom: '12px' }} />
            <div style={{ fontWeight: '700', fontSize: '15px', color: '#334155' }}>Không có thư góp ý nào phù hợp</div>
            <div style={{ fontSize: '13px', color: '#52627A', marginTop: '4px' }}>Hãy thử chọn bộ lọc khác hoặc làm mới danh sách</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#334155', fontWeight: '600', textAlign: 'left' }}>
                <th style={{ padding: '14px 14px', width: '64px', textAlign: 'center' }}>Mã</th>
                <th style={{ padding: '14px 14px', width: '210px' }}>Người Gửi &amp; Đơn Vị</th>
                <th style={{ padding: '14px 14px', width: '185px' }}>Chủ Đề &amp; Tiêu Đề</th>
                <th style={{ padding: '14px 14px', minWidth: '280px' }}>Nội Dung Ý Kiến &amp; Phản Hồi</th>
                <th style={{ padding: '14px 14px', width: '135px', textAlign: 'center' }}>Trạng Thái</th>
                <th style={{ padding: '14px 14px', width: '140px', textAlign: 'right' }}>Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, i) => {
                const id = item.id || item.MaGopY || (i + 1);
                const sender = item.fullname || item.sender_name || item.HoTen || 'Cán bộ / Đoàn viên';
                const email = item.email || item.Email || '';
                const phone = item.phone || item.SoDienThoai || '';
                const unit = item.unit || item.DonVi || 'Đoàn viên TDMU';
                const category = item.category || item.ChuDe || 'Góp ý chung';
                const title = item.title || item.TieuDe || 'Ý kiến đóng góp';
                const content = item.content || item.NoiDung || '';
                const reply = item.response || item.reply || item.TraLoi || '';
                const hasReply = Boolean(reply);
                const submitDate = item.submitted_at || item.NgayGui || '';

                return (
                  <tr key={id} style={{ borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s' }}>
                    
                    {/* Mã */}
                    <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C' }}>
                      <span style={{ background: '#F1F5F9', padding: '3px 8px', borderRadius: '6px', fontSize: '12px' }}>
                        #{id}
                      </span>
                    </td>

                    {/* Người gửi */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: '#E0E7FF', color: '#4338CA', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '600', fontSize: '12px' }}>
                          {sender.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: '700', color: '#182230', fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span>{sender}</span>
                            {Boolean(item.is_anonymous || item.IsAnonymous) && (
                              <span style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', fontSize: '12px', fontWeight: '600', padding: '1px 6px', borderRadius: '4px' }}>
                                Ẩn danh công khai
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B' }}>{unit}</div>
                        </div>
                      </div>
                      <div style={{ marginTop: '6px', fontSize: '12px', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        {email ? (
                          <span><i className="fa-regular fa-envelope me-1" aria-hidden="true" />{email}</span>
                        ) : (
                          <span style={{ color: '#475569', fontStyle: 'italic' }}>Không có email</span>
                        )}
                        {phone && <span style={{ color: '#475569', marginLeft: '6px' }}><i className="fa-solid fa-phone me-1" aria-hidden="true" />{phone}</span>}
                      </div>
                    </td>

                    {/* Chủ đề & Tiêu đề */}
                    <td style={{ padding: '14px 14px' }}>
                      <div style={{ display: 'inline-block', background: '#F1F5F9', color: '#334155', fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '4px', marginBottom: '4px' }}>
                        {category}
                      </div>
                      <div style={{ fontWeight: '700', color: '#1E293B', lineHeight: '1.4' }}>{title}</div>
                      {submitDate && (
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                          <i className="fa-regular fa-clock me-1" aria-hidden="true" />
                          {new Date(submitDate).toLocaleString('vi-VN')}
                        </div>
                      )}
                    </td>

                    {/* Nội dung ý kiến & Phản hồi */}
                    <td style={{ padding: '14px 14px', color: '#334155', lineHeight: 1.55, minWidth: '280px' }}>
                      <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', padding: '8px 12px', borderRadius: '6px', fontSize: '12.5px', color: '#334155' }}>
                        {content}
                      </div>
                      {hasReply && (
                        <div style={{ marginTop: '8px', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', color: '#166534' }}>
                          <div style={{ fontWeight: '600', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-reply" aria-hidden="true" /> Phản hồi chính thức của Ban Thường Vụ:
                          </div>
                          <div style={{ whiteSpace: 'pre-line' }}>{reply}</div>
                        </div>
                      )}
                    </td>

                    {/* Trạng thái */}
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      {hasReply ? (
                        <span style={{
                          background: '#DCFCE7',
                          color: '#166534',
                          border: '1px solid #86EFAC',
                          padding: '4px 10px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}>
                          <i className="fa-solid fa-circle-check" /> Đã trả lời
                        </span>
                      ) : (
                        <span style={{
                          background: '#EDF4FC',
                          color: '#0B4F9C',
                          border: '1px solid #BFDBFE',
                          padding: '4px 10px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}>
                          <i className="fa-solid fa-clock" /> Chờ trả lời
                        </span>
                      )}
                    </td>

                    {/* Thao tác phân lớp: 1 nút chính + menu phụ */}
                    <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => openReplyModal(item)}
                          title="Mở phiếu trả lời và gửi email phản hồi"
                          style={{
                            background: hasReply ? '#FFFFFF' : '#0B4F9C',
                            border: hasReply ? '1px solid #CBD3DE' : '1px solid #0B4F9C',
                            color: hasReply ? '#0B4F9C' : '#FFFFFF',
                            padding: '5px 11px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: '600',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <i className={hasReply ? 'fa-solid fa-pen-to-square' : 'fa-solid fa-reply'} aria-hidden="true" />
                          {hasReply ? 'Xem / Sửa' : 'Trả lời'}
                        </button>
                        <RowActionMenu
                          label={`Tác vụ góp ý ${title}`}
                          items={[
                            {
                              label: 'Xóa thư góp ý',
                              icon: 'fa-solid fa-trash',
                              danger: true,
                              onClick: () => handleDelete(id, title)
                            }
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ─── 4. FORM TRẢ LỜI CHUYÊN NGHIỆP & GỬI EMAIL (PROFESSIONAL REPLY MODAL) ─── */}
      {selectedItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFF', borderRadius: '12px', width: '100%', maxWidth: '820px', maxHeight: '92vh', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '16px 24px', background: '#0B4F9C', color: '#FFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-file-pen" />
                </div>
                <div>
                  <div style={{ fontWeight: '600', fontSize: '16px' }}>
                    Phiếu Xử Lý &amp; Trả Lời Góp Ý Đoàn Viên
                  </div>
                  <div style={{ fontSize: '12px', color: '#CBD3DE' }}>
                    Mã hồ sơ: <strong>#TDMU-GY-{(selectedItem.id || selectedItem.MaGopY || '').toString().padStart(3, '0')}</strong> · Trực thuộc Cổng thông tin Công đoàn TDMU
                  </div>
                </div>
              </div>

              {/* Tabs Compose / Preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ display: 'flex', background: 'rgba(255,255,255,0.12)', padding: '3px', borderRadius: '8px', gap: '3px' }}>
                  <button
                    type="button"
                    onClick={() => setActiveModalTab('compose')}
                    style={{
                      border: 'none',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      background: activeModalTab === 'compose' ? '#FFF' : 'transparent',
                      color: activeModalTab === 'compose' ? '#0B4F9C' : '#E2E7EE'
                    }}
                  >
                    <i className="fa-solid fa-pen-nib me-1" /> Soạn thảo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModalTab('preview')}
                    style={{
                      border: 'none',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      background: activeModalTab === 'preview' ? '#FFF' : 'transparent',
                      color: activeModalTab === 'preview' ? '#0B4F9C' : '#E2E7EE'
                    }}
                  >
                    <i className="fa-solid fa-eye me-1" /> Xem Trước Email
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Đóng hộp thoại"
                  onClick={() => setSelectedItem(null)}
                  style={{ background: 'none', border: 'none', color: '#CBD3DE', fontSize: '18px', cursor: 'pointer', marginLeft: '6px', padding: '4px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '24px', overflowY: 'auto', flex: 1, background: '#F8FAFC' }}>
              
              {/* THÔNG TIN CHI TIẾT ĐẦY ĐỦ CỦA NGƯỜI GỬI (100% ĐẦY ĐỦ THÔNG TIN) */}
              <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', padding: '18px 20px', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                  <span><i className="fa-solid fa-address-card" style={{ color: '#0B4F9C', marginRight: '6px' }} /> Thông tin tài khoản gửi ý kiến</span>
                  {Boolean(selectedItem.is_anonymous || selectedItem.IsAnonymous) && (
                    <span style={{ textTransform: 'none', background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', fontSize: '12px', fontWeight: '600', padding: '2px 8px', borderRadius: '4px' }}>
                      Ẩn danh ở trang công khai (giữ tài khoản để theo dõi)
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '14px', fontSize: '13px' }}>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Họ và tên:</span>
                    <div style={{ fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                      {selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen || 'Cán bộ / Đoàn viên'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Đơn vị / Khoa / Phòng:</span>
                    <div style={{ fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                      {selectedItem.unit || selectedItem.DonVi || 'Đoàn viên TDMU'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Email nhận phản hồi:</span>
                    <div style={{ fontWeight: '700', color: '#0B4F9C', marginTop: '2px' }}>
                      {selectedItem.email || selectedItem.Email || <span style={{ color: '#475569', fontWeight: '500', fontStyle: 'italic' }}>Ẩn danh / không cung cấp email</span>}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Số điện thoại:</span>
                    <div style={{ fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                      {selectedItem.phone || selectedItem.SoDienThoai || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Chuyên mục / Chủ đề:</span>
                    <div style={{ fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                      {selectedItem.category || selectedItem.ChuDe || 'Góp ý chung'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748B', fontSize: '12px' }}>Thời gian tiếp nhận:</span>
                    <div style={{ fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                      {selectedItem.submitted_at || selectedItem.NgayGui ? new Date(selectedItem.submitted_at || selectedItem.NgayGui).toLocaleString('vi-VN') : 'Mới tiếp nhận'}
                    </div>
                  </div>
                </div>

                {/* Tiêu đề & Nội dung thư */}
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '14px 16px' }}>
                  <div style={{ fontWeight: '600', color: '#0B4F9C', fontSize: '14px', marginBottom: '6px' }}>
                    <i className="fa-solid fa-quote-left text-muted me-2" />
                    {selectedItem.title || selectedItem.TieuDe || 'Ý kiến đóng góp'}
                  </div>
                  <div style={{ fontSize: '13.5px', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                    {selectedItem.content || selectedItem.NoiDung}
                  </div>
                </div>
              </div>

              {/* TAB 1: COMPOSE REPLY */}
              {activeModalTab === 'compose' ? (
                <form onSubmit={handleSaveReply} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Quick Response Templates */}
                  <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', padding: '14px 18px' }}>
                    <div style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-pen-nib" style={{ color: '#0B4F9C' }} />
                      Mẫu phản hồi nhanh chuẩn mực Công đoàn (bấm để điền mẫu):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => applyTemplate('received')}
                        style={{ background: '#F1F5F9', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}
                      >
                        + Tiếp thu &amp; chuyển Ban chuyên môn
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTemplate('policy')}
                        style={{ background: '#F1F5F9', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}
                      >
                        + Giải đáp chế độ, chính sách phúc lợi
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTemplate('facilities')}
                        style={{ background: '#F1F5F9', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}
                      >
                        + Đề xuất cải thiện cơ sở vật chất
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTemplate('resolved')}
                        style={{ background: '#F1F5F9', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}
                      >
                        + Đã giải quyết xong nguyện vọng
                      </button>
                    </div>
                  </div>

                  {/* Form fields */}
                  <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                      {/* Đại diện ký phản hồi */}
                      <div>
                        <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#1E293B', display: 'block', marginBottom: '6px' }}>
                          Đại diện Ban Thường Vụ ký văn bản phản hồi (*):
                        </label>
                        <select
                          value={signerTitle}
                          onChange={e => setSignerTitle(e.target.value)}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #CBD3DE', fontSize: '13px', background: '#FFF' }}
                        >
                          <option value="Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một">TM. Ban Thường Vụ Công Đoàn Trường ĐH Thủ Dầu Một</option>
                          <option value="Chủ tịch Công đoàn Trường Đại học Thủ Dầu Một">Chủ tịch Công đoàn Cơ sở</option>
                          <option value="Ban Chăm lo Đời sống & Phúc lợi Đoàn viên">Ban Chăm lo Đời sống &amp; Phúc lợi Đoàn viên</option>
                          <option value="Ban Nữ công & Thi đua khen thưởng">Ban Nữ công &amp; Thi đua khen thưởng</option>
                          <option value="Văn phòng Công đoàn Trường">Văn phòng Công đoàn Trường</option>
                        </select>
                      </div>

                      {/* Tiêu đề Email */}
                      <div>
                        <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#1E293B', display: 'block', marginBottom: '6px' }}>
                          Tiêu đề thư gửi đến hòm thư người nhận (*):
                        </label>
                        <input
                          type="text"
                          required
                          value={emailSubject}
                          onChange={e => setEmailSubject(e.target.value)}
                          placeholder="Nhập tiêu đề email..."
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #CBD3DE', fontSize: '13px', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>

                    {/* Nội dung phản hồi */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#1E293B' }}>
                          Nội dung trả lời &amp; kết quả giải quyết chính thức (*):
                        </label>
                        <span style={{ fontSize: '12px', color: '#64748B' }}>
                          {replyText.length} ký tự
                        </span>
                      </div>
                      <textarea
                        required
                        rows={6}
                        value={replyText}
                        onChange={e => setReplyText(e.target.value)}
                        placeholder="Nhập văn bản trả lời trang trọng, chỉ đạo tiếp thu hoặc kết quả giải quyết kiến nghị của Công đoàn..."
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          border: '1.5px solid #CBD3DE',
                          borderRadius: '8px',
                          fontSize: '13.5px',
                          lineHeight: '1.6',
                          resize: 'vertical',
                          fontFamily: 'var(--font-sans)',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>

                    {/* Tùy chọn gửi email */}
                    <div style={{ background: '#F7F8FA', border: '1.5px solid #CBD3DE', borderRadius: '10px', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={sendEmailNotify}
                          onChange={e => setSendEmailNotify(e.target.checked)}
                          disabled={!selectedItem.email && !selectedItem.Email}
                          style={{ width: '18px', height: '18px', accentColor: '#0B4F9C', cursor: 'pointer' }}
                        />
                        <div>
                          <div style={{ fontWeight: '700', color: '#1E40AF', fontSize: '13.5px' }}>
                            <i className="fa-solid fa-paper-plane me-1" />
                            Gửi email phản hồi chính thức trực tiếp về hòm thư người gửi
                          </div>
                          <div style={{ fontSize: '12px', color: '#1E3A8A', marginTop: '2px' }}>
                            {selectedItem.email || selectedItem.Email ? (
                              <span>Địa chỉ nhận: <strong>{selectedItem.email || selectedItem.Email}</strong> (Kèm bản ghi lưu trữ Outbox)</span>
                            ) : (
                              <span style={{ color: '#475569' }}>Người gửi chọn ẩn danh hoặc không để lại email; phản hồi sẽ được lưu và hiển thị tại mục Phản hồi công khai.</span>
                            )}
                          </div>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() => setActiveModalTab('preview')}
                        style={{ background: '#FFF', border: '1px solid #CBD3DE', color: '#0B4F9C', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        <i className="fa-solid fa-eye me-1" /> Xem Trước Thư
                      </button>
                    </div>

                  </div>

                  {saveSuccessMsg && (
                    <div style={{ background: '#DCFCE7', border: '1px solid #86EFAC', color: '#166534', padding: '12px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-circle-check fs-5" />
                      {saveSuccessMsg}
                    </div>
                  )}

                  {/* Actions footer */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      style={{ background: '#FFF', border: '1px solid #CBD3DE', color: '#475569', padding: '10px 20px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}
                    >
                      Hủy Bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      style={{
                        background: '#0B4F9C',
                        color: '#FFF',
                        border: 'none',
                        padding: '10px 24px',
                        borderRadius: '8px',
                        fontWeight: '600',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        fontSize: '13.5px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 2px 6px rgba(2,132,199,0.3)'
                      }}
                    >
                      {saving ? (
                        <>
                          <i className="fa-solid fa-spinner fa-spin" /> Đang Gửi Phản Hồi &amp; Email...
                        </>
                      ) : (
                        <>
                          <i className="fa-solid fa-paper-plane" /> Lưu Phản Hồi &amp; Gửi Email Ngay
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                /* TAB 2: EMAIL PREVIEW */
                <div>
                  <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #CBD3DE', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}>
                    
                    {/* Fake Email Client Bar */}
                    <div style={{ background: '#F1F5F9', borderBottom: '1px solid #E2E7EE', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#64748B' }}>
                      <div>
                        <strong>Người gửi:</strong> Công Đoàn Trường ĐH Thủ Dầu Một &lt;congdoan@tdmu.edu.vn&gt;<br />
                        <strong>Người nhận:</strong> {selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen} &lt;{selectedItem.email || selectedItem.Email || 'doanvien@tdmu.edu.vn'}&gt;<br />
                        <strong>Tiêu đề:</strong> {emailSubject || `[Công Đoàn TDMU] Phản hồi ý kiến: "${selectedItem.title || selectedItem.TieuDe}"`}
                      </div>
                      <span style={{ background: '#DCFCE7', color: '#166534', padding: '3px 8px', borderRadius: '4px', fontWeight: '700' }}>
                        BẢN XEM TRƯỚC HTML
                      </span>
                    </div>

                    {/* Official TDMU HTML Email Template Preview */}
                    <div style={{ padding: '30px', background: '#FFFFFF', maxWidth: '640px', margin: '0 auto', fontFamily: 'Arial, sans-serif' }}>
                      <div style={{ background: '#0B4F9C', color: '#FFFFFF', padding: '24px', textAlign: 'center', borderRadius: '8px 8px 0 0' }}>
                        <h2 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 'bold', letterSpacing: '0.5px' }}>CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</h2>
                        <div style={{ fontSize: '12px', color: '#BFDBFE', fontWeight: '700' }}>HỆ THỐNG TRUYỀN THÔNG &amp; TIẾP NHẬN Ý KIẾN ĐOÀN VIÊN</div>
                      </div>
                      
                      <div style={{ padding: '24px 20px', border: '1px solid #E2E7EE', borderTop: 'none', borderRadius: '0 0 8px 8px', color: '#1E293B', fontSize: '14px', lineHeight: '1.6' }}>
                        <p>Kính gửi: <strong>{selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen || 'Quý Thầy/Cô, Đoàn viên'}</strong>,</p>
                        <p>Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một xin trân trọng cảm ơn Quý Thầy/Cô, Đoàn viên đã gửi ý kiến đóng góp cho phong trào và hoạt động Công đoàn Trường.</p>
                        
                        <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', padding: '12px 16px', margin: '16px 0', borderRadius: '4px' }}>
                          <div style={{ fontSize: '12px', color: '#64748B', fontWeight: '700', textTransform: 'uppercase' }}>Tiêu đề ý kiến:</div>
                          <div style={{ fontWeight: '700', color: '#0B4F9C', fontSize: '14.5px', marginTop: '3px' }}>{selectedItem.title || selectedItem.TieuDe}</div>
                        </div>

                        <div style={{ background: '#F7F8FA', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '16px', margin: '16px 0' }}>
                          <div style={{ fontSize: '12px', color: '#1E40AF', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-reply" /> NỘI DUNG PHẢN HỒI CHÍNH THỨC:
                          </div>
                          <div style={{ whiteSpace: 'pre-line', color: '#182230', fontSize: '13.5px', lineHeight: '1.65' }}>
                            {replyText || 'Ban Thường Vụ Công Đoàn Trường trân trọng cảm ơn và tiếp thu ý kiến của Quý Thầy/Cô để không ngừng hoàn thiện công tác chăm lo đời sống đoàn viên.'}
                          </div>
                        </div>

                        <p style={{ marginTop: '20px', fontSize: '13px' }}>
                          Nếu Quý Thầy/Cô cần trao đổi thêm thông tin, xin vui lòng liên hệ trực tiếp Văn phòng Công đoàn qua Cổng thông tin hoặc email: <a href="mailto:congdoan@tdmu.edu.vn" style={{ color: '#0B4F9C', fontWeight: '700' }}>congdoan@tdmu.edu.vn</a>.
                        </p>

                        <div style={{ marginTop: '24px', borderTop: '1px solid #E2E7EE', paddingTop: '16px', textAlign: 'right' }}>
                          <div style={{ fontWeight: '600', color: '#0B4F9C', fontSize: '13.5px' }}>{signerTitle}</div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Trường Đại học Thủ Dầu Một</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={() => setActiveModalTab('compose')}
                      style={{ background: '#0B4F9C', color: '#FFF', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}
                    >
                      <i className="fa-solid fa-arrow-left me-1" aria-hidden="true" /> Quay lại soạn thảo
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
