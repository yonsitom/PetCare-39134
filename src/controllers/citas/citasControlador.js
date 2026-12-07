import { createLogger } from '../../utils/logger';
const log = createLogger('src/controllers/citas/citasControlador.js');

/**
 * ============================================================
 * PETCARE - CONTROLADOR DE CITAS
 * RF51: Consulta y programación de citas.
 * ============================================================
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 *
 * Responsabilidades:
 * - Recibir las solicitudes de la vista.
 * - Validar los datos básicos de entrada.
 * - Delegar las operaciones al servicio de Citas.
 * - Propagar los errores para que la vista pueda mostrarlos.
 */

import {
  obtenerCitasPorMascotaServicio,
obtenerTodasLasCitasServicio,
obtenerTodasLasActividadesPendientesServicio,
  obtenerActividadesPendientesProgramacionServicio,
  programarCitaConActividades,
  cancelarCita,
  actualizarEstadoCitaServicio,
  marcarActividadDeCitaServicio,
  listarMascotasParaCitasServicio,
  buscarMascotasParaCitasServicio,
  obtenerHorariosDisponiblesServicio,
  obtenerDetalleAtencionCitaServicio,
} from '../../services/citas/citasServicio';

/**
 * Consulta las citas registradas de una mascota.
 *
 * @param {string} numeroHistoria
 * @returns {Promise<Array>}
 */
export async function obtenerCitasPorMascotaControlador(
  numeroHistoria
) {
  if (!numeroHistoria || !String(numeroHistoria).trim()) {
    throw new Error(
      'Debes indicar el número de historia de la mascota.'
    );
  }

  return await obtenerCitasPorMascotaServicio(
    String(numeroHistoria).trim()
  );
}

/**
 * Consulta las actividades pendientes que pueden programarse
 * para una mascota.
 *
 * @param {string} numeroHistoria
 * @returns {Promise<Array>}
 */
export async function obtenerActividadesPendientesCitaControlador(
  numeroHistoria
) {
  if (!numeroHistoria || !String(numeroHistoria).trim()) {
    throw new Error(
      'Debes indicar el número de historia de la mascota.'
    );
  }

  return await obtenerActividadesPendientesProgramacionServicio(
    String(numeroHistoria).trim()
  );
}

/**
 * Programa una cita con las actividades seleccionadas.
 *
 * La validación de negocio y el registro transaccional
 * corresponden al servicio y al DAO.
 *
 * @param {Object} datos
 * @returns {Promise<Object>}
 */
export async function programarCitaControlador(datos = {}) {
  if (!datos.atencion_id) {
    throw new Error(
      'Debes seleccionar una atención para programar la cita.'
    );
  }

  if (
    !Array.isArray(datos.actividad_ids) ||
    datos.actividad_ids.length === 0
  ) {
    throw new Error(
      'Debes seleccionar al menos una actividad para la cita.'
    );
  }

  if (!datos.fecha_programada) {
    throw new Error(
      'Debes indicar la fecha de la cita.'
    );
  }

  if (!datos.hora_cita) {
    throw new Error(
      'Debes indicar la hora de la cita.'
    );
  }

  return await programarCitaConActividades(datos);
}

/**
 * Cancela una cita según las reglas de negocio del servicio.
 *
 * @param {number|string} citaId
 * @returns {Promise<Object>}
 */
export async function cancelarCitaControlador(citaId) {
  if (!citaId) {
    throw new Error(
      'Debes indicar la cita que deseas cancelar.'
    );
  }

  return await cancelarCita(citaId);
}

/**
 * ============================================================
 * PETCARE - CONTROLADOR DE CITAS
 * CONSULTAR MASCOTAS
 * ============================================================
 */

/**
 * Lista las mascotas activas disponibles para citas.
 */
export async function listarMascotasParaCitasControlador() {
  return await listarMascotasParaCitasServicio();
}

/**
 * Busca mascotas por nombre o número de historia.
 */
export async function buscarMascotasParaCitasControlador(
  termino
) {
  const busqueda = String(termino ?? '').trim();

  if (!busqueda) {
    return await listarMascotasParaCitasServicio();
  }

  return await buscarMascotasParaCitasServicio(busqueda);
}

/**
 * ============================================================
 * PETCARE - CITAS
 * CONTROLADORES DE BANDEJA GENERAL
 * ============================================================
 */

export async function obtenerTodasLasCitasControlador() {
  try {
    return await obtenerTodasLasCitasServicio();
  } catch (error) {
    log.error(
      'Controlador: error consultando todas las citas:',
      error.message
    );
    throw error;
  }
}

export async function obtenerTodasLasActividadesPendientesControlador() {
  try {
    return await obtenerTodasLasActividadesPendientesServicio();
  } catch (error) {
    log.error(
      'Controlador: error consultando actividades pendientes:',
      error.message
    );
    throw error;
  }
}

/**
 * Cambia el estado de una cita a Realizada o No realizada
 * y actualiza las actividades vinculadas en Atenciones.
 *
 * @param {number|string} citaId
 * @param {'Realizada'|'No realizada'} nuevoEstado
 * @param {string} [motivo] Obligatorio si es "No realizada".
 * @returns {Promise<Object>} { ok, mensaje, data }
 */
export async function actualizarEstadoCitaControlador(
  citaId,
  nuevoEstado,
  motivo = ''
) {
  if (!citaId) {
    throw new Error('Debes indicar la cita que deseas actualizar.');
  }

  return await actualizarEstadoCitaServicio(citaId, nuevoEstado, motivo);
}


// ============================================================
// AGENDA: HORARIOS Y DETALLE DE ATENCIÓN
// ============================================================

export async function obtenerHorariosDisponiblesControlador(datos = {}) {
  return await obtenerHorariosDisponiblesServicio(datos);
}

export async function obtenerDetalleAtencionCitaControlador(atencionId) {
  if (!atencionId) {
    throw new Error('No se indicó la atención.');
  }

  return await obtenerDetalleAtencionCitaServicio(atencionId);
}

// Inicio: marcar una actividad (de una cita) como realizada o no.
export async function marcarActividadDeCitaControlador(datos) {
  return await marcarActividadDeCitaServicio(datos ?? {});
}
