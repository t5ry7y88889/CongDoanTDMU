import { buildArticleLinkSnippet, buildDocLinksSnippet, buildFacebookPost, buildPhotoLinksSnippet, getPublicArticleUrl as buildPublicArticleUrl, buildZaloMessage, getDocumentFiles } from '../studioChannelText';
import { notify } from '../../../../utils/dialog';

export default function useStudioPublishing({ activeArticleId, attachedFiles, bodyHtml, channelAccounts, editorRef, eventPhotos, fbCaption, fbSelectedPhotos, fetchDrafts, fetchSchedulesList, omniChannels, recipientPhoneInput, runAi, sapo, scheduleChannels, scheduledAt, selectedFbAccId, selectedZaloAccId, senderPhoneInput, setActiveArticleId, setActiveChannel, setFbCaption, setFbSelectedPhotos, setIsPublishingNow, setPublishResult, setZaloPhoto, setZaloText, showRollbackToast, title, zaloBotStatus, zaloGroupLink, zaloPhoto, zaloTargetMode, zaloText }) {
  const insertFbEmoji = (emoji) => setFbCaption((prev) => prev + emoji);
  const insertFbHashtag = (tag) => setFbCaption((prev) => (prev.includes(tag) ? prev : `${prev.trim()}\n\n${tag}`));
  const getPublicArticleUrl = () => buildPublicArticleUrl(activeArticleId);

  const insertArticleLinkToChannel = (target) => {
    const snippet = buildArticleLinkSnippet(target, activeArticleId);
    if (target === 'fb') {
      setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast('Đã chèn link bài báo vào Facebook.');
    } else {
      setZaloText((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast('Đã chèn link bài báo vào Zalo OA.');
    }
  };

  const insertDocLinksToChannel = (target) => {
    const docs = getDocumentFiles(attachedFiles);
    if (docs.length === 0) {
      notify('Chưa có tệp tài liệu nào trong hồ sơ. Hãy nạp tệp Word, Excel hoặc PDF trước.');
      return;
    }
    const snippet = buildDocLinksSnippet(target, attachedFiles);
    if (target === 'fb') {
      setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Facebook.`);
    } else {
      setZaloText((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Zalo OA.`);
    }
  };

  const insertPhotoLinksToChannel = () => {
    if (!eventPhotos || eventPhotos.length === 0) {
      notify('Chưa có ảnh sự kiện nào trong hồ sơ.');
      return;
    }
    const snippet = buildPhotoLinksSnippet(eventPhotos, 5);
    setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
    showRollbackToast(`Đã chèn link ${Math.min(eventPhotos.length, 5)} ảnh vào Facebook.`);
  };

  const syncFbFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { notify('Chưa có nội dung bài viết trên bàn soạn thảo để đồng bộ.'); return; }
    setFbCaption(buildFacebookPost({ title, sapo, bodyHtml, articleId: activeArticleId, attachedFiles, eventPhotos }));
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Facebook.');
  };

  const syncZaloFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { notify('Chưa có nội dung bài viết trên bàn soạn thảo để đồng bộ.'); return; }
    setZaloText(buildZaloMessage({ title, sapo, bodyHtml, articleId: activeArticleId, attachedFiles }));
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Zalo OA.');
  };

  // Đồng bộ bằng AI chuyên biệt (AI-powered Smart Sync)
  const generateFbWithAi = () => {
    setActiveChannel('fb');
    runAi('Soạn thảo nội dung bài đăng Facebook hấp dẫn, chuẩn viral từ bài báo mới nhất, tự động trích xuất link bài báo và toàn bộ tài liệu đính kèm.');
  };

  const generateZaloWithAi = () => {
    setActiveChannel('zalo');
    runAi('Soạn thảo thông báo phát thanh Zalo OA trang trọng, súc tích từ bài báo mới nhất, tóm tắt ý chính và đính kèm đầy đủ link tài liệu cùng link bài báo.');
  };

  const handleFbPhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setFbSelectedPhotos(prev => [...prev, ev.target.result]);
      };
      reader.readAsDataURL(file);
    });
    showRollbackToast(`Đã thêm ${files.length} ảnh vào bài Facebook`);
    e.target.value = '';
  };

  const handleZaloPhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setZaloPhoto(ev.target.result);
      showRollbackToast('Đã nạp ảnh đính kèm cho tin Zalo');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const sendZaloMessage = async () => {
    const fullContent = (zaloText || `[CÔNG ĐOÀN TDMU] ${title || 'Bản tin'}\n\n${sapo || ''}`).trim();
    const linkUrl = getPublicArticleUrl();
    const finalMsg = linkUrl && !fullContent.includes(linkUrl)
      ? `${fullContent}\n\nXem chi tiết: ${linkUrl}`
      : fullContent;

    const activeZaloAcc = channelAccounts?.zalo?.find((a) => a.id === selectedZaloAccId) || channelAccounts?.zalo?.[0];

    // CHẾ ĐỘ ZALO OFFICIAL ACCOUNT (OPEN API v3.0)
    if (activeZaloAcc?.type === 'oa') {
      setIsPublishingNow(true);
      try {
        const res = await fetch('/api/publish/zalo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: finalMsg,
            title: title || 'Bản tin Zalo OA',
            articleId: activeArticleId || undefined,
            accountId: activeZaloAcc.id,
            recipientUserId: activeZaloAcc.recipientUserId || '',
            imageUrl: zaloPhoto || ''
          })
        });
        const json = await res.json();
        if (json.success) {
          notify(`Đã gửi bản tin qua Zalo Official Account thành công!\n\nTài khoản: ${json.data?.accountName || activeZaloAcc.name}\nMessage ID: ${json.data?.messageId || '-'}`);
          showRollbackToast('Đã gửi bản tin qua Zalo OA thành công!');
        } else if (json.code === 'ARTICLE_NOT_APPROVED') {
          notify(json.error || 'Bài viết chưa được duyệt nên bị chặn gửi qua Zalo OA (HTTP 403).');
          showRollbackToast('Bị chặn gửi: Bài viết chưa được duyệt.');
        } else {
          notify(`Chưa gửi được qua Zalo OA:\n${json.error || json.message || 'Lỗi không xác định'}\n\nBạn có thể nhấn nút "Sao chép Clipboard" để gửi thủ công hoặc mở "Cấu hình Zalo OA" để kiểm tra lại Token & User ID.`);
          showRollbackToast('Gửi Zalo OA thất bại. Xem hướng dẫn cấu hình.');
        }
      } catch (err) {
        notify(`Lỗi kết nối khi gửi Zalo OA: ${err.message}`);
      } finally {
        setIsPublishingNow(false);
      }
      return;
    }

    // NẾU LÀ CHẾ ĐỘ GỬI VÀO NHÓM ZALO
    if (zaloTargetMode === 'group') {
      const targetLink = zaloGroupLink.trim();
      if (!targetLink) {
        showRollbackToast('Vui lòng cấu hình liên kết nhóm Zalo trước khi gửi.');
        return;
      }

      // Nếu bot đã kết nối thì gửi qua endpoint backend
      if (zaloBotStatus.isConnected) {
        setIsPublishingNow(true);
        try {
          const res = await fetch('/api/publish/zalo/send-group', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              groupLink: targetLink,
              content: finalMsg,
              imageUrl: zaloPhoto || '',
              articleTitle: title,
              articleId: activeArticleId
            })
          });
          const json = await res.json();
          if (json.success) {
            notify(`Bot đã gửi tin vào nhóm Zalo thành công.\n\nTài khoản Bot: "${json.data?.botName || zaloBotStatus.botInfo?.name}"\nNhóm nhận: ${targetLink}\nThời gian: ${new Date().toLocaleTimeString('vi-VN')}`);
            showRollbackToast('Đã gửi bài viết vào Nhóm Zalo qua Bot tự động.');
            return;
          }
          if (json.code === 'ARTICLE_NOT_APPROVED') {
            notify(json.error || 'Bài viết chưa được duyệt nên bị chặn gửi vào nhóm Zalo (HTTP 403).');
            showRollbackToast('Bị chặn gửi: Bài viết chưa được duyệt.');
            return;
          }
          throw new Error(json.error || 'Không thể gửi tin');
        } catch (err) {
          notify(`Bot chưa gửi được vào nhóm: ${err.message}\n\nHệ thống sẽ chuyển sang chế độ mở nhóm 1-chạm giúp bạn gửi ngay!`);
        } finally {
          setIsPublishingNow(false);
        }
      }

      // NẾU BOT CHƯA KẾT NỐI HOẶC GỬI DỰ PHÒNG 1-CHẠM:
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try { await navigator.clipboard.writeText(finalMsg); } catch {}
      }
      showRollbackToast(`Đã copy nội dung gửi vào Nhóm Zalo!`);
      window.open(targetLink, '_blank', 'noopener,noreferrer');
      notify(`ĐÃ CHUẨN BỊ GỬI VÀO NHÓM ZALO!\n\n1. Toàn bộ nội dung bài viết và đường link đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Nhóm Zalo đang được mở trên trình duyệt/ứng dụng của bạn.\n\nBạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi ngay vào nhóm!\n\nMẸO: Bạn có thể bấm nút "Quét Mã QR Kết Nối Bot" để từ lần sau Bot tự động gửi ngầm 100% không cần làm thủ công.`);
      return;
    }

    // NẾU LÀ CHẾ ĐỘ CÁ NHÂN P2P
    const sPhone = senderPhoneInput.trim();
    const rPhone = recipientPhoneInput.trim();
    if (!rPhone) {
      showRollbackToast('Vui lòng nhập số điện thoại Zalo người nhận trước khi gửi.');
      return;
    }
    const phoneClean = rPhone.replace(/\D/g, '').replace(/^0/, '84');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(finalMsg); } catch {}
    }
    showRollbackToast(`Đã copy nội dung gửi tới ${rPhone}!`);

    setIsPublishingNow(true);
    try {
      await fetch('/api/publish/zalo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: finalMsg,
          title: title || 'Bản tin Zalo',
          articleId: activeArticleId || undefined,
          recipientPhone: rPhone,
          senderPhone: sPhone,
          imageUrl: zaloPhoto || ''
        })
      });
    } catch (e) {
      console.warn('Lỗi ghi nhận publish zalo:', e);
    } finally {
      setIsPublishingNow(false);
    }

    window.open(`https://zalo.me/${phoneClean}`, '_blank', 'noopener,noreferrer');
    const senderLabel = sPhone ? `TỪ SĐT [${sPhone}] ` : '';
    notify(`ĐÃ CHUẨN BỊ GỬI TIN ${senderLabel}SANG [${rPhone}]!\n\n1. Toàn bộ nội dung tin nhắn và liên kết bài viết đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Cửa sổ chat Zalo với số ${rPhone} đang được mở.\n\nBạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi thật 100%!`);
  };

  const handleConfirmSchedule = async () => {
    if (!scheduledAt) { notify('Vui lòng chọn thời gian xuất bản!'); return; }
    const chs = Object.entries(scheduleChannels).filter(([, v]) => v).map(([k]) => k === 'fb' ? 'facebook' : k);
    if (!chs.length) { notify('Vui lòng chọn ít nhất một kênh để hẹn lịch!'); return; }

    try {
      let artId = activeArticleId;
      if (!artId) {
        const createRes = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim() || ('Bản thảo hẹn lịch ' + new Date().toLocaleDateString('vi-VN')),
            summary: sapo,
            content: editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml),
            status: 'draft'
          })
        }).then(r => r.json());
        if (createRes.success && createRes.data?.id) {
          artId = createRes.data.id;
          setActiveArticleId(artId);
        }
      }

      const res = await fetch('/api/publish/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: artId,
          channels: chs,
          scheduledAt,
          title: title || 'Bản tin hẹn lịch',
          facebook: { caption: fbCaption },
          zalo: { content: zaloText }
        })
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message}`);
        fetchSchedulesList();
      } else {
        notify(res.code === 'ARTICLE_NOT_APPROVED'
          ? res.error
          : 'Lỗi hẹn lịch: ' + (res.error || res.message || 'Không xác định'));
      }
    } catch (e) {
      notify('Lỗi hẹn lịch: ' + e.message);
    }
  };

  const handleOmnichannelPublishNow = async () => {
    const chs = [];
    if (omniChannels.web) chs.push('web');
    if (omniChannels.fb) chs.push('facebook');
    if (omniChannels.zalo) chs.push('zalo');
    if (!chs.length) { notify('Vui lòng chọn ít nhất 1 kênh để xuất bản!'); return; }

    setIsPublishingNow(true);
    setPublishResult(null);

    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
      let artId = activeArticleId;

      if (!artId) {
        const createRes = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim() || 'Bản tin Công Đoàn TDMU',
            summary: sapo,
            content: currentHtml,
            status: 'draft',
            author: 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
          })
        }).then(r => r.json());
        if (createRes.success && createRes.data?.id) {
          artId = createRes.data.id;
          setActiveArticleId(artId);
        }
      }

      const allFbPhotos = fbSelectedPhotos.length > 0 
        ? fbSelectedPhotos 
        : (eventPhotos.map(p => p.url).filter(Boolean));

      const res = await fetch('/api/publish/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: artId,
          channels: chs,
          web: { title, summary: sapo, content: currentHtml, image: eventPhotos[0]?.url || '' },
          facebook: { 
            caption: fbCaption || `${title}\n\n${sapo}\n\n#CongDoanTDMU #TDMU`, 
            imageUrl: allFbPhotos[0] || (eventPhotos[0]?.url) || '',
            imageUrls: allFbPhotos
          },
          zalo: { content: zaloText || `[BẢN TIN CÔNG ĐOÀN TDMU]\n${title}\n\n${sapo}` },
          facebookAccountId: selectedFbAccId,
          zaloAccountId: selectedZaloAccId
        })
      }).then(r => r.json());

      if (res.success) {
        setPublishResult(res.data);
        fetchDrafts();
      } else {
        notify(res.code === 'ARTICLE_NOT_APPROVED'
          ? res.error
          : 'Lỗi xuất bản: ' + (res.error || res.message || 'Không xác định'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    } finally {
      setIsPublishingNow(false);
    }
  };

  return {
    generateFbWithAi,
    generateZaloWithAi,
    getPublicArticleUrl,
    handleConfirmSchedule,
    handleFbPhotoUpload,
    handleOmnichannelPublishNow,
    handleZaloPhotoUpload,
    insertArticleLinkToChannel,
    insertDocLinksToChannel,
    insertFbEmoji,
    insertFbHashtag,
    insertPhotoLinksToChannel,
    sendZaloMessage,
    syncFbFromWeb,
    syncZaloFromWeb
  };
}
