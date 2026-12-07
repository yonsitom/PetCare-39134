-- ============================================================
--  PETCARE - EVOLUCIONES + CORRECCIONES DE CITAS
--  Supabase -> SQL Editor -> New query -> pegar TODO -> Run
--  Es seguro ejecutarlo más de una vez.
-- ============================================================
--
--  Requisito: ya ejecutado supabase_estados_citas.sql (estados
--  Realizada / No realizada en citas).
--
--  1. Tabla evoluciones (+ RLS para Administrador y Asistente).
--  2. Función registrar_evolucion_actividades: guarda la
--     evolución y marca la(s) actividad(es) como realizada(s) en
--     UNA transacción. Si algo falla, nada queda guardado (si se
--     cancela el formulario, la actividad sigue Pendiente).
--  3. citas.motivo_no_realizada (obligatorio en "No realizada").
--  4. Regla en la base: una cita no puede quedar Realizada /
--     No realizada sin actividades vinculadas.
--  5. Corrección de las citas realizadas que quedaron sin
--     actividades (vincula las que se pueden identificar).
-- ============================================================


-- ------------------------------------------------------------
-- 0. ¿Quién es personal de PetCare? (Administrador o Asistente,
--    con cuenta activa). Se usa en las políticas RLS.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.es_personal_petcare()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.perfiles p
    WHERE p.perfil_id = auth.uid()
      AND lower(coalesce(p.rol, '')) IN ('administrador', 'asistente')
      AND p.estado_cuenta = 'Activo'
  );
$$;

REVOKE ALL ON FUNCTION public.es_personal_petcare() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_personal_petcare() TO authenticated;


-- ------------------------------------------------------------
-- 1. TABLA EVOLUCIONES
--    Los tipos de las FK se toman de las tablas reales.
--    mascota_id = numero_historia (la clave de mascotas en PetCare).
-- ------------------------------------------------------------
DO $$
DECLARE
  t_atencion  text;
  t_actividad text;
  t_mascota   text;
BEGIN
  SELECT format_type(atttypid, atttypmod) INTO t_atencion
  FROM pg_attribute WHERE attrelid = 'public.atenciones'::regclass
    AND attname = 'atencion_id' AND NOT attisdropped;

  SELECT format_type(atttypid, atttypmod) INTO t_actividad
  FROM pg_attribute WHERE attrelid = 'public.actividades'::regclass
    AND attname = 'actividad_id' AND NOT attisdropped;

  SELECT format_type(atttypid, atttypmod) INTO t_mascota
  FROM pg_attribute WHERE attrelid = 'public.mascotas'::regclass
    AND attname = 'numero_historia' AND NOT attisdropped;

  EXECUTE format($sql$
    CREATE TABLE IF NOT EXISTS public.evoluciones (
      id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      atencion_id      %s NOT NULL REFERENCES public.atenciones (atencion_id) ON DELETE CASCADE,
      actividad_id     %s NOT NULL REFERENCES public.actividades (actividad_id) ON DELETE CASCADE,
      mascota_id       %s NOT NULL REFERENCES public.mascotas (numero_historia) ON UPDATE CASCADE,
      estado           varchar(15) NOT NULL,
      observaciones    text NOT NULL,
      recomendaciones  text,
      registrado_por   uuid NOT NULL DEFAULT auth.uid(),
      fecha            timestamptz NOT NULL DEFAULT now(),
      created_at       timestamptz NOT NULL DEFAULT now()
    )
  $sql$, t_atencion, t_actividad, t_mascota);
END $$;

ALTER TABLE public.evoluciones
  DROP CONSTRAINT IF EXISTS evoluciones_estado_check,
  DROP CONSTRAINT IF EXISTS evoluciones_observaciones_check,
  DROP CONSTRAINT IF EXISTS evoluciones_actividad_unica;

ALTER TABLE public.evoluciones
  ADD CONSTRAINT evoluciones_estado_check
    CHECK (estado IN ('favorable', 'estable', 'desfavorable')),
  ADD CONSTRAINT evoluciones_observaciones_check
    CHECK (char_length(btrim(observaciones)) > 0),
  -- Una evolución por actividad realizada.
  ADD CONSTRAINT evoluciones_actividad_unica UNIQUE (actividad_id);

CREATE INDEX IF NOT EXISTS evoluciones_mascota_fecha_idx
  ON public.evoluciones (mascota_id, fecha DESC);
CREATE INDEX IF NOT EXISTS evoluciones_atencion_idx
  ON public.evoluciones (atencion_id);

-- RLS: Administrador y Asistente pueden ver y registrar.
-- No hay UPDATE ni DELETE: la evolución es un registro clínico.
ALTER TABLE public.evoluciones ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.evoluciones FROM anon;
GRANT SELECT, INSERT ON public.evoluciones TO authenticated;

DROP POLICY IF EXISTS evoluciones_select ON public.evoluciones;
DROP POLICY IF EXISTS evoluciones_insert ON public.evoluciones;

