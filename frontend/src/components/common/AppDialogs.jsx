import React, { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeConfirms, subscribeToasts } from '../../utils/dialog';

const TOAST_STYLES = {
  success: { accent: '#15803D', bg: '#F0FDF4', border: '#BBF7D0', icon: 'fa-circle-check', label: 'Thành công' },
  error: { accent: '#B91C1C', bg: '#FEF2F2', border: '#FECACA', icon: 'fa-circle-exclamation', label: 'Thông báo lỗi' },
  warning: { accent: '#B45309', bg: '#FFFBEB', border: '#FDE68A', icon: 'fa-triangle-exclamation', label: 'Lưu ý' },
  info: { accent: '#0B4F9C', bg: '#F7F8FA', border: '#CBD3DE', icon: 'fa-circle-info', label: 'Thông tin' }
};

export default function AppDialogs() {
  const [toasts, setToasts] = useState([]);
  const [confirmQueue, setConfirmQueue] = useState([]);
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    const unsubToast = subscribeToasts((item) => {
      setToasts((prev) => [...prev.slice(-4), item]);
      if (item.durationMs > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== item.id));
        }, item.durationMs);
      }
    });

    const unsubConfirm = subscribeConfirms((req) => {
      setConfirmQueue((prev) => [...prev, req]);
    });

    return () => {
      unsubToast();
      unsubConfirm();
    };
  }, []);

  const handleConfirmChoice = useCallback((accepted) => {
    setConfirmQueue((prev) => {
      if (prev.length === 0) return prev;
      const [current, ...rest] = prev;
      try {
        current.resolve(Boolean(accepted));
      } catch {
        // ignore callback failure
      }
      return rest;
    });
  }, []);

  const activeConfirm = confirmQueue[0] || null;

  useEffect(() => {
    if (!activeConfirm) return;
    const focusTimer = setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 20);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleConfirmChoice(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeConfirm, handleConfirmChoice]);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <>
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          style={{
            position: 'fixed',
            top: '16px',
            right: '16px',
            zIndex: 10050,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            maxWidth: 'min(420px, calc(100vw - 32px))',
            pointerEvents: 'none'
          }}
        >
          {toasts.map((t) => {
            const theme = TOAST_STYLES[t.type] || TOAST_STYLES.info;
            return (
              <div
                key={t.id}
                role={t.type === 'error' ? 'alert' : 'status'}
                style={{
                  pointerEvents: 'auto',
                  background: '#FFFFFF',
                  border: `1px solid ${theme.border}`,
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '11px',
                  color: '#182230',
                  fontSize: '13.5px',
                  lineHeight: 1.45
                }}
              >
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '6px',
                    background: theme.bg,
                    color: theme.accent,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '1px'
                  }}
                >
                  <i className={`fa-solid ${theme.icon}`} aria-hidden="true" />
                </span>
                <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
                  <div style={{ fontWeight: 700, fontSize: '12px', color: theme.accent, marginBottom: '2px' }}>
                    {theme.label}
                  </div>
                  <div style={{ color: '#1E293B', fontWeight: 500 }}>{t.text}</div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Đóng thông báo"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#475569',
                    cursor: 'pointer',
                    padding: '4px 6px',
                    fontSize: '13px',
                    lineHeight: 1,
                    flexShrink: 0
                  }}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {activeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tdmu-confirm-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10060,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <button
            type="button"
            aria-label="Đóng hộp thoại xác nhận"
            onClick={() => handleConfirmChoice(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.55)',
              border: 'none',
              padding: 0
            }}
          />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              maxWidth: '440px',
              background: '#FFFFFF',
              borderRadius: '10px',
              border: '1px solid #E2E7EE',
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.24)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '16px 20px 12px',
                borderBottom: '1px solid #F1F5F9',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              <span
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '6px',
                  background: activeConfirm.danger ? '#FEF2F2' : '#F7F8FA',
                  color: activeConfirm.danger ? '#B91C1C' : '#0B4F9C',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <i className={`fa-solid ${activeConfirm.danger ? 'fa-triangle-exclamation' : 'fa-circle-question'}`} aria-hidden="true" />
              </span>
              <h2
                id="tdmu-confirm-title"
                style={{
                  margin: 0,
                  fontSize: '15.5px',
                  fontWeight: '600',
                  color: '#182230'
                }}
              >
                {activeConfirm.title}
              </h2>
            </div>

            <div
              style={{
                padding: '16px 20px',
                fontSize: '14px',
                lineHeight: 1.55,
                color: '#334155',
                whiteSpace: 'pre-line',
                wordBreak: 'break-word'
              }}
            >
              {activeConfirm.message}
            </div>

            <div
              style={{
                padding: '12px 20px 16px',
                background: '#F8FAFC',
                borderTop: '1px solid #F1F5F9',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px'
              }}
            >
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: '1px solid #CBD3DE',
                  background: '#FFFFFF',
                  color: '#334155',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {activeConfirm.cancelText}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => handleConfirmChoice(true)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  background: activeConfirm.danger ? '#B91C1C' : '#0B4F9C',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {activeConfirm.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
