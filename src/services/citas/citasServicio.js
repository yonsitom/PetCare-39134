import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/citas/citasServicio.js');

/**
 * ============================================================
 * PETCARE - SERVICIO DE CITAS
 * RF51: Programar y cancelar citas de atención veterinaria.
 *
 * Responsabilidad:
 * - Validar los datos de programación.
 * - Verificar que la mascota esté activa.
 * - Verificar que la atención esté activa.
 * - Evitar citas duplicadas.
 * - Registrar citas individuales (compatibilidad RF51).
 * - Registrar citas agrupando varias actividades.
 * - Validar las condiciones para cancelar.
 *
 * El servicio no accede directamente a Supabase.
 * Todas las operaciones de persistencia se realizan mediante citasDAO.
 * ============================================================
 */

import { consultarDatosConsultaDeAtencion } from '../../dao/atencion/atencionesDAO';
import {
  construirConfiguracion,
  horariosDelDia,
  validarCupo,
} from '../../utils/agendaCitas';
import * as citasDAO from '../../dao/citas/citasDAO';
import { consultarSeguimientoAtencionDAO } from '../../dao/seguimiento/informeSeguimientoDAO';
import { actualizarEstadoActividad } from '../../dao/actividades/actividadesDAO';
import { verificarAtencionListaParaFinalizar } from '../../dao/atencion/verificarAtencionDAO';

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function normalizar(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizarHistoria(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

/**
 * Comprueba que la fecha tenga formato YYYY-MM-DD
 * y que corresponda a una fecha real.
 */
function fechaValida(fecha) {
  if (
    typeof fecha !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
  ) {
    return false;
  }

  const [anio, mes, dia] = fecha.split('-').map(Number);
  const fechaComprobacion = new Date(anio, mes - 1, dia);

  return (
    fechaComprobacion.getFullYear() === anio &&
    fechaComprobacion.getMonth() === mes - 1 &&
    fechaComprobacion.getDate() === dia
  );
}

/**
 * Comprueba que la hora tenga formato HH:mm o HH:mm:ss.
 */
function horaValida(hora) {
  if (typeof hora !== 'string') {
    return false;
  }

  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(hora);
}

/**
 * Comprueba que la fecha y hora sean posteriores al momento actual.
 * Se utiliza la hora local del dispositivo.
 */
function fechaHoraEsFutura(fecha, hora) {
  if (!fechaValida(fecha) || !horaValida(hora)) {
    return false;
  }

  const horaNormalizada =
    hora.length === 5 ? `${hora}:00` : hora;

  const fechaHoraCita = new Date(
    `${fecha}T${horaNormalizada}`
  );

  if (Number.isNaN(fechaHoraCita.getTime())) {
    return false;
  }

  return fechaHoraCita.getTime() > Date.now();
}

/**
 * RF51 - Comprobar si la mascota está activa.
 */
function mascotaEstaActiva(mascota) {
  if (!mascota) {
    return false;
  }

  const estado = normalizar(mascota.estado);

  return estado === 'activo' || estado === 'activa';
}


// ============================================================
// RF51 - PROGRAMAR UNA CITA INDIVIDUAL (COMPATIBILIDAD)
// ============================================================

/**
 * Se conserva para mantener compatibilidad con las pruebas
 * y los flujos anteriores de RF51.
 *
 * La programación nueva con varias actividades utiliza
 * programarCitaConActividades().
 */
export async function programarCita(datos = {}) {
  try {
    const numeroHistoria = normalizarHistoria(
      datos.numero_historia
    );

    const fechaProgramada = String(
      datos.fecha_programada ?? ''
    ).trim();

    const horaCita = String(
      datos.hora_cita ?? ''
    ).trim();

    const motivoCita = String(
      datos.motivo_cita ?? ''
    ).trim();

    const descripcionCita = String(
      datos.descripcion_cita ?? ''
    ).trim();

    // CP02: validar campos obligatorios.
    if (
      !numeroHistoria ||
      !fechaProgramada ||
      !horaCita ||
      !motivoCita
    ) {
      return {
        ok: false,
        mensaje: 'Complete los campos obligatorios',
        data: null,
      };
    }

    // CP03: validar fecha y hora futuras.
    if (!fechaHoraEsFutura(fechaProgramada, horaCita)) {
      return {
        ok: false,
        mensaje:
          'Seleccione una fecha y hora posteriores a la actual',
        data: null,
      };
    }

    // CP05: verificar que la mascota exista y esté activa.
    const mascota = await citasDAO.buscarMascotaPorHistoria(
      numeroHistoria
    );

    if (!mascotaEstaActiva(mascota)) {
      return {
        ok: false,
        mensaje:
          'No se puede programar una cita para una mascota inactiva',
        data: null,
      };
    }

    // CP04: comprobar que no exista otra cita en el mismo horario.
    const citaDuplicada = await citasDAO.buscarCitaDuplicada(
      numeroHistoria,
      fechaProgramada,
      horaCita
    );

    if (citaDuplicada) {
      return {
        ok: false,
        mensaje:
          'La mascota ya tiene una cita programada en ese horario',
        data: null,
      };
    }

    // CP01: guardar la cita individual.
    const cita = await citasDAO.insertarCita({
      numero_historia: numeroHistoria,
      fecha_programada: fechaProgramada,
      hora_cita: horaCita,
      motivo_cita: motivoCita,
      descripcion_cita: descripcionCita,
      estado: 'Programada',
    });

    if (!cita || !cita.cita_id) {
      throw new Error('No se recibió la cita registrada.');
    }

    return {
      ok: true,
      mensaje: 'La cita se programó correctamente.',
      data: cita,
    };
  } catch (error) {
    log.error(
      'RF51 - Error en programarCita:',
      error?.message ?? error
    );

    return {
      ok: false,
      mensaje:
        'No fue posible completar la operación. Intente nuevamente',
      data: null,
    };
  }
}

// ============================================================
// RF51 - PROGRAMAR UNA CITA CON VARIAS ACTIVIDADES
// ============================================================

/**
 * Recibe:
 * {
 *   atencion_id: 12,
 *   actividad_ids: [25, 26, 27],
 *   fecha_programada: '2026-11-28',
 *   hora_cita: '10:30',
 *   motivo_cita: 'Seguimiento veterinario',
 *   descripcion_cita: 'Actividades de seguimiento',
 *   duracion_estimada_minutos: 60,
 *   confirmar_sobrecupo: false
 * }
 *
 * La operación se ejecuta mediante una función PostgreSQL
 * transaccional que controla:
 * - Pertenencia y disponibilidad de actividades.
 * - Duración estimada de la cita.
 * - Cruces de horario de la misma mascota.
 * - Capacidad simultánea de la agenda.
 */
export async function programarCitaConActividades(datos = {}) {
  try {
    const atencionId = Number(datos.atencion_id);

    const actividadIds = Array.isArray(datos.actividad_ids)
      ? datos.actividad_ids.map(Number)
      : [];

    const fechaProgramada = String(
      datos.fecha_programada ?? ''
    ).trim();

    const horaCita = String(
      datos.hora_cita ?? ''
    ).trim();

    const motivoCita = String(
      datos.motivo_cita ?? ''
    ).trim();

    const descripcionCita = String(
      datos.descripcion_cita ?? ''
    ).trim();

    const duracion = 
      datos.duracion_estimada_minutos === undefined ||
      datos.duracion_estimada_minutos === null ||
      datos.duracion_estimada_minutos === ''
        ? null
        : Number(datos.duracion_estimada_minutos);

    const confirmarSobrecupo =
      datos.confirmar_sobrecupo === true;

    // CP01: validar identificador de atención.
    if (
      !Number.isSafeInteger(atencionId) ||
      atencionId <= 0
    ) {
      return {
        ok: false,
        mensaje: 'Seleccione una atención válida.',
        data: null,
      };
    }

    // CP02: validar que existan actividades seleccionadas.
    if (actividadIds.length === 0) {
      return {
        ok: false,
        mensaje: 'Seleccione al menos una actividad.',
        data: null,
      };
    }

    // CP03: validar identificadores de actividades.
    if (
      actividadIds.some(
        (id) => !Number.isSafeInteger(id) || id <= 0
      )
    ) {
      return {
        ok: false,
        mensaje: 'La selección contiene actividades no válidas.',
        data: null,
      };
    }

    // CP04: impedir identificadores repetidos.
    if (new Set(actividadIds).size !== actividadIds.length) {
      return {
        ok: false,
        mensaje: 'No puede seleccionar una actividad más de una vez.',
        data: null,
      };
    }

    // CP05: validar campos obligatorios.
    if (!fechaProgramada || !horaCita || !motivoCita) {
      return {
        ok: false,
        mensaje: 'Complete la fecha, hora y motivo de la cita.',
        data: null,
      };
    }

    // CP06: validar fecha y hora futuras.
    if (!fechaHoraEsFutura(fechaProgramada, horaCita)) {
      return {
        ok: false,
        mensaje:
          'Seleccione una fecha y hora posteriores a la actual.',
        data: null,
      };
    }

    // CP07: validar duración personalizada cuando se envíe.
    if (
      duracion !== null &&
      (
        !Number.isSafeInteger(duracion) ||
        duracion < 1 ||
        duracion > 1440
      )
    ) {
      return {
        ok: false,
        mensaje:
          'La duración debe ser un número entero entre 1 y 1440 minutos.',
        data: null,
      };
    }

    // CP08: consultar la atención seleccionada.
    const atencion = await citasDAO.obtenerAtencionPorId(
      atencionId
    );

    if (!atencion) {
      return {
        ok: false,
        mensaje: 'No se encontró la atención seleccionada.',
        data: null,
      };
    }

    if (normalizar(atencion.estado) !== 'activa') {
      return {
        ok: false,
        mensaje:
          'No se pueden programar actividades en una atención finalizada.',
        data: null,
      };
    }

    // CP09: verificar que la mascota de la atención esté activa.
    const mascota = await citasDAO.buscarMascotaPorHistoria(
      atencion.numero_historia
    );

    if (!mascotaEstaActiva(mascota)) {
      return {
        ok: false,
        mensaje:
          'No se pueden programar citas para una mascota inactiva.',
        data: null,
      };
    }

    // CP09b: cupos. Se vuelve a verificar justo antes de guardar
    // con las citas actuales del día (otra persona pudo ocupar el
    // horario mientras se llenaba el formulario).
    let duracionFinal = duracion;

    if (
      typeof citasDAO.consultarCitasPorFecha === 'function' &&
      typeof citasDAO.consultarTiposDeActividades === 'function'
    ) {
      const [actividadesNuevas, citasDelDia, config] = await Promise.all([
        citasDAO.consultarTiposDeActividades(actividadIds),
        citasDAO.consultarCitasPorFecha(fechaProgramada),
        obtenerConfiguracionAgenda(),
      ]);

      const cupo = validarCupo({
        citas: citasDelDia,
        fecha: fechaProgramada,
        hora: horaCita,
        actividades: actividadesNuevas,
        duracion: duracionFinal,
        config,
        excluirCitaId: datos.cita_id ?? null,
      });

      if (!cupo.ok) {
        return {
          ok: false,
          sinCupo: true,
          mensaje: cupo.mensaje,
          data: null,
        };
      }

      duracionFinal = cupo.duracion;
    }

    // CP10: ejecutar la operación transaccional.
    const resultado = await citasDAO.insertarCitaConActividades({
      atencion_id: atencionId,
      actividad_ids: actividadIds,
      fecha_programada: fechaProgramada,
      hora_cita: horaCita,
      motivo_cita: motivoCita,
      descripcion_cita: descripcionCita,
      duracion_estimada_minutos: duracionFinal,
      confirmar_sobrecupo: confirmarSobrecupo,
    });

    // CP11: devolver la advertencia de sobrecupo.
    // No se registra una cita en este primer intento.
    // La vista deberá solicitar confirmación al usuario.
    if (
      resultado?.requiere_confirmacion_sobrecupo === true
    ) {
      return {
        ok: false,
        requiere_confirmacion_sobrecupo: true,
        mensaje:
          resultado.mensaje ||
          'El horario supera la capacidad recomendada. ¿Deseas continuar?',
        data: resultado,
      };
    }

    // CP12: comprobar el resultado de la programación.
    if (resultado?.ok === false) {
      return {
        ok: false,
        mensaje:
          resultado.mensaje ||
          'No se pudo programar la cita.',
        data: resultado,
      };
    }

    return {
      ok: true,
      mensaje:
        resultado?.mensaje ||
        'La cita y sus actividades se programaron correctamente.',
      data: resultado,
    };
  } catch (error) {
    log.error(
      'RF51 - Error en programarCitaConActividades:',
      error?.message ?? error
    );

    return {
      ok: false,
      mensaje:
        error?.message ||
        'No fue posible programar la cita con sus actividades.',
      data: null,
    };
  }
}


  








// ============================================================
// RF51 - CANCELAR UNA CITA
// ============================================================

/**
 * No permite cancelar:
 * - Una cita inexistente.
 * - Una cita que ya no está Programada.
 * - Una cita que ya tiene una atención iniciada.
 *
 * La cancelación activa el trigger PostgreSQL que libera
 * las relaciones vigentes de detalle_cita.
 */
export async function cancelarCita(citaId) {
  try {
    if (
      citaId === undefined ||
      citaId === null ||
      String(citaId).trim() === ''
    ) {
      return {
        ok: false,
        mensaje: 'Seleccione una cita para cancelar.',
        data: null,
      };
    }

    const cita = await citasDAO.obtenerCitaPorId(citaId);

    if (!cita) {
      return {
        ok: false,
        mensaje: 'No se encontró la cita seleccionada.',
        data: null,
      };
    }

    if (cita.estado !== 'Programada') {
      return {
        ok: false,
        mensaje: 'La cita seleccionada no se puede cancelar.',
        data: null,
      };
    }

    // CP10: no cancelar si ya existe una atención vinculada.
    const atencion = await citasDAO.obtenerAtencionPorCita(
      citaId
    );

    if (atencion) {
      return {
        ok: false,
        mensaje:
          'No se puede cancelar una cita cuya atención ya se inició.',
        data: null,
      };
    }

    const citaActualizada =
      await citasDAO.actualizarEstadoCita(
        citaId,
        'Cancelada'
      );

    if (
      !citaActualizada ||
      citaActualizada.estado !== 'Cancelada'
    ) {
      throw new Error('No se pudo actualizar el estado de la cita.');
    }

    return {
      ok: true,
      mensaje: 'La cita se canceló correctamente.',
      data: citaActualizada,
    };
  } catch (error) {
    log.error(
      'RF51 - Error en cancelarCita:',
      error?.message ?? error
    );

    return {
      ok: false,
      mensaje:
        error?.message ||
        'No fue posible completar la operación. Intente nuevamente',
      data: null,
    };
  }
}

/**
 * ============================================================
 * SEGUIMIENTO:
 * CONSULTAR TODAS LAS CITAS DE UNA MASCOTA
 * ============================================================
 */
export async function obtenerCitasPorMascotaServicio(
  numeroHistoria
) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Seleccione una mascota para consultar sus citas.'
    );
  }

  try {
    const citas = await citasDAO.consultarCitasPorMascota(
      historia
    );

    return Array.isArray(citas) ? citas : [];
  } catch (error) {
    log.error(
      'Error en servicio de citas de seguimiento:',
      error
    );

    throw new Error(
      error?.message ||
      'No se pudieron consultar las citas de la mascota.'
    );
  }
}
/**
 * ============================================================
 * SEGUIMIENTO - ACTIVIDADES PENDIENTES DE PROGRAMACIÓN
 * ============================================================
 *
 * Consulta las actividades pendientes de una mascota que
 * todavía no tienen una relación vigente con una cita.
 */
