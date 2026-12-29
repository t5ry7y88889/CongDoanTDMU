/**
 * Builds every knowledge chunk (site, org, documents, templates, welfare, articles, media) from the official data sources.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { parseDocumentBuffer } = require('../dichVuDocTaiLieu.service');
const { MAX_LOCAL_FILE_BYTES, MAX_EXTRACTED_CHARS, normalizeVietnamese, stripHtmlToPlain, sha256, isExtractedDocumentMedia, isThumbnailDuplicateMedia, resolvePreferredThumbUrl, buildHumanMediaCaption, extractFolderFromObjectKey, chunkStructuredText, extractPdfTextWithPyMuPdf } = require('./textUtils');
const { getOfficialGroundTruthSnapshot } = require('./groundTruth');

async function tryReadLocalUploadedFile(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return '';
  if (/^https?:\/\//i.test(fileUrl)) return '';
  const cleanRel = fileUrl.split('?')[0].replace(/^\/+/, '');
  if (!cleanRel) return '';
  const baseDir = path.resolve(__dirname, '..', '..', '..');
  const candidates = [
    path.join(baseDir, 'public', cleanRel),
    path.join(baseDir, cleanRel)
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        if (!['.docx', '.pdf', '.txt', '.md', '.xlsx', '.xls'].includes(ext)) continue;

        const stat = fs.statSync(candidate);
        if (stat.size > MAX_LOCAL_FILE_BYTES) continue;

        if (ext === '.pdf') {
          const pymupdfRes = await extractPdfTextWithPyMuPdf(candidate, MAX_EXTRACTED_CHARS);
          if (pymupdfRes.ran) {
            return pymupdfRes.text;
          }
          // Only fall back to parseDocumentBuffer when Python/PyMuPDF is unavailable
          if (stat.size <= 10 * 1024 * 1024) {
            const buf = fs.readFileSync(candidate);
            const parsed = await parseDocumentBuffer(buf, path.basename(candidate));
            const fallbackText = parsed?.markdown || parsed?.rawText || '';
            if (fallbackText && !fallbackText.startsWith('[Tài Liệu Scan]')) {
              return fallbackText.slice(0, MAX_EXTRACTED_CHARS);
            }
          }
          return '';
        }

        const buf = fs.readFileSync(candidate);
        const parsed = await parseDocumentBuffer(buf, path.basename(candidate));
        return (parsed?.markdown || parsed?.rawText || '').slice(0, MAX_EXTRACTED_CHARS);
      }
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Xay dung toan bo danh sach chunks tu nguon du lieu that cua he thong
 */
