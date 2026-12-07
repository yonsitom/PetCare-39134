/**
 * PETCARE - Un propietario desactivado no se ve en el módulo
 * Propietarios: el filtro de estado va EN LA CONSULTA a Supabase.
 */
const mockLlamadas = [];

jest.mock('../../services/supabase', () => {
  const crear = () => {
    const api = {
      select: (...a) => (mockLlamadas.push(['select', ...a]), api),
      ilike: (...a) => (mockLlamadas.push(['ilike', ...a]), api),
      order: (...a) => (mockLlamadas.push(['order', ...a]), api),
      then: (ok) => Promise.resolve({ data: [], error: null }).then(ok),
    };
    return api;
  };
  return { supabase: { from: () => crear() } };
});

import { consultarPropietarios } from '../../dao/propietario/propietarioDAO';

beforeEach(() => {
  mockLlamadas.length = 0;
});

test('con estado Activo, la consulta filtra por estado', async () => {
  await consultarPropietarios({ estado: 'Activo' });

  expect(mockLlamadas).toContainEqual(['ilike', 'estado', 'Activo']);
});

test('con estado Inactivo (panel administrativo), la consulta filtra por estado', async () => {
  await consultarPropietarios({ estado: 'Inactivo' });

  expect(mockLlamadas).toContainEqual(['ilike', 'estado', 'Inactivo']);
});

test('sin estado (filtro "Todos") no filtra', async () => {
  await consultarPropietarios();

  expect(mockLlamadas.some(([op]) => op === 'ilike')).toBe(false);
});
