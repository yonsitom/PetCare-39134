/**
 * PETCARE - Módulo Atenciones:
 * - Filtros Todas / Activas / Finalizadas (se piden al controlador).
 * - Sin historial de la mascota: cada tarjeta tiene "Ver detalle"
 *   y abre directo el detalle de esa atención.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { agruparAtencionesPorMascota } from '../../services/atencion/mascotasAtencionesServicio';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockParams = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (efecto) => require('react').useEffect(efecto, [efecto]),
}));
jest.mock('../../components/layout/EncabezadoPetCare', () => () => null);

const mockAtenciones = [
  {
    atencion_id: 11,
    numero_historia: 'HC-001',
    fecha_inicio: '2026-11-20T09:00:00',
    estado: 'Activa',
    observaciones: 'Control de tos',
    nombre_mascota: 'Firulais',
    nombre_propietario: 'Ana Ríos',
    mascota: { especie: 'Perro' },
  },
  {
    atencion_id: 10,
    numero_historia: 'HC-002',
    fecha_inicio: '2026-10-01T09:00:00',
    estado: 'Finalizada',
    nombre_mascota: 'Michi',
    nombre_propietario: 'Luis Paz',
    mascota: { especie: 'Gato' },
  },
];

const mockListar = jest.fn(async ({ estado } = {}) =>
  estado === 'Activa' || estado === 'Finalizada'
    ? mockAtenciones.filter((a) => a.estado === estado)
    : mockAtenciones
);

jest.mock('../../controllers/atenciones/atencionesControlador', () => ({
  listarAtenciones: (...a) => mockListar(...a),
}));

import Atenciones from '../../app/atenciones/atenciones';

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

test('agrupa las atenciones por mascota (lo usa Seguimiento)', () => {
  const lista = agruparAtencionesPorMascota(
    [{ numero_historia: 'HC-001', nombre: 'Firulais' }],
    mockAtenciones.map((a) => ({ ...a, mascotas: { numero_historia: a.numero_historia, nombre: a.nombre_mascota } }))
  );

  expect(lista.map((m) => m.nombre)).toEqual(['Firulais', 'Michi']);
  expect(lista[0].atenciones_activas).toBe(1);
});

test('filtros reales y "Ver detalle" directo al detalle', async () => {
  await render(<Atenciones />);

  expect(await screen.findByText('Firulais')).toBeTruthy();
  expect(screen.getByText('Michi')).toBeTruthy();
  expect(mockListar).toHaveBeenLastCalledWith({ estado: 'Todas' });

  await fireEvent.press(screen.getByText('Activas'));
  expect(mockListar).toHaveBeenLastCalledWith({ estado: 'Activa' });
  expect(await screen.findByText('Firulais')).toBeTruthy();
  expect(screen.queryByText('Michi')).toBeNull();

  await fireEvent.press(screen.getByText('Finalizadas'));
  expect(mockListar).toHaveBeenLastCalledWith({ estado: 'Finalizada' });
  expect(await screen.findByText('Michi')).toBeTruthy();

  // Sin historial intermedio: va directo al detalle (aunque esté finalizada).
  expect(screen.queryByText('Historial de atenciones')).toBeNull();
  expect(screen.getAllByText('Ver detalle')).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Ver detalle de la atención 10'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/atenciones/detalleAtencion',
    params: { atencion_id: '10' },
  });
});

test('desde Inicio ("Atenciones activas") abre con el filtro Activas', async () => {
  mockParams = { estado: 'Activa' };
  await render(<Atenciones />);

  expect(await screen.findByText('Firulais')).toBeTruthy();
  expect(mockListar).toHaveBeenCalledWith({ estado: 'Activa' });
  expect(screen.queryByText('Michi')).toBeNull();
});

test('la búsqueda filtra por mascota, HC o propietario', async () => {
  await render(<Atenciones />);
  await screen.findByText('Firulais');

  await fireEvent.changeText(screen.getByLabelText('Buscar atenciones'), 'luis');
  expect(screen.queryByText('Firulais')).toBeNull();
  expect(screen.getByText('Michi')).toBeTruthy();
});
