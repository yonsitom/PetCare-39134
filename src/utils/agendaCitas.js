/**
 * ============================================================
 * PETCARE - AGENDA DE CITAS (duración, cupos y horarios)
 * ============================================================
 *
 * Lógica pura (sin Supabase), usada por la pantalla Citas y por
 * el servicio, que vuelve a verificar justo antes de guardar.
 *
 * Reglas:
 * - Cada cita ocupa [inicio, fin), fin = inicio + duración.
 *   La duración es la suma de sus actividades (las atiende la
 *   misma persona, una tras otra), en bloques de 15 min.
 * - Dos citas se cruzan si  inicio_existente < fin_nuevo
 *                       y  fin_existente   > inicio_nuevo.
 * - Una cita nueva se acepta solo si, entre las que se cruzan:
 *     · hay menos de CAPACIDAD_TOTAL (3) en total, y
 *     · para cada tipo de actividad de la nueva cita, hay menos
 *       citas con ese tipo que su máximo (Ecografía 1, etc.).
 * - Solo cuentan las citas Programadas / Confirmadas (pendientes).
 *   Al reprogramar se excluye la propia cita.
 * - Horario de 8:00 a 18:00: el fin no puede pasar el cierre.
 *   No se permiten fechas ni horas pasadas.
 *
 * Todo es configurable: los valores de aquí son los de respaldo
 * si en Supabase aún no existen las columnas/tabla nuevas.
 * ============================================================
 */

export const CONFIG_AGENDA_DEFECTO = {
  horaApertura: '08:00',
  horaCierre: '18:00',
  capacidadTotal: 3,
  intervaloMinutos: 15,
};

export const TIPOS_DEFECTO = {
  VACUNACION: { duracion: 15, maximo: 3, nombre: 'Vacunación' },
  MEDICACION: { duracion: 15, maximo: 3, nombre: 'Medicación' },
  CONSULTA: { duracion: 30, maximo: 3, nombre: 'Consulta' },
  ECOGRAFIA: { duracion: 45, maximo: 1, nombre: 'Ecografía' },
  ESTERILIZACION: { duracion: 120, maximo: 1, nombre: 'Esterilización' },
  OTRO: { duracion: 30, maximo: 3, nombre: 'Otro' },
};

const ESTADOS_QUE_OCUPAN = ['Programada', 'Confirmada', 'Pendiente'];

// ------------------------------------------------------------
// Utilidades de texto y hora
// ------------------------------------------------------------

/** "Vacunación" / "VACUNACION" / tipo_codigo -> "VACUNACION" */
export function claveTipo(valor) {
  const texto = String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();

  if (texto.startsWith('VACUNA')) return 'VACUNACION';
  if (texto.startsWith('MEDICA')) return 'MEDICACION';
  if (texto.startsWith('CONSULTA')) return 'CONSULTA';
  if (texto.startsWith('ECOGRAF')) return 'ECOGRAFIA';
  if (texto.startsWith('ESTERILIZ')) return 'ESTERILIZACION';

  return 'OTRO';
}

function tipoDeActividad(actividad) {
  return claveTipo(
    actividad?.tipo_codigo ??
      actividad?.tipos_actividad?.codigo ??
      actividad?.tipo ??
      actividad?.tipos_actividad?.nombre
  );
}

/** "14:30" o "14:30:00" -> 870 (minutos desde las 00:00) */
export function horaAMinutos(hora) {
  const [h, m] = String(hora ?? '').split(':').map(Number);

  if (!Number.isFinite(h)) return null;

  return h * 60 + (Number.isFinite(m) ? m : 0);
}

