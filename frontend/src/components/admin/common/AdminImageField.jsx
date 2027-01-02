import { useId, useState } from 'react';

const DEFAULT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml'
];

export default function AdminImageField({
  id,
  label = 'Hình ảnh',
  value = '',
  onChange,
  onUpload,
  uploadEndpoint = '/api/upload/image',
  accept = 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml',
  allowedMimeTypes = DEFAULT_MIME_TYPES,
  maxSizeMB = 5,
  previewWidth = 160,
  previewHeight = 100,
  previewAlt = 'Ảnh xem trước',
  helpText,
  onPickFromLibrary,
  libraryButtonLabel = 'Chọn từ kho ảnh',
  uploadButtonLabel = 'Tải ảnh từ máy',
  allowUrlInput = true,
  urlPlaceholder = 'Hoặc dán đường dẫn ảnh (https://... hoặc /uploads/...)',
  disabled = false,
  required = false
}) {
  const generatedId = useId();
  const baseId = id || generatedId;
  const fileInputId = `${baseId}-file`;
  const urlInputId = `${baseId}-url`;
  const errorId = `${baseId}-error`;
  const helpId = `${baseId}-help`;

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [brokenUrl, setBrokenUrl] = useState('');

  const trimmedValue = String(value || '').trim();
  const isBroken = Boolean(trimmedValue) && brokenUrl === trimmedValue;

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');

    const mime = String(file.type || '').toLowerCase();
    if (!mime || !allowedMimeTypes.includes(mime)) {
      setError('Định dạng ảnh không hợp lệ. Vui lòng chọn tệp JPG, PNG, WebP, GIF hoặc SVG.');
      return;
    }

    const maxBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`Dung lượng tệp vượt quá giới hạn ${maxSizeMB} MB.`);
      return;
    }

    setUploading(true);
    const reader = new FileReader();

    reader.onload = async (loadEvent) => {
      const dataUrl = loadEvent.target?.result;
      if (typeof dataUrl !== 'string' || !dataUrl) {
        setError('Không thể đọc dữ liệu tệp ảnh.');
        setUploading(false);
        return;
      }

      try {
        if (typeof onUpload === 'function') {
          const uploadedUrl = await onUpload(file, dataUrl);
          if (typeof uploadedUrl === 'string' && uploadedUrl.trim()) {
            setBrokenUrl('');
            onChange?.(uploadedUrl.trim());
          }
        } else if (uploadEndpoint) {
          const response = await fetch(uploadEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: dataUrl, filename: file.name })
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload.success || !payload.url) {
            throw new Error(payload.message || payload.error || 'Không thể tải ảnh lên máy chủ.');
          }
          setBrokenUrl('');
          onChange?.(payload.url);
        } else {
          setBrokenUrl('');
          onChange?.(dataUrl);
        }
      } catch (uploadError) {
        setError(uploadError?.message || 'Lỗi kết nối khi tải ảnh lên.');
      } finally {
        setUploading(false);
      }
    };

    reader.onerror = () => {
      setError('Không thể đọc tệp ảnh đã chọn.');
      setUploading(false);
    };

    reader.readAsDataURL(file);
  };

  const handleUrlChange = (event) => {
    setError('');
    setBrokenUrl('');
    onChange?.(event.target.value);
  };

  const handleClear = () => {
    setError('');
    setBrokenUrl('');
    onChange?.('');
  };

  const describedBy = [helpText ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className="admin-image-field">
      <label htmlFor={allowUrlInput ? urlInputId : fileInputId} className="admin-label">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>

      <div className="admin-image-field__layout">
        <div
          className="admin-image-field__preview"
          style={{ width: `${previewWidth}px`, height: `${previewHeight}px` }}
        >
          {trimmedValue && !isBroken ? (
            <img
              src={trimmedValue}
              alt={previewAlt}
              width={previewWidth}
              height={previewHeight}
              className="admin-image-field__img"
              style={{ width: `${previewWidth}px`, height: `${previewHeight}px` }}
              onError={() => setBrokenUrl(trimmedValue)}
            />
          ) : (
            <div className="admin-image-field__placeholder">
              <i
                className={isBroken ? 'fa-solid fa-circle-exclamation' : 'fa-regular fa-image'}
                aria-hidden="true"
              />
              <span>{isBroken ? 'Không tải được ảnh' : 'Chưa có ảnh'}</span>
            </div>
          )}
        </div>

        <div className="admin-image-field__controls">
          <div className="admin-image-field__actions">
            <input
              id={fileInputId}
              type="file"
              accept={accept}
              disabled={disabled || uploading}
              onChange={handleFileChange}
              aria-describedby={describedBy}
              className="sr-only admin-image-field__file-input"
            />
            <label
              htmlFor={fileInputId}
              className={`admin-btn admin-btn--secondary admin-image-field__upload-label${disabled || uploading ? ' is-disabled' : ''}`}
            >
              <i
                className={uploading ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-upload'}
                aria-hidden="true"
              />
              <span>{uploading ? 'Đang tải ảnh...' : uploadButtonLabel}</span>
            </label>

            {typeof onPickFromLibrary === 'function' && (
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={onPickFromLibrary}
                disabled={disabled || uploading}
              >
                <i className="fa-regular fa-images" aria-hidden="true" />
                <span>{libraryButtonLabel}</span>
              </button>
            )}

            {trimmedValue && (
              <button
                type="button"
                className="admin-btn admin-btn--danger"
                onClick={handleClear}
                disabled={disabled || uploading}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
                <span>Xóa ảnh</span>
              </button>
            )}
          </div>

          {allowUrlInput && (
            <input
              id={urlInputId}
              type="text"
              className="admin-input"
              value={value}
              onChange={handleUrlChange}
              placeholder={urlPlaceholder}
              disabled={disabled || uploading}
              required={required}
              aria-describedby={describedBy}
            />
          )}

          {helpText && (
            <p id={helpId} className="admin-help">
              {helpText}
            </p>
          )}

          {error && (
            <p id={errorId} className="admin-error-text" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
