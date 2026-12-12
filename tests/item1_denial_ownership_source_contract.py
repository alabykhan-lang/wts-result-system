"""Filesystem-only denial/callback dataflow contracts; no application execution."""
import unittest
from item1_policy_release_source_contract import read, fn


class DenialOwnershipContracts(unittest.TestCase):
    def before(self, text, first, second):
        self.assertIn(first, text)
        self.assertIn(second, text)
        self.assertLess(text.index(first), text.index(second))

    def test_denial_revokes_authority_without_revoking_callback_owner(self):
        text = read('portal_core.html')
        invalidate = fn(text, 'invalidateResultEntryCapability')
        self.assertIn('RESULT_CAPABILITY_EPOCH++;', invalidate)
        self.assertIn('if(navigation!==false)RESULT_OWNERSHIP_EPOCH++;', invalidate)
        for effect in ["RESULT_ENTRY_CAPABILITY_KEY='';", 'RESULT_WRITE_ENABLED=false;', "classList.add('result-staff-write-disabled')"]:
            self.assertIn(effect, invalidate)
        request = fn(text, 'resultDataRequest')
        self.assertIn('selectionEpoch===RESULT_CAPABILITY_EPOCH)invalidateResultEntryCapability(false)', request)
        self.assertLess(request.index('epoch!==CURRENT_USER'), request.index('invalidateResultEntryCapability(false)'))
        for name in ['refreshResultEntryCapability', 'setResultContext', 'closeSheet', 'loginSuccess']:
            # Navigation still invalidates both generations, including away-and-back.
            self.assertIn('invalidateResultEntryCapability();', fn(text, name))
        capture = fn(text, 'captureScoreWriteOrigin')
        self.assertIn('ownershipEpoch:RESULT_OWNERSHIP_EPOCH', capture)
        failure = fn(text, 'ownsScoreWriteFailureOrigin')
        for condition in ['origin.user===CURRENT_USER', 'origin.ownershipEpoch===RESULT_OWNERSHIP_EPOCH', 'origin.contextKey===resultEntryCapabilityKey(subjectIdx)', 'origin.sheet===currentSheetIdx']:
            self.assertIn(condition, failure)
        self.assertNotIn('RESULT_CAPABILITY_EPOCH', failure)
        self.assertIn('origin.capabilityEpoch===RESULT_CAPABILITY_EPOCH', fn(text, 'ownsScoreWriteOrigin'))

    def test_revoked_write_error_survives_queue_without_retry_or_readback(self):
        queue = fn(read('portal_core.html'), 'dbUpsertScore')
        rejection = queue.split('}).catch(function(error){', 1)[1]
        self.before(rejection, 'ownsScoreWriteFailureOrigin(origin,subjectIdx)', 'if(!ownsScoreWriteOrigin(origin,subjectIdx))throw error;')
        self.assertLess(rejection.index('if(!ownsScoreWriteOrigin(origin,subjectIdx))throw error;'), rejection.index('scoreSaveRetryable(error)'))
        self.assertLess(rejection.index('if(!ownsScoreWriteOrigin(origin,subjectIdx))throw error;'), rejection.index('checkStored(error)'))

    def test_owner_failure_releases_loaders_but_success_remains_capability_fenced(self):
        text = read('portal_core.html')
        auto = fn(text, 'queueScoreSave').split('.catch(function(error){', 1)[1]
        self.before(auto, 'ownsScoreWriteFailureOrigin(origin,subjectIdx)', 'scoreStatus(')
        self.assertLess(auto.index('ownsScoreWriteFailureOrigin(origin,subjectIdx)'), auto.index('showToast('))
        draft = fn(text, 'saveDraft')
        completion = draft.split('Promise.all(jobs).then(function(results){', 1)[1]
        self.assertLess(completion.index('ownsScoreWriteFailureOrigin(origin,idx)'), completion.index('hideLoad()'))
        self.assertLess(completion.index('if(failed)'), completion.index('if(!ownsScoreWriteOrigin(origin,idx))return;'))
        self.assertLess(completion.index('if(!ownsScoreWriteOrigin(origin,idx))return;'), completion.index("showToast('Saved')"))
        for name in ['saveDraft', 'applyOCRScores']:
            rejection = fn(text, name).rsplit('}).catch(function(error){', 1)[1]
            self.assertLess(rejection.index('ownsScoreWriteFailureOrigin(origin,idx)'), rejection.index('hideLoad()'))
            self.assertIn('scoreSaveMessage(error)', rejection)
        ocr = fn(text, 'applyOCRScores')
        self.assertIn('if(OCR_IDX!==idx||!ownsScoreWriteFailureOrigin(origin,idx))return;', ocr)
        self.assertEqual(ocr.count('if(!ownsOCR())return;'), 2)
        self.assertIn('ownsScoreWriteOrigin(origin,idx)', ocr)
        for name in ['renderProfile', 'saveProfile']:
            body = fn(text, name)
            self.assertIn('var failureOrigin=captureScoreWriteOrigin(currentSheetIdx);', body)
            rejection = body.split('}).catch(function()', 1)[1]
            self.assertIn('ownsScoreWriteFailureOrigin(failureOrigin,failureOrigin.sheet)', rejection)
            self.assertIn('currentProfileSid', rejection)
            self.assertIn('selectionEpoch!==RESULT_CAPABILITY_EPOCH', body)
        confirm = fn(text, 'confirmedScoreResponse')
        self.assertLess(confirm.index('if(!ownsScoreWriteOrigin(origin,subjectIdx))'), confirm.index('Object.keys(PUB_CACHE)'))
        self.assertIn('response.persisted!==true', confirm)


if __name__ == '__main__':
    unittest.main()
