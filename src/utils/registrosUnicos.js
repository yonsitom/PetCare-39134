/**
 * ============================================================
 * PETCARE - REGISTROS ÚNICOS
 * ============================================================
 *
 * Red de seguridad para las consultas: aunque en la base hayan
 * quedado filas repetidas (versiones anteriores de la app),
 * cada registro se muestra UNA sola vez en el detalle de la
 * atención, en Seguimiento y en el PDF.
 *
 * La limpieza real de la base está en
 * supabase_v5_3_medicamentos_duplicados.sql.
 * ============================================================
 */

function claveDe(registro, campos) {
  const valores = campos.map((campo) => registro?.[campo]);

  if (valores.some((valor) => valor === null || valor === undefined || valor === '')) {
    return null;
  }

  return valores.map(String).join('|');
}

/**
 * Quita repetidos según uno o varios campos (p. ej. el id de la
 * fila). Conserva el PRIMERO de cada grupo (o el último con
 * { conservar: 'ultimo' }) y el orden original.
 * Los registros sin clave se dejan tal cual.
 */
export function unicosPor(lista, campos, { conservar = 'primero' } = {}) {
  const claves = Array.isArray(campos) ? campos : [campos];
  const ultimos = new Map();
  const resultado = [];

  (Array.isArray(lista) ? lista : []).forEach((registro, indice) => {
    const clave = claveDe(registro, claves);

    if (clave === null) {
      resultado.push({ indice, registro });
    } else if (conservar === 'ultimo' || !ultimos.has(clave)) {
      ultimos.set(clave, { indice, registro });
    }
  });

  return [...resultado, ...ultimos.values()]
    .sort((a, b) => a.indice - b.indice)
    .map((item) => item.registro);
}

/**
 * Medicamentos de una receta: una fila por id (detalle_receta_id)
 * y, además, un medicamento una sola vez por receta (regla de la
 * app). Se conserva la fila más reciente (id mayor).
 */
export function medicamentosRecetaUnicos(detalles) {
  const ordenados = [...(Array.isArray(detalles) ? detalles : [])]
    .sort((a, b) => Number(a?.detalle_receta_id ?? 0) - Number(b?.detalle_receta_id ?? 0))
    // Las consultas anidadas (receta -> detalle_receta) pueden no
    // traer receta_id: todas sus filas son de la misma receta.
    .map((detalle) => ({ detalle, receta: detalle?.receta_id ?? 'misma' }));

  const porId = unicosPor(
    ordenados.map((item) => ({ ...item, detalle_receta_id: item.detalle?.detalle_receta_id })),
    'detalle_receta_id',
    { conservar: 'ultimo' }
  );

  return unicosPor(
    porId.map((item) => ({ ...item, medicamento_id: item.detalle?.medicamento_id })),
    ['receta', 'medicamento_id'],
    { conservar: 'ultimo' }
  ).map((item) => item.detalle);
}

/**
 * Medicamentos de una actividad de medicación o vacunación:
 * un medicamento una sola vez por actividad.
 */
export function medicamentosActividadUnicos(filas) {
  return unicosPor(filas, ['actividad_id', 'medicamento_id']);
}
