import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/citas/index.jsx');

import React, { useCallback, useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  RefreshControl,
} from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';

import {
  obtenerTodasLasCitasControlador,
  obtenerTodasLasActividadesPendientesControlador,
  programarCitaControlador,
  actualizarEstadoCitaControlador,
  obtenerHorariosDisponiblesControlador,
} from '../../controllers/citas/citasControlador';

import CampoFechaNativo from '../../components/comunes/CampoFechaNativo';
import { useModalMensaje } from '../../components/comunes/ModalMensaje';
import SelectorHoraReloj from '../../components/citas/SelectorHoraReloj';
import { useFlujoEvolucion } from '../../components/evoluciones/FlujoEvolucion';
import ModalDetalleAtencion from '../../components/citas/ModalDetalleAtencion';
import {
  fechaHoyISO,
  formatearDuracion,
  formatearHora12,
} from '../../utils/agendaCitas';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';

import { supabase } from '../../services/supabase';
import BotonVolver from '../../components/layout/BotonVolver';

// Se elimina "Todas". Se conservan los demás estados.
const FILTROS = [
  'Pendientes',
  'Programadas',
  'Realizadas',
  'No realizadas',
  'Canceladas',
];

// Cada filtro muestra estos estados de cita.
// "Confirmada" se trata como programada (registros antiguos).
const ESTADOS_POR_FILTRO = {
  Programadas: ['Programada', 'Confirmada'],
  Realizadas: ['Realizada'],
  'No realizadas': ['No realizada'],
  Canceladas: ['Cancelada'],
};

// Una cita todavía se puede cerrar (Realizada / No realizada).
const ESTADOS_CITA_ABIERTA = ['Programada', 'Confirmada'];

const COLORES_ESTADO = {
  Pendiente: '#B45309',
  Programada: '#12665E',
  Confirmada: '#0F766E',
  Realizada: '#15803D',
  Cancelada: '#B42318',
  'No realizada': '#64748B',
};

function primeraRelacion(valor) {
  return Array.isArray(valor) ? valor[0] ?? null : valor ?? null;
}

function normalizarTexto(valor) {
  return String(valor ?? '').trim().toLowerCase();
}

function obtenerNombreMascota(registro) {
  const mascota = primeraRelacion(
    registro?.mascota ?? registro?.atencion?.mascota
  );

  return mascota?.nombre ?? 'Mascota sin nombre';
}

function obtenerHistoria(registro) {
  return (
    registro?.numero_historia ??
    registro?.atencion?.numero_historia ??
    registro?.mascota?.numero_historia ??
    'Sin historia'
  );
}

// Motivo de no realización: el de la cita y, en citas antiguas,
// el que quedó en sus actividades.
function obtenerMotivoNoRealizada(cita) {
  const propio = String(cita?.motivo_no_realizada ?? '').trim();

  if (propio) return propio;

  const motivos = [
    ...new Set(
      (cita?.actividades ?? [])
        .map((actividad) => String(actividad?.motivo_no_realizada ?? '').trim())
        .filter(Boolean)
    ),
  ];

  return motivos.join(' / ');
}

// Actividades vinculadas (vigentes) a la cita. Si la relación no
// trae estado_relacion se asume vigente (datos anteriores).
function actividadesDeCita(cita) {
  const vistas = new Set();

  return (cita?.actividades ?? []).filter((actividad) => {
    const id = Number(actividad?.actividad_id);

    if (!Number.isFinite(id) || vistas.has(id)) return false;
    if (actividad?.estado_relacion && actividad.estado_relacion !== 'Vigente') return false;

    vistas.add(id);
    return true;
  });
}

function obtenerAtencionDeCita(cita) {
  return (
    cita?.atencion_id ??
    (cita?.actividades ?? []).find((actividad) => actividad?.atencion_id)
      ?.atencion_id ??
    null
  );
}

function obtenerNombreActividad(actividad) {
  return (
    actividad?.tipo ??
    actividad?.nombre_tipo ??
    'Actividad'
  );
}

