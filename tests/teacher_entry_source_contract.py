"""Source and syntax checks only. Never execute the portal or SQL."""
from pathlib import Path
import unittest
from pglast import parse_sql, parse_plpgsql
root = Path(__file__).resolve().parents[1]
html = (root/'portal_core.html').read_text()
path = root/'supabase/migrations/20261213185000_teacher_entry.sql'
sql = path.read_text() if path.exists() else ''
class TeacherEntry(unittest.TestCase):
    def test_management(self):
        self.assertIn('row.individual_grant===true',html)
        self.assertIn('row.open_sheets',html)
        self.assertIn('if(!toggle.checked)return;',html)
        self.assertNotIn('enabled&&eligible',html)
        self.assertNotIn('setAllStaffWriteAccess(true)',html)
        self.assertIn('if(inp.readOnly||!canWriteResults())return;',html)
    def test_retry(self):
        failed=html.split('function loadStaffWriteAccess(){')[1].split('}).catch(function(error){')[1].split('var AGENT_KEYS')[0]
        self.assertIn('renderStaffWriteAccess();',failed)
        self.assertIn('Retry staff list',failed)
        self.assertIn('onclick="loadStaffWriteAccess()"',failed)
        self.assertLess(failed.index('!canManageStaffWriteAccess()'),failed.index('renderStaffWriteAccess();'))
    def test_sheet_count(self):
        self.assertIn("public.school_result_permission_allowed(g.permissions,'results.view_assigned')",sql)
        self.assertIn('select distinct s.person_id,c.class_key,c.subject_index',sql)
        self.assertIn('and not exists(select 1 from public.published_subjects',sql)
        self.assertIn('where u.individual_grant or (public.school_result_settings_effective',sql)
    def test_authority(self):
        for marker in ['RESULT_SUBJECT_PUBLISHED', 'v_teacher := v_teacher or v_teacher_read',
                       "a.responsibility='class_teacher'", 'a.term_name=p_term',
                       'a.academic_session=p_academic_session', 'a.updated_by is not null',
                       'default_write_enabled=false', 'individual_grant', 'open_sheets',
                       "lower(trim(coalesce(s.designation,'')))='teacher'", 'public.published_subjects']:
            self.assertIn(marker,sql)
        self.assertTrue(parse_sql(sql))
        self.assertTrue(parse_plpgsql(sql))
if __name__=='__main__': unittest.main()
