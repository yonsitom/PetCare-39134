/**
 * PETCARE - Calendario para elegir la fecha de una cita.
 * Funciona igual en Android, iOS y web (no usa módulos nativos).
 * Los días anteriores a hoy aparecen deshabilitados, salvo que se
 * pase permitirPasado (filtros de Indicadores e Historial).
 * fechaMaxima (AAAA-MM-DD) deshabilita los días posteriores.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fechaHoyISO } from '../../utils/agendaCitas';

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

const C = {
  primario: '#12665E',
  claro: '#E8F5F1',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#E1E9E7',
  deshabilitado: '#C5CFCD',
};

function aISO(anio, mes, dia) {
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export default function CalendarioCitas({
  valor,
  onCambiar,
  permitirPasado = false,
  fechaMaxima = null,
  marcarRango = null,
}) {
  const hoy = fechaHoyISO();
  const base = valor || hoy;
  const [anio, setAnio] = useState(Number(base.slice(0, 4)));
  const [mes, setMes] = useState(Number(base.slice(5, 7)) - 1);

  const celdas = useMemo(() => {
    const primerDia = new Date(anio, mes, 1).getDay(); // 0 = domingo
    const desplazamiento = (primerDia + 6) % 7; // lunes primero
    const diasMes = new Date(anio, mes + 1, 0).getDate();
    const lista = Array(desplazamiento).fill(null);

    for (let dia = 1; dia <= diasMes; dia += 1) lista.push(dia);
    while (lista.length % 7 !== 0) lista.push(null);

    return lista;
  }, [anio, mes]);

  const esMesActualOAnterior =
    !permitirPasado &&
    (anio < Number(hoy.slice(0, 4)) ||
      (anio === Number(hoy.slice(0, 4)) && mes <= Number(hoy.slice(5, 7)) - 1));

  function cambiarMes(delta) {
    const nueva = new Date(anio, mes + delta, 1);
    setAnio(nueva.getFullYear());
    setMes(nueva.getMonth());
  }

  return (
    <View style={s.contenedor}>
      <View style={s.cabecera}>
        <Pressable
          onPress={() => cambiarMes(-1)}
          disabled={esMesActualOAnterior}
          style={[s.flecha, esMesActualOAnterior && s.flechaDeshabilitada]}
          accessibilityLabel="Mes anterior"
        >
          <Text style={s.flechaTexto}>‹</Text>
        </Pressable>

        <Text style={s.mes}>
          {MESES[mes]} {anio}
        </Text>

        <Pressable
          onPress={() => cambiarMes(1)}
          style={s.flecha}
          accessibilityLabel="Mes siguiente"
        >
          <Text style={s.flechaTexto}>›</Text>
        </Pressable>
      </View>

      <View style={s.fila}>
        {DIAS.map((dia) => (
          <Text key={dia} style={s.diaSemana}>
            {dia}
          </Text>
        ))}
      </View>

      <View style={s.grilla}>
        {celdas.map((dia, indice) => {
          if (!dia) return <View key={`v-${indice}`} style={s.celda} />;

          const iso = aISO(anio, mes, dia);
          const pasado =
            (!permitirPasado && iso < hoy) || (fechaMaxima && iso > fechaMaxima);
          const enRango =
            marcarRango?.desde &&
            marcarRango?.hasta &&
            iso >= marcarRango.desde &&
            iso <= marcarRango.hasta;
          const elegido = iso === valor;
          const esHoy = iso === hoy;

          return (
            <Pressable
              key={iso}
              style={s.celda}
              disabled={pasado}
              onPress={() => onCambiar?.(iso)}
              accessibilityLabel={`${dia} de ${MESES[mes]}`}
            >
              <View
                style={[
                  s.dia,
                  esHoy && s.diaHoy,
                  enRango && s.diaRango,
                  elegido && s.diaElegido,
                ]}
              >
                <Text
                  style={[
                    s.diaTexto,
                    pasado && s.diaPasado,
                    elegido && s.diaTextoElegido,
                  ]}
                >
                  {dia}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenedor: {
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 14,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  flecha: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.claro,
  },
  flechaDeshabilitada: {
    opacity: 0.35,
  },
  flechaTexto: {
    color: C.primario,
    fontSize: 24,
    lineHeight: 26,
    marginTop: -2,
  },
  mes: {
    color: C.texto,
    fontSize: 15,
    fontWeight: '800',
  },
  fila: {
    flexDirection: 'row',
  },
  diaSemana: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: C.secundario,
    fontSize: 11,
    fontWeight: '700',
    paddingVertical: 4,
  },
  grilla: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  celda: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    maxHeight: 44,
  },
  dia: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaHoy: {
    borderWidth: 1,
    borderColor: C.primario,
  },
  diaRango: {
    backgroundColor: C.claro,
  },
  diaElegido: {
    backgroundColor: C.primario,
  },
  diaTexto: {
    color: C.texto,
    fontSize: 13,
    fontWeight: '600',
  },
  diaPasado: {
    color: C.deshabilitado,
  },
  diaTextoElegido: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
