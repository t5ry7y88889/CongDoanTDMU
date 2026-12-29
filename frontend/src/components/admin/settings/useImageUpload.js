import { useState } from 'react';
import { notify } from '../../../utils/dialog';

export default function useImageUpload() {
  const [uploadingField, setUploadingField] = useState(null); // 'logoUnion' | 'logoUniversity' | 'aboutPhoto' | null

  // Shared image uploader for Logos & About Photo
  const handleQuickImageUpload = (e, fieldKey, onUploaded) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingField(fieldKey);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const base64 = ev.target?.result;
          const res = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: base64, filename: file.name })
          }).then(r => r.json());

          if (res.success && res.url) {
            onUploaded(res.url);
            notify('Đã tải ảnh lên thành công.');
          } else {
            notify(res.message || res.error || 'Không thể tải ảnh lên máy chủ.');
          }
        } catch (err) {
          notify('Lỗi kết nối tải ảnh lên: ' + err.message);
        } finally {
          setUploadingField(null);
        }
      };
      reader.onerror = () => {
        notify('Không thể đọc tệp ảnh đã chọn.');
        setUploadingField(null);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc tệp ảnh: ' + err.message);
      setUploadingField(null);
    }
  };

  return { uploadingField, handleQuickImageUpload };
}
