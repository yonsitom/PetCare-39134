import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/citas/citasDAO.js');

/**
 * ============================================================
 * PETCARE - DAO DE CITAS
 * RF51: Programar y cancelar citas de atención veterinaria.
 * RF08: Consultar próximas citas con sus actividades asociadas.
 *
 * Responsabilidad:
 * - Consultar mascotas y atenciones.
 * - Verificar citas duplicadas.
 * - Registrar citas individuales.
 * - Registrar citas con varias actividades mediante RPC.
 * - Consultar citas y atenciones relacionadas.
 * - Consultar próximas citas con actividades vigentes.
 * - Actualizar el estado de una cita.
 *
 * Persistencia: Supabase / PostgreSQL.
 * ============================================================
 */

import { supabase } from '../../services/supabase';

/**
 * Estados que puede tener una cita.
 * - Programada / Realizada / No realizada: flujo actual.
 * - Confirmada / Cancelada: se conservan por los registros antiguos.
 */
export const ESTADOS_CITA_VALIDOS = [
  'Programada',
  'Realizada',
  'No realizada',
  'Confirmada',
  'Cancelada',
];

// Una actividad está "agendada" solo si su relación Vigente es con
// una cita que sigue ABIERTA. Si la cita ya se cerró (p. ej. quedó
// "No realizada") y la actividad se REACTIVÓ, vuelve a aparecer en
// Pendientes para programarle una nueva cita.
const ESTADOS_CITA_CERRADA = ['Realizada', 'No realizada', 'Cancelada'];

function relacionConCitaAbierta(relacion) {
  if (relacion?.estado_relacion !== 'Vigente') return false;

  const cita = Array.isArray(relacion?.cita) ? relacion.cita[0] : relacion?.cita;

  // Sin datos de la cita se mantiene el comportamiento anterior.
  return !cita || !ESTADOS_CITA_CERRADA.includes(cita.estado);
}

function normalizarHistoria(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

/**
 * RF51 - Consultar mascota por número de historia.
 */
export async function buscarMascotaPorHistoria(numeroHistoria) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error('Debe indicar el número de historia de la mascota.');
  }

  const { data, error } = await supabase
    .from('mascotas')
    .select('numero_historia, nombre, estado')
    .eq('numero_historia', historia)
    .maybeSingle();

  if (error) {
    log.error('RF51 - Error consultando mascota:', error.message);
    throw error;
  }

  return data ?? null;
}

/**
 * RF51 - Consultar una atención por su identificador.
 */
export async function obtenerAtencionPorId(atencionId) {
  if (
    atencionId === undefined ||
    atencionId === null ||
    String(atencionId).trim() === ''
  ) {
    throw new Error('Debe indicar la atención que desea consultar.');
  }

  const { data, error } = await supabase
    .from('atenciones')
    .select(`
      atencion_id,
      numero_historia,
      estado,
      fecha_inicio,
      fecha_fin
    `)
    .eq('atencion_id', atencionId)
    .maybeSingle();

  if (error) {
    log.error('RF51 - Error consultando atención:', error.message);
    throw error;
  }

  return data ?? null;
}

/**
 * RF51 - Buscar una cita duplicada para la misma mascota,
 * fecha y hora.
 */
export async function buscarCitaDuplicada(
  numeroHistoria,
  fechaProgramada,
  horaCita
) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia || !fechaProgramada || !horaCita) {
    throw new Error('Los datos para verificar la cita están incompletos.');
  }

  const { data, error } = await supabase
    .from('citas')
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado
    `)
    .eq('numero_historia', historia)
    .eq('fecha_programada', fechaProgramada)
    .eq('hora_cita', horaCita)
    .in('estado', ['Programada', 'Confirmada'])
    .limit(1)
    .maybeSingle();

  if (error) {
    log.error('RF51 - Error verificando cita duplicada:', error.message);
    throw error;
  }

  return data ?? null;
}

/**
 * RF51 - Registrar una cita individual.
 *
 * Se conserva para mantener compatibilidad con el flujo anterior.
 */
export async function insertarCita(datos) {
  if (!datos || typeof datos !== 'object') {
    throw new Error('No se recibieron los datos de la cita.');
  }

  const registro = {
    numero_historia: normalizarHistoria(datos.numero_historia),
    fecha_programada: datos.fecha_programada,
    hora_cita: datos.hora_cita,
    estado: 'Programada',
    motivo_cita: String(datos.motivo_cita ?? '').trim(),
    descripcion_cita:
      String(datos.descripcion_cita ?? '').trim() || null,
  };

  const { data, error } = await supabase
    .from('citas')
    .insert(registro)
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      fecha_registro,
      motivo_cita,
      descripcion_cita
    `)
    .single();

  if (error) {
    log.error('RF51 - Error registrando cita:', error.message);
    throw error;
  }

  return data;
}

