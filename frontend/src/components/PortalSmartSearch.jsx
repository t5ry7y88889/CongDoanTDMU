import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';

const SUGGESTED_QUERIES = [
  'trợ cấp khó khăn',
  'vay vốn CEP',
  'khám sức khỏe định kỳ',
  'Chủ tịch Công đoàn'
];

function cleanSearchSnippet(raw) {
  return String(raw || '')
    .replace(/\s*Tệp\s*tải\s*:\s*[^\s]+\.?/gi, '')
    .replace(/\s*uploads\/[^\s]+\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PortalSmartSearch = ({ variant = 'default', compact = false }) => {
  const isHeader = variant === 'header';
  const inputId = isHeader ? 'portalHeaderSearchInput' : 'portalSmartSearchInput';
  const resultsId = isHeader ? 'portalHeaderSearchResults' : 'portalSmartSearchResults';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [mode, setMode] = useState('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const inputRef = useRef(null);
  const shellRef = useRef(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClickOutside = (e) => {
      if (shellRef.current && !shellRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [dropdownOpen]);

  const runSearch = async (rawQuery) => {
    const q = String(rawQuery || '').trim();
    if (q.length < 2) {
      setResults([]);
      setHasSearched(false);
      setDropdownOpen(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    setHasSearched(true);
    setDropdownOpen(true);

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
    setDropdownOpen(false);
    setError('');
    setMode('idle');
    if (inputRef.current) inputRef.current.focus();
  };

  const showResults = dropdownOpen && hasSearched && !loading && !error;
  const showError = dropdownOpen && Boolean(error);

  return (
    <div ref={shellRef} className={`smart-search-shell ${isHeader ? 'is-header' : ''}`}>
      <form onSubmit={handleSubmit} role="search" aria-label="Tra cứu nhanh Cổng thông tin Công đoàn">
        <div className="smart-search-bar position-relative">
          <i className="fa-solid fa-magnifying-glass smart-search-icon" aria-hidden="true" />
          <label htmlFor={inputId} className="visually-hidden">
            Tra cứu văn bản, chế độ phúc lợi, biểu mẫu, tổ công đoàn
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="search"
            role="combobox"
            aria-expanded={showResults || showError}
            aria-controls={resultsId}
            aria-autocomplete="list"
            className="smart-search-input"
            placeholder={
              isHeader
                ? 'Tìm văn bản, phúc lợi...'
                : 'Tra cứu nhanh: trợ cấp, vay vốn CEP, biểu mẫu...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (hasSearched || error) setDropdownOpen(true);
            }}
          />
          {(query || hasSearched) && (
            <button
              type="button"
              onClick={handleClear}
              className="smart-search-clear"
              aria-label="Xóa từ khóa và kết quả tra cứu"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            className={isHeader ? 'smart-search-submit' : 'btn-tdmu-primary flex-shrink-0'}
            disabled={loading}
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                {!isHeader && <span>Đang tìm</span>}
              </>
            ) : isHeader ? (
              <span>Tìm</span>
            ) : (
              <span>Tra cứu</span>
            )}
          </button>
        </div>
      </form>

      {!isHeader && !compact && !hasSearched && (
        <div className="d-flex flex-wrap align-items-center gap-2 mt-2" style={{ fontSize: '12.5px', color: 'var(--ink-secondary)' }}>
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

      {showError && (
        <div
          id={resultsId}
          className="smart-search-results p-3 small"
          role="alert"
          style={{ background: 'var(--sem-pdf-bg)', borderColor: '#FECACA', color: 'var(--sem-pdf)' }}
        >
          {error}
        </div>
      )}

      {showResults && (
        <div id={resultsId} className="smart-search-results" aria-live="polite">
          <div
            className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 border-bottom"
            style={{ background: 'var(--tdmu-tint)', fontSize: '12px', color: 'var(--ink-secondary)' }}
          >
            <span>
              Tìm thấy <strong style={{ color: 'var(--ink-primary)' }}>{results.length}</strong> nguồn chính thức cho{' '}
              <strong style={{ color: 'var(--ink-primary)' }}>&ldquo;{query}&rdquo;</strong>
            </span>
            <span style={{ color: 'var(--ink-muted)' }}>
              {mode === 'hybrid_bm25_vector_rrf' ? 'Đối chiếu ngữ nghĩa + từ khóa' : 'Đối chiếu từ khóa kho tri thức'}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="p-3 small" style={{ color: 'var(--ink-secondary)' }}>
              Không tìm thấy thông tin phù hợp trong kho dữ liệu công khai. Bạn có thể gửi câu hỏi trực tiếp tại{' '}
              <Link
                to="/lien-he#hop-thu-gop-y"
                className="fw-semibold"
                style={{ color: 'var(--tdmu-blue)' }}
                onClick={() => setDropdownOpen(false)}
              >
                Hộp thư góp ý
              </Link>.
            </div>
          ) : (
            results.map((item, idx) => (
              <Link
                key={`${item.sourceType}-${item.sourceId}-${idx}`}
                to={item.href}
                className="smart-search-item"
                onClick={() => setDropdownOpen(false)}
              >
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <span className="welfare-code-tag" style={{ fontSize: '12px' }}>
                    {item.sourceLabel}
                  </span>
                  {item.effectiveStatus === 'expired' && (
                    <span className="badge bg-light border" style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                      Hết hiệu lực
                    </span>
                  )}
                  {item.publishedDate && (
                    <span style={{ fontSize: '12px', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {item.publishedDate}
                    </span>
                  )}
                </div>
                <div className="fw-semibold mb-1" style={{ color: 'var(--tdmu-blue)', fontSize: '14px' }}>
                  {item.title}
                </div>
                <div className="small" style={{ color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                  {cleanSearchSnippet(item.snippet)}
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
