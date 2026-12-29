import React, { useState, useEffect, useRef, useMemo } from 'react';
import { normalizeGenreValue } from './brief/briefUtils';
import useBriefCirculars from './brief/useBriefCirculars';
import useBriefMedia from './brief/useBriefMedia';
import useBriefUploads from './brief/useBriefUploads';
import useBriefPrepare from './brief/useBriefPrepare';
import useBriefTimeline from './brief/useBriefTimeline';
import BriefStep1Source from './brief/BriefStep1Source';
import BriefStep2Timeline from './brief/BriefStep2Timeline';
import BriefStep3Media from './brief/BriefStep3Media';
import BriefStep4Generate from './brief/BriefStep4Generate';

export default function StudioEditorialBriefPanel({
  variant = 'sidebar',
  attachedFiles = [],
  eventPhotos = [],
  editorialBrief,
  setEditorialBrief,
  onAddCircularSource,
  onAppendPhotos,
  onUploadFiles,
  onRemoveFile,
  onUpdatePhotoCaption,
  onMovePhoto,
  onTogglePhotoSelected,
  onSetFeaturedPhoto,
  onRemovePhoto,
  onGenerateFromBrief,
  onManualStart,
  onOpenDrafts,
  draftsCount = 0,
  toastMessage = '',
  isGenerating = false,
  onOpenAiSettings,
  showRollbackToast,
  geminiKey = '',
  groqKey = '',
  cfAccountId = '',
  cfApiToken = '',
  falKey = '',
  initialStep = 1,
  initialPhotoTool = null
}) {
  const isWorkspace = variant === 'workspace';
  const [activeStep, setActiveStep] = useState(initialPhotoTool ? 3 : initialStep);
  const [briefError, setBriefError] = useState('');

  const briefUploadRef = useRef(null);
  const bodyScrollRef = useRef(null);

  // Always reset scroll position to top when switching steps
  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeStep]);

  const brief = editorialBrief || {
    documentId: null,
    documentRef: '',
    eventName: '',
    eventDate: '',
    location: '',
    organizer: '',
    leaders: '',
    participants: '',
    resultsSummary: '',
    missingFields: [],
    timeline: [],
    preWriteChecks: null,
    styleExemplars: [],
    genre: 'tin_hoat_dong',
    editorNotes: ''
  };

  const normalizedGenre = normalizeGenreValue(brief.genre);

  const updateBriefField = (field, value) => {
    setEditorialBrief?.((prev) => ({
      ...(prev || brief),
      [field]: value
    }));
  };

  const {
    documents,
    docsLoading,
    docsError,
    docSearch,
    setDocSearch,
    selectedDocId,
    setSelectedDocId,
    extractingDoc,
    extractMessage,
    filteredDocs,
    selectedDoc,
    handleExtractCircular
  } = useBriefCirculars({
    editorialBrief,
    setEditorialBrief,
    onAddCircularSource,
    showRollbackToast,
    brief,
    setBriefError
  });
  const {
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
  } = useBriefMedia({
    editorialBrief,
    onAppendPhotos,
    showRollbackToast,
    geminiKey,
    cfAccountId,
    cfApiToken,
    falKey,
    initialPhotoTool,
    brief
  });
  const {
    uploadingFiles,
    handleBriefFilesSelected
  } = useBriefUploads({
    onAppendPhotos,
    onUploadFiles,
    showRollbackToast,
    setBriefError
  });
  const {
    updateMilestone,
    addMilestone,
    removeMilestone,
    toggleMilestonePhoto
  } = useBriefTimeline({
    brief,
    updateBriefField
  });

  const selectedPhotosList = useMemo(
    () => eventPhotos.filter((p) => p.selected !== false),
    [eventPhotos]
  );

  const {
    preparingBrief,
    handlePrepareBrief,
    handleFinalGenerate
  } = useBriefPrepare({
    attachedFiles,
    eventPhotos,
    setEditorialBrief,
    onAppendPhotos,
    onGenerateFromBrief,
    showRollbackToast,
    geminiKey,
    groqKey,
    brief,
    normalizedGenre,
    setActiveStep,
    setBriefError,
    selectedPhotosList,
    selectedDocId,
    fluxPrompt,
    setFluxPrompt
  });

  const steps = isWorkspace
    ? [
        { id: 1, label: '1. Chọn Công văn & Nguồn', badge: attachedFiles.length > 0 ? String(attachedFiles.length) : '' },
        { id: 2, label: '2. Phiếu Tóm Tắt & Mốc thời gian', badge: brief.timeline?.length > 0 ? String(brief.timeline.length) : '' },
        { id: 3, label: '3. Chọn & Ghép Ảnh Minh Chứng', badge: selectedPhotosList.length > 0 ? String(selectedPhotosList.length) : '' },
        { id: 4, label: '4. Xác nhận & Sinh bài báo', badge: '' }
      ]
    : [
        { id: 1, label: '1. Nguồn', badge: attachedFiles.length > 0 ? String(attachedFiles.length) : '' },
        { id: 2, label: '2. Phiếu', badge: brief.timeline?.length > 0 ? String(brief.timeline.length) : '' },
        { id: 3, label: '3. Ảnh', badge: selectedPhotosList.length > 0 ? String(selectedPhotosList.length) : '' },
        { id: 4, label: '4. Viết', badge: '' }
      ];

  const preCheckItems = Array.isArray(brief.preWriteChecks?.items) ? brief.preWriteChecks.items : [];
  const missingFields = Array.isArray(brief.missingFields) ? brief.missingFields : [];

  return (
    <div className={`brief-panel-root ${isWorkspace ? 'is-workspace' : 'is-sidebar'}`}>
      {/* Shared hidden file input so Step 1 and Step 3 can both upload */}
      <input
        ref={briefUploadRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) handleBriefFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Workspace Top Bar + Wide Stepper */}
      {isWorkspace ? (
        <div className="brief-workspace-top">
          <div className="brief-workspace-top-inner">
            <div className="brief-workspace-header">
              <div className="brief-workspace-heading">
                <div className="brief-workspace-kicker">Quy trình biên tập chuẩn Công đoàn TDMU</div>
                <h1 className="brief-workspace-title">Khởi tạo bản tin từ Công văn &amp; Tư liệu thực tế</h1>
                <p className="brief-workspace-sub">
                  Chọn công văn gốc, bổ sung diễn biến thực tế, ghép ảnh minh chứng theo mốc thời gian và sinh bài báo chuẩn giọng điệu cơ quan.
                </p>
              </div>
              <div className="brief-workspace-actions">
                {onOpenDrafts && (
                  <button type="button" onClick={onOpenDrafts} className="brief-btn-secondary">
                    <i className="fa-solid fa-folder-open" aria-hidden="true" />
                    <span>Mở tủ bản thảo{draftsCount > 0 ? ` (${draftsCount})` : ''}</span>
                  </button>
                )}
                {onManualStart && (
                  <button type="button" onClick={onManualStart} className="brief-btn-secondary">
                    <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                    <span>Soạn văn bản trống</span>
                  </button>
                )}
              </div>
            </div>

            <div className="brief-stepper is-workspace" role="tablist" aria-label="Quy trình 4 bước từ công văn sang bài báo">
              {steps.map((st) => {
                const isActive = activeStep === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveStep(st.id)}
                    className={`brief-step-btn ${isActive ? 'is-active' : ''}`}
                  >
                    <span>{st.label}</span>
                    {st.badge && <span className="brief-step-badge">{st.badge}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="brief-stepper" role="tablist" aria-label="Quy trình 4 bước từ công văn sang bài báo">
          {steps.map((st) => {
            const isActive = activeStep === st.id;
            return (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveStep(st.id)}
                className={`brief-step-btn ${isActive ? 'is-active' : ''}`}
              >
                <span>{st.label}</span>
                {st.badge && <span className="brief-step-badge">{st.badge}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div ref={bodyScrollRef} className={`brief-panel-body ${isWorkspace ? 'is-workspace' : ''}`}>
        <div className={isWorkspace ? 'brief-workspace-inner' : ''}>
          {isWorkspace && toastMessage && (
            <div
              className={/lỗi|thất bại|không thể|thiếu|chưa/i.test(toastMessage) ? 'brief-alert-error' : 'brief-alert-info'}
              style={{ marginBottom: '12px', fontWeight: 600 }}
            >
              {toastMessage}
            </div>
          )}

          {activeStep === 1 && (
            <BriefStep1Source
              attachedFiles={attachedFiles}
              eventPhotos={eventPhotos}
              onRemoveFile={onRemoveFile}
              isWorkspace={isWorkspace}
              brief={brief}
              normalizedGenre={normalizedGenre}
              updateBriefField={updateBriefField}
              briefError={briefError}
              briefUploadRef={briefUploadRef}
              documents={documents}
              docsLoading={docsLoading}
              docsError={docsError}
              docSearch={docSearch}
              setDocSearch={setDocSearch}
              selectedDocId={selectedDocId}
              setSelectedDocId={setSelectedDocId}
              extractingDoc={extractingDoc}
              extractMessage={extractMessage}
              filteredDocs={filteredDocs}
              selectedDoc={selectedDoc}
              handleExtractCircular={handleExtractCircular}
              uploadingFiles={uploadingFiles}
              preparingBrief={preparingBrief}
              handlePrepareBrief={handlePrepareBrief}
            />
          )}

          {activeStep === 2 && (
            <BriefStep2Timeline
              eventPhotos={eventPhotos}
              isWorkspace={isWorkspace}
              brief={brief}
              updateBriefField={updateBriefField}
              setActiveStep={setActiveStep}
              preCheckItems={preCheckItems}
              missingFields={missingFields}
              updateMilestone={updateMilestone}
              addMilestone={addMilestone}
              removeMilestone={removeMilestone}
              toggleMilestonePhoto={toggleMilestonePhoto}
            />
          )}

          {activeStep === 3 && (
            <BriefStep3Media
              eventPhotos={eventPhotos}
              onUpdatePhotoCaption={onUpdatePhotoCaption}
              onMovePhoto={onMovePhoto}
              onTogglePhotoSelected={onTogglePhotoSelected}
              onSetFeaturedPhoto={onSetFeaturedPhoto}
              onRemovePhoto={onRemovePhoto}
              onOpenAiSettings={onOpenAiSettings}
              isWorkspace={isWorkspace}
              brief={brief}
              setActiveStep={setActiveStep}
              briefUploadRef={briefUploadRef}
              selectedPhotosList={selectedPhotosList}
              activePhotoTool={activePhotoTool}
              setActivePhotoTool={setActivePhotoTool}
              mediaQuery={mediaQuery}
              setMediaQuery={setMediaQuery}
              mediaLoading={mediaLoading}
              mediaResults={mediaResults}
              mediaError={mediaError}
              fluxPrompt={fluxPrompt}
              setFluxPrompt={setFluxPrompt}
              fluxAspectRatio={fluxAspectRatio}
              setFluxAspectRatio={setFluxAspectRatio}
              fluxStyle={fluxStyle}
              setFluxStyle={setFluxStyle}
              fluxLoading={fluxLoading}
              fluxError={fluxError}
              fluxNeedsConfig={fluxNeedsConfig}
              runMediaSearch={runMediaSearch}
              openMediaPicker={openMediaPicker}
              openFluxGenerator={openFluxGenerator}
              handleSelectArchivePhoto={handleSelectArchivePhoto}
              handleGenerateFluxImage={handleGenerateFluxImage}
            />
          )}

          {activeStep === 4 && (
            <BriefStep4Generate
              attachedFiles={attachedFiles}
              isGenerating={isGenerating}
              isWorkspace={isWorkspace}
              brief={brief}
              normalizedGenre={normalizedGenre}
              setActiveStep={setActiveStep}
              selectedPhotosList={selectedPhotosList}
              missingFields={missingFields}
              handleFinalGenerate={handleFinalGenerate}
            />
          )}
        </div>
      </div>
    </div>
  );
}