/**
 * RF51 - Registrar una cita y asociar varias actividades
 * en una única transacción PostgreSQL.
 */
export async function insertarCitaConActividades(datos = {}) {
  if (!datos || typeof datos !== 'object') {
    throw new Error('Los datos de la cita no son válidos.');
  }

  if (
    !Array.isArray(datos.actividad_ids) ||
    datos.actividad_ids.length === 0
  ) {
    throw new Error('Debes seleccionar al menos una actividad.');
  }

  const parametros = {
    p_atencion_id: datos.atencion_id,
    p_actividad_ids: datos.actividad_ids,
    p_fecha_programada: datos.fecha_programada,
    p_hora_cita: datos.hora_cita,
    p_motivo_cita: datos.motivo_cita,
    p_descripcion_cita: datos.descripcion_cita || null,
    p_duracion_estimada_minutos:
      datos.duracion_estimada_minutos ?? null,
    p_confirmar_sobrecupo:
      datos.confirmar_sobrecupo === true,
  };

  const { data, error } = await supabase.rpc(
    'programar_cita_con_actividades_v2',
    parametros
  );

  if (error) {
    throw error;
  }

  if (!data || typeof data !== 'object') {
    throw new Error(
      'La base de datos no devolvió una respuesta válida al programar la cita.'
    );
  }

  // El sobrecupo es una advertencia que debe llegar a la vista.
  // No debe convertirse en una excepción.
  if (
    data.requiere_confirmacion_sobrecupo === true
  ) {
    return data;
  }

  if (data.ok !== true) {
    throw new Error(
      data.mensaje || 'No se pudo programar la cita.'
    );
  }

  return data;
}
/**
 * RF08 - Consultar próximas citas con sus actividades.
 *
 * Relación confirmada:
 * citas.cita_id
 *   -> detalle_cita.cita_id
 *   -> detalle_cita.actividad_id
 *   -> actividades.actividad_id
 *
 * La mascota se obtiene mediante:
 * citas.numero_historia -> mascotas.numero_historia
 *
 * Solo se incluyen:
 * - Citas Programadas o Confirmadas.
 * - Relaciones Vigentes.
 * - Actividades Pendientes.
 * - Actividades no eliminadas.
 *
 * Es una consulta de solo lectura.
 */
