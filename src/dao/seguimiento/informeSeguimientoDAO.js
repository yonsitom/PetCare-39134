import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/seguimiento/informeSeguimientoDAO.js');

/**
 * ============================================================
 * PETCARE - DAO DEL INFORME DE SEGUIMIENTO
 * ============================================================
 *
 * Recupera:
 * - Mascota y propietario.
 * - Todas las atenciones.
 * - Todas las actividades y sus detalles específicos.
 * - Medicamentos utilizados en actividades.
 * - Recetas y sus medicamentos.
 * - Catálogo de medicamentos.
 * - Dietas.
 * - Citas y actividades relacionadas con sus detalles.
 *
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import { supabase } from '../../services/supabase';
import {
  medicamentosActividadUnicos,
  medicamentosRecetaUnicos,
  unicosPor,
} from '../../utils/registrosUnicos';

const TABLAS_DETALLE_ACTIVIDAD = [
  'actividad_consulta',
  'actividad_medicacion',
  'actividad_vacunacion',
  'actividad_esterilizacion',
  'actividad_ecografia',
  'actividad_otro',
];

function normalizarHistoria(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

function primerRelacion(valor) {
  return Array.isArray(valor) ? valor[0] ?? null : valor ?? null;
}

function comprobarError(mensaje, error) {
  if (error) {
    log.error(mensaje, {
      message: error.message,
      details: error.details,
      hint: error.hint,
      code: error.code,
    });

    throw new Error(
      `${mensaje} ${error.message ?? ''}`.trim()
    );
  }
}

function agruparPorActividad(filas = []) {
  const mapa = new Map();

  filas.forEach((fila) => {
    const id = Number(fila.actividad_id);

    if (!mapa.has(id)) {
      mapa.set(id, []);
    }

    mapa.get(id).push(fila);
  });

  return mapa;
}

function obtenerFilasPorActividad(mapa, actividadId) {
  return mapa.get(Number(actividadId)) ?? [];
}

/**
 * Consulta una tabla de detalle utilizando los IDs
 * de las actividades recuperadas.
 */
async function consultarPorActividades(tabla, ids) {
  if (!ids.length) {
    return [];
  }

  const { data, error } = await supabase
    .from(tabla)
    .select('*')
    .in('actividad_id', ids);

  comprobarError(
    `No se pudieron consultar los datos de ${tabla}.`,
    error
  );

  // Un medicamento una sola vez por actividad (filas repetidas de
  // versiones anteriores no se muestran dos veces).
  return tabla === 'actividad_medicacion' || tabla === 'actividad_vacunacion'
    ? medicamentosActividadUnicos(data ?? [])
    : data ?? [];
}

/**
 * Consulta los registros del catálogo de medicamentos.
 */
async function consultarCatalogoMedicamentos(idsMedicamentos) {
  const ids = [
    ...new Set(
      (idsMedicamentos ?? [])
        .filter((id) => id !== null && id !== undefined)
        .map(Number)
        .filter(Number.isFinite)
    ),
  ];

  if (!ids.length) {
    return new Map();
  }

  const { data, error } = await supabase
    .from('medicamentos')
    .select('*')
    .in('medicamento_id', ids);

  comprobarError(
    'No se pudo consultar el catálogo de medicamentos.',
    error
  );

  return new Map(
    (data ?? []).map((medicamento) => [
      Number(medicamento.medicamento_id),
      medicamento,
    ])
  );
}

/**
 * Enriquece actividades con TODAS las tablas de detalle.
 *
 * No depende del texto del campo tipo.
 * Esto evita perder información cuando el nombre del tipo
 * no coincide exactamente con el nombre esperado.
 */
