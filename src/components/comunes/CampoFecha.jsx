/**
 * PETCARE - Campo de fecha con calendario (Android, iOS y web).
 *
 * Reemplaza al DateTimePicker nativo, que en web no muestra nada.
 * Uso:
 *   <CampoFecha etiqueta="Desde" valor={desde} onCambiar={setDesde}
 *               fechaMaxima={hasta || hoy} />
 */
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import CalendarioCitas from '../citas/CalendarioCitas';

const C = {
  primario: '#12665E',
  claro: '#E8F5F1',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#E1E9E7',
};

export function formatearFechaCorta(iso) {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export default function CampoFecha({
  etiqueta,
  valor,
  onCambiar,
  placeholder = 'Elegir fecha',
  fechaMaxima = null,
  marcarRango = null,
  style,
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <View style={[s.contenedor, style]}>
      {etiqueta ? <Text style={s.etiqueta}>{etiqueta}</Text> : null}

      <Pressable
        style={s.campo}
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta ?? 'Fecha'}: ${formatearFechaCorta(valor) || 'sin elegir'}`}
      >
        <Text style={s.icono}>📅</Text>
        <Text style={[s.texto, !valor && s.placeholder]} numberOfLines={1}>
          {formatearFechaCorta(valor) || placeholder}
        </Text>
        {valor ? (
          <Pressable
            onPress={() => onCambiar?.('')}
            hitSlop={8}
            accessibilityLabel="Borrar fecha"
          >
            <Text style={s.borrar}>×</Text>
          </Pressable>
        ) : null}
      </Pressable>

      <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
        <Pressable style={s.fondo} onPress={() => setAbierto(false)}>
          <Pressable style={s.modal} onPress={() => {}}>
            <Text style={s.titulo}>{etiqueta || 'Elegir fecha'}</Text>

            <CalendarioCitas
              valor={valor}
              permitirPasado
              fechaMaxima={fechaMaxima}
              marcarRango={marcarRango}
              onCambiar={(fecha) => {
                onCambiar?.(fecha);
                setAbierto(false);
              }}
            />

            <View style={s.acciones}>
              <Pressable
                style={s.botonSecundario}
                onPress={() => {
                  onCambiar?.('');
                  setAbierto(false);
                }}
              >
                <Text style={s.textoSecundario}>Quitar fecha</Text>
              </Pressable>
              <Pressable style={s.botonPrincipal} onPress={() => setAbierto(false)}>
                <Text style={s.textoPrincipal}>Cerrar</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: { flex: 1, minWidth: 140 },
  etiqueta: { color: C.texto, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: '#FFFFFF',
  },
  icono: { fontSize: 15 },
  texto: { flex: 1, color: C.texto, fontSize: 14, fontWeight: '600' },
  placeholder: { color: '#8A9693', fontWeight: '400' },
  borrar: { color: C.secundario, fontSize: 20, paddingHorizontal: 2 },
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  titulo: { color: '#153A36', fontSize: 16, fontWeight: '800', marginBottom: 10 },
  acciones: { flexDirection: 'row', gap: 10, marginTop: 12 },
  botonSecundario: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borde,
    paddingVertical: 11,
    alignItems: 'center',
  },
  textoSecundario: { color: C.texto, fontWeight: '700' },
  botonPrincipal: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: C.primario,
    paddingVertical: 11,
    alignItems: 'center',
  },
  textoPrincipal: { color: '#FFFFFF', fontWeight: '800' },
});
