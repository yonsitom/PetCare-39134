/**
 * ============================================================
 * PETCARE - SERVICIO: REGISTRO DE PROPIETARIO CON CONTACTO
 * ============================================================
 *
 * Reglas:
 * - Sin contacto (checkbox desmarcado): el propietario se registra
 *   exactamente igual que antes; no se piden datos adicionales.
 * - Con contacto: se valida el contacto y se guardan propietario y
 *   contacto. Primero el propietario; con su propietario_id, el
 *   contacto. Ambos en una sola transacción (función de Supabase):
 *   si el contacto falla, el propietario no queda guardado y el
 *   usuario recibe un mensaje claro. Nunca quedan datos a medias.
 * ============================================================
 */

import { validarCelular, validarCorreo } from '../../utils/validacionesComunes';

export const PARENTESCOS = ['Familiar', 'Amigo', 'Pareja', 'Vecino', 'Otro'];

export const CONTACTO_VACIO = {
  nombres_apellidos: '',
  parentesco: '',
  celular: '',
  correo: '',
};

/** Devuelve { valido, errores } con un mensaje por campo. */
export function validarContactoReferencia(contacto = {}) {
  const errores = {};
  const nombres = String(contacto.nombres_apellidos ?? '').trim();

  if (!nombres) {
    errores.nombres_apellidos = 'Ingresa los nombres y apellidos del contacto.';
  } else if (nombres.length < 3) {
    errores.nombres_apellidos = 'Escribe el nombre completo del contacto.';
  } else if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' .-]+$/.test(nombres)) {
    errores.nombres_apellidos = 'El nombre solo puede tener letras y espacios.';
  }

  if (!PARENTESCOS.includes(contacto.parentesco)) {
    errores.parentesco = 'Selecciona el parentesco o relación.';
  }

  const errorCelular = validarCelular(contacto.celular, { obligatorio: true });
  if (errorCelular) errores.celular = errorCelular;

  // Opcional: solo se valida si se escribió.
  const errorCorreo = validarCorreo(contacto.correo, { obligatorio: false });
  if (errorCorreo) errores.correo = errorCorreo;

  return { valido: Object.keys(errores).length === 0, errores };
}

/**
 * Crea el servicio con sus DAO (se inyectan para poder probarlo).
 *   registrarPropietario(datos)                  -> propietario
 *   registrarPropietarioConContacto(datos, c)    -> { propietario, contacto }
 * Para Editar propietario (opcionales):
 *   actualizarPropietario(id, datos)             -> propietario
 *   consultarContactos(id)                       -> [contactos]
 *   guardarContacto(id, contacto, contactoId)    -> contacto
 *   eliminarContactos(id)                        -> true
 */
export function crearContactoReferenciaServicio({
  registrarPropietario,
  registrarPropietarioConContacto,
  actualizarPropietario,
  consultarContactos,
  guardarContacto,
  eliminarContactos,
}) {
  async function registrarPropietarioConContactoServicio(
    datosPropietario,
    { agregarContacto = false, contacto = null } = {}
  ) {
    // Checkbox desmarcado: flujo de siempre, el contacto se ignora.
    if (!agregarContacto) {
      const propietario = await registrarPropietario(datosPropietario);
      return { propietario, contacto: null };
    }

    const validacion = validarContactoReferencia(contacto ?? {});

    if (!validacion.valido) {
      const error = new Error('Revisa los datos del contacto de referencia.');
      error.code = 'CONTACTO_INVALIDO';
      error.errores = validacion.errores;
      throw error;
    }

    try {
      return await registrarPropietarioConContacto(datosPropietario, contacto);
    } catch (error) {
      // Mensajes claros; en todos los casos NO se guardó nada.
      if (error?.code === 'CONTACTOS_NO_CONFIGURADO') {
        error.message =
          'No se pudo guardar el contacto de referencia: falta configurar su tabla en la base de datos. ' +
          'El propietario NO se registró. Puedes registrarlo sin contacto.';
      } else if (error?.code === 'CONTACTO_INVALIDO') {
        error.message =
          'Los datos del contacto de referencia no son válidos. El propietario NO se registró; revisa el contacto e inténtalo de nuevo.';
      } else if (!['DUPLICADO_DNI', 'DUPLICADO_CORREO'].includes(error?.code)) {
        error.message =
          'No se pudo guardar el contacto de referencia, por eso el propietario tampoco se registró. Inténtalo nuevamente.';
      }

      throw error;
    }
  }

  /**
   * Contacto actual del propietario (el más reciente) para llenar
   * el formulario de edición. Si la tabla aún no existe en la base,
   * devuelve disponible = false y la edición sigue funcionando.
   */
  async function obtenerContactoPropietarioServicio(propietarioId) {
    try {
      const contactos = await consultarContactos(propietarioId);
      return { contacto: contactos?.[0] ?? null, disponible: true };
    } catch (error) {
      if (error?.code === 'CONTACTOS_NO_CONFIGURADO') {
        return { contacto: null, disponible: false };
      }

      throw error;
    }
  }

  /**
   * Editar propietario + contacto:
   *   - checkbox marcado: se valida (mismas reglas que el registro)
   *     y se crea o modifica el contacto;
   *   - checkbox desmarcado y había contacto: se elimina;
   *   - checkbox desmarcado y no había: nada que hacer.
   * El contacto se valida ANTES de tocar la base: si no es válido no
   * se guarda nada.
   */
  async function actualizarPropietarioConContactoServicio(
    propietarioId,
    datosPropietario,
    { agregarContacto = false, contacto = null, contactoId = null } = {}
  ) {
    if (agregarContacto) {
      const validacion = validarContactoReferencia(contacto ?? {});

      if (!validacion.valido) {
        const error = new Error('Revisa los datos del contacto de referencia.');
        error.code = 'CONTACTO_INVALIDO';
        error.errores = validacion.errores;
        throw error;
      }
    }

    const propietario = await actualizarPropietario(propietarioId, datosPropietario);

    try {
      if (agregarContacto) {
        const guardado = await guardarContacto(propietarioId, contacto, contactoId);
        return { propietario, contacto: guardado, accionContacto: contactoId ? 'modificado' : 'agregado' };
      }

      if (contactoId) {
        await eliminarContactos(propietarioId);
        return { propietario, contacto: null, accionContacto: 'eliminado' };
      }

      return { propietario, contacto: null, accionContacto: null };
    } catch (error) {
      const avisoContacto = new Error(
        error?.code === 'CONTACTOS_NO_CONFIGURADO'
          ? 'Los datos del propietario se guardaron, pero el contacto de referencia no: falta configurar su tabla en la base de datos.'
          : 'Los datos del propietario se guardaron, pero no se pudo guardar el contacto de referencia. Inténtalo nuevamente.'
      );
      avisoContacto.code = 'CONTACTO_NO_GUARDADO';
      avisoContacto.original = error;
      avisoContacto.propietario = propietario;
      throw avisoContacto;
    }
  }

  return {
    registrarPropietarioConContactoServicio,
    obtenerContactoPropietarioServicio,
    actualizarPropietarioConContactoServicio,
  };
}
