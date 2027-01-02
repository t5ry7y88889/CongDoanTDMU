import { useState, useEffect, useCallback } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminErrorState,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge
} from './common';
import { notify, confirmAction } from '../../utils/dialog';

const DEFAULT_CATEGORIES = [
  'Chế độ & Phúc lợi',
  'Cơ sở vật chất',
  'Công tác chuyên môn',
  'Hoạt động phong trào',
  'Góp ý chung'
];

function getFeedbackStage(item) {
  const st = String(item?.status || item?.TrangThai || '').trim().toLowerCase();
  const hasReply = Boolean(String(item?.response || item?.reply || item?.TraLoi || '').trim());
  if (st === 'in_progress') return 'in_progress';
  if (st === 'resolved' || st === 'resolved_internal' || st === 'approved' || hasReply) {
    return 'resolved';
  }
  return 'pending';
}

function isFeedbackPublic(item) {
  if (typeof item?.isPublic === 'boolean') return item.isPublic;
  const st = String(item?.status || item?.TrangThai || '').trim().toLowerCase();
  return st === 'resolved' || st === 'approved';
}

function isFeedbackAnonymous(item) {
  const storedSender = item?.sender_name || item?.fullname || item?.HoTen || '';
  return Boolean(item?.is_anonymous || item?.IsAnonymous || storedSender === 'Đoàn viên ẩn danh');
}

function formatDateTimeVi(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('vi-VN');
}

