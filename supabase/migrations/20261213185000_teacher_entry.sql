DO $migration$
DECLARE f text; g text; h text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT f FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='school_result_authorize';
 SELECT pg_get_functiondef(oid) INTO STRICT g FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='school_result_settings_effective';
 SELECT pg_get_functiondef(oid) INTO STRICT h FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='school_result_staff_write_access_read';
 IF md5(f)<>'5b9e5cecb22d663abfa9243c2c398413' OR md5(g)<>'4352403286bf3bd6af688e2fff927a2a' OR md5(h)<>'bce76c3d556e78591db5c237b1dc8d10' THEN RAISE EXCEPTION 'Results definition drift'; END IF;
 f:=replace(f,'  v_teacher_export := v_teacher_read;',$s$  v_teacher_export := v_teacher_read;
  v_teacher := v_teacher or v_teacher_read;
  if v_teacher_read and v_action='scores.enter' and exists(
    select 1 from public.school_access_grants g join public.staff_attendance_profiles s on s.central_person_id=g.person_id
    where g.person_id=v_person_id and g.app_code='results' and g.grant_status='active'
      and (g.valid_from is null or g.valid_from<=now()) and (g.valid_until is null or g.valid_until>now())
      and s.registration_status='active' and s.employment_status='active' and lower(trim(coalesce(s.designation,'')))='teacher'
      and public.school_result_permission_allowed(g.permissions,'results.view_assigned')) then
    v_permissions:=array_append(v_permissions,'scores.enter');
  end if;$s$);
 f:=replace(f,'      ) into v_subject_scope;',$s$      ) or (v_teacher_read and v_action='scores.enter' and exists(
        select 1 from public.school_staff_class_allocations a
        where a.person_id=v_person_id and a.class_key=trim(p_class_key) and a.responsibility='class_teacher'
          and a.allocation_status='active' and a.academic_session=p_academic_session and a.term_name=p_term
          and (a.effective_from is null or a.effective_from<=now()) and (a.effective_until is null or a.effective_until>now())
          and exists(select 1 from public.school_staff_access_scopes s where s.person_id=a.person_id and s.class_key=a.class_key
            and s.app_code='results' and s.scope_type='class' and s.scope_status='active'
            and (s.effective_from is null or s.effective_from<=now()) and (s.effective_until is null or s.effective_until>now())
            and public.school_result_scope_context_matches(s.metadata,p_academic_session,p_term))
      )) into v_subject_scope;$s$);
 f:=replace(f,'  v_context_required := v_entry_action',$s$  if v_teacher_read and v_action in ('scores.enter','smart.sheet.create','smart.scores.commit') and exists(
    select 1 from public.published_subjects ps where ps.class_key=trim(p_class_key) and ps.subject_index=p_subject_index
    and ps.academic_session=trim(p_academic_session) and ps.term=trim(p_term)) then
    return jsonb_build_object('ok',false,'code','RESULT_SUBJECT_PUBLISHED','result_write_enabled',false);
  end if;
  v_context_required := v_entry_action$s$);
 g:=replace(g,'  if v_app=''results'' and v_teacher then v_write := false; end if;',$s$  if v_app='results' then
    if v_management then v_write:=true;
    elsif v_teacher or (not wts_internal.school_registry_is_protected_actor(p_person_id) and exists(
      select 1 from public.staff_attendance_profiles s where s.central_person_id=p_person_id and s.registration_status='active'
      and s.employment_status='active' and lower(trim(coalesce(s.designation,'')))='teacher')) then v_write:=false;
    end if;
  end if;$s$);
 h:=replace(h,chr(13),'');
 h:=split_part(h,'  select to_jsonb(p) into v_policy',1)||$s$  return (with staff as (
    select g.person_id,p.full_name,s.staff_number,s.designation,p.metadata->>'primary_role' registry_role,
      g.access_role,g.permissions,coalesce(a.write_enabled and a.updated_by is not null,false) individual_grant,a.write_scope,
      (g.access_role in ('teacher','results_teacher') or (lower(trim(coalesce(s.designation,'')))='teacher' and public.school_result_permission_allowed(g.permissions,'results.view_assigned')))
        and not public.school_result_permission_allowed(g.permissions,'results.manage') and not wts_internal.school_registry_is_protected_actor(g.person_id) as teacher
    from public.school_access_grants g join public.school_people p on p.id=g.person_id and p.person_status='active'
    left join public.staff_attendance_profiles s on s.central_person_id=p.id and s.registration_status='active' and s.employment_status='active'
    left join public.school_result_staff_write_access a on a.person_id=p.id and a.app_code='results'
    where g.app_code='results' and g.grant_status='active' and (g.valid_from is null or g.valid_from<=now()) and (g.valid_until is null or g.valid_until>now())
  ), available as (
    select distinct s.person_id,c.class_key,c.subject_index from staff u join public.school_staff_access_scopes s on u.person_id=s.person_id
    join public.result_subject_catalog c on c.class_key=s.class_key and c.active
    join public.school_academic_terms t on t.is_current and t.term_status='open'
    where u.teacher and s.app_code='results' and s.scope_status='active' and (s.effective_from is null or s.effective_from<=now()) and (s.effective_until is null or s.effective_until>now())
      and public.school_result_scope_context_matches(s.metadata,t.academic_session,t.term_name)
      and exists(select 1 from public.school_module_operating_controls where app_code='results' and operating_mode in ('active','pilot'))
      and ((s.scope_type='subject' and s.subject_index=c.subject_index) or (s.scope_type='class' and exists(
        select 1 from public.school_staff_class_allocations a where a.person_id=u.person_id and a.class_key=c.class_key and a.responsibility='class_teacher'
        and a.allocation_status='active' and a.academic_session=t.academic_session and a.term_name=t.term_name
        and (a.effective_from is null or a.effective_from<=now()) and (a.effective_until is null or a.effective_until>now()))))
      and not exists(select 1 from public.published_subjects ps where ps.class_key=c.class_key and ps.subject_index=c.subject_index and ps.academic_session=t.academic_session and ps.term=t.term_name)
  ), opened as (
    select x.person_id,count(*) n from available x join staff u using(person_id)
    where u.individual_grant or (public.school_result_settings_effective(x.person_id,x.class_key,x.subject_index,'results')->'effective'->>'write.entry_enabled')::boolean
    group by x.person_id
  ) select jsonb_build_object('ok',true,'code','RESULT_STAFF_WRITE_ACCESS_LOADED','policy',jsonb_build_object('default_write_enabled',false),
    'rows',coalesce(jsonb_agg((to_jsonb(u)-'permissions')||jsonb_build_object('results_access',true,'has_override',u.individual_grant,
      'eligible_for_score_entry',u.teacher or public.school_result_permission_allowed(u.permissions,'scores.enter'),
      'open_sheets',coalesce(o.n,0),'write_enabled',case when u.teacher then coalesce(o.n,0)>0 else public.school_result_write_enabled(u.person_id) or public.school_result_permission_allowed(u.permissions,'results.manage') end)
      order by u.full_name),'[]'::jsonb)) from staff u left join opened o using(person_id));
end;
$function$
$s$;
 EXECUTE g;
 EXECUTE f;
 EXECUTE h;
 UPDATE public.school_result_write_policies SET default_write_enabled=false,updated_at=now() WHERE app_code='results' AND default_write_enabled=true;
END;
$migration$;
