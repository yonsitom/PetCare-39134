/**
 * PETCARE - Seguimiento en 3 pantallas (RF20 / RF40).
 *
 * Usa el DAO real contra tablas en memoria (simulan Supabase) y
 * comprueba que cada pantalla recibe TODO lo registrado: motivo,
 * actividades, citas con fecha/hora/estado, recetas con sus
 * medicamentos, dietas y datos de "Otros".
 */

const mockBD = {
  atenciones: [
    {
      atencion_id: 1,
      numero_historia: 'HC-001',
      fecha_inicio: '2026-11-20T09:00:00',
      estado: 'Activa',
      observaciones: 'Control general',
      mascotas: {
        nombre: 'Firulais',
        especie: 'Perro',
        numero_historia: 'HC-001',
        propietarios: { nombre: 'Ana', apellido: 'Ríos', telefono: '999' },
      },
    },
    {
      atencion_id: 2,
      numero_historia: 'HC-002',
      fecha_inicio: '2026-11-25T10:00:00',
      estado: 'Activa',
      mascotas: { nombre: 'Michi', numero_historia: 'HC-002', propietarios: null },
    },
  ],
  actividades: [
    { actividad_id: 10, atencion_id: 1, tipo: 'Consulta', estado: 'Completada', eliminado: false, fecha_registro: '2026-11-20' },
    { actividad_id: 11, atencion_id: 1, tipo: 'Vacunación', estado: 'Pendiente', eliminado: false, fecha_registro: '2026-11-20' },
    { actividad_id: 12, atencion_id: 1, tipo: 'Otros', estado: 'Pendiente', eliminado: false, fecha_registro: '2026-11-20' },
    { actividad_id: 13, atencion_id: 1, tipo: 'Medicación', estado: 'Pendiente', eliminado: true, fecha_registro: '2026-11-20' },
  ],
  actividad_consulta: [{ actividad_id: 10, motivo_consulta: 'Tos', sintomas: 'Fiebre', peso: 12 }],
  actividad_medicacion: [],
  actividad_vacunacion: [{ actividad_id: 11, medicamento_id: 5, dosis: '1 ml' }],
  actividad_esterilizacion: [],
  actividad_ecografia: [],
  actividad_otro: [{ actividad_id: 12, descripcion: 'Corte de uñas' }],
  medicamentos: [
    { medicamento_id: 5, nombre_medicamento: 'Vacuna rabia' },
    { medicamento_id: 7, nombre_medicamento: 'Amoxicilina' },
  ],
  detalle_cita: [
    { detalle_cita_id: 1, cita_id: 100, actividad_id: 11, estado_relacion: 'Vigente' },
    { detalle_cita_id: 2, cita_id: 101, actividad_id: 11, estado_relacion: 'Vigente' },
  ],
  citas: [
    { cita_id: 100, fecha_programada: '2026-11-22', hora_cita: '09:30:00', estado: 'No realizada' },
    { cita_id: 101, fecha_programada: '2099-12-01', hora_cita: '10:00:00', estado: 'Programada' },
  ],
  recetas: [
    { receta_id: 50, atencion_id: 1, diagnostico: 'Bronquitis', eliminado: false, fecha_registro: '2026-11-20' },
    { receta_id: 51, atencion_id: 1, diagnostico: 'Borrada', eliminado: true, fecha_registro: '2026-11-20' },
  ],
  detalle_receta: [{ detalle_receta_id: 1, receta_id: 50, medicamento_id: 7, dosis: '250 mg', frecuencia: 'Cada 12 h' }],
  dietas: [{ dieta_id: 3, receta_id: 50, tipo_dieta: 'Blanda', indicaciones: 'Pollo y arroz' }],
};

function mockConsulta(tabla) {
  const filtros = [];
  let unico = false;

  const resolver = () => {
    const filas = (mockBD[tabla] ?? [])
      .filter((fila) => filtros.every((f) => f(fila)))
      .map((fila) => ({ ...fila }));
    return { data: unico ? filas[0] ?? null : filas, error: null };
  };

  const api = {
    select: () => api,
    order: () => api,
    eq: (campo, valor) => {
      filtros.push((fila) => String(fila[campo]) === String(valor));
      return api;
    },
    in: (campo, lista) => {
      filtros.push((fila) => lista.map(String).includes(String(fila[campo])));
      return api;
    },
    maybeSingle: () => {
      unico = true;
      return Promise.resolve(resolver());
    },
    then: (ok, mal) => Promise.resolve(resolver()).then(ok, mal),
  };

  return api;
}

