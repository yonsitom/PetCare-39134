/**
 * ============================================================
 * PETCARE - CAMPO "FECHA" CON SELECTOR NATIVO COMPACTO
 * ============================================================
 *
 * - Android: abre el diálogo nativo de fecha.
 * - iOS: selector nativo compacto (display="compact").
 * - Web: <input type="date"> del navegador (el selector nativo
 *   de React Native no existe en web).
 *
 * valor / onCambiar usan "AAAA-MM-DD". `minimo` (AAAA-MM-DD)
 * impide elegir fechas anteriores.
 * ============================================================
 */

import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

const C = {
  primario: '#12665E',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#DCE6E4',
};

function aISO(fecha) {
  return [
    fecha.getFullYear(),
    String(fecha.getMonth() + 1).padStart(2, '0'),
    String(fecha.getDate()).padStart(2, '0'),
  ].join('-');
}

function aFecha(iso) {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

export function formatearFechaLarga(iso) {
  const fecha = aFecha(iso);

  if (!fecha) return '';

  return fecha.toLocaleDateString('es-PE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function CampoFechaNativo({
  etiqueta = 'Fecha',
  valor,
  onCambiar,
  minimo,
  placeholder = 'Elegir fecha',
  deshabilitado = false,
}) {
  const [abierto, setAbierto] = useState(false);
  const fechaMinima = aFecha(minimo) ?? undefined;
  const fechaActual = aFecha(valor) ?? fechaMinima ?? new Date();

  // ---------- WEB ----------
  if (Platform.OS === 'web') {
    return (
      <View style={s.contenedor}>
        <Text style={s.etiqueta}>{etiqueta}</Text>
        <View style={[s.campo, deshabilitado && s.deshabilitado]}>
          <Text style={s.icono}>📅</Text>
          {React.createElement('input', {
            type: 'date',
            value: valor || '',
            min: minimo || undefined,
            disabled: deshabilitado,
            onChange: (evento) => onCambiar?.(evento.target.value),
            style: {
              flex: 1,
              border: 'none',
              outline: 'none',
              fontSize: 15,
              color: C.texto,
              background: 'transparent',
              fontFamily: 'inherit',
              minHeight: 40,
            },
            'aria-label': etiqueta,
          })}
        </View>
      </View>
    );
  }

  const alCambiar = (evento, fecha) => {
    if (Platform.OS === 'android') setAbierto(false);
    if (evento?.type === 'dismissed' || !fecha) return;

    onCambiar?.(aISO(fecha));
  };

  // ---------- iOS: selector nativo compacto, sin hojas extra ----------
  // (display="compact" muestra la fecha y, al tocarla, el calendario
  // nativo; así no se abre un Modal encima del modal de la cita).
  if (Platform.OS === 'ios') {
    return (
      <View style={s.contenedor}>
        <Text style={s.etiqueta}>{etiqueta}</Text>
        <View style={[s.campo, deshabilitado && s.deshabilitado]}>
          <Text style={s.icono}>📅</Text>
          <Text style={[s.texto, !valor && s.placeholder]} numberOfLines={1}>
            {valor ? formatearFechaLarga(valor) : placeholder}
          </Text>
          <DateTimePicker
            value={fechaActual}
            mode="date"
            display="compact"
            locale="es-PE"
            minimumDate={fechaMinima}
            disabled={deshabilitado}
            onChange={alCambiar}
            themeVariant="light"
          />
        </View>
      </View>
    );
  }

  // ---------- ANDROID: diálogo nativo ----------
  return (
    <View style={s.contenedor}>
      <Text style={s.etiqueta}>{etiqueta}</Text>

      <Pressable
        style={[s.campo, deshabilitado && s.deshabilitado]}
        onPress={() => !deshabilitado && setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${formatearFechaLarga(valor) || 'sin elegir'}`}
      >
        <Text style={s.icono}>📅</Text>
        <Text style={[s.texto, !valor && s.placeholder]}>
          {formatearFechaLarga(valor) || placeholder}
        </Text>
        <Text style={s.flecha}>⌄</Text>
      </Pressable>

      {abierto && (
        <DateTimePicker
          value={fechaActual}
          mode="date"
          display="default"
          minimumDate={fechaMinima}
          onChange={alCambiar}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { marginBottom: 4 },
  etiqueta: { color: C.texto, fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 12 },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: '#FFFFFF',
  },
  icono: { fontSize: 16 },
  texto: { flex: 1, color: C.texto, fontSize: 15, fontWeight: '600' },
  placeholder: { color: '#8A9693', fontWeight: '400' },
  flecha: { color: C.secundario, fontSize: 18 },
  deshabilitado: { opacity: 0.55 },
});
