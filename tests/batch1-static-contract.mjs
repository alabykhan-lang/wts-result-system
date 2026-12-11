// Source-only regression checks. Never execute the portal or contact services.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const core = read('portal_core.html');
test('startup covers cannot hide loaded Results entry documents', () => {
  for (const name of ['index.html', 'portal_core.html']) {
    assert.doesNotMatch(read(name), /id="portalIntro"|html\.wts-booting::after/);
  }
});
test('authorization navigation has no animation gate or click cancellation', () => {
  const nav = core.slice(core.indexOf('function portalIntroNavigate'), core.indexOf('function startResultSso'));
  assert.match(nav, /window\.location\.replace\(url\)/);
  assert.doesNotMatch(nav, /setTimeout|addEventListener|MutationObserver/);
});
test('sign-in response deadline covers body read and ignores late completion', () => {
  const req = core.slice(core.indexOf('function resultSignInRequest'), core.indexOf('function resultDataRequest'));
  assert.match(req, /if\(settled\)return/);
  assert.match(req, /clearTimeout\(timer\)/);
  assert.match(req, /RESULT_SIGN_IN_TIMEOUT[\s\S]*controller\.abort\(\)[\s\S]*30000/);
  assert.match(req, /res\.text\(\)[\s\S]*finish\(null,payload\)/);
  assert.match(req, /resultSignInRequest\('\/api\/result-auth'/);
  assert.match(core, /return resultSignInRequest\('\/api\/result-sso-token'/);
});
test('only transaction creation retries once, with visible reload-free recovery', () => {
  const begin = core.slice(core.indexOf('function startResultSso'), core.indexOf('function checkSession'));
  assert.match(begin, /action:'sso_begin'/);
  assert.match(begin, /if\(attempt===0&&error&&error\.retryable\)/);
  assert.match(begin, /return begin\(1\)/);
  assert.match(begin, /no reload is needed\.',true/);
  const complete = core.slice(core.indexOf('function completeResultSso'), core.indexOf('function portalIntroNavigate'));
  assert.doesNotMatch(complete, /return begin\(|completeResultSso\(\);/);
  assert.match(core, /id="central-retry"[^>]*onclick="startResultSso\(\)"/);
  assert.match(read('styles.css'), /#central-retry\[hidden\]\s*\{\s*display:\s*none;/);
});
