/**
 * ============================================================
 * PETCARE - SEGUIMIENTO (5/5): HISTORIAL DE EVOLUCIONES
 * ============================================================
 *
 * - Contadores: total, Favorable, Estable y Desfavorable.
 * - "Últimas evoluciones": punto de color por estado, fecha,
 *   etiqueta y observación. "Ver todas" muestra la lista completa.
 * Colores: Favorable (verde), Estable (azul), Desfavorable (rojo).
 *
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useRef, useState } from 'react';

import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { consultarEvolucionesMascotaControlador } from '../../controllers/seguimiento/seguimientoDetalleControlador';
import { contarPorEstado } from '../../controllers/evoluciones/evolucionesControlador';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import {
  EtiquetaEvolucion,
  PuntoEvolucion,
  ESTILO_ESTADO_EVOLUCION,
  fechaEvolucion,
} from '../../components/evoluciones/estadosEvolucion';
import {
  AvatarMascota,
  C,
  CabeceraSeguimiento,
  Contador,
  SinDatos,
  codigoAtencion,
  es,
} from '../../components/seguimiento/elementosSeguimiento';

const ULTIMAS = 5;

export default function HistorialEvoluciones() {
  const { numeroHistoria } = useLocalSearchParams();

  const [datos, setDatos] = useState(null);
  const [verTodas, setVerTodas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const yaCargo = useRef(false);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!numeroHistoria) {
        setError('No se recibió la mascota a consultar.');
        setCargando(false);
        return;
      }

      if (silencioso) setActualizando(true);
      else setCargando(true);

      setError('');

      try {
        setDatos(await consultarEvolucionesMascotaControlador(String(numeroHistoria)));
      } catch (e) {
        setError(e?.message || 'No se pudo cargar el historial de evoluciones.');
      } finally {
        setCargando(false);
        setActualizando(false);
      }
    },
    [numeroHistoria]
  );

  useFocusEffect(
    useCallback(() => {
      cargar(yaCargo.current);
      yaCargo.current = true;
    }, [cargar])
  );

  const mascota = datos?.mascota;
  const evoluciones = datos?.evoluciones ?? [];
  const conteo = contarPorEstado(evoluciones);
  const visibles = verTodas ? evoluciones : evoluciones.slice(0, ULTIMAS);

  // Volver: al historial de la mascota (también si se llegó aquí
  // desde "¡Evolución registrada!").
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/seguimiento/mascota', params: { numeroHistoria: String(numeroHistoria) } });
  };

  return (
    <SafeAreaView style={es.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Seguimiento', ruta: '/seguimientos/seguimiento' },
          {
            etiqueta: mascota?.nombre || 'Mascota',
            ruta: '/seguimiento/mascota',
            params: { numeroHistoria: String(numeroHistoria ?? '') },
          },
          { etiqueta: 'Evoluciones' },
        ]}
      />

      <ScrollView
        style={es.scroll}
        contentContainerStyle={es.contenido}
        refreshControl={
          <RefreshControl refreshing={actualizando} onRefresh={() => cargar(true)} colors={[C.primario]} />
        }
      >
        <CabeceraSeguimiento titulo="Historial de evoluciones" onVolver={volver} />

        {cargando ? (
          <View style={es.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={es.secundario}>Cargando evoluciones...</Text>
          </View>
        ) : error ? (
          <View style={es.tarjetaError}>
            <Text style={es.errorTitulo}>No se pudo cargar la información</Text>
            <Text style={es.error}>{error}</Text>
            <TouchableOpacity style={[es.boton, s.alInicio]} onPress={() => cargar(false)}>
              <Text style={es.botonTexto}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={[es.tarjeta, s.mascota]}>
              <AvatarMascota especie={mascota?.especie} tamano={52} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={es.nombre} numberOfLines={1}>{mascota?.nombre || 'Mascota'}</Text>
                <Text style={es.secundario}>
                  HC {mascota?.numero_historia ?? numeroHistoria}
                  {mascota?.raza ? ` · ${mascota.raza}` : ''}
                </Text>
              </View>
            </View>

            {/* CONTADORES */}
            <View style={s.contadores}>
              <Contador valor={conteo.total} etiqueta="Total" />
              <Contador
                valor={conteo.favorable}
                etiqueta="Favorable"
                color={ESTILO_ESTADO_EVOLUCION.favorable.color}
              />
            </View>
            <View style={s.contadores}>
              <Contador
                valor={conteo.estable}
                etiqueta="Estable"
                color={ESTILO_ESTADO_EVOLUCION.estable.color}
              />
              <Contador
                valor={conteo.desfavorable}
                etiqueta="Desfavorable"
                color={ESTILO_ESTADO_EVOLUCION.desfavorable.color}
              />
            </View>

            {/* ÚLTIMAS EVOLUCIONES */}
            <View style={es.tarjeta}>
              <View style={s.cabeceraLista}>
                <Text style={[es.tituloSeccion, { flex: 1, marginBottom: 0 }]}>
                  {verTodas ? 'Todas las evoluciones' : 'Últimas evoluciones'}
                </Text>

                {evoluciones.length > ULTIMAS ? (
                  <Pressable onPress={() => setVerTodas((v) => !v)} accessibilityRole="link" hitSlop={8}>
                    <Text style={s.verTodas}>{verTodas ? 'Ver menos' : 'Ver todas'}</Text>
                  </Pressable>
                ) : null}
              </View>

              {evoluciones.length === 0 ? (
                <SinDatos
                  mensaje={
                    datos?.evolucionesDisponibles === false
                      ? 'Las evoluciones aún no están configuradas en la base de datos.'
                      : 'Todavía no hay evoluciones. Se registran al marcar una actividad como realizada.'
                  }
                />
              ) : (
                visibles.map((evolucion, indice) => (
                  <View
                    key={String(evolucion.id ?? indice)}
                    style={[s.item, indice > 0 && s.itemBorde]}
                  >
                    <View style={s.punto}>
                      <PuntoEvolucion estado={evolucion.estado} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={s.itemCabecera}>
                        <Text style={s.fecha}>{fechaEvolucion(evolucion.fecha)}</Text>
                        <EtiquetaEvolucion estado={evolucion.estado} />
                      </View>
                      <Text style={s.observacion} numberOfLines={verTodas ? undefined : 2}>
                        {evolucion.observaciones}
                      </Text>
                      <Text style={s.meta} numberOfLines={1}>
                        {[
                          codigoAtencion(evolucion.atencion_id),
                          evolucion.actividad?.tipo,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  mascota: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contadores: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  cabeceraLista: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  verTodas: { color: C.primario, fontSize: 12, fontWeight: '800' },
  item: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  itemBorde: { borderTopWidth: 1, borderTopColor: '#EEF3F2' },
  punto: { paddingTop: 3 },
  itemCabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  fecha: { color: C.secundario, fontSize: 12, fontWeight: '700' },
  observacion: { color: C.texto, fontSize: 13, lineHeight: 19, marginTop: 6 },
  meta: { color: '#94A3B8', fontSize: 11, marginTop: 4 },
  alInicio: { alignSelf: 'flex-start', marginTop: 12 },
});
