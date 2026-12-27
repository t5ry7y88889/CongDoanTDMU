/**
 * ============================================================================
 * 3-WAY FACT VERIFICATION, ANTI-FABRICATION & CONTRADICTION ENGINE
 * Doi chieu bai viet / doan van voi:
 *   (1) Structured Ground Truth MSSQL (MEMBERS + QD 08 duties, 16 CDBP/TCD, SITE_SETTINGS)
 *   (2) Kho Van Ban & Phuc Loi (DOCUMENTS, WELFARE_PROGRAMS + effective_status)
 *   (3) Ho so su kien dinh kem (attachedFiles / sourceText) voi exact boundary matching
 *   (4) Bo quy tac chong bia 5 muc + Quet AI slop tieng Viet (vietnameseEditorialRules)
 *   (5) Optional LLM Semantic Claim Audit & Passage Audit ("cho nay co sao khong?")
 * ============================================================================
 */

const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  normalizeVietnamese,
  stripHtmlToPlain
} = require('./knowledgeBase.service');
const {
  FACT_RUBRIC_LEVELS,
  FACT_VERDICT_LEVELS,
  buildPassageAuditPrompt,
  scanVietnameseSlop
} = require('./vietnameseEditorialRules');
const { GoogleGenAI, callGroqAPI, extractJsonFromText } = require('./dichVuAI.service');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');

const ROLE_PATTERNS = [
  { key: 'chu tich cong doan', label: 'Chủ tịch Công đoàn', regex: /(?<!phó\s)chủ\s+tịch\s+công\s+đoàn/gi },
  { key: 'pho chu tich cong doan', label: 'Phó Chủ tịch Công đoàn', regex: /phó\s+chủ\s+tịch\s+công\s+đoàn/gi },
  { key: 'chu nhiem ubkt', label: 'Chủ nhiệm Ủy ban Kiểm tra', regex: /chủ\s+nhiệm\s+(?:ubkt|ủy\s+ban\s+kiểm\s+tra)/gi },
  { key: 'pho chu nhiem ubkt', label: 'Phó Chủ nhiệm Ủy ban Kiểm tra', regex: /phó\s+chủ\s+nhiệm\s+(?:ubkt|ủy\s+ban\s+kiểm\s+tra)/gi },
  { key: 'uy vien ban thuong vu', label: 'Ủy viên Ban Thường vụ', regex: /ủy\s+viên\s+(?:ban\s+thường\s+vụ|btv\b)/gi },
  { key: 'uy vien ban chap hanh', label: 'Ủy viên Ban Chấp hành', regex: /ủy\s+viên\s+(?:ban\s+chấp\s+hành|bch\b)/gi }
];

const SPECIALIZED_BOARD_KEYWORDS = [
  { key: 'nu cong', label: 'Ban Nữ công - Đời sống', regex: /ban\s+nữ\s+công(?:\s*[-–]\s*đời\s+sống)?/gi },
  { key: 'tuyen giao', label: 'Ban Tuyên giáo', regex: /ban\s+tuyên\s+giáo(?:\s*[-–]\s*văn\s+thể)?/gi },
  { key: 'tai chinh', label: 'Ban Tài chính', regex: /ban\s+tài\s+chính/gi },
  { key: 'thi dua', label: 'Ban Thi đua - Khen thưởng', regex: /ban\s+thi\s+đua(?:\s*[-–]\s*khen\s+thưởng)?/gi },
  { key: 'hanh chinh', label: 'Ban Hành chính - Hậu cần', regex: /ban\s+hành\s+chính(?:\s*[-–]\s*hậu\s+cần)?/gi },
  { key: 'kiem tra', label: 'Ủy ban Kiểm tra', regex: /(?:ủy\s+ban\s+kiểm\s+tra|ubkt)/gi },
  { key: 'to chuc', label: 'Ban Tổ chức', regex: /ban\s+tổ\s+chức(?:\s*[-–]\s*chính\s+sách)?/gi },
  { key: 'van the', label: 'Ban Văn thể', regex: /ban\s+văn\s+thể/gi }
];

const DEGREE_PREFIX_RE = /^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|CN\.?|KS\.?|Đ\/c|Đồng\s+chí|Ông|Bà|Cô|Thầy)\s+/i;

const VN_UPPER = 'A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐEÉÈẺẼẸÊẾỀỂỄỆIÍÌỈĨỊOÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢUÚÙỦŨỤƯỨỪỬỮỰYÝỲỶỸỴ';
const VN_LOWER = 'a-zàáảãạăắằẳẵặâấầẩẫậđeéèẻẽẹêếềểễệiíìỉĩịoóòỏõọôốồổỗộơớờởỡợuúùủũụưứừửữựyýỳỷỹỵ';

const HONORIFIC_PERSON_RE = new RegExp(
  `(?:PGS\\.?\\s*TS\\.?|GS\\.?\\s*TS\\.?|TS\\.|ThS\\.|CN\\.|KS\\.|Ông|Bà|Đ\\/c|Đồng\\s+chí|Cô|Thầy)\\s+([${VN_UPPER}][${VN_LOWER}]+(?:\\s+[${VN_UPPER}][${VN_LOWER}]+){1,4})`,
  'g'
);

const NON_PERSON_TITLE_PHRASES = new Set([
  'chu tich', 'pho chu tich', 'truong ban', 'pho ban', 'hieu truong', 'pho hieu truong',
  'giam doc', 'pho giam doc', 'bi thu', 'pho bi thu', 'dang uy', 'ban thuong vu',
  'ban chap hanh', 'uy ban kiem tra', 'to truong', 'to pho', 'can bo', 'doan vien',
  'giang vien', 'vien chuc', 'truong phong', 'pho phong', 'truong khoa', 'pho khoa',
  'cong doan', 'ban giam hieu', 'chu nhiem', 'uy vien', 'dai dien', 'lanh dao'
]);