export async function obtenerActividadesPendientesProgramacionServicio(
  numeroHistoria
) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Seleccione una mascota para consultar sus actividades pendientes.'
    );
  }

  try {
    const actividades =
      await citasDAO.consultarActividadesPendientesProgramacion(
        historia
      );

    return Array.isArray(actividades) ? actividades : [];
  } catch (error) {
    log.error(
      'Error consultando actividades pendientes de programación:',
      error
    );

    throw new Error(
      error?.message ||
      'No se pudieron consultar las actividades pendientes de programación.'
    );
  }
}

/**
 * ============================================================
 * PETCARE - CITAS
 * CONSULTAR Y BUSCAR MASCOTAS
 * ============================================================
 */

/**
 * Lista las mascotas activas disponibles para citas.
 */
export async function listarMascotasParaCitasServicio() {
  try {
    const mascotas = await citasDAO.listarMascotasParaCitas();

    return Array.isArray(mascotas) ? mascotas : [];
  } catch (error) {
    log.error(
      'Citas: error listando mascotas:',
      error?.message ?? error
    );

    throw new Error(
      error?.message ||
      'No se pudieron cargar las mascotas.'
    );
  }
}

/**
 * Busca mascotas activas por nombre o número de historia.
 */
export async function buscarMascotasParaCitasServicio(termino) {
  const busqueda = String(termino ?? '').trim();

  try {
    const mascotas = await citasDAO.buscarMascotasParaCitas(
      busqueda
    );

    return Array.isArray(mascotas) ? mascotas : [];
  } catch (error) {
    log.error(
      'Citas: error buscando mascotas:',
      error?.message ?? error
    );

    throw new Error(
      error?.message ||
      'No se pudieron buscar las mascotas.'
    );
  }
}

