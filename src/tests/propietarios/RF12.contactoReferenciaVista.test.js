/**
 * PETCARE - Vista de registro: checkbox "contacto de referencia".
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRegistrar = jest.fn(async () => ({ exito: true, datos: { propietario: { propietario_id: 1 } } }));

jest.mock('../../controllers/propietarios/propietarioControlador', () => {
  const real = jest.requireActual('../../services/propietario/contactoReferenciaServicio');
  return {
    CONTACTO_VACIO: real.CONTACTO_VACIO,
    PARENTESCOS: real.PARENTESCOS,
    validarContactoReferencia: real.validarContactoReferencia,
    validarDisponibilidad: async () => ({ exito: true }),
    registrarPropietarioConContacto: (...a) => mockRegistrar(...a),
  };
});

import RegistrarPropietario from '../../components/propietarios/RegistrarPropietario';

describe('Vista: checkbox del contacto', () => {

  const llenarPropietario = async () => {
    await fireEvent.changeText(screen.getByLabelText('Nombres'), 'Ana');
    await fireEvent.changeText(screen.getByLabelText('Apellidos'), 'Ríos');
    await fireEvent.changeText(screen.getByLabelText('DNI'), '12345678');
    await fireEvent.changeText(screen.getByLabelText('Celular'), '987654321');
    await fireEvent.changeText(screen.getByLabelText('Correo electrónico'), 'ana@correo.com');
  };

  test('desmarcado al inicio; al marcar aparecen los campos; al desmarcar se limpian y no se envían', async () => {
        const onRegistrado = jest.fn();

    await render(<RegistrarPropietario onRegistrado={onRegistrado} />);

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox.props.accessibilityState.checked).toBe(false);
    expect(screen.queryByLabelText('Celular del contacto')).toBeNull();

    await fireEvent.press(checkbox);
    await fireEvent.changeText(screen.getByLabelText('Nombres y apellidos del contacto'), 'Luis Ríos');

    await fireEvent.press(screen.getByRole('checkbox'));
    expect(screen.queryByLabelText('Nombres y apellidos del contacto')).toBeNull();

    // Al volver a marcarlo, los campos están vacíos.
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(screen.getByLabelText('Nombres y apellidos del contacto').props.value).toBe('');
    await fireEvent.press(screen.getByRole('checkbox'));

    await llenarPropietario();
    await fireEvent.press(screen.getByText('Revisar datos'));
    await fireEvent.press(await screen.findByText('Confirmar y guardar'));

    expect(mockRegistrar).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Ana' }), {
      agregarContacto: false,
      contacto: null,
    });
    expect(onRegistrado).toHaveBeenCalled();
  });

  test('marcado: valida el contacto y lo envía con el propietario', async () => {
    mockRegistrar.mockClear();
    
    await render(<RegistrarPropietario onRegistrado={jest.fn()} />);
    await llenarPropietario();
    await fireEvent.press(screen.getByRole('checkbox'));

    await fireEvent.press(screen.getByText('Revisar datos'));
    expect(screen.getByText('Ingresa los nombres y apellidos del contacto.')).toBeTruthy();
    expect(screen.getByText('Selecciona el parentesco o relación.')).toBeTruthy();
    expect(mockRegistrar).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Nombres y apellidos del contacto'), 'Luis Ríos');
    await fireEvent.press(screen.getByText('Amigo'));
    await fireEvent.changeText(screen.getByLabelText('Celular del contacto'), '912345678');
    await fireEvent.press(screen.getByText('Revisar datos'));
    await fireEvent.press(await screen.findByText('Confirmar y guardar'));

    expect(mockRegistrar).toHaveBeenCalledWith(expect.anything(), {
      agregarContacto: true,
      contacto: { nombres_apellidos: 'Luis Ríos', parentesco: 'Amigo', celular: '912345678', correo: '' },
    });
  });

  test('si falla el contacto, se avisa en un modal y no se sale del formulario', async () => {
    mockRegistrar.mockResolvedValueOnce({
      exito: false,
      codigo: 'ERROR_REGISTRO',
      mensaje: 'No se pudo guardar el contacto de referencia, por eso el propietario tampoco se registró. Inténtalo nuevamente.',
    });
        const onRegistrado = jest.fn();

    await render(<RegistrarPropietario onRegistrado={onRegistrado} />);
    await llenarPropietario();
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.changeText(screen.getByLabelText('Nombres y apellidos del contacto'), 'Luis Ríos');
    await fireEvent.press(screen.getByText('Vecino'));
    await fireEvent.changeText(screen.getByLabelText('Celular del contacto'), '912345678');
    await fireEvent.press(screen.getByText('Revisar datos'));
    await fireEvent.press(await screen.findByText('Confirmar y guardar'));

    expect(await screen.findByText('No se guardó el registro')).toBeTruthy();
    expect(onRegistrado).not.toHaveBeenCalled();
  });
});
