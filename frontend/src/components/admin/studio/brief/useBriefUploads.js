import { useState } from 'react';

export default function useBriefUploads({
  onAppendPhotos,
  onUploadFiles,
  showRollbackToast,
  setBriefError
}) {
  const [uploadingFiles, setUploadingFiles] = useState(false);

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
  return {
    uploadingFiles,
    handleBriefFilesSelected
  };
}
