-- ============================================================
--  PETCARE - CONTACTOS DE REFERENCIA DEL PROPIETARIO
--  Supabase -> SQL Editor -> New query -> pegar TODO -> Run
--  Es seguro ejecutarlo más de una vez.
--
--  v5 (corrige el error PGRST202 "Could not find the function
--  public.registrar_propietario_con_contacto(p_contacto, p_propietario)"):
--   - La firma es EXACTAMENTE la que envía la app
--     (contactosReferenciaDAO.js -> supabase.rpc(...,
--      { p_propietario: {...}, p_contacto: {...} | null })):
--        registrar_propietario_con_contacto(p_propietario jsonb,
--                                           p_contacto    jsonb)
--   - p_contacto puede ser NULL: entonces solo guarda el propietario.
--   - Se borran otras versiones de la función con parámetros
--     distintos (para que no haya dos funciones con el mismo nombre).
--   - Al final: NOTIFY pgrst, 'reload schema' (PostgREST vuelve a
--     leer las funciones; sin esto puede seguir el PGRST202).
--   - Editar propietario usa la misma tabla (agregar / modificar /
--     quitar el contacto); no necesita otra función.
-- ============================================================
--
--  Qué crea:
--   1. Tabla contactos_referencia (FK a propietarios, ON DELETE CASCADE).
--   2. RLS: cada usuario ve/gestiona el contacto SOLO si puede ver
--      al propietario (hereda las políticas que ya tiene propietarios).
--   3. Función registrar_propietario_con_contacto: guarda el
--      propietario y su contacto en UNA transacción. Si el contacto
--      falla, el propietario tampoco queda guardado (sin datos
--      a medias).
--   4. Historial de cambios: cada alta, edición o borrado de un
--      contacto queda en historial_cambios (entidad
--      'contactos_referencia').
--
--  Reemplaza a la propuesta anterior supabase_contacto_alterno.sql
--  (columnas contacto_* en propietarios). Si esas columnas llegaron
--  a crearse, el paso 5 copia sus datos a la tabla nueva para no
--  duplicar información.
-- ============================================================


-- ------------------------------------------------------------
-- 0. DIAGNÓSTICO (solo lectura): ¿ya existe algo equivalente?
--    Ejecuta este SELECT solo si quieres revisarlo antes.
-- ------------------------------------------------------------
-- SELECT table_name, column_name, data_type
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND (table_name ILIKE '%contacto%'
--        OR (table_name = 'propietarios' AND column_name ILIKE 'contacto%'))
-- ORDER BY table_name, column_name;


-- ------------------------------------------------------------
-- 1. TABLA
--    El tipo de propietario_id se toma del de propietarios
--    (integer, bigint o uuid) para que la FK siempre funcione.
-- ------------------------------------------------------------
DO $$
DECLARE
  v_tipo text;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
    INTO v_tipo
  FROM pg_attribute a
  WHERE a.attrelid = 'public.propietarios'::regclass
    AND a.attname = 'propietario_id'
    AND NOT a.attisdropped;

  IF v_tipo IS NULL THEN
    RAISE EXCEPTION 'No se encontró propietarios.propietario_id';
  END IF;

  EXECUTE format($sql$
    CREATE TABLE IF NOT EXISTS public.contactos_referencia (
      id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      propietario_id    %s NOT NULL
                          REFERENCES public.propietarios (propietario_id)
                          ON DELETE CASCADE,
      nombres_apellidos varchar(120) NOT NULL,
      parentesco        varchar(20)  NOT NULL,
      celular           varchar(9)   NOT NULL,
      correo            varchar(120),
      created_at        timestamptz  NOT NULL DEFAULT now()
    )
  $sql$, v_tipo);
END $$;

-- Reglas también en la base (las mismas que valida la app).
ALTER TABLE public.contactos_referencia
  DROP CONSTRAINT IF EXISTS contactos_referencia_nombres_check,
  DROP CONSTRAINT IF EXISTS contactos_referencia_parentesco_check,
  DROP CONSTRAINT IF EXISTS contactos_referencia_celular_check,
  DROP CONSTRAINT IF EXISTS contactos_referencia_correo_check;

ALTER TABLE public.contactos_referencia
  ADD CONSTRAINT contactos_referencia_nombres_check
    CHECK (char_length(btrim(nombres_apellidos)) >= 3),
  ADD CONSTRAINT contactos_referencia_parentesco_check
    CHECK (parentesco IN ('Familiar', 'Amigo', 'Pareja', 'Vecino', 'Otro')),
  ADD CONSTRAINT contactos_referencia_celular_check
    CHECK (celular ~ '^9[0-9]{8}$'),
  ADD CONSTRAINT contactos_referencia_correo_check
    CHECK (correo IS NULL OR correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

CREATE INDEX IF NOT EXISTS contactos_referencia_propietario_idx
  ON public.contactos_referencia (propietario_id);


-- ------------------------------------------------------------
-- 2. SEGURIDAD (RLS)
--    El contacto se puede ver/crear/editar/borrar solo si el
--    usuario puede ver a su propietario: la subconsulta sobre
--    propietarios aplica las políticas RLS que esa tabla ya tiene.
--    Solo usuarios autenticados; anon no tiene acceso.
-- ------------------------------------------------------------
ALTER TABLE public.contactos_referencia ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.contactos_referencia FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contactos_referencia TO authenticated;

DROP POLICY IF EXISTS contactos_referencia_select ON public.contactos_referencia;
DROP POLICY IF EXISTS contactos_referencia_insert ON public.contactos_referencia;
DROP POLICY IF EXISTS contactos_referencia_update ON public.contactos_referencia;
DROP POLICY IF EXISTS contactos_referencia_delete ON public.contactos_referencia;

CREATE POLICY contactos_referencia_select
  ON public.contactos_referencia FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.propietarios p
    WHERE p.propietario_id = contactos_referencia.propietario_id
  ));

