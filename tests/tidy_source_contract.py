"""Source text only: no application imports, runtime, DOM or network."""
from pathlib import Path
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / 'portal_core.html').read_text()

def function(name):
    match = re.search(r'(?:async )?function ' + name + r'\(', SOURCE)
    assert match, name
    end = re.search(r'\n(?:async )?function \w+\(', SOURCE[match.end():])
    return SOURCE[match.start():match.end() + end.start()] if end else SOURCE[match.start():]

class TidyContracts(unittest.TestCase):
    def test_entry_controls_use_scoped_capability(self):
        sync = function('syncScoreEntryControls')
        self.assertIn('var allowed=canWriteResults();', sync)
        self.assertIn("['save-draft-btn','scan-record-btn']", sync)
        self.assertIn('button.disabled=!allowed', sync)
        self.assertIn('button.hidden=!allowed', sync)
        self.assertIn('syncScoreEntryControls();', function('invalidateResultEntryCapability'))
        refresh = function('refreshResultEntryCapability')
        self.assertLess(refresh.index('selectionEpoch!==RESULT_CAPABILITY_EPOCH'), refresh.index('syncScoreEntryControls();'))
        self.assertIn('capability.ok===true&&capability.result_write_enabled===true', refresh)
        self.assertNotIn('data.effective', refresh)
        self.assertIn('if(!canWriteResults())return;', function('openOCRScanner'))
        self.assertIn('if(!canWriteResults())', function('saveDraft'))
        for id in ('save-draft-btn', 'scan-record-btn'):
            self.assertRegex(SOURCE, rf'id="{id}"[^>]*disabled hidden')

    def test_display_order_not_persistent_index(self):
        grid = function('renderScoreGrid')
        self.assertIn("(cardPos+1)+'. '", grid)
        self.assertNotIn("(sIdx+1)+'. '", grid)
        self.assertIn("'scard-'+sIdx", grid)
        self.assertIn('openSheet(idx)', grid)

    def test_saved_champions_before_charts(self):
        analytics = function('renderAnalytics')
        self.assertLess(analytics.index('renderSubjectChampions(students,subjs)'), analytics.index('destroyChart('))
        champions = function('renderSubjectChampions')
        self.assertNotIn('isPublished', champions)
        self.assertIn('No roster loaded', champions)
        self.assertIn('No subjects loaded', champions)
        self.assertIn('No marks loaded', champions)
        self.assertIn('subj.index!==undefined?subj.index:i', champions)
        self.assertNotIn('publishedChampionScoresAvailable', SOURCE)
        self.assertIn('computeTotal(sc[sIdx])', champions)
        self.assertIn('if(t===\'\')return;', champions)
        self.assertIn('t===top', champions)
        self.assertNotIn('isPublished', function('printSubjectAwards'))
        self.assertIn('canExportResults()', function('printSubjectAwards'))
        self.assertNotIn('canWriteResults()', function('printAnalytics'))
        self.assertNotIn('canWriteResults()', function('canExportResults'))
        self.assertNotIn('canWriteResults()', function('canPublishResults'))

    def test_authority_payload_and_normalization_unchanged(self):
        baseline = subprocess.check_output(['git', 'show', '91e9573828c5c9adbad945af146ecc16f5aa75eb:portal_core.html'], cwd=ROOT, text=True)
        for name in ['canWriteResults','canExportResults','canPublishResults','canManageResultFees','resultDataRequest','dbUpsertScore','saveDraft','togglePublish','setPublishedRemote','setAllSubjectsPublished','centralResultRead','scoreCellValue','computeTotal']:
            if not re.search(r'(?:async )?function ' + name + r'\(', SOURCE):
                self.fail('Missing function '+name)
            current = function(name)
            start = baseline.index(current.split('(')[0]+'(')
            rest = baseline[start:]
            end = re.search(r'\n(?:async )?function \w+\(', rest[rest.index('(')+1:])
            old = rest[:rest.index('(')+1+end.start()] if end else rest
            self.assertEqual(current, old, name)

    def test_dashboard_unknown_is_display_only(self):
        dash = function('renderDash')
        self.assertIn('students.forEach', dash)
        self.assertIn('counts[dashboardGender(s.gender)]++', dash)
        self.assertIn('Unknown: ', dash)
        self.assertIn('dashboardGender(s.gender)', dash)
        self.assertIn("return 'Unknown'", function('dashboardGender'))
        self.assertNotIn('s.gender=', dash.replace("s.gender===", ''))

if __name__ == '__main__':
    unittest.main()