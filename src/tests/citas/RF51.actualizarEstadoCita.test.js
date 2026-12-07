/**
 * ============================================================
 * PETCARE - RF51: ACTUALIZAR ESTADO DE UNA CITA
 * ============================================================
 *
 * Archivo: RF51.actualizarEstadoCita.test.js
 * Arquitectura: Servicio -> DAO -> Supabase.
 * Metodología: TDD.
 *
 * Regla:
 * Programada -> Realizada    => actividades pendientes "Completada".
 * Programada -> No realizada => actividades pendientes "No realizada"
 *                               (con motivo obligatorio).
 *
 * CP01: Realizada actualiza las actividades pendientes vigentes.
 * CP02: No realizada exige motivo.
 * CP03: No realizada pasa el motivo a las actividades.
 * CP04: No se modifica una cita que ya no está programada.
 * CP05: No se tocan actividades si la base no acepta el estado.
 * CP06: Atención finalizada bloquea el cambio.
 * CP07: Si falla una actividad, la cita vuelve a su estado anterior.
 * CP08: Informa las atenciones listas para finalizar.
 * ============================================================
 */

import { actualizarEstadoCitaServicio } from '../../services/citas/citasServicio';

import * as citasDAO from '../../dao/citas/citasDAO';
import * as actividadesDAO from '../../dao/actividades/actividadesDAO';
import * as verificarAtencionDAO from '../../dao/atencion/verificarAtencionDAO';

jest.mock('../../dao/citas/citasDAO', () => ({
  obtenerCitaPorId: jest.fn(),
  consultarActividadesDeCita: jest.fn(),
  actualizarEstadoCita: jest.fn(),
}));

jest.mock('../../dao/actividades/actividadesDAO', () => ({
  actualizarEstadoActividad: jest.fn(),
}));

jest.mock('../../dao/atencion/verificarAtencionDAO', () => ({
  verificarAtencionListaParaFinalizar: jest.fn(),
}));

// ============================================================
// DATOS DE PRUEBA
// ============================================================

const citaProgramada = () => ({
  cita_id: 7,
  numero_historia: 'HC-001',
  fecha_programada: '2026-12-01',
  hora_cita: '10:00:00',
  estado: 'Programada',
});

const actividad = (id, extra = {}) => ({
  actividad_id: id,
  atencion_id: 15,
  estado: 'Pendiente',
  estado_relacion: 'Vigente',
  eliminado: false,
  estado_atencion: 'Activa',
  actividad_disponible: true,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});

  citasDAO.obtenerCitaPorId.mockResolvedValue(citaProgramada());
  citasDAO.actualizarEstadoCita.mockImplementation(async (id, estado) => ({
    ...citaProgramada(),
    estado,
  }));
  actividadesDAO.actualizarEstadoActividad.mockResolvedValue({});
  verificarAtencionDAO.verificarAtencionListaParaFinalizar.mockResolvedValue({
    listaParaFinalizar: false,
  });
});

afterEach(() => {
  console.error.mockRestore();
  console.warn.mockRestore();
});