CREATE POLICY contactos_referencia_insert
  ON public.contactos_referencia FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.propietarios p
    WHERE p.propietario_id = contactos_referencia.propietario_id
  ));

CREATE POLICY contactos_referencia_update
  ON public.contactos_referencia FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.propietarios p
    WHERE p.propietario_id = contactos_referencia.propietario_id
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.propietarios p
    WHERE p.propietario_id = contactos_referencia.propietario_id
  ));

CREATE POLICY contactos_referencia_delete
  ON public.contactos_referencia FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.propietarios p
    WHERE p.propietario_id = contactos_referencia.propietario_id
  ));


-- ------------------------------------------------------------
-- 3. REGISTRO ATÓMICO: propietario + contacto
--    SECURITY INVOKER: corre con los permisos (y RLS) del usuario,
--    igual que cuando la app inserta directamente.
--    Primero inserta el propietario, toma su propietario_id y con
--    él inserta el contacto. Cualquier error deshace ambos.
-- ------------------------------------------------------------
-- 3.0 Quitar versiones con otra firma (evita funciones duplicadas
--     o ambiguas). La versión (jsonb, jsonb) se reemplaza abajo.
DO $$
DECLARE
  v_firma text;
BEGIN
  FOR v_firma IN
    SELECT p.oid::regprocedure::text
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'registrar_propietario_con_contacto'
      AND pg_get_function_identity_arguments(p.oid) <> 'p_propietario jsonb, p_contacto jsonb'
  LOOP
    EXECUTE 'DROP FUNCTION ' || v_firma;
    RAISE NOTICE 'Se eliminó la versión anterior: %', v_firma;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.registrar_propietario_con_contacto(
  p_propietario jsonb,
  p_contacto    jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_propietario public.propietarios;
  v_contacto    public.contactos_referencia;
BEGIN
  IF p_propietario IS NULL OR jsonb_typeof(p_propietario) <> 'object' THEN
    RAISE EXCEPTION 'Faltan los datos del propietario.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.propietarios (
    nombre, apellido, documento_identidad, telefono,
    correo, direccion, observaciones
  )
  VALUES (
    NULLIF(btrim(p_propietario->>'nombre'), ''),
    NULLIF(btrim(p_propietario->>'apellido'), ''),
    NULLIF(btrim(p_propietario->>'documento_identidad'), ''),
    NULLIF(btrim(p_propietario->>'telefono'), ''),
    NULLIF(lower(btrim(p_propietario->>'correo')), ''),
    NULLIF(btrim(p_propietario->>'direccion'), ''),
    NULLIF(btrim(p_propietario->>'observaciones'), '')
  )
  RETURNING * INTO v_propietario;

  -- Sin contacto: solo el propietario.
  IF p_contacto IS NULL OR jsonb_typeof(p_contacto) <> 'object' THEN
    RETURN jsonb_build_object(
      'propietario', to_jsonb(v_propietario),
      'contacto',    NULL
    );
  END IF;

  INSERT INTO public.contactos_referencia (
    propietario_id, nombres_apellidos, parentesco, celular, correo
  )
  VALUES (
    v_propietario.propietario_id,
    btrim(p_contacto->>'nombres_apellidos'),
    btrim(p_contacto->>'parentesco'),
    regexp_replace(coalesce(p_contacto->>'celular', ''), '\s', '', 'g'),
    NULLIF(lower(btrim(p_contacto->>'correo')), '')
  )
  RETURNING * INTO v_contacto;

  RETURN jsonb_build_object(
    'propietario', to_jsonb(v_propietario),
    'contacto',    to_jsonb(v_contacto)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_propietario_con_contacto(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_propietario_con_contacto(jsonb, jsonb) TO authenticated;


-- ------------------------------------------------------------
-- 4. HISTORIAL DE CAMBIOS
--    Registra CREAR / MODIFICAR / ELIMINAR de cada contacto en
--    historial_cambios con entidad = 'contactos_referencia'.
--    SECURITY DEFINER para poder escribir en el historial aunque
--    el usuario no tenga permiso directo sobre esa tabla.
--    Si el historial fallara, se avisa (WARNING) pero NO se
--    bloquea el guardado del contacto.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.historial_contactos_referencia()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accion   text;
  v_registro bigint;
  v_rol      text;
  v_tipo_reg text;
BEGIN
  v_accion := CASE TG_OP
    WHEN 'INSERT' THEN 'CREAR'
    WHEN 'UPDATE' THEN 'MODIFICAR'
    ELSE 'ELIMINAR'
  END;

  v_registro := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;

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
         (usuario_id, rol_usuario, tipo_accion, datos_anteriores,
          datos_nuevos, fecha_cambio, entidad, registro_id)
       VALUES ($1, $2, $3, $4, $5, now(), $6, $7::%s)',
      coalesce(v_tipo_reg, 'text')
    )
    USING
      auth.uid(),
      v_rol,
      v_accion,
      CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END,
      CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END,
      'contactos_referencia',
      v_registro::text;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Historial de contactos_referencia no registrado: %', SQLERRM;
  END;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_historial_contactos_referencia ON public.contactos_referencia;
CREATE TRIGGER trg_historial_contactos_referencia
  AFTER INSERT OR UPDATE OR DELETE ON public.contactos_referencia
  FOR EACH ROW EXECUTE FUNCTION public.historial_contactos_referencia();


-- ------------------------------------------------------------
-- 5. SIN DUPLICADOS: si se llegó a ejecutar la propuesta anterior
--    (columnas contacto_* en propietarios), se copian sus datos a
--    la tabla nueva. Si esas columnas no existen, no hace nada.
-- ------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'propietarios'
      AND column_name = 'contacto_nombre'
  ) THEN
    EXECUTE $sql$
      INSERT INTO public.contactos_referencia
        (propietario_id, nombres_apellidos, parentesco, celular)
      SELECT p.propietario_id,
             btrim(p.contacto_nombre),
             CASE WHEN p.contacto_parentesco IN ('Familiar','Amigo','Pareja','Vecino','Otro')
                  THEN p.contacto_parentesco ELSE 'Otro' END,
             p.contacto_telefono
      FROM public.propietarios p
      WHERE p.contacto_nombre IS NOT NULL
        AND p.contacto_telefono ~ '^9[0-9]{8}$'
        AND NOT EXISTS (
          SELECT 1 FROM public.contactos_referencia c
          WHERE c.propietario_id = p.propietario_id
        )
    $sql$;

    RAISE NOTICE 'Contactos copiados desde propietarios.contacto_*. '
                 'Cuando lo revises puedes quitar esas columnas (paso 8).';
  END IF;
