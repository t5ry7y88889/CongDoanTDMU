/**
 * Fact-check rubric mapping, semantic-anchor deduplication, findings collector,
 * and trustScore / verdict calculation.
 */
'use strict';

const { normalizeVietnamese } = require('../knowledgeBase.service');
const { FACT_RUBRIC_LEVELS, FACT_VERDICT_LEVELS } = require('../vietnameseEditorialRules');
const {
  createHonorificPersonRe,
  createDocCodeRe,
  extractCorePersonName,
  isLikelyPersonName,
  extractDatesFromText
} = require('./textMatchers');

function mapStatusToRubric(status, explicitRubric = null) {
  if (explicitRubric && FACT_RUBRIC_LEVELS[explicitRubric]) return explicitRubric;
  if (status === 'CONTRADICTED' || status === 'OUTDATED') return 'TRAI_NGUON';
  if (status === 'VERIFIED') return 'KHOP_NGUON';
  return 'KHONG_CO_TRONG_NGUON';
}

function mapRubricToLegacyStatus(rubricLevel) {
  if (rubricLevel === 'KHOP_NGUON') return 'VERIFIED';
  if (rubricLevel === 'TRAI_NGUON') return 'CONTRADICTED';
  return 'UNSUPPORTED';
}

const DEDUP_STOP_WORDS = new Set([
  'la', 'cua', 'duoc', 'ghi', 'tai', 'va', 'cac', 'cho', 'voi', 'trong', 'theo',
  'so', 'hieu', 'van', 'ban', 'dia', 'chi', 'cu', 'moi', 'chinh', 'thuc', 'cong',
  'doan', 'truong', 'dai', 'hoc', 'thu', 'dau', 'mot', 'tdmu', 'csdl', 'sai',
  'khong', 'khop', 'nguon', 'bai', 'viet', 'vien', 'dan', 'chuc', 'danh', 'vu',
  'ong', 'ba', 'ts', 'ths', 'pgs', 'gs', 'cn', 'ks', 'dc', 'dong'
]);

function extractFindingSemanticAnchors(item, knownDirectoryNamesNorm = null) {
  const claim = String(item?.claim || '');
  const detail = String(item?.evidence || item?.reason || '');
  const category = String(item?.category || '');
  const combinedRaw = `${claim} ${detail} ${category}`;
  const combinedNorm = normalizeVietnamese(combinedRaw);
  const claimNorm = normalizeVietnamese(claim);
  const anchors = new Set();

  // 1. Official address mismatch anchor
  if (
    /\b(phu hoa|phu loi|tran van on|dia chi hanh chinh|dia chi cu|binh duong)\b/.test(combinedNorm)
    && /\b(phu hoa|phu loi|tran van on|dia chi)\b/.test(combinedNorm)
  ) {
    anchors.add('addr:official_address');
  }

  // 2. Phone / hotline anchor
  const phoneDigits = [...combinedRaw.matchAll(/(?:\(?\b0\d{2,3}\)?[\s.-]*\d(?:[\s.-]?\d){5,8})/g)]
    .map((m) => m[0].replace(/\D/g, ''))
    .filter((d) => d.length >= 8);
  for (const pd of phoneDigits) {
    anchors.add(`phone:${pd}`);
  }
  if (/\b(hotline|so dien thoai|dien thoai van phong)\b/.test(combinedNorm)) {
    anchors.add('contact:hotline');
  }

  // 2b. Email anchor
  const emailMatches = [...combinedRaw.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g)]
    .map((m) => m[1].toLowerCase());
  for (const em of emailMatches) {
    anchors.add(`email:${em}`);
  }

  // 3. Document code anchor (e.g. 08/QĐ-CĐĐHTDM, 82/QĐ-LĐLĐ, 85/2015/NĐ-CP)
  const docCodes = [...combinedRaw.matchAll(createDocCodeRe())]
    .map((m) => normalizeVietnamese(m[1]));
  for (const dc of docCodes) {
    anchors.add(`doc:${dc}`);
  }

  // 4. Known directory person names or Vietnamese honorific person names
  const matchedPersons = new Set();
  if (knownDirectoryNamesNorm && knownDirectoryNamesNorm.size > 0) {
    for (const known of knownDirectoryNamesNorm) {
      if (known.length >= 6 && combinedNorm.includes(known)) {
        matchedPersons.add(known);
      }
    }
  }
  const personRe = createHonorificPersonRe();
  let pm;
  while ((pm = personRe.exec(combinedRaw)) !== null) {
    const core = normalizeVietnamese(extractCorePersonName(pm[1]));
    if (core && core.split(' ').length >= 2 && isLikelyPersonName(pm[1])) {
      matchedPersons.add(core);
    }
  }
  const isDegreeIssue = /\b(hoc vi|tien si|thac si|pgs|pho giao su)\b/.test(combinedNorm)
    && !/\b(chu tich|pho chu tich|chu nhiem|uy vien|to truong)\b/.test(claimNorm);
  const isBoardIssue = /\b(phan cong|qd 08|nhiem vu|ban nu cong|ban tuyen giao|ban tai chinh|ban thi dua|ban to chuc|ban van the)\b/.test(combinedNorm);
  for (const p of matchedPersons) {
    if (isDegreeIssue) anchors.add(`person_degree:${p}`);
    else if (isBoardIssue) anchors.add(`person_board:${p}`);
    else anchors.add(`person_role:${p}`);
  }

  // 5. Dates in claim
  const dates = extractDatesFromText(claim);
  for (const dt of dates) {
    anchors.add(dt.type === 'full' ? `date:${dt.d}-${dt.mo}-${dt.y}` : `month:${dt.mo}-${dt.y}`);
  }

  // 6. Quantitative numbers / percentages / money in claim
  const numTokens = [...claim.matchAll(/(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(%|triệu|tỷ|nghìn|ngàn|vnđ|vnd|đồng|đoàn\s+viên|cán\s+bộ|giảng\s+viên|viên\s+chức|đại\s+biểu|suất\s+quà|đội|vận\s+động\s+viên|giải)?/gi)]
    .map((m) => m[1].replace(/[.,]/g, ''))
    .filter((d) => d.length >= 1 && d.length <= 12 && !/^20\d{2}$/.test(d));
  for (const nt of numTokens) {
    anchors.add(`num:${nt}`);
  }

  // 7. Normalized content tokens from claim for fuzzy fallback
  const claimTokens = claimNorm
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !DEDUP_STOP_WORDS.has(t));

  return { anchors, claimNorm, claimTokens };
}

