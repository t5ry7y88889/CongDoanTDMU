/**
 * ============================================================================
 * 3-WAY FACT VERIFICATION & CONTRADICTION ENGINE
 * Doi chieu bai viet voi:
 *   (1) Structured Ground Truth MSSQL (ORG_LEADERS, ORG_UNITS, SITE_SETTINGS)
 *   (2) Kho Van Ban & Phuc Loi (DOCUMENTS, WELFARE_NOTICES + effective_status)
 *   (3) Ho so su kien dinh kem (attachedFiles / sourceText)
 *   (4) Optional LLM Semantic Claim Audit co trich dan Hybrid RAG
 * ============================================================================
 */

const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  normalizeVietnamese,
  stripHtmlToPlain
} = require('./knowledgeBase.service');
const { GoogleGenAI, callGroqAPI, extractJsonFromText } = require('./dichVuAI.service');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');

const ROLE_PATTERNS = [
  { key: 'chu tich cong doan', label: 'Chủ tịch Công đoàn', regex: /(?<!phó\s)chủ\s+tịch\s+công\s+đoàn/gi },
  { key: 'pho chu tich cong doan', label: 'Phó Chủ tịch Công đoàn', regex: /phó\s+chủ\s+tịch\s+công\s+đoàn/gi },
  { key: 'chu nhiem ubkt', label: 'Chủ nhiệm Ủy ban Kiểm tra', regex: /chủ\s+nhiệm\s+(?:ubkt|ủy\s+ban\s+kiểm\s+tra)/gi },
  { key: 'uy vien ban thuong vu', label: 'Ủy viên Ban Thường vụ', regex: /ủy\s+viên\s+ban\s+thường\s+vụ/gi },
  { key: 'uy vien ban chap hanh', label: 'Ủy viên Ban Chấp hành', regex: /ủy\s+viên\s+ban\s+chấp\s+hành/gi }
];

const DEGREE_PREFIX_RE = /^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|CN\.?|KS\.?)\s+/i;

function extractCorePersonName(fullNameWithDegree) {
  return String(fullNameWithDegree || '').replace(DEGREE_PREFIX_RE, '').trim();
}

