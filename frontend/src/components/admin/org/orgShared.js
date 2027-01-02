export const MODAL_FIELD_STYLE = {
  width: '100%',
  padding: '8px 12px',
  border: '1px solid #94A3B8',
  borderRadius: '6px',
  fontSize: '13px',
  color: '#182230',
  background: '#FFFFFF',
  boxSizing: 'border-box'
};

export const MODAL_LABEL_STYLE = {
  fontSize: '12px',
  fontWeight: '600',
  color: '#475569',
  display: 'block',
  marginBottom: '4px'
};

function matchesBoardKeywords(c, keywords) {
  const kwList = (Array.isArray(keywords) ? keywords : [keywords])
    .filter(Boolean)
    .map((kw) => String(kw).toLowerCase());
  if (kwList.length === 0) return false;

  const primaryText = `${c.board_name || c.boardName || c.TenToChuc || ''} ${c.board_slug || c.boardSlug || ''}`.toLowerCase();
  if (kwList.some((kw) => primaryText.includes(kw))) return true;

  if (Array.isArray(c.boards)) {
    return c.boards.some((b) => {
      const bText = `${b.boardName || b.name || b.TenToChuc || ''} ${b.boardSlug || b.slug || ''} ${b.boardRole || b.ChucVuTrongBan || ''}`.toLowerCase();
      return kwList.some((kw) => bText.includes(kw));
    });
  }
  return false;
}

export const belongsToBoard = (c, targetBoardId, nameKeyword) => {
  if (targetBoardId != null) {
    if (Number(c.board_id || c.MaToChuc) === targetBoardId) return true;
    if (Array.isArray(c.boards)) {
      const matchedId = c.boards.some((b) => Number(b.boardId || b.MaToChuc || b.id) === targetBoardId);
      if (matchedId) return true;
    }
  }
  if (nameKeyword) {
    return matchesBoardKeywords(c, nameKeyword);
  }
  return false;
};

export const isBTV = (c) => {
  const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
  return (
    r.includes('chủ tịch') ||
    r.includes('thường vụ') ||
    r.includes('btv') ||
    belongsToBoard(c, null, ['thường vụ', 'btv'])
  );
};

export const isBCH = (c) => {
  const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
  return (
    belongsToBoard(c, 1, ['chấp hành', 'bch']) ||
    r.includes('bch') ||
    r.includes('chấp hành') ||
    r.includes('chủ tịch')
  );
};

export const isUBKT = (c) => {
  const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
  return (
    belongsToBoard(c, 2, ['kiểm tra', 'ubkt']) ||
    r.includes('ubkt') ||
    r.includes('kiểm tra')
  );
};
