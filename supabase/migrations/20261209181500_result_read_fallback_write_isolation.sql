-- Limit the direct allocation fallback to reading; preserve every original write scope.
-- Student reads may omit the term, so use the official current context for allocation lookup.
CREATE OR REPLACE FUNCTION public.school_result_read_api(p_session_id uuid, p_session_secret text, p_resource text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'extensions', 'public'
AS $function$
declare
  v_resource text := lower(trim(coalesce(p_resource, '')));
  v_class_key text := nullif(trim(coalesce(p_payload ->> 'class_key', '')), '');
  v_student_id uuid;
  v_subject_index integer;
  v_term text := nullif(trim(coalesce(p_payload ->> 'term', '')), '');
  v_academic_session text := nullif(trim(coalesce(p_payload ->> 'academic_session', '')), '');
  v_auth jsonb;
  v_permissions text[];
  v_broad boolean;
  v_class_scope boolean;
  v_full_class_scope boolean := false;
  v_subject_scope boolean;
  v_rows jsonb;
begin
  begin
    if nullif(p_payload ->> 'student_id', '') is not null then v_student_id := (p_payload ->> 'student_id')::uuid; end if;
    if nullif(p_payload ->> 'subject_index', '') is not null then v_subject_index := (p_payload ->> 'subject_index')::integer; end if;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'RESULT_READ_FILTER_INVALID');
  end;

  if v_resource not in ('classes', 'subjects', 'students', 'scores', 'traits', 'remarks', 'fees', 'published_subjects', 'result_summary', 'report_card') then
    return jsonb_build_object('ok', false, 'code', 'RESULT_READ_RESOURCE_NOT_ALLOWED');
  end if;

  v_auth := public.school_result_authorize(p_session_id, p_session_secret, 'identity.context');
  if coalesce((v_auth ->> 'ok')::boolean, false) is not true then return v_auth; end if;
  v_permissions := coalesce(array(select jsonb_array_elements_text(v_auth -> 'permissions')), array[]::text[]);
  v_broad := public.school_result_permission_allowed(v_permissions, 'results.manage');
  if not v_broad and not public.school_result_permission_allowed(v_permissions, 'results.view_assigned') then
    return jsonb_build_object('ok', false, 'code', 'RESULT_PERMISSION_DENIED', 'required_permission', 'results.view_assigned');
  end if;

  if v_resource in ('scores', 'traits', 'remarks', 'fees', 'published_subjects', 'result_summary', 'report_card') then
    if v_class_key is null or v_term is null or v_academic_session is null then
      return jsonb_build_object('ok', false, 'code', 'RESULT_ACADEMIC_CONTEXT_REQUIRED');
    end if;
    if not public.school_result_context_matches(p_session_id, v_class_key, v_academic_session, v_term) then
      return jsonb_build_object('ok', false, 'code', 'RESULT_CONTEXT_MISMATCH');
    end if;
  end if;

  if v_class_key is not null and not v_broad then
    select exists(
      select 1 from public.school_staff_access_scopes s
      where s.person_id = (v_auth ->> 'person_id')::uuid and s.app_code = 'results'
        and s.scope_type in ('class', 'subject') and s.class_key = v_class_key and s.scope_status = 'active'
        and (s.effective_from is null or s.effective_from <= now())
        and (s.effective_until is null or s.effective_until > now())
        and public.school_result_scope_context_matches(s.metadata, v_academic_session, v_term)
    )
    or exists(
      select 1 from public.school_staff_class_allocations a
      where a.person_id = (v_auth ->> 'person_id')::uuid
        and a.class_key = v_class_key
        and a.academic_session = coalesce(v_academic_session, public.school_academic_current()->>'academic_session')
        and a.term_name = coalesce(v_term, public.school_academic_current()->>'term')
        and a.allocation_status = 'active'
        and (a.effective_from is null or a.effective_from <= now())
        and (a.effective_until is null or a.effective_until > now())
    ) into v_class_scope;
    if not v_class_scope and v_resource not in ('classes', 'subjects') then
      return jsonb_build_object('ok', false, 'code', 'RESULT_CLASS_SCOPE_DENIED');
    end if;
  end if;

  if v_resource = 'classes' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order, x.display_name), '[]'::jsonb) into v_rows
    from (
      select c.id, c.class_key, c.display_name, c.section, c.sort_order, c.is_active
      from public.school_classes c
      where c.is_active and (
        v_broad
        or exists(select 1 from public.school_staff_access_scopes s where s.person_id=(v_auth->>'person_id')::uuid and s.app_code='results' and s.class_key=c.class_key and s.scope_status='active' and (s.effective_from is null or s.effective_from<=now()) and (s.effective_until is null or s.effective_until>now()) and public.school_result_scope_context_matches(s.metadata,v_academic_session,v_term))
        or exists(select 1 from public.school_staff_class_allocations a where a.person_id=(v_auth->>'person_id')::uuid and a.class_key=c.class_key and a.academic_session=coalesce(v_academic_session,(public.school_academic_current()->>'academic_session')) and a.term_name=coalesce(v_term,(public.school_academic_current()->>'term')) and a.allocation_status='active' and (a.effective_from is null or a.effective_from<=now()) and (a.effective_until is null or a.effective_until>now()))
      )
    ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_CLASSES_READ', 'rows', v_rows);
  end if;

  if v_resource = 'subjects' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.class_key, x.subject_index), '[]'::jsonb) into v_rows
    from (
      select r.class_key, r.subject_index, r.subject_name, r.aliases, r.active
      from public.result_subject_catalog r
      where r.active and (v_class_key is null or r.class_key=v_class_key) and (
        v_broad or exists(select 1 from public.school_staff_access_scopes s where s.person_id=(v_auth->>'person_id')::uuid and s.app_code='results' and s.scope_type in ('class','subject') and s.class_key=r.class_key and s.scope_status='active' and (s.effective_from is null or s.effective_from<=now()) and (s.effective_until is null or s.effective_until>now()) and public.school_result_scope_context_matches(s.metadata,v_academic_session,v_term))
        or exists(select 1 from public.school_staff_class_allocations a where a.person_id=(v_auth->>'person_id')::uuid and a.class_key=r.class_key and a.academic_session=coalesce(v_academic_session,(public.school_academic_current()->>'academic_session')) and a.term_name=coalesce(v_term,(public.school_academic_current()->>'term')) and a.allocation_status='active' and (a.effective_from is null or a.effective_from<=now()) and (a.effective_until is null or a.effective_until>now()))
      )
    ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_SUBJECTS_READ', 'rows', v_rows);
  end if;

  if v_resource = 'students' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]'::jsonb) into v_rows
    from (
      select s.id, s.class_key, s.name, s.gender, s.admno, s.house, s.age, s.photo, s.created_at, s.archived, s.archived_at, s.archived_reason, s.previous_class_key, s.lifecycle_status, s.admission_date, s.admission_source, s.updated_at, s.student_number_status
      from public.students s
      where coalesce(s.archived,false)=false
        and (v_class_key is null or s.class_key=v_class_key)
        and (v_student_id is null or s.id=v_student_id)
        and (v_broad
          or exists(select 1 from public.school_staff_access_scopes x where x.person_id=(v_auth->>'person_id')::uuid and x.app_code='results' and x.scope_type in ('class','subject') and x.class_key=s.class_key and x.scope_status='active' and (x.effective_from is null or x.effective_from<=now()) and (x.effective_until is null or x.effective_until>now()) and public.school_result_scope_context_matches(x.metadata,v_academic_session,v_term))
          or exists(select 1 from public.school_staff_class_allocations a where a.person_id=(v_auth->>'person_id')::uuid and a.class_key=s.class_key and a.academic_session=coalesce(v_academic_session,(public.school_academic_current()->>'academic_session')) and a.term_name=coalesce(v_term,(public.school_academic_current()->>'term')) and a.allocation_status='active' and (a.effective_from is null or a.effective_from<=now()) and (a.effective_until is null or a.effective_until>now()))
        )
    ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_STUDENTS_READ', 'rows', v_rows);
  end if;

  if v_resource = 'scores' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.student_id, x.subject_index), '[]'::jsonb) into v_rows
    from (
      select s.id, s.student_id, s.class_key, s.subject_index, s.ca1, s.ca2, s.ca3, s.exam, s.term
      from public.scores s
      where s.class_key=v_class_key and s.academic_session=v_academic_session and s.term=v_term and (v_student_id is null or s.student_id=v_student_id) and (v_subject_index is null or s.subject_index=v_subject_index)
        and (v_broad or v_class_scope)
    ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_SCORES_READ', 'rows', v_rows);
  end if;

  if v_resource = 'traits' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.student_id, x.trait_type, x.trait_name), '[]'::jsonb) into v_rows
    from (select t.id,t.student_id,t.class_key,t.trait_type,t.trait_name,t.rating,t.academic_session,t.term from public.traits t where t.class_key=v_class_key and t.academic_session=v_academic_session and t.term=v_term and (v_student_id is null or t.student_id=v_student_id) and (v_broad or exists(select 1 from public.school_staff_access_scopes x where x.person_id=(v_auth->>'person_id')::uuid and x.app_code='results' and x.scope_type in ('class','subject') and x.class_key=t.class_key and x.scope_status='active' and (x.effective_from is null or x.effective_from<=now()) and (x.effective_until is null or x.effective_until>now()) and public.school_result_scope_context_matches(x.metadata,v_academic_session,v_term))) ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_TRAITS_READ', 'rows', v_rows);
  end if;

  if v_resource = 'remarks' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.student_id), '[]'::jsonb) into v_rows
    from (select r.id,r.student_id,r.class_key,r.academic,r.form_master,r.principal,r.days_opened,r.days_present,r.academic_session,r.term from public.remarks r where r.class_key=v_class_key and r.academic_session=v_academic_session and r.term=v_term and (v_student_id is null or r.student_id=v_student_id) and (v_broad or exists(select 1 from public.school_staff_access_scopes x where x.person_id=(v_auth->>'person_id')::uuid and x.app_code='results' and x.scope_type in ('class','subject') and x.class_key=r.class_key and x.scope_status='active' and (x.effective_from is null or x.effective_from<=now()) and (x.effective_until is null or x.effective_until>now()) and public.school_result_scope_context_matches(x.metadata,v_academic_session,v_term))) ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_REMARKS_READ', 'rows', v_rows);
  end if;

  if v_resource = 'fees' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.student_id), '[]'::jsonb) into v_rows
    from (select f.id,f.student_id,f.class_key,f.total,f.paid,f.debt,f.next_term,f.resume_date,f.academic_session,f.term from public.fees f where f.class_key=v_class_key and f.academic_session=v_academic_session and f.term=v_term and (v_student_id is null or f.student_id=v_student_id) and (v_broad or exists(select 1 from public.school_staff_access_scopes x where x.person_id=(v_auth->>'person_id')::uuid and x.app_code='results' and x.scope_type in ('class','subject') and x.class_key=f.class_key and x.scope_status='active' and (x.effective_from is null or x.effective_from<=now()) and (x.effective_until is null or x.effective_until>now()) and public.school_result_scope_context_matches(x.metadata,v_academic_session,v_term))) ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_FEES_READ', 'rows', v_rows);
  end if;

  if v_resource = 'published_subjects' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.subject_index), '[]'::jsonb) into v_rows
    from (select p.id,p.class_key,p.academic_session,p.term,p.subject_index,p.published_at from public.published_subjects p where p.class_key=v_class_key and p.academic_session=v_academic_session and p.term=v_term and (v_subject_index is null or p.subject_index=v_subject_index) and (v_broad or v_class_scope) ) x;
    return jsonb_build_object('ok', true, 'code', 'RESULT_PUBLISHED_SUBJECTS_READ', 'rows', v_rows);
  end if;

  if v_resource = 'result_summary' then
    select jsonb_build_object('students', coalesce((select jsonb_agg(to_jsonb(s) order by s.name) from public.students s where s.class_key=v_class_key and not coalesce(s.archived,false) and (v_broad or v_class_scope)), '[]'::jsonb), 'scores', coalesce((select jsonb_agg(to_jsonb(s)) from public.scores s where s.class_key=v_class_key and s.academic_session=v_academic_session and s.term=v_term and (v_broad or v_class_scope)), '[]'::jsonb)) into v_rows;
    return jsonb_build_object('ok', true, 'code', 'RESULT_SUMMARY_READ', 'summary', v_rows);
  end if;

  if v_resource = 'report_card' then
    return jsonb_build_object('ok', true, 'code', 'RESULT_REPORT_CARD_READ', 'student_id', v_student_id, 'class_key', v_class_key, 'term', v_term, 'academic_session', v_academic_session);
  end if;

  return jsonb_build_object('ok', false, 'code', 'RESULT_READ_RESOURCE_NOT_ALLOWED');
