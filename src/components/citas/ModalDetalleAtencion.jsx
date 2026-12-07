/**
 * PETCARE - "Ver atención" (Citas): mascota, propietario, consulta
 * inicial y las actividades CON la información realmente registrada
 * en el módulo Actividades (vacuna, medicación, observaciones...).
 * Ya no es una simple lista de actividades vinculadas.
 *
 * actividadIds (opcional): desde una tarjeta de Citas se muestra
 * SOLO lo registrado en la(s) actividad(es) de esa tarjeta, sin
 * listar las demás actividades de la atención.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { obtenerDetalleAtencionCitaControlador } from '../../controllers/citas/citasControlador';
import DatosRegistradosActividad from '../actividades/DatosRegistradosActividad';

const C = {
  primario: '#12665E',
  claro: '#E8F5F1',
  titulo: '#153A36',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#E1E9E7',
  pendiente: '#B45309',
  completada: '#15803D',
  noRealizada: '#B42318',
};

function fecha(valor) {
  const m = String(valor ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}

function colorEstado(estado) {
  const e = String(estado ?? '').toLowerCase();
  if (e.startsWith('complet')) return C.completada;
  if (e.startsWith('no realiz')) return C.noRealizada;
  return C.pendiente;
}

function Fila({ etiqueta, valor }) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null;

  return (
    <View style={s.fila}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <Text style={s.valor}>{String(valor)}</Text>
    </View>
  );
}

export default function ModalDetalleAtencion({ visible, atencionId, actividadIds = null, onCerrar }) {
  const [detalle, setDetalle] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !atencionId) return undefined;

    let activo = true;
    setCargando(true);
    setError('');
    setDetalle(null);

    obtenerDetalleAtencionCitaControlador(atencionId)
      .then((datos) => activo && setDetalle(datos))
      .catch((e) => activo && setError(e?.message ?? 'No se pudo cargar la atención.'))
      .finally(() => activo && setCargando(false));

    return () => {
      activo = false;
    };
  }, [visible, atencionId]);

  const mascota = detalle?.mascota;
  const propietario = detalle?.propietario;
  const consulta = detalle?.consulta;
  const soloEstas = Array.isArray(actividadIds) && actividadIds.length > 0
    ? new Set(actividadIds.map(Number))
    : null;

  const actividades = (detalle?.actividades ?? []).filter((a) =>
    soloEstas
      ? soloEstas.has(Number(a.actividad_id))
      : String(a.tipo ?? '').toLowerCase() !== 'consulta'
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
      <View style={s.fondo}>
        <View style={s.modal}>
          <View style={s.cabecera}>
            <Text style={s.titulo}>Atención N.º {atencionId}</Text>
            <Pressable onPress={onCerrar} style={s.cerrar} accessibilityLabel="Cerrar">
              <Text style={s.cerrarTexto}>✕</Text>
            </Pressable>
          </View>

          {cargando ? (
            <View style={s.centrado}>
              <ActivityIndicator color={C.primario} />
              <Text style={s.secundario}>Cargando la atención...</Text>
            </View>
          ) : error ? (
            <Text style={s.error}>{error}</Text>
          ) : detalle ? (
            <ScrollView>
              <View style={s.bloque}>
                <Text style={s.subtitulo}>Mascota</Text>
                <Fila etiqueta="Nombre" valor={mascota?.nombre} />
                <Fila
                  etiqueta="Especie / raza"
                  valor={[mascota?.especie, mascota?.raza].filter(Boolean).join(' · ')}
                />
                <Fila etiqueta="Historia clínica" valor={mascota?.numero_historia ?? detalle.numero_historia} />
                <Fila
                  etiqueta="Propietario"
                  valor={[propietario?.nombre, propietario?.apellido].filter(Boolean).join(' ')}
                />
                <Fila etiqueta="Teléfono" valor={propietario?.telefono} />
              </View>

              <View style={s.bloque}>
                <Text style={s.subtitulo}>Atención</Text>
                <Fila etiqueta="Estado" valor={detalle.estado} />
                <Fila etiqueta="Inicio" valor={fecha(detalle.fecha_inicio)} />
                <Fila etiqueta="Motivo de consulta" valor={consulta?.motivo_consulta} />
                <Fila etiqueta="Síntomas" valor={consulta?.sintomas} />
                <Fila etiqueta="Peso" valor={consulta?.peso ? `${consulta.peso} kg` : null} />
                <Fila
                  etiqueta="Temperatura"
                  valor={consulta?.temperatura ? `${consulta.temperatura} °C` : null}
                />
                <Fila etiqueta="Prediagnóstico / observaciones" valor={detalle.observaciones} />
              </View>

              <View style={s.bloque}>
                <Text style={s.subtitulo}>
                  {soloEstas
                    ? actividades.length === 1
                      ? 'Lo registrado en esta actividad'
                      : 'Lo registrado en estas actividades'
                    : 'Actividades registradas'}
                </Text>
                {actividades.length === 0 ? (
                  <Text style={s.secundario}>Sin actividades registradas.</Text>
                ) : (
                  actividades.map((a) => (
                    <View key={a.actividad_id} style={s.actividad}>
                      <View style={s.actividadCabecera}>
                        <Text style={[s.valor, { flex: 1 }]}>{a.tipo ?? 'Actividad'}</Text>
                        <Text style={[s.estado, { color: colorEstado(a.estado) }]}>
                          {a.estado ?? 'Pendiente'}
                        </Text>
                      </View>
                      <Text style={s.secundario}>Registrada: {fecha(a.fecha_registro)}</Text>
                      <Fila etiqueta="Observaciones" valor={a.observaciones} />
                      <Fila etiqueta="Motivo de no realización" valor={a.motivo_no_realizada} />
                      <DatosRegistradosActividad actividad={a} />
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          ) : null}

          <Pressable style={s.boton} onPress={onCerrar}>
            <Text style={s.botonTexto}>Cerrar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titulo: {
    color: C.titulo,
    fontSize: 19,
    fontWeight: '800',
  },
  cerrar: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: C.claro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cerrarTexto: {
    color: C.primario,
    fontWeight: '800',
  },
  centrado: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  bloque: {
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
  },
  subtitulo: {
    color: C.primario,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 6,
  },
  fila: {
    marginTop: 6,
  },
  etiqueta: {
    color: C.secundario,
    fontSize: 11,
    fontWeight: '700',
  },
  valor: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '600',
  },
  secundario: {
    color: C.secundario,
    fontSize: 12,
  },
  actividad: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F0F4F3',
  },
  actividadCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  estado: {
    fontSize: 12,
    fontWeight: '800',
  },
  error: {
    color: C.noRealizada,
    paddingVertical: 16,
  },
  boton: {
    marginTop: 14,
    backgroundColor: C.primario,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  botonTexto: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
