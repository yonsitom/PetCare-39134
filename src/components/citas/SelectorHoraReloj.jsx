/**
 * PETCARE - Selector de hora tipo reloj (12 h, a. m. / p. m.).
 *
 * Recibe los horarios del día ya evaluados (utils/agendaCitas):
 *   { hora: '09:15', fin: '09:45', estado, cuposRestantes }
 *   estado: 'libre' | 'ultimo' (queda 1 cupo) | 'lleno' | 'no_disponible'
 *
 * 1) Se elige a. m. o p. m.
 * 2) Se elige la hora (las que no tienen ningún minuto libre
 *    salen deshabilitadas).
 * 3) Se elige el minuto (00, 15, 30, 45) con su disponibilidad.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatearHora12, horaAMinutos } from '../../utils/agendaCitas';

const C = {
  primario: '#12665E',
  claro: '#E8F5F1',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#E1E9E7',
  ambar: '#B45309',
  ambarFondo: '#FEF3C7',
  rojo: '#B42318',
  rojoFondo: '#FEE4E2',
  gris: '#C5CFCD',
};

function hora12(h24) {
  return h24 % 12 === 0 ? 12 : h24 % 12;
}

export default function SelectorHoraReloj({
  horarios = [],
  valor,
  onCambiar,
  cargando = false,
}) {
  const horaValor = horaAMinutos(valor);
  const [periodo, setPeriodo] = useState(
    horaValor !== null && horaValor >= 12 * 60 ? 'PM' : 'AM'
  );
  const [horaElegida, setHoraElegida] = useState(
    horaValor !== null ? Math.floor(horaValor / 60) : null
  );

  // Agrupa los horarios por hora de 24 h.
  const porHora = useMemo(() => {
    const mapa = new Map();

    horarios.forEach((item) => {
      const h = Math.floor(horaAMinutos(item.hora) / 60);
      const lista = mapa.get(h) ?? [];
      lista.push(item);
      mapa.set(h, lista);
    });

    return mapa;
  }, [horarios]);

  const horasDelPeriodo = [...porHora.keys()].filter((h) =>
    periodo === 'AM' ? h < 12 : h >= 12
  );

  const hayAM = [...porHora.keys()].some((h) => h < 12);
  const hayPM = [...porHora.keys()].some((h) => h >= 12);

  // Si el valor se borra (nueva fecha), se limpia la hora elegida.
  useEffect(() => {
    if (!valor) setHoraElegida(null);
  }, [valor]);

  if (cargando) {
    return (
      <View style={s.cargando}>
        <ActivityIndicator color={C.primario} />
        <Text style={s.secundario}>Revisando horarios disponibles...</Text>
      </View>
    );
  }

  if (horarios.length === 0) {
    return (
      <Text style={s.secundario}>Primero elige la fecha en el calendario.</Text>
    );
  }

  const minutos = horaElegida !== null ? porHora.get(horaElegida) ?? [] : [];
  const seleccionado = horarios.find((item) => item.hora === valor);

  return (
    <View style={s.contenedor}>
      {/* a. m. / p. m. */}
      <View style={s.periodos}>
        {[
          ['AM', 'a. m.', hayAM],
          ['PM', 'p. m.', hayPM],
        ].map(([clave, etiqueta, existe]) => (
          <Pressable
            key={clave}
            disabled={!existe}
            onPress={() => {
              setPeriodo(clave);
              setHoraElegida(null);
            }}
            style={[
              s.periodo,
              periodo === clave && s.periodoActivo,
              !existe && s.deshabilitado,
            ]}
          >
            <Text style={[s.periodoTexto, periodo === clave && s.periodoTextoActivo]}>
              {etiqueta}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Horas */}
      <Text style={s.etiqueta}>Hora</Text>
      <View style={s.grilla}>
        {horasDelPeriodo.map((h) => {
          const algunoLibre = (porHora.get(h) ?? []).some(
            (item) => item.estado === 'libre' || item.estado === 'ultimo'
          );
          const activa = horaElegida === h;

          return (
            <Pressable
              key={h}
              disabled={!algunoLibre}
              onPress={() => setHoraElegida(h)}
              style={[
                s.circuloHora,
                activa && s.circuloActivo,
                !algunoLibre && s.deshabilitado,
              ]}
            >
              <Text
                style={[
                  s.textoHora,
                  activa && s.textoActivo,
                  !algunoLibre && s.textoGris,
                ]}
              >
                {hora12(h)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Minutos */}
      {horaElegida !== null && (
        <>
          <Text style={s.etiqueta}>Minutos</Text>
          <View style={s.filaMinutos}>
            {minutos.map((item) => {
              const elegible = item.estado === 'libre' || item.estado === 'ultimo';
              const activo = item.hora === valor;

              return (
                <Pressable
                  key={item.hora}
                  disabled={!elegible}
                  onPress={() => onCambiar?.(item.hora)}
                  style={[
                    s.minuto,
                    item.estado === 'ultimo' && s.minutoUltimo,
                    item.estado === 'lleno' && s.minutoLleno,
                    item.estado === 'no_disponible' && s.deshabilitado,
                    activo && s.minutoActivo,
                  ]}
                >
                  <Text
                    style={[
                      s.textoMinuto,
                      activo && s.textoActivo,
                      !elegible && s.textoGris,
                    ]}
                  >
                    :{item.hora.slice(3, 5)}
                  </Text>
                  <Text
                    style={[
                      s.estadoMinuto,
                      item.estado === 'ultimo' && { color: C.ambar },
                      item.estado === 'lleno' && { color: C.rojo },
                      activo && s.textoActivo,
                    ]}
                  >
                    {item.estado === 'libre'
                      ? 'Libre'
                      : item.estado === 'ultimo'
                        ? 'Queda 1 cupo'
                        : item.estado === 'lleno'
                          ? 'Lleno'
                          : 'No disp.'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* Leyenda */}
      <View style={s.leyenda}>
        <View style={[s.punto, { backgroundColor: C.primario }]} />
        <Text style={s.leyendaTexto}>Libre</Text>
        <View style={[s.punto, { backgroundColor: C.ambar }]} />
        <Text style={s.leyendaTexto}>Queda 1 cupo</Text>
        <View style={[s.punto, { backgroundColor: C.rojo }]} />
        <Text style={s.leyendaTexto}>Lleno</Text>
      </View>

      {seleccionado && (
        <View style={s.resumen}>
          <Text style={s.resumenTexto}>
            {formatearHora12(seleccionado.hora)} – {formatearHora12(seleccionado.fin)}
          </Text>
          {seleccionado.estado === 'ultimo' && (
            <Text style={[s.secundario, { color: C.ambar }]}>
              Es el último cupo de ese horario.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: {
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  cargando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  secundario: {
    color: C.secundario,
    fontSize: 12,
  },
  periodos: {
    flexDirection: 'row',
    backgroundColor: C.claro,
    borderRadius: 12,
    padding: 3,
  },
  periodo: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  periodoActivo: {
    backgroundColor: C.primario,
  },
  periodoTexto: {
    color: C.primario,
    fontWeight: '800',
    fontSize: 13,
  },
  periodoTextoActivo: {
    color: '#FFFFFF',
  },
  etiqueta: {
    color: C.texto,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
  },
  grilla: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  circuloHora: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.borde,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  circuloActivo: {
    backgroundColor: C.primario,
    borderColor: C.primario,
  },
  textoHora: {
    color: C.texto,
    fontWeight: '800',
    fontSize: 15,
  },
  textoActivo: {
    color: '#FFFFFF',
  },
  textoGris: {
    color: C.gris,
  },
  deshabilitado: {
    opacity: 0.45,
  },
  filaMinutos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  minuto: {
    minWidth: 70,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borde,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  minutoUltimo: {
    borderColor: '#F5C977',
    backgroundColor: C.ambarFondo,
  },
  minutoLleno: {
    borderColor: '#F3B4AE',
    backgroundColor: C.rojoFondo,
    opacity: 0.7,
  },
  minutoActivo: {
    backgroundColor: C.primario,
    borderColor: C.primario,
  },
  textoMinuto: {
    color: C.texto,
    fontWeight: '800',
    fontSize: 15,
  },
  estadoMinuto: {
    color: C.primario,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  leyenda: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  punto: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  leyendaTexto: {
    color: C.secundario,
    fontSize: 11,
    marginRight: 8,
  },
  resumen: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: C.claro,
  },
  resumenTexto: {
    color: C.primario,
    fontWeight: '800',
    fontSize: 14,
  },
});
