"""Filesystem-only contracts for class reads, output policy, and context precedence."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

def read(path):
    return (ROOT / path).read_text()

def fn(text, name):
    start = text.index('function ' + name + '(')
    ends = [i for i in (text.find('\nfunction ', start + 1), text.find('\nasync function ', start + 1), text.find('\n</script>', start + 1)) if i >= 0]
    return text[start:min(ends) if ends else None]

class LiveClassReadContracts(unittest.TestCase):
    def test_authoritative_session_beats_stale_saved_config_for_reads(self):
        text = read('portal_core.html')
        active = fn(text, 'getActiveSession')
        self.assertLess(active.index('var authoritative='), active.index('var cfg=getCfg();'))
        self.assertIn('ctx.academic_session||ctx.session||window._activeServerSession', active)
        self.assertIn('payload.academic_session=getActiveSession()', fn(text, 'centralResultRead'))
        self.assertIn("window._activeServerSession=String(contextData.academic_session||byKey.session||'').trim()||DEFAULT_SESSION", text)

    def test_teachers_export_broadsheets_but_report_cards_remain_fenced(self):
        ui = read('portal_core.html')
        export = fn(ui, 'canExportResults')
        self.assertIn("hasResultPermission('results.export')", export)
        self.assertIn('CURRENT_USER._teacher_read_export===true', export)
        self.assertNotIn('_teacher_restricted', export)
        self.assertIn('_teacher_read_export:!!payload&&payload.teacher_read_export===true', fn(ui, 'centralUserFromPayload'))

        self.assertIn('centralUserFromPayload(context)', ui)
        self.assertIn('centralUserFromPayload(payload)', ui)
        self.assertIn('exportAction && identity.teacher_read_export === true', read('api/result-data.js'))
        self.assertIn('teacherReadExport', read('api/result-data.js'))
        card = fn(ui, 'canOutputReportCards')
        self.assertIn('_teacher_restricted!==true', card)
        data = read('api/result-data.js')
        self.assertIn('if (reportCardAction || exportAction)', data)
        self.assertIn('if (reportCardAction && (identity.teacher_restricted === true', data)
        self.assertIn("const requiredPermission = exportAction ? 'results.export' : 'report_cards.generate';", data)
        self.assertIn("if (identity.teacher_restricted === true", read('api/report-card-pdf.js'))

    def test_migration_is_live_hash_locked_and_only_rewrites_teacher_output_guards(self):
        sql = read('supabase/migrations/20261212103000_teacher_reportcard_only_output_block.sql')
        for token in ['c80d56fe720e93d9a058b3735f1744e1', 'c84d690f13a25cd21682c391aa1d8c81',
                      'school_result_authorize', 'school_result_history_read', 'report_card(s)?',
                      'v_teacher_read', "lower(trim(coalesce(s.designation,'')))='teacher'",
                      "public.school_result_permission_allowed(v_permissions, 'results.view_assigned')",
                      'v_owner', 'v_acl', 'execute v_replacement']:
            self.assertIn(token, sql)
        self.assertIn('setResultContext(key,selectedSession,selectedTerm,readOnly)', fn(read('portal_core.html'), 'applyClassContext'))
        self.assertIn("action === 'context.set'", read('api/result-data.js'))
        self.assertIn("school_result_context_set", read('api/result-data.js'))
        self.assertIn("'results.view_assigned'", read('supabase/migrations/20261209180000_result_class_wide_reads.sql'))
        self.assertNotIn('school_result_score_update', sql)
        self.assertNotIn('school_result_context_set', sql)
        self.assertIn('Do not apply until independent review', sql)

    def test_agent_exemption_preserves_existing_auth_and_scopes(self):
        sql = read('docs/live-class-read-artifacts/school_result_authorize.sql')
        self.assertIn("v_agent_session := coalesce(v_session ->> 'originating_app_code' = 'agent_key', false)", sql)
        self.assertLess(sql.index("if coalesce((v_session ->> 'ok')"), sql.index('v_agent_session :='))
        self.assertIn('v_teacher_read := not v_agent_session\n    and not v_management and not v_developer', sql)
        self.assertIn('v_teacher_export := v_teacher_read;', sql)
        self.assertIn("'teacher_restricted', v_teacher_read", sql)
        self.assertNotIn('v_teacher and v_agent_session', sql)
        self.assertIn("if v_teacher then\n    v_write_enabled := v_explicit_grant", sql)
        self.assertIn("and not (v_teacher_read and v_action='results.view_assigned')", sql)
        history = read('docs/live-class-read-artifacts/school_result_history_read.sql')
        self.assertNotIn('results.print', history)
        self.assertNotIn('results[.]export', history)
        self.assertNotIn('school_identity_sessions', history)
        self.assertIn("if coalesce((v_auth ->> 'ok')::boolean, false) is not true", history)

    def test_complete_artifacts_parse_and_match_hashes(self):
        import hashlib
        import json
        from pglast import parse_sql, parse_plpgsql
        manifest = json.loads(read('docs/live-class-read-artifacts/manifest.json'))
        self.assertEqual(len(manifest), 2)
        for row in manifest:
            sql = read('docs/live-class-read-artifacts/' + row['name'] + '.sql')
            self.assertEqual(hashlib.md5(sql.encode()).hexdigest(), row['replacement_md5'])
            self.assertEqual(len(parse_sql(sql)), 1)
            self.assertTrue(parse_plpgsql(sql))
        wrapper = read('supabase/migrations/20261212103000_teacher_reportcard_only_output_block.sql')
        self.assertTrue(parse_sql(wrapper))
        self.assertTrue(parse_plpgsql(wrapper))
        self.assertNotIn('v_replacement := replace(', wrapper)

if __name__ == '__main__':
    unittest.main()