export default function QuanLyHomThuGopY() {
  const [activeView, setActiveView] = useState('inbox'); // 'inbox' | 'outbox'

  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [outboxLogs, setOutboxLogs] = useState([]);
  const [outboxLoading, setOutboxLoading] = useState(false);
  const [outboxError, setOutboxError] = useState('');

  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'in_progress' | 'resolved'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [anonymousFilter, setAnonymousFilter] = useState('all'); // 'all' | 'anonymous' | 'identified'
  const [selectedItem, setSelectedItem] = useState(null);

  // Form state for reply
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState('resolved'); // 'in_progress' | 'resolved'
  const [isPublicReply, setIsPublicReply] = useState(false);
  const [signerTitle, setSignerTitle] = useState('Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một');
  const [emailSubject, setEmailSubject] = useState('');
  const [sendEmailNotify, setSendEmailNotify] = useState(true);
  const [activeModalTab, setActiveModalTab] = useState('compose'); // 'compose' | 'preview'
  const [saving, setSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  const fetchFeedbacks = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setFetchError('');
    try {
      const response = await fetch('/api/feedback');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setFeedbacks(res.data);
      } else {
        setFetchError(res.error || 'Không thể tải danh sách hòm thư góp ý.');
      }
    } catch (e) {
      console.error('Lỗi nạp góp ý:', e);
      setFetchError('Không thể kết nối máy chủ để tải hòm thư góp ý.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOutbox = useCallback(async () => {
    setOutboxLoading(true);
    setOutboxError('');
    try {
      const response = await fetch('/api/feedback/outbox');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setOutboxLogs(res.data);
      } else {
        setOutboxError(res.error || 'Không thể tải lịch sử gửi email.');
      }
    } catch (e) {
      console.error('Lỗi nạp lịch sử gửi email:', e);
      setOutboxError('Không thể kết nối máy chủ để tải lịch sử gửi email (Outbox).');
    } finally {
      setOutboxLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { fetchFeedbacks(false); }, 0);
    return () => clearTimeout(t);
  }, [fetchFeedbacks]);

  const openOutboxView = () => {
    setActiveView('outbox');
    fetchOutbox();
  };

  const openReplyModal = (item) => {
    setSelectedItem(item);
    const existingReply = item.response || item.reply || item.TraLoi || '';
    const stage = getFeedbackStage(item);
    setReplyText(existingReply);
    setReplyStatus(stage === 'in_progress' ? 'in_progress' : 'resolved');
    setIsPublicReply(stage === 'resolved' ? isFeedbackPublic(item) : false);
    setSignerTitle(item.resolvedBy || item.resolved_by || 'Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một');
    const title = item.title || item.TieuDe || 'Ý kiến đóng góp Công đoàn';
    setEmailSubject(`[Công đoàn TDMU] Phản hồi ý kiến: "${title}"`);
    const hasEmail = Boolean((item.email || item.Email || '').trim());
    setSendEmailNotify(hasEmail);
    setActiveModalTab('compose');
    setSaveSuccessMsg('');
  };

  const applyTemplate = (tplType) => {
    const sender = selectedItem?.sender_name || selectedItem?.fullname || selectedItem?.HoTen || 'Quý Thầy/Cô, Đoàn viên';
    switch (tplType) {
      case 'received':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường vụ Công đoàn Trường Đại học Thủ Dầu Một đã tiếp nhận ý kiến đóng góp của Thầy/Cô. Nội dung này đã được chuyển đến Ban Chuyên môn liên quan để thẩm định và phối hợp giải quyết theo đúng quy chế.\n\nKết quả chi tiết sẽ được thông tin lại đến Thầy/Cô trong thời gian sớm nhất.\n\nTrân trọng cảm ơn Thầy/Cô đã luôn đồng hành và đóng góp xây dựng tổ chức Công đoàn.`);
        break;
      case 'policy':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nVề nội dung kiến nghị liên quan đến chế độ, chính sách và quyền lợi đoàn viên, Ban Thường vụ Công đoàn Trường xin giải đáp cụ thể như sau:\n\n1. Công đoàn Trường luôn thực hiện chi trả và bảo đảm đầy đủ các chế độ phúc lợi theo đúng Thỏa ước lao động tập thể và Quy chế chi tiêu nội bộ hiện hành.\n2. Trường hợp cụ thể của Thầy/Cô, Văn phòng Công đoàn sẽ chủ động liên hệ trực tiếp để hướng dẫn hoàn thiện các thủ tục hồ sơ thụ hưởng theo quy định.\n\nTrân trọng thông tin đến Thầy/Cô!`);
        break;
      case 'facilities':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường vụ Công đoàn xin ghi nhận kiến nghị rất xác đáng của Thầy/Cô về việc nâng cấp cơ sở vật chất, điều kiện làm việc và giảng dạy. Công đoàn Trường đã có văn bản đề xuất chính thức gửi Ban Giám hiệu và Phòng Quản trị để sớm tiến hành kiểm tra thực tế và có phương án khắc phục, cải thiện trong thời gian tới.\n\nTrân trọng cảm ơn tinh thần trách nhiệm của Thầy/Cô!`);
        break;
      case 'resolved':
        setReplyText(`Kính gửi Thầy/Cô ${sender},\n\nBan Thường vụ Công đoàn Trường xin trân trọng thông báo: Nội dung kiến nghị, nguyện vọng của Thầy/Cô đã được các bộ phận chức năng xử lý hoàn tất.\n\nNếu Thầy/Cô cần trao đổi thêm thông tin, xin vui lòng liên hệ trực tiếp Văn phòng Công đoàn (Lầu 1, Dãy A, Cổng 1) hoặc hotline để được hỗ trợ kịp thời.\n\nKính chúc Thầy/Cô luôn nhiều sức khỏe và công tác tốt!`);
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
      const hasEmail = Boolean((selectedItem?.email || selectedItem?.Email || '').trim());
      const effectiveIsPublic = replyStatus === 'resolved' ? Boolean(isPublicReply) : false;
      const effectiveStatus = replyStatus === 'in_progress'
        ? 'in_progress'
        : (effectiveIsPublic ? 'resolved' : 'resolved_internal');

      const res = await fetch(`/api/feedback/${selectedItem.id || selectedItem.MaGopY}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          response: replyText.trim(),
          reply: replyText.trim(),
          status: effectiveStatus,
          isPublic: effectiveIsPublic,
          resolved_by: signerTitle,
          resolvedBy: signerTitle,
          send_email: hasEmail ? sendEmailNotify : false,
          email_subject: emailSubject
        })
      }).then((r) => r.json());

      if (res.success) {
        setSaveSuccessMsg(res.message || 'Đã lưu phản hồi thành công.');
        setTimeout(() => {
          setSelectedItem(null);
          fetchFeedbacks(false);
        }, 900);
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
      const res = await fetch(`/api/feedback/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setFeedbacks((prev) => prev.filter((f) => (f.id || f.MaGopY) !== id));
        notify('Đã xóa thư góp ý khỏi hệ thống.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa thư góp ý'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  // Dynamic category options from real data + defaults
  const categoryOptions = Array.from(
    new Set([
      ...DEFAULT_CATEGORIES,
      ...feedbacks.map((f) => String(f.category || f.ChuDe || '').trim()).filter(Boolean)
    ])
  );

  // Unified stage counts
  const totalCount = feedbacks.length;
  const pendingCount = feedbacks.filter((f) => getFeedbackStage(f) === 'pending').length;
  const inProgressCount = feedbacks.filter((f) => getFeedbackStage(f) === 'in_progress').length;
  const resolvedCount = feedbacks.filter((f) => getFeedbackStage(f) === 'resolved').length;
  const resolveRateLabel = totalCount > 0 ? `${Math.round((resolvedCount / totalCount) * 100)}%` : 'Chưa có';

  const filtered = feedbacks.filter((f) => {
    const stage = getFeedbackStage(f);
    if (filterStatus !== 'all' && stage !== filterStatus) return false;

    if (selectedCategory !== 'all') {
      const cat = String(f.category || f.ChuDe || 'Góp ý chung').trim().toLowerCase();
      if (cat !== selectedCategory.toLowerCase()) return false;
    }

    const isAnon = isFeedbackAnonymous(f);
    if (anonymousFilter === 'anonymous' && !isAnon) return false;
    if (anonymousFilter === 'identified' && isAnon) return false;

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

  const selectedEmail = (selectedItem?.email || selectedItem?.Email || '').trim();
  const hasRecipientEmail = Boolean(selectedEmail);
  const willSendEmail = hasRecipientEmail && sendEmailNotify;

  const submitButtonLabel = saving
    ? (willSendEmail ? 'Đang lưu và gửi email...' : 'Đang lưu phản hồi...')
    : willSendEmail
      ? 'Lưu & Gửi email phản hồi'
      : replyStatus === 'in_progress'
        ? 'Lưu trạng thái đang xử lý'
        : isPublicReply
          ? 'Lưu & Công khai phản hồi'
          : 'Lưu phản hồi nội bộ';

  const renderOutboxStatusBadge = (status) => {
    const st = String(status || '').toLowerCase();
    if (st === 'sent_smtp') {
      return <AdminStatusBadge tone="success" icon="fa-solid fa-circle-check">Đã gửi SMTP</AdminStatusBadge>;
    }
    if (st === 'smtp_failed_logged') {
      return <AdminStatusBadge tone="danger" icon="fa-solid fa-triangle-exclamation">Lỗi SMTP (đã lưu)</AdminStatusBadge>;
    }
    return <AdminStatusBadge tone="info" icon="fa-solid fa-inbox">Lưu Outbox nội bộ</AdminStatusBadge>;
  };

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Hòm thư góp ý và nguyện vọng đoàn viên"
          subtitle="Tiếp nhận, phân loại và phản hồi kiến nghị đoàn viên theo quy trình bảo mật nội bộ và gửi email xác nhận."
          actions={(
            <button
              type="button"
              onClick={() => (activeView === 'inbox' ? fetchFeedbacks(true) : fetchOutbox())}
              className="admin-btn admin-btn--secondary"
            >
              <i className="fa-solid fa-rotate" aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          )}
        />

        {/* Primary View Switcher: Hòm thư góp ý vs Lịch sử gửi email (Outbox) */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setActiveView('inbox')}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: activeView === 'inbox' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                background: activeView === 'inbox' ? '#154E8A' : '#FFFFFF',
                color: activeView === 'inbox' ? '#FFFFFF' : '#475569',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <i className="fa-solid fa-envelope-open-text" aria-hidden="true" />
              <span>Hòm thư góp ý</span>
              <span style={{
                background: activeView === 'inbox' ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                color: activeView === 'inbox' ? '#FFFFFF' : '#154E8A',
                border: activeView === 'inbox' ? '1px solid rgba(255,255,255,0.2)' : '1px solid #DCE6F2',
                padding: '1px 7px',
                borderRadius: '4px',
                fontSize: '12px',
                fontVariantNumeric: 'tabular-nums'
              }}>
                {totalCount}
              </span>
            </button>
            <button
              type="button"
              onClick={openOutboxView}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: activeView === 'outbox' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                background: activeView === 'outbox' ? '#154E8A' : '#FFFFFF',
                color: activeView === 'outbox' ? '#FFFFFF' : '#475569',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <i className="fa-solid fa-paper-plane" aria-hidden="true" />
              <span>Lịch sử gửi email (Outbox)</span>
              {outboxLogs.length > 0 && (
                <span style={{
                  background: activeView === 'outbox' ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                  color: activeView === 'outbox' ? '#FFFFFF' : '#154E8A',
                  border: activeView === 'outbox' ? '1px solid rgba(255,255,255,0.2)' : '1px solid #DCE6F2',
                  padding: '1px 7px',
                  borderRadius: '4px',
                  fontSize: '12px',
                  fontVariantNumeric: 'tabular-nums'
                }}>
                  {outboxLogs.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {activeView === 'inbox' ? (
          <>
            {/* Interactive Triage Tabs (valid ARIA tablist) + Separate Resolution Rate Metric */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'stretch', flexWrap: 'wrap', marginBottom: '16px' }}>
              <div
                className="admin-ledger-strip"
                role="tablist"
                aria-label="Lọc hòm thư góp ý theo trạng thái xử lý"
                style={{ flex: '1 1 560px', marginBottom: 0 }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === 'all'}
                  onClick={() => setFilterStatus('all')}
                  className={`admin-ledger-cell ${filterStatus === 'all' ? 'is-active' : ''}`}
                >
                  <span className="admin-ledger-label">Tất cả thư tiếp nhận</span>
                  <span className="admin-ledger-value">{totalCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === 'pending'}
                  onClick={() => setFilterStatus('pending')}
                  className={`admin-ledger-cell ${filterStatus === 'pending' ? 'is-active' : ''}`}
                >
                  <span className="admin-ledger-label">Chờ phản hồi</span>
                  <span className="admin-ledger-value" style={{ color: pendingCount > 0 ? '#154E8A' : '#475569' }}>{pendingCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === 'in_progress'}
                  onClick={() => setFilterStatus('in_progress')}
                  className={`admin-ledger-cell ${filterStatus === 'in_progress' ? 'is-active' : ''}`}
                >
                  <span className="admin-ledger-label">Đang xử lý</span>
                  <span className="admin-ledger-value" style={{ color: '#0F3D6E' }}>{inProgressCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterStatus === 'resolved'}
                  onClick={() => setFilterStatus('resolved')}
                  className={`admin-ledger-cell ${filterStatus === 'resolved' ? 'is-active' : ''}`}
                >
                  <span className="admin-ledger-label">Đã giải quyết</span>
                  <span className="admin-ledger-value" style={{ color: '#15803D' }}>{resolvedCount}</span>
                </button>
              </div>

              <div
                aria-label="Tỷ lệ giải quyết thư góp ý"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #DCE6F2',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  minWidth: '175px',
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: '12px'
                }}
              >
                <span className="admin-ledger-label">Tỷ lệ giải quyết</span>
                <span className="admin-ledger-value" style={{ color: '#0F3D6E' }}>{resolveRateLabel}</span>
              </div>
            </div>

            {/* Filter Toolbar: Search + Category + Anonymous/Identified */}
            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid #DCE6F2',
                borderRadius: '8px',
                padding: '12px 16px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <select
                  aria-label="Lọc theo chủ đề góp ý"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="admin-select"
                  style={{ width: 'auto', minWidth: '190px', minHeight: '36px', padding: '6px 10px', fontSize: '13px' }}
                >
                  <option value="all">Tất cả chủ đề</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>

                <select
                  aria-label="Lọc theo chế độ ẩn danh hoặc định danh"
                  value={anonymousFilter}
                  onChange={(e) => setAnonymousFilter(e.target.value)}
                  className="admin-select"
                  style={{ width: 'auto', minWidth: '175px', minHeight: '36px', padding: '6px 10px', fontSize: '13px' }}
                >
                  <option value="all">Tất cả người gửi</option>
                  <option value="identified">Định danh</option>
                  <option value="anonymous">Ẩn danh công khai</option>
                </select>
              </div>

              <div style={{ position: 'relative', width: '290px', maxWidth: '100%' }}>
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#526277', fontSize: '12px' }} />
                <input
                  type="text"
                  aria-label="Tìm thư góp ý theo họ tên, đơn vị, email hoặc nội dung"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm người gửi, đơn vị, nội dung..."
                  style={{
                    width: '100%',
                    height: '36px',
                    padding: '6px 30px 6px 32px',
                    borderRadius: '6px',
                    border: '1px solid #94A3B8',
                    background: '#FFFFFF',
                    color: '#1E293B',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => setSearchQuery('')}
                    style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#526277', cursor: 'pointer', padding: '2px' }}
                  >
                    <i className="fa-solid fa-xmark" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Feedback Data Table */}
            <div className="admin-panel" style={{ borderRadius: '8px', border: '1px solid #DCE6F2', boxShadow: 'none', overflowX: 'auto' }}>
              {loading ? (
                <div style={{ padding: '20px' }}>
                  <AdminLoadingState message="Đang tải hòm thư góp ý..." rows={4} />
                </div>
              ) : fetchError ? (
                <div style={{ padding: '20px' }}>
                  <AdminErrorState
                    title="Không thể tải hòm thư góp ý"
                    message={fetchError}
                    onRetry={() => fetchFeedbacks(true)}
                    retryLabel="Thử tải lại"
                  />
                </div>
              ) : filtered.length === 0 ? (
                <div style={{ padding: '20px' }}>
                  <AdminEmptyState
                    title="Không có thư góp ý nào phù hợp"
                    description="Hãy thử thay đổi bộ lọc trạng thái, chủ đề hoặc từ khóa tìm kiếm."
                    icon="fa-regular fa-envelope"
                  />
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600', textAlign: 'left' }}>
                      <th style={{ padding: '12px 14px', width: '68px', textAlign: 'center' }}>Mã</th>
                      <th style={{ padding: '12px 14px', width: '220px' }}>Người gửi và đơn vị</th>
                      <th style={{ padding: '12px 14px', width: '195px' }}>Chủ đề và tiêu đề</th>
                      <th style={{ padding: '12px 14px', minWidth: '280px' }}>Nội dung ý kiến và phản hồi</th>
                      <th style={{ padding: '12px 14px', width: '145px', textAlign: 'center' }}>Trạng thái</th>
                      <th style={{ padding: '12px 14px', width: '135px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item, i) => {
                      const id = item.id || item.MaGopY || (i + 1);
                      const sender = item.fullname || item.sender_name || item.HoTen || 'Cán bộ / Đoàn viên';
                      const email = (item.email || item.Email || '').trim();
                      const phone = (item.phone || item.SoDienThoai || '').trim();
                      const unit = item.unit || item.DonVi || 'Đoàn viên TDMU';
                      const category = item.category || item.ChuDe || 'Góp ý chung';
                      const title = item.title || item.TieuDe || 'Ý kiến đóng góp';
                      const content = item.content || item.NoiDung || '';
                      const reply = (item.response || item.reply || item.TraLoi || '').trim();
                      const stage = getFeedbackStage(item);
                      const isPublic = isFeedbackPublic(item);
                      const isAnon = isFeedbackAnonymous(item);
                      const submitDate = item.submitted_at || item.NgayGui || '';
                      const resolvedBy = item.resolvedBy || item.resolved_by || '';
                      const resolvedAt = item.resolvedAt || item.resolved_at || '';

                      return (
                        <tr key={id} style={{ borderBottom: '1px solid #DCE6F2', verticalAlign: 'top' }}>
                          <td style={{ padding: '13px 14px', textAlign: 'center', fontWeight: '600', color: '#154E8A' }}>
                            <span style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>
                              #{id}
                            </span>
                          </td>

                          <td style={{ padding: '13px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '600', fontSize: '12px', flexShrink: 0 }}>
                                {sender.charAt(0).toUpperCase()}
                              </div>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: '600', color: '#1E293B', fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span>{sender}</span>
                                  {isAnon && (
                                    <AdminStatusBadge tone="info">Ẩn danh công khai</AdminStatusBadge>
                                  )}
                                </div>
                                <div style={{ fontSize: '12px', color: '#526277' }}>{unit}</div>
                              </div>
                            </div>
                            <div style={{ marginTop: '6px', fontSize: '12px', color: '#154E8A', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              {email ? (
                                <span><i className="fa-regular fa-envelope me-1" aria-hidden="true" />{email}</span>
                              ) : (
                                <span style={{ color: '#526277' }}>Chưa cung cấp email</span>
                              )}
                              {phone && (
                                <span style={{ color: '#475569' }}><i className="fa-solid fa-phone me-1" aria-hidden="true" />{phone}</span>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: '13px 14px' }}>
                            <div style={{ display: 'inline-block', background: '#F1F5F9', color: '#334155', border: '1px solid #CBD5E1', fontSize: '12px', fontWeight: '600', padding: '2px 8px', borderRadius: '4px', marginBottom: '5px' }}>
                              {category}
                            </div>
                            <div style={{ fontWeight: '600', color: '#1E293B', lineHeight: 1.4 }}>{title}</div>
                            {submitDate && (
                              <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                <i className="fa-regular fa-clock me-1" aria-hidden="true" />
                                {formatDateTimeVi(submitDate)}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '13px 14px', color: '#334155', lineHeight: 1.5, minWidth: '280px' }}>
                            <div
                              title={content}
                              style={{
                                background: '#F4F7FB',
                                border: '1px solid #DCE6F2',
                                padding: '8px 12px',
                                borderRadius: '6px',
                                fontSize: '12.5px',
                                color: '#334155'
                              }}
                            >
                              <div
                                style={{
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden'
                                }}
                              >
                                {content}
                              </div>
                            </div>
                            {reply && (
                              <div style={{ marginTop: '8px', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', color: '#15803D' }}>
                                <div style={{ fontWeight: '600', marginBottom: '3px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                                  <span><i className="fa-solid fa-reply me-1" aria-hidden="true" />Phản hồi:</span>
                                  {resolvedBy && (
                                    <span style={{ color: '#475569', fontWeight: '500' }}>
                                      {resolvedBy}{resolvedAt ? ` · ${formatDateTimeVi(resolvedAt)}` : ''}
                                    </span>
                                  )}
                                </div>
                                <div
                                  title={reply}
                                  style={{
                                    color: '#1E293B',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden'
                                  }}
                                >
                                  {reply}
                                </div>
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'center' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                              {stage === 'resolved' ? (
                                <>
                                  <AdminStatusBadge tone="success" icon="fa-solid fa-circle-check">
                                    Đã giải quyết
                                  </AdminStatusBadge>
                                  <AdminStatusBadge tone={isPublic ? 'info' : 'neutral'}>
                                    {isPublic ? 'Công khai Q&A' : 'Nội bộ'}
                                  </AdminStatusBadge>
                                </>
                              ) : stage === 'in_progress' ? (
                                <AdminStatusBadge tone="info" icon="fa-solid fa-hourglass-half">
                                  Đang xử lý
                                </AdminStatusBadge>
                              ) : (
                                <AdminStatusBadge tone="info" icon="fa-solid fa-clock">
                                  Chờ phản hồi
                                </AdminStatusBadge>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: '13px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => openReplyModal(item)}
                                title="Mở phiếu xử lý và phản hồi góp ý"
                                className={stage === 'resolved' ? 'admin-btn admin-btn--secondary admin-btn--sm' : 'admin-btn admin-btn--primary admin-btn--sm'}
                              >
                                <i className={stage === 'resolved' ? 'fa-solid fa-pen-to-square' : 'fa-solid fa-reply'} aria-hidden="true" />
                                <span>{stage === 'resolved' ? 'Xem / Sửa' : 'Trả lời'}</span>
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
          </>
        ) : (
          /* SECONDARY TAB: LỊCH SỬ GỬI EMAIL (OUTBOX) */
          <div className="admin-panel" style={{ borderRadius: '8px', border: '1px solid #DCE6F2', boxShadow: 'none', overflowX: 'auto' }}>
            <div style={{ padding: '14px 18px', background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-paper-plane" style={{ color: '#154E8A' }} aria-hidden="true" />
                <span>Nhật ký gửi email phản hồi và thông báo (Outbox)</span>
              </div>
              <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                {outboxLogs.length} bản ghi gần nhất
              </span>
            </div>

            {outboxLoading ? (
              <div style={{ padding: '20px' }}>
                <AdminLoadingState message="Đang tải lịch sử gửi email..." rows={4} />
              </div>
            ) : outboxError ? (
              <div style={{ padding: '20px' }}>
                <AdminErrorState
                  title="Không thể tải lịch sử gửi email"
                  message={outboxError}
                  onRetry={fetchOutbox}
                  retryLabel="Thử tải lại"
                />
              </div>
            ) : outboxLogs.length === 0 ? (
              <div style={{ padding: '20px' }}>
                <AdminEmptyState
                  title="Chưa có lịch sử gửi email"
                  description="Các email phản hồi gửi cho đoàn viên và thông báo về Văn phòng Công đoàn sẽ được lưu tại đây."
                  icon="fa-regular fa-paper-plane"
                />
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                    <th style={{ padding: '12px 14px', width: '165px', whiteSpace: 'nowrap' }}>Thời gian gửi</th>
                    <th style={{ padding: '12px 14px', width: '230px' }}>Người nhận</th>
                    <th style={{ padding: '12px 14px', minWidth: '280px' }}>Tiêu đề và nội dung tóm tắt</th>
                    <th style={{ padding: '12px 14px', width: '160px', textAlign: 'center' }}>Trạng thái gửi</th>
                  </tr>
                </thead>
                <tbody>
                  {outboxLogs.map((log, idx) => (
                    <tr key={log.id || idx} style={{ borderBottom: '1px solid #DCE6F2', verticalAlign: 'top' }}>
                      <td style={{ padding: '12px 14px', color: '#526277', fontSize: '12.5px', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                        {formatDateTimeVi(log.sentAt)}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: '600', color: '#1E293B' }}>{log.recipientName || 'Người nhận'}</div>
                        <div style={{ fontSize: '12px', color: '#154E8A' }}>{log.recipientEmail || 'Chưa cung cấp'}</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: '600', color: '#1E293B', marginBottom: '3px' }}>{log.subject || 'Thông báo từ Công đoàn TDMU'}</div>
                        {log.content && (
                          <div
                            title={log.content}
                            style={{
                              fontSize: '12.5px',
                              color: '#475569',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}
                          >
                            {log.content}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {renderOutboxStatusBadge(log.status)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* PRIVACY-SAFE REPLY MODAL */}
      <AdminModal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title="Phiếu xử lý và phản hồi góp ý đoàn viên"
        subtitle={selectedItem ? `Mã hồ sơ: #TDMU-GY-${String(selectedItem.id || selectedItem.MaGopY || '').padStart(3, '0')}` : ''}
        width={840}
        footer={activeModalTab === 'compose' ? (
          <>
            <button type="button" onClick={() => setSelectedItem(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="feedback-reply-form" disabled={saving} className="admin-btn admin-btn--primary">
              <i className={saving ? 'fa-solid fa-circle-notch fa-spin' : (willSendEmail ? 'fa-solid fa-paper-plane' : 'fa-solid fa-floppy-disk')} aria-hidden="true" />
              <span>{submitButtonLabel}</span>
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setActiveModalTab('compose')} className="admin-btn admin-btn--primary">
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            <span>Quay lại soạn thảo</span>
          </button>
        )}
      >
        {selectedItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Compose / Preview Switcher */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '3px', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => setActiveModalTab('compose')}
                  style={{
                    border: 'none',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    background: activeModalTab === 'compose' ? '#154E8A' : 'transparent',
                    color: activeModalTab === 'compose' ? '#FFFFFF' : '#475569'
                  }}
                >
                  <i className="fa-solid fa-pen-nib me-1" aria-hidden="true" />
                  <span>Soạn phản hồi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModalTab('preview')}
                  style={{
                    border: 'none',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    background: activeModalTab === 'preview' ? '#154E8A' : 'transparent',
                    color: activeModalTab === 'preview' ? '#FFFFFF' : '#475569'
                  }}
                >
                  <i className="fa-regular fa-eye me-1" aria-hidden="true" />
                  <span>Xem trước email</span>
                </button>
              </div>

              {(selectedItem.resolvedBy || selectedItem.resolved_by || selectedItem.resolvedAt || selectedItem.resolved_at) && (
                <div style={{ fontSize: '12px', color: '#475569', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '4px', padding: '4px 10px' }}>
                  Lần xử lý gần nhất: <strong>{selectedItem.resolvedBy || selectedItem.resolved_by || 'Cán bộ Công đoàn'}</strong>
                  {(selectedItem.resolvedAt || selectedItem.resolved_at) && (
                    <span> · {formatDateTimeVi(selectedItem.resolvedAt || selectedItem.resolved_at)}</span>
                  )}
                </div>
              )}
            </div>

            {/* Sender Metadata Card */}
            <div style={{ background: '#F4F7FB', borderRadius: '8px', border: '1px solid #DCE6F2', padding: '14px 16px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: '600', color: '#0F3D6E', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span><i className="fa-solid fa-address-card me-1" aria-hidden="true" /> Thông tin tài khoản gửi ý kiến</span>
                {isFeedbackAnonymous(selectedItem) && (
                  <AdminStatusBadge tone="info">
                    Ẩn danh ở trang công khai (giữ tài khoản để theo dõi)
                  </AdminStatusBadge>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', marginBottom: '12px', fontSize: '13px' }}>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Họ và tên:</span>
                  <div style={{ fontWeight: '600', color: '#1E293B', marginTop: '2px' }}>
                    {selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen || 'Cán bộ / Đoàn viên'}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Đơn vị / Khoa / Phòng:</span>
                  <div style={{ fontWeight: '600', color: '#1E293B', marginTop: '2px' }}>
                    {selectedItem.unit || selectedItem.DonVi || 'Đoàn viên TDMU'}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Email nhận phản hồi:</span>
                  <div style={{ fontWeight: '600', color: hasRecipientEmail ? '#154E8A' : '#526277', marginTop: '2px' }}>
                    {selectedEmail || 'Chưa cung cấp'}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Số điện thoại:</span>
                  <div style={{ fontWeight: '600', color: '#1E293B', marginTop: '2px' }}>
                    {selectedItem.phone || selectedItem.SoDienThoai || 'Chưa cung cấp'}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Chủ đề:</span>
                  <div style={{ fontWeight: '600', color: '#1E293B', marginTop: '2px' }}>
                    {selectedItem.category || selectedItem.ChuDe || 'Góp ý chung'}
                  </div>
                </div>
                <div>
                  <span style={{ color: '#526277', fontSize: '12px' }}>Thời gian tiếp nhận:</span>
                  <div style={{ fontWeight: '600', color: '#1E293B', marginTop: '2px' }}>
                    {formatDateTimeVi(selectedItem.submitted_at || selectedItem.NgayGui) || 'Mới tiếp nhận'}
                  </div>
                </div>
              </div>

              <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '12px 14px' }}>
                <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '14px', marginBottom: '4px' }}>
                  {selectedItem.title || selectedItem.TieuDe || 'Ý kiến đóng góp'}
                </div>
                <div style={{ fontSize: '13px', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                  {selectedItem.content || selectedItem.NoiDung}
                </div>
              </div>
            </div>

            {activeModalTab === 'compose' ? (
              <form id="feedback-reply-form" onSubmit={handleSaveReply} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Quick Response Templates */}
                <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', padding: '12px 14px' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', marginBottom: '8px' }}>
                    Mẫu phản hồi nhanh chuẩn mực Công đoàn (bấm để chèn vào nội dung):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { id: 'received', label: '+ Tiếp thu & chuyển Ban chuyên môn' },
                      { id: 'policy', label: '+ Giải đáp chế độ, chính sách phúc lợi' },
                      { id: 'facilities', label: '+ Đề xuất cải thiện cơ sở vật chất' },
                      { id: 'resolved', label: '+ Đã giải quyết xong nguyện vọng' }
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className="admin-btn admin-btn--secondary admin-btn--sm"
                        style={{ fontSize: '12px' }}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="admin-form-grid-2">
                  <div className="admin-field">
                    <label htmlFor="feedback-reply-status" className="admin-label">Trạng thái xử lý (*)</label>
                    <select
                      id="feedback-reply-status"
                      value={replyStatus}
                      onChange={(e) => {
                        const next = e.target.value;
                        setReplyStatus(next);
                        if (next !== 'resolved') setIsPublicReply(false);
                      }}
                      className="admin-select"
                    >
                      <option value="in_progress">Đang xử lý</option>
                      <option value="resolved">Đã giải quyết</option>
                    </select>
                  </div>

                  <div className="admin-field">
                    <label htmlFor="feedback-signer-title" className="admin-label">Đại diện ký phản hồi (*)</label>
                    <select
                      id="feedback-signer-title"
                      value={signerTitle}
                      onChange={(e) => setSignerTitle(e.target.value)}
                      className="admin-select"
                    >
                      <option value="Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một">TM. Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một</option>
                      <option value="Chủ tịch Công đoàn Trường Đại học Thủ Dầu Một">Chủ tịch Công đoàn Cơ sở</option>
                      <option value="Ban Chăm lo Đời sống & Phúc lợi Đoàn viên">Ban Chăm lo Đời sống và Phúc lợi Đoàn viên</option>
                      <option value="Ban Nữ công & Thi đua khen thưởng">Ban Nữ công và Thi đua khen thưởng</option>
                      <option value="Văn phòng Công đoàn Trường">Văn phòng Công đoàn Trường</option>
                    </select>
                  </div>
                </div>

                <div className="admin-field">
                  <label htmlFor="feedback-email-subject" className="admin-label">Tiêu đề email phản hồi</label>
                  <input
                    id="feedback-email-subject"
                    type="text"
                    required={willSendEmail}
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Nhập tiêu đề email phản hồi..."
                    className="admin-input"
                  />
                </div>

                <div className="admin-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="feedback-reply-text" className="admin-label">
                      Nội dung trả lời và kết quả giải quyết (*)
                    </label>
                    <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                      {replyText.length} ký tự
                    </span>
                  </div>
                  <textarea
                    id="feedback-reply-text"
                    required
                    rows={5}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập nội dung phản hồi trang trọng, chỉ đạo tiếp thu hoặc kết quả giải quyết kiến nghị của Công đoàn..."
                    className="admin-textarea"
                  />
                </div>

                {/* Privacy-Safe Publication Toggle */}
                <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label htmlFor="feedback-is-public" style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: replyStatus === 'resolved' ? 'pointer' : 'not-allowed', margin: 0 }}>
                    <input
                      id="feedback-is-public"
                      type="checkbox"
                      checked={replyStatus === 'resolved' && isPublicReply}
                      disabled={replyStatus !== 'resolved'}
                      onChange={(e) => setIsPublicReply(e.target.checked)}
                      style={{ width: '17px', height: '17px', marginTop: '2px', accentColor: '#154E8A', flexShrink: 0 }}
                    />
                    <div>
                      <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '13px' }}>
                        Công khai lên mục Giải đáp kiến nghị
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px', lineHeight: 1.45 }}>
                        {replyStatus !== 'resolved'
                          ? 'Chỉ có thể công khai khi trạng thái là "Đã giải quyết". Trạng thái "Đang xử lý" luôn lưu nội bộ.'
                          : isPublicReply
                            ? 'Phản hồi sẽ được công bố công khai trên cổng thông tin để đoàn viên khác cùng tham khảo (vẫn giữ ẩn danh nếu người gửi yêu cầu).'
                            : 'Mặc định lưu nội bộ (không hiển thị công khai trên cổng thông tin) để bảo vệ quyền riêng tư của người gửi.'}
                      </div>
                    </div>
                  </label>

                  <div style={{ borderTop: '1px solid #DCE6F2', paddingTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <label htmlFor="feedback-send-email" style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: hasRecipientEmail ? 'pointer' : 'not-allowed', margin: 0, flex: '1 1 320px' }}>
                      <input
                        id="feedback-send-email"
                        type="checkbox"
                        checked={willSendEmail}
                        onChange={(e) => setSendEmailNotify(e.target.checked)}
                        disabled={!hasRecipientEmail}
                        style={{ width: '17px', height: '17px', marginTop: '2px', accentColor: '#154E8A', flexShrink: 0 }}
                      />
                      <div>
                        <div style={{ fontWeight: '600', color: '#154E8A', fontSize: '13px' }}>
                          Gửi email phản hồi trực tiếp tới người gửi
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                          {hasRecipientEmail ? (
                            <>Địa chỉ nhận: <strong>{selectedEmail}</strong> (lưu lịch sử trong Outbox)</>
                          ) : (
                            'Người gửi chưa cung cấp địa chỉ email; phản hồi chỉ được lưu vào cơ sở dữ liệu.'
                          )}
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      onClick={() => setActiveModalTab('preview')}
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                    >
                      <i className="fa-regular fa-eye" aria-hidden="true" />
                      <span>Xem trước thư</span>
                    </button>
                  </div>
                </div>

                {saveSuccessMsg && (
                  <div role="status" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D', padding: '10px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-circle-check" aria-hidden="true" />
                    <span>{saveSuccessMsg}</span>
                  </div>
                )}
              </form>
            ) : (
              /* TAB 2: EMAIL PREVIEW */
              <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflow: 'hidden' }}>
                <div style={{ background: '#F1F5F9', borderBottom: '1px solid #DCE6F2', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap', fontSize: '12.5px', color: '#475569' }}>
                  <div>
                    <div><strong>Người gửi:</strong> Công đoàn Trường ĐH Thủ Dầu Một &lt;congdoan@tdmu.edu.vn&gt;</div>
                    <div>
                      <strong>Người nhận:</strong>{' '}
                      {selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen || 'Đoàn viên'}{' '}
                      {hasRecipientEmail ? `<${selectedEmail}>` : '(Chưa cung cấp email - không gửi email)'}
                    </div>
                    <div><strong>Tiêu đề:</strong> {emailSubject || `[Công đoàn TDMU] Phản hồi ý kiến: "${selectedItem.title || selectedItem.TieuDe}"`}</div>
                  </div>
                  <AdminStatusBadge tone="success">Bản xem trước HTML</AdminStatusBadge>
                </div>

                <div style={{ padding: '24px', background: '#FFFFFF', maxWidth: '640px', margin: '0 auto' }}>
                  <div style={{ background: '#0F3D6E', color: '#FFFFFF', padding: '20px', textAlign: 'center', borderRadius: '8px 8px 0 0' }}>
                    <div style={{ fontSize: '16px', fontWeight: '700' }}>CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</div>
                    <div style={{ fontSize: '12px', color: '#EAF2FB', marginTop: '4px' }}>Hệ thống tiếp nhận và giải đáp ý kiến đoàn viên</div>
                  </div>

                  <div style={{ padding: '20px', border: '1px solid #DCE6F2', borderTop: 'none', borderRadius: '0 0 8px 8px', color: '#1E293B', fontSize: '13.5px', lineHeight: '1.6' }}>
                    <p style={{ marginTop: 0 }}>
                      Kính gửi: <strong>{selectedItem.sender_name || selectedItem.fullname || selectedItem.HoTen || 'Quý Thầy/Cô, Đoàn viên'}</strong>,
                    </p>
                    <p>
                      Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một xin trân trọng cảm ơn Quý Thầy/Cô, Đoàn viên đã gửi ý kiến đóng góp cho hoạt động Công đoàn Trường.
                    </p>

                    <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', padding: '12px 14px', margin: '14px 0', borderRadius: '6px' }}>
                      <div style={{ fontSize: '12px', color: '#526277', fontWeight: '600' }}>Tiêu đề ý kiến:</div>
                      <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '14px', marginTop: '3px' }}>{selectedItem.title || selectedItem.TieuDe}</div>
                    </div>

                    <div style={{ background: '#F4F7FB', border: '1px solid #BFDBFE', borderRadius: '6px', padding: '14px', margin: '14px 0' }}>
                      <div style={{ fontSize: '12px', color: '#154E8A', fontWeight: '600', marginBottom: '6px' }}>
                        Nội dung phản hồi chính thức:
                      </div>
                      <div style={{ whiteSpace: 'pre-line', color: '#1E293B', fontSize: '13.5px', lineHeight: '1.6' }}>
                        {replyText || 'Ban Thường vụ Công đoàn Trường trân trọng cảm ơn và tiếp thu ý kiến của Quý Thầy/Cô.'}
                      </div>
                    </div>

                    <p style={{ marginTop: '16px', fontSize: '13px', color: '#475569' }}>
                      Nếu Quý Thầy/Cô cần trao đổi thêm thông tin, xin vui lòng liên hệ Văn phòng Công đoàn qua email:{' '}
                      <a href="mailto:congdoan@tdmu.edu.vn" style={{ color: '#154E8A', fontWeight: '600' }}>congdoan@tdmu.edu.vn</a>.
                    </p>

                    <div style={{ marginTop: '20px', borderTop: '1px solid #DCE6F2', paddingTop: '14px', textAlign: 'right' }}>
                      <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '13.5px' }}>{signerTitle}</div>
                      <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px' }}>Trường Đại học Thủ Dầu Một</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}