/** 870 -> "14:30" */
export function minutosAHora(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;

  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "14:30" -> "2:30 p. m." */
export function formatearHora12(hora) {
  const minutos = horaAMinutos(hora);

  if (minutos === null) return '';

  const h = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;

  return `${h12}:${String(m).padStart(2, '0')} ${sufijo}`;
}

/** 75 -> "1 h 15 min" */
export function formatearDuracion(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;

  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;

  return `${m} min`;
}

/** Fecha local de hoy como "AAAA-MM-DD". */
export function fechaHoyISO(ahora = new Date()) {
  return [
    ahora.getFullYear(),
    String(ahora.getMonth() + 1).padStart(2, '0'),
    String(ahora.getDate()).padStart(2, '0'),
  ].join('-');
}

// ------------------------------------------------------------
// Configuración
// ------------------------------------------------------------

/**
 * Une la configuración por defecto con lo que venga de Supabase.
 * `tiposBD`: filas de tipos_actividad (codigo, nombre,
 * duracion_minutos, max_simultaneas). `configBD`: fila de
 * configuracion_agenda.
 */
export function construirConfiguracion(tiposBD = [], configBD = null) {
  const tipos = JSON.parse(JSON.stringify(TIPOS_DEFECTO));

  (Array.isArray(tiposBD) ? tiposBD : []).forEach((fila) => {
    const clave = claveTipo(fila?.codigo ?? fila?.nombre);
    const duracion = Number(fila?.duracion_minutos);
    const maximo = Number(fila?.max_simultaneas);

    tipos[clave] = {
      ...tipos[clave],
      nombre: fila?.nombre ?? tipos[clave]?.nombre,
      ...(Number.isFinite(duracion) && duracion > 0 ? { duracion } : {}),
      ...(Number.isFinite(maximo) && maximo > 0 ? { maximo } : {}),
    };
  });

  const recortarHora = (valor, defecto) =>
    valor ? String(valor).slice(0, 5) : defecto;

  return {
    horaApertura: recortarHora(configBD?.hora_apertura, CONFIG_AGENDA_DEFECTO.horaApertura),
    horaCierre: recortarHora(configBD?.hora_cierre, CONFIG_AGENDA_DEFECTO.horaCierre),
    capacidadTotal:
      Number(configBD?.capacidad_total) > 0
        ? Number(configBD.capacidad_total)
        : CONFIG_AGENDA_DEFECTO.capacidadTotal,
    intervaloMinutos:
      Number(configBD?.intervalo_minutos) > 0
        ? Number(configBD.intervalo_minutos)
        : CONFIG_AGENDA_DEFECTO.intervaloMinutos,
    tipos,
  };
}

// ------------------------------------------------------------
// Duración de una cita
// ------------------------------------------------------------

function redondear(minutos, bloque) {
  return Math.max(bloque, Math.ceil(minutos / bloque) * bloque);
}

/** Tipos distintos presentes en una lista de actividades. */
export function tiposDeActividades(actividades = []) {
  return [...new Set((actividades ?? []).map(tipoDeActividad))];
}

/** Duración (min) de un grupo de actividades. */
export function duracionDeActividades(actividades = [], config = construirConfiguracion()) {
  const lista = Array.isArray(actividades) ? actividades : [];
  const bloque = config.intervaloMinutos;

  if (lista.length === 0) return redondear(30, bloque);

  const total = lista.reduce(
    (suma, actividad) =>
      suma + (config.tipos[tipoDeActividad(actividad)]?.duracion ?? 30),
    0
  );

  return redondear(total, bloque);
}

function actividadesVigentes(cita) {
  return (cita?.actividades ?? []).filter(
    (actividad) =>
      actividad?.eliminado !== true &&
      (actividad?.estado_relacion ?? 'Vigente') === 'Vigente'
  );
}

/** Intervalo [inicio, fin) de una cita guardada, en minutos. */
export function intervaloDeCita(cita, config = construirConfiguracion()) {
  const inicio = horaAMinutos(cita?.hora_cita);

  if (inicio === null) return null;

  // 1) hora_fin guardada (trigger de Supabase)
  const finGuardado = horaAMinutos(cita?.hora_fin);
  if (finGuardado !== null && finGuardado > inicio) {
    return { inicio, fin: finGuardado };
  }

  // 2) duración guardada
  const duracion = Number(cita?.duracion_estimada_minutos);
  if (Number.isFinite(duracion) && duracion > 0) {
    return { inicio, fin: inicio + duracion };
  }

  // 3) estimada con sus actividades
  return {
    inicio,
    fin: inicio + duracionDeActividades(actividadesVigentes(cita), config),
  };
}

// ------------------------------------------------------------
// Cupos
// ------------------------------------------------------------

/** Citas del día que ocupan cupo, con su intervalo y tipos. */
export function citasQueOcupan(citas, fecha, config, excluirCitaId = null) {
  return (Array.isArray(citas) ? citas : [])
    .filter(
      (cita) =>
        String(cita?.fecha_programada ?? '').slice(0, 10) === fecha &&
        ESTADOS_QUE_OCUPAN.includes(cita?.estado) &&
        (excluirCitaId === null ||
          excluirCitaId === undefined ||
          String(cita?.cita_id) !== String(excluirCitaId))
    )
    .map((cita) => {
      const intervalo = intervaloDeCita(cita, config);

      return intervalo
        ? { ...intervalo, tipos: tiposDeActividades(actividadesVigentes(cita)), cita }
        : null;
    })
    .filter(Boolean);
}

/**
 * Evalúa un horario. Devuelve:
 * { valido, motivo, cuposRestantes, cruzadas }
 *  - motivo: 'pasado' | 'fuera_horario' | 'lleno' | 'lleno_tipo' | ''
 *  - cuposRestantes: cuántas citas más caben (0 = lleno).
 */
export function evaluarHorario({
  ocupadas,
  fecha,
  inicio,
  duracion,
  tiposNuevos,
  config,
  ahora = new Date(),
}) {
  const fin = inicio + duracion;
  const apertura = horaAMinutos(config.horaApertura);
  const cierre = horaAMinutos(config.horaCierre);
  const hoy = fechaHoyISO(ahora);
  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();

  if (fecha < hoy || (fecha === hoy && inicio <= minutosAhora)) {
    return { valido: false, motivo: 'pasado', cuposRestantes: 0, cruzadas: [] };
  }

  if (inicio < apertura || fin > cierre) {
    return { valido: false, motivo: 'fuera_horario', cuposRestantes: 0, cruzadas: [] };
  }

  const cruzadas = ocupadas.filter(
    (otra) => otra.inicio < fin && otra.fin > inicio
  );

  let cuposRestantes = config.capacidadTotal - cruzadas.length;
  let motivo = cuposRestantes <= 0 ? 'lleno' : '';

  (tiposNuevos ?? []).forEach((tipo) => {
    const maximo = config.tipos[tipo]?.maximo ?? config.capacidadTotal;
    const conEseTipo = cruzadas.filter((otra) => otra.tipos.includes(tipo)).length;
    const restantesTipo = maximo - conEseTipo;

    if (restantesTipo < cuposRestantes) {
      cuposRestantes = restantesTipo;
      if (restantesTipo <= 0 && !motivo) motivo = 'lleno_tipo';
    }
  });

  cuposRestantes = Math.max(0, cuposRestantes);

  return { valido: cuposRestantes > 0, motivo, cuposRestantes, cruzadas };
}

function mensajeDe(resultado, { duracion, tiposNuevos, config }) {
  switch (resultado.motivo) {
    case 'pasado':
      return 'Elige una fecha y hora posteriores a la actual.';
    case 'fuera_horario':
      return `La cita dura ${formatearDuracion(duracion)} y debe terminar dentro del horario de atención (${formatearHora12(
        config.horaApertura
      )} a ${formatearHora12(config.horaCierre)}).`;
    case 'lleno':
      return `Ese horario ya tiene ${config.capacidadTotal} citas al mismo tiempo (máximo permitido). Elige otra hora.`;
    case 'lleno_tipo': {
      const tipo = (tiposNuevos ?? []).find(
        (clave) =>
          resultado.cruzadas.filter((otra) => otra.tipos.includes(clave)).length >=
          (config.tipos[clave]?.maximo ?? config.capacidadTotal)
      );
      const datos = config.tipos[tipo] ?? {};
      return `Solo se puede atender ${datos.maximo ?? 1} ${
        (datos.nombre ?? 'actividad').toLowerCase()
      } a la vez y ese horario ya está ocupado. Elige otra hora.`;
    }
    default:
      return '';
  }
}

/**
 * Valida el horario de una cita nueva (o reprogramada).
 * Devuelve { ok, mensaje, cuposRestantes, duracion }.
 */
export function validarCupo({
  citas,
  fecha,
  hora,
  actividades,
  duracion: duracionDada = null,
  config = construirConfiguracion(),
  excluirCitaId = null,
  ahora = new Date(),
}) {
  const inicio = horaAMinutos(hora);

  if (!fecha || inicio === null) {
    return { ok: false, mensaje: 'Selecciona la fecha y la hora de la cita.', cuposRestantes: 0 };
  }

  const tiposNuevos = tiposDeActividades(actividades);
  const duracion = duracionDada ?? duracionDeActividades(actividades, config);

  const resultado = evaluarHorario({
    ocupadas: citasQueOcupan(citas, fecha, config, excluirCitaId),
    fecha,
    inicio,
    duracion,
    tiposNuevos,
    config,
    ahora,
  });

  return {
    ok: resultado.valido,
    mensaje: resultado.valido ? '' : mensajeDe(resultado, { duracion, tiposNuevos, config }),
    cuposRestantes: resultado.cuposRestantes,
    duracion,
  };
}

/**
 * Horarios del día cada `intervaloMinutos`, con su estado:
 * { hora: '09:15', estado: 'libre' | 'ultimo' | 'lleno' | 'no_disponible',
 *   cuposRestantes, fin: '09:45' }
 */
export function horariosDelDia({
  citas,
  fecha,
  actividades,
  config = construirConfiguracion(),
  excluirCitaId = null,
  ahora = new Date(),
}) {
  const duracion = duracionDeActividades(actividades, config);
  const tiposNuevos = tiposDeActividades(actividades);
  const ocupadas = citasQueOcupan(citas, fecha, config, excluirCitaId);
  const apertura = horaAMinutos(config.horaApertura);
  const cierre = horaAMinutos(config.horaCierre);
  const lista = [];

  for (let inicio = apertura; inicio < cierre; inicio += config.intervaloMinutos) {
    const resultado = evaluarHorario({
      ocupadas,
      fecha,
      inicio,
      duracion,
      tiposNuevos,
      config,
      ahora,
    });

    let estado = 'libre';
    if (resultado.motivo === 'pasado' || resultado.motivo === 'fuera_horario') {
      estado = 'no_disponible';
    } else if (!resultado.valido) {
      estado = 'lleno';
    } else if (resultado.cuposRestantes === 1) {
      estado = 'ultimo';
    }

    lista.push({
      hora: minutosAHora(inicio),
      fin: minutosAHora(inicio + duracion),
      estado,
      cuposRestantes: resultado.cuposRestantes,
    });
  }

  return { duracion, horarios: lista };
}
