import { createLogger } from '../../utils/logger';
const log = createLogger('src/dao/propietario/contactosReferenciaDAO.js');
/**
 * ============================================================
 * PETCARE - DAO: CONTACTOS DE REFERENCIA DEL PROPIETARIO
 * ============================================================
 *
 * Tabla: contactos_referencia (ver supabase_contactos_referencia.sql)
 *   id, propietario_id (FK propietarios, ON DELETE CASCADE),
 *   nombres_apellidos, parentesco, celular, correo, created_at
 *
 * registrarPropietarioConContactoDAO usa la función de Supabase
 * registrar_propietario_con_contacto: guarda el propietario, toma
 * su propietario_id y guarda el contacto, TODO en una transacción.
 * Si el contacto falla, el propietario tampoco queda guardado.
 *
 * Único lugar que consulta esta tabla (la vista nunca lo hace).
 * ============================================================
 */

import { supabase } from '../../services/supabase';
import {
  prepararDatosPropietario,
  validarDisponibilidadPropietario,
} from './propietarioDAO';
import { validarDatosPropietario } from '../../utils/validacionesPropietario';

const TABLA = 'contactos_referencia';

function crearError(codigo, mensaje, original = null) {
  const error = new Error(mensaje);
  error.code = codigo;
  error.original = original;
  return error;
}

/** Traduce los errores de Supabase/PostgREST a códigos claros. */
function traducirError(error) {
  const codigo = String(error?.code ?? '');
  const texto = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();

  // Falta ejecutar el SQL (función o tabla inexistente).
  if (
    codigo === 'PGRST202' ||
    codigo === '42883' ||
    codigo === '42P01' ||
    texto.includes('registrar_propietario_con_contacto') ||
    texto.includes('contactos_referencia" does not exist')
  ) {
    return crearError(
      'CONTACTOS_NO_CONFIGURADO',
      'La base de datos aún no tiene la tabla de contactos de referencia.',
      error
    );
  }

  if (codigo === '23505') {
    if (texto.includes('documento_identidad')) {
      return crearError('DUPLICADO_DNI', 'El DNI ya se encuentra registrado.', error);
    }

    if (texto.includes('correo')) {
      return crearError(
        'DUPLICADO_CORREO',
        'El correo electrónico ya se encuentra registrado.',
        error
      );
    }
  }

  // Restricciones de la tabla contactos_referencia.
  if (codigo === '23514' && texto.includes('contactos_referencia')) {
    return crearError(
      'CONTACTO_INVALIDO',
      'Los datos del contacto de referencia no son válidos.',
      error
    );
  }

  return crearError(
    'ERROR_REGISTRO',
    error?.message || 'No se pudo completar el registro.',
    error
  );
}

/** Deja el contacto con el formato que exige la tabla. */
export function prepararContacto(contacto = {}) {
  const correo = String(contacto.correo ?? '').trim().toLowerCase();

  return {
    nombres_apellidos: String(contacto.nombres_apellidos ?? '')
      .trim()
      .replace(/\s+/g, ' '),
    parentesco: String(contacto.parentesco ?? '').trim(),
    celular: String(contacto.celular ?? '').replace(/\D/g, '').slice(-9),
    correo: correo || null,
  };
}

/**
 * Registra propietario + contacto en una sola transacción.
 * Devuelve { propietario, contacto }.
 */
export async function registrarPropietarioConContactoDAO(datosPropietario, contacto) {
  // Mismas comprobaciones que el registro sin contacto.
  const validacion = validarDatosPropietario(datosPropietario);

  if (!validacion.valido) {
    const error = crearError('DATOS_INVALIDOS', 'Verifique los datos ingresados.');
    error.errores = validacion.errores;
    throw error;
  }

  await validarDisponibilidadPropietario(datosPropietario);

  const { data, error } = await supabase.rpc('registrar_propietario_con_contacto', {
    p_propietario: prepararDatosPropietario(datosPropietario),
    p_contacto: prepararContacto(contacto),
  });

  if (error) {
    log.error('[CONTACTO REFERENCIA] Error al registrar:', error);
    throw traducirError(error);
  }

  if (!data?.propietario) {
    throw crearError('ERROR_REGISTRO', 'Supabase no devolvió el propietario registrado.');
  }

  return {
    propietario: data.propietario,
    contacto: data.contacto ?? null,
  };
}

/** Contactos de un propietario (más reciente primero). */
export async function consultarContactosPorPropietarioDAO(propietarioId) {
  const { data, error } = await supabase
    .from(TABLA)
    .select('*')
    .eq('propietario_id', propietarioId)
    .order('created_at', { ascending: false });

  if (error) throw traducirError(error);

  return data ?? [];
}

/**
 * Editar propietario: crea o modifica su contacto de referencia.
 * Con contactoId se actualiza esa fila; sin él se inserta una nueva.
 * Las reglas de la tabla (CHECK) y su RLS siguen aplicando.
 */
export async function guardarContactoPropietarioDAO(propietarioId, contacto, contactoId = null) {
  const datos = prepararContacto(contacto);

  const consulta = contactoId
    ? supabase.from(TABLA).update(datos).eq('id', contactoId).eq('propietario_id', propietarioId)
    : supabase.from(TABLA).insert({ ...datos, propietario_id: propietarioId });

  const { data, error } = await consulta.select('*').maybeSingle();

  if (error) {
    log.error('[CONTACTO REFERENCIA] Error al guardar:', error);
    throw traducirError(error);
  }

  return data ?? null;
}

/** Editar propietario: quita su(s) contacto(s) de referencia. */
export async function eliminarContactosPropietarioDAO(propietarioId) {
  const { error } = await supabase
    .from(TABLA)
    .delete()
    .eq('propietario_id', propietarioId);

  if (error) {
    log.error('[CONTACTO REFERENCIA] Error al quitar:', error);
    throw traducirError(error);
  }

  return true;
}
