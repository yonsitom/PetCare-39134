-- ============================================================
--  PETCARE - AGENDA DE CITAS: DURACIÓN Y CUPOS  (PROPUESTA)
--  Revisar antes de ejecutar: SQL Editor -> New query -> Run
-- ============================================================
--
--  1. La tabla tipos_actividad YA EXISTE (tipo_id, codigo, nombre).
--     En vez de crear otra tabla se le agregan dos columnas:
--       - duracion_minutos : cuánto dura la actividad.
--       - max_simultaneas  : cuántas citas con esa actividad pueden
--                            atenderse al mismo tiempo.
--  2. La tabla citas guarda inicio y fin:
--       - hora_cita (ya existe)          = inicio
--       - duracion_estimada_minutos      = duración total de la cita
--       - hora_fin (nueva)               = hora_cita + duración
--     hora_fin la calcula la base de datos sola (trigger), así no
--     hay que tocar la función programar_cita_con_actividades_v2.
--  3. Configuración general de la agenda (horario y cupo total)
--     en una tabla de una sola fila, para cambiarla sin tocar código.
--
--  Es seguro ejecutarlo más de una vez.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Duración y máximo por tipo de actividad
-- ------------------------------------------------------------
ALTER TABLE tipos_actividad
  ADD COLUMN IF NOT EXISTS duracion_minutos integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS max_simultaneas  integer NOT NULL DEFAULT 3;

ALTER TABLE tipos_actividad
  DROP CONSTRAINT IF EXISTS tipos_actividad_duracion_check,
  DROP CONSTRAINT IF EXISTS tipos_actividad_max_check;

ALTER TABLE tipos_actividad
  ADD CONSTRAINT tipos_actividad_duracion_check
    CHECK (duracion_minutos BETWEEN 5 AND 600),
  ADD CONSTRAINT tipos_actividad_max_check
    CHECK (max_simultaneas BETWEEN 1 AND 10);

-- Valores iniciales (ajustables cuando quieran).
-- Se compara sin tildes ni mayúsculas por si el código está escrito distinto.
UPDATE tipos_actividad SET duracion_minutos = 15,  max_simultaneas = 3
  WHERE upper(translate(codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE 'VACUNA%';
UPDATE tipos_actividad SET duracion_minutos = 15,  max_simultaneas = 3
  WHERE upper(translate(codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE 'MEDICA%';
UPDATE tipos_actividad SET duracion_minutos = 30,  max_simultaneas = 3
  WHERE upper(translate(codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE 'CONSULTA%';
UPDATE tipos_actividad SET duracion_minutos = 45,  max_simultaneas = 1
  WHERE upper(translate(codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE 'ECOGRAF%';
UPDATE tipos_actividad SET duracion_minutos = 120, max_simultaneas = 1
  WHERE upper(translate(codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou')) LIKE 'ESTERILIZ%';

-- ------------------------------------------------------------
-- 2. Configuración general de la agenda (una sola fila)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS configuracion_agenda (
  id               smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hora_apertura    time     NOT NULL DEFAULT '08:00',
  hora_cierre      time     NOT NULL DEFAULT '18:00',
  capacidad_total  integer  NOT NULL DEFAULT 3 CHECK (capacidad_total BETWEEN 1 AND 20),
  intervalo_minutos integer NOT NULL DEFAULT 15 CHECK (intervalo_minutos IN (5, 10, 15, 20, 30, 60)),
  CHECK (hora_cierre > hora_apertura)
);

INSERT INTO configuracion_agenda (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE configuracion_agenda ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS configuracion_agenda_lectura ON configuracion_agenda;
CREATE POLICY configuracion_agenda_lectura
  ON configuracion_agenda FOR SELECT
  TO authenticated
  USING (true);

-- ------------------------------------------------------------
-- 3. Inicio y fin de cada cita
-- ------------------------------------------------------------
ALTER TABLE citas
  ADD COLUMN IF NOT EXISTS duracion_estimada_minutos integer,
  ADD COLUMN IF NOT EXISTS hora_fin time;

-- Calcula hora_fin = hora_cita + duración al insertar o editar.
CREATE OR REPLACE FUNCTION citas_calcular_hora_fin()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.hora_cita IS NOT NULL THEN
    NEW.hora_fin := NEW.hora_cita
      + make_interval(mins => COALESCE(NEW.duracion_estimada_minutos, 30));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_citas_hora_fin ON citas;
CREATE TRIGGER trg_citas_hora_fin
  BEFORE INSERT OR UPDATE OF hora_cita, duracion_estimada_minutos
  ON citas
  FOR EACH ROW
  EXECUTE FUNCTION citas_calcular_hora_fin();

-- Completa la duración de las citas que ya existen: suma la
-- duración de sus actividades vigentes (mínimo 15 min).
UPDATE citas c
SET duracion_estimada_minutos = sub.total
FROM (
  SELECT dc.cita_id,
         GREATEST(15, SUM(COALESCE(t.duracion_minutos, 30)))::int AS total
  FROM detalle_cita dc
  JOIN actividades a ON a.actividad_id = dc.actividad_id
  LEFT JOIN tipos_actividad t
    ON upper(translate(t.codigo, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
     = upper(translate(a.tipo,   'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
    OR upper(translate(t.nombre, 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
     = upper(translate(a.tipo,   'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'))
  WHERE dc.estado_relacion = 'Vigente'
  GROUP BY dc.cita_id
) sub
WHERE c.cita_id = sub.cita_id
  AND c.duracion_estimada_minutos IS NULL;

-- Las que no tienen actividades quedan con 30 min; el UPDATE
-- dispara el trigger y llena hora_fin en todas.
UPDATE citas
SET duracion_estimada_minutos = COALESCE(duracion_estimada_minutos, 30)
WHERE duracion_estimada_minutos IS NULL OR hora_fin IS NULL;

-- Índice para buscar rápido las citas de un día.
CREATE INDEX IF NOT EXISTS idx_citas_fecha_estado
  ON citas (fecha_programada, estado);

-- ------------------------------------------------------------
-- 4. Comprobación (opcional)
-- ------------------------------------------------------------
SELECT codigo, nombre, duracion_minutos, max_simultaneas
FROM tipos_actividad
ORDER BY tipo_id;

SELECT * FROM configuracion_agenda;

SELECT cita_id, fecha_programada, hora_cita, duracion_estimada_minutos, hora_fin, estado
FROM citas
ORDER BY fecha_programada DESC, hora_cita
LIMIT 10;
