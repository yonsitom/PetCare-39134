import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/recetas/recetasDAO.js');

/**
 * ============================================================
 * PETCARE - DAO DE RECETAS
 *
 * RF53: Registrar, consultar, editar y eliminar recetas.
 * RF54: Consultar la dieta registrada.
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 *
 * Modelo:
 * recetas.atencion_id -> atenciones.atencion_id
 * detalle_receta.receta_id -> recetas.receta_id
 *
 * La receta no depende de actividades ni consultas.
 * ============================================================
 */

import { supabase } from '../../services/supabase';
import { medicamentosRecetaUnicos } from '../../utils/registrosUnicos';

const TABLA_RECETAS = 'recetas';
const TABLA_DETALLES = 'detalle_receta';
const TABLA_MEDICAMENTOS = 'medicamentos';

// Cola de operaciones por receta para evitar inserciones
// simultáneas de los mismos medicamentos en esta instancia.
const colasMedicamentos = new Map();

/**
 * Una fila por medicamento (la más reciente). Red de seguridad por
 * si en la base quedaron filas repetidas de versiones anteriores;
 * para limpiarlas ver supabase_limpiar_detalle_receta.sql.
 */
function unicosPorMedicamento(detalles) {
  return medicamentosRecetaUnicos(detalles);
}

function lanzarError(mensaje, error) {
  log.error(mensaje, {
    message: error?.message,
    details: error?.details,
    hint: error?.hint,
    code: error?.code,
  });

  throw new Error(
    [
      mensaje,
      error?.message,
      error?.details,
      error?.hint,
      error?.code ? `Código: ${error.code}` : null,
    ].filter(Boolean).join(' | ')
  );
}

/**
 * RF53: Consultar medicamentos activos.
 */
export async function consultarMedicamentosDAO() {
  const { data, error } = await supabase
    .from(TABLA_MEDICAMENTOS)
    .select(`
      medicamento_id,
      nombre_medicamento,
      concentracion,
      categoria
    `)
    .eq('activo', true)
    .order('nombre_medicamento', { ascending: true });

  if (error) {
    lanzarError('Error consultando medicamentos:', error);
  }

  return data ?? [];
}

/**
 * RF53: Consultar medicamentos asociados a una receta.
 */
export async function consultarDetalleRecetaDAO(recetaId) {
  const { data, error } = await supabase
    .from(TABLA_DETALLES)
    .select(`
      detalle_receta_id,
      receta_id,
      medicamento_id,
      condicion_ingesta,
      dosis,
      frecuencia,
      duracion_tratamiento,
      medicamentos (
        medicamento_id,
        nombre_medicamento,
        concentracion,
        categoria
      )
    `)
    .eq('receta_id', recetaId)
    .order('detalle_receta_id', { ascending: true });

  if (error) {
    lanzarError(
      'Error consultando medicamentos de la receta:',
      error
    );
  }

  return unicosPorMedicamento(data ?? []);
}

/**
 * RF53 y RF54: Consultar receta, medicamentos y dieta.
 */
export async function consultarRecetaPorIdDAO(recetaId) {
  const { data, error } = await supabase
    .from(TABLA_RECETAS)
    .select(`
      receta_id,
      atencion_id,
      diagnostico,
      recomendaciones,
      fecha_registro,
      eliminado,
      detalle_receta (
        detalle_receta_id,
        receta_id,
        medicamento_id,
        condicion_ingesta,
        dosis,
        frecuencia,
        duracion_tratamiento,
        medicamentos (
          medicamento_id,
          nombre_medicamento,
          concentracion,
          categoria
        )
      ),
      dietas (
        dieta_id,
        receta_id,
        tipo_dieta,
        opciones_proteina,
        opciones_vegetales,
        restriccion_nutricional,
        detalle_dieta
      )
    `)
    .eq('receta_id', recetaId)
    .eq('eliminado', false)
    .maybeSingle();

  if (error) {
    lanzarError('Error consultando receta completa:', error);
  }

  if (!data) {
    return null;
  }

  const dieta = Array.isArray(data.dietas)
    ? data.dietas[0] ?? null
    : data.dietas ?? null;

  let dietaNormalizada = null;

  if (dieta) {
    const detalle =
      dieta.detalle_dieta &&
      typeof dieta.detalle_dieta === 'object' &&
      !Array.isArray(dieta.detalle_dieta)
        ? dieta.detalle_dieta
        : {};

    dietaNormalizada = {
      ...dieta,
      detalle_dieta: {
        ...detalle,
        opciones_proteina:
          detalle.opciones_proteina ??
          dieta.opciones_proteina ??
          '',
        opciones_vegetales:
          detalle.opciones_vegetales ??
          dieta.opciones_vegetales ??
          '',
        restriccion_nutricional:
          detalle.restriccion_nutricional ??
          dieta.restriccion_nutricional ??
          '',
      },
    };
  }

  return {
    ...data,
    detalle_receta: unicosPorMedicamento(data.detalle_receta ?? []),
    dietas: dietaNormalizada,
  };
}