function isOverlappingFinding(existingEntry, candidateEntry) {
  const existingLevel = existingEntry.rubricLevel || existingEntry.level || '';
  const candidateLevel = candidateEntry.rubricLevel || candidateEntry.level || '';
  if (existingLevel && candidateLevel && existingLevel !== candidateLevel) {
    return false;
  }

  const a = existingEntry._sig;
  const b = candidateEntry._sig;
  if (!a || !b) return false;

  if (a.claimNorm && b.claimNorm && (a.claimNorm === b.claimNorm || a.claimNorm.includes(b.claimNorm) || b.claimNorm.includes(a.claimNorm))) {
    return true;
  }

  // Shared strong semantic anchor (address, phone, doc code, person+aspect, date)
  for (const anchor of b.anchors) {
    if (anchor.startsWith('num:')) continue;
    if (a.anchors.has(anchor)) return true;
  }

  // Quantitative number + at least 1 shared content token
  const sharedNums = [...b.anchors].filter((x) => x.startsWith('num:') && a.anchors.has(x));
  if (sharedNums.length > 0) {
    const aTokSet = new Set(a.claimTokens);
    const sharedToks = b.claimTokens.filter((t) => aTokSet.has(t));
    if (sharedToks.length >= 1) return true;
  }

  // Content token overlap (Jaccard >= 0.45 or containment >= 0.65)
  if (a.claimTokens.length >= 2 && b.claimTokens.length >= 2) {
    const setA = new Set(a.claimTokens);
    const setB = new Set(b.claimTokens);
    let inter = 0;
    for (const t of setB) {
      if (setA.has(t)) inter++;
    }
    const minLen = Math.min(setA.size, setB.size);
    const unionLen = setA.size + setB.size - inter;
    if ((unionLen > 0 && inter / unionLen >= 0.45) || (minLen > 0 && inter / minLen >= 0.65)) {
      return true;
    }
  }

  return false;
}

