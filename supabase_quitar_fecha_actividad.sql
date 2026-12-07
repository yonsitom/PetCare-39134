-- ============================================================
--  PETCARE - LA ACTIVIDAD YA NO TIENE FECHA PROPIA  (PROPUESTA)
--  Revisar antes de ejecutar: SQL Editor -> New query -> Run
-- ============================================================
--
--  La app ya no envía ni lee actividades.fecha_prevista: la fecha
--  de cada actividad es la de su cita (módulo Citas).
--
--  ¿Hace falta migrar? SÍ, al menos el paso 1:
--   - Si la columna es NOT NULL o tiene un CHECK de fecha, los
--     registros nuevos fallarían al guardarse sin ella.
--   - Las funciones registrar_vacunacion_actividad y
--     registrar_posologia_actividad tienen el parámetro
--     p_fecha_prevista en su firma; la app lo manda vacío (NULL)
--     porque quitarlo de la llamada haría que Supabase no las
--     encuentre. El paso 2 muestra si alguna función todavía
--     EXIGE esa fecha.
--
--  NO se borra la columna: los datos antiguos se conservan y las
--  funciones existentes siguen compilando. Se puede borrar más
--  adelante (paso 3), cuando ya no la use ninguna función.
-- ============================================================

-- 1. La columna deja de ser obligatoria y se quitan sus CHECK.
ALTER TABLE actividades
  ALTER COLUMN fecha_prevista DROP NOT NULL,
  ALTER COLUMN fecha_prevista DROP DEFAULT;

DO $$
DECLARE
  restriccion record;
BEGIN
  FOR restriccion IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'actividades'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%fecha_prevista%'
  LOOP
    EXECUTE format('ALTER TABLE actividades DROP CONSTRAINT %I', restriccion.conname);
  END LOOP;
END $$;

-- 2. Diagnóstico: funciones y triggers que todavía mencionan la
--    columna. Si alguna VALIDA la fecha (por ejemplo
--    "IF p_fecha_prevista IS NULL THEN RAISE ..."), envíame su
--    definición (columna "definicion") y la ajusto.
SELECT p.proname AS funcion,
       pg_get_functiondef(p.oid) AS definicion
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND pg_get_functiondef(p.oid) ILIKE '%fecha_prevista%';

-- 3. (MÁS ADELANTE, opcional) Cuando el paso 2 ya no devuelva
--    funciones que la usen, se puede eliminar la columna:
--
--    ALTER TABLE actividades DROP COLUMN fecha_prevista;