async function enriquecerActividadesInformeDAO(actividades = []) {
  if (!actividades.length) {
    return [];
  }

  const idsActividades = [
    ...new Set(
      actividades
        .map((actividad) => Number(actividad.actividad_id))
        .filter(Number.isFinite)
    ),
  ];

  const resultados = await Promise.all(
    TABLAS_DETALLE_ACTIVIDAD.map((tabla) =>
      consultarPorActividades(tabla, idsActividades)
    )
  );

  const mapas = {};

  TABLAS_DETALLE_ACTIVIDAD.forEach((tabla, indice) => {
    mapas[tabla] = agruparPorActividad(resultados[indice]);
  });

  // Reunir los IDs de medicamentos encontrados en los detalles.
  const idsMedicamentos = [];

  resultados.flat().forEach((detalle) => {
    if (detalle.medicamento_id !== null &&
        detalle.medicamento_id !== undefined) {
      idsMedicamentos.push(detalle.medicamento_id);
    }
  });

  const catalogoMedicamentos =
    await consultarCatalogoMedicamentos(idsMedicamentos);

  return actividades.map((actividad) => {
    const actividadId = Number(actividad.actividad_id);

    const detallesEspecificos = {};

    TABLAS_DETALLE_ACTIVIDAD.forEach((tabla) => {
      const filas = obtenerFilasPorActividad(
        mapas[tabla],
        actividadId
      );

      detallesEspecificos[tabla] = filas.map((fila) => ({
        ...fila,
        medicamento: fila.medicamento_id
          ? catalogoMedicamentos.get(
              Number(fila.medicamento_id)
            ) ?? null
          : null,
      }));
    });

    const consultas = detallesEspecificos.actividad_consulta;
    const medicaciones = detallesEspecificos.actividad_medicacion;
    const vacunaciones = detallesEspecificos.actividad_vacunacion;

    const primerDetalleMedicamento =
      [...medicaciones, ...vacunaciones]
        .flat()
        .find((detalle) => detalle.medicamento) ?? null;

    return {
      ...actividad,

      // Todos los detalles, aunque el texto de tipo no coincida.
      datos_especificos: detallesEspecificos,

      // Compatibilidad con la plantilla anterior.
      datos_consulta: consultas[0] ?? null,

      medicamento:
        primerDetalleMedicamento?.medicamento ?? null,

      detalle:
        actividad.detalle &&
        typeof actividad.detalle === 'object'
          ? actividad.detalle
          : {},
    };
  });
}

/**
 * MASCOTA Y PROPIETARIO
 */
export async function consultarMascotaInformeDAO(numeroHistoria) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Debe indicar el número de historia de la mascota.'
    );
  }

  const { data, error } = await supabase
    .from('mascotas')
    .select('*, propietarios(*)')
    .eq('numero_historia', historia)
    .maybeSingle();

  comprobarError(
    'No se pudo consultar la mascota.',
    error
  );

  if (!data) {
    throw new Error(
      'No se encontró la mascota seleccionada.'
    );
  }

  return {
    ...data,
    propietario: primerRelacion(data.propietarios),
  };
}

/**
 * TODAS LAS ATENCIONES
 */
export async function consultarAtencionesInformeDAO(numeroHistoria) {
  const { data, error } = await supabase
    .from('atenciones')
    .select('*')
    .eq(
      'numero_historia',
      normalizarHistoria(numeroHistoria)
    )
    .order('fecha_inicio', { ascending: false });

  comprobarError(
    'No se pudieron consultar las atenciones.',
    error
  );

  return data ?? [];
}

/**
 * ACTIVIDADES Y TODOS SUS DETALLES ESPECÍFICOS
 */
export async function consultarActividadesInformeDAO(atencionId) {
  const { data, error } = await supabase
    .from('actividades')
    .select('*')
    .eq('atencion_id', atencionId)
    .order('fecha_registro', { ascending: true });

  comprobarError(
    'No se pudieron consultar las actividades.',
    error
  );

  return await enriquecerActividadesInformeDAO(data ?? []);
}

/**
 * RECETAS, MEDICAMENTOS Y DIETAS
 *
 * Las recetas están relacionadas directamente con atencion_id.
 */
