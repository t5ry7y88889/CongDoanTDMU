import React, { useState, useEffect, useMemo, useCallback } from 'react';
import ModalThamDinhBaiViet from './ModalThamDinhBaiViet';
import HopThoaiPhatHanhDaKenh from './HopThoaiPhatHanhDaKenh.modal';
import QuanLyLichXuatBan from './QuanLyLichXuatBan';
import RowActionMenu from '../common/RowActionMenu';
import {
  AdminPageHeader,
  AdminLoadingState,
  AdminErrorState,
  AdminEmptyState,
  AdminStatusBadge
} from './common';
import { getStoredUser } from '../../utils/authFetch';
import { notify, confirmAction } from '../../utils/dialog';

const VALID_STATUS_FILTERS = new Set([
  'all',
  'pending_review',
  'requires_revision',
  'approved',
  'published',
  'draft'
]);

function readUrlFilters(initialView) {
  let nextView = initialView || 'articles';
  let nextStatus = 'all';

  if (typeof window !== 'undefined') {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const hashPart = String(window.location.hash || '');
      const hashQueryIndex = hashPart.indexOf('?');
      const hashParams = hashQueryIndex >= 0
        ? new URLSearchParams(hashPart.slice(hashQueryIndex + 1))
        : new URLSearchParams('');

      const subParam = (hashParams.get('sub') || searchParams.get('sub') || '').trim().toLowerCase();
      if (subParam === 'schedule') nextView = 'schedule';
      else if (subParam === 'trash') nextView = 'trash';

      const statusParam = (hashParams.get('status') || searchParams.get('status') || '').trim().toLowerCase();
      if (VALID_STATUS_FILTERS.has(statusParam)) {
        nextStatus = statusParam;
      }
    } catch {
      // ignore malformed URL params
    }
  }

  return { view: nextView, status: nextStatus };
}

