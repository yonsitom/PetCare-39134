import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/atenciones/atenciones.jsx');

 // src/app/atenciones.jsx
// RF21-RF28: Consulta y visualización de atenciones.
// - Búsqueda + filtros Todas / Activas / Finalizadas (el filtro de
//   estado se aplica en la consulta: controlador -> DAO).
// - Cada tarjeta tiene "Ver detalle" y abre directo el detalle de
//   esa atención (activa o finalizada). Aquí NO se muestra el
//   historial de la mascota (eso está en Seguimiento).
//
// Arquitectura: Vista -> Controlador -> DAO -> Supabase.
// El menú lateral lo maneja EncabezadoPetCare.

import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import {
  listarAtenciones,
} from '../../controllers/atenciones/atencionesControlador';

import {
  obtenerFiltroEstadoInicial,
} from '../../services/atencion/atencionesFiltroServicio';


import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import BotonVolver from '../../components/layout/BotonVolver';



function obtenerTexto(valor, alternativo = 'No especificado') {
  if (valor === null || valor === undefined || valor === '') {
    return alternativo;
  }

  return String(valor);
}

function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function obtenerEstado(atencion) {
  return atencion?.estado ?? 'Sin estado';
}

function obtenerFecha(atencion) {
  const fecha = atencion?.fecha_inicio ?? atencion?.fecha_creacion;

  if (!fecha) {
    return 'Fecha no disponible';
  }

  const fechaConvertida = new Date(fecha);

  if (Number.isNaN(fechaConvertida.getTime())) {
    return String(fecha);
  }

  return fechaConvertida.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function obtenerColorEstado(estado) {
  const estadoNormalizado = normalizarTexto(estado);

  if (
    estadoNormalizado === 'activa' ||
    estadoNormalizado === 'activo'
  ) {
    return {
      fondo: '#E0F2E9',
      texto: '#19734B',
    };
  }

  if (
    estadoNormalizado === 'finalizada' ||
    estadoNormalizado === 'finalizado' ||
    estadoNormalizado === 'completada' ||
    estadoNormalizado === 'completado'
  ) {
    return {
      fondo: '#E2E8F0',
      texto: '#475569',
    };
  }

  if (
    estadoNormalizado === 'cancelada' ||
    estadoNormalizado === 'cancelado'
  ) {
    return {
      fondo: '#FEE2E2',
      texto: '#B91C1C',
    };
  }

  return {
    fondo: '#FEF3C7',
    texto: '#92400E',
  };
}

// Filtros de estado (se aplican en la consulta: controlador -> DAO).
const FILTROS = [
  { etiqueta: 'Todas', valor: 'Todas' },
  { etiqueta: 'Activas', valor: 'Activa' },
  { etiqueta: 'Finalizadas', valor: 'Finalizada' },
];

export default function Atenciones() {
  const router = useRouter();
  const parametros = useLocalSearchParams();

  const [atenciones, setAtenciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [errorCarga, setErrorCarga] = useState(false);

  // Desde Inicio ("Atenciones activas") llega estado=Activa.
  const [filtroEstado, setFiltroEstado] = useState(() =>
    obtenerFiltroEstadoInicial(parametros?.estado)
  );
  const [busqueda, setBusqueda] = useState('');

  const yaCargo = useRef(false);
  const filtroRef = useRef(filtroEstado);

  // RF21: la vista pide los datos al controlador con el filtro elegido.
  const cargarAtenciones = useCallback(async (esActualizacion = false) => {
    if (esActualizacion) setActualizando(true);
    else setCargando(true);

    setErrorCarga(false);

    try {
      const lista = await listarAtenciones({ estado: filtroRef.current });
      setAtenciones(Array.isArray(lista) ? lista : []);
    } catch (error) {
      log.error('Error al cargar las atenciones:', error);
      setErrorCarga(true);
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  // Al recibir el foco (también al volver del detalle) se actualiza.
  useFocusEffect(
    useCallback(() => {
      cargarAtenciones(yaCargo.current);
      yaCargo.current = true;
    }, [cargarAtenciones])
  );

  const cambiarFiltro = (valor) => {
    if (valor === filtroEstado) return;
    filtroRef.current = valor;
    setFiltroEstado(valor);
    cargarAtenciones(false);
  };

  // Búsqueda local: mascota, historia clínica, propietario, DNI o N.º.
  const atencionesFiltradas = useMemo(() => {
    const texto = normalizarTexto(busqueda);

    if (!texto) return atenciones;

    return atenciones.filter((atencion) =>
      [
        atencion?.atencion_id,
        atencion?.nombre_mascota,
        atencion?.numero_historia,
        atencion?.mascota?.especie,
        atencion?.nombre_propietario,
        atencion?.propietario?.documento_identidad,
        atencion?.observaciones,
      ].some((campo) => normalizarTexto(campo).includes(texto))
    );
  }, [atenciones, busqueda]);

  // "Ver detalle": va directo al detalle de esa atención.
  const abrirDetalleAtencion = useCallback(
    (atencion) => {
      const idTexto = String(atencion?.atencion_id ?? '').trim();

      if (!/^\d+$/.test(idTexto) || Number(idTexto) <= 0) {
        log.error('[ATENCIONES] Identificador no válido:', atencion);
        return;
      }

      router.push({
        pathname: '/atenciones/detalleAtencion',
        params: { atencion_id: idTexto },
      });
    },
    [router]
  );

  const volver = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/inicio');
  }, [router]);

  const renderizarAtencion = useCallback(
    ({ item }) => {
      const estado = obtenerEstado(item);
      const colores = obtenerColorEstado(estado);
      const mascota = item?.mascota;

      return (
        <TouchableOpacity
          style={estilos.tarjeta}
          onPress={() => abrirDetalleAtencion(item)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Ver detalle de la atención ${item?.atencion_id}`}
        >
          <View style={estilos.tarjetaEncabezado}>
            <View style={estilos.avatarMascota}>
              <Text style={estilos.avatarMascotaTexto}>
                {String(item?.nombre_mascota || 'M').trim().charAt(0).toUpperCase() || 'M'}
              </Text>
            </View>

            <View style={estilos.identificadorContenedor}>
              <Text style={estilos.nombreMascotaLista} numberOfLines={1}>
                {obtenerTexto(item?.nombre_mascota, 'Mascota sin nombre')}
              </Text>
              <Text style={estilos.textoMascota} numberOfLines={1}>
                {[mascota?.especie, `HC ${obtenerTexto(item?.numero_historia, '—')}`]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Text style={estilos.textoMascota} numberOfLines={1}>
                👤 {obtenerTexto(item?.nombre_propietario, 'Propietario no especificado')}
              </Text>
            </View>

            <View style={[estilos.etiquetaEstado, { backgroundColor: colores.fondo }]}>
              <Text style={[estilos.etiquetaEstadoTexto, { color: colores.texto }]}>
                {obtenerTexto(estado)}
              </Text>
            </View>
          </View>

          <View style={estilos.separador} />

          <View style={estilos.datoFila}>
            <Text style={estilos.datoEtiqueta}>Atención N.º {obtenerTexto(item?.atencion_id, '—')}</Text>
            <Text style={estilos.datoValor}>{obtenerFecha(item)}</Text>
          </View>

          {!!item?.observaciones && (
            <Text style={estilos.observacionesTexto} numberOfLines={2}>
              {item.observaciones}
            </Text>
          )}

          <View style={estilos.tarjetaPie}>
            <Text style={[estilos.verDetalleTexto, estilos.flex]}>Ver detalle</Text>
            <Text style={estilos.flechaDetalle}>›</Text>
          </View>
        </TouchableOpacity>
      );
    },
    [abrirDetalleAtencion]
  );

  const etiquetaFiltro = FILTROS.find((f) => f.valor === filtroEstado)?.etiqueta ?? 'Todas';

  return (
    <SafeAreaView style={estilos.pantalla}>
      <StatusBar barStyle="light-content" backgroundColor="#12665E" />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Atenciones' },
        ]}
      />

      <View style={estilos.contenido}>
        <View style={estilos.tituloFila}>
          <View style={estilos.tituloIzquierda}>
            <BotonVolver onPress={volver} />

            <View style={estilos.tituloTextos}>
              <Text style={estilos.titulo} numberOfLines={1}>Atenciones</Text>
              <Text style={estilos.subtitulo} numberOfLines={1}>
                Busca una atención y abre su detalle
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={estilos.botonNuevaAtencion}
            onPress={() => router.push('/atenciones/nuevaAtencion')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Registrar nueva atención"
          >
            <Text style={estilos.botonNuevaAtencionTexto}>+ Nueva atención</Text>
          </TouchableOpacity>
        </View>

        <View style={estilos.busquedaContenedor}>
          <Text style={estilos.iconoBusqueda}>⌕</Text>
          <TextInput
            style={estilos.campoBusqueda}
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar mascota, historia clínica o propietario..."
            placeholderTextColor="#94A3B8"
            returnKeyType="search"
            accessibilityLabel="Buscar atenciones"
          />
          {busqueda.length > 0 && (
            <TouchableOpacity
              onPress={() => setBusqueda('')}
              style={estilos.botonLimpiarBusqueda}
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
            >
              <Text style={estilos.botonLimpiarBusquedaTexto}>×</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={estilos.filtros}>
          {FILTROS.map((filtro) => {
            const seleccionado = filtroEstado === filtro.valor;

            return (
              <TouchableOpacity
                key={filtro.valor}
                style={[estilos.botonFiltro, seleccionado && estilos.botonFiltroSeleccionado]}
                onPress={() => cambiarFiltro(filtro.valor)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: seleccionado }}
              >
                <Text
                  style={[
                    estilos.botonFiltroTexto,
                    seleccionado && estilos.botonFiltroTextoSeleccionado,
                  ]}
                  numberOfLines={1}
                >
                  {filtro.etiqueta}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={estilos.resultadosFila}>
          <Text style={estilos.resultadosTexto}>
            {cargando
              ? 'Cargando atenciones...'
              : `${atencionesFiltradas.length} ${atencionesFiltradas.length === 1 ? 'atención' : 'atenciones'}`}
          </Text>
        </View>

        {cargando ? (
          <View style={estilos.estadoContenedor}>
            <ActivityIndicator size="large" color="#12665E" />
            <Text style={estilos.estadoTexto}>Cargando información...</Text>
          </View>
        ) : errorCarga ? (
          <View style={estilos.estadoContenedor}>
            <Text style={estilos.estadoIcono}>!</Text>
            <Text style={estilos.estadoTitulo}>No se pudo cargar la información</Text>
            <Text style={estilos.estadoTexto}>Comprueba tu conexión e inténtalo nuevamente.</Text>
            <TouchableOpacity
              style={estilos.botonReintentar}
              onPress={() => cargarAtenciones()}
              activeOpacity={0.85}
            >
              <Text style={estilos.botonReintentarTexto}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={atencionesFiltradas}
            keyExtractor={(item, indice) =>
              item?.atencion_id ? String(item.atencion_id) : `atencion-${indice}`
            }
            renderItem={renderizarAtencion}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={
              atencionesFiltradas.length === 0 ? estilos.listaVacia : estilos.listaContenido
            }
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={actualizando}
                onRefresh={() => cargarAtenciones(true)}
                colors={['#12665E']}
                tintColor="#12665E"
              />
            }
            ListEmptyComponent={
              <View style={estilos.estadoContenedor}>
                <Text style={estilos.estadoIcono}>⌕</Text>
                <Text style={estilos.estadoTitulo}>
                  {busqueda.trim()
                    ? 'No se encontraron atenciones'
                    : filtroEstado === 'Todas'
                      ? 'No hay atenciones registradas'
                      : `No hay atenciones ${etiquetaFiltro.toLowerCase()}`}
                </Text>
                <Text style={estilos.estadoTexto}>
                  {busqueda.trim()
                    ? 'Prueba con otro nombre, historia clínica o propietario.'
                    : 'Las atenciones aparecerán aquí.'}
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  pantalla: {
    flex: 1,
    backgroundColor: '#F4F7F7',
  },

  contenido: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 8,
  },

  migasPan: {
    color: '#64748B',
    fontSize: 12,
    marginBottom: 10,
  },

  tituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 8,
  },

  tituloIzquierda: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },

  botonVolver: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  botonVolverTexto: {
    color: '#12665E',
    fontSize: 32,
    lineHeight: 34,
    marginTop: -4,
  },

  tituloTextos: {
    flex: 1,
    minWidth: 0,
  },

  titulo: {
    color: '#153A36',
    fontSize: 23,
    fontWeight: '800',
  },

  subtitulo: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 3,
  },

  botonNuevaAtencion: {
    backgroundColor: '#12665E',
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  botonNuevaAtencionTexto: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  busquedaContenedor: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
    borderRadius: 13,
    paddingHorizontal: 12,
    marginBottom: 14,
  },

  iconoBusqueda: {
    color: '#64748B',
    fontSize: 27,
    marginRight: 8,
    lineHeight: 31,
  },

  campoBusqueda: {
    flex: 1,
    minHeight: 46,
    color: '#1E293B',
    fontSize: 13,
    paddingVertical: 8,
  },

  botonLimpiarBusqueda: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EFED',
  },

  botonLimpiarBusquedaTexto: {
    color: '#12665E',
    fontSize: 21,
    lineHeight: 24,
  },

  filtros: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 14,
  },

  botonFiltro: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
  },

  botonFiltroSeleccionado: {
    backgroundColor: '#12665E',
    borderColor: '#12665E',
  },

  botonFiltroTexto: {
    color: '#52636A',
    fontSize: 13,
    fontWeight: '600',
  },

  botonFiltroTextoSeleccionado: {
    color: '#FFFFFF',
  },

  resultadosFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },

  resultadosTexto: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },

  listaContenido: {
    paddingBottom: 24,
  },

  listaVacia: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 30,
  },

  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    padding: 15,
    marginBottom: 12,
    shadowColor: '#153A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },

  tarjetaEncabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  identificadorContenedor: {
    flex: 1,
    minWidth: 0,
  },

  nombreMascotaTitulo: {
    color: '#153A36',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },

  identificadorEtiqueta: {
    color: '#64748B',
    fontSize: 11,
    marginBottom: 3,
  },

  identificadorValor: {
    color: '#153A36',
    fontSize: 16,
    fontWeight: '800',
  },

  etiquetaEstado: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },

  etiquetaEstadoTexto: {
    fontSize: 11,
    fontWeight: '700',
  },

  separador: {
    height: 1,
    backgroundColor: '#EDF1F0',
    marginVertical: 13,
  },

  datoFila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
    gap: 12,
  },

  datoEtiqueta: {
    color: '#64748B',
    fontSize: 12,
    flex: 0.85,
  },

  datoValor: {
    color: '#253B3A',
    fontSize: 12,
    fontWeight: '600',
    flex: 1.3,
    textAlign: 'right',
  },

  observacionesContenedor: {
    marginTop: 2,
    marginBottom: 8,
  },

  observacionesTexto: {
    color: '#475569',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },

  tarjetaPie: {
    borderTopWidth: 1,
    borderTopColor: '#EDF1F0',
    marginTop: 5,
    paddingTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  verDetalleTexto: {
    color: '#12665E',
    fontSize: 12,
    fontWeight: '700',
  },

  flechaDetalle: {
    color: '#12665E',
    fontSize: 23,
    marginLeft: 6,
    lineHeight: 24,
  },

  estadoContenedor: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },

  estadoIcono: {
    color: '#12665E',
    fontSize: 34,
    fontWeight: '700',
    marginBottom: 12,
  },

  estadoTitulo: {
    color: '#153A36',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 7,
  },

  estadoTexto: {
    color: '#64748B',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },

  botonReintentar: {
    backgroundColor: '#12665E',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 16,
  },

  flex: { flex: 1 },

  avatarMascota: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#DDF2ED',
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarMascotaTexto: { color: '#12665E', fontSize: 18, fontWeight: '800' },

  nombreMascotaLista: { color: '#153A36', fontSize: 16, fontWeight: '800' },

  textoMascota: { color: '#64748B', fontSize: 12, marginTop: 3 },

  resumenMascota: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    padding: 14,
    marginBottom: 12,
  },

  botonVerAtencion: {
    marginTop: 6,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: '#12665E',
    alignItems: 'center',
    justifyContent: 'center',
  },

  botonVerAtencionTexto: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  botonReintentarTexto: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
