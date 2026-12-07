/**
 * ============================================================
 * PETCARE - EXPORTAR UN HTML COMO PDF (compatibilidad)
 * ============================================================
 *
 * La lógica está en services/reportes/compartirPDF.js (función
 * común de Seguimiento e Indicadores). Este archivo se mantiene
 * para no romper importaciones antiguas.
 * ============================================================
 */

import { compartirPDF } from './compartirPDF';

export async function exportarHTMLComoPDF(
  html,
  { nombreArchivo = 'petcare_reporte', tituloDialogo = 'Compartir PDF' } = {}
) {
  return compartirPDF(html, nombreArchivo, { tituloDialogo });
}
