import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/reportes/compartirPDF.js');
/**
 * ============================================================
 * PETCARE - GENERAR Y COMPARTIR UN PDF (función común)
 * ============================================================
 *
 *   await compartirPDF(html, 'Seguimiento_Firulais_2026-11-29', {
 *     tituloDialogo: 'Compartir informe de seguimiento',
 *   });
 *
 * La usan Seguimiento e Indicadores.
 *
 * ¿Por qué fallaba en Expo Go?
 *   "ExpoSharing.shareAsync has been rejected → Not allowed to read
 *   file under given URL".
 *   printToFileAsync guarda el PDF en la caché "nativa" de la app
 *   (…/cache/Print/xxxx.pdf). En Expo Go cada proyecto solo tiene
 *   permiso sobre SU carpeta (Paths.cache = cacheDirectory), así que
 *   Sharing no podía leer esa ruta.
 *
 * Solución (móvil):
 *   1. expo-print genera el PDF (printToFileAsync, con base64).
 *   2. Se copia con expo-file-system (API nueva de SDK 54+, aquí
 *      SDK 58: File / Paths) a Paths.cache con un nombre claro. Si
 *      la copia no tiene permiso, se escribe el mismo PDF desde su
 *      base64, sin leer la ruta original.
 *   3. Se verifica que el archivo exista y que se pueda compartir.
 *   4. Se comparte la NUEVA uri (application/pdf, com.adobe.pdf).
 *
 * Web: Sharing no existe en el navegador. Se imprime el HTML en un
 * <iframe> oculto (el usuario elige "Guardar como PDF"). No se usa
 * Print.printAsync en web porque imprime la pantalla de la app y
 * no el HTML recibido.
 *
 * Los errores se lanzan con un mensaje claro; la pantalla los
 * muestra con su modal propio (ModalMensaje).
 * ============================================================
 */

import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

/** "Seguimiento Firulais/ñandú 29-11" -> "Seguimiento_Firulais_nandu_29-11" */
export function nombreArchivoSeguro(nombre) {
  const limpio = String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\.pdf$/i, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80);

  return limpio || 'PetCare_reporte';
}

// ------------------------------------------------------------
// WEB: imprimir el HTML en un iframe oculto (fuera de React)
// ------------------------------------------------------------
function imprimirEnIframe(html, titulo) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('La impresión web no está disponible.'));
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    let terminado = false;

    const limpiar = () => {
      if (terminado) return;
      terminado = true;

      // Algunos navegadores siguen leyendo el documento justo
      // después de cerrar el diálogo.
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);

      resolve({ success: true, platform: 'web' });
    };

    iframe.onload = () => {
      setTimeout(() => {
        try {
          const ventana = iframe.contentWindow;
          ventana.addEventListener('afterprint', limpiar);
          ventana.focus();
          ventana.print();
          // Safari/Firefox no siempre disparan afterprint.
          setTimeout(limpiar, 500);
        } catch (error) {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          reject(error);
        }
      }, 50);
    };

    document.body.appendChild(iframe);

    // El título del documento es el nombre sugerido al guardar.
    const documento = iframe.contentWindow.document;
    const conTitulo = /<title>/i.test(html)
      ? html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titulo}</title>`)
      : html.replace(/<head>/i, `<head><title>${titulo}</title>`);

    documento.open();
    documento.write(conTitulo);
    documento.close();
  });
}

// ------------------------------------------------------------
// MÓVIL: dejar el PDF en Paths.cache con un nombre claro
// ------------------------------------------------------------
async function guardarEnCache(archivoGenerado, nombre) {
  const destino = new File(Paths.cache, `${nombre}.pdf`);

  try {
    if (destino.exists) destino.delete();
    await new File(archivoGenerado.uri).copy(destino, { overwrite: true });
  } catch (errorCopia) {
    if (!archivoGenerado.base64) throw errorCopia;

    // Sin permiso para leer la ruta de expo-print (Expo Go):
    // se escribe el mismo PDF a partir de su contenido.
    destino.create({ overwrite: true });
    await destino.write(archivoGenerado.base64, { encoding: 'base64' });
  }

  if (!destino.exists) {
    throw new Error('No se encontró el PDF generado en el dispositivo.');
  }

  return destino.uri;
}

export async function compartirPDF(
  html,
  nombreArchivo,
  { tituloDialogo = 'Compartir PDF' } = {}
) {
  if (!html || typeof html !== 'string') {
    throw new Error('No se pudo generar el contenido del reporte.');
  }

  const nombre = nombreArchivoSeguro(nombreArchivo);

  if (Platform.OS === 'web') {
    return imprimirEnIframe(html, nombre);
  }

  let archivo;

  try {
    archivo = await Print.printToFileAsync({ html, base64: true });
  } catch (error) {
    log.error('[PDF] Error generando el PDF:', error);
    throw new Error('No se pudo generar el PDF. Inténtalo nuevamente.');
  }

  if (!archivo?.uri) {
    throw new Error('No se pudo generar el archivo PDF en el dispositivo.');
  }

  let uri;

  try {
    uri = await guardarEnCache(archivo, nombre);
  } catch (error) {
    log.error('[PDF] Error guardando el PDF en caché:', error);
    throw new Error('No se pudo guardar el PDF en el dispositivo.');
  }

  if (!(await Sharing.isAvailableAsync())) {
    // Sin menú de compartir (p. ej. simulador): vista de impresión.
    await Print.printAsync({ uri });
    return { success: true, platform: Platform.OS, uri };
  }

  try {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: tituloDialogo,
    });
  } catch (error) {
    log.error('[PDF] Error abriendo el menú de compartir:', error);
    throw new Error('Se generó el PDF, pero no se pudo abrir el menú para compartirlo.');
  }

  return { success: true, platform: Platform.OS, uri };
}
