
/**
 * ============================================================
 * PETCARE - SEGUIMIENTO (2/3): HISTORIAL DE LA MASCOTA
 * ============================================================
 *
 * Diseño visual actualizado.
 * Se conserva la lógica, consultas, relaciones y navegación.
 *
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';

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

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { consultarHistorialMascotaSeguimientoControlador } from '../../controllers/seguimiento/seguimientoDetalleControlador';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';

import {
  AvatarMascota,
  C,
  CabeceraSeguimiento,
  Estado,
  SinDatos,
  codigoAtencion,
  colorEstado,
  es,
  etiquetaHC,
  fecha,
  nombrePropietario,
} from '../../components/seguimiento/elementosSeguimiento';

// ============================================================
// CALCULAR EDAD
// ============================================================

function edad(fechaNacimiento) {
  const m = String(fechaNacimiento ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!m) return null;

  const nacimiento = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const hoy = new Date();

  if (nacimiento > hoy) return null;

  let anios = hoy.getFullYear() - nacimiento.getFullYear();
  let meses = hoy.getMonth() - nacimiento.getMonth();

  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;

  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }

  if (anios > 0) return `${anios} ${anios === 1 ? 'año' : 'años'}`;
  if (meses > 0) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;

  return 'Menos de 1 mes';
}

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

export default function HistorialMascotaSeguimiento() {
  const { numeroHistoria } = useLocalSearchParams();

  const [historial, setHistorial] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');

  const yaCargo = useRef(false);

  // ----------------------------------------------------------
  // CARGAR HISTORIAL
  // ----------------------------------------------------------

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
        setHistorial(
          await consultarHistorialMascotaSeguimientoControlador(
            String(numeroHistoria)
          )
        );
      } catch (e) {
        setError(
          e?.message || 'No se pudo cargar el historial de la mascota.'
        );
      } finally {
        setCargando(false);
        setActualizando(false);
      }
    },
    [numeroHistoria]
  );

  // Se recarga al volver a la pantalla.
  useFocusEffect(
    useCallback(() => {
      cargar(yaCargo.current);
      yaCargo.current = true;
    }, [cargar])
  );

  const mascota = historial?.mascota;

  // ----------------------------------------------------------
  // ORDENAR ATENCIONES Y EVITAR REPETIDAS
  // ----------------------------------------------------------

  const atenciones = useMemo(() => {
    const vistas = new Set();

    return [...(historial?.atenciones ?? [])]
      .filter((atencion) => {
        const id = String(atencion?.atencion_id ?? '');

        if (!id || vistas.has(id)) return false;

        vistas.add(id);
        return true;
      })
      .sort(
        (a, b) =>
          String(b?.fecha_inicio ?? '').localeCompare(
            String(a?.fecha_inicio ?? '')
          ) ||
          Number(b?.atencion_id ?? 0) - Number(a?.atencion_id ?? 0)
      );
  }, [historial]);

  // ----------------------------------------------------------
  // NAVEGACIÓN
  // ----------------------------------------------------------

  const volver = () =>
    router.canGoBack()
      ? router.back()
      : router.replace('/seguimientos/seguimiento');

  const abrirAtencion = (atencion) =>
    router.push({
      pathname: '/seguimiento/detalle',
      params: {
        atencionId: String(atencion.atencion_id),
        numeroHistoria: String(
          atencion.numero_historia ?? numeroHistoria ?? ''
        ),
      },
    });

  // ----------------------------------------------------------
  // DATOS BÁSICOS DE LA MASCOTA
  // ----------------------------------------------------------

  const datosBasicos = [
    { etiqueta: 'Especie', valor: mascota?.especie },
    { etiqueta: 'Sexo', valor: mascota?.sexo },
    { etiqueta: 'Edad', valor: edad(mascota?.fecha_nacimiento) },
    { etiqueta: 'Color', valor: mascota?.color },
  ].filter((dato) => dato.valor);

  // ==========================================================
  // VISTA
  // ==========================================================

  return (
    <SafeAreaView style={es.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          {
            etiqueta: 'Seguimiento',
            ruta: '/seguimientos/seguimiento',
          },
          {
            etiqueta: mascota?.nombre || 'Mascota',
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
          titulo="Historial de la mascota"
          onVolver={volver}
        />

        {/* ================================================== */}
        {/* CARGANDO                                            */}
        {/* ================================================== */}

        {cargando ? (
          <View style={es.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={es.secundario}>Cargando historial...</Text>
          </View>
        ) : error ? (
          /* ================================================== */
          /* ERROR                                               */
          /* ================================================== */

          <View style={es.tarjetaError}>
            <Text style={es.errorTitulo}>
              No se pudo cargar el historial
            </Text>

            <Text style={es.error}>{error}</Text>

            <TouchableOpacity
              style={[es.boton, s.botonReintentar]}
              onPress={() => cargar(false)}
            >
              <Text style={es.botonTexto}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* ================================================ */}
            {/* PERFIL DE LA MASCOTA                             */}
            {/* ================================================ */}

            <View style={s.perfil}>
              <View style={s.perfilCabecera}>
                <View style={s.avatarContenedor}>
                  <AvatarMascota
                    especie={mascota?.especie}
                    tamano={68}
                  />
                </View>

                <View style={s.identidad}>
                  <Text style={s.nombre} numberOfLines={1}>
                    {mascota?.nombre || 'Mascota'}
                  </Text>

                  <View style={s.historiaBadge}>
                    <Text style={s.historiaTexto}>
                      {etiquetaHC(
                        mascota?.numero_historia ?? numeroHistoria
                      )}
                    </Text>
                  </View>

                  <Text style={s.raza} numberOfLines={1}>
                    {mascota?.raza
                      ? `Raza: ${mascota.raza}`
                      : 'Raza no registrada'}
                  </Text>
                </View>
              </View>

              {/* DATOS BÁSICOS */}

              {datosBasicos.length > 0 ? (
                <>
                  <View style={s.separador} />

                  <Text style={s.subtituloDatos}>
                    INFORMACIÓN GENERAL
                  </Text>

                  <View style={s.gridDatos}>
                    {datosBasicos.map((dato) => (
                      <View
                        key={dato.etiqueta}
                        style={s.datoItem}
                      >
                        <Text style={s.datoEtiqueta}>
                          {dato.etiqueta}
                        </Text>

                        <Text style={s.datoValor} numberOfLines={1}>
                          {dato.valor}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {/* PROPIETARIO */}

              {historial?.propietario ? (
                <>
                  <View style={s.separador} />

                  <View style={s.propietarioFila}>
                    <View style={s.iconoPropietario}>
                      <Text style={s.iconoPropietarioTexto}>
                        P
                      </Text>
                    </View>

                    <View style={s.propietarioDatos}>
                      <Text style={s.propietarioEtiqueta}>
                        PROPIETARIO
                      </Text>

                      <Text
                        style={s.propietarioNombre}
                        numberOfLines={1}
                      >
                        {nombrePropietario(historial.propietario)}
                      </Text>

                      {historial.propietario.telefono ? (
                        <Text style={s.telefono}>
                          {historial.propietario.telefono}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            {/* ================================================ */}
            {/* TÍTULO DEL HISTORIAL                              */}
            {/* ================================================ */}

            <View style={s.encabezadoAtenciones}>
              <View style={s.encabezadoAtencionesTexto}>
                <Text style={s.tituloAtenciones}>
                  Historial de atenciones
                </Text>

                <Text style={s.descripcionAtenciones}>
                  Registro cronológico de consultas y atenciones
                </Text>
              </View>

              <View style={s.contador}>
                <Text style={s.contadorNumero}>
                  {atenciones.length}
                </Text>
                <Text style={s.contadorEtiqueta}>
                  {atenciones.length === 1 ? 'atención' : 'atenciones'}
                </Text>
              </View>
            </View>

            {/* ================================================ */}
            {/* SIN ATENCIONES                                    */}
            {/* ================================================ */}

            {atenciones.length === 0 ? (
              <View style={s.sinAtenciones}>
                <SinDatos mensaje="Esta mascota todavía no tiene atenciones." />
              </View>
            ) : (
              /* ================================================ */
              /* LÍNEA DE TIEMPO                                   */
              /* ================================================ */

              <View style={s.lineaTiempo}>
                {atenciones.map((atencion, indice) => {
                  const ultima = indice === atenciones.length - 1;

                  return (
                    <View
                      key={String(atencion.atencion_id)}
                      style={s.paso}
                    >
                      {/* CARRIL DE LA LÍNEA DE TIEMPO */}

                      <View style={s.carril}>
                        <View
                          style={[
                            s.punto,
                            {
                              borderColor: colorEstado(atencion.estado),
                            },
                          ]}
                        />

                        {!ultima ? <View style={s.linea} /> : null}
                      </View>

                      {/* TARJETA DE ATENCIÓN */}

                      <View style={s.tarjetaAtencion}>
                        <View style={s.tarjetaCabecera}>
                          <View style={s.fechaContenedor}>
                            <Text style={s.fecha}>
                              {fecha(atencion.fecha_inicio) || 'Sin fecha'}
                            </Text>

                            <Text style={s.codigo}>
                              {codigoAtencion(atencion.atencion_id)}
                            </Text>
                          </View>

                          <Estado valor={atencion.estado} />
                        </View>

                        <View style={s.motivoContenedor}>
                          <Text style={s.motivoEtiqueta}>
                            MOTIVO DE CONSULTA
                          </Text>

                          <Text style={s.motivo} numberOfLines={2}>
                            {atencion.motivo_consulta ||
                              'Sin motivo registrado'}
                          </Text>
                        </View>

                        <View style={s.separadorTarjeta} />

                        <TouchableOpacity
                          style={s.verDetalle}
                          onPress={() => abrirAtencion(atencion)}
                          activeOpacity={0.75}
                          accessibilityRole="button"
                          accessibilityLabel={`Ver detalle de ${codigoAtencion(
                            atencion.atencion_id
                          )}`}
                        >
                          <Text style={s.verDetalleTexto}>
                            Ver detalle
                          </Text>

                          <Text style={s.flechaDetalle}>›</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ============================================================
// ESTILOS
// ============================================================

const s = StyleSheet.create({
  contenido: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 50,
  },

  // PERFIL DE MASCOTA

  perfil: {
    backgroundColor: C.blanco,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 18,
    marginBottom: 26,
    shadowColor: '#243746',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },

  perfilCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },

  avatarContenedor: {
    width: 76,
    height: 76,
    borderRadius: 15,
    backgroundColor: '#E8F5F1',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  identidad: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },

  nombre: {
    color: C.titulo,
    fontSize: 22,
    fontWeight: '800',
  },

  historiaBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E8F5F1',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },

  historiaTexto: {
    color: C.primario,
    fontSize: 11,
    fontWeight: '800',
  },

  raza: {
    color: C.secundario,
    fontSize: 12,
    fontWeight: '500',
  },

  separador: {
    height: 1,
    backgroundColor: '#EEF2F2',
    marginVertical: 16,
  },

  subtituloDatos: {
    color: C.secundario,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 12,
  },

  gridDatos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
  },

  datoItem: {
    width: '50%',
    paddingRight: 8,
    gap: 4,
  },

  datoEtiqueta: {
    color: C.secundario,
    fontSize: 11,
    fontWeight: '500',
  },

  datoValor: {
    color: C.titulo,
    fontSize: 13,
    fontWeight: '700',
  },

  // PROPIETARIO

  propietarioFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  iconoPropietario: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#E8F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconoPropietarioTexto: {
    color: C.primario,
    fontSize: 15,
    fontWeight: '800',
  },

  propietarioDatos: {
    flex: 1,
    gap: 3,
  },

  propietarioEtiqueta: {
    color: C.secundario,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  propietarioNombre: {
    color: C.titulo,
    fontSize: 13,
    fontWeight: '700',
  },

  telefono: {
    color: C.secundario,
    fontSize: 12,
  },

  // ENCABEZADO DE ATENCIONES

  encabezadoAtenciones: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 17,
  },

  encabezadoAtencionesTexto: {
    flex: 1,
    gap: 4,
  },

  tituloAtenciones: {
    color: C.titulo,
    fontSize: 18,
    fontWeight: '800',
  },

  descripcionAtenciones: {
    color: C.secundario,
    fontSize: 11,
  },

  contador: {
    minWidth: 55,
    backgroundColor: '#E8F5F1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },

  contadorNumero: {
    color: C.primario,
    fontSize: 17,
    fontWeight: '800',
  },

  contadorEtiqueta: {
    color: C.primario,
    fontSize: 9,
    fontWeight: '600',
  },

  // LÍNEA DE TIEMPO

  lineaTiempo: {
    paddingLeft: 2,
  },

  paso: {
    flexDirection: 'row',
    gap: 11,
  },

  carril: {
    width: 17,
    alignItems: 'center',
  },

  punto: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    backgroundColor: C.blanco,
    marginTop: 19,
    zIndex: 1,
  },

  linea: {
    flex: 1,
    width: 2,
    backgroundColor: '#D7E3E0',
    marginTop: 2,
  },

  // TARJETA DE ATENCIÓN

  tarjetaAtencion: {
    flex: 1,
    minWidth: 0,
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 15,
    marginBottom: 14,
    shadowColor: '#243746',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 6,
    elevation: 1,
  },

  tarjetaCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  fechaContenedor: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  fecha: {
    color: C.titulo,
    fontSize: 15,
    fontWeight: '800',
  },

  codigo: {
    color: C.secundario,
    fontSize: 11,
    fontWeight: '600',
  },

  motivoContenedor: {
    marginTop: 16,
    gap: 5,
  },

  motivoEtiqueta: {
    color: C.secundario,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  motivo: {
    color: C.texto,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },

  separadorTarjeta: {
    height: 1,
    backgroundColor: '#EEF2F2',
    marginTop: 14,
  },

  verDetalle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 7,
    paddingTop: 12,
  },

  verDetalleTexto: {
    color: C.primario,
    fontSize: 12,
    fontWeight: '800',
  },

  flechaDetalle: {
    color: C.primario,
    fontSize: 21,
    lineHeight: 21,
    fontWeight: '600',
  },

  // ESTADOS VACÍOS Y ERROR

  sinAtenciones: {
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 15,
    padding: 16,
  },

  botonReintentar: {
    alignSelf: 'flex-start',
    marginTop: 12,
  },
});