/**
 * ============================================================
 * PETCARE - CITAS
 * SERVICIOS DE BANDEJA GENERAL
 * ============================================================
 */

/**
 * Obtiene todas las citas, independientemente de su estado.
 */
export async function obtenerTodasLasCitasServicio() {
  try {
    return await citasDAO.consultarTodasLasCitas();
  } catch (error) {
    log.error(
      'Servicio: error obteniendo todas las citas:',
      error.message
    );
    throw error;
  }
}

/**
 * Obtiene las actividades pendientes disponibles
 * para programar citas de todas las mascotas.
 */
export async function obtenerTodasLasActividadesPendientesServicio() {
  try {
    return await citasDAO.consultarTodasLasActividadesPendientes();
  } catch (error) {
    log.error(
      'Servicio: error obteniendo actividades pendientes:',
      error.message
    );
    throw error;
  }
}


// ============================================================
// RF51 - ACTUALIZAR ESTADO DE LA CITA
// Programada -> Realizada | No realizada
// ============================================================
//
// Al cambiar el estado de la cita se actualizan las actividades
// vinculadas en el módulo Atenciones:
//   Realizada    -> actividades pendientes pasan a "Completada".
//   No realizada -> actividades pendientes pasan a "No realizada"
//                   con el mismo motivo.
//
// La atención NO se finaliza automáticamente (regla RF26: solo
// con confirmación expresa). Se informa cuáles quedaron listas.

