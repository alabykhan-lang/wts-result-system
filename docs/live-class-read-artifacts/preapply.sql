-- SELECT only. Run on exact project wuftzyeajmsxdrbwaawl before separately authorized apply.
-- Expect exactly two rows, each baseline_matches=true; unexpected overloads fail.
WITH expected(name, definition_md5, owner, acl) AS (VALUES
('school_result_authorize','c80d56fe720e93d9a058b3735f1744e1','postgres','{postgres=X/postgres,service_role=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
('school_result_history_read','c84d690f13a25cd21682c391aa1d8c81','postgres','{postgres=X/postgres,anon=X/postgres,service_role=X/postgres,authenticated=X/postgres}')
), live AS (
 SELECT p.proname AS name, p.oid::regprocedure::text AS identity,
 pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
 pg_catalog.pg_get_userbyid(p.proowner) AS owner, p.proacl::text AS acl,
 pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid)) AS definition_md5
 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN (SELECT name FROM expected)
)
SELECT l.*, e.name IS NOT NULL AND l.definition_md5=e.definition_md5
 AND l.owner=e.owner AND l.acl IS NOT DISTINCT FROM e.acl
 AND count(*) OVER (PARTITION BY l.name)=1 AS baseline_matches
FROM live l FULL JOIN expected e ON e.name=l.name ORDER BY l.name;
