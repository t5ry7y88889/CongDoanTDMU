import { useCallback } from 'react';
import { applyPhotoPlacementToHtml, shouldRouteToFullAutopilot } from './studioEditorUtils';
import { createMessageId, getEditorContent, nowTimeLabel, setEditorContent } from '../studioHelpers';
import { notify } from '../../../../utils/dialog';
import { stripDuplicateLeadAndTitle } from '../../../../utils/sanitizeHtml';

export default function useStudioAgentChat({ activeArticleId, activeChannel, activeDiff, aiPrompt, attachedFiles, autopilotPrompt, bodyHtml, chatBottomRef, chatMessages, clearSelection, editPromptText, editorRef, editorialBrief, eventPhotos, fbCaption, fetchDrafts, geminiKey, groqKey, insertPhoto, log, pushSnapshot, sapo, selectedText, setActiveArticleId, setActiveChannel, setActiveDiff, setAiInlineLoading, setAiLoading, setAiPrompt, setAutopilotLoading, setBodyHtml, setChatMessages, setEditPromptText, setEditingMsgId, setEventPhotos, setFactCheckLoading, setFactCheckReport, setFbCaption, setIsStartingNewArticle, setLastSaveTime, setPassageAuditLoading, setRollbackNotification, setSapo, setSnapshotStack, setTitle, setZaloText, showRollbackToast, title, zaloText }) {
  const streamAgentResponse = async ({ prompt, assistantMsgId, historyMessages = [], baseContextHtml, overrideSelectedText }) => {
    try {
      const currentHtml = baseContextHtml !== undefined ? baseContextHtml : (editorRef.current?.getData ? editorRef.current.getData() : bodyHtml);
      const activeSelectedText = overrideSelectedText !== undefined 
        ? overrideSelectedText 
        : (selectedText || editorRef.current?.getSelectedText?.() || '');

      const res = await fetch('/api/ai/agent-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...historyMessages.filter(m => (m.sender === 'user' || m.sender === 'ai') && m.text).map(m => ({ sender: m.sender, text: m.text })),
            { sender: 'user', text: prompt }
          ],
          context: {
            platform: activeChannel,
            article: { 
              id: activeArticleId, 
              title, 
              sapo, 
              bodyHtml: currentHtml 
            },
            attachedFiles,
            eventPhotos,
            editorialBrief,
            selectedText: activeSelectedText,
            channelContent: {
              fbCaption,
              zaloText
            }
          },
          apiKey: localStorage.getItem('gemini_custom_api_key') || '',
          groqApiKey: localStorage.getItem('groq_custom_api_key') || '',
          cloudflareAccountId: localStorage.getItem('tdmu_cf_account_id') || '',
          cloudflareApiToken: localStorage.getItem('tdmu_cf_api_token') || '',
          falApiKey: localStorage.getItem('tdmu_fal_key') || ''
        })
      });

      if (!res.ok) {
        let errText = `Máy chủ trả về lỗi HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error) errText = errJson.error;
        } catch {}
        throw new Error(errText);
      }
      if (!res.body) throw new Error('Không nhận được stream từ Agent Server');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let agentError = '';

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: !done });
        else if (done) buffer += decoder.decode();
        const lines = buffer.split('\n');
        buffer = done ? '' : (lines.pop() ?? '');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const ev = JSON.parse(line.slice(6));
            if (ev.type === 'error' || ev.error) {
              agentError = ev.error || 'Agent xử lý thất bại';
            } else if (ev.type === 'text-delta') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                text: (m.text || '') + (ev.delta || '')
              } : m));
            } else if (ev.type === 'tool-status' || ev.type === 'tool-call') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                toolCalls: [
                  ...(m.toolCalls || []).filter(tc => tc.toolName !== ev.toolName),
                  { toolName: ev.toolName, statusText: ev.statusText || `Đang gọi ${ev.toolName}...`, status: 'running' }
                ]
              } : m));
            } else if (ev.type === 'tool-result') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                toolCalls: (m.toolCalls || []).map(tc => tc.toolName === ev.toolName ? {
                  ...tc,
                  status: 'done',
                  result: ev.result
                } : tc)
              } : m));

              // Tác động trực tiếp vào Canvas hoặc giao diện dựa trên kết quả Tool
              if (ev.result && ev.result.action) {
                pushSnapshot(`AI Copilot: ${ev.result.action}`, 'gemini');
                if (ev.result.action === 'replace_selection' && ev.result.revisedText) {
                  let applied = false;
                  let cleanText = (ev.result.revisedText || '').trim();

                  // Vệ sinh & phòng thủ: Nếu phản hồi dính tiền tố xin lỗi hoặc prompt markers
                  if (/^(tôi xin lỗi|xin lỗi|dưới đây là|kết quả:)/i.test(cleanText) || cleanText.includes('YÊU CẦU CHỈNH SỬA') || cleanText.includes('ĐOẠN VĂN MỚI ĐÃ SỬA')) {
                    const quotedMatch = cleanText.match(/["'“]([^"'“”]{2,})["'”]$/);
                    if (quotedMatch && quotedMatch[1]) {
                      cleanText = quotedMatch[1].trim();
                    } else {
                      console.warn('[AdminStudio] Bỏ qua kết quả AI lỗi hoặc dính lời xin lỗi:', cleanText);
                      cleanText = '';
                    }
                  }

                  if (!cleanText) return;

                  // 1. Thử thay thế trực tiếp qua CKEditor model selection/range
                  if (editorRef.current?.replaceSelection) {
                    try {
                      editorRef.current.replaceSelection(cleanText);
                      const checkData = editorRef.current.getData?.() || '';
                      if (checkData.includes(cleanText)) applied = true;
                    } catch {}
                  }

                  // 2. Thử thay thế chuỗi trên HTML nội dung
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  const targetStr = (ev.result.targetText || selectedText || '').trim();
                  if (!applied && targetStr && curData) {
                    if (curData.includes(targetStr)) {
                      const nextHtml = curData.replace(targetStr, cleanText);
                      if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                      setBodyHtml(nextHtml);
                      applied = true;
                    } else {
                      // Tìm đoạn paragraph tương đồng nhất trong HTML và thay thế
                      const targetSnippet = targetStr.slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                      const pReg = new RegExp(`<p\\b[^>]*>[^<]*${targetSnippet}[^<]*<\\/p>`, 'i');
                      if (pReg.test(curData)) {
                        const nextHtml = curData.replace(pReg, `<p>${cleanText}</p>`);
                        if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                        setBodyHtml(nextHtml);
                        applied = true;
                      }
                    }
                  }

                  if (applied) {
                    const updated = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || '');
                    setBodyHtml(updated);
                    showRollbackToast('Đã sửa đoạn văn bản trực tiếp trên Canvas!');
                  } else {
                    console.warn('[AdminStudio] Không tìm thấy vị trí targetText để tự thay thế, không tự ý chèn xuống cuối bài.');
                  }

                  clearSelection();
                } else if (ev.result.action === 'find_and_replace' && ev.result.findText) {
                  const { findText, replaceWith = '', scope = 'all' } = ev.result;

                  // 1. Thay thế trên thân bài Canvas (CKEditor)
                  if (scope === 'all' || scope === 'body') {
                    const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                    if (curData && curData.includes(findText)) {
                      const nextData = curData.replaceAll(findText, replaceWith);
                      if (editorRef.current?.setData) editorRef.current.setData(nextData);
                      setBodyHtml(nextData);
                    } else if (curData) {
                      const safeEsc = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                      const reg = new RegExp(safeEsc, 'gi');
                      if (reg.test(curData)) {
                        const nextData = curData.replace(reg, replaceWith);
                        if (editorRef.current?.setData) editorRef.current.setData(nextData);
                        setBodyHtml(nextData);
                      }
                    }
                  }

                  // 2. Thay thế trên đoạn mở đầu Sapo
                  if ((scope === 'all' || scope === 'sapo') && sapo && sapo.includes(findText)) {
                    setSapo(sapo.replaceAll(findText, replaceWith));
                  }

                  // 3. Thay thế trên Tiêu đề bài viết
                  if ((scope === 'all' || scope === 'title') && title && title.includes(findText)) {
                    setTitle(title.replaceAll(findText, replaceWith));
                  }

                  showRollbackToast(`Đã thay thế "${findText}" thành "${replaceWith}" trên toàn bài!`);
                } else if (ev.result.action === 'replace_block' && ev.result.newBlockHtml) {
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  let nextHtml = curData;
                  const target = (ev.result.headingTarget || '').trim();
                  if (ev.result.isFullReplace || !target || target === 'undefined') {
                    nextHtml = ev.result.newBlockHtml;
                  } else if (curData.includes(target)) {
                    nextHtml = curData.replaceAll(target, ev.result.newBlockHtml);
                  } else {
                    const safeEsc = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const reg = new RegExp(safeEsc, 'i');
                    if (reg.test(curData)) {
                      nextHtml = curData.replace(reg, ev.result.newBlockHtml);
                    } else {
                      nextHtml = curData ? `${curData}\n${ev.result.newBlockHtml}` : ev.result.newBlockHtml;
                    }
                  }
                  if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                  setBodyHtml(nextHtml);
                  showRollbackToast(ev.result.isFullReplace || !target || target === 'undefined' ? 'Đã cập nhật toàn bộ nội dung bài viết!' : 'Đã thay thế phân đoạn trên Canvas!');
                } else if (ev.result.action === 'insert_block' && ev.result.contentHtml) {
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  const nextHtml = ev.result.position === 'top' ? (ev.result.contentHtml + '\n' + curData) : (curData + '\n' + ev.result.contentHtml);
                  if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                  setBodyHtml(nextHtml);
                } else if (ev.result.action === 'update_headline' && ev.result.headline) {
                  setTitle(ev.result.headline);
                  showRollbackToast(`Đã cập nhật tiêu đề mới: "${ev.result.headline.slice(0, 35)}..."`);
                } else if (ev.result.action === 'update_sapo' && ev.result.sapo) {
                  setSapo(ev.result.sapo);
                  showRollbackToast('Đã cập nhật đoạn mở đầu Sapo 5W1H.');
                } else if (ev.result.action === 'update_facebook' && ev.result.content) {
                  setFbCaption(ev.result.content);
                } else if (ev.result.action === 'update_zalo' && ev.result.content) {
                  setZaloText(ev.result.content);
                } else if (ev.result.action === 'insert_channel_links') {
                  if (activeChannel === 'fb' && ev.result.facebookSnippet) {
                    setFbCaption(prev => prev ? prev.trim() + '\n\n' + ev.result.facebookSnippet : ev.result.facebookSnippet);
                    showRollbackToast('Đã chèn liên kết vào Facebook!');
                  } else if (activeChannel === 'zalo' && ev.result.zaloSnippet) {
                    setZaloText(prev => prev ? prev.trim() + '\n\n' + ev.result.zaloSnippet : ev.result.zaloSnippet);
                    showRollbackToast('Đã chèn liên kết vào Zalo OA!');
                  }
                } else if (ev.result.action === 'apply_block_patches' && typeof ev.result.nextHtml === 'string') {
                  if (editorRef.current?.setData) editorRef.current.setData(ev.result.nextHtml);
                  setBodyHtml(ev.result.nextHtml);
                  showRollbackToast(ev.result.reason || `Đã cập nhật ${ev.result.appliedCount || 1} khối nội dung trên bài viết.`);
                } else if (ev.result.action === 'fact_check_report' && ev.result.report) {
                  setFactCheckReport(ev.result.report);
                  showRollbackToast(`Kiểm chứng xong: Độ tin cậy ${ev.result.report.trustScore}/100.`);
                } else if (ev.result.action === 'insert_photo') {
                  insertPhoto(ev.result.imageUrl, ev.result.caption);
                } else if (ev.result.action === 'place_or_swap_photo' && ev.result.imageUrl) {
                  const { mode = 'insert_after', blockId, imageUrl, caption = '' } = ev.result;
                  if (mode === 'set_cover') {
                    setEventPhotos((prev) => {
                      const exists = prev.some((p) => p.url === imageUrl);
                      if (exists) {
                        return prev.map((p) => ({ ...p, isFeatured: p.url === imageUrl }));
                      }
                      return [
                        { url: imageUrl, caption: caption || 'Ảnh đại diện sự kiện', isFeatured: true, selected: true, fileName: `cover_${Date.now()}.jpg` },
                        ...prev.map((p) => ({ ...p, isFeatured: false }))
                      ];
                    });
                    showRollbackToast('Đã cập nhật ảnh đại diện bài viết.');
                  } else {
                    const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                    const nextHtml = applyPhotoPlacementToHtml(curData, { mode, blockId, imageUrl, caption });
                    if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                    setBodyHtml(nextHtml);
                    setEventPhotos((prev) => (
                      prev.some((p) => p.url === imageUrl)
                        ? prev
                        : [...prev, { url: imageUrl, caption: caption || 'Ảnh minh họa', isFeatured: prev.length === 0, selected: true, fileName: `placed_${Date.now()}.jpg` }]
                    ));
                    showRollbackToast(mode === 'swap_block' ? 'Đã thay ảnh tại khối nội dung trên bài viết.' : 'Đã chèn ảnh vào đúng vị trí trong bài viết.');
                  }
                } else if ((ev.result.action === 'ai_image_generated' || ev.result.action === 'generate_ai_image') && (ev.result.url || ev.result.imageUrl)) {
                  const genUrl = ev.result.url || ev.result.imageUrl;
                  const genCaption = ev.result.caption || 'Ảnh minh họa tạo bởi AI FLUX';
                  setEventPhotos((prev) => (
                    prev.some((p) => p.url === genUrl)
                      ? prev
                      : [...prev, { url: genUrl, caption: genCaption, context: `Ảnh AI (${ev.result.provider || 'FLUX'})`, isFeatured: prev.length === 0, selected: true, fileName: `ai_flux_${Date.now()}.png` }]
                  ));
                  showRollbackToast('Đã tạo ảnh AI (FLUX) và đưa vào kho ảnh sự kiện.');
                } else if (ev.result.action === 'draft_saved') {
                  fetchDrafts();
                  setLastSaveTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
                }
              }
            } else if (ev.type === 'finish') {
              // Lưu snapshot phiên bản câu trả lời của AI bao gồm đầy đủ Tiêu đề, Sapo, Canvas và Đa kênh
              setChatMessages(prev => prev.map(m => {
                if (m.id === assistantMsgId) {
                  const finalHtml = getEditorContent(editorRef.current, bodyHtml);
                  const finalSnap = {
                    title: title || '',
                    sapo: sapo || '',
                    bodyHtml: finalHtml,
                    fbCaption: fbCaption || '',
                    zaloText: zaloText || ''
                  };
                  const newVer = {
                    text: m.text,
                    toolCalls: m.toolCalls || [],
                    ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    canvasSnapshot: finalHtml,
                    articleSnapshot: finalSnap
                  };
                  const currentVers = m.versions || [];
                  const updatedVers = [...currentVers, newVer];
                  return {
                    ...m,
                    canvasSnapshot: finalHtml,
                    articleSnapshot: finalSnap,
                    versions: updatedVers,
                    versionIndex: updatedVers.length - 1
                  };
                }
                return m;
              }));
            }
          } catch {}
        }
        if (done) break;
      }
      if (agentError) throw new Error(agentError);
    } catch (err) {
      setChatMessages(p => p.map(m => m.id === assistantMsgId ? {
        ...m,
        text: (m.text ? m.text + '\n\n' : '') + 'Lỗi Trợ lý AI: ' + err.message
      } : m));
      showRollbackToast('Lỗi Trợ lý AI: ' + err.message);
    } finally {
      setAiLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ── Article Snapshot Helpers (Title, Sapo, Canvas, Facebook, Zalo) ───────────
  const captureArticleSnapshot = () => ({
    title: title || '',
    sapo: sapo || '',
    bodyHtml: getEditorContent(editorRef.current, bodyHtml || ''),
    fbCaption: fbCaption || '',
    zaloText: zaloText || ''
  });

  const restoreArticleSnapshot = (snap) => {
    if (!snap) return;
    if (typeof snap === 'string') {
      setBodyHtml(snap);
      setEditorContent(editorRef.current, snap);
      return;
    }
    if (snap.title !== undefined) setTitle(snap.title);
    if (snap.sapo !== undefined) setSapo(snap.sapo);
    const body = snap.bodyHtml !== undefined ? snap.bodyHtml : null;
    if (body !== null && body !== undefined) {
      setBodyHtml(body);
      setEditorContent(editorRef.current, body);
    }
    if (snap.fbCaption !== undefined) setFbCaption(snap.fbCaption);
    if (snap.zaloText !== undefined) setZaloText(snap.zaloText);
  };

  const restoreEditorHTML = useCallback((html) => {
    if (!html) return;
    setBodyHtml(html);
    setEditorContent(editorRef.current, html);
  }, [editorRef, setBodyHtml]);

  // AI Inline Edit (Bubble Menu: Groq qwen3.8-27b)
  const handleAiInlineEdit = useCallback(async (selectedText, instruction) => {
    if (!selectedText?.trim() || !instruction?.trim()) return;
    setAiInlineLoading(true);

    // Capture snapshot TRƯỚC khi sửa
    pushSnapshot(`Sửa tại chỗ: "${selectedText.slice(0, 30)}..."`, 'groq');

    try {
      const res = await fetch('/api/ai/inline-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedText,
          instruction,
          action: 'rewrite',
          fullContext: editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? bodyHtml,
          apiKey: groqKey || undefined,
          preferGroq: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi server');

      const rewritten = (data.rewrittenText || data.result || '').trim();
      if (!rewritten) throw new Error('AI không trả về kết quả');

      // Apply vào đúng chỗ selection của CKEditor
      let applied = false;
      const editorInstance = editorRef.current;
      if (editorInstance?.replaceSelection) {
        applied = editorInstance.replaceSelection(rewritten);
      }
      if (!applied) {
        // Fallback: thay thế chuỗi trên HTML
        const currentHtml = editorInstance?.getHTML?.() ?? editorInstance?.getData?.() ?? bodyHtml;
        if (currentHtml.includes(selectedText)) {
          const newHtml = currentHtml.replace(selectedText, rewritten);
          restoreEditorHTML(newHtml);
        }
      }
      setTimeout(() => {
        const newHtml = editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? '';
        if (newHtml) setBodyHtml(newHtml);
      }, 50);
      clearSelection();
      log(`Trợ lý AI sửa tại chỗ: "${selectedText.slice(0, 30)}..."`, 'done');
      showRollbackToast('Đã sửa đoạn văn bản thành công!');
    } catch (err) {
      // Rollback nếu lỗi
      setSnapshotStack(s => s.slice(0, -1));
      setRollbackNotification(`Lỗi inline edit: ${err.message}`);
      setTimeout(() => setRollbackNotification(''), 3000);
      log(`Inline edit thất bại: ${err.message}`, 'error');
    } finally {
      setAiInlineLoading(false);
    }
  }, [bodyHtml, groqKey, pushSnapshot, log, clearSelection, restoreEditorHTML, showRollbackToast, editorRef, setAiInlineLoading, setBodyHtml, setRollbackNotification, setSnapshotStack]);

  const runPassageAudit = useCallback(async (passageOverride = '') => {
    const passage = String(passageOverride || selectedText || editorRef.current?.getSelectedText?.() || '').trim();
    if (!passage) {
      showRollbackToast('Hãy bôi đen đoạn văn cần kiểm tra hoặc hỏi trực tiếp trong ô chat.');
      return;
    }
    setPassageAuditLoading(true);
    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    const userMsgId = createMessageId();
    const ts = nowTimeLabel();
    setChatMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        text: 'Chỗ này có sao không?',
        scope: `Đoạn (${passage.length} ký tự)`,
        selectedText: passage,
        ts,
        canvasSnapshot: currentHtml
      }
    ]);
    try {
      const res = await fetch('/api/ai/passage-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passage,
          fullArticle: [title, sapo, currentHtml.replace(/<[^>]*>/g, ' ')].filter(Boolean).join('\n\n'),
          sourceText: editorialBrief?.resultsSummary || '',
          attachedFiles: attachedFiles.filter((f) => f.type !== 'image').map((f) => ({
            name: f.name,
            text: (f.text || f.rawText || '').slice(0, 10000)
          })),
          apiKey: geminiKey || localStorage.getItem('gemini_custom_api_key') || '',
          groqApiKey: groqKey || localStorage.getItem('groq_custom_api_key') || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Lỗi kiểm tra đoạn văn (HTTP ${res.status})`);
      }
      setChatMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: 'ai',
          type: 'passage_audit',
          passage,
          verdict: data.verdict,
          summary: data.summary,
          trustScore: data.trustScore,
          slopScore: data.slopScore,
          styleIssues: Array.isArray(data.styleIssues) ? data.styleIssues : [],
          items: Array.isArray(data.items) ? data.items : [],
          ts: nowTimeLabel()
        }
      ]);
      showRollbackToast('Đã kiểm tra đoạn văn bản (không ghi đè bài viết).');
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: 'ai',
          text: `Không thể kiểm tra đoạn văn: ${err.message}`,
          ts: nowTimeLabel()
        }
      ]);
      showRollbackToast(`Lỗi soát đoạn: ${err.message}`);
    } finally {
      setPassageAuditLoading(false);
      const bottomEl = chatBottomRef.current;
      bottomEl?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedText, bodyHtml, title, sapo, editorialBrief, attachedFiles, geminiKey, groqKey, showRollbackToast, chatBottomRef, editorRef, setChatMessages, setPassageAuditLoading]);

  const runAi = async (overridePrompt = null) => {
    const prompt = (overridePrompt || aiPrompt).trim();
    if (!prompt) return;
    setAiPrompt('');

    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    const capturedSelected = selectedText || editorRef.current?.getSelectedText?.() || '';

    // Chỉ chuyển sang runAutopilot khi thân bài trống hoặc yêu cầu lập toàn bài mới rõ ràng
    if (shouldRouteToFullAutopilot(prompt, currentHtml, capturedSelected, activeChannel)) {
      runAutopilot(prompt);
      return;
    }

    setAiLoading(true);
    const isSelection = Boolean(capturedSelected);
    const userMsgId = createMessageId();
    const assistantMsgId = createMessageId();
    const currentSnap = captureArticleSnapshot();

    const newUserMsg = {
      id: userMsgId,
      sender: 'user',
      text: prompt,
      scope: isSelection ? `Đoạn (${capturedSelected.length} ký tự)` : 'Toàn bài',
      selectedText: capturedSelected,
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap,
      versions: [
        {
          text: prompt,
          selectedText: capturedSelected,
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          canvasSnapshot: currentHtml,
          articleSnapshot: currentSnap,
          subsequentMessages: []
        }
      ],
      versionIndex: 0
    };

    const newAssistantMsg = {
      id: assistantMsgId,
      sender: 'ai',
      text: '',
      toolCalls: [],
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      promptUserMsgId: userMsgId,
      initialCanvasSnapshot: currentHtml,
      initialArticleSnapshot: currentSnap,
      selectedText: capturedSelected,
      versions: [],
      versionIndex: 0
    };

    const historyMessages = [...chatMessages];
    setChatMessages(p => [...p, newUserMsg, newAssistantMsg]);

    await streamAgentResponse({
      prompt,
      assistantMsgId,
      historyMessages,
      baseContextHtml: currentHtml,
      overrideSelectedText: capturedSelected
    });
  };

  // 1. Chỉnh sửa lệnh của User (Edit Prompt)
  const startEditUserPrompt = (msg) => {
    setEditingMsgId(msg.id);
    setEditPromptText(msg.text || '');
  };

  const cancelEditUserPrompt = () => {
    setEditingMsgId(null);
    setEditPromptText('');
  };

  const submitEditUserPrompt = async (msgId) => {
    const newPrompt = editPromptText.trim();
    if (!newPrompt) return;

    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const userMsg = chatMessages[msgIdx];
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Snapshot nhánh hiện tại vào phiên bản hiện tại trước khi rẽ nhánh mới
    const currentVerIdx = userMsg.versionIndex || 0;
    const existingVersions = userMsg.versions && userMsg.versions.length > 0 
      ? [...userMsg.versions]
      : [{ text: userMsg.text, ts: userMsg.ts, canvasSnapshot: userMsg.canvasSnapshot || currentHtml, articleSnapshot: userMsg.articleSnapshot || currentSnap, subsequentMessages: chatMessages.slice(msgIdx + 1) }];

    existingVersions[currentVerIdx] = {
      ...existingVersions[currentVerIdx],
      subsequentMessages: chatMessages.slice(msgIdx + 1),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };

    const activeSelectedText = userMsg.selectedText || selectedText || editorRef.current?.getSelectedText?.() || '';
    const restoreSnap = userMsg.articleSnapshot || userMsg.canvasSnapshot || currentSnap;
    const restoreCanvas = restoreSnap?.bodyHtml || (typeof restoreSnap === 'string' ? restoreSnap : currentHtml);

    const newVersion = {
      text: newPrompt,
      selectedText: activeSelectedText,
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      canvasSnapshot: restoreCanvas,
      articleSnapshot: restoreSnap,
      subsequentMessages: []
    };
    const updatedVersions = [...existingVersions, newVersion];
    const newVerIdx = updatedVersions.length - 1;

    // Khôi phục canvas & toàn bộ bài viết về trạng thái trước khi chạy các lệnh sau
    restoreArticleSnapshot(restoreSnap);

    const assistantMsgId = createMessageId();
    const newAssistantMsg = {
      id: assistantMsgId,
      sender: 'ai',
      text: '',
      toolCalls: [],
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      promptUserMsgId: userMsg.id,
      initialCanvasSnapshot: restoreCanvas,
      initialArticleSnapshot: restoreSnap,
      selectedText: activeSelectedText,
      versions: [],
      versionIndex: 0
    };

    const updatedUserMsg = {
      ...userMsg,
      text: newPrompt,
      selectedText: activeSelectedText,
      articleSnapshot: restoreSnap,
      canvasSnapshot: restoreCanvas,
      versions: updatedVersions,
      versionIndex: newVerIdx
    };

    const historyMessages = chatMessages.slice(0, msgIdx);
    setChatMessages([...historyMessages, updatedUserMsg, newAssistantMsg]);
    setEditingMsgId(null);
    setEditPromptText('');
    setAiLoading(true);

    showRollbackToast(`Đã tạo nhánh phiên bản lệnh mới (${newVerIdx + 1}/${updatedVersions.length})`);
    await streamAgentResponse({
      prompt: newPrompt,
      assistantMsgId,
      historyMessages,
      baseContextHtml: restoreCanvas,
      overrideSelectedText: activeSelectedText
    });
  };

  // 2. Chuyển đổi giữa các phiên bản lệnh của User (< 1 / 3 >)
  const navigateUserPromptVersion = (msgId, direction) => {
    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const userMsg = chatMessages[msgIdx];
    if (!userMsg.versions || userMsg.versions.length <= 1) return;

    const curIdx = userMsg.versionIndex || 0;
    const targetIdx = curIdx + direction;
    if (targetIdx < 0 || targetIdx >= userMsg.versions.length) return;

    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Lưu snapshot nhánh hiện tại
    const updatedVersions = [...userMsg.versions];
    updatedVersions[curIdx] = {
      ...updatedVersions[curIdx],
      subsequentMessages: chatMessages.slice(msgIdx + 1),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };

    const targetVer = updatedVersions[targetIdx];
    const restoredUserMsg = {
      ...userMsg,
      text: targetVer.text,
      versionIndex: targetIdx,
      versions: updatedVersions
    };

    // Khôi phục toàn bộ bài viết (Title, Sapo, Canvas, FB, Zalo)
    restoreArticleSnapshot(targetVer.articleSnapshot || targetVer.canvasSnapshot);

    // Khôi phục chat branch
    setChatMessages([
      ...chatMessages.slice(0, msgIdx),
      restoredUserMsg,
      ...(targetVer.subsequentMessages || [])
    ]);

    showRollbackToast(`Đã chuyển sang phiên bản lệnh ${targetIdx + 1}/${updatedVersions.length}`);
  };

  // 3. Tạo lại câu trả lời AI (Regenerate Response)
  const regenerateAiResponse = async (aiMsgId) => {
    const aiIdx = chatMessages.findIndex(m => m.id === aiMsgId);
    if (aiIdx === -1) return;

    const aiMsg = chatMessages[aiIdx];
    const prevUserMsg = chatMessages.slice(0, aiIdx).reverse().find(m => m.sender === 'user');
    if (!prevUserMsg) return;

    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Khôi phục canvas & bài viết về trước khi AI này can thiệp
    const baseSnap = aiMsg.initialArticleSnapshot || prevUserMsg.articleSnapshot || aiMsg.initialCanvasSnapshot || prevUserMsg.canvasSnapshot || currentSnap;
    restoreArticleSnapshot(baseSnap);

    const baseCanvas = baseSnap?.bodyHtml || (typeof baseSnap === 'string' ? baseSnap : currentHtml);
    const activeSelectedText = aiMsg.selectedText || prevUserMsg.selectedText || selectedText || editorRef.current?.getSelectedText?.() || '';

    // Lưu câu trả lời hiện tại vào versions nếu chưa có
    const curVer = {
      text: aiMsg.text,
      toolCalls: aiMsg.toolCalls || [],
      ts: aiMsg.ts,
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };
    const existingVersions = aiMsg.versions && aiMsg.versions.length > 0
      ? [...aiMsg.versions]
      : [curVer];

    // Reset nội dung đang hiển thị để chuẩn bị stream lượt mới
    setChatMessages(prev => prev.map(m => m.id === aiMsgId ? {
      ...m,
      text: '',
      toolCalls: [],
      selectedText: activeSelectedText,
      versions: existingVersions,
      versionIndex: existingVersions.length
    } : m));

    setAiLoading(true);
    showRollbackToast('Đang tạo lại phương án trả lời mới...');

    const historyMessages = chatMessages.slice(0, aiIdx - 1);
    await streamAgentResponse({
      prompt: prevUserMsg.text,
      assistantMsgId: aiMsgId,
      historyMessages,
      baseContextHtml: baseCanvas,
      overrideSelectedText: activeSelectedText
    });
  };

  // 4. Chuyển đổi giữa các câu trả lời của AI (< 1 / 2 >)
  const navigateAiResponseVersion = (aiMsgId, direction) => {
    const aiMsg = chatMessages.find(m => m.id === aiMsgId);
    if (!aiMsg || !aiMsg.versions || aiMsg.versions.length <= 1) return;

    const curIdx = aiMsg.versionIndex || 0;
    const targetIdx = curIdx + direction;
    if (targetIdx < 0 || targetIdx >= aiMsg.versions.length) return;

    const targetVer = aiMsg.versions[targetIdx];
    setChatMessages(prev => prev.map(m => m.id === aiMsgId ? {
      ...m,
      text: targetVer.text,
      toolCalls: targetVer.toolCalls || [],
      versionIndex: targetIdx
    } : m));

    restoreArticleSnapshot(targetVer.articleSnapshot || targetVer.canvasSnapshot);

    showRollbackToast(`Đã chuyển sang câu trả lời ${targetIdx + 1}/${aiMsg.versions.length}`);
  };

  // 5. Rollback nhiều lượt quay lại thời điểm này
  const rollbackToTurn = (msgId) => {
    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const msg = chatMessages[msgIdx];
    // NẾU là tin nhắn AI: Người dùng bấm rollback để HOÀN TÁC thay đổi của AI này,
    // nên cần khôi phục trạng thái TRƯỚC KHI AI CHẠY (initialArticleSnapshot) và xóa bỏ lượt trả lời này!
    // NẾU là tin nhắn User: Khôi phục trạng thái trước khi gửi lệnh này (articleSnapshot)
    const isAi = msg.sender === 'ai';
    const snap = isAi
      ? (msg.initialArticleSnapshot || msg.initialCanvasSnapshot || msg.articleSnapshot)
      : (msg.articleSnapshot || msg.canvasSnapshot || msg.initialArticleSnapshot);

    if (snap) {
      restoreArticleSnapshot(snap);
    }

    if (isAi) {
      // Cắt bỏ lượt trả lời của AI này và tất cả tin nhắn sau nó
      setChatMessages(chatMessages.slice(0, msgIdx));
      showRollbackToast('Đã hoàn tác toàn bộ thay đổi của AI và đưa bài viết về trạng thái trước đó.');
    } else {
      // Cắt bỏ lượt lệnh này và các câu trả lời sau nó, đưa text lệnh vào ô nhập để người dùng gõ lại
      setChatMessages(chatMessages.slice(0, msgIdx));
      setAiPrompt(msg.text || '');
      showRollbackToast('Đã đưa bài viết về trước lượt lệnh này.');
    }
  };

  const runFactCheck = async (useLlm = false) => {
    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    if (!String(title || sapo || currentHtml).trim()) {
      showRollbackToast('Bài viết chưa có nội dung để kiểm chứng.');
      return;
    }
    setFactCheckLoading(true);
    try {
      const res = await fetch('/api/ai/fact-check-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          sapo,
          bodyHtml: currentHtml,
          attachedFiles: attachedFiles.filter((f) => f.type !== 'image').map((f) => ({
            name: f.name,
            rawText: (f.rawText || f.text || '').slice(0, 8000),
            markdown: (f.markdown || '').slice(0, 8000)
          })),
          apiKey: geminiKey || '',
          groqApiKey: groqKey || '',
          useLlm
        })
      }).then((r) => r.json());
      if (res.success && res.data) {
        setFactCheckReport(res.data);
        showRollbackToast(`Kiểm chứng xong: ${res.data.trustScore}/100 (${res.data.counts?.contradicted || 0} sai lệch).`);
      } else {
        showRollbackToast(res.error || 'Không thể chạy kiểm chứng.');
      }
    } catch {
      showRollbackToast('Lỗi kết nối máy chủ khi kiểm chứng.');
    } finally {
      setFactCheckLoading(false);
    }
  };

  const applySuggestedFactFix = (fix) => {
    if (!fix?.findText || !fix?.replaceWith) return;
    const { findText, replaceWith } = fix;
    let changed = false;
    if (title && title.includes(findText)) {
      setTitle(title.replaceAll(findText, replaceWith));
      changed = true;
    }
    if (sapo && sapo.includes(findText)) {
      setSapo(sapo.replaceAll(findText, replaceWith));
      changed = true;
    }
    const curHtml = getEditorContent(editorRef.current, bodyHtml);
    if (curHtml && curHtml.includes(findText)) {
      const nextHtml = curHtml.replaceAll(findText, replaceWith);
      if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
      setBodyHtml(nextHtml);
      changed = true;
    }
    if (changed) {
      showRollbackToast(`Đã sửa "${findText}" thành "${replaceWith}".`);
      setTimeout(() => runFactCheck(false), 150);
    } else {
      showRollbackToast('Không tìm thấy cụm từ gốc trên bài để sửa tự động.');
    }
  };

  const acceptDiff = (targetDiff = null) => {
    const diff = targetDiff || activeDiff;
    if (!diff) return;
    if (diff.isSelection) {
      if (editorRef.current?.replaceSelection) {
        editorRef.current.replaceSelection(diff.rewritten);
      }
      clearSelection();
      const updated = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || '');
      setBodyHtml(updated);
    } else {
      if (editorRef.current?.setData) {
        const clean = diff.rewritten.split('\n\n').filter(p => p.trim()).map(p => `<p>${p.trim()}</p>`).join('');
        editorRef.current.setData(clean);
        setBodyHtml(clean);
      }
    }
    // Cập nhật trạng thái tại chỗ trong thẻ Diff, ngăn spam nút bấm và spam tin nhắn lặp lại
    setChatMessages(prev => prev.map(m => (m.id === diff.id) ? { ...m, isAccepted: true } : m));
    setActiveDiff(null);
  };

  const handleGenerateFromBrief = async ({ brief, selectedPhotos = [] }) => {
    setIsStartingNewArticle(false);
    setActiveChannel('web');
    const promptSummary = brief?.eventName
      ? `Chấp bút bài báo chuẩn giọng Công đoàn TDMU cho sự kiện "${brief.eventName}" tuân thủ nghiêm ngặt Phiếu Tóm Tắt, dòng thời gian và bộ ảnh đã duyệt.`
      : 'Chấp bút bài báo chuẩn giọng Công đoàn TDMU từ Phiếu Tóm Tắt và các ảnh minh chứng đã chọn.';
    await runAutopilot(promptSummary, {
      editorialBrief: brief,
      genre: brief?.genre || 'tin_hoat_dong',
      selectedPhotos,
      files: attachedFiles,
      photos: selectedPhotos.length > 0 ? selectedPhotos : eventPhotos
    });
  };

  const runAutopilot = async (customPrompt = null, dossierData = null) => {
    const files = dossierData?.files ?? attachedFiles;
    const photos = dossierData?.photos ?? eventPhotos;
    const promptToUse = customPrompt || autopilotPrompt || aiPrompt;
    if (!promptToUse && !files.length && !bodyHtml) {
      notify('Vui lòng nạp hồ sơ tư liệu hoặc nhập yêu cầu chỉ đạo trong ô chat!');
      return;
    }
    pushSnapshot(`Trước khi chạy Autopilot: "${(promptToUse || 'Chấp bút').slice(0, 30)}..."`, 'autopilot');
    setAutopilotLoading(true);
    setAiPrompt('');

    const progressMsgId = Date.now();
    setChatMessages(p => [
      ...p,
      {
        id: progressMsgId,
        sender: 'ai',
        type: 'progress',
        title: 'Trợ lý AI: Đang soạn thảo bài viết tự động',
        steps: [
          { id: 'read', text: 'Đang đọc hiểu & bóc tách toàn bộ tư liệu nguồn...', status: 'running' }
        ],
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    try {
      const activeBrief = dossierData?.editorialBrief || (editorialBrief?.eventName || editorialBrief?.timeline?.length ? editorialBrief : undefined);
      const selectedPhotosPayload = dossierData?.selectedPhotos
        || photos.filter((p) => p.selected !== false).map((p) => ({
          url: p.url,
          caption: p.caption || '',
          timelineId: p.timelineId || null,
          placement: p.isFeatured ? 'cover' : (p.placement || 'auto')
        }));

      const payload = {
        sourceText: dossierData?.sourceText ?? (bodyHtml ? `Tiêu đề: ${title}\nSapo: ${sapo}\nNội dung: ${bodyHtml.replace(/<[^>]*>/g, ' ')}` : ''),
        userPrompt: promptToUse || 'Lập bài báo website truyền thông Công Đoàn TDMU hoàn chỉnh, trang trọng từ hồ sơ tư liệu.',
        genre: dossierData?.genre || activeBrief?.genre || editorialBrief?.genre || 'tin_hoat_dong',
        filesInfo: files.map(f => ({ name: f.name, size: f.size, type: f.type, documentId: f.documentId || undefined, text: f.text || '' })),
        photos,
        editorialBrief: activeBrief,
        selectedPhotos: selectedPhotosPayload,
        apiKey: localStorage.getItem('gemini_custom_api_key') || '',
        groqApiKey: localStorage.getItem('groq_custom_api_key') || ''
      };
      const response = await fetch('/api/ai/autopilot-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        let errText = `Máy chủ trả về lỗi HTTP ${response.status}`;
        try {
          const errJson = await response.json();
          if (errJson?.error) errText = errJson.error;
        } catch {}
        throw new Error(errText);
      }
      if (!response.body) throw new Error('Không nhận được stream từ server');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      let streamError = '';
      let webHtml = '';
      let fbCap = '';
      let zaloMsg = '';

      setChatMessages(p => p.map(m => m.id === progressMsgId ? {
        ...m,
        steps: [
          { id: 'read', text: 'Đã phân tích hồ sơ tư liệu nguồn', status: 'done' },
          { id: 'stream', text: 'Đang chấp bút Master Article & stream lên Canvas...', status: 'running' }
        ]
      } : m));

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: !done });
        else if (done) buffer += decoder.decode();
        const lines = buffer.split('\n');
        buffer = done ? '' : (lines.pop() ?? '');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.error || evt.step === 'error') {
              streamError = evt.error || 'Không thể hoàn tất bài viết';
            } else if (evt.step === 'web_reset') {
              webHtml = '';
              setBodyHtml('');
              if (editorRef.current?.setData) editorRef.current.setData('');
            } else if (evt.step === 'web_chunk') {
              webHtml += evt.chunk || '';
              
              // Trích xuất Title và Sapo theo thời gian thực để cập nhật các ô thông tin phía trên
              const tMatch = webHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
              if (tMatch) {
                const extTitle = tMatch[1].replace(/<[^>]*>/g, '').trim();
                if (extTitle) setTitle(extTitle);
              }
              const sMatch = webHtml.match(/<p class="sapo"[^>]*>([\s\S]*?)<\/p>/i);
              if (sMatch) {
                const extSapo = sMatch[1].replace(/<[^>]*>/g, '').trim();
                if (extSapo) setSapo(extSapo);
              }

              // Cập nhật state bài viết đồng bộ liên tục
              setBodyHtml(webHtml);
              setEditorContent(editorRef.current, webHtml);
            } else if (evt.step === 'web_auto_fixed') {
              webHtml = evt.webContent || webHtml;
              setBodyHtml(webHtml);
              setEditorContent(editorRef.current, webHtml);
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => s.status === 'running' ? { ...s, status: 'done' } : s),
                  { id: 'autofix', text: evt.message || 'Đã tự nắn sửa vòng 1/1 và đối chiếu lại dữ kiện.', status: 'done' }
                ]
              } : m));
            } else if (evt.step === 'social_done') {
              fbCap = evt.facebook?.caption || '';
              zaloMsg = evt.zalo?.message || '';
              setFbCaption(fbCap);
              setZaloText(zaloMsg);
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => s.id === 'stream' ? { ...s, status: 'done' } : s),
                  { id: 'social', text: 'Chuyển thể thành công FB Fanpage & Zalo OA', status: 'done' },
                  { id: 'finalize', text: 'Đang hoàn tất và lưu trữ bản thảo...', status: 'running' }
                ]
              } : m));
            } else if (evt.step === 'all_done') {
              completed = true;
              const nextTitle = evt.title || title;
              const nextSapo = evt.summary || sapo;
              if (evt.title) setTitle(evt.title);
              if (evt.summary) setSapo(evt.summary);
              const finalHtml = stripDuplicateLeadAndTitle(evt.webContent || webHtml, nextTitle, nextSapo);
              setBodyHtml(finalHtml);
              if (editorRef.current?.setData) editorRef.current.setData(finalHtml);
              setActiveArticleId(evt.articleId || null);
              if (evt.factCheck) {
                setFactCheckReport(evt.factCheck);
              }
              fetchDrafts();
              const trustNote = typeof evt.factCheck?.trustScore === 'number'
                ? ` (Kiểm chứng tự động: ${evt.factCheck.trustScore}/100)`
                : '';
              const autoFixNote = evt.autoFix?.accepted
                ? ` · Đã tự nắn sửa 1/1 vòng (${evt.autoFix.beforeBlockingCount}→${evt.autoFix.afterBlockingCount} lỗi)`
                : '';
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => ({ ...s, status: 'done' })),
                  { id: 'done', text: `Đã hoàn tất bài viết và lưu vào cơ sở dữ liệu${trustNote}${autoFixNote}.`, status: 'done' }
                ]
              } : m));
            }
          } catch {}
        }
        if (done) break;
      }
      if (streamError) throw new Error(streamError);
      if (!completed) throw new Error('Kết nối bị ngắt trước khi hoàn tất và lưu bài. Vui lòng thử lại.');
      if (!webHtml.trim()) throw new Error('AI không trả về nội dung');
    } catch (err) {
      setChatMessages(p => p.map(m => m.id === progressMsgId ? {
        ...m,
        steps: [
          ...m.steps.map(s => s.status === 'running' ? { ...s, status: 'error' } : s),
          { id: 'err', text: 'Lỗi: ' + err.message, status: 'error' }
        ]
      } : m));
      showRollbackToast('Lỗi AI viết bài: ' + err.message);
      notify('Không thể tạo bài viết bằng AI:\n' + err.message);
    } finally {
      setAutopilotLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return {
    acceptDiff,
    applySuggestedFactFix,
    cancelEditUserPrompt,
    handleAiInlineEdit,
    handleGenerateFromBrief,
    navigateAiResponseVersion,
    navigateUserPromptVersion,
    regenerateAiResponse,
    rollbackToTurn,
    runAi,
    runAutopilot,
    runFactCheck,
    runPassageAudit,
    startEditUserPrompt,
    submitEditUserPrompt
  };
}
