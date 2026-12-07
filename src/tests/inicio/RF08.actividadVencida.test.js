/**
 * PETCARE - Inicio / Próximas actividades: actividad vencida.
 *
 * - Marcar desde Inicio usa el estado de Citas (no "Programar cita").
 * - Si es la única pendiente de la cita, se cierra la cita.
 * - Si la cita tiene más actividades pendientes, solo cambia esta.
 * - El modal muestra "Actividad vencida" y pide motivo para "no realizada".
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../../dao/citas/citasDAO', () => ({
  consultarActividadesDeCita: jest.fn(),
  obtenerCitaPorId: jest.fn(),
  actualizarEstadoCita: jest.fn(async (id, estado) => ({ cita_id: id, estado })),
}));
jest.mock('../../dao/actividades/actividadesDAO', () => ({
  actualizarEstadoActividad: jest.fn(async () => ({})),
}));
jest.mock('../../dao/atencion/atencionesDAO', () => ({
  consultarDatosConsultaDeAtencion: jest.fn(),
}));
jest.mock('../../dao/atencion/verificarAtencionDAO', () => ({
  verificarAtencionListaParaFinalizar: jest.fn(async () => ({ listaParaFinalizar: false })),
}));

import * as citasDAO from '../../dao/citas/citasDAO';
import { actualizarEstadoActividad } from '../../dao/actividades/actividadesDAO';
import { marcarActividadDeCitaServicio } from '../../services/citas/citasServicio';
import ModalActividadInicio from '../../components/inicio/ModalActividadInicio';

const pendiente = (id) => ({
  actividad_id: id,
  atencion_id: 7,
  estado: 'Pendiente',
  estado_relacion: 'Vigente',
  eliminado: false,
  actividad_disponible: true,
  estado_atencion: 'Activa',
});

beforeEach(() => {
  jest.clearAllMocks();
  citasDAO.obtenerCitaPorId.mockResolvedValue({ cita_id: 50, estado: 'Programada' });
});

describe('marcarActividadDeCitaServicio', () => {
  test('única actividad pendiente: se cierra la cita y la actividad queda Completada', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([pendiente(1)]);

    await marcarActividadDeCitaServicio({ actividadId: 1, citaId: 50, estado: 'Realizada' });

    expect(citasDAO.actualizarEstadoCita).toHaveBeenCalledWith(50, 'Realizada', null);
    expect(actualizarEstadoActividad).toHaveBeenCalledWith(1, 'Completada', null);
  });

  test('con otras pendientes: solo cambia esta actividad y la cita sigue abierta', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([pendiente(1), pendiente(2)]);

    await marcarActividadDeCitaServicio({
      actividadId: 2,
      citaId: 50,
      estado: 'No realizada',
      motivo: 'No asistió',
    });

    expect(citasDAO.actualizarEstadoCita).not.toHaveBeenCalled();
    expect(actualizarEstadoActividad).toHaveBeenCalledTimes(1);
    expect(actualizarEstadoActividad).toHaveBeenCalledWith(2, 'No realizada', 'No asistió');
  });

  test('no realizada sin motivo: error claro y no se cambia nada', async () => {
    await expect(
      marcarActividadDeCitaServicio({ actividadId: 1, citaId: 50, estado: 'No realizada' })
    ).rejects.toThrow('Indica el motivo');

    expect(actualizarEstadoActividad).not.toHaveBeenCalled();
  });

  test('si ya no está pendiente avisa que se actualice la lista', async () => {
    citasDAO.consultarActividadesDeCita.mockResolvedValue([{ ...pendiente(1), estado: 'Completada' }]);

    await expect(
      marcarActividadDeCitaServicio({ actividadId: 1, citaId: 50, estado: 'Realizada' })
    ).rejects.toThrow('ya no está pendiente');
  });
});

describe('ModalActividadInicio', () => {
  test('vencida: título, datos y marcar como realizada', async () => {
    const onMarcar = jest.fn(async () => {});

    await render(
      <ModalActividadInicio
        visible
        vencida
        mascota="Firulais · HC HC-001"
        actividad="Vacunación"
        fechaCita="28/11/2026 · 9:30 a. m."
        onCerrar={jest.fn()}
        onMarcar={onMarcar}
      />
    );

    expect(screen.getByText('Actividad vencida')).toBeTruthy();
    expect(screen.getByText('Firulais · HC HC-001')).toBeTruthy();
    expect(screen.getByText('Vacunación')).toBeTruthy();
    expect(screen.getByText('28/11/2026 · 9:30 a. m.')).toBeTruthy();

    await fireEvent.press(screen.getByText('Marcar como realizada'));
    expect(onMarcar).toHaveBeenCalledWith('Realizada', '');
  });

  test('no realizada pide motivo antes de confirmar', async () => {
    const onMarcar = jest.fn(async () => {});

    await render(
      <ModalActividadInicio visible vencida mascota="Toby" actividad="Control" fechaCita="01/11/2026" onMarcar={onMarcar} />
    );

    await fireEvent.press(screen.getByText('Marcar como no realizada'));
    await fireEvent.press(screen.getByText('Confirmar no realizada'));

    expect(onMarcar).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe el motivo por el que no se realizó.')).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('Ej.: el propietario no asistió'), 'No vino');
    await fireEvent.press(screen.getByText('Confirmar no realizada'));

    expect(onMarcar).toHaveBeenCalledWith('No realizada', 'No vino');
  });

  test('no vencida: título "Actividad programada"', async () => {
    await render(<ModalActividadInicio visible mascota="Toby" actividad="Control" fechaCita="01/12/2099" />);

    expect(screen.getByText('Actividad programada')).toBeTruthy();
    expect(screen.queryByText('Actividad vencida')).toBeNull();
  });

  test('si falla, el error se ve en el modal', async () => {
    const onMarcar = jest.fn(async () => {
      throw new Error('Esta actividad ya no está pendiente.');
    });

    await render(<ModalActividadInicio visible vencida mascota="Toby" actividad="Control" fechaCita="x" onMarcar={onMarcar} />);
    await fireEvent.press(screen.getByText('Marcar como realizada'));

    expect(await screen.findByText('Esta actividad ya no está pendiente.')).toBeTruthy();
  });
});
