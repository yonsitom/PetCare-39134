import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/dietaCita/dietaDAO.js');

/**
 * ============================================================
 * PETCARE - DAO DE DIETAS
 *
 * RF54: Registrar y consultar dietas de recetas.
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 *
 * Relación:
 * dietas.receta_id -> recetas.receta_id
 * recetas.atencion_id -> atenciones.atencion_id
 *
 * Los campos específicos se conservan en detalle_dieta (JSONB).
 * ============================================================
 */

import { supabase } from '../../services/supabase';

const TABLA_DIETAS = 'dietas';
const TABLA_RECETAS = 'recetas';
const TABLA_TIPOS_DIETA = 'tipos_dieta';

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
 * RF54: Consultar dieta por receta.
 */
export async function consultarDietaPorRecetaDAO(recetaId) {
  const { data, error } = await supabase
    .from(TABLA_DIETAS)
    .select(`
      dieta_id,
      receta_id,
      tipo_dieta,
      opciones_proteina,
      opciones_vegetales,
      restriccion_nutricional,
      detalle_dieta
    `)
    .eq('receta_id', recetaId)
    .maybeSingle();

  if (error) {
    lanzarError('Error consultando dieta de la receta:', error);
  }

  if (!data) {
    return null;
  }

  const detalleGuardado =
    data.detalle_dieta &&
    typeof data.detalle_dieta === 'object' &&
    !Array.isArray(data.detalle_dieta)
      ? data.detalle_dieta
      : {};

  return {
    ...data,
    detalle_dieta: {
      ...detalleGuardado,
      opciones_proteina:
        detalleGuardado.opciones_proteina ??
        data.opciones_proteina ??
        '',
      opciones_vegetales:
        detalleGuardado.opciones_vegetales ??
        data.opciones_vegetales ??
        '',
      restriccion_nutricional:
        detalleGuardado.restriccion_nutricional ??
        data.restriccion_nutricional ??
        '',
    },
  };
}

/**
 * RF54: Consultar tipos de dieta activos.
 */
export async function consultarTiposDietaDAO() {
  const { data, error } = await supabase
    .from(TABLA_TIPOS_DIETA)
    .select(`
      tipo_dieta_id,
      nombre,
      activo,
      fecha_registro
    `)
    .eq('activo', true)
    .order('nombre', { ascending: true });

  if (error) {
    lanzarError('Error consultando tipos de dieta:', error);
  }

  return data ?? [];
}

/**
 * RF54: Consultar recetas disponibles para dieta.
 *
 * Solo muestra recetas vigentes de la atención.
 * No consulta actividades ni actividad_consulta.
 */
export async function consultarRecetasDisponiblesParaDietaDAO(
  atencionId
) {
  const { data, error } = await supabase
    .from(TABLA_RECETAS)
    .select(`
      receta_id,
      atencion_id,
      diagnostico,
      recomendaciones,
      fecha_registro
    `)
    .eq('atencion_id', atencionId)
    .eq('eliminado', false)
    .order('fecha_registro', { ascending: false });

  if (error) {
    lanzarError(
      'Error consultando recetas disponibles para dieta:',
      error
    );
  }

  return data ?? [];
}

/**
 * RF54: Registrar dieta asociada a una receta.
 *
 * Los campos específicos se guardan en detalle_dieta (JSONB).
 * Se mantienen las columnas anteriores para compatibilidad.
 */
export async function registrarDietaDAO(datos) {
  const detalle =
    datos.detalle_dieta &&
    typeof datos.detalle_dieta === 'object' &&
    !Array.isArray(datos.detalle_dieta)
      ? datos.detalle_dieta
      : {};

  const datosInsertar = {
    receta_id: Number(datos.receta_id),
    tipo_dieta: String(datos.tipo_dieta).trim(),
    opciones_proteina:
      detalle.opciones_proteina || null,
    opciones_vegetales:
      detalle.opciones_vegetales || null,
    restriccion_nutricional:
      detalle.restriccion_nutricional || null,
    detalle_dieta: detalle,
  };

  const { data, error } = await supabase
    .from(TABLA_DIETAS)
    .insert(datosInsertar)
    .select(`
      dieta_id,
      receta_id,
      tipo_dieta,
      opciones_proteina,
      opciones_vegetales,
      restriccion_nutricional,
      detalle_dieta
    `)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(
        'Esta receta ya tiene una dieta registrada.'
      );
    }

    lanzarError('Error registrando dieta:', error);
  }

  return data;
}