export async function consultarRecetasInformeDAO(atencionId) {
  const { data: recetas, error } = await supabase
    .from('recetas')
    .select('*')
    .eq('atencion_id', atencionId)
    .order('fecha_registro', { ascending: true });

  comprobarError(
    'No se pudieron consultar las recetas.',
    error
  );

  const listaRecetas = unicosPor(
    (recetas ?? []).filter((receta) => receta.eliminado !== true),
    'receta_id'
  );

  if (!listaRecetas.length) {
    return [];
  }

  const idsRecetas = listaRecetas.map(
    (receta) => receta.receta_id
  );

  const [
    { data: detalles, error: errorDetalles },
    { data: dietas, error: errorDietas },
  ] = await Promise.all([
    supabase
      .from('detalle_receta')
      .select('*')
      .in('receta_id', idsRecetas),

    supabase
      .from('dietas')
      .select('*')
      .in('receta_id', idsRecetas),
  ]);

  comprobarError(
    'No se pudieron consultar los medicamentos de las recetas.',
    errorDetalles
  );

  comprobarError(
    'No se pudieron consultar las dietas.',
    errorDietas
  );

  // Una fila por id y un medicamento una vez por receta.
  const listaDetalles = medicamentosRecetaUnicos(detalles ?? []);
  const listaDietas = unicosPor(dietas ?? [], 'dieta_id');

  const catalogoMedicamentos =
    await consultarCatalogoMedicamentos(
      listaDetalles.map((detalle) => detalle.medicamento_id)
    );

  return listaRecetas.map((receta) => {
    const medicamentos = listaDetalles
      .filter(
        (detalle) =>
          Number(detalle.receta_id) ===
          Number(receta.receta_id)
      )
      .map((detalle) => ({
        ...detalle,
        medicamento: detalle.medicamento_id
          ? catalogoMedicamentos.get(
              Number(detalle.medicamento_id)
            ) ?? null
          : null,
      }));

    const dieta = listaDietas.find(
      (registro) =>
        Number(registro.receta_id) ===
        Number(receta.receta_id)
    ) ?? null;

    return {
      ...receta,
      detalle_receta: medicamentos,
      dieta,
    };
  });
}

/**
 * CITAS Y ACTIVIDADES RELACIONADAS
 *
 * Antes solo se recuperaba la fila de actividades.
 * Ahora también se recuperan sus detalles específicos
 * y los datos del catálogo de medicamentos.
 */
export async function consultarCitasInformeDAO(numeroHistoria) {
  const { data: citas, error } = await supabase
    .from('citas')
    .select('*')
    .eq(
      'numero_historia',
      normalizarHistoria(numeroHistoria)
    )
    .order('fecha_programada', { ascending: false });

  comprobarError(
    'No se pudieron consultar las citas.',
    error
  );

  const listaCitas = citas ?? [];

  if (!listaCitas.length) {
    return [];
  }

  const idsCitas = listaCitas.map(
    (cita) => cita.cita_id
  );

  const { data: detalles, error: errorDetalles } =
    await supabase
      .from('detalle_cita')
      .select('*')
      .in('cita_id', idsCitas);

  comprobarError(
    'No se pudieron consultar los detalles de las citas.',
    errorDetalles
  );

  const listaDetalles = detalles ?? [];

  const idsActividades = [
    ...new Set(
      listaDetalles
        .map((detalle) => detalle.actividad_id)
        .filter(
          (id) => id !== null && id !== undefined
        )
        .map(Number)
    ),
  ];

  let actividadesCompletas = [];

  if (idsActividades.length) {
    const { data: actividades, error: errorActividades } =
      await supabase
        .from('actividades')
        .select('*')
        .in('actividad_id', idsActividades);

    comprobarError(
      'No se pudieron consultar las actividades de las citas.',
      errorActividades
    );

    actividadesCompletas =
      await enriquecerActividadesInformeDAO(
        actividades ?? []
      );
  }

  const mapaActividades = new Map(
    actividadesCompletas.map((actividad) => [
      Number(actividad.actividad_id),
      actividad,
    ])
  );

  return listaCitas.map((cita) => ({
    ...cita,

    detalle_cita: listaDetalles
      .filter(
        (detalle) =>
          Number(detalle.cita_id) ===
          Number(cita.cita_id)
      )
      .map((detalle) => ({
        ...detalle,

        actividad:
          mapaActividades.get(
            Number(detalle.actividad_id)
          ) ?? null,
      })),
  }));
}

/**
 * INFORME COMPLETO DE LA MASCOTA
 */
export async function consultarInformeSeguimientoDAO(numeroHistoria) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Número de historia no válido.'
    );
  }

  const [
    mascota,
    atenciones,
    citas,
  ] = await Promise.all([
    consultarMascotaInformeDAO(historia),
    consultarAtencionesInformeDAO(historia),
    consultarCitasInformeDAO(historia),
  ]);

  const atencionesCompletas = await Promise.all(
    atenciones.map(async (atencion) => {
      const [
        actividades,
        recetas,
      ] = await Promise.all([
        consultarActividadesInformeDAO(
          atencion.atencion_id
        ),

        consultarRecetasInformeDAO(
          atencion.atencion_id
        ),
      ]);

      return {
        ...atencion,
        actividades,
        recetas,
      };
    })
  );

  const totalActividades = atencionesCompletas.reduce(
    (total, atencion) =>
      total + atencion.actividades.length,
    0
  );

  const totalRecetas = atencionesCompletas.reduce(
    (total, atencion) =>
      total + atencion.recetas.length,
    0
  );

  return {
    mascota,

    atenciones: atencionesCompletas,

    citas,

    resumen: {
      total_atenciones: atencionesCompletas.length,
      total_actividades: totalActividades,
      total_recetas: totalRecetas,
      total_citas: citas.length,
    },

    generado_en: new Date().toISOString(),
  };
}

