// Event-driven Toast & Confirm Dialog bridge for clean imperative calls across pages and modals.

const toastListeners = new Set();
const confirmListeners = new Set();

let nextToastId = 1;

function inferToastType(rawText, explicitType) {
  if (explicitType) return explicitType;
  const text = String(rawText || '');
  if (/^(❌|⛔)|lỗi|thất bại|không thể|từ chối|không hợp lệ|thiếu|vượt quá/i.test(text) && !/thành công/i.test(text)) {
    return 'error';
  }
  if (/^(⚠️|⏳)|vui lòng|cảnh báo|chú ý|chưa chọn|chưa nhập|tối thiểu/i.test(text)) {
    return 'warning';
  }
  if (/^(✅|🎉)|thành công|đã lưu|đã xóa|đã sao chép|đã cập nhật|đã xuất bản|đã thêm|đã gửi|hoàn tất/i.test(text)) {
    return 'success';
  }
  return 'info';
}

function cleanMessageText(rawText) {
  return String(rawText ?? '')
    .replace(/^\s*(?:✅|❌|⚠️|⛔|🎉|💡|ℹ️|🔔)\s*/u, '')
    .trim();
}

export function notify(message, type, durationMs = 4200) {
  const raw = String(message ?? '');
  const resolvedType = inferToastType(raw, type);
  const text = cleanMessageText(raw);
  if (!text) return;

  const payload = {
    id: nextToastId++,
    text,
    type: resolvedType,
    durationMs
  };

  if (toastListeners.size === 0) {
    console.info(`[TDMU ${resolvedType.toUpperCase()}]`, text);
    return;
  }
  toastListeners.forEach((fn) => fn(payload));
}

export function confirmAction(message, options = {}) {
  const text = cleanMessageText(message);
  const isDanger = options.danger ?? /\b(xóa|xoá|hủy|huỷ|gỡ|thu hồi|khôi phục mặc định)\b/i.test(text);

  return new Promise((resolve) => {
    if (confirmListeners.size === 0) {
      resolve(window.confirm(text));
      return;
    }
    const payload = {
      title: options.title || (isDanger ? 'Xác nhận thao tác quan trọng' : 'Xác nhận thực hiện'),
      message: text,
      confirmText: options.confirmText || (isDanger ? 'Xác nhận thực hiện' : 'Đồng ý'),
      cancelText: options.cancelText || 'Hủy bỏ',
      danger: Boolean(isDanger),
      resolve
    };
    confirmListeners.forEach((fn) => fn(payload));
  });
}

export function subscribeToasts(listener) {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

export function subscribeConfirms(listener) {
  confirmListeners.add(listener);
  return () => confirmListeners.delete(listener);
}
