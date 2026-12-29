import { useState, useEffect } from 'react';
import { notify } from '../../../../utils/dialog';

export default function useStudioAiSettings({ authChecking, currentUser }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => {
    return (localStorage.getItem('gemini_custom_api_key') || '').trim();
  });
  const [groqKey, setGroqKey] = useState(() => {
    return (localStorage.getItem('groq_custom_api_key') || '').trim();
  });
  const [cfAccountId, setCfAccountId] = useState(() => {
    return (localStorage.getItem('tdmu_cf_account_id') || '').trim();
  });
  const [cfApiToken, setCfApiToken] = useState(() => {
    return (localStorage.getItem('tdmu_cf_api_token') || '').trim();
  });
  const [falKey, setFalKey] = useState(() => {
    return (localStorage.getItem('tdmu_fal_key') || '').trim();
  });
  const [serverKeyInfo, setServerKeyInfo] = useState({
    geminiAvailable: true,
    groqAvailable: true,
    cloudflareImageAvailable: false,
    falAvailable: false,
    geminiKey: '',
    groqKey: ''
  });

  useEffect(() => {
    if (authChecking || !currentUser) return;
    // Dọn khóa cũ lưu trong localStorage để luôn ưu tiên khóa cấu hình .env của máy chủ
    localStorage.removeItem('gemini_api_key');
    localStorage.removeItem('groq_api_key');

    fetch('/api/ai/key-status')
      .then(r => r.json())
      .then(d => {
        if (d.success) {
          setServerKeyInfo(d);
        }
      })
      .catch(() => {});
  }, [authChecking, currentUser]);

  const saveAiSettings = (gKey, qKey, nextCfAcc = cfAccountId, nextCfTok = cfApiToken, nextFal = falKey) => {
    const cleanG = (gKey || '').trim();
    const cleanQ = (qKey || '').trim();
    const cleanCfAcc = (nextCfAcc || '').trim();
    const cleanCfTok = (nextCfTok || '').trim();
    const cleanFal = (nextFal || '').trim();

    if (cleanG) localStorage.setItem('gemini_custom_api_key', cleanG);
    else localStorage.removeItem('gemini_custom_api_key');
    if (cleanQ) localStorage.setItem('groq_custom_api_key', cleanQ);
    else localStorage.removeItem('groq_custom_api_key');
    if (cleanCfAcc) localStorage.setItem('tdmu_cf_account_id', cleanCfAcc);
    else localStorage.removeItem('tdmu_cf_account_id');
    if (cleanCfTok) localStorage.setItem('tdmu_cf_api_token', cleanCfTok);
    else localStorage.removeItem('tdmu_cf_api_token');
    if (cleanFal) localStorage.setItem('tdmu_fal_key', cleanFal);
    else localStorage.removeItem('tdmu_fal_key');

    setGeminiKey(cleanG);
    setGroqKey(cleanQ);
    setCfAccountId(cleanCfAcc);
    setCfApiToken(cleanCfTok);
    setFalKey(cleanFal);
    setSettingsOpen(false);
    notify('Đã cập nhật cấu hình API Key cho AI Biên tập & Tạo ảnh thành công!');
  };

  return {
    cfAccountId,
    cfApiToken,
    falKey,
    geminiKey,
    groqKey,
    saveAiSettings,
    serverKeyInfo,
    setCfAccountId,
    setCfApiToken,
    setFalKey,
    setGeminiKey,
    setGroqKey,
    setSettingsOpen,
    settingsOpen
  };
}
