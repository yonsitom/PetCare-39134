/**
 * ============================================================
 * PETCARE - INICIO: MODAL DE UNA ACTIVIDAD PROGRAMADA
 * ============================================================
 *
 * Se abre al presionar una tarjeta de "Próximas actividades".
 * La actividad ya está programada (tiene cita), así que no se
 * envía a "Programar cita": aquí se marca como realizada o no.
 *
 * - Título "Actividad vencida" si la fecha de la cita ya pasó;
 *   si no, "Actividad programada".
 * - Datos: mascota, actividad y fecha de la cita.
 * - "Marcar como no realizada" pide el motivo (lo exige Citas).
 * - Mientras guarda, los botones se bloquean; si falla, el error
 *   se muestra en el mismo modal.
 * ============================================================
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const C = {
  primario: '#0D9488',
  primarioOscuro: '#115E59',
  texto: '#243746',
  secundario: '#718096',
  borde: '#D9EDE8',
  rojo: '#DC2626',
  rojoClaro: '#FEE2E2',
  verde: '#15803D',
  verdeClaro: '#DCFCE7',
};

function Fila({ etiqueta, valor }) {
  if (!valor) return null;

  return (
    <View style={s.fila}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <Text style={s.valor}>{valor}</Text>
    </View>
  );
}

export default function ModalActividadInicio({
  visible,
  vencida = false,
  mascota,
  actividad,
  fechaCita,
  onCerrar,
  onMarcar, // async (estado: 'Realizada' | 'No realizada', motivo) => void
}) {
  const [paso, setPaso] = useState('opciones'); // 'opciones' | 'motivo'
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  // Cada vez que se abre, empieza limpio.
  useEffect(() => {
    if (visible) {
      setPaso('opciones');
      setMotivo('');
      setError('');
      setGuardando(false);
    }
  }, [visible]);

  async function marcar(estado) {
    if (guardando) return;

    if (estado === 'No realizada' && !motivo.trim()) {
      setError('Escribe el motivo por el que no se realizó.');
      return;
    }

    setGuardando(true);
    setError('');

    try {
      await onMarcar?.(estado, motivo.trim());
    } catch (e) {
      setError(e?.message || 'No se pudo actualizar la actividad.');
      setGuardando(false);
    }
  }

  const cerrar = () => {
    if (!guardando) onCerrar?.();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cerrar}>
      <View style={s.fondo}>
        <View style={s.caja} accessibilityViewIsModal>
          <View style={[s.icono, vencida ? s.iconoVencida : s.iconoProgramada]}>
            <Text style={[s.iconoTexto, { color: vencida ? C.rojo : C.primario }]}>
              {vencida ? '!' : '◷'}
            </Text>
          </View>

          <Text style={s.titulo}>
            {vencida ? 'Actividad vencida' : 'Actividad programada'}
          </Text>

          {vencida ? (
            <Text style={s.descripcion}>
              La fecha de la cita ya pasó. Indica si la actividad se realizó.
            </Text>
          ) : null}

          <View style={s.datos}>
            <Fila etiqueta="Mascota" valor={mascota} />
            <Fila etiqueta="Actividad" valor={actividad} />
            <Fila etiqueta="Fecha de la cita" valor={fechaCita} />
          </View>

          {paso === 'motivo' ? (
            <>
              <Text style={s.etiquetaMotivo}>Motivo por el que no se realizó</Text>
              <TextInput
                style={s.input}
                value={motivo}
                onChangeText={setMotivo}
                placeholder="Ej.: el propietario no asistió"
                placeholderTextColor="#94A3B8"
                multiline
                editable={!guardando}
                autoFocus
              />
            </>
          ) : null}

          {error ? <Text style={s.error}>{error}</Text> : null}

          {guardando ? (
            <View style={s.guardando}>
              <ActivityIndicator color={C.primario} />
              <Text style={s.descripcion}>Actualizando la actividad...</Text>
            </View>
          ) : paso === 'opciones' ? (
            <View style={s.botones}>
              <Pressable
                style={[s.boton, s.botonRealizada]}
                onPress={() => marcar('Realizada')}
                accessibilityRole="button"
              >
                <Text style={s.botonTexto}>Marcar como realizada</Text>
              </Pressable>

              <Pressable
                style={[s.boton, s.botonNoRealizada]}
                onPress={() => {
                  setError('');
                  setPaso('motivo');
                }}
                accessibilityRole="button"
              >
                <Text style={[s.botonTexto, { color: C.rojo }]}>Marcar como no realizada</Text>
              </Pressable>

              <Pressable style={s.botonCerrar} onPress={cerrar} accessibilityRole="button">
                <Text style={s.botonCerrarTexto}>Cerrar</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.botones}>
              <Pressable
                style={[s.boton, s.botonConfirmarNo]}
                onPress={() => marcar('No realizada')}
                accessibilityRole="button"
              >
                <Text style={s.botonTexto}>Confirmar no realizada</Text>
              </Pressable>

              <Pressable
                style={s.botonCerrar}
                onPress={() => {
                  setError('');
                  setPaso('opciones');
                }}
                accessibilityRole="button"
              >
                <Text style={s.botonCerrarTexto}>Volver</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  caja: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 22,
  },
  icono: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 10,
  },
  iconoVencida: { backgroundColor: C.rojoClaro },
  iconoProgramada: { backgroundColor: '#CCFBF1' },
  iconoTexto: { fontSize: 24, fontWeight: '900' },
  titulo: { color: C.texto, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  descripcion: { color: C.secundario, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  datos: {
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  fila: { marginTop: 4, marginBottom: 4 },
  etiqueta: { color: C.secundario, fontSize: 11, fontWeight: '700' },
  valor: { color: C.texto, fontSize: 14, fontWeight: '700', marginTop: 1 },
  etiquetaMotivo: { color: C.texto, fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  input: {
    minHeight: 70,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 10,
    padding: 10,
    color: C.texto,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  error: { color: C.rojo, fontSize: 13, marginTop: 10, textAlign: 'center' },
  guardando: { alignItems: 'center', gap: 6, marginTop: 16 },
  botones: { marginTop: 16, gap: 10 },
  boton: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  botonRealizada: { backgroundColor: C.verde },
  botonNoRealizada: { backgroundColor: C.rojoClaro },
  botonConfirmarNo: { backgroundColor: C.rojo },
  botonTexto: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  botonCerrar: { alignItems: 'center', paddingVertical: 8 },
  botonCerrarTexto: { color: C.secundario, fontSize: 14, fontWeight: '700' },
});