export default function QuanLyTinTuc({
  onEditArticle,
  onNewArticle,
  onGoToEditor,
  initialView = 'articles',
  currentUser
}) {
  const initialUrlState = readUrlFilters(initialView);
  const [activeView, setActiveView] = useState(initialUrlState.view); // 'articles' | 'schedule' | 'trash'
  const [articles, setArticles] = useState([]);
  const [trashArticles, setTrashArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [trashError, setTrashError] = useState('');
  const [pinningId, setPinningId] = useState(null);
  const [submittingId, setSubmittingId] = useState(null);
  const [trashActionId, setTrashActionId] = useState(null);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState(initialUrlState.status);
  const [filterCategory, setFilterCategory] = useState('all');
  const [reviewModalArticle, setReviewModalArticle] = useState(null);
  const [publishModalArticle, setPublishModalArticle] = useState(null);

  const effectiveUser = currentUser || getStoredUser();
  const userRole = String(effectiveUser?.role || effectiveUser?.vai_tro || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  const canReview = userRole === 'admin' || userRole === 'editor' || userRole === 'moderator';
  const canPublish = userRole === 'admin' || userRole === 'editor';
  const isContributorOnly = !canReview && !canPublish;

  const isOwnArticle = useCallback((art) => {
    if (!effectiveUser || !art) return false;
    const userId = effectiveUser.id ?? effectiveUser.userId ?? effectiveUser.user_id;
    const artOwnerId = art.authorId ?? art.userId ?? art.createdBy ?? art.tac_gia_id;
    if (userId !== undefined && userId !== null && artOwnerId !== undefined && artOwnerId !== null) {
      return String(userId) === String(artOwnerId);
    }
    const userName = String(effectiveUser.ho_ten || effectiveUser.name || effectiveUser.fullName || '').trim().toLowerCase();
    const artAuthor = String(art.author || art.tac_gia || '').trim().toLowerCase();
    if (userName && artAuthor) {
      return userName === artAuthor;
    }
    return false;
  }, [effectiveUser]);

  const handleEditArticle = useCallback((article) => {
    if (typeof onEditArticle === 'function') {
      onEditArticle(article);
      return;
    }
    if (typeof onGoToEditor === 'function') {
      onGoToEditor();
      return;
    }
    window.location.hash = 'ai-creator';
  }, [onEditArticle, onGoToEditor]);

  const handleNewArticle = useCallback(() => {
    if (typeof onNewArticle === 'function') {
      onNewArticle();
      return;
    }
    if (typeof onGoToEditor === 'function') {
      onGoToEditor();
      return;
    }
    window.location.hash = 'ai-creator';
  }, [onNewArticle, onGoToEditor]);

  const fetchArticles = useCallback(async () => {
    setFetchError('');
    try {
      const res = await fetch('/api/bai-viet');
      if (!res.ok) {
        throw new Error(`Máy chủ phản hồi mã lỗi ${res.status}.`);
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setArticles(data.data);
      } else {
        throw new Error(data.message || data.error || 'Không thể tải danh sách tin bài.');
      }
    } catch (err) {
      setFetchError(err?.message || 'Lỗi kết nối máy chủ khi tải danh sách tin bài.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTrashArticles = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoadingTrash(true);
    setTrashError('');
    try {
      const res = await fetch('/api/articles?status=trash&summaryOnly=1');
      if (!res.ok) {
        throw new Error(`Máy chủ phản hồi mã lỗi ${res.status}.`);
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setTrashArticles(data.data);
      } else {
        throw new Error(data.message || data.error || 'Không thể tải danh sách thùng rác.');
      }
    } catch (err) {
      if (showSpinner) {
        setTrashError(err?.message || 'Lỗi kết nối máy chủ khi tải thùng rác bài viết.');
      }
    } finally {
      if (showSpinner) setLoadingTrash(false);
    }
  }, []);

  const loadArticles = useCallback(() => {
    setLoading(true);
    fetchTrashArticles(activeView === 'trash');
    return fetchArticles();
  }, [activeView, fetchArticles, fetchTrashArticles]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchArticles();
      fetchTrashArticles(false);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchArticles, fetchTrashArticles]);

  useEffect(() => {
    const syncFromUrl = () => {
      const parsed = readUrlFilters(initialView);
      setActiveView(parsed.view);
      setFilterStatus(parsed.status);
    };
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, [initialView]);

  const handleOpenView = (viewId) => {
    setActiveView(viewId);
    if (viewId === 'trash') {
      fetchTrashArticles(true);
    }
  };

  const handleSubmitForReview = async (article) => {
    setSubmittingId(article.id);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending_review' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setArticles((prev) => prev.map((a) => (a.id === article.id ? { ...a, status: 'pending_review' } : a)));
        notify('Đã gửi bài viết chờ Ban Biên tập thẩm định.');
      } else {
        notify(data.message || data.error || 'Không thể gửi bài viết chờ thẩm định.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi gửi bài chờ thẩm định.');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDelete = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn chuyển bài viết "${title}" vào Thùng rác?`)) return;
    try {
      const res = await fetch(`/api/bai-viet/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setArticles((prev) => prev.filter((a) => a.id !== id));
        notify('Đã chuyển bài viết vào Thùng rác.');
        fetchTrashArticles(false);
      } else {
        notify(data.message || data.error || 'Không thể xóa bài viết.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ.');
    }
  };

  const handleTogglePin = async (art) => {
    if (!canPublish) return;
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
        setArticles((prev) =>
          prev.map((a) => (a.id === art.id ? { ...a, isPinned: nextPinned, IsPinned: nextPinned } : a))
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
    if (!canPublish) return;
    setTrashActionId(art.id);
    try {
      const res = await fetch(`/api/articles/${art.id}/restore`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setTrashArticles((prev) => prev.filter((a) => a.id !== art.id));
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
      `Xóa vĩnh viễn bài viết "${art.title || `#${art.id}`}" sẽ xóa hoàn toàn khỏi cơ sở dữ liệu và không thể khôi phục. Bạn có chắc chắn muốn tiếp tục?`
    );
    if (!confirmed) return;

    setTrashActionId(art.id);
    try {
      const res = await fetch(`/api/articles/${art.id}?permanent=1`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setTrashArticles((prev) => prev.filter((a) => a.id !== art.id));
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

  const handleApprove = async (articleId, notes) => {
    if (!canReview) {
      notify('Bạn không có quyền phê duyệt bài viết.');
      return false;
    }
    try {
      const res = await fetch(`/api/articles/${articleId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          reviewNotes: notes,
          reviewerName: effectiveUser?.ho_ten || effectiveUser?.name || 'Ban Biên tập'
        })
      }).then((r) => r.json());

      if (res.success) {
        notify('Đã phê duyệt bài viết. Bài viết đã sẵn sàng để xuất bản đa kênh.');
        loadArticles();
        if (reviewModalArticle && reviewModalArticle.id === articleId) {
          setReviewModalArticle((prev) => (prev ? { ...prev, status: 'approved', reviewNotes: notes } : prev));
        }
        return true;
      }
      notify('Lỗi: ' + (res.message || 'Không thể duyệt bài'));
      return false;
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
      return false;
    }
  };

  const handleRequestRevision = async (articleId, notes) => {
    if (!canReview) {
      notify('Bạn không có quyền trả bài yêu cầu chỉnh sửa.');
      return false;
    }
    try {
      const res = await fetch(`/api/articles/${articleId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_revision',
          reviewNotes: notes,
          reviewerName: effectiveUser?.ho_ten || effectiveUser?.name || 'Ban Biên tập'
        })
      }).then((r) => r.json());

      if (res.success) {
        notify('Đã trả bài và gửi phản hồi chỉnh sửa đến cán bộ viết bài.');
        loadArticles();
        if (reviewModalArticle && reviewModalArticle.id === articleId) {
          setReviewModalArticle((prev) => (prev ? { ...prev, status: 'requires_revision', reviewNotes: notes } : prev));
        }
        return true;
      }
      notify('Lỗi: ' + (res.message || 'Không thể trả bài'));
      return false;
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
      return false;
    }
  };

  const handlePublishLive = (art) => {
    if (!canPublish) {
      notify('Chỉ Quản trị viên hoặc Biên tập viên mới được quyền phát hành đa kênh.');
      return;
    }
    if (art.status !== 'approved') {
      notify('Chưa thể xuất bản. Bài viết bắt buộc phải được phê duyệt trước khi phát hành.');
      return;
    }
    setPublishModalArticle(art);
  };

  const categoryOptions = useMemo(() => {
    const names = new Set();
    articles.forEach((a) => {
      names.add((a.categoryName || 'Chưa phân loại').trim() || 'Chưa phân loại');
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [articles]);

  const pendingQueueArticles = useMemo(
    () => articles.filter((a) => a.status === 'pending_review'),
    [articles]
  );

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      const artStatus = a.status || (a.isDraft ? 'draft' : 'published');
      const matchStatus = filterStatus === 'all' ? true : artStatus === filterStatus;

      const artCategory = (a.categoryName || 'Chưa phân loại').trim() || 'Chưa phân loại';
      const matchCategory = filterCategory === 'all' ? true : artCategory === filterCategory;

      const matchSearch = !q
        || (a.title || '').toLowerCase().includes(q)
        || (a.sapo || a.summary || '').toLowerCase().includes(q)
        || (a.author || '').toLowerCase().includes(q)
        || artCategory.toLowerCase().includes(q);

      return matchStatus && matchCategory && matchSearch;
    });
  }, [articles, filterStatus, filterCategory, search]);

  const filteredTrashArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trashArticles;
    return trashArticles.filter((a) =>
      (a.title || '').toLowerCase().includes(q)
      || (a.sapo || a.summary || '').toLowerCase().includes(q)
      || (a.author || '').toLowerCase().includes(q)
      || (a.categoryName || '').toLowerCase().includes(q)
    );
  }, [trashArticles, search]);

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

  const countDrafts = articles.filter((a) => a.status === 'draft').length;
  const countPending = articles.filter((a) => a.status === 'pending_review').length;
  const countRevision = articles.filter((a) => a.status === 'requires_revision').length;
  const countApproved = articles.filter((a) => a.status === 'approved').length;
  const countPublished = articles.filter((a) => a.status === 'published' || !a.status).length;

  const renderStatusBadge = (status, article = {}) => {
    const isResubmitted = article.isResubmitted
      || (status === 'pending_review' && Boolean(article.reviewNotes || article.ghi_chu_kiem_duyet));

    if (isResubmitted) {
      return (
        <AdminStatusBadge tone="info" icon="fa-solid fa-arrows-rotate">
          Đã sửa (gửi lại)
        </AdminStatusBadge>
      );
    }

    switch (status) {
      case 'pending_review':
        return (
          <AdminStatusBadge tone="info" icon="fa-solid fa-clock-rotate-left">
            Chờ thẩm định
          </AdminStatusBadge>
        );
      case 'requires_revision':
        return (
          <AdminStatusBadge tone="danger" icon="fa-solid fa-arrow-rotate-left">
            Yêu cầu sửa
          </AdminStatusBadge>
        );
      case 'approved':
        return (
          <AdminStatusBadge tone="success" icon="fa-solid fa-circle-check">
            Đã phê duyệt
          </AdminStatusBadge>
        );
      case 'published':
        return (
          <AdminStatusBadge tone="info" icon="fa-solid fa-globe">
            Đã phát hành
          </AdminStatusBadge>
        );
      default:
        return (
          <AdminStatusBadge tone="neutral" icon="fa-solid fa-file-pen">
            Bản nháp
          </AdminStatusBadge>
        );
    }
  };

  const viewTabs = [
    { id: 'articles', label: 'Danh sách tin bài', icon: 'fa-newspaper', count: articles.length },
    { id: 'schedule', label: 'Lịch hẹn xuất bản', icon: 'fa-calendar-check' },
    { id: 'trash', label: 'Thùng rác', icon: 'fa-trash-can', count: trashArticles.length }
  ];

  return (
    <div className="admin-page">
      <style>{`
        .newsroom-search-box {
          display: flex;
          align-items: center;
          background: #FFFFFF;
          border: 1px solid var(--line-control, #94A3B8);
          border-radius: 6px;
          padding: 0 11px;
          min-height: 38px;
          width: 280px;
          max-width: 100%;
          box-sizing: border-box;
          transition: border-color 0.12s ease;
        }
        .newsroom-search-box:hover {
          border-color: var(--tdmu-blue, #154E8A);
        }
        .newsroom-search-box:focus-within {
          border-color: var(--tdmu-blue, #154E8A);
          outline: 2px solid var(--tdmu-blue, #154E8A);
          outline-offset: 2px;
        }
        .newsroom-search-input {
          border: none;
          background: transparent;
          width: 100%;
          font-size: 13px;
          color: var(--ink-primary, #1E293B);
          font-family: var(--font-sans);
          padding: 6px 0;
        }
        .newsroom-search-input:focus {
          outline: none;
        }
        .newsroom-row:hover {
          background: #F4F7FB;
        }
      `}</style>

      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Quy trình kiểm duyệt & quản lý tin bài"
          subtitle="Thẩm định bài viết theo vòng đời xuất bản, chỉnh sửa trong Studio hoặc phê duyệt phát hành Web, Facebook và Zalo."
          actions={(
            <>
              <button type="button" onClick={loadArticles} className="admin-btn admin-btn--secondary">
                <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
                <span>Làm mới</span>
              </button>
              <button type="button" onClick={handleNewArticle} className="admin-btn admin-btn--primary">
                <i className="fa-solid fa-pen-nib" aria-hidden="true" />
                <span>Soạn bài mới</span>
              </button>
            </>
          )}
        />

        {/* View switcher + filters */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {viewTabs.map((tab) => {
              const isSelected = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleOpenView(tab.id)}
                  style={{
                    minHeight: '38px',
                    padding: '0 14px',
                    borderRadius: '6px',
                    border: isSelected ? '1px solid #0F3D6E' : '1px solid #94A3B8',
                    background: isSelected ? '#0F3D6E' : '#FFFFFF',
                    color: isSelected ? '#FFFFFF' : '#1E293B',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px'
                  }}
                >
                  <i
                    className={`fa-solid ${tab.icon}`}
                    style={{ color: isSelected ? '#BFDBFE' : '#526277' }}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums',
                        background: isSelected ? 'rgba(255,255,255,0.18)' : '#EAF2FB',
                        color: isSelected ? '#FFFFFF' : '#0F3D6E',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '12px'
                      }}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {(activeView === 'articles' || activeView === 'trash') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', maxWidth: '100%' }}>
              {activeView === 'articles' && (
                <select
                  aria-label="Lọc theo chuyên mục"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="admin-select"
                  style={{ width: 'auto', minWidth: '175px', maxWidth: '100%' }}
                >
                  <option value="all">Tất cả chuyên mục</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              )}

              <div className="newsroom-search-box">
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ color: '#526277', marginRight: '8px', fontSize: '12.5px' }} />
                <input
                  type="text"
                  aria-label="Tìm bài viết theo tiêu đề, tác giả"
                  placeholder={activeView === 'trash' ? 'Tìm bài viết trong thùng rác...' : 'Tìm theo tiêu đề, tác giả, chuyên mục...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="newsroom-search-input"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => setSearch('')}
                    style={{ border: 'none', background: 'transparent', color: '#526277', cursor: 'pointer', padding: '2px' }}
                  >
                    <i className="fa-solid fa-xmark" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {activeView === 'schedule' ? (
          <QuanLyLichXuatBan onGoToEditor={handleNewArticle} embedded />
        ) : activeView === 'trash' ? (
          <div className="admin-panel" style={{ overflowX: 'auto' }}>
            <div style={{ padding: '12px 16px', background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-trash-can" style={{ color: '#526277' }} aria-hidden="true" />
                <span>
                  Các bài viết đã xóa tạm được lưu tại đây. Bạn có thể khôi phục về trạng thái Bản nháp
                  {isAdmin ? ' hoặc xóa vĩnh viễn.' : '.'}
                </span>
              </div>
              <span style={{ fontSize: '12px', fontWeight: '600', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                Tổng cộng: {filteredTrashArticles.length} bài
              </span>
            </div>

            {loadingTrash ? (
              <div style={{ padding: '16px' }}>
                <AdminLoadingState message="Đang tải danh sách bài viết trong thùng rác..." rows={3} />
              </div>
            ) : trashError ? (
              <div style={{ padding: '16px' }}>
                <AdminErrorState
                  title="Không thể tải thùng rác bài viết"
                  message={trashError}
                  onRetry={() => fetchTrashArticles(true)}
                />
              </div>
            ) : filteredTrashArticles.length === 0 ? (
              <div style={{ padding: '16px' }}>
                <AdminEmptyState
                  icon="fa-regular fa-trash-can"
                  title={search.trim() ? 'Không tìm thấy bài viết phù hợp' : 'Thùng rác đang trống'}
                  description={
                    search.trim()
                      ? 'Không có bài viết nào trong thùng rác khớp với từ khóa đang tìm.'
                      : 'Chưa có bài viết nào bị chuyển vào thùng rác. Khi cần, bạn có thể khôi phục bài đã xóa tại đây.'
                  }
                />
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontWeight: '600' }}>
                    <th style={{ padding: '12px 14px', width: '52px', textAlign: 'center' }}>STT</th>
                    <th style={{ padding: '12px 14px', width: '100px' }}>Mã bài</th>
                    <th style={{ padding: '12px 14px' }}>Tiêu đề &amp; chuyên mục</th>
                    <th style={{ padding: '12px 14px', width: '170px' }}>Tác giả</th>
                    <th style={{ padding: '12px 14px', width: '165px' }}>Ngày xóa</th>
                    <th style={{ padding: '12px 14px', width: isAdmin ? '290px' : '180px', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTrashArticles.map((article, index) => {
                    const serialNum = String(index + 1).padStart(2, '0');
                    const articleCode = `#TDMU-${String(article.id).padStart(3, '0')}`;
                    const isBusy = trashActionId === article.id;

                    return (
                      <tr key={article.id} className="newsroom-row" style={{ borderBottom: '1px solid #DCE6F2' }}>
                        <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#526277', fontFamily: 'var(--font-mono)' }}>
                          {serialNum}
                        </td>
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: '#0F3D6E', background: '#EAF2FB', border: '1px solid #BFDBFE', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', display: 'inline-block' }}>
                            {articleCode}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: '600', color: '#1E293B', marginBottom: '4px', lineHeight: 1.35 }}>
                            {article.title || 'Bài viết chưa đặt tên'}
                          </div>
                          <span style={{ background: '#F1F5F9', color: '#334155', padding: '2px 7px', borderRadius: '4px', fontSize: '12px', fontWeight: '500', display: 'inline-block' }}>
                            {article.categoryName || 'Chung'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                          {article.author || 'Cán bộ cơ sở'}
                        </td>
                        <td style={{ padding: '12px 14px', color: '#526277', fontSize: '12.5px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)' }}>
                          {formatDeletedDate(article.deletedAt || article.DeletedAt)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
                            {canPublish && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRestoreArticle(article)}
                                className="admin-btn admin-btn--primary admin-btn--sm"
                              >
                                <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                                <span>Khôi phục về Nháp</span>
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handlePermanentDelete(article)}
                                className="admin-btn admin-btn--danger admin-btn--sm"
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
            {/* Editorial Pipeline Stage Filter */}
            <div className="admin-ledger-strip" role="tablist" aria-label="Lọc tin bài theo bước trong quy trình kiểm duyệt">
              {[
                { id: 'all', label: 'Tất cả bài viết', count: articles.length, color: '#0F3D6E' },
                { id: 'pending_review', label: 'Chờ thẩm định', count: countPending, color: '#154E8A' },
                { id: 'requires_revision', label: 'Yêu cầu sửa', count: countRevision, color: countRevision > 0 ? '#B91C1C' : '#334155' },
                { id: 'approved', label: 'Đã phê duyệt', count: countApproved, color: '#15803D' },
                { id: 'published', label: 'Đã phát hành', count: countPublished, color: '#0F3D6E' },
                { id: 'draft', label: 'Bản nháp', count: countDrafts, color: '#475569' }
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

            {/* Articles Table */}
            <div className="admin-panel" style={{ overflowX: 'auto' }}>
              {loading ? (
                <div style={{ padding: '16px' }}>
                  <AdminLoadingState message="Đang tải danh sách tin bài..." rows={5} />
                </div>
              ) : fetchError ? (
                <div style={{ padding: '16px' }}>
                  <AdminErrorState
                    title="Không thể tải danh sách tin bài"
                    message={fetchError}
                    onRetry={loadArticles}
                  />
                </div>
              ) : filteredArticles.length === 0 ? (
                <div style={{ padding: '16px' }}>
                  <AdminEmptyState
                    title="Không tìm thấy bài viết nào"
                    description="Chưa có bài viết phù hợp với bộ lọc trạng thái, chuyên mục hoặc từ khóa hiện tại."
                    actionLabel={filterStatus !== 'all' || filterCategory !== 'all' || search.trim() ? 'Xóa bộ lọc' : 'Soạn bài mới'}
                    onAction={() => {
                      if (filterStatus !== 'all' || filterCategory !== 'all' || search.trim()) {
                        setFilterStatus('all');
                        setFilterCategory('all');
                        setSearch('');
                      } else {
                        handleNewArticle();
                      }
                    }}
                  />
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontWeight: '600' }}>
                      <th style={{ padding: '12px 14px', width: '50px', textAlign: 'center' }}>STT</th>
                      <th style={{ padding: '12px 14px', width: '100px' }}>Mã bài</th>
                      <th style={{ padding: '12px 14px' }}>Tiêu đề &amp; kênh phát hành</th>
                      <th style={{ padding: '12px 14px', width: '150px' }}>Tác giả</th>
                      <th style={{ padding: '12px 14px', width: '140px', textAlign: 'center' }}>Trạng thái</th>
                      <th style={{ padding: '12px 14px', width: '110px' }}>Ngày cập nhật</th>
                      <th style={{ padding: '12px 14px', width: '240px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredArticles.map((article, index) => {
                      const serialNum = String(index + 1).padStart(2, '0');
                      const articleCode = `#TDMU-${String(article.id).padStart(3, '0')}`;
                      const pubDate = article.updatedAt || article.NgayCapNhat || article.publishedAt || article.createdAt;
                      const formattedDate = pubDate
                        ? new Date(pubDate).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
                        : 'Chưa rõ';
                      const hasFb = Boolean(article.noi_dung_fb || article.NoiDungFB || article.fbCaption);
                      const hasZalo = Boolean(article.noi_dung_zalo || article.NoiDungZalo || article.zaloText);
                      const artStatus = article.status || (article.isDraft ? 'draft' : 'published');
                      const isPublished = artStatus === 'published';
                      const isEditableStage = artStatus === 'draft' || artStatus === 'requires_revision';
                      const isPinned = Boolean(article.isPinned || article.IsPinned);
                      const isPinning = pinningId === article.id;
                      const isSubmitting = submittingId === article.id;
                      const own = isOwnArticle(article);
                      const canEditRow = !isPublished && (canPublish || own);
                      const canSubmitRow = isEditableStage && (canPublish || own);
                      const canDeleteRow = canPublish || (isContributorOnly && own && artStatus === 'draft');

                      return (
                        <tr key={article.id} className="newsroom-row" style={{ borderBottom: '1px solid #DCE6F2' }}>
                          <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#526277', fontFamily: 'var(--font-mono)' }}>
                            {serialNum}
                          </td>

                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: '#0F3D6E', background: '#EAF2FB', border: '1px solid #BFDBFE', padding: '2px 6px', borderRadius: '4px', fontSize: '12px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                              {articleCode}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <button
                                type="button"
                                style={{
                                  width: '48px',
                                  height: '36px',
                                  padding: 0,
                                  borderRadius: '6px',
                                  overflow: 'hidden',
                                  background: '#0F3D6E',
                                  flexShrink: 0,
                                  cursor: 'pointer',
                                  border: '1px solid #DCE6F2'
                                }}
                                onClick={() => {
                                  if (isPublished) {
                                    window.open(`/bai-viet?id=${article.id}`, '_blank', 'noopener,noreferrer');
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
                                        window.open(`/bai-viet?id=${article.id}`, '_blank', 'noopener,noreferrer');
                                      } else {
                                        setReviewModalArticle(article);
                                      }
                                    }}
                                    style={{
                                      fontWeight: '600',
                                      color: '#154E8A',
                                      cursor: 'pointer',
                                      lineHeight: 1.35,
                                      background: 'transparent',
                                      border: 'none',
                                      padding: 0,
                                      textAlign: 'left',
                                      fontSize: 'inherit',
                                      fontFamily: 'inherit'
                                    }}
                                    title={isPublished ? 'Mở bài viết trên Cổng thông tin' : 'Mở cửa sổ xem và thẩm định bài viết'}
                                  >
                                    {article.title || 'Bài viết chưa đặt tên'}
                                  </button>
                                  {isPinned && (
                                    <span
                                      style={{
                                        background: '#EAF2FB',
                                        color: '#0F3D6E',
                                        border: '1px solid #BFDBFE',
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
                                      <i className="fa-solid fa-thumbtack" style={{ fontSize: '11px' }} aria-hidden="true" />
                                      <span>Tiêu điểm</span>
                                    </span>
                                  )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span style={{ background: '#F1F5F9', color: '#334155', padding: '1px 6px', borderRadius: '4px', fontSize: '12px' }}>
                                    {article.categoryName || 'Chưa phân loại'}
                                  </span>
                                  <span style={{ fontSize: '12px', background: '#F1F5F9', color: '#334155', padding: '1px 6px', borderRadius: '4px', fontWeight: '600' }}>Web</span>
                                  {hasFb && <span style={{ fontSize: '12px', background: '#EAF2FB', color: '#154E8A', padding: '1px 6px', borderRadius: '4px', fontWeight: '600' }}>FB</span>}
                                  {hasZalo && <span style={{ fontSize: '12px', background: '#F0FDF4', color: '#15803D', padding: '1px 6px', borderRadius: '4px', fontWeight: '600' }}>Zalo</span>}
                                </div>
                                {article.reviewNotes && !isPublished && (
                                  <div style={{ fontSize: '12px', color: '#B91C1C', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    <i className="fa-solid fa-circle-exclamation me-1" aria-hidden="true" />
                                    <em>{article.reviewNotes}</em>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td style={{ padding: '12px 14px', color: '#334155', fontSize: '12.5px' }}>
                            <strong style={{ fontWeight: '600' }}>{article.author || 'Cán bộ cơ sở'}</strong>
                          </td>

                          <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                            {renderStatusBadge(artStatus, article)}
                          </td>

                          <td style={{ padding: '12px 14px', color: '#526277', fontSize: '12px', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                            {formattedDate}
                          </td>

                          <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                              {isPublished ? (
                                <>
                                  {canPublish && (
                                    <button
                                      type="button"
                                      disabled={isPinning}
                                      onClick={() => handleTogglePin(article)}
                                      title={isPinned ? 'Bỏ ghim tiêu điểm Trang chủ' : 'Ghim làm tiêu điểm Trang chủ'}
                                      aria-label={isPinned ? `Bỏ ghim tiêu điểm ${article.title}` : `Ghim tiêu điểm ${article.title}`}
                                      aria-pressed={isPinned}
                                      style={{
                                        background: isPinned ? '#EAF2FB' : '#FFFFFF',
                                        border: isPinned ? '1px solid #154E8A' : '1px solid #94A3B8',
                                        color: isPinned ? '#0F3D6E' : '#475569',
                                        borderRadius: '6px',
                                        minHeight: '32px',
                                        padding: '0 9px',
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
                                  )}
                                  <a
                                    href={`/bai-viet?id=${article.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Mở bài viết trên Cổng thông tin"
                                    className="admin-btn admin-btn--secondary admin-btn--sm"
                                  >
                                    <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                                    <span>Xem bài</span>
                                  </a>
                                </>
                              ) : isEditableStage && canEditRow ? (
                                <button
                                  type="button"
                                  onClick={() => handleEditArticle(article)}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                >
                                  <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                                  <span>Sửa trong Studio</span>
                                </button>
                              ) : artStatus === 'approved' && canPublish ? (
                                <button
                                  type="button"
                                  onClick={() => handlePublishLive(article)}
                                  className="admin-btn admin-btn--primary admin-btn--sm"
                                >
                                  <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                                  <span>Xuất bản</span>
                                </button>
                              ) : artStatus === 'pending_review' && canReview ? (
                                <button
                                  type="button"
                                  onClick={() => setReviewModalArticle(article)}
                                  className="admin-btn admin-btn--primary admin-btn--sm"
                                >
                                  <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                                  <span>Thẩm định</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setReviewModalArticle(article)}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                >
                                  <i className="fa-solid fa-eye" aria-hidden="true" />
                                  <span>Xem chi tiết</span>
                                </button>
                              )}

                              <RowActionMenu
                                label={`Tác vụ bài viết ${article.title}`}
                                items={[
                                  canSubmitRow && {
                                    label: isSubmitting ? 'Đang gửi duyệt...' : 'Gửi chờ thẩm định',
                                    icon: 'fa-solid fa-paper-plane',
                                    iconColor: '#154E8A',
                                    disabled: isSubmitting,
                                    onClick: () => handleSubmitForReview(article)
                                  },
                                  !isPublished && canEditRow && !isEditableStage && {
                                    label: 'Sửa trong Studio',
                                    icon: 'fa-solid fa-pen-to-square',
                                    iconColor: '#154E8A',
                                    onClick: () => handleEditArticle(article)
                                  },
                                  !isPublished && (isEditableStage || artStatus === 'approved') && {
                                    label: canReview ? 'Mở cửa sổ thẩm định' : 'Xem bản xem trước',
                                    icon: 'fa-solid fa-magnifying-glass',
                                    onClick: () => setReviewModalArticle(article)
                                  },
                                  isPublished && {
                                    label: 'Chia sẻ nhanh Zalo',
                                    icon: 'fa-solid fa-share-nodes',
                                    iconColor: '#154E8A',
                                    href: `https://zalo.me/share?url=${encodeURIComponent(window.location.origin + '/bai-viet?id=' + article.id)}&title=${encodeURIComponent(article.title || '')}`,
                                    external: true
                                  },
                                  canDeleteRow && { divider: true },
                                  canDeleteRow && {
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

        {/* Modal Thẩm định & Phê duyệt bài viết */}
        {reviewModalArticle && (
          <ModalThamDinhBaiViet
            isOpen={Boolean(reviewModalArticle)}
            onClose={() => setReviewModalArticle(null)}
            article={reviewModalArticle}
            queueArticles={pendingQueueArticles}
            onSelectArticle={(nextArt) => setReviewModalArticle(nextArt)}
            onEditArticle={handleEditArticle}
            canReview={canReview}
            canPublish={canPublish}
            onApprove={handleApprove}
            onRequestRevision={handleRequestRevision}
            onPublishLive={handlePublishLive}
          />
        )}

        {/* Modal Xuất bản lựa chọn đa kênh */}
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
