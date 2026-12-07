import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/atencion/informeSeguimientoServicio.js');
/**
 * ============================================================
 * PETCARE - SERVICIO DE INFORME DE SEGUIMIENTO (PDF)
 * ============================================================
 *
 * RF20: Consultar historial completo.
 * RF53: Consultar recetas.
 * RF54: Consultar dietas.
 *
 * Responsabilidad:
 * Obtener y organizar todos los datos del informe POR ATENCIÓN y
 * SIN REPETIDOS:
 *   mascota -> atenciones (orden cronológico) y, en cada una:
 *     citas, actividades, recetas con sus medicamentos y dieta,
 *     y evoluciones.
 * Cada registro se agrupa y se deduplica por su id (atención,
 * cita, actividad, receta, medicamento de la receta y evolución).
 * ============================================================
 */

import {
  consultarInformeSeguimientoDAO,
} from '../../dao/seguimiento/informeSeguimientoDAO';
import { consultarEvolucionesPorMascotaDAO } from '../../dao/evoluciones/evolucionesDAO';
import { medicamentosRecetaUnicos, unicosPor } from '../../utils/registrosUnicos';

function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

function marcaTiempo(...valores) {
  return valores.map((valor) => String(valor ?? '')).join(' ');
}

// Orden cronológico (más antiguo primero) con el id como desempate.
function cronologico(campoFecha, campoId, campoHora = null) {
  return (a, b) =>
    marcaTiempo(a?.[campoFecha], campoHora ? a?.[campoHora] : '').localeCompare(
      marcaTiempo(b?.[campoFecha], campoHora ? b?.[campoHora] : '')
    ) || Number(a?.[campoId] ?? 0) - Number(b?.[campoId] ?? 0);
}

function nombreActividad(actividad) {
  return String(actividad?.tipo ?? '').trim() || `Actividad N.º ${actividad?.actividad_id ?? ''}`;
}

/**
 * Función pura (se prueba sin Supabase): organiza el informe por
 * atención y quita los repetidos.
 */
export function organizarInformePorAtencion({ atenciones = [], citas = [], evoluciones = [] } = {}) {
  const atencionesUnicas = unicosPor(lista(atenciones), 'atencion_id').sort(
    cronologico('fecha_inicio', 'atencion_id')
  );

  // actividad_id -> atencion_id (para ubicar cada cita en su atención).
  const atencionDeActividad = new Map();

  atencionesUnicas.forEach((atencion) => {
    lista(atencion.actividades).forEach((actividad) => {
      atencionDeActividad.set(Number(actividad.actividad_id), Number(atencion.atencion_id));
    });
  });

  // Citas: cada una UNA vez, en la atención de sus actividades.
  const citasPorAtencion = new Map();
  const citasSinAtencion = [];

  unicosPor(lista(citas), 'cita_id').forEach((cita) => {
    const detalles = unicosPor(
      lista(cita.detalle_cita).filter((detalle) => detalle?.actividad_id !== null && detalle?.actividad_id !== undefined),
      'actividad_id'
    );

    const porAtencion = new Map();

    detalles.forEach((detalle) => {
      const atencionId =
        atencionDeActividad.get(Number(detalle.actividad_id)) ??
        (detalle.actividad?.atencion_id ? Number(detalle.actividad.atencion_id) : null);

      if (!atencionId) return;

      if (!porAtencion.has(atencionId)) porAtencion.set(atencionId, []);
      porAtencion.get(atencionId).push(detalle);
    });

    const { detalle_cita: _detalles, ...datosCita } = cita;

    if (porAtencion.size === 0) {
      citasSinAtencion.push({
        ...datosCita,
        actividades: detalles.map((detalle) => nombreActividad(detalle.actividad ?? detalle)),
      });
      return;
    }

    porAtencion.forEach((detallesAtencion, atencionId) => {
      if (!citasPorAtencion.has(atencionId)) citasPorAtencion.set(atencionId, []);

      citasPorAtencion.get(atencionId).push({
        ...datosCita,
        // Solo los NOMBRES de sus actividades: el detalle de cada
        // actividad ya está en la sección Actividades.
        actividades: detallesAtencion.map((detalle) =>
          nombreActividad(detalle.actividad ?? { actividad_id: detalle.actividad_id })
        ),
      });
    });
  });

  const evolucionesPorAtencion = new Map();

  unicosPor(lista(evoluciones), 'id').forEach((evolucion) => {
    const atencionId = Number(evolucion.atencion_id);
    if (!evolucionesPorAtencion.has(atencionId)) evolucionesPorAtencion.set(atencionId, []);
    evolucionesPorAtencion.get(atencionId).push(evolucion);
  });

  const resultado = atencionesUnicas.map((atencion) => {
    const id = Number(atencion.atencion_id);

    return {
      ...atencion,
      citas: lista(citasPorAtencion.get(id)).sort(cronologico('fecha_programada', 'cita_id', 'hora_cita')),
      actividades: unicosPor(lista(atencion.actividades), 'actividad_id').sort(
        cronologico('fecha_registro', 'actividad_id')
      ),
      recetas: unicosPor(lista(atencion.recetas), 'receta_id')
        .sort(cronologico('fecha_registro', 'receta_id'))
        .map((receta) => ({
          ...receta,
          detalle_receta: medicamentosRecetaUnicos(lista(receta.detalle_receta)),
        })),
      evoluciones: lista(evolucionesPorAtencion.get(id)).sort(cronologico('fecha', 'id')),
    };
  });

  const contar = (clave) => resultado.reduce((total, atencion) => total + atencion[clave].length, 0);

  return {
    atenciones: resultado,
    citas_sin_atencion: citasSinAtencion.sort(cronologico('fecha_programada', 'cita_id', 'hora_cita')),
    resumen: {
      total_atenciones: resultado.length,
      total_actividades: contar('actividades'),
      total_recetas: contar('recetas'),
      total_citas: contar('citas') + citasSinAtencion.length,
      total_evoluciones: contar('evoluciones'),
    },
  };
}

export async function obtenerInformeSeguimientoServicio(numeroHistoria) {
  const historia = String(numeroHistoria ?? '').trim().toUpperCase();

  if (!historia) {
    throw new Error('Seleccione una mascota para exportar el informe.');
  }

  const [informe, evoluciones] = await Promise.all([
    consultarInformeSeguimientoDAO(historia),
    // Si la tabla de evoluciones aún no existe, el PDF sale igual.
    consultarEvolucionesPorMascotaDAO(historia).catch((error) => {
      log.warn('[INFORME] Evoluciones no disponibles:', error?.message);
      return [];
    }),
  ]);

  if (!informe?.mascota) {
    throw new Error('No se encontró la información de la mascota.');
  }

  const organizado = organizarInformePorAtencion({
    atenciones: informe.atenciones,
    citas: informe.citas,
    evoluciones,
  });

  return {
    ...informe,
    ...organizado,
    // Las citas ya van dentro de cada atención (sin repetirse).
    citas: organizado.citas_sin_atencion,
  };
}
