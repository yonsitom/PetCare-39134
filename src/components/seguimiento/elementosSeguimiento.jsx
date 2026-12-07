/**
 * ============================================================
 * PETCARE - ELEMENTOS COMUNES DEL MÓDULO SEGUIMIENTO
 * ============================================================
 *
 * Colores, formatos, insignia de estado, fila "dato" y cabecera
 * con botón volver. Los usan las tres pantallas:
 *   lista de atenciones -> detalle de atención -> detalle de actividad
 * Los estilos son los mismos que ya usaba Seguimiento.
 * ============================================================
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import BotonVolver from '../layout/BotonVolver';

export const C = {
  primario: '#12665E',
  fondo: '#F4F7F7',
  blanco: '#FFFFFF',
  texto: '#203432',
  titulo: '#153A36',
  secundario: '#64748B',
  borde: '#E1E9E7',
  pendiente: '#B7791F',
  completada: '#21865B',
  noRealizada: '#C24141',
  confirmada: '#2563A6',
  cancelada: '#B42318',
};

export function texto(valor) {
  return String(valor ?? '').trim();
}

/** "HC-0001" se muestra tal cual; "0001" se muestra como "HC 0001". */
export function etiquetaHC(valor) {
  const hc = texto(valor);
  if (!hc) return 'HC —';
  return /^hc/i.test(hc) ? hc : `HC ${hc}`;
}

export function primeraRelacion(valor) {
  return Array.isArray(valor) ? valor[0] ?? null : valor ?? null;
}

/** "2026-11-29T10:30" -> "29/11/2026 · 10:30" */
export function fecha(valor, conHora = false) {
  if (!valor) return '';

  const cadena = String(valor);
  const m = cadena.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!m) return cadena;

  let resultado = `${m[3]}/${m[2]}/${m[1]}`;

  if (conHora) {
    const h = cadena.match(/T(\d{2}):(\d{2})/);
    if (h) resultado += ` · ${h[1]}:${h[2]}`;
  }

  return resultado;
}

/** "09:30:00" -> "09:30" */
export function hora(valor) {
  const m = String(valor ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
}

export function nombrePropietario(propietario) {
  return (
    [propietario?.nombre, propietario?.apellido].filter(Boolean).join(' ').trim() ||
    'Propietario no disponible'
  );
}

export function nombreActividad(actividad) {
  return (
    texto(actividad?.tipo) ||
    texto(actividad?.tipos_actividad?.nombre) ||
    'Actividad veterinaria'
  );
}

/** Estado de una cita en palabras del seguimiento. */
export function estadoCita(cita) {
  const valor = texto(cita?.estado).toLowerCase();

  if (valor === 'realizada') return 'Realizada';
  if (valor === 'no realizada') return 'No realizada';
  if (valor === 'cancelada') return 'Cancelada';

  return 'Pendiente';
}

/** ¿La fecha y hora de la cita ya pasaron? */
export function citaVencida(cita, ahora = Date.now()) {
  const m = String(cita?.fecha_programada ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!m) return false;

  const [h, min] = (hora(cita?.hora_cita) || '23:59').split(':').map(Number);
  const fechaCita = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, min);

  return fechaCita.getTime() < ahora;
}

/** Estado de la cita para mostrar: una cita abierta con la fecha
 *  pasada se muestra como "Vencida". */
export function estadoCitaVisible(cita) {
  const estado = estadoCita(cita);

  return estado === 'Pendiente' && citaVencida(cita) ? 'Vencida' : estado;
}

/**
 * Estado de la actividad en el seguimiento (mismas palabras que
 * Citas e Inicio):
 * - Si ya se marcó (desde Citas o desde Inicio), se usa ese
 *   estado: "Completada" se muestra como "Realizada".
 * - Si sigue pendiente, se mira su cita más reciente que siga
 *   abierta: con la fecha pasada es "Vencida"; si no, "Pendiente".
 *   Las citas ya cerradas (Realizada / No realizada / Cancelada) no
 *   cuentan: una actividad REACTIVADA vuelve a verse Pendiente
 *   aunque su cita anterior quedara "No realizada".
 */
export function estadoActividad(actividad) {
  const propio = texto(actividad?.estado).toLowerCase();

  if (['completada', 'completado', 'realizada'].includes(propio)) return 'Realizada';
  if (['no realizada', 'no realizado'].includes(propio)) return 'No realizada';

  const cita = (actividad?.citas ?? []).find(
    (item) => estadoCita(item) === 'Pendiente'
  );

  if (cita) return estadoCitaVisible(cita);

  return texto(actividad?.estado) || 'Pendiente';
}

export function colorEstado(estado) {
  const valor = texto(estado).toLowerCase();

  if (['completada', 'completado', 'finalizada', 'finalizado', 'realizada'].includes(valor)) {
    return C.completada;
  }
  if (['no realizada', 'no realizado'].includes(valor)) return C.noRealizada;
  if (['cancelada', 'cancelado', 'vencida', 'vencido'].includes(valor)) return C.cancelada;
  if (['confirmada', 'confirmado'].includes(valor)) return C.confirmada;

  return C.pendiente;
}

export function Estado({ valor }) {
  const color = colorEstado(valor);

  return (
    <View style={es.estado(color)}>
      <View style={[es.punto, { backgroundColor: color }]} />
      <Text style={[es.estadoTexto, { color }]} numberOfLines={1}>
        {valor || 'Pendiente'}
      </Text>
    </View>
  );
}

export function Dato({ etiqueta, valor }) {
  if (valor === null || valor === undefined || texto(valor) === '') return null;

  return (
    <View style={es.dato}>
      <Text style={es.datoEtiqueta}>{etiqueta}</Text>
      <Text style={es.datoValor}>{String(valor)}</Text>
    </View>
  );
}