function extractDegreePrefix(fullNameWithDegree) {
  const m = String(fullNameWithDegree || '').match(DEGREE_PREFIX_RE);
  return m ? m[1].replace(/\s+/g, '').replace(/\.$/, '').toUpperCase() : '';
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRoleKey(roleText) {
  const n = normalizeVietnamese(roleText || '');
  if (n.includes('pho chu tich')) return 'pho chu tich cong doan';
  if (n.includes('chu tich')) return 'chu tich cong doan';
  if (n.includes('chu nhiem')) return 'chu nhiem ubkt';
  if (n.includes('thuong vu')) return 'uy vien ban thuong vu';
  if (n.includes('chap hanh')) return 'uy vien ban chap hanh';
  return n;
}

/**
 * Kiem chung 3 chieu: Deterministic Ground Truth + Source Dossier + Optional LLM Semantic Audit
 */
async function verifyArticleFacts({
  title = '',
  sapo = '',
  bodyHtml = '',
  attachedFiles = [],
  sourceText = '',
  apiKey = '',
  groqApiKey = '',
  useLlm = true
} = {}) {
  const snap = await getOfficialGroundTruthSnapshot();
  const fullPlain = [title, sapo, stripHtmlToPlain(bodyHtml)].filter(Boolean).join('\n');

  const combinedSource = [
    sourceText || '',
    ...(Array.isArray(attachedFiles) ? attachedFiles.map((f) => `[Tệp: ${f.name || 'Tài liệu'}]\n${f.markdown || f.rawText || f.text || ''}`) : [])
  ].filter(Boolean).join('\n\n');
  const sourceNorm = normalizeVietnamese(combinedSource);
  const hasSourceDossier = sourceNorm.length > 20;

  const findings = [];
  const seenKeys = new Set();

  const pushFinding = (item) => {
    const dedup = `${item.status}|${item.category}|${normalizeVietnamese(item.claim).slice(0, 80)}`;
    if (seenKeys.has(dedup)) return;
    seenKeys.add(dedup);
    findings.push({
      id: `fc_${findings.length + 1}`,
      ...item
    });
  };

  // =========================================================================
  // 1. DOI CHIEU NHAN SU & CHUC DANH VOI dbo.ORG_LEADERS (CHINH XAC 100%)
  // =========================================================================
  for (const leader of snap.leaders) {
    const coreName = extractCorePersonName(leader.name);
    if (!coreName || coreName.length < 5) continue;

    const nameRe = new RegExp(`((?:PGS\\.?\\s*TS\\.?|GS\\.?\\s*TS\\.?|TS\\.?|ThS\\.?|CN\\.?|KS\\.?)\\s+)?${escapeRegExp(coreName)}`, 'gi');
    let match;
    while ((match = nameRe.exec(fullPlain)) !== null) {
      const matchedFull = match[0].trim();
      const idx = match.index;
      const windowText = fullPlain.slice(Math.max(0, idx - 85), Math.min(fullPlain.length, idx + matchedFull.length + 110));
      const officialDegree = extractDegreePrefix(leader.name);
      const articleDegree = extractDegreePrefix(matchedFull);

      // 1a. Kiem tra hoc vi (neu bai viet ghi hoc vi khac voi DB)
      if (officialDegree && articleDegree && officialDegree !== articleDegree) {
        pushFinding({
          status: 'CONTRADICTED',
          category: 'Nhân sự & học vị',
          claim: matchedFull,
          evidence: `CSDL Cơ cấu tổ chức ghi chính thức là "${leader.name}" (${leader.role}).`,
          sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
          suggestedFix: {
            findText: matchedFull,
            replaceWith: leader.name
          }
        });
      }

      // 1b. Kiem tra chuc vu Cong doan xung quanh ten can bo
      const officialRoleNorm = normalizeVietnamese(leader.role || '');
      const officialRoleKey = normalizeRoleKey(leader.role || '');
      let roleChecked = false;

      for (const rp of ROLE_PATTERNS) {
        rp.regex.lastIndex = 0;
        const rm = rp.regex.exec(windowText);
        if (!rm) continue;
        roleChecked = true;
        const foundRoleText = rm[0];

        const matchesOfficial =
          (rp.key === 'chu tich cong doan' && officialRoleKey === 'chu tich cong doan') ||
          (rp.key === 'pho chu tich cong doan' && officialRoleNorm.includes('pho chu tich')) ||
          (rp.key === 'chu nhiem ubkt' && (officialRoleNorm.includes('chu nhiem') || officialRoleNorm.includes('ubkt'))) ||
          (rp.key === 'uy vien ban thuong vu' && (officialRoleNorm.includes('thuong vu') || officialRoleNorm.includes('chu tich'))) ||
          (rp.key === 'uy vien ban chap hanh' && (officialRoleNorm.includes('chap hanh') || officialRoleNorm.includes('thuong vu') || officialRoleNorm.includes('chu tich')));

        if (matchesOfficial) {
          pushFinding({
            status: 'VERIFIED',
            category: 'Nhân sự & chức danh',
            claim: `${leader.name} (${foundRoleText})`,
            evidence: `Khớp chính xác với danh sách Ban Chấp hành hiện hành: "${leader.name} — ${leader.role}".`,
            sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
            suggestedFix: null
          });
        } else {
          pushFinding({
            status: 'CONTRADICTED',
            category: 'Nhân sự & chức danh',
            claim: `${matchedFull} được ghi là "${foundRoleText}"`,
            evidence: `Sai chức danh so với CSDL TDMU. Chức vụ chính thức của ${leader.name} là "${leader.role}".`,
            sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
            suggestedFix: {
              findText: foundRoleText,
              replaceWith: leader.role
            }
          });
        }
        break;
      }

      if (!roleChecked && (!officialDegree || !articleDegree || officialDegree === articleDegree)) {
        pushFinding({
          status: 'VERIFIED',
          category: 'Nhân sự',
          claim: matchedFull,
          evidence: `Cán bộ có trong CSDL Công đoàn TDMU (${leader.name} — ${leader.role}).`,
          sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
          suggestedFix: null
        });
      }
      break;
    }
  }

  // =========================================================================
  // 2. DOI CHIEU DIA CHI, HOTLINE, EMAIL CHINH THUC (dbo.SITE_SETTINGS)
  // =========================================================================
  const officialAddress = snap.siteSettings?.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh';
  const officialHotline = snap.siteSettings?.hotline || '(0274) 3.815.184';

  const oldAddrRe = /(?:TP\.?\s*Thủ\s*Dầu\s*Một,\s*(?:tỉnh\s*)?Bình\s*Dương|Phường\s*Phú\s*Hòa,\s*(?:TP\.?\s*)?Thủ\s*Dầu\s*Một(?:,\s*(?:tỉnh\s*)?Bình\s*Dương)?)/gi;
  const oldAddrMatch = fullPlain.match(oldAddrRe);
  if (oldAddrMatch && oldAddrMatch.length > 0) {
    pushFinding({
      status: 'CONTRADICTED',
      category: 'Địa chỉ hành chính',
      claim: `Địa chỉ cũ: "${oldAddrMatch[0]}"`,
      evidence: `Địa chỉ hành chính chính thức hiện hành của Công đoàn TDMU là "${officialAddress}".`,
      sourceRef: 'Thông tin chính thức · SITE_SETTINGS',
      suggestedFix: {
        findText: oldAddrMatch[0],
        replaceWith: 'Phường Phú Lợi, TP Hồ Chí Minh'
      }
    });
  }

  const officialPhoneDigits = String(officialHotline).replace(/\D/g, '');
  const landlineRe = /\(?\b0274\)?[\s.-]*\d(?:[\s.]?\d){5,7}\b/g;
  const wrongPhones = [...new Set((fullPlain.match(landlineRe) || []).map((p) => p.trim()))]
    .filter((p) => p.replace(/\D/g, '') !== officialPhoneDigits);
  for (const wrongPhone of wrongPhones) {
    pushFinding({
      status: 'CONTRADICTED',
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

  // =========================================================================
  // 3. DOI CHIEU SO HIEU VAN BAN & PHUC LOI (DOCUMENTS & WELFARE_NOTICES)
  // =========================================================================
  const docCodeRe = /\b(\d{1,4}\/[A-ZĐ]{1,6}(?:-[A-ZĐ0-9]{1,8}){0,3})\b/g;
  const matchedCodes = [...new Set([...fullPlain.matchAll(docCodeRe)].map((m) => m[1]))];
  const allOfficialDocs = [
    ...snap.documents.map((d) => ({
      code: d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '',
      title: d.title || d.tieu_de || d.TieuDe || d.TenVanBan || '',
      status: d.status || (d.hieu_luc === 'het_hieu_luc' ? 'expired' : 'active'),
      kind: 'Kho văn bản'
    })),
    ...snap.welfare.map((w) => ({
      code: w.code || w.ma_phuc_loi || w.SoHieu || '',
      title: w.title || w.tieu_de || w.TieuDe || '',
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
          category: 'Hiệu lực văn bản',
          claim: `Viện dẫn văn bản số ${code}`,
          evidence: `Văn bản "${foundDoc.title}" đang ở trạng thái hết hạn / đã bị thay thế (${foundDoc.status}).`,
          sourceRef: `${foundDoc.kind} · ${foundDoc.code}`,
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'VERIFIED',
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
        category: 'Văn bản sự kiện',
        claim: `Số hiệu ${code}`,
        evidence: 'Khớp chính xác với số hiệu ghi trong hồ sơ tài liệu đính kèm.',
        sourceRef: 'Hồ sơ sự kiện đính kèm',
        suggestedFix: null
      });
    } else {
      pushFinding({
        status: 'UNSUPPORTED',
        category: 'Văn bản viện dẫn',
        claim: `Số hiệu văn bản "${code}"`,
        evidence: 'Số hiệu này chưa tồn tại trong Kho văn bản/Phúc lợi TDMU và không thấy trong tài liệu đính kèm. Vui lòng kiểm tra lại.',
        sourceRef: 'Chưa tìm thấy nguồn đối chiếu',
        suggestedFix: null
      });
    }
  }

  // =========================================================================
  // 4. DOI CHIEU MOC NGAY & SO LIEU VOI HO SO SU KIEN GOC (NEU CO DINH KEM)
  // =========================================================================
  if (hasSourceDossier) {
    const dateRe = /\b(\d{1,2}\/\d{1,2}\/\d{4})\b/g;
    const datesInArticle = [...new Set([...fullPlain.matchAll(dateRe)].map((m) => m[1]))].slice(0, 6);
    for (const dt of datesInArticle) {
      const dtNorm = normalizeVietnamese(dt);
      const compactNoZero = dt.replace(/\b0(\d)/g, '$1');
      if (sourceNorm.includes(dtNorm) || combinedSource.includes(compactNoZero)) {
        pushFinding({
          status: 'VERIFIED',
          category: 'Mốc thời gian',
          claim: `Ngày ${dt}`,
          evidence: 'Mốc ngày khớp với tài liệu sự kiện đính kèm.',
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          category: 'Mốc thời gian',
          claim: `Ngày ${dt}`,
          evidence: `Ngày "${dt}" xuất hiện trong bài nhưng không có trong hồ sơ tài liệu đính kèm. Cần đối chiếu lại.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }

    const metricRe = /\b(\d{1,3}(?:[.,]\d{3})+|\d+)\s+(đoàn viên|cán bộ|giảng viên|người lao động|đại biểu|triệu đồng|đồng|suất quà|tổ công đoàn)\b/gi;
    const metrics = [...fullPlain.matchAll(metricRe)].slice(0, 8);
    for (const m of metrics) {
      const numRaw = m[1];
      const phrase = m[0];
      const numDigits = numRaw.replace(/[.,]/g, '');
      const sourceDigits = combinedSource.replace(/[.,]/g, '');
      if (combinedSource.includes(numRaw) || sourceDigits.includes(numDigits)) {
        pushFinding({
          status: 'VERIFIED',
          category: 'Số liệu định lượng',
          claim: phrase,
          evidence: `Con số "${numRaw}" khớp với hồ sơ tài liệu đính kèm.`,
          sourceRef: 'Hồ sơ sự kiện đính kèm',
          suggestedFix: null
        });
      } else {
        pushFinding({
          status: 'UNSUPPORTED',
          category: 'Số liệu định lượng',
          claim: phrase,
          evidence: `Số liệu "${phrase}" không tìm thấy trong tài liệu đính kèm. Vui lòng kiểm tra để tránh sai số.`,
          sourceRef: 'Thiếu trong tài liệu nguồn',
          suggestedFix: null
        });
      }
    }
  }

  // =========================================================================
  // 5. TANG 2: OPTIONAL LLM SEMANTIC FACT-CHECK CO TRICH DAN HYBRID RAG
  // =========================================================================
  let llmUsed = false;
  const activeGemini = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (useLlm && fullPlain.length >= 80 && (activeGemini || activeGroq)) {
    try {
      const ragSearch = await searchKnowledgeBase(`${title} ${sapo}`.trim() || fullPlain.slice(0, 300), {
        topK: 5,
        apiKey: activeGemini
      });
      const ragContext = (ragSearch.results || [])
        .map((r, i) => `[RAG-${i + 1}] ${r.citation} (Hiệu lực: ${r.effectiveStatus}): ${r.snippet}`)
        .join('\n');

      const prompt = `Bạn là Kiểm duyệt viên Sự thật (Fact-Checker) của Công đoàn Trường ĐH Thủ Dầu Một.
Hãy đối chiếu BÀI VIẾT dưới đây với NGUỒN CHÂN LÝ (CSDL TDMU + Tài liệu sự kiện).
Chỉ báo cáo các điểm THỰC SỰ QUAN TRỌNG (tối đa 5 điểm), KHÔNG bịa thêm lỗi nếu bài viết đúng.

[BÀI VIẾT CẦN KIỂM CHỨNG]:
Tiêu đề: ${title}
Sapo: ${sapo}
Nội dung: ${fullPlain.slice(0, 4500)}

[NGUỒN CSDL TDMU (HYBRID RAG)]:
${ragContext || '(Chưa có nguồn RAG khớp trực tiếp)'}

[HỒ SƠ SỰ KIỆN ĐÍNH KÈM]:
${combinedSource ? combinedSource.slice(0, 3500) : '(Không có tài liệu đính kèm)'}

Trả về DUY NHẤT JSON hợp lệ dạng:
{
  "findings": [
    {
      "status": "VERIFIED | UNSUPPORTED | CONTRADICTED | OUTDATED",
      "category": "Chủ đề ngắn",
      "claim": "Phát biểu cụ thể trong bài viết",
      "evidence": "Giải thích đối chiếu rõ ràng",
      "sourceRef": "Tên nguồn trích dẫn",
      "suggestedFix": null
    }
  ]
}`;

      let rawText = '';
      if (activeGemini) {
        const ai = new GoogleGenAI({ apiKey: activeGemini });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.1 }
        });
        rawText = resp?.text || '';
      } else if (activeGroq) {
        rawText = await callGroqAPI(prompt, 'Trả về JSON kiểm chứng sự thật chuẩn xác.', activeGroq, {
          requireJson: true,
          temperature: 0.1,
          maxTokens: 1200
        });
      }

      const parsed = extractJsonFromText(rawText);
      if (parsed && Array.isArray(parsed.findings)) {
        llmUsed = true;
        for (const f of parsed.findings.slice(0, 5)) {
          if (!f?.claim || !['VERIFIED', 'UNSUPPORTED', 'CONTRADICTED', 'OUTDATED'].includes(f.status)) continue;
          pushFinding({
            status: f.status,
            category: f.category || 'Đối chiếu ngữ nghĩa',
            claim: String(f.claim).slice(0, 220),
            evidence: String(f.evidence || '').slice(0, 320),
            sourceRef: String(f.sourceRef || 'Đối chiếu AI + RAG'),
            suggestedFix: f.suggestedFix && f.suggestedFix.findText && f.suggestedFix.replaceWith
              ? { findText: String(f.suggestedFix.findText), replaceWith: String(f.suggestedFix.replaceWith) }
              : null
          });
        }
      }
    } catch (err) {
      console.warn('[FactVerification LLM optional step skipped]:', err.message?.slice(0, 120));
    }
  }

  // =========================================================================
  // 6. TONG HOP TRUST SCORE & SAP XEP UU TIEN LOI LEN DAU
  // =========================================================================
  const orderWeight = { CONTRADICTED: 0, OUTDATED: 1, UNSUPPORTED: 2, VERIFIED: 3 };
  findings.sort((a, b) => (orderWeight[a.status] ?? 9) - (orderWeight[b.status] ?? 9));

  const counts = {
    verified: findings.filter((f) => f.status === 'VERIFIED').length,
    unsupported: findings.filter((f) => f.status === 'UNSUPPORTED').length,
    contradicted: findings.filter((f) => f.status === 'CONTRADICTED').length,
    outdated: findings.filter((f) => f.status === 'OUTDATED').length
  };

  let trustScore = 100;
  trustScore -= counts.contradicted * 25;
  trustScore -= counts.outdated * 15;
  trustScore -= counts.unsupported * 8;
  trustScore = Math.max(0, Math.min(100, trustScore));

  let verdict = 'Đạt độ tin cậy cao — chưa phát hiện sai lệch so với CSDL TDMU';
  if (counts.contradicted > 0) {
    verdict = `Phát hiện ${counts.contradicted} điểm sai lệch với CSDL Công đoàn TDMU — cần sửa trước khi duyệt`;
  } else if (counts.outdated > 0) {
    verdict = `Có ${counts.outdated} văn bản viện dẫn đã hết hạn/cũ — cần rà soát lại hiệu lực`;
  } else if (counts.unsupported > 0) {
    verdict = `Có ${counts.unsupported} chi tiết chưa tìm thấy căn cứ trong nguồn — biên tập viên nên xác nhận`;
  } else if (findings.length === 0) {
    verdict = 'Bài viết chưa nhắc tới nhân sự, số hiệu văn bản hoặc tài liệu nguồn cụ thể để đối chiếu sâu.';
  }

  return {
    trustScore,
    verdict,
    counts,
    llmUsed,
    hasSourceDossier,
    checkedEntitiesCount: snap.leaders.length + snap.units.length + allOfficialDocs.length,
    findings,
    checkedAt: new Date().toISOString()
  };
}

module.exports = {
  verifyArticleFacts
};