export async function consultarProximasCitasConActividades(
  fechaInicio,
  fechaFin
) {
  if (!fechaInicio || !fechaFin) {
    throw new Error('Debe indicar el rango de fechas de las próximas citas.');
  }

  if (fechaInicio > fechaFin) {
    throw new Error('El rango de fechas de las próximas citas no es válido.');
  }

  const { data: citas, error: errorCitas } = await supabase
    .from('citas')
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      motivo_cita,
      descripcion_cita,
      mascota:mascotas (
        numero_historia,
        nombre,
        especie,
        raza
      )
    `)
    .gte('fecha_programada', fechaInicio)
    .lte('fecha_programada', fechaFin)
    .in('estado', ['Programada', 'Confirmada'])
    .order('fecha_programada', { ascending: true })
    .order('hora_cita', { ascending: true });

  if (errorCitas) {
    log.error(
      'RF08 - Error consultando próximas citas:',
      errorCitas.message
    );
    throw errorCitas;
  }

  if (!Array.isArray(citas) || citas.length === 0) {
    return [];
  }

  const idsCitas = citas.map((cita) => cita.cita_id);

  const { data: detalles, error: errorDetalles } = await supabase
    .from('detalle_cita')
    .select(`
      detalle_cita_id,
      cita_id,
      actividad_id,
      estado_relacion,
      actividad:actividades (
        actividad_id,
        atencion_id,
        tipo,
        estado,
        eliminado
      )
    `)
    .in('cita_id', idsCitas)
    .eq('estado_relacion', 'Vigente')
    .eq('actividad.eliminado', false)
    .eq('actividad.estado', 'Pendiente');

  if (errorDetalles) {
    log.error(
      'RF08 - Error consultando actividades de las citas:',
      errorDetalles.message
    );
    throw errorDetalles;
  }

  const actividadesPorCita = new Map();

  (detalles ?? []).forEach((detalle) => {
    const actividad = detalle.actividad;

    if (
      !actividad ||
      actividad.eliminado === true ||
      actividad.estado !== 'Pendiente'
    ) {
      return;
    }

    const lista = actividadesPorCita.get(detalle.cita_id) ?? [];

    lista.push({
      ...actividad,
      detalle_cita_id: detalle.detalle_cita_id,
      estado_relacion: detalle.estado_relacion,
    });

    actividadesPorCita.set(detalle.cita_id, lista);
  });

  /*
   * Se muestran únicamente las citas que tienen al menos
   * una actividad pendiente vinculada mediante una relación vigente.
   */
  return citas
    .map((cita) => ({
      ...cita,
      mascota: cita.mascota ?? null,
      actividades: actividadesPorCita.get(cita.cita_id) ?? [],
    }))
    .filter((cita) => cita.actividades.length > 0);
}

/**
 * RF51 - Consultar una cita por su identificador.
 */
export async function obtenerCitaPorId(citaId) {
  if (
    citaId === undefined ||
    citaId === null ||
    String(citaId).trim() === ''
  ) {
    throw new Error('Debe indicar la cita que desea consultar.');
  }

  const { data, error } = await supabase
    .from('citas')
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      fecha_registro,
      motivo_cita,
      descripcion_cita
    `)
    .eq('cita_id', citaId)
    .maybeSingle();

  if (error) {
    log.error('RF51 - Error consultando cita:', error.message);
    throw error;
  }

  return data ?? null;
}

/**
 * RF51 - Comprobar si una cita ya tiene una atención asociada.
 *
 * Se conserva la relación atenciones.cita_id para compatibilidad.
 */
export async function obtenerAtencionPorCita(citaId) {
  if (
    citaId === undefined ||
    citaId === null ||
    String(citaId).trim() === ''
  ) {
    throw new Error('Debe indicar la cita que desea verificar.');
  }

  const { data, error } = await supabase
    .from('atenciones')
    .select(`
      atencion_id,
      cita_id,
      numero_historia,
      estado,
      fecha_inicio,
      fecha_fin
    `)
    .eq('cita_id', citaId)
    .limit(1)
    .maybeSingle();

  if (error) {
    log.error(
      'RF51 - Error verificando atención de la cita:',
      error.message
    );
    throw error;
  }

  return data ?? null;
}

/**
 * RF51 - Actualizar el estado de una cita.
 */
// motivo: obligatorio en "No realizada" (se guarda en
// citas.motivo_no_realizada; ver supabase_evoluciones_y_citas.sql).
export async function actualizarEstadoCita(citaId, nuevoEstado, motivo = null) {
  if (
    citaId === undefined ||
    citaId === null ||
    String(citaId).trim() === ''
  ) {
    throw new Error('Debe indicar la cita que desea actualizar.');
  }

  if (!ESTADOS_CITA_VALIDOS.includes(nuevoEstado)) {
    throw new Error('El estado indicado para la cita no es válido.');
  }

  const columnas = `
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      fecha_registro,
      motivo_cita,
      descripcion_cita
    `;

  const cambios = {
    estado: nuevoEstado,
    motivo_no_realizada:
      nuevoEstado === 'No realizada' ? String(motivo ?? '').trim() || null : null,
  };

  let { data, error } = await supabase
    .from('citas')
    .update(cambios)
    .eq('cita_id', citaId)
    .select(columnas)
    .single();

  // Si aún no se ejecutó el SQL (no existe la columna), se guarda
  // el estado como antes para no romper el módulo; el motivo queda
  // en las actividades.
  const sinColumna =
    error &&
    (error.code === 'PGRST204' || error.code === '42703') &&
    String(error.message ?? '').includes('motivo_no_realizada');

  if (sinColumna) {
    log.warn('Citas: falta la columna citas.motivo_no_realizada (supabase_evoluciones_y_citas.sql).');

    ({ data, error } = await supabase
      .from('citas')
      .update({ estado: nuevoEstado })
      .eq('cita_id', citaId)
      .select(columnas)
      .single());
  }

  if (error) {
    log.error(
      'RF51 - Error actualizando estado de cita:',
      error.message
    );
    throw error;
  }

  return data;
}

