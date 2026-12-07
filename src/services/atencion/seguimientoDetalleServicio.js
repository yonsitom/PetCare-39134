import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/atencion/seguimientoDetalleServicio.js');

/**
 * ============================================================
 * PETCARE - SERVICIO DE DETALLE DEL SEGUIMIENTO
 * RF20: Información completa de la atención.
 * RF40: Información específica de las actividades.
 * ============================================================
 *
 * Arquitectura:
 * Controlador -> Servicio -> DAO -> Supabase.
 *
 * Este servicio complementa los datos del historial con la
 * información registrada en actividad_consulta.
 * ============================================================
 */

import {
  consultarDatosConsulta,
} from '../../dao/atencion/atencionesDAO';

import {
  listarAtencionesSeguimientoDAO,
  consultarSeguimientoAtencionDAO,
  consultarSeguimientoActividadDAO,
  consultarRecetasInformeDAO,
} from '../../dao/seguimiento/informeSeguimientoDAO';

import { consultarAtenciones } from '../../dao/atencion/atencionesDAO';
import { consultarMascotaPorId, consultarMascotas } from '../../dao/mascotas/mascotaDAO';
import {
  consultarEvolucionesPorAtencionDAO,
  consultarEvolucionesPorMascotaDAO,
} from '../../dao/evoluciones/evolucionesDAO';
import { agruparAtencionesPorMascota } from './mascotasAtencionesServicio';

import {
  consultarActividadPorId,
} from '../../dao/actividades/actividadesDAO';

function texto(valor) {
  return String(valor ?? '').trim();
}

function esConsulta(actividad) {
  const tipo = texto(
    actividad?.tipo ||
    actividad?.tipos_actividad?.nombre ||
    actividad?.tipos_actividad?.codigo
  ).toLowerCase();

  return (
    tipo.includes('consulta') ||
    texto(actividad?.tipos_actividad?.codigo).toUpperCase() ===
      'CONSULTA'
  );
}

function obtenerDetalleConsulta(consulta) {
  if (!consulta) return null;

  return {
    motivo_consulta: consulta.motivo_consulta ?? null,
    sintomas: consulta.sintomas ?? null,
    peso: consulta.peso ?? null,
    temperatura: consulta.temperatura ?? null,
    receta: consulta.receta ?? null,
  };
}

/**
 * Enriquece una actividad de consulta con los datos específicos
 * almacenados en actividad_consulta.
 */
export async function enriquecerActividadSeguimiento(actividad) {
  if (!actividad?.actividad_id) {
    return actividad;
  }

  if (!esConsulta(actividad)) {
    return actividad;
  }

  const consulta = await consultarDatosConsulta(
    actividad.actividad_id
  );

  return {
    ...actividad,
    datos_consulta: obtenerDetalleConsulta(consulta),
    motivo_consulta:
      consulta?.motivo_consulta ??
      actividad?.motivo_consulta ??
      null,
  };
}

/**
 * Enriquece todas las actividades de una atención y obtiene
 * el motivo de consulta para mostrarlo en el historial.
 */
export async function enriquecerAtencionSeguimiento(atencion) {
  const actividadesOriginales = Array.isArray(
    atencion?.actividades
  )
    ? atencion.actividades
    : [];

  const actividades = await Promise.all(
    actividadesOriginales.map((actividad) =>
      enriquecerActividadSeguimiento(actividad)
    )
  );

  const actividadConsulta = actividades.find(esConsulta);

  const motivoConsulta =
    actividadConsulta?.datos_consulta?.motivo_consulta ??
    actividadConsulta?.motivo_consulta ??
    atencion?.motivo_consulta ??
    null;

  return {
    ...atencion,
    actividades,
    motivo_consulta: motivoConsulta,
    total_actividades: actividades.length,
  };
}

/**
 * Devuelve una actividad con sus datos generales y específicos.
 */
export async function obtenerDetalleCompletoActividad(
  actividadId
) {
  if (!actividadId) {
    throw new Error('No se recibió el identificador de la actividad.');
  }

  const actividad = await consultarActividadPorId(
    actividadId
  );

  if (!actividad) {
    throw new Error('No se encontró la actividad solicitada.');
  }

  let datosConsulta = null;

  if (esConsulta(actividad)) {
    const consulta = await consultarDatosConsulta(
      actividadId
    );

    datosConsulta = obtenerDetalleConsulta(consulta);
  }

  return {
    ...actividad,
    datos_consulta: datosConsulta,
  };
}

// ============================================================
// SEGUIMIENTO EN 3 PANTALLAS
// ============================================================

/** Pantalla 1: lista de atenciones (más recientes primero). */
export async function listarAtencionesSeguimientoServicio() {
  return listarAtencionesSeguimientoDAO();
}

/**
 * Evoluciones sin bloquear la pantalla: si la tabla aún no existe
 * (SQL sin ejecutar) se devuelve una lista vacía y un aviso.
 */
async function evolucionesSeguras(consultar) {
  try {
    return { evoluciones: await consultar(), evolucionesDisponibles: true };
  } catch (error) {
    log.warn('[SEGUIMIENTO] Evoluciones no disponibles:', error?.message);
    return { evoluciones: [], evolucionesDisponibles: false };
  }
}

function esInactivo(valor) {
  return texto(valor).toLowerCase() === 'inactivo';
}

/**
 * Seguimiento 1: mascotas ACTIVAS (de propietarios activos), con su
 * cantidad de atenciones. Las mascotas o propietarios desactivados
 * desde Administración no se muestran.
 */