end;
$function$
;


CREATE OR REPLACE FUNCTION public.school_result_authorize(p_session_id uuid, p_session_secret text, p_action text, p_class_key text DEFAULT NULL::text, p_subject_index integer DEFAULT NULL::integer, p_academic_session text DEFAULT NULL::text, p_term text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'extensions', 'public'
AS $function$
declare
  v_session jsonb;
  v_identity jsonb;
  v_person_id uuid;
  v_identity_account_id uuid;
  v_permissions text[];
  v_access_role text;
  v_action text := lower(trim(coalesce(p_action, '')));
  v_requires_scope boolean := false;
  v_broad_access boolean := false;
  v_class_scope boolean := false;
  v_subject_scope boolean := false;
  v_context_required boolean := false;
  v_current jsonb;
  v_write_gate jsonb;
  v_operating_mode text := 'read_only';
  v_hold_exempt boolean := false;
  v_write_enabled boolean := false;
  v_can_write boolean := false;
  v_entry_action boolean := false;
  v_scoped_freeze boolean := false;
begin
  v_session := public.school_identity_session_validate(p_session_id, p_session_secret, 'results');
  if coalesce((v_session ->> 'ok')::boolean, false) is not true then
    return v_session;
  end if;

  v_person_id := (v_session ->> 'person_id')::uuid;
  v_identity_account_id := (v_session ->> 'identity_account_id')::uuid;
  v_permissions := coalesce(array(select jsonb_array_elements_text(v_session -> 'permissions')), array[]::text[]);
  v_access_role := v_session ->> 'access_role';
  
  v_identity := public.school_result_identity_resolve(v_person_id, v_identity_account_id);
  if coalesce((v_identity ->> 'ok')::boolean, false) is not true then
    return v_identity;
  end if;

  select operating_mode into v_operating_mode
  from public.school_module_operating_controls
  where app_code = 'results';
  v_operating_mode := coalesce(v_operating_mode, 'read_only');
  v_hold_exempt := wts_internal.school_registry_is_protected_actor(v_person_id);

  v_entry_action := v_action in (
    'scores.enter', 'smart.sheet.create', 'smart.scores.commit',
    'traits.enter', 'remarks.enter', 'fees.update'
  );
  
  v_write_enabled := v_hold_exempt
    or public.school_result_permission_allowed(v_permissions, 'results.manage')
    or public.school_result_write_enabled(v_person_id);

  -- Scoped write freeze: a class/subject-level override beats the registry default, for everyone.
  if nullif(btrim(coalesce(p_class_key, '')), '') is not null then
    if coalesce(
         (public.school_result_settings_effective(v_person_id, p_class_key, p_subject_index, 'results')
            -> 'effective' ->> 'write.entry_enabled')::boolean,
         v_write_enabled
       ) is not true then
      v_write_enabled := false;
      v_scoped_freeze := true;
    end if;
  end if;
  
  v_can_write := v_write_enabled and (
    public.school_result_permission_allowed(v_permissions, 'scores.enter')
    or public.school_result_permission_allowed(v_permissions, 'results.manage')
  );

  if not v_can_write then
    v_permissions := array(
      select distinct x.permission
      from unnest(v_permissions) as x(permission)
      where x.permission not in (
        'scores.enter', 'result_entry.create', 'result_entry.edit',
        'result_entry.submit', 'traits.enter', 'remarks.enter', 'fees.update'
      )
    );
  end if;

  if v_scoped_freeze and v_entry_action then
    return jsonb_build_object(
      'ok', false,
      'code', 'RESULT_SCOPED_WRITE_FROZEN',
      'read_only', true,
      'reason', 'A scoped result settings override has frozen entry for this class or subject.'
    );
  end if;

  if v_action = 'identity.context' then
    return jsonb_build_object(
      'ok', true,
      'code', 'RESULT_AUTHORIZED',
      'person_id', v_person_id,
      'identity_account_id', v_identity_account_id,
      'access_role', v_access_role,
      'permissions', v_permissions,
      'result_user', v_identity -> 'result_user',
      'staff', v_identity -> 'staff',
      'expires_at', v_session -> 'expires_at',
      'operating_mode', v_operating_mode,
      'read_only', not v_can_write,
      'result_write_enabled', v_can_write
    );
  end if;

  if v_entry_action and not v_can_write then
    return jsonb_build_object(
      'ok', false,
      'code', 'RESULT_STAFF_WRITE_DISABLED',
      'operating_mode', v_operating_mode,
      'result_write_enabled', false
    );
  end if;

  if not public.school_result_permission_allowed(v_permissions, v_action) then
    return jsonb_build_object(
      'ok', false,
      'code', 'RESULT_PERMISSION_DENIED',
      'required_permission', v_action
    );
  end if;

  v_broad_access := public.school_result_permission_allowed(v_permissions, 'results.manage')
    or (
      v_can_write
      and coalesce((
        select write_scope
        from public.school_result_staff_write_access
        where app_code = 'results' and person_id = v_person_id
      ), 'default') = 'override'
    );

  v_requires_scope := v_action in (
    'scores.enter', 'traits.enter', 'remarks.enter', 'results.view_assigned',
    'results.review', 'results.approve', 'results.publish', 'results.unpublish',
    'report_cards.generate', 'results.export'
  );

  if v_action = 'scores.enter' and p_subject_index is null then
    return jsonb_build_object('ok', false, 'code', 'RESULT_SUBJECT_SCOPE_REQUIRED');
  end if;

  if v_requires_scope and not v_broad_access then
    if nullif(trim(coalesce(p_class_key, '')), '') is null then
      return jsonb_build_object('ok', false, 'code', 'RESULT_CLASS_SCOPE_REQUIRED');
    end if;

    select exists(
      select 1
      from public.school_staff_access_scopes s
      where s.person_id = v_person_id
        and s.app_code = 'results'
        and s.scope_type in ('class', 'subject')
        and s.class_key = trim(p_class_key)
        and s.scope_status = 'active'
        and (s.effective_from is null or s.effective_from <= now())
        and (s.effective_until is null or s.effective_until > now())
        and public.school_result_scope_context_matches(s.metadata, p_academic_session, p_term)
    )
    or (v_action = 'results.view_assigned' and exists(
      select 1 from public.school_staff_class_allocations a
      where a.person_id = v_person_id
        and a.class_key = trim(p_class_key)
        and a.academic_session = coalesce(p_academic_session, public.school_academic_current()->>'academic_session')
        and a.term_name = coalesce(p_term, public.school_academic_current()->>'term')
        and a.allocation_status = 'active'
        and (a.effective_from is null or a.effective_from <= now())
        and (a.effective_until is null or a.effective_until > now())
    )) into v_class_scope;

    if not v_class_scope then
      return jsonb_build_object('ok', false, 'code', 'RESULT_CLASS_SCOPE_DENIED');
    end if;

    if p_subject_index is not null and v_action <> 'results.view_assigned' then
      select exists(
        select 1
        from public.school_staff_access_scopes s
        where s.person_id = v_person_id
          and s.app_code = 'results'
          and s.scope_type = 'subject'
          and s.class_key = trim(p_class_key)
          and s.subject_index = p_subject_index
          and s.scope_status = 'active'
          and (s.effective_from is null or s.effective_from <= now())
          and (s.effective_until is null or s.effective_until > now())
          and public.school_result_scope_context_matches(s.metadata, p_academic_session, p_term)
      ) into v_subject_scope;

      if not v_subject_scope then
        return jsonb_build_object('ok', false, 'code', 'RESULT_SUBJECT_SCOPE_DENIED');
      end if;
    end if;
  end if;

  v_context_required := v_entry_action or v_action in (
    'report_cards.generate', 'results.review', 'results.approve',
    'results.publish', 'results.unpublish'
  );

  if v_context_required then
    v_current := public.school_academic_current();
    if nullif(trim(coalesce(p_academic_session, '')), '') is null
       or nullif(trim(coalesce(p_term, '')), '') is null then
      return jsonb_build_object('ok', false, 'code', 'RESULT_CONTEXT_REQUIRED');
    end if;

    if p_academic_session != (v_current ->> 'academic_session')
       or p_term != (v_current ->> 'term') then
      return jsonb_build_object('ok', false, 'code', 'RESULT_HISTORICAL_ENTRY_DENIED');
    end if;

    if v_entry_action then
      v_write_gate := public.school_result_write_gate_check(v_operating_mode, v_hold_exempt);
      if coalesce((v_write_gate ->> 'ok')::boolean, false) is not true then
        return v_write_gate;
      end if;

      v_write_gate := public.school_academic_term_write_gate(trim(p_academic_session), trim(p_term));
      if coalesce((v_write_gate ->> 'ok')::boolean, false) is not true then
        return jsonb_build_object(
          'ok', false,
          'code', 'RESULT_ACADEMIC_TERM_READ_ONLY',
          'term_status', v_write_gate ->> 'term_status'
        );
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', 'RESULT_AUTHORIZED',
    'person_id', v_person_id,
    'broad_access', v_broad_access,
    'class_scope', v_class_scope,
    'subject_scope', v_subject_scope,
    'operating_mode', v_operating_mode,
    'read_only', not v_can_write,
    'result_write_enabled', v_can_write
  );
end;
$function$
;
