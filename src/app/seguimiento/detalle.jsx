
/**
 * ============================================================
 * PETCARE - SEGUIMIENTO (3/3): DETALLE DE LA ATENCIÓN
 * ============================================================
 *
 * Diseño visual renovado.
 * Se conservan consultas, relaciones, navegación y funciones.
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

import { consultarSeguimientoAtencionControlador } from '../../controllers/seguimiento/seguimientoDetalleControlador';
import { exportarInformeSeguimientoControlador } from '../../controllers/seguimiento/seguimientoControlador';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import { useModalMensaje } from '../../components/comunes/ModalMensaje';
import LineaTiempoEvolucion from '../../components/evoluciones/LineaTiempoEvolucion';

import {
  C,
  CabeceraSeguimiento,
  Dato,
  Estado,
  SinDatos,
  codigoAtencion,
  es,
  estadoActividad,
  estadoCitaVisible,
  fecha,
  hora,
  nombreActividad,
  nombrePropietario,
} from '../../components/seguimiento/elementosSeguimiento';

const PESTANAS = [
  { clave: 'actividades', etiqueta: 'Actividades', icono: '▤' },
  { clave: 'recetas', etiqueta: 'Recetas', icono: '✚' },
  { clave: 'evolucion', etiqueta: 'Evolución', icono: '↗' },
];

function conUnidad(valor, unidad) {
  return valor === null || valor === undefined || String(valor).trim() === ''
    ? null
    : `${valor} ${unidad}`;
}

function nombreMedicamento(detalle) {
  return (
    detalle?.medicamento?.nombre_medicamento ||
    detalle?.medicamentos?.nombre_medicamento ||
    detalle?.nombre_medicamento ||
    'Medicamento'
  );
}

export default function DetalleAtencionSeguimiento() {
  const { atencionId, numeroHistoria } = useLocalSearchParams();

  const [atencion, setAtencion] = useState(null);
  const [pestana, setPestana] = useState('actividades');
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState('');

  const { mostrar: mostrarMensaje, modal: modalMensaje } = useModalMensaje();
  const yaCargo = useRef(false);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!atencionId) {
        setError('No se recibió la atención a consultar.');
        setCargando(false);
        return;
      }

      if (silencioso) setActualizando(true);
      else setCargando(true);

      setError('');

      try {
        setAtencion(
          await consultarSeguimientoAtencionControlador(String(atencionId))
        );
      } catch (e) {
        setError(e?.message || 'No se pudo cargar el detalle de la atención.');
      } finally {
        setCargando(false);
        setActualizando(false);
      }
    },
    [atencionId]
  );

  useFocusEffect(
    useCallback(() => {
      cargar(yaCargo.current);
      yaCargo.current = true;
    }, [cargar])
  );

  const historia = atencion?.numero_historia ?? numeroHistoria;

  function volver() {
    if (router.canGoBack()) {
      router.back();
    } else if (historia) {
      router.replace({
        pathname: '/seguimiento/mascota',
        params: { numeroHistoria: String(historia) },
      });
    } else {
      router.replace('/seguimientos/seguimiento');
    }
  }

  function abrirActividad(actividad) {
    router.push({
      pathname: '/seguimiento/actividad',
      params: {
        actividadId: String(actividad.actividad_id),
        atencionId: String(atencionId),
      },
    });
  }

  async function exportar() {
    if (exportando || !historia) return;

    try {
      setExportando(true);
      await exportarInformeSeguimientoControlador(historia);
    } catch (e) {
      mostrarMensaje({
        variante: 'error',
        titulo: 'No se pudo exportar el informe',
        mensaje:
          e?.message ||
          'Ocurrió un problema al generar o compartir el PDF. Inténtalo nuevamente.',
      });
    } finally {
      setExportando(false);
    }
  }

  const mascota = atencion?.mascota;
  const consulta = atencion?.consulta;
  const actividades = atencion?.actividades ?? [];
  const recetas = atencion?.recetas ?? [];
  const evoluciones = atencion?.evoluciones ?? [];

  const cantidades = {
    actividades: actividades.length,
    recetas: recetas.length,
    evolucion: evoluciones.length,
  };

  return (
    <SafeAreaView style={es.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Seguimiento', ruta: '/seguimientos/seguimiento' },
          historia
            ? {
                etiqueta: mascota?.nombre || 'Mascota',
                ruta: '/seguimiento/mascota',
                params: { numeroHistoria: String(historia) },
              }
            : { etiqueta: 'Mascota' },
          {
            etiqueta: atencion
              ? codigoAtencion(atencion.atencion_id)
              : 'Atención',
          },
        ]}
      />

      <ScrollView
        style={es.scroll}
        contentContainerStyle={s.contenido}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={actualizando}
            onRefresh={() => cargar(true)}
            colors={[C.primario]}
          />
        }
      >
        <CabeceraSeguimiento
          titulo="Detalle de atención"
          subtitulo={
            atencion
              ? `${codigoAtencion(atencion.atencion_id)} · ${mascota?.nombre ?? ''}`
              : ''
          }
          onVolver={volver}
        />

        {cargando ? (
          <View style={es.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={es.secundario}>Cargando la atención...</Text>
          </View>
        ) : error ? (
          <View style={s.tarjetaError}>
            <Text style={s.errorIcono}>!</Text>
            <Text style={s.errorTitulo}>No se pudo cargar la atención</Text>
            <Text style={s.errorTexto}>{error}</Text>

            <TouchableOpacity
              style={[es.boton, s.botonReintentar]}
              onPress={() => cargar(false)}
            >
              <Text style={es.botonTexto}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : atencion ? (
          <>
            {/* RESUMEN DE LA ATENCIÓN */}
            <View style={s.tarjetaResumen}>
              <View style={s.resumenSuperior}>
                <View style={s.resumenIdentificacion}>
                  <Text style={s.etiquetaSuperior}>ATENCIÓN VETERINARIA</Text>
                  <Text style={s.codigoAtencion}>
                    {codigoAtencion(atencion.atencion_id)}
                  </Text>
                  <Text style={s.fechaAtencion}>
                    📅 {fecha(atencion.fecha_inicio, true) || 'Sin fecha'}
                  </Text>
                </View>

                <Estado valor={atencion.estado} />
              </View>

              <View style={s.separador} />

              <View style={s.motivoContenedor}>
                <Text style={s.motivoEtiqueta}>Motivo de consulta</Text>
                <Text style={s.motivoTexto}>
                  {consulta?.motivo_consulta || 'Sin motivo registrado'}
                </Text>
              </View>

              <View style={s.separador} />

              <Text style={s.tituloDatos}>Información de la atención</Text>

              <View style={s.datosGrid}>
                <View style={s.datoColumna}>
                  <Dato
                    etiqueta="Paciente"
                    valor={[
                      mascota?.nombre,
                      mascota?.especie,
                      mascota?.raza,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                </View>

                <View style={s.datoColumna}>
                  <Dato
                    etiqueta="Propietario"
                    valor={nombrePropietario(atencion.propietario)}
                  />
                </View>

                <View style={s.datoColumna}>
                  <Dato etiqueta="Síntomas" valor={consulta?.sintomas} />
                </View>

                <View style={s.datoColumna}>
                  <Dato
                    etiqueta="Peso"
                    valor={conUnidad(consulta?.peso, 'kg')}
                  />
                </View>

                <View style={s.datoColumna}>
                  <Dato
                    etiqueta="Temperatura"
                    valor={conUnidad(consulta?.temperatura, '°C')}
                  />
                </View>

                <View style={s.datoColumna}>
                  <Dato
                    etiqueta="Fin de la atención"
                    valor={fecha(atencion.fecha_fin, true)}
                  />
                </View>
              </View>

              <Dato
                etiqueta="Prediagnóstico / observaciones"
                valor={atencion.observaciones}
              />
            </View>

            {/* PESTAÑAS */}
            <View style={s.encabezadoSeccion}>
              <Text style={s.tituloSeccion}>Registro de atención</Text>
              <Text style={s.descripcionSeccion}>
                Consulta las actividades, recetas y evolución de esta atención.
              </Text>
            </View>

            <View style={s.contenedorPestanas} accessibilityRole="tablist">
              {PESTANAS.map((p) => {
                const activa = pestana === p.clave;

                return (
                  <Pressable
                    key={p.clave}
                    style={[
                      s.pestana,
                      activa && s.pestanaActiva,
                    ]}
                    onPress={() => setPestana(p.clave)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activa }}
                  >
                    <Text
                      style={[
                        s.pestanaIcono,
                        activa && s.pestanaIconoActivo,
                      ]}
                    >
                      {p.icono}
                    </Text>

                    <Text
                      style={[
                        s.pestanaTexto,
                        activa && s.pestanaTextoActiva,
                      ]}
                      numberOfLines={1}
                    >
                      {p.etiqueta}
                    </Text>

                    <View
                      style={[
                        s.contadorPestana,
                        activa && s.contadorPestanaActivo,
                      ]}
                    >
                      <Text
                        style={[
                          s.contadorTexto,
                          activa && s.contadorTextoActivo,
                        ]}
                      >
                        {cantidades[p.clave]}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* ACTIVIDADES */}
            {pestana === 'actividades' && (
              <View style={s.contenidoPestana}>
                {actividades.length === 0 ? (
                  <View style={s.tarjeta}>
                    <SinDatos mensaje="Esta atención no tiene actividades registradas." />
                  </View>
                ) : (
                  actividades.map((actividad) => {
                    const cita = actividad.citas?.[0];

                    return (
                      <View
                        key={String(actividad.actividad_id)}
                        style={s.tarjeta}
                      >
                        <View style={s.tarjetaCabecera}>
                          <View style={s.iconoActividad}>
                            <Text style={s.iconoActividadTexto}>▤</Text>
                          </View>

                          <View style={s.tarjetaTitulo}>
                            <Text style={s.nombreTarjeta}>
                              {nombreActividad(actividad)}
                            </Text>
                            <Text style={s.textoSecundario}>
                              Registrada:{' '}
                              {fecha(actividad.fecha_registro, true) ||
                                'Sin fecha'}
                            </Text>
                          </View>

                          <Estado valor={estadoActividad(actividad)} />
                        </View>

                        <View style={s.citaContenedor}>
                          <Text style={s.citaIcono}>📅</Text>
                          <Text style={s.citaTexto}>
                            {cita
                              ? `Cita: ${fecha(cita.fecha_programada)}${
                                  hora(cita.hora_cita)
                                    ? ` · ${hora(cita.hora_cita)}`
                                    : ''
                                } · ${estadoCitaVisible(cita)}`
                              : 'Sin citas registradas'}
                          </Text>
                        </View>

                        {actividad.observaciones ? (
                          <Text
                            style={s.observaciones}
                            numberOfLines={2}
                          >
                            {actividad.observaciones}
                          </Text>
                        ) : null}

                        <TouchableOpacity
                          style={s.botonVerDetalle}
                          onPress={() => abrirActividad(actividad)}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                        >
                          <Text style={s.botonVerDetalleTexto}>
                            Ver detalles
                          </Text>
                          <Text style={s.flechaDetalle}>›</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* RECETAS Y DIETAS */}
            {pestana === 'recetas' && (
              <View style={s.contenidoPestana}>
                {recetas.length === 0 ? (
                  <View style={s.tarjeta}>
                    <SinDatos mensaje="Esta atención no tiene recetas registradas." />
                  </View>
                ) : (
                  recetas.map((receta) => (
                    <View
                      key={String(receta.receta_id)}
                      style={s.tarjeta}
                    >
                      <View style={s.recetaCabecera}>
                        <View style={s.iconoReceta}>
                          <Text style={s.iconoRecetaTexto}>✚</Text>
                        </View>

                        <View style={s.tarjetaTitulo}>
                          <Text style={s.nombreTarjeta}>
                            Receta N.º {receta.receta_id}
                          </Text>
                          <Text style={s.textoSecundario}>
                            {receta.fecha_registro
                              ? fecha(receta.fecha_registro)
                              : 'Fecha no disponible'}
                          </Text>
                        </View>
                      </View>

                      <View style={s.separadorSuave} />

                      <Dato
                        etiqueta="Diagnóstico"
                        valor={receta.diagnostico}
                      />
                      <Dato
                        etiqueta="Recomendaciones"
                        valor={receta.recomendaciones}
                      />

                      <View style={s.subseccion}>
                        <View style={s.subseccionTituloFila}>
                          <Text style={s.subseccionIcono}>💊</Text>
                          <Text style={s.subtitulo}>Medicamentos</Text>
                        </View>

                        {(receta.detalle_receta ?? []).length === 0 ? (
                          <SinDatos mensaje="Sin medicamentos registrados." />
                        ) : (
                          receta.detalle_receta.map((detalle, indice) => (
                            <View
                              key={`${receta.receta_id}-${
                                detalle.detalle_receta_id ?? indice
                              }`}
                              style={s.medicamento}
                            >
                              <Text style={s.medicamentoNombre}>
                                {nombreMedicamento(detalle)}
                              </Text>

                              <Text style={s.medicamentoDetalle}>
                                {[
                                  detalle.dosis && `Dosis: ${detalle.dosis}`,
                                  detalle.frecuencia &&
                                    `Frecuencia: ${detalle.frecuencia}`,
                                  detalle.duracion_tratamiento &&
                                    `Duración: ${detalle.duracion_tratamiento}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') ||
                                  'Sin posología registrada'}
                              </Text>
                            </View>
                          ))
                        )}
                      </View>

                      <View style={s.subseccion}>
                        <View style={s.subseccionTituloFila}>
                          <Text style={s.subseccionIcono}>🥣</Text>
                          <Text style={s.subtitulo}>Dieta</Text>
                        </View>

                        {receta.dieta ? (
                          <View style={s.dietaContenedor}>
                            <Text style={s.dietaNombre}>
                              {receta.dieta.tipo_dieta || 'Dieta indicada'}
                            </Text>

                            {Object.entries(
                              receta.dieta.detalle_dieta &&
                                typeof receta.dieta.detalle_dieta === 'object'
                                ? receta.dieta.detalle_dieta
                                : {}
                            )
                              .filter(([, valor]) =>
                                String(valor ?? '').trim()
                              )
                              .map(([clave, valor]) => (
                                <Dato
                                  key={clave}
                                  etiqueta={clave
                                    .replace(/_/g, ' ')
                                    .replace(/^./, (l) => l.toUpperCase())}
                                  valor={String(valor)}
                                />
                              ))}
                          </View>
                        ) : (
                          <SinDatos mensaje="Sin dieta registrada." />
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* EVOLUCIÓN POSTERIOR */}
            {pestana === 'evolucion' && (
              <View style={s.tarjeta}>
                <View style={s.evolucionCabecera}>
                  <View style={s.iconoEvolucion}>
                    <Text style={s.iconoEvolucionTexto}>↗</Text>
                  </View>

                  <View style={s.tarjetaTitulo}>
                    <Text style={s.nombreTarjeta}>
                      Evolución posterior
                    </Text>
                    <Text style={s.textoSecundario}>
                      Seguimiento de los cambios de la mascota
                    </Text>
                  </View>
                </View>

                {evoluciones.length === 0 ? (
                  <SinDatos
                    mensaje={
                      atencion.evolucionesDisponibles === false
                        ? 'Las evoluciones aún no están configuradas en la base de datos.'
                        : 'Todavía no hay evoluciones. Se registran al marcar una actividad como realizada.'
                    }
                  />
                ) : (
                  <View style={s.lineaTiempo}>
                    <LineaTiempoEvolucion
                      evoluciones={evoluciones}
                      mostrarCita
                    />
                  </View>
                )}
              </View>
            )}

            {/* EXPORTAR INFORME */}
            <TouchableOpacity
              style={[
                s.botonExportar,
                exportando && es.deshabilitado,
              ]}
              onPress={exportar}
              disabled={exportando}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <Text style={s.exportarIcono}>↓</Text>
              <Text style={s.exportarTexto}>
                {exportando
                  ? 'Generando PDF...'
                  : 'Exportar informe completo'}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>

      {modalMensaje}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  contenido: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 60,
  },

  /* RESUMEN */
  tarjetaResumen: {
    backgroundColor: C.blanco,
    borderRadius: 18,
    padding: 18,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E9EFEC',
    elevation: 2,
    shadowColor: '#193D32',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  resumenSuperior: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  resumenIdentificacion: {
    flex: 1,
  },
  etiquetaSuperior: {
    color: C.secundario,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 5,
  },
  codigoAtencion: {
    color: C.primario,
    fontSize: 21,
    fontWeight: '800',
  },
  fechaAtencion: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 7,
  },
  separador: {
    height: 1,
    backgroundColor: '#E9EFEC',
    marginVertical: 16,
  },
  separadorSuave: {
    height: 1,
    backgroundColor: '#EEF2F0',
    marginVertical: 13,
  },
  motivoContenedor: {
    backgroundColor: '#F3F8F5',
    borderRadius: 12,
    padding: 13,
  },
  motivoEtiqueta: {
    color: C.secundario,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  motivoTexto: {
    color: C.texto,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  tituloDatos: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  datosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  datoColumna: {
    width: '50%',
    paddingHorizontal: 6,
  },

  /* ENCABEZADO DE SECCIÓN */
  encabezadoSeccion: {
    marginBottom: 13,
  },
  tituloSeccion: {
    color: C.texto,
    fontSize: 17,
    fontWeight: '800',
  },
  descripcionSeccion: {
    color: C.secundario,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },

  /* PESTAÑAS */
  contenedorPestanas: {
    flexDirection: 'row',
    backgroundColor: '#EAF1ED',
    borderRadius: 14,
    padding: 5,
    marginBottom: 16,
    gap: 4,
  },
  pestana: {
    flex: 1,
    minWidth: 0,
    minHeight: 70,
    paddingVertical: 9,
    paddingHorizontal: 2,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pestanaActiva: {
    backgroundColor: C.blanco,
    elevation: 2,
    shadowColor: '#193D32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  pestanaIcono: {
    fontSize: 17,
    color: C.secundario,
    fontWeight: '700',
  },
  pestanaIconoActivo: {
    color: C.primario,
  },
  pestanaTexto: {
    color: C.secundario,
    fontSize: 11,
    fontWeight: '700',
  },
  pestanaTextoActiva: {
    color: C.primario,
    fontWeight: '800',
  },
  contadorPestana: {
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#DCE7E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contadorPestanaActivo: {
    backgroundColor: '#E2F1E9',
  },
  contadorTexto: {
    color: C.secundario,
    fontSize: 10,
    fontWeight: '800',
  },
  contadorTextoActivo: {
    color: C.primario,
  },
  contenidoPestana: {
    gap: 12,
  },

  /* TARJETAS */
  tarjeta: {
    backgroundColor: C.blanco,
    borderRadius: 17,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E9EFEC',
    elevation: 2,
    shadowColor: '#193D32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 7,
  },
  tarjetaCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  tarjetaTitulo: {
    flex: 1,
    minWidth: 0,
  },
  nombreTarjeta: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 20,
  },
  textoSecundario: {
    color: C.secundario,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  iconoActividad: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoActividadTexto: {
    color: C.primario,
    fontSize: 20,
    fontWeight: '800',
  },

  /* CITAS Y OBSERVACIONES */
  citaContenedor: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F5F8F6',
    borderRadius: 10,
    padding: 11,
    marginTop: 14,
    gap: 8,
  },
  citaIcono: {
    fontSize: 13,
  },
  citaTexto: {
    flex: 1,
    color: C.texto,
    fontSize: 11,
    lineHeight: 17,
  },
  observaciones: {
    color: C.secundario,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 11,
  },
  botonVerDetalle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 13,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F0',
    gap: 5,
  },
  botonVerDetalleTexto: {
    color: C.primario,
    fontSize: 12,
    fontWeight: '800',
  },
  flechaDetalle: {
    color: C.primario,
    fontSize: 20,
    fontWeight: '700',
  },

  /* RECETAS */
  recetaCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconoReceta: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoRecetaTexto: {
    color: C.primario,
    fontSize: 21,
    fontWeight: '800',
  },
  subseccion: {
    marginTop: 17,
  },
  subseccionTituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 9,
  },
  subseccionIcono: {
    fontSize: 15,
  },
  subtitulo: {
    color: C.primario,
    fontSize: 13,
    fontWeight: '800',
  },
  medicamento: {
    backgroundColor: '#F5F8F6',
    borderRadius: 11,
    padding: 12,
    marginBottom: 8,
  },
  medicamentoNombre: {
    color: C.texto,
    fontSize: 13,
    fontWeight: '800',
  },
  medicamentoDetalle: {
    color: C.secundario,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },
  dietaContenedor: {
    backgroundColor: '#F5F8F6',
    borderRadius: 11,
    padding: 12,
  },
  dietaNombre: {
    color: C.texto,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },

  /* EVOLUCIÓN */
  evolucionCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 16,
  },
  iconoEvolucion: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoEvolucionTexto: {
    color: C.primario,
    fontSize: 22,
    fontWeight: '800',
  },
  lineaTiempo: {
    marginTop: 5,
  },

  /* EXPORTAR */
  botonExportar: {
    minHeight: 50,
    backgroundColor: C.primario,
    borderRadius: 12,
    marginTop: 7,
    marginBottom: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    elevation: 2,
    shadowColor: '#193D32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  exportarIcono: {
    color: C.blanco,
    fontSize: 21,
    fontWeight: '800',
  },
  exportarTexto: {
    color: C.blanco,
    fontSize: 13,
    fontWeight: '800',
  },

  /* ERROR */
  tarjetaError: {
    backgroundColor: C.blanco,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#F1DADA',
    alignItems: 'center',
  },
  errorIcono: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FCEEEE',
    color: '#B54747',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 22,
    fontWeight: '800',
    overflow: 'hidden',
    marginBottom: 10,
  },
  errorTitulo: {
    color: C.texto,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorTexto: {
    color: C.secundario,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
  },
  botonReintentar: {
    alignSelf: 'center',
    marginTop: 15,
  },
});
