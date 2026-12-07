/**
 * Logger estructurado de PetCare.
 *
 * Emite una línea JSON por evento con timestamp, nivel, módulo,
 * mensaje y contexto saneado. En producción conserva WARN y ERROR;
 * DEBUG e INFO se habilitan únicamente durante el desarrollo.
 */

const NIVELES = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
});

const ES_DESARROLLO =
  typeof __DEV__ === 'boolean'
    ? __DEV__
    : process.env.NODE_ENV !== 'production';

const NIVEL_MINIMO = ES_DESARROLLO ? NIVELES.debug : NIVELES.warn;
const CLAVE_SENSIBLE =
  /(password|contrasena|token|authorization|dni|documento|api.?key|service.?role|refresh.?token|secret|correo)/i;

function sanearCadena(valor) {
  return String(valor)
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[REDACTED]')
    .replace(
      /((?:password|contrasena|token|authorization|api[_-]?key|secret)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi,
      '$1[REDACTED]'
    )
    .replace(/((?:dni|documento)\s*[:=]\s*)(\d{6,12})/gi, '$1[REDACTED]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]');
}

function sanear(valor, clave = '', visitados = new WeakSet()) {
  if (CLAVE_SENSIBLE.test(clave)) return '[REDACTED]';
  if (valor === null || valor === undefined) return valor ?? null;

  if (typeof valor === 'string') return sanearCadena(valor);
  if (typeof valor === 'number' || typeof valor === 'boolean') return valor;

  if (valor instanceof Error) {
    return {
      name: valor.name,
      message: sanearCadena(valor.message),
      ...(valor.code ? { code: sanearCadena(valor.code) } : {}),
      ...(valor.status ? { status: valor.status } : {}),
    };
  }

  if (typeof valor !== 'object') return String(valor);
  if (visitados.has(valor)) return '[Circular]';
  visitados.add(valor);

  if (Array.isArray(valor)) {
    return valor.map((elemento) => sanear(elemento, '', visitados));
  }

  return Object.fromEntries(
    Object.entries(valor).map(([nombre, contenido]) => [
      nombre,
      sanear(contenido, nombre, visitados),
    ])
  );
}

function emitir(nivel, modulo, argumentos) {
  if (NIVELES[nivel] < NIVEL_MINIMO) return;

  const [mensajeOriginal, ...contextoOriginal] = argumentos;
  const mensaje =
    mensajeOriginal instanceof Error
      ? sanearCadena(mensajeOriginal.message)
      : typeof mensajeOriginal === 'string'
        ? sanearCadena(mensajeOriginal)
        : 'Evento de aplicación';

  const contexto =
    contextoOriginal.length === 0
      ? mensajeOriginal instanceof Error
        ? sanear(mensajeOriginal)
        : undefined
      : sanear(
          contextoOriginal.length === 1
            ? contextoOriginal[0]
            : contextoOriginal
        );

  const evento = {
    timestamp: new Date().toISOString(),
    level: nivel.toUpperCase(),
    module: modulo,
    message: mensaje,
    ...(contexto === undefined ? {} : { context: contexto }),
  };

  const linea = JSON.stringify(evento);
  const salida = nivel === 'debug' ? 'log' : nivel;
  console[salida](linea);
}

export function createLogger(modulo = 'app') {
  const nombreModulo = String(modulo || 'app');
  return Object.freeze({
    debug: (...args) => emitir('debug', nombreModulo, args),
    info: (...args) => emitir('info', nombreModulo, args),
    warn: (...args) => emitir('warn', nombreModulo, args),
    error: (...args) => emitir('error', nombreModulo, args),
  });
}

export const logger = createLogger('app');
