-- ============================================================
--  PETCARE - ESTADOS DE CITAS
--  Ejecutar UNA VEZ en Supabase: SQL Editor -> New query -> Run
-- ============================================================
--
--  Agrega los estados "Realizada" y "No realizada" a la tabla
--  citas, para que el modulo de Citas pueda cerrarlas y
--  sincronizar las actividades del modulo de Atenciones.
--
--  La columna citas.estado tiene una restriccion CHECK que hoy
--  solo acepta: Programada, Confirmada, Cancelada.
--  Este script la reemplaza para aceptar tambien los dos nuevos.
--
--  Es seguro ejecutarlo mas de una vez.
-- ============================================================

-- 1. Quitar la restriccion anterior (cualquiera sea su nombre).
DO $$
DECLARE
  nombre_restriccion text;
BEGIN
  SELECT con.conname
    INTO nombre_restriccion
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  WHERE rel.relname = 'citas'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%estado%';

  IF nombre_restriccion IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE citas DROP CONSTRAINT %I',
      nombre_restriccion
    );
  END IF;
END $$;

-- 2. Crear la nueva restriccion con los cinco estados.
ALTER TABLE citas
  ADD CONSTRAINT citas_estado_check
  CHECK (estado IN (
    'Programada',
    'Confirmada',
    'Realizada',
    'No realizada',
    'Cancelada'
  ));

-- 3. Comprobacion rapida (opcional).
--    Debe devolver la definicion con los cinco estados.
SELECT pg_get_constraintdef(con.oid) AS definicion
FROM pg_constraint con
JOIN pg_class rel ON rel.oid = con.conrelid
WHERE rel.relname = 'citas'
  AND con.conname = 'citas_estado_check';

-- ============================================================
--  NOTA: si citas.estado fuera un tipo ENUM en vez de texto con
--  CHECK, usa en su lugar estas dos lineas (una por estado):
--
--    ALTER TYPE nombre_del_enum ADD VALUE IF NOT EXISTS 'Realizada';
--    ALTER TYPE nombre_del_enum ADD VALUE IF NOT EXISTS 'No realizada';
--
--  (reemplaza nombre_del_enum por el tipo real de la columna).
-- ============================================================
