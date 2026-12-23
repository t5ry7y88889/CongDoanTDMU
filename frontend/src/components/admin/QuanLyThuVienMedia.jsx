import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { notify, confirmAction } from '../../utils/dialog';
import { formatViDate } from '../../utils/formatDate';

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

export default function QuanLyThuVienMedia() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState('');
  const [brokenImages, setBrokenImages] = useState({});

  const loadAssets = useCallback(async (queryText = '') => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '120' });
      const trimmed = String(queryText || '').trim();
      if (trimmed) params.set('q', trimmed);
      const res = await fetch(`/api/media-assets?${params.toString()}`).then((r) => r.json());
      if (res.success && Array.isArray(res.data)) {
        setAssets(res.data);
        setBrokenImages({});
      } else {
        setAssets([]);
        if (res.error || res.message) {
          notify(res.error || res.message);
        }
      }
    } catch (err) {
      notify('Lỗi kết nối khi tải thư viện media: ' + err.message);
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

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter((asset) => {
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
  }, [assets, search]);

  const handleUploadFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const base64 = ev.target?.result;
          const res = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: base64, filename: file.name })
          }).then((r) => r.json());

          if (res.success && res.url) {
            notify('Đã tải ảnh lên thư viện thành công.');
            await loadAssets('');
          } else {
            notify(res.message || res.error || 'Không thể tải ảnh lên máy chủ.');
          }
        } catch (err) {
          notify('Lỗi kết nối tải ảnh lên: ' + err.message);
        } finally {
          setUploading(false);
        }
      };
      reader.onerror = () => {
        notify('Không thể đọc tệp hình ảnh đã chọn.');
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi xử lý tệp ảnh: ' + err.message);
      setUploading(false);
    }
  };

  const handleCopyLink = async (asset) => {
    const url = asset.ObjectKey || asset.ThumbKey || '';
    if (!url) {
      notify('Không tìm thấy đường dẫn của tệp hình ảnh này.');
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      } else {
        const tempInput = document.createElement('textarea');
        tempInput.value = url;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      notify('Đã sao chép đường dẫn ảnh');
    } catch {
      notify('Không thể sao chép tự động. Đường dẫn: ' + url);
    }
  };

  const handleDeleteAsset = async (asset) => {
    const fileName = getAssetFileName(asset);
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
          'Hình ảnh này đang được sử dụng trên cổng thông tin (bài viết, banner hoặc cấu hình hệ thống) nên không thể xóa.';
        notify(reason, 'warning', 5500);
        return;
      }

      if (response.ok && res.success) {
        setAssets((prev) => prev.filter((item) => item.AssetId !== asset.AssetId));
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

  return (
    <div className="admin-panel">
      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid #E2E7EE',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <h2 className="admin-panel-title">Thư viện hình ảnh &amp; tệp đa phương tiện</h2>
          <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
            Quản lý ảnh đã tải lên máy chủ, sao chép đường dẫn nhanh để chèn vào tin bài, banner hoặc cấu hình cổng.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => loadAssets(search)}
            disabled={loading}
            className="action-btn studio-btn-secondary"
            style={{ fontSize: '13px', fontWeight: 600 }}
          >
            <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>

          <label
            className="action-btn studio-btn-primary"
            style={{
              cursor: uploading ? 'wait' : 'pointer',
              fontSize: '13px',
              fontWeight: 600,
              opacity: uploading ? 0.85 : 1,
              margin: 0
            }}
          >
            <i
              className={uploading ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up'}
              aria-hidden="true"
            />
            <span>{uploading ? 'Đang tải ảnh lên...' : 'Tải ảnh lên'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleUploadFile}
              disabled={uploading}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {/* Filter bar */}
      <div
        style={{
          padding: '12px 20px',
          background: '#F8FAFC',
          borderBottom: '1px solid #E2E7EE',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ position: 'relative', width: '340px', maxWidth: '100%' }}>
          <input
            type="text"
            aria-label="Tìm tệp hình ảnh theo tên, chú thích hoặc đường dẫn"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên tệp, chú thích hoặc đường dẫn..."
            style={{
              width: '100%',
              padding: '8px 12px 8px 34px',
              border: '1px solid #CBD3DE',
              borderRadius: '6px',
              fontSize: '13px',
              color: '#182230',
              background: '#FFFFFF',
              boxSizing: 'border-box'
            }}
          />
          <i
            className="fa-solid fa-magnifying-glass"
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: '11px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#52627A',
              fontSize: '12px'
            }}
          />
        </div>

        <span style={{ fontSize: '12.5px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
          Hiển thị <strong style={{ fontWeight: 600, color: '#182230' }}>{filteredAssets.length}</strong> / {assets.length} tệp
        </span>
      </div>

      {/* Content body */}
      <div style={{ padding: '20px' }}>
        {loading ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: '#52627A', fontSize: '13px' }}>
            <i
              className="fa-solid fa-spinner fa-spin"
              style={{ fontSize: '22px', color: '#0B4F9C', marginBottom: '10px', display: 'block' }}
              aria-hidden="true"
            />
            <div>Đang tải danh sách hình ảnh từ máy chủ...</div>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div
            style={{
              padding: '48px 20px',
              textAlign: 'center',
              color: '#52627A',
              background: '#F8FAFC',
              border: '1px dashed #CBD3DE',
              borderRadius: '8px'
            }}
          >
            <i
              className="fa-regular fa-images"
              style={{ fontSize: '30px', color: '#94A3B8', marginBottom: '10px', display: 'block' }}
              aria-hidden="true"
            />
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#182230', marginBottom: '6px' }}>
              {search.trim() ? 'Không tìm thấy hình ảnh phù hợp' : 'Thư viện hình ảnh chưa có tệp nào'}
            </div>
            <div style={{ fontSize: '12.5px', color: '#52627A', marginBottom: '14px' }}>
              {search.trim()
                ? 'Hãy thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ thư viện.'
                : 'Nhấn "Tải ảnh lên" để lưu trữ hình ảnh và lấy đường dẫn dùng trên cổng thông tin.'}
            </div>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="action-btn studio-btn-secondary"
                style={{ fontSize: '12.5px', fontWeight: 600 }}
              >
                Xóa bộ lọc tìm kiếm
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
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

              return (
                <article
                  key={asset.AssetId || asset.ObjectKey}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E2E7EE',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0
                  }}
                >
                  {/* 16:10 Image Preview */}
                  <div
                    style={{
                      aspectRatio: '16 / 10',
                      width: '100%',
                      background: '#F8FAFC',
                      borderBottom: '1px solid #E2E7EE',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {isBroken ? (
                      <div style={{ textAlign: 'center', color: '#64748B', padding: '12px' }}>
                        <i className="fa-regular fa-image" style={{ fontSize: '24px', display: 'block', marginBottom: '4px' }} aria-hidden="true" />
                        <span style={{ fontSize: '12px' }}>Không có ảnh xem trước</span>
                      </div>
                    ) : (
                      <img
                        src={previewSrc}
                        alt={captionText || fileName}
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
                  </div>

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
                    <div style={{ minWidth: 0 }}>
                      <div
                        title={fileName}
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#182230',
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
                          color: '#52627A',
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
                        borderTop: '1px solid #F1F5F9'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopyLink(asset)}
                        style={{
                          flex: 1,
                          background: '#F8FAFC',
                          border: '1px solid #CBD3DE',
                          color: '#0B4F9C',
                          padding: '6px 8px',
                          borderRadius: '5px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <i className="fa-regular fa-copy" aria-hidden="true" />
                        <span>Sao chép link</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset)}
                        disabled={isDeleting}
                        aria-label={`Xóa ${fileName}`}
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #FECACA',
                          color: '#B91C1C',
                          padding: '6px 10px',
                          borderRadius: '5px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: isDeleting ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                          whiteSpace: 'nowrap'
                        }}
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
    </div>
  );
}
