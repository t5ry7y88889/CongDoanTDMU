import { useState, useEffect } from 'react';

export default function useBriefMedia({
  editorialBrief,
  onAppendPhotos,
  showRollbackToast,
  geminiKey,
  cfAccountId,
  cfApiToken,
  falKey,
  initialPhotoTool,
  brief
}) {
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
  return {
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
  };
}