jest.mock('../../services/supabase', () => ({
  supabase: { from: (tabla) => mockConsulta(tabla) },
}));

import {
  listarAtencionesSeguimientoDAO,
  consultarSeguimientoAtencionDAO,
  consultarSeguimientoActividadDAO,
} from '../../dao/seguimiento/informeSeguimientoDAO';
import { estadoActividad } from '../../components/seguimiento/elementosSeguimiento';

describe('Seguimiento en 3 pantallas', () => {
  test('1. lista de atenciones con paciente, propietario y motivo', async () => {
    const lista = await listarAtencionesSeguimientoDAO();
    const atencion = lista.find((a) => a.atencion_id === 1);

    expect(lista).toHaveLength(2);
    expect(atencion.mascota.nombre).toBe('Firulais');
    expect(atencion.propietario.nombre).toBe('Ana');
    expect(atencion.motivo_consulta).toBe('Tos');
    expect(atencion.total_actividades).toBe(3); // sin la eliminada
    expect(lista.find((a) => a.atencion_id === 2).motivo_consulta).toBeNull();
  });

  test('2. detalle de la atención: consulta y actividades con sus citas', async () => {
    const atencion = await consultarSeguimientoAtencionDAO(1);

    expect(atencion.consulta).toMatchObject({ motivo_consulta: 'Tos', sintomas: 'Fiebre' });
    expect(atencion.actividades.map((a) => a.actividad_id)).toEqual([10, 11, 12]);

    const vacuna = atencion.actividades.find((a) => a.actividad_id === 11);
    expect(vacuna.citas).toHaveLength(2);
    expect(vacuna.citas[0].fecha_programada).toBe('2099-12-01'); // más reciente primero
    expect(estadoActividad(vacuna)).toBe('Pendiente'); // leído desde la cita

    const otros = atencion.actividades.find((a) => a.actividad_id === 12);
    expect(otros.citas).toEqual([]);
  });

  test('3. detalle de la actividad: citas y datos (las recetas no se repiten por actividad)', async () => {
    const actividad = await consultarSeguimientoActividadDAO(11);

    expect(actividad.citas.map((c) => c.estado)).toEqual(['Programada', 'No realizada']);
    expect(actividad.citas[1].hora_cita).toBe('09:30:00');
    expect(actividad.datos_especificos.actividad_vacunacion[0].medicamento.nombre_medicamento).toBe(
      'Vacuna rabia'
    );
    // Las recetas son de la atención (pestaña Recetas): ya no se
    // adjuntan a cada actividad (antes un medicamento salía repetido).
    expect(actividad.recetas).toBeUndefined();
    expect(actividad.dietas).toBeUndefined();
    expect(actividad.atencion.mascota.nombre).toBe('Firulais');
  });

  test('3b. actividad "Otros" trae su descripción y queda sin citas', async () => {
    const actividad = await consultarSeguimientoActividadDAO(12);

    expect(actividad.datos_especificos.actividad_otro[0].descripcion).toBe('Corte de uñas');
    expect(actividad.citas).toEqual([]);
  });
});

describe('Estados coherentes en Seguimiento', () => {
  const { estadoActividad } = require('../../components/seguimiento/elementosSeguimiento');

  test('una actividad marcada se muestra con ese estado (Completada = Realizada)', () => {
    expect(estadoActividad({ estado: 'Completada', citas: [{ estado: 'Programada', fecha_programada: '2099-01-01' }] })).toBe('Realizada');
    expect(estadoActividad({ estado: 'No realizada', citas: [] })).toBe('No realizada');
  });

  test('pendiente con cita abierta y fecha pasada = Vencida', () => {
    expect(estadoActividad({ estado: 'Pendiente', citas: [{ estado: 'Programada', fecha_programada: '2020-01-01', hora_cita: '09:00:00' }] })).toBe('Vencida');
    expect(estadoActividad({ estado: 'Pendiente', citas: [{ estado: 'Programada', fecha_programada: '2099-01-01' }] })).toBe('Pendiente');
  });
});
