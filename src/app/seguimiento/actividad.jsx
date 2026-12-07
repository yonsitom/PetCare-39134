/**
 * ============================================================
 * PETCARE - SEGUIMIENTO (3/3): DETALLE DE LA ACTIVIDAD
 * ============================================================
 *
 * Toda la información registrada de la actividad:
 * - Citas programadas (fecha, hora y estado).
 * - Datos específicos (consulta, medicación, vacunación,
 *   esterilización, ecografía) y los datos de "Otros".
 * Las recetas y dietas NO se repiten aquí: son de la atención y se
 * ven una sola vez en su pestaña "Recetas".
 * Si una sección no tiene datos se muestra un mensaje claro.
 *
 * Pantalla solo de consulta: el estado se actualiza desde Citas.
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useEffect, useState } from 'react';

import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';

import { consultarSeguimientoActividadControlador } from '../../controllers/seguimiento/seguimientoDetalleControlador';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';
import {
  C,
  CabeceraSeguimiento,
  Dato,
  Estado,
  SinDatos,
  es,
  estadoActividad,
  estadoCitaVisible,
  fecha,
  hora,
  nombreActividad,
  texto,
} from '../../components/seguimiento/elementosSeguimiento';

// Títulos de cada tabla de datos específicos.
const SECCIONES_ESPECIFICAS = [
  ['actividad_consulta', 'Consulta'],
  ['actividad_medicacion', 'Medicación'],
  ['actividad_vacunacion', 'Vacunación'],
  ['actividad_esterilizacion', 'Esterilización'],
  ['actividad_ecografia', 'Ecografía'],
];

// Campos internos que no aportan al usuario.
const OCULTOS = new Set([
  'actividad_id',
  'atencion_id',
  'receta_id',
  'dieta_id',
  'detalle_receta_id',
  'medicamento_id',
  'tipo_dieta_id',
  'perfil_id',
  'usuario_id',
  'responsable_id',
  'creado_por',
  'actualizado_por',
  'eliminado',
  'fecha_prevista',
  'medicamento',
  // La receta no es un dato de la actividad (está en la pestaña Recetas).
  'receta',
]);

function etiquetaCampo(clave) {
  const textoClave = String(clave).replace(/_/g, ' ');
  return textoClave.charAt(0).toUpperCase() + textoClave.slice(1);
}

function valorCampo(clave, valor) {
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (/^\d{4}-\d{2}-\d{2}/.test(String(valor))) return fecha(valor, /T\d{2}:/.test(String(valor)));
  if (/^hora/.test(clave)) return hora(valor) || String(valor);
  return String(valor);
}

/** Muestra todos los campos con valor de un registro. */
function CamposRegistro({ registro, excluir = [] }) {
  const entradas = Object.entries(registro ?? {}).filter(
    ([clave, valor]) =>
      !OCULTOS.has(clave) &&
      !excluir.includes(clave) &&
      valor !== null &&
      valor !== undefined &&
      typeof valor !== 'object' &&
      texto(valor) !== ''
  );

  if (entradas.length === 0) return <SinDatos mensaje="Sin datos adicionales." />;

  return entradas.map(([clave, valor]) => (
    <Dato key={clave} etiqueta={etiquetaCampo(clave)} valor={valorCampo(clave, valor)} />
  ));
}

function nombreMedicamento(registro) {
  return (
    registro?.medicamento?.nombre_medicamento ||
    registro?.medicamento?.nombre ||
    registro?.nombre_medicamento ||
    'Medicamento'
  );
}

function Seccion({ titulo, cantidad, children }) {
  return (
    <View style={es.tarjeta}>
      <Text style={es.tituloSeccion}>
        {titulo}
        {cantidad !== undefined ? ` (${cantidad})` : ''}
      </Text>
      {children}
    </View>
  );
}

