import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/evoluciones/evolucionesServicio.js');
/**
 * ============================================================
 * PETCARE - SERVICIO: EVOLUCIONES
 * ============================================================
 *
 * Regla: la evolución se registra SOLO al marcar una actividad
 * como realizada (no hay registro manual independiente).
 * - Estado de la mascota: favorable | estable | desfavorable (obligatorio).
 * - Observaciones: obligatorias. Recomendaciones: opcionales.
 * Si el usuario cancela el formulario no se llama a la base y la
 * actividad sigue Pendiente.
 * ============================================================
 */

import {
  consultarMascotaParaEvolucionDAO,
  consultarEvolucionesPorAtencionDAO,
  consultarEvolucionesPorMascotaDAO,
  registrarEvolucionActividadesDAO,
} from '../../dao/evoluciones/evolucionesDAO';
import { verificarAtencionListaParaFinalizar } from '../../dao/atencion/verificarAtencionDAO';

export const ESTADOS_EVOLUCION = ['favorable', 'estable', 'desfavorable'];

/** Devuelve { valido, errores } por campo. */
export function validarEvolucion({ estado, observaciones } = {}) {
  const errores = {};

  if (!ESTADOS_EVOLUCION.includes(String(estado ?? '').toLowerCase())) {
    errores.estado = 'Selecciona el estado de la mascota.';
  }

  if (!String(observaciones ?? '').trim()) {
    errores.observaciones = 'Escribe las observaciones de la evolución.';
  }

  return { valido: Object.keys(errores).length === 0, errores };
}

/**
 * Registra la evolución y marca la(s) actividad(es) como
 * realizada(s). Con citaId, la cita se cierra si ya no le quedan
 * actividades pendientes.
 */
export async function registrarEvolucionServicio({
  actividadIds = [],
  citaId = null,
  estado,
  observaciones,
  recomendaciones,
} = {}) {
  const ids = [...new Set((actividadIds ?? []).map(Number).filter((id) => id > 0))];

  if (ids.length === 0) {
    throw new Error('No hay actividades pendientes para marcar como realizadas.');
  }

  const validacion = validarEvolucion({ estado, observaciones });

  if (!validacion.valido) {
    const error = new Error(Object.values(validacion.errores)[0]);
    error.code = 'EVOLUCION_INVALIDA';
    error.errores = validacion.errores;
    throw error;
  }

  const resultado = await registrarEvolucionActividadesDAO({
    actividadIds: ids,
    citaId,
    estado: String(estado).toLowerCase(),
    observaciones: String(observaciones).trim(),
    recomendaciones: String(recomendaciones ?? '').trim() || null,
  });

  // Aviso: ¿alguna atención quedó con todo terminado?
  const atenciones = [
    ...new Set(resultado.evoluciones.map((e) => e.atencion_id).filter(Boolean)),
  ];
  const listas = [];

  for (const atencionId of atenciones) {
    try {
      const verificacion = await verificarAtencionListaParaFinalizar(atencionId);
      if (verificacion?.listaParaFinalizar) listas.push(atencionId);
    } catch {
      // Solo es informativo.
    }
  }

  return { ...resultado, atencionesListasParaFinalizar: listas };
}

export async function listarEvolucionesPorAtencionServicio(atencionId) {
  if (!atencionId) return [];
  return consultarEvolucionesPorAtencionDAO(atencionId);
}

export async function listarEvolucionesPorMascotaServicio(numeroHistoria, opciones) {
  if (!numeroHistoria) return [];
  return consultarEvolucionesPorMascotaDAO(numeroHistoria, opciones);
}

/** Cantidad de evoluciones por estado. */
export function contarPorEstado(evoluciones = []) {
  return ESTADOS_EVOLUCION.reduce(
    (cuenta, estado) => ({
      ...cuenta,
      [estado]: evoluciones.filter((e) => String(e.estado).toLowerCase() === estado).length,
    }),
    { total: evoluciones.length }
  );
}

/**
 * Tarjeta de la mascota en el formulario de evolución. Nunca
 * bloquea el formulario: si falla, devuelve null.
 */
export async function obtenerMascotaParaEvolucionServicio(datos = {}) {
  if (!datos.atencionId && !datos.actividadId) return null;

  try {
    return await consultarMascotaParaEvolucionDAO(datos);
  } catch (error) {
    log.warn('[EVOLUCIONES] No se pudo leer la mascota:', error?.message);
    return null;
  }
}
