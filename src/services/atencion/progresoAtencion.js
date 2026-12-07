/**
 * ============================================================
 * PETCARE - PROGRESO Y ESTADO DE UNA ATENCIÓN (función única)
 * ============================================================
 *
 * RF39: porcentaje de avance. RF26: atención lista para finalizar.
 *
 * Es la ÚNICA regla de cálculo: la usan el servicio de
 * actividades (al consultar, cambiar de estado y reactivar) y el
 * detalle de la atención. Así la barra de progreso, los contadores
 * y las tarjetas siempre muestran lo mismo.
 *
 * Reglas:
 * - Se cuentan las actividades vigentes (no eliminadas).
 * - La consulta inicial NO participa en el avance (tiene su
 *   propia sección).
 * - El estado sale de la columna estado de la actividad (lo que
 *   está guardado), no de la cita.
 * - Procesadas = Completadas + No realizadas.
 * - Lista para finalizar: hay al menos una actividad vigente y
 *   todas están Completadas o No realizadas.
 * - Estado de la atención: 'Finalizada' si ya lo está; si no,
 *   'Activa'. Una actividad reactivada (Pendiente) mantiene la
 *   atención Activa y le quita "lista para finalizar".
 * ============================================================
 */

function texto(valor) {
  return String(valor ?? '').trim().toLowerCase();
}

export function esActividadConsulta(actividad) {
  const tipo = texto(
    actividad?.tipo ||
      actividad?.tipos_actividad?.codigo ||
      actividad?.tipos_actividad?.nombre ||
      actividad?.tipo_actividad?.codigo ||
      actividad?.tipo_actividad?.nombre
  );

  return tipo === 'consulta';
}

/** 'completada' | 'no realizada' | 'pendiente' (según lo guardado). */
export function estadoGuardadoActividad(actividad) {
  const estado = texto(actividad?.estado);

  if (['completada', 'completado', 'realizada', 'realizado'].includes(estado)) {
    return 'completada';
  }

  if (['no realizada', 'no realizado'].includes(estado)) {
    return 'no realizada';
  }

  return 'pendiente';
}

export function calcularProgresoAtencion(actividades = [], { estadoAtencion = null } = {}) {
  const vigentes = (Array.isArray(actividades) ? actividades : []).filter(
    (actividad) => actividad && actividad.eliminado !== true
  );

  const medibles = vigentes.filter((actividad) => !esActividadConsulta(actividad));

  const completadas = medibles.filter(
    (actividad) => estadoGuardadoActividad(actividad) === 'completada'
  ).length;

  const noRealizadas = medibles.filter(
    (actividad) => estadoGuardadoActividad(actividad) === 'no realizada'
  ).length;

  const total = medibles.length;
  const procesadas = completadas + noRealizadas;
  const pendientes = total - procesadas;

  const porcentaje = total === 0 ? 0 : Math.round((procesadas / total) * 100);

  const todasProcesadas =
    vigentes.length > 0 &&
    vigentes.every((actividad) => estadoGuardadoActividad(actividad) !== 'pendiente');

  const finalizada = texto(estadoAtencion) === 'finalizada';

  return {
    actividades: vigentes,
    total,
    completadas,
    noRealizadas,
    pendientes,
    procesadas,
    porcentaje: Math.min(100, Math.max(0, porcentaje)),
    listaParaFinalizar: !finalizada && todasProcesadas,
    estadoAtencion: finalizada ? 'Finalizada' : 'Activa',
  };
}