function createFindingsCollector(knownDirectoryNamesNorm) {
  const findings = [];
  const seenKeys = new Set();
  const findingMetaEntries = [];

  const pushFinding = (item) => {
    const rubricLevel = mapStatusToRubric(item.status, item.rubricLevel);
    const rubricInfo = FACT_RUBRIC_LEVELS[rubricLevel] || FACT_RUBRIC_LEVELS.KHONG_CO_TRONG_NGUON;
    const dedup = `${item.status}|${rubricLevel}|${item.category}|${normalizeVietnamese(item.claim).slice(0, 80)}`;
    if (seenKeys.has(dedup)) return;

    const candidateMeta = {
      rubricLevel,
      _sig: extractFindingSemanticAnchors({ ...item, rubricLevel }, knownDirectoryNamesNorm)
    };
    if (findingMetaEntries.some((ex) => isOverlappingFinding(ex, candidateMeta))) {
      return;
    }

    seenKeys.add(dedup);
    findingMetaEntries.push(candidateMeta);
    findings.push({
      id: `fc_${findings.length + 1}`,
      rubricLevel,
      rubricLabel: rubricInfo.label,
      severity: item.severity || rubricInfo.severity,
      ...item
    });
  };

  return { findings, pushFinding };
}

function scoreAndSummarizeFindings(findings, slopReport) {
  const orderWeight = { CONTRADICTED: 0, OUTDATED: 1, UNSUPPORTED: 2, VERIFIED: 3 };
  findings.sort((a, b) => (orderWeight[a.status] ?? 9) - (orderWeight[b.status] ?? 9));

  const counts = {
    verified: findings.filter((f) => f.status === 'VERIFIED').length,
    unsupported: findings.filter((f) => f.status === 'UNSUPPORTED').length,
    contradicted: findings.filter((f) => f.status === 'CONTRADICTED').length,
    outdated: findings.filter((f) => f.status === 'OUTDATED').length
  };

  const rubricCounts = {
    KHOP_NGUON: findings.filter((f) => f.rubricLevel === 'KHOP_NGUON').length,
    TU_SUY: findings.filter((f) => f.rubricLevel === 'TU_SUY').length,
    GAN_NGUYEN_NHAN: findings.filter((f) => f.rubricLevel === 'GAN_NGUYEN_NHAN').length,
    KHONG_CO_TRONG_NGUON: findings.filter((f) => f.rubricLevel === 'KHONG_CO_TRONG_NGUON').length,
    TRAI_NGUON: findings.filter((f) => f.rubricLevel === 'TRAI_NGUON').length
  };

  let trustScore = 100;
  trustScore -= counts.contradicted * 25;
  trustScore -= counts.outdated * 15;
  trustScore -= counts.unsupported * 10;
  // Real editorial slop penalty so AI-slop drafts never receive inflated 95-100 scores
  trustScore -= Math.min(25, Math.round(slopReport.slopPenalty * 0.4));
  trustScore = Math.max(0, Math.min(100, trustScore));

  let verdictCode = FACT_VERDICT_LEVELS.QUA;
  let verdict = 'Đạt độ tin cậy cao — chưa phát hiện sai lệch so với CSDL TDMU';
  if (counts.contradicted > 0) {
    verdictCode = FACT_VERDICT_LEVELS.CHAN;
    verdict = `Phát hiện ${counts.contradicted} điểm sai lệch với CSDL Công đoàn TDMU — cần sửa trước khi duyệt`;
  } else if (counts.outdated > 0) {
    verdictCode = FACT_VERDICT_LEVELS.CAN_XAC_MINH;
    verdict = `Có ${counts.outdated} văn bản viện dẫn đã hết hạn/cũ — cần rà soát lại hiệu lực`;
  } else if (counts.unsupported > 0) {
    verdictCode = FACT_VERDICT_LEVELS.CAN_XAC_MINH;
    verdict = `Có ${counts.unsupported} chi tiết chưa tìm thấy căn cứ trong nguồn — biên tập viên nên xác nhận`;
  } else if (slopReport.issues.length > 0) {
    verdict = `Dữ kiện không mâu thuẫn CSDL, nhưng phát hiện ${slopReport.issues.length} lỗi văn phong / dấu vết AI cần biên tập gọn lại`;
  } else if (findings.length === 0) {
    verdict = 'Bài viết chưa nhắc tới nhân sự, số hiệu văn bản hoặc tài liệu nguồn cụ thể để đối chiếu sâu.';
  }

  return { counts, rubricCounts, trustScore, verdictCode, verdict };
}

module.exports = {
  mapStatusToRubric,
  mapRubricToLegacyStatus,
  extractFindingSemanticAnchors,
  isOverlappingFinding,
  createFindingsCollector,
  scoreAndSummarizeFindings
};
