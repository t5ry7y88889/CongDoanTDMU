import React, { useRef, useState, useEffect } from 'react';
import { SAMPLE_DOSSIERS } from '../../data/sampleDossiers';

export default function KhungKhoiDongBaiMoi({
  onStartWriting,
  onLoadSampleDossier,
  onManualStart,
  attachedFiles,
  eventPhotos,
  onDropFiles,
  onRemoveFile,
  onRemovePhoto,
  promptInput,
  setPromptInput,
  isGenerating
}) {
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const [showDossierModal, setShowDossierModal] = useState(false);
  const [loadingDossierId, setLoadingDossierId] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const attachedDocFiles = (attachedFiles || []).filter((f) => f.type !== 'image');

  useEffect(() => {
    if (!showDossierModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowDossierModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDossierModal]);

  const handlePickFolder = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    if (typeof window !== 'undefined' && window.showDirectoryPicker) {
      try {
        const dirHandle = await window.showDirectoryPicker();
        const files = [];
        async function readDir(handle) {
          for await (const entry of handle.values()) {
            if (entry.kind === 'file') {
              try {
                files.push(await entry.getFile());
              } catch {}
            } else if (entry.kind === 'directory') {
              await readDir(entry);
            }
          }
        }
        await readDir(dirHandle);
        if (files.length > 0 && onDropFiles) {
          onDropFiles({
            dataTransfer: { files, items: [] },
            preventDefault: () => {},
            stopPropagation: () => {}
          });
        }
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.warn('showDirectoryPicker fallback:', err);
      }
    }

    if (folderInputRef.current) {
      try {
        folderInputRef.current.webkitdirectory = true;
        folderInputRef.current.directory = true;
        folderInputRef.current.setAttribute('webkitdirectory', '');
        folderInputRef.current.setAttribute('directory', '');
        folderInputRef.current.setAttribute('mozdirectory', '');
      } catch {}
      folderInputRef.current.click();
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDrop = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setIsDragOver(false);
    if (onDropFiles) onDropFiles(e);
  };

  return (
    <div
      style={{
        flex: 1,
        overflowY: 'auto',
        background: '#F7F8FA',
        padding: 'clamp(20px, 3vw, 36px) clamp(16px, 3vw, 32px)'
      }}
    >
      <div style={{ maxWidth: '860px', width: '100%', margin: '0 auto' }}>
        <header
          style={{
            borderBottom: '2px solid #002855',
            paddingBottom: '12px',
            marginBottom: '20px',
            position: 'relative',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <span
            aria-hidden="true"
            style={{ position: 'absolute', left: 0, bottom: '-2px', width: '36px', height: '2px', background: '#D97706' }}
          />
          <div>
            <h1
              style={{
                fontFamily: "var(--font-editorial, 'Merriweather', Georgia, serif)",
                fontSize: 'clamp(20px, 2vw, 24px)',
                fontWeight: 700,
                color: '#002855',
                margin: '0 0 4px 0',
                lineHeight: 1.3
              }}
            >
              Khởi tạo bản tin mới
            </h1>
            <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
              Nạp tài liệu sự kiện và ảnh chụp để biên tập bài đăng cho Cổng thông tin, Facebook và Zalo.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onManualStart}
              style={{
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                color: '#002855',
                padding: '7px 12px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Soạn văn bản trống
            </button>
          </div>
        </header>

        <section
          aria-label="Biên tập từ tư liệu"
          style={{
            background: isDragOver ? '#F1F5F9' : '#FFFFFF',
            border: isDragOver ? '1.5px solid #002855' : '1px solid #E2E8F0',
            borderRadius: '8px',
            padding: '20px 22px',
            marginBottom: '20px'
          }}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          <input
            type="file"
            ref={fileInputRef}
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length > 0 && onDropFiles) {
                onDropFiles({
                  dataTransfer: { files: Array.from(e.target.files), items: [] },
                  preventDefault: () => {},
                  stopPropagation: () => {}
                });
              }
              e.target.value = '';
            }}
          />
          <input
            type="file"
            ref={(el) => {
              folderInputRef.current = el;
              if (el) {
                try {
                  el.setAttribute('webkitdirectory', '');
                  el.setAttribute('directory', '');
                  el.setAttribute('mozdirectory', '');
                  el.webkitdirectory = true;
                } catch {}
              }
            }}
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length > 0 && onDropFiles) {
                onDropFiles({
                  dataTransfer: { files: Array.from(e.target.files), items: [] },
                  preventDefault: () => {},
                  stopPropagation: () => {}
                });
              }
            }}
          />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              paddingBottom: '16px',
              marginBottom: '16px',
              borderBottom: '1px solid #E2E8F0'
            }}
          >
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F172A', marginBottom: '2px' }}>
                Tư liệu đính kèm
              </div>
              <div style={{ fontSize: '13px', color: '#475569' }}>
                Kéo thả tệp vào khung này, hoặc chọn từ máy tính (.docx, .pdf, .xlsx, .jpg, .png).
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                style={{
                  background: '#002855',
                  color: '#FFFFFF',
                  border: '1px solid #002855',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Chọn tệp
              </button>
              <button
                type="button"
                onClick={handlePickFolder}
                style={{
                  background: '#FFFFFF',
                  color: '#334155',
                  border: '1px solid #CBD5E1',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Chọn thư mục
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDossierModal(true);
                }}
                style={{
                  background: '#FFFFFF',
                  color: '#002855',
                  border: '1px solid #CBD5E1',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Kho tư liệu sẵn ({SAMPLE_DOSSIERS.length})
              </button>
            </div>
          </div>

          {((attachedDocFiles && attachedDocFiles.length > 0) || (eventPhotos && eventPhotos.length > 0)) && (
            <div style={{ marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569', marginBottom: '8px' }}>
                Đã nạp {attachedDocFiles.length} tài liệu, {eventPhotos?.length || 0} ảnh
              </div>
              {attachedDocFiles.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: eventPhotos?.length ? '10px' : 0 }}>
                  {attachedDocFiles.map((file, i) => (
                    <span
                      key={i}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: '#F7F8FA',
                        border: '1px solid #CBD5E1',
                        padding: '4px 10px',
                        borderRadius: '4px',
                        fontSize: '12.5px',
                        color: '#0F172A'
                      }}
                    >
                      {file.name}
                      {onRemoveFile && (
                        <button
                          type="button"
                          aria-label={`Gỡ tệp ${file.name}`}
                          onClick={() => onRemoveFile(i)}
                          style={{ border: 'none', background: 'transparent', color: '#475569', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {eventPhotos && eventPhotos.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {eventPhotos.map((photo, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'relative',
                        width: '64px',
                        height: '64px',
                        borderRadius: '4px',
                        overflow: 'hidden',
                        border: '1px solid #CBD5E1'
                      }}
                    >
                      <img
                        width="64"
                        height="64"
                        src={typeof photo === 'string' ? photo : (photo.dataUrl || photo.url)}
                        alt={`Ảnh sự kiện ${i + 1}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      {onRemovePhoto && (
                        <button
                          type="button"
                          aria-label={`Gỡ ảnh ${i + 1}`}
                          onClick={() => onRemovePhoto(i)}
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            background: 'rgba(15,23,42,0.75)',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '4px',
                            width: '18px',
                            height: '18px',
                            fontSize: '12px',
                            lineHeight: 1,
                            cursor: 'pointer'
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <label
            htmlFor="studioPromptTextarea"
            style={{ display: 'block', fontSize: '14px', fontWeight: 700, color: '#0F172A', marginBottom: '8px' }}
          >
            Yêu cầu biên tập
          </label>
          <textarea
            id="studioPromptTextarea"
            rows={4}
            placeholder="Nhập tóm tắt sự kiện, góc độ đưa tin hoặc yêu cầu giọng văn..."
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            style={{
              width: '100%',
              border: '1px solid #CBD5E1',
              borderRadius: '6px',
              padding: '10px 12px',
              fontSize: '14px',
              color: '#0F172A',
              resize: 'vertical',
              fontFamily: 'inherit',
              lineHeight: 1.55,
              marginBottom: '14px'
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onStartWriting}
              disabled={isGenerating}
              style={{
                background: isGenerating ? '#94A3B8' : '#002855',
                color: '#FFFFFF',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '14px',
                cursor: isGenerating ? 'not-allowed' : 'pointer'
              }}
            >
              {isGenerating ? 'Đang tổng hợp nội dung...' : 'Tổng hợp và mở trình soạn thảo'}
            </button>
          </div>
        </section>

        <section
          aria-label="Hồ sơ tư liệu lưu sẵn"
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              padding: '14px 20px',
              borderBottom: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '12px',
              flexWrap: 'wrap'
            }}
          >
            <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#002855', margin: 0 }}>
              Hồ sơ tư liệu sẵn có
            </h2>
            <span style={{ fontSize: '12.5px', color: '#475569' }}>
              {SAMPLE_DOSSIERS.length} bộ hồ sơ .docx tại thư mục Ho_So_Mau_Tu_Lieu
            </span>
          </div>

          <div>
            {SAMPLE_DOSSIERS.map((item, idx) => {
              const isLoadingThis = loadingDossierId === item.id;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '16px',
                    padding: '12px 20px',
                    borderBottom: idx === SAMPLE_DOSSIERS.length - 1 ? 'none' : '1px solid #E2E8F0',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#0F172A', marginBottom: '2px' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.45 }}>
                      {item.badge} · {item.docName}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      disabled={isLoadingThis || isGenerating}
                      onClick={async () => {
                        setLoadingDossierId(item.id);
                        if (onLoadSampleDossier) await onLoadSampleDossier(item, false);
                        setLoadingDossierId(null);
                      }}
                      style={{
                        background: '#FFFFFF',
                        color: '#334155',
                        border: '1px solid #CBD5E1',
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: isLoadingThis || isGenerating ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {isLoadingThis ? 'Đang nạp...' : 'Nạp tư liệu'}
                    </button>
                    <button
                      type="button"
                      disabled={isLoadingThis || isGenerating}
                      onClick={async () => {
                        setLoadingDossierId(item.id);
                        if (onLoadSampleDossier) await onLoadSampleDossier(item, true);
                        setLoadingDossierId(null);
                      }}
                      style={{
                        background: '#FFFFFF',
                        color: '#002855',
                        border: '1px solid #CBD5E1',
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: isLoadingThis || isGenerating ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Soạn ngay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {showDossierModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chọn hồ sơ tư liệu"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}
          >
            <button
              type="button"
              aria-label="Đóng danh sách hồ sơ"
              onClick={() => setShowDossierModal(false)}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(15, 23, 42, 0.55)',
                border: 'none',
                padding: 0
              }}
            />
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                background: '#FFFFFF',
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                width: '100%',
                maxWidth: '760px',
                maxHeight: '85vh',
                overflowY: 'auto'
              }}
            >
              <div
                style={{
                  padding: '14px 20px',
                  background: '#002855',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <span style={{ fontSize: '15px', fontWeight: 700 }}>Kho hồ sơ tư liệu (.docx)</span>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => setShowDossierModal(false)}
                  style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '20px', lineHeight: 1, cursor: 'pointer' }}
                >
                  ×
                </button>
              </div>
              <div>
                {SAMPLE_DOSSIERS.map((dossier, i) => (
                  <div
                    key={dossier.id}
                    style={{
                      padding: '14px 20px',
                      borderBottom: i === SAMPLE_DOSSIERS.length - 1 ? 'none' : '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#0F172A', marginBottom: '2px' }}>
                        {dossier.title}
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569' }}>
                        {dossier.desc}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                        {dossier.docName}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={async () => {
                          setShowDossierModal(false);
                          if (onLoadSampleDossier) await onLoadSampleDossier(dossier, false);
                        }}
                        style={{
                          background: '#FFFFFF',
                          color: '#334155',
                          border: '1px solid #CBD5E1',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Nạp tư liệu
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setShowDossierModal(false);
                          if (onLoadSampleDossier) await onLoadSampleDossier(dossier, true);
                        }}
                        style={{
                          background: '#002855',
                          color: '#FFFFFF',
                          border: 'none',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Soạn ngay
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
