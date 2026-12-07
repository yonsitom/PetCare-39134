/**
 * PETCARE - Línea de tiempo "Evolución posterior".
 * Cada evolución: punto de color, fecha, etiqueta de estado,
 * observación, recomendaciones y la actividad que la originó.
 * La usan el detalle de atención y Seguimiento.
 * Si la evolución trae `cita` (Seguimiento), se muestra la cita en
 * la que se realizó la actividad: fecha, hora, estado y actividad.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  EtiquetaEvolucion,
  PuntoEvolucion,
  estiloEstadoEvolucion,
  fechaEvolucion,
} from './estadosEvolucion';

function fechaCita(valor) {
  const m = String(valor ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
}

function horaCita(valor) {
  const m = String(valor ?? '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

function CitaEvolucion({ cita, actividad }) {
  return (
    <View style={s.cita}>
      <Text style={s.citaTitulo}>📅 Cita</Text>
      {cita ? (
        <>
          <Text style={s.citaTexto}>
            {[fechaCita(cita.fecha_programada), horaCita(cita.hora_cita)].filter(Boolean).join(' · ') ||
              'Sin fecha'}
          </Text>
          <Text style={s.citaTexto}>
            Estado de la cita: <Text style={s.citaValor}>{cita.estado || 'Sin estado'}</Text>
          </Text>
        </>
      ) : (
        <Text style={s.citaTexto}>Sin cita registrada (actividad realizada el mismo día).</Text>
      )}
      {actividad?.tipo ? (
        <Text style={s.citaTexto}>
          Actividad: <Text style={s.citaValor}>{actividad.tipo}</Text>
        </Text>
      ) : null}
    </View>
  );
}

export default function LineaTiempoEvolucion({ evoluciones = [], compacta = false, mostrarCita = false }) {
  return (
    <View>
      {evoluciones.map((evolucion, indice) => {
        const ultima = indice === evoluciones.length - 1;

        return (
          <View key={String(evolucion.id ?? indice)} style={s.fila}>
            <View style={s.columnaLinea}>
              <PuntoEvolucion estado={evolucion.estado} />
              {!ultima ? (
                <View
                  style={[
                    s.linea,
                    { backgroundColor: `${estiloEstadoEvolucion(evolucion.estado).color}55` },
                  ]}
                />
              ) : null}
            </View>

            <View style={[s.contenido, ultima && { paddingBottom: 0 }]}>
              <View style={s.cabecera}>
                <Text style={s.fecha}>{fechaEvolucion(evolucion.fecha)}</Text>
                <EtiquetaEvolucion estado={evolucion.estado} />
              </View>

              <Text style={s.observacion} numberOfLines={compacta ? 2 : undefined}>
                {evolucion.observaciones}
              </Text>

              {!compacta && evolucion.recomendaciones ? (
                <Text style={s.recomendacion}>Recomendaciones: {evolucion.recomendaciones}</Text>
              ) : null}

              {mostrarCita && !compacta ? (
                <CitaEvolucion cita={evolucion.cita} actividad={evolucion.actividad} />
              ) : null}

              {!compacta ? (
                <Text style={s.meta}>
                  {[
                    evolucion.actividad?.tipo ? `Tras: ${evolucion.actividad.tipo}` : null,
                    evolucion.registrado_por_nombre ? `Por: ${evolucion.registrado_por_nombre}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row' },
  columnaLinea: { width: 22, alignItems: 'center', paddingTop: 4 },
  linea: { width: 2, flex: 1, marginTop: 4 },
  contenido: { flex: 1, paddingLeft: 8, paddingBottom: 16 },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  fecha: { color: '#64748B', fontSize: 12, fontWeight: '700' },
  observacion: { color: '#203432', fontSize: 13, lineHeight: 19, marginTop: 6 },
  recomendacion: { color: '#475569', fontSize: 12, lineHeight: 17, marginTop: 4 },
  meta: { color: '#94A3B8', fontSize: 11, marginTop: 4 },
  cita: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F4F8F7',
    borderWidth: 1,
    borderColor: '#E1E9E7',
    gap: 2,
  },
  citaTitulo: { color: '#12665E', fontSize: 11, fontWeight: '800', marginBottom: 2 },
  citaTexto: { color: '#475569', fontSize: 12 },
  citaValor: { color: '#203432', fontWeight: '700' },
});
