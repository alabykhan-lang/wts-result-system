'use strict';

const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const {
  authStatus,
  requestOriginAllowed,
  sendJson,
  sessionFromRequest,
  setSecurityHeaders,
  supabaseRpc,
} = require('./_lib');

const NAVY = '#1a2a4a';
const MINT = '#edf8f4';
const TEAL = '#7dd4b0';
const BORDER = '#b8edd8';
const WHITE = '#ffffff';
const DARK = '#111827';
const AFFECTIVE = ['Punctuality', 'Respect', 'Attentiveness', 'Reliability', 'Neatness', 'Spirit of Teamwork'];
const PSYCHOMOTOR = ['Handwriting', 'Reading', 'Verbal Fluency/Diction', 'Musical Skills', 'Creative Arts', 'Physical Education'];
const DEFAULT_REMARKS = [
  { min: 0, max: 39, text: 'Needs serious improvement. Must work harder next term.' },
  { min: 40, max: 49, text: 'Fair performance, but can do better with more effort.' },
  { min: 50, max: 59, text: 'Satisfactory performance. Can improve with more dedication.' },
  { min: 60, max: 69, text: 'Good performance. Keep working hard for greater success.' },
  { min: 70, max: 79, text: 'Very good performance. Keep it up!' },
  { min: 80, max: 100, text: 'Excellent performance. Keep up the outstanding work!' },
];
const DEFAULT_GRADES = [
  { min: 75, max: 100, g: 'A1', r: 'Excellent', c: '#065f46' },
  { min: 70, max: 74, g: 'B2', r: 'Very Good', c: '#065f46' },
  { min: 65, max: 69, g: 'B3', r: 'Good', c: '#065f46' },
  { min: 60, max: 64, g: 'C4', r: 'Credit', c: '#065f46' },
  { min: 55, max: 59, g: 'C5', r: 'Credit', c: '#92400e' },
  { min: 50, max: 54, g: 'C6', r: 'Credit', c: '#92400e' },
  { min: 45, max: 49, g: 'D7', r: 'Pass', c: '#92400e' },
  { min: 40, max: 44, g: 'E8', r: 'Pass', c: '#92400e' },
  { min: 0, max: 39, g: 'F9', r: 'Fail', c: '#991b1b' },
];
const CLASS_LABELS = {
  creche: 'Creche', kg1: 'KG 1', kg2: 'KG 2', nursery1: 'Nursery 1', nursery2: 'Nursery 2',
  primary1: 'Primary 1', primary2: 'Primary 2', primary3: 'Primary 3', primary4: 'Primary 4', primary5: 'Primary 5',
  jss1: 'JSS 1', jss2: 'JSS 2', jss3: 'JSS 3',
  'ss1-general': 'SS1 - General', 'ss1-science': 'SS1 - Science', 'ss1-arts': 'SS1 - Arts', 'ss1-commercial': 'SS1 - Commercial',
  'ss2-science': 'SS2 - Science', 'ss2-arts': 'SS2 - Arts', 'ss2-business': 'SS2 - Business',
  'ss3-science': 'SS3 - Science', 'ss3-arts': 'SS3 - Arts', 'ss3-business': 'SS3 - Business',
};
const DEFAULT_SUBJECTS = {
  creche: ['English Language', 'Mathematics', 'Social Habits', 'Health Habits', 'Poem', 'Physical and Health Education'],
  kg1: ['English Language', 'Mathematics', 'Social Habits', 'Health Habits', 'Poem', 'Handwriting'],
  kg2: ['English Language', 'Mathematics', 'Handwriting', 'Social Habits', 'Health Habits', 'P.H.E'],
  nursery1: ['English Language', 'Mathematics', 'Handwriting', 'Social Habits', 'Elementary Science', 'Health Habits', 'Yoruba'],
  nursery2: ['English Language', 'Mathematics', 'Handwriting', 'Verbal Reasoning', 'Quantitative Reasoning', 'Elementary Science', 'Civic Education', 'Social Studies'],
  primary1: ['English Language', 'Mathematics', 'Handwriting', 'Quantitative Reasoning', 'Verbal Reasoning', 'Basic Science', 'Social Studies', 'Yoruba', 'Civic Education', 'I.R.S'],
  primary2: ['English Language', 'Mathematics', 'Handwriting', 'Basic Science', 'Social Studies', 'Cultural & Creative Arts', 'Yoruba', 'History', 'Physical and Health Education', 'Islamic Studies'],
  primary3: ['English Language', 'Mathematics', 'Handwriting', 'Basic Science', 'Cultural & Creative Arts', 'Islamic Studies', 'Social and Citizenship', 'Physical and Health Education', 'Yoruba', 'Nigerian History'],
  primary4: ['English Language', 'Mathematics', 'Basic Science', 'Cultural & Creative Arts', 'Physical and Health Education', 'Islamic Studies', 'Yoruba', 'Digital Literacy', 'History', 'Prevocational Studies', 'Social and Citizenship'],
  primary5: ['English Language', 'Mathematics', 'Basic Science', 'Cultural & Creative Arts', 'Provocational Studies', 'Nigerian History', 'Social and Citizenship', 'Digital Literacy', 'Islamic Studies', 'Yoruba', 'Physical Health and Education'],
  jss1: ['English Language', 'Mathematics', 'Cultural & Creative Arts', 'Yoruba', 'Physical & Health Education', 'Business Studies', 'Citizenship and Social Values', 'Intermediate Science', 'Islamic Studies', 'Livestock Farming', 'Digital Literacy', 'History'],
  jss2: ['English Language', 'Mathematics', 'Cultural & Creative Arts', 'Yoruba', 'Physical & Health Education', 'Business Studies', 'Intermediate Science', 'Citizenship', 'Livestock Farming', 'Digital Literacy', 'Islamic Studies', 'History'],
  jss3: ['English Language', 'Mathematics', 'Cultural & Creative Arts', 'Yoruba', 'Physical & Health Education', 'Business Studies', 'Social and Citizenship', 'Livestock Farming', 'Digital Literacy', 'History', 'Intermediate Science', 'Islamic Studies'],
  'ss1-general': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Biology', 'Physics', 'Chemistry', 'Government', 'I.R.S', 'Financial Accounting', 'Commerce', 'Geography', 'Agricultural Science', 'Livestock Farming', 'Yoruba'],
  'ss1-science': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Biology', 'Physics', 'Chemistry', 'Agricultural Science', 'Livestock Farming', 'Geography'],
  'ss1-arts': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Government', 'I.R.S', 'Yoruba', 'Livestock Farming'],
  'ss1-commercial': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Financial Accounting', 'Commerce', 'Government', 'Livestock Farming'],
  'ss2-science': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Biology', 'Physics', 'Chemistry', 'Agricultural Science', 'Livestock Farming', 'Geography'],
  'ss2-arts': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Literature', 'Government', 'I.R.S', 'Yoruba', 'Livestock Farming'],
  'ss2-business': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Financial Accounting', 'Commerce', 'Government', 'Livestock', 'Marketing'],
  'ss3-science': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Biology', 'Physics', 'Chemistry', 'Agricultural Science', 'Livestock Farming', 'Geography'],
  'ss3-arts': ['English Language', 'Mathematics', 'Economics', 'Citizenship & Heritage Studies', 'Literature', 'Government', 'I.R.S', 'Yoruba', 'Digital Technology', 'Livestock Farming'],
  'ss3-business': ['English Language', 'Mathematics', 'Digital Technology', 'Economics', 'Citizenship & Heritage Studies', 'Financial Accounting', 'Commerce', 'Government', 'Livestock', 'Marketing'],
};

