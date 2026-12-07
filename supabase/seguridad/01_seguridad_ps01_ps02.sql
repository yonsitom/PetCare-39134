-- PetCare: endurecimiento de RLS y control de operaciones administrativas.
-- Ejecutar en Supabase SQL Editor con un usuario propietario de la BD,
-- DESPUÉS de los scripts de creación de tablas (B.8).
--
-- Este script aplica el modelo de datos compartidos de la veterinaria:
-- Administrador y Asistente activos trabajan sobre los registros operativos.
-- Las operaciones administrativas se reservan al Administrador.
--
-- Se reutiliza public.es_personal_petcare(), definida en
-- supabase_evoluciones_y_citas.sql. No se crea una segunda función
-- es_usuario_activo() para evitar lógica duplicada.

BEGIN;

-- Mantener una sola función para identificar al personal activo.
-- Esta definición reemplaza la helper heredada y falla de forma cerrada:
-- una cuenta sin estado explícitamente 'Activo' no obtiene acceso.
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

-- Solo Administrador activo. SECURITY DEFINER evita la recursión de RLS
-- al consultar perfiles. El search_path queda fijado por seguridad.
CREATE OR REPLACE FUNCTION public.es_administrador()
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
      AND lower(coalesce(p.rol, '')) = 'administrador'
      AND coalesce(p.estado_cuenta, 'Inactivo') = 'Activo'
  );
$$;

REVOKE ALL ON FUNCTION public.es_administrador() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.es_administrador() TO authenticated;

-- Quitar a anon acceso a las tablas/objetos de datos de la aplicación.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

-- Conceder DML solo sobre tablas base, nunca sobre vistas por defecto.
DO $$
DECLARE v_objeto record;
BEGIN
  FOR v_objeto IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated',
      v_objeto.tablename
    );
  END LOOP;

  FOR v_objeto IN
    SELECT sequencename FROM pg_sequences WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'GRANT USAGE, SELECT ON SEQUENCE public.%I TO authenticated',
      v_objeto.sequencename
    );
  END LOOP;
END $$;

-- La única vista documentada es v_reporte_edad. Se fuerza security_invoker
-- para que respete los permisos/RLS del usuario que consulta.
DO $$
BEGIN
  IF to_regclass('public.v_reporte_edad') IS NOT NULL THEN
    ALTER VIEW public.v_reporte_edad SET (security_invoker = true);
    GRANT SELECT ON public.v_reporte_edad TO authenticated;
  END IF;
END $$;

-- Aplicar RLS a TODAS las tablas públicas que no requieran reglas especiales.
-- Se reemplazan políticas anteriores para evitar que una política permisiva
-- antigua se sume a la nueva y deje sin efecto la restricción.
DO $$
DECLARE
  v_tabla text;
  v_politica record;
BEGIN
  FOR v_tabla IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT IN (
        'perfiles', 'medicamentos', 'tipos_actividad',
        'configuracion_agenda', 'evoluciones', 'historial_cambios'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);

    FOR v_politica IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = v_tabla
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', v_politica.policyname, v_tabla);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY petcare_personal_activo ON public.%I '
      'FOR ALL TO authenticated '
      'USING (public.es_personal_petcare()) '
      'WITH CHECK (public.es_personal_petcare())',
      v_tabla
    );
  END LOOP;
END $$;

-- Perfiles: lectura propia o de todo el personal activo; edición propia
-- permitida, pero un trigger bloquea cambios administrativos a no administradores.
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'perfiles'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.perfiles', p.policyname);
  END LOOP;
END $$;
REVOKE INSERT, DELETE ON public.perfiles FROM authenticated;
GRANT SELECT, UPDATE ON public.perfiles TO authenticated;

CREATE POLICY perfiles_select_propio_o_personal_activo
  ON public.perfiles FOR SELECT TO authenticated
  USING (perfil_id = auth.uid() OR public.es_personal_petcare());

CREATE POLICY perfiles_update_propio
  ON public.perfiles FOR UPDATE TO authenticated
  USING (perfil_id = auth.uid())
  WITH CHECK (perfil_id = auth.uid());

CREATE POLICY perfiles_update_admin
  ON public.perfiles FOR UPDATE TO authenticated
  USING (public.es_administrador())
  WITH CHECK (public.es_administrador());

-- Catálogos: el personal activo puede consultar; solo Administrador escribe.
DO $$
DECLARE v_tabla text; p record;
BEGIN
  FOREACH v_tabla IN ARRAY ARRAY['medicamentos', 'tipos_actividad'] LOOP
    IF to_regclass(format('public.%I', v_tabla)) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
    FOR p IN SELECT policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename = v_tabla
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, v_tabla);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.es_personal_petcare())',
      v_tabla || '_select_personal', v_tabla
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.es_administrador())',
      v_tabla || '_insert_admin', v_tabla
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.es_administrador()) WITH CHECK (public.es_administrador())',
      v_tabla || '_update_admin', v_tabla
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.es_administrador())',
      v_tabla || '_delete_admin', v_tabla
    );
  END LOOP;
END $$;

