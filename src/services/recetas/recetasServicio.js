import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/recetas/recetasServicio.js');

/**
 * ============================================================
 * PETCARE - SERVICIO DE RECETAS
 *
 * RF53: Registrar, consultar, editar y eliminar recetas.
 * RF54: Gestionar la dieta asociada a una receta.
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 *
 * La receta pertenece directamente a una atención.
 * ============================================================
 */

import {
  consultarMedicamentosDAO,
  consultarRecetaPorIdDAO,
  consultarRecetasPorAtencionDAO,
  registrarRecetaDAO,
  sincronizarDetalleRecetaDAO,
  consultarUltimaPosologiaDAO,
  editarRecetaCompletaDAO,
  eliminarRecetaCompletaDAO,
} from '../../dao/recetas/recetasDAO';

function validarIdentificador(valor, mensaje) {
  if (
    valor === undefined ||
    valor === null ||
    String(valor).trim() === '' ||
    !/^\d+$/.test(String(valor))
  ) {
    throw new Error(mensaje);
  }

  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero <= 0) {
    throw new Error(mensaje);
  }

  return numero;
}

function normalizarMedicamentos(medicamentos) {
  if (!Array.isArray(medicamentos)) {
    throw new Error('La lista de medicamentos no es válida.');
  }

  const medicamentosUnicos = new Map();

  medicamentos.forEach((medicamento, indice) => {
    if (!medicamento || typeof medicamento !== 'object') {
      throw new Error(
        `Los datos del medicamento en la fila ${indice + 1} no son válidos.`
      );
    }

    const medicamentoId = validarIdentificador(
      medicamento.medicamento_id,
      `Selecciona un medicamento válido en la fila ${indice + 1}.`
    );

    const dosis = String(medicamento.dosis ?? '').trim();
    const frecuencia = String(medicamento.frecuencia ?? '').trim();

    if (!dosis) {
      throw new Error(
        `Debes ingresar la dosis del medicamento ${indice + 1}.`
      );
    }

    if (!frecuencia) {
      throw new Error(
        `Debes ingresar la frecuencia del medicamento ${indice + 1}.`
      );
    }

    // Evita duplicar el mismo medicamento en una receta.
    if (!medicamentosUnicos.has(medicamentoId)) {
      medicamentosUnicos.set(medicamentoId, {
        medicamento_id: medicamentoId,
        condicion_ingesta:
          String(medicamento.condicion_ingesta ?? '').trim() || null,
        dosis,
        frecuencia,
        duracion_tratamiento:
          String(medicamento.duracion_tratamiento ?? '').trim() || null,
      });
    }
  });

  return Array.from(medicamentosUnicos.values());
}

function normalizarDieta(dieta) {
  if (dieta === null || dieta === undefined) {
    return null;
  }

  if (typeof dieta !== 'object' || Array.isArray(dieta)) {
    throw new Error('Los datos de la dieta no son válidos.');
  }

  const tipoDieta = String(dieta.tipo_dieta ?? '').trim();

  if (!tipoDieta) {
    throw new Error('Debes seleccionar un tipo de dieta.');
  }

  const detalle =
    dieta.detalle_dieta &&
    typeof dieta.detalle_dieta === 'object' &&
    !Array.isArray(dieta.detalle_dieta)
      ? dieta.detalle_dieta
      : {};

  const detalleNormalizado = Object.fromEntries(
    Object.entries(detalle).map(([campo, valor]) => [
      campo,
      valor === null || valor === undefined
        ? ''
        : String(valor).trim(),
    ])
  );

  const tieneDatos = Object.values(detalleNormalizado).some(
    (valor) => valor.length > 0
  );

  if (!tieneDatos) {
    throw new Error(
      'Completa al menos uno de los campos de la dieta seleccionada.'
    );
  }

  return {
    tipo_dieta: tipoDieta,
    detalle_dieta: detalleNormalizado,
  };
}

/**
 * RF53: Consultar medicamentos disponibles.
 */
export async function obtenerMedicamentosServicio() {
  try {
    return await consultarMedicamentosDAO();
  } catch (error) {
    log.error('[RECETAS] Error consultando medicamentos:', error);
    throw error;
  }
}

/**
 * RF53: Consultar una receta completa.
 */
export async function obtenerRecetaServicio(recetaId) {
  const id = validarIdentificador(
    recetaId,
    'El identificador de la receta no es válido.'
  );

  try {
    return await consultarRecetaPorIdDAO(id);
  } catch (error) {
    log.error('[RECETAS] Error consultando receta:', error);
    throw error;
  }
}

/**
 * RF53: Consultar recetas activas de una atención.
 */
