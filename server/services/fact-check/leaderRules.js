/**
 * Deterministic personnel verification rules:
 *   1. Leader names, degrees, Union roles & QD 08 specialized board duties (dbo.MEMBERS)
 *   2. 16 CDBP / To Cong Doan leadership & unknown person detection (dbo.UNION_BRANCHES)
 */
'use strict';

const { normalizeVietnamese } = require('../knowledgeBase.service');
const {
  ROLE_PATTERNS,
  SPECIALIZED_BOARD_KEYWORDS,
  createHonorificPersonRe,
  extractCorePersonName,
  extractDegreePrefix,
  escapeRegExp,
  normalizeRoleKey,
  isLikelyPersonName,
  extractStrictLeaderClause
} = require('./textMatchers');

function buildKnownDirectoryNames(snap) {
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
  return knownDirectoryNamesNorm;
}

function runLeaderAndUnitRules({ snap, fullPlain, knownDirectoryNamesNorm, hasSourceDossier, sourceNorm, pushFinding }) {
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
        const roleRe = new RegExp(rp.regex.source, rp.regex.flags.replace('g', ''));
        const rm = roleRe.exec(windowText);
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
            const boardRe = new RegExp(sb.regex.source, sb.regex.flags.replace('g', ''));
            const bm = boardRe.exec(windowText);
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
      const unitPersonRe = createHonorificPersonRe();
      let pm;
      while ((pm = unitPersonRe.exec(unitWindow)) !== null) {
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
  const unknownPersonRe = createHonorificPersonRe();
  let personMatch;
  while ((personMatch = unknownPersonRe.exec(fullPlain)) !== null) {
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
}

module.exports = {
  buildKnownDirectoryNames,
  runLeaderAndUnitRules
};