export default function DetalleActividadSeguimiento() {
  const { actividadId, atencionId } = useLocalSearchParams();

  const [actividad, setActividad] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [menuAbierto, setMenuAbierto] = useState(false);

  const cargar = useCallback(
    async (mostrarCarga = true) => {
      if (!actividadId) {
        setError('No se recibió la actividad a consultar.');
        setCargando(false);
        return;
      }

      if (mostrarCarga) setCargando(true);
      else setActualizando(true);

      setError('');

      try {
        setActividad(await consultarSeguimientoActividadControlador(String(actividadId)));
      } catch (e) {
        setError(e?.message || 'No se pudo consultar el detalle de la actividad.');
      } finally {
        setCargando(false);
        setActualizando(false);
      }
    },
    [actividadId]
  );

  useEffect(() => {
    cargar(true);
  }, [cargar]);

  function volver() {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    const id = atencionId ?? actividad?.atencion_id;

    if (id) {
      router.replace({ pathname: '/seguimiento/detalle', params: { atencionId: String(id) } });
    } else {
      router.replace('/seguimientos/seguimiento');
    }
  }

  const especificos = actividad?.datos_especificos ?? {};
  const otros = especificos.actividad_otro ?? [];
  const detalleExtra =
    actividad?.detalle &&
    typeof actividad.detalle === 'object' &&
    Object.keys(actividad.detalle).length > 0
      ? actividad.detalle
      : null;
  const esOtros = texto(actividad?.tipo).toLowerCase().startsWith('otro');
  const seccionesConDatos = SECCIONES_ESPECIFICAS.filter(
    ([tabla]) => (especificos[tabla] ?? []).length > 0
  );
  const citas = actividad?.citas ?? [];
  const mascota = actividad?.atencion?.mascota;

  return (
    <SafeAreaView style={es.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Seguimiento', ruta: '/seguimientos/seguimiento' },
          { etiqueta: 'Actividad' },
        ]}
        onAbrirMenu={() => setMenuAbierto(true)}
      />

      <ScrollView
        style={es.scroll}
        contentContainerStyle={es.contenido}
        refreshControl={
          <RefreshControl refreshing={actualizando} onRefresh={() => cargar(false)} colors={[C.primario]} />
        }
      >
        <CabeceraSeguimiento
          titulo={actividad ? nombreActividad(actividad) : 'Detalle de la actividad'}
          subtitulo={actividad ? `Actividad N.º ${actividad.actividad_id}${
            mascota?.nombre ? ` · ${mascota.nombre}` : ''
          }` : ''}
          onVolver={volver}
        />

        {cargando ? (
          <View style={es.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={es.secundario}>Consultando la actividad...</Text>
          </View>
        ) : error ? (
          <View style={es.tarjetaError}>
            <Text style={es.errorTitulo}>No se pudo consultar la actividad</Text>
            <Text style={es.error}>{error}</Text>
            <TouchableOpacity style={[es.boton, s.botonError]} onPress={() => cargar(true)}>
              <Text style={es.botonTexto}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : actividad ? (
          <>
            {/* INFORMACIÓN GENERAL */}
            <View style={es.tarjeta}>
              <View style={es.fila}>
                <Text style={[es.tituloSeccion, { flex: 1, marginBottom: 0 }]}>
                  Información general
                </Text>
                <Estado valor={estadoActividad(actividad)} />
              </View>

              <Dato etiqueta="Tipo de actividad" valor={nombreActividad(actividad)} />
              <Dato
                etiqueta="Atención"
                valor={
                  actividad.atencion_id
                    ? `N.º ${actividad.atencion_id}${
                        actividad.atencion?.numero_historia ? ` · HC ${actividad.atencion.numero_historia}` : ''
                      }`
                    : null
                }
              />
              <Dato etiqueta="Registrada" valor={fecha(actividad.fecha_registro, true)} />
              <Dato
                etiqueta="Finalizada"
                valor={fecha(actividad.fecha_completada || actividad.fecha_fin, true)}
              />
              <Dato etiqueta="Observaciones" valor={actividad.observaciones} />
              <Dato etiqueta="Motivo de no realización" valor={actividad.motivo_no_realizada} />
              <Text style={s.nota}>El estado se marca desde Citas o desde «Próximas actividades» en Inicio.</Text>
            </View>

            {/* CITAS */}
            <Seccion titulo="Citas programadas" cantidad={citas.length}>
              {citas.length === 0 ? (
                <SinDatos mensaje="Sin citas registradas." />
              ) : (
                citas.map((cita) => (
                  <View key={String(cita.cita_id)} style={es.subtarjeta}>
                    <View style={es.fila}>
                      <Text style={[es.nombre, { flex: 1 }]}>
                        📅 {fecha(cita.fecha_programada) || 'Sin fecha'}
                        {hora(cita.hora_cita) ? ` · ${hora(cita.hora_cita)}` : ''}
                      </Text>
                      <Estado valor={estadoCitaVisible(cita)} />
                    </View>
                    <Dato etiqueta="Estado de la cita" valor={cita.estado} />
                    <Dato etiqueta="Motivo" valor={cita.motivo} />
                    <Dato etiqueta="Observaciones" valor={cita.observaciones} />
                    <Dato
                      etiqueta="Motivo de no realización"
                      valor={cita.motivo_no_realizada || cita.motivo_cancelacion}
                    />
                  </View>
                ))
              )}
            </Seccion>

            {/* DATOS ESPECÍFICOS */}
            <Seccion titulo="Datos registrados de la actividad">
              {seccionesConDatos.length === 0 && !detalleExtra ? (
                <SinDatos mensaje="Sin datos específicos registrados." />
              ) : (
                <>
                  {seccionesConDatos.map(([tabla, titulo]) =>
                    especificos[tabla].map((registro, indice) => (
                      <View key={`${tabla}-${indice}`} style={es.subtarjeta}>
                        <Text style={es.nombre}>{titulo}</Text>
                        {registro.medicamento_id ? (
                          <Dato etiqueta="Medicamento" valor={nombreMedicamento(registro)} />
                        ) : null}
                        <CamposRegistro registro={registro} />
                      </View>
                    ))
                  )}

                  {detalleExtra && (
                    <View style={es.subtarjeta}>
                      <Text style={es.nombre}>Información adicional</Text>
                      <CamposRegistro registro={detalleExtra} />
                    </View>
                  )}
                </>
              )}
            </Seccion>

            {/* OTROS */}
            {(esOtros || otros.length > 0) && (
              <Seccion titulo="Datos de «Otros»">
                {otros.length === 0 ? (
                  <SinDatos mensaje="Sin datos de «Otros» registrados." />
                ) : (
                  otros.map((registro, indice) => (
                    <View key={`otro-${indice}`} style={es.subtarjeta}>
                      <CamposRegistro registro={registro} />
                    </View>
                  ))
                )}
              </Seccion>
            )}

            {/* Las recetas, sus medicamentos y la dieta pertenecen a la
                ATENCIÓN: se ven una sola vez en la pestaña "Recetas" del
                detalle de la atención (antes se repetían en cada
                actividad y un mismo medicamento aparecía varias veces). */}
          </>
        ) : null}
      </ScrollView>

      <MenuLateralDerecho visible={menuAbierto} onCerrar={() => setMenuAbierto(false)} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  nota: { color: C.secundario, fontSize: 11, fontStyle: 'italic', marginTop: 10 },
  subtitulo: { color: C.primario, fontSize: 11, fontWeight: '800', marginTop: 10 },
  medicamento: { marginTop: 6 },
  medicamentoNombre: { color: C.texto, fontSize: 13, fontWeight: '700' },
  botonError: { alignSelf: 'flex-start', marginTop: 12 },
});
