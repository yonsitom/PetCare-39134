-- ============================================================
--  PETCARE v5 - HISTORIAL DE CAMBIOS PARA EVOLUCIONES
--  Supabase -> SQL Editor -> New query -> pegar TODO -> Run
--  Requisito: haber ejecutado antes supabase_evoluciones_y_citas.sql
--  (crea la tabla evoluciones). Es seguro ejecutarlo más de una vez.
-- ============================================================
--
--  Reutiliza el mismo mecanismo que ya usa el Historial de cambios
--  del panel de administración: un trigger que escribe en
--  historial_cambios (no se crea otra tabla de historial).
--   - Cada evolución registrada queda como CREAR, entidad
--     'evoluciones', con su atencion_id y actividad_id (así aparece
--     también al filtrar el historial por atención).
--   - Los contactos de referencia ya se registran (trigger
--     trg_historial_contactos_referencia de
--     supabase_contactos_referencia.sql).
--  Si el historial fallara, solo se avisa (WARNING): nunca se
--  bloquea el guardado de la evolución.
-- ============================================================

CREATE OR REPLACE FUNCTION public.historial_evoluciones()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accion   text;
  v_fila     public.evoluciones;
  v_rol      text;
  v_tipo_reg text;
BEGIN
  v_accion := CASE TG_OP
    WHEN 'INSERT' THEN 'CREAR'
    WHEN 'UPDATE' THEN 'MODIFICAR'
    ELSE 'ELIMINAR'
  END;

  v_fila := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;

  BEGIN
    SELECT rol INTO v_rol FROM public.perfiles WHERE perfil_id = auth.uid();

    SELECT format_type(a.atttypid, a.atttypmod) INTO v_tipo_reg
    FROM pg_attribute a
    WHERE a.attrelid = 'public.historial_cambios'::regclass
      AND a.attname = 'registro_id'
      AND NOT a.attisdropped;

    -- registro_id puede ser número o texto según el proyecto.
    EXECUTE format(
      'INSERT INTO public.historial_cambios
         (usuario_id, rol_usuario, atencion_id, actividad_id, tipo_accion,
          datos_anteriores, datos_nuevos, fecha_cambio, entidad, registro_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9::%s)',
      coalesce(v_tipo_reg, 'text')
    )
    USING
      auth.uid(),
      v_rol,
      v_fila.atencion_id,
      v_fila.actividad_id,
      v_accion,
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
      CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END,
      'evoluciones',
      v_fila.id::text;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Historial de evoluciones no registrado: %', SQLERRM;
  END;

  RETURN v_fila;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_evoluciones ON public.evoluciones;
CREATE TRIGGER trg_historial_evoluciones
  AFTER INSERT OR UPDATE OR DELETE ON public.evoluciones
  FOR EACH ROW EXECUTE FUNCTION public.historial_evoluciones();

-- Comprobación: debe aparecer el trigger.
SELECT trigger_name, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'public' AND event_object_table = 'evoluciones';
