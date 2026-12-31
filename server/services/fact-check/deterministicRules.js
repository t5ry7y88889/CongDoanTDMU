/**
 * Deterministic ground-truth verification rules:
 *   - Official address & hotline (dbo.SITE_SETTINGS)
 *   - Document & welfare codes and lifecycle (DOCUMENTS, WELFARE_PROGRAMS)
 *   - Dates, percentages, VND currency & quantitative counts against attached source dossier
 *   - Re-exports personnel rules from ./leaderRules and matchers from ./textMatchers
 */
'use strict';

const { normalizeVietnamese } = require('../knowledgeBase.service');
const {
  createDocCodeRe,
  escapeRegExp,
  hasExactNumberInSource,
  extractDatesFromText,
  dateMatchesSource,
  extractStrictLeaderClause
} = require('./textMatchers');
const {
  buildKnownDirectoryNames,
  runLeaderAndUnitRules
} = require('./leaderRules');

function runOfficialInfoAndNumberRules({ snap, fullPlain, combinedSource, hasSourceDossier, sourceNorm, pushFinding }) {
  // =========================================================================
  // 2. DOI CHIEU DIA CHI, HOTLINE, EMAIL CHINH THUC (dbo.SITE_SETTINGS)
  // =========================================================================
  const officialAddress = snap.siteSettings?.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh';
  const officialHotline = snap.siteSettings?.hotline || '(0274) 3.815.184';
  const officialEmail = String(snap.siteSettings?.email || 'congdoan@tdmu.edu.vn').trim();

  const oldAddrRe = /(?:(?:Phường|P\.?)\s*Phú\s*Hòa(?:\s*,\s*(?:(?:TP\.?|thành\s+phố)\s*)?Thủ\s*Dầu\s*Một(?:,\s*(?:tỉnh\s*)?Bình\s*Dương)?)?|(?:TP\.?|thành\s+phố)\s*Thủ\s*Dầu\s*Một\s*,\s*(?:tỉnh\s*)?Bình\s*Dương|\bPhú\s*Hòa\b(?=\s*[,.-]|[^\n]{0,40}(?:Trần\s+Văn\s+Ơn|Thủ\s+Dầu\s+Một|Bình\s+Dương|Số\s*06|địa\s+chỉ)))/gi;
  const historicalPre2025Re = /(?:trước\s+(?:năm\s+)?2025|trước\s+sáp\s+nhập|trước\s+khi\s+sắp\s+xếp[^.\n]{0,40}2025|\b(?:19\d{2}|20[01]\d|202[0-4])\b)/i;
  for (const addrMatch of fullPlain.matchAll(oldAddrRe)) {
    const mIdx = addrMatch.index ?? 0;
    const mText = addrMatch[0];
    // Extract local sentence/line context (400-char lookbehind, bounded by previous sentence break)
    const lineStart = Math.max(0, fullPlain.lastIndexOf('\n', mIdx) + 1);
    const nextNl = fullPlain.indexOf('\n', mIdx + mText.length);
    const lineEnd = nextNl === -1 ? fullPlain.length : nextNl;
    const rawBeforeStart = Math.max(lineStart, mIdx - 400);
    const rawBefore = fullPlain.slice(rawBeforeStart, mIdx);
    const sentBreakRe = /(?<!\bTP)(?<!\bP)(?<!\bTS)(?<!\bThS)(?<!\bGS)(?<!\bPGS)[.!?]\s+/gi;
    let sentOffset = 0;
    let sbMatch;
    while ((sbMatch = sentBreakRe.exec(rawBefore)) !== null) {
      sentOffset = sbMatch.index + sbMatch[0].length;
    }
    const localCtxStart = rawBeforeStart + sentOffset;
    const rawAfter = fullPlain.slice(mIdx + mText.length, Math.min(lineEnd, mIdx + mText.length + 200));
    const afterSentBreak = /(?<!\bTP)(?<!\bP)(?<!\bTS)(?<!\bThS)(?<!\bGS)(?<!\bPGS)[.!?](?:\s|$)/i.exec(rawAfter);
    const localCtxEnd = mIdx + mText.length + (afterSentBreak ? afterSentBreak.index + 1 : rawAfter.length);
    const localCtx = fullPlain.slice(localCtxStart, localCtxEnd);
    if (historicalPre2025Re.test(localCtx)) continue;

    pushFinding({
      status: 'CONTRADICTED',
      rubricLevel: 'TRAI_NGUON',
      severity: 'critical',
      category: 'Địa chỉ hành chính',
      claim: `Địa chỉ cũ: "${mText}"`,
      evidence: `Địa chỉ hành chính chính thức hiện hành của Công đoàn TDMU là "${officialAddress}".`,
      sourceRef: 'Thông tin chính thức · SITE_SETTINGS',
      suggestedFix: {
        findText: mText,
        replaceWith: 'Phường Phú Lợi, TP Hồ Chí Minh'
      }
    });
    break;
  }

  const officialPhoneDigits = String(officialHotline).replace(/\D/g, '');
  const landlineRe = /\(?\b0274\)?[\s.-]*\d(?:[\s.]?\d){5,7}\b/g;
  const wrongPhones = [...new Set((fullPlain.match(landlineRe) || []).map((p) => p.trim()))]
    .filter((p) => p.replace(/\D/g, '') !== officialPhoneDigits);
  for (const wrongPhone of wrongPhones) {
    pushFinding({
      status: 'CONTRADICTED',
      rubricLevel: 'TRAI_NGUON',
      severity: 'critical',
      category: 'Thông tin liên hệ',
      claim: `Số điện thoại "${wrongPhone}"`,
      evidence: `Số điện thoại Văn phòng Công đoàn TDMU chính thức là ${officialHotline}.`,
      sourceRef: 'Thông tin chính thức · SITE_SETTINGS',
      suggestedFix: {
        findText: wrongPhone,
        replaceWith: officialHotline
      }
    });
  }

  // 2b. Kiem tra email chinh thuc / ten mien gia mao (congdoan / tdmu)
  const officialDomain = (officialEmail.split('@')[1] || 'tdmu.edu.vn').toLowerCase();
  const allowedOfficialEmails = new Set(
    [
      officialEmail,
      `vpcongdoan@${officialDomain}`,
      snap.siteSettings?.officeEmail,
      ...(snap.leaders || []).map((l) => l.email),
      ...(snap.units || []).map((u) => u.email)
    ]
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const personalWebmailDomains = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com']);
  const emailRe = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  const matchedEmails = [...new Set([...fullPlain.matchAll(emailRe)].map((m) => m[1].trim()))];
  const combinedSourceLower = String(combinedSource || '').toLowerCase();

  for (const email of matchedEmails) {
    const emailLower = email.toLowerCase();
    if (!/(?:congdoan|tdmu)/i.test(emailLower)) continue;
    const [localPart = '', domainPart = ''] = emailLower.split('@');

    if (allowedOfficialEmails.has(emailLower)) {
      pushFinding({
        status: 'VERIFIED',
        rubricLevel: 'KHOP_NGUON',
        severity: 'pass',
        category: 'Thông tin liên hệ',
        claim: `Email "${email}"`,
        evidence: `Khớp địa chỉ thư điện tử chính thức trong CSDL Công đoàn TDMU (${officialEmail}).`,
        sourceRef: 'Thông tin chính thức · SITE_SETTINGS',
        suggestedFix: null
      });
      continue;
    }

    // Allow valid university subdomains (e.g. congdoan@cntt.tdmu.edu.vn)
    if (domainPart.endsWith(`.${officialDomain}`)) {
      continue;
    }

    // Allow legitimate partner/higher-level government & union org domains (e.g. congdoan@tphcm.gov.vn)
    // unless the domain itself looks like a spoofed TDMU domain
    if ((domainPart.endsWith('.gov.vn') || domainPart.endsWith('.org.vn')) && !domainPart.includes('tdmu')) {
      continue;
    }

    // Allow club/personal webmail when local-part does NOT impersonate the official union
    const compactLocal = localPart.replace(/[._-]+/g, '');
    const isImpersonatingUnion = /(?:vp)?congdoan|congdoantdm/i.test(compactLocal);
    if (personalWebmailDomains.has(domainPart) && !isImpersonatingUnion) {
      continue;
    }

    const isWrongDomain = domainPart !== officialDomain;
    const isUnknownCongdoanMailbox = domainPart === officialDomain && localPart.includes('congdoan');
    const inSourceDossier = hasSourceDossier && combinedSourceLower.includes(emailLower);

    if ((isWrongDomain || isUnknownCongdoanMailbox) && !inSourceDossier) {
      pushFinding({
        status: 'CONTRADICTED',
        rubricLevel: 'TRAI_NGUON',
        severity: 'critical',
        category: 'Thông tin liên hệ',
        claim: `Email "${email}"`,
        evidence: `Địa chỉ email không khớp tên miền/hộp thư chính thức của Công đoàn TDMU (${officialEmail}).`,
        sourceRef: 'Thông tin chính thức · SITE_SETTINGS',
        suggestedFix: {
          findText: email,
          replaceWith: officialEmail
        }
      });
    }
  }

  // =========================================================================
  // 3. DOI CHIEU SO HIEU VAN BAN & PHUC LOI (DOCUMENTS & WELFARE_PROGRAMS)
  // =========================================================================
  const docCodeRe = createDocCodeRe();
  const matchedCodes = [...new Set([...fullPlain.matchAll(docCodeRe)].map((m) => m[1]))];
  const allOfficialDocs = [
    ...snap.documents.map((d) => ({
      code: d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '',
      title: d.title || d.tieu_de || d.TieuDe || d.TenVanBan || '',
      status: d.status || (d.hieu_luc === 'het_hieu_luc' ? 'expired' : 'active'),
      kind: 'Kho văn bản'
    })),
    ...snap.welfare.map((w) => ({
      code: w.code || w.MaPhucLoi || w.SoHieu || '',
      title: w.title || w.TieuDe || '',
      status: w.deadline && Date.parse(w.deadline) < Date.now() - 86400000 ? 'expired' : 'active',
      kind: 'Chính sách phúc lợi'
    }))
  ].filter((x) => x.code);

  for (const code of matchedCodes) {
    const codeNorm = normalizeVietnamese(code);
    const foundDoc = allOfficialDocs.find((d) => normalizeVietnamese(d.code) === codeNorm);
    if (foundDoc) {
      if (foundDoc.status === 'expired' || foundDoc.status === 'superseded') {
        pushFinding({
          status: 'OUTDATED',
          rubricLevel: 'TRAI_NGUON',
          severity: 'warning',
          category: 'Hiệu lực văn bản',
          claim: `Viện dẫn văn bản số ${code}`,
          evidence: `Văn bản "${foundDoc.title}" đang ở trạng thái hết hạn / đã bị thay thế (${foundDoc.status}).`,
          sourceRef: `${foundDoc.kind} · ${foundDoc.code}`,
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'VERIFIED',
          rubricLevel: 'KHOP_NGUON',
          severity: 'pass',
          category: 'Văn bản viện dẫn',
          claim: `Số hiệu ${code}`,
          evidence: `Khớp văn bản còn hiệu lực: "${foundDoc.title}".`,
          sourceRef: `${foundDoc.kind} · ${foundDoc.code}`,
          suggestedFix: null
        });
      }
    } else if (hasSourceDossier && sourceNorm.includes(codeNorm)) {
      pushFinding({
        status: 'VERIFIED',
        rubricLevel: 'KHOP_NGUON',
        severity: 'pass',
        category: 'Văn bản sự kiện',
        claim: `Số hiệu ${code}`,
        evidence: 'Khớp chính xác với số hiệu ghi trong hồ sơ tài liệu đính kèm.',
        sourceRef: 'Hồ sơ sự kiện đính kèm',
        suggestedFix: null
      });
    } else {
      pushFinding({
        status: 'UNSUPPORTED',
        rubricLevel: 'KHONG_CO_TRONG_NGUON',
        severity: 'warning',
        category: 'Văn bản viện dẫn',
        claim: `Số hiệu văn bản "${code}"`,
        evidence: 'Số hiệu này chưa tồn tại trong Kho văn bản/Phúc lợi TDMU và không thấy trong tài liệu đính kèm. Vui lòng kiểm tra lại.',
        sourceRef: 'Chưa tìm thấy nguồn đối chiếu',
        suggestedFix: null
      });
    }
  }

  // =========================================================================
  // 4. DOI CHIEU MOC NGAY, TY LE %, TIEN TE & SO LIEU VOI EXACT BOUNDARIES
  // =========================================================================
  if (hasSourceDossier) {
    // 4a. Dates (dd/mm/yyyy, ngày dd tháng mm năm yyyy, tháng mm/yyyy)
    const datesInArticle = extractDatesFromText(fullPlain).slice(0, 8);
    for (const dt of datesInArticle) {
      if (dateMatchesSource(dt, combinedSource)) {
        pushFinding({
          status: 'VERIFIED',
          rubricLevel: 'KHOP_NGUON',
          severity: 'pass',
          category: 'Mốc thời gian',
          claim: dt.raw,
          evidence: 'Mốc thời gian khớp chính xác với tài liệu sự kiện đính kèm.',
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          rubricLevel: 'KHONG_CO_TRONG_NGUON',
          severity: 'warning',
          category: 'Mốc thời gian',
          claim: dt.raw,
          evidence: `Mốc thời gian "${dt.raw}" xuất hiện trong bài nhưng không khớp tài liệu nguồn đính kèm. Cần đối chiếu lại.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }

    // 4b. Percentages (%) with exact token boundaries
    const pctRe = /(?<!\d)(\d+(?:[.,]\d+)?)\s*%/g;
    const pctMatches = [...fullPlain.matchAll(pctRe)].slice(0, 8);
    for (const pm of pctMatches) {
      const numRaw = pm[1];
      const phrase = pm[0];
      const numFlex = escapeRegExp(numRaw).replace(/\\\.|,/g, '[.,]');
      const exactPctRe = new RegExp(`(?<!\\d)${numFlex}\\s*%`);
      if (exactPctRe.test(combinedSource)) {
        pushFinding({
          status: 'VERIFIED',
          rubricLevel: 'KHOP_NGUON',
          severity: 'pass',
          category: 'Tỷ lệ phần trăm',
          claim: phrase,
          evidence: `Tỷ lệ "${phrase}" khớp nguyên vẹn trong tài liệu nguồn.`,
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          rubricLevel: 'TU_SUY',
          severity: 'warning',
          category: 'Tỷ lệ phần trăm',
          claim: phrase,
          evidence: `Tỷ lệ "${phrase}" không thấy ghi sẵn trong tài liệu nguồn (có thể là số tự suy/tự tính). Cần kiểm tra hoặc ghi rõ cách tính.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }

    // 4c. VND money amounts with exact boundaries
    const moneyRe = /(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(triệu\s+đồng|tỷ\s+đồng|nghìn\s+đồng|ngàn\s+đồng|vnđ|vnd|đồng)\b/gi;
    const moneyMatches = [...fullPlain.matchAll(moneyRe)].slice(0, 8);
    for (const mm of moneyMatches) {
      const numRaw = mm[1];
      const phrase = mm[0];
      if (hasExactNumberInSource(combinedSource, numRaw)) {
        pushFinding({
          status: 'VERIFIED',
          rubricLevel: 'KHOP_NGUON',
          severity: 'pass',
          category: 'Kinh phí / Tiền tệ',
          claim: phrase,
          evidence: `Số tiền "${phrase}" khớp ranh giới số chính xác với tài liệu nguồn.`,
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          rubricLevel: 'KHONG_CO_TRONG_NGUON',
          severity: 'warning',
          category: 'Kinh phí / Tiền tệ',
          claim: phrase,
          evidence: `Số tiền "${phrase}" không tìm thấy trong tài liệu đính kèm. Cần đối chiếu tránh sai số tiền tệ.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }

    // 4d. Standalone participant / event item counts with exact boundaries (NEVER "5" matching "150")
    const countRe = /(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d+)\s+(đoàn\s+viên|cán\s+bộ|giảng\s+viên|viên\s+chức|người\s+lao\s+động|đại\s+biểu|suất\s+quà|tổ\s+công\s+đoàn|công\s+đoàn\s+bộ\s+phận|đội\s+thi|vận\s+động\s+viên|giải\s+thưởng)\b/gi;
    const countMatches = [...fullPlain.matchAll(countRe)].slice(0, 10);
    for (const cm of countMatches) {
      const numRaw = cm[1];
      const phrase = cm[0];
      if (hasExactNumberInSource(combinedSource, numRaw)) {
        pushFinding({
          status: 'VERIFIED',
          rubricLevel: 'KHOP_NGUON',
          severity: 'pass',
          category: 'Số liệu định lượng',
          claim: phrase,
          evidence: `Con số "${numRaw}" khớp chính xác (exact boundary) với tài liệu đính kèm.`,
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          rubricLevel: 'KHONG_CO_TRONG_NGUON',
          severity: 'warning',
          category: 'Số liệu định lượng',
          claim: phrase,
          evidence: `Số liệu "${phrase}" không khớp con số độc lập nào trong tài liệu đính kèm. Vui lòng kiểm tra để tránh sai số.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }
  }

  return allOfficialDocs.length;
}

module.exports = {
  buildKnownDirectoryNames,
  runLeaderAndUnitRules,
  runOfficialInfoAndNumberRules,
  dateMatchesSource,
  extractStrictLeaderClause
};