function hasValue(value) { return value !== '' && value !== null && value !== undefined; }
function asText(value, fallback = '') { return hasValue(value) ? String(value) : fallback; }
function round1(value) { return Math.round(Number(value) * 10) / 10; }
function scoreTotal(row) {
  if (!row) return '';
  const ca = [row.ca1, row.ca2, row.ca3];
  const hasCa = ca.some(hasValue);
  const hasExam = hasValue(row.exam);
  if (!hasCa && !hasExam) return '';
  return (hasCa ? Math.min(30, ca.reduce((sum, value) => sum + (Number(value) || 0), 0)) : 0) + (hasExam ? Number(row.exam) || 0 : 0);
}
function scoreMap(rows) {
  const out = {};
  (rows || []).forEach((row) => {
    if (!out[row.student_id]) out[row.student_id] = {};
    out[row.student_id][row.subject_index] = row;
  });
  return out;
}
function summaries(students, scores, subjects) {
  const out = {};
  const percentages = [];
  (students || []).forEach((student) => {
    const rows = scores[student.id] || {};
    const totals = {};
    let grand = 0;
    const maximum = subjects.length * 100;
    let count = 0;
    let passed = 0;
    subjects.forEach((subject) => {
      const row = rows[subject.index];
      const total = scoreTotal(row);
      totals[subject.index] = total;
      if (total === '') return;
      grand += total;
      count += 1;
      if (total >= 40) passed += 1;
    });
    const avg = count && maximum ? round1(grand / maximum * 100) : '';
    out[student.id] = { totals, grand: count ? grand : '', count, passed, avg };
    if (avg !== '') percentages.push(avg);
  });
  return {
    byStudent: out,
    average: percentages.length ? round1(percentages.reduce((a, b) => a + b, 0) / percentages.length) : '--',
    lowest: percentages.length ? Math.min(...percentages) : '--',
    highest: percentages.length ? Math.max(...percentages) : '--',
  };
}
function gradeOf(value, grades) {
  if (!hasValue(value)) return { g: '', r: '', c: '#999' };
  const floored = Math.floor(Number(value));
  if (!Number.isFinite(floored)) return { g: '', r: '', c: '#999' };
  const clamped = Math.max(0, Math.min(100, floored));
  const hit = grades.find((rule) => clamped >= Number(rule.min) && clamped <= Number(rule.max));
  return hit || { g: 'F9', r: 'Fail', c: '#991b1b' };
}
function autoRemark(avg, remarks) {
  if (!hasValue(avg)) return '--';
  const floored = Math.floor(Number(avg));
  if (!Number.isFinite(floored)) return '--';
  const clamped = Math.max(0, Math.min(100, floored));
  const list = Array.isArray(remarks) && remarks.length ? remarks : DEFAULT_REMARKS;
  const matches = (rule) => clamped >= Number(rule.min) && clamped <= Number(rule.max) && String(rule.text || '').trim();
  const hit = list.find(matches) || DEFAULT_REMARKS.find(matches);
  return hit ? String(hit.text).trim() : DEFAULT_REMARKS[0].text;
}
function formatResumptionDate(value) {
  const raw = asText(value).trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    }
  }
  return raw;
}
function dataUriBuffer(value) {
  const clean = String(value || '').replace(/\s+/g, '');
  const match = /^data:image\/(?:png|jpe?g);base64,([a-z0-9+/=]+)$/i.exec(clean);
  return match ? Buffer.from(match[1], 'base64') : null;
}
function safeDrawImage(doc, image, x, y, options) {
  if (!image) return;
  try {
    doc.image(image, x, y, options);
  } catch (_) {}
}
function localLogo() {
  try {
    const file = path.join(__dirname, '..', 'school-crest.png');
    return fs.existsSync(file) ? file : null;
  } catch (_) { return null; }
}
function termLabel(term) {
  return String(term || 'Term').replace(/^1st Term$/i, 'first term').replace(/^2nd Term$/i, 'second term').replace(/^3rd Term$/i, 'third term').toLowerCase();
}
function documentTitle(classKey, term) { return `${CLASS_LABELS[classKey] || classKey} ${termLabel(term)} report card`; }
function fileName(classKey, term) {
  return `${documentTitle(classKey, term).replace(/[^a-z0-9]+/gi, ' ').trim()}.pdf`;
}
function contentDisposition(name) {
  const fallback = name.replace(/[^A-Za-z0-9._ -]/g, '_');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

async function rpcRead(session, resource, payload, historical) {
  const result = historical
    ? await supabaseRpc('school_result_history_read', {
      p_session_id: session.sessionId,
      p_session_secret: session.sessionSecret,
      p_action: resource,
      p_payload: payload,
    })
    : await supabaseRpc('school_result_read_api', {
      p_session_id: session.sessionId,
      p_session_secret: session.sessionSecret,
      p_resource: resource,
      p_payload: payload,
    });
  if (!result?.ok) throw result || { ok: false, code: 'RESULT_READ_FAILED' };
  return Array.isArray(result.rows) ? result.rows : [];
}
async function readSettings(session) {
  const result = await supabaseRpc('school_result_settings_read', {
    p_session_id: session.sessionId,
    p_session_secret: session.sessionSecret,
  });
  if (!result?.ok) throw result || { ok: false, code: 'RESULT_SETTINGS_READ_FAILED' };
  return result.settings || {};
}
function subjectsFor(classKey, catalogRows, scoreRows) {
  if (catalogRows && catalogRows.length) {
    return catalogRows.filter((row) => row.active !== false
      && !(classKey === 'primary2' && [5, 7].includes(Number(row.subject_index))))
      .map((row) => ({ index: Number(row.subject_index), name: String(row.subject_name) }))
      .sort((a, b) => a.index - b.index);
  }
  const names = {};
  (scoreRows || []).forEach((row) => {
    if (row && row.subject_index !== undefined && row.subject_name && !names[Number(row.subject_index)]) {
      names[Number(row.subject_index)] = String(row.subject_name);
    }
  });
  (DEFAULT_SUBJECTS[classKey] || []).forEach((name, index) => { if (!names[index]) names[index] = name; });
  if (classKey === 'primary2') {
    names[11] = 'Quantitative Reasoning';
    names[12] = 'Verbal Reasoning';
  }
  const indexes = new Set(Object.keys(names).map(Number).filter((index) => !(classKey === 'primary2' && [5, 7].includes(index))));
  return [...indexes].sort((a, b) => a - b).map((index) => ({ index, name: names[index] || `Subject ${index + 1}` }));
}

function drawCell(doc, x, y, width, height, label, value, options = {}) {
  doc.save().rect(x, y, width, height).fillAndStroke(options.background || WHITE, options.border || BORDER).restore();
  if (options.centeredLabel) {
    const labelSize = options.labelSize || 7.5;
    doc.font(options.labelFont || 'Helvetica-Bold').fontSize(labelSize).fillColor(options.labelColor || WHITE).text(asText(label), x + 4, y + (height - labelSize) / 2 - 1, { width: width - 8, align: 'center', lineBreak: false });
    return;
  }
  const labelSize = options.labelSize || (height >= 30 ? 6.5 : 6);
  const valueSize = options.valueSize || (height >= 30 ? 8.5 : 8);
  const labelY = y + Math.max(2, Math.round((height - labelSize - valueSize) * 0.28));
  const valueY = Math.max(y + height / 2, labelY + labelSize + 2);
  // A PDFKit height shorter than a font line silently omits the text.
  doc.font(options.labelFont || 'Helvetica').fontSize(labelSize).fillColor(options.labelColor || '#475569').text(asText(label), x + 4, labelY, { width: width - 8, lineBreak: false });
  doc.font(options.valueFont || 'Helvetica-Bold').fontSize(valueSize).fillColor(options.valueColor || NAVY).text(asText(value), x + 4, valueY, { width: width - 8, lineBreak: false, align: options.align || 'left' });
}
function drawTraitTable(doc, x, y, width, title, traits, values, height) {
  const heading = 18;
  const rowHeight = (height - heading) / traits.length;
  const fontSize = rowHeight >= 20 ? 7.2 : rowHeight >= 16 ? 6.7 : 6.2;
  const ratingSize = rowHeight >= 20 ? 7.8 : 7;
  doc.save().rect(x, y, width, heading).fillAndStroke(NAVY, BORDER).restore();
  doc.font('Helvetica-Bold').fontSize(7).fillColor(WHITE).text(title, x + 5, y + 5.5, { width: width - 40, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(7).fillColor(WHITE).text('RTG', x + width - 32, y + 5.5, { width: 28, align: 'center', lineBreak: false });
  traits.forEach((trait, index) => {
    const rowY = y + heading + index * rowHeight;
    const bg = index % 2 ? MINT : WHITE;
    doc.save().rect(x, rowY, width, rowHeight).fillAndStroke(bg, BORDER).restore();
    doc.font('Helvetica').fontSize(fontSize).fillColor(DARK).text(trait, x + 5, rowY + (rowHeight - fontSize) / 2 - 0.5, { width: width - 40, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(ratingSize).fillColor(NAVY).text(asText(values[trait]), x + width - 32, rowY + (rowHeight - ratingSize) / 2 - 0.5, { width: 28, align: 'center', lineBreak: false });
  });
}
function computeVerticalLayout(remainingH, subjectCount, flags) {
  const hasSubjects = flags.hasSubjects;
  const hasTraits = flags.hasTraits;
  const hasFees = flags.hasFees;
  const hasNextTerm = flags.hasNextTerm;
  const hasAttendance = flags.hasAttendance;
  const hasSignature = flags.hasSignature;

  const blockCount = [hasSubjects, hasTraits, hasFees, hasNextTerm, hasAttendance, true, hasSignature].filter(Boolean).length;
  const gapCount = blockCount; // gap after summary + between each lower section

  const subjHeader = hasSubjects ? 36 : 0; // 18 banner + 18 col header
  const minRowH = hasSubjects ? (subjectCount > 20 ? 10.5 : 12) : 0;
  const maxRowH = hasSubjects ? 28 : 0;

  const mins = {
    subjects: hasSubjects ? subjHeader + subjectCount * minRowH : 0,
    traits: hasTraits ? 16 + 88 : 0,
    fees: hasFees ? 32 : 0,
    nextTerm: hasNextTerm ? 24 : 0,
    attendance: hasAttendance ? 22 : 0,
    remark: 28,
    signature: hasSignature ? 42 : 0,
    gaps: gapCount * 6,
  };
  const maxs = {
    subjects: hasSubjects ? subjHeader + subjectCount * maxRowH : 0,
    traits: hasTraits ? 18 + 148 : 0,
    fees: hasFees ? 42 : 0,
    nextTerm: hasNextTerm ? 32 : 0,
    attendance: hasAttendance ? 30 : 0,
    remark: 40,
    signature: hasSignature ? 54 : 0,
    gaps: gapCount * 18,
  };

  const minTotal = Object.values(mins).reduce((a, b) => a + b, 0);
  const maxTotal = Object.values(maxs).reduce((a, b) => a + b, 0);
  const out = { ...mins, rowH: minRowH, gap: 6 };

  if (remainingH <= minTotal) {
    out.gap = 4;
    const minWithSmallGap = minTotal - mins.gaps + gapCount * out.gap;
    if (hasSubjects && subjectCount > 0) {
      const otherMin = minWithSmallGap - mins.subjects;
      const availForSubj = Math.max(subjHeader + subjectCount * 9, remainingH - otherMin);
      out.rowH = (availForSubj - subjHeader) / subjectCount;
      out.subjects = availForSubj;
    }
    return out;
  }

  if (remainingH >= maxTotal) {
    Object.assign(out, maxs);
    out.rowH = maxRowH;
    out.gap = 18 + (remainingH - maxTotal) / gapCount;
    return out;
  }

  const t = (remainingH - minTotal) / (maxTotal - minTotal);
  for (const key of Object.keys(mins)) {
    out[key] = mins[key] + (maxs[key] - mins[key]) * t;
  }
  out.gap = out.gaps / gapCount;
  if (hasSubjects && subjectCount > 0) {
    out.rowH = (out.subjects - subjHeader) / subjectCount;
  }
  return out;
}
function drawReportCard(doc, data, images) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const margin = 20;
  const width = pageWidth - margin * 2;
  const frameHeight = pageHeight - margin * 2;
  const sections = data.sections;
  const school = data.school;
  const student = data.student;
  const summary = data.summaries.byStudent[student.id] || { totals: {}, grand: '', count: 0, passed: 0, avg: '' };
  const signature = data.signature || {};
  let y = margin;
  doc.rect(margin, y, width, 7).fill(NAVY);
  y += 7;

  if (sections.showHeader !== false) {
    const hasLogo = Boolean(images.logo);
    const hasPhoto = sections.showPhoto !== false && Boolean(images.photo);
    const h = hasLogo ? 96 : 56;
    doc.rect(margin, y, width, h).fill(NAVY);
    if (hasLogo) {
      safeDrawImage(doc, images.logo, margin + (width - 44) / 2, y + 4, { fit: [44, 44], align: 'center', valign: 'center' });
    }
    const textPad = hasPhoto ? 64 : 12;
    const textX = margin + textPad;
    const textW = width - textPad * 2;
    const nameY = y + (hasLogo ? 52 : 10);
    doc.font('Helvetica-Bold').fontSize(13.5).fillColor(TEAL).text(asText(school.name, 'WAY TO SUCCESS STANDARD SCHOOLS').toUpperCase(), textX, nameY, { width: textW, align: 'center', lineBreak: false });
    doc.font('Helvetica').fontSize(6.8).fillColor('#dbe7f5').text(asText(school.addr), textX, nameY + 17, { width: textW, align: 'center', lineBreak: false });
    doc.font('Helvetica').fontSize(6.8).fillColor('#dbe7f5').text(`Phone: ${asText(school.phone)} | Email: ${asText(school.email)}`, textX, nameY + 28, { width: textW, align: 'center', lineBreak: false });
    if (hasPhoto) safeDrawImage(doc, images.photo, margin + width - 56, y + (h - 54) / 2, { fit: [46, 54], align: 'center', valign: 'center' });
    y += h;
  }

  if (sections.showBio !== false) {
    const h = 45;
    doc.rect(margin, y, 88, h).fillAndStroke(MINT, BORDER);
    doc.font('Helvetica-Bold').fontSize(6).fillColor(DARK).text('REG. NO:', margin + 7, y + 6);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(NAVY).text(asText(student.admno, '--'), margin + 7, y + 15, { width: 74, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(6).fillColor(DARK).text('SESSION:', margin + 7, y + 29);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(NAVY).text(data.session, margin + 7, y + 37, { width: 74, lineBreak: false });
    doc.rect(margin + 88, y, width - 88, h).fillAndStroke(MINT, BORDER);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(NAVY).text(`NAME OF ${String(data.personWord || 'Pupil').toUpperCase()}: ${asText(student.name, '--').toUpperCase()}`, margin + 98, y + 7, { width: width - 108, lineBreak: false });
    doc.font('Helvetica').fontSize(7).fillColor(DARK).text(`GENDER: ${asText(student.gender, '--')}    CLASS: ${data.classLabel}    AGE: ${asText(student.age, '--')}`, margin + 98, y + 25, { width: width - 205, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(7).fillColor(NAVY).text(`TERM: ${data.term}`, margin + width - 100, y + 25, { width: 88, align: 'right', lineBreak: false });
    y += h;
  }

  if (sections.showSummary !== false) {
    const h = 42;
    const row1 = [
      ['No. of ' + (data.personWord === 'Student' ? 'students' : 'pupils'), data.classStudents.length],
      [`${data.personWord} percentage`, hasValue(summary.avg) ? `${summary.avg.toFixed(1)}%` : '--'],
      ['Class average', data.summaries.average === '--' ? '--' : `${Number(data.summaries.average).toFixed(1)}%`],
      ['Overall total', hasValue(summary.grand) ? summary.grand : '--'],
    ];
    const row2 = [
      ['Class lowest', data.summaries.lowest === '--' ? '--' : `${Number(data.summaries.lowest).toFixed(1)}%`],
      ['Class highest', data.summaries.highest === '--' ? '--' : `${Number(data.summaries.highest).toFixed(1)}%`],
      ['Overall performance', hasValue(summary.avg) ? gradeOf(summary.avg, data.grades).r : '--'],
    ];
    row1.forEach((item, index) => drawCell(doc, margin + index * (width / 4), y, width / 4, 21, item[0], item[1]));
    row2.forEach((item, index) => drawCell(doc, margin + index * (width / 3), y + 21, width / 3, 21, item[0], item[1], { valueColor: item[0] === 'Overall performance' ? gradeOf(summary.avg, data.grades).c : NAVY }));
    y += h;
  }

  const remainingH = Math.max(120, margin + frameHeight - y);
  const layout = computeVerticalLayout(remainingH, data.subjects.length, {
    hasSubjects: sections.showSubjects !== false && data.subjects.length > 0,
    hasTraits: sections.showAffective !== false || sections.showPsycho !== false,
    hasFees: sections.showFees !== false,
    hasNextTerm: sections.showNextTerm !== false && Boolean(data.resume),
    hasAttendance: sections.showAttendance !== false,
    hasSignature: sections.showSignature !== false,
  });

  if (sections.showSubjects !== false && data.subjects.length) {
    y += layout.gap;
    const rowH = layout.rowH;
    const cellFontSize = rowH >= 20 ? 7.4 : rowH >= 16 ? 6.8 : 5.9;
    doc.rect(margin, y, width, 18).fill(TEAL);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(WHITE).text('ACADEMIC SUBJECT RESULTS', margin, y + 5, { width, align: 'center', lineBreak: false });
    y += 18;
    const columns = [
      ['SUBJECT', 0.30], ['C.A. (30%)', 0.09], ['EXAM (70%)', 0.10], ['TOTAL', 0.08], ['GRADE', 0.07], ['CLASS AVG', 0.09], ['HIGHEST', 0.08], ['REMARK', 0.09],
    ];
    let x = margin;
    columns.forEach((column) => { const w = width * column[1]; doc.rect(x, y, w, 18).fillAndStroke(NAVY, BORDER); doc.font('Helvetica-Bold').fontSize(5.7).fillColor(WHITE).text(column[0], x + 2, y + 6, { width: w - 4, align: 'center', lineBreak: false }); x += w; });
    y += 18;
    data.subjects.forEach((subject, index) => {
      const row = (data.scores[student.id] || {})[subject.index] || {};
      const total = summary.totals[subject.index];
      const stat = data.subjectStats[subject.index] || { average: '--', highest: '--' };
      const grade = gradeOf(total, data.grades);
      const ca = [row.ca1, row.ca2, row.ca3].some(hasValue) ? Math.min(30, (Number(row.ca1) || 0) + (Number(row.ca2) || 0) + (Number(row.ca3) || 0)) : '';
      const values = [subject.name, hasValue(ca) ? ca : '', hasValue(row.exam) ? row.exam : '', hasValue(total) ? total : '', hasValue(total) ? grade.g : '', stat.average, stat.highest, hasValue(total) ? grade.r : ''];
      x = margin;
      columns.forEach((column, columnIndex) => {
        const w = width * column[1];
        doc.rect(x, y, w, rowH).fillAndStroke(index % 2 ? MINT : WHITE, BORDER);
        doc.font(columnIndex === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(cellFontSize).fillColor(columnIndex === 4 || columnIndex === 7 ? grade.c : columnIndex === 0 ? NAVY : DARK).text(asText(values[columnIndex]), x + 3, y + (rowH - cellFontSize) / 2 - 0.5, { width: w - 6, align: columnIndex ? 'center' : 'left', lineBreak: false });
        x += w;
      });
      y += rowH;
    });
  }

  if (sections.showAffective !== false || sections.showPsycho !== false) {
    y += layout.gap;
    const bannerH = layout.traits >= 130 ? 18 : 16;
    const tableH = layout.traits - bannerH;
    doc.rect(margin, y, width, bannerH).fill(TEAL);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(WHITE).text('PERSONAL DEVELOPMENT ASSESSMENT', margin, y + (bannerH - 8) / 2, { width, align: 'center', lineBreak: false });
    y += bannerH;
    const tableWidth = sections.showAffective !== false && sections.showPsycho !== false ? (width - 8) / 2 : width;
    const traits = data.traits[student.id] || { affective: {}, psychomotor: {} };
    if (sections.showAffective !== false) drawTraitTable(doc, margin, y, tableWidth, 'AFFECTIVE TRAITS', AFFECTIVE, traits.affective, tableH);
    if (sections.showPsycho !== false) drawTraitTable(doc, margin + (sections.showAffective !== false ? tableWidth + 8 : 0), y, tableWidth, 'PSYCHOMOTOR SKILLS', PSYCHOMOTOR, traits.psychomotor, tableH);
    y += tableH;
  }

  if (sections.showFees !== false) {
    y += layout.gap;
    const feeH = layout.fees;
    const fee = data.fees[student.id] || {};
    const balance = Number(fee.total || 0) + Number(fee.debt || 0) - Number(fee.paid || 0);
    const feeLabels = [['SCHOOL FEES STATUS', ''], ['Amount Paid', fee.paid ? `N${Number(fee.paid).toLocaleString()}` : '--'], ['Previous Debt', fee.debt ? `N${Number(fee.debt).toLocaleString()}` : '--'], ['Outstanding Balance', fee.total ? `N${balance.toLocaleString()}` : '--']];
    feeLabels.forEach((item, index) => drawCell(doc, margin + index * (width / 4), y, width / 4, feeH, item[0], item[1], { centeredLabel: index === 0, background: index === 0 ? NAVY : MINT, labelColor: index === 0 ? WHITE : '#475569', valueColor: index === 0 ? WHITE : (index === 3 && balance > 0 ? '#c0392b' : NAVY), align: 'center' }));
    y += feeH;
  }
  if (sections.showNextTerm !== false && data.resume) {
    y += layout.gap;
    const nextH = layout.nextTerm;
    doc.save().rect(margin, y, width, nextH).fillAndStroke(MINT, BORDER).restore();
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f766e').text(`NEXT TERM BEGINS: ${asText(data.resume)}`, margin + 8, y + (nextH - 8.5) / 2 - 0.5, { width: width - 16, align: 'center', lineBreak: false });
    y += nextH;
  }
  if (sections.showAttendance !== false) {
    y += layout.gap;
    const attH = layout.attendance;
    const rem = data.remarks[student.id] || {};
    const absent = Number(rem.days_opened || 0) ? Number(rem.days_opened || 0) - Number(rem.days_present || 0) : '';
    [['Days opened', asText(rem.days_opened, '--')], ['Days present', asText(rem.days_present, '--')], ['Days absent', hasValue(absent) ? absent : '--'], ['Subjects passed', `${summary.passed}/${summary.count}`]].forEach((item, index) => drawCell(doc, margin + index * (width / 4), y, width / 4, attH, item[0], item[1], { align: 'center' }));
    y += attH;
  }

  y += layout.gap;
  const remark = autoRemark(summary.avg, data.remarksConfig);
  const remarkH = layout.remark;
  const remarkTextY = y + Math.max(6, (remarkH - 8) / 2 - 2);
  doc.save().rect(margin, y, width, remarkH).fillAndStroke(WHITE, BORDER).restore();
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(NAVY).text('GENERAL REMARK', margin + 8, remarkTextY, { width: 90, lineBreak: false });
  doc.moveTo(margin + 100, remarkTextY + 11).lineTo(margin + width - 8, remarkTextY + 11).stroke('#aaaaaa');
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0f766e').text(remark, margin + 100, remarkTextY, { width: width - 110, lineBreak: false, ellipsis: true });
  y += remarkH;

  if (sections.showSignature !== false) {
    y += layout.gap;
    const sigH = layout.signature;
    doc.save().rect(margin, y, width, sigH).fillAndStroke(MINT, BORDER).restore();
    const sigTop = y + Math.max(4, (sigH - 38) / 2);
    if (images.signature) safeDrawImage(doc, images.signature, margin + 12, sigTop, { fit: [135, 26], align: 'center', valign: 'center' });
    else doc.moveTo(margin + 12, sigTop + 24).lineTo(margin + 149, sigTop + 24).stroke('#999999');
    if (signature.name && !images.signature) doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(NAVY).text(String(signature.name), margin + 12, sigTop + 6, { width: 137, align: 'center', lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(6.8).fillColor(NAVY).text(asText(signature.title, 'Proprietor').toUpperCase(), margin + 12, sigTop + 28, { width: 137, align: 'center', lineBreak: false });
  }

  doc.save().lineWidth(1.5).rect(margin, margin, width, frameHeight).stroke(NAVY).restore();
}

function makePdf(data) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({ autoFirstPage: false, compress: true, info: { Title: data.title, Author: data.school.name } });
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const logo = data.logo || null;
    data.students.forEach((student) => {
      doc.addPage({ size: 'A4', margin: 0 });
      drawReportCard(doc, { ...data, student }, {
        logo,
        photo: data.sections.showPhoto !== false ? dataUriBuffer(student.photo) : null,
        signature: dataUriBuffer(data.signature.image),
      });
    });
    doc.end();
  });
}

module.exports = async function reportCardPdf(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    return;
  }
  if (!requestOriginAllowed(req)) {
    sendJson(res, 403, { ok: false, code: 'ORIGIN_NOT_ALLOWED' });
    return;
  }
  const session = sessionFromRequest(req);
  if (!session) {
    sendJson(res, 401, { ok: false, code: 'RESULT_SESSION_REQUIRED' });
    return;
  }
  // This gate precedes every output path, including history and whole-class PDFs.
  const identity = await supabaseRpc('school_result_api', {
    p_session_id: session.sessionId,
    p_session_secret: session.sessionSecret,
    p_action: 'identity.context',
    p_payload: {},
  });
  if (identity?.ok !== true) {
    sendJson(res, authStatus(identity?.code), identity || { ok: false, code: 'RESULT_SESSION_REQUIRED' });
    return;
  }
  if (identity.teacher_restricted === true || (identity.teacher_restricted === undefined && ['teacher', 'results_teacher'].includes(identity.access_role))) {
    sendJson(res, 403, { ok: false, code: 'RESULT_TEACHER_REPORT_OUTPUT_DENIED' });
    return;
  }
  const permissions = Array.isArray(identity.permissions) ? identity.permissions : [];
  if (!permissions.includes('report_cards.generate') && !permissions.includes('results.manage')) {
    sendJson(res, 403, { ok: false, code: 'RESULT_REPORT_OUTPUT_PERMISSION_REQUIRED' });
    return;
  }
  const query = req.query || {};
  const classKey = String(query.class_key || '').trim();
  const term = String(query.term || '').trim();
  const academicSession = String(query.academic_session || '').trim();
  const studentId = String(query.student_id || '').trim();
  if (!/^[a-z0-9-]{1,40}$/i.test(classKey) || !/^(1st|2nd|3rd) Term$/.test(term) || !/^\d{4}\/\d{4}$/.test(academicSession)) {
    sendJson(res, 400, { ok: false, code: 'REPORT_CARD_CONTEXT_INVALID' });
    return;
  }
  try {
    const context = { class_key: classKey, term, academic_session: academicSession };
    const settings = await readSettings(session);
    const official = settings.academic_context || {};
    const historical = String(official.academic_session || '') !== academicSession
      || String(official.term || '') !== term
      || String(official.term_status || 'open') !== 'open';
    if (!historical) {
      const authorization = await supabaseRpc('school_result_api', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_action: 'report_cards.generate',
        p_payload: context,
      });
      if (!authorization?.ok) {
        sendJson(res, authStatus(authorization?.code), authorization || { ok: false, code: 'RESULT_PERMISSION_DENIED' });
        return;
      }
    }
    const readPayload = { ...context };
    const [students, scores, traits, fees, remarks] = await Promise.all([
      rpcRead(session, 'students', { ...readPayload, ...(studentId ? { student_id: studentId } : {}) }, historical),
      rpcRead(session, 'scores', { ...readPayload, ...(studentId ? {} : {}) }, historical),
      rpcRead(session, 'traits', readPayload, historical),
      rpcRead(session, 'fees', readPayload, historical),
      rpcRead(session, 'remarks', readPayload, historical),
    ]);
    const classStudents = studentId ? await rpcRead(session, 'students', readPayload, historical) : students;
    const catalog = await rpcRead(session, 'subjects', { class_key: classKey, academic_session: academicSession, term }, false).catch(() => []);
    const subjectList = subjectsFor(classKey, catalog, scores);
    const scoreData = scoreMap(scores);
    const summaryData = summaries(classStudents, scoreData, subjectList);
    const config = settings.app_config && typeof settings.app_config === 'object' ? settings.app_config : {};
    const school = { name: 'WAY TO SUCCESS STANDARD SCHOOLS', addr: 'Ifedapo Community, Oko/Ijado Road, Ejigbo, Osun State, Nigeria', phone: '07036521734', email: 'sambour12@gmail.com', ...(config.school || {}) };
    const sections = { showHeader: true, showPhoto: true, showBio: true, showSummary: true, showSubjects: true, showAffective: true, showPsycho: true, showFees: true, showNextTerm: true, showAttendance: true, showSignature: true, ...(config.sections || {}) };
    const grades = Array.isArray(config.gradeScale) && config.gradeScale.length ? DEFAULT_GRADES.map((base, index) => ({ ...base, ...(config.gradeScale[index] || {}) })) : DEFAULT_GRADES;
    const remarksConfig = Array.isArray(config.remarks) && config.remarks.length ? config.remarks : DEFAULT_REMARKS;
    const recordedSubjects = subjectList.filter((subject) => classStudents.some((student) => scoreTotal((scoreData[student.id] || {})[subject.index]) !== ''));
    const scoreSubjects = recordedSubjects.length ? recordedSubjects : subjectList;
    const subjectStats = {};
    scoreSubjects.forEach((subject) => {
      const totals = classStudents.map((student) => scoreTotal((scoreData[student.id] || {})[subject.index])).filter((total) => total !== '');
      subjectStats[subject.index] = { average: totals.length ? round1(totals.reduce((a, b) => a + b, 0) / totals.length) : '--', highest: totals.length ? Math.max(...totals) : '--' };
    });
    const traitByStudent = {};
    traits.forEach((row) => {
      if (!traitByStudent[row.student_id]) traitByStudent[row.student_id] = { affective: {}, psychomotor: {} };
      traitByStudent[row.student_id][row.trait_type === 'affective' ? 'affective' : 'psychomotor'][row.trait_name] = row.rating;
    });
    const feeData = {}; fees.forEach((row) => { feeData[row.student_id] = row; });
    const remarkData = {}; remarks.forEach((row) => { remarkData[row.student_id] = row; });
    const selected = studentId ? classStudents.filter((student) => String(student.id) === studentId) : classStudents;
    if (!selected.length) {
      sendJson(res, 404, { ok: false, code: 'RESULT_STUDENT_NOT_FOUND' });
      return;
    }
    const data = {
      title: documentTitle(classKey, term), classLabel: CLASS_LABELS[classKey] || classKey, personWord: /^ss|^jss/i.test(classKey) ? 'Student' : 'Pupil',
      session: academicSession, term, school, sections, grades, remarksConfig, signature: config.signature || {}, resume: config.sessionCfg && config.sessionCfg.showResumption !== false ? formatResumptionDate(config.sessionCfg.resumption || '') : '',
      students: classStudents, classStudents, subjects: scoreSubjects, scores: scoreData, summaries: summaryData, subjectStats, traits: traitByStudent, fees: feeData, remarks: remarkData,
      logo: localLogo(),
    };
    const pdf = await makePdf({ ...data, students: selected });
    setSecurityHeaders(res);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition(fileName(classKey, term)));
    res.setHeader('Content-Length', pdf.length);
    res.end(pdf);
  } catch (error) {
    const code = error?.code || 'REPORT_CARD_GENERATION_FAILED';
    sendJson(res, authStatus(code), { ok: false, code });
  }
};
