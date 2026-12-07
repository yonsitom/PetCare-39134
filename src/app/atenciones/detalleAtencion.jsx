import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/atenciones/detalleAtencion.jsx');
/**
 * ============================================================
 * PETCARE - DETALLE DE ATENCIÓN
 * ============================================================
 *
 * RF24: Consultar actividades y datos de atención.
 * RF25: Consultar estado y finalización de atención.
 * RF32: Editar y eliminar actividades.
 * RF39: Mostrar porcentaje de avance.
 *
 * RECETAS:
 * - Se consultan directamente desde recetas.atencion_id.
 * - No dependen de actividades ni de consultas.
 * - No participan en el porcentaje de avance.
 * - Las recetas con eliminado = true no aparecen.
 * - Se conservan para el historial de Administración.
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useFocusEffect,
  useLocalSearchParams,
  router,
} from 'expo-router';

import { supabase } from '../../services/supabase';
import { consultarDatosConsultaDeAtencion } from '../../dao/atencion/atencionesDAO';
import { avisar } from '../../utils/avisos';

import {
  obtenerActividadesYPorcentajeAvance,
  verificarAtencionListaParaFinalizarServicio,
  finalizarAtencionServicio,
  suscribirCambiosAtencionServicio,
  cancelarSuscripcionAtencionServicio,
} from '../../services/atencion/actividadesServicio';


import { calcularProgresoAtencion } from '../../services/atencion/progresoAtencion';

import {
  eliminarActividad,
} from '../../controllers/actividades/actividadesControlador';

import {
  obtenerRecetasPorAtencionServicio,
} from '../../services/recetas/recetasServicio';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';


import BotonVolver from '../../components/layout/BotonVolver';

// ============================================================
// PALETA
// ============================================================

const C = {
  fondo: '#F4F8F7',
  verde: '#12665E',
  verdeOscuro: '#104F49',
  verdeClaro: '#E6F4EF',
  texto: '#243746',
  secundario: '#718096',
  blanco: '#FFFFFF',
  borde: '#E0EAE7',
  naranja: '#FFF2D8',
  naranjaTexto: '#96620A',
  rojo: '#FCE8E8',
  rojoTexto: '#B42318',
  azul: '#2563EB',
};

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function normalizarIdAtencion(valor) {
  if (Array.isArray(valor)) {
    return normalizarIdAtencion(valor[0]);
  }

  if (valor && typeof valor === 'object') {
    return normalizarIdAtencion(
      valor.atencion_id ??
      valor.atencionId ??
      valor.id ??
      valor.value
    );
  }

  if (
    typeof valor !== 'string' &&
    typeof valor !== 'number'
  ) {
    return null;
  }

  const texto = String(valor).trim();

  if (!/^\d+$/.test(texto)) {
    return null;
  }

  const numero = Number(texto);

  return Number.isSafeInteger(numero) && numero > 0
    ? String(numero)
    : null;
}

function fechaLegible(fecha) {
  if (!fecha) return 'No registrado';

  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) {
    return 'No disponible';
  }

  return valor.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function nombreTipo(actividad) {
  return (
    actividad?.tipos_actividad?.nombre ||
    actividad?.tipo ||
    'Actividad'
  );
}

// La consulta inicial se muestra como sección propia, no como actividad.
function esConsulta(actividad) {
  const tipo = String(
    actividad?.tipos_actividad?.codigo ||
      actividad?.tipo ||
      actividad?.tipos_actividad?.nombre ||
      ''
  )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  return tipo === 'consulta';
}

function textoODefecto(valor, sufijo = '') {
  if (valor === null || valor === undefined || String(valor).trim() === '') {
    return 'Sin registrar';
  }

  return `${valor}${sufijo}`;
}

function estadoVisible(actividad) {
  return actividad?.estado || 'Pendiente';
}


// Misma regla que el servicio (progresoAtencion.js).
function todasLasActividadesProcesadas(lista) {
  return calcularProgresoAtencion(lista).listaParaFinalizar;
}

function colorEstado(estado) {
  const normalizado = String(estado || '')
    .trim()
    .toLowerCase();

  if (
    normalizado === 'completada' ||
    normalizado === 'finalizada'
  ) {
    return {
      fondo: C.verdeClaro,
      texto: C.verdeOscuro,
    };
  }

  if (
    normalizado === 'no realizada' ||
    normalizado === 'cancelada'
  ) {
    return {
      fondo: C.rojo,
      texto: C.rojoTexto,
    };
  }

  return {
    fondo: C.naranja,
    texto: C.naranjaTexto,
  };
}

function normalizarListaRecetas(resultado) {
  if (Array.isArray(resultado)) return resultado;

  if (Array.isArray(resultado?.recetas)) {
    return resultado.recetas;
  }

  if (Array.isArray(resultado?.data)) {
    return resultado.data;
  }

  if (Array.isArray(resultado?.resultado)) {
    return resultado.resultado;
  }

  return [];
}

function obtenerNombreMascota(registro) {
  return (
    registro?.nombre_mascota ||
    registro?.nombre ||
    registro?.nombre_completo ||
    registro?.mascota_nombre ||
    'Nombre no disponible'
  );
}

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

export default function DetalleAtencionScreen() {
  const parametros = useLocalSearchParams();

  const parametroId =
    parametros.atencion_id ??
    parametros.atencionId ??
    parametros.id;

  const atencionId = normalizarIdAtencion(parametroId);

  // ==========================================================
  // ESTADOS
  // ==========================================================

  const [menuAbierto, setMenuAbierto] = useState(false);

  const [atencion, setAtencion] = useState(null);
  const [mascota, setMascota] = useState(null);

  const [actividades, setActividades] = useState([]);
  const [porcentaje, setPorcentaje] = useState(0);

  const [datosConsulta, setDatosConsulta] = useState(null);
  const [listaParaFinalizar, setListaParaFinalizar] =
    useState(false);

  const [
    modalFinalizacionVisible,
    setModalFinalizacionVisible,
  ] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [eliminandoId, setEliminandoId] = useState(null);

  const [errorCarga, setErrorCarga] = useState('');

  // RECETAS

  const [recetas, setRecetas] = useState([]);

  // Evolución posterior: se registra al marcar cada actividad como
  // realizada; aquí solo se muestra.
  
  const [cargandoRecetas, setCargandoRecetas] = useState(false);
  const [errorRecetas, setErrorRecetas] = useState('');

  // ==========================================================
  // CONSULTAR MASCOTA
  // ==========================================================

  const cargarMascota = useCallback(async numeroHistoria => {
    if (!numeroHistoria) {
      setMascota(null);
      return;
    }

    const { data, error } = await supabase
      .from('mascotas')
      .select('*')
      .eq('numero_historia', numeroHistoria)
      .maybeSingle();

    if (error) {
      log.error(
        '[DETALLE ATENCIÓN] Error consultando mascota:',
        error
      );

      setMascota(null);
      return;
    }

    setMascota(data || null);
  }, []);

  // ==========================================================
  // CONSULTAR RECETAS
  // ==========================================================


  const cargarRecetas = useCallback(async idAtencion => {
    if (!idAtencion) {
      setRecetas([]);
      setErrorRecetas(
        'No se identificó la atención para consultar sus recetas.'
      );
      return;
    }

    setCargandoRecetas(true);
    setErrorRecetas('');

    try {
      const resultado =
        await obtenerRecetasPorAtencionServicio(idAtencion);

      const lista = normalizarListaRecetas(resultado);

      const vigentes = lista.filter(
        receta =>
          receta &&
          receta.eliminado !== true
      );

      const ordenadas = [...vigentes].sort((a, b) => {
        const fechaA = new Date(
          a?.fecha_registro || 0
        ).getTime();

        const fechaB = new Date(
          b?.fecha_registro || 0
        ).getTime();

        return fechaB - fechaA;
      });

      setRecetas(ordenadas);
    } catch (error) {
      log.error(
        '[DETALLE ATENCIÓN] Error consultando recetas:',
        error
      );

      setRecetas([]);

      setErrorRecetas(
        error?.message ||
        'No se pudieron cargar las recetas de esta atención.'
      );
    } finally {
      setCargandoRecetas(false);
    }
  }, []);

  // ==========================================================
  // CONSULTAR DETALLE COMPLETO
  // ==========================================================

  const cargarDetalle = useCallback(async (esActualizacion = false) => {
    if (!atencionId) {
        log.error(
        '[DETALLE ATENCIÓN] Identificador recibido:',
        parametroId
      );

      setErrorCarga(
        'El identificador de la atención no es válido. Regresa a Seguimiento e inténtalo nuevamente.'
      );

      setAtencion(null);
      setMascota(null);
      setActividades([]);
      setRecetas([]);
      setPorcentaje(0);
      setListaParaFinalizar(false);
      setCargando(false);
      setActualizando(false);

      return;
    }

    if (esActualizacion) {
      setActualizando(true);
    } else {
      setCargando(true);
    }

    setErrorCarga('');
    setListaParaFinalizar(false);

    try {
      // ------------------------------------------------------
      // 1. CONSULTAR ATENCIÓN
      // ------------------------------------------------------

      const { data, error } = await supabase
        .from('atenciones')
        .select(`
          atencion_id,
          numero_historia,
          fecha_inicio,
          fecha_fin,
          estado
        `)
        .eq('atencion_id', Number(atencionId))
        .maybeSingle();

      if (error) {
        log.error(
          '[DETALLE ATENCIÓN] Error Supabase:',
          error
        );

        throw error;
      }

      if (!data) {
        setAtencion(null);
        setMascota(null);
        setActividades([]);
        setRecetas([]);
        setPorcentaje(0);
        setErrorCarga(
          'No se encontró la atención solicitada. Verifica el identificador recibido desde Seguimiento.'
        );

        return;
      }

      setAtencion(data);

      // ------------------------------------------------------
      // 2. CONSULTAR MASCOTA
      // ------------------------------------------------------

      await cargarMascota(data.numero_historia);

      // ------------------------------------------------------
      // 3. CONSULTAR ACTIVIDADES
      // ------------------------------------------------------

      const resultadoActividades =
        await obtenerActividadesYPorcentajeAvance(
          data.atencion_id
        );

      const listaActividades = Array.isArray(
        resultadoActividades?.actividades
      )
        ? resultadoActividades.actividades.filter(
            actividad =>
              actividad &&
              actividad.eliminado !== true
          )
        : [];

      setActividades(listaActividades);

      // ------------------------------------------------------
      // 4. CALCULAR PORCENTAJE
      // ------------------------------------------------------

      // Datos de la consulta inicial (sección aparte).
      consultarDatosConsultaDeAtencion(data.atencion_id)
        .then(setDatosConsulta)
        .catch(() => setDatosConsulta(null));

      // Avance con la función única (lo guardado en cada actividad).
      setPorcentaje(
        calcularProgresoAtencion(listaActividades, {
          estadoAtencion: data.estado,
        }).porcentaje
      );

      // ------------------------------------------------------
      // 5. CONSULTAR RECETAS INDEPENDIENTEMENTE
      // ------------------------------------------------------

await cargarRecetas(data.atencion_id);
      // ------------------------------------------------------
      // 6. VALIDAR FINALIZACIÓN
      // ------------------------------------------------------

      const estaActiva =
        String(data.estado || '')
          .trim()
          .toLowerCase() === 'activa';

      setListaParaFinalizar(
        estaActiva &&
        todasLasActividadesProcesadas(listaActividades)
      );

    } catch (error) {
      log.error(
        '[DETALLE ATENCIÓN] Error cargando información:',
        error
      );

      setListaParaFinalizar(false);

      setErrorCarga(
        error?.message ||
        'No se pudo cargar la información de la atención.'
      );
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, [
    atencionId,
    cargarMascota,
    cargarRecetas,
  ]);

  // ==========================================================
  // CARGA INICIAL
  // ==========================================================

  useEffect(() => {
    cargarDetalle();
  }, [cargarDetalle]);

  // ==========================================================
  // ACTUALIZAR RECETAS AL REGRESAR DEL DETALLE
  // ==========================================================

  // Al volver (p. ej. después de reactivar o cambiar el estado de
  // una actividad) se recarga TODO: actividades, barra de progreso,
  // contadores y recetas, sin recargar la app.
  const yaEnfocada = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (yaEnfocada.current) {
        cargarDetalle(true);
      }

      yaEnfocada.current = true;
      return undefined;
    }, [cargarDetalle])
  );
// ============================================================
// SINCRONIZACIÓN EN TIEMPO REAL CON CITAS
// ============================================================

useEffect(() => {
  if (!atencionId) return undefined;

  const suscripcion = suscribirCambiosAtencionServicio(
    Number(atencionId),
    () => {
      cargarDetalle(true);
    }
  );

  return () => {
    if (suscripcion) {
      cancelarSuscripcionAtencionServicio(suscripcion);
    }
  };
}, [atencionId, cargarDetalle]);

  // ==========================================================
  // NAVEGACIÓN
  // ==========================================================

  function volverAAtenciones() {
    setMenuAbierto(false);
    router.replace('/atenciones/atenciones');
  }

  function abrirDetalleActividad(actividad) {
    if (!actividad?.actividad_id) {
      Alert.alert(
        'No se puede abrir el detalle',
        'No se recibió el identificador de la actividad.'
      );
      return;
    }

    router.push({
      pathname: '/actividades/detalleActividad',
      params: {
        actividad_id: String(actividad.actividad_id),
        actividad: JSON.stringify(actividad),
        atencion_id: String(atencion?.atencion_id || ''),
        numero_historia: String(atencion?.numero_historia || ''),
        atencion_estado: String(atencion?.estado || ''),
      },
    });
  }

  function abrirEdicionActividad(actividad) {
    if (!actividad?.actividad_id || !atencion?.atencion_id) {
      Alert.alert(
        'No se puede editar',
        'No se encontró la información necesaria de la actividad.'
      );
      return;
    }

    router.push({
      pathname: '/actividades/editarActividad',
      params: {
        actividad_id: String(actividad.actividad_id),
        atencion_id: String(atencion.atencion_id),
        estado: String(actividad.estado ?? ''),
        atencion_estado: String(atencion.estado ?? ''),
        descripcion: String(actividad.observaciones ?? ''),
      },
    });
  }

  // ==========================================================
  // ELIMINAR ACTIVIDAD
  // ==========================================================

  async function ejecutarEliminacionActividad(actividad) {
    const actividadId = actividad?.actividad_id;

    if (!actividadId || eliminandoId !== null) return;

    setEliminandoId(actividadId);

    try {
      await eliminarActividad(actividadId);

      await cargarDetalle(true);

      Alert.alert(
        'Actividad eliminada',
        'La actividad se eliminó correctamente. Sus registros clínicos relacionados se conservaron.'
      );
    } catch (error) {
      log.error(
        '[DETALLE ATENCIÓN] Error eliminando actividad:',
        error
      );

      Alert.alert(
        'No se pudo eliminar',
        error?.message ||
        'Ocurrió un error al eliminar la actividad.'
      );
    } finally {
      setEliminandoId(null);
    }
  }

  function confirmarEliminacionActividad(actividad) {
    Alert.alert(
      'Eliminar actividad',
      `¿Estás seguro de que deseas eliminar la actividad "${nombreTipo(actividad)}" N.° ${actividad.actividad_id}?\n\nLa eliminación será lógica y se conservarán sus registros clínicos relacionados.`,
      [
        {
          text: 'Cancelar',
          style: 'cancel',
        },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => ejecutarEliminacionActividad(actividad),
        },
      ]
    );
  }

  // ==========================================================
  // REGISTRAR ACTIVIDAD
  // ==========================================================

  function abrirRegistroActividad() {
    if (!atencion?.atencion_id) return;

    router.push({
      pathname: '/actividades/registrarActividad',
      params: {
        atencion_id: String(atencion.atencion_id),
        numero_historia: String(atencion.numero_historia || ''),
      },
    });
  }

  // ==========================================================
  // REGISTRAR RECETA
  // ==========================================================

  function abrirRegistroReceta() {
    if (!atencion?.atencion_id) {
      Alert.alert(
        'No se puede registrar la receta',
        'No se encontró el identificador de la atención.'
      );
      return;
    }

    setMenuAbierto(false);

    router.push({
      pathname: '/recetas/registrar',
      params: {
        atencion_id: String(atencion.atencion_id),
        numero_historia: String(atencion.numero_historia || ''),
      },
    });
  }

  // ==========================================================
  // DETALLE DE RECETA
  // ==========================================================

  function abrirDetalleReceta(receta) {
    if (!receta?.receta_id) {
      Alert.alert(
        'No se puede abrir la receta',
        'No se encontró el identificador de la receta.'
      );
      return;
    }

    router.push({
      pathname: '/recetas/detalle',
      params: {
        receta_id: String(receta.receta_id),
        atencion_id: String(atencion?.atencion_id || ''),
        numero_historia: String(atencion?.numero_historia || ''),
      },
    });
  }

  // ==========================================================
  // CONFIRMAR FINALIZACIÓN
  // ==========================================================

  function confirmarFinalizacion() {
    if (
      !listaParaFinalizar ||
      !atencion ||
      finalizando
    ) {
      avisar(
        'Atención no disponible',
        'La atención debe estar activa y todas sus actividades vigentes deben estar procesadas.'
      );

      return;
    }

    setModalFinalizacionVisible(true);
  }

  // ==========================================================
  // EJECUTAR FINALIZACIÓN
  // ==========================================================

  async function ejecutarFinalizacion() {
    if (!atencion?.atencion_id || finalizando) return;

    const sigueActiva =
      String(atencion.estado || '')
        .trim()
        .toLowerCase() === 'activa';

    if (!sigueActiva) {
      setModalFinalizacionVisible(false);

      avisar(
        'Atención no disponible',
        'La atención ya no se encuentra activa.'
      );

      await cargarDetalle(true);
      return;
    }

    if (!todasLasActividadesProcesadas(actividades)) {
      setModalFinalizacionVisible(false);

      avisar(
        'No se puede finalizar',
        'Debe existir al menos una actividad vigente y todas deben estar Completadas o No realizadas.'
      );

      await cargarDetalle(true);
      return;
    }

    setFinalizando(true);

    try {
      const verificacion =
        await verificarAtencionListaParaFinalizarServicio(
          atencion.atencion_id
        );

      if (verificacion?.listaParaFinalizar !== true) {
        setListaParaFinalizar(false);

        throw new Error(
          'La atención ya no cumple las condiciones para finalizar. Actualiza la información y verifica sus actividades.'
        );
      }

      const resultado =
        await finalizarAtencionServicio(atencion.atencion_id);

      if (resultado?.finalizada !== true) {
        throw new Error(
          'Supabase no confirmó la finalización de la atención.'
        );
      }

      setAtencion(actual => ({
        ...actual,
        estado: 'Finalizada',
        fecha_fin:
          resultado.fecha_fin ||
          new Date().toISOString(),
      }));

      setListaParaFinalizar(false);
      setModalFinalizacionVisible(false);

      await cargarDetalle(true);

      avisar(
        'Atención finalizada',
        'La atención se finalizó correctamente.'
      );
    } catch (error) {
      log.error(
        '[DETALLE ATENCIÓN] Error finalizando:',
        error
      );

      avisar(
        'No se pudo finalizar',
        error?.message ||
        'Ocurrió un error al actualizar la atención en Supabase.'
      );
    } finally {
      setFinalizando(false);
    }
  }

  // ==========================================================
  // INDICADORES
  // ==========================================================

  // Actividades que se listan (la consulta va en su propia sección).
  const actividadesVisibles = actividades.filter(
    actividad => !esConsulta(actividad)
  );

  // Contadores con la misma función que la barra de progreso.
  const progreso = calcularProgresoAtencion(actividades, {
    estadoAtencion: atencion?.estado,
  });

  const {
    pendientes,
    completadas,
    noRealizadas,
    procesadas: totalProcesadas,
  } = progreso;

  const atencionActiva =
    String(atencion?.estado || '')
      .trim()
      .toLowerCase() === 'activa';

  const mostrarBotonFinalizar =
    atencionActiva &&
    listaParaFinalizar === true &&
    actividades.length > 0 &&
    todasLasActividadesProcesadas(actividades);

  // ==========================================================
  // PANTALLA DE CARGA
  // ==========================================================

  if (cargando) {
    return (
      <SafeAreaView style={estilos.contenedor}>
        <EncabezadoPetCare
          migas={[
            { etiqueta: 'Inicio', ruta: '/inicio' },
            { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
            { etiqueta: 'Detalle de atención' },
          ]}
          onAbrirMenu={() => setMenuAbierto(true)}
          onAbrirNotificaciones={() =>
            Alert.alert(
              'Notificaciones',
              'No tienes notificaciones nuevas.'
            )
          }
        />

        <View style={estilos.centro}>
          <ActivityIndicator
            size="large"
            color={C.verde}
          />

          <Text style={estilos.textoCarga}>
            Cargando detalle de la atención...
          </Text>
        </View>

        <MenuLateralDerecho
          visible={menuAbierto}
          onCerrar={() => setMenuAbierto(false)}
          nombreUsuario=""
          rolUsuario=""
          onCerrarSesion={() => router.replace('/')}
        />
      </SafeAreaView>
    );
  }

  // ==========================================================
  // VISTA PRINCIPAL
  // ==========================================================

  return (
    <SafeAreaView style={estilos.contenedor}>
      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
          { etiqueta: 'Detalle de atención' },
        ]}
        onAbrirMenu={() => setMenuAbierto(true)}
        onAbrirNotificaciones={() =>
          Alert.alert(
            'Notificaciones',
            'No tienes notificaciones nuevas.'
          )
        }
      />

      <ScrollView
        contentContainerStyle={estilos.contenido}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={actualizando}
            onRefresh={() => cargarDetalle(true)}
            tintColor={C.verde}
          />
        }
      >
        {/* MIGAS DE PAN */}


        {/* ENCABEZADO */}

        <View style={estilos.encabezadoPagina}>
          <BotonVolver onPress={volverAAtenciones} />

          <View style={estilos.tituloContenedor}>
            <Text style={estilos.titulo}>
              Detalle de atención
            </Text>

            <Text style={estilos.descripcion}>
              Consulta las actividades y el avance de la atención.
            </Text>
          </View>
        </View>

        {/* ERROR DE CARGA */}

        {!!errorCarga && (
          <View style={estilos.tarjetaError}>
            <Text style={estilos.tituloError}>
              No se pudo cargar la información
            </Text>

            <Text style={estilos.textoError}>
              {errorCarga}
            </Text>

            <Pressable
              style={estilos.botonPrincipal}
              onPress={() => cargarDetalle()}
            >
              <Text style={estilos.textoBotonBlanco}>
                Reintentar
              </Text>
            </Pressable>
          </View>
        )}

        {atencion && (
          <>
            {/* FICHA DE ATENCIÓN */}

            <View style={estilos.tarjetaPrincipal}>
              <Text style={estilos.etiquetaDato}>
                Mascota
              </Text>

              <Text style={estilos.nombreMascota}>
                {obtenerNombreMascota(mascota)}
              </Text>

              <View style={estilos.separador} />

              <View style={estilos.filaDato}>
                <Text style={estilos.etiquetaDato}>
                  ID de atención
                </Text>

                <Text style={estilos.valorDato}>
                  {atencion.atencion_id}
                </Text>
              </View>

              <View style={estilos.filaDato}>
                <Text style={estilos.etiquetaDato}>
                  Número de historia
                </Text>

                <Text style={estilos.valorDato}>
                  {atencion.numero_historia || 'No registrado'}
                </Text>
              </View>

              <View style={estilos.filaDato}>
                <Text style={estilos.etiquetaDato}>
                  Fecha de inicio
                </Text>

                <Text style={estilos.valorDato}>
                  {fechaLegible(atencion.fecha_inicio)}
                </Text>
              </View>

              <View style={estilos.filaDato}>
                <Text style={estilos.etiquetaDato}>
                  Fecha de finalización
                </Text>

                <Text style={estilos.valorDato}>
                  {fechaLegible(atencion.fecha_fin)}
                </Text>
              </View>

              <View style={estilos.filaEstadoAtencion}>
                <Text style={estilos.etiquetaDato}>
                  Estado de atención
                </Text>

                <View
                  style={[
                    estilos.etiquetaEstado,
                    {
                      backgroundColor:
                        colorEstado(atencion.estado).fondo,
                    },
                  ]}
                >
                  <Text
                    style={[
                      estilos.textoEstado,
                      {
                        color:
                          colorEstado(atencion.estado).texto,
                      },
                    ]}
                  >
                    {atencion.estado}
                  </Text>
                </View>
              </View>
            </View>

            {/* CONSULTA INICIAL: datos registrados al abrir la atención */}

            <View style={estilos.tarjetaConsulta}>
              <View style={estilos.encabezadoConsulta}>
                <Text style={estilos.tituloSeccion}>
                  Datos de la consulta
                </Text>

                {datosConsulta?.actividad ? (
                  <View
                    style={[
                      estilos.etiquetaEstado,
                      {
                        backgroundColor: colorEstado(
                          estadoVisible(datosConsulta.actividad)
                        ).fondo,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        estilos.textoEstado,
                        {
                          color: colorEstado(
                            estadoVisible(datosConsulta.actividad)
                          ).texto,
                        },
                      ]}
                    >
                      {estadoVisible(datosConsulta.actividad)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {!datosConsulta ? (
                <Text style={estilos.textoVacio}>
                  Esta atención no tiene datos de consulta registrados.
                </Text>
              ) : (
                <>
                  <View style={estilos.filaDato}>
                    <Text style={estilos.etiquetaDato}>Motivo de consulta</Text>
                  </View>
                  <Text style={estilos.textoConsulta}>
                    {textoODefecto(datosConsulta.motivo_consulta)}
                  </Text>

                  <View style={estilos.filaMedidas}>
                    <View style={estilos.medida}>
                      <Text style={estilos.etiquetaDato}>Peso</Text>
                      <Text style={estilos.valorMedida}>
                        {textoODefecto(datosConsulta.peso, ' kg')}
                      </Text>
                    </View>

                    <View style={estilos.medida}>
                      <Text style={estilos.etiquetaDato}>Temperatura</Text>
                      <Text style={estilos.valorMedida}>
                        {textoODefecto(datosConsulta.temperatura, ' °C')}
                      </Text>
                    </View>
                  </View>

                  <Text style={[estilos.etiquetaDato, estilos.espacioArriba]}>
                    Síntomas observados
                  </Text>
                  <Text style={estilos.textoConsulta}>
                    {textoODefecto(datosConsulta.sintomas)}
                  </Text>

                  <Text style={[estilos.etiquetaDato, estilos.espacioArriba]}>
                    Prediagnóstico / observaciones
                  </Text>
                  <Text style={estilos.textoConsulta}>
                    {textoODefecto(datosConsulta.observaciones)}
                  </Text>

                  <Text style={[estilos.etiquetaDato, estilos.espacioArriba]}>
                    Fecha de registro
                  </Text>
                  <Text style={estilos.textoConsulta}>
                    {fechaLegible(
                      datosConsulta.fecha_registro ||
                        datosConsulta.actividad?.fecha_registro ||
                        atencion.fecha_inicio
                    )}
                  </Text>
                </>
              )}
            </View>

            {/* ACTIVIDADES: la sección solo aparece si hay actividades. */}
            {actividadesVisibles.length > 0 && (
              <>

              <View style={estilos.encabezadoSeccion}>
                <Text style={estilos.tituloSeccion}>
                  Actividades de la atención
                </Text>
              </View>

              {/* RESUMEN DE ACTIVIDADES */}

              <View style={estilos.resumenActividades}>
                <View style={estilos.indicador}>
                  <Text style={estilos.numeroPendiente}>
                    {pendientes}
                  </Text>

                  <Text style={estilos.textoIndicador}>
                    Pendientes
                  </Text>
                </View>

                <View style={estilos.indicador}>
                  <Text style={estilos.numeroCompletado}>
                    {completadas}
                  </Text>

                  <Text style={estilos.textoIndicador}>
                    Completadas
                  </Text>
                </View>

                <View style={estilos.indicador}>
                  <Text style={estilos.numeroNoRealizadas}>
                    {noRealizadas}
                  </Text>

                  <Text style={estilos.textoIndicador}>
                    No realizadas
                  </Text>
                </View>
              </View>

              {/* AVANCE */}

              <View style={estilos.tarjetaAvance}>
                <View style={estilos.filaAvance}>
                  <View style={estilos.datosAvance}>
                    <Text style={estilos.tituloAvance}>
                      Porcentaje de avance
                    </Text>

                    <Text style={estilos.descripcionAvance}>
                      Actividades procesadas de esta atención
                    </Text>
                  </View>

                  <Text style={estilos.porcentajeAvance}>
                    {porcentaje}%
                  </Text>
                </View>

                <View
                  style={estilos.barraFondo}
                  accessibilityRole="progressbar"
                  accessibilityValue={{
                    min: 0,
                    max: 100,
                    now: porcentaje,
                  }}
                >
                  <View
                    style={[
                      estilos.barraValor,
                      { width: `${porcentaje}%` },
                    ]}
                  />
                </View>

                <Text style={estilos.textoAvance}>
                  {`${totalProcesadas} de ${actividadesVisibles.length} actividades procesadas (${completadas} completadas y ${noRealizadas} no realizadas).`}
                </Text>
              </View>

              {/* LISTA DE ACTIVIDADES */}

              {actividadesVisibles.map(actividad => {
                  const estado = estadoVisible(actividad);
                  const colores = colorEstado(estado);

                  return (
                    <View
                      key={String(actividad.actividad_id)}
                      style={estilos.tarjetaActividad}
                    >
                      <View style={estilos.filaActividad}>
                        <View style={estilos.iconoActividad}>
                          <Text style={estilos.iconoActividadTexto}>
                            ✓
                          </Text>
                        </View>

                        <View style={estilos.datosActividad}>
                          <Text style={estilos.nombreActividad}>
                            {nombreTipo(actividad)}
                          </Text>

                          <Text style={estilos.subtexto}>
                            Actividad N.° {actividad.actividad_id}
                          </Text>

                          <Text style={estilos.subtexto}>
                            Atención N.° {atencion.atencion_id}
                          </Text>

                          <Text style={estilos.subtexto}>
                            Registrada: {fechaLegible(actividad.fecha_registro)}
                          </Text>
                        </View>

                        <View
                          style={[
                            estilos.etiquetaEstado,
                            { backgroundColor: colores.fondo },
                          ]}
                        >
                          <Text
                            style={[
                              estilos.textoEstado,
                              { color: colores.texto },
                            ]}
                          >
                            {estado}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        style={estilos.botonVerDetalle}
                        onPress={() => abrirDetalleActividad(actividad)}
                      >
                        <Text style={estilos.textoVerDetalle}>
                          Ver detalle
                        </Text>

                        <Text style={estilos.flechaDetalle}>
                          ›
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </>
            )}

            {/* ACCIONES DE ATENCIÓN ACTIVA */}

            {atencionActiva && (
              <>
                <Pressable
                  accessibilityRole="button"
                  style={estilos.botonAgregar}
                  onPress={abrirRegistroActividad}
                >
                  <Text style={estilos.textoBotonAgregar}>
                    + Agregar actividades
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={estilos.botonReceta}
                  onPress={abrirRegistroReceta}
                >
                  <Text style={estilos.textoBotonReceta}>
                    + Agregar receta médica
                  </Text>
                </Pressable>
              </>
            )}

            {/* RECETAS: la sección solo aparece si hay recetas
                registradas (o si falló su carga, para avisarlo). */}
            {(recetas.length > 0 || Boolean(errorRecetas)) && (

              <View style={estilos.seccionRecetas}>
                <View style={estilos.encabezadoRecetas}>
                  <View style={estilos.encabezadoRecetasTexto}>
                    <Text style={estilos.tituloSeccion}>
                      Recetas médicas
                    </Text>

                    <Text style={estilos.descripcionRecetas}>
                      Recetas registradas para esta atención.
                    </Text>
                  </View>

                  <View style={estilos.contadorRecetas}>
                    <Text style={estilos.textoContadorRecetas}>
                      {recetas.length}
                    </Text>
                  </View>
                </View>

                {cargandoRecetas ? (
                  <View style={estilos.estadoRecetas}>
                    <ActivityIndicator
                      size="small"
                      color={C.verde}
                    />

                    <Text style={estilos.textoEstadoRecetas}>
                      Actualizando recetas...
                    </Text>
                  </View>
                ) : errorRecetas ? (
                  <View style={estilos.errorRecetas}>
                    <Text style={estilos.tituloErrorRecetas}>
                      No se pudieron cargar las recetas
                    </Text>

                    <Text style={estilos.textoErrorRecetas}>
                      {errorRecetas}
                    </Text>

                    <Pressable
                      style={estilos.botonReintentarRecetas}
                      onPress={() => cargarRecetas(atencion.atencion_id)}
                    >
                      <Text style={estilos.textoReintentarRecetas}>
                        Reintentar
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  recetas.map(receta => (
                    <View
                      key={String(receta.receta_id)}
                      style={estilos.tarjetaReceta}
                    >
                      <View style={estilos.filaReceta}>
                        <View style={estilos.iconoReceta}>
                          <Text style={estilos.iconoRecetaTexto}>
                            Rx
                          </Text>
                        </View>

                        <View style={estilos.datosReceta}>
                          <Text style={estilos.nombreReceta}>
                            Receta médica N.° {receta.receta_id}
                          </Text>

                          <Text style={estilos.subtextoReceta}>
                            Fecha: {fechaLegible(receta.fecha_registro)}
                          </Text>

                          {!!receta.diagnostico && (
                            <Text
                              style={estilos.detalleRecetaTexto}
                              numberOfLines={2}
                            >
                              Diagnóstico: {receta.diagnostico}
                            </Text>
                          )}

                          {!!receta.recomendaciones && (
                            <Text
                              style={estilos.detalleRecetaTexto}
                              numberOfLines={2}
                            >
                              Recomendaciones: {receta.recomendaciones}
                            </Text>
                          )}

                          {(receta.detalle_receta ?? []).map((detalle, indice) => (
                            <Text
                              key={`${receta.receta_id}-med-${indice}`}
                              style={estilos.detalleRecetaTexto}
                              numberOfLines={2}
                            >
                              💊 {detalle?.medicamentos?.nombre_medicamento ?? 'Medicamento'}
                              {[detalle?.dosis, detalle?.frecuencia, detalle?.duracion_tratamiento]
                                .filter(Boolean)
                                .length
                                ? ` · ${[detalle?.dosis, detalle?.frecuencia, detalle?.duracion_tratamiento]
                                    .filter(Boolean)
                                    .join(' · ')}`
                                : ''}
                            </Text>
                          ))}

                          {receta.dieta ? (
                            <Text style={estilos.detalleRecetaTexto} numberOfLines={2}>
                              🥣 Dieta: {receta.dieta.tipo_dieta || 'Indicada'}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        style={estilos.botonVerReceta}
                        onPress={() => abrirDetalleReceta(receta)}
                      >
                        <Text style={estilos.textoVerReceta}>
                          Ver detalle
                        </Text>

                        <Text style={estilos.flechaDetalle}>
                          ›
                        </Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </View>
            )}

            
            {/* FINALIZAR */}

            {mostrarBotonFinalizar && (
              <View style={estilos.mensajeListaFinalizar}>
                <Text style={estilos.tituloListaFinalizar}>
                  ✓ Todas las actividades están cerradas
                </Text>

                <Text style={estilos.textoListaFinalizar}>
                  No quedan actividades pendientes. Revisa la información
                  y pulsa «Finalizar atención» cuando quieras cerrarla.
                </Text>
              </View>
            )}

            {mostrarBotonFinalizar && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Finalizar atención"
                style={[
                  estilos.botonFinalizar,
                  finalizando && estilos.botonDeshabilitado,
                ]}
                disabled={finalizando}
                onPress={confirmarFinalizacion}
              >
                {finalizando ? (
                  <ActivityIndicator color={C.blanco} />
                ) : (
                  <Text style={estilos.textoBotonBlanco}>
                    Finalizar atención
                  </Text>
                )}
              </Pressable>
            )}
          </>
        )}

        <Text style={estilos.pie}>
          PetCare · Seguimiento de atención veterinaria
        </Text>
      </ScrollView>

      {/* MODAL DE FINALIZACIÓN */}

      {modalFinalizacionVisible && (
        <View style={estilos.fondoModal}>
          <View style={estilos.modalFinalizacion}>
            <View style={estilos.iconoModalFinalizacion}>
              <Text style={estilos.iconoModalTexto}>
                ✓
              </Text>
            </View>

            <Text style={estilos.tituloModalFinalizacion}>
              ¿Finalizar atención?
            </Text>

            <Text style={estilos.descripcionModalFinalizacion}>
              Todas las actividades vigentes están procesadas.
              ¿Estás seguro de que deseas finalizar esta atención veterinaria?
            </Text>

            <View style={estilos.resumenModal}>
              <Text style={estilos.resumenModalTexto}>
                Actividades procesadas
              </Text>

              <Text style={estilos.resumenModalNumero}>
                {actividadesVisibles.length} de {actividadesVisibles.length}
              </Text>
            </View>

            <View style={estilos.botonesModal}>
              <Pressable
                style={estilos.botonCancelarModal}
                disabled={finalizando}
                onPress={() => setModalFinalizacionVisible(false)}
              >
                <Text style={estilos.textoCancelarModal}>
                  Cancelar
                </Text>
              </Pressable>

              <Pressable
                style={[
                  estilos.botonConfirmarModal,
                  finalizando && estilos.botonDeshabilitado,
                ]}
                disabled={finalizando}
                onPress={ejecutarFinalizacion}
              >
                {finalizando ? (
                  <ActivityIndicator color={C.blanco} />
                ) : (
                  <Text style={estilos.textoConfirmarModal}>
                    Sí, finalizar
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <MenuLateralDerecho
        visible={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        nombreUsuario=""
        rolUsuario=""
        onCerrarSesion={() => router.replace('/')}
      />
    </SafeAreaView>
  );
}

// ============================================================
// ESTILOS
// ============================================================

const estilos = StyleSheet.create({

  tarjetaConsulta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    padding: 16,
    marginTop: 16,
    marginBottom: 4,
  },

  encabezadoConsulta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },

  textoConsulta: {
    color: '#203432',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },

  filaMedidas: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },

  medida: {
    flex: 1,
    backgroundColor: '#F4F7F6',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  valorMedida: {
    color: '#12665E',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },

  espacioArriba: {
    marginTop: 12,
  },

  contenedor: {
    flex: 1,
    backgroundColor: C.fondo,
  },

  contenido: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 32,
  },

  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },

  textoCarga: {
    color: C.secundario,
    fontSize: 14,
    marginTop: 13,
  },

  migas: {
    flexDirection: 'row',
    marginBottom: 20,
  },

  textoMiga: {
    color: C.secundario,
    fontSize: 13,
  },

  migaActual: {
    color: C.verde,
    fontSize: 13,
    fontWeight: '700',
  },

  encabezadoPagina: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },

  botonVolver: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  flechaVolver: {
    color: C.verde,
    fontSize: 25,
    fontWeight: '700',
  },

  tituloContenedor: {
    flex: 1,
  },

  titulo: {
    color: C.texto,
    fontSize: 24,
    fontWeight: '800',
  },

  descripcion: {
    color: C.secundario,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },

  tarjetaPrincipal: {
    backgroundColor: C.blanco,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 17,
    marginBottom: 22,
  },

  nombreMascota: {
    color: C.texto,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 5,
    marginBottom: 4,
  },

  separador: {
    height: 1,
    backgroundColor: C.borde,
    marginVertical: 14,
  },

  filaDato: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },

  filaEstadoAtencion: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },

  etiquetaDato: {
    color: C.secundario,
    fontSize: 12,
    flex: 1,
  },

  valorDato: {
    color: C.texto,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1.4,
  },

  encabezadoSeccion: {
    marginBottom: 14,
  },

  tituloSeccion: {
    color: C.texto,
    fontSize: 18,
    fontWeight: '800',
  },

  resumenActividades: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 18,
  },

  indicador: {
    flex: 1,
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },

  numeroPendiente: {
    color: C.naranjaTexto,
    fontSize: 22,
    fontWeight: '800',
  },

  numeroCompletado: {
    color: C.verde,
    fontSize: 22,
    fontWeight: '800',
  },

  numeroNoRealizadas: {
    color: C.rojoTexto,
    fontSize: 22,
    fontWeight: '800',
  },

  textoIndicador: {
    color: C.secundario,
    fontSize: 10,
    marginTop: 4,
  },

  tarjetaAvance: {
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 16,
    marginBottom: 18,
  },

  filaAvance: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  datosAvance: {
    flex: 1,
    paddingRight: 10,
  },

  tituloAvance: {
    color: C.texto,
    fontSize: 15,
    fontWeight: '800',
  },

  descripcionAvance: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 5,
  },

  porcentajeAvance: {
    color: C.verde,
    fontSize: 25,
    fontWeight: '800',
  },

  barraFondo: {
    height: 10,
    backgroundColor: C.verdeClaro,
    borderRadius: 10,
    overflow: 'hidden',
  },

  barraValor: {
    height: '100%',
    backgroundColor: C.verde,
    borderRadius: 10,
  },

  textoAvance: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 9,
  },

  tarjetaActividad: {
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 14,
    marginBottom: 12,
  },

  filaActividad: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  iconoActividad: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.verdeClaro,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  iconoActividadTexto: {
    color: C.verde,
    fontSize: 20,
    fontWeight: '900',
  },

  datosActividad: {
    flex: 1,
  },

  nombreActividad: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '800',
  },

  subtexto: {
    color: C.secundario,
    fontSize: 11,
    marginTop: 5,
  },

  etiquetaEstado: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginLeft: 6,
  },

  textoEstado: {
    fontSize: 10,
    fontWeight: '800',
  },

  botonVerDetalle: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 13,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: C.borde,
    gap: 5,
  },

  textoVerDetalle: {
    color: C.verde,
    fontSize: 13,
    fontWeight: '800',
  },

  flechaDetalle: {
    color: C.verde,
    fontSize: 25,
    fontWeight: '700',
  },

  estadoVacio: {
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.borde,
    alignItems: 'center',
    padding: 24,
    marginBottom: 18,
  },

  tituloVacio: {
    color: C.texto,
    fontSize: 15,
    fontWeight: '800',
  },

  textoVacio: {
    color: C.secundario,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },

  tarjetaError: {
    backgroundColor: C.blanco,
    borderColor: C.rojo,
    borderWidth: 1,
    borderRadius: 15,
    padding: 17,
    marginBottom: 20,
  },

  tituloError: {
    color: C.rojoTexto,
    fontSize: 16,
    fontWeight: '800',
  },

  textoError: {
    color: C.texto,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },

  botonPrincipal: {
    backgroundColor: C.verde,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 15,
  },

  botonAgregar: {
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.verde,
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 10,
  },

  textoBotonAgregar: {
    color: C.verde,
    fontSize: 13,
    fontWeight: '800',
  },

  botonReceta: {
    backgroundColor: C.verde,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 10,
  },

  textoBotonReceta: {
    color: C.blanco,
    fontSize: 13,
    fontWeight: '800',
  },

  // RECETAS

  seccionRecetas: {
    marginTop: 24,
    marginBottom: 10,
  },

  encabezadoRecetas: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  encabezadoRecetasTexto: {
    flex: 1,
  },

  descripcionRecetas: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 5,
  },

  contadorRecetas: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: C.verdeClaro,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },

  textoContadorRecetas: {
    color: C.verdeOscuro,
    fontSize: 14,
    fontWeight: '800',
  },

  estadoRecetas: {
    backgroundColor: C.blanco,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 22,
    alignItems: 'center',
  },

  textoEstadoRecetas: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 10,
  },

  errorRecetas: {
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.rojo,
    borderRadius: 14,
    padding: 16,
  },

  tituloErrorRecetas: {
    color: C.rojoTexto,
    fontSize: 14,
    fontWeight: '800',
  },

  textoErrorRecetas: {
    color: C.texto,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 7,
  },

  botonReintentarRecetas: {
    alignSelf: 'flex-start',
    backgroundColor: C.verdeClaro,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 12,
  },

  textoReintentarRecetas: {
    color: C.verdeOscuro,
    fontSize: 12,
    fontWeight: '800',
  },

  estadoVacioRecetas: {
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 14,
    alignItems: 'center',
    padding: 22,
  },

  iconoVacioRecetas: {
    color: C.verde,
    backgroundColor: C.verdeClaro,
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 12,
  },

  tarjetaReceta: {
    backgroundColor: C.blanco,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 14,
    marginBottom: 12,
  },

  filaReceta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  iconoReceta: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.verdeClaro,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  iconoRecetaTexto: {
    color: C.verdeOscuro,
    fontSize: 15,
    fontWeight: '900',
  },

  datosReceta: {
    flex: 1,
  },

  nombreReceta: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '800',
  },

  subtextoReceta: {
    color: C.secundario,
    fontSize: 11,
    marginTop: 6,
  },

  detalleRecetaTexto: {
    color: C.texto,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 7,
  },

  botonVerReceta: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 13,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: C.borde,
    gap: 5,
  },

  textoVerReceta: {
    color: C.verde,
    fontSize: 13,
    fontWeight: '800',
  },

  // FINALIZACIÓN

  mensajeListaFinalizar: {
    backgroundColor: C.verdeClaro,
    borderWidth: 1,
    borderColor: C.verde,
    borderRadius: 12,
    padding: 15,
    marginTop: 16,
  },

  tituloListaFinalizar: {
    color: C.verdeOscuro,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 6,
  },

  textoListaFinalizar: {
    color: C.texto,
    fontSize: 12,
    lineHeight: 19,
  },

  botonFinalizar: {
    backgroundColor: C.azul,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 15,
    marginTop: 10,
  },

  botonDeshabilitado: {
    opacity: 0.65,
  },

  textoBotonBlanco: {
    color: C.blanco,
    fontSize: 13,
    fontWeight: '800',
  },

  pie: {
    color: C.secundario,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 25,
  },

  // MODAL

  fondoModal: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 35, 40, 0.60)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 999,
    elevation: 20,
  },

  modalFinalizacion: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: C.blanco,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },

  iconoModalFinalizacion: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: C.verdeClaro,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },

  iconoModalTexto: {
    color: C.verde,
    fontSize: 30,
    fontWeight: '900',
  },

  tituloModalFinalizacion: {
    color: C.texto,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },

  descripcionModalFinalizacion: {
    color: C.secundario,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },

  resumenModal: {
    width: '100%',
    backgroundColor: C.verdeClaro,
    borderRadius: 12,
    padding: 14,
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  resumenModalTexto: {
    color: C.verdeOscuro,
    fontSize: 12,
    fontWeight: '600',
  },

  resumenModalNumero: {
    color: C.verdeOscuro,
    fontSize: 16,
    fontWeight: '800',
  },

  botonesModal: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },

  botonCancelarModal: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 11,
    paddingVertical: 13,
    alignItems: 'center',
  },

  textoCancelarModal: {
    color: C.secundario,
    fontSize: 13,
    fontWeight: '800',
  },

  botonConfirmarModal: {
    flex: 1,
    backgroundColor: C.verde,
    borderRadius: 11,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoConfirmarModal: {
    color: C.blanco,
    fontSize: 13,
    fontWeight: '800',
  },
});
