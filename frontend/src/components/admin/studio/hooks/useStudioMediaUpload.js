import { useCallback } from 'react';
import { confirmAction, notify } from '../../../../utils/dialog';
import { escHtml, getFilesFromDataTransferItems, readAsDataURL, requestVisionCaption } from '../studioHelpers';

export default function useStudioMediaUpload({ aiPrompt, editorRef, eventPhotos, folderInputRef, setAttachedFiles, setBodyHtml, setChatMessages, setEventPhotos, setIsDraggingOver, showRollbackToast, title }) {
  const handlePickFolderStudio = async (e) => {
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
                const file = await entry.getFile();
                files.push(file);
              } catch {}
            } else if (entry.kind === 'directory') {
              await readDir(entry);
            }
          }
        }
        await readDir(dirHandle);
        if (files.length > 0) {
          await processFiles(files, true);
        }
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.warn('showDirectoryPicker error:', err);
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

  const processFiles = useCallback(async (files, append = false) => {
    const validFiles = Array.from(files).filter(f => !f.name.startsWith('~$') && !f.name.startsWith('.') && f.name !== 'Thumbs.db');
    if (!validFiles.length) return;

    const newFileObjs = []; const newPhotos = [];
    for (const f of validFiles) {
      if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) {
        const dataUrl = await readAsDataURL(f);
        let persistedUrl = dataUrl;
        let photoMeta = {};
        try {
          const upRes = await fetch('/api/documents/upload-photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base64Data: dataUrl,
              fileName: f.name,
              mimeType: f.type || 'image/jpeg',
              context: title || ''
            })
          });
          const upJson = await upRes.json().catch(() => ({}));
          if (upRes.ok && upJson?.success && upJson?.url) {
            persistedUrl = upJson.url;
            photoMeta = {
              width: upJson.width || null,
              height: upJson.height || null,
              sha256: upJson.sha256 || ''
            };
          }
        } catch {
          // Graceful fallback to dataUrl when offline
        }
        newPhotos.push({
          url: persistedUrl,
          caption: 'AI Vision đang xem ảnh...',
          context: '',
          isFeatured: false,
          selected: true,
          fileName: f.name,
          isAnalyzingVision: true,
          ...photoMeta
        });
      } else {
        let extractedText = f.extractedText || '';
        let extractedImgCount = 0;
        if (!extractedText) {
          try {
            const formData = new FormData();
            formData.append('file', f, f.name);
            const rawRes = await fetch('/api/ai/upload-and-parse', {
              method: 'POST',
              body: formData
            });
            const pRes = await rawRes.json().catch(() => null);
            if (!rawRes.ok || !pRes) {
              throw new Error(pRes?.error || `Máy chủ trả lỗi HTTP ${rawRes.status} khi đọc tệp`);
            }
            const parsedImages = Array.isArray(pRes.images) ? pRes.images : [];
            const hasImages = parsedImages.length > 0;
            if (!pRes.success || (!pRes.text?.trim() && !hasImages)) {
              throw new Error(pRes.error || 'Không đọc được nội dung hoặc hình ảnh từ tài liệu');
            }
            extractedText = pRes.text || '';
            if (hasImages) {
              extractedImgCount = parsedImages.length;
              parsedImages.forEach((img, imgIdx) => {
                const imgContext = img.context || (img.pageOrSlide ? `Trang/Slide ${img.pageOrSlide} - ${f.name}` : `Trích xuất từ ${f.name}`);
                newPhotos.push({
                  url: img.url,
                  caption: img.caption || (img.context ? img.context.slice(0, 120) : `Ảnh trích xuất từ ${f.name}`),
                  context: imgContext,
                  pageOrSlide: img.pageOrSlide || null,
                  sourceFile: img.sourceFile || f.name,
                  width: img.width || null,
                  height: img.height || null,
                  isFeatured: false,
                  selected: true,
                  fileName: img.fileName || `${f.name}_anh_${imgIdx + 1}.png`,
                  isAnalyzingVision: true
                });
              });
            }
          } catch (pErr) {
            throw new Error(`Không thể đọc ${f.name}: ${pErr.message}`);
          }
        }
        newFileObjs.push({
          name: f.name,
          size: (f.size / 1024).toFixed(1) + ' KB',
          type: f.type || 'document',
          text: extractedText,
          imageCount: extractedImgCount
        });
      }
    }
    setAttachedFiles(prev => {
      const base = append ? prev : [];
      const existingNames = new Set(base.map(f => f.name.toLowerCase()));
      const filteredNew = newFileObjs.filter(f => !existingNames.has(f.name.toLowerCase()));
      return [...base, ...filteredNew];
    });
    setEventPhotos(prev => {
      const base = append ? prev : [];
      const existingUrls = new Set(base.map(p => p.url));
      const existingNames = new Set(base.map(p => (p.fileName || '').toLowerCase()));
      const seenUrls = new Set();
      const seenNames = new Set();
      const filteredNew = newPhotos.filter(p => {
        const nameK = (p.fileName || '').toLowerCase();
        if (existingUrls.has(p.url) || seenUrls.has(p.url)) return false;
        if (nameK && (existingNames.has(nameK) || seenNames.has(nameK))) return false;
        seenUrls.add(p.url);
        if (nameK) seenNames.add(nameK);
        return true;
      });
      const combined = [...base, ...filteredNew];
      if (combined.length > 0 && !combined.some(p => p.isFeatured)) combined[0].isFeatured = true;
      return combined;
    });

    // Tự động phân tích ảnh đa phương thức (Multimodal AI Vision) kèm context slide/trang trong nền
    newPhotos.forEach(async (photo) => {
      try {
        const visionContext = [photo.context, title].filter(Boolean).join(' | ') || 'Công đoàn Trường Đại học Thủ Dầu Một';
        const caption = await requestVisionCaption({
          imageUrl: photo.url,
          fileName: photo.fileName,
          context: visionContext
        });
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, caption, visionError: '', isAnalyzingVision: false } : p)));
      } catch (err) {
        console.error('[Vision Caption Frontend Error]:', err);
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, visionError: err.message, isAnalyzingVision: false } : p)));
        showRollbackToast(`AI Vision lỗi (${photo.fileName}): ${err.message}`);
      }
    });

    setChatMessages(p => {
      const withoutOld = p.filter(m => m.type !== 'dossier');
      return [
        ...withoutOld,
        {
          id: Date.now(),
          sender: 'ai',
          type: 'dossier',
          fileCount: validFiles.length,
          photoCount: newPhotos.length,
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ];
    });
    return { files: newFileObjs, photos: newPhotos };
  }, [title, showRollbackToast, setAttachedFiles, setEventPhotos, setChatMessages]);

  const handleDrop = async (e) => {
    e?.preventDefault?.(); e?.stopPropagation?.(); setIsDraggingOver(false);
    try {
      if (e.dataTransfer?.items) {
        const files = await getFilesFromDataTransferItems(e.dataTransfer.items);
        if (files.length > 0) { await processFiles(files, true); return; }
      }
      if (e.dataTransfer?.files) await processFiles(e.dataTransfer.files, true);
    } catch (err) {
      showRollbackToast(err?.message || 'Không thể xử lý tệp vừa kéo thả.');
    }
  };

  const insertPhoto = (url, caption = '') => {
    if (!editorRef.current) return;
    if (editorRef.current.insertPhoto) {
      editorRef.current.insertPhoto(url, caption);
    } else {
      const html = `<figure class="image"><img width="400" height="240" src="${url}" alt="${escHtml(caption)}" /><figcaption>${escHtml(caption || 'Hình ảnh sự kiện tại Trường Đại học Thủ Dầu Một')}</figcaption></figure><p></p>`;
      document.execCommand('insertHTML', false, html);
    }
    const updated = editorRef.current.getData ? editorRef.current.getData() : (editorRef.current.innerHTML || '');
    setBodyHtml(updated);
  };

  const setFeaturedPhoto = (idx) => {
    setEventPhotos(prev => prev.map((p, i) => ({ ...p, isFeatured: i === idx })));
  };

  const removePhoto = (idx) => {
    setEventPhotos(prev => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some(p => p.isFeatured)) next[0].isFeatured = true;
      return next;
    });
  };

  const updatePhotoCaption = (idx, newCap) => {
    setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, caption: newCap } : p));
  };

  const movePhoto = (idx, direction) => {
    setEventPhotos((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const togglePhotoSelected = (idx) => {
    setEventPhotos((prev) => prev.map((p, i) => (i === idx ? { ...p, selected: p.selected === false } : p)));
  };

  const appendPhotos = useCallback((items = []) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setEventPhotos((prev) => {
      const existingUrls = new Set(prev.map((p) => p.url));
      const toAdd = items.filter((item) => item?.url && !existingUrls.has(item.url)).map((item) => ({
        selected: true,
        isFeatured: false,
        ...item
      }));
      if (toAdd.length === 0) return prev;
      const combined = [...prev, ...toAdd];
      if (!combined.some((p) => p.isFeatured)) combined[0].isFeatured = true;
      return combined;
    });
  }, [setEventPhotos]);

  const addCircularSource = useCallback(({ document: docObj, documentId = null, text = '', images = [] }) => {
    const resolvedDocId = documentId || docObj?.id || null;
    const docName = docObj?.code
      ? `${docObj.code} - ${docObj.title || 'Công văn TDMU'}`
      : (docObj?.title || `Cong_van_${resolvedDocId || Date.now()}.pdf`);
    if (text || docObj) {
      setAttachedFiles((prev) => {
        const lower = docName.toLowerCase();
        const filtered = prev.filter((f) => f.name.toLowerCase() !== lower && (!resolvedDocId || String(f.documentId || '') !== String(resolvedDocId)));
        return [
          ...filtered,
          {
            name: docName,
            size: `${Math.max(1, Math.round((text || '').length / 1024))} KB`,
            type: 'circular',
            documentId: resolvedDocId,
            text: text || ''
          }
        ];
      });
    }
    if (Array.isArray(images) && images.length > 0) {
      appendPhotos(
        images.map((img, i) => ({
          url: img.url,
          caption: img.caption || img.context || `Ảnh trích xuất từ ${docName}`,
          context: img.context || (img.pageOrSlide ? `Trang ${img.pageOrSlide} - ${docName}` : docName),
          pageOrSlide: img.pageOrSlide || null,
          sourceFile: img.sourceFile || docName,
          width: img.width || null,
          height: img.height || null,
          fileName: img.fileName || `circular_${docObj?.id || 'doc'}_${i + 1}.png`,
          selected: true,
          isFeatured: false
        }))
      );
    }
  }, [appendPhotos, setAttachedFiles]);

  const triggerAiVision = async (idx) => {
    const photo = eventPhotos[idx];
    if (!photo) return;
    setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, isAnalyzingVision: true, visionError: '' } : p));
    try {
      const caption = await requestVisionCaption({
        imageUrl: photo.url,
        fileName: photo.fileName,
        context: title || aiPrompt || 'Công đoàn Trường Đại học Thủ Dầu Một'
      });
      setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, caption, visionError: '', isAnalyzingVision: false } : p));
    } catch (e) {
      setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, visionError: e.message, isAnalyzingVision: false } : p));
      showRollbackToast(`AI Vision lỗi: ${e.message}`);
      notify(`Không thể phân tích ảnh bằng AI Vision:\n${e.message}`);
    }
  };

  const removeAttachedFile = (fileName) => {
    setAttachedFiles(prev => prev.filter(f => f.name !== fileName));
  };

  const clearAllAttachments = async () => {
    if (!await confirmAction('Bạn có chắc muốn xóa sạch toàn bộ hồ sơ tư liệu và ảnh đã nạp?')) return;
    setAttachedFiles([]);
    setEventPhotos([]);
    setChatMessages(prev => prev.filter(m => m.type !== 'dossier'));
  };

  return {
    addCircularSource,
    appendPhotos,
    clearAllAttachments,
    handleDrop,
    handlePickFolderStudio,
    insertPhoto,
    movePhoto,
    processFiles,
    removeAttachedFile,
    removePhoto,
    setFeaturedPhoto,
    togglePhotoSelected,
    triggerAiVision,
    updatePhotoCaption
  };
}