CREATE POLICY evoluciones_select
  ON public.evoluciones FOR SELECT
  TO authenticated
  USING (public.es_personal_petcare());

CREATE POLICY evoluciones_insert
  ON public.evoluciones FOR INSERT
  TO authenticated
  WITH CHECK (public.es_personal_petcare() AND registrado_por = auth.uid());


-- ------------------------------------------------------------
-- 2. GUARDAR EVOLUCIÓN + MARCAR REALIZADA (atómico)
--    p_actividad_ids: la actividad (Inicio, "Hoy") o todas las
--    actividades pendientes de la cita (Citas).
--    p_cita_id (opcional): si ya no le quedan actividades
--    pendientes, la cita pasa a "Realizada".
--    SECURITY INVOKER: respeta la RLS del usuario.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_evolucion_actividades(
  p_actividad_ids   bigint[],
  p_cita_id         bigint,
  p_estado          text,
  p_observaciones   text,
  p_recomendaciones text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id          bigint;
  v_actividad   record;
  v_evoluciones jsonb := '[]'::jsonb;
  v_evolucion   public.evoluciones;
  v_estado      text := lower(btrim(coalesce(p_estado, '')));
  v_cita_cerrada boolean := false;
BEGIN
  IF NOT public.es_personal_petcare() THEN
    RAISE EXCEPTION 'Solo el Administrador o el Asistente pueden registrar evoluciones.'
      USING ERRCODE = '42501';
  END IF;

  IF p_actividad_ids IS NULL OR cardinality(p_actividad_ids) = 0 THEN
    RAISE EXCEPTION 'No se indicó ninguna actividad.' USING ERRCODE = '22023';
  END IF;

  IF v_estado NOT IN ('favorable', 'estable', 'desfavorable') THEN
    RAISE EXCEPTION 'Selecciona el estado de la mascota.' USING ERRCODE = '22023';
  END IF;

  IF btrim(coalesce(p_observaciones, '')) = '' THEN
    RAISE EXCEPTION 'Escribe las observaciones de la evolución.' USING ERRCODE = '22023';
  END IF;

  FOREACH v_id IN ARRAY p_actividad_ids LOOP
    SELECT a.actividad_id, a.atencion_id, a.estado, a.eliminado,
           t.numero_historia, t.estado AS estado_atencion
      INTO v_actividad
    FROM public.actividades a
    JOIN public.atenciones t ON t.atencion_id = a.atencion_id
    WHERE a.actividad_id = v_id
    FOR UPDATE OF a;

    IF NOT FOUND OR coalesce(v_actividad.eliminado, false) THEN
      RAISE EXCEPTION 'La actividad #% no existe o fue eliminada.', v_id USING ERRCODE = 'P0002';
    END IF;

    IF v_actividad.estado <> 'Pendiente' THEN
      RAISE EXCEPTION 'La actividad #% ya no está pendiente.', v_id USING ERRCODE = '22023';
    END IF;

    IF v_actividad.estado_atencion <> 'Activa' THEN
      RAISE EXCEPTION 'La atención #% ya está finalizada.', v_actividad.atencion_id USING ERRCODE = '22023';
    END IF;

    UPDATE public.actividades
       SET estado = 'Completada',
           fecha_completada = now(),
           motivo_no_realizada = NULL
     WHERE actividad_id = v_id;

    INSERT INTO public.evoluciones (
      atencion_id, actividad_id, mascota_id, estado, observaciones, recomendaciones
    )
    VALUES (
      v_actividad.atencion_id,
      v_id,
      v_actividad.numero_historia,
      v_estado,
      btrim(p_observaciones),
      NULLIF(btrim(coalesce(p_recomendaciones, '')), '')
    )
    RETURNING * INTO v_evolucion;

    v_evoluciones := v_evoluciones || to_jsonb(v_evolucion);
  END LOOP;

  -- Cerrar la cita si ya no le quedan actividades pendientes.
  IF p_cita_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.detalle_cita d
      JOIN public.actividades a ON a.actividad_id = d.actividad_id
      WHERE d.cita_id = p_cita_id
        AND d.estado_relacion = 'Vigente'
        AND coalesce(a.eliminado, false) = false
        AND a.estado = 'Pendiente'
    ) THEN
      UPDATE public.citas
         SET estado = 'Realizada', motivo_no_realizada = NULL
       WHERE cita_id = p_cita_id
         AND estado IN ('Programada', 'Confirmada');

      v_cita_cerrada := FOUND;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'evoluciones', v_evoluciones,
    'cita_cerrada', v_cita_cerrada
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_evolucion_actividades(bigint[], bigint, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_evolucion_actividades(bigint[], bigint, text, text, text) TO authenticated;


-- ------------------------------------------------------------
-- 3. MOTIVO DE NO REALIZACIÓN EN LA CITA
--    Las citas "No realizada" antiguas toman el motivo de sus
--    actividades; si no hay, quedan con un texto que lo indica.
-- ------------------------------------------------------------
ALTER TABLE public.citas
  ADD COLUMN IF NOT EXISTS motivo_no_realizada text;

UPDATE public.citas c
   SET motivo_no_realizada = coalesce(
     (SELECT string_agg(DISTINCT btrim(a.motivo_no_realizada), ' / ')
        FROM public.detalle_cita d
        JOIN public.actividades a ON a.actividad_id = d.actividad_id
       WHERE d.cita_id = c.cita_id
         AND btrim(coalesce(a.motivo_no_realizada, '')) <> ''),
     'Motivo no registrado (cita anterior a este cambio)'
   )
 WHERE c.estado = 'No realizada'
   AND btrim(coalesce(c.motivo_no_realizada, '')) = '';

ALTER TABLE public.citas DROP CONSTRAINT IF EXISTS citas_motivo_no_realizada_check;
ALTER TABLE public.citas
  ADD CONSTRAINT citas_motivo_no_realizada_check
  CHECK (estado <> 'No realizada' OR btrim(coalesce(motivo_no_realizada, '')) <> '');


-- ------------------------------------------------------------
-- 4. ORIGEN DEL BUG "cita realizada sin actividades"
--    La app permitía cerrar una cita aunque no tuviera
--    actividades vigentes (por ejemplo, citas creadas por la
--    ruta antigua sin actividades, o cuyas actividades se
--    eliminaron/reprogramaron). La app ya lo impide; esta regla
--    lo impide también en la base de datos.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.citas_validar_cierre()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.estado IN ('Realizada', 'No realizada')
     AND NEW.estado IS DISTINCT FROM OLD.estado
     AND NOT EXISTS (
       SELECT 1
       FROM public.detalle_cita d
       JOIN public.actividades a ON a.actividad_id = d.actividad_id
       WHERE d.cita_id = NEW.cita_id
         AND d.estado_relacion = 'Vigente'
         AND coalesce(a.eliminado, false) = false
     )
  THEN
    RAISE EXCEPTION 'La cita #% no tiene actividades vinculadas; no se puede marcar como %.',
      NEW.cita_id, NEW.estado
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_citas_validar_cierre ON public.citas;
CREATE TRIGGER trg_citas_validar_cierre
  BEFORE UPDATE OF estado ON public.citas
  FOR EACH ROW EXECUTE FUNCTION public.citas_validar_cierre();


-- ------------------------------------------------------------
-- 5. CORREGIR DATOS EXISTENTES
-- 5.1 Ver las citas cerradas sin actividades vigentes (solo lectura).
-- ------------------------------------------------------------
SELECT c.cita_id, c.numero_historia, c.fecha_programada, c.estado,
       (SELECT count(*) FROM public.detalle_cita d WHERE d.cita_id = c.cita_id) AS vinculos_totales
FROM public.citas c
WHERE c.estado IN ('Realizada', 'No realizada')
  AND NOT EXISTS (
    SELECT 1
    FROM public.detalle_cita d
    JOIN public.actividades a ON a.actividad_id = d.actividad_id
    WHERE d.cita_id = c.cita_id
      AND d.estado_relacion = 'Vigente'
      AND coalesce(a.eliminado, false) = false
  )
ORDER BY c.fecha_programada DESC;

-- 5.2 Vincular automáticamente: a cada cita cerrada sin
--     actividades se le vinculan las actividades de la MISMA
--     mascota, terminadas ese MISMO día y que no estén ya en
--     otra cita vigente. (Lo que no se pueda identificar queda
--     en la lista 5.1 para revisarlo a mano.)
INSERT INTO public.detalle_cita (cita_id, actividad_id, estado_relacion)
SELECT c.cita_id, a.actividad_id, 'Vigente'
FROM public.citas c
JOIN public.atenciones t ON t.numero_historia = c.numero_historia
JOIN public.actividades a ON a.atencion_id = t.atencion_id
WHERE c.estado IN ('Realizada', 'No realizada')
  AND coalesce(a.eliminado, false) = false
  AND a.estado = CASE c.estado WHEN 'Realizada' THEN 'Completada' ELSE 'No realizada' END
  AND coalesce(a.fecha_completada, a.fecha_registro)::date = c.fecha_programada
  AND NOT EXISTS (
    SELECT 1
    FROM public.detalle_cita d
    JOIN public.actividades x ON x.actividad_id = d.actividad_id
    WHERE d.cita_id = c.cita_id
      AND d.estado_relacion = 'Vigente'
      AND coalesce(x.eliminado, false) = false
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.detalle_cita d2
    WHERE d2.actividad_id = a.actividad_id
      AND d2.estado_relacion = 'Vigente'
  );

-- 5.3 Vuelve a ejecutar la consulta 5.1: lo que quede son citas
--     sin ninguna actividad identificable. Revísalas; si fueron
--     un error, puedes cancelarlas (el trigger del paso 4 no
--     afecta a "Cancelada"):
--
-- UPDATE public.citas SET estado = 'Cancelada'
-- WHERE cita_id IN ( ...ids de la consulta 5.1... );
