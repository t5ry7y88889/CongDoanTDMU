import { EMPTY_EDITORIAL_BRIEF } from './studioEditorUtils';
import { confirmAction, notify } from '../../../../utils/dialog';
import { getEditorContent, setEditorContent } from '../studioHelpers';
import { stripDuplicateLeadAndTitle } from '../../../../utils/sanitizeHtml';

export default function useStudioDraftActions({ activeArticleId, bodyHtml, currentUser, editorRef, eventPhotos, fbCaption, featuredPhoto, fetchDrafts, sapo, setActiveArticleId, setActiveArticleReviewNotes, setActiveArticleStatus, setActiveDiff, setActiveNav, setAttachedFiles, setBodyHtml, setEditorialBrief, setEventPhotos, setFactCheckReport, setFbCaption, setIsSaving, setIsStartingNewArticle, setLastSaveTime, setSapo, setSelectedText, setTitle, setZaloText, title, zaloText }) {
  const newArticle = async () => {
    // Giống ChatGPT: lưu bản hiện tại vào DB trước khi tạo mới
    if (title.trim() || bodyHtml.trim()) {
      setIsSaving(true);
      try {
        const payload = {
          title: title.trim() || 'Bản Thảo Chưa Đặt Tên',
          summary: sapo, content: getEditorContent(editorRef.current, bodyHtml),
          status: 'draft', author: currentUser?.ho_ten || 'Ban Biên Tập Công đoàn TDMU', image: featuredPhoto?.url || ''
        };
        if (activeArticleId) {
          await fetch(`/api/articles/${activeArticleId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
          const res = await fetch('/api/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
          if (res.success && res.data?.id) {
            // Ghi nhớ ID vào localStorage để tránh tạo trùng
            localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({ title: payload.title, sapo, bodyHtml: payload.content, activeArticleId: res.data.id, timestamp: new Date().toISOString() }));
          }
        }
      } catch {}
      setIsSaving(false);
      fetchDrafts();
    }
    // Clear canvas - bắt đầu bài mới
    setTitle(''); setSapo(''); setBodyHtml(''); setActiveArticleId(null);
    setActiveArticleStatus('draft'); setActiveArticleReviewNotes('');
    setSelectedText(''); setActiveDiff(null); setAttachedFiles([]); setEventPhotos([]);
    setEditorialBrief(EMPTY_EDITORIAL_BRIEF);
    setFactCheckReport(null);
    setIsStartingNewArticle(true);
    setFbCaption(''); setZaloText('');
    setEditorContent(editorRef.current, '');
    localStorage.removeItem('tdmu_react_studio_draft');
  };

  const loadArticleToEditor = async (article) => {
    setActiveArticleId(article.id);
    setActiveArticleStatus(article.status || 'draft');
    setActiveArticleReviewNotes(article.reviewNotes || article.ghi_chu_kiem_duyet || '');
    setTitle(article.title || '');
    setSapo(article.sapo || article.summary || '');
    setSelectedText('');
    setActiveDiff(null);

    // Đồng bộ 3 kênh truyền thông
    const fbCap = article.noi_dung_fb || article.NoiDungFB || article.fbCaption || `${article.title || ''}\n\n${article.sapo || article.summary || ''}\n\n#CongDoanTDMU #TDMU`;
    const zaloMsg = article.noi_dung_zalo || article.NoiDungZalo || article.zaloText || `${article.title || ''}\n\n${article.sapo || article.summary || ''}`;
    setFbCaption(fbCap);
    setZaloText(zaloMsg);

    setIsStartingNewArticle(false);
    setActiveNav('ai-creator');
    let contentToSet = article.content || "";
    if (!contentToSet && article.id) {
      try {
        const res = await fetch(`/api/bai-viet/${article.id}`).then(r => r.json());
        if (res.success && res.data) {
          contentToSet = res.data.content || "";
          if (res.data.sapo) setSapo(res.data.sapo);
          if (res.data.title) setTitle(res.data.title);
          if (res.data.status) setActiveArticleStatus(res.data.status);
          if (res.data.reviewNotes || res.data.ghi_chu_kiem_duyet) setActiveArticleReviewNotes(res.data.reviewNotes || res.data.ghi_chu_kiem_duyet);
          if (res.data.noi_dung_fb || res.data.NoiDungFB) setFbCaption(res.data.noi_dung_fb || res.data.NoiDungFB);
          if (res.data.noi_dung_zalo || res.data.NoiDungZalo) setZaloText(res.data.noi_dung_zalo || res.data.NoiDungZalo);
        }
      } catch (err) {
        console.warn("Lỗi tải chi tiết bài viết:", err);
      }
    }
    setBodyHtml(contentToSet);
    setEditorContent(editorRef.current, contentToSet);
  };

  const switchDraft = (d) => {
    const nextTitle = d.title || '';
    const nextSapo = d.summary || d.sapo || '';
    const cleanBody = stripDuplicateLeadAndTitle(d.content || '', nextTitle, nextSapo);
    setTitle(nextTitle); setSapo(nextSapo); setBodyHtml(cleanBody);
    setActiveArticleId(d.id);
    setActiveArticleStatus(d.status || 'draft');
    setActiveArticleReviewNotes(d.reviewNotes || d.ghi_chu_kiem_duyet || '');
    setSelectedText(''); setActiveDiff(null);
    setIsStartingNewArticle(false);
    setAttachedFiles([]);
    setEventPhotos([]);

    // Đồng bộ 3 định dạng: Web, Facebook, Zalo
    const fbCap = d.noi_dung_fb || d.NoiDungFB || d.packageData?.facebook?.caption || (nextTitle ? `${nextTitle}\n\n${nextSapo}\n\n#CongDoanTDMU #TDMU` : '');
    const zaloMsg = d.noi_dung_zalo || d.NoiDungZalo || d.packageData?.zalo?.message || (nextTitle ? `${nextTitle}\n\n${nextSapo}` : '');
    setFbCaption(fbCap);
    setZaloText(zaloMsg);

    setEditorContent(editorRef.current, cleanBody);
  };

  const deleteDraft = async (id, e) => {
    e.stopPropagation();
    if (!await confirmAction('Xóa bản thảo này?')) return;
    try {
      await fetch(`/api/articles/${id}`, { method: 'DELETE' });
      if (activeArticleId === id) newArticle();
      fetchDrafts();
    } catch (err) { notify('Lỗi xóa: ' + err.message); }
  };

  const saveDraft = async () => {
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    if (!title.trim() && !plainBody) {
      notify('Vui lòng nhập tiêu đề hoặc nội dung bài viết trước khi lưu nháp.');
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        title: title.trim() || 'Bản Thảo Chưa Đặt Tên',
        summary: sapo,
        content: currentHtml,
        status: 'draft',
        author: currentUser?.ho_ten || currentUser?.name || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một',
        image: featuredPhoto?.url || '/images/banner.jpg',
        noi_dung_fb: fbCaption || '',
        noi_dung_zalo: zaloText || ''
      };
      let res;
      if (activeArticleId) {
        res = await fetch(`/api/articles/${activeArticleId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
      } else {
        res = await fetch('/api/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
        if (res.success && res.data?.id) {
          setActiveArticleId(res.data.id);
          // Cập nhật localStorage với ID mới để autosave sau biết dùng PUT
          localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({ title, sapo, bodyHtml: currentHtml, activeArticleId: res.data.id, timestamp: new Date().toISOString() }));
        }
      }
      if (res.success) {
        setActiveArticleStatus('draft');
        fetchDrafts();
        setLastSaveTime('Đã lưu ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else throw new Error(res.error || res.message || 'Lỗi lưu');
    } catch (err) { notify('Lỗi: ' + err.message); }
    finally { setIsSaving(false); }
  };

  const submitForReview = async () => {
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    if (!title.trim() && !plainBody) {
      notify('Vui lòng soạn tiêu đề và nội dung bài viết trước khi gửi chờ duyệt.');
      return;
    }
    if (!title.trim()) { notify('Vui lòng nhập tiêu đề bài viết!'); return; }
    setIsSaving(true);
    try {
      const payload = {
        title: title || 'Bản Thảo Chờ Duyệt',
        summary: sapo,
        content: currentHtml,
        status: 'pending_review',
        author: currentUser?.ho_ten || currentUser?.name || 'Cán Bộ Công Đoàn TDMU',
        image: featuredPhoto?.url || (eventPhotos[0]?.url) || '/images/banner.jpg',
        noi_dung_fb: fbCaption || '',
        noi_dung_zalo: zaloText || ''
      };
      let res;
      if (activeArticleId) {
        res = await fetch(`/api/articles/${activeArticleId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
      } else {
        res = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (res.success && res.data?.id) {
          setActiveArticleId(res.data.id);
        }
      }
      if (res.success) {
        setActiveArticleStatus('pending_review');
        notify('Đã gửi bài viết chờ duyệt thành công! Bộ 3 bài (Web, Facebook, Zalo) đã được lưu đồng bộ để Ban Biên Tập thẩm định.');
        fetchDrafts();
      } else {
        notify('Lỗi: ' + (res.error || res.message || 'Không thể gửi bài'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return {
    deleteDraft,
    loadArticleToEditor,
    newArticle,
    saveDraft,
    submitForReview,
    switchDraft
  };
}