-- Configuración de agenda: lectura del personal activo; escritura administrativa.
DO $$
DECLARE p record;
BEGIN
  IF to_regclass('public.configuracion_agenda') IS NOT NULL THEN
    ALTER TABLE public.configuracion_agenda ENABLE ROW LEVEL SECURITY;
    FOR p IN SELECT policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename = 'configuracion_agenda'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.configuracion_agenda', p.policyname);
    END LOOP;
    CREATE POLICY configuracion_agenda_select_personal
      ON public.configuracion_agenda FOR SELECT TO authenticated
      USING (public.es_personal_petcare());
    CREATE POLICY configuracion_agenda_all_admin
      ON public.configuracion_agenda FOR ALL TO authenticated
      USING (public.es_administrador())
      WITH CHECK (public.es_administrador());
  END IF;
END $$;

-- Evoluciones: registros clínicos inmutables; lectura e inserción por personal activo.
DO $$
DECLARE p record;
BEGIN
  IF to_regclass('public.evoluciones') IS NOT NULL THEN
    ALTER TABLE public.evoluciones ENABLE ROW LEVEL SECURITY;
    FOR p IN SELECT policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename = 'evoluciones'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.evoluciones', p.policyname);
    END LOOP;
    REVOKE UPDATE, DELETE ON public.evoluciones FROM authenticated;
    GRANT SELECT, INSERT ON public.evoluciones TO authenticated;
    CREATE POLICY evoluciones_select_personal
      ON public.evoluciones FOR SELECT TO authenticated
      USING (public.es_personal_petcare());
    CREATE POLICY evoluciones_insert_personal
      ON public.evoluciones FOR INSERT TO authenticated
      WITH CHECK (public.es_personal_petcare() AND registrado_por = auth.uid());
  END IF;
END $$;

-- Historial: solo Administrador puede consultar. Las escrituras deben provenir
-- de triggers SECURITY DEFINER; ningún cliente autenticado inserta directamente.
DO $$
DECLARE p record;
BEGIN
  IF to_regclass('public.historial_cambios') IS NOT NULL THEN
    ALTER TABLE public.historial_cambios ENABLE ROW LEVEL SECURITY;
    FOR p IN SELECT policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename = 'historial_cambios'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.historial_cambios', p.policyname);
    END LOOP;
    REVOKE INSERT, UPDATE, DELETE ON public.historial_cambios FROM authenticated, anon;
    GRANT SELECT ON public.historial_cambios TO authenticated;
    CREATE POLICY historial_cambios_select_admin
      ON public.historial_cambios FOR SELECT TO authenticated
      USING (public.es_administrador());
  END IF;
END $$;

-- Protección adicional a nivel de fila: un Asistente no puede modificar
-- rol/estado de una cuenta ni estado de mascotas o propietarios, aunque una
-- operación llegue directamente a la API.
CREATE OR REPLACE FUNCTION public.proteger_campos_administrativos_petcare()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Las operaciones administrativas confiables (service_role/SQL Editor)
  -- no tienen auth.uid(); la sesión de usuario normal sí debe ser Admin.
  IF auth.uid() IS NULL
     OR current_setting('request.jwt.claim.role', true) = 'service_role'
     OR public.es_administrador() THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'perfiles' THEN
    IF NEW.rol IS DISTINCT FROM OLD.rol
       OR NEW.estado_cuenta IS DISTINCT FROM OLD.estado_cuenta
       OR NEW.documento_identidad IS DISTINCT FROM OLD.documento_identidad THEN
      RAISE EXCEPTION 'Solo el Administrador puede cambiar el rol, el estado de la cuenta o el DNI.'
        USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME IN ('propietarios', 'mascotas') THEN
    IF NEW.estado IS DISTINCT FROM OLD.estado THEN
      RAISE EXCEPTION 'Solo el Administrador puede cambiar el estado de este registro.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Retirar nombres de triggers/funciones de una versión previa del paquete
-- de cambios para que no queden validaciones duplicadas.
DROP TRIGGER IF EXISTS trg_proteger_campos_perfil ON public.perfiles;
DROP FUNCTION IF EXISTS public.proteger_campos_perfil();
DROP TRIGGER IF EXISTS proteger_campos_admin_perfiles ON public.perfiles;
CREATE TRIGGER proteger_campos_admin_perfiles
  BEFORE UPDATE ON public.perfiles
  FOR EACH ROW EXECUTE FUNCTION public.proteger_campos_administrativos_petcare();

DO $$
BEGIN
  IF to_regclass('public.propietarios') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_proteger_estado_propietario ON public.propietarios;
    DROP TRIGGER IF EXISTS proteger_estado_admin_propietarios ON public.propietarios;
    CREATE TRIGGER proteger_estado_admin_propietarios
      BEFORE UPDATE ON public.propietarios
      FOR EACH ROW EXECUTE FUNCTION public.proteger_campos_administrativos_petcare();
  END IF;
  IF to_regclass('public.mascotas') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_proteger_estado_mascota ON public.mascotas;
    DROP TRIGGER IF EXISTS proteger_estado_admin_mascotas ON public.mascotas;
    CREATE TRIGGER proteger_estado_admin_mascotas
      BEFORE UPDATE ON public.mascotas
      FOR EACH ROW EXECUTE FUNCTION public.proteger_campos_administrativos_petcare();
  END IF;
END $$;

-- Si se aplicó previamente el script alternativo, retirar su helper duplicada.
DROP FUNCTION IF EXISTS public.proteger_cambio_estado();
DROP FUNCTION IF EXISTS public.es_usuario_activo();

-- No se crean políticas por defecto para futuras tablas: cada nueva tabla debe
-- tener RLS y políticas explícitas antes de incorporarse a la aplicación.

COMMIT;

NOTIFY pgrst, 'reload schema';
