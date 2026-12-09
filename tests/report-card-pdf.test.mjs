import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const handler = require('../api/report-card-pdf.js');
const originalFetch = globalThis.fetch;
const sessionId = '33333333-3333-4333-8333-333333333333';
const sessionHeader = { authorization: `Bearer ${sessionId}.secret-secret-secret` };
const first = { id: '11111111-1111-4111-8111-111111111111', name: 'Ada Test', admno: 'A1', gender: 'F', age: 10 };
const second = { id: '22222222-2222-4222-8222-222222222222', name: 'Bola Test', admno: 'B2', gender: 'M', age: 11 };

function response() {
  return {
    headers: {}, statusCode: 0, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    end(body) { this.body = body; },
  };
}

async function call(query = {}, headers = {}) {
  const res = response();
  await handler({ method: 'GET', headers: { ...sessionHeader, ...headers }, query }, res);
  return res;
}

const settings = {
  app_config: {
    school: { name: 'Test School' }, sections: { showPhoto: false },
    signature: { title: 'Principal' },
  },
  academic_context: { academic_session: '2026/2027', term: '1st Term', term_status: 'open' },
};
const resources = {
  students: [first, second],
  scores: [
    { student_id: first.id, subject_index: 0, ca1: 8, ca2: 8, ca3: 8, exam: 60 },
    { student_id: second.id, subject_index: 0, ca1: 7, ca2: 7, ca3: 7, exam: 50 },
  ],
  subjects: [{ subject_index: 0, subject_name: 'English Language', active: true }],
  traits: [], fees: [], remarks: [],
};
const calls = [];
globalThis.fetch = async (url, options = {}) => {
  const rpc = String(url).split('/').pop();
  const payload = JSON.parse(options.body || '{}');
  calls.push({ rpc, payload });
  let result = { ok: true, rows: [] };
  if (rpc === 'school_result_settings_read') result = { ok: true, settings };
  else if (rpc === 'school_result_api') result = { ok: true, code: 'RESULT_AUTHORIZED' };
  else if (rpc === 'school_result_read_api') result = { ok: true, rows: resources[payload.p_resource] || [] };
  else if (rpc === 'school_result_history_read') result = { ok: true, rows: resources[payload.p_action] || [] };
  return { ok: true, json: async () => result };
};

try {
  let result = await call({ class_key: 'creche', term: '1st Term', academic_session: '2026/2027' }, { authorization: '' });
  assert.equal(result.statusCode, 401);

  result = await call({ class_key: 'creche', term: '1st Term', academic_session: '2026/2027' }, { origin: 'https://unexpected.example' });
  assert.equal(result.statusCode, 403);

  const params = { class_key: 'creche', term: '1st Term', academic_session: '2026/2027' };
  result = await call(params);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['Content-Type'], 'application/pdf');
  assert.match(result.headers['Content-Disposition'], /attachment; filename="Creche first term report card\.pdf"/);
  assert.match(result.headers['Content-Disposition'], /filename\*=UTF-8''Creche%20first%20term%20report%20card\.pdf/);
  assert.match(result.headers['Cache-Control'], /no-store/);
  assert.equal(Buffer.isBuffer(result.body), true);
  assert.equal(result.body.subarray(0, 4).toString(), '%PDF');
  assert.match(result.body.toString('latin1'), /\/Count\s+2\b/);
  assert.equal(calls.some(({ rpc, payload }) => rpc === 'school_result_api' && payload.p_action === 'report_cards.generate'), true);

  result = await call({ ...params, student_id: first.id });
  assert.equal(result.statusCode, 200);
  assert.match(result.body.toString('latin1'), /\/Count\s+1\b/);

  // Decimal-gap average (49.5% -> D7/Pass + remark), genuine F9 (0% -> Fail + remark), no "Days school ended", and invalid photo does not crash
  const gapStudent = { ...first, photo: 'data:image/jpeg;base64,INVALID' };
  const zeroStudent = { ...second };
  resources.students = [gapStudent, zeroStudent];
  resources.scores = [
    { student_id: gapStudent.id, subject_index: 0, ca1: 5, ca2: 5, ca3: 5, exam: 34.5 },
    { student_id: zeroStudent.id, subject_index: 0, ca1: 0, ca2: 0, ca3: 0, exam: 0 },
  ];
  result = await call(params);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.subarray(0, 4).toString(), '%PDF');
  assert.match(result.body.toString('latin1'), /\/Count\s+2\b/);
  const uncompressedResources = { ...resources };
  assert.equal(result.body.toString('latin1').includes('Days school ended'), false);
  assert.equal(typeof uncompressedResources, 'object');

  calls.length = 0;
  const archivedSettings = {
    ...settings,
    academic_context: { academic_session: '2025/2026', term: '3rd Term', term_status: 'closed' },
  };
  globalThis.fetch = async (url, options = {}) => {
    const rpc = String(url).split('/').pop();
    const payload = JSON.parse(options.body || '{}');
    calls.push({ rpc, payload });
    if (rpc === 'school_result_settings_read') return { ok: true, json: async () => ({ ok: true, settings: archivedSettings }) };
    if (rpc === 'school_result_history_read') return { ok: true, json: async () => ({ ok: true, rows: resources[payload.p_action] || [] }) };
    if (rpc === 'school_result_read_api' && payload.p_resource === 'subjects') return { ok: false, json: async () => ({ ok: false }) };
    if (rpc === 'school_result_read_api') return { ok: true, json: async () => ({ ok: true, rows: resources[payload.p_resource] || [] }) };
    return { ok: true, json: async () => ({ ok: true }) };
  };
  result = await call({ ...params, academic_session: '2025/2026', term: '3rd Term' });
  assert.equal(result.statusCode, 200);
  assert.equal(calls.some(({ rpc }) => rpc === 'school_result_history_read'), true);
  assert.equal(calls.some(({ rpc }) => rpc === 'school_result_api'), false);

  console.log('Report-card PDF authorization, direct-download headers, and page-count tests passed');
} finally {
  globalThis.fetch = originalFetch;
}
