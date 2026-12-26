import React, { useEffect, useState, useMemo } from 'react';
import SubpageHeader from '../components/SubpageHeader';
import DocumentViewerModal from '../components/DocumentViewerModal';
import { formatViDate } from '../utils/formatDate';
import { notify } from '../utils/dialog';

const CATEGORY_LABELS = {
  gia_nhap: 'Gia nhập & Lý lịch',
  bao_cao: 'Báo cáo định kỳ',
  tong_hop: 'Gói biểu mẫu nén',
  doan_vien: 'Đoàn viên & gia nhập',
  to_cong_doan: 'Tổ Công đoàn',
  tro_cap: 'Chăm lo & trợ cấp',
  thi_dua: 'Thi đua khen thưởng',
  tro_von: 'Quỹ trợ vốn'
};

function splitDescriptionAndExternalUrl(desc) {
  const raw = String(desc || '');
  const match = raw.match(/https:\/\/docs\.google\.com\/[^\s]+/i);
  if (!match) return { text: raw, externalUrl: null };
  const cleaned = raw.replace(/\s*Bản Word \(Google Docs\):\s*https:\/\/docs\.google\.com\/[^\s]+/i, '').trim();
  return { text: cleaned, externalUrl: match[0] };
}

const BieuMau = () => {
  const [templates, setTemplates] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewTpl, setPreviewTpl] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/templates')
      .then((r) => r.json())
      .then((data) => {
        if (active && data.success) {
          setTemplates(data.data || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleDownload = async (tpl) => {
    try {
      setDownloadingId(tpl.id);
      const res = await fetch(`/api/templates/download/${tpl.id}`);
      if (!res.ok) {
        let msg = 'Tệp biểu mẫu không tồn tại trên hệ thống lưu trữ.';
        try {
          const errJson = await res.json();
          if (errJson?.error) msg = errJson.error;
        } catch {}
        notify(msg);
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      a.download = match ? decodeURIComponent(match[1]) : `${tpl.code || 'bieu-mau'}.${tpl.file_type || 'pdf'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('Không thể tải biểu mẫu lúc này.');
    } finally {
      setDownloadingId(null);
    }
  };

  const strip = (str) =>
    (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();
  const q = strip(search);

  const filtered = templates.filter((t) => {
    const matchCat = category === 'all' || t.category === category;
    const matchSearch = !q || strip(t.title).includes(q) || strip(t.code).includes(q) || strip(t.description).includes(q);
    return matchCat && matchSearch;
  });

  const categoryTabs = useMemo(() => {
    const map = new Map();
    templates.forEach((t) => {
      const key = t.category || 'khac';
      const label = t.categoryName || CATEGORY_LABELS[key] || 'Biểu mẫu khác';
      const prev = map.get(key) || { id: key, label, count: 0 };
      prev.count += 1;
      map.set(key, prev);
    });
    return [{ id: 'all', label: 'Tất cả', count: templates.length }, ...map.values()];
  }, [templates]);

  return (
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Biểu mẫu' }]}
        title="Biểu mẫu nghiệp vụ"
        description={`Kho lưu trữ ${templates.length} tệp biểu mẫu gốc (PDF, RAR) từ Công đoàn Trường Đại học Thủ Dầu Một để đoàn viên tải về sử dụng.`}
        rightSlot={
          <div className="position-relative" style={{ minWidth: '280px', maxWidth: '100%' }}>
            <label htmlFor="templateSearchInput" className="visually-hidden">
              Tìm kiếm tên biểu mẫu, mã hiệu
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)', fontSize: '13px' }}
            />
            <input
              id="templateSearchInput"
              type="search"
              className="form-control form-control-sm"
              style={{
                paddingLeft: '34px',
                minHeight: '40px',
                borderColor: 'var(--line-control)',
                borderRadius: '6px',
                fontSize: '13.5px',
                background: '#FFFFFF',
                color: 'var(--ink-primary)'
              }}
              placeholder="Tìm tên biểu mẫu, mã hiệu..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      />

      <div className="subpage-content">
        <div className="container">
          <div className="portal-callout mb-4">
            <strong style={{ color: 'var(--tdmu-navy)' }}>Lưu ý về tiếp nhận hồ sơ:</strong>{' '}
            Đây là kho lưu trữ biểu mẫu gốc từ{' '}
            <a
              href="https://congdoan.tdmu.edu.vn/danh-muc/bieu-mau-2"
              target="_blank"
              rel="noopener noreferrer"
              className="fw-semibold text-decoration-underline"
              style={{ color: 'var(--tdmu-blue)' }}
            >
              congdoan.tdmu.edu.vn
            </a>
            , không tiếp nhận nộp trực tuyến. Sau khi tải về điền và ký xác nhận theo hướng dẫn, vui lòng nộp bản giấy tại{' '}
            <strong style={{ color: 'var(--ink-primary)' }}>Văn phòng Công đoàn Trường (Lầu 1, Dãy A, Cổng 1)</strong>.
          </div>

          <div className="doc-filter-bar mb-4" role="tablist" aria-label="Nhóm biểu mẫu">
            {categoryTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={category === tab.id}
                className={`doc-tab-btn ${category === tab.id ? 'active' : ''}`}
                onClick={() => setCategory(tab.id)}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="text-center py-5" style={{ color: 'var(--ink-secondary)' }}>
              Đang tải danh mục biểu mẫu...
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-5 rounded-3 bg-white p-4" style={{ color: 'var(--ink-secondary)', boxShadow: 'var(--shadow-card)' }}>
              <p className="fw-bold mb-1" style={{ color: 'var(--ink-primary)' }}>Không tìm thấy biểu mẫu phù hợp</p>
              <p className="small mb-0">Vui lòng thử từ khóa khác hoặc chọn toàn bộ chuyên mục.</p>
            </div>
          ) : (
            <div className="repo-list">
              {filtered.map((t) => {
                const { text: cleanDesc, externalUrl } = splitDescriptionAndExternalUrl(t.description);
                const ext = (t.file_type || 'PDF').toUpperCase();
                const isPdf = ext === 'PDF';
                const catLabel = t.categoryName || CATEGORY_LABELS[t.category] || 'Biểu mẫu';
                const dateLabel = t.created_at ? formatViDate(t.created_at) : '';
                const metaParts = [catLabel, dateLabel, t.file_size, ext].filter(Boolean);
                const shortDesc = cleanDesc
                  .replace(/đăng tải trên congdoan\.tdmu\.edu\.vn\s*\([^)]*\)\.?/gi, '')
                  .replace(/từ congdoan\.tdmu\.edu\.vn\s*\([^)]*\)\.?/gi, '')
                  .replace(/đăng trên congdoan\.tdmu\.edu\.vn\s*/gi, '')
                  .trim();
                return (
                  <article key={t.id} className="repo-row">
                    <span className={`home-file-badge ${isPdf ? 'is-pdf' : 'is-archive'}`} aria-hidden="true">
                      <i className={`fa-regular ${isPdf ? 'fa-file-pdf' : 'fa-file-zipper'}`} />
                    </span>

                    <div className="repo-row-body">
                      <h2 className="repo-row-title">
                        {isPdf ? (
                          <button
                            type="button"
                            onClick={() => setPreviewTpl(t)}
                          >
                            {t.title}
                          </button>
                        ) : (
                          t.title
                        )}
                      </h2>
                      <div className="repo-row-meta">
                        <span>{metaParts.join(' · ')}</span>
                        {externalUrl && (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="fw-semibold text-decoration-underline"
                              style={{ color: 'var(--tdmu-blue)' }}
                            >
                              Mở bản Word (Google Docs)
                            </a>
                          </>
                        )}
                      </div>
                      {shortDesc && <p className="repo-row-desc">{shortDesc}</p>}
                    </div>

                    <div className="repo-row-actions">
                      {isPdf && (
                        <button
                          type="button"
                          onClick={() => setPreviewTpl(t)}
                          className="btn-tdmu-outline btn-tdmu-outline-accent"
                        >
                          <i className="fa-regular fa-eye" aria-hidden="true" style={{ fontSize: '12px' }} />
                          <span>Xem trước</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownload(t)}
                        disabled={downloadingId === t.id}
                        className="btn-tdmu-outline"
                      >
                        <i className="fa-solid fa-download" aria-hidden="true" style={{ fontSize: '12px' }} />
                        <span>{downloadingId === t.id ? 'Đang tải...' : 'Tải về'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DocumentViewerModal
        open={Boolean(previewTpl)}
        onClose={() => setPreviewTpl(null)}
        code={previewTpl ? (previewTpl.file_type || 'PDF').toUpperCase() : ''}
        categoryLabel={previewTpl?.categoryName || CATEGORY_LABELS[previewTpl?.category] || 'Biểu mẫu'}
        title={previewTpl?.title || ''}
        issuer="Công đoàn Trường ĐH Thủ Dầu Một"
        dateLabel={formatViDate(previewTpl?.created_at)}
        fileSize={previewTpl?.file_size || ''}
        fileType={previewTpl?.file_type || 'pdf'}
        externalDocUrl={previewTpl ? splitDescriptionAndExternalUrl(previewTpl.description).externalUrl : null}
        sourceUrl="https://congdoan.tdmu.edu.vn/danh-muc/bieu-mau-2"
        previewUrl={previewTpl ? `/api/templates/download/${previewTpl.id}?inline=1` : ''}
        downloadUrl={previewTpl ? `/api/templates/download/${previewTpl.id}` : ''}
      />
    </>
  );
};

export default BieuMau;