export const ESTADOS_CITA = {
  PROGRAMADA: 'Programada',
  REALIZADA: 'Realizada',
  NO_REALIZADA: 'No realizada',
};

const ESTADO_ACTIVIDAD_SEGUN_CITA = {
  [ESTADOS_CITA.REALIZADA]: 'Completada',
  [ESTADOS_CITA.NO_REALIZADA]: 'No realizada',
};

// Estados desde los que una cita todavía puede cerrarse.
const ESTADOS_CITA_ABIERTA = ['Programada', 'Confirmada'];

function esErrorDeEstadoNoPermitido(error) {
  const codigo = String(error?.code ?? '');
  const mensaje = String(error?.message ?? '').toLowerCase();

  return (
    codigo === '23514' || // check_violation
    codigo === '22P02' || // valor inválido para un tipo ENUM
    mensaje.includes('check constraint') ||
    mensaje.includes('invalid input value for enum')
  );
}

export async function actualizarEstadoCitaServicio(
  citaId,
  nuevoEstado,
  motivo = ''
) {
  if (
    citaId === undefined ||
    citaId === null ||
    String(citaId).trim() === ''
  ) {
    throw new Error('Seleccione la cita que desea actualizar.');
  }

  const estadoActividad = ESTADO_ACTIVIDAD_SEGUN_CITA[nuevoEstado];

  if (!estadoActividad) {
    throw new Error(
      'Selecciona un estado válido: Realizada o No realizada.'
    );
  }

  const motivoLimpio = String(motivo ?? '').trim();

  if (nuevoEstado === ESTADOS_CITA.NO_REALIZADA && !motivoLimpio) {
    throw new Error(
      'Indica el motivo por el que la cita no se realizó.'
    );
  }

  // 1. Validar la cita.
  const cita = await citasDAO.obtenerCitaPorId(citaId);

  if (!cita) {
    throw new Error('No se encontró la cita seleccionada.');
  }

  if (!ESTADOS_CITA_ABIERTA.includes(cita.estado)) {
    throw new Error(
      `La cita ya está en estado "${cita.estado}" y no se puede modificar.`
    );
  }

  // 2. Actividades vigentes de la cita que siguen pendientes.
  const actividades = await citasDAO.consultarActividadesDeCita(citaId);

  const porActualizar = actividades.filter(
    (actividad) =>
      actividad.actividad_disponible &&
      actividad.estado_relacion === 'Vigente' &&
      actividad.eliminado !== true &&
      actividad.estado === 'Pendiente'
  );

  // Origen del bug "cita realizada sin actividades": antes se
  // podía cerrar una cita sin actividades vigentes. Ya no.
  if (porActualizar.length === 0) {
    throw new Error(
      'Esta cita no tiene actividades pendientes vinculadas, por eso no se puede cerrar. ' +
        'Revisa sus actividades en el módulo Atenciones.'
    );
  }

  const atencionCerrada = porActualizar.find(
    (actividad) => actividad.estado_atencion !== 'Activa'
  );

  if (atencionCerrada) {
    throw new Error(
      `La atención #${atencionCerrada.atencion_id} ya está finalizada; no se pueden cambiar sus actividades.`
    );
  }

  // 3. Cambiar el estado de la cita primero: si la base de datos
  //    todavía no acepta el estado, no se toca ninguna actividad.
  const estadoAnterior = cita.estado;
  let citaActualizada;

  try {
    citaActualizada = await citasDAO.actualizarEstadoCita(
      citaId,
      nuevoEstado,
      nuevoEstado === ESTADOS_CITA.NO_REALIZADA ? motivoLimpio : null
    );
  } catch (error) {
    if (esErrorDeEstadoNoPermitido(error)) {
      throw new Error(
        `La base de datos aún no acepta el estado "${nuevoEstado}" para las citas. ` +
          'Ejecuta el script supabase_estados_citas.sql en el SQL Editor de Supabase.'
      );
    }

    throw new Error(
      error?.message || 'No se pudo actualizar el estado de la cita.'
    );
  }

  // 4. Actualizar las actividades en el módulo Atenciones.
  const actualizadas = [];

  for (const actividad of porActualizar) {
    try {
      await actualizarEstadoActividad(
        actividad.actividad_id,
        estadoActividad,
        estadoActividad === 'No realizada' ? motivoLimpio : null
      );

      actualizadas.push(actividad.actividad_id);
    } catch (error) {
      // Compensación: devolver la cita a su estado anterior.
      try {
        await citasDAO.actualizarEstadoCita(citaId, estadoAnterior);
      } catch (errorReversion) {
        log.error(
          'RF51 - No se pudo revertir la cita:',
          errorReversion?.message ?? errorReversion
        );
      }

      const avance = actualizadas.length
        ? ` Ya se habían actualizado las actividades #${actualizadas.join(', #')}.`
        : '';

      throw new Error(
        `No se pudo actualizar la actividad #${actividad.actividad_id}: ` +
          `${error?.message ?? 'error desconocido'}.${avance} ` +
          `La cita volvió a "${estadoAnterior}".`
      );
    }
  }

  // 5. Informar qué atenciones quedaron con todas sus
  //    actividades terminadas (listas para finalizar).
  const idsAtenciones = [
    ...new Set(porActualizar.map((actividad) => actividad.atencion_id)),
  ].filter(Boolean);

  const atencionesListas = [];

  for (const atencionId of idsAtenciones) {
    try {
      const verificacion =
        await verificarAtencionListaParaFinalizar(atencionId);

      if (verificacion?.listaParaFinalizar) {
        atencionesListas.push(atencionId);
      }
    } catch (error) {
      log.warn(
        'RF51 - No se pudo verificar la atención',
        atencionId,
        error?.message ?? error
      );
    }
  }

  const plural = actualizadas.length === 1 ? '' : 'es';
  let mensaje =
    `La cita quedó como "${nuevoEstado}".` +
    (actualizadas.length
      ? ` ${actualizadas.length} actividad${plural} pasaron a "${estadoActividad}" en Atenciones.`
      : '');

  if (atencionesListas.length) {
    mensaje +=
      ` La atención #${atencionesListas.join(', #')} ya tiene todas sus actividades terminadas: ` +
      'puedes finalizarla desde el módulo Atenciones.';
  }

  return {
    ok: true,
    mensaje,
    data: {
      cita: citaActualizada,
      actividadesActualizadas: actualizadas,
      atencionesListasParaFinalizar: atencionesListas,
    },
  };
}