describe('RF51 - Actualizar estado de una cita', () => {
  test('CP01 - Realizada completa solo las actividades pendientes y vigentes', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([
      actividad(1),
      actividad(2),
      actividad(3, { estado: 'Completada' }),          // ya terminada
      actividad(4, { estado_relacion: 'Anulada' }),    // relación no vigente
      actividad(5, { eliminado: true }),               // eliminada
    ]);

    const resultado = await actualizarEstadoCitaServicio(7, 'Realizada');

    expect(citasDAO.actualizarEstadoCita).toHaveBeenCalledWith(7, 'Realizada', null);
    expect(actividadesDAO.actualizarEstadoActividad).toHaveBeenCalledTimes(2);
    expect(actividadesDAO.actualizarEstadoActividad).toHaveBeenCalledWith(1, 'Completada', null);
    expect(actividadesDAO.actualizarEstadoActividad).toHaveBeenCalledWith(2, 'Completada', null);
    expect(resultado.ok).toBe(true);
    expect(resultado.data.actividadesActualizadas).toEqual([1, 2]);
  });

  test('CP02 - No realizada sin motivo se rechaza sin tocar nada', async () => {
    await expect(
      actualizarEstadoCitaServicio(7, 'No realizada', '   ')
    ).rejects.toThrow('Indica el motivo por el que la cita no se realizó.');

    expect(citasDAO.actualizarEstadoCita).not.toHaveBeenCalled();
    expect(actividadesDAO.actualizarEstadoActividad).not.toHaveBeenCalled();
  });

  test('CP03 - No realizada pasa el motivo a cada actividad', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([actividad(1)]);

    await actualizarEstadoCitaServicio(7, 'No realizada', ' El propietario no asistió ');

    expect(citasDAO.actualizarEstadoCita).toHaveBeenCalledWith(7, 'No realizada', 'El propietario no asistió');
    expect(actividadesDAO.actualizarEstadoActividad).toHaveBeenCalledWith(
      1,
      'No realizada',
      'El propietario no asistió'
    );
  });

  test('CP04 - Una cita ya realizada no se puede volver a cambiar', async () => {
    citasDAO.obtenerCitaPorId.mockResolvedValue({
      ...citaProgramada(),
      estado: 'Realizada',
    });

    await expect(
      actualizarEstadoCitaServicio(7, 'No realizada', 'x')
    ).rejects.toThrow('La cita ya está en estado "Realizada"');

    expect(citasDAO.actualizarEstadoCita).not.toHaveBeenCalled();
  });

  test('CP05 - Si la base no acepta el estado, no se tocan las actividades', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([actividad(1)]);
    citasDAO.actualizarEstadoCita.mockRejectedValue({
      code: '23514',
      message: 'new row for relation "citas" violates check constraint',
    });

    await expect(
      actualizarEstadoCitaServicio(7, 'Realizada')
    ).rejects.toThrow('supabase_estados_citas.sql');

    expect(actividadesDAO.actualizarEstadoActividad).not.toHaveBeenCalled();
  });

  test('CP06 - Una atención finalizada bloquea el cambio', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([
      actividad(1, { estado_atencion: 'Finalizada' }),
    ]);

    await expect(
      actualizarEstadoCitaServicio(7, 'Realizada')
    ).rejects.toThrow('ya está finalizada');

    expect(citasDAO.actualizarEstadoCita).not.toHaveBeenCalled();
  });

  test('CP07 - Si falla una actividad, la cita vuelve a Programada', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([actividad(1), actividad(2)]);
    actividadesDAO.actualizarEstadoActividad
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('Sin conexión'));

    await expect(
      actualizarEstadoCitaServicio(7, 'Realizada')
    ).rejects.toThrow('La cita volvió a "Programada"');

    expect(citasDAO.actualizarEstadoCita).toHaveBeenNthCalledWith(1, 7, 'Realizada', null);
    expect(citasDAO.actualizarEstadoCita).toHaveBeenNthCalledWith(2, 7, 'Programada');
  });

  test('CP08 - Informa las atenciones que quedaron listas para finalizar', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([actividad(1)]);
    verificarAtencionDAO.verificarAtencionListaParaFinalizar.mockResolvedValue({
      listaParaFinalizar: true,
    });

    const resultado = await actualizarEstadoCitaServicio(7, 'Realizada');

    expect(resultado.data.atencionesListasParaFinalizar).toEqual([15]);
    expect(resultado.mensaje).toContain('puedes finalizarla desde el módulo Atenciones');
  });

  test('CP08 - Una cita sin actividades vigentes no se puede cerrar (bug "realizada sin actividades")', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([]);

    await expect(actualizarEstadoCitaServicio(7, 'No realizada', 'No vino')).rejects.toThrow(
      'no tiene actividades pendientes vinculadas'
    );
    expect(citasDAO.actualizarEstadoCita).not.toHaveBeenCalled();
  });
});
