"""Source text contracts only; never import or execute application code."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
BASE = 'b13d81e'

def read(path):
    return (ROOT / path).read_text()

def baseline(path):
    return subprocess.check_output(['git', 'show', BASE + ':' + path], cwd=ROOT, text=True)

def fn(text, name):
    start = text.index('function ' + name + '(')
    ends = [i for i in (text.find('\nfunction ', start + 1), text.find('\nasync function ', start + 1), text.find('\n</script>', start + 1)) if i >= 0]
    return text[start:min(ends) if ends else None]

class Item1ReleaseSourceContracts(unittest.TestCase):
    def test_output_gate_precedes_pdf_reads_and_dispatch(self):
        pdf, data = read('api/report-card-pdf.js'), read('api/result-data.js')
        for text in (pdf, data):
            self.assertIn('RESULT_TEACHER_REPORT_OUTPUT_DENIED', text)
            self.assertIn("['teacher', 'results_teacher'].includes(identity.access_role)", text)
            self.assertIn('RESULT_REPORT_OUTPUT_PERMISSION_REQUIRED', text)
        self.assertLess(pdf.index('RESULT_TEACHER_REPORT_OUTPUT_DENIED'), pdf.index('const query = req.query'))
        self.assertIn("action.replace(/^history\\./, '').replace(/^read\\./, '')", data)
        self.assertIn("['report_cards.generate', 'report_card', 'report_cards']", data)
        self.assertIn('if (reportCardAction || exportAction)', data)
        self.assertIn('if (reportCardAction && (identity.teacher_restricted === true', data)
        self.assertIn("const requiredPermission = exportAction ? 'results.export' : 'report_cards.generate';", data)

    def test_ui_output_entrypoints_and_scope_controls(self):
        text = read('portal_core.html')
        for name in ['consumeCardIntent','filterCardByClass','refreshCard','printCard','startReportCardDownload','downloadCardPdf','downloadAllCardPdfs','renderCardHome','renderCard','printAll','buildCard']:
            self.assertIn('canOutputReportCards()', fn(text, name)[:300], name)
        for name in ['printBroadsheet','exportBroadsheet','exportBroadsheetNow','printProgress','printAnalytics','printSubjectAwards','exportData']:
            self.assertIn('canExportResults()', fn(text, name)[:230], name)
        self.assertIn("if(id==='card'&&!canOutputReportCards())", text)
        self.assertNotIn("CONTEXT_READ_ONLY&&(id==='card'||id==='progress')", text)
        self.assertIn("write_scope:enabled===true&&scope==='override'?'override':'default'", text)
        self.assertIn("setStaffWriteAccess(p,true,select.value)", text)
        self.assertIn('var defaultEnabled=policy.default_write_enabled===true;', text)

    def test_selected_score_capability_and_independent_management(self):
        text = read('portal_core.html')
        refresh = fn(text, 'refreshResultEntryCapability')
        self.assertIn("resultActionRequest('settings.effective.read',{class_key:dbClassKey(CLS),subject_index:subjectIndex})", refresh)
        self.assertIn('capability.ok===true&&capability.result_write_enabled===true', refresh)
        self.assertIn('epoch!==CURRENT_USER||selectionEpoch!==RESULT_CAPABILITY_EPOCH', refresh)
        self.assertIn("var RESULT_ENTRY_WRITE_ACTIONS=['scores.enter','smart.sheet.create','smart.scores.commit'];", text)
        self.assertIn('RESULT_ENTRY_CAPABILITY_KEY===resultEntryCapabilityKey(currentSheetIdx)', fn(text, 'canWriteResults'))
        self.assertNotIn('hasResultPermission', fn(text, 'canWriteResults'))
        for name in ['renderScoreGrid','setAllSubjectsPublished','togglePublish','setPublishedRemote']:
            self.assertIn('canPublishResults()', fn(text, name), name)
        self.assertIn("hasResultPermission('results.manage')", fn(text, 'canManageResultFees'))
        self.assertIn("if(canManageResultFees())", fn(text, 'saveProfile'))
        profile = fn(text, 'renderProfile')
        self.assertLess(profile.index("dbUpsertConflict('traits'"), profile.index('DB_TRAITS[fsid][key][tr]=n;'))
        request = fn(text, 'resultDataRequest')
        self.assertIn('selectionEpoch===RESULT_CAPABILITY_EPOCH)invalidateResultEntryCapability(false)', request)
        self.assertLess(request.index('epoch!==CURRENT_USER'), request.index('invalidateResultEntryCapability(false)'))

    def test_ocr_drafts_and_owned_completion(self):
        ocr = fn(read('portal_core.html'), 'applyOCRScores')
        self.assertNotIn('DB_SCORES[', ocr)
        self.assertNotIn('Scores applied.', ocr)
        self.assertIn('var epoch=CURRENT_USER,selectionEpoch=RESULT_CAPABILITY_EPOCH;', ocr)
        self.assertIn('var contextKey=resultEntryCapabilityKey(idx);', ocr)
        self.assertEqual(ocr.count('if(!ownsOCR())return;'), 2)
        self.assertIn('contextKey===resultEntryCapabilityKey(idx)', ocr)
        self.assertIn('selectionEpoch===RESULT_CAPABILITY_EPOCH', ocr)
        self.assertIn('SCORE_DRAFTS[key]=draft;', ocr)
        self.assertIn('confirmedScoreResponse(sid,idx,response,version,origin)', ocr)
        self.assertIn('scoreSaveMessage(error)', ocr)
        self.assertNotIn('students.map(', ocr)

    def test_profile_rejections_are_navigation_owned(self):
        text = read('portal_core.html')
        trait = fn(text, 'renderProfile').split('}).catch(function()', 1)[1]
        self.assertIn('ownsScoreWriteFailureOrigin(failureOrigin,failureOrigin.sheet)', trait)
        rejection = fn(text, 'saveProfile').split('}).catch(function()', 1)[1]
        self.assertLess(rejection.index('ownsScoreWriteFailureOrigin(failureOrigin,failureOrigin.sheet)'), rejection.index('hideLoad()'))

    def test_score_queue_origin_fences(self):
        text = read('portal_core.html')
        self.assertIn('function captureScoreWriteOrigin(subjectIdx){', text)
        capture = fn(text, 'captureScoreWriteOrigin')
        for token in ['CURRENT_USER', 'RESULT_CAPABILITY_EPOCH', 'resultEntryCapabilityKey(subjectIdx)', 'currentSheetIdx']:
            self.assertIn(token, capture)
        owns = fn(text, 'ownsScoreWriteOrigin')
        for token in ['origin.user===CURRENT_USER', 'origin.capabilityEpoch===RESULT_CAPABILITY_EPOCH', 'origin.contextKey===resultEntryCapabilityKey(subjectIdx)', 'origin.sheet===currentSheetIdx']:
            self.assertIn(token, owns)
        queue = fn(text, 'dbUpsertScore')
        self.assertIn('origin=origin||captureScoreWriteOrigin(subjectIdx);', queue)
        for section in ['function checkStored(error)', 'function attempt(left)', 'function start()']:
            body = queue[queue.index(section):]
            first_dispatch = min(i for i in [body.find("resultDataRequest("), body.find('var active=')] if i >= 0)
            self.assertLess(body.index('ownsScoreWriteOrigin(origin,subjectIdx)'), first_dispatch, section)
        self.assertIn('if(!ownsScoreWriteOrigin(origin,subjectIdx))throw', queue)
        self.assertIn('ownsScoreWriteOrigin(pending.origin,subjectIdx)', queue)
        self.assertIn('origin:origin', queue)
        confirm = fn(text, 'confirmedScoreResponse')
        self.assertLess(confirm.index('if(!ownsScoreWriteOrigin(origin,subjectIdx))'), confirm.index('Object.keys(PUB_CACHE)'))
        for name in ['queueScoreSave', 'flushScoreSaves', 'saveDraft', 'applyOCRScores']:
            body = fn(text, name)
            self.assertIn('captureScoreWriteOrigin(', body, name)
            self.assertRegex(body, r'confirmedScoreResponse\([^\n]+version,origin\)', name)
        timer = fn(text, 'queueScoreSave')
        self.assertLess(timer.index('captureScoreWriteOrigin('), timer.index('setTimeout('))
        self.assertLess(timer.index('if(!ownsScoreWriteOrigin(origin,subjectIdx))return;'), timer.index('var score=scoreDraft('))
        self.assertIn('if(!ownsScoreWriteFailureOrigin(origin,subjectIdx))return;', timer.split('.catch(function(error)', 1)[1])
        self.assertIn('if(!ownsScoreWriteOrigin(origin,idx))return;', fn(text, 'saveDraft').split('Promise.all(jobs)', 1)[1])

    def test_auth_and_step1_boundaries_equal_production(self):
        for path in ['api/_lib.js','api/result-auth.js','api/result-sso-token.js','docs/step1-results-presentation.md','tests/step1_presentation_source_contract.py']:
            self.assertEqual(read(path), baseline(path), path)
        text, before = read('portal_core.html'), baseline('portal_core.html')
        for name in ['resultSignInRequest','resultAuthRequest','doLogout','ssoStatus','completeResultSso','checkSession','showAuthScreen','loadResultSubjectCatalog']:
            self.assertEqual(fn(text, name), fn(before, name), name)
        self.assertNotIn('school_identity_session_revoke_account', text)
        self.assertNotIn('RESULT_AUTH_EPOCH', text)
        self.assertNotIn('clearResultTransientState', text)
        self.assertNotIn('loadResultClassCatalog', text)
        self.assertNotIn("resultDataRequest('read.classes',{})", text)
        catalog = lambda s: s[s.index('var DEPTS='):s.index('function promotionTargetOptions(')]
        self.assertEqual(catalog(text), catalog(before))
        pdf = read('api/report-card-pdf.js')
        for name in ['documentTitle','fileName']:
            self.assertEqual(fn(pdf, name), fn(baseline('api/report-card-pdf.js'), name))
        self.assertNotIn("rpcRead(session, 'classes', {}, false)", pdf)

if __name__ == '__main__':
    unittest.main()
