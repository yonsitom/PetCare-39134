
import { registrarActividadServicio } from '../../services/atencion/actividadesServicio';
import { actualizarEstadoActividad, registrarActividad } from '../../dao/actividades/actividadesDAO';

jest.mock('../../dao/actividades/actividadesDAO', () => ({
  consultarActividadesPorEstado: jest.fn(),
  actualizarEstadoActividad: jest.fn(),
  registrarActividad: jest.fn(),
}));

describe('RF29 - Registrar actividad', () => {
  const datosValidos = {
    atencion_id: 123,
    tipo_id: 1,
    observaciones: 'Control general de Firulais',
    modo_programacion: 'FUTURA',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('CP01: registra correctamente una actividad con todos los campos válidos', async () => {
    const actividadRegistrada = {
      actividad_id: 50,
      ...datosValidos,
      estado: 'Pendiente',
      eliminado: false,
    };

    registrarActividad.mockResolvedValue(actividadRegistrada);

    const resultado = await registrarActividadServicio(datosValidos);

    expect(registrarActividad).toHaveBeenCalledWith(
      expect.objectContaining(datosValidos)
    );
    expect(resultado).toEqual(actividadRegistrada);
  });

  test('CP02: rechaza el registro cuando faltan campos obligatorios', async () => {
    const datosIncompletos = {
      ...datosValidos,
      tipo_id: null,
    };

    await expect(
      registrarActividadServicio(datosIncompletos)
    ).rejects.toThrow();

    expect(registrarActividad).not.toHaveBeenCalled();
  });

  // La actividad ya no lleva fecha (se coordina en Citas): solo se
  // valida la opción "Hoy" / "Para otra fecha".
  test('CP03: rechaza una opción de programación inválida', async () => {
    const datosConModoInvalido = {
      ...datosValidos,
      modo_programacion: 'AYER',
    };

    await expect(
      registrarActividadServicio(datosConModoInvalido)
    ).rejects.toThrow('El modo de programación no es válido.');

    expect(registrarActividad).not.toHaveBeenCalled();
  });

  test('CP04: informa del error cuando el registro falla', async () => {
    registrarActividad.mockRejectedValue(
      new Error('Error simulado de Supabase')
    );

    await expect(
      registrarActividadServicio(datosValidos)
    ).rejects.toThrow();

    expect(registrarActividad).toHaveBeenCalledTimes(1);
  });

  test('CP05: "Hoy" queda Pendiente y pide la evolución (no se marca realizada sola)', async () => {
    registrarActividad.mockResolvedValue({ actividad_id: 51, estado: 'Pendiente' });

    const resultado = await registrarActividadServicio({
      ...datosValidos,
      modo_programacion: 'HOY',
    });

    expect(actualizarEstadoActividad).not.toHaveBeenCalled();
    expect(resultado).toMatchObject({
      estado: 'Pendiente',
      requiere_evolucion: true,
      actividad_id_registrada: 51,
    });
  });
});