export async function obtenerRecetasPorAtencionServicio(atencionId) {
  const id = validarIdentificador(
    atencionId,
    'El identificador de la atención no es válido.'
  );

  try {
    return await consultarRecetasPorAtencionDAO(id);
  } catch (error) {
    log.error(
      '[RECETAS] Error consultando recetas de atención:',
      error
    );
    throw error;
  }
}

/**
 * RF53: Registrar receta directamente en una atención.
 */
export async function registrarRecetaServicio(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new Error('Debes proporcionar los datos de la receta.');
  }

  const atencionId = validarIdentificador(
    datos.atencion_id,
    'No se encontró una atención válida para registrar la receta.'
  );

  const datosNormalizados = {
    atencion_id: atencionId,
    diagnostico: String(datos.diagnostico ?? '').trim() || null,
    recomendaciones:
      String(datos.recomendaciones ?? '').trim() || null,
  };

  if (datos.fecha_registro) {
    const fecha = new Date(datos.fecha_registro);

    if (Number.isNaN(fecha.getTime())) {
      throw new Error('La fecha de la receta no es válida.');
    }

    datosNormalizados.fecha_registro = fecha.toISOString();
  }

  try {
    return await registrarRecetaDAO(datosNormalizados);
  } catch (error) {
    log.error('[RECETAS] Error registrando receta:', error);
    throw error;
  }
}

/**
 * RF53: Registrar medicamentos de una receta.
 */
export async function registrarMedicamentosRecetaServicio(
  recetaId,
  medicamentos
) {
  const id = validarIdentificador(
    recetaId,
    'El identificador de la receta no es válido.'
  );

  if (!Array.isArray(medicamentos)) {
    throw new Error('La lista de medicamentos no es válida.');
  }

  if (medicamentos.length === 0) {
    return [];
  }

  const medicamentosNormalizados =
    normalizarMedicamentos(medicamentos);

  const detalles = medicamentosNormalizados.map((medicamento) => ({
    receta_id: id,
    ...medicamento,
  }));

  try {
    // Idempotente: si el guardado se ejecuta dos veces (doble
    // toque), la receta sigue con un registro por medicamento.
    return await sincronizarDetalleRecetaDAO(id, detalles);
  } catch (error) {
    log.error('[RECETAS] Error registrando medicamentos:', error);
    throw error;
  }
}

/**
 * RF53 y RF54: Editar receta, medicamentos y dieta.
 */
export async function editarRecetaServicio(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new Error('Debes proporcionar los datos de la receta.');
  }

  const recetaId = validarIdentificador(
    datos.receta_id,
    'El identificador de la receta no es válido.'
  );

  const medicamentos = normalizarMedicamentos(
    datos.medicamentos ?? []
  );

  const dieta = normalizarDieta(datos.dieta);

  const datosNormalizados = {
    receta_id: recetaId,
    diagnostico: String(datos.diagnostico ?? '').trim() || null,
    recomendaciones:
      String(datos.recomendaciones ?? '').trim() || null,
    medicamentos,
    dieta,
  };

  try {
    const resultado =
      await editarRecetaCompletaDAO(datosNormalizados);

    if (resultado !== true) {
      throw new Error(
        'No se confirmó la actualización de la receta.'
      );
    }

    return resultado;
  } catch (error) {
    log.error('[RECETAS] Error editando receta:', error);
    throw error;
  }
}

/**
 * RF53: Eliminar lógicamente una receta.
 */
export async function eliminarRecetaServicio(recetaId) {
  const id = validarIdentificador(
    recetaId,
    'El identificador de la receta no es válido.'
  );

  try {
    const resultado = await eliminarRecetaCompletaDAO(id);

    if (
      resultado?.correcto !== true ||
      resultado?.eliminado !== true
    ) {
      throw new Error(
        'No se confirmó la eliminación lógica de la receta.'
      );
    }

    return resultado;
  } catch (error) {
    log.error('[RECETAS] Error eliminando receta:', error);
    throw error;
  }
}


/**
 * RF53: al elegir un medicamento se completan dosis, frecuencia,
 * duración e indicaciones con su última posología registrada; si no
 * tiene ninguna, la dosis toma la concentración del catálogo.
 */
export async function obtenerPosologiaSugeridaServicio(medicamento) {
  const base = {
    dosis: String(medicamento?.concentracion ?? '').trim(),
    frecuencia: '',
    duracion_tratamiento: '',
    condicion_ingesta: '',
  };

  try {
    const ultima = await consultarUltimaPosologiaDAO(medicamento?.medicamento_id);

    if (!ultima) return base;

    return {
      dosis: String(ultima.dosis ?? '').trim() || base.dosis,
      frecuencia: String(ultima.frecuencia ?? '').trim(),
      duracion_tratamiento: String(ultima.duracion_tratamiento ?? '').trim(),
      condicion_ingesta: String(ultima.condicion_ingesta ?? '').trim(),
    };
  } catch (error) {
    return base;
  }
}
