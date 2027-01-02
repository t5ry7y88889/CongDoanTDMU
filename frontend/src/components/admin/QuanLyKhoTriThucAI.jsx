import React, { useEffect, useState } from 'react';
import { notify } from '../../utils/dialog';

const STATUS_BADGE = {
  active: { label: 'Còn hiệu lực', bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0' },
  expired: { label: 'Hết hiệu lực', bg: '#EAF2FB', color: '#154E8A', border: '#BFDBFE' },
  superseded: { label: 'Đã thay thế', bg: '#FEE2E2', color: '#991B1B', border: '#FECACA' }
};

function getStoredGeminiApiKey() {
  return localStorage.getItem('gemini_custom_api_key') || localStorage.getItem('tdmu_gemini_api_key') || '';
}

function formatRetrievalMode(mode) {
  const m = String(mode || '').toLowerCase();
  if (m.includes('hybrid')) return 'Đối chiếu từ khóa và ngữ nghĩa';
  if (m.includes('vector') || m.includes('semantic')) return 'Đối chiếu theo ngữ nghĩa';
  if (m.includes('lexical') || m.includes('keyword')) return 'Đối chiếu theo từ khóa';
  return mode || 'Đối chiếu thông minh';
}

export default function QuanLyKhoTriThucAI() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [reindexing, setReindexing] = useState(false);
  const [withEmbeddings, setWithEmbeddings] = useState(true);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  const loadStatus = async () => {
    setLoading(true);
    setStatusError('');
    try {
      const response = await fetch('/api/ai/knowledge/status');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && res.data) {
        setStatus(res.data);
      } else {
        setStatus(null);
        setStatusError(res.error || 'Không thể nạp trạng thái chỉ mục tra cứu nội bộ.');
      }
    } catch {
      setStatus(null);
      setStatusError('Không thể kết nối máy chủ để nạp trạng thái chỉ mục tra cứu nội bộ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => { loadStatus(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleReindex = async () => {
    setReindexing(true);
    try {
      const res = await fetch('/api/ai/knowledge/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          withEmbeddings,
          apiKey: getStoredGeminiApiKey()
        })
      }).then((r) => r.json());
      if (res.success && res.data) {
        notify(`Đã đồng bộ ${res.data.totalChunks} đoạn tri thức (${res.data.inserted} mới, ${res.data.updated} cập nhật, ${res.data.embeddedCount} chỉ mục ngữ nghĩa).`);
        await loadStatus();
      } else {
        notify(res.error || 'Đồng bộ kho tri thức thất bại.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi đồng bộ kho tri thức.');
    } finally {
      setReindexing(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch('/api/ai/knowledge/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          topK: 6,
          apiKey: getStoredGeminiApiKey()
        })
      }).then((r) => r.json());
      if (res.success && res.data) {
        setSearchResult(res.data);
      } else {
        notify(res.error || 'Không thể tra cứu kho tri thức.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi tra cứu.');
    } finally {
      setSearching(false);
    }
  };

  const bySourceEntries = Object.entries(status?.bySource || {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ background: '#FFF', borderRadius: '10px', border: '1px solid #E2E7EE', padding: '20px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#182230', margin: 0 }}>
              Kho tri thức AI &amp; Chỉ mục tra cứu nội bộ
            </h3>
            <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
              Đồng bộ Cơ cấu tổ chức, 16 Tổ Công đoàn, Văn bản, Phúc lợi và Tin bài đã xuất bản vào Chỉ mục tra cứu nội bộ để trợ lý AI kiểm chứng thông tin chính xác.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label htmlFor="ai-kb-embeddings" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#334155', cursor: 'pointer' }}>
              <input
                id="ai-kb-embeddings"
                type="checkbox"
                checked={withEmbeddings}
                onChange={(e) => setWithEmbeddings(e.target.checked)}
              />
              <span>Lập chỉ mục ngữ nghĩa (Gemini)</span>
            </label>
            <button
              type="button"
              disabled={reindexing}
              onClick={handleReindex}
              className="action-btn studio-btn-primary"
            >
              <i className={`fa-solid fa-rotate ${reindexing ? 'fa-spin' : ''}`} aria-hidden="true" />
              <span>{reindexing ? 'Đang đồng bộ...' : 'Đồng bộ kho tri thức'}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '24px 0', color: '#475569', fontSize: '13px' }}>Đang nạp chỉ số kho tri thức...</div>
        ) : statusError ? (
          <div role="alert" style={{ padding: '18px 20px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: '#991B1B' }}>{statusError}</span>
            <button type="button" onClick={loadStatus} className="action-btn studio-btn-secondary">
              <i className="fa-solid fa-rotate" aria-hidden="true" /> Thử tải lại
            </button>
          </div>
        ) : (
          <>
            <div className="admin-ledger-strip" style={{ marginBottom: '14px' }}>
              <div className="admin-ledger-cell">
                <span className="admin-ledger-label">Tổng đoạn tri thức</span>
                <span className="admin-ledger-value">{status?.totalChunks ?? 0}</span>
              </div>
              <div className="admin-ledger-cell">
                <span className="admin-ledger-label">Đoạn có chỉ mục ngữ nghĩa</span>
                <span className="admin-ledger-value">{status?.withVector ?? 0}</span>
              </div>
              <div className="admin-ledger-cell">
                <span className="admin-ledger-label">Còn hiệu lực</span>
                <span className="admin-ledger-value" style={{ color: '#15803D' }}>{status?.activeCount ?? 0}</span>
              </div>
              <div className="admin-ledger-cell">
                <span className="admin-ledger-label">Hết hiệu lực / cũ</span>
                <span className="admin-ledger-value" style={{ color: status?.expiredCount ? '#154E8A' : '#475569' }}>
                  {status?.expiredCount ?? 0}
                </span>
              </div>
            </div>

            {bySourceEntries.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {bySourceEntries.map(([srcKey, count]) => (
                  <span
                    key={srcKey}
                    style={{
                      background: '#F7F8FA',
                      border: '1px solid #E2E7EE',
                      borderRadius: '6px',
                      padding: '5px 10px',
                      fontSize: '12px',
                      color: '#334155',
                      fontWeight: '600'
                    }}
                  >
                    {status?.sourceLabels?.[srcKey] || srcKey}: <strong style={{ color: '#0B4F9C' }}>{count}</strong>
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div style={{ background: '#FFF', borderRadius: '10px', border: '1px solid #E2E7EE', padding: '20px 22px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#182230', margin: '0 0 10px 0' }}>
          Tìm kiếm đối chiếu thông minh
        </h3>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <label htmlFor="ai-knowledge-search" className="sr-only">
            Câu hỏi tra cứu kho tri thức nội bộ
          </label>
          <input
            id="ai-knowledge-search"
            type="text"
            aria-label="Câu hỏi tra cứu kho tri thức nội bộ"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập câu hỏi tra cứu (chức vụ lãnh đạo, chính sách phúc lợi, số hiệu văn bản, địa chỉ văn phòng...)"
            style={{
              flex: '1 1 320px',
              padding: '9px 12px',
              borderRadius: '6px',
              border: '1px solid #94A3B8',
              fontSize: '13px'
            }}
          />
          <button type="submit" disabled={searching} className="action-btn studio-btn-primary">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <span>{searching ? 'Đang tra cứu...' : 'Tra cứu thử'}</span>
          </button>
        </form>

        {searchResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12px', color: '#475569' }}>
              Chế độ tìm kiếm: <strong style={{ color: '#0B4F9C' }}>{formatRetrievalMode(searchResult.retrievalMode)}</strong> · Tổng mục tra cứu: <strong>{searchResult.totalIndexed}</strong>
            </div>
            {(searchResult.results || []).length === 0 ? (
              <div style={{ padding: '16px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '6px', fontSize: '13px', color: '#475569' }}>
                Không tìm thấy đoạn tri thức khớp với câu hỏi này.
              </div>
            ) : (
              searchResult.results.map((item, idx) => {
                const badge = STATUS_BADGE[item.effectiveStatus] || STATUS_BADGE.active;
                return (
                  <div
                    key={`${item.sourceType}-${item.sourceId}-${idx}`}
                    style={{
                      padding: '12px 14px',
                      border: '1px solid #E2E7EE',
                      borderRadius: '6px',
                      background: '#F8FAFC'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '13px', color: '#0B4F9C' }}>{item.citation}</strong>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', fontWeight: '700', padding: '2px 7px', borderRadius: '4px', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}` }}>
                          {badge.label}
                        </span>
                        <span style={{ fontSize: '12px', color: '#475569', fontFamily: 'monospace' }}>
                          Độ phù hợp: {item.score}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                      {item.snippet}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