function extractCorePersonName(fullNameWithDegree) {
  let s = String(fullNameWithDegree || '').trim();
  // Strip stacked prefixes like "Đ/c TS. Lê Thị Kim Út"
  for (let i = 0; i < 3; i++) {
    const next = s.replace(DEGREE_PREFIX_RE, '').trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

function extractDegreePrefix(fullNameWithDegree) {
  const m = String(fullNameWithDegree || '').match(/^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|CN\.?|KS\.?)\s+/i);
  return m ? m[1].replace(/\s+/g, '').replace(/\.$/, '').toUpperCase() : '';
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRoleKey(roleText) {
  const n = normalizeVietnamese(roleText || '');
  if (n.includes('pho chu tich')) return 'pho chu tich cong doan';
  if (n.includes('chu tich')) return 'chu tich cong doan';
  if (n.includes('pho chu nhiem')) return 'pho chu nhiem ubkt';
  if (n.includes('chu nhiem')) return 'chu nhiem ubkt';
  if (n.includes('thuong vu')) return 'uy vien ban thuong vu';
  if (n.includes('chap hanh')) return 'uy vien ban chap hanh';
  return n;
}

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

function isLikelyPersonName(candidateCore) {
  const norm = normalizeVietnamese(candidateCore);
  if (!norm) return false;
  const words = norm.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  if (NON_PERSON_TITLE_PHRASES.has(norm)) return false;
  // Filter if starts with an institutional/role phrase
  const firstTwo = `${words[0]} ${words[1]}`;
  if (NON_PERSON_TITLE_PHRASES.has(firstTwo)) return false;
  if (['cong', 'phong', 'khoa', 'vien', 'truong', 'ban', 'hoi', 'trung', 'bo', 'so'].includes(words[0])) {
    return false;
  }
  return true;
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

  // 3. Document code anchor (e.g. 08/QD-CDDHTDM)
  const docCodes = [...combinedRaw.matchAll(/\b(\d{1,4}\/[A-ZĐ]{1,6}(?:-[A-ZĐ0-9]{1,10}){0,3})\b/gi)]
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
  HONORIFIC_PERSON_RE.lastIndex = 0;
  let pm;
  while ((pm = HONORIFIC_PERSON_RE.exec(combinedRaw)) !== null) {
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

/**
 * Kiem tra so xuat hien voi ranh gioi chinh xac trong nguon (KHONG cho "5" khop "150")
 */
function hasExactNumberInSource(sourceStr, rawNumberStr) {
  if (!sourceStr || !rawNumberStr) return false;
  const digitsOnly = String(rawNumberStr).replace(/[.,\s]/g, '');
  if (!digitsOnly) return false;

  const escapedRaw = escapeRegExp(String(rawNumberStr).trim());
  const rawRe = new RegExp(`(?<![\\d.,])${escapedRaw}(?![\\d.,])`);
  if (rawRe.test(sourceStr)) return true;

  // Match equivalent thousands-formatted or plain digits (e.g. "1.500" <-> "1,500" <-> "1500")
  if (/^\d+$/.test(digitsOnly)) {
    const flexPattern = digitsOnly.length >= 4
      ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '[.,]?')
      : digitsOnly;
    const flexRe = new RegExp(`(?<!\\d)${flexPattern}(?!\\d)`);
    if (flexRe.test(sourceStr)) return true;
  } else {
    // Decimal like 12,5 <-> 12.5
    const decimalFlex = escapeRegExp(String(rawNumberStr).trim()).replace(/\\\.|,/g, '[.,]');
    const decRe = new RegExp(`(?<!\\d)${decimalFlex}(?!\\d)`);
    if (decRe.test(sourceStr)) return true;
  }
  return false;
}

/**
 * Kiem tra ngay thang (dd/mm/yyyy, ngay dd thang mm nam yyyy, thang mm/yyyy) voi ranh gioi chinh xac
 */
function extractDatesFromText(text) {
  const results = [];
  const seen = new Set();

  // 1. dd/mm/yyyy or dd-mm-yyyy or dd.mm.yyyy
  const slashRe = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-]((?:19|20)\d{2})(?!\d)/g;
  let m;
  while ((m = slashRe.exec(text)) !== null) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      const key = `d:${d}-${mo}-${y}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ type: 'full', raw: m[0], d, mo, y });
      }
    }
  }

  // 2. ngày dd tháng mm năm yyyy
  const vnFullRe = /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+((?:19|20)\d{2})(?!\d)/gi;
  while ((m = vnFullRe.exec(text)) !== null) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      const key = `d:${d}-${mo}-${y}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ type: 'full', raw: m[0], d, mo, y });
      }
    }
  }

  // 3. tháng mm/yyyy or tháng mm năm yyyy
  const monthYearRe = /tháng\s+(\d{1,2})\s*(?:\/|năm\s+)\s*((?:19|20)\d{2})(?!\d)/gi;
  while ((m = monthYearRe.exec(text)) !== null) {
    const mo = parseInt(m[1], 10);
    const y = parseInt(m[2], 10);
    if (mo >= 1 && mo <= 12) {
      const key = `m:${mo}-${y}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ type: 'month_year', raw: m[0], mo, y });
      }
    }
  }

  return results;
}

function dateMatchesSource(dateObj, sourceText) {
  if (!sourceText) return false;
  if (dateObj.type === 'full') {
    const dPat = dateObj.d < 10 ? `0?${dateObj.d}` : `${dateObj.d}`;
    const mPat = dateObj.mo < 10 ? `0?${dateObj.mo}` : `${dateObj.mo}`;
    const yPat = `${dateObj.y}`;
    const re1 = new RegExp(`(?<!\\d)${dPat}[/.-]${mPat}[/.-]${yPat}(?!\\d)`);
    const re2 = new RegExp(`ngày\\s+${dPat}\\s+tháng\\s+${mPat}\\s+năm\\s+${yPat}(?!\\d)`, 'i');
    // Vietnamese date ranges where start date omits trailing year:
    // e.g. "07/6 đến 22/6/2025", "07/06 - 22/06/2025", "từ ngày 7/6 đến 22/6/2025"
    const reRangeSlash = new RegExp(
      `(?<!\\d)${dPat}[/.-]${mPat}(?![/.-]\\d)\\s*(?:đến(?:\\s+ngày)?|tới(?:\\s+ngày)?|[-–—])\\s*(?:ngày\\s+)?\\d{1,2}[/.-]\\d{1,2}[/.-]${yPat}(?!\\d)`,
      'i'
    );
    // e.g. "ngày 07 tháng 6 đến ngày 22 tháng 6 năm 2025"
    const reRangeVnWords = new RegExp(
      `ngày\\s+${dPat}\\s+tháng\\s+${mPat}\\s*(?:đến|tới|[-–—])\\s*(?:ngày\\s+)?\\d{1,2}\\s+tháng\\s+\\d{1,2}\\s+năm\\s+${yPat}(?!\\d)`,
      'i'
    );
    // e.g. "từ ngày 07 đến 22/6/2025" or "07 - 22/06/2025"
    const reRangeSameMonthSlash = new RegExp(
      `(?<!\\d)${dPat}\\s*(?:đến(?:\\s+ngày)?|tới(?:\\s+ngày)?|[-–—])\\s*(?:ngày\\s+)?\\d{1,2}[/.-]${mPat}[/.-]${yPat}(?!\\d)`,
      'i'
    );
    // e.g. "ngày 7 đến ngày 22 tháng 6 năm 2025"
    const reRangeSameMonthVn = new RegExp(
      `ngày\\s+${dPat}\\s*(?:đến(?:\\s+ngày)?|tới(?:\\s+ngày)?|[-–—])\\s*(?:ngày\\s+)?\\d{1,2}\\s+tháng\\s+${mPat}\\s+năm\\s+${yPat}(?!\\d)`,
      'i'
    );
    return (
      re1.test(sourceText)
      || re2.test(sourceText)
      || reRangeSlash.test(sourceText)
      || reRangeVnWords.test(sourceText)
      || reRangeSameMonthSlash.test(sourceText)
      || reRangeSameMonthVn.test(sourceText)
    );
  }
  if (dateObj.type === 'month_year') {
    const mPat = dateObj.mo < 10 ? `0?${dateObj.mo}` : `${dateObj.mo}`;
    const yPat = `${dateObj.y}`;
    const re1 = new RegExp(`tháng\\s+${mPat}\\s*(?:\\/|năm\\s+)\\s*${yPat}(?!\\d)`, 'i');
    const re2 = new RegExp(`(?<!\\d)${mPat}[/.-]${yPat}(?!\\d)`);
    const re3 = new RegExp(`(?<!\\d)\\d{1,2}[/.-]${mPat}[/.-]${yPat}(?!\\d)`);
    return re1.test(sourceText) || re2.test(sourceText) || re3.test(sourceText);
  }
  return false;
}

const CLAUSE_HONORIFIC_RE = /(?:^|[\s,(–—-])(?:PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.|ThS\.|CN\.|KS\.|Đ\/c|Đồng\s+chí|Ông|Bà)\s+/gi;

/**
 * Trich xuat menh de cuc bo chat che cho 1 nhan su duy nhat (KHONG vuot qua dong/dau ;/. hay nhan su ke ben)
 * - Lookbehind toi da 45 ky tu truoc ten, chan tai \n, ;, ., bullet (- / •), honorific truoc do, ten can bo khac
 * - Lookahead toi da 95 ky tu sau ten, chan tai \n, ;, ., ", và", " cùng ", honorific hoac ten can bo ke tiep
 */
function extractStrictLeaderClause(fullText, matchIndex, matchLength, currentCoreName = '', allLeaderCoreNames = []) {
  const maxBefore = 45;
  const maxAfter = 95;
  const rawBefore = fullText.slice(Math.max(0, matchIndex - maxBefore), matchIndex);
  const matchText = fullText.slice(matchIndex, matchIndex + matchLength);
  const afterStart = matchIndex + matchLength;
  const rawAfter = fullText.slice(afterStart, Math.min(fullText.length, afterStart + maxAfter));

  // --- 1. Bound backward lookbehind ---
  let beforeCut = 0;

  // Hard delimiters: newline, semicolon, period, closing paren, bullet symbols
  for (let i = rawBefore.length - 1; i >= 0; i--) {
    const ch = rawBefore[i];
    if (ch === '\n' || ch === '\r' || ch === ';' || ch === '.' || ch === ')' || ch === '•' || ch === '●' || ch === '▪') {
      beforeCut = Math.max(beforeCut, i + 1);
      break;
    }
  }

  // Conjunctions separating distinct people ("... và ThS. X", "... cùng ThS. X")
  const conjRe = /(?:\s+và\s+|\s+cùng\s+)/gi;
  let cm;
  while ((cm = conjRe.exec(rawBefore)) !== null) {
    beforeCut = Math.max(beforeCut, cm.index + cm[0].length);
  }

  // Bullet "- " / "– " / "— " (either line-leading bullet or separator from previous person's role)
  let seg = rawBefore.slice(beforeCut);
  const bulletDashRe = /(?:^|\s)[–—-]\s+/g;
  let dm;
  let lastDashEnd = -1;
  while ((dm = bulletDashRe.exec(seg)) !== null) {
    lastDashEnd = dm.index + dm[0].length;
  }
  if (lastDashEnd >= 0) {
    // If there is text + comma after the dash (e.g. "- Chủ tịch Công đoàn, "), the role belongs to the previous person
    const afterDash = seg.slice(lastDashEnd);
    const commaIdx = afterDash.lastIndexOf(',');
    if (commaIdx >= 0) {
      beforeCut += lastDashEnd + commaIdx + 1;
    } else {
      beforeCut += lastDashEnd;
    }
  }

  // Previous honorific inside lookbehind (ignore an honorific immediately adjacent to matchedFull like "Đ/c ")
  seg = rawBefore.slice(beforeCut);
  CLAUSE_HONORIFIC_RE.lastIndex = 0;
  let hm;
  while ((hm = CLAUSE_HONORIFIC_RE.exec(seg)) !== null) {
    const afterHon = seg.slice(hm.index + hm[0].length).trim();
    if (afterHon.length > 0) {
      const lastComma = seg.lastIndexOf(',');
      if (lastComma > hm.index) {
        beforeCut += lastComma + 1;
      } else {
        beforeCut = rawBefore.length;
      }
      break;
    }
  }

  // Another known leader name inside lookbehind
  seg = rawBefore.slice(beforeCut);
  const currentCoreNorm = normalizeVietnamese(currentCoreName);
  if (seg.trim().length > 0 && Array.isArray(allLeaderCoreNames) && allLeaderCoreNames.length > 0) {
    const segNorm = normalizeVietnamese(seg);
    for (const otherName of allLeaderCoreNames) {
      if (!otherName || otherName === currentCoreNorm) continue;
      if (segNorm.includes(otherName)) {
        const lastComma = seg.lastIndexOf(',');
        beforeCut = lastComma >= 0 ? (beforeCut + lastComma + 1) : rawBefore.length;
        break;
      }
    }
  }

  const before = rawBefore.slice(beforeCut);

  // --- 2. Bound forward lookahead ---
  let afterCut = rawAfter.length;
  const applyCut = (pos) => {
    if (pos >= 0 && pos < afterCut) afterCut = pos;
  };

  // Hard delimiters: newline, semicolon, bullet symbol
  const hardFwdRe = /[\n\r;•●▪]/;
  const hardFwd = hardFwdRe.exec(rawAfter);
  if (hardFwd) applyCut(hardFwd.index);

  // Sentence period (skip "TP." / "P." administrative abbreviations)
  const dotRe = /(?<!\bTP)(?<!\bP)\./gi;
  const dotMatch = dotRe.exec(rawAfter);
  if (dotMatch) applyCut(dotMatch.index);

  // ", và" or " cùng "
  const fwdConjRe = /(?:,\s*và\b|\s+cùng\s+)/i;
  const fwdConj = fwdConjRe.exec(rawAfter);
  if (fwdConj) applyCut(fwdConj.index);

  // Next honorific (e.g. ", TS. ...", " - ThS. ...", " Ông ...")
  CLAUSE_HONORIFIC_RE.lastIndex = 0;
  const nextHon = CLAUSE_HONORIFIC_RE.exec(rawAfter);
  if (nextHon) applyCut(nextHon.index);

  // Next known leader name
  if (Array.isArray(allLeaderCoreNames) && allLeaderCoreNames.length > 0) {
    const sliceForScan = rawAfter.slice(0, afterCut);
    const lowerSlice = sliceForScan.toLowerCase();
    for (const otherRaw of allLeaderCoreNames) {
      if (!otherRaw || otherRaw === currentCoreNorm) continue;
      // Match against normalized form or direct case-insensitive form
      const otherIdx = lowerSlice.indexOf(otherRaw);
      if (otherIdx >= 0) {
        applyCut(otherIdx);
        continue;
      }
    }
  }

  const after = rawAfter.slice(0, afterCut);
  return {
    before,
    matchText,
    after,
    clauseText: `${before}${matchText}${after}`
  };
}

/**
 * Kiem chung 3 chieu: Deterministic Ground Truth + Source Dossier + Anti-Slop + Optional LLM Semantic Audit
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
  const findingMetaEntries = [];

  // Build directory of all official TDMU person names (BCH + 16 CDBP/TCD leaders/deputies/BCH bo phan)
  const knownDirectoryNamesNorm = new Set();
  for (const leader of snap.leaders) {
    const c = normalizeVietnamese(extractCorePersonName(leader.name));
    if (c) knownDirectoryNamesNorm.add(c);
  }
  for (const unit of snap.units) {
    const addMaybeName = (raw) => {
      if (!raw) return;
      // Could contain multiple comma/semicolon-separated names
      String(raw).split(/[,;]+/).forEach((part) => {
        const cleaned = part.replace(/\([^)]*\)/g, '').trim();
        const core = normalizeVietnamese(extractCorePersonName(cleaned));
        if (core && core.split(' ').length >= 2) knownDirectoryNamesNorm.add(core);
      });
    };
    addMaybeName(unit.leader);
    addMaybeName(unit.deputy);
    addMaybeName(unit.banChapHanhText);
  }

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

  // =========================================================================
  // 1. DOI CHIEU NHAN SU, CHUC DANH & NHIEM VU PHAN CONG QD 08 (dbo.MEMBERS)
  // =========================================================================
  const allLeaderCoreNames = snap.leaders
    .map((l) => extractCorePersonName(l.name))
    .filter((n) => n && n.length >= 5);
  const allLeaderCoreNamesLookup = [
    ...new Set([
      ...allLeaderCoreNames.map((n) => n.toLowerCase()),
      ...allLeaderCoreNames.map((n) => normalizeVietnamese(n))
    ])
  ].filter(Boolean);

  for (const leader of snap.leaders) {
    const coreName = extractCorePersonName(leader.name);
    if (!coreName || coreName.length < 5) continue;

    const nameRe = new RegExp(`((?:PGS\\.?\\s*TS\\.?|GS\\.?\\s*TS\\.?|TS\\.?|ThS\\.?|CN\\.?|KS\\.?)\\s+)?${escapeRegExp(coreName)}`, 'gi');
    let match;
    let matchedAnyOccurrence = false;
    let firstMatchedFull = '';
    let anyRoleOrDegreeChecked = false;

    while ((match = nameRe.exec(fullPlain)) !== null) {
      const matchedFull = match[0].trim();
      const idx = match.index;
      matchedAnyOccurrence = true;
      if (!firstMatchedFull) firstMatchedFull = matchedFull;

      const clause = extractStrictLeaderClause(
        fullPlain,
        idx,
        match[0].length,
        coreName,
        allLeaderCoreNamesLookup
      );
      const windowText = clause.clauseText;
      const officialDegree = extractDegreePrefix(leader.name);
      const articleDegree = extractDegreePrefix(matchedFull);

      // 1a. Kiem tra hoc vi
      if (officialDegree && articleDegree && officialDegree !== articleDegree) {
        anyRoleOrDegreeChecked = true;
        pushFinding({
          status: 'CONTRADICTED',
          rubricLevel: 'TRAI_NGUON',
          severity: 'critical',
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

      // 1b. Kiem tra chuc vu Cong doan trong menh de cuc bo cua dung can bo nay
      const officialRoleNorm = normalizeVietnamese(leader.role || '');
      const officialRoleKey = normalizeRoleKey(leader.role || '');
      const officialDutiesNorm = normalizeVietnamese(`${leader.duties || ''} ${leader.group || ''} ${leader.role || ''}`);

      for (const rp of ROLE_PATTERNS) {
        rp.regex.lastIndex = 0;
        const rm = rp.regex.exec(windowText);
        if (!rm) continue;
        anyRoleOrDegreeChecked = true;
        const foundRoleText = rm[0];

        const matchesOfficial =
          (rp.key === 'chu tich cong doan' && officialRoleKey === 'chu tich cong doan') ||
          (rp.key === 'pho chu tich cong doan' && officialRoleNorm.includes('pho chu tich')) ||
          (rp.key === 'pho chu nhiem ubkt' && officialRoleNorm.includes('pho chu nhiem')) ||
          (rp.key === 'chu nhiem ubkt' && (officialRoleNorm.includes('chu nhiem') || officialDutiesNorm.includes('chu nhiem')) && !officialRoleNorm.includes('pho chu nhiem')) ||
          (rp.key === 'uy vien ban thuong vu' && (officialRoleNorm.includes('thuong vu') || officialRoleNorm.includes('chu tich') || officialDutiesNorm.includes('ban thuong vu'))) ||
          (rp.key === 'uy vien ban chap hanh' && (officialRoleNorm.includes('chap hanh') || officialRoleNorm.includes('thuong vu') || officialRoleNorm.includes('chu tich') || officialDutiesNorm.includes('ban chap hanh')));

        if (matchesOfficial) {
          pushFinding({
            status: 'VERIFIED',
            rubricLevel: 'KHOP_NGUON',
            severity: 'pass',
            category: 'Nhân sự & chức danh',
            claim: `${leader.name} (${foundRoleText})`,
            evidence: `Khớp chính xác với danh sách Ban Chấp hành hiện hành: "${leader.name} — ${leader.role}".`,
            sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
            suggestedFix: null
          });
        } else {
          // Bao gom ca ten can bo + chuc danh sai trong findText de 1-click replace KHONG bao gio sua nham nguoi khac
          const nameStartInClause = clause.before.length;
          const nameEndInClause = nameStartInClause + clause.matchText.length;
          const roleStartInClause = rm.index;
          const roleEndInClause = rm.index + foundRoleText.length;
          const spanStart = Math.min(nameStartInClause, roleStartInClause);
          const spanEnd = Math.max(nameEndInClause, roleEndInClause);
          const exactPersonRoleSpan = windowText.slice(spanStart, spanEnd).trim();
          const fixedPersonRoleSpan = exactPersonRoleSpan.replace(foundRoleText, leader.role);

          pushFinding({
            status: 'CONTRADICTED',
            rubricLevel: 'TRAI_NGUON',
            severity: 'critical',
            category: 'Nhân sự & chức danh',
            claim: `${matchedFull} được ghi là "${foundRoleText}"`,
            evidence: `Sai chức danh so với CSDL TDMU. Chức vụ chính thức của ${leader.name} là "${leader.role}"${leader.duties ? ` (${leader.duties})` : ''}.`,
            sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
            suggestedFix: {
              findText: exactPersonRoleSpan || `${matchedFull} - ${foundRoleText}`,
              replaceWith: fixedPersonRoleSpan || `${matchedFull} - ${leader.role}`
            }
          });
        }
        break;
      }

      // 1c. Kiem tra phan cong phu trach Ban chuyen mon theo QD 08 (NhiemVuPhanCong) trong dung menh de cuc bo
      if (leader.duties) {
        const assignmentContextRe = /(?:phụ\s+trách|trưởng\s+ban|phó\s+ban|phó\s+trưởng\s+ban)/i;
        if (assignmentContextRe.test(windowText)) {
          for (const sb of SPECIALIZED_BOARD_KEYWORDS) {
            sb.regex.lastIndex = 0;
            const bm = sb.regex.exec(windowText);
            if (!bm) continue;
            anyRoleOrDegreeChecked = true;
            const mentionedBoardText = bm[0];
            if (!officialDutiesNorm.includes(sb.key)) {
              pushFinding({
                status: 'CONTRADICTED',
                rubricLevel: 'TRAI_NGUON',
                severity: 'critical',
                category: 'Phân công nhiệm vụ BCH (QĐ 08)',
                claim: `${matchedFull} gắn với "${mentionedBoardText}"`,
                evidence: `Không khớp phân công QĐ 08 của ${leader.name}. Nhiệm vụ chính thức: "${leader.duties}".`,
                sourceRef: `Phân công BCH (QĐ 08) · ${leader.code}`,
                suggestedFix: null
              });
            } else {
              pushFinding({
                status: 'VERIFIED',
                rubricLevel: 'KHOP_NGUON',
                severity: 'pass',
                category: 'Phân công nhiệm vụ BCH (QĐ 08)',
                claim: `${leader.name} — ${mentionedBoardText}`,
                evidence: `Khớp phân công nhiệm vụ trong CSDL TDMU: "${leader.duties}".`,
                sourceRef: `Phân công BCH (QĐ 08) · ${leader.code}`,
                suggestedFix: null
              });
            }
            break;
          }
        }
      }
    }

    if (matchedAnyOccurrence && !anyRoleOrDegreeChecked) {
      pushFinding({
        status: 'VERIFIED',
        rubricLevel: 'KHOP_NGUON',
        severity: 'pass',
        category: 'Nhân sự',
        claim: firstMatchedFull,
        evidence: `Cán bộ có trong CSDL Công đoàn TDMU (${leader.name} — ${leader.role}).`,
        sourceRef: `Cơ cấu tổ chức · ${leader.code}`,
        suggestedFix: null
      });
    }
  }

  // =========================================================================
  // 1d. DOI CHIEU LANH DAO 16 CDBP / TO CONG DOAN (dbo.UNION_BRANCHES)
  // =========================================================================
  for (const unit of snap.units) {
    if (!unit.name || unit.name.length < 6) continue;
    const unitRe = new RegExp(escapeRegExp(unit.name), 'gi');
    const um = unitRe.exec(fullPlain);
    if (!um) continue;

    const unitWindow = fullPlain.slice(Math.max(0, um.index - 80), Math.min(fullPlain.length, um.index + um[0].length + 140));
    const unitLeadMentionRe = /(?:tổ\s+trưởng|chủ\s+tịch\s+cđbp|chủ\s+tịch\s+công\s+đoàn\s+bộ\s+phận|tổ\s+phó)/i;
    if (unitLeadMentionRe.test(unitWindow)) {
      HONORIFIC_PERSON_RE.lastIndex = 0;
      let pm;
      while ((pm = HONORIFIC_PERSON_RE.exec(unitWindow)) !== null) {
        const mentionedCore = normalizeVietnamese(extractCorePersonName(pm[1]));
        if (!isLikelyPersonName(pm[1])) continue;
        const officialUnitOfficers = normalizeVietnamese(`${unit.leader || ''} ${unit.deputy || ''} ${unit.banChapHanhText || ''}`);
        if (officialUnitOfficers && !officialUnitOfficers.includes(mentionedCore)) {
          pushFinding({
            status: 'CONTRADICTED',
            rubricLevel: 'TRAI_NGUON',
            severity: 'critical',
            category: 'Nhân sự CĐBP / Tổ Công đoàn',
            claim: `${pm[0]} được gắn với ${unit.name}`,
            evidence: `Không khớp danh sách lãnh đạo ${unit.name} (${unit.loaiTo || 'TCD'}). CSDL ghi Tổ trưởng/Chủ tịch: "${unit.leader || 'Chưa cập nhật'}"${unit.deputy ? `, Tổ phó: "${unit.deputy}"` : ''}.`,
            sourceRef: `Mạng lưới CĐBP/Tổ CĐ · ${unit.code || unit.id}`,
            suggestedFix: unit.leader ? { findText: pm[0], replaceWith: unit.leader } : null
          });
        } else if (officialUnitOfficers && officialUnitOfficers.includes(mentionedCore)) {
          pushFinding({
            status: 'VERIFIED',
            rubricLevel: 'KHOP_NGUON',
            severity: 'pass',
            category: 'Nhân sự CĐBP / Tổ Công đoàn',
            claim: `${pm[0]} (${unit.name})`,
            evidence: `Khớp danh sách lãnh đạo ${unit.name} trong CSDL Công đoàn TDMU.`,
            sourceRef: `Mạng lưới CĐBP/Tổ CĐ · ${unit.code || unit.id}`,
            suggestedFix: null
          });
        }
      }
    }
  }

  // =========================================================================
  // 1e. PHAT HIEN TEN NHAN VAT LA / NGHI BI BIA DAT (KHONG_CO_TRONG_NGUON)
  // =========================================================================
  HONORIFIC_PERSON_RE.lastIndex = 0;
  let personMatch;
  while ((personMatch = HONORIFIC_PERSON_RE.exec(fullPlain)) !== null) {
    const fullMatchedPerson = personMatch[0].trim();
    const rawCore = personMatch[1].trim();
    if (!isLikelyPersonName(rawCore)) continue;

    const coreNorm = normalizeVietnamese(rawCore);
    const inOfficialDirectory = knownDirectoryNamesNorm.has(coreNorm) ||
      [...knownDirectoryNamesNorm].some((known) => known.includes(coreNorm) || coreNorm.includes(known));
    const inSourceDossier = hasSourceDossier && sourceNorm.includes(coreNorm);

    if (!inOfficialDirectory && !inSourceDossier) {
      pushFinding({
        status: 'UNSUPPORTED',
        rubricLevel: 'KHONG_CO_TRONG_NGUON',
        severity: 'warning',
        category: 'Nhân vật chưa xác minh',
        claim: fullMatchedPerson,
        evidence: 'Chưa thấy tên nhân vật này trong tài liệu nguồn hoặc danh bạ Công đoàn TDMU — cần xác minh trước khi đăng.',
        sourceRef: 'Danh bạ BCH, CĐBP/Tổ CĐ TDMU & Tài liệu nguồn',
        suggestedFix: null
      });
    }
  }

  // =========================================================================
  // 2. DOI CHIEU DIA CHI, HOTLINE, EMAIL CHINH THUC (dbo.SITE_SETTINGS)
  // =========================================================================
  const officialAddress = snap.siteSettings?.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh';
  const officialHotline = snap.siteSettings?.hotline || '(0274) 3.815.184';

  const oldAddrRe = /(?:(?:Phường|P\.?)\s*Phú\s*Hòa(?:\s*,\s*(?:(?:TP\.?|thành\s+phố)\s*)?Thủ\s*Dầu\s*Một(?:,\s*(?:tỉnh\s*)?Bình\s*Dương)?)?|(?:TP\.?|thành\s+phố)\s*Thủ\s*Dầu\s*Một\s*,\s*(?:tỉnh\s*)?Bình\s*Dương|\bPhú\s*Hòa\b(?=\s*[,.-]|[^\n]{0,40}(?:Trần\s+Văn\s+Ơn|Thủ\s+Dầu\s+Một|Bình\s+Dương|Số\s*06|địa\s+chỉ)))/gi;
  const historicalPre2025Re = /(?:trước\s+năm\s+2025|trước\s+sáp\s+nhập|\b202[0-4]\b)/i;
  for (const addrMatch of fullPlain.matchAll(oldAddrRe)) {
    const mIdx = addrMatch.index ?? 0;
    const mText = addrMatch[0];
    // Extract local sentence/line context to allow legitimate historical pre-2025 references
    const lineStart = Math.max(0, fullPlain.lastIndexOf('\n', mIdx) + 1);
    const nextNl = fullPlain.indexOf('\n', mIdx + mText.length);
    const lineEnd = nextNl === -1 ? fullPlain.length : nextNl;
    const localCtxStart = Math.max(lineStart, mIdx - 80);
    const localCtxEnd = Math.min(lineEnd, mIdx + mText.length + 80);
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

  // =========================================================================
  // 3. DOI CHIEU SO HIEU VAN BAN & PHUC LOI (DOCUMENTS & WELFARE_PROGRAMS)
  // =========================================================================
  const docCodeRe = /\b(\d{1,4}\/[A-ZĐ]{1,6}(?:-[A-ZĐ0-9]{1,10}){0,3})\b/g;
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

  // =========================================================================
  // 5. QUET AI-SLOP & KY LUAT BAO CHI TIENG VIET (DETERMINISTIC)
  // =========================================================================
  const slopReport = scanVietnameseSlop(bodyHtml || fullPlain, { title, sapo });

  // =========================================================================
  // 6. TANG 2: OPTIONAL LLM SEMANTIC FACT-CHECK CO TRICH DAN HYBRID RAG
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
Phân loại mỗi phát hiện quan trọng (tối đa 5 điểm) theo 5 mức: KHOP_NGUON | TU_SUY | GAN_NGUYEN_NHAN | KHONG_CO_TRONG_NGUON | TRAI_NGUON.
KHÔNG bịa thêm lỗi nếu bài viết đúng; chú ý phát hiện các câu tự gán nguyên nhân ("vì/do/nhờ") hoặc tự suy số liệu.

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
      "rubricLevel": "KHOP_NGUON | TU_SUY | GAN_NGUYEN_NHAN | KHONG_CO_TRONG_NGUON | TRAI_NGUON",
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
            rubricLevel: FACT_RUBRIC_LEVELS[f.rubricLevel] ? f.rubricLevel : mapStatusToRubric(f.status),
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
  // 7. TONG HOP TRUST SCORE & SAP XEP UU TIEN LOI LEN DAU
  // =========================================================================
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

  return {
    trustScore,
    verdictCode,
    verdict,
    counts,
    rubricCounts,
    slopScore: slopReport.score,
    slopPenalty: slopReport.slopPenalty,
    styleIssues: slopReport.issues,
    editorialMetrics: slopReport.metrics,
    llmUsed,
    hasSourceDossier,
    checkedEntitiesCount: snap.leaders.length + snap.units.length + allOfficialDocs.length,
    findings,
    checkedAt: new Date().toISOString()
  };
}

/**
 * Kiem chung chuyen sau 1 doan van khi BTV hoi "cho nay co sao khong?" / "kiem tra doan nay giup toi"
 * Chay deterministic ground-truth + RAG lookup + optional LLM 5-level audit -> QUA / CẦN XÁC MINH / CHẶN
 */
async function auditPassageFactCheck({
  passage = '',
  fullArticle = '',
  sourceText = '',
  attachedFiles = [],
  useLlm = true,
  apiKey = '',
  groqApiKey = ''
} = {}) {
  const cleanPassage = stripHtmlToPlain(passage);
  const cleanFull = stripHtmlToPlain(fullArticle);

  if (!cleanPassage || cleanPassage.length < 5) {
    return {
      verdict: FACT_VERDICT_LEVELS.CAN_XAC_MINH,
      summary: 'Đoạn văn quá ngắn hoặc trống nên chưa thể kiểm chứng.',
      trustScore: 100,
      slopScore: 100,
      styleIssues: [],
      items: [],
      ragCitations: [],
      llmUsed: false,
      disclaimer: 'Bản soát tự động giúp giảm rủi ro; biên tập viên vẫn cần đối chiếu lại văn bản gốc và chịu trách nhiệm cuối trước khi đăng.',
      checkedAt: new Date().toISOString()
    };
  }

  // 1. Deterministic audit on the passage
  const [detReport, snap] = await Promise.all([
    verifyArticleFacts({
      bodyHtml: passage,
      sourceText,
      attachedFiles,
      useLlm: false
    }),
    getOfficialGroundTruthSnapshot().catch(() => ({ leaders: [], units: [] }))
  ]);

  const knownDirectoryNamesNorm = new Set();
  for (const leader of (snap?.leaders || [])) {
    const c = normalizeVietnamese(extractCorePersonName(leader.name));
    if (c) knownDirectoryNamesNorm.add(c);
  }
  for (const unit of (snap?.units || [])) {
    [unit.leader, unit.deputy, unit.banChapHanhText].forEach((raw) => {
      if (!raw) return;
      String(raw).split(/[,;]+/).forEach((part) => {
        const core = normalizeVietnamese(extractCorePersonName(part.replace(/\([^)]*\)/g, '').trim()));
        if (core && core.split(' ').length >= 2) knownDirectoryNamesNorm.add(core);
      });
    });
  }

  // 2. RAG lookup for official TDMU context
  const activeGemini = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);
  const ragSearch = await searchKnowledgeBase(cleanPassage.slice(0, 300), {
    topK: 5,
    apiKey: activeGemini
  }).catch(() => ({ results: [] }));
  const ragResults = ragSearch?.results || [];
  const ragContext = ragResults
    .map((r, i) => `[RAG-${i + 1}] ${r.citation} (Hiệu lực: ${r.effectiveStatus}): ${r.snippet}`)
    .join('\n');

  const items = [];
  const itemMetaEntries = [];
  const seenItemKeys = new Set();

  const pushAuditItem = (item) => {
    const dedupKey = `${item.level}|${normalizeVietnamese(item.claim).slice(0, 70)}`;
    if (seenItemKeys.has(dedupKey)) return false;

    const candidateMeta = {
      level: item.level,
      _sig: extractFindingSemanticAnchors(item, knownDirectoryNamesNorm)
    };
    const overlapIdx = itemMetaEntries.findIndex((ex) => isOverlappingFinding(ex, candidateMeta));
    if (overlapIdx >= 0) {
      // Merge richer suggestion/reason from LLM into deterministic finding if deterministic lacked one
      const existing = items[overlapIdx];
      if (existing && !existing.suggestion && item.suggestion) {
        existing.suggestion = item.suggestion;
      }
      return false;
    }

    seenItemKeys.add(dedupKey);
    itemMetaEntries.push(candidateMeta);
    items.push(item);
    return true;
  };

  for (const f of detReport.findings) {
    pushAuditItem({
      claim: f.claim,
      category: f.category || '',
      level: f.rubricLevel,
      levelLabel: f.rubricLabel,
      severity: f.severity,
      reason: f.evidence,
      sourceRef: f.sourceRef,
      suggestion: f.suggestedFix
        ? `Sửa "${f.suggestedFix.findText}" thành "${f.suggestedFix.replaceWith}"`
        : (f.rubricLevel === 'KHONG_CO_TRONG_NGUON' ? 'Xác minh với nguồn gốc hoặc thay bằng [cần bổ sung]' : ''),
      origin: 'deterministic'
    });
  }

  // 3. Optional LLM 5-level critique ("chỗ này có sao không?")
  let llmUsed = false;
  let llmSummary = '';
  let llmVerdict = null;

  if (useLlm && (activeGemini || activeGroq)) {
    try {
      const combinedSource = [
        sourceText || '',
        ...(Array.isArray(attachedFiles) ? attachedFiles.map((f) => `[Tệp: ${f.name || 'Tài liệu'}]\n${f.markdown || f.rawText || f.text || ''}`) : [])
      ].filter(Boolean).join('\n\n');

      const auditPrompt = buildPassageAuditPrompt({
        passage: cleanPassage,
        fullArticle: cleanFull,
        sourceText: combinedSource,
        ragContext,
        deterministicFindings: detReport.findings
      });

      let rawText = '';
      if (activeGemini) {
        const ai = new GoogleGenAI({ apiKey: activeGemini });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: auditPrompt,
          config: { responseMimeType: 'application/json', temperature: 0.1 }
        });
        rawText = resp?.text || '';
      } else if (activeGroq) {
        rawText = await callGroqAPI(auditPrompt, 'Bạn là Kiểm duyệt viên Sự thật Công đoàn TDMU. Trả về duy nhất JSON.', activeGroq, {
          requireJson: true,
          temperature: 0.1,
          maxTokens: 1200
        });
      }

      const parsed = extractJsonFromText(rawText);
      if (parsed && typeof parsed === 'object') {
        llmUsed = true;
        if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
          llmSummary = parsed.summary.trim();
        }
        if ([FACT_VERDICT_LEVELS.QUA, FACT_VERDICT_LEVELS.CAN_XAC_MINH, FACT_VERDICT_LEVELS.CHAN].includes(parsed.verdict)) {
          llmVerdict = parsed.verdict;
        }
        if (Array.isArray(parsed.items)) {
          for (const it of parsed.items.slice(0, 8)) {
            if (!it?.claim) continue;
            const lvl = FACT_RUBRIC_LEVELS[it.level] ? it.level : 'KHONG_CO_TRONG_NGUON';
            pushAuditItem({
              claim: String(it.claim).slice(0, 240),
              category: String(it.category || ''),
              level: lvl,
              levelLabel: FACT_RUBRIC_LEVELS[lvl].label,
              severity: FACT_RUBRIC_LEVELS[lvl].severity,
              reason: String(it.reason || '').slice(0, 360),
              sourceRef: String(it.sourceRef || 'Đối chiếu AI + RAG TDMU'),
              suggestion: String(it.suggestion || '').slice(0, 240),
              origin: 'llm'
            });
          }
        }
      }
    } catch (err) {
      console.warn('[auditPassageFactCheck LLM step skipped]:', err.message?.slice(0, 120));
    }
  }

  // Sort by rubric risk priority: TRAI_NGUON -> GAN_NGUYEN_NHAN -> TU_SUY -> KHONG_CO_TRONG_NGUON -> KHOP_NGUON
  items.sort((a, b) => (FACT_RUBRIC_LEVELS[a.level]?.rank ?? 9) - (FACT_RUBRIC_LEVELS[b.level]?.rank ?? 9));

  const hasTraiNguon = items.some((i) => i.level === 'TRAI_NGUON');
  const hasNeedsCheck = items.some((i) => ['TU_SUY', 'GAN_NGUYEN_NHAN', 'KHONG_CO_TRONG_NGUON'].includes(i.level));

  let verdict = FACT_VERDICT_LEVELS.QUA;
  if (hasTraiNguon || llmVerdict === FACT_VERDICT_LEVELS.CHAN) {
    verdict = FACT_VERDICT_LEVELS.CHAN;
  } else if (hasNeedsCheck || llmVerdict === FACT_VERDICT_LEVELS.CAN_XAC_MINH) {
    verdict = FACT_VERDICT_LEVELS.CAN_XAC_MINH;
  }

  const traiCount = items.filter((i) => i.level === 'TRAI_NGUON').length;
  const warnCount = items.filter((i) => ['TU_SUY', 'GAN_NGUYEN_NHAN', 'KHONG_CO_TRONG_NGUON'].includes(i.level)).length;

  let summary = llmSummary;
  if (!summary) {
    if (verdict === FACT_VERDICT_LEVELS.CHAN) {
      summary = `CHẶN — Phát hiện ${traiCount} điểm trái nguồn so với CSDL Công đoàn TDMU hoặc tài liệu gốc, bắt buộc sửa trước khi đăng.`;
    } else if (verdict === FACT_VERDICT_LEVELS.CAN_XAC_MINH) {
      summary = `CẦN XÁC MINH — Có ${warnCount} chi tiết chưa thấy trong nguồn / cần đối chiếu lại trước khi xuất bản.`;
    } else if (detReport.styleIssues.length > 0) {
      summary = `QUA về dữ kiện, nhưng có ${detReport.styleIssues.length} cụm văn phong AI sáo rỗng nên biên tập lại cho tự nhiên.`;
    } else {
      summary = 'QUA — Chưa phát hiện mâu thuẫn dữ kiện với CSDL Công đoàn TDMU hay hồ sơ nguồn.';
    }
  }

  return {
    verdict,
    summary,
    trustScore: detReport.trustScore,
    slopScore: detReport.slopScore,
    slopPenalty: detReport.slopPenalty,
    styleIssues: detReport.styleIssues,
    rubricCounts: {
      KHOP_NGUON: items.filter((i) => i.level === 'KHOP_NGUON').length,
      TU_SUY: items.filter((i) => i.level === 'TU_SUY').length,
      GAN_NGUYEN_NHAN: items.filter((i) => i.level === 'GAN_NGUYEN_NHAN').length,
      KHONG_CO_TRONG_NGUON: items.filter((i) => i.level === 'KHONG_CO_TRONG_NGUON').length,
      TRAI_NGUON: traiCount
    },
    items,
    ragCitations: ragResults.map((r) => ({
      citation: r.citation,
      title: r.title,
      sourceType: r.sourceType,
      effectiveStatus: r.effectiveStatus,
      snippet: r.snippet
    })),
    llmUsed,
    disclaimer: 'Bản soát tự động giúp giảm rủi ro; biên tập viên vẫn cần đối chiếu lại văn bản gốc và chịu trách nhiệm cuối trước khi đăng.',
    checkedAt: new Date().toISOString()
  };
}

module.exports = {
  verifyArticleFacts,
  auditPassageFactCheck,
  dateMatchesSource,
  extractStrictLeaderClause,
  mapStatusToRubric,
  mapRubricToLegacyStatus
};
