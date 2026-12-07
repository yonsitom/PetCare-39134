/**
 * Valida términos de búsqueda antes de interpolarlos en el filtro OR de PostgREST.
 * Se permiten letras, números, espacios, puntos, apóstrofos y guiones.
 * Se rechazan comas, paréntesis y operadores que alteran la sintaxis del filtro.
 */
export function validarTerminoBusquedaPropietarios(termino) {
  const texto = String(termino ?? '').trim();

  if (!texto) {
    return {
      valido: false,
      termino: '',
      mensaje: 'Ingrese al menos un dato para buscar.',
    };
  }

  if (!/^[\p{L}\p{N}\s.'-]+$/u.test(texto)) {
    return {
      valido: false,
      termino: texto,
      mensaje: 'El dato ingresado contiene caracteres no permitidos.',
    };
  }

  return { valido: true, termino: texto, mensaje: '' };
}
