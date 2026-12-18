import { useCallback, useEffect, useRef, useState } from 'react';
import { confirmAction } from '../../../utils/dialog';

const QR_POLL_MS = 2000;
const QR_TIMEOUT_MS = 90000;

/**
 * Zalo group bot session: status, QR login flow with polling, and logout.
 */
export default function useZaloBot({ enabled, onToast }) {
  const [zaloBotStatus, setZaloBotStatus] = useState({ isConnected: false, botInfo: null });
  const [zaloQrModalOpen, setZaloQrModalOpen] = useState(false);
  const [zaloQrImage, setZaloQrImage] = useState('');
  const [zaloQrMessage, setZaloQrMessage] = useState('');
  const [zaloQrStatus, setZaloQrStatus] = useState('');
  const pollRef = useRef(null);
  const timeoutRef = useRef(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    pollRef.current = null;
    timeoutRef.current = null;
  }, []);

  const fetchZaloBotStatus = useCallback(() => (
    fetch('/api/publish/zalo/bot-status')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) setZaloBotStatus(json.data);
      })
      .catch(() => {})
  ), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const t = setTimeout(() => { fetchZaloBotStatus(); }, 0);
    return () => clearTimeout(t);
  }, [enabled, fetchZaloBotStatus]);

  useEffect(() => stopPolling, [stopPolling]);

  const pollQrState = useCallback(async () => {
    try {
      const checkJson = await fetch('/api/publish/zalo/bot-status').then((r) => r.json());
      const data = checkJson.data || {};
      if (checkJson.success && data.isConnected) {
        stopPolling();
        setZaloBotStatus(data);
        setZaloQrStatus('success');
        setZaloQrMessage(`Kết nối thành công với tài khoản: ${data.botInfo?.name || 'Bot Zalo'}.`);
        setTimeout(() => {
          setZaloQrModalOpen(false);
          onToast?.(`Đã kết nối Bot: ${data.botInfo?.name || 'Zalo'}`);
        }, 1500);
        return;
      }
      const qr = data.qrState || {};
      if (qr.status === 'scanned') {
        setZaloQrStatus('scanned');
        setZaloQrMessage(`Đã quét bởi ${qr.displayName || 'bạn'}. Vui lòng bấm Xác nhận trên điện thoại.`);
      } else if (qr.status === 'expired') {
        stopPolling();
        setZaloQrStatus('expired');
        setZaloQrMessage('Mã QR đã hết hạn, vui lòng bấm "Tạo lại mã".');
      } else if (qr.status === 'declined') {
        stopPolling();
        setZaloQrStatus('declined');
        setZaloQrMessage('Đăng nhập bị từ chối trên điện thoại.');
      } else if (qr.status === 'error') {
        stopPolling();
        setZaloQrStatus('error');
        setZaloQrMessage(qr.message || 'Lỗi kết nối Zalo.');
      }
    } catch { /* keep polling until timeout */ }
  }, [onToast, stopPolling]);

  const startBotQrLogin = useCallback(async () => {
    stopPolling();
    setZaloQrModalOpen(true);
    setZaloQrStatus('generating');
    setZaloQrMessage('Đang khởi tạo mã QR từ máy chủ Zalo...');
    setZaloQrImage('');
    try {
      const json = await fetch('/api/publish/zalo/bot-login-qr', { method: 'POST' }).then((r) => r.json());
      if (json.success && json.data) {
        if (json.data.status === 'already_connected') {
          onToast?.('Bot Zalo đã được kết nối từ trước.');
          setZaloQrModalOpen(false);
          fetchZaloBotStatus();
          return;
        }
        if (json.data.qrImage) {
          setZaloQrImage(json.data.qrImage);
          setZaloQrStatus('waiting');
          setZaloQrMessage('Mở Zalo trên điện thoại, quét mã QR và bấm "Xác nhận đăng nhập".');
        }
      }
      pollRef.current = setInterval(pollQrState, QR_POLL_MS);
      timeoutRef.current = setTimeout(stopPolling, QR_TIMEOUT_MS);
    } catch (err) {
      setZaloQrStatus('error');
      setZaloQrMessage('Lỗi kết nối tới dịch vụ Bot: ' + err.message);
    }
  }, [fetchZaloBotStatus, onToast, pollQrState, stopPolling]);

  const logoutZaloBot = useCallback(async () => {
    if (!await confirmAction('Bạn có chắc chắn muốn ngắt kết nối Bot Zalo này không?')) return;
    try {
      await fetch('/api/publish/zalo/bot-logout', { method: 'POST' });
      setZaloBotStatus({ isConnected: false, botInfo: null });
      onToast?.('Đã ngắt kết nối Bot Zalo');
    } catch { /* network error: status unchanged */ }
  }, [onToast]);

  const closeQrModal = useCallback(() => {
    stopPolling();
    setZaloQrModalOpen(false);
  }, [stopPolling]);

  return {
    zaloBotStatus,
    zaloQrModalOpen,
    zaloQrImage,
    zaloQrMessage,
    zaloQrStatus,
    startBotQrLogin,
    logoutZaloBot,
    closeQrModal
  };
}
