/**
 * PETCARE - Colores y etiqueta del estado de una evolución.
 * Favorable (verde), Estable (azul), Desfavorable (rojo).
 * Se usan en el formulario, Seguimiento y el detalle de atención.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export const ESTILO_ESTADO_EVOLUCION = {
  favorable: { etiqueta: 'Favorable', color: '#15803D', fondo: '#DCFCE7' },
  estable: { etiqueta: 'Estable', color: '#2563EB', fondo: '#DBEAFE' },
  // Rojo anaranjado (pedido: verde / azul / rojo-naranja).
  desfavorable: { etiqueta: 'Desfavorable', color: '#E0481C', fondo: '#FFEDE5' },
};

export function estiloEstadoEvolucion(estado) {
  return (
    ESTILO_ESTADO_EVOLUCION[String(estado ?? '').toLowerCase()] ?? {
      etiqueta: estado || 'Sin estado',
      color: '#64748B',
      fondo: '#F1F5F9',
    }
  );
}

export function EtiquetaEvolucion({ estado }) {
  const e = estiloEstadoEvolucion(estado);

  return (
    <View style={[s.etiqueta, { backgroundColor: e.fondo }]}>
      <Text style={[s.texto, { color: e.color }]}>{e.etiqueta}</Text>
    </View>
  );
}

export function PuntoEvolucion({ estado, tamano = 12 }) {
  return (
    <View
      style={{
        width: tamano,
        height: tamano,
        borderRadius: tamano / 2,
        backgroundColor: estiloEstadoEvolucion(estado).color,
      }}
    />
  );
}

/** "2026-11-30T15:20" -> "30/11/2026 · 15:20" */
export function fechaEvolucion(valor) {
  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) return '';

  const dd = String(fecha.getDate()).padStart(2, '0');
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const hh = String(fecha.getHours()).padStart(2, '0');
  const mi = String(fecha.getMinutes()).padStart(2, '0');

  return `${dd}/${mm}/${fecha.getFullYear()} · ${hh}:${mi}`;
}

const s = StyleSheet.create({
  etiqueta: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  texto: { fontSize: 11, fontWeight: '800' },
});
