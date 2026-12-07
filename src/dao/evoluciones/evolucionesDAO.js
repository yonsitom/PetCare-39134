import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/evoluciones/evolucionesDAO.js');
/**
 * ============================================================
 * PETCARE - DAO: EVOLUCIONES
 * ============================================================
 *
 * Tabla evoluciones (ver supabase_evoluciones_y_citas.sql):
 *   id, atencion_id, actividad_id, mascota_id (= numero_historia),
 *   estado (favorable | estable | desfavorable), observaciones,
 *   recomendaciones, registrado_por, fecha, created_at
 *
 * La evolución solo se crea con registrar_evolucion_actividades,
 * que en la misma transacción marca la(s) actividad(es) como
 * realizada(s) y, si corresponde, cierra la cita.
 * ============================================================
 */

import { supabase } from '../../services/supabase';

const TABLA = 'evoluciones';

const SELECT_EVOLUCION = `
  id,
  atencion_id,
  actividad_id,
  mascota_id,
  estado,
  observaciones,
  recomendaciones,
  registrado_por,
  fecha,
  created_at,
  actividad:actividades ( actividad_id, tipo )
`;

function crearError(codigo, mensaje, original = null) {
  const error = new Error(mensaje);
  error.code = codigo;
  error.original = original;
  return error;
}

function traducirError(error) {
  const codigo = String(error?.code ?? '');
  const texto = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();

  if (
    codigo === 'PGRST202' ||
    codigo === '42883' ||
    codigo === '42P01' ||
    texto.includes('evoluciones" does not exist') ||
    texto.includes('could not find the function')
  ) {
    return crearError(
      'EVOLUCIONES_NO_CONFIGURADO',
      'Falta configurar las evoluciones en la base de datos (supabase_evoluciones_y_citas.sql). La actividad no se marcó como realizada.',
      error
    );
  }

  if (codigo === '42501') {
    return crearError(
      'SIN_PERMISO',
      'Solo el Administrador o el Asistente pueden registrar evoluciones.',
      error
    );
  }

  if (codigo === '23505') {
    return crearError('DUPLICADO', 'Esta actividad ya tiene una evolución registrada.', error);
  }

  // Mensajes de la función (actividad ya no pendiente, atención finalizada...).
  return crearError('ERROR_EVOLUCION', error?.message || 'No se pudo registrar la evolución.', error);
}

/** Agrega el nombre de quien registró cada evolución. */
async function agregarRegistradoPor(evoluciones) {
  const ids = [...new Set(evoluciones.map((e) => e.registrado_por).filter(Boolean))];

  if (ids.length === 0) return evoluciones;

  const { data, error } = await supabase
    .from('perfiles')
    .select('perfil_id, nombre_completo, rol')
    .in('perfil_id', ids);

  if (error) return evoluciones;

  const nombres = new Map((data ?? []).map((p) => [p.perfil_id, p]));

  return evoluciones.map((e) => ({
    ...e,
    registrado_por_nombre: nombres.get(e.registrado_por)?.nombre_completo ?? null,
    registrado_por_rol: nombres.get(e.registrado_por)?.rol ?? null,
  }));
}

/**
 * Guarda la evolución y marca realizadas las actividades.
 * Devuelve { evoluciones: [...], cita_cerrada: boolean }.
 */
export async function registrarEvolucionActividadesDAO({
  actividadIds,
  citaId = null,
  estado,
  observaciones,
  recomendaciones = null,
}) {
  const { data, error } = await supabase.rpc('registrar_evolucion_actividades', {
    p_actividad_ids: actividadIds.map(Number),
    p_cita_id: citaId === null || citaId === undefined ? null : Number(citaId),
    p_estado: estado,
    p_observaciones: observaciones,
    p_recomendaciones: recomendaciones,
  });

  if (error) {
    log.error('[EVOLUCIONES] Error al registrar:', error);
    throw traducirError(error);
  }

  return {
    evoluciones: Array.isArray(data?.evoluciones) ? data.evoluciones : [],
    cita_cerrada: data?.cita_cerrada === true,
  };
}

/** Evoluciones de una atención (más reciente primero). */
export async function consultarEvolucionesPorAtencionDAO(atencionId) {
  const { data, error } = await supabase
    .from(TABLA)
    .select(SELECT_EVOLUCION)
    .eq('atencion_id', atencionId)
    .order('fecha', { ascending: false });

  if (error) throw traducirError(error);

  return agregarRegistradoPor(data ?? []);
}

/** Evoluciones de una mascota (más reciente primero). */
export async function consultarEvolucionesPorMascotaDAO(numeroHistoria, { limite } = {}) {
  let consulta = supabase
    .from(TABLA)
    .select(SELECT_EVOLUCION)
    .eq('mascota_id', numeroHistoria)
    .order('fecha', { ascending: false });

  if (limite) consulta = consulta.limit(limite);

  const { data, error } = await consulta;

  if (error) throw traducirError(error);

  return agregarRegistradoPor(data ?? []);
}

/**
 * Datos de la mascota para la tarjeta del formulario de evolución
 * (foto/avatar, nombre, HC y atención). Se busca por la atención o,
 * si no se conoce, por la actividad.
 */
export async function consultarMascotaParaEvolucionDAO({ atencionId = null, actividadId = null } = {}) {
  let idAtencion = atencionId ? Number(atencionId) : null;

  if (!idAtencion && actividadId) {
    const { data, error } = await supabase
      .from('actividades')
      .select('atencion_id')
      .eq('actividad_id', Number(actividadId))
      .maybeSingle();

    if (error) throw traducirError(error);
    idAtencion = data?.atencion_id ? Number(data.atencion_id) : null;
  }

  if (!idAtencion) return null;

  const { data, error } = await supabase
    .from('atenciones')
    .select('atencion_id, numero_historia, mascotas ( numero_historia, nombre, especie, raza )')
    .eq('atencion_id', idAtencion)
    .maybeSingle();

  if (error) throw traducirError(error);
  if (!data) return null;

  const mascota = Array.isArray(data.mascotas) ? data.mascotas[0] : data.mascotas;

  return {
    atencion_id: data.atencion_id,
    mascota: {
      numero_historia: mascota?.numero_historia ?? data.numero_historia ?? null,
      nombre: mascota?.nombre ?? null,
      especie: mascota?.especie ?? null,
      raza: mascota?.raza ?? null,
    },
  };
}
