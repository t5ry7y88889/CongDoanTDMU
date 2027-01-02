import { useState, useEffect, useCallback } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminErrorState,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge
} from './common';
import { notify, confirmAction } from '../../utils/dialog';
import { formatViDate } from '../../utils/formatDate';

const DOC_CATEGORIES = [
  { value: 'tuyentruyen', label: 'Công văn tuyên truyền' },
  { value: 'kehoach', label: 'Kế hoạch hoạt động' },
  { value: 'luat', label: 'Văn bản luật' },
  { value: 'quyetdinh', label: 'Quyết định' },
  { value: 'huongdan', label: 'Hướng dẫn nghiệp vụ' },
  { value: 'thongbao', label: 'Thông báo' }
];

const TPL_CATEGORIES = [
  { value: 'doan_vien', label: 'Đoàn viên & gia nhập' },
  { value: 'to_cong_doan', label: 'Tổ Công đoàn bộ phận' },
  { value: 'tro_cap', label: 'Chăm lo & trợ cấp' },
  { value: 'thi_dua', label: 'Thi đua & khen thưởng' },
  { value: 'tro_von', label: 'Quỹ trợ vốn' }
];

const VALIDITY_OPTIONS = [
  { value: 'all', label: 'Tất cả hiệu lực' },
  { value: 'con_hieu_luc', label: 'Còn hiệu lực' },
  { value: 'het_hieu_luc', label: 'Hết hiệu lực' }
];

const DOC_CAT_LABELS = Object.fromEntries(DOC_CATEGORIES.map((c) => [c.value, c.label]));
const TPL_CAT_LABELS = Object.fromEntries(TPL_CATEGORIES.map((c) => [c.value, c.label]));

const EMPTY_DOC_FORM = () => ({
  so_hieu: '',
  tieu_de: '',
  loai_van_ban: 'kehoach',
  co_quan_ban_hanh: 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một',
  ngay_ban_hanh: new Date().toISOString().split('T')[0],
  nguoi_ky: '',
  hieu_luc: 'con_hieu_luc',
  file_url: '',
  fileBase64: '',
  fileName: ''
});

const EMPTY_TPL_FORM = () => ({
  code: '',
  title: '',
  category: 'doan_vien',
  description: '',
  file_url: '',
  fileBase64: '',
  fileName: ''
});

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

function getFileNameFromUrl(url) {
  if (!url) return '';
  const cleaned = String(url).split('?')[0].replace(/\\/g, '/');
  return cleaned.split('/').pop() || '';
}

function isPdfFile(url, fileType) {
  const ext = String(fileType || '').toLowerCase();
  if (ext === 'pdf') return true;
  return String(url || '').toLowerCase().split('?')[0].endsWith('.pdf');
}

