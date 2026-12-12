"""Filesystem-only contracts for actual navigation/profile paths; no app execution."""
import unittest
from item1_policy_release_source_contract import read, fn


class NavigationProfileContracts(unittest.TestCase):
    def before(self, body, first, second):
        self.assertIn(first, body)
        self.assertIn(second, body)
        self.assertLess(body.index(first), body.index(second))

    def test_actual_page_and_sheet_grid_transitions_revoke_old_ownership(self):
        text = read('portal_core.html')
        nav = fn(text, 'navTo')
        self.before(nav, 'invalidateResultEntryCapability();', "document.querySelectorAll('.page')")
        # Browser Back bypasses navTo; it must fence non-scores destinations too.
        back = text.split("window.addEventListener('popstate',function(e){", 1)[1].split('// AUTH', 1)[0]
        self.before(back, 'invalidateResultEntryCapability();', "document.querySelectorAll('.page')")
        grid = fn(text, 'renderScoreGrid')
        for token in ['invalidateResultEntryCapability();', 'currentSheetIdx=-1;', 'SCORE_EDIT_UNLOCKS={};']:
            self.before(grid, token, "document.getElementById('scores-sheet-view').style.display='none';")
        self.assertNotIn('if(currentSheetIdx', grid.split('var students=', 1)[0])
        # Public aliases and redraw routes all reach these fenced implementations.
        for name, call in [('mobileNav', 'navTo(id,null);'), ('goHome', "navTo('home',"),
                           ('renderCurrentPageAfterSync', "if(id==='scores')renderScoreGrid();"),
                           ('closeSheet', 'renderScoreGrid();')]:
            self.assertIn(call, fn(text, name))
        self.assertIn("if(prev==='scores')renderScoreGrid();", back)
        self.assertEqual(text.count("document.querySelectorAll('.page').forEach(function(p){p.classList.remove('active','print-active');});"), 2)
        self.assertIn("navTo('dashboard',", fn(text, 'applyClassContext'))
        self.assertIn("navTo('smart',", read('smart-recording.js'))
        self.assertIn('openSheet(idx);', grid)
        sheet = fn(text, 'openSheet')
        self.assertIn('refreshResultEntryCapability(currentSheetIdx)', sheet)
        self.assertIn('selectionEpoch!==RESULT_CAPABILITY_EPOCH', sheet)
        self.assertIn('invalidateResultEntryCapability();', fn(text, 'refreshResultEntryCapability'))
        self.assertIn('origin.capabilityEpoch===RESULT_CAPABILITY_EPOCH', fn(text, 'ownsScoreWriteOrigin'))
        self.assertIn('origin.ownershipEpoch===RESULT_OWNERSHIP_EPOCH', fn(text, 'ownsScoreWriteFailureOrigin'))

    def test_profile_instance_fences_open_read_trait_and_save_completions(self):
        text = read('portal_core.html')
        self.assertIn('var PROFILE_INSTANCE_GENERATION=0;', text)
        owns = fn(text, 'ownsProfileInstance')
        self.assertIn('instance===PROFILE_INSTANCE_GENERATION', owns)
        self.assertIn('currentProfileSid===sid', owns)
        opening = fn(text, 'openProfile')
        self.before(opening, 'var profileInstance=++PROFILE_INSTANCE_GENERATION;', "showLoad('Loading profile...')")
        self.before(opening, 'ownsProfileInstance(profileInstance,sid)', 'hideLoad();renderProfile(s);')
        self.assertIn('ownsScoreWriteOrigin(profileOrigin,profileOrigin.sheet)', opening)
        self.assertIn('},ownsProfileLoad);', opening)
        loading = fn(text, 'loadStudentData')
        self.before(loading, 'if(owns&&!owns())return;', 'DB_SCORES[sid]=scoreMap;')
        self.assertIn('if(cb&&(!owns||owns()))cb();', loading)
        closing = fn(text, 'closeModal')
        self.before(closing, "if(id==='modal-profile')", "document.getElementById(id).style.display='none';")
        self.assertIn('PROFILE_INSTANCE_GENERATION++;', closing)
        self.assertIn("currentProfileSid='';", closing)
        profile = fn(text, 'renderProfile')
        self.assertIn('var profileInstance=PROFILE_INSTANCE_GENERATION;', profile)
        click = profile.split('sp.onclick=function(){', 1)[1]
        self.before(click, 'if(!ownsProfileInstance(profileInstance,sid))return;', "dbUpsertConflict('traits'")
        success, failure = click.split('.then(function(){', 1)[1].split('}).catch(function()', 1)
        self.before(success, '!ownsProfileInstance(profileInstance,fsid)', 'DB_TRAITS[fsid][key][tr]=n;')
        self.before(failure, 'ownsProfileInstance(profileInstance,fsid)', "showToast('Rating save failed'")
        saving = fn(text, 'saveProfile')
        self.before(saving, 'var profileInstance=PROFILE_INSTANCE_GENERATION;', "showLoad('Saving...')")
        success, failure = saving.split('].concat(traitCalls)).then(function(){', 1)[1].split('}).catch(function()', 1)
        for effect in ['DB_FEES[sid]=feeValues;', "closeModal('modal-profile');", 'hideLoad();']:
            self.before(success, '!ownsProfileInstance(profileInstance,sid)', effect)
        self.before(failure, '!ownsProfileInstance(profileInstance,sid)', 'hideLoad();')
        # A denial keeps its owner, but not an old modal instance; success is stricter.
        self.assertIn('selectionEpoch!==RESULT_CAPABILITY_EPOCH', success)
        self.assertIn('ownsScoreWriteFailureOrigin(failureOrigin,failureOrigin.sheet)', failure)
        self.assertNotIn('RESULT_CAPABILITY_EPOCH', failure)
        self.assertEqual(text.count("document.getElementById('modal-profile').style.display='flex';"), 1)
        self.assertEqual(text.count("renderProfile(s);"), 1)
        self.assertIn('if(student)renderProfile(student);', fn(text, 'renderCurrentPageAfterSync'))
        self.assertIn('if(modal&&modal.style.display', fn(text, 'renderCurrentPageAfterSync'))


if __name__ == '__main__':
    unittest.main()
