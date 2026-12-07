/**
 * PETCARE - Inicio: tarjeta "Vencido", modal en lugar de
 * "Programar cita" y la lista se actualiza sin recargar.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRouter = { push: jest.fn(), replace: jest.fn() };

jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useFocusEffect: (efecto) => require('react').useEffect(efecto, [efecto]),
}));
jest.mock('../../components/layout/EncabezadoPetCare', () => () => null);
jest.mock('../../components/layout/MenuLateralDerecho', () => () => null);
jest.mock('../../services/supabase', () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) } },
}));
jest.mock('../../dao/autentificacion/perfilDAO', () => ({
  consultarPerfilPorId: async () => ({ nombre_completo: 'Kevin', rol: 'Administrador', estado_cuenta: 'Activo' }),
}));
jest.mock('../../services/notificaciones/notificacionesServicio', () => ({
  sincronizarRecordatorios: async () => {},
}));
jest.mock('../../controllers/autenticacion/rolUsuarioControlador', () => ({
  crearControladorRolUsuario: () => ({
    identificarRol: async () => ({
      autorizado: true,
      rol: 'Administrador',
      funciones: { atenciones: true, actividades: true, seguimiento: true, administracion: true, indicadores: true },
    }),
  }),
}));

const mockMarcar = jest.fn(async () => ({}));
const mockRegistrarEvolucion = jest.fn(async () => ({
  evoluciones: [{ id: 1, mascota_id: 'HC-001' }],
  cita_cerrada: true,
}));

jest.mock('../../controllers/evoluciones/evolucionesControlador', () => {
  const real = jest.requireActual('../../services/evoluciones/evolucionesServicio');
  return {
    ESTADOS_EVOLUCION: real.ESTADOS_EVOLUCION,
    validarEvolucion: real.validarEvolucion,
    registrarEvolucionControlador: (...a) => mockRegistrarEvolucion(...a),
  };
});
jest.mock('../../controllers/citas/citasControlador', () => ({
  marcarActividadDeCitaControlador: (...a) => mockMarcar(...a),
}));

const mascota = { nombre: 'Firulais', especie: 'Perro', propietario: { nombre: 'Ana' } };
const mockProximas = [
  {
    actividad_id: 1,
    atencion_id: 7,
    tipo: 'Vacunación',
    atencion: { numero_historia: 'HC-001', estado: 'Activa', mascota },
    cita: { cita_id: 50, fecha_programada: '2020-01-10', hora_cita: '09:00:00' },
  },
  {
    actividad_id: 2,
    atencion_id: 7,
    tipo: 'Control',
    atencion: { numero_historia: 'HC-001', estado: 'Activa', mascota },
    cita: { cita_id: 51, fecha_programada: '2099-01-10', hora_cita: '10:00:00' },
  },
];

jest.mock('../../controllers/inicio/inicioControlador', () => ({
  crearControladorInicio: () => ({
    cargarResumen: async () => ({}),
    cargarIndicadores: async () => ({ activas: 1 }),
    cargarProximasActividades: async () => mockProximas,
  }),
}));

import InicioScreen from '../../app/inicio';

beforeEach(() => jest.clearAllMocks());

test('vencida: badge "Vencido"; al marcar realizada se pide la evolución y luego desaparece', async () => {
  await render(<InicioScreen />);

  expect(await screen.findByText('Vencido')).toBeTruthy();
  expect(screen.getByText('La fecha de la cita ya pasó')).toBeTruthy();
  expect(screen.getByText('Programada')).toBeTruthy(); // la otra, futura

  await fireEvent.press(screen.getByLabelText('Actividad vencida: marcar si se realizó'));

  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(screen.getByText('Actividad vencida')).toBeTruthy();

  await fireEvent.press(screen.getByText('Marcar como realizada'));

  // Antes de quedar realizada se pide la evolución (sin tocar la cita aún).
  expect(mockMarcar).not.toHaveBeenCalled();
  expect(screen.getByText('Registrar evolución')).toBeTruthy();

  // Cancelar: la actividad sigue pendiente.
  await fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.getByText('Vencido')).toBeTruthy();
  expect(mockRegistrarEvolucion).not.toHaveBeenCalled();

  // Otra vez, ahora guardando la evolución.
  await fireEvent.press(screen.getByLabelText('Actividad vencida: marcar si se realizó'));
  await fireEvent.press(screen.getByText('Marcar como realizada'));
  await fireEvent.press(screen.getByText('Guardar evolución'));
  expect(screen.getByText('Selecciona el estado de la mascota.')).toBeTruthy();

  await fireEvent.press(screen.getByText('Favorable'));
  await fireEvent.changeText(screen.getByLabelText('Observaciones'), 'Responde bien');
  await fireEvent.press(screen.getByText('Guardar evolución'));

  expect(mockRegistrarEvolucion).toHaveBeenCalledWith({
    actividadIds: [1],
    citaId: 50,
    estado: 'favorable',
    observaciones: 'Responde bien',
    recomendaciones: '',
  });
  expect(await screen.findByText('¡Evolución registrada!')).toBeTruthy();
  expect(screen.queryByText('Vencido')).toBeNull();
  expect(screen.queryByText('Vacunación')).toBeNull();
  expect(screen.getByText('Control')).toBeTruthy();

  await fireEvent.press(screen.getByText('Volver al historial'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/seguimiento/mascota',
    params: { numeroHistoria: 'HC-001' },
  });
});