/**
 * ============================================================
 * RF20 / SEGUIMIENTO:
 * CONSULTAR TODAS LAS CITAS DE UNA MASCOTA
 * ============================================================
 *
 * Incluye:
 * - Citas programadas.
 * - Citas confirmadas.
 * - Citas canceladas.
 * - Citas pasadas.
 * - Actividades asociadas mediante detalle_cita.
 *
 * No filtra por estado_relacion para conservar
 * la trazabilidad de las citas canceladas.
 */
function primeraRelacionSeguimiento(valor) {
  return Array.isArray(valor)
    ? valor[0] ?? null
    : valor ?? null;
}

export async function consultarCitasPorMascota(numeroHistoria) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Debe indicar el número de historia de la mascota.'
    );
  }

  const { data: citas, error: errorCitas } = await supabase
    .from('citas')
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      fecha_registro,
      motivo_cita,
      descripcion_cita
    `)
    .eq('numero_historia', historia)
    .order('fecha_programada', { ascending: false })
    .order('hora_cita', { ascending: false });

  if (errorCitas) {
    log.error(
      'Seguimiento: error consultando citas:',
      errorCitas.message
    );

    throw new Error(
      'No se pudieron consultar las citas de la mascota.'
    );
  }

  if (!Array.isArray(citas) || citas.length === 0) {
    return [];
  }

  const idsCitas = citas.map((cita) => cita.cita_id);

  const { data: detalles, error: errorDetalles } = await supabase
    .from('detalle_cita')
    .select(`
      detalle_cita_id,
      cita_id,
      actividad_id,
      estado_relacion,
      actividad:actividades (
        actividad_id,
        atencion_id,
        tipo,
        estado,
        fecha_inicio,
        fecha_fin,
        fecha_registro,
        observaciones,
        motivo_no_realizada,
        eliminado
      )
    `)
    .in('cita_id', idsCitas);

  if (errorDetalles) {
    log.error(
      'Seguimiento: error consultando actividades de citas:',
      errorDetalles.message
    );

    throw new Error(
      'No se pudieron consultar las actividades asociadas a las citas.'
    );
  }

  const actividadesPorCita = new Map();

  (detalles ?? []).forEach((detalle) => {
    const actividad = primeraRelacionSeguimiento(
      detalle.actividad
    );

    const lista =
      actividadesPorCita.get(detalle.cita_id) ?? [];

    lista.push({
      ...(actividad ?? {}),
      detalle_cita_id: detalle.detalle_cita_id,
      actividad_id:
        actividad?.actividad_id ?? detalle.actividad_id,
      estado_relacion: detalle.estado_relacion,
      actividad_disponible: Boolean(actividad),
    });

    actividadesPorCita.set(detalle.cita_id, lista);
  });

  return citas.map((cita) => ({
    ...cita,
    actividades: actividadesPorCita.get(cita.cita_id) ?? [],
  }));
}

/**
 * ============================================================
 * SEGUIMIENTO - CONSULTAR ACTIVIDADES PENDIENTES DE PROGRAMACIÓN
 * ============================================================
 *
 * Obtiene las actividades pendientes de una mascota que todavía
 * no tienen una relación vigente en detalle_cita.
 *
 * Una actividad vinculada únicamente a una cita cancelada,
 * cuya relación ya no esté vigente, puede volver a programarse.
 *
 * No crea actividades ni modifica sus atenciones.
 */
export async function consultarActividadesPendientesProgramacion(
  numeroHistoria
) {
  const historia = normalizarHistoria(numeroHistoria);

  if (!historia) {
    throw new Error(
      'Debe indicar el número de historia de la mascota.'
    );
  }

  // 1. Consultar actividades pendientes de las atenciones
  // pertenecientes a la mascota seleccionada.
  const { data: actividades, error: errorActividades } =
    await supabase
      .from('actividades')
      .select(`
        actividad_id,
        atencion_id,
        tipo,
        tipo_id,
        estado,
        fecha_inicio,
        fecha_fin,
        fecha_registro,
        observaciones,
        motivo_no_realizada,
        detalle,
        eliminado,
        atencion:atenciones!inner (
          atencion_id,
          numero_historia,
          estado
        )
      `)
      .eq('atencion.numero_historia', historia)
      .eq('estado', 'Pendiente')
      .order('fecha_registro', { ascending: true });

  if (errorActividades) {
    log.error(
      'Seguimiento: error consultando actividades pendientes:',
      errorActividades.message
    );

    throw errorActividades;
  }

  if (!Array.isArray(actividades) || actividades.length === 0) {
    return [];
  }

  // 2. Excluir actividades eliminadas y pertenecientes
  // a atenciones que no estén activas.
  const actividadesValidas = actividades.filter((actividad) => {
    const atencion = Array.isArray(actividad.atencion)
      ? actividad.atencion[0]
      : actividad.atencion;

    return (
      actividad.eliminado !== true &&
      actividad.estado === 'Pendiente' &&
      atencion &&
      atencion.estado === 'Activa'
    );
  });

  if (actividadesValidas.length === 0) {
    return [];
  }

  // 3. Consultar las relaciones de cita de esas actividades.
  const idsActividades = actividadesValidas.map(
    (actividad) => actividad.actividad_id
  );

  const { data: relaciones, error: errorRelaciones } =
    await supabase
      .from('detalle_cita')
      .select(`
        detalle_cita_id,
        cita_id,
        actividad_id,
        estado_relacion,
        cita:citas ( estado )
      `)
      .in('actividad_id', idsActividades);

  if (errorRelaciones) {
    log.error(
      'Seguimiento: error consultando relaciones de citas:',
      errorRelaciones.message
    );

    throw errorRelaciones;
  }

  // 4. Identificar actividades que ya tienen una relación
  // vigente para no permitir programarlas dos veces.
  const actividadesConCitaVigente = new Set(
    (relaciones ?? [])
      .filter(relacionConCitaAbierta)
      .map((relacion) => Number(relacion.actividad_id))
  );

  // 5. Devolver exclusivamente las actividades disponibles.
  return actividadesValidas
    .filter(
      (actividad) =>
        !actividadesConCitaVigente.has(
          Number(actividad.actividad_id)
        )
    )
    .map((actividad) => {
      const atencion = Array.isArray(actividad.atencion)
        ? actividad.atencion[0]
        : actividad.atencion;

      return {
        ...actividad,
        atencion,
        atencion_id: actividad.atencion_id,
        actividad_id: actividad.actividad_id,
      };
    });
}
/**
 * ============================================================
 * PETCARE - CITAS
 * CONSULTAR MASCOTAS ACTIVAS
 * ============================================================
 *
 * Devuelve los datos de la mascota y su propietario.
 * Solo incluye mascotas activas para permitir programación.
 */

export async function listarMascotasParaCitas() {
  const { data, error } = await supabase
    .from('mascotas')
    .select(`
      numero_historia,
      nombre,
      especie,
      raza,
      sexo,
      estado,
      propietarios (
        propietario_id,
        nombre,
        apellido,
        telefono,
        correo
      )
    `)
    .eq('estado', 'Activo')
    .order('nombre', { ascending: true });

  if (error) {
    log.error(
      'Citas: error consultando mascotas:',
      error.message
    );

    throw new Error(
      'No se pudieron cargar las mascotas para citas.'
    );
  }

  return data ?? [];
}

/**
 * ============================================================
 * PETCARE - CITAS
 * BUSCAR MASCOTAS ACTIVAS
 * ============================================================
 *
 * Busca por nombre o número de historia.
 * Incluye los datos del propietario.
 */

export async function buscarMascotasParaCitas(termino) {
  const busqueda = String(termino ?? '').trim();

  if (!busqueda) {
    return listarMascotasParaCitas();
  }

  const terminoSeguro = busqueda
    .replace(/[%_,()]/g, ' ')
    .trim();

  if (!terminoSeguro) {
    return [];
  }

  const { data, error } = await supabase
    .from('mascotas')
    .select(`
      numero_historia,
      nombre,
      especie,
      raza,
      sexo,
      estado,
      propietarios (
        propietario_id,
        nombre,
        apellido,
        telefono,
        correo
      )
    `)
    .eq('estado', 'Activo')
    .or(
      `nombre.ilike.%${terminoSeguro}%,numero_historia.ilike.%${terminoSeguro}%`
    )
    .order('nombre', { ascending: true })
    .limit(20);

  if (error) {
    log.error(
      'Citas: error buscando mascotas:',
      error.message
    );

    throw new Error(
      'No se pudieron buscar las mascotas.'
    );
  }

  return data ?? [];
}


/**
 * ============================================================
 * PETCARE - CITAS
 * BANDEJA GENERAL: TODAS LAS CITAS
 * ============================================================
 *
 * Incluye todos los estados y conserva la trazabilidad
 * de las actividades vinculadas mediante detalle_cita.
 */

export async function consultarTodasLasCitas() {
  const { data: citas, error: errorCitas } = await supabase
    .from('citas')
    .select(`
      cita_id,
      numero_historia,
      fecha_programada,
      hora_cita,
      estado,
      fecha_registro,
      motivo_cita,
      descripcion_cita,
      mascota:mascotas (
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
      )
    `)
    .order('fecha_programada', { ascending: false })
    .order('hora_cita', { ascending: false });

  if (errorCitas) {
    log.error('Error consultando bandeja de citas:', errorCitas.message);
    throw errorCitas;
  }

  if (!Array.isArray(citas) || citas.length === 0) {
    return [];
  }

  const idsCitas = citas.map((cita) => cita.cita_id);

  const { data: detalles, error: errorDetalles } = await supabase
    .from('detalle_cita')
    .select(`
      detalle_cita_id,
      cita_id,
      actividad_id,
      estado_relacion,
      actividad:actividades (
        actividad_id,
        atencion_id,
        tipo,
        estado,
        fecha_inicio,
        fecha_fin,
        observaciones,
        motivo_no_realizada,
        eliminado
      )
    `)
    .in('cita_id', idsCitas);

  // Motivo de no realización de la cita (columna nueva; si aún no
  // existe, la tarjeta usa el motivo de sus actividades).
  const motivoPorCita = new Map();
  const noRealizadas = citas
    .filter((cita) => cita.estado === 'No realizada')
    .map((cita) => cita.cita_id);

  if (noRealizadas.length) {
    const { data: motivos, error: errorMotivos } = await supabase
      .from('citas')
      .select('cita_id, motivo_no_realizada')
      .in('cita_id', noRealizadas);

    if (!errorMotivos) {
      (motivos ?? []).forEach((fila) =>
        motivoPorCita.set(fila.cita_id, fila.motivo_no_realizada)
      );
    }
  }

  if (errorDetalles) {
    log.error('Error consultando actividades de citas:', errorDetalles.message);
    throw errorDetalles;
  }

  const actividadesPorCita = new Map();

  (detalles ?? []).forEach((detalle) => {
    const actividad = primeraRelacionSeguimiento(detalle.actividad);

    actividadesPorCita.set(
      detalle.cita_id,
      [
        ...(actividadesPorCita.get(detalle.cita_id) ?? []),
        {
          ...(actividad ?? {}),
          actividad_id: actividad?.actividad_id ?? detalle.actividad_id,
          detalle_cita_id: detalle.detalle_cita_id,
          estado_relacion: detalle.estado_relacion,
          actividad_disponible: Boolean(actividad),
        },
      ]
    );
  });

  return citas.map((cita) => ({
    ...cita,
    mascota: primeraRelacionSeguimiento(cita.mascota),
    motivo_no_realizada: motivoPorCita.get(cita.cita_id) ?? null,
    actividades: actividadesPorCita.get(cita.cita_id) ?? [],
  }));
}

/**
 * ============================================================
 * PETCARE - CITAS
 * BANDEJA GENERAL: ACTIVIDADES PENDIENTES
 * ============================================================
 *
 * Obtiene actividades pendientes de todas las mascotas,
 * pertenecientes a atenciones activas y sin cita vigente.
 */

export async function consultarTodasLasActividadesPendientes() {
  const { data: actividades, error: errorActividades } =
    await supabase
      .from('actividades')
      .select(`
        actividad_id,
        atencion_id,
        tipo,
        tipo_id,
        estado,
        fecha_inicio,
        fecha_fin,
        fecha_registro,
        observaciones,
        motivo_no_realizada,
        detalle,
        eliminado,
        atencion:atenciones!inner (
          atencion_id,
          numero_historia,
          estado,
          mascota:mascotas (
            numero_historia,
            nombre,
            especie,
            raza,
            estado,
            propietarios (
              propietario_id,
              nombre,
              apellido,
              telefono,
              estado
            )
          )
        )
      `)
      .eq('estado', 'Pendiente')
      .order('fecha_registro', { ascending: true });

  if (errorActividades) {
    log.error(
      'Error consultando actividades pendientes generales:',
      errorActividades.message
    );
    throw errorActividades;
  }

  if (!Array.isArray(actividades) || actividades.length === 0) {
    return [];
  }

  const actividadesValidas = actividades.filter((actividad) => {
    const atencion = primeraRelacionSeguimiento(actividad.atencion);

    // Mascotas o propietarios desactivados en Administración no
    // aparecen ni se pueden programar.
    const mascota = primeraRelacionSeguimiento(atencion?.mascota);
    const propietario = primeraRelacionSeguimiento(mascota?.propietarios);

    if (
      String(mascota?.estado ?? '').toLowerCase() === 'inactivo' ||
      String(propietario?.estado ?? '').toLowerCase() === 'inactivo'
    ) {
      return false;
    }

    return (
      actividad.eliminado !== true &&
      actividad.estado === 'Pendiente' &&
      atencion?.estado === 'Activa'
    );
  });

  if (actividadesValidas.length === 0) {
    return [];
  }

  const idsActividades = actividadesValidas.map(
    (actividad) => actividad.actividad_id
  );

  const { data: relaciones, error: errorRelaciones } =
    await supabase
      .from('detalle_cita')
      .select(`
        actividad_id,
        estado_relacion,
        cita:citas ( estado )
      `)
      .in('actividad_id', idsActividades);

  if (errorRelaciones) {
    log.error(
      'Error consultando relaciones de actividades:',
      errorRelaciones.message
    );
    throw errorRelaciones;
  }

  const actividadesConCitaVigente = new Set(
    (relaciones ?? [])
      .filter(relacionConCitaAbierta)
      .map((relacion) => Number(relacion.actividad_id))
  );

  return actividadesValidas
    .filter(
      (actividad) =>
        !actividadesConCitaVigente.has(Number(actividad.actividad_id))
    )
    .map((actividad) => {
      const atencion = primeraRelacionSeguimiento(actividad.atencion);

      return {
        ...actividad,
        atencion,
        atencion_id: actividad.atencion_id,
        numero_historia: atencion?.numero_historia,
        mascota: primeraRelacionSeguimiento(atencion?.mascota),
      };
    });
}

/**
 * ============================================================
 * PETCARE - CITAS
 * ACTIVIDADES VINCULADAS A UNA CITA (CON SU ATENCIÓN)
 * ============================================================
 *
 * Se usa al cambiar el estado de una cita (Realizada /
 * No realizada) para actualizar las actividades del módulo
 * Atenciones. Es una consulta de solo lectura.
 */
export async function consultarActividadesDeCita(citaId) {
  if (
    citaId === undefined ||
    citaId === null ||
    String(citaId).trim() === ''
  ) {
    throw new Error('Debe indicar la cita que desea consultar.');
  }

  const { data, error } = await supabase
    .from('detalle_cita')
    .select(`
      detalle_cita_id,
      cita_id,
      actividad_id,
      estado_relacion,
      actividad:actividades (
        actividad_id,
        atencion_id,
        tipo,
        estado,
        eliminado,
        atencion:atenciones (
          atencion_id,
          estado
        )
      )
    `)
    .eq('cita_id', citaId);

  if (error) {
    log.error(
      'Citas: error consultando actividades de la cita:',
      error.message
    );
    throw new Error(
      'No se pudieron consultar las actividades de la cita.'
    );
  }

  return (data ?? []).map((detalle) => {
    const actividad = primeraRelacionSeguimiento(detalle.actividad);
    const atencion = primeraRelacionSeguimiento(actividad?.atencion);

    return {
      detalle_cita_id: detalle.detalle_cita_id,
      actividad_id: actividad?.actividad_id ?? detalle.actividad_id,
      estado_relacion: detalle.estado_relacion,
      atencion_id: actividad?.atencion_id ?? null,
      tipo: actividad?.tipo ?? null,
      estado: actividad?.estado ?? null,
      eliminado: actividad?.eliminado === true,
      estado_atencion: atencion?.estado ?? null,
      actividad_disponible: Boolean(actividad),
    };
  });
}

/**
 * Agenda: citas de una fecha que ocupan cupo (Programada /
 * Confirmada) con el tipo de sus actividades vigentes, para
 * calcular la duración y los horarios ocupados.
 */
export async function consultarCitasPorFecha(fecha) {
  const { data: citas, error } = await supabase
    .from('citas')
    .select('*')
    .eq('fecha_programada', fecha)
    .in('estado', ['Programada', 'Confirmada']);

  if (error) throw error;

  const lista = Array.isArray(citas) ? citas : [];

  if (lista.length === 0) return [];

  const { data: detalles, error: errorDetalles } = await supabase
    .from('detalle_cita')
    .select(`
      cita_id,
      estado_relacion,
      actividad:actividades (
        actividad_id,
        tipo,
        eliminado
      )
    `)
    .in('cita_id', lista.map((cita) => cita.cita_id))
    .eq('estado_relacion', 'Vigente');

  if (errorDetalles) throw errorDetalles;

  const porCita = new Map();

  (detalles ?? []).forEach((detalle) => {
    const actividad = Array.isArray(detalle.actividad)
      ? detalle.actividad[0]
      : detalle.actividad;

    if (!actividad || actividad.eliminado === true) return;

    const actuales = porCita.get(detalle.cita_id) ?? [];
    actuales.push({ ...actividad, estado_relacion: detalle.estado_relacion });
    porCita.set(detalle.cita_id, actuales);
  });

  return lista.map((cita) => ({
    ...cita,
    actividades: porCita.get(cita.cita_id) ?? [],
  }));
}

/** Tipo de cada actividad (para estimar la duración de la cita). */
export async function consultarTiposDeActividades(actividadIds = []) {
  const ids = (Array.isArray(actividadIds) ? actividadIds : [])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);

  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('actividades')
    .select('actividad_id, tipo')
    .in('actividad_id', ids);

  if (error) throw error;

  return Array.isArray(data) ? data : [];
}

/**
 * Agenda: duración y máximo por tipo (tipos_actividad) y la
 * configuración general (configuracion_agenda). Si las columnas o
 * la tabla todavía no existen en Supabase, devuelve lo que haya y
 * la app usa sus valores por defecto.
 */
export async function consultarConfiguracionAgenda() {
  const [tipos, configuracion] = await Promise.all([
    supabase.from('tipos_actividad').select('*'),
    supabase.from('configuracion_agenda').select('*').eq('id', 1).maybeSingle(),
  ]);

  if (tipos.error) {
    log.warn('Agenda: no se pudieron leer los tipos de actividad:', tipos.error.message);
  }

  if (configuracion.error) {
    // Normal si aún no se ejecutó supabase_agenda_citas.sql.
    log.warn('Agenda: se usa el horario por defecto:', configuracion.error.message);
  }

  return {
    tipos: tipos.error ? [] : tipos.data ?? [],
    configuracion: configuracion.error ? null : configuracion.data ?? null,
  };
}

/**
 * Detalle de la atención que se va a realizar en una cita:
 * mascota, propietario, datos de la consulta y actividades.
 */
export async function consultarDetalleAtencionParaCita(atencionId) {
  const id = Number(atencionId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('La atención no es válida.');
  }

  const { data: atencion, error } = await supabase
    .from('atenciones')
    .select(`
      *,
      mascotas (
        numero_historia,
        nombre,
        especie,
        raza,
        sexo,
        propietarios (
          nombre,
          apellido,
          telefono,
          correo
        )
      )
    `)
    .eq('atencion_id', id)
    .maybeSingle();

  if (error) throw error;
  if (!atencion) throw new Error('No se encontró la atención.');

  const { data: actividades, error: errorActividades } = await supabase
    .from('actividades')
    .select('*')
    .eq('atencion_id', id)
    .eq('eliminado', false)
    .order('fecha_registro', { ascending: true });

  if (errorActividades) throw errorActividades;

  const mascota = Array.isArray(atencion.mascotas)
    ? atencion.mascotas[0]
    : atencion.mascotas;

  const propietario = Array.isArray(mascota?.propietarios)
    ? mascota.propietarios[0]
    : mascota?.propietarios;

  return {
    ...atencion,
    mascota: mascota ?? null,
    propietario: propietario ?? null,
    actividades: actividades ?? [],
  };
}
