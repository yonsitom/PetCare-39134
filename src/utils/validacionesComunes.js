/**
 * ============================================================
 * PETCARE - VALIDACIONES COMUNES (DNI, CELULAR, CORREO)
 * ============================================================
 *
 * Una sola regla para toda la app. Antes cada formulario tenía
 * su propia expresión regular y aceptaban cosas distintas
 * (p. ej. "00000000" como DNI o "a@b..com" como correo).
 *
 * Reglas:
 * - DNI (Perú): exactamente 8 dígitos y no todos iguales.
 * - Celular (Perú): 9 dígitos, empieza en 9, no todos iguales.
 *   Se acepta que el usuario escriba +51, espacios o guiones;
 *   se limpian antes de validar.
 * - Correo: usuario@dominio.ext, sin espacios, sin puntos
 *   seguidos, extensión de 2 letras o más, máx. 254 caracteres.
 *
 * Además hay filtros para usar en onChangeText, así el campo
 * ni siquiera deja escribir letras en el DNI o el celular.
 * ============================================================
 */

export const MENSAJES_VALIDACION = {
  dniVacio: 'Ingresa el DNI.',
  dniFormato: 'El DNI debe tener exactamente 8 dígitos.',
  dniRepetido: 'El DNI no es válido (todos los dígitos son iguales).',
  celularVacio: 'Ingresa el número de celular.',
  celularFormato: 'El celular debe tener 9 dígitos y empezar con 9.',
  celularRepetido: 'El celular no es válido (todos los dígitos son iguales).',
  correoVacio: 'Ingresa el correo electrónico.',
  correoFormato: 'Ingresa un correo válido, por ejemplo: nombre@correo.com',
};

const REGEX_CORREO =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

function texto(valor) {
  return valor === null || valor === undefined ? '' : String(valor).trim();
}

function todosIguales(cadena) {
  return /^(\d)\1+$/.test(cadena);
}

/** Deja solo dígitos y corta al máximo indicado. */
export function soloDigitos(valor, maximo) {
  const limpio = texto(valor).replace(/\D/g, '');
  return maximo ? limpio.slice(0, maximo) : limpio;
}

/** Filtro para el campo DNI (onChangeText). */
export function filtrarDni(valor) {
  return soloDigitos(valor, 8);
}

/** Filtro para el campo celular (onChangeText). */
export function filtrarCelular(valor) {
  return soloDigitos(normalizarCelular(valor), 9);
}

/** Filtro para el campo correo (sin espacios, en minúsculas). */
export function filtrarCorreo(valor) {
  return String(valor ?? '').replace(/\s/g, '').toLowerCase();
}

/** Quita +51, espacios, guiones y paréntesis. */
export function normalizarCelular(valor) {
  let limpio = texto(valor).replace(/[\s()-]/g, '');

  if (limpio.startsWith('+51')) limpio = limpio.slice(3);
  else if (limpio.startsWith('51') && limpio.length === 11) limpio = limpio.slice(2);

  return limpio;
}

/**
 * Cada validador devuelve '' si es válido o el mensaje de error.
 * `obligatorio: false` permite dejar el campo vacío.
 */
export function validarDni(valor, { obligatorio = true } = {}) {
  const dni = texto(valor);

  if (!dni) return obligatorio ? MENSAJES_VALIDACION.dniVacio : '';
  if (!/^\d{8}$/.test(dni)) return MENSAJES_VALIDACION.dniFormato;
  if (todosIguales(dni)) return MENSAJES_VALIDACION.dniRepetido;

  return '';
}

export function validarCelular(valor, { obligatorio = true } = {}) {
  const celular = normalizarCelular(valor);

  if (!celular) return obligatorio ? MENSAJES_VALIDACION.celularVacio : '';
  if (!/^9\d{8}$/.test(celular)) return MENSAJES_VALIDACION.celularFormato;
  if (todosIguales(celular)) return MENSAJES_VALIDACION.celularRepetido;

  return '';
}

export function validarCorreo(valor, { obligatorio = true } = {}) {
  const correo = texto(valor).toLowerCase();

  if (!correo) return obligatorio ? MENSAJES_VALIDACION.correoVacio : '';

  if (
    correo.length > 254 ||
    correo.includes('..') ||
    correo.startsWith('.') ||
    correo.split('@')[0].endsWith('.') ||
    !REGEX_CORREO.test(correo)
  ) {
    return MENSAJES_VALIDACION.correoFormato;
  }

  return '';
}

/** Atajos booleanos. */
export const esDniValido = (v) => validarDni(v) === '';
export const esCelularValido = (v) => validarCelular(v) === '';
export const esCorreoValido = (v) => validarCorreo(v) === '';

/**
 * Filtro genérico por nombre de campo, para usar en el
 * actualizarCampo(campo, valor) de cualquier formulario.
 */
export function filtrarCampo(campo, valor) {
  const nombre = String(campo || '').toLowerCase();

  if (['dni', 'documento_identidad', 'documento'].includes(nombre)) {
    return filtrarDni(valor);
  }

  if (['telefono', 'celular', 'telefono_contacto'].includes(nombre)) {
    return filtrarCelular(valor);
  }

  if (['correo', 'email'].includes(nombre)) {
    return filtrarCorreo(valor);
  }

  return valor;
}
