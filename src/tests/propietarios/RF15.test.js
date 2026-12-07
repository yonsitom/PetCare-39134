/**
 * RF15 - Editar propietario (pantalla actual: modales propios y
 * contacto de referencia). Vista -> Controlador (mockeado).
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ propietarioId: '5' }),
}));
jest.mock('../../components/layout/EncabezadoPetCare', () => () => null);
jest.mock('../../components/layout/MenuLateralDerecho', () => () => null);
jest.mock('../../services/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  },
}));

const mockObtener = jest.fn();
const mockContacto = jest.fn();
const mockActualizar = jest.fn();

jest.mock('../../controllers/propietarios/propietarioControlador', () => {
  const real = jest.requireActual('../../services/propietario/contactoReferenciaServicio');
  return {
    obtenerPropietario: (...a) => mockObtener(...a),
    obtenerContactoPropietario: (...a) => mockContacto(...a),
    actualizarPropietarioConContacto: (...a) => mockActualizar(...a),
    validarContactoReferencia: real.validarContactoReferencia,
    PARENTESCOS: real.PARENTESCOS,
    CONTACTO_VACIO: real.CONTACTO_VACIO,
  };
});

import EditarPropietario from '../../app/propietarios/editarPropietario';

const propietario = {
  propietario_id: 5,
  nombre: 'Juan',
  apellido: 'Pérez',
  documento_identidad: '45678912',
  telefono: '+51987654321',
  correo: '',
  direccion: '',
  observaciones: '',
};

const contacto = {
  id: 30,
  propietario_id: 5,
  nombres_apellidos: 'María Pérez',
  parentesco: 'Familiar',
  celular: '912345678',
  correo: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockObtener.mockResolvedValue({ exito: true, datos: propietario });
  mockActualizar.mockResolvedValue({
    exito: true,
    datos: { propietario, contacto: null, accionContacto: null },
    mensaje: 'Los datos del propietario fueron actualizados correctamente.',
  });
});

async function guardar() {
  await fireEvent.press(screen.getByText('Guardar cambios'));
  await fireEvent.press(await screen.findByText('Guardar'));
}

test('CP01: sin contacto, el checkbox aparece desmarcado y guarda solo el propietario', async () => {
  mockContacto.mockResolvedValue({ exito: true, datos: { contacto: null, disponible: true } });
  await render(<EditarPropietario />);

  expect(await screen.findByDisplayValue('Juan')).toBeTruthy();
  expect(screen.getByLabelText('¿Desea agregar un contacto de referencia?').props.accessibilityState.checked).toBe(false);

  await fireEvent.changeText(screen.getByDisplayValue('987654321'), '912000111');
  await guardar();

  await waitFor(() =>
    expect(mockActualizar).toHaveBeenCalledWith(
      '5',
      expect.objectContaining({ telefono: '912000111' }),
      { agregarContacto: false, contacto: null, contactoId: null }
    )
  );
  expect(await screen.findByText('Los datos del propietario fueron actualizados correctamente.')).toBeTruthy();
});

test('CP02: con contacto, aparece marcado y con sus datos; se puede modificar', async () => {
  mockContacto.mockResolvedValue({ exito: true, datos: { contacto, disponible: true } });
  await render(<EditarPropietario />);

  expect(await screen.findByDisplayValue('María Pérez')).toBeTruthy();
  expect(screen.getByDisplayValue('912345678')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Celular del contacto'), '999888777');
  await guardar();

  await waitFor(() =>
    expect(mockActualizar).toHaveBeenCalledWith(
      '5',
      expect.any(Object),
      expect.objectContaining({
        agregarContacto: true,
        contactoId: 30,
        contacto: expect.objectContaining({ celular: '999888777', parentesco: 'Familiar' }),
      })
    )
  );
});

test('CP03: desmarcar y guardar elimina el contacto', async () => {
  mockContacto.mockResolvedValue({ exito: true, datos: { contacto, disponible: true } });
  await render(<EditarPropietario />);

  await screen.findByDisplayValue('María Pérez');
  await fireEvent.press(screen.getByLabelText('Contacto de referencia (desmarca y guarda para quitarlo)'));

  expect(screen.queryByDisplayValue('María Pérez')).toBeNull();
  expect(screen.getByText('Al guardar se eliminará el contacto de referencia.')).toBeTruthy();

  await guardar();

  await waitFor(() =>
    expect(mockActualizar).toHaveBeenCalledWith('5', expect.any(Object), {
      agregarContacto: false,
      contacto: null,
      contactoId: 30,
    })
  );
});

test('CP04: contacto inválido no se envía (mismas validaciones del registro)', async () => {
  mockContacto.mockResolvedValue({ exito: true, datos: { contacto: null, disponible: true } });
  await render(<EditarPropietario />);

  await screen.findByDisplayValue('Juan');
  await fireEvent.press(screen.getByLabelText('¿Desea agregar un contacto de referencia?'));
  await fireEvent.changeText(screen.getByLabelText('Celular del contacto'), '12345');
  await fireEvent.press(screen.getByText('Guardar cambios'));

  expect(await screen.findByText('Verifique los campos señalados antes de continuar.')).toBeTruthy();
  expect(mockActualizar).not.toHaveBeenCalled();
});

test('CP05: informa si el DNI está duplicado', async () => {
  mockContacto.mockResolvedValue({ exito: true, datos: { contacto: null, disponible: true } });
  mockActualizar.mockResolvedValueOnce({
    exito: false,
    mensaje: 'El DNI ya se encuentra registrado.',
    codigo: 'DUPLICADO_DNI',
  });

  await render(<EditarPropietario />);
  await screen.findByDisplayValue('Juan');
  await guardar();

  expect(await screen.findByText('El propietario ya se encuentra registrado con ese DNI.')).toBeTruthy();
});
