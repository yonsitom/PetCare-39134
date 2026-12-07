/**
 * PETCARE - Agenda de citas: duración, cupos y horarios.
 *
 * CP01 Duración = suma de actividades, en bloques de 15 min.
 * CP02 Se acepta con menos de 3 citas cruzadas.
 * CP03 Se rechaza con 3 citas cruzadas (capacidad total).
 * CP04 Citas que solo se tocan en el borde no se cruzan.
 * CP05 Ecografía: máximo 1 a la vez.
 * CP06 Solo cuentan Programada / Confirmada.
 * CP07 Al reprogramar no se cuenta la misma cita.
 * CP08 El fin no puede pasar la hora de cierre (18:00).
 * CP09 No se permiten fechas pasadas.
 * CP10 Horarios: libre, queda 1 cupo, lleno, no disponible.
 * CP11 La configuración de Supabase reemplaza los valores por defecto.
 */
import {
  construirConfiguracion,
  duracionDeActividades,
  horariosDelDia,
  validarCupo,
} from '../../utils/agendaCitas';

const AHORA = new Date(2026, 11, 1, 7, 0); // 1/12/2026 7:00 a. m.
const FECHA = '2026-12-02';
const config = construirConfiguracion();

const act = (tipo) => ({ tipo });

const cita = (id, hora, tipos, extra = {}) => ({
  cita_id: id,
  fecha_programada: FECHA,
  hora_cita: hora,
  estado: 'Programada',
  actividades: tipos.map((tipo) => ({ tipo, estado_relacion: 'Vigente' })),
  ...extra,
});

const validar = (citas, hora, tipos, extra = {}) =>
  validarCupo({
    citas,
    fecha: FECHA,
    hora,
    actividades: tipos.map(act),
    config,
    ahora: AHORA,
    ...extra,
  });

describe('Agenda de citas', () => {
  test('CP01 - duración suma actividades y redondea a 15 min', () => {
    expect(duracionDeActividades([act('Vacunación')], config)).toBe(15);
    expect(duracionDeActividades([act('Consulta'), act('Medicación')], config)).toBe(45);
    expect(duracionDeActividades([act('Esterilización')], config)).toBe(120);
  });

  test('CP02 - acepta con 2 citas cruzadas y avisa que queda 1 cupo', () => {
    const citas = [cita(1, '09:00', ['Consulta']), cita(2, '09:15', ['Vacunación'])];
    const r = validar(citas, '09:15', ['Medicación']);
    expect(r.ok).toBe(true);
    expect(r.cuposRestantes).toBe(1);
  });

  test('CP03 - rechaza cuando ya hay 3 citas cruzadas', () => {
    const citas = [
      cita(1, '09:00', ['Consulta']),
      cita(2, '09:00', ['Vacunación']),
      cita(3, '09:00', ['Medicación']),
    ];
    const r = validar(citas, '09:00', ['Vacunación']);
    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain('3 citas');
  });

  test('CP04 - una cita que termina 9:15 no cruza con otra que empieza 9:15', () => {
    const citas = [
      cita(1, '09:00', ['Vacunación']),
      cita(2, '09:00', ['Vacunación']),
      cita(3, '09:00', ['Vacunación']),
    ];
    expect(validar(citas, '09:15', ['Vacunación']).ok).toBe(true);
  });

  test('CP05 - solo 1 ecografía a la vez', () => {
    const citas = [cita(1, '10:00', ['Ecografía'])];
    const r = validar(citas, '10:30', ['Ecografía']);
    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain('ecografía');
    // Otra actividad sí entra en ese horario.
    expect(validar(citas, '10:30', ['Vacunación']).ok).toBe(true);
  });

  test('CP06 - citas realizadas, no realizadas o canceladas no ocupan cupo', () => {
    const citas = [
      cita(1, '09:00', ['Consulta'], { estado: 'Realizada' }),
      cita(2, '09:00', ['Consulta'], { estado: 'No realizada' }),
      cita(3, '09:00', ['Consulta'], { estado: 'Cancelada' }),
      cita(4, '09:00', ['Consulta'], { estado: 'Confirmada' }),
    ];
    expect(validar(citas, '09:00', ['Consulta']).cuposRestantes).toBe(2);
  });

  test('CP07 - al reprogramar no se cuenta la misma cita', () => {
    const citas = [cita(1, '10:00', ['Ecografía'])];
    expect(validar(citas, '10:15', ['Ecografía'], { excluirCitaId: 1 }).ok).toBe(true);
  });

  test('CP08 - el fin no puede pasar las 18:00', () => {
    expect(validar([], '17:45', ['Consulta']).ok).toBe(false);
    expect(validar([], '17:30', ['Consulta']).ok).toBe(true);
    expect(validar([], '07:45', ['Vacunación']).ok).toBe(false);
  });

  test('CP09 - no se permiten fechas pasadas', () => {
    const r = validarCupo({
      citas: [],
      fecha: '2026-11-30',
      hora: '10:00',
      actividades: [act('Consulta')],
      config,
      ahora: AHORA,
    });
    expect(r.ok).toBe(false);
  });

  test('CP10 - horarios del día con su estado', () => {
    const citas = [
      cita(1, '09:00', ['Consulta']),
      cita(2, '09:00', ['Consulta']),
      cita(3, '09:00', ['Consulta']),
      cita(4, '10:00', ['Consulta']),
      cita(5, '10:00', ['Consulta']),
    ];
    const { duracion, horarios } = horariosDelDia({
      citas,
      fecha: FECHA,
      actividades: [act('Vacunación')],
      config,
      ahora: AHORA,
    });
    const estado = (hora) => horarios.find((h) => h.hora === hora).estado;

    expect(duracion).toBe(15);
    expect(horarios[0].hora).toBe('08:00');
    expect(horarios[horarios.length - 1].hora).toBe('17:45');
    expect(estado('08:00')).toBe('libre');
    expect(estado('09:00')).toBe('lleno');
    expect(estado('10:00')).toBe('ultimo');
    expect(estado('11:00')).toBe('libre');
  });

  test('CP11 - la configuración de Supabase reemplaza la de respaldo', () => {
    const propia = construirConfiguracion(
      [{ codigo: 'VACUNACION', nombre: 'Vacunación', duracion_minutos: 20, max_simultaneas: 2 }],
      { hora_apertura: '09:00:00', hora_cierre: '13:00:00', capacidad_total: 2, intervalo_minutos: 15 }
    );
    expect(propia.tipos.VACUNACION).toMatchObject({ duracion: 20, maximo: 2 });
    expect(propia.horaApertura).toBe('09:00');
    expect(propia.capacidadTotal).toBe(2);
  });
});
