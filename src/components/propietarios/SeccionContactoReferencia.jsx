/**
 * ============================================================
 * PETCARE - SECCIÓN "CONTACTO DE REFERENCIA" (registro y edición)
 * ============================================================
 *
 * Checkbox «¿Desea agregar un contacto de referencia?» (desmarcado
 * al inicio). Al marcarlo se despliegan:
 *   - Nombres y apellidos (obligatorio)
 *   - Parentesco o relación (Familiar, Amigo, Pareja, Vecino, Otro)
 *   - Número de celular (obligatorio, 9 dígitos y empieza con 9)
 *   - Correo electrónico (opcional; se valida solo si se escribe)
 * Al desmarcarlo, el formulario padre oculta y limpia los campos.
 *
 * Componente solo de presentación: el estado lo maneja
 * RegistrarPropietario y la validación el servicio.
 * ============================================================
 */

import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const C = {
  primario: '#187C72',
  texto: '#253746',
  secundario: '#64748B',
  borde: '#DCE4E8',
  error: '#C62828',
  fondoError: '#FFF1F0',
  claro: '#E8F5F1',
};

function Etiqueta({ texto, obligatorio }) {
  return (
    <Text style={s.etiqueta}>
      {texto}
      {obligatorio ? <Text style={s.asterisco}> *</Text> : null}
    </Text>
  );
}

function MensajeError({ mensaje }) {
  return mensaje ? <Text style={s.textoError}>{mensaje}</Text> : null;
}

export default function SeccionContactoReferencia({
  activo = false,
  onCambiarActivo,
  contacto = {},
  onCambiarCampo,
  errores = {},
  parentescos = [],
  deshabilitado = false,
  textoCheckbox = '¿Desea agregar un contacto de referencia?',
}) {
  const campo = (nombre, extra = {}) => ({
    value: String(contacto[nombre] ?? ''),
    onChangeText: (valor) => onCambiarCampo?.(nombre, valor),
    editable: !deshabilitado,
    placeholderTextColor: '#94A3B8',
    style: [s.campo, errores[nombre] && s.campoError],
    ...extra,
  });

  return (
    <View style={s.contenedor}>
      <Pressable
        style={s.filaCheckbox}
        onPress={() => !deshabilitado && onCambiarActivo?.(!activo)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: activo, disabled: deshabilitado }}
        accessibilityLabel={textoCheckbox}
        hitSlop={6}
      >
        <View style={[s.caja, activo && s.cajaMarcada]}>
          {activo ? <Text style={s.check}>✓</Text> : null}
        </View>
        <Text style={s.textoCheckbox}>{textoCheckbox}</Text>
      </Pressable>

      {activo ? (
        <View style={s.panel}>
          <Text style={s.titulo}>Contacto de referencia</Text>
          <Text style={s.ayuda}>
            Persona a la que se puede llamar si no se ubica al propietario.
          </Text>

          <View style={s.grupo}>
            <Etiqueta texto="Nombres y apellidos" obligatorio />
            <TextInput
              {...campo('nombres_apellidos', {
                placeholder: 'Ej.: María López Ramos',
                autoCapitalize: 'words',
                maxLength: 120,
                accessibilityLabel: 'Nombres y apellidos del contacto',
              })}
            />
            <MensajeError mensaje={errores.nombres_apellidos} />
          </View>

          <View style={s.grupo}>
            <Etiqueta texto="Parentesco o relación" obligatorio />
            <View style={s.chips} accessibilityRole="radiogroup">
              {parentescos.map((opcion) => {
                const elegido = contacto.parentesco === opcion;

                return (
                  <Pressable
                    key={opcion}
                    style={[s.chip, elegido && s.chipElegido]}
                    onPress={() => !deshabilitado && onCambiarCampo?.('parentesco', opcion)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: elegido }}
                  >
                    <Text style={[s.chipTexto, elegido && s.chipTextoElegido]}>{opcion}</Text>
                  </Pressable>
                );
              })}
            </View>
            <MensajeError mensaje={errores.parentesco} />
          </View>

          <View style={s.grupo}>
            <Etiqueta texto="Número de celular" obligatorio />
            <TextInput
              {...campo('celular', {
                placeholder: 'Celular de 9 dígitos',
                keyboardType: 'phone-pad',
                maxLength: 9,
                accessibilityLabel: 'Celular del contacto',
              })}
            />
            <MensajeError mensaje={errores.celular} />
          </View>

          <View style={[s.grupo, { marginBottom: 4 }]}>
            <Etiqueta texto="Correo electrónico (opcional)" />
            <TextInput
              {...campo('correo', {
                placeholder: 'ejemplo@correo.com',
                keyboardType: 'email-address',
                autoCapitalize: 'none',
                autoCorrect: false,
                maxLength: 120,
                accessibilityLabel: 'Correo del contacto',
              })}
            />
            <MensajeError mensaje={errores.correo} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { marginTop: 2, marginBottom: 18 },
  filaCheckbox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  caja: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.primario,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cajaMarcada: { backgroundColor: C.primario },
  check: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', lineHeight: 16 },
  textoCheckbox: { flex: 1, color: C.texto, fontSize: 14, fontWeight: '600' },
  panel: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 12,
    padding: 14,
    backgroundColor: '#FAFCFC',
  },
  titulo: { color: C.texto, fontSize: 15, fontWeight: '700' },
  ayuda: { color: C.secundario, fontSize: 12, lineHeight: 17, marginTop: 3, marginBottom: 12 },
  grupo: { marginBottom: 14 },
  etiqueta: { fontSize: 14, fontWeight: '600', color: C.texto, marginBottom: 8 },
  asterisco: { color: C.error },
  campo: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: C.texto,
    fontSize: 14,
  },
  campoError: { borderColor: C.error, backgroundColor: C.fondoError },
  textoError: { color: C.error, fontSize: 12, marginTop: 6, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: '#FFFFFF',
  },
  chipElegido: { backgroundColor: C.primario, borderColor: C.primario },
  chipTexto: { color: C.texto, fontSize: 13, fontWeight: '600' },
  chipTextoElegido: { color: '#FFFFFF' },
});
