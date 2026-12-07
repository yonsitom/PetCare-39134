-- Genera sentencias GRANT para membresías de roles de aplicación.
-- Supabase administra anon, authenticated y service_role; no se exportan
-- contraseñas ni se intenta recrear roles reservados de la plataforma.
SELECT '-- PetCare: membresías de roles de aplicación (sin contraseñas).';

SELECT format(
  'GRANT %I TO %I%s;',
  rol_concedido.rolname,
  miembro.rolname,
  CASE WHEN membresia.admin_option THEN ' WITH ADMIN OPTION' ELSE '' END
)
FROM pg_auth_members membresia
JOIN pg_roles rol_concedido ON rol_concedido.oid = membresia.roleid
JOIN pg_roles miembro ON miembro.oid = membresia.member
WHERE rol_concedido.rolname IN ('anon', 'authenticated', 'service_role')
  AND miembro.rolname NOT LIKE 'pg_%'
ORDER BY rol_concedido.rolname, miembro.rolname;