function normalizeVietnameseDateToIso(rawDate) {
  if (!rawDate) return '';
  const s = String(rawDate).trim();
  const vnMatch = s.match(/(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (vnMatch) {
    const d = vnMatch[1].padStart(2, '0');
    const m = vnMatch[2].padStart(2, '0');
    return `${vnMatch[3]}-${m}-${d}`;
  }
  const slashMatch = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (slashMatch) {
    const d = slashMatch[1].padStart(2, '0');
    const m = slashMatch[2].padStart(2, '0');
    return `${slashMatch[3]}-${m}-${d}`;
  }
  const isoMatch = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  return '';
}

function extractDocumentMetadata(parsed, fileName) {
  const rawText = String(parsed?.text || parsed?.markdown || '').trim();
  const meta = parsed?.metadata || {};
  const result = {
    so_hieu: '',
    tieu_de: '',
    ngay_ban_hanh: '',
    loai_van_ban: '',
    nguoi_ky: ''
  };

  // 1. Số hiệu văn bản
  const soPatterns = [
    /Số\s*[:.]?\s*([0-9A-Za-zÀ-ỹĐđ./_-]{1,24}\/[A-Za-zÀ-ỹĐđ0-9._-]{2,24})/i,
    /\b(\d{1,4}\s*\/\s*[A-ZĐ]{1,6}(?:-[A-ZĐa-zđ0-9]{1,10}){0,3})\b/
  ];
  for (const rx of soPatterns) {
    const m = rawText.match(rx);
    if (m && m[1]) {
      result.so_hieu = m[1].replace(/\s+/g, '');
      break;
    }
  }

  // 2. Ngày ban hành
  const vnDateInText = rawText.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (vnDateInText) {
    result.ngay_ban_hanh = `${vnDateInText[3]}-${vnDateInText[2].padStart(2, '0')}-${vnDateInText[1].padStart(2, '0')}`;
  } else if (Array.isArray(meta.dates) && meta.dates.length > 0) {
    for (const d of meta.dates) {
      const iso = normalizeVietnameseDateToIso(d);
      if (iso) {
        result.ngay_ban_hanh = iso;
        break;
      }
    }
  }

  // 3. Phân loại văn bản
  const upperHead = rawText.slice(0, 1200).toUpperCase();
  const upperSo = result.so_hieu.toUpperCase();
  if (upperSo.includes('KH-') || upperSo.includes('/KH') || upperHead.includes('KẾ HOẠCH')) {
    result.loai_van_ban = 'kehoach';
  } else if (upperSo.includes('QĐ-') || upperSo.includes('/QĐ') || upperHead.includes('QUYẾT ĐỊNH')) {
    result.loai_van_ban = 'quyetdinh';
  } else if (upperSo.includes('HD-') || upperSo.includes('/HD') || upperHead.includes('HƯỚNG DẪN')) {
    result.loai_van_ban = 'huongdan';
  } else if (upperSo.includes('TB-') || upperSo.includes('/TB') || upperHead.includes('THÔNG BÁO')) {
    result.loai_van_ban = 'thongbao';
  } else if (upperHead.includes('LUẬT') || upperHead.includes('NGHỊ ĐỊNH') || upperHead.includes('THÔNG TƯ')) {
    result.loai_van_ban = 'luat';
  }

  // 4. Trích yếu / Tiêu đề
  const vvMatch = rawText.match(/(?:V\/v|Về việc)\s*[:.]?\s*([^\n]{8,240})/i);
  if (vvMatch && vvMatch[1]) {
    result.tieu_de = vvMatch[1].replace(/\s+/g, ' ').trim();
  } else {
    const lines = rawText
      .split('\n')
      .map((l) => l.replace(/^[#*\-\s]+/, '').trim())
      .filter((l) => l.length >= 10 && l.length <= 240);

    const skipPattern = /^(CỘNG HÒA|ĐỘC LẬP|LIÊN ĐOÀN|TỔNG LIÊN ĐOÀN|CÔNG ĐOÀN TRƯỜNG|TRƯỜNG ĐẠI HỌC|BAN CHẤP HÀNH|BAN THƯỜNG VỤ|SỐ\s*:|BÌNH DƯƠNG|THỦ DẦU MỘT|TP\.?\s*HỒ CHÍ MINH)/i;
    const typeHeaderIdx = lines.findIndex((l) => /^(KẾ HOẠCH|QUYẾT ĐỊNH|THÔNG BÁO|HƯỚNG DẪN|CÔNG VĂN|NGHỊ QUYẾT|BÁO CÁO)\b/i.test(l));
    if (typeHeaderIdx >= 0) {
      const headLine = lines[typeHeaderIdx];
      const nextLine = lines[typeHeaderIdx + 1] || '';
      if (headLine.length < 28 && nextLine && !skipPattern.test(nextLine)) {
        result.tieu_de = `${headLine} ${nextLine}`.replace(/\s+/g, ' ').trim();
      } else {
        result.tieu_de = headLine;
      }
    } else {
      const candidate = lines.find((l) => !skipPattern.test(l));
      if (candidate) result.tieu_de = candidate;
    }
  }

  if (!result.tieu_de && fileName) {
    result.tieu_de = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  }

  if (Array.isArray(meta.signers) && meta.signers.length > 0) {
    result.nguoi_ky = String(meta.signers[0]).trim();
  }

  return result;
}

export default function QuanLyKhoVanBan({ initialTab = 'documents' }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  if (initialTab && initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }

  const [documents, setDocuments] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [docCategoryFilter, setDocCategoryFilter] = useState('all');
  const [validityFilter, setValidityFilter] = useState('all');
  const [tplCategoryFilter, setTplCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingDoc, setEditingDoc] = useState(null);
  const [editingTpl, setEditingTpl] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [saving, setSaving] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');

  const [knowledgeStatus, setKnowledgeStatus] = useState(null);
  const [reindexing, setReindexing] = useState(false);

  const [formDoc, setFormDoc] = useState(EMPTY_DOC_FORM);
  const [formTpl, setFormTpl] = useState(EMPTY_TPL_FORM);

  const loadKnowledgeStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/ai/knowledge/status');
      if (!response.ok) return;
      const res = await response.json();
      if (res.success && res.data) {
        setKnowledgeStatus(res.data);
      }
    } catch {
      // Optional AI telemetry strip: fail quietly if AI service unavailable
    }
  }, []);

  const loadAllData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setFetchError('');
    try {
      const [docsRes, tplsRes] = await Promise.all([
        fetch('/api/documents'),
        fetch('/api/templates')
      ]);
      if (!docsRes.ok || !tplsRes.ok) {
        throw new Error(`HTTP ${!docsRes.ok ? docsRes.status : tplsRes.status}`);
      }
      const [docsJson, tplsJson] = await Promise.all([docsRes.json(), tplsRes.json()]);
      if (!docsJson.success || !tplsJson.success) {
        throw new Error(docsJson.error || tplsJson.error || 'Không thể tải dữ liệu kho văn bản.');
      }
      setDocuments(Array.isArray(docsJson.data) ? docsJson.data : []);
      setTemplates(Array.isArray(tplsJson.data) ? tplsJson.data : []);
    } catch (err) {
      console.error('Lỗi nạp kho văn bản:', err);
      setFetchError('Không thể tải dữ liệu kho văn bản và biểu mẫu từ máy chủ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAllData(false);
      loadKnowledgeStatus();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAllData, loadKnowledgeStatus]);

  const handleReindexKnowledge = async () => {
    setReindexing(true);
    try {
      const response = await fetch('/api/ai/knowledge/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ withEmbeddings: true })
      });
      const res = await response.json().catch(() => ({}));
      if (!response.ok || !res.success) {
        notify('Lỗi đồng bộ AI: ' + (res.error || res.message || `HTTP ${response.status}`));
        return;
      }
      await loadKnowledgeStatus();
      notify('Đã đồng bộ kho văn bản vào chỉ mục tri thức AI thành công.');
    } catch (err) {
      notify('Lỗi kết nối khi đồng bộ AI: ' + err.message);
    } finally {
      setReindexing(false);
    }
  };

  const openAddDoc = () => {
    setFormDoc(EMPTY_DOC_FORM());
    setExtractNote('');
    setEditingDoc({});
  };

  const openEditDoc = (doc) => {
    setFormDoc({
      so_hieu: doc.so_hieu || '',
      tieu_de: doc.tieu_de || '',
      loai_van_ban: doc.loai_van_ban || 'tuyentruyen',
      co_quan_ban_hanh: doc.co_quan_ban_hanh || 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một',
      ngay_ban_hanh: (doc.ngay_ban_hanh || '').split('T')[0] || new Date().toISOString().split('T')[0],
      nguoi_ky: doc.nguoi_ky || '',
      hieu_luc: doc.hieu_luc || 'con_hieu_luc',
      file_url: doc.file_url || '',
      fileBase64: '',
      fileName: ''
    });
    setExtractNote('');
    setEditingDoc(doc);
  };

  const handleDocFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtractNote('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormDoc((prev) => ({ ...prev, fileBase64: dataUrl, fileName: file.name }));
    } catch (err) {
      notify(err.message);
    }
  };

  const handleAutoExtractDoc = async () => {
    if (!formDoc.fileBase64 || !formDoc.fileName) {
      notify('Vui lòng chọn tệp PDF hoặc DOCX trước khi trích xuất.');
      return;
    }
    setExtracting(true);
    setExtractNote('');
    try {
      const response = await fetch('/api/documents/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: formDoc.fileBase64,
          fileName: formDoc.fileName
        })
      });
      const res = await response.json().catch(() => ({}));
      if (!response.ok || !res.success) {
        throw new Error(res.error || 'Không thể phân tích tệp tài liệu.');
      }

      const extracted = extractDocumentMetadata(res, formDoc.fileName);
      const detectedLabels = [];
      if (extracted.so_hieu) detectedLabels.push('số hiệu');
      if (extracted.tieu_de) detectedLabels.push('trích yếu');
      if (extracted.ngay_ban_hanh) detectedLabels.push('ngày ban hành');

      setFormDoc((prev) => ({
        ...prev,
        so_hieu: extracted.so_hieu || prev.so_hieu,
        tieu_de: extracted.tieu_de || prev.tieu_de,
        ngay_ban_hanh: extracted.ngay_ban_hanh || prev.ngay_ban_hanh,
        loai_van_ban: extracted.loai_van_ban || prev.loai_van_ban,
        nguoi_ky: prev.nguoi_ky || extracted.nguoi_ky
      }));

      if (detectedLabels.length > 0) {
        setExtractNote(`Đã tự điền: ${detectedLabels.join(', ')}. Vui lòng kiểm tra lại trước khi lưu.`);
      } else {
        setExtractNote('Đã đọc tệp nhưng không nhận diện rõ số hiệu hoặc ngày ban hành. Vui lòng nhập thủ công.');
      }
    } catch (err) {
      setExtractNote('Không thể tự trích xuất: ' + err.message);
    } finally {
      setExtracting(false);
    }
  };

  const saveDoc = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(editingDoc && editingDoc.id);
      const url = isEdit ? `/api/documents/${editingDoc.id}` : '/api/documents';
      const method = isEdit ? 'PUT' : 'POST';
      const payload = {
        so_hieu: formDoc.so_hieu.trim(),
        tieu_de: formDoc.tieu_de.trim(),
        loai_van_ban: formDoc.loai_van_ban,
        co_quan_ban_hanh: formDoc.co_quan_ban_hanh.trim(),
        ngay_ban_hanh: formDoc.ngay_ban_hanh,
        nguoi_ky: formDoc.nguoi_ky.trim(),
        hieu_luc: formDoc.hieu_luc
      };
      if (formDoc.fileBase64 && formDoc.fileName) {
        payload.fileBase64 = formDoc.fileBase64;
        payload.fileName = formDoc.fileName;
      } else if (formDoc.file_url.trim()) {
        payload.file_url = formDoc.file_url.trim();
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(isEdit ? 'Đã cập nhật văn bản.' : 'Đã thêm văn bản mới.');
        setEditingDoc(null);
        await loadAllData(false);
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu văn bản.'));
      }
    } catch (err) {
      notify('Lỗi: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleDocValidity = async (doc) => {
    const nextStatus = doc.hieu_luc === 'het_hieu_luc' ? 'con_hieu_luc' : 'het_hieu_luc';
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hieu_luc: nextStatus })
      }).then((r) => r.json());
      if (res.success) {
        setDocuments((prev) =>
          prev.map((d) => (d.id === doc.id ? { ...d, hieu_luc: nextStatus } : d))
        );
        notify(nextStatus === 'het_hieu_luc' ? 'Đã chuyển văn bản sang trạng thái hết hiệu lực.' : 'Đã khôi phục trạng thái còn hiệu lực.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể cập nhật hiệu lực văn bản.'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  const deleteDoc = async (id, title) => {
    if (!(await confirmAction(`Bạn có chắc muốn xóa văn bản "${title}"?`))) return;
    try {
      const res = await fetch(`/api/documents/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
        notify('Đã xóa văn bản.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa văn bản.'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  const openAddTpl = () => {
    setFormTpl(EMPTY_TPL_FORM());
    setEditingTpl({});
  };

  const openEditTpl = (tpl) => {
    setFormTpl({
      code: tpl.code || '',
      title: tpl.title || '',
      category: TPL_CAT_LABELS[tpl.category] ? tpl.category : 'doan_vien',
      description: tpl.description || '',
      file_url: tpl.file_url || '',
      fileBase64: '',
      fileName: ''
    });
    setEditingTpl(tpl);
  };

  const handleTplFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormTpl((prev) => ({ ...prev, fileBase64: dataUrl, fileName: file.name }));
    } catch (err) {
      notify(err.message);
    }
  };

  const saveTpl = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(editingTpl && editingTpl.id);
      const url = isEdit ? `/api/templates/${editingTpl.id}` : '/api/templates';
      const method = isEdit ? 'PUT' : 'POST';
      const payload = {
        code: formTpl.code.trim(),
        title: formTpl.title.trim(),
        category: formTpl.category,
        description: formTpl.description.trim()
      };
      if (formTpl.fileBase64 && formTpl.fileName) {
        payload.fileBase64 = formTpl.fileBase64;
        payload.fileName = formTpl.fileName;
      } else if (formTpl.file_url.trim()) {
        payload.file_url = formTpl.file_url.trim();
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(isEdit ? 'Đã cập nhật biểu mẫu.' : 'Đã thêm biểu mẫu mới.');
        setEditingTpl(null);
        await loadAllData(false);
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu biểu mẫu.'));
      }
    } catch (err) {
      notify('Lỗi: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteTpl = async (id, title) => {
    if (!(await confirmAction(`Bạn có chắc muốn xóa biểu mẫu "${title}"?`))) return;
    try {
      const res = await fetch(`/api/templates/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
        notify('Đã xóa biểu mẫu.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa biểu mẫu.'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  const filteredDocuments = documents.filter((d) => {
    const matchCategory = docCategoryFilter === 'all' || d.loai_van_ban === docCategoryFilter;
    const statusVal = d.hieu_luc || 'con_hieu_luc';
    const matchValidity = validityFilter === 'all' || statusVal === validityFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = !q ||
      (d.so_hieu || '').toLowerCase().includes(q) ||
      (d.tieu_de || '').toLowerCase().includes(q) ||
      (d.nguoi_ky || '').toLowerCase().includes(q) ||
      (d.co_quan_ban_hanh || '').toLowerCase().includes(q);
    return matchCategory && matchValidity && matchSearch;
  });

  const filteredTemplates = templates.filter((t) => {
    const matchCategory = tplCategoryFilter === 'all' || t.category === tplCategoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = !q ||
      (t.code || '').toLowerCase().includes(q) ||
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  const activeDocCount = documents.filter((d) => (d.hieu_luc || 'con_hieu_luc') !== 'het_hieu_luc').length;

  const getDocCategoryBadgeStyle = (cat) => {
    if (cat === 'luat' || cat === 'quyetdinh') {
      return { background: '#EAF2FB', color: '#0F3D6E', border: '1px solid #BFDBFE' };
    }
    if (cat === 'kehoach') {
      return { background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE' };
    }
    return { background: '#F4F7FB', color: '#334155', border: '1px solid #DCE6F2' };
  };

  const openDocPreview = (doc) => {
    setPreviewItem({
      title: doc.tieu_de || doc.so_hieu || 'Xem trước văn bản',
      subtitle: `${doc.so_hieu || 'Văn bản'} · ${getFileNameFromUrl(doc.file_url) || 'Tệp đính kèm'}`,
      inlineUrl: `/api/documents/download/${doc.id}?inline=1`,
      downloadUrl: `/api/documents/download/${doc.id}`,
      isPdf: isPdfFile(doc.file_url)
    });
  };

  const openTplPreview = (tpl) => {
    setPreviewItem({
      title: tpl.title || tpl.code || 'Xem trước biểu mẫu',
      subtitle: `${tpl.code || 'Biểu mẫu'} · ${getFileNameFromUrl(tpl.file_url) || 'Tệp đính kèm'}`,
      inlineUrl: `/api/templates/download/${tpl.id}?inline=1`,
      downloadUrl: `/api/templates/download/${tpl.id}`,
      isPdf: isPdfFile(tpl.file_url, tpl.file_type)
    });
  };

  const totalAiChunks = knowledgeStatus?.totalChunks ?? null;
  const docAiChunks = knowledgeStatus?.bySource?.document ?? knowledgeStatus?.bySource?.documents ?? null;

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Quản lý kho văn bản và biểu mẫu"
          subtitle="Quản trị văn bản chỉ đạo điều hành, nghị quyết, kế hoạch và biểu mẫu nghiệp vụ cho đoàn viên tải về."
          actions={(
            <>
              <button
                type="button"
                onClick={() => {
                  loadAllData(true);
                  loadKnowledgeStatus();
                }}
                className="admin-btn admin-btn--secondary"
              >
                <i className="fa-solid fa-rotate" aria-hidden="true" />
                <span>Làm mới</span>
              </button>
              <button
                type="button"
                onClick={activeTab === 'documents' ? openAddDoc : openAddTpl}
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-plus" aria-hidden="true" />
                <span>{activeTab === 'documents' ? 'Thêm văn bản' : 'Thêm biểu mẫu'}</span>
              </button>
            </>
          )}
        />

        <div className="admin-ledger-strip" aria-label="Thống kê kho văn bản và biểu mẫu">
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Văn bản chỉ đạo</span>
            <span className="admin-ledger-value" style={{ color: '#154E8A' }}>{documents.length}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Đang còn hiệu lực</span>
            <span className="admin-ledger-value" style={{ color: '#15803D' }}>{activeDocCount}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Biểu mẫu nghiệp vụ</span>
            <span className="admin-ledger-value">{templates.length}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Tổng tài liệu lưu trữ</span>
            <span className="admin-ledger-value">{documents.length + templates.length}</span>
          </div>
        </div>

        {/* AI Knowledge Base Sync Strip */}
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #DCE6F2',
            borderRadius: '8px',
            padding: '10px 16px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '13px', color: '#1E293B' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#EAF2FB',
                color: '#154E8A',
                border: '1px solid #BFDBFE',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              <i className="fa-solid fa-database" aria-hidden="true" />
              <span>Chỉ mục tri thức AI</span>
            </span>
            <span style={{ color: '#475569' }}>
              {totalAiChunks !== null ? (
                <>
                  Đang lập chỉ mục <strong style={{ color: '#0F3D6E', fontVariantNumeric: 'tabular-nums' }}>{totalAiChunks}</strong> đoạn tri thức
                  {docAiChunks !== null ? ` (${docAiChunks} từ văn bản)` : ''}
                  {knowledgeStatus?.lastUpdatedAt ? ` · Cập nhật: ${new Date(knowledgeStatus.lastUpdatedAt).toLocaleString('vi-VN')}` : ''}
                </>
              ) : (
                'Sẵn sàng đồng bộ văn bản mới vào kho tri thức trợ lý AI.'
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={handleReindexKnowledge}
            disabled={reindexing}
            className="admin-btn admin-btn--secondary admin-btn--sm"
          >
            <i className={reindexing ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-arrows-rotate'} aria-hidden="true" />
            <span>{reindexing ? 'Đang đồng bộ AI...' : 'Đồng bộ AI'}</span>
          </button>
        </div>

        {/* Main View Tabs + Search */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => { setActiveTab('documents'); setSearchQuery(''); }}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: activeTab === 'documents' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                background: activeTab === 'documents' ? '#154E8A' : '#FFFFFF',
                color: activeTab === 'documents' ? '#FFFFFF' : '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-file-pdf" style={{ color: activeTab === 'documents' ? '#EAF2FB' : '#526277' }} aria-hidden="true" />
              <span>Kho văn bản chỉ đạo</span>
              <span style={{
                background: activeTab === 'documents' ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                color: activeTab === 'documents' ? '#FFFFFF' : '#154E8A',
                border: activeTab === 'documents' ? '1px solid rgba(255,255,255,0.22)' : '1px solid #DCE6F2',
                padding: '1px 7px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                fontVariantNumeric: 'tabular-nums'
              }}>
                {documents.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('templates'); setSearchQuery(''); }}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: activeTab === 'templates' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                background: activeTab === 'templates' ? '#154E8A' : '#FFFFFF',
                color: activeTab === 'templates' ? '#FFFFFF' : '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-file-word" style={{ color: activeTab === 'templates' ? '#EAF2FB' : '#526277' }} aria-hidden="true" />
              <span>Biểu mẫu nghiệp vụ</span>
              <span style={{
                background: activeTab === 'templates' ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                color: activeTab === 'templates' ? '#FFFFFF' : '#154E8A',
                border: activeTab === 'templates' ? '1px solid rgba(255,255,255,0.22)' : '1px solid #DCE6F2',
                padding: '1px 7px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                fontVariantNumeric: 'tabular-nums'
              }}>
                {templates.length}
              </span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {activeTab === 'documents' && (
              <select
                aria-label="Lọc văn bản theo trạng thái hiệu lực"
                value={validityFilter}
                onChange={(e) => setValidityFilter(e.target.value)}
                className="admin-select"
                style={{ width: 'auto', minWidth: '160px', minHeight: '36px', padding: '6px 10px', fontSize: '13px' }}
              >
                {VALIDITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            )}

            <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
              <i
                className="fa-solid fa-magnifying-glass"
                aria-hidden="true"
                style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#526277', fontSize: '12px' }}
              />
              <input
                type="text"
                aria-label={activeTab === 'documents' ? 'Tìm kiếm văn bản theo số hiệu, trích yếu, người ký' : 'Tìm kiếm biểu mẫu theo mã hiệu, tên biểu mẫu'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'documents' ? 'Tìm số hiệu, trích yếu, người ký...' : 'Tìm mã hiệu, tên biểu mẫu...'}
                style={{
                  width: '100%',
                  height: '36px',
                  padding: '6px 30px 6px 32px',
                  border: '1px solid #94A3B8',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: '#1E293B',
                  background: '#FFFFFF',
                  boxSizing: 'border-box'
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#526277', cursor: 'pointer', padding: '2px' }}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {fetchError && !loading ? (
          <AdminErrorState
            title="Không thể tải kho văn bản và biểu mẫu"
            message={fetchError}
            onRetry={() => loadAllData(true)}
            retryLabel="Thử tải lại"
          />
        ) : activeTab === 'documents' ? (
          <div className="admin-panel" style={{ borderRadius: '8px', border: '1px solid #DCE6F2', boxShadow: 'none' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid #DCE6F2', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <h2 className="admin-panel-title">Danh sách văn bản chỉ đạo và điều hành</h2>
                <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                  Hiển thị {filteredDocuments.length} / {documents.length} văn bản
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="tablist" aria-label="Lọc văn bản theo phân loại">
                <button
                  type="button"
                  role="tab"
                  aria-selected={docCategoryFilter === 'all'}
                  onClick={() => setDocCategoryFilter('all')}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '6px',
                    border: docCategoryFilter === 'all' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                    background: docCategoryFilter === 'all' ? '#154E8A' : '#F4F7FB',
                    color: docCategoryFilter === 'all' ? '#FFFFFF' : '#475569',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Tất cả ({documents.length})
                </button>
                {DOC_CATEGORIES.map((cat) => {
                  const count = documents.filter((d) => d.loai_van_ban === cat.value).length;
                  const isActive = docCategoryFilter === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setDocCategoryFilter(cat.value)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '6px',
                        border: isActive ? '1px solid #154E8A' : '1px solid #DCE6F2',
                        background: isActive ? '#EAF2FB' : '#F4F7FB',
                        color: isActive ? '#154E8A' : '#475569',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {loading ? (
              <div style={{ padding: '20px' }}>
                <AdminLoadingState message="Đang tải kho văn bản..." rows={4} />
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div style={{ padding: '20px' }}>
                <AdminEmptyState
                  title="Không tìm thấy văn bản nào"
                  description="Chưa có văn bản phù hợp với bộ lọc hoặc từ khóa hiện tại."
                  actionLabel={documents.length === 0 ? 'Thêm văn bản đầu tiên' : undefined}
                  onAction={documents.length === 0 ? openAddDoc : undefined}
                />
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12px', fontWeight: '600' }}>
                      <th style={{ padding: '12px 14px', width: '135px', whiteSpace: 'nowrap' }}>Số hiệu</th>
                      <th style={{ padding: '12px 14px', minWidth: '250px' }}>Trích yếu &amp; hiệu lực</th>
                      <th style={{ padding: '12px 14px', width: '175px', whiteSpace: 'nowrap' }}>Phân loại</th>
                      <th style={{ padding: '12px 14px', width: '120px', whiteSpace: 'nowrap' }}>Ngày ban hành</th>
                      <th style={{ padding: '12px 14px', width: '155px', whiteSpace: 'nowrap' }}>Người ký</th>
                      <th style={{ padding: '12px 14px', width: '165px', whiteSpace: 'nowrap' }}>Tệp &amp; lượt tải</th>
                      <th style={{ padding: '12px 14px', width: '80px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocuments.map((d, i) => {
                      const catStyle = getDocCategoryBadgeStyle(d.loai_van_ban);
                      const isExpired = d.hieu_luc === 'het_hieu_luc';
                      const downloads = Number(d.luot_tai ?? d.LuotTai ?? 0);
                      const fileSize = d.dung_luong || d.DungLuong || '';
                      const hasFile = Boolean(d.id && (d.file_url || d.FileUrl));
                      return (
                        <tr key={d.id || i} style={{ borderBottom: '1px solid #DCE6F2' }}>
                          <td style={{ padding: '12px 14px', fontWeight: '600', color: '#154E8A', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)' }}>
                            {d.so_hieu}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: '600', color: '#1E293B', lineHeight: 1.45 }}>{d.tieu_de}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '5px' }}>
                              <AdminStatusBadge tone={isExpired ? 'danger' : 'success'}>
                                {isExpired ? 'Hết hiệu lực' : 'Còn hiệu lực'}
                              </AdminStatusBadge>
                              {d.co_quan_ban_hanh && (
                                <span style={{ fontSize: '12px', color: '#526277' }}>{d.co_quan_ban_hanh}</span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              fontWeight: '600',
                              whiteSpace: 'nowrap',
                              background: catStyle.background,
                              color: catStyle.color,
                              border: catStyle.border
                            }}>
                              {d.loai_van_ban_ten || DOC_CAT_LABELS[d.loai_van_ban] || d.loai_van_ban}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: '#526277', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}>
                            {formatViDate(d.ngay_ban_hanh)}
                          </td>
                          <td style={{ padding: '12px 14px', color: '#334155' }}>
                            {d.nguoi_ky || 'Chưa cập nhật'}
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              {hasFile && (
                                <button
                                  type="button"
                                  onClick={() => openDocPreview(d)}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                  style={{ minHeight: '28px', padding: '0 8px', fontSize: '12px' }}
                                >
                                  <i className="fa-regular fa-eye" aria-hidden="true" />
                                  <span>Xem trước</span>
                                </button>
                              )}
                              <a
                                href={`/api/documents/download/${d.id}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: '#154E8A', fontWeight: '600', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <i className="fa-solid fa-download" style={{ fontSize: '12px' }} aria-hidden="true" />
                                <span>Tải</span>
                              </a>
                            </div>
                            <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                              {fileSize ? `${fileSize} · ` : ''}{downloads} lượt tải
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <RowActionMenu
                              label={`Tác vụ văn bản ${d.so_hieu}`}
                              items={[
                                ...(hasFile ? [{
                                  label: 'Xem trước tệp',
                                  icon: 'fa-regular fa-eye',
                                  iconColor: '#154E8A',
                                  onClick: () => openDocPreview(d)
                                }] : []),
                                {
                                  label: 'Chỉnh sửa',
                                  icon: 'fa-solid fa-pen',
                                  iconColor: '#154E8A',
                                  onClick: () => openEditDoc(d)
                                },
                                {
                                  label: isExpired ? 'Khôi phục hiệu lực' : 'Đánh dấu hết hiệu lực',
                                  icon: isExpired ? 'fa-solid fa-rotate-left' : 'fa-solid fa-ban',
                                  iconColor: isExpired ? '#15803D' : '#475569',
                                  onClick: () => toggleDocValidity(d)
                                },
                                {
                                  label: 'Tải tệp văn bản',
                                  icon: 'fa-solid fa-download',
                                  iconColor: '#475569',
                                  href: `/api/documents/download/${d.id}`,
                                  external: true
                                },
                                { divider: true },
                                {
                                  label: 'Xóa văn bản',
                                  icon: 'fa-solid fa-trash',
                                  danger: true,
                                  onClick: () => deleteDoc(d.id, d.tieu_de)
                                }
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="admin-panel" style={{ borderRadius: '8px', border: '1px solid #DCE6F2', boxShadow: 'none' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid #DCE6F2', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <h2 className="admin-panel-title">Danh sách biểu mẫu nghiệp vụ</h2>
                <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                  Hiển thị {filteredTemplates.length} / {templates.length} biểu mẫu
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="tablist" aria-label="Lọc biểu mẫu theo chuyên mục">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tplCategoryFilter === 'all'}
                  onClick={() => setTplCategoryFilter('all')}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '6px',
                    border: tplCategoryFilter === 'all' ? '1px solid #154E8A' : '1px solid #DCE6F2',
                    background: tplCategoryFilter === 'all' ? '#154E8A' : '#F4F7FB',
                    color: tplCategoryFilter === 'all' ? '#FFFFFF' : '#475569',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Tất cả ({templates.length})
                </button>
                {TPL_CATEGORIES.map((cat) => {
                  const count = templates.filter((t) => t.category === cat.value).length;
                  const isActive = tplCategoryFilter === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setTplCategoryFilter(cat.value)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '6px',
                        border: isActive ? '1px solid #154E8A' : '1px solid #DCE6F2',
                        background: isActive ? '#EAF2FB' : '#F4F7FB',
                        color: isActive ? '#154E8A' : '#475569',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {loading ? (
              <div style={{ padding: '20px' }}>
                <AdminLoadingState message="Đang tải kho biểu mẫu..." rows={4} />
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div style={{ padding: '20px' }}>
                <AdminEmptyState
                  title="Không tìm thấy biểu mẫu nào"
                  description="Chưa có biểu mẫu phù hợp với bộ lọc hoặc từ khóa hiện tại."
                  actionLabel={templates.length === 0 ? 'Thêm biểu mẫu đầu tiên' : undefined}
                  onAction={templates.length === 0 ? openAddTpl : undefined}
                />
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12px', fontWeight: '600' }}>
                      <th style={{ padding: '12px 14px', width: '125px', whiteSpace: 'nowrap' }}>Mã hiệu</th>
                      <th style={{ padding: '12px 14px', minWidth: '250px' }}>Tên biểu mẫu</th>
                      <th style={{ padding: '12px 14px', width: '195px', whiteSpace: 'nowrap' }}>Chuyên mục</th>
                      <th style={{ padding: '12px 14px', width: '175px', whiteSpace: 'nowrap' }}>Tệp &amp; lượt tải</th>
                      <th style={{ padding: '12px 14px', width: '80px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTemplates.map((t, i) => {
                      const downloads = Number(t.downloads_count ?? t.LuotTai ?? 0);
                      const fileSize = t.file_size || t.DungLuong || '';
                      const hasFile = Boolean(t.id && t.file_url);
                      return (
                        <tr key={t.id || i} style={{ borderBottom: '1px solid #DCE6F2' }}>
                          <td style={{ padding: '12px 14px', fontWeight: '600', color: '#154E8A', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)' }}>
                            {t.code}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: '600', color: '#1E293B', lineHeight: 1.4 }}>{t.title}</div>
                            {t.description && (
                              <div style={{ fontSize: '12px', color: '#526277', marginTop: '3px' }}>{t.description}</div>
                            )}
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '4px',
                              fontSize: '12px',
                              fontWeight: '600',
                              whiteSpace: 'nowrap',
                              background: '#F4F7FB',
                              color: '#334155',
                              border: '1px solid #DCE6F2'
                            }}>
                              {t.categoryName || TPL_CAT_LABELS[t.category] || t.category}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              {hasFile && (
                                <button
                                  type="button"
                                  onClick={() => openTplPreview(t)}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                  style={{ minHeight: '28px', padding: '0 8px', fontSize: '12px' }}
                                >
                                  <i className="fa-regular fa-eye" aria-hidden="true" />
                                  <span>Xem trước</span>
                                </button>
                              )}
                              <a
                                href={`/api/templates/download/${t.id}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: '#154E8A', fontWeight: '600', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <i className="fa-solid fa-download" style={{ fontSize: '12px' }} aria-hidden="true" />
                                <span>Tải</span>
                              </a>
                            </div>
                            <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                              {fileSize ? `${fileSize} · ` : ''}{downloads} lượt tải
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <RowActionMenu
                              label={`Tác vụ biểu mẫu ${t.title}`}
                              items={[
                                ...(hasFile ? [{
                                  label: 'Xem trước tệp',
                                  icon: 'fa-regular fa-eye',
                                  iconColor: '#154E8A',
                                  onClick: () => openTplPreview(t)
                                }] : []),
                                {
                                  label: 'Chỉnh sửa',
                                  icon: 'fa-solid fa-pen',
                                  iconColor: '#154E8A',
                                  onClick: () => openEditTpl(t)
                                },
                                {
                                  label: 'Tải tệp biểu mẫu',
                                  icon: 'fa-solid fa-download',
                                  iconColor: '#475569',
                                  href: `/api/templates/download/${t.id}`,
                                  external: true
                                },
                                { divider: true },
                                {
                                  label: 'Xóa biểu mẫu',
                                  icon: 'fa-solid fa-trash',
                                  danger: true,
                                  onClick: () => deleteTpl(t.id, t.title)
                                }
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* MODAL THÊM / SỬA VĂN BẢN (UPLOAD-FIRST + AUTO-EXTRACT) */}
      <AdminModal
        isOpen={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title={editingDoc?.id ? 'Chỉnh sửa văn bản chỉ đạo' : 'Thêm văn bản chỉ đạo mới'}
        subtitle="Tải tệp PDF hoặc DOCX trước để hệ thống hỗ trợ tự nhận diện số hiệu, trích yếu và ngày ban hành."
        width={620}
        footer={(
          <>
            <button type="button" onClick={() => setEditingDoc(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="doc-editor-form" disabled={saving} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : 'Lưu văn bản'}
            </button>
          </>
        )}
      >
        <form id="doc-editor-form" onSubmit={saveDoc} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Upload-first dropzone */}
          <div style={{ background: '#F4F7FB', border: '1px dashed #94A3B8', borderRadius: '8px', padding: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: '600', color: '#1E293B' }}>
                  Tệp văn bản đính kèm (PDF, DOCX, XLSX)
                </div>
                <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px' }}>
                  {formDoc.fileName
                    ? `Tệp mới đã chọn: ${formDoc.fileName}`
                    : formDoc.file_url
                      ? `Tệp hiện tại: ${getFileNameFromUrl(formDoc.file_url)}`
                      : 'Chọn tệp từ máy tính để đính kèm và tự trích xuất thông tin.'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  id="docFileUpload"
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                  onChange={handleDocFileChange}
                  className="sr-only admin-image-field__file-input"
                />
                <label htmlFor="docFileUpload" className="admin-btn admin-btn--secondary admin-btn--sm admin-image-field__upload-label">
                  <i className="fa-solid fa-upload" aria-hidden="true" />
                  <span>{formDoc.fileName ? 'Đổi tệp khác' : 'Chọn tệp từ máy'}</span>
                </label>
                {formDoc.fileBase64 && formDoc.fileName && (
                  <button
                    type="button"
                    onClick={handleAutoExtractDoc}
                    disabled={extracting}
                    className="admin-btn admin-btn--primary admin-btn--sm"
                  >
                    <i className={extracting ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-file-import'} aria-hidden="true" />
                    <span>{extracting ? 'Đang trích xuất...' : 'Tự trích xuất số hiệu & tiêu đề'}</span>
                  </button>
                )}
              </div>
            </div>
            {extractNote && (
              <div style={{ marginTop: '8px', fontSize: '12px', color: '#154E8A', fontWeight: '500' }}>
                {extractNote}
              </div>
            )}
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="docSoHieu" className="admin-label">Số hiệu (*)</label>
              <input
                id="docSoHieu"
                type="text"
                required
                value={formDoc.so_hieu}
                onChange={(e) => setFormDoc({ ...formDoc, so_hieu: e.target.value })}
                className="admin-input"
                placeholder="Ví dụ: 08/HD-CĐCS"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="docLoai" className="admin-label">Loại văn bản</label>
              <select
                id="docLoai"
                value={formDoc.loai_van_ban}
                onChange={(e) => setFormDoc({ ...formDoc, loai_van_ban: e.target.value })}
                className="admin-select"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="docTieuDe" className="admin-label">Trích yếu văn bản (*)</label>
            <textarea
              id="docTieuDe"
              required
              rows={2}
              value={formDoc.tieu_de}
              onChange={(e) => setFormDoc({ ...formDoc, tieu_de: e.target.value })}
              className="admin-textarea"
              style={{ minHeight: '68px' }}
              placeholder="Nhập trích yếu nội dung văn bản..."
            />
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="docNguoiKy" className="admin-label">Người ký</label>
              <input
                id="docNguoiKy"
                type="text"
                value={formDoc.nguoi_ky}
                onChange={(e) => setFormDoc({ ...formDoc, nguoi_ky: e.target.value })}
                className="admin-input"
                placeholder="Ví dụ: Chủ tịch Công đoàn Trường"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="docNgay" className="admin-label">Ngày ban hành</label>
              <input
                id="docNgay"
                type="date"
                value={formDoc.ngay_ban_hanh}
                onChange={(e) => setFormDoc({ ...formDoc, ngay_ban_hanh: e.target.value })}
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="docCoQuan" className="admin-label">Cơ quan ban hành</label>
              <input
                id="docCoQuan"
                type="text"
                value={formDoc.co_quan_ban_hanh}
                onChange={(e) => setFormDoc({ ...formDoc, co_quan_ban_hanh: e.target.value })}
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="docHieuLuc" className="admin-label">Trạng thái hiệu lực</label>
              <select
                id="docHieuLuc"
                value={formDoc.hieu_luc}
                onChange={(e) => setFormDoc({ ...formDoc, hieu_luc: e.target.value })}
                className="admin-select"
              >
                <option value="con_hieu_luc">Còn hiệu lực</option>
                <option value="het_hieu_luc">Hết hiệu lực</option>
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="docFileUrl" className="admin-label">Đường dẫn tệp nội bộ hiện có (tùy chọn)</label>
            <input
              id="docFileUrl"
              type="text"
              value={formDoc.file_url}
              onChange={(e) => setFormDoc({ ...formDoc, file_url: e.target.value })}
              className="admin-input"
              placeholder="uploads/documents/ten-file.pdf"
            />
          </div>
        </form>
      </AdminModal>

      {/* MODAL THÊM / SỬA BIỂU MẪU */}
      <AdminModal
        isOpen={Boolean(editingTpl)}
        onClose={() => setEditingTpl(null)}
        title={editingTpl?.id ? 'Chỉnh sửa biểu mẫu nghiệp vụ' : 'Thêm biểu mẫu nghiệp vụ mới'}
        subtitle="Cập nhật mã hiệu, chuyên mục và tệp biểu mẫu để đoàn viên tải về."
        width={560}
        footer={(
          <>
            <button type="button" onClick={() => setEditingTpl(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="tpl-editor-form" disabled={saving} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : 'Lưu biểu mẫu'}
            </button>
          </>
        )}
      >
        <form id="tpl-editor-form" onSubmit={saveTpl} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="tplCode" className="admin-label">Mã hiệu (*)</label>
              <input
                id="tplCode"
                type="text"
                required
                value={formTpl.code}
                onChange={(e) => setFormTpl({ ...formTpl, code: e.target.value })}
                className="admin-input"
                placeholder="Ví dụ: BM-06/CĐ"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="tplCat" className="admin-label">Chuyên mục</label>
              <select
                id="tplCat"
                value={formTpl.category}
                onChange={(e) => setFormTpl({ ...formTpl, category: e.target.value })}
                className="admin-select"
              >
                {TPL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="tplTitle" className="admin-label">Tên biểu mẫu (*)</label>
            <input
              id="tplTitle"
              type="text"
              required
              value={formTpl.title}
              onChange={(e) => setFormTpl({ ...formTpl, title: e.target.value })}
              className="admin-input"
              placeholder="Ví dụ: Đơn đề nghị cấp thẻ đoàn viên"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="tplDesc" className="admin-label">Mô tả ngắn</label>
            <textarea
              id="tplDesc"
              rows={2}
              value={formTpl.description}
              onChange={(e) => setFormTpl({ ...formTpl, description: e.target.value })}
              className="admin-textarea"
              style={{ minHeight: '68px' }}
              placeholder="Hướng dẫn ngắn về mục đích sử dụng biểu mẫu..."
            />
          </div>

          <div className="admin-field">
            <span className="admin-label">Tệp biểu mẫu (DOCX, PDF, XLSX)</span>
            <div style={{ background: '#F4F7FB', border: '1px dashed #94A3B8', borderRadius: '8px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '12.5px', color: '#475569' }}>
                {formTpl.fileName ? (
                  <span style={{ color: '#15803D', fontWeight: '600' }}>Tệp mới đã chọn: {formTpl.fileName}</span>
                ) : formTpl.file_url ? (
                  <span>Tệp hiện tại: <strong style={{ color: '#1E293B' }}>{getFileNameFromUrl(formTpl.file_url)}</strong></span>
                ) : (
                  <span>Chưa có tệp biểu mẫu đính kèm.</span>
                )}
              </div>
              <div>
                <input
                  id="tplFileUpload"
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                  onChange={handleTplFileChange}
                  className="sr-only admin-image-field__file-input"
                />
                <label htmlFor="tplFileUpload" className="admin-btn admin-btn--secondary admin-btn--sm admin-image-field__upload-label">
                  <i className="fa-solid fa-upload" aria-hidden="true" />
                  <span>{formTpl.fileName || formTpl.file_url ? 'Thay tệp mới' : 'Chọn tệp từ máy'}</span>
                </label>
              </div>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* MODAL XEM TRƯỚC TỆP VĂN BẢN / BIỂU MẪU */}
      <AdminModal
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || 'Xem trước tài liệu'}
        subtitle={previewItem?.subtitle}
        width={900}
        footer={(
          <>
            <button type="button" onClick={() => setPreviewItem(null)} className="admin-btn admin-btn--secondary">
              Đóng
            </button>
            {previewItem?.downloadUrl && (
              <a
                href={previewItem.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span>Tải tệp gốc</span>
              </a>
            )}
          </>
        )}
      >
        {previewItem && (
          previewItem.isPdf ? (
            <iframe
              src={previewItem.inlineUrl}
              title={previewItem.title}
              style={{
                width: '100%',
                height: '68vh',
                border: '1px solid #DCE6F2',
                borderRadius: '6px',
                background: '#F4F7FB',
                display: 'block'
              }}
            />
          ) : (
            <div style={{ padding: '28px 20px', textAlign: 'center', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px' }}>
              <i className="fa-regular fa-file-lines" style={{ fontSize: '32px', color: '#154E8A', marginBottom: '10px' }} aria-hidden="true" />
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#1E293B', marginBottom: '6px' }}>
                Định dạng tệp này không hỗ trợ xem trực tiếp trên trình duyệt
              </div>
              <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 14px' }}>
                Vui lòng nhấn nút &ldquo;Tải tệp gốc&rdquo; bên dưới để mở bằng phần mềm Word hoặc Excel.
              </p>
              <a href={previewItem.downloadUrl} target="_blank" rel="noreferrer" className="admin-btn admin-btn--primary">
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span>Tải tệp gốc</span>
              </a>
            </div>
          )
        )}
      </AdminModal>
    </div>
  );
}
