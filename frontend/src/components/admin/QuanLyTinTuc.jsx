import React, { useState, useEffect } from 'react';
import ModalThamDinhBaiViet from './ModalThamDinhBaiViet';
import HopThoaiPhatHanhDaKenh from './HopThoaiPhatHanhDaKenh.modal';
import QuanLyLichXuatBan from './QuanLyLichXuatBan';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';

export default function QuanLyTinTuc({
  onEditArticle: _onEditArticle,
  onNewArticle: _onNewArticle,
  onGoToEditor,
  initialView = 'articles',
  currentUser
}) {
  const [activeView, setActiveView] = useState(initialView); // 'articles' | 'schedule' | 'trash'
  const [articles, setArticles] = useState([]);
  const [trashArticles, setTrashArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [pinningId, setPinningId] = useState(null);
  const [trashActionId, setTrashActionId] = useState(null);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending_review' | 'requires_revision' | 'approved' | 'published' | 'draft'
  const [reviewModalArticle, setReviewModalArticle] = useState(null);
  const [publishModalArticle, setPublishModalArticle] = useState(null);

  const isAdmin = String(currentUser?.role || currentUser?.vai_tro || '').toLowerCase() === 'admin';

  const fetchArticles = async () => {
    try {
      const res = await fetch('/api/bai-viet');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setArticles(data.data);
      }
    } catch (err) {
      console.error('Lỗi nạp bài viết:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTrashArticles = async (showSpinner = false) => {
    if (showSpinner) setLoadingTrash(true);
    try {
      const res = await fetch('/api/articles?status=trash&summaryOnly=1');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setTrashArticles(data.data);
      }
    } catch (err) {
      console.error('Lỗi nạp thùng rác bài viết:', err);
    } finally {
      if (showSpinner) setLoadingTrash(false);
    }
  };

  const loadArticles = () => {
    setLoading(true);
    fetchTrashArticles(activeView === 'trash');
    return fetchArticles();
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchArticles();
      fetchTrashArticles(false);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleOpenView = (viewId) => {
    setActiveView(viewId);
    if (viewId === 'trash') {
      fetchTrashArticles(true);
    }
  };

  const handleDelete = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn chuyển bài viết "${title}" vào Thùng rác?`)) return;
    try {
      const res = await fetch(`/api/bai-viet/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setArticles(prev => prev.filter(a => a.id !== id));
        notify('Đã chuyển bài viết vào Thùng rác.');
        fetchTrashArticles(false);
      } else {
        notify(data.message || 'Không thể xóa bài viết');
      }
    } catch {
      notify('Lỗi kết nối máy chủ');
    }
  };

  const handleTogglePin = async (art) => {
    const currentPinned = Boolean(art.isPinned || art.IsPinned);
    const nextPinned = !currentPinned;
    setPinningId(art.id);
    try {
      const res = await fetch(`/api/articles/${art.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPinned: nextPinned })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setArticles(prev =>
          prev.map(a => (a.id === art.id ? { ...a, isPinned: nextPinned, IsPinned: nextPinned } : a))
        );
        notify(nextPinned ? 'Đã ghim bài viết làm tiêu điểm Trang chủ.' : 'Đã bỏ ghim bài viết khỏi tiêu điểm Trang chủ.');
      } else {
        notify(data.message || data.error || 'Không thể cập nhật trạng thái ghim tiêu điểm.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi cập nhật ghim tiêu điểm.');
    } finally {
      setPinningId(null);
    }
  };

  const handleRestoreArticle = async (art) => {
    setTrashActionId(art.id);
    try {
      const res = await fetch(`/api/articles/${art.id}/restore`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setTrashArticles(prev => prev.filter(a => a.id !== art.id));
        notify(`Đã khôi phục bài viết "${art.title || `#${art.id}`}" về Bản nháp.`);
        fetchArticles();
      } else {
        notify(data.message || data.error || 'Không thể khôi phục bài viết.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi khôi phục bài viết.');
    } finally {
      setTrashActionId(null);
    }
  };

  const handlePermanentDelete = async (art) => {
    if (!isAdmin) return;
    const confirmed = await confirmAction(
      `CẢNH BÁO: Xóa vĩnh viễn bài viết "${art.title || `#${art.id}`}" sẽ xóa hoàn toàn khỏi cơ sở dữ liệu và không thể khôi phục. Bạn có chắc chắn muốn tiếp tục?`
    );
    if (!confirmed) return;

    setTrashActionId(art.id);
    try {
      const res = await fetch(`/api/articles/${art.id}?permanent=1`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setTrashArticles(prev => prev.filter(a => a.id !== art.id));
        notify('Đã xóa vĩnh viễn bài viết khỏi hệ thống.');
      } else {
        notify(data.message || data.error || 'Không thể xóa vĩnh viễn bài viết.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi xóa vĩnh viễn bài viết.');
    } finally {
      setTrashActionId(null);
    }
  };

  // Xử lý Phê duyệt bài viết (Editor / Admin)
  const handleApprove = async (articleId, notes) => {
    try {
      const res = await fetch(`/api/articles/${articleId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          reviewNotes: notes,
          reviewerName: currentUser?.ho_ten || 'Ban Biên Tập'
        })
      }).then(r => r.json());

      if (res.success) {
        notify('Đã phê duyệt bài viết! Bài viết đã mở khóa sẵn sàng để xuất bản đa kênh.');
        loadArticles();
        if (reviewModalArticle && reviewModalArticle.id === articleId) {
          setReviewModalArticle(prev => ({ ...prev, status: 'approved', reviewNotes: notes }));
        }
        return true;
      } else {
        notify('Lỗi: ' + (res.message || 'Không thể duyệt bài'));
        return false;
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
      return false;
    }
  };

  // Xử lý Trả bài yêu cầu sửa đổi
  const handleRequestRevision = async (articleId, notes) => {
    try {
      const res = await fetch(`/api/articles/${articleId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_revision',
          reviewNotes: notes,
          reviewerName: currentUser?.ho_ten || 'Ban Biên Tập'
        })
      }).then(r => r.json());

      if (res.success) {
        notify('Đã trả bài và gửi phản hồi chỉnh sửa đến cán bộ viết bài.');
        loadArticles();
        if (reviewModalArticle && reviewModalArticle.id === articleId) {
          setReviewModalArticle(prev => ({ ...prev, status: 'requires_revision', reviewNotes: notes }));
        }
        return true;
      } else {
        notify('Lỗi: ' + (res.message || 'Không thể trả bài'));
        return false;
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
      return false;
    }
  };

  // Xử lý Mở hộp thoại lựa chọn nền tảng xuất bản (Website, Facebook, Zalo)
  const handlePublishLive = (art) => {
    if (art.status !== 'approved') {
      notify('Chưa thể xuất bản! Bài viết bắt buộc phải được "Phê Duyệt" trước khi phát hành.');
      return;
    }
    setPublishModalArticle(art);
  };

  // Lọc và tìm kiếm
  const filteredArticles = articles.filter(a => {
    const artStatus = a.status || (a.isDraft ? 'draft' : 'published');
    const matchStatus =
      filterStatus === 'all' ? true :
      filterStatus === 'published' ? (artStatus === 'published') :
      artStatus === filterStatus;

    const matchSearch = search.trim() === '' ? true :
      (a.title || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.sapo || a.summary || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.author || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.categoryName || '').toLowerCase().includes(search.toLowerCase());

    return matchStatus && matchSearch;
  });

  const filteredTrashArticles = trashArticles.filter(a => {
    if (search.trim() === '') return true;
    const q = search.toLowerCase();
    return (
      (a.title || '').toLowerCase().includes(q) ||
      (a.sapo || a.summary || '').toLowerCase().includes(q) ||
      (a.author || '').toLowerCase().includes(q) ||
      (a.categoryName || '').toLowerCase().includes(q)
    );
  });

  const formatDeletedDate = (val) => {
    if (!val) return 'Chưa rõ';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const countDrafts = articles.filter(a => a.status === 'draft').length;
  const countPending = articles.filter(a => a.status === 'pending_review').length;
  const countRevision = articles.filter(a => a.status === 'requires_revision').length;
  const countApproved = articles.filter(a => a.status === 'approved').length;
  const countPublished = articles.filter(a => a.status === 'published' || !a.status).length;

  const renderStatusBadge = (status, article = {}) => {
    const isResubmitted = article.isResubmitted ||
      (status === 'pending_review' && Boolean(article.reviewNotes || article.ghi_chu_kiem_duyet));

    if (isResubmitted) {
      return (
        <span style={{ background: '#F7F8FA', color: '#0B4F9C', border: '1px solid #CBD3DE', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
          <i className="fa-solid fa-arrows-rotate" style={{ fontSize: '12px' }} /> Đã sửa (gửi lại)
        </span>
      );
    }

    switch (status) {
      case 'pending_review':
        return (
          <span style={{ background: '#FEF3C7', color: '#92400E', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
            <i className="fa-solid fa-clock-rotate-left" style={{ fontSize: '12px' }} /> Chờ thẩm định
          </span>
        );
      case 'requires_revision':
        return (
          <span style={{ background: '#FEE2E2', color: '#991B1B', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
            <i className="fa-solid fa-arrow-rotate-left" style={{ fontSize: '12px' }} /> Yêu cầu sửa
          </span>
        );
      case 'approved':
        return (
          <span style={{ background: '#DCFCE7', color: '#166534', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
            <i className="fa-solid fa-circle-check" style={{ fontSize: '12px' }} /> Đã phê duyệt
          </span>
        );
      case 'published':
        return (
          <span style={{ background: '#E2E7EE', color: '#0B4F9C', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
            <i className="fa-solid fa-globe" style={{ fontSize: '12px' }} /> Đã phát hành
          </span>
        );
      default:
        return (
          <span style={{ background: '#F1F5F9', color: '#475569', padding: '3px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
            <i className="fa-solid fa-file-pen" style={{ fontSize: '12px' }} /> Bản nháp
          </span>
        );
    }
  };

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
      <header className="admin-gazette-header">
        <div>
          <span className="admin-domain-kicker">Truyền thông &amp; xuất bản đa kênh</span>
          <h1 style={{ fontSize: '25px', fontWeight: '600', color: '#182230', margin: '0 0 4px 0' }}>
            Quy trình kiểm duyệt &amp; quản lý tin bài
          </h1>
          <p style={{ fontSize: '13.5px', color: '#424750', margin: 0 }}>
            Thẩm định bài viết theo vòng đời xuất bản, yêu cầu chỉnh sửa hoặc phê duyệt phát hành Web, Facebook và Zalo.
          </p>
        </div>
        <button type="button" onClick={loadArticles} className="action-btn studio-btn-secondary">
          <i className="fa-solid fa-rotate" aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </header>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'articles', label: 'Danh sách tin bài', icon: 'fa-newspaper', count: articles.length },
            { id: 'schedule', label: 'Lịch hẹn xuất bản', icon: 'fa-calendar-check' },
            { id: 'trash', label: 'Thùng rác', icon: 'fa-trash-can', count: trashArticles.length }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleOpenView(tab.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '4px',
                border: activeView === tab.id ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                background: activeView === tab.id ? '#0B4F9C' : '#FFFFFF',
                color: activeView === tab.id ? '#FFFFFF' : '#424750',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px'
              }}
            >
              <i className={`fa-solid ${tab.icon}`} style={{ color: activeView === tab.id ? '#A5C9F2' : '#52627A' }} aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="admin-mono-code" style={{ background: activeView === tab.id ? 'rgba(255,255,255,0.16)' : '#F8FAFC', color: activeView === tab.id ? '#FFFFFF' : '#0B4F9C', padding: '1px 6px', borderRadius: '2px', fontSize: '12px' }}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {(activeView === 'articles' || activeView === 'trash') && (
          <div style={{ display: 'flex', alignItems: 'center', background: '#FFFFFF', border: '1px solid #E2E7EE', borderRadius: '4px', padding: '6px 12px', width: '300px', maxWidth: '100%' }}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ color: '#52627A', marginRight: '8px', fontSize: '12.5px' }} />
            <input
              type="text"
              aria-label="Tìm bài viết theo tiêu đề, tác giả"
              placeholder={activeView === 'trash' ? 'Tìm bài viết trong thùng rác...' : 'Tìm theo tiêu đề, tác giả, chuyên mục...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: 'none', background: 'transparent', width: '100%', fontSize: '13px', color: '#182230', outline: 'none' }}
            />
            {search && (
              <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => setSearch('')} style={{ border: 'none', background: 'transparent', color: '#52627A', cursor: 'pointer', padding: 0 }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {activeView === 'schedule' ? (
        <QuanLyLichXuatBan onGoToEditor={onGoToEditor} embedded />
      ) : activeView === 'trash' ? (
        <div className="admin-panel" style={{ overflowX: 'auto' }}>
          <div style={{ padding: '12px 16px', background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '13px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-trash-can" style={{ color: '#52627A' }} aria-hidden="true" />
              <span>Các bài viết đã xóa tạm được lưu tại đây. Bạn có thể khôi phục về trạng thái Bản nháp{isAdmin ? ' hoặc xóa vĩnh viễn.' : '.'}</span>
            </div>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#52627A' }}>
              Tổng cộng: {filteredTrashArticles.length} bài
            </span>
          </div>

          {loadingTrash ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#52627A', fontSize: '13px' }}>
              <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '22px', marginBottom: '10px', color: '#0B4F9C' }} />
              <div>Đang tải danh sách bài viết trong thùng rác...</div>
            </div>
          ) : filteredTrashArticles.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A', fontSize: '13.5px' }}>
              <i className="fa-regular fa-trash-can" style={{ fontSize: '30px', marginBottom: '10px', color: '#CBD3DE' }} aria-hidden="true" />
              <div>{search.trim() ? 'Không tìm thấy bài viết nào trong thùng rác khớp từ khóa.' : 'Thùng rác đang trống.'}</div>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
                  <th style={{ padding: '12px 14px', width: '52px', textAlign: 'center' }}>STT</th>
                  <th style={{ padding: '12px 14px', width: '100px' }}>Mã bài</th>
                  <th style={{ padding: '12px 14px' }}>Tiêu đề &amp; Chuyên mục</th>
                  <th style={{ padding: '12px 14px', width: '170px' }}>Tác giả</th>
                  <th style={{ padding: '12px 14px', width: '165px' }}>Ngày xóa</th>
                  <th style={{ padding: '12px 14px', width: isAdmin ? '280px' : '165px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrashArticles.map((article, index) => {
                  const serialNum = String(index + 1).padStart(2, '0');
                  const articleCode = `#TDMU-${String(article.id).padStart(3, '0')}`;
                  const isBusy = trashActionId === article.id;

                  return (
                    <tr
                      key={article.id}
                      style={{ borderBottom: '1px solid #E2E7EE', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#52627A' }}>
                        {serialNum}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: '600', color: '#52627A', background: '#F8FAFC', border: '1px solid #E2E7EE', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', display: 'inline-block' }}>
                          {articleCode}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: '600', color: '#182230', marginBottom: '4px', lineHeight: 1.35 }}>
                          {article.title || 'Bài viết chưa đặt tên'}
                        </div>
                        <span style={{ background: '#F1F5F9', color: '#475569', padding: '2px 7px', borderRadius: '4px', fontSize: '12px', fontWeight: '500', display: 'inline-block' }}>
                          {article.categoryName || 'Chung'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                        {article.author || 'Cán Bộ Cơ Sở'}
                      </td>
                      <td style={{ padding: '12px 14px', color: '#52627A', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                        {formatDeletedDate(article.deletedAt || article.DeletedAt)}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRestoreArticle(article)}
                            style={{
                              background: '#0B4F9C',
                              border: '1px solid #0B4F9C',
                              color: '#FFFFFF',
                              borderRadius: '6px',
                              padding: '5px 11px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: isBusy ? 'wait' : 'pointer',
                              opacity: isBusy ? 0.65 : 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                            <span>Khôi phục về Nháp</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePermanentDelete(article)}
                              style={{
                                background: '#FFFFFF',
                                border: '1px solid #FECACA',
                                color: '#B91C1C',
                                borderRadius: '6px',
                                padding: '5px 11px',
                                fontSize: '12px',
                                fontWeight: '600',
                                cursor: isBusy ? 'wait' : 'pointer',
                                opacity: isBusy ? 0.65 : 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <i className="fa-solid fa-trash" aria-hidden="true" />
                              <span>Xóa vĩnh viễn</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
      <>
      {/* Interactive Editorial Pipeline Stage Filter */}
      <div className="admin-ledger-strip" role="tablist" aria-label="Lọc tin bài theo bước trong quy trình kiểm duyệt">
        {[
          { id: 'all', label: 'Tất cả bài viết', count: articles.length, color: '#0B4F9C' },
          { id: 'pending_review', label: 'Chờ thẩm định', count: countPending, color: countPending > 0 ? '#9A4A12' : '#0B4F9C' },
          { id: 'requires_revision', label: 'Yêu cầu sửa', count: countRevision, color: countRevision > 0 ? '#BA1A1A' : '#0B4F9C' },
          { id: 'approved', label: 'Đã phê duyệt', count: countApproved, color: '#15803D' },
          { id: 'published', label: 'Đã phát hành', count: countPublished, color: '#0B4F9C' },
          { id: 'draft', label: 'Bản nháp', count: countDrafts, color: '#5C6370' }
        ].map((stage) => {
          const isActive = filterStatus === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilterStatus(stage.id)}
              className={`admin-ledger-cell ${isActive ? 'is-active' : ''}`}
            >
              <span className="admin-ledger-label">{stage.label}</span>
              <span className="admin-ledger-value" style={{ color: stage.color }}>{stage.count}</span>
            </button>
          );
        })}
      </div>

      {/* Bảng danh sách bài viết chuẩn hóa */}
      <div className="admin-panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '24px', marginBottom: '10px', color: '#0B4F9C' }} />
            <div>Đang tải dữ liệu bài viết từ cơ sở dữ liệu...</div>
          </div>
        ) : filteredArticles.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-regular fa-folder-open" style={{ fontSize: '32px', marginBottom: '10px', color: '#CBD3DE' }} />
            <div>Không tìm thấy bài viết nào phù hợp bộ lọc</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
                <th style={{ padding: '12px 14px', width: '50px', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '12px 14px', width: '98px' }}>Mã Bài</th>
                <th style={{ padding: '12px 14px' }}>Tiêu Đề &amp; Kênh Phát Hành</th>
                <th style={{ padding: '12px 14px', width: '150px' }}>Tác Giả</th>
                <th style={{ padding: '12px 14px', width: '136px', textAlign: 'center' }}>Trạng Thái</th>
                <th style={{ padding: '12px 14px', width: '110px' }}>Ngày Cập Nhật</th>
                <th style={{ padding: '12px 14px', width: '215px', textAlign: 'center' }}>Quy Trình Duyệt</th>
              </tr>
            </thead>
            <tbody>
              {filteredArticles.map((article, index) => {
                const serialNum = String(index + 1).padStart(2, '0');
                const articleCode = `#TDMU-${String(article.id).padStart(3, '0')}`;
                const pubDate = article.updatedAt || article.NgayCapNhat || article.publishedAt || article.createdAt;
                const formattedDate = pubDate ? new Date(pubDate).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '---';
                const hasFb = Boolean(article.noi_dung_fb || article.NoiDungFB || article.fbCaption);
                const hasZalo = Boolean(article.noi_dung_zalo || article.NoiDungZalo || article.zaloText);
                const isPublished = article.status === 'published';
                const isPinned = Boolean(article.isPinned || article.IsPinned);
                const isPinning = pinningId === article.id;

                return (
                  <tr
                    key={article.id}
                    style={{
                      borderBottom: '1px solid #F1F5F9',
                      transition: 'background 0.15s ease'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#F8FAFC')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    {/* STT */}
                    <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#52627A' }}>
                      {serialNum}
                    </td>

                    {/* Mã chuẩn hóa */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '600', color: '#0B4F9C', background: '#F8FAFC', border: '1px solid #E2E7EE', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                        {articleCode}
                      </span>
                    </td>

                    {/* Tiêu đề bài viết & Ảnh Thumbnail & 3 Định dạng */}
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button
                          type="button"
                          style={{
                            width: '48px',
                            height: '36px',
                            padding: 0,
                            borderRadius: '5px',
                            overflow: 'hidden',
                            background: '#182230',
                            flexShrink: 0,
                            cursor: 'pointer',
                            border: '1px solid #E2E7EE'
                          }}
                          onClick={() => {
                            if (isPublished) {
                              window.open(`/bai-viet.html?id=${article.id}`, '_blank');
                            } else {
                              setReviewModalArticle(article);
                            }
                          }}
                          aria-label={isPublished ? `Xem bài viết ${article.title || 'chưa đặt tên'}` : `Thẩm định bài viết ${article.title || 'chưa đặt tên'}`}
                        >
                          <img
                            src={article.image ? (article.image.startsWith('http') || article.image.startsWith('/') ? article.image : '/' + article.image) : '/images/banner.jpg'}
                            alt=""
                            width="48"
                            height="36"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            onError={(e) => { e.target.onerror = null; e.target.src = '/images/banner.jpg'; }}
                          />
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap', marginBottom: '3px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                if (isPublished) {
                                  window.open(`/bai-viet.html?id=${article.id}`, '_blank');
                                } else {
                                  setReviewModalArticle(article);
                                }
                              }}
                              style={{
                                fontWeight: '600',
                                color: '#0B4F9C',
                                cursor: 'pointer',
                                lineHeight: 1.3,
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                textAlign: 'left',
                                fontSize: 'inherit',
                                fontFamily: 'inherit'
                              }}
                              title={isPublished ? 'Bài viết đã phát hành - Bấm để xem trực tiếp trên Web' : 'Bấm để mở modal thẩm định'}
                            >
                              {article.title || 'Bài viết chưa đặt tên'}
                            </button>
                            {isPinned && (
                              <span
                                style={{
                                  background: '#FEF3C7',
                                  color: '#9A4A12',
                                  border: '1px solid #FDE68A',
                                  padding: '1px 7px',
                                  borderRadius: '4px',
                                  fontSize: '12px',
                                  fontWeight: '600',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <i className="fa-solid fa-thumbtack" style={{ fontSize: '12px' }} aria-hidden="true" />
                                <span>Tiêu điểm</span>
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ background: '#F1F5F9', color: '#475569', padding: '1px 6px', borderRadius: '4px', fontSize: '12px' }}>
                              {article.categoryName || 'Chung'}
                            </span>
                            <span style={{ fontSize: '12px', background: '#E2E7EE', color: '#334155', padding: '1px 5px', borderRadius: '3px', fontWeight: '600' }}>Web</span>
                            {hasFb && <span style={{ fontSize: '12px', background: '#E2E7EE', color: '#0B4F9C', padding: '1px 5px', borderRadius: '3px', fontWeight: '600' }}>FB</span>}
                            {hasZalo && <span style={{ fontSize: '12px', background: '#DCFCE7', color: '#15803D', padding: '1px 5px', borderRadius: '3px', fontWeight: '600' }}>Zalo</span>}
                          </div>
                          {article.reviewNotes && !isPublished && (
                            <div style={{ fontSize: '12px', color: '#B91C1C', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              <i className="fa-solid fa-triangle-exclamation me-1" aria-hidden="true" />
                              <em>{article.reviewNotes}</em>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Tác giả */}
                    <td style={{ padding: '12px 14px', color: '#334155', fontSize: '12px' }}>
                      <strong style={{ fontWeight: '600' }}>{article.author || 'Cán Bộ Cơ Sở'}</strong>
                    </td>

                    {/* Trạng thái */}
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      {renderStatusBadge(article.status, article)}
                    </td>

                    {/* Ngày tháng */}
                    <td style={{ padding: '12px 14px', color: '#52627A', fontSize: '12px' }}>
                      {formattedDate}
                    </td>

                    {/* Nút hành động phân lớp: 1 thao tác chính + menu phụ */}
                    <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                        {isPublished ? (
                          <>
                            <button
                              type="button"
                              disabled={isPinning}
                              onClick={() => handleTogglePin(article)}
                              title={isPinned ? 'Bỏ ghim tiêu điểm Trang chủ' : 'Ghim làm tiêu điểm Trang chủ'}
                              aria-label={isPinned ? `Bỏ ghim tiêu điểm ${article.title}` : `Ghim tiêu điểm ${article.title}`}
                              style={{
                                background: isPinned ? '#FEF3C7' : '#FFFFFF',
                                border: isPinned ? '1px solid #F59E0B' : '1px solid #E2E7EE',
                                color: isPinned ? '#9A4A12' : '#52627A',
                                borderRadius: '6px',
                                padding: '5px 8px',
                                fontSize: '12px',
                                fontWeight: '600',
                                cursor: isPinning ? 'wait' : 'pointer',
                                opacity: isPinning ? 0.6 : 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              <i className="fa-solid fa-thumbtack" aria-hidden="true" />
                            </button>
                            <a
                              href={`/bai-viet?id=${article.id}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Mở bài viết trên Cổng thông tin"
                              style={{
                                background: '#FFFFFF',
                                border: '1px solid #CBD3DE',
                                color: '#0B4F9C',
                                borderRadius: '6px',
                                padding: '5px 10px',
                                fontSize: '12px',
                                fontWeight: '600',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                            >
                              <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> Xem bài
                            </a>
                          </>
                        ) : article.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() => handlePublishLive(article)}
                            style={{
                              background: '#0B4F9C',
                              border: '1px solid #0B4F9C',
                              color: '#FFFFFF',
                              borderRadius: '6px',
                              padding: '5px 10px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px'
                            }}
                          >
                            <i className="fa-solid fa-paper-plane" aria-hidden="true" /> Xuất bản
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReviewModalArticle(article)}
                            style={{
                              background: article.status === 'pending_review' ? '#0B4F9C' : '#FFFFFF',
                              border: article.status === 'pending_review' ? '1px solid #0B4F9C' : '1px solid #CBD3DE',
                              color: article.status === 'pending_review' ? '#FFFFFF' : '#182230',
                              borderRadius: '6px',
                              padding: '5px 10px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px'
                            }}
                          >
                            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                            {article.status === 'pending_review' ? 'Thẩm định' : 'Chi tiết'}
                          </button>
                        )}

                        <RowActionMenu
                          label={`Tác vụ bài viết ${article.title}`}
                          items={[
                            isPublished && {
                              label: isPinned ? 'Bỏ ghim tiêu điểm' : 'Ghim tiêu điểm',
                              icon: 'fa-solid fa-thumbtack',
                              iconColor: isPinned ? '#9A4A12' : '#0B4F9C',
                              disabled: isPinning,
                              onClick: () => handleTogglePin(article)
                            },
                            isPublished && {
                              label: 'Chia sẻ nhanh Zalo',
                              icon: 'fa-solid fa-share-nodes',
                              iconColor: '#0068FF',
                              href: `https://zalo.me/share?url=${encodeURIComponent(window.location.origin + '/bai-viet?id=' + article.id)}&title=${encodeURIComponent(article.title || '')}`,
                              external: true
                            },
                            article.status === 'approved' && {
                              label: 'Xem lại thẩm định',
                              icon: 'fa-solid fa-magnifying-glass',
                              onClick: () => setReviewModalArticle(article)
                            },
                            { divider: true },
                            {
                              label: 'Chuyển vào thùng rác',
                              icon: 'fa-solid fa-trash',
                              danger: true,
                              onClick: () => handleDelete(article.id, article.title)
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
      )}

      {/* Modal Thẩm Định & Phê Duyệt Bài Viết */}
      {reviewModalArticle && (
        <ModalThamDinhBaiViet
          isOpen={Boolean(reviewModalArticle)}
          onClose={() => setReviewModalArticle(null)}
          article={reviewModalArticle}
          onApprove={handleApprove}
          onRequestRevision={handleRequestRevision}
          onPublishLive={handlePublishLive}
        />
      )}

      {/* Modal Xuất Bản Lựa Chọn Đa Kênh (Website, Facebook, Zalo) */}
      {publishModalArticle && (
        <HopThoaiPhatHanhDaKenh
          isOpen={Boolean(publishModalArticle)}
          onClose={() => setPublishModalArticle(null)}
          article={publishModalArticle}
          onPublishSuccess={() => {
            loadArticles();
          }}
        />
      )}
      </div>
    </div>
  );
}