/** Título de la pantalla con su botón volver. */
export function CabeceraSeguimiento({ titulo, subtitulo, onVolver }) {
  return (
    <View style={es.cabecera}>
      <BotonVolver onPress={onVolver} />

      <View style={{ flex: 1 }}>
        <Text style={es.titulo}>{titulo}</Text>
        {!!subtitulo && <Text style={es.subtitulo}>{subtitulo}</Text>}
      </View>
    </View>
  );
}

/** Mensaje claro cuando una sección no tiene datos. */
export function SinDatos({ mensaje }) {
  return <Text style={es.sinDatos}>{mensaje}</Text>;
}

const base = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: C.fondo },
  scroll: { flex: 1 },
  contenido: { padding: 16, paddingTop: 18, paddingBottom: 30 },

  cabecera: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  botonVolver: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  flechaVolver: { color: C.primario, fontSize: 27, fontWeight: '700', lineHeight: 31 },
  titulo: { color: C.titulo, fontSize: 22, fontWeight: '800' },
  subtitulo: { color: C.secundario, fontSize: 12, lineHeight: 18, marginTop: 3 },

  tarjeta: {
    backgroundColor: C.blanco,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 15,
    marginBottom: 13,
  },
  tituloSeccion: { color: C.texto, fontSize: 14, fontWeight: '800', marginBottom: 6 },
  tituloLista: { color: C.texto, fontSize: 16, fontWeight: '800', flex: 1 },
  encabezadoLista: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 10,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nombre: { color: C.texto, fontSize: 14, fontWeight: '800' },
  secundario: { color: C.secundario, fontSize: 12, marginTop: 3 },

  dato: { marginTop: 9 },
  datoEtiqueta: { color: C.secundario, fontSize: 11, fontWeight: '700' },
  datoValor: { color: C.texto, fontSize: 13, fontWeight: '600', marginTop: 2 },

  punto: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  estadoTexto: { fontSize: 10, fontWeight: '800', flexShrink: 1 },

  motivo: {
    backgroundColor: '#F0F8F6',
    borderLeftWidth: 3,
    borderLeftColor: C.primario,
    borderRadius: 7,
    padding: 10,
    marginTop: 10,
  },
  motivoEtiqueta: { color: C.primario, fontSize: 10, fontWeight: '800' },
  motivoTexto: { color: C.texto, fontSize: 12, lineHeight: 17, marginTop: 3 },

  subtarjeta: {
    backgroundColor: '#F8FAFA',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E9EFF0',
    padding: 11,
    marginTop: 9,
  },

  botonDetalle: {
    alignSelf: 'flex-start',
    marginTop: 11,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#E8F5F1',
  },
  botonDetalleTexto: { color: C.primario, fontSize: 12, fontWeight: '800' },

  boton: {
    minHeight: 46,
    backgroundColor: C.primario,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    gap: 8,
  },
  botonTexto: { color: C.blanco, fontSize: 13, fontWeight: '800' },
  deshabilitado: { opacity: 0.6 },

  sinDatos: { color: C.secundario, fontSize: 12, fontStyle: 'italic', marginTop: 6 },
  centrado: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  tarjetaError: {
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#F0CACA',
    padding: 16,
    marginTop: 6,
  },
  errorTitulo: { color: C.noRealizada, fontSize: 14, fontWeight: '800' },
  error: { color: C.noRealizada, fontSize: 12, marginTop: 6 },
});

export const es = {
  ...base,
  estado: (color) => ({
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: 130,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: `${color}18`,
  }),
};

// ------------------------------------------------------------
// Rediseño de Seguimiento: avatar de mascota y contadores.
// (La tabla mascotas no guarda foto: se usa un avatar por especie.)
// ------------------------------------------------------------

export function emojiEspecie(especie) {
  const valor = texto(especie).toLowerCase();

  if (valor.startsWith('perr') || valor.includes('can')) return '🐶';
  if (valor.startsWith('gat') || valor.includes('fel')) return '🐱';
  if (valor.includes('conej')) return '🐰';
  if (valor.includes('ave') || valor.includes('loro') || valor.includes('pájar')) return '🐦';
  if (valor.includes('hámster') || valor.includes('hamster') || valor.includes('cuy')) return '🐹';

  return '🐾';
}

export function AvatarMascota({ especie, tamano = 48 }) {
  return (
    <View
      style={[
        avatarEstilos.avatar,
        { width: tamano, height: tamano, borderRadius: tamano / 2.6 },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={{ fontSize: tamano * 0.5 }}>{emojiEspecie(especie)}</Text>
    </View>
  );
}

/** Tarjeta pequeña con un número grande (contadores). */
export function Contador({ valor, etiqueta, color = C.primario }) {
  return (
    <View style={avatarEstilos.contador}>
      <Text style={[avatarEstilos.contadorValor, { color }]}>{valor}</Text>
      <Text style={avatarEstilos.contadorEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

/** "ATN-0012" a partir del número de la atención. */
export function codigoAtencion(atencionId) {
  return `ATN-${String(atencionId ?? '').padStart(4, '0')}`;
}

const avatarEstilos = StyleSheet.create({
  avatar: { backgroundColor: '#DDF2ED', alignItems: 'center', justifyContent: 'center' },
  contador: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.borde,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  contadorValor: { fontSize: 24, fontWeight: '900' },
  contadorEtiqueta: { color: C.secundario, fontSize: 11, fontWeight: '700', marginTop: 2, textAlign: 'center' },
});