export async function listarMascotasSeguimientoServicio() {
  const [mascotas, atenciones] = await Promise.all([consultarMascotas(), consultarAtenciones()]);

  const activas = (mascotas ?? []).filter((mascota) => {
    const propietario = Array.isArray(mascota?.propietarios)
      ? mascota.propietarios[0]
      : mascota?.propietarios;

    return !esInactivo(mascota?.estado) && !esInactivo(propietario?.estado);
  });

  const historias = new Set(activas.map((mascota) => texto(mascota.numero_historia).toUpperCase()));

  return agruparAtencionesPorMascota(activas, atenciones).filter((grupo) =>
    historias.has(texto(grupo.numero_historia).toUpperCase())
  );
}

/**
 * Seguimiento 2: historial de la mascota (datos y atenciones con su
 * motivo, de la más reciente a la más antigua).
 */
export async function obtenerHistorialMascotaServicio(numeroHistoria) {
  if (!numeroHistoria) {
    throw new Error('No se recibió la mascota a consultar.');
  }

  const [mascota, atenciones] = await Promise.all([
    consultarMascotaPorId(numeroHistoria),
    listarAtencionesSeguimientoDAO({ numeroHistoria }),
  ]);

  if (!mascota && atenciones.length === 0) {
    throw new Error('No se encontró la mascota solicitada.');
  }

  const datosMascota = mascota ?? atenciones[0]?.mascota ?? { numero_historia: numeroHistoria };
  const propietario = Array.isArray(datosMascota?.propietarios)
    ? datosMascota.propietarios[0] ?? null
    : datosMascota?.propietarios ?? atenciones[0]?.propietario ?? null;

  return { mascota: datosMascota, propietario, atenciones };
}

/** Seguimiento 3: atención con actividades, recetas y evolución. */
export async function obtenerSeguimientoAtencionServicio(atencionId) {
  if (!atencionId) {
    throw new Error('No se recibió el identificador de la atención.');
  }

  const [atencion, recetas, evoluciones] = await Promise.all([
    consultarSeguimientoAtencionDAO(atencionId),
    consultarRecetasInformeDAO(atencionId),
    evolucionesSeguras(() => consultarEvolucionesPorAtencionDAO(atencionId)),
  ]);

  return {
    ...atencion,
    recetas: (recetas ?? []).filter((receta) => receta.eliminado !== true),
    ...evoluciones,
    evoluciones: agregarCitaAEvoluciones(evoluciones.evoluciones, atencion?.actividades),
  };
}

/**
 * Pestaña Evolución: cada evolución con la cita en la que se realizó
 * su actividad (fecha, hora, estado de la cita y actividad).
 * La evolución no guarda la cita; se toma la cita de su actividad
 * que quedó "Realizada" (la más cercana a la fecha de la evolución)
 * o, si no hay, la más reciente.
 */
export function agregarCitaAEvoluciones(evoluciones = [], actividades = []) {
  const porActividad = new Map(
    (Array.isArray(actividades) ? actividades : []).map((actividad) => [
      Number(actividad?.actividad_id),
      actividad,
    ])
  );

  const vistas = new Set();

  return (Array.isArray(evoluciones) ? evoluciones : [])
    .filter((evolucion) => {
      // Sin repetidas (por id).
      const id = evolucion?.id ?? null;
      if (id === null) return true;
      if (vistas.has(String(id))) return false;
      vistas.add(String(id));
      return true;
    })
    .map((evolucion) => {
      const actividad = porActividad.get(Number(evolucion?.actividad_id)) ?? null;
      const citas = Array.isArray(actividad?.citas) ? actividad.citas : [];
      const fechaEvolucion = String(evolucion?.fecha ?? '').slice(0, 10);

      const realizadas = citas.filter(
        (cita) => texto(cita?.estado).toLowerCase() === 'realizada'
      );
      const candidatas = realizadas.length > 0 ? realizadas : citas;

      const cita =
        candidatas.find((item) => String(item?.fecha_programada ?? '').slice(0, 10) === fechaEvolucion) ??
        candidatas[0] ??
        null;

      return {
        ...evolucion,
        actividad: evolucion?.actividad ?? (actividad ? { tipo: actividad.tipo } : null),
        cita: cita
          ? {
              cita_id: cita.cita_id,
              fecha_programada: cita.fecha_programada ?? null,
              hora_cita: cita.hora_cita ?? null,
              estado: cita.estado ?? null,
            }
          : null,
      };
    });
}

/** Seguimiento 5: historial de evoluciones de la mascota. */
export async function obtenerEvolucionesMascotaServicio(numeroHistoria) {
  if (!numeroHistoria) {
    throw new Error('No se recibió la mascota a consultar.');
  }

  const [mascota, evoluciones] = await Promise.all([
    consultarMascotaPorId(numeroHistoria).catch(() => null),
    evolucionesSeguras(() => consultarEvolucionesPorMascotaDAO(numeroHistoria)),
  ]);

  return { mascota: mascota ?? { numero_historia: numeroHistoria }, ...evoluciones };
}

/** Pantalla 3: actividad con citas, recetas, dietas y detalles. */
export async function obtenerSeguimientoActividadServicio(actividadId) {
  if (!actividadId) {
    throw new Error('No se recibió el identificador de la actividad.');
  }

  return consultarSeguimientoActividadDAO(actividadId);
}
