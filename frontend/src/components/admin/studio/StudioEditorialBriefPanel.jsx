import React, { useState, useEffect, useRef, useMemo } from 'react';

const GENRE_OPTIONS = [
  { value: 'tin_hoat_dong', label: 'Tin hoạt động & Sự kiện' },
  { value: 'phong_su', label: 'Phóng sự & Ghi chép thực tế' },
  { value: 'thong_bao', label: 'Thông báo & Triển khai kế hoạch' },
  { value: 'chan_dung', label: 'Gương sáng & Chân dung đoàn viên' }
];

const ASPECT_RATIO_OPTIONS = [
  { value: '16:9', label: '16:9 (Ngang báo chí)' },
  { value: '4:3', label: '4:3 (Ảnh tư liệu)' },
  { value: '1:1', label: '1:1 (Vuông đa kênh)' },
  { value: '3:4', label: '3:4 (Dọc poster)' }
];

const FLUX_STYLE_OPTIONS = [
  { value: 'photojournalism', label: 'Ảnh báo chí hiện thực' },
  { value: 'ceremony', label: 'Hội nghị & Lễ trang trọng' },
  { value: 'poster_art', label: 'Minh họa biên tập TDMU' },
  { value: 'sports_culture', label: 'Hội thao & Văn nghệ' },
  { value: 'welfare', label: 'Chăm lo & Thiện nguyện' }
];

function normalizeGenreValue(genre) {
  if (genre === 'tin_su_kien') return 'tin_hoat_dong';
  if (genre === 'guong_dien_hinh') return 'chan_dung';
  return GENRE_OPTIONS.some((o) => o.value === genre) ? genre : 'tin_hoat_dong';
}

function getGenreLabel(genre) {
  const normalized = normalizeGenreValue(genre);
  return GENRE_OPTIONS.find((o) => o.value === normalized)?.label || 'Tin hoạt động & Sự kiện';
}

function formatLeadersToText(leaders) {
  if (Array.isArray(leaders)) return leaders.filter(Boolean).join(', ');
  return typeof leaders === 'string' ? leaders : '';
}