END $$;


-- ------------------------------------------------------------
-- 6. RECARGAR EL ESQUEMA DE LA API (corrige PGRST202)
-- ------------------------------------------------------------
NOTIFY pgrst, 'reload schema';


-- ------------------------------------------------------------
-- 7. COMPROBACIÓN
--    a) Debe mostrar las 7 columnas de la tabla.
--    b) Debe mostrar UNA sola función:
--       registrar_propietario_con_contacto | p_propietario jsonb, p_contacto jsonb DEFAULT NULL::jsonb
-- ------------------------------------------------------------
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'contactos_referencia'
ORDER BY ordinal_position;

SELECT p.proname, pg_get_function_arguments(p.oid) AS parametros
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'registrar_propietario_con_contacto';


-- ------------------------------------------------------------
-- 8. (OPCIONAL, más adelante) Solo si existían las columnas de la
--    propuesta anterior y ya revisaste que se copiaron:
--
-- ALTER TABLE public.propietarios
--   DROP CONSTRAINT IF EXISTS propietarios_contacto_completo_check,
--   DROP CONSTRAINT IF EXISTS propietarios_contacto_telefono_check,
--   DROP CONSTRAINT IF EXISTS propietarios_contacto_distinto_check,
--   DROP COLUMN IF EXISTS contacto_nombre,
--   DROP COLUMN IF EXISTS contacto_parentesco,
--   DROP COLUMN IF EXISTS contacto_telefono;
-- ------------------------------------------------------------
