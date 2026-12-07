/**
 * PETCARE - Evoluciones: se registran SOLO al marcar una actividad
 * como realizada. Si se cancela, la actividad sigue pendiente.
 */
import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockRouter = { push: jest.fn() };

jest.mock('../../services/supabase', () => ({
  supabase: { rpc: (...a) => mockRpc(...a), from: () => ({}) },
}));
jest.mock('../../dao/atencion/verificarAtencionDAO', () => ({
  verificarAtencionListaParaFinalizar: async () => ({ listaParaFinalizar: true }),
}));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));

import {
  contarPorEstado,
  registrarEvolucionServicio,
  validarEvolucion,
} from '../../services/evoluciones/evolucionesServicio';
import { useFlujoEvolucion } from '../../components/evoluciones/FlujoEvolucion';

beforeEach(() => jest.clearAllMocks());

describe('servicio', () => {
  test('estado y observaciones son obligatorios; recomendaciones opcionales', () => {
    expect(validarEvolucion({ estado: 'estable', observaciones: 'ok' }).valido).toBe(true);
    expect(Object.keys(validarEvolucion({ estado: 'bien', observaciones: ' ' }).errores)).toEqual([
      'estado',
      'observaciones',
    ]);
  });

  test('llama a la función transaccional con las actividades sin repetir', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { evoluciones: [{ id: 1, atencion_id: 7, mascota_id: 'HC-1' }], cita_cerrada: true },
      error: null,
    });

    const r = await registrarEvolucionServicio({
      actividadIds: [3, '3', 4],
      citaId: 9,
      estado: 'Favorable',
      observaciones: '  Mejoró  ',
      recomendaciones: '',
    });

    expect(mockRpc).toHaveBeenCalledWith('registrar_evolucion_actividades', {
      p_actividad_ids: [3, 4],
      p_cita_id: 9,
      p_estado: 'favorable',
      p_observaciones: 'Mejoró',
      p_recomendaciones: null,
    });
    expect(r.cita_cerrada).toBe(true);
    expect(r.atencionesListasParaFinalizar).toEqual([7]);
  });

  test('sin datos válidos no se llama a la base', async () => {
    await expect(
      registrarEvolucionServicio({ actividadIds: [3], estado: '', observaciones: '' })
    ).rejects.toMatchObject({ code: 'EVOLUCION_INVALIDA' });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('si falta el SQL se avisa claramente', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });

    await expect(
      registrarEvolucionServicio({ actividadIds: [3], estado: 'estable', observaciones: 'x' })
    ).rejects.toMatchObject({ code: 'EVOLUCIONES_NO_CONFIGURADO' });
  });

  test('cuenta por estado', () => {
    expect(contarPorEstado([{ estado: 'favorable' }, { estado: 'Estable' }, { estado: 'favorable' }])).toEqual({
      total: 3,
      favorable: 2,
      estable: 1,
      desfavorable: 0,
    });
  });
});

describe('formulario (pantallas 4 y 5)', () => {
  function Prueba({ onCancelada, onRegistrada }) {
    const { abrir, elemento } = useFlujoEvolucion({ onCancelada, onRegistrada });

    return (
      <>
        <Text
          onPress={() =>
            abrir({ actividadIds: [3], citaId: 9, mascota: { nombre: 'Toby', numero_historia: 'HC-1' } })
          }
        >
          abrir
        </Text>
        {elemento}
      </>
    );
  }

  test('Cancelar: no se guarda nada (la actividad sigue pendiente)', async () => {
    const onCancelada = jest.fn();
    await render(<Prueba onCancelada={onCancelada} />);

    await fireEvent.press(screen.getByText('abrir'));
    expect(screen.getByText('Estable')).toBeTruthy();
    expect(screen.getByPlaceholderText('Indicaciones para el próximo control...')).toBeTruthy();

    await fireEvent.press(screen.getByText('Cancelar'));
    expect(onCancelada).toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  test('Guardar: confirma y "Volver al historial" abre el historial de la mascota', async () => {
    mockRpc.mockResolvedValueOnce({ data: { evoluciones: [{ id: 1, mascota_id: 'HC-1' }] }, error: null });
    const onRegistrada = jest.fn();
    await render(<Prueba onRegistrada={onRegistrada} />);

    await fireEvent.press(screen.getByText('abrir'));
    await fireEvent.press(screen.getByText('Desfavorable'));
    await fireEvent.changeText(screen.getByLabelText('Observaciones'), 'Vomitó tras la dosis');
    await fireEvent.press(screen.getByText('Guardar evolución'));

    expect(await screen.findByText('¡Evolución registrada!')).toBeTruthy();
    expect(onRegistrada).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Volver al historial'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/seguimiento/mascota',
      params: { numeroHistoria: 'HC-1' },
    });
  });

  test('si la base rechaza (p. ej. ya no está pendiente), el error se ve y no se confirma', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'La actividad #3 ya no está pendiente.' } });
    await render(<Prueba />);

    await fireEvent.press(screen.getByText('abrir'));
    await fireEvent.press(screen.getByText('Estable'));
    await fireEvent.changeText(screen.getByLabelText('Observaciones'), 'ok');
    await fireEvent.press(screen.getByText('Guardar evolución'));

    expect(await screen.findByText('La actividad #3 ya no está pendiente.')).toBeTruthy();
    expect(screen.queryByText('¡Evolución registrada!')).toBeNull();
  });
});
