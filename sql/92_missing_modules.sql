-- ============================================================================
-- 92_missing_modules.sql
-- Three screens are in the left navigation but were never registered in
-- sec_module: Integration 360 - Admin (i360admin), Cyber Security 360
-- (cyber360) and Code Review 360 (codereview). Under enforcement a module
-- that is not registered cannot be granted, and even a security
-- administrator is shown "You do not have access to this module" when the
-- link is followed. Registering them makes the grant possible; it grants
-- nothing by itself (an administrator sees every registered module).
-- Idempotent: MERGE by module_key, re-runnable.
-- ============================================================================
DECLARE e_no_table EXCEPTION; PRAGMA EXCEPTION_INIT(e_no_table, -942);
BEGIN
  EXECUTE IMMEDIATE q'[
    MERGE INTO sec_module t USING (
      SELECT 'i360admin' k, 'Integration 360 - Admin' n, 'Operate' g,
             'Connectors of the Integration 360 service: the store, the hub schemas, Airflow, dbt artifacts, the gateway and the listener' d, 'N' o, 57 s FROM dual
      UNION ALL SELECT 'cyber360', 'Cyber Security 360', 'Govern',
             'Security posture of the hub: findings, controls and their evidence', 'N', 58 FROM dual
      UNION ALL SELECT 'codereview', 'Code Review 360', 'Build',
             'Code review findings across the hub repositories', 'N', 74 FROM dual) s
    ON (t.module_key = s.k)
    WHEN MATCHED THEN UPDATE SET t.module_name = s.n, t.nav_group = s.g
    WHEN NOT MATCHED THEN INSERT (module_key, module_name, nav_group, description, open_to_all, sort_order)
      VALUES (s.k, s.n, s.g, s.d, s.o, s.s)]';
EXCEPTION WHEN e_no_table THEN NULL;
END;
/
COMMIT;