// ============================================================
// SEGUIMIENTO EN 3 PANTALLAS
//   1. Lista de atenciones      -> listarAtencionesSeguimientoDAO
//   2. Detalle de la atención   -> consultarSeguimientoAtencionDAO
//   3. Detalle de la actividad  -> consultarSeguimientoActividadDAO
// Cada pantalla trae todo lo registrado (citas, recetas con sus
// medicamentos, dietas y datos específicos de la actividad).
// ============================================================

const SELECT_MASCOTA_PROPIETARIO = `
  numero_historia,
  nombre,
  especie,
  raza,
  propietarios (
    propietario_id,
    nombre,
    apellido,
    telefono
  )
`;

// PostgREST pone los filtros .in() en la URL: se consulta por
// partes para no superar su longitud con muchas atenciones.
async function consultarEnPartes(ids, consultar, tamano = 150) {
  const resultado = [];

  for (let inicio = 0; inicio < ids.length; inicio += tamano) {
    const filas = await consultar(ids.slice(inicio, inicio + tamano));
    resultado.push(...(filas ?? []));
  }

  return resultado;
}

function esActividadConsulta(actividad) {
  return String(actividad?.tipo ?? '').toLowerCase().includes('consult');
}

function conMascota(atencion) {
  const mascota = primerRelacion(atencion?.mascotas);

  return {
    ...atencion,
    mascota,
    propietario: primerRelacion(mascota?.propietarios),
  };
}

/**
 * Citas de una o varias actividades (detalle_cita -> citas).
 * Devuelve Map(actividad_id -> [citas ordenadas por fecha]).
 */
export async function consultarCitasDeActividadesDAO(idsActividades = []) {
  const ids = [...new Set(idsActividades.map(Number).filter(Number.isFinite))];
  const mapa = new Map(ids.map((id) => [id, []]));

  if (!ids.length) return mapa;

  const detalles = await consultarEnPartes(ids, async (parte) => {
    const { data, error } = await supabase
      .from('detalle_cita')
      .select('*')
      .in('actividad_id', parte);

    comprobarError('No se pudieron consultar las citas de las actividades.', error);
    return data;
  });

  const idsCitas = [...new Set(detalles.map((d) => d.cita_id).filter(Boolean))];

  if (!idsCitas.length) return mapa;

  const citas = await consultarEnPartes(idsCitas, async (parte) => {
    const { data, error } = await supabase
      .from('citas')
      .select('*')
      .in('cita_id', parte);

    comprobarError('No se pudieron consultar las citas.', error);
    return data;
  });

  const citaPorId = new Map(citas.map((cita) => [Number(cita.cita_id), cita]));

  detalles.forEach((detalle) => {
    const cita = citaPorId.get(Number(detalle.cita_id));
    const lista = mapa.get(Number(detalle.actividad_id));

    if (!cita || !lista) return;

    lista.push({
      ...cita,
      detalle_cita_id: detalle.detalle_cita_id ?? null,
      estado_relacion: detalle.estado_relacion ?? null,
    });
  });

  mapa.forEach((lista) =>
    lista.sort((a, b) =>
      `${b.fecha_programada ?? ''} ${b.hora_cita ?? ''}`.localeCompare(
        `${a.fecha_programada ?? ''} ${a.hora_cita ?? ''}`
      )
    )
  );

  return mapa;
}

/**
 * Pantalla 1: todas las atenciones con paciente, propietario,
 * motivo de consulta y cantidad de actividades.
 */