function normalizeTimeline(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item, idx) => ({
    id: item?.id || `tl_${idx + 1}`,
    time: item?.time || '',
    phase: item?.phase || '',
    detail: item?.detail || '',
    photoUrls: Array.isArray(item?.photoUrls) ? item.photoUrls : []
  }));
}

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
  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(editorialBrief?.documentId || '');
  const [extractingDoc, setExtractingDoc] = useState(false);
  const [extractMessage, setExtractMessage] = useState('');
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [preparingBrief, setPreparingBrief] = useState(false);
  const [briefError, setBriefError] = useState('');

  // Step 3 inline tools: 'media' | 'flux' | null
  const [activePhotoTool, setActivePhotoTool] = useState(initialPhotoTool);
  const [mediaQuery, setMediaQuery] = useState('');
  const [mediaLoading, setMediaLoading] = useState(initialPhotoTool === 'media');
  const [mediaResults, setMediaResults] = useState([]);
  const [mediaError, setMediaError] = useState('');

  const [fluxPrompt, setFluxPrompt] = useState(() => (
    editorialBrief?.eventName
      ? `Ảnh tư liệu sự kiện ${editorialBrief.eventName} tại Trường Đại học Thủ Dầu Một, bố cục báo chí trang trọng`
      : ''
  ));
  const [fluxAspectRatio, setFluxAspectRatio] = useState('16:9');
  const [fluxStyle, setFluxStyle] = useState('photojournalism');
  const [fluxLoading, setFluxLoading] = useState(false);
  const [fluxError, setFluxError] = useState('');
  const [fluxNeedsConfig, setFluxNeedsConfig] = useState(false);

  const briefUploadRef = useRef(null);
  const bodyScrollRef = useRef(null);

  // Always reset scroll position to top when switching steps
  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [activeStep]);

  // Fetch 27 real TDMU circulars
  useEffect(() => {
    let cancelled = false;
    fetch('/api/documents')
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return;
        if (res?.success && Array.isArray(res.data)) {
          const normalized = res.data.map((d) => ({
            ...d,
            code: d.code || d.so_hieu || d.SoHieuVanBan || `VB-${d.id}`,
            title: d.title || d.tieu_de || d.TenVanBan || '',
            category: d.category || d.loai_van_ban_ten || d.loai_van_ban || '',
            issuer: d.issuer || d.co_quan_ban_hanh || '',
            issueDate: d.issueDate || d.ngay_ban_hanh || '',
            fileUrl: d.fileUrl || d.file_url || ''
          }));
          setDocuments(normalized);
          setDocsError('');
        } else {
          setDocsError(res?.error || 'Không thể tải danh sách công văn.');
        }
      })
      .catch(() => {
        if (!cancelled) setDocsError('Lỗi kết nối khi tải danh sách công văn.');
      })
      .finally(() => {
        if (!cancelled) setDocsLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // Auto-load TDMU media archive when opened directly to 'media' tool
  useEffect(() => {
    if (initialPhotoTool !== 'media') return undefined;
    let cancelled = false;
    const initialQ = (editorialBrief?.eventName || '').trim();
    fetch(`/api/ai/media-search?q=${encodeURIComponent(initialQ)}&limit=12`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.success && Array.isArray(data.data)) {
          setMediaResults(data.data);
          setMediaError('');
        } else {
          setMediaError(data?.error || 'Không thể tìm kiếm kho ảnh TDMU.');
        }
      })
      .catch(() => {
        if (!cancelled) setMediaError('Lỗi kết nối kho ảnh TDMU.');
      })
      .finally(() => {
        if (!cancelled) setMediaLoading(false);
      });
    return () => { cancelled = true; };
  }, [initialPhotoTool, editorialBrief?.eventName]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((d) =>
      [d.code, d.title, d.category, d.issuer, d.issueDate]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [documents, docSearch]);

  const selectedDoc = useMemo(
    () => documents.find((d) => String(d.id) === String(selectedDocId)) || null,
    [documents, selectedDocId]
  );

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

  const handleExtractCircular = async () => {
    if (!selectedDoc) {
      showRollbackToast?.('Vui lòng chọn một công văn trước khi móc dữ liệu.');
      return;
    }
    setExtractingDoc(true);
    setExtractMessage('');
    setBriefError('');
    try {
      const res = await fetch(`/api/documents/${selectedDoc.id}/extract-for-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Máy chủ trả về lỗi HTTP ${res.status}`);
      }
      onAddCircularSource?.({
        document: { ...(data.document || selectedDoc), id: selectedDoc.id },
        documentId: selectedDoc.id,
        text: data.text || '',
        images: Array.isArray(data.images) ? data.images : [],
        meta: data.meta || {}
      });
      setEditorialBrief?.((prev) => ({
        ...(prev || brief),
        documentId: selectedDoc.id,
        documentRef: `${selectedDoc.code || ''} ${selectedDoc.title || ''}`.trim()
      }));
      const imgCount = Array.isArray(data.images) ? data.images.length : 0;
      const msg = `Đã móc nội dung công văn ${selectedDoc.code || selectedDoc.id}${imgCount > 0 ? ` và ${imgCount} ảnh minh họa` : ''}.`;
      setExtractMessage(msg);
      showRollbackToast?.(msg);
    } catch (err) {
      const errMsg = err?.message || 'Không thể trích xuất nội dung công văn.';
      setExtractMessage(errMsg);
      showRollbackToast?.(`Lỗi móc công văn: ${errMsg}`);
    } finally {
      setExtractingDoc(false);
    }
  };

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

  // Timeline editors
  const updateMilestone = (idx, field, value) => {
    const next = [...(brief.timeline || [])];
    next[idx] = { ...next[idx], [field]: value };
    updateBriefField('timeline', next);
  };

  const addMilestone = () => {
    const next = [
      ...(brief.timeline || []),
      {
        id: `tl_${Date.now()}`,
        time: '',
        phase: `Mốc hoạt động ${(brief.timeline || []).length + 1}`,
        detail: '',
        photoUrls: []
      }
    ];
    updateBriefField('timeline', next);
  };

  const removeMilestone = (idx) => {
    const next = (brief.timeline || []).filter((_, i) => i !== idx);
    updateBriefField('timeline', next);
  };

  const toggleMilestonePhoto = (milestoneIdx, photoUrl) => {
    const next = [...(brief.timeline || [])];
    const current = next[milestoneIdx];
    if (!current) return;
    const urls = Array.isArray(current.photoUrls) ? current.photoUrls : [];
    const exists = urls.includes(photoUrl);
    next[milestoneIdx] = {
      ...current,
      photoUrls: exists ? urls.filter((u) => u !== photoUrl) : [...urls, photoUrl]
    };
    updateBriefField('timeline', next);
  };

  // Step 3: Search TDMU media archive
  const runMediaSearch = async (queryOverride) => {
    const q = (queryOverride !== undefined ? queryOverride : mediaQuery).trim();
    setMediaLoading(true);
    setMediaError('');
    try {
      const res = await fetch(`/api/ai/media-search?q=${encodeURIComponent(q)}&limit=12`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Không thể tìm kiếm kho ảnh TDMU.');
      }
      setMediaResults(Array.isArray(data.data) ? data.data : []);
    } catch (err) {
      setMediaError(err?.message || 'Lỗi kết nối kho ảnh TDMU.');
    } finally {
      setMediaLoading(false);
    }
  };

  const openMediaPicker = () => {
    const nextTool = activePhotoTool === 'media' ? null : 'media';
    setActivePhotoTool(nextTool);
    if (nextTool === 'media') {
      const initialQ = mediaQuery || brief.eventName || '';
      setMediaQuery(initialQ);
      runMediaSearch(initialQ);
    }
  };

  const openFluxGenerator = () => {
    const nextTool = activePhotoTool === 'flux' ? null : 'flux';
    setActivePhotoTool(nextTool);
    if (nextTool === 'flux' && !fluxPrompt && brief.eventName) {
      setFluxPrompt(`Ảnh tư liệu sự kiện ${brief.eventName} tại Trường Đại học Thủ Dầu Một, bố cục báo chí trang trọng`);
    }
  };

  const handleSelectArchivePhoto = (item) => {
    const url = item.url || item.thumbUrl;
    if (!url) return;
    const displayCaption = item.aiCaption || item.caption || item.articleTitle || item.title || 'Ảnh tư liệu Công đoàn TDMU';
    onAppendPhotos?.([
      {
        url,
        caption: displayCaption,
        context: item.articleTitle ? `Kho ảnh TDMU: ${item.articleTitle}` : 'Kho ảnh TDMU',
        fileName: item.fileName || `archive_${item.assetId || 'tdmu'}.jpg`,
        selected: true,
        isFeatured: false,
        source: 'tdmu_archive'
      }
    ]);
    showRollbackToast?.('Đã thêm ảnh từ Kho ảnh TDMU vào danh sách minh chứng.');
  };

  // Upload document files via multipart/form-data to /api/ai/upload-and-parse (prevents HTTP 413 on large DOCX/PPTX)
  const handleBriefFilesSelected = async (fileList) => {
    const picked = Array.from(fileList || []).filter(
      (f) => f && f.name && !f.name.startsWith('~$') && !f.name.startsWith('.') && f.name !== 'Thumbs.db'
    );
    if (picked.length === 0) return;

    const imageFiles = [];
    const docFiles = [];
    for (const f of picked) {
      if (f.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) {
        imageFiles.push(f);
      } else {
        docFiles.push(f);
      }
    }

    if (imageFiles.length > 0) {
      await onUploadFiles?.(imageFiles);
    }

    if (docFiles.length === 0) return;

    setUploadingFiles(true);
    setBriefError('');
    try {
      const parsedDocPayloads = [];
      const extractedPhotoBatch = [];

      for (const f of docFiles) {
        const formData = new FormData();
        formData.append('file', f, f.name);
        formData.append('fileName', f.name);

        const res = await fetch('/api/ai/upload-and-parse', {
          method: 'POST',
          body: formData
        });
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await res.json().catch(() => ({}))
          : { success: false, error: `Máy chủ trả về lỗi HTTP ${res.status} khi đọc tệp ${f.name}.` };

        if (!res.ok || !data?.success) {
          throw new Error(data?.error || `Không thể bóc tách tệp ${f.name} (HTTP ${res.status}).`);
        }

        const imgs = Array.isArray(data.images) ? data.images : [];
        if (imgs.length > 0) {
          imgs.forEach((img, imgIdx) => {
            if (!img?.url) return;
            extractedPhotoBatch.push({
              url: img.url,
              caption: img.caption || (img.context ? String(img.context).slice(0, 120) : `Ảnh trích xuất từ ${f.name}`),
              context: img.context || (img.pageOrSlide ? `Trang/Slide ${img.pageOrSlide} - ${f.name}` : `Trích xuất từ ${f.name}`),
              pageOrSlide: img.pageOrSlide || null,
              sourceFile: img.sourceFile || f.name,
              fileName: img.fileName || `${f.name}_anh_${imgIdx + 1}.png`,
              selected: true,
              isFeatured: false
            });
          });
        }

        const extractedText = String(data.text || data.markdown || '').trim()
          || (imgs.length > 0 ? `[Tài liệu ${f.name} gồm ${imgs.length} hình ảnh minh họa đã trích xuất]` : '');
        if (!extractedText) {
          throw new Error(`Không trích xuất được nội dung hoặc hình ảnh từ tệp ${f.name}.`);
        }

        parsedDocPayloads.push({
          name: f.name,
          size: f.size,
          type: f.type || 'document',
          extractedText
        });
      }

      if (extractedPhotoBatch.length > 0) {
        onAppendPhotos?.(extractedPhotoBatch);
      }
      if (parsedDocPayloads.length > 0) {
        await onUploadFiles?.(parsedDocPayloads);
        showRollbackToast?.(
          `Đã tải và phân tích ${parsedDocPayloads.length} tệp tài liệu${extractedPhotoBatch.length > 0 ? ` (${extractedPhotoBatch.length} ảnh trích xuất)` : ''}.`
        );
      }
    } catch (err) {
      const msg = err?.message || 'Không thể tải tệp tài liệu lên máy chủ.';
      setBriefError(msg);
      showRollbackToast?.(`Lỗi tải tệp: ${msg}`);
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleGenerateFluxImage = async () => {
    const cleanPrompt = fluxPrompt.trim();
    if (!cleanPrompt) {
      setFluxError('Vui lòng nhập mô tả hình ảnh cần tạo.');
      return;
    }
    setFluxLoading(true);
    setFluxError('');
    setFluxNeedsConfig(false);
    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          style: fluxStyle,
          aspectRatio: fluxAspectRatio,
          cloudflareAccountId: cfAccountId || localStorage.getItem('tdmu_cf_account_id') || '',
          cloudflareApiToken: cfApiToken || localStorage.getItem('tdmu_cf_api_token') || '',
          falApiKey: falKey || localStorage.getItem('tdmu_fal_key') || '',
          apiKey: geminiKey || localStorage.getItem('gemini_custom_api_key') || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 422 || !res.ok || !data?.success) {
        if (res.status === 422) setFluxNeedsConfig(true);
        throw new Error(data?.error || `Không thể tạo ảnh AI (HTTP ${res.status}).`);
      }
      const generatedUrl = data.url || data.imageUrl;
      if (!generatedUrl) throw new Error('Máy chủ không trả về đường dẫn ảnh.');
      onAppendPhotos?.([
        {
          url: generatedUrl,
          caption: data.caption || cleanPrompt.slice(0, 120),
          context: `Ảnh AI (${data.provider || 'FLUX'})`,
          fileName: `flux_${Date.now()}.png`,
          selected: true,
          isFeatured: false,
          source: data.provider || 'flux'
        }
      ]);
      showRollbackToast?.(`Đã tạo ảnh AI (${data.provider || 'FLUX'}) và đưa vào danh sách ảnh.`);
    } catch (err) {
      setFluxError(err?.message || 'Tạo ảnh AI thất bại.');
    } finally {
      setFluxLoading(false);
    }
  };

  const selectedPhotosList = useMemo(
    () => eventPhotos.filter((p) => p.selected !== false),
    [eventPhotos]
  );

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

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* BƯỚC 1: CHỌN CÔNG VĂN / TỆP DIỄN BIẾN */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeStep === 1 && (
            <div className="brief-section">
              <div className="brief-step-heading">
                <span className="brief-step-num">Bước 1</span>
                <h2 className="brief-step-title">Chọn Công văn &amp; Nguồn tư liệu thực tế</h2>
              </div>

              <div className={isWorkspace ? 'brief-ws-grid-2' : 'brief-section'}>
                {/* Left column: Searchable 27 real TDMU circulars */}
                <div className="brief-card">
                  <label htmlFor="brief-doc-search" className="brief-label">
                    Kho công văn Công đoàn TDMU ({documents.length} văn bản)
                  </label>
                  <input
                    id="brief-doc-search"
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Tìm theo số hiệu (VD: 52/KH-CĐCS, 90/KH-CĐCS), tiêu đề, đơn vị..."
                    className="brief-input"
                  />

                  {docsLoading ? (
                    <div className="brief-muted-note">Đang tải danh sách công văn...</div>
                  ) : docsError ? (
                    <div className="brief-alert-error" style={{ marginTop: '6px' }}>{docsError}</div>
                  ) : (
                    <div className={`brief-doc-list ${isWorkspace ? 'is-workspace' : ''}`} role="listbox" aria-label="Danh sách công văn TDMU">
                      {filteredDocs.length === 0 ? (
                        <div className="brief-muted-note">Không tìm thấy công văn phù hợp.</div>
                      ) : filteredDocs.map((doc) => {
                        const isPicked = String(doc.id) === String(selectedDocId);
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            onClick={() => setSelectedDocId(doc.id)}
                            className={`brief-doc-item ${isPicked ? 'is-selected' : ''}`}
                          >
                            <div className="brief-doc-item-top">
                              <span className="brief-doc-code">{doc.code || `VB-${doc.id}`}</span>
                              {doc.issueDate && <span className="brief-doc-date">{doc.issueDate}</span>}
                            </div>
                            <div className="brief-doc-title">{doc.title}</div>
                            {(doc.category || doc.issuer) && (
                              <div className="brief-doc-meta">
                                {[doc.category, doc.issuer].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!selectedDoc || extractingDoc}
                    onClick={handleExtractCircular}
                    className="brief-btn-secondary"
                    style={{ width: '100%', marginTop: '10px' }}
                  >
                    <i className={`fa-solid ${extractingDoc ? 'fa-circle-notch fa-spin' : 'fa-file-import'}`} aria-hidden="true" />
                    <span>{extractingDoc ? 'Đang móc nội dung & ảnh...' : 'Móc nội dung & ảnh từ công văn'}</span>
                  </button>

                  {extractMessage && (
                    <div className="brief-alert-info" style={{ marginTop: '8px' }}>{extractMessage}</div>
                  )}
                </div>

                {/* Right column: Upload files/photos + Genre + Notes + CTA */}
                <div className="brief-section">
                  <div className="brief-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <span className="brief-label" style={{ marginBottom: 0 }}>Tệp diễn biến &amp; ảnh chụp bổ sung</span>
                      <span className="brief-count-pill">{attachedFiles.length} tệp · {eventPhotos.length} ảnh</span>
                    </div>
                    <button
                      type="button"
                      disabled={uploadingFiles}
                      onClick={() => briefUploadRef.current?.click()}
                      className="brief-btn-secondary"
                      style={{ width: '100%' }}
                    >
                      <i className={`fa-solid ${uploadingFiles ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-up'}`} aria-hidden="true" />
                      <span>{uploadingFiles ? 'Đang tải & bóc tách tệp...' : 'Tải tệp (.docx, .pdf, .pptx, .xlsx, .zip) hoặc ảnh'}</span>
                    </button>

                    {attachedFiles.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '10px' }}>
                        {attachedFiles.map((f, idx) => (
                          <div key={`${f.name}_${idx}`} className="brief-file-chip">
                            <span className="brief-file-name" title={f.name}>{f.name}</span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                              <span className="brief-file-meta">{f.size || 'Tài liệu'}</span>
                              {onRemoveFile && (
                                <button
                                  type="button"
                                  aria-label={`Gỡ tệp ${f.name}`}
                                  onClick={() => onRemoveFile(f.name)}
                                  className="brief-icon-danger"
                                  style={{ padding: '1px 6px' }}
                                >
                                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="brief-card">
                    <label htmlFor="brief-genre-select" className="brief-label">Thể loại bài viết</label>
                    <select
                      id="brief-genre-select"
                      value={normalizedGenre}
                      onChange={(e) => updateBriefField('genre', e.target.value)}
                      className="brief-input"
                      style={{ marginBottom: '10px' }}
                    >
                      {GENRE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>

                    <label htmlFor="brief-editor-notes" className="brief-label">Ghi chú thực tế diễn ra</label>
                    <textarea
                      id="brief-editor-notes"
                      rows={isWorkspace ? 5 : 3}
                      value={brief.editorNotes || ''}
                      onChange={(e) => updateBriefField('editorNotes', e.target.value)}
                      placeholder="Ghi nhận thực tế tại sự kiện: số người tham dự thực tế, kết quả trao giải, phát biểu nổi bật chưa có trong kế hoạch gốc..."
                      className="brief-textarea"
                    />
                  </div>

                  {briefError && <div className="brief-alert-error">{briefError}</div>}

                  <button
                    type="button"
                    disabled={preparingBrief}
                    onClick={handlePrepareBrief}
                    className="brief-btn-primary"
                    style={{ width: '100%', padding: isWorkspace ? '11px 16px' : '8px 12px', fontSize: isWorkspace ? '13.5px' : '12px' }}
                  >
                    <i className={`fa-solid ${preparingBrief ? 'fa-circle-notch fa-spin' : 'fa-clipboard-list'}`} aria-hidden="true" />
                    <span>{preparingBrief ? 'Đang móc dữ kiện & lập phiếu...' : 'Móc dữ kiện & lập Phiếu Tóm Tắt'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* BƯỚC 2: DUYỆT & CHỈNH SỬA PHIẾU TÓM TẮT + DÒNG THỜI GIAN */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeStep === 2 && (
            <div className="brief-section">
              <div className="brief-step-heading">
                <span className="brief-step-num">Bước 2</span>
                <h2 className="brief-step-title">Phiếu Tóm Tắt &amp; Mốc thời gian hoạt động</h2>
              </div>

              <div className={isWorkspace ? 'brief-ws-grid-2' : 'brief-section'}>
                {/* Left column: Pre-write checks + Missing fields + Core Fact Brief */}
                <div className="brief-section">
                  {brief.preWriteChecks && (
                    <div className="brief-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                        <span className="brief-label" style={{ marginBottom: 0 }}>
                          <i className="fa-solid fa-shield-halved" style={{ marginRight: '5px', color: '#0D3B6E' }} aria-hidden="true" />
                          Cảnh báo kiểm chứng sớm
                        </span>
                        {typeof brief.preWriteChecks.trustScore === 'number' && (
                          <span className="brief-score-pill">
                            Độ khớp: {brief.preWriteChecks.trustScore}/100
                          </span>
                        )}
                      </div>
                      {preCheckItems.length === 0 ? (
                        <div className="brief-alert-ok">Dữ kiện ban đầu khớp tốt với hồ sơ và CSDL TDMU.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {preCheckItems.map((item, i) => {
                            const sev = String(item.severity || item.status || '').toLowerCase();
                            const rLevel = String(item.rubricLevel || item.level || '').toUpperCase();
                            const isErr = sev === 'critical' || rLevel === 'TRAI_NGUON' || /error|high|contradict|fail|invalid/.test(sev);
                            const isOk = !isErr && (rLevel === 'KHOP_NGUON' || /ok|pass|verified|supported/.test(sev));
                            const itemHeading = item.category || item.rubricLabel || item.levelLabel || 'Kiểm chứng dữ kiện';
                            const itemDetail = item.reason || item.evidence || item.message || item.suggestion || item.detail || '';
                            const showRubricTag = item.rubricLabel && item.rubricLabel !== itemHeading;
                            return (
                              <div key={item.id || i} className={isErr ? 'brief-alert-error' : isOk ? 'brief-alert-ok' : 'brief-alert-info'}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                                  <span style={{ fontWeight: 700 }}>{itemHeading}</span>
                                  {showRubricTag && (
                                    <span style={{ fontSize: '12px', fontWeight: 600, opacity: 0.9 }}>
                                      {item.rubricLabel}
                                    </span>
                                  )}
                                </div>
                                {item.claim && (
                                  <div style={{ fontWeight: 600, marginBottom: itemDetail ? '2px' : 0 }}>
                                    {item.claim}
                                  </div>
                                )}
                                {itemDetail && <div>{itemDetail}</div>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {missingFields.length > 0 && (
                    <div className="brief-alert-info">
                      <div style={{ fontWeight: 700, marginBottom: '4px' }}>Thông tin còn thiếu nên bổ sung trước khi sinh bài:</div>
                      <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        {missingFields.map((mf, i) => (
                          <li key={i}>{typeof mf === 'string' ? mf : (mf.label || mf.field || JSON.stringify(mf))}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="brief-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div>
                      <label htmlFor="brief-event-name" className="brief-label">Tên sự kiện</label>
                      <input
                        id="brief-event-name"
                        type="text"
                        value={brief.eventName || ''}
                        onChange={(e) => updateBriefField('eventName', e.target.value)}
                        placeholder="Tên chính thức của hội nghị, hội thao, chương trình..."
                        className="brief-input"
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label htmlFor="brief-event-date" className="brief-label">Ngày diễn ra</label>
                        <input
                          id="brief-event-date"
                          type="text"
                          value={brief.eventDate || ''}
                          onChange={(e) => updateBriefField('eventDate', e.target.value)}
                          placeholder="VD: 15/10/2026"
                          className="brief-input"
                        />
                      </div>
                      <div>
                        <label htmlFor="brief-location" className="brief-label">Địa điểm</label>
                        <input
                          id="brief-location"
                          type="text"
                          value={brief.location || ''}
                          onChange={(e) => updateBriefField('location', e.target.value)}
                          placeholder="Hội trường 1, ĐH TDMU..."
                          className="brief-input"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="brief-doc-ref" className="brief-label">Căn cứ công văn</label>
                      <input
                        id="brief-doc-ref"
                        type="text"
                        value={brief.documentRef || ''}
                        onChange={(e) => updateBriefField('documentRef', e.target.value)}
                        placeholder="Số hiệu công văn / kế hoạch căn cứ..."
                        className="brief-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="brief-organizer" className="brief-label">Đơn vị tổ chức</label>
                      <input
                        id="brief-organizer"
                        type="text"
                        value={brief.organizer || ''}
                        onChange={(e) => updateBriefField('organizer', e.target.value)}
                        placeholder="Công đoàn Trường Đại học Thủ Dầu Một..."
                        className="brief-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="brief-leaders" className="brief-label">Thành phần / Lãnh đạo tham dự</label>
                      <textarea
                        id="brief-leaders"
                        rows={2}
                        value={formatLeadersToText(brief.leaders)}
                        onChange={(e) => updateBriefField('leaders', e.target.value)}
                        placeholder="Ghi rõ chức danh và họ tên lãnh đạo, đại biểu..."
                        className="brief-textarea"
                      />
                    </div>

                    <div>
                      <label htmlFor="brief-participants" className="brief-label">Đối tượng &amp; số lượng tham dự</label>
                      <input
                        id="brief-participants"
                        type="text"
                        value={brief.participants || ''}
                        onChange={(e) => updateBriefField('participants', e.target.value)}
                        placeholder="Đoàn viên công đoàn, giảng viên, viên chức..."
                        className="brief-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="brief-results" className="brief-label">Kết quả / Số liệu chính</label>
                      <textarea
                        id="brief-results"
                        rows={3}
                        value={brief.resultsSummary || ''}
                        onChange={(e) => updateBriefField('resultsSummary', e.target.value)}
                        placeholder="Các con số chính xác, giải thưởng, phần quà, chỉ tiêu đạt được..."
                        className="brief-textarea"
                      />
                    </div>
                  </div>
                </div>

                {/* Right column: Editable Timeline + Style Exemplars + Step Navigation */}
                <div className="brief-section">
                  <div className="brief-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="brief-label" style={{ marginBottom: 0 }}>
                        Mốc thời gian hoạt động ({(brief.timeline || []).length})
                      </span>
                      <button type="button" onClick={addMilestone} className="brief-btn-mini">
                        + Thêm mốc
                      </button>
                    </div>

                    {(brief.timeline || []).length === 0 ? (
                      <div className="brief-muted-note">
                        Chưa có mốc diễn biến. Bấm &quot;+ Thêm mốc&quot; hoặc chạy Bước 1 để hệ thống tự dựng dòng thời gian.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {(brief.timeline || []).map((item, idx) => (
                          <div key={item.id || idx} className="brief-timeline-item">
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                              <input
                                type="text"
                                aria-label={`Thời gian mốc ${idx + 1}`}
                                value={item.time || ''}
                                onChange={(e) => updateMilestone(idx, 'time', e.target.value)}
                                placeholder="08:00"
                                className="brief-input"
                                style={{ width: '84px', flexShrink: 0 }}
                              />
                              <input
                                type="text"
                                aria-label={`Giai đoạn mốc ${idx + 1}`}
                                value={item.phase || ''}
                                onChange={(e) => updateMilestone(idx, 'phase', e.target.value)}
                                placeholder="Tên phần hoạt động (Khai mạc, Trao giải...)"
                                className="brief-input"
                                style={{ flex: 1, minWidth: 0 }}
                              />
                              <button
                                type="button"
                                aria-label={`Xóa mốc ${idx + 1}`}
                                onClick={() => removeMilestone(idx)}
                                className="brief-icon-danger"
                                title="Xóa mốc này"
                              >
                                <i className="fa-solid fa-trash-can" aria-hidden="true" />
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              aria-label={`Chi tiết mốc ${idx + 1}`}
                              value={item.detail || ''}
                              onChange={(e) => updateMilestone(idx, 'detail', e.target.value)}
                              placeholder="Diễn biến chính trong mốc thời gian này..."
                              className="brief-textarea"
                            />

                            {eventPhotos.length > 0 && (
                              <div style={{ marginTop: '8px' }}>
                                <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>
                                  Gắn ảnh minh chứng vào mốc này:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                  {eventPhotos.map((ph, pIdx) => {
                                    const linked = Array.isArray(item.photoUrls) && item.photoUrls.includes(ph.url);
                                    return (
                                      <button
                                        key={`${ph.url}_${pIdx}`}
                                        type="button"
                                        onClick={() => toggleMilestonePhoto(idx, ph.url)}
                                        className={`brief-photo-pill ${linked ? 'is-linked' : ''}`}
                                        title={ph.caption || ph.fileName || `Ảnh ${pIdx + 1}`}
                                      >
                                        <img src={ph.url} alt="" className="brief-photo-pill-thumb" />
                                        <span>Ảnh {pIdx + 1}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {Array.isArray(brief.styleExemplars) && brief.styleExemplars.length > 0 && (
                    <div className="brief-alert-info">
                      <strong>Bài mẫu giọng Công đoàn TDMU đối chiếu ({brief.styleExemplars.length}):</strong>{' '}
                      {brief.styleExemplars.map((ex) => ex.title || ex).filter(Boolean).slice(0, 3).join('; ')}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => setActiveStep(1)} className="brief-btn-secondary" style={{ flex: 1 }}>
                      Quay lại Bước 1
                    </button>
                    <button type="button" onClick={() => setActiveStep(3)} className="brief-btn-primary" style={{ flex: 1 }}>
                      Tiếp: Chọn Ảnh Minh Chứng
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* BƯỚC 3: CHỌN & SẮP XẾP ẢNH MINH CHỨNG */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeStep === 3 && (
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
                  <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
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
                            <img src={item.thumbUrl || item.url} alt={item.aiCaption || item.caption || item.articleTitle || 'Ảnh tư liệu TDMU'} className={`brief-media-thumb ${isWorkspace ? 'is-workspace' : ''}`} />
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
                            <img src={p.url} alt={p.caption || ''} className="brief-photo-card-ws-img" />
                            <label className="brief-photo-card-ws-check">
                              <input
                                type="checkbox"
                                aria-label={`Chọn ảnh ${idx + 1} đưa vào bài`}
                                checked={isChecked}
                                onChange={() => onTogglePhotoSelected?.(idx)}
                                style={{ accentColor: '#0D3B6E', cursor: 'pointer' }}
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
                                onClick={() => onMovePhoto?.(idx, -1)}
                                className="brief-btn-mini"
                                title="Đưa lên trước"
                              >
                                <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === eventPhotos.length - 1}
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
                              style={{ marginTop: '4px', accentColor: '#0D3B6E', cursor: 'pointer' }}
                            />
                            <img src={p.url} alt={p.caption || ''} className="brief-photo-row-thumb" />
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
                              onClick={() => onMovePhoto?.(idx, -1)}
                              className="brief-btn-mini"
                              title="Đưa lên trước"
                            >
                              <i className="fa-solid fa-arrow-up" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === eventPhotos.length - 1}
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
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* BƯỚC 4: XÁC NHẬN & SINH BÀI BÁO CHUẨN GIỌNG CÔNG ĐOÀN TDMU */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeStep === 4 && (
            <div className={`brief-section ${isWorkspace ? 'brief-step4-wrap' : ''}`}>
              <div className="brief-step-heading">
                <span className="brief-step-num">Bước 4</span>
                <h2 className="brief-step-title">Xác nhận &amp; Sinh bài báo chuẩn Công đoàn TDMU</h2>
              </div>

              <div className="brief-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: isWorkspace ? '18px 20px' : '10px' }}>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Sự kiện</span>
                  <strong className="brief-summary-value">{brief.eventName || 'Chưa đặt tên (sẽ suy luận từ tệp đính kèm)'}</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Thể loại bài viết</span>
                  <strong className="brief-summary-value">{getGenreLabel(normalizedGenre)}</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Căn cứ công văn</span>
                  <strong className="brief-summary-value">{brief.documentRef || 'Theo hồ sơ đã nạp'}</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Thời gian &amp; Địa điểm</span>
                  <strong className="brief-summary-value">{[brief.eventDate, brief.location].filter(Boolean).join(' · ') || 'Theo tư liệu'}</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Dòng thời gian</span>
                  <strong className="brief-summary-value">{(brief.timeline || []).length} mốc hoạt động</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Ảnh minh chứng</span>
                  <strong className="brief-summary-value">{selectedPhotosList.length} ảnh đã chọn</strong>
                </div>
                <div className="brief-summary-row">
                  <span className="brief-summary-label">Tài liệu nguồn kèm theo</span>
                  <strong className="brief-summary-value">{attachedFiles.length} tệp</strong>
                </div>
              </div>

              {missingFields.length > 0 && (
                <div className="brief-alert-info">
                  Vẫn còn {missingFields.length} mục thông tin lưu ý ở Bước 2. Bạn có thể quay lại bổ sung hoặc tiếp tục sinh bài (AI sẽ không tự bịa số liệu còn thiếu).
                </div>
              )}

              <button
                type="button"
                disabled={isGenerating}
                onClick={handleFinalGenerate}
                className="brief-btn-primary"
                style={{ width: '100%', padding: '12px 16px', fontSize: '14px' }}
              >
                <i className={`fa-solid ${isGenerating ? 'fa-circle-notch fa-spin' : 'fa-newspaper'}`} aria-hidden="true" />
                <span>{isGenerating ? 'Đang sinh bài báo chuẩn TDMU...' : 'Sinh bài báo chuẩn TDMU từ Phiếu này'}</span>
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => setActiveStep(2)} className="brief-btn-secondary" style={{ flex: 1 }}>
                  Chỉnh lại Phiếu Tóm Tắt
                </button>
                <button type="button" onClick={() => setActiveStep(3)} className="brief-btn-secondary" style={{ flex: 1 }}>
                  Chỉnh lại Ảnh Minh Chứng
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
