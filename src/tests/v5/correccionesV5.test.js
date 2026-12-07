/**
 * PETCARE v5 - Pruebas de las correcciones:
 *  - Medicamentos sin repetir (consulta).
 *  - Avance y estado de la atención con una sola función (reactivar).
 *  - PDF organizado por atención y sin repetidos.
 *  - Evolución con la información de su cita.
 */

jest.mock('../../dao/seguimiento/informeSeguimientoDAO', () => ({}));
jest.mock('../../dao/evoluciones/evolucionesDAO', () => ({}));
jest.mock('../../dao/atencion/atencionesDAO', () => ({}));
jest.mock('../../dao/mascotas/mascotaDAO', () => ({}));
jest.mock('../../dao/actividades/actividadesDAO', () => ({}));
jest.mock('../../services/atencion/mascotasAtencionesServicio', () => ({}));

import { medicamentosRecetaUnicos, medicamentosActividadUnicos } from '../../utils/registrosUnicos';
import { calcularProgresoAtencion } from '../../services/atencion/progresoAtencion';
import { organizarInformePorAtencion } from '../../services/atencion/informeSeguimientoServicio';
import { agregarCitaAEvoluciones } from '../../services/atencion/seguimientoDetalleServicio';

describe('BUG 7 - un medicamento = una fila', () => {
  test('6 filas repetidas del mismo medicamento se muestran como 1 (la más reciente)', () => {
    const filas = [1, 2, 3, 4, 5, 6].map((id) => ({
      detalle_receta_id: id,
      receta_id: 10,
      medicamento_id: 3,
      dosis: `${id} ml`,
    }));

    const unicos = medicamentosRecetaUnicos([...filas, { detalle_receta_id: 9, receta_id: 10, medicamento_id: 4 }]);

    expect(unicos).toHaveLength(2);
    expect(unicos[0]).toMatchObject({ detalle_receta_id: 6, dosis: '6 ml' });
  });

  test('sin receta_id (consulta anidada) también se deduplica', () => {
    expect(
      medicamentosRecetaUnicos([
        { detalle_receta_id: 1, medicamento_id: 3 },
        { detalle_receta_id: 2, medicamento_id: 3 },
      ])
    ).toEqual([{ detalle_receta_id: 2, medicamento_id: 3 }]);
  });

  test('medicación de una actividad: un medicamento una vez', () => {
    expect(
      medicamentosActividadUnicos([
        { actividad_id: 1, medicamento_id: 2 },
        { actividad_id: 1, medicamento_id: 2 },
        { actividad_id: 1, medicamento_id: 5 },
      ])
    ).toHaveLength(2);
  });
});

describe('BUG 2 - avance con una sola función', () => {
  const base = [
    { actividad_id: 1, tipo: 'Consulta', estado: 'Completada' },
    { actividad_id: 2, tipo: 'Vacunación', estado: 'Completada' },
    { actividad_id: 3, tipo: 'Medicación', estado: 'No realizada' },
  ];

  test('todas procesadas: 100% y lista para finalizar', () => {
    const progreso = calcularProgresoAtencion(base, { estadoAtencion: 'Activa' });

    expect(progreso).toMatchObject({ total: 2, porcentaje: 100, noRealizadas: 1, listaParaFinalizar: true });
  });

  test('al reactivar (No realizada -> Pendiente) baja el avance y deja de estar lista', () => {
    const reactivada = base.map((a) => (a.actividad_id === 3 ? { ...a, estado: 'Pendiente' } : a));
    const progreso = calcularProgresoAtencion(reactivada, { estadoAtencion: 'Activa' });

    expect(progreso).toMatchObject({
      porcentaje: 50,
      noRealizadas: 0,
      pendientes: 1,
      listaParaFinalizar: false,
      estadoAtencion: 'Activa',
    });
  });

  test('las eliminadas no cuentan', () => {
    expect(
      calcularProgresoAtencion([{ actividad_id: 1, estado: 'Pendiente', eliminado: true }]).total
    ).toBe(0);
  });
});

describe('Sección 4 - PDF por atención y sin repetidos', () => {
  const atenciones = [
    {
      atencion_id: 2,
      fecha_inicio: '2026-05-01',
      actividades: [{ actividad_id: 20, tipo: 'Vacunación', fecha_registro: '2026-05-01' }],
      recetas: [],
    },
    {
      atencion_id: 1,
      fecha_inicio: '2026-01-01',
      actividades: [
        { actividad_id: 11, tipo: 'Medicación', fecha_registro: '2026-01-02' },
        { actividad_id: 10, tipo: 'Consulta', fecha_registro: '2026-01-01' },
        { actividad_id: 10, tipo: 'Consulta', fecha_registro: '2026-01-01' },
      ],
      recetas: [
        {
          receta_id: 5,
          detalle_receta: [
            { detalle_receta_id: 1, receta_id: 5, medicamento_id: 3 },
            { detalle_receta_id: 2, receta_id: 5, medicamento_id: 3 },
          ],
        },
      ],
    },
  ];
  // La misma atención repetida (p. ej. por una consulta con joins).
  atenciones[1].recetas.push({ ...atenciones[1].recetas[0] });
  atenciones.push({ ...atenciones[1] });

  const citas = [
    {
      cita_id: 7,
      fecha_programada: '2026-01-05',
      estado: 'Realizada',
      detalle_cita: [{ actividad_id: 11, actividad: { actividad_id: 11, tipo: 'Medicación', atencion_id: 1 } }],
    },
    { cita_id: 7, fecha_programada: '2026-01-05', detalle_cita: [] },
  ];

  const evoluciones = [
    { id: 1, atencion_id: 1, fecha: '2026-01-05' },
    { id: 1, atencion_id: 1, fecha: '2026-01-05' },
  ];

  test('agrupa, deduplica y ordena', () => {
    const r = organizarInformePorAtencion({ atenciones, citas, evoluciones });

    expect(r.atenciones.map((a) => a.atencion_id)).toEqual([1, 2]);

    const primera = r.atenciones[0];
    expect(primera.actividades.map((a) => a.actividad_id)).toEqual([10, 11]);
    expect(primera.recetas).toHaveLength(1);
    expect(primera.recetas[0].detalle_receta).toHaveLength(1);
    expect(primera.citas).toHaveLength(1);
    expect(primera.citas[0].actividades).toEqual(['Medicación']);
    expect(primera.evoluciones).toHaveLength(1);
    expect(r.atenciones[1].citas).toHaveLength(0);
    expect(r.resumen).toMatchObject({ total_atenciones: 2, total_actividades: 3, total_citas: 1, total_evoluciones: 1 });
  });
});

describe('Sección 6 - evolución con su cita', () => {
  test('toma la cita Realizada de la actividad', () => {
    const [evolucion] = agregarCitaAEvoluciones(
      [{ id: 1, actividad_id: 4, fecha: '2026-03-02T10:00:00Z' }],
      [
        {
          actividad_id: 4,
          tipo: 'Vacunación',
          citas: [
            { cita_id: 9, estado: 'No realizada', fecha_programada: '2026-03-01' },
            { cita_id: 8, estado: 'Realizada', fecha_programada: '2026-03-02', hora_cita: '09:30:00' },
          ],
        },
      ]
    );

    expect(evolucion.cita).toMatchObject({ cita_id: 8, estado: 'Realizada', hora_cita: '09:30:00' });
    expect(evolucion.actividad).toEqual({ tipo: 'Vacunación' });
  });
});