/**
 * RF53: Consultar recetas activas de una atención.
 */
// Cada receta trae sus medicamentos y su dieta, para mostrarlas
// dentro de su atención (detalle de atención y Seguimiento).
export async function consultarRecetasPorAtencionDAO(atencionId) {
  const { data, error } = await supabase
    .from(TABLA_RECETAS)
    .select(`
      receta_id,
      atencion_id,
      diagnostico,
      recomendaciones,
      fecha_registro,
      detalle_receta (
        detalle_receta_id,
        medicamento_id,
        dosis,
        frecuencia,
        duracion_tratamiento,
        medicamentos ( nombre_medicamento )
      ),
      dietas (
        dieta_id,
        tipo_dieta,
        detalle_dieta
      )
    `)
    .eq('atencion_id', atencionId)
    .eq('eliminado', false)
    .order('fecha_registro', { ascending: false });

  if (error) {
    lanzarError(
      'Error consultando recetas de la atención:',
      error
    );
  }

  return (data ?? []).map((receta) => ({
    ...receta,
    detalle_receta: unicosPorMedicamento(receta.detalle_receta ?? []),
    dieta: Array.isArray(receta.dietas) ? receta.dietas[0] ?? null : receta.dietas ?? null,
  }));
}

/**
 * RF53: Registrar receta directamente en una atención.
 */
export async function registrarRecetaDAO(datos) {
  const { data, error } = await supabase
    .from(TABLA_RECETAS)
    .insert({
      atencion_id: datos.atencion_id,
      diagnostico: datos.diagnostico ?? null,
      recomendaciones: datos.recomendaciones ?? null,
      eliminado: false,
      ...(datos.fecha_registro
        ? { fecha_registro: datos.fecha_registro }
        : {}),
    })
    .select(`
      receta_id,
      atencion_id,
      diagnostico,
      recomendaciones,
      fecha_registro,
      eliminado
    `)
    .single();

  if (error) {
    lanzarError('Error registrando receta:', error);
  }

  return data;
}

/**
 * RF53: Registrar medicamentos de una receta.
 *
 * - Evita duplicados dentro de la solicitud.
 * - Consulta asociaciones existentes.
 * - Inserta solamente medicamentos nuevos.
 * - Serializa operaciones simultáneas por receta.
 */
