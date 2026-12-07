/**
 * PETCARE - Seguimiento de Mascotas (rediseño):
 * buscar mascota -> historial -> detalle con pestañas
 * (Actividades / Recetas / Evolución) -> historial de evoluciones.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockParams = {};

jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (efecto) => require('react').useEffect(efecto, [efecto]),
}));
jest.mock('../../components/layout/EncabezadoPetCare', () => () => null);

const mockExportar = jest.fn();
jest.mock('../../controllers/seguimiento/seguimientoControlador', () => ({
  exportarInformeSeguimientoControlador: (...a) => mockExportar(...a),
}));

const mockEvoluciones = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1,
  atencion_id: 11,
  estado: ['favorable', 'estable', 'desfavorable'][i % 3],
  observaciones: `Observación ${i + 1}`,
  fecha: `2026-11-${String(20 + i).padStart(2, '0')}T10:00:00`,
  actividad: { tipo: 'Vacunación' },
}));

jest.mock('../../controllers/seguimiento/seguimientoDetalleControlador', () => ({
  listarMascotasSeguimientoControlador: async () => [
    { numero_historia: 'HC-001', nombre: 'Firulais', especie: 'Perro', total_atenciones: 2, atenciones_activas: 1 },
    { numero_historia: 'HC-002', nombre: 'Michi', especie: 'Gato', total_atenciones: 0 },
  ],
  consultarHistorialMascotaSeguimientoControlador: async () => ({
    mascota: { numero_historia: 'HC-001', nombre: 'Firulais', especie: 'Perro', raza: 'Mestizo' },
    propietario: { nombre: 'Ana', apellido: 'Ríos' },
    atenciones: [
      { atencion_id: 11, numero_historia: 'HC-001', fecha_inicio: '2026-11-20T09:00:00', estado: 'Activa', motivo_consulta: 'Tos' },
      { atencion_id: 7, numero_historia: 'HC-001', fecha_inicio: '2026-10-02T09:00:00', estado: 'Finalizada', motivo_consulta: 'Vacunas' },
    ],
    evoluciones: mockEvoluciones.slice(0, 3),
  }),
  consultarSeguimientoAtencionControlador: async () => ({
    atencion_id: 11,
    numero_historia: 'HC-001',
    estado: 'Activa',
    mascota: { nombre: 'Firulais', especie: 'Perro' },
    propietario: { nombre: 'Ana', apellido: 'Ríos' },
    consulta: { motivo_consulta: 'Tos', peso: 12 },
    actividades: [{ actividad_id: 31, tipo: 'Vacunación', estado: 'Completada', citas: [] }],
    recetas: [
      {
        receta_id: 50,
        diagnostico: 'Bronquitis',
        detalle_receta: [{ medicamento: { nombre_medicamento: 'Amoxicilina' }, dosis: '250 mg' }],
        dieta: { tipo_dieta: 'Dieta blanda', detalle_dieta: { indicaciones: 'Pollo y arroz' } },
      },
    ],
    evoluciones: mockEvoluciones.slice(0, 2),
    evolucionesDisponibles: true,
  }),
  consultarEvolucionesMascotaControlador: async () => ({
    mascota: { numero_historia: 'HC-001', nombre: 'Firulais', raza: 'Mestizo' },
    evoluciones: mockEvoluciones,
    evolucionesDisponibles: true,
  }),
}));

import BuscarMascota from '../../app/seguimientos/seguimiento';
import HistorialMascota from '../../app/seguimiento/mascota';
import DetalleAtencion from '../../app/seguimiento/detalle';
import Evoluciones from '../../app/seguimiento/evoluciones';

beforeEach(() => jest.clearAllMocks());

test('1. Seguimiento de Mascotas: solo buscador y lista (foto, nombre, HC, especie)', async () => {
  await render(<BuscarMascota />);

  expect(await screen.findByText('Firulais')).toBeTruthy();
  expect(screen.getByText(/HC-001/)).toBeTruthy();
  expect(screen.getByText('Perro')).toBeTruthy();
  // Nada más: sin título grande, sin contadores de atenciones.
  expect(screen.queryByText('Seguimiento de Mascotas')).toBeNull();

  await fireEvent.changeText(screen.getByLabelText(/Buscar mascota por nombre/), 'mich');
  expect(screen.queryByText('Firulais')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText(/Buscar mascota por nombre/), '');

  await fireEvent.press(screen.getByLabelText('Ver historial de Firulais'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/seguimiento/mascota',
    params: { numeroHistoria: 'HC-001' },
  });
});

test('2. Historial: tarjeta de la mascota, contador discreto y atenciones con "Ver detalle"', async () => {
  mockParams = { numeroHistoria: 'HC-001' };
  await render(<HistorialMascota />);

  expect(await screen.findByText('Raza: Mestizo')).toBeTruthy();
  expect(screen.getByText('Historial de atenciones')).toBeTruthy();
  expect(screen.getByText('atenciones')).toBeTruthy(); // contador discreto
  // Ya no hay contador de evoluciones ni botón "Ver historial de evoluciones".
  expect(screen.queryByText('Evoluciones')).toBeNull();
  expect(screen.queryByText('Ver historial de evoluciones')).toBeNull();

  // Más reciente primero.
  const codigos = screen.getAllByText(/^ATN-/).map((nodo) => nodo.props.children);
  expect(codigos).toEqual(['ATN-0011', 'ATN-0007']);
  expect(screen.getByText('Tos')).toBeTruthy();
  expect(screen.getByText('Finalizada')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Ver detalle de ATN-0011'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/seguimiento/detalle',
    params: { atencionId: '11', numeroHistoria: 'HC-001' },
  });
});

test('3. Detalle con pestañas Actividades / Recetas / Evolución, sin "Registrar evolución"', async () => {
  mockParams = { atencionId: '11' };
  await render(<DetalleAtencion />);

  expect(await screen.findByText('Actividades')).toBeTruthy();
  expect(screen.getByText('Vacunación')).toBeTruthy();
  expect(screen.getByText('Realizada')).toBeTruthy();

  await fireEvent.press(screen.getByText('Recetas'));
  expect(screen.getByText('Amoxicilina')).toBeTruthy();
  expect(screen.getByText('Dieta blanda')).toBeTruthy();
  expect(screen.getByText('Pollo y arroz')).toBeTruthy();

  await fireEvent.press(screen.getByText('Evolución'));
  expect(screen.getByText('Evolución posterior')).toBeTruthy();
  // Cada evolución muestra su cita (aquí la actividad no tiene cita).
  expect(screen.getAllByText('📅 Cita').length).toBeGreaterThan(0);
  expect(screen.getByText('Observación 1')).toBeTruthy();
  expect(screen.getByText('Favorable')).toBeTruthy();
  expect(screen.queryByText(/Registrar evolución/i)).toBeNull();
});

test('5. Historial de evoluciones: contadores, últimas 5 y "Ver todas"', async () => {
  mockParams = { numeroHistoria: 'HC-001' };
  await render(<Evoluciones />);

  expect(await screen.findByText('Últimas evoluciones')).toBeTruthy();
  expect(screen.getByText('6')).toBeTruthy(); // total
  expect(screen.queryByText('Observación 6')).toBeNull();

  await fireEvent.press(screen.getByText('Ver todas'));
  expect(screen.getByText('Observación 6')).toBeTruthy();
  expect(screen.getByText('Todas las evoluciones')).toBeTruthy();
});