import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';

const SUGGESTED_QUERIES = [
  'trợ cấp khó khăn',
  'vay vốn CEP',
  'khám sức khỏe định kỳ',
  'Chủ tịch Công đoàn'
];

const PortalSmartSearch = ({ compact = false }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [mode, setMode] = useState('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef(null);

  const runSearch = async (rawQuery) => {
    const q = String(rawQuery || '').trim();
    if (q.length < 2) {
      setResults([]);
      setHasSearched(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    setHasSearched(true);

    try {
      const res = await fetch(`/api/public/search?q=${encodeURIComponent(q)}&limit=6`);
      const data = await res.json();
      if (data && data.success) {
        setResults(Array.isArray(data.results) ? data.results : []);
        setMode(data.retrievalMode || 'lexical_hybrid');
      } else {
        setResults([]);
        setError(data?.message || 'Không thể tra cứu lúc này.');
      }
    } catch {
      setResults([]);
      setError('Không thể kết nối máy chủ tra cứu.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleQuickQuery = (sample) => {
    setQuery(sample);
    runSearch(sample);
    if (inputRef.current) inputRef.current.focus();
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setHasSearched(false);
    setError('');
    setMode('idle');
    if (inputRef.current) inputRef.current.focus();
  };

  return (
    <div className="smart-search-shell">
      <form onSubmit={handleSubmit} role="search" aria-label="Tra cứu nhanh Cổng thông tin Công đoàn">
        <div className="smart-search-bar position-relative">
          <i className="fa-solid fa-magnifying-glass smart-search-icon" aria-hidden="true" />
          <label htmlFor="portalSmartSearchInput" className="visually-hidden">
            Tra cứu văn bản, chế độ phúc lợi, biểu mẫu, tổ công đoàn
          </label>
          <input
            ref={inputRef}
            id="portalSmartSearchInput"
            type="search"
            className="smart-search-input"
            placeholder="Tra cứu nhanh: chế độ trợ cấp, vay vốn CEP, biểu mẫu BM-03, lãnh đạo Công đoàn..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {hasSearched && (
            <button
              type="button"
              onClick={handleClear}
              className="btn-tdmu-outline"
              style={{ border: 'none' }}
              aria-label="Xóa kết quả tra cứu"
            >
              Xóa
            </button>
          )}
          <button
            type="submit"
            className="btn-tdmu-primary flex-shrink-0"
            disabled={loading}
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                <span>Đang tìm</span>
              </>
            ) : (
              <span>Tra cứu</span>
            )}
          </button>
        </div>
      </form>

      {!compact && !hasSearched && (
        <div className="d-flex flex-wrap align-items-center gap-2 mt-2" style={{ fontSize: '12.5px', color: '#475569' }}>
          <span>Gợi ý tra cứu:</span>
          {SUGGESTED_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => handleQuickQuery(sample)}
              className="btn-tdmu-outline py-1 px-2"
              style={{ fontSize: '12px', minHeight: '28px' }}
            >
              {sample}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="alert alert-danger py-2 px-3 mt-2 mb-0 small" role="alert">
          {error}
        </div>
      )}

      {hasSearched && !loading && !error && (
        <div className="smart-search-results" aria-live="polite">
          <div
            className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 border-bottom"
            style={{ background: '#F4F6F9', fontSize: '12.5px', color: '#424750' }}
          >
            <span>
              Tìm thấy <strong>{results.length}</strong> nguồn chính thức cho từ khóa <strong>&ldquo;{query}&rdquo;</strong>
            </span>
            <span style={{ color: '#475569' }}>
              {mode === 'hybrid_bm25_vector_rrf' ? 'Đối chiếu ngữ nghĩa + từ khóa' : 'Đối chiếu từ khóa kho tri thức'}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="p-3 small" style={{ color: '#475569' }}>
              Không tìm thấy thông tin phù hợp trong kho dữ liệu công khai. Bạn có thể gửi câu hỏi trực tiếp tại{' '}
              <Link to="/lien-he#hop-thu-gop-y" className="fw-semibold">Hộp thư góp ý</Link>.
            </div>
          ) : (
            results.map((item, idx) => (
              <Link
                key={`${item.sourceType}-${item.sourceId}-${idx}`}
                to={item.href}
                className="smart-search-item"
              >
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <span className="welfare-code-tag" style={{ fontSize: '12px' }}>
                    {item.sourceLabel}
                  </span>
                  {item.effectiveStatus === 'expired' && (
                    <span className="badge bg-light text-dark border" style={{ fontSize: '12px' }}>
                      Hết hiệu lực
                    </span>
                  )}
                  {item.publishedDate && (
                    <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                      {item.publishedDate}
                    </span>
                  )}
                </div>
                <div className="fw-bold mb-1" style={{ color: '#0B4F9C', fontSize: '14px' }}>
                  {item.title}
                </div>
                <div className="small" style={{ color: '#334155', lineHeight: 1.5 }}>
                  {item.snippet}
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default PortalSmartSearch;
