import React, { useState, useEffect, useCallback, useMemo, useId } from 'react';
import { notify, confirmAction } from '../../utils/dialog';
import { formatViDate } from '../../utils/formatDate';
import AdminModal from './common/AdminModal';
import AdminStatusBadge from './common/AdminStatusBadge';
import { AdminLoadingState, AdminErrorState, AdminEmptyState } from './common/AdminDataState';

const ACCEPTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const USAGE_TYPE_LABELS = {
  article: 'Bài viết',
  banner: 'Banner',
  member: 'Cán bộ',
  setting: 'Cấu hình'
};

function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  if (num < 1024) return `${num} B`;
  const kb = num / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function getAssetFileName(asset) {
  if (asset?.FileName) return asset.FileName;
  const key = asset?.ObjectKey || asset?.ThumbKey || '';
  if (!key) return 'tep-hinh-anh';
  const parts = String(key).split('/');
  return parts[parts.length - 1] || key;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string' && result) {
        resolve(result);
      } else {
        reject(new Error('Không thể đọc dữ liệu tệp hình ảnh.'));
      }
    };
    reader.onerror = () => reject(new Error(`Không thể đọc tệp "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const tempInput = document.createElement('textarea');
  tempInput.value = text;
  tempInput.setAttribute('readonly', '');
  tempInput.style.position = 'fixed';
  tempInput.style.opacity = '0';
  document.body.appendChild(tempInput);
  tempInput.select();
  document.execCommand('copy');
  document.body.removeChild(tempInput);
}

export default function QuanLyThuVienMedia() {
  const uploadInputId = useId();
  const searchInputId = useId();
  const mimeSelectId = useId();

  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [uploadProgress, setUploadProgress] = useState({ active: false, current: 0, total: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState('');
  const [usageFilter, setUsageFilter] = useState('all'); // 'all' | 'used' | 'unused'
  const [mimeFilter, setMimeFilter] = useState('all');
  const [brokenImages, setBrokenImages] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [detailAsset, setDetailAsset] = useState(null);

  const loadAssets = useCallback(async (queryText = '') => {
    setLoading(true);
    setFetchError('');
    try {
      const params = new URLSearchParams({ limit: '160' });
      const trimmed = String(queryText || '').trim();
      if (trimmed) params.set('q', trimmed);
      const response = await fetch(`/api/media-assets?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setAssets(res.data);
        setBrokenImages({});
      } else {
        setAssets([]);
        setFetchError(res.error || res.message || 'Không thể tải danh sách hình ảnh từ máy chủ.');
      }
    } catch (err) {
      setFetchError('Không thể kết nối máy chủ để tải thư viện media: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAssets('');
    }, 0);
    return () => clearTimeout(t);
  }, [loadAssets]);

  const counts = useMemo(() => {
    let used = 0;
    let unused = 0;
    for (const a of assets) {
      if (Number(a.usageCount) > 0) used += 1;
      else unused += 1;
    }
    return { total: assets.length, used, unused };
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const usageCount = Number(asset.usageCount) || 0;
      if (usageFilter === 'used' && usageCount === 0) return false;
      if (usageFilter === 'unused' && usageCount > 0) return false;

      if (mimeFilter !== 'all') {
        const mime = String(asset.MimeType || '').toLowerCase();
        if (mime !== mimeFilter) return false;
      }

      if (!q) return true;
      const fileName = getAssetFileName(asset).toLowerCase();
      const objectKey = String(asset.ObjectKey || '').toLowerCase();
      const altText = String(asset.AltText || '').toLowerCase();
      const aiCaption = String(asset.AiCaption || '').toLowerCase();
      return (
        fileName.includes(q) ||
        objectKey.includes(q) ||
        altText.includes(q) ||
        aiCaption.includes(q)
      );
    });
  }, [assets, search, usageFilter, mimeFilter]);

  const uploadFilesList = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;

    const validFiles = [];
    const rejected = [];
    for (const file of files) {
      const mime = String(file.type || '').toLowerCase();
      if (!ACCEPTED_MIME_TYPES.has(mime)) {
        rejected.push(`${file.name} (định dạng không hỗ trợ)`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        rejected.push(`${file.name} (vượt quá 10 MB)`);
        continue;
      }
      validFiles.push(file);
    }

    if (rejected.length > 0) {
      notify(`Bỏ qua ${rejected.length} tệp không hợp lệ: ${rejected.slice(0, 3).join(', ')}`, 'warning', 5000);
    }
    if (validFiles.length === 0) return;

    setUploadProgress({ active: true, current: 0, total: validFiles.length });
    let successCount = 0;
    let lastError = '';

    for (let i = 0; i < validFiles.length; i += 1) {
      const file = validFiles[i];
      setUploadProgress({ active: true, current: i + 1, total: validFiles.length });
      try {
        const base64 = await readFileAsDataUrl(file);
        const response = await fetch('/api/upload/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: base64, filename: file.name })
        });
        const res = await response.json().catch(() => ({}));
        if (response.ok && res.success && res.url) {
          successCount += 1;
        } else {
          lastError = res.message || res.error || `Không thể tải lên ${file.name}.`;
        }
      } catch (err) {
        lastError = err.message || `Lỗi tải lên ${file.name}.`;
      }
    }

    setUploadProgress({ active: false, current: 0, total: 0 });
    if (successCount > 0) {
      notify(
        successCount === validFiles.length
          ? `Đã tải lên thành công ${successCount} hình ảnh vào thư viện.`
          : `Đã tải lên ${successCount}/${validFiles.length} hình ảnh. ${lastError}`
      );
      await loadAssets('');
    } else if (lastError) {
      notify(lastError);
    }
  };

  const handleUploadInput = (e) => {
    const files = e.target.files;
    e.target.value = '';
    if (files && files.length > 0) {
      uploadFilesList(files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploadProgress.active) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      uploadFilesList(files);
    }
  };

  const handleCopyLink = async (asset) => {
    const url = asset.ObjectKey || asset.ThumbKey || '';
    if (!url) {
      notify('Không tìm thấy đường dẫn của tệp hình ảnh này.');
      return;
    }
    try {
      await copyTextToClipboard(url);
      setCopiedId(asset.AssetId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === asset.AssetId ? null : prev));
      }, 2000);
    } catch {
      notify('Không thể sao chép tự động. Đường dẫn: ' + url);
    }
  };

  const handleDeleteAsset = async (asset) => {
    const fileName = getAssetFileName(asset);
    const usageCount = Number(asset.usageCount) || 0;
    if (usageCount > 0) {
      setDetailAsset(asset);
      notify(`Hình ảnh "${fileName}" đang được sử dụng tại ${usageCount} vị trí nên chưa thể xóa.`, 'warning', 4500);
      return;
    }

    if (!await confirmAction(`Bạn có chắc muốn xóa hình ảnh "${fileName}" khỏi thư viện?`)) {
      return;
    }

    setDeletingId(asset.AssetId);
    try {
      const response = await fetch(`/api/media-assets/${asset.AssetId}`, {
        method: 'DELETE'
      });
      const res = await response.json().catch(() => ({}));

      if (response.status === 409 || res.inUse) {
        const reason =
          res.message ||
          res.error ||
          'Hình ảnh này đang được sử dụng trên cổng thông tin nên không thể xóa.';
        notify(reason, 'warning', 5500);
        return;
      }

      if (response.ok && res.success) {
        setAssets((prev) => prev.filter((item) => item.AssetId !== asset.AssetId));
        if (detailAsset?.AssetId === asset.AssetId) {
          setDetailAsset(null);
        }
        notify('Đã xóa hình ảnh khỏi thư viện media.');
      } else {
        notify(res.message || res.error || 'Không thể xóa hình ảnh này.');
      }
    } catch (err) {
      notify('Lỗi kết nối khi xóa hình ảnh: ' + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleImageError = (asset, currentSrc) => {
    const fallbackKey = asset.ObjectKey;
    const state = brokenImages[asset.AssetId];
    if (!state && fallbackKey && currentSrc !== fallbackKey) {
      setBrokenImages((prev) => ({ ...prev, [asset.AssetId]: 'fallback' }));
    } else {
      setBrokenImages((prev) => ({ ...prev, [asset.AssetId]: 'broken' }));
    }
  };

  const hasActiveFilter = Boolean(search.trim() || usageFilter !== 'all' || mimeFilter !== 'all');

  const usagePills = [
    { id: 'all', label: 'Tất cả', count: counts.total },
    { id: 'used', label: 'Đang dùng', count: counts.used },
    { id: 'unused', label: 'Chưa sử dụng (có thể dọn)', count: counts.unused }
  ];

  return (
    <div
      className="admin-panel"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ position: 'relative' }}
    >
      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid #DCE6F2',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <h2 className="admin-panel-title">Thư viện hình ảnh &amp; tệp đa phương tiện</h2>
          <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
            Quản lý ảnh đã tải lên máy chủ, kiểm tra vị trí đang sử dụng trước khi dọn dẹp và sao chép nhanh đường dẫn.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => loadAssets('')}
            disabled={loading}
            className="admin-btn admin-btn--secondary"
          >
            <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>

          <input
            id={uploadInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={handleUploadInput}
            disabled={uploadProgress.active}
            className="sr-only"
          />
          <label
            htmlFor={uploadInputId}
            className={`admin-btn admin-btn--primary${uploadProgress.active ? ' is-disabled' : ''}`}
            style={{ margin: 0 }}
          >
            <i
              className={uploadProgress.active ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up'}
              aria-hidden="true"
            />
            <span>
              {uploadProgress.active
                ? `Đang tải ${uploadProgress.current}/${uploadProgress.total}...`
                : 'Tải ảnh lên'}
            </span>
          </label>
        </div>
      </div>

      {/* Drag & Drop multi-file upload banner */}
      <div
        style={{
          margin: '14px 20px 0',
          padding: '12px 16px',
          borderRadius: '8px',
          border: isDragging ? '2px dashed #154E8A' : '1px dashed #94A3B8',
          background: isDragging ? '#EAF2FB' : '#F4F7FB',
          color: isDragging ? '#0F3D6E' : '#475569',
          fontSize: '12.5px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <i className="fa-solid fa-arrow-up-from-bracket" style={{ color: '#154E8A' }} aria-hidden="true" />
          <span>
            {isDragging
              ? 'Thả tệp ảnh tại đây để tải lên thư viện...'
              : 'Kéo thả một hoặc nhiều tệp ảnh (JPG, PNG, WebP, GIF, tối đa 10 MB/tệp) vào khu vực này để tải lên nhanh.'}
          </span>
        </div>
        <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
          Đang dùng: <strong style={{ color: '#154E8A' }}>{counts.used}</strong> · Chưa dùng: <strong style={{ color: '#334155' }}>{counts.unused}</strong>
        </span>
      </div>

      {/* Filter pills + Search + MIME Filter */}
      <div
        style={{
          padding: '14px 20px',
          borderBottom: '1px solid #DCE6F2',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div role="tablist" aria-label="Lọc hình ảnh theo trạng thái sử dụng" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {usagePills.map((pill) => {
              const isActive = usageFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setUsageFilter(pill.id)}
                  className={`admin-btn admin-btn--sm ${isActive ? 'admin-btn--primary' : 'admin-btn--secondary'}`}
                  style={{
                    borderColor: isActive ? '#154E8A' : '#94A3B8',
                    background: isActive ? '#154E8A' : '#FFFFFF',
                    color: isActive ? '#FFFFFF' : '#1E293B'
                  }}
                >
                  <span>{pill.label}</span>
                  <span
                    style={{
                      background: isActive ? 'rgba(255,255,255,0.22)' : '#F4F7FB',
                      color: isActive ? '#FFFFFF' : '#154E8A',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span style={{ fontSize: '12.5px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
            Hiển thị <strong style={{ fontWeight: 600, color: '#1E293B' }}>{filteredAssets.length}</strong> / {assets.length} tệp
          </span>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
            <label htmlFor={searchInputId} className="sr-only">
              Tìm tệp hình ảnh theo tên, chú thích hoặc đường dẫn
            </label>
            <input
              id={searchInputId}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên tệp, chú thích hoặc đường dẫn..."
              className="admin-input"
              style={{ paddingLeft: '34px' }}
            />
            <i
              className="fa-solid fa-magnifying-glass"
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '11px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#475569',
                fontSize: '12px'
              }}
            />
          </div>

          <div style={{ minWidth: '180px' }}>
            <label htmlFor={mimeSelectId} className="sr-only">
              Lọc theo định dạng tệp
            </label>
            <select
              id={mimeSelectId}
              value={mimeFilter}
              onChange={(e) => setMimeFilter(e.target.value)}
              className="admin-select"
            >
              <option value="all">Tất cả định dạng</option>
              <option value="image/jpeg">JPEG / JPG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
              <option value="image/gif">GIF</option>
            </select>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setUsageFilter('all');
                setMimeFilter('all');
              }}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Content body */}
      <div style={{ padding: '20px' }}>
        {loading ? (
          <AdminLoadingState message="Đang tải danh sách hình ảnh từ máy chủ..." rows={4} />
        ) : fetchError ? (
          <AdminErrorState
            title="Không thể tải thư viện media"
            message={fetchError}
            onRetry={() => loadAssets('')}
          />
        ) : filteredAssets.length === 0 ? (
          <AdminEmptyState
            title={hasActiveFilter ? 'Không tìm thấy hình ảnh phù hợp' : 'Thư viện hình ảnh chưa có tệp nào'}
            description={
              hasActiveFilter
                ? 'Hãy thử từ khóa khác hoặc đặt lại bộ lọc để xem toàn bộ thư viện.'
                : 'Nhấn "Tải ảnh lên" hoặc kéo thả tệp ảnh vào khung trên để bắt đầu lưu trữ.'
            }
            actionLabel={hasActiveFilter ? 'Đặt lại bộ lọc' : undefined}
            onAction={
              hasActiveFilter
                ? () => {
                  setSearch('');
                  setUsageFilter('all');
                  setMimeFilter('all');
                }
                : undefined
            }
            icon="fa-regular fa-images"
          />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))',
              gap: '16px'
            }}
          >
            {filteredAssets.map((asset) => {
              const fileName = getAssetFileName(asset);
              const imgState = brokenImages[asset.AssetId];
              const previewSrc =
                imgState === 'fallback'
                  ? asset.ObjectKey
                  : (asset.ThumbKey || asset.ObjectKey || '');
              const isBroken = imgState === 'broken' || !previewSrc;
              const createdLabel = formatViDate(asset.CreatedAt) || '-';
              const captionText = asset.AltText || asset.AiCaption || '';
              const isDeleting = deletingId === asset.AssetId;
              const usageCount = Number(asset.usageCount) || 0;
              const isCopied = copiedId === asset.AssetId;

              return (
                <article
                  key={asset.AssetId || asset.ObjectKey}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #DCE6F2',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0
                  }}
                >
                  {/* 16:10 Image Preview (click opens Detail modal) */}
                  <button
                    type="button"
                    onClick={() => setDetailAsset(asset)}
                    aria-label={`Xem chi tiết ảnh ${fileName}`}
                    style={{
                      padding: 0,
                      border: 'none',
                      borderBottom: '1px solid #DCE6F2',
                      aspectRatio: '16 / 10',
                      width: '100%',
                      background: '#F4F7FB',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      position: 'relative'
                    }}
                  >
                    {isBroken ? (
                      <div style={{ textAlign: 'center', color: '#475569', padding: '12px' }}>
                        <i className="fa-regular fa-image" style={{ fontSize: '24px', display: 'block', marginBottom: '4px', color: '#475569' }} aria-hidden="true" />
                        <span style={{ fontSize: '12px' }}>Không có ảnh xem trước</span>
                      </div>
                    ) : (
                      <img
                        src={previewSrc}
                        alt={captionText || fileName}
                        width="320"
                        height="200"
                        loading="lazy"
                        onError={() => handleImageError(asset, previewSrc)}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block'
                        }}
                      />
                    )}
                  </button>

                  {/* Metadata & Actions */}
                  <div
                    style={{
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      flex: 1,
                      minWidth: 0
                    }}
                  >
                    {/* Usage badge */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                      {usageCount > 0 ? (
                        <AdminStatusBadge tone="info" icon="fa-solid fa-link">
                          {`Đang dùng · ${usageCount} nơi`}
                        </AdminStatusBadge>
                      ) : (
                        <AdminStatusBadge tone="neutral">
                          Chưa sử dụng
                        </AdminStatusBadge>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailAsset(asset)}
                        className="admin-btn admin-btn--ghost admin-btn--sm"
                        style={{ padding: '0 6px', minHeight: '28px', fontSize: '12px', color: '#154E8A' }}
                      >
                        Chi tiết
                      </button>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        title={fileName}
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#1E293B',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {fileName}
                      </div>

                      {captionText && (
                        <div
                          title={captionText}
                          style={{
                            fontSize: '12px',
                            color: '#475569',
                            marginTop: '2px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          {captionText}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          marginTop: '6px',
                          fontSize: '12px',
                          color: '#526277',
                          fontFamily: 'var(--font-mono)',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        <span>{formatFileSize(asset.SizeBytes)}</span>
                        <span>{createdLabel}</span>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        marginTop: 'auto',
                        paddingTop: '8px',
                        borderTop: '1px solid #DCE6F2'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopyLink(asset)}
                        className="admin-btn admin-btn--secondary admin-btn--sm"
                        style={{
                          flex: 1,
                          borderColor: isCopied ? '#BBF7D0' : '#94A3B8',
                          background: isCopied ? '#F0FDF4' : '#FFFFFF',
                          color: isCopied ? '#15803D' : '#154E8A'
                        }}
                      >
                        <i className={isCopied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
                        <span>{isCopied ? 'Đã chép!' : 'Sao chép link'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset)}
                        disabled={isDeleting || usageCount > 0}
                        aria-label={`Xóa ${fileName}`}
                        title={
                          usageCount > 0
                            ? `Ảnh đang được sử dụng ở ${usageCount} nơi. Nhấn "Chi tiết" để xem vị trí sử dụng.`
                            : `Xóa ${fileName}`
                        }
                        className="admin-btn admin-btn--danger admin-btn--sm"
                      >
                        <i
                          className={isDeleting ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-trash-can'}
                          aria-hidden="true"
                        />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Asset Detail Preview Modal */}
      <AdminModal
        isOpen={Boolean(detailAsset)}
        onClose={() => setDetailAsset(null)}
        title={detailAsset ? getAssetFileName(detailAsset) : 'Chi tiết hình ảnh'}
        subtitle="Thông tin tệp và danh sách bài viết, banner, cán bộ hoặc cấu hình đang sử dụng."
        width={680}
        footer={
          detailAsset && (
            <>
              <button
                type="button"
                onClick={() => handleCopyLink(detailAsset)}
                className="admin-btn admin-btn--secondary"
                style={
                  copiedId === detailAsset.AssetId
                    ? { background: '#F0FDF4', borderColor: '#BBF7D0', color: '#15803D' }
                    : undefined
                }
              >
                <i className={copiedId === detailAsset.AssetId ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
                <span>{copiedId === detailAsset.AssetId ? 'Đã chép!' : 'Sao chép đường dẫn'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAsset(detailAsset)}
                disabled={deletingId === detailAsset.AssetId || Number(detailAsset.usageCount) > 0}
                className="admin-btn admin-btn--danger"
              >
                <i className="fa-regular fa-trash-can" aria-hidden="true" />
                <span>Xóa ảnh</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailAsset(null)}
                className="admin-btn admin-btn--primary"
              >
                Đóng
              </button>
            </>
          )
        }
      >
        {detailAsset && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                width: '100%',
                maxHeight: '300px',
                borderRadius: '8px',
                border: '1px solid #DCE6F2',
                background: '#F4F7FB',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {brokenImages[detailAsset.AssetId] === 'broken' || !(detailAsset.ObjectKey || detailAsset.ThumbKey) ? (
                <div style={{ padding: '36px 20px', textAlign: 'center', color: '#475569' }}>
                  <i className="fa-regular fa-image" style={{ fontSize: '28px', display: 'block', marginBottom: '6px' }} aria-hidden="true" />
                  <span style={{ fontSize: '13px' }}>Không thể hiển thị ảnh xem trước</span>
                </div>
              ) : (
                <img
                  src={detailAsset.ObjectKey || detailAsset.ThumbKey}
                  alt={detailAsset.AltText || detailAsset.AiCaption || getAssetFileName(detailAsset)}
                  width="640"
                  height="300"
                  style={{ maxWidth: '100%', maxHeight: '300px', width: 'auto', height: 'auto', objectFit: 'contain', display: 'block' }}
                  onError={() => handleImageError(detailAsset, detailAsset.ObjectKey || detailAsset.ThumbKey)}
                />
              )}
            </div>

            {/* Metadata grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: '10px',
                padding: '12px 14px',
                background: '#F4F7FB',
                border: '1px solid #DCE6F2',
                borderRadius: '8px',
                fontSize: '13px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Đường dẫn (URL)</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#1E293B', wordBreak: 'break-all', marginTop: '2px' }}>
                  {detailAsset.ObjectKey || detailAsset.ThumbKey || '-'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Định dạng &amp; dung lượng</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', color: '#1E293B', marginTop: '2px' }}>
                  {detailAsset.MimeType || 'image/*'} · {formatFileSize(detailAsset.SizeBytes)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Ngày tải lên</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', color: '#1E293B', marginTop: '2px' }}>
                  {formatViDate(detailAsset.CreatedAt) || '-'}
                </div>
              </div>
            </div>

            {(detailAsset.AltText || detailAsset.AiCaption) && (
              <div style={{ fontSize: '13px', color: '#475569' }}>
                <strong style={{ color: '#1E293B' }}>Chú thích: </strong>
                {detailAsset.AltText || detailAsset.AiCaption}
              </div>
            )}

            {/* Usage references list */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
                  Vị trí đang sử dụng ({Number(detailAsset.usageCount) || 0} nơi)
                </h3>
                <AdminStatusBadge tone={Number(detailAsset.usageCount) > 0 ? 'info' : 'neutral'}>
                  {Number(detailAsset.usageCount) > 0 ? 'Đang được bảo vệ' : 'Có thể xóa an toàn'}
                </AdminStatusBadge>
              </div>

              {Array.isArray(detailAsset.usedIn) && detailAsset.usedIn.length > 0 ? (
                <ul
                  style={{
                    listStyle: 'none',
                    margin: 0,
                    padding: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  {detailAsset.usedIn.map((ref, idx) => (
                    <li
                      key={`${ref.type}-${ref.id}-${idx}`}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '6px',
                        border: '1px solid #DCE6F2',
                        background: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        fontSize: '13px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <AdminStatusBadge tone="info">
                          {USAGE_TYPE_LABELS[ref.type] || ref.type}
                        </AdminStatusBadge>
                        <span style={{ color: '#1E293B', fontWeight: 500, wordBreak: 'break-word' }}>
                          {ref.title}
                        </span>
                      </div>
                      {ref.id !== undefined && ref.id !== null && (
                        <span style={{ fontSize: '12px', color: '#526277', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
                          #{ref.id}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '6px',
                    border: '1px solid #DCE6F2',
                    background: '#F4F7FB',
                    color: '#475569',
                    fontSize: '13px'
                  }}
                >
                  Ảnh hiện chưa được gắn ở bài viết, banner, hồ sơ cán bộ hay cấu hình hệ thống nào. Bạn có thể dọn dẹp an toàn.
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