function obtenerFecha(fecha) {
  if (!fecha) return 'Sin fecha';

  const partes = String(fecha).split('-');

  if (partes.length !== 3) return fecha;

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function obtenerHora(hora) {
  if (!hora) return '';

  return formatearHora12(hora);
}

function Estado({ estado }) {
  const color = COLORES_ESTADO[estado] ?? '#64748B';

  return (
    <View style={[styles.estado, { backgroundColor: `${color}18` }]}>
      <View style={[styles.estadoPunto, { backgroundColor: color }]} />

      <Text style={[styles.estadoTexto, { color }]}>
        {estado ?? 'Sin estado'}
      </Text>
    </View>
  );
}

function Boton({
  texto,
  onPress,
  secundario = false,
  peligro = false,
  disabled = false,
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.boton,
        secundario && styles.botonSecundario,
        peligro && styles.botonPeligro,
        disabled && styles.botonDeshabilitado,
      ]}
    >
      <Text
        style={[
          styles.botonTexto,
          secundario && styles.botonTextoSecundario,
        ]}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

export default function CitasIndex() {
  // Mensajes con el modal de la app (antes Alert.alert / window.alert).
  const { mostrar: mostrarMensaje, modal: modalMensaje } = useModalMensaje();
  const avisar = (titulo, mensaje, variante = 'error') =>
    mostrarMensaje({ variante, titulo, mensaje });

  // Evolución al marcar la cita como realizada.
  const { abrir: abrirEvolucion, elemento: flujoEvolucion } = useFlujoEvolucion({
    onRegistrada: () => {
      cargarDatos(false);
    },
  });

  // Campo "Hora": se despliega el selector compacto debajo.
  const [selectorHoraAbierto, setSelectorHoraAbierto] = useState(false);

  // Llegada desde Inicio ("Próximas actividades").
  const parametros = useLocalSearchParams();
  const atencionDesdeInicio = String(parametros?.atencion_id ?? '');
  const actividadDesdeInicio = String(parametros?.actividad_id ?? '');
  const [parametrosAtendidos, setParametrosAtendidos] = useState('');

  const [citas, setCitas] = useState([]);
  const [actividades, setActividades] = useState([]);

  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('Pendientes');

  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [actividadesSeleccionadas, setActividadesSeleccionadas] =
    useState([]);

  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [motivo, setMotivo] = useState('');
  const [descripcion, setDescripcion] = useState('');

  const [guardando, setGuardando] = useState(false);

  // Agenda: horarios del día elegido y su disponibilidad.
  const [horarios, setHorarios] = useState([]);
  const [duracionCita, setDuracionCita] = useState(null);
  const [cargandoHorarios, setCargandoHorarios] = useState(false);

  // Modal con el detalle de la atención.
  const [atencionDetalle, setAtencionDetalle] = useState(null);

  const [grupoSeleccionado, setGrupoSeleccionado] = useState(null);

  // Cambio de estado de una cita (Realizada / No realizada).
  const [citaEnEdicion, setCitaEnEdicion] = useState(null);
  const [estadoElegido, setEstadoElegido] = useState('');
  const [motivoEstado, setMotivoEstado] = useState('');
  const [guardandoEstado, setGuardandoEstado] = useState(false);

  // =========================================================
  // ENCABEZADO Y BARRA LATERAL
  // =========================================================

  const [menuVisible, setMenuVisible] = useState(false);
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [rolUsuario, setRolUsuario] = useState('');

  // =========================================================
  // CARGAR PERFIL DEL USUARIO
  // =========================================================

  useEffect(() => {
    let activo = true;

    async function cargarPerfilUsuario() {
      try {
        const {
          data: { user },
          error: errorUsuario,
        } = await supabase.auth.getUser();

        if (errorUsuario) throw errorUsuario;
        if (!user) return;

        const { data: perfil, error } = await supabase
          .from('perfiles')
          .select('nombre_completo, rol, estado_cuenta')
          .eq('perfil_id', user.id)
          .maybeSingle();

        if (error) throw error;

        if (activo && perfil) {
          setNombreUsuario(perfil.nombre_completo ?? '');
          setRolUsuario(perfil.rol ?? '');
        }
      } catch (error) {
        log.error(
          'Error cargando perfil para el menú:',
          error
        );
      }
    }

    cargarPerfilUsuario();

    return () => {
      activo = false;
    };
  }, []);

  // =========================================================
  // CERRAR SESIÓN
  // =========================================================

  async function cerrarSesion() {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setMenuVisible(false);
    } catch (error) {
      avisar(
        'Error',
        error?.message ?? 'No se pudo cerrar la sesión.'
      );
    }
  }

  // =========================================================
  // CARGAR CITAS Y ACTIVIDADES
  // =========================================================

  const cargarDatos = useCallback(async (mostrarCarga = true) => {
    try {
      if (mostrarCarga) setCargando(true);

      const [resultadoCitas, resultadoActividades] = await Promise.all([
        obtenerTodasLasCitasControlador(),
        obtenerTodasLasActividadesPendientesControlador(),
      ]);

      setCitas(Array.isArray(resultadoCitas) ? resultadoCitas : []);

      setActividades(
        Array.isArray(resultadoActividades)
          ? resultadoActividades
          : []
      );
    } catch (error) {
      log.error('Error cargando bandeja de citas:', error);

      avisar(
        'Error',
        error?.message ?? 'No se pudo cargar la información de citas.'
      );
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // =========================================================
  // AGRUPAR ACTIVIDADES POR ATENCIÓN
  // =========================================================

  const actividadesPorAtencion = useMemo(() => {
    const grupos = new Map();

    actividades.forEach((actividad) => {
      const atencionId = actividad.atencion_id;

      if (!atencionId) return;

      const grupo = grupos.get(atencionId) ?? {
        atencion_id: atencionId,
        numero_historia: obtenerHistoria(actividad),
        mascota: primeraRelacion(
          actividad.mascota ?? actividad.atencion?.mascota
        ),
        actividades: [],
      };

      grupo.actividades.push(actividad);
      grupos.set(atencionId, grupo);
    });

    return Array.from(grupos.values());
  }, [actividades]);

  // Si se llegó desde Inicio con una actividad sin cita, se abre
  // directamente la programación de esa atención con la actividad
  // ya marcada. Si ya tenía cita, se muestra filtrada en la lista.
  useEffect(() => {
    const clave = `${atencionDesdeInicio}-${actividadDesdeInicio}`;

    if (cargando || !atencionDesdeInicio || parametrosAtendidos === clave) {
      return;
    }

    setParametrosAtendidos(clave);

    const grupo = actividadesPorAtencion.find(
      (item) => String(item.atencion_id) === atencionDesdeInicio
    );

    if (grupo) {
      abrirProgramacion(grupo);

      const actividad = grupo.actividades.find(
        (item) => String(item.actividad_id) === actividadDesdeInicio
      );

      if (actividad) setActividadesSeleccionadas([actividad]);
      return;
    }

    const cita = citas.find((item) =>
      (item.actividades ?? []).some(
        (actividad) => String(actividad.actividad_id) === actividadDesdeInicio
      )
    );

    if (cita?.numero_historia) {
      const filtroCorrespondiente = {
        Programada: 'Programadas',
        Confirmada: 'Programadas',
        Realizada: 'Realizadas',
        'No realizada': 'No realizadas',
        Cancelada: 'Canceladas',
      };

      setFiltro(filtroCorrespondiente[cita.estado] ?? 'Pendientes');
      setBusqueda(String(cita.numero_historia));
    }
  }, [
    cargando,
    atencionDesdeInicio,
    actividadDesdeInicio,
    parametrosAtendidos,
    actividadesPorAtencion,
    citas,
  ]);

  // =========================================================
  // FILTRAR CITAS
  // =========================================================

  const citasFiltradas = useMemo(() => {
    const termino = normalizarTexto(busqueda);

    return citas.filter((cita) => {
      // Las actividades pendientes se muestran en su propia sección.
      if (
        filtro === 'Pendientes' ||
        !(ESTADOS_POR_FILTRO[filtro] ?? []).includes(cita.estado)
      ) {
        return false;
      }

      const mascota = obtenerNombreMascota(cita);
      const historia = obtenerHistoria(cita);

      const texto = [
        mascota,
        historia,
        cita.motivo_cita,
        cita.descripcion_cita,
        ...(cita.actividades ?? []).map(obtenerNombreActividad),
      ]
        .map(normalizarTexto)
        .join(' ');

      return !termino || texto.includes(termino);
    });
  }, [citas, busqueda, filtro]);

  // =========================================================
  // FILTRAR ACTIVIDADES PENDIENTES
  // =========================================================

  const actividadesFiltradas = useMemo(() => {
    if (filtro !== 'Pendientes') {
      return [];
    }

    const termino = normalizarTexto(busqueda);

    // Una tarjeta por actividad: cada tarjeta muestra solo SU
    // actividad (como la tarjeta de "Realizadas").
    return actividadesPorAtencion.flatMap((grupo) =>
      grupo.actividades
        .filter((actividad) => {
          const texto = [
            grupo.mascota?.nombre,
            grupo.numero_historia,
            obtenerNombreActividad(actividad),
          ]
            .map(normalizarTexto)
            .join(' ');

          return !termino || texto.includes(termino);
        })
        .map((actividad) => ({ grupo, actividad }))
    );
  }, [actividadesPorAtencion, busqueda, filtro]);

  // =========================================================
  // HORARIOS DISPONIBLES (cada 15 min, con cupos)
  // =========================================================
  // Se recalculan al cambiar la fecha o las actividades elegidas,
  // porque la duración depende de las actividades.

  const idsSeleccionados = actividadesSeleccionadas
    .map((actividad) => actividad.actividad_id)
    .sort()
    .join(',');

  const cargarHorarios = useCallback(async () => {
    if (!modalVisible || !fecha || !idsSeleccionados) {
      setHorarios([]);
      setDuracionCita(null);
      return;
    }

    setCargandoHorarios(true);

    try {
      const resultado = await obtenerHorariosDisponiblesControlador({
        fecha,
        actividadIds: idsSeleccionados.split(',').map(Number),
      });

      setHorarios(resultado.horarios ?? []);
      setDuracionCita(resultado.duracion ?? null);

      // Si la hora elegida dejó de estar disponible, se borra.
      setHora((actual) => {
        const sigue = (resultado.horarios ?? []).find(
          (item) => item.hora === actual
        );

        return sigue && (sigue.estado === 'libre' || sigue.estado === 'ultimo')
          ? actual
          : '';
      });
    } catch (error) {
      setHorarios([]);
      avisar(
        'Horarios no disponibles',
        error?.message ?? 'No se pudieron consultar los horarios.'
      );
    } finally {
      setCargandoHorarios(false);
    }
  }, [modalVisible, fecha, idsSeleccionados]);

  useEffect(() => {
    cargarHorarios();
  }, [cargarHorarios]);

  // =========================================================
  // ABRIR PROGRAMACIÓN
  // =========================================================

  // actividadInicial: la actividad de la tarjeta (queda marcada).
  function abrirProgramacion(grupo, actividadInicial = null) {
    setActividadesSeleccionadas(actividadInicial ? [actividadInicial] : []);
    setFecha('');
    setHora('');
    setMotivo('');
    setDescripcion('');
    setHorarios([]);
    setDuracionCita(null);
    setSelectorHoraAbierto(false);

    setGrupoSeleccionado(grupo);
    setModalVisible(true);
  }

  // =========================================================
  // SELECCIONAR O DESELECCIONAR ACTIVIDADES
  // =========================================================

  function alternarActividad(actividad) {
    setActividadesSeleccionadas((actuales) => {
      const existe = actuales.some(
        (item) => item.actividad_id === actividad.actividad_id
      );

      if (existe) {
        return actuales.filter(
          (item) => item.actividad_id !== actividad.actividad_id
        );
      }

      return [...actuales, actividad];
    });
  }

  // =========================================================
  // GUARDAR CITA
  // =========================================================

  async function guardarCita() {
    if (!grupoSeleccionado) {
      avisar(
        'Atención',
        'No se ha seleccionado una atención.'
      );
      return;
    }

    if (actividadesSeleccionadas.length === 0) {
      avisar(
        'Actividades requeridas',
        'Selecciona al menos una actividad para programar la cita.'
      );
      return;
    }

    if (!fecha.trim() || !hora.trim() || !motivo.trim()) {
      avisar(
        'Campos obligatorios',
        'Elige la fecha, la hora y escribe el motivo.'
      );
      return;
    }

    const atencionId = grupoSeleccionado.atencion_id;

    const pertenecenMismaAtencion = actividadesSeleccionadas.every(
      (actividad) =>
        Number(actividad.atencion_id) === Number(atencionId)
    );

    if (!pertenecenMismaAtencion) {
      avisar(
        'Actividades no válidas',
        'Solo puedes agrupar actividades de una misma atención.'
      );
      return;
    }

    const datosCita = {
      atencion_id: atencionId,
      actividad_ids: actividadesSeleccionadas.map(
        (actividad) => actividad.actividad_id
      ),
      fecha_programada: fecha.trim(),
      hora_cita: hora.trim(),
      motivo_cita: motivo.trim(),
      descripcion_cita: descripcion.trim(),
      ...(duracionCita ? { duracion_estimada_minutos: duracionCita } : {}),
    };

    try {
      setGuardando(true);

      // El servicio vuelve a verificar los cupos antes de guardar.
      let resultado = await programarCitaControlador(datosCita);

      // La base de datos puede advertir sobrecupo: como la app ya
      // validó los cupos, se confirma y se reintenta una vez.
      if (resultado?.requiere_confirmacion_sobrecupo) {
        resultado = await programarCitaControlador({
          ...datosCita,
          confirmar_sobrecupo: true,
        });
      }

      if (resultado?.ok === false) {
        avisar(
          resultado.sinCupo ? 'Horario sin cupo' : 'No se pudo programar',
          resultado.mensaje ?? 'No se pudo guardar la cita.'
        );

        if (resultado.sinCupo) await cargarHorarios();
        return;
      }

      setModalVisible(false);
      setGrupoSeleccionado(null);
      setActividadesSeleccionadas([]);

      avisar(
        'Cita programada',
        `${obtenerFecha(fecha)} · ${formatearHora12(hora)}. La cita se registró correctamente.`,
        'exito'
      );

      await cargarDatos(false);
    } catch (error) {
      log.error('Error programando cita:', error);

      avisar(
        'No se pudo programar',
        error?.message ?? 'Ocurrió un error al guardar la cita.'
      );
    } finally {
      setGuardando(false);
    }
  }

  // =========================================================
  // CANCELAR CITA
  // =========================================================

  function abrirCambioEstado(cita) {
    if (!ESTADOS_CITA_ABIERTA.includes(cita.estado)) return;

    setCitaEnEdicion(cita);
    setEstadoElegido('');
    setMotivoEstado('');
  }

  function cerrarCambioEstado() {
    if (guardandoEstado) return;

    setCitaEnEdicion(null);
  }

  function pendientesDeCita(cita) {
    return (cita?.actividades ?? []).filter(
      (actividad) =>
        actividad.estado === 'Pendiente' &&
        actividad.eliminado !== true &&
        (actividad.estado_relacion ?? 'Vigente') === 'Vigente'
    );
  }

  function contarPendientesDeCita(cita) {
    return pendientesDeCita(cita).length;
  }

  async function guardarEstadoCita() {
    if (!citaEnEdicion || guardandoEstado) return;

    if (!estadoElegido) {
      avisar('Estado requerido', 'Elige si la cita se realizó o no.');
      return;
    }

    if (estadoElegido === 'No realizada' && !motivoEstado.trim()) {
      avisar(
        'Motivo requerido',
        'Escribe el motivo por el que la cita no se realizó.'
      );
      return;
    }

    // "Realizada": primero se registra la evolución (un formulario
    // por cita). La cita y sus actividades quedan realizadas solo
    // al guardarla; si se cancela, todo sigue pendiente.
    if (estadoElegido === 'Realizada') {
      const pendientes = pendientesDeCita(citaEnEdicion);

      if (pendientes.length === 0) {
        avisar(
          'Sin actividades vinculadas',
          'Esta cita no tiene actividades pendientes vinculadas, por eso no se puede marcar como realizada.'
        );
        return;
      }

      const cita = citaEnEdicion;
      setCitaEnEdicion(null);
      abrirEvolucion({
        actividadIds: pendientes.map((actividad) => actividad.actividad_id),
        citaId: cita.cita_id,
        atencionId: pendientes[0]?.atencion_id ?? obtenerAtencionDeCita(cita),
        descripcion: pendientes
          .map((actividad) => actividad.tipo)
          .filter(Boolean)
          .join(', '),
        mascota: {
          nombre: obtenerNombreMascota(cita),
          especie: primeraRelacion(cita?.mascota ?? cita?.atencion?.mascota)?.especie,
          raza: primeraRelacion(cita?.mascota ?? cita?.atencion?.mascota)?.raza,
          numero_historia: cita.numero_historia,
        },
      });
      return;
    }

    setGuardandoEstado(true);

    try {
      const resultado = await actualizarEstadoCitaControlador(
        citaEnEdicion.cita_id,
        estadoElegido,
        motivoEstado.trim()
      );

      setCitaEnEdicion(null);
      avisar(
        estadoElegido === 'Realizada'
          ? 'Actividad realizada'
          : 'Actividad no realizada',
        resultado?.mensaje ??
          (estadoElegido === 'Realizada'
            ? 'Las actividades de la cita quedaron completadas.'
            : 'Las actividades de la cita quedaron como no realizadas.'),
        'exito'
      );

      await cargarDatos(false);
    } catch (error) {
      avisar(
        'No se pudo actualizar',
        error?.message ?? 'No se pudo actualizar el estado de la cita.'
      );
    } finally {
      setGuardandoEstado(false);
    }
  }

  // =========================================================
  // RENDERIZAR ACTIVIDADES PENDIENTES
  // =========================================================

  function renderActividadPendiente({ grupo, actividad }) {
    return (
      <View
        key={`pendiente-${actividad.actividad_id}`}
        style={styles.tarjeta}
      >
        <View style={styles.tarjetaCabecera}>
          <View style={styles.flex}>
            <Text style={styles.nombreMascota}>
              {grupo.mascota?.nombre ?? 'Mascota sin nombre'}
            </Text>

            <Text style={styles.textoSecundario}>
              Historia: {grupo.numero_historia}
            </Text>
          </View>
        </View>

        <View style={styles.separador} />

        {/* Solo la actividad de esta tarjeta. */}
        <View style={styles.bloqueTexto}>
          <Text style={styles.etiqueta}>Actividad</Text>
          <View style={styles.filaActividad}>
            <View style={styles.flex}>
              <Text style={styles.textoPrincipal}>
                {obtenerNombreActividad(actividad)}
              </Text>
              <Text style={styles.textoSecundario}>
                Atención #{grupo.atencion_id}
                {actividad.fecha_registro
                  ? ` · Registrada: ${obtenerFecha(String(actividad.fecha_registro).slice(0, 10))}`
                  : ''}
              </Text>
            </View>

            <Estado estado={actividad.estado} />
          </View>
        </View>

        {actividad.observaciones ? (
          <View style={styles.bloqueTexto}>
            <Text style={styles.etiqueta}>Observaciones</Text>
            <Text style={styles.textoSecundario}>{actividad.observaciones}</Text>
          </View>
        ) : null}

        <View style={styles.filaBotones}>
          <View style={styles.flex}>
            <Boton
              texto="Ver atención"
              secundario
              onPress={() =>
                setAtencionDetalle({
                  atencionId: grupo.atencion_id,
                  actividadIds: [actividad.actividad_id],
                })
              }
            />
          </View>

          <View style={styles.flex}>
            <Boton
              texto="Programar cita"
              onPress={() => abrirProgramacion(grupo, actividad)}
            />
          </View>
        </View>
      </View>
    );
  }

  // =========================================================
  // RENDERIZAR CITA
  // =========================================================

  function renderCita(cita) {
    const mascota = primeraRelacion(cita.mascota);

    return (
      <View
        key={`cita-${cita.cita_id}`}
        style={styles.tarjeta}
      >
        <View style={styles.tarjetaCabecera}>
          <View style={styles.flex}>
            <Text style={styles.nombreMascota}>
              {mascota?.nombre ?? 'Mascota sin nombre'}
            </Text>

            <Text style={styles.textoSecundario}>
              Historia: {cita.numero_historia}
            </Text>
          </View>
        </View>

        <View style={styles.separador} />

        <View style={styles.datosCita}>
          <Text style={styles.etiqueta}>
            Cita #{cita.cita_id}
          </Text>

          <Text style={styles.textoPrincipal}>
            {obtenerFecha(cita.fecha_programada)}
            {cita.hora_cita
              ? ` · ${obtenerHora(cita.hora_cita)}`
              : ''}
            {cita.hora_fin ? ` – ${obtenerHora(cita.hora_fin)}` : ''}
          </Text>
        </View>

        {cita.motivo_cita ? (
          <View style={styles.bloqueTexto}>
            <Text style={styles.etiqueta}>Motivo</Text>
            <Text style={styles.textoPrincipal}>
              {cita.motivo_cita}
            </Text>
          </View>
        ) : null}

        {cita.descripcion_cita ? (
          <View style={styles.bloqueTexto}>
            <Text style={styles.etiqueta}>Descripción</Text>
            <Text style={styles.textoSecundario}>
              {cita.descripcion_cita}
            </Text>
          </View>
        ) : null}

        {/* Solo la(s) actividad(es) de ESTA cita (no las demás de la
            atención). En "No realizada" se muestra además el motivo. */}
        {actividadesDeCita(cita).length > 0 ? (
          <View style={styles.bloqueTexto}>
            <Text style={styles.etiqueta}>
              {actividadesDeCita(cita).length === 1 ? 'Actividad' : 'Actividades de esta cita'}
            </Text>
            <Text style={styles.textoPrincipal}>
              {actividadesDeCita(cita).map(obtenerNombreActividad).join(', ')}
            </Text>
          </View>
        ) : null}

        {cita.estado === 'No realizada' ? (
          <View style={styles.bloqueTexto}>
            <Text style={styles.etiqueta}>Motivo de no realización</Text>
            <Text style={styles.textoPrincipal}>
              {obtenerMotivoNoRealizada(cita) || 'Motivo no registrado'}
            </Text>
          </View>
        ) : null}

        <View style={styles.filaBotones}>
          {/* "Ver atención" en todas las tarjetas de citas. */}
          <View style={styles.flex}>
            <Boton
              texto="Ver atención"
              secundario
              onPress={() => {
                const atencionId = obtenerAtencionDeCita(cita);

                if (atencionId) {
                  // Solo lo registrado en la(s) actividad(es) de esta cita.
                  setAtencionDetalle({
                    atencionId,
                    actividadIds: actividadesDeCita(cita).map((a) => a.actividad_id),
                  });
                } else {
                  avisar(
                    'Atención no disponible',
                    'Esta cita no tiene actividades vinculadas a una atención.',
                    'info'
                  );
                }
              }}
            />
          </View>

          {ESTADOS_CITA_ABIERTA.includes(cita.estado) ? (
            <View style={styles.flex}>
              <Boton
                texto="Actualizar estado"
                onPress={() => abrirCambioEstado(cita)}
              />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  function obtenerTotalVisible() {
    return citasFiltradas.length + actividadesFiltradas.length;
  }

  // =========================================================
  // COMPONENTES COMPARTIDOS: ENCABEZADO Y MENÚ
  // =========================================================

  function renderEncabezadoPetCare() {
    return (
      <>
        <EncabezadoPetCare
          migas={[
            { etiqueta: 'Inicio', ruta: '/inicio' },
            { etiqueta: 'Citas' },
          ]}
          onAbrirMenu={() => setMenuVisible(true)}
          mostrarNotificaciones={false}
        />

        <MenuLateralDerecho
          visible={menuVisible}
          onCerrar={() => setMenuVisible(false)}
          nombreUsuario={nombreUsuario}
          rolUsuario={rolUsuario}
          onCerrarSesion={cerrarSesion}
        />
      </>
    );
  }

  // =========================================================
  // PANTALLA DE CARGA
  // =========================================================

  if (cargando) {
    return (
      <SafeAreaView style={styles.contenedor}>
        {renderEncabezadoPetCare()}

        <View style={styles.centrado}>
          <ActivityIndicator
            size="large"
            color="#12665E"
          />

          <Text style={styles.textoSecundario}>
            Cargando citas...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // =========================================================
  // PANTALLA PRINCIPAL
  // =========================================================

  return (
    <SafeAreaView style={styles.contenedor}>
      {renderEncabezadoPetCare()}

      <ScrollView
        contentContainerStyle={styles.contenido}
        refreshControl={
          <RefreshControl
            refreshing={actualizando}
            onRefresh={() => {
              setActualizando(true);
              cargarDatos(false);
            }}
          />
        }
      >
        {/* TÍTULO Y BOTÓN VOLVER */}

        <View style={styles.encabezado}>
          <View style={styles.filaTitulo}>
            <BotonVolver onPress={() => router.replace('/inicio')} />

            <Text style={styles.titulo}>
              Citas
            </Text>
          </View>

          <Text style={styles.descripcion}>
            Administración y seguimiento de las citas de las mascotas
          </Text>
        </View>

        {/* BUSCADOR */}

        <TextInput
          style={styles.busqueda}
          placeholder="Buscar mascota o número de historia..."
          placeholderTextColor="#94A3B8"
          value={busqueda}
          onChangeText={setBusqueda}
        />

        {/* FILTROS */}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtros}
        >
          {FILTROS.map((opcion) => {
            const activo = filtro === opcion;

            return (
              <Pressable
                key={opcion}
                onPress={() => setFiltro(opcion)}
                style={[
                  styles.filtro,
                  activo && styles.filtroActivo,
                ]}
              >
                <Text
                  style={[
                    styles.filtroTexto,
                    activo && styles.filtroTextoActivo,
                  ]}
                >
                  {opcion}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ACTIVIDADES PENDIENTES */}

        {filtro === 'Pendientes' ? (
          <View style={styles.seccion}>
            <View style={styles.seccionCabecera}>
              <Text style={styles.seccionTitulo}>
                Actividades pendientes
              </Text>

              <Text style={styles.contador}>
                {actividadesFiltradas.length}
              </Text>
            </View>

            {actividadesFiltradas.length > 0 ? (
              actividadesFiltradas.map(renderActividadPendiente)
            ) : (
              <Text style={styles.vacio}>
                No hay actividades pendientes disponibles.
              </Text>
            )}
          </View>
        ) : null}

        {/* CITAS REGISTRADAS */}

        {filtro !== 'Pendientes' ? (
          <View style={styles.seccion}>
            <View style={styles.seccionCabecera}>
              <Text style={styles.seccionTitulo}>
                Citas registradas
              </Text>

              <Text style={styles.contador}>
                {citasFiltradas.length}
              </Text>
            </View>

            {citasFiltradas.length > 0 ? (
              citasFiltradas.map(renderCita)
            ) : (
              <Text style={styles.vacio}>
                No se encontraron citas para este filtro.
              </Text>
            )}
          </View>
        ) : null}

        {obtenerTotalVisible() === 0 ? (
          <Text style={styles.vacio}>
            No hay registros que coincidan con tu búsqueda.
          </Text>
        ) : null}
      </ScrollView>

      {/* MODAL PARA PROGRAMAR CITA */}

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modal}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitulo}>
                Programar cita
              </Text>

              <Text style={styles.textoSecundario}>
                {grupoSeleccionado?.mascota?.nombre ?? 'Mascota'}
                {' · Historia: '}
                {grupoSeleccionado?.numero_historia}
              </Text>

              <Pressable
                onPress={() =>
                  setAtencionDetalle(
                    grupoSeleccionado?.atencion_id
                      ? {
                          atencionId: grupoSeleccionado.atencion_id,
                          actividadIds: (actividadesSeleccionadas.length > 0
                            ? actividadesSeleccionadas
                            : grupoSeleccionado.actividades ?? []
                          ).map((a) => a.actividad_id),
                        }
                      : null
                  )
                }
                style={styles.enlaceDetalle}
              >
                <Text style={styles.enlaceDetalleTexto}>
                  Ver detalle de la atención ›
                </Text>
              </Pressable>

              <Text style={styles.etiquetaModal}>
                Selecciona las actividades
              </Text>

              {grupoSeleccionado?.actividades?.map((actividad) => {
                const seleccionada = actividadesSeleccionadas.some(
                  (item) =>
                    item.actividad_id === actividad.actividad_id
                );

                return (
                  <Pressable
                    key={actividad.actividad_id}
                    onPress={() => alternarActividad(actividad)}
                    style={[
                      styles.opcionActividad,
                      seleccionada &&
                        styles.opcionActividadSeleccionada,
                    ]}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        seleccionada && styles.checkboxActivo,
                      ]}
                    >
                      {seleccionada ? (
                        <Text style={styles.check}>
                          ✓
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.flex}>
                      <Text style={styles.textoPrincipal}>
                        {obtenerNombreActividad(actividad)}
                      </Text>

                      <Text style={styles.textoSecundario}>
                        Actividad #{actividad.actividad_id}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}

              {/* Fecha: selector nativo compacto (no el calendario completo). */}
              <CampoFechaNativo
                etiqueta="Fecha"
                valor={fecha}
                minimo={fechaHoyISO()}
                onCambiar={(nueva) => {
                  setFecha(nueva);
                  setHora('');
                  setSelectorHoraAbierto(Boolean(nueva));
                }}
              />

              {/* Hora: campo que despliega los horarios con su cupo. */}
              <Text style={styles.etiquetaModal}>
                Hora
                {duracionCita
                  ? `  ·  dura ${formatearDuracion(duracionCita)}`
                  : ''}
              </Text>

              <Pressable
                style={[
                  styles.campoHora,
                  (!fecha || actividadesSeleccionadas.length === 0) &&
                    styles.campoHoraDeshabilitado,
                ]}
                disabled={!fecha || actividadesSeleccionadas.length === 0}
                onPress={() => setSelectorHoraAbierto((actual) => !actual)}
                accessibilityRole="button"
                accessibilityLabel="Elegir hora de la cita"
              >
                <Text style={styles.iconoCampoHora}>🕒</Text>
                <Text
                  style={[
                    styles.textoCampoHora,
                    !hora && styles.textoCampoHoraVacio,
                  ]}
                >
                  {hora
                    ? formatearHora12(hora)
                    : actividadesSeleccionadas.length === 0
                      ? 'Marca al menos una actividad'
                      : !fecha
                        ? 'Primero elige la fecha'
                        : 'Elegir hora'}
                </Text>
                <Text style={styles.flechaCampoHora}>
                  {selectorHoraAbierto ? '⌃' : '⌄'}
                </Text>
              </Pressable>

              {selectorHoraAbierto &&
                fecha &&
                actividadesSeleccionadas.length > 0 && (
                  <SelectorHoraReloj
                    horarios={horarios}
                    valor={hora}
                    onCambiar={(nueva) => {
                      setHora(nueva);
                      setSelectorHoraAbierto(false);
                    }}
                    cargando={cargandoHorarios}
                  />
                )}

              <Text style={styles.etiquetaModal}>
                Motivo
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Motivo de la cita"
                value={motivo}
                onChangeText={setMotivo}
              />

              <Text style={styles.etiquetaModal}>
                Descripción (opcional)
              </Text>

              <TextInput
                style={[
                  styles.input,
                  styles.inputMultilinea,
                ]}
                placeholder="Detalles adicionales..."
                value={descripcion}
                onChangeText={setDescripcion}
                multiline
              />

              <View style={styles.accionesModal}>
                <View style={styles.flex}>
                  <Boton
                    texto="Volver"
                    secundario
                    disabled={guardando}
                    onPress={() => setModalVisible(false)}
                  />
                </View>

                <View style={styles.flex}>
                  <Boton
                    texto={
                      guardando
                        ? 'Guardando...'
                        : 'Guardar cita'
                    }
                    disabled={guardando}
                    onPress={guardarCita}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL PARA ACTUALIZAR EL ESTADO DE UNA CITA */}

      <Modal
        visible={Boolean(citaEnEdicion)}
        transparent
        animationType="slide"
        onRequestClose={cerrarCambioEstado}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modal}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitulo}>
                Actualizar estado de la cita
              </Text>

              <Text style={styles.textoSecundario}>
                {obtenerNombreMascota(citaEnEdicion ?? {})}
                {' · Cita #'}
                {citaEnEdicion?.cita_id}
                {' · '}
                {obtenerFecha(citaEnEdicion?.fecha_programada)}
                {citaEnEdicion?.hora_cita
                  ? ` · ${obtenerHora(citaEnEdicion.hora_cita)}`
                  : ''}
              </Text>

              <Text style={styles.etiquetaModal}>
                ¿Cómo terminó la cita?
              </Text>

              {['Realizada', 'No realizada'].map((opcion) => {
                const seleccionada = estadoElegido === opcion;

                return (
                  <Pressable
                    key={opcion}
                    onPress={() => setEstadoElegido(opcion)}
                    style={[
                      styles.opcionActividad,
                      seleccionada && styles.opcionActividadSeleccionada,
                    ]}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        seleccionada && styles.checkboxActivo,
                      ]}
                    >
                      {seleccionada ? (
                        <Text style={styles.check}>✓</Text>
                      ) : null}
                    </View>

                    <View style={styles.flex}>
                      <Text style={styles.textoPrincipal}>{opcion}</Text>

                      <Text style={styles.textoSecundario}>
                        {opcion === 'Realizada'
                          ? 'Se pedirá registrar la evolución de la mascota.'
                          : 'Sus actividades pendientes pasarán a "No realizada".'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}

              {estadoElegido === 'No realizada' ? (
                <>
                  <Text style={styles.etiquetaModal}>
                    Motivo
                  </Text>

                  <TextInput
                    style={[styles.input, styles.inputMultilinea]}
                    placeholder="Ej. El propietario no asistió."
                    placeholderTextColor="#94A3B8"
                    value={motivoEstado}
                    onChangeText={setMotivoEstado}
                    multiline
                  />
                </>
              ) : null}

              <Text style={[styles.textoSecundario, { marginTop: 12 }]}>
                Se actualizarán {contarPendientesDeCita(citaEnEdicion)}{' '}
                actividad(es) pendiente(s) en el módulo Atenciones.
              </Text>

              <View style={styles.accionesModal}>
                <View style={styles.flex}>
                  <Boton
                    texto="Volver"
                    secundario
                    disabled={guardandoEstado}
                    onPress={cerrarCambioEstado}
                  />
                </View>

                <View style={styles.flex}>
                  <Boton
                    texto={guardandoEstado ? 'Guardando...' : 'Guardar estado'}
                    disabled={guardandoEstado}
                    onPress={guardarEstadoCita}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {modalMensaje}

      {flujoEvolucion}

      <ModalDetalleAtencion
        visible={Boolean(atencionDetalle)}
        atencionId={atencionDetalle?.atencionId}
        actividadIds={atencionDetalle?.actividadIds}
        onCerrar={() => setAtencionDetalle(null)}
      />
    </SafeAreaView>
  );
}

// =============================================================
// ESTILOS
// =============================================================

const styles = StyleSheet.create({
  campoHora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE6E4',
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  campoHoraDeshabilitado: { opacity: 0.55 },
  iconoCampoHora: { fontSize: 16 },
  textoCampoHora: { flex: 1, color: '#203432', fontSize: 15, fontWeight: '600' },
  textoCampoHoraVacio: { color: '#8A9693', fontWeight: '400' },
  flechaCampoHora: { color: '#64748B', fontSize: 18 },

  filaBotones: {
    flexDirection: 'row',
    gap: 10,
  },

  enlaceDetalle: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#E8F5F1',
  },

  enlaceDetalleTexto: {
    color: '#12665E',
    fontWeight: '700',
    fontSize: 13,
  },

  contenedor: {
    flex: 1,
    backgroundColor: '#F4F7F7',
  },

  contenido: {
    padding: 20,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 1100,
    alignSelf: 'center',
  },

  centrado: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#F4F7F7',
  },

  encabezado: {
    marginBottom: 20,
  },

  filaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  botonVolver: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E9E7',
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoVolver: {
    fontSize: 25,
    fontWeight: '700',
    color: '#12665E',
    lineHeight: 29,
  },

  titulo: {
    fontSize: 28,
    fontWeight: '800',
    color: '#153A36',
  },

  descripcion: {
    color: '#64748B',
    fontSize: 14,
    marginTop: 5,
  },

  resumen: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
    gap: 10,
  },

  resumenItem: {
    flex: 1,
    minWidth: 75,
    alignItems: 'center',
    paddingVertical: 8,
  },

  resumenNumero: {
    fontSize: 23,
    fontWeight: '800',
    color: '#12665E',
  },

  resumenTexto: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 3,
    textAlign: 'center',
  },

  busqueda: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E9E7',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontSize: 14,
    marginBottom: 14,
    color: '#203432',
  },

  filtros: {
    gap: 8,
    paddingBottom: 8,
  },

  filtro: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E9E7',
  },

  filtroActivo: {
    backgroundColor: '#0F5A53',
    borderColor: '#0F5A53',
  },

  filtroTexto: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },

  filtroTextoActivo: {
    color: '#FFFFFF',
  },

  seccion: {
    marginTop: 22,
  },

  seccionCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  seccionTitulo: {
    fontSize: 18,
    fontWeight: '800',
    color: '#203432',
  },

  contador: {
    backgroundColor: '#E1E9E7',
    color: '#203432',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontWeight: '700',
  },

  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 17,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E1E9E7',
  },

  tarjetaCabecera: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },

  flex: {
    flex: 1,
  },

  nombreMascota: {
    fontSize: 17,
    fontWeight: '800',
    color: '#153A36',
  },

  textoSecundario: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 4,
  },

  textoPrincipal: {
    color: '#203432',
    fontSize: 14,
    fontWeight: '600',
  },

  etiqueta: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },

  subtitulo: {
    fontSize: 14,
    fontWeight: '800',
    color: '#203432',
    marginTop: 12,
    marginBottom: 8,
  },

  estado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
  },

  estadoPunto: {
    width: 7,
    height: 7,
    borderRadius: 10,
  },

  estadoTexto: {
    fontSize: 11,
    fontWeight: '800',
  },

  separador: {
    height: 1,
    backgroundColor: '#E1E9E7',
    marginVertical: 13,
  },

  datosCita: {
    marginBottom: 10,
  },

  bloqueTexto: {
    marginTop: 10,
  },

  filaActividad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },

  boton: {
    backgroundColor: '#0F5A53',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 13,
  },

  botonSecundario: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },

  botonPeligro: {
    borderColor: '#FECACA',
  },

  botonDeshabilitado: {
    opacity: 0.5,
  },

  botonTexto: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  botonTextoSecundario: {
    color: '#203432',
  },

  vacio: {
    backgroundColor: '#FFFFFF',
    color: '#64748B',
    textAlign: 'center',
    padding: 22,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 8,
  },

  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 16,
  },

  modal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },

  modalTitulo: {
    fontSize: 21,
    fontWeight: '800',
    color: '#153A36',
    marginBottom: 6,
  },

  etiquetaModal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#203432',
    marginTop: 17,
    marginBottom: 7,
  },

  opcionActividad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    borderRadius: 9,
    marginBottom: 7,
  },

  opcionActividadSeleccionada: {
    backgroundColor: '#E8F5F1',
    borderColor: '#12665E',
  },

  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxActivo: {
    backgroundColor: '#12665E',
    borderColor: '#12665E',
  },

  check: {
    color: '#FFFFFF',
    fontWeight: '900',
  },

  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: '#203432',
    fontSize: 14,
  },

  inputMultilinea: {
    minHeight: 85,
    textAlignVertical: 'top',
  },

  accionesModal: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    marginBottom: 5,
  },
});