export async function registrarDetalleRecetaDAO(detalles) {
  if (!Array.isArray(detalles) || detalles.length === 0) {
    return [];
  }

  const recetaId = Number(detalles[0]?.receta_id);

  if (!Number.isSafeInteger(recetaId) || recetaId <= 0) {
    throw new Error('El identificador de la receta no es válido.');
  }

  if (
    detalles.some(
      (detalle) => Number(detalle.receta_id) !== recetaId
    )
  ) {
    throw new Error(
      'No se pueden registrar medicamentos de recetas diferentes en una misma operación.'
    );
  }

  const mapaUnicos = new Map();

  detalles.forEach((detalle) => {
    const medicamentoId = Number(detalle.medicamento_id);

    if (!Number.isSafeInteger(medicamentoId) || medicamentoId <= 0) {
      throw new Error('Existe un medicamento con identificador no válido.');
    }

    mapaUnicos.set(medicamentoId, {
      receta_id: recetaId,
      medicamento_id: medicamentoId,
      condicion_ingesta: detalle.condicion_ingesta ?? null,
      dosis: detalle.dosis,
      frecuencia: detalle.frecuencia,
      duracion_tratamiento:
        detalle.duracion_tratamiento ?? null,
    });
  });

  const detallesUnicos = Array.from(mapaUnicos.values());

  // Cada solicitud registra su turno antes de esperar.
  // Así se evita que varias solicitudes continúen juntas.
  const colaAnterior =
    colasMedicamentos.get(recetaId) ?? Promise.resolve();

  let liberarTurno;

  const turnoActual = new Promise((resolve) => {
    liberarTurno = resolve;
  });

  colasMedicamentos.set(
    recetaId,
    colaAnterior.catch(() => {}).then(() => turnoActual)
  );

  await colaAnterior.catch(() => {});

  try {
    const medicamentosIds = detallesUnicos.map(
      (detalle) => detalle.medicamento_id
    );

    const { data: existentes, error: errorConsulta } =
      await supabase
        .from(TABLA_DETALLES)
        .select('medicamento_id')
        .eq('receta_id', recetaId)
        .in('medicamento_id', medicamentosIds);

    if (errorConsulta) {
      lanzarError(
        'Error comprobando medicamentos existentes:',
        errorConsulta
      );
    }

    const idsExistentes = new Set(
      (existentes ?? []).map(
        (item) => Number(item.medicamento_id)
      )
    );

    const detallesNuevos = detallesUnicos.filter(
      (detalle) =>
        !idsExistentes.has(detalle.medicamento_id)
    );

    if (detallesNuevos.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from(TABLA_DETALLES)
      .insert(detallesNuevos)
      .select(`
        detalle_receta_id,
        receta_id,
        medicamento_id,
        condicion_ingesta,
        dosis,
        frecuencia,
        duracion_tratamiento,
        medicamentos (
          nombre_medicamento,
          concentracion
        )
      `);

    if (error) {
      lanzarError(
        'Error registrando medicamentos de receta:',
        error
      );
    }

    return data ?? [];
  } finally {
    liberarTurno();

    // La cola se elimina solamente si no hay otra solicitud
    // esperando detrás de la operación actual.
    const colaGuardada = colasMedicamentos.get(recetaId);

    if (colaGuardada) {
      colaGuardada.then(() => {
        if (colasMedicamentos.get(recetaId) === colaGuardada) {
          colasMedicamentos.delete(recetaId);
        }
      });
    }
  }
}

/**
 * RF53: deja el detalle de la receta EXACTAMENTE como la lista
 * recibida (un medicamento = una fila).
 *
 * Antes la edición usaba la función editar_receta_completa, que
 * insertaba los medicamentos recibidos sin revisar los existentes:
 * cada edición o eliminación sumaba filas. Ahora:
 *   1. Se leen las filas actuales de la receta.
 *   2. Si el medicamento ya está: se ACTUALIZA esa fila (por su
 *      detalle_receta_id) y se borran sus copias repetidas.
 *   3. Si no está: se inserta.
 *   4. Las filas de medicamentos quitados se borran (solo esas).
 * El orden (actualizar → borrar → insertar) evita que un fallo a
 * mitad de camino deje medicamentos repetidos.
 */
export async function sincronizarDetalleRecetaDAO(recetaId, medicamentos = []) {
  const id = Number(recetaId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('El identificador de la receta no es válido.');
  }

  const deseados = new Map();

  (Array.isArray(medicamentos) ? medicamentos : []).forEach((medicamento) => {
    const medicamentoId = Number(medicamento.medicamento_id);

    if (!Number.isSafeInteger(medicamentoId) || medicamentoId <= 0) {
      throw new Error('Existe un medicamento con identificador no válido.');
    }

    deseados.set(medicamentoId, {
      condicion_ingesta: medicamento.condicion_ingesta ?? null,
      dosis: medicamento.dosis,
      frecuencia: medicamento.frecuencia,
      duracion_tratamiento: medicamento.duracion_tratamiento ?? null,
    });
  });

  const { data: actuales, error: errorActuales } = await supabase
    .from(TABLA_DETALLES)
    .select('detalle_receta_id, medicamento_id, condicion_ingesta, dosis, frecuencia, duracion_tratamiento')
    .eq('receta_id', id)
    .order('detalle_receta_id', { ascending: true });

  if (errorActuales) {
    lanzarError('Error consultando medicamentos de la receta:', errorActuales);
  }

  const filaPorMedicamento = new Map();
  const filaActual = new Map();
  const idsABorrar = [];

  (actuales ?? []).forEach((fila) => {
    const medicamentoId = Number(fila.medicamento_id);

    if (!deseados.has(medicamentoId)) {
      idsABorrar.push(fila.detalle_receta_id); // medicamento quitado
    } else if (filaPorMedicamento.has(medicamentoId)) {
      idsABorrar.push(fila.detalle_receta_id); // copia repetida
    } else {
      filaPorMedicamento.set(medicamentoId, fila.detalle_receta_id);
      filaActual.set(fila.detalle_receta_id, fila);
    }
  });

  // 1. Actualizar los que ya existen, SOLO si cambió algo (así el
  //    historial de cambios no registra ediciones que no hubo).
  for (const [medicamentoId, detalleId] of filaPorMedicamento) {
    const deseado = deseados.get(medicamentoId);
    const actual = filaActual.get(detalleId) ?? {};
    const cambio = Object.keys(deseado).some(
      (campo) => String(actual[campo] ?? '') !== String(deseado[campo] ?? '')
    );

    if (!cambio) continue;

    const { error } = await supabase
      .from(TABLA_DETALLES)
      .update(deseados.get(medicamentoId))
      .eq('detalle_receta_id', detalleId);

    if (error) lanzarError('Error actualizando medicamento de la receta:', error);
  }

  // 2. Borrar solo las filas quitadas o repetidas.
  if (idsABorrar.length > 0) {
    const { error } = await supabase
      .from(TABLA_DETALLES)
      .delete()
      .in('detalle_receta_id', idsABorrar);

    if (error) lanzarError('Error quitando medicamentos de la receta:', error);
  }

  // 3. Insertar los nuevos.
  const nuevos = [...deseados.entries()]
    .filter(([medicamentoId]) => !filaPorMedicamento.has(medicamentoId))
    .map(([medicamentoId, valores]) => ({
      receta_id: id,
      medicamento_id: medicamentoId,
      ...valores,
    }));

  if (nuevos.length > 0) {
    const { error } = await supabase.from(TABLA_DETALLES).insert(nuevos);

    if (error) lanzarError('Error agregando medicamentos a la receta:', error);
  }

  return true;
}

/**
 * Última posología registrada de un medicamento (para completar
 * dosis, frecuencia, duración e indicaciones al elegirlo).
 */
export async function consultarUltimaPosologiaDAO(medicamentoId) {
  const id = Number(medicamentoId);

  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const { data, error } = await supabase
    .from(TABLA_DETALLES)
    .select('dosis, frecuencia, duracion_tratamiento, condicion_ingesta')
    .eq('medicamento_id', id)
    .order('detalle_receta_id', { ascending: false })
    .limit(1);

  if (error) {
    log.warn('No se pudo leer la última posología:', error.message);
    return null;
  }

  return Array.isArray(data) ? data[0] ?? null : null;
}

/**
 * RF53 y RF54: Editar receta, medicamentos y dieta.
 * Sin la función editar_receta_completa (duplicaba medicamentos):
 * cabecera por update, medicamentos con sincronizarDetalleRecetaDAO
 * y dieta por update/insert/delete según corresponda.
 */
export async function editarRecetaCompletaDAO(datos) {
  const recetaId = Number(datos.receta_id);

  if (!Number.isSafeInteger(recetaId) || recetaId <= 0) {
    throw new Error('El identificador de la receta no es válido.');
  }

  // 1. Cabecera.
  const { error: errorCabecera } = await supabase
    .from(TABLA_RECETAS)
    .update({
      diagnostico: datos.diagnostico ?? null,
      recomendaciones: datos.recomendaciones ?? null,
    })
    .eq('receta_id', recetaId);

  if (errorCabecera) {
    lanzarError('Error actualizando la receta:', errorCabecera);
  }

  // 2. Medicamentos.
  await sincronizarDetalleRecetaDAO(recetaId, datos.medicamentos ?? []);

  // 3. Dieta.
  const { data: dietas, error: errorDieta } = await supabase
    .from('dietas')
    .select('dieta_id')
    .eq('receta_id', recetaId)
    .order('dieta_id', { ascending: true });

  if (errorDieta) lanzarError('Error consultando la dieta:', errorDieta);

  const dietaActual = (dietas ?? [])[0] ?? null;

  if (datos.dieta) {
    const detalle =
      datos.dieta.detalle_dieta && typeof datos.dieta.detalle_dieta === 'object'
        ? datos.dieta.detalle_dieta
        : {};

    const valores = {
      tipo_dieta: String(datos.dieta.tipo_dieta ?? '').trim(),
      opciones_proteina: detalle.opciones_proteina || null,
      opciones_vegetales: detalle.opciones_vegetales || null,
      restriccion_nutricional: detalle.restriccion_nutricional || null,
      detalle_dieta: detalle,
    };

    const { error } = dietaActual
      ? await supabase.from('dietas').update(valores).eq('dieta_id', dietaActual.dieta_id)
      : await supabase.from('dietas').insert({ receta_id: recetaId, ...valores });

    if (error) lanzarError('Error guardando la dieta:', error);
  } else if (dietaActual) {
    const { error } = await supabase
      .from('dietas')
      .delete()
      .eq('receta_id', recetaId);

    if (error) lanzarError('Error quitando la dieta:', error);
  }

  return true;
}

/**
 * RF53: Eliminar lógicamente una receta.
 * Conserva la receta y sus datos relacionados.
 */
export async function eliminarRecetaCompletaDAO(recetaId) {
  const id = Number(recetaId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('El identificador de la receta no es válido.');
  }

  const { data, error } = await supabase.rpc(
    'eliminar_receta_completa',
    {
      p_receta_id: id,
    }
  );

  if (error) {
    lanzarError('Error eliminando receta:', error);
  }

  let resultado = data;

  if (typeof resultado === 'string') {
    try {
      resultado = JSON.parse(resultado);
    } catch {
      throw new Error(
        'La respuesta de Supabase no contiene un JSON válido.'
      );
    }
  }

  if (
    !resultado ||
    resultado.correcto !== true ||
    resultado.eliminado !== true
  ) {
    throw new Error(
      resultado?.mensaje ||
      'Supabase no confirmó la eliminación de la receta.'
    );
  }

  return resultado;
}
