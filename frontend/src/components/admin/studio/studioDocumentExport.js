import { notify } from '../../../utils/dialog';

const DEFAULT_AUTHOR = 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một';

function toSafeFilename(title, ext) {
  const stem = (title || 'BaiBao_TDMU').replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9]/g, '_');
  return `${stem}.${ext}`;
}

async function downloadExportedBlob(endpoint, payload, filename, fallbackErrorMsg) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(fallbackErrorMsg);
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function exportStudioArticleToWord({ title, sapo, bodyHtml }) {
  try {
    await downloadExportedBlob(
      '/api/articles/export/word',
      { title, sapo, bodyHtml, author: DEFAULT_AUTHOR },
      toSafeFilename(title, 'docx'),
      'Không thể xuất tệp Word'
    );
  } catch (err) {
    notify('Lỗi xuất Word: ' + err.message, 'error');
  }
}

export async function exportStudioArticleToPdf({ title, sapo, bodyHtml }) {
  try {
    await downloadExportedBlob(
      '/api/articles/export/pdf',
      { title, sapo, bodyHtml, author: DEFAULT_AUTHOR },
      toSafeFilename(title, 'pdf'),
      'Không thể xuất tệp PDF'
    );
  } catch (err) {
    notify('Lỗi xuất PDF: ' + err.message, 'error');
  }
}
