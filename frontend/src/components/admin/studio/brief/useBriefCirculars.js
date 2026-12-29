import { useState, useEffect, useMemo } from 'react';

export default function useBriefCirculars({
  editorialBrief,
  setEditorialBrief,
  onAddCircularSource,
  showRollbackToast,
  brief,
  setBriefError
}) {
  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState('');
  const [docSearch, setDocSearch] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(editorialBrief?.documentId || '');
  const [extractingDoc, setExtractingDoc] = useState(false);
  const [extractMessage, setExtractMessage] = useState('');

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
  return {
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
  };
}