// numeroHistoria (opcional): solo las atenciones de esa mascota.
export async function listarAtencionesSeguimientoDAO({ numeroHistoria } = {}) {
  let consulta = supabase
    .from('atenciones')
    .select(`
      atencion_id,
      numero_historia,
      fecha_inicio,
      fecha_fin,
      estado,
      observaciones,
      mascotas ( ${SELECT_MASCOTA_PROPIETARIO} )
    `);

  if (numeroHistoria) consulta = consulta.eq('numero_historia', numeroHistoria);

  const { data, error } = await consulta.order('fecha_inicio', { ascending: false });

  comprobarError('No se pudieron consultar las atenciones.', error);

  const atenciones = (data ?? []).map(conMascota);
  const ids = atenciones.map((a) => a.atencion_id);

  if (!ids.length) return [];

  const actividades = await consultarEnPartes(ids, async (parte) => {
    const { data: filas, error: errorActividades } = await supabase
      .from('actividades')
      .select('actividad_id, atencion_id, tipo, eliminado')
      .in('atencion_id', parte);

    comprobarError('No se pudieron consultar las actividades.', errorActividades);
    return filas;
  });

  const vigentes = actividades.filter((a) => a.eliminado !== true);
  const idsConsulta = vigentes.filter(esActividadConsulta).map((a) => a.actividad_id);

  const consultas = await consultarEnPartes(idsConsulta, async (parte) => {
    const { data: filas, error: errorConsultas } = await supabase
      .from('actividad_consulta')
      .select('actividad_id, motivo_consulta')
      .in('actividad_id', parte);

    comprobarError('No se pudieron consultar los motivos de consulta.', errorConsultas);
    return filas;
  });

  const motivoPorActividad = new Map(
    consultas.map((c) => [Number(c.actividad_id), c.motivo_consulta])
  );

  return atenciones.map((atencion) => {
    const propias = vigentes.filter(
      (a) => Number(a.atencion_id) === Number(atencion.atencion_id)
    );
    const consulta = propias.find(
      (a) => esActividadConsulta(a) && motivoPorActividad.get(Number(a.actividad_id))
    );

    return {
      ...atencion,
      motivo_consulta: consulta
        ? motivoPorActividad.get(Number(consulta.actividad_id))
        : null,
      total_actividades: propias.length,
    };
  });
}

async function consultarAtencionConMascotaDAO(atencionId) {
  const { data, error } = await supabase
    .from('atenciones')
    .select(`*, mascotas ( ${SELECT_MASCOTA_PROPIETARIO} )`)
    .eq('atencion_id', atencionId)
    .maybeSingle();

  comprobarError('No se pudo consultar la atención.', error);

  if (!data) throw new Error('No se encontró la atención solicitada.');

  return conMascota(data);
}

/**
 * Pantalla 2: datos de la consulta y actividades de la atención
 * (cada una con sus citas, para leer el estado desde Citas).
 */
export async function consultarSeguimientoAtencionDAO(atencionId) {
  const id = Number(atencionId);

  if (!Number.isFinite(id)) throw new Error('Atención no válida.');

  const [atencion, actividades] = await Promise.all([
    consultarAtencionConMascotaDAO(id),
    consultarActividadesInformeDAO(id),
  ]);

  const vigentes = actividades.filter((a) => a.eliminado !== true);
  const citas = await consultarCitasDeActividadesDAO(vigentes.map((a) => a.actividad_id));
  const consulta = vigentes.find(esActividadConsulta);

  return {
    ...atencion,
    consulta: consulta?.datos_consulta ?? null,
    actividades: vigentes.map((actividad) => ({
      ...actividad,
      citas: citas.get(Number(actividad.actividad_id)) ?? [],
    })),
  };
}

/**
 * Pantalla 3: toda la información de una actividad: datos
 * específicos (incluido "Otros") y sus citas.
 */
export async function consultarSeguimientoActividadDAO(actividadId) {
  const id = Number(actividadId);

  if (!Number.isFinite(id)) throw new Error('Actividad no válida.');

  const { data, error } = await supabase
    .from('actividades')
    .select('*')
    .eq('actividad_id', id)
    .maybeSingle();

  comprobarError('No se pudo consultar la actividad.', error);

  if (!data) throw new Error('No se encontró la actividad solicitada.');

  // Las recetas NO se adjuntan a cada actividad: son de la atención
  // y se muestran una sola vez (pestaña Recetas / PDF por atención).
  const [[actividad], citas, atencion] = await Promise.all([
    enriquecerActividadesInformeDAO([data]),
    consultarCitasDeActividadesDAO([id]),
    data.atencion_id ? consultarAtencionConMascotaDAO(data.atencion_id) : null,
  ]);

  return {
    ...actividad,
    atencion,
    citas: citas.get(id) ?? [],
  };
}
