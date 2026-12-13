'use strict';

const {
  authStatus,
  readJsonBody,
  requestOriginAllowed,
  sendJson,
  sessionFromRequest,
  supabaseRpc,
} = require('./_lib');
const smartRecording = require('./smart-recording');

module.exports = async function resultData(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    return;
  }
  if (!requestOriginAllowed(req)) {
    sendJson(res, 403, { ok: false, code: 'ORIGIN_NOT_ALLOWED' });
    return;
  }

  const session = sessionFromRequest(req);
  if (!session) {
    sendJson(res, 401, { ok: false, code: 'RESULT_SESSION_REQUIRED' });
    return;
  }

  const body = await readJsonBody(req);
  if (!body || typeof body.action !== 'string' || !body.action.trim()) {
    sendJson(res, 400, { ok: false, code: 'RESULT_ACTION_REQUIRED' });
    return;
  }

  const action = body.action.trim().toLowerCase();
  const outputAction = action.replace(/^history\./, '').replace(/^read\./, '');
  const reportCardAction = ['report_cards.generate', 'report_card', 'report_cards'].includes(outputAction) || /^report_cards?\./.test(outputAction);
  const exportAction = outputAction === 'results.export';
  if (reportCardAction || exportAction) {
    const identity = await supabaseRpc('school_result_api', {
      p_session_id: session.sessionId,
      p_session_secret: session.sessionSecret,
      p_action: 'identity.context',
      p_payload: {},
    });
    if (identity?.ok !== true) {
      sendJson(res, authStatus(identity?.code), identity || { ok: false, code: 'RESULT_SESSION_REQUIRED' });
      return;
    }
    if (reportCardAction && (identity.teacher_restricted === true || (identity.teacher_restricted === undefined && ['teacher', 'results_teacher'].includes(identity.access_role)))) {
      sendJson(res, 403, { ok: false, code: 'RESULT_TEACHER_REPORT_OUTPUT_DENIED' });
      return;
    }
    const permissions = Array.isArray(identity.permissions) ? identity.permissions : [];
    const requiredPermission = exportAction ? 'results.export' : 'report_cards.generate';
    const teacherReadExport = exportAction && identity.teacher_read_export === true;
    if (!permissions.includes(requiredPermission) && !permissions.includes('results.manage') && !teacherReadExport) {
      sendJson(res, 403, { ok: false, code: 'RESULT_REPORT_OUTPUT_PERMISSION_REQUIRED' });
      return;
    }
  }
  if (['agent_keys.list', 'agent_keys.create', 'agent_keys.revoke'].includes(action)) {
    // Use the server's existing protected system-owner role, never a role
    // supplied by the browser or the broader Results management permissions.
    const identity = await supabaseRpc('school_result_api', {
      p_session_id: session.sessionId,
      p_session_secret: session.sessionSecret,
      p_action: 'identity.context',
      p_payload: {},
    });
    if (identity?.ok !== true || identity.access_role !== 'system_owner') {
      sendJson(res, 403, { ok: false, code: 'RESULT_DEVELOPER_REQUIRED' });
      return;
    }
  }
  if (action === 'students.upsert' || action === 'students.archive') {
    sendJson(res, 403, { ok: false, code: 'RESULT_STUDENT_MUTATION_REGISTRY_ONLY' });
    return;
  }
  const requestPayload = body.payload && typeof body.payload === 'object' ? body.payload : {};
  const scoreClearComponents = Array.isArray(requestPayload.clear)
    ? requestPayload.clear.filter((component) => ['ca1', 'ca2', 'ca3', 'exam'].includes(component))
    : [];
  let payload = action === 'smart.sheet.create'
    ? await supabaseRpc('school_result_smart_sheet_create', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_class_key: requestPayload.class_key || null,
        p_subject_index: requestPayload.subject_index === '' || requestPayload.subject_index === undefined ? null : requestPayload.subject_index,
        p_term: requestPayload.term || null,
        p_academic_session: requestPayload.academic_session || null,
        p_assessment_config: requestPayload.assessment_config || { ca1: 10, ca2: 10, ca3: 10, exam: 70 },
      })
    : action === 'smart.sheet.read'
      ? await supabaseRpc('school_result_smart_sheet_read', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
          p_sheet_id: requestPayload.sheet_id || null,
          p_class_key: requestPayload.class_key || null,
          p_subject_index: requestPayload.subject_index === '' || requestPayload.subject_index === undefined ? null : requestPayload.subject_index,
          p_term: requestPayload.term || null,
          p_academic_session: requestPayload.academic_session || null,
        })
    : action === 'smart.history.read'
      ? await supabaseRpc('school_result_smart_history_read', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
          p_limit: Number.isInteger(requestPayload.limit) ? requestPayload.limit : 30,
        })
    : action === 'smart.scores.commit'
      ? await supabaseRpc('school_result_smart_recording_commit', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
          p_sheet_id: requestPayload.sheet_id || null,
          p_rows: Array.isArray(requestPayload.rows) ? requestPayload.rows : [],
          p_summary: requestPayload.summary && typeof requestPayload.summary === 'object' ? requestPayload.summary : {},
          p_image_fingerprint: requestPayload.image_fingerprint || null,
        })
    : action.startsWith('read.')
    ? await supabaseRpc('school_result_read_api', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_resource: action.slice('read.'.length),
        p_payload: requestPayload,
      })
    : action === 'scores.enter'
      ? await supabaseRpc('school_result_score_update', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_student_id: requestPayload.student_id || null,
        p_class_key: requestPayload.class_key || null,
        p_subject_index: requestPayload.subject_index === '' || requestPayload.subject_index === undefined ? null : requestPayload.subject_index,
        p_term: requestPayload.term || null,
        p_academic_session: requestPayload.academic_session || null,
        p_ca1: requestPayload.ca1 === '' || requestPayload.ca1 === undefined ? null : requestPayload.ca1,
        p_ca2: requestPayload.ca2 === '' || requestPayload.ca2 === undefined ? null : requestPayload.ca2,
        p_ca3: requestPayload.ca3 === '' || requestPayload.ca3 === undefined ? null : requestPayload.ca3,
        p_exam: requestPayload.exam === '' || requestPayload.exam === undefined ? null : requestPayload.exam,
        p_clear_components: scoreClearComponents,
        p_reason: typeof requestPayload.reason === 'string' ? requestPayload.reason.slice(0, 140) : null,
      })
    : action === 'traits.enter'
      ? await supabaseRpc('school_result_traits_update', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_student_id: requestPayload.student_id || null,
        p_class_key: requestPayload.class_key || null,
        p_term: requestPayload.term || null,
        p_academic_session: requestPayload.academic_session || null,
        p_trait_type: requestPayload.trait_type || null,
        p_trait_name: requestPayload.trait_name || null,
        p_rating: requestPayload.rating === '' || requestPayload.rating === undefined ? null : requestPayload.rating,
      })
      : action === 'remarks.enter'
        ? await supabaseRpc('school_result_remarks_update', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
          p_student_id: requestPayload.student_id || null,
          p_class_key: requestPayload.class_key || null,
          p_term: requestPayload.term || null,
          p_academic_session: requestPayload.academic_session || null,
          p_academic: requestPayload.academic ?? null,
          p_form_master: requestPayload.form_master ?? null,
          p_principal: requestPayload.principal ?? null,
          p_days_opened: requestPayload.days_opened === '' || requestPayload.days_opened === undefined ? null : requestPayload.days_opened,
          p_days_present: requestPayload.days_present === '' || requestPayload.days_present === undefined ? null : requestPayload.days_present,
        })
        : action === 'fees.update'
    ? await supabaseRpc('school_result_fees_update', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_student_id: requestPayload.student_id || null,
        p_class_key: requestPayload.class_key || null,
        p_term: requestPayload.term || null,
        p_academic_session: requestPayload.academic_session || null,
        p_total: requestPayload.total === '' || requestPayload.total === undefined ? null : requestPayload.total,
        p_paid: requestPayload.paid === '' || requestPayload.paid === undefined ? null : requestPayload.paid,
        p_debt: requestPayload.debt === '' || requestPayload.debt === undefined ? null : requestPayload.debt,
      })
    : action === 'context.set'
      ? await supabaseRpc('school_result_context_set', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_class_key: requestPayload.class_key || null,
        p_academic_session: requestPayload.academic_session || null,
        p_term: requestPayload.term || null,
      })
    : action === 'context.read'
      ? await supabaseRpc('school_result_context_read', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
        })
    : action === 'staff.write_access.read'
      ? await supabaseRpc('school_result_staff_write_access_read', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
      })
    : action === 'staff.write_access.update'
      ? await supabaseRpc('school_result_staff_write_access_update', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_person_id: requestPayload.person_id || null,
        p_write_enabled: requestPayload.write_enabled === true,
        p_write_scope: typeof requestPayload.write_scope === 'string' ? requestPayload.write_scope : 'default',
        p_reason: typeof requestPayload.reason === 'string' ? requestPayload.reason : null,
      })
    : action === 'staff.write_access.bulk'
      ? await supabaseRpc('school_result_staff_write_access_bulk', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_write_enabled: requestPayload.write_enabled === true,
        p_write_scope: typeof requestPayload.write_scope === 'string' ? requestPayload.write_scope : 'default',
        p_reason: typeof requestPayload.reason === 'string' ? requestPayload.reason : null,
      })
    : action === 'settings.app_config.update'
      ? await supabaseRpc('school_result_app_config_update', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_config: requestPayload.config && typeof requestPayload.config === 'object' ? requestPayload.config : {},
      })
    : action === 'settings.provider_key.update'
      ? await (async () => {
        // Authorize before contacting Google so an ordinary Result session
        // cannot use this endpoint as a provider-key oracle.
        const authorized = await supabaseRpc('school_result_provider_key_authorize', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
        });
        if (!authorized?.ok) return authorized;
        const providerKey = typeof requestPayload.provider_key === 'string' ? requestPayload.provider_key.trim() : '';
        const verification = await smartRecording.verifyGeminiApiKey(providerKey);
        if (!verification?.ok) {
          const invalid = verification.code === 'SMART_EXTRACTION_PROVIDER_KEY_INVALID';
          return {
            ok: false,
            code: invalid ? 'RESULT_PROVIDER_KEY_INVALID' : 'RESULT_PROVIDER_KEY_CHECK_FAILED',
            provider_status: verification.provider_status,
            provider_message: verification.provider_message,
          };
        }
        return supabaseRpc('school_result_provider_key_update', {
          p_session_id: session.sessionId,
          p_session_secret: session.sessionSecret,
          p_provider_key: providerKey,
        });
      })()
    : action === 'settings.provider_key.status'
      ? await supabaseRpc('school_result_provider_key_status', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
      })
    : action === 'settings.effective.read'
      ? await supabaseRpc('school_result_settings_effective_read', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_class_key: requestPayload.class_key || null,
        p_subject_index: requestPayload.subject_index ?? null,
      })
    : action === 'settings.override.set'
      ? await supabaseRpc('school_result_settings_override_set', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_scope_type: requestPayload.scope_type || 'school',
        p_scope_key: requestPayload.scope_key || null,
        p_setting_key: requestPayload.setting_key || '',
        p_setting_value: requestPayload.setting_value ?? null,
        p_reason: requestPayload.reason || '',
      })
    : action === 'settings.override.clear'
      ? await supabaseRpc('school_result_settings_override_clear', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_override_id: requestPayload.override_id || null,
        p_reason: requestPayload.reason || '',
      })
    : action === 'agent_keys.list'
      ? await supabaseRpc('school_result_agent_key_list', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
      })
    : action === 'agent_keys.create'
      ? await supabaseRpc('school_result_agent_key_create', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_label: requestPayload.label || '',
        p_class_scope: Array.isArray(requestPayload.class_scope) ? requestPayload.class_scope : [],
        p_subject_scope: Array.isArray(requestPayload.subject_scope) ? requestPayload.subject_scope : null,
        p_can_clear: requestPayload.can_clear !== false,
        p_access_level: requestPayload.access_level === 'full' ? 'full' : 'scores',
      })
    : action === 'agent_keys.revoke'
      ? await supabaseRpc('school_result_agent_key_revoke', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_key_id: requestPayload.key_id || null,
        p_reason: requestPayload.reason || null,
      })
    : action === 'settings.read'
    ? await supabaseRpc('school_result_settings_read', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
      })
    : action === 'history.context.set'
      ? await supabaseRpc('school_result_history_context_set', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_class_key: requestPayload.class_key || null,
        p_academic_session: requestPayload.academic_session || null,
        p_term: requestPayload.term || null,
      })
    : action.startsWith('history.')
      ? await supabaseRpc('school_result_history_read', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_action: action.slice('history.'.length),
        p_payload: requestPayload,
      })
    : await supabaseRpc('school_result_api', {
        p_session_id: session.sessionId,
        p_session_secret: session.sessionSecret,
        p_action: action,
        p_payload: requestPayload,
      });
  if (payload?.ok && action === 'read.students' && requestPayload.student_id && Array.isArray(payload.rows) && payload.rows.length) {
    const portfolioPayload = await supabaseRpc('school_profile_portfolios_read', {
      p_session_id: session.sessionId,
      p_session_secret: session.sessionSecret,
      p_target_type: 'student',
      p_class_key: requestPayload.class_key || null,
      p_student_id: requestPayload.student_id || null,
      p_academic_session: requestPayload.academic_session || null,
      p_term: requestPayload.term || null,
    });
    if (portfolioPayload?.ok && Array.isArray(portfolioPayload.rows)) {
      const byStudent = new Map(portfolioPayload.rows.map((entry) => [String(entry.student_id), Array.isArray(entry.portfolios) ? entry.portfolios : []]));
      payload = { ...payload, rows: payload.rows.map((student) => ({ ...student, portfolios: byStudent.get(String(student.id)) || [] })) };
    }
  }
  if (payload?.ok && (action === 'smart.sheet.create' || action === 'smart.sheet.read') && payload.sheet) {
    const sheet = payload.sheet;
    const geometry = typeof sheet.geometry === 'object' && sheet.geometry ? sheet.geometry : {};
    const configuredRows = Number(geometry.rows_per_page);
    const rowsPerPage = (configuredRows >= 1 && configuredRows <= 100 && configuredRows !== 50 && configuredRows !== 58)
      ? Math.round(configuredRows)
      : 35;
    sheet.geometry = {
      ...geometry,
      canonical_width: 1754,
      canonical_height: 1240,
      layout: 'landscape',
      rows_per_page: rowsPerPage,
      table: {
        ...(geometry.table || {}),
        x: 34,
        y: 130,
        width: 1686,
        row_height: 22,
      },
      student_column: {
        ...(geometry.student_column || {}),
        x: 79,
        width: 335,
      },
    };
    if (Array.isArray(sheet.roster)) {
      sheet.roster = sheet.roster.map((student, index) => ({
        ...student,
        row_index: index + 1,
        page_index: Math.floor(index / rowsPerPage),
        page_row: (index % rowsPerPage) + 1,
      }));
    }
  }
  if (!payload?.ok) {
    sendJson(res, authStatus(payload?.code), payload || { ok: false, code: 'RESULT_REQUEST_FAILED' });
    return;
  }
  sendJson(res, 200, payload);
};
