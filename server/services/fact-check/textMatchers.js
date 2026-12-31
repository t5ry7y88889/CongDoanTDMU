/**
 * Pure text matchers for fact verification:
 * person/degree/role patterns, exact numeric & date matching, and strict single-clause extraction.
 */
'use strict';

const { normalizeVietnamese } = require('../knowledgeBase.service');

const ROLE_PATTERNS = [
  { key: 'chu tich cong doan', label: 'Chủ tịch Công đoàn', regex: /(?<!phó\s)chủ\s+tịch\s+công\s+đoàn/i },
  { key: 'pho chu tich cong doan', label: 'Phó Chủ tịch Công đoàn', regex: /phó\s+chủ\s+tịch\s+công\s+đoàn/i },
  { key: 'chu nhiem ubkt', label: 'Chủ nhiệm Ủy ban Kiểm tra', regex: /chủ\s+nhiệm\s+(?:ubkt|ủy\s+ban\s+kiểm\s+tra)/i },
  { key: 'pho chu nhiem ubkt', label: 'Phó Chủ nhiệm Ủy ban Kiểm tra', regex: /phó\s+chủ\s+nhiệm\s+(?:ubkt|ủy\s+ban\s+kiểm\s+tra)/i },
  { key: 'uy vien ban thuong vu', label: 'Ủy viên Ban Thường vụ', regex: /ủy\s+viên\s+(?:ban\s+thường\s+vụ|btv\b)/i },
  { key: 'uy vien ban chap hanh', label: 'Ủy viên Ban Chấp hành', regex: /ủy\s+viên\s+(?:ban\s+chấp\s+hành|bch\b)/i }
];

const SPECIALIZED_BOARD_KEYWORDS = [
  { key: 'nu cong', label: 'Ban Nữ công - Đời sống', regex: /ban\s+nữ\s+công(?:\s*[-–]\s*đời\s+sống)?/i },
  { key: 'tuyen giao', label: 'Ban Tuyên giáo', regex: /ban\s+tuyên\s+giáo(?:\s*[-–]\s*văn\s+thể)?/i },
  { key: 'tai chinh', label: 'Ban Tài chính', regex: /ban\s+tài\s+chính/i },
  { key: 'thi dua', label: 'Ban Thi đua - Khen thưởng', regex: /ban\s+thi\s+đua(?:\s*[-–]\s*khen\s+thưởng)?/i },
  { key: 'hanh chinh', label: 'Ban Hành chính - Hậu cần', regex: /ban\s+hành\s+chính(?:\s*[-–]\s*hậu\s+cần)?/i },
  { key: 'kiem tra', label: 'Ủy ban Kiểm tra', regex: /(?:ủy\s+ban\s+kiểm\s+tra|ubkt)/i },
  { key: 'to chuc', label: 'Ban Tổ chức', regex: /ban\s+tổ\s+chức(?:\s*[-–]\s*chính\s+sách)?/i },
  { key: 'van the', label: 'Ban Văn thể', regex: /ban\s+văn\s+thể/i }
];

const DEGREE_PREFIX_RE = /^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|CN\.?|KS\.?|Đ\/c|Đồng\s+chí|Ông|Bà|Cô|Thầy)\s+/i;

const VN_UPPER = 'A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐEÉÈẺẼẸÊẾỀỂỄỆIÍÌỈĨỊOÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢUÚÙỦŨỤƯỨỪỬỮỰYÝỲỶỸỴ';
const VN_LOWER = 'a-zàáảãạăắằẳẵặâấầẩẫậđeéèẻẽẹêếềểễệiíìỉĩịoóòỏõọôốồổỗộơớờởỡợuúùủũụưứừửữựyýỳỷỹỵ';

const HONORIFIC_PERSON_SOURCE = `(?:PGS\\.?\\s*TS\\.?|GS\\.?\\s*TS\\.?|TS\\.|ThS\\.|CN\\.|KS\\.|Ông|Bà|Đ\\/c|Đồng\\s+chí|Cô|Thầy)\\s+([${VN_UPPER}][${VN_LOWER}]+(?:\\s+[${VN_UPPER}][${VN_LOWER}]+){1,4})`;

function createHonorificPersonRe() {
  return new RegExp(HONORIFIC_PERSON_SOURCE, 'g');
}

// Known non-hyphenated Vietnamese legislative / agency / document-type suffixes
// (explicitly excludes room numbers like 101/A1, 202/B2 and units like 100/GB, 50/KM)
const DOC_CODE_KNOWN_SUFFIXES = [
  'QH\\d+',
  'UBTVQH\\d*',
  'LĐLĐ',
  'TLĐ',
  'CĐĐHTDM',
  'CĐCS',
  'BGDĐT',
  'BLĐTBXH',
  'UBND',
  'HĐND',
  'ĐHTDM',
  'BTC',
  'TW',
  'CP',
  'TTr',
  'CTr',
  'NĐ',
  'QĐ',
  'KH',
  'CV',
  'HD',
  'NQ',
  'TB'
].join('|');

// Matches either:
//   (a) hyphenated Vietnamese document code with optional mixed-case type prefix & uppercase agency
//       e.g. 12/TTr-CĐCS, 05/TB-CĐCS, 82/QĐ-LĐLĐ, 08/QĐ-CĐĐHTDM, 85/2015/NĐ-CP, 59/CĐCS-ĐHTDM, 999/CV-FAKE
//   (b) non-hyphenated code with a known legislative/agency suffix
//       e.g. 12/2012/QH13, 90/LĐLĐ
const DOC_CODE_PATTERN = `(?<![A-Za-z0-9À-ỹĐđ/])((?:\\d{1,5}\\/)?\\d{1,5}\\/(?:[${VN_UPPER}][${VN_UPPER}a-zđ]{0,9}-[${VN_UPPER}][${VN_UPPER}0-9]{1,12}(?:[-/][${VN_UPPER}0-9]{1,12}){0,2}|(?:${DOC_CODE_KNOWN_SUFFIXES})))(?=$|[\\s,.;:)!?"'\\]»”’–—])`;

function createDocCodeRe() {
  return new RegExp(DOC_CODE_PATTERN, 'g');
}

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

const CLAUSE_HONORIFIC_PATTERN = '(?:^|[\\s,(–—-])(?:PGS\\.?\\s*TS\\.?|GS\\.?\\s*TS\\.?|TS\\.|ThS\\.|CN\\.|KS\\.|Đ\\/c|Đồng\\s+chí|Ông|Bà)\\s+';

function createClauseHonorificRe() {
  return new RegExp(CLAUSE_HONORIFIC_PATTERN, 'gi');
}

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
  const prevHonorificRe = createClauseHonorificRe();
  let hm;
  while ((hm = prevHonorificRe.exec(seg)) !== null) {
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
  const nextHonorificRe = createClauseHonorificRe();
  const nextHon = nextHonorificRe.exec(rawAfter);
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

module.exports = {
  ROLE_PATTERNS,
  SPECIALIZED_BOARD_KEYWORDS,
  DEGREE_PREFIX_RE,
  HONORIFIC_PERSON_SOURCE,
  createHonorificPersonRe,
  createDocCodeRe,
  NON_PERSON_TITLE_PHRASES,
  extractCorePersonName,
  extractDegreePrefix,
  escapeRegExp,
  normalizeRoleKey,
  isLikelyPersonName,
  hasExactNumberInSource,
  extractDatesFromText,
  dateMatchesSource,
  extractStrictLeaderClause
};
