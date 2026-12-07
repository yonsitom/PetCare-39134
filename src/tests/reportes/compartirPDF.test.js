/**
 * PETCARE - Exportar PDF (Seguimiento e Indicadores).
 *
 * Reproduce el error de Expo Go "Not allowed to read file under
 * given URL": el PDF debe compartirse desde Paths.cache, no desde la
 * ruta que devuelve expo-print.
 */

const mockArchivos = new Map();

jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({
    uri: 'file:///data/user/0/host.exp.exponent/cache/Print/abc.pdf',
    base64: 'JVBERi0xLjQ=',
  })),
  printAsync: jest.fn(async () => {}),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));

jest.mock('expo-file-system', () => {
  class File {
    constructor(...partes) {
      this.uri = partes
        .map((p) => (typeof p === 'string' ? p : p.uri))
        .join('/');
    }
    get exists() {
      return mockArchivos.has(this.uri);
    }
    delete() {
      mockArchivos.delete(this.uri);
    }
    create() {
      mockArchivos.set(this.uri, '');
    }
    async write(contenido) {
      mockArchivos.set(this.uri, contenido);
    }
    async copy(destino) {
      // Expo Go: sin permiso sobre la caché de expo-print.
      if (this.uri.includes('/Print/')) {
        throw new Error('Not allowed to read file under given URL');
      }
      mockArchivos.set(destino.uri, mockArchivos.get(this.uri));
    }
  }
  return {
    File,
    Paths: { cache: { uri: 'file:///data/user/0/host.exp.exponent/cache/ExperienceData/petcare' } },
  };
});

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { compartirPDF, nombreArchivoSeguro } from '../../services/reportes/compartirPDF';
import { generarHTMLIndicadores } from '../../utils/pdf/plantillaIndicadores';

beforeEach(() => {
  mockArchivos.clear();
  jest.clearAllMocks();
});

describe('compartirPDF', () => {
  test('comparte una copia en Paths.cache con nombre claro y tipo PDF', async () => {
    const resultado = await compartirPDF('<html><body>Hola</body></html>', 'Seguimiento_Firulais_2026-11-29', {
      tituloDialogo: 'Compartir informe',
    });

    const uri = Sharing.shareAsync.mock.calls[0][0];

    expect(uri).toBe(
      'file:///data/user/0/host.exp.exponent/cache/ExperienceData/petcare/Seguimiento_Firulais_2026-11-29.pdf'
    );
    expect(uri).not.toContain('/Print/');
    expect(mockArchivos.get(uri)).toBe('JVBERi0xLjQ=');
    expect(Sharing.shareAsync.mock.calls[0][1]).toEqual({
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Compartir informe',
    });
    expect(resultado.uri).toBe(uri);
  });

  test('sin menú de compartir abre la vista de impresión', async () => {
    Sharing.isAvailableAsync.mockResolvedValueOnce(false);

    await compartirPDF('<html></html>', 'Indicadores');

    expect(Sharing.shareAsync).not.toHaveBeenCalled();
    expect(Print.printAsync).toHaveBeenCalledWith({ uri: expect.stringContaining('/Indicadores.pdf') });
  });

  test('si falla al compartir lanza un mensaje claro', async () => {
    Sharing.shareAsync.mockRejectedValueOnce(new Error('x'));

    await expect(compartirPDF('<html></html>', 'a')).rejects.toThrow(
      'no se pudo abrir el menú para compartirlo'
    );
  });

  test('rechaza un HTML vacío', async () => {
    await expect(compartirPDF('', 'a')).rejects.toThrow('No se pudo generar el contenido del reporte.');
  });

  test('nombre de archivo sin tildes ni símbolos', () => {
    expect(nombreArchivoSeguro('Seguimiento Ñandú/Toby 29-11.pdf')).toBe('Seguimiento_Nandu_Toby_29-11');
  });
});

describe('PDF de indicadores', () => {
  test('el HTML incluye los valores de los indicadores', () => {
    const html = generarHTMLIndicadores(
      {
        atenciones: { total: 12, finalizadas: 9, por_estado: { Activa: 3, Finalizada: 9 } },
        actividades: { total: 30, completadas: 20, no_realizadas: 4, pendientes: 6 },
      },
      { fechaInicio: '2026-11-01', fechaFin: '2026-11-29' }
    );

    expect(html).toContain('12');
    expect(html).toContain('30');
    expect(html).toContain('Finalizada');
    expect(html).toContain('01/11/2026');
  });
});
