import { createLogger } from '../../utils/logger';
const log = createLogger('src/controllers/recetas/recetasControlador.js');

/**
 * ============================================================
 * PETCARE - SERVICIO DE DIETAS
 *
 * RF54: Registrar y consultar dietas de recetas.
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import {
  consultarDietaPorRecetaDAO,
  consultarRecetasDisponiblesParaDietaDAO,
  consultarTiposDietaDAO,
  registrarDietaDAO,
} from '../../dao/dietaCita/dietaDAO';

const MENSAJE_DIETA_NO_SELECCIONADA =
  'Seleccione un tipo de dieta.';

const MENSAJE_DIETA_SIN_DATOS =
  'Completa al menos uno de los campos de la dieta seleccionada.';

const MENSAJE_ERROR_CARGAR =
  'No fue posible cargar la información de las dietas. Intente nuevamente.';

const MENSAJE_ERROR_REGISTRAR =
  'No fue posible registrar la dieta. Intente nuevamente.';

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

function normalizarDetalle(detalle) {
  if (
    !detalle ||
    typeof detalle !== 'object' ||
    Array.isArray(detalle)
  ) {
    throw new Error(MENSAJE_DIETA_SIN_DATOS);
  }

  const normalizado = Object.fromEntries(
    Object.entries(detalle).map(([campo, valor]) => [
      campo,
      valor === null || valor === undefined
        ? ''
        : String(valor).trim(),
    ])
  );

  const tieneDatos = Object.values(normalizado).some(
    (valor) => valor.length > 0
  );

  if (!tieneDatos) {
    throw new Error(MENSAJE_DIETA_SIN_DATOS);
  }

  return normalizado;
}

/**
 * RF54: Consultar dieta por receta.
 */
export async function obtenerDietaServicio(recetaId) {
  const id = validarIdentificador(
    recetaId,
    'El identificador de la receta no es válido.'
  );

  try {
    return await consultarDietaPorRecetaDAO(id);
  } catch (error) {
    log.error('[DIETAS] Error consultando dieta:', error);
    throw new Error(
      error?.message || MENSAJE_ERROR_CARGAR
    );
  }
}

/**
 * RF54: Consultar tipos de dieta activos.
 */
export async function obtenerTiposDietaServicio() {
  try {
    const tipos = await consultarTiposDietaDAO();
    return Array.isArray(tipos) ? tipos : [];
  } catch (error) {
    log.error('[DIETAS] Error cargando tipos:', error);
    throw new Error(
      error?.message || MENSAJE_ERROR_CARGAR
    );
  }
}

/**
 * RF54: Consultar recetas disponibles de una atención.
 */
export async function obtenerRecetasDisponiblesParaDietaServicio(
  atencionId
) {
  const id = validarIdentificador(
    atencionId,
    'El identificador de la atención no es válido.'
  );

  try {
    const resultado =
      await consultarRecetasDisponiblesParaDietaDAO(id);

    return Array.isArray(resultado) ? resultado : [];
  } catch (error) {
    log.error(
      '[DIETAS] Error cargando recetas disponibles:',
      error
    );

    throw new Error(
      error?.message || MENSAJE_ERROR_CARGAR
    );
  }
}

/**
 * RF54: Registrar dieta asociada a una receta.
 */
export async function registrarDietaServicio(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new Error('Debes proporcionar los datos de la dieta.');
  }

  const recetaId = validarIdentificador(
    datos.receta_id,
    'Debes seleccionar una receta válida.'
  );

  const tipoDieta = String(datos.tipo_dieta ?? '').trim();

  if (!tipoDieta) {
    throw new Error(MENSAJE_DIETA_NO_SELECCIONADA);
  }

  const detalleNormalizado = normalizarDetalle(
    datos.detalle_dieta
  );

  const datosNormalizados = {
    receta_id: recetaId,
    tipo_dieta: tipoDieta,
    detalle_dieta: detalleNormalizado,
  };

  try {
    return await registrarDietaDAO(datosNormalizados);
  } catch (error) {
    log.error('[DIETAS] Error registrando dieta:', error);

    if (
      error?.code === '23505' ||
      error?.message?.toLowerCase().includes('ya tiene una dieta')
    ) {
      throw new Error(
        'Esta receta ya tiene una dieta registrada.'
      );
    }

    throw new Error(
      error?.message || MENSAJE_ERROR_REGISTRAR
    );
  }
}
