/**
 * PETCARE - RF53: la receta no duplica medicamentos.
 *
 * Usa el DAO real contra una mockTabla detalle_receta en memoria
 * (simula Supabase) y recorre la secuencia pedida:
 *   crear con 1 -> editar sin cambios -> cambiar de medicamento
 *   -> eliminar, y además un doble guardado (doble toque).
 */

const mockTabla = { detalle_receta: [], siguienteId: 1 };

function mockConsulta(nombre) {
  let filas = () => mockTabla[nombre];
  const filtros = [];
  let operacion = 'select';
  let valores = null;

  const aplicar = () =>
    filas().filter((fila) => filtros.every((filtro) => filtro(fila)));

  const api = {
    select: () => api,
    order: () => api,
    limit: () => api,
    eq: (campo, valor) => {
      filtros.push((fila) => String(fila[campo]) === String(valor));
      return api;
    },
    in: (campo, lista) => {
      filtros.push((fila) => lista.map(String).includes(String(fila[campo])));
      return api;
    },
    update: (datos) => {
      operacion = 'update';
      valores = datos;
      return api;
    },
    delete: () => {
      operacion = 'delete';
      return api;
    },
    insert: (datos) => {
      (Array.isArray(datos) ? datos : [datos]).forEach((fila) =>
        mockTabla[nombre].push({ detalle_receta_id: mockTabla.siguienteId++, ...fila })
      );
      return Promise.resolve({ data: null, error: null });
    },
    then: (resolver, rechazar) => {
      let data = null;

      if (operacion === 'select') data = aplicar().map((fila) => ({ ...fila }));
      if (operacion === 'update') aplicar().forEach((fila) => Object.assign(fila, valores));
      if (operacion === 'delete') {
        const borrar = new Set(aplicar());
        mockTabla[nombre] = mockTabla[nombre].filter((fila) => !borrar.has(fila));
      }

      return Promise.resolve({ data, error: null }).then(resolver, rechazar);
    },
  };

  return api;
}

jest.mock('../../services/supabase', () => ({
  supabase: { from: (nombre) => mockConsulta(nombre) },
}));

import { sincronizarDetalleRecetaDAO } from '../../dao/recetas/recetasDAO';

const filasDeReceta = (id) =>
  mockTabla.detalle_receta.filter((fila) => fila.receta_id === id);

const amoxicilina = { medicamento_id: 1, dosis: '250 mg', frecuencia: 'Cada 12 h' };
const meloxicam = { medicamento_id: 2, dosis: '0.1 mg/kg', frecuencia: 'Cada 24 h' };

beforeEach(() => {
  mockTabla.detalle_receta = [];
  mockTabla.siguienteId = 1;
});

describe('RF53 - Medicamentos de la receta sin duplicados', () => {
  test('crear 1 -> editar sin cambios -> cambiar -> eliminar', async () => {
    await sincronizarDetalleRecetaDAO(10, [amoxicilina]);
    expect(filasDeReceta(10)).toHaveLength(1);

    await sincronizarDetalleRecetaDAO(10, [amoxicilina]);
    expect(filasDeReceta(10)).toHaveLength(1);
    expect(filasDeReceta(10)[0].detalle_receta_id).toBe(1); // misma fila

    await sincronizarDetalleRecetaDAO(10, [meloxicam]);
    expect(filasDeReceta(10)).toHaveLength(1);
    expect(filasDeReceta(10)[0].medicamento_id).toBe(2);

    await sincronizarDetalleRecetaDAO(10, []);
    expect(filasDeReceta(10)).toHaveLength(0);
  });

  test('editar la dosis actualiza la fila existente (no inserta otra)', async () => {
    await sincronizarDetalleRecetaDAO(10, [amoxicilina]);
    await sincronizarDetalleRecetaDAO(10, [{ ...amoxicilina, dosis: '500 mg' }]);

    expect(filasDeReceta(10)).toHaveLength(1);
    expect(filasDeReceta(10)[0]).toMatchObject({ detalle_receta_id: 1, dosis: '500 mg' });
  });

  // Dos guardados exactamente simultáneos pueden insertar dos filas
  // (la pantalla lo impide con un bloqueo y la restricción UNIQUE
  // del SQL lo impide en la base); el siguiente guardado las limpia.
  test('tras un doble guardado simultáneo, el siguiente guardado deja un registro', async () => {
    await Promise.all([
      sincronizarDetalleRecetaDAO(10, [amoxicilina]),
      sincronizarDetalleRecetaDAO(10, [amoxicilina]),
    ]);
    await sincronizarDetalleRecetaDAO(10, [amoxicilina]);

    expect(filasDeReceta(10)).toHaveLength(1);
  });

  test('limpia filas repetidas que ya existían y no toca otras recetas', async () => {
    mockTabla.detalle_receta.push(
      { detalle_receta_id: 1, receta_id: 10, medicamento_id: 1, dosis: 'a', frecuencia: 'x' },
      { detalle_receta_id: 2, receta_id: 10, medicamento_id: 1, dosis: 'b', frecuencia: 'y' },
      { detalle_receta_id: 3, receta_id: 11, medicamento_id: 1, dosis: 'c', frecuencia: 'z' }
    );
    mockTabla.siguienteId = 4;

    await sincronizarDetalleRecetaDAO(10, [amoxicilina]);

    expect(filasDeReceta(10)).toHaveLength(1);
    expect(filasDeReceta(11)).toHaveLength(1);
  });
});