/**
 * ============================================================
 * INICIO: MARCAR UNA ACTIVIDAD DE UNA CITA
 * ============================================================
 *
 * Desde "Próximas actividades" se marca UNA actividad como
 * Realizada o No realizada, sin pasar por "Programar cita".
 *
 * - Si es la única actividad pendiente de la cita, se cierra la
 *   cita con el mismo flujo del módulo Citas (cita y actividad
 *   quedan en el mismo estado).
 * - Si la cita tiene otras actividades pendientes, solo cambia
 *   esta actividad; la cita sigue abierta para las demás.
 *
 * Así el estado sigue saliendo de Citas y la actividad deja de
 * aparecer como pendiente.
 */
export async function marcarActividadDeCitaServicio({
  actividadId,
  citaId,
  estado,
  motivo = '',
}) {
  if (!actividadId || !citaId) {
    throw new Error('No se encontró la cita de esta actividad.');
  }

  const estadoActividad = ESTADO_ACTIVIDAD_SEGUN_CITA[estado];

  if (!estadoActividad) {
    throw new Error('Selecciona un estado válido: Realizada o No realizada.');
  }

  const motivoLimpio = String(motivo ?? '').trim();

  if (estado === ESTADOS_CITA.NO_REALIZADA && !motivoLimpio) {
    throw new Error('Indica el motivo por el que la actividad no se realizó.');
  }

  const actividades = await citasDAO.consultarActividadesDeCita(citaId);

  const pendientes = actividades.filter(
    (actividad) =>
      actividad.actividad_disponible &&
      actividad.estado_relacion === 'Vigente' &&
      actividad.eliminado !== true &&
      actividad.estado === 'Pendiente'
  );

  const actividad = pendientes.find(
    (item) => Number(item.actividad_id) === Number(actividadId)
  );

  if (!actividad) {
    throw new Error(
      'Esta actividad ya no está pendiente. Actualiza la lista para ver su estado.'
    );
  }

  if (pendientes.length === 1) {
    return actualizarEstadoCitaServicio(citaId, estado, motivoLimpio);
  }

  if (actividad.estado_atencion && actividad.estado_atencion !== 'Activa') {
    throw new Error(
      `La atención #${actividad.atencion_id} ya está finalizada; no se pueden cambiar sus actividades.`
    );
  }

  await actualizarEstadoActividad(
    actividad.actividad_id,
    estadoActividad,
    estadoActividad === 'No realizada' ? motivoLimpio : null
  );

  return {
    mensaje:
      estado === ESTADOS_CITA.REALIZADA
        ? 'La actividad quedó como realizada.'
        : 'La actividad quedó como no realizada.',
  };
}


