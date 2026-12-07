import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/reportes/seguimientoPDFServicio.js');

/**
 * ============================================================
 * PETCARE - SERVICIO DE EXPORTACIÓN PDF
 * ============================================================
 *
 * Responsabilidad:
 * - Generar el informe en formato imprimible.
 * - En web, abrir el diálogo de impresión del navegador.
 * - En Android/iOS, generar el PDF, copiarlo a la caché de la app
 *   y abrir el menú de compartir.
 *
 * Arquitectura:
 * Controlador -> Servicio PDF -> Plantilla HTML.
 * ============================================================
 */

import { compartirPDF } from './compartirPDF';
import { fechaHoyISO } from '../../utils/agendaCitas';

import {
  generarHTMLInformeSeguimiento,
} from '../../utils/pdf/plantillaInformeSeguimiento';

export async function exportarInformeSeguimientoPDF(informe) {
  try {
    if (!informe) {
      throw new Error('No se recibió la información del informe.');
    }

    const html = generarHTMLInformeSeguimiento(informe);

    // Web: iframe oculto. Móvil: PDF copiado a Paths.cache y
    // compartido (ver services/reportes/compartirPDF.js).
    const paciente =
      informe?.mascota?.nombre ??
      informe?.mascota?.numero_historia ??
      'mascota';

    return await compartirPDF(html, `Seguimiento_${paciente}_${fechaHoyISO()}`, {
      tituloDialogo: 'Compartir informe de seguimiento',
    });
  } catch (error) {
    log.error(
      '[SEGUIMIENTO] Error exportando informe completo:',
      error
    );

    throw error;
  }
}