async function buildAllKnowledgeChunks() {
  const snap = await getOfficialGroundTruthSnapshot();
  const chunks = [];

  // 1. Site settings
  const ss = snap.siteSettings || {};
  const siteText = [
    `Cơ quan: ${ss.siteName || ss.brandTitle || 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT'}`,
    `Địa chỉ chính thức: ${ss.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'}`,
    `Điện thoại / Hotline: ${ss.hotline || '(0274) 3.815.184'}`,
    `Email chính thức: ${ss.email || 'congdoan@tdmu.edu.vn'}`,
    ss.slogan ? `Phương châm: ${ss.slogan}` : ''
  ].filter(Boolean).join('\n');
  chunks.push({
    sourceType: 'site_setting',
    sourceId: 'official_contact',
    chunkIndex: 0,
    title: 'Thông tin liên hệ chính thức Công đoàn TDMU',
    sectionHeader: 'Thông tin hành chính',
    contentText: siteText,
    effectiveStatus: 'active',
    publishedDate: '',
    metadata: { canonical: true }
  });

  // 2. Leaders (bao gom NhiemVuPhanCong / QD 08)
  for (const l of snap.leaders) {
    const text = [
      `Cán bộ: ${l.name} (Mã: ${l.code}).`,
      `Học vị: ${l.degree || 'Chưa ghi'}.`,
      `Chức vụ Công đoàn: ${l.role || 'Ủy viên'}.`,
      `Đơn vị chuyên môn: ${l.department || 'Trường ĐH Thủ Dầu Một'}.`,
      `Ban / Khối: ${l.group}.`,
      l.duties ? `Nhiệm vụ phân công: ${l.duties}` : '',
      l.email ? `Email: ${l.email}.` : ''
    ].filter(Boolean).join(' ');
    chunks.push({
      sourceType: 'org_leader',
      sourceId: l.code || l.id,
      chunkIndex: 0,
      title: `${l.name} — ${l.role || 'Cán bộ Công đoàn'}`,
      sectionHeader: l.group,
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: { name: l.name, degree: l.degree, role: l.role, department: l.department, duties: l.duties }
    });
  }

  // 3. Boards (bo qua ban rac co ten <= 2 ky tu va khong mo ta)
  for (const b of snap.boards) {
    const cleanName = String(b.name || '').trim();
    const cleanDesc = String(b.description || '').trim();
    if (!cleanName || (cleanName.length <= 2 && !cleanDesc)) continue;
    const text = `Ban chuyên môn: ${cleanName}.${b.tenure ? ` Nhiệm kỳ: ${b.tenure}.` : ''} Trưởng ban / phụ trách: ${b.head || 'Ban Thường vụ phân công'}. Nhiệm vụ: ${cleanDesc || 'Thực hiện chức năng theo Điều lệ Công đoàn.'}`;
    chunks.push({
      sourceType: 'org_board',
      sourceId: b.id,
      chunkIndex: 0,
      title: cleanName,
      sectionHeader: 'Ban chuyên môn',
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: { head: b.head, tenure: b.tenure }
    });
  }

  // 4. 16 Union Branches (CĐBP / Tổ CĐ voi LoaiTo, KhoiTrucThuoc, ToPho, BanChapHanhBoPhan, SoDienThoai)
  for (const u of snap.units) {
    const loaiLabel = u.loaiTo === 'CĐBP' ? 'Công đoàn bộ phận (CĐBP)' : 'Tổ Công đoàn (TCD)';
    const text = [
      `${loaiLabel}: ${u.name}${u.code ? ` (${u.code})` : ''}.`,
      u.khoiTrucThuoc ? `Khối trực thuộc: ${u.khoiTrucThuoc}.` : '',
      `Tổ trưởng / Chủ tịch CĐBP: ${u.leader || 'Đang kiện toàn'}.`,
      u.deputy ? `Tổ phó / Phó Chủ tịch: ${u.deputy}.` : '',
      u.banChapHanhText ? `Ban Chấp hành bộ phận: ${u.banChapHanhText}.` : '',
      `Đơn vị thành phần: ${u.units || 'Trường ĐH Thủ Dầu Một'}.`,
      u.email ? `Email: ${u.email}.` : '',
      u.phone ? `Điện thoại: ${u.phone}.` : ''
    ].filter(Boolean).join(' ');
    chunks.push({
      sourceType: 'org_unit',
      sourceId: u.code || u.id,
      chunkIndex: 0,
      title: `${u.name} (${u.loaiTo || 'TCD'})`,
      sectionHeader: u.khoiTrucThuoc || 'Mạng lưới Công đoàn bộ phận / Tổ Công đoàn',
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: {
        code: u.code,
        loaiTo: u.loaiTo,
        khoiTrucThuoc: u.khoiTrucThuoc,
        leader: u.leader,
        deputy: u.deputy,
        banChapHanhText: u.banChapHanhText,
        phone: u.phone,
        units: u.units
      }
    });
  }

  // 5. Documents (bao gom doc file PDF/DOCX toi 25MB qua PyMuPDF)
  for (const d of snap.documents) {
    const code = d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '';
    const title = d.title || d.tieu_de || d.TieuDe || d.TenVanBan || 'Văn bản Công đoàn';
    const summary = d.summary || d.ghi_chu || d.TrichYeu || d.description || '';
    const issuer = d.issuer || d.co_quan_ban_hanh || d.CoQuanBanHanh || 'Công đoàn Trường ĐH Thủ Dầu Một';
    const signer = d.nguoi_ky || d.NguoiKy || '';
    const issueDate = String(d.issueDate || d.ngay_ban_hanh || d.NgayBanHanh || '').slice(0, 10);
    const fileUrl = d.fileUrl || d.file_url || d.DuongDanFile || d.TepDinhKem || '';
    const fileText = await tryReadLocalUploadedFile(fileUrl);
    const docStatus = (d.status === 'expired' || d.status === 'superseded' || d.hieu_luc === 'het_hieu_luc') ? 'expired' : 'active';
    const headerPrefix = `[Văn bản ${code || '#' + d.id} | Ban hành: ${issueDate || 'N/A'} | Cơ quan: ${issuer}${signer ? ` | Người ký: ${signer}` : ''}] ${title}`;
    const fullBody = [headerPrefix, summary, fileText].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(fullBody, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'document',
        sourceId: String(d.id || code),
        chunkIndex: idx,
        title: code ? `${code}: ${title}` : title,
        sectionHeader: sc.sectionHeader || (code || 'Nội dung văn bản'),
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: docStatus,
        publishedDate: issueDate,
        metadata: { code, issuer, signer, fileUrl, hasPdfBody: fileText.length > 50 }
      });
    });
  }

  // 6. Templates (bao gom doc noi dung file PDF/DOCX dinh kem)
  for (const t of snap.templates) {
    const title = t.title || t.TenBieuMau || 'Biểu mẫu Công đoàn';
    const fileUrl = t.fileUrl || t.file_url || t.DuongDanFile || '';
    const code = t.code || t.MaHieu || '';
    const cat = t.categoryName || t.category || t.NhomBieuMau || 'Hành chính';
    const desc = t.description || t.MoTa || '';
    const fileText = await tryReadLocalUploadedFile(fileUrl);
    const headerPrefix = `[Biểu mẫu${code ? ` ${code}` : ''} | Nhóm: ${cat}] ${title}`;
    const fullBody = [
      headerPrefix,
      desc ? `Mô tả: ${desc}` : '',
      fileUrl ? `Tệp tải: ${fileUrl}` : '',
      fileText
    ].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(fullBody, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'template',
        sourceId: String(t.id),
        chunkIndex: idx,
        title,
        sectionHeader: sc.sectionHeader || cat,
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: 'active',
        publishedDate: String(t.updatedAt || t.createdAt || t.created_at || '').slice(0, 10),
        metadata: { code, fileUrl, hasPdfBody: fileText.length > 50 }
      });
    });
  }

  // 7. Welfare programs (fix key NoiDung/content, DoiTuongHuong/target_audience, MucHoTro/amount + doc PDF dinh kem)
  const nowTs = Date.now();
  for (const w of snap.welfare) {
    const code = w.code || w.MaPhucLoi || w.SoHieu || '';
    const title = w.title || w.TieuDe || 'Chính sách phúc lợi';
    const targetAudience = w.DoiTuongHuong || w.target_audience || w.target || w.targetGroup || w.DoiTuong || '';
    const amount = w.MucHoTro || w.amount || w.budget_range || '';
    const fileUrl = w.file_url || w.FilePdfUrl || w.fileUrl || '';
    const issueDate = String(w.date || w.NgayBanHanh || w.issueDate || w.created_at || w.createdAt || '').slice(0, 10);
    const deadline = String(w.deadline || w.HanDangKy || '').slice(0, 10);
    let eff = 'active';
    if (deadline) {
      const dlTs = Date.parse(deadline);
      if (!Number.isNaN(dlTs) && dlTs < nowTs - 86400000) eff = 'expired';
    }
    const bodyText = stripHtmlToPlain(w.NoiDung || w.content || '');
    const descText = stripHtmlToPlain(w.description || w.MoTa || '');
    const mergedDesc = bodyText && descText && !bodyText.includes(descText)
      ? `${descText}\n${bodyText}`
      : (bodyText || descText);
    const pdfText = await tryReadLocalUploadedFile(fileUrl);

    const headerPrefix = `[Phúc lợi${code ? ` ${code}` : ''} | Ban hành: ${issueDate || 'N/A'}] ${title}`;
    const fullText = [
      headerPrefix,
      w.category_name ? `Nhóm chính sách: ${w.category_name}` : '',
      targetAudience ? `Đối tượng thụ hưởng: ${targetAudience}` : '',
      amount ? `Mức hỗ trợ / Quyền lợi: ${amount}` : '',
      deadline ? `Thời hạn đăng ký: ${deadline}` : '',
      w.issuer || w.DonViBanHanh ? `Đơn vị ban hành: ${w.issuer || w.DonViBanHanh}` : '',
      mergedDesc,
      pdfText
    ].filter(Boolean).join('\n');

    const subChunks = chunkStructuredText(fullText, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'welfare',
        sourceId: String(w.id),
        chunkIndex: idx,
        title: code ? `${code}: ${title}` : title,
        sectionHeader: sc.sectionHeader || w.category_name || 'Chính sách phúc lợi',
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: eff,
        publishedDate: issueDate,
        metadata: { code, targetAudience, amount, fileUrl, deadline, hasPdfBody: pdfText.length > 50 }
      });
    });
  }

  // 8. Published Articles only (KHONG dua ban nhap vao kho chan ly)
  for (const a of snap.articles.slice(0, 80)) {
    if (a.status && a.status !== 'published') continue;
    const title = a.title || a.TieuDe || '';
    const summary = a.summary || a.TomTat || '';
    const plainBody = stripHtmlToPlain(a.content_web || a.content || a.NoiDung || '');
    const pubDate = String(a.publishedAt || a.createdAt || '').slice(0, 10);
    const header = `[Tin đã xuất bản #${a.id} | Ngày: ${pubDate || 'N/A'}] ${title}`;
    const full = [header, summary, plainBody].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(full, { maxChars: 1000 }).slice(0, 4);
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'article',
        sourceId: String(a.id),
        chunkIndex: idx,
        title,
        sectionHeader: sc.sectionHeader || 'Tin bài đã xuất bản',
        contentText: idx === 0 ? sc.contentText : `${header}\n${sc.contentText}`,
        effectiveStatus: 'active',
        publishedDate: pubDate,
        metadata: { articleId: a.id, category: a.categoryName || '' }
      });
    });
  }

  // 9. Media Assets (174+ tu lieu hinh anh trong dbo.MEDIA_ASSETS + lien ket bai viet)
  const articleLookupList = (snap.articles || []).map((a) => ({
    id: a.id,
    title: a.title || '',
    category: a.categoryName || '',
    image: String(a.image || ''),
    content: String(a.content || '')
  }));

  const articleByIdMap = new Map(articleLookupList.map((art) => [String(art.id), art]));

  for (const m of snap.mediaAssets || []) {
    const objectKey = String(m.ObjectKey || '').trim();
    const fileName = String(m.FileName || path.basename(objectKey || 'media')).trim();
    const folder = extractFolderFromObjectKey(objectKey);
    // Loai bo trang scan PDF / anh trich tu tai lieu van phong va ban sao thumbs khoi RAG media index
    if (isExtractedDocumentMedia(fileName, objectKey)) continue;
    if (isThumbnailDuplicateMedia(folder, objectKey)) continue;
    const aiCaption = String(m.AiCaption || '').trim();
    const altText = String(m.AltText || '').trim();
    const mimeType = String(m.MimeType || '').trim();

    let linkedArticle = null;
    if (objectKey) {
      linkedArticle = articleLookupList.find(
        (art) => art.image.includes(objectKey) || art.content.includes(objectKey)
      ) || null;
    }
    if (!linkedArticle) {
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      if (artIdMatch && articleByIdMap.has(artIdMatch[1])) {
        linkedArticle = articleByIdMap.get(artIdMatch[1]);
      }
    }

    const humanCaption = buildHumanMediaCaption({
      aiCaption,
      altText,
      articleTitle: linkedArticle ? linkedArticle.title : '',
      folder,
      fileName
    });
    const thumbKey = resolvePreferredThumbUrl(objectKey, m.ThumbKey || '');

    const readableName = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim();
    const text = [
      `Tư liệu ảnh: ${humanCaption} (Tệp: ${fileName}, Thư mục: ${folder}).`,
      readableName ? `Tên gợi nhớ: ${readableName}.` : '',
      aiCaption ? `Mô tả AI: ${aiCaption}.` : '',
      altText ? `Chú thích ảnh: ${altText}.` : '',
      linkedArticle ? `Sử dụng trong tin bài #${linkedArticle.id}: "${linkedArticle.title}" (${linkedArticle.category}).` : '',
      objectKey ? `Đường dẫn: ${objectKey}.` : ''
    ].filter(Boolean).join(' ');

    chunks.push({
      sourceType: 'media',
      sourceId: String(m.AssetId),
      chunkIndex: 0,
      title: humanCaption.slice(0, 160),
      sectionHeader: `Kho ảnh · ${folder}`,
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: m.CreatedAt ? new Date(m.CreatedAt).toISOString().slice(0, 10) : '',
      metadata: {
        assetId: m.AssetId,
        fileName,
        objectKey,
        thumbKey: thumbKey || null,
        folder,
        mimeType,
        aiCaption,
        altText: altText || humanCaption,
        caption: humanCaption,
        articleId: linkedArticle ? linkedArticle.id : null,
        articleTitle: linkedArticle ? linkedArticle.title : null
      }
    });
  }

  return chunks.map((c) => {
    const normalizedText = normalizeVietnamese(`${c.title} ${c.sectionHeader} ${c.contentText}`);
    return {
      ...c,
      normalizedText,
      contentHash: sha256(`${c.effectiveStatus}|${c.title}|${c.sectionHeader}|${c.contentText}`)
    };
  });
}

module.exports = {
  buildAllKnowledgeChunks
};