// ============================================================
// AGENDA - CONFIGURACIÓN, HORARIOS DISPONIBLES Y DETALLE
// ============================================================

/** Configuración de la agenda (Supabase + valores por defecto). */
export async function obtenerConfiguracionAgenda() {
  try {
    const { tipos, configuracion } =
      await citasDAO.consultarConfiguracionAgenda();

    return construirConfiguracion(tipos, configuracion);
  } catch (error) {
    log.warn('Agenda: configuración por defecto.', error?.message);
    return construirConfiguracion();
  }
}

/**
 * Horarios de una fecha para las actividades elegidas, cada uno
 * con estado libre / ultimo (queda 1 cupo) / lleno / no_disponible.
 */
export async function obtenerHorariosDisponiblesServicio({
  fecha,
  actividadIds = [],
  excluirCitaId = null,
}) {
  if (!fecha) {
    throw new Error('Selecciona una fecha.');
  }

  const [actividades, citasDelDia, config] = await Promise.all([
    citasDAO.consultarTiposDeActividades(actividadIds),
    citasDAO.consultarCitasPorFecha(fecha),
    obtenerConfiguracionAgenda(),
  ]);

  const { duracion, horarios } = horariosDelDia({
    citas: citasDelDia,
    fecha,
    actividades,
    config,
    excluirCitaId,
  });

  return { config, duracion, horarios };
}

/**
 * Detalle de la atención de una cita ("Ver atención").
 * Las actividades traen lo que realmente se registró en el módulo
 * Actividades (datos específicos y detalle), no solo su nombre.
 */
export async function obtenerDetalleAtencionCitaServicio(atencionId) {
  try {
    return await consultarSeguimientoAtencionDAO(atencionId);
  } catch (error) {
    log.warn(
      'Citas: no se pudo leer el detalle completo; se usa el resumen.',
      error?.message ?? error
    );
  }

  const detalle = await citasDAO.consultarDetalleAtencionParaCita(atencionId);

  let consulta = null;

  try {
    consulta = await consultarDatosConsultaDeAtencion(atencionId);
  } catch (error) {
    consulta = null;
  }

  return { ...detalle, consulta };
}
