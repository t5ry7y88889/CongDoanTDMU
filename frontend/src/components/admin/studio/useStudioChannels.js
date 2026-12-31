import { useCallback, useEffect, useState } from 'react';
import { notify, confirmAction } from '../../../utils/dialog';

const EMPTY_ACCOUNT = {
  id: '',
  name: '',
  type: 'oa',
  oaId: '',
  oaName: '',
  appId: '',
  accessToken: '',
  refreshToken: '',
  hasToken: false,
  tokenPreview: '',
  hasRefreshToken: false,
  refreshTokenPreview: '',
  pageId: '',
  pageName: '',
  groupName: '',
  groupLink: '',
  groupId: '',
  senderPhone: '',
  recipientPhone: '',
  recipientUserId: '',
  isDefault: false
};

/**
 * Manages Facebook/Zalo channel accounts and scheduled publishing list.
 */
export default function useStudioChannels({ enabled, onToast }) {
  const [schedulesList, setSchedulesList] = useState([]);
  const [channelAccounts, setChannelAccounts] = useState({ zalo: [], facebook: [] });
  const [selectedZaloAccId, setSelectedZaloAccId] = useState('zalo-default');
  const [selectedFbAccId, setSelectedFbAccId] = useState('fb-default');
  const [senderPhoneInput, setSenderPhoneInput] = useState('');
  const [recipientPhoneInput, setRecipientPhoneInput] = useState('');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState('zalo');
  const [editingAccountData, setEditingAccountData] = useState(EMPTY_ACCOUNT);

  const fetchSchedulesList = useCallback(async () => {
    try {
      const res = await fetch('/api/publish/schedules').then((r) => r.json());
      if (res.success) setSchedulesList(res.data || []);
    } catch { /* ignore transient network error */ }
  }, []);

  const fetchChannelAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/publish/accounts').then((r) => r.json());
      if (res.success && res.data) {
        setChannelAccounts(res.data);
        const defaultZalo = res.data.zalo?.find((a) => a.isDefault)?.id || res.data.zalo?.[0]?.id || 'zalo-default';
        const defaultFb = res.data.facebook?.find((a) => a.isDefault)?.id || res.data.facebook?.[0]?.id || 'fb-default';
        setSelectedZaloAccId((prev) => (res.data.zalo?.some((a) => a.id === prev) ? prev : defaultZalo));
        setSelectedFbAccId((prev) => (res.data.facebook?.some((a) => a.id === prev) ? prev : defaultFb));
        const activeZalo = res.data.zalo?.find((a) => a.id === defaultZalo);
        if (activeZalo?.recipientPhone) setRecipientPhoneInput(activeZalo.recipientPhone);
        if (activeZalo?.senderPhone) setSenderPhoneInput(activeZalo.senderPhone);
      }
    } catch { /* ignore transient network error */ }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const t = setTimeout(() => {
      fetchSchedulesList();
      fetchChannelAccounts();
    }, 0);
    return () => clearTimeout(t);
  }, [enabled, fetchSchedulesList, fetchChannelAccounts]);

  const openNewAccountModal = useCallback((channel) => {
    setEditingChannel(channel);
    setEditingAccountData({
      ...EMPTY_ACCOUNT,
      type: channel === 'zalo' ? 'oa' : 'page',
      name: channel === 'zalo' ? 'Zalo OA Công đoàn TDMU' : 'Trang Facebook Công đoàn'
    });
    setAccountModalOpen(true);
  }, []);

  const openEditAccountModal = useCallback((channel, accId) => {
    const list = channel === 'facebook' ? channelAccounts.facebook : channelAccounts.zalo;
    const found = list?.find((a) => a.id === accId) || list?.[0] || {};
    setEditingChannel(channel);
    setEditingAccountData({
      id: found.id || accId || (channel === 'facebook' ? 'fb-default' : 'zalo-default'),
      name: found.name || (channel === 'zalo' ? 'Zalo OA Công đoàn TDMU' : 'Fanpage Công đoàn (Mặc định)'),
      type: found.type || (channel === 'facebook' ? 'page' : 'group'),
      oaId: found.oaId || '',
      oaName: found.oaName || '',
      appId: found.appId || '',
      accessToken: '',
      refreshToken: '',
      hasToken: Boolean(found.hasToken || found.accessToken),
      tokenPreview: found.tokenPreview || '',
      hasRefreshToken: Boolean(found.hasRefreshToken),
      refreshTokenPreview: found.refreshTokenPreview || '',
      hasUserToken: Boolean(found.hasUserToken),
      pageId: found.pageId || '',
      pageName: found.pageName || (channel === 'facebook' ? 'Công đoàn' : ''),
      groupName: found.groupName || '',
      groupLink: found.groupLink || '',
      groupId: found.groupId || '',
      senderPhone: found.senderPhone || senderPhoneInput || '',
      recipientPhone: found.recipientPhone || recipientPhoneInput || '',
      recipientUserId: found.recipientUserId || '',
      isDefault: Boolean(found.isDefault !== undefined ? found.isDefault : true)
    });
    setAccountModalOpen(true);
  }, [channelAccounts, senderPhoneInput, recipientPhoneInput]);

  const handleSaveAccount = useCallback(async () => {
    if (!editingAccountData.name.trim()) {
      notify('Vui lòng nhập tên tài khoản hiển thị.');
      return;
    }
    const cleanAccount = {
      ...editingAccountData,
      name: editingAccountData.name.trim(),
      accessToken: (editingAccountData.accessToken || '').trim(),
      refreshToken: (editingAccountData.refreshToken || '').trim(),
      pageId: (editingAccountData.pageId || '').trim(),
      oaId: (editingAccountData.oaId || '').trim(),
      oaName: (editingAccountData.oaName || '').trim(),
      appId: (editingAccountData.appId || '').trim(),
      recipientUserId: (editingAccountData.recipientUserId || '').trim(),
      groupName: (editingAccountData.groupName || '').trim(),
      groupLink: (editingAccountData.groupLink || '').trim(),
      groupId: (editingAccountData.groupId || '').trim(),
      senderPhone: (editingAccountData.senderPhone || '').trim(),
      recipientPhone: (editingAccountData.recipientPhone || '').trim()
    };
    try {
      const res = await fetch('/api/publish/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: editingChannel, account: cleanAccount })
      }).then((r) => r.json());
      if (res.success) {
        onToast?.(res.message || 'Đã lưu tài khoản kênh.');
        await fetchChannelAccounts();
        setAccountModalOpen(false);
      } else {
        notify('Lỗi lưu tài khoản: ' + res.error);
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  }, [editingAccountData, editingChannel, fetchChannelAccounts, onToast]);

  const handleDeleteAccount = useCallback(async (channel, accId) => {
    if (!await confirmAction('Bạn có chắc muốn xóa tài khoản này khỏi danh sách?')) return;
    try {
      const res = await fetch(`/api/publish/accounts/${channel}/${accId}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        onToast?.('Đã xóa tài khoản');
        await fetchChannelAccounts();
        setAccountModalOpen(false);
      }
    } catch (e) {
      notify('Lỗi xóa: ' + e.message);
    }
  }, [fetchChannelAccounts, onToast]);

  const testChannelConnection = useCallback(async (ch) => {
    try {
      const accId = ch === 'facebook' ? selectedFbAccId : selectedZaloAccId;
      const res = await fetch('/api/publish/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: ch, accountId: accId, useStoredCredentials: true })
      }).then((r) => r.json());
      notify(res.message || (res.error ? 'Lỗi: ' + res.error : 'Kết nối thành công.'));
      if (res.success) await fetchChannelAccounts();
    } catch (e) {
      notify('Lỗi kiểm tra kết nối: ' + e.message);
    }
  }, [selectedFbAccId, selectedZaloAccId, fetchChannelAccounts]);

  const handleCancelSchedule = useCallback(async (id) => {
    if (!await confirmAction('Bạn có chắc muốn hủy lịch hẹn xuất bản này?')) return;
    try {
      const res = await fetch(`/api/publish/schedule/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        notify('Đã hủy lịch hẹn thành công.');
        fetchSchedulesList();
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  }, [fetchSchedulesList]);

  const saveZaloGroupLink = useCallback(async (groupLink) => {
    const cleanLink = String(groupLink || '').trim();
    if (!cleanLink) {
      notify('Vui lòng nhập liên kết nhóm Zalo trước khi lưu.');
      return false;
    }
    try {
      const res = await fetch('/api/publish/zalo/group-link', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: selectedZaloAccId,
          groupLink: cleanLink
        })
      }).then((r) => r.json());
      if (res.success) {
        if (res.data) setChannelAccounts(res.data);
        await fetchChannelAccounts();
        try { localStorage.setItem('tdmu_zalo_group_link', cleanLink); } catch {}
        onToast?.(res.message || 'Đã lưu liên kết nhóm Zalo vào máy chủ.');
        return true;
      }
      notify('Không thể lưu liên kết nhóm: ' + (res.error || res.message || 'Lỗi máy chủ'));
      return false;
    } catch (e) {
      notify('Lỗi kết nối khi lưu liên kết nhóm: ' + e.message);
      return false;
    }
  }, [selectedZaloAccId, fetchChannelAccounts, onToast]);

  return {
    schedulesList,
    fetchSchedulesList,
    channelAccounts,
    selectedZaloAccId,
    setSelectedZaloAccId,
    selectedFbAccId,
    setSelectedFbAccId,
    senderPhoneInput,
    recipientPhoneInput,
    accountModalOpen,
    setAccountModalOpen,
    editingChannel,
    editingAccountData,
    setEditingAccountData,
    openNewAccountModal,
    openEditAccountModal,
    handleSaveAccount,
    handleDeleteAccount,
    saveZaloGroupLink,
    testChannelConnection,
    handleCancelSchedule
  };
}
