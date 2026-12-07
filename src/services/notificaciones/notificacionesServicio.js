import { createLogger } from '../../utils/logger';
const log = createLogger('src/services/notificaciones/notificacionesServicio.js');
/**
 * ============================================================
 * PETCARE - NOTIFICACIONES LOCALES
 * ============================================================
 *
 * Programa un aviso en el celular DOS HORAS ANTES de que
 * venza cada actividad o cita.
 *
 * Son notificaciones LOCALES (las agenda el propio celular con
 * expo-notifications); no necesitan servidor ni cuenta de push,
 * así que funcionan también en Expo Go.
 *
 * Uso:
 *   import { sincronizarRecordatorios } from '.../notificacionesServicio';
 *   await sincronizarRecordatorios(proximasActividades);
 *
 * Reglas:
 * - El aviso se calcula como (fecha/hora del evento - 2 h).
 * - Si faltan menos de 2 h, el aviso es casi inmediato (+10 s).
 * - Si el evento ya pasó, no se agenda.
 * - En web no hay notificaciones locales: la función no hace nada.
 * ============================================================
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Minutos de anticipación del aviso.
const HORAS_ANTES = 2;
const MS_ANTES = HORAS_ANTES * 60 * 60 * 1000;

let Notifications = null;
let soporteVerificado = false;
let haySoporte = false;

// Carga perezosa: si el paquete no está instalado, el módulo
// no revienta; simplemente no se programan avisos.
function obtenerNotifications() {
  if (Notifications !== null) return Notifications;

  try {
    // eslint-disable-next-line global-require
    Notifications = require('expo-notifications');
  } catch (error) {
    log.warn(
      'expo-notifications no está instalado; los recordatorios se omiten.'
    );
    Notifications = false;
  }

  return Notifications;
}

/**
 * ¿Se pueden usar notificaciones locales en este entorno?
 * No en web y no en el cliente de Expo Go a partir de SDK 53
 * para push remoto; las locales siguen funcionando, pero se
 * comprueba el permiso igual.
 */
export async function soporteNotificaciones() {
  if (soporteVerificado) return haySoporte;

  soporteVerificado = true;

  if (Platform.OS === 'web') {
    haySoporte = false;
    return false;
  }

  const N = obtenerNotifications();

  haySoporte = Boolean(N);
  return haySoporte;
}

/**
 * Pide permiso para enviar notificaciones (una sola vez).
 * Devuelve true si quedó concedido.
 */
export async function solicitarPermisoNotificaciones() {
  const N = obtenerNotifications();

  if (!N || Platform.OS === 'web') return false;

  try {
    const actual = await N.getPermissionsAsync();

    if (actual.granted) return true;

    const solicitado = await N.requestPermissionsAsync();

    return Boolean(solicitado.granted);
  } catch (error) {
    log.warn(
      'No se pudo solicitar el permiso de notificaciones:',
      error?.message ?? error
    );
    return false;
  }
}

/**
 * Combina una fecha (YYYY-MM-DD) y una hora (HH:MM[:SS])
 * en un objeto Date local. Si no hay hora, usa las 09:00.
 */
function construirFechaEvento(fecha, hora) {
  if (!fecha) return null;

  const partesFecha = String(fecha).slice(0, 10).split('-');

  if (partesFecha.length !== 3) return null;

  const [anio, mes, dia] = partesFecha.map(Number);

  let horas = 9;
  let minutos = 0;

  if (hora) {
    const partesHora = String(hora).split(':');
    horas = Number(partesHora[0] ?? 9);
    minutos = Number(partesHora[1] ?? 0);
  }

  const resultado = new Date(anio, mes - 1, dia, horas, minutos, 0, 0);

  return Number.isNaN(resultado.getTime()) ? null : resultado;
}

function nombreActividad(actividad) {
  return (
    actividad?.tipo ||
    actividad?.tipos_actividad?.nombre ||
    'Actividad veterinaria'
  );
}

function nombreMascota(actividad) {
  return (
    actividad?.atencion?.mascota?.nombre ||
    actividad?.mascota?.nombre ||
    'una mascota'
  );
}

/**
 * Programa (o reprograma) los recordatorios de una lista de
 * actividades próximas. Cancela primero los recordatorios
 * anteriores de PetCare para no duplicarlos.
 *
 * @param {Array} actividades Lista de "próximas actividades".
 *   Cada una trae su cita (fecha_programada y hora_cita);
 *   las que no tienen cita no generan aviso.
 * @returns {Promise<number>} cuántos recordatorios se agendaron.
 */
export async function sincronizarRecordatorios(actividades = []) {
  const N = obtenerNotifications();

  if (!N || Platform.OS === 'web') return 0;

  const permiso = await solicitarPermisoNotificaciones();

  if (!permiso) return 0;

  // Canal de Android (obligatorio para que se muestre).
  try {
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('recordatorios', {
        name: 'Recordatorios de actividades',
        importance: N.AndroidImportance.DEFAULT,
      });
    }
  } catch (error) {
    log.warn('No se pudo crear el canal de notificaciones:', error?.message);
  }

  // Cancelar los recordatorios anteriores de PetCare.
  try {
    const programadas = await N.getAllScheduledNotificationsAsync();

    await Promise.all(
      programadas
        .filter((n) => n?.content?.data?.petcare === true)
        .map((n) => N.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch (error) {
    log.warn('No se pudieron limpiar los recordatorios:', error?.message);
  }

  const ahora = Date.now();
  let agendados = 0;

  for (const actividad of actividades) {
    // El evento es la cita de la actividad (las actividades ya no
    // tienen fecha propia). Sin cita, no hay aviso.
    const cita = actividad?.cita ?? null;

    if (!cita) continue;

    const fechaEvento = construirFechaEvento(cita.fecha_programada, cita.hora_cita);

    if (!fechaEvento) continue;

    let msDisparo = fechaEvento.getTime() - MS_ANTES;

    // El evento ya pasó: no se agenda.
    if (fechaEvento.getTime() <= ahora) continue;

    // Falta menos de 2 h: avisar enseguida.
    if (msDisparo <= ahora) {
      msDisparo = ahora + 10 * 1000;
    }

    const segundos = Math.max(1, Math.round((msDisparo - ahora) / 1000));

    try {
      await N.scheduleNotificationAsync({
        content: {
          title: 'Cita próxima',
          body: `${nombreActividad(actividad)} de ${nombreMascota(
            actividad
          )} vence en ${HORAS_ANTES} horas.`,
          data: {
            petcare: true,
            actividad_id: actividad?.actividad_id ?? null,
            cita_id: cita?.cita_id ?? null,
          },
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes?.TIME_INTERVAL ?? 'timeInterval',
          seconds: segundos,
        },
      });

      agendados += 1;
    } catch (error) {
      log.warn(
        'No se pudo agendar un recordatorio:',
        error?.message ?? error
      );
    }
  }

  return agendados;
}

/**
 * Indica si la app corre dentro de Expo Go (útil para avisar
 * que, en algunos casos, conviene una build de desarrollo).
 */
export function esExpoGo() {
  return Constants.appOwnership === 'expo';
}
