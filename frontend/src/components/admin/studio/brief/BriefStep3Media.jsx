import React from 'react';
import { ASPECT_RATIO_OPTIONS, FLUX_STYLE_OPTIONS } from './briefUtils';

export default function BriefStep3Media({
  eventPhotos,
  onUpdatePhotoCaption,
  onMovePhoto,
  onTogglePhotoSelected,
  onSetFeaturedPhoto,
  onRemovePhoto,
  onOpenAiSettings,
  isWorkspace,
  brief,
  setActiveStep,
  briefUploadRef,
  selectedPhotosList,
  activePhotoTool,
  setActivePhotoTool,
  mediaQuery,
  setMediaQuery,
  mediaLoading,
  mediaResults,
  mediaError,
  fluxPrompt,
  setFluxPrompt,
  fluxAspectRatio,
  setFluxAspectRatio,
  fluxStyle,
  setFluxStyle,
  fluxLoading,
  fluxError,
  fluxNeedsConfig,
  runMediaSearch,
  openMediaPicker,
  openFluxGenerator,
  handleSelectArchivePhoto,
  handleGenerateFluxImage
}) {
  return (
    <div className="brief-section">
      <div className="brief-step-heading">
        <span className="brief-step-num">Bước 3</span>
        <h2 className="brief-step-title">Chọn &amp; Ghép Ảnh Minh Chứng</h2>
      </div>

      {/* Action triggers: Kho ảnh TDMU, Tạo ảnh AI FLUX, and Tải ảnh */}
      <div className={isWorkspace ? 'brief-photo-toolbar-ws' : 'brief-photo-toolbar-sb'}>
        <button
          type="button"
          onClick={openMediaPicker}
          className={activePhotoTool === 'media' ? 'brief-btn-primary' : 'brief-btn-secondary'}
        >
          <i className="fa-solid fa-images" aria-hidden="true" />
          <span>Kho ảnh TDMU</span>
        </button>
        <button
          type="button"
          onClick={openFluxGenerator}
          className={activePhotoTool === 'flux' ? 'brief-btn-primary' : 'brief-btn-secondary'}
        >
          <i className="fa-solid fa-image" aria-hidden="true" />
          <span>Tạo ảnh AI (FLUX)</span>
        </button>
        {isWorkspace && (
          <button
            type="button"
            onClick={() => briefUploadRef.current?.click()}
            className="brief-btn-secondary"
          >
            <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
            <span>Tải thêm ảnh từ máy</span>
          </button>
        )}
      </div>

      {/* Inline Tool A: TDMU Archive Picker */}
      {activePhotoTool === 'media' && (
        <div className="brief-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span className="brief-label" style={{ marginBottom: 0 }}>Tìm ảnh từ Kho tư liệu TDMU</span>
            <button type="button" onClick={() => setActivePhotoTool(null)} className="brief-btn-mini">Đóng</button>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            <input
              type="text"
              aria-label="Từ khóa tìm ảnh TDMU"
              value={mediaQuery}
              onChange={(e) => setMediaQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') runMediaSearch(); }}
              placeholder="VD: hội nghị, trao quà, thể thao, đại hội..."
              className="brief-input"
              style={{ flex: 1 }}
            />
            <button type="button" disabled={mediaLoading} onClick={() => runMediaSearch()} className="brief-btn-primary">
              {mediaLoading ? 'Đang tìm...' : 'Tìm kiếm'}
            </button>
          </div>
          {mediaError && <div className="brief-alert-error" style={{ marginBottom: '8px' }}>{mediaError}</div>}
          {mediaResults.length === 0 && !mediaLoading ? (
            <div className="brief-muted-note">Chưa có ảnh khớp từ khóa. Thử từ khóa ngắn hơn hoặc để trống để xem ảnh mới nhất.</div>
          ) : (
            <div className={`brief-media-grid ${isWorkspace ? 'is-workspace' : ''}`}>
              {mediaResults.map((item, idx) => {
                const alreadyAdded = eventPhotos.some((p) => p.url === (item.url || item.thumbUrl));
                return (
                  <div key={item.assetId || idx} className="brief-media-card">
                    <img
                      width={isWorkspace ? 240 : 160}
                      height={isWorkspace ? 118 : 74}
                      src={item.thumbUrl || item.url}
                      alt={item.aiCaption || item.caption || item.articleTitle || 'Ảnh tư liệu TDMU'}
                      className={`brief-media-thumb ${isWorkspace ? 'is-workspace' : ''}`}
                    />
                    <div className="brief-media-caption" title={item.aiCaption || item.caption || item.articleTitle || item.title || 'Ảnh tư liệu TDMU'}>
                      {item.aiCaption || item.caption || item.articleTitle || item.title || 'Ảnh tư liệu Công đoàn TDMU'}
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => handleSelectArchivePhoto(item)}
                      className={`brief-btn-mini ${alreadyAdded ? 'is-picked' : ''}`}
                      style={{ width: '100%' }}
                    >
                      {alreadyAdded ? 'Đã chọn' : '+ Chọn ảnh'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inline Tool B: FLUX Image Generator */}
      {activePhotoTool === 'flux' && (
        <div className="brief-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="brief-label" style={{ marginBottom: 0 }}>Tạo ảnh minh họa bằng AI (FLUX)</span>
            <button type="button" onClick={() => setActivePhotoTool(null)} className="brief-btn-mini">Đóng</button>
          </div>
          <textarea
            rows={isWorkspace ? 3 : 2}
            aria-label="Mô tả ảnh cần tạo bằng FLUX"
            value={fluxPrompt}
            onChange={(e) => setFluxPrompt(e.target.value)}
            placeholder="Mô tả bối cảnh ảnh minh họa cần tạo..."
            className="brief-textarea"
          />
          <div className={isWorkspace ? 'brief-flux-controls-ws' : 'brief-flux-controls-sb'}>
            <div>
              <label htmlFor="brief-flux-ratio" className="brief-label">Tỷ lệ khung hình</label>
              <select
                id="brief-flux-ratio"
                aria-label="Tỷ lệ khung hình ảnh AI"
                value={fluxAspectRatio}
                onChange={(e) => setFluxAspectRatio(e.target.value)}
                className="brief-input"
              >
                {ASPECT_RATIO_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="brief-flux-style" className="brief-label">Phong cách hình ảnh</label>
              <select
                id="brief-flux-style"
                aria-label="Phong cách ảnh AI"
                value={fluxStyle}
                onChange={(e) => setFluxStyle(e.target.value)}
                className="brief-input"
              >
                {FLUX_STYLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={fluxLoading}
            onClick={handleGenerateFluxImage}
            className="brief-btn-primary"
            style={{ width: isWorkspace ? 'auto' : '100%', alignSelf: isWorkspace ? 'flex-start' : 'stretch' }}
          >
            <i className={`fa-solid ${fluxLoading ? 'fa-circle-notch fa-spin' : 'fa-image'}`} aria-hidden="true" />
            <span>{fluxLoading ? 'Đang tạo ảnh AI...' : 'Tạo ảnh ngay (FLUX)'}</span>
          </button>
          {fluxError && (
            <div className="brief-alert-error">
              <div>{fluxError}</div>
              {fluxNeedsConfig && onOpenAiSettings && (
                <button
                  type="button"
                  onClick={onOpenAiSettings}
                  className="brief-btn-secondary"
                  style={{ marginTop: '6px', width: '100%' }}
                >
                  Mở Cài đặt AI để cấu hình Cloudflare Workers AI
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Photo list / spacious grid with selection, order, inline caption */}
      <div className="brief-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
          <span className="brief-label" style={{ marginBottom: 0 }}>
            Danh sách ảnh minh chứng ({selectedPhotosList.length}/{eventPhotos.length} ảnh được chọn)
          </span>
        </div>

        {eventPhotos.length === 0 ? (
          <div className="brief-muted-note">
            Chưa có ảnh nào. Hãy tải ảnh từ máy, chọn từ Kho ảnh TDMU hoặc tạo ảnh AI (FLUX) ở trên.
          </div>
        ) : isWorkspace ? (
          <div className="brief-photo-grid-ws">
            {eventPhotos.map((p, idx) => {
              const isChecked = p.selected !== false;
              const linkedMilestone = (brief.timeline || []).find((t) => Array.isArray(t.photoUrls) && t.photoUrls.includes(p.url));
              return (
                <div key={`${p.url}_${idx}`} className={`brief-photo-card-ws ${isChecked ? '' : 'is-unselected'}`}>
                  <div className="brief-photo-card-ws-media">
                    <img width="320" height="146" src={p.url} alt={p.caption || ''} className="brief-photo-card-ws-img" />
                    <label className="brief-photo-card-ws-check">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ảnh ${idx + 1} đưa vào bài`}
                        checked={isChecked}
                        onChange={() => onTogglePhotoSelected?.(idx)}
                        style={{ accentColor: '#0F3D6E', cursor: 'pointer' }}
                      />
                      <span>Ảnh {idx + 1}</span>
                    </label>
                    {p.isFeatured && <span className="brief-photo-card-ws-cover">Ảnh bìa</span>}
                  </div>
                  <div className="brief-photo-card-ws-body">
                    <input
                      type="text"
                      aria-label={`Chú thích ảnh ${idx + 1}`}
                      value={p.caption || ''}
                      onChange={(e) => onUpdatePhotoCaption?.(idx, e.target.value)}
                      placeholder="Nhập chú thích ảnh chuẩn báo chí..."
                      className="brief-input"
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px', alignItems: 'center' }}>
                      {linkedMilestone && <span className="brief-tag-navy">Mốc: {linkedMilestone.phase || linkedMilestone.time}</span>}
                      {p.context && <span className="brief-tag-slate" title={p.context}>{p.context}</span>}
                    </div>
                  </div>
                  <div className="brief-photo-card-ws-actions">
                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Đưa ảnh ${idx + 1} lên trước`}
                        onClick={() => onMovePhoto?.(idx, -1)}
                        className="brief-btn-mini"
                        title="Đưa lên trước"
                      >
                        <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === eventPhotos.length - 1}
                        aria-label={`Đưa ảnh ${idx + 1} xuống sau`}
                        onClick={() => onMovePhoto?.(idx, 1)}
                        className="brief-btn-mini"
                        title="Đưa xuống sau"
                      >
                        <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                      </button>
                    </div>
                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                      <button
                        type="button"
                        onClick={() => onSetFeaturedPhoto?.(idx)}
                        className={`brief-btn-mini ${p.isFeatured ? 'is-picked' : ''}`}
                        title="Đặt làm ảnh đại diện"
                      >
                        {p.isFeatured ? 'Đang là bìa' : 'Đặt bìa'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa ảnh ${idx + 1}`}
                        onClick={() => onRemovePhoto?.(idx)}
                        className="brief-icon-danger"
                        title="Xóa ảnh"
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {eventPhotos.map((p, idx) => {
              const isChecked = p.selected !== false;
              const linkedMilestone = (brief.timeline || []).find((t) => Array.isArray(t.photoUrls) && t.photoUrls.includes(p.url));
              return (
                <div key={`${p.url}_${idx}`} className={`brief-photo-row ${isChecked ? '' : 'is-unselected'}`}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      aria-label={`Chọn ảnh ${idx + 1} đưa vào bài`}
                      checked={isChecked}
                      onChange={() => onTogglePhotoSelected?.(idx)}
                      style={{ marginTop: '4px', accentColor: '#0F3D6E', cursor: 'pointer' }}
                    />
                    <img width="56" height="44" src={p.url} alt={p.caption || ''} className="brief-photo-row-thumb" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <input
                        type="text"
                        aria-label={`Chú thích ảnh ${idx + 1}`}
                        value={p.caption || ''}
                        onChange={(e) => onUpdatePhotoCaption?.(idx, e.target.value)}
                        placeholder="Nhập chú thích ảnh..."
                        className="brief-input"
                      />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px', alignItems: 'center' }}>
                        {p.isFeatured && <span className="brief-tag-navy">Ảnh đại diện</span>}
                        {p.context && <span className="brief-tag-slate" title={p.context}>{p.context.slice(0, 36)}</span>}
                        {linkedMilestone && <span className="brief-tag-navy">Mốc: {linkedMilestone.phase || linkedMilestone.time}</span>}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '4px', marginTop: '6px' }}>
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Đưa ảnh ${idx + 1} lên trước`}
                      onClick={() => onMovePhoto?.(idx, -1)}
                      className="brief-btn-mini"
                      title="Đưa lên trước"
                    >
                      <i className="fa-solid fa-arrow-up" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === eventPhotos.length - 1}
                      aria-label={`Đưa ảnh ${idx + 1} xuống sau`}
                      onClick={() => onMovePhoto?.(idx, 1)}
                      className="brief-btn-mini"
                      title="Đưa xuống sau"
                    >
                      <i className="fa-solid fa-arrow-down" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetFeaturedPhoto?.(idx)}
                      className={`brief-btn-mini ${p.isFeatured ? 'is-picked' : ''}`}
                      title="Đặt làm ảnh đại diện"
                    >
                      {p.isFeatured ? 'Đang là bìa' : 'Đặt bìa'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa ảnh ${idx + 1}`}
                      onClick={() => onRemovePhoto?.(idx)}
                      className="brief-icon-danger"
                      title="Xóa ảnh"
                    >
                      <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', justifyContent: isWorkspace ? 'flex-end' : 'stretch' }}>
        <button type="button" onClick={() => setActiveStep(2)} className="brief-btn-secondary" style={{ flex: isWorkspace ? '0 0 auto' : 1 }}>
          Quay lại Bước 2
        </button>
        <button type="button" onClick={() => setActiveStep(4)} className="brief-btn-primary" style={{ flex: isWorkspace ? '0 0 auto' : 1 }}>
          Tiếp: Xác nhận &amp; Sinh bài
        </button>
      </div>
    </div>
  );
}
