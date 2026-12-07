-- PetCare: consultas de verificación de RLS, privilegios y helpers.
-- Solo lectura. Ejecutar después de 01_seguridad_ps01_ps02.sql.
-- Guardar capturas de los resultados reales para el Anexo A.

-- 1. Todas las tablas públicas deben tener RLS activo y al menos una política.
SELECT
  c.relname AS tabla,
  c.relrowsecurity AS rls_activo,
  count(p.policyname) AS cantidad_politicas
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_policies p
  ON p.schemaname = n.nspname AND p.tablename = c.relname
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
GROUP BY c.relname, c.relrowsecurity
ORDER BY c.relrowsecurity, c.relname;

-- 2. Inventario de políticas activas. Revisar que anon no aparezca como rol.
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 3. anon no debe tener permisos de tabla sobre el esquema public.
-- Resultado esperado: 0 filas.
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'anon'
ORDER BY table_name, privilege_type;

-- 4. El cliente autenticado puede consultar el historial, pero no escribirlo.
-- Esperado: puede_leer_historial = true; INSERT/UPDATE/DELETE = false.
SELECT
  has_table_privilege('authenticated', 'public.historial_cambios', 'SELECT') AS puede_leer_historial,
  has_table_privilege('authenticated', 'public.historial_cambios', 'INSERT') AS puede_insertar_historial,
  has_table_privilege('authenticated', 'public.historial_cambios', 'UPDATE') AS puede_actualizar_historial,
  has_table_privilege('authenticated', 'public.historial_cambios', 'DELETE') AS puede_borrar_historial;

-- 5. Debe existir una sola función para identificar al personal activo.
-- Esperado: existe_es_personal_petcare = true y funcion_duplicada = false.
SELECT
  to_regprocedure('public.es_personal_petcare()') IS NOT NULL AS existe_es_personal_petcare,
  to_regprocedure('public.es_usuario_activo()') IS NOT NULL AS funcion_duplicada_es_usuario_activo;

-- 6. Confirmar que las funciones de autorización no se ejecutan como anon.
SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE specific_schema = 'public'
  AND routine_name IN ('es_personal_petcare', 'es_administrador')
ORDER BY routine_name, grantee;
