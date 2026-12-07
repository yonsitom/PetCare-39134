import { createLogger } from '../logger';

describe('logger estructurado', () => {
  afterEach(() => jest.restoreAllMocks());

  test('emite JSON con timestamp, nivel, módulo y mensaje', () => {
    const salida = jest.spyOn(console, 'info').mockImplementation(() => {});
    const log = createLogger('src/services/citas/citasServicio.js');

    log.info('Cita programada', { citaId: 42, estado: 'Pendiente' });

    const evento = JSON.parse(salida.mock.calls[0][0]);
    expect(evento.level).toBe('INFO');
    expect(evento.module).toBe('src/services/citas/citasServicio.js');
    expect(evento.message).toBe('Cita programada');
    expect(evento.context).toEqual({ citaId: 42, estado: 'Pendiente' });
    expect(Number.isNaN(Date.parse(evento.timestamp))).toBe(false);
  });

  test('oculta valores sensibles en propiedades y cadenas', () => {
    const salida = jest.spyOn(console, 'error').mockImplementation(() => {});
    const log = createLogger('src/services/autentificacion');

    log.error('Fallo de autenticación', {
      dni: '12345678',
      access_token: 'abc.def.ghi',
      detalle: 'Bearer abc.def.ghi',
      evento: 'Notificación enviada a cliente@petcare.pe',
    });

    const evento = JSON.parse(salida.mock.calls[0][0]);
    expect(evento.context.dni).toBe('[REDACTED]');
    expect(evento.context.access_token).toBe('[REDACTED]');
    expect(evento.context.detalle).toBe('Bearer [REDACTED]');
    expect(evento.context.evento).toBe('Notificación enviada a [REDACTED_EMAIL]');
  });
});
