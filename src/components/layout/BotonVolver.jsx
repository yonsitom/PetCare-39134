/**
 * ============================================================
 * PETCARE - BOTÓN "VOLVER" (ÚNICO PARA TODA LA APP)
 * ============================================================
 *
 * Todas las flechas de volver usan este componente: mismo ícono
 * (‹), tamaño (40 x 40), color, borde y área táctil. Va a la
 * izquierda del título de la pantalla.
 *
 *   <BotonVolver onPress={volver} />
 *   <BotonVolver onPress={volver} disabled={guardando} />
 *
 * No recibe estilos externos a propósito: así ninguna pantalla
 * puede cambiar su apariencia.
 * ============================================================
 */
import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

export const TAMANO_BOTON_VOLVER = 40;

export default function BotonVolver({
  onPress,
  disabled = false,
  accessibilityLabel = 'Volver',
}) {
  return (
    <TouchableOpacity
      style={[estilos.boton, disabled && estilos.deshabilitado]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      // Área táctil de 56 x 56 aunque el botón mida 40 x 40.
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Text style={estilos.icono} allowFontScaling={false}>
        ‹
      </Text>
    </TouchableOpacity>
  );
}

const estilos = StyleSheet.create({
  boton: {
    width: TAMANO_BOTON_VOLVER,
    height: TAMANO_BOTON_VOLVER,
    flexShrink: 0,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  deshabilitado: {
    opacity: 0.5,
  },
  icono: {
    color: '#12665E',
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '600',
    marginTop: -3,
    includeFontPadding: false,
  },
});
