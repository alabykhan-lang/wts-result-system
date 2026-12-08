import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../portal_core.html', import.meta.url), 'utf8');

const summaryStart = source.indexOf('function studentSummary(sid,options){');
const summaryEnd = source.indexOf('\nfunction getRanks(){', summaryStart);
assert.ok(summaryStart >= 0 && summaryEnd > summaryStart, 'student summary function not found');
const summaryCode = source.slice(summaryStart, summaryEnd);
const summaryContext = {
  DB_SCORES: { learner: { 0: { ca1: 8, ca2: 7, ca3: '', exam: 40 } } },
  subjects: () => [{ index: 0, name: 'English' }],
  computeTotal: (score) => score ? [score.ca1, score.ca2, score.ca3].reduce((sum, value) => sum + Number(value || 0), 0) + Number(score.exam || 0) : '',
  isPublished: () => false,
  CLS: 'jss1',
  Math
};
vm.createContext(summaryContext);
vm.runInContext(summaryCode, summaryContext);
assert.equal(summaryContext.studentSummary('learner').avg, '', 'ordinary score summaries remain limited to published subjects');
assert.equal(summaryContext.studentSummary('learner', { includeUnpublished: true }).avg, 55, 'analytics can summarize saved unpublished marks');

const analyticsStart = source.indexOf('var ALL_CLASS_ANALYTICS_CACHE={};');
const analyticsEnd = source.indexOf('\nfunction renderAnalytics(){', analyticsStart);
assert.ok(analyticsStart >= 0 && analyticsEnd > analyticsStart, 'all-class analytics functions not found');
const analyticsCode = source.slice(analyticsStart, analyticsEnd);
const classData = {
  jss1: {
    students: [{ id: 'a' }, { id: 'b' }],
    scores: [
      { student_id: 'a', subject_index: 0, ca1: 8, ca2: 7, ca3: null, exam: 40 },
      { student_id: 'b', subject_index: 0, ca1: 2, ca2: 3, ca3: null, exam: 20 }
    ]
  },
  jss2: { students: [], scores: [] }
};
const calls = [];
const elements = { 'an-all-class-tbody': { innerHTML: '' }, 'an-all-class-status': { textContent: '' } };
const analyticsContext = {
  ALL_CLASSES: ['jss1', 'jss2'],
  DEPTS: { jss1: { label: 'JSS 1' }, jss2: { label: 'JSS 2' } },
  DB_SCORES: {},
  Math,
  TERM: '1st Term',
  CLS: 'jss1',
  CONTEXT_READ_ONLY: false,
  getActiveSession: () => '2026/2027',
  activePageId: () => 'scores',
  dbClassKey: (key) => key,
  classSubjectList: () => [{ index: 0, name: 'English' }],
  scoreCellValue: (value) => value == null ? '' : value,
  computeTotal: (score) => score ? [score.ca1, score.ca2, score.ca3].reduce((sum, value) => sum + Number(value || 0), 0) + Number(score.exam || 0) : '',
  escapeHtml: (value) => String(value),
  document: { getElementById: (id) => elements[id] || null },
  dbGet: (path) => {
    const classKey = /class_key=eq\.([^&]+)/.exec(path)?.[1];
    const resource = path.split('?')[0];
    calls.push(`${classKey}:${resource}`);
    if (resource === 'students') return Promise.resolve(classData[classKey].students);
    if (resource === 'scores') return Promise.resolve(classData[classKey].scores);
    return Promise.reject(new Error('unexpected read'));
  }
};
vm.createContext(analyticsContext);
vm.runInContext(analyticsCode, analyticsContext);
analyticsContext.loadAllClassAnalytics();
await analyticsContext.ALL_CLASS_ANALYTICS_PROMISES['jss1|2026/2027|1st Term|current'];
const rendered = elements['an-all-class-tbody'].innerHTML;
assert.match(rendered, /JSS 1/);
assert.match(rendered, /2\/2/);
assert.match(rendered, /<td>40<\/td>/);
assert.doesNotMatch(rendered, /JSS 2/);
assert.deepEqual(calls, ['jss1:students', 'jss1:scores'], 'only reads the selected class');
assert.match(elements['an-all-class-status'].textContent, /JSS 1 · 2026\/2027 · 1st Term/);
analyticsContext.invalidateAllClassAnalytics();
assert.equal(analyticsContext.ALL_CLASS_ANALYTICS_CACHE['jss1|2026/2027|1st Term|current'], undefined, 'a saved-score refresh invalidates cached class totals');
classData.jss1.scores[0].exam = 70;
analyticsContext.loadAllClassAnalytics();
await analyticsContext.ALL_CLASS_ANALYTICS_PROMISES['jss1|2026/2027|1st Term|current'];
assert.match(elements['an-all-class-tbody'].innerHTML, /<td>55<\/td>/, 'reloaded class summaries use the updated saved score');
assert.equal(calls.length, 4, 'stale analytics data is fetched again after score updates');
analyticsContext.CLS = 'jss2';
analyticsContext.loadAllClassAnalytics();
await analyticsContext.ALL_CLASS_ANALYTICS_PROMISES['jss2|2026/2027|1st Term|current'];
assert.match(elements['an-all-class-tbody'].innerHTML, /JSS 2/);
assert.doesNotMatch(elements['an-all-class-tbody'].innerHTML, /JSS 1/);
analyticsContext.renderAllClassAnalytics('jss1|2026/2027|1st Term|current');
assert.doesNotMatch(elements['an-all-class-tbody'].innerHTML, /JSS 1/, 'a late response from another class cannot replace the selected class');
assert.match(elements['an-all-class-tbody'].innerHTML, /0\/0/);

const headerRule = source.match(/\.sheet-header,\.sheet-row\{--score-sheet-columns:([^;]+);/);
assert.ok(headerRule, 'shared score column sizing missing');
assert.match(source, /\.sheet-header,\.sheet-row\{--score-sheet-columns:/, 'header and score rows must share identical tracks');
assert.match(source, /\.score-sheet-table\{overflow-x:auto/, 'narrow phones must scroll the fixed-width score sheet');
assert.match(source, /\.sc-inp\{width:100%;min-width:0;max-width:100%/, 'score boxes must fit their aligned cells');
assert.match(source, /\.analytics-table-scroll\{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch\}/, 'analytics tables must support touch scrolling');
assert.match(source, /#an-student-table\{min-width:900px\}/, 'the ranking table must stay readable instead of shrinking to the phone width');
assert.match(source, /<div class="analytics-table-scroll">\s*<table class="data-table" id="an-student-table">/, 'the ranking table must sit inside its horizontal scroll area');

console.log('Analytics coverage and score-column layout checks passed');
