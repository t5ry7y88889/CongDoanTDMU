export const MODAL_FIELD_STYLE = {
  width: '100%',
  padding: '8px 12px',
  border: '1px solid #CBD3DE',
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

export const belongsToBoard = (c, targetBoardId, nameKeyword) => {
  if (Number(c.board_id || c.MaToChuc) === targetBoardId) return true;
  if (Array.isArray(c.boards)) {
    return c.boards.some((b) => {
      const bId = Number(b.boardId || b.MaToChuc || b.id);
      const bName = (b.boardName || b.name || '').toLowerCase();
      return bId === targetBoardId || (nameKeyword && bName.includes(nameKeyword));
    });
  }
  return false;
};
