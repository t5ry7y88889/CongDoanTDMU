import { useState } from 'react';
import { formatLeadersToText, normalizeTimeline } from './briefUtils';

export default function useBriefPrepare({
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
}) {
  const [preparingBrief, setPreparingBrief] = useState(false);

  const handlePrepareBrief = async () => {
    if (!selectedDocId && attachedFiles.length === 0 && !String(brief.editorNotes || '').trim() && eventPhotos.length === 0) {
      setBriefError('Hãy chọn công văn, tải tệp diễn biến hoặc nhập ghi chú thực tế trước khi lập phiếu.');
      return;
    }
    setPreparingBrief(true);
    setBriefError('');
    try {
      const payload = {
        documentId: selectedDocId || brief.documentId || undefined,
        attachedFiles: attachedFiles.map((f) => ({
          name: f.name,
          type: f.type,
          documentId: f.documentId || undefined,
          text: (f.text || f.rawText || '').slice(0, 15000)
        })),
        eventPhotos: eventPhotos.map((p) => ({
          url: p.url,
          caption: p.caption || '',
          context: p.context || '',
          fileName: p.fileName || ''
        })),
        editorNotes: brief.editorNotes || '',
        genre: normalizedGenre,
        apiKey: geminiKey || localStorage.getItem('gemini_custom_api_key') || '',
        groqApiKey: groqKey || localStorage.getItem('groq_custom_api_key') || ''
      };
      const res = await fetch('/api/ai/prepare-editorial-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Lỗi máy chủ HTTP ${res.status}`);
      }
      const nextBrief = data.brief || {};
      setEditorialBrief?.((prev) => ({
        ...(prev || brief),
        genre: normalizedGenre,
        documentId: selectedDocId || prev?.documentId || null,
        documentRef: nextBrief.documentRef ?? prev?.documentRef ?? '',
        eventName: nextBrief.eventName ?? prev?.eventName ?? '',
        eventDate: nextBrief.eventDate ?? prev?.eventDate ?? '',
        location: nextBrief.location ?? prev?.location ?? '',
        organizer: nextBrief.organizer ?? prev?.organizer ?? '',
        leaders: formatLeadersToText(nextBrief.leaders),
        participants: nextBrief.participants ?? '',
        resultsSummary: nextBrief.resultsSummary ?? '',
        missingFields: Array.isArray(nextBrief.missingFields) ? nextBrief.missingFields : [],
        timeline: normalizeTimeline(nextBrief.timeline),
        preWriteChecks: data.preWriteChecks || null,
        styleExemplars: Array.isArray(data.styleExemplars) ? data.styleExemplars : []
      }));

      if (Array.isArray(data.extractedImages) && data.extractedImages.length > 0) {
        onAppendPhotos?.(
          data.extractedImages.map((img, i) => ({
            url: img.url,
            caption: img.caption || img.context || `Ảnh từ hồ sơ công văn (${i + 1})`,
            context: img.context || '',
            pageOrSlide: img.pageOrSlide || null,
            sourceFile: img.sourceFile || '',
            fileName: img.fileName || `brief_img_${Date.now()}_${i + 1}.png`,
            selected: true,
            isFeatured: false
          }))
        );
      }

      if (nextBrief.eventName && !fluxPrompt) {
        setFluxPrompt(`Ảnh tư liệu sự kiện ${nextBrief.eventName} tại Trường Đại học Thủ Dầu Một, ánh sáng tự nhiên, bố cục báo chí trang trọng`);
      }

      showRollbackToast?.('Đã lập Phiếu Tóm Tắt & Dòng thời gian. Hãy rà soát trước khi sinh bài.');
      setActiveStep(2);
    } catch (err) {
      setBriefError(err?.message || 'Không thể lập Phiếu Tóm Tắt.');
    } finally {
      setPreparingBrief(false);
    }
  };

  const handleFinalGenerate = () => {
    const timeline = Array.isArray(brief.timeline) ? brief.timeline : [];
    const mappedPhotos = selectedPhotosList.map((p) => {
      const matchedTimeline = timeline.find((t) => Array.isArray(t.photoUrls) && t.photoUrls.includes(p.url));
      return {
        url: p.url,
        caption: p.caption || '',
        timelineId: matchedTimeline?.id || p.timelineId || null,
        placement: p.isFeatured ? 'cover' : (p.placement || 'auto')
      };
    });
    onGenerateFromBrief?.({
      brief: { ...brief, genre: normalizedGenre },
      selectedPhotos: mappedPhotos
    });
  };
  return {
    preparingBrief,
    handlePrepareBrief,
    handleFinalGenerate
  };
}
