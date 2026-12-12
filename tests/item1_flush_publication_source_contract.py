"""Filesystem-only sequencing contracts: no application/runtime execution."""
import unittest
from item1_policy_release_source_contract import read, fn


class FlushPublicationContracts(unittest.TestCase):
    def before(self, body, first, second):
        self.assertIn(first, body)
        self.assertIn(second, body)
        self.assertLess(body.index(first), body.index(second))

    def test_source_extractor_stops_at_async_sibling(self):
        self.assertEqual(fn('function first(){return 1;}\nasync function second(){return 2;}', 'first'),
                         'function first(){return 1;}')

    def test_navigation_waits_for_successful_origin_flush(self):
        text = read('portal_core.html')
        for name in ['openSheet', 'closeSheet']:
            body = fn(text, name)
            self.assertIn('async function ' + name + '(', text)
            self.before(body, 'var action=beginScoreSheetAction();', 'await flushScoreSaves()')
            self.assertIn('if(!await flushScoreSaves())return false;', body)
            self.before(body, 'if(!ownsScoreSheetAction(action))return false;', 'currentSheetIdx=')
            self.before(body, 'await flushScoreSaves()', 'currentSheetIdx=')
            self.assertIn('finally{endScoreSheetAction(action);}', body)
        opening = fn(text, 'openSheet')
        self.before(opening, 'await flushScoreSaves()', 'refreshResultEntryCapability(currentSheetIdx)')
        self.assertNotIn('openSheet(idx,true)', opening)
        closing = fn(text, 'closeSheet')
        self.before(closing, 'await flushScoreSaves()', 'invalidateResultEntryCapability();')
        flush = fn(text, 'flushScoreSaves')
        self.assertIn('var origin=captureScoreWriteOrigin(currentSheetIdx);', flush)
        self.assertIn('var pendingDraftSave=urgent===true?null:pendingScoreDraftSave(origin.sheet);', flush)
        self.assertIn('pendingScoreDraftKeys(origin.sheet)', flush)
        self.assertNotIn('.catch(function(){return null;})', flush)
        self.assertIn('return {saveError:error};', flush)
        self.before(flush, 'Promise.all(jobs).then(function(results)', 'if(failed)')
        self.assertIn('showToast(scoreSaveMessage(failed.saveError)', flush)
        self.assertIn('if(!ownsScoreWriteOrigin(origin,origin.sheet))return false;', flush)
        self.assertIn('pendingScoreDraftKeys(origin.sheet).length', flush)
        self.assertNotIn('delete SCORE_DRAFTS', flush)
        lock = fn(text, 'beginScoreSheetAction')
        self.assertIn('ownsScoreWriteFailureOrigin(SCORE_SHEET_ACTION.origin,SCORE_SHEET_ACTION.origin.sheet)', lock)
        self.assertIn('return null;', lock)
        owns = fn(text, 'ownsScoreSheetAction')
        self.assertIn('SCORE_SHEET_ACTION===action', owns)
        self.assertIn('ownsScoreWriteOrigin(action.origin,action.origin.sheet)', owns)
        self.assertIn('if(SCORE_SHEET_ACTION===action)SCORE_SHEET_ACTION=null;', fn(text, 'endScoreSheetAction'))


    def test_publication_waits_for_drafts_and_loader_before_dispatch(self):
        text = read('portal_core.html')
        body = fn(text, 'togglePublish')
        self.assertTrue('async function togglePublish(' in text)
        self.before(body, 'var action=beginScoreSheetAction();', 'await saveDraft()')
        self.assertIn('if(pendingScoreDraftKeys(idx).length||pendingDraftSave){', body)
        self.assertIn('if(await saveDraft()!==true)return false;', body)
        self.before(body, 'await saveDraft()', 'setPublishedRemote(')
        self.before(body, 'if(!ownsScoreSheetAction(action)||!canPublishResults())return false;', 'setPublishedRemote(')
        self.before(body, 'if(pendingScoreDraftKeys(idx).length)', 'setPublishedRemote(')
        self.assertNotIn('if(canWriteResults())saveDraft()', body)
        self.assertNotIn('RESULT_WRITE_ENABLED=', body)
        self.assertIn('var classKey=CLS,term=TERM;', body)
        self.assertIn('setPublishedRemote(classKey,term,idx,!isPub,', body)
        callback = body.split('setPublishedRemote(classKey,term,idx,!isPub,', 1)[1]
        self.before(callback, 'if(error||!ownsScoreSheetAction(action))', 'renderScoreGrid();')
        self.assertIn('finally{endScoreSheetAction(action);}', body)
        draft = fn(text, 'saveDraft')
        self.assertIn('return Promise.resolve(true);', draft)
        self.assertIn('return Promise.resolve(false);', draft)
        self.before(draft, 'if(pendingDraftSave)return pendingDraftSave;', 'var students=')
        self.before(draft, 'hideLoad();', 'return true;')
        self.assertIn('return false;', draft.split('}).catch(function(error){')[-1])
        self.assertIn('pendingScoreDraftKeys(idx).length', draft)
        pending = fn(text, 'pendingScoreDraftSave')
        self.assertIn('ownsScoreWriteOrigin(SCORE_DRAFT_SAVE.origin,idx)', pending)
        self.assertIn('SCORE_DRAFT_SAVE.request', pending)
        self.assertIn('if(SCORE_DRAFT_SAVE===saving)SCORE_DRAFT_SAVE=null;', draft)


    def test_bulk_publication_cleanup_owns_navigation_not_revocable_capability(self):
        text = read('portal_core.html')
        body = fn(text, 'setAllSubjectsPublished')
        self.before(body, 'var origin=captureScoreWriteOrigin(currentSheetIdx);', 'showLoad(')
        completion = body.split('Promise.all(jobs).then(function(){', 1)[1]
        success, rejection = completion.split('}).catch(function(){', 1)
        for branch in [success, rejection]:
            self.before(branch, 'if(!ownsScoreWriteFailureOrigin(origin,origin.sheet))return;', 'hideLoad();')
            self.before(branch, 'if(!ownsScoreWriteFailureOrigin(origin,origin.sheet))return;', 'renderScoreGrid();')
            self.before(branch, 'if(!ownsScoreWriteFailureOrigin(origin,origin.sheet))return;', 'showToast(')
            self.assertNotIn('RESULT_CAPABILITY_EPOCH', branch)
            self.assertNotIn('ownsScoreWriteOrigin(', branch)
        capture = fn(text, 'captureScoreWriteOrigin')
        self.assertIn('ownershipEpoch:RESULT_OWNERSHIP_EPOCH', capture)
        self.assertIn('contextKey:resultEntryCapabilityKey(subjectIdx)', capture)
        owner = fn(text, 'ownsScoreWriteFailureOrigin')
        for condition in ['origin.user===CURRENT_USER', 'origin.ownershipEpoch===RESULT_OWNERSHIP_EPOCH',
                          'origin.contextKey===resultEntryCapabilityKey(subjectIdx)', 'origin.sheet===currentSheetIdx']:
            self.assertIn(condition, owner)
        self.assertNotIn('RESULT_CAPABILITY_EPOCH', owner)
        self.assertIn('invalidateResultEntryCapability(false)', fn(text, 'resultDataRequest'))

    def test_publication_remote_error_is_navigation_fenced_without_score_grant(self):
        text = read('portal_core.html')
        body = fn(text, 'setPublishedRemote')
        self.before(body, 'var origin=captureScoreWriteOrigin(currentSheetIdx);', 'resultDataRequest(')
        rejection = body.split('}).catch(function(error){', 1)[1]
        guard = 'if(!ownsScoreWriteFailureOrigin(origin,origin.sheet)){if(cb)cb(error);return;}'
        self.before(rejection, guard, "showToast('Publish change denied','error');")
        self.assertNotIn('RESULT_CAPABILITY_EPOCH', rejection)
        success = body.split('}).then(function(){', 1)[1].split('}).catch(', 1)[0]
        self.before(success, 'selectionEpoch!==RESULT_CAPABILITY_EPOCH', 'PUB_CACHE[')
        for name in ['setPublishedRemote', 'setAllSubjectsPublished', 'togglePublish']:
            handler = fn(text, name)
            self.assertNotIn('RESULT_WRITE_ENABLED=', handler)
            self.assertNotIn('if(!canWriteResults())', handler)
        toggle = fn(text, 'togglePublish')
        callback = toggle.split('setPublishedRemote(classKey,term,idx,!isPub,', 1)[1]
        self.before(callback, 'if(error||!ownsScoreSheetAction(action))', "document.getElementById('sheet-pub-badge')")
        self.before(toggle.split('}catch(error){', 1)[1], 'ownsScoreWriteFailureOrigin(action.origin,idx)', 'showToast(')

    def test_callers_propagate_async_results_and_freeze_origin_inputs(self):
        text = read('portal_core.html')
        self.assertIn('onclick="return closeSheet()"', text[:text.index('<script>', text.index('id="scores-sheet-view"'))])
        grid = fn(text, 'renderScoreGrid')
        self.assertIn('return function(){return openSheet(idx);}', grid)
        ocr = fn(text, 'applyOCRScores')
        self.assertIn('return openSheet(idx).then(function(opened){', ocr)
        self.before(ocr, 'if(!opened)return false;', "showToast(ids.length+' students scored via OCR scan')")
        self.assertIn('return true;', ocr.split('return openSheet(idx).then', 1)[1])
        lock = fn(text, 'beginScoreSheetAction')
        self.assertIn("document.querySelectorAll('#sheet-rows .sc-inp')", lock)
        self.assertIn('input.readOnly=true;', lock)
        end = fn(text, 'endScoreSheetAction')
        self.before(end, 'if(SCORE_SHEET_ACTION!==action)return;', 'input.readOnly=')
        self.assertIn('input.isConnected', end)
        flush = fn(text, 'flushScoreSaves')
        self.before(flush, 'var origin=captureScoreWriteOrigin(currentSheetIdx);', 'await pendingDraftSave')
        self.before(flush, 'if(pendingDraftSave&&await pendingDraftSave!==true)return false;', 'pendingScoreDraftKeys(origin.sheet).forEach')
        self.before(flush, 'if(!ownsScoreWriteOrigin(origin,origin.sheet))return false;', 'pendingScoreDraftKeys(origin.sheet).forEach')
        self.assertEqual(text.count('async function openSheet('), 1)
        self.assertEqual(text.count('async function closeSheet('), 1)


if __name__ == '__main__':
    unittest.main()
