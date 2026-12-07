import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/recetas/editar.jsx');

/**
 * ============================================================
 * PETCARE - EDITAR RECETA MÉDICA
 *
 * RF53: Editar diagnóstico, recomendaciones y medicamentos.
 * RF54: Editar la dieta asociada a la receta.
 *
 * Vista -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useLocalSearchParams, useRouter } from 'expo-router';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';

import {
  obtenerRecetaServicio,
  obtenerMedicamentosServicio,
  editarRecetaServicio,
  obtenerPosologiaSugeridaServicio,
} from '../../services/recetas/recetasServicio';

import {
  obtenerDietaServicio,
  obtenerTiposDietaServicio,
} from '../../services/dieta/dietaServicio';
import BotonVolver from '../../components/layout/BotonVolver';

// ============================================================
// CONFIGURACIÓN DE CAMPOS DE DIETA
// ============================================================

const CAMPOS_POR_DIETA = {
  'Dieta natural': [
    'opciones_proteina',
    'opciones_vegetales',
    'restriccion_nutricional',
  ],

  'Dieta casera cocida': [
    'opciones_proteina',
    'opciones_vegetales',
    'preparacion',
    'restriccion_nutricional',
  ],

  'Dieta BARF': [
    'opciones_proteina',
    'huesos_carnosos',
    'organos',
    'opciones_vegetales',
    'suplementos',
    'restriccion_nutricional',
  ],

  'Dieta renal': [
    'fuente_proteina',
    'opciones_proteina',
    'opciones_vegetales',
    'alimentos_restringidos',
    'restriccion_nutricional',
    'observaciones',
  ],

  Otros: [
    'descripcion',
    'indicaciones',
    'restriccion_nutricional',
    'observaciones',
  ],
};

function crearDetalleDietaVacio(tipo) {
  const campos = CAMPOS_POR_DIETA[tipo] ?? [
    'descripcion',
    'indicaciones',
    'observaciones',
  ];

  return campos.reduce((resultado, campo) => {
    resultado[campo] = '';
    return resultado;
  }, {});
}

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function obtenerParametro(valor) {
  if (Array.isArray(valor)) {
    return valor[0] ?? '';
  }

  return valor ?? '';
}

function normalizarTexto(valor) {
  return String(valor ?? '').trim();
}

function obtenerNombreMedicamento(medicamento) {
  return (
    medicamento?.nombre_medicamento ??
    medicamento?.medicamentos?.nombre_medicamento ??
    ''
  );
}

// ============================================================
// COMPONENTES AUXILIARES
// ============================================================

function CampoTexto({
  etiqueta,
  valor,
  onChangeText,
  multiline = false,
  placeholder,
  keyboardType = 'default',
}) {
  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>

      <TextInput
        value={String(valor ?? '')}
        onChangeText={onChangeText}
        placeholder={
          placeholder ?? `Ingresar ${etiqueta.toLowerCase()}`
        }
        placeholderTextColor="#9AA8A1"
        multiline={multiline}
        keyboardType={keyboardType}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
        ]}
      />
    </View>
  );
}

function Seccion({ titulo, children }) {
  return (
    <View style={styles.seccion}>
      <Text style={styles.tituloSeccion}>{titulo}</Text>
      {children}
    </View>
  );
}

function BotonPrincipal({
  texto,
  onPress,
  deshabilitado = false,
  cargando = false,
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado || cargando}
      style={({ pressed }) => [
        styles.botonPrincipal,
        pressed && styles.botonPresionado,
        (deshabilitado || cargando) &&
          styles.botonDeshabilitado,
      ]}
    >
      {cargando ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.textoBotonPrincipal}>
          {texto}
        </Text>
      )}
    </Pressable>
  );
}

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

export default function EditarReceta() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const recetaId = String(
    obtenerParametro(params.receta_id)
  );

  const atencionId = String(
    obtenerParametro(params.atencion_id)
  );

  // ----------------------------------------------------------
  // DATOS GENERALES
  // ----------------------------------------------------------

  const [diagnostico, setDiagnostico] = useState('');
  const [recomendaciones, setRecomendaciones] = useState('');

  // ----------------------------------------------------------
  // MEDICAMENTOS
  // ----------------------------------------------------------

  const [medicamentos, setMedicamentos] = useState([]);
  const [medicamentosDisponibles, setMedicamentosDisponibles] =
    useState([]);

  // ----------------------------------------------------------
  // DIETA
  // ----------------------------------------------------------

  const [tiposDieta, setTiposDieta] = useState([]);
  const [tipoDietaSeleccionado, setTipoDietaSeleccionado] =
    useState('');

  const [detalleDieta, setDetalleDieta] = useState({});
  const [tieneDieta, setTieneDieta] = useState(false);

  // ----------------------------------------------------------
  // ESTADOS DE PANTALLA
  // ----------------------------------------------------------

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);
  const [menuAbierto, setMenuAbierto] = useState(false);

  const [errorGuardar, setErrorGuardar] = useState('');

  // ----------------------------------------------------------
  // MODALES
  // ----------------------------------------------------------

  const [modalMedicamentosVisible, setModalMedicamentosVisible] =
    useState(false);

  const [modalDietasVisible, setModalDietasVisible] =
    useState(false);

  const [modalConfirmacionVisible, setModalConfirmacionVisible] =
    useState(false);

  const [modalExitoVisible, setModalExitoVisible] =
    useState(false);

  const [indiceMedicamentoSeleccionado, setIndiceMedicamentoSeleccionado] =
    useState(null);

  // ==========================================================
  // NAVEGACIÓN
  // ==========================================================

  function regresarAlDetalle() {
    if (!recetaId || Number(recetaId) <= 0) {
      router.back();
      return;
    }

    setMenuAbierto(false);
    setModalMedicamentosVisible(false);
    setModalDietasVisible(false);
    setModalConfirmacionVisible(false);
    setModalExitoVisible(false);

    router.replace({
      pathname: '/recetas/detalle',
      params: {
        receta_id: recetaId,
        atencion_id: atencionId,
      },
    });
  }

  function cancelarEdicion() {
    if (guardando) return;

    regresarAlDetalle();
  }

  // ==========================================================
  // CARGAR DATOS DE LA RECETA
  // ==========================================================

  const cargarDatos = useCallback(async () => {
    if (!recetaId || Number(recetaId) <= 0) {
      setErrorGuardar(
        'No se recibió un identificador válido de receta.'
      );

      setCargando(false);
      return;
    }

    try {
      setCargando(true);
      setErrorGuardar('');

      const [
        recetaObtenida,
        dietaObtenida,
        medicamentosObtenidos,
        tiposDietaObtenidos,
      ] = await Promise.all([
        obtenerRecetaServicio(recetaId),
        obtenerDietaServicio(recetaId),
        obtenerMedicamentosServicio(),
        obtenerTiposDietaServicio(),
      ]);

      if (!recetaObtenida) {
        throw new Error(
          'La receta no existe o fue eliminada.'
        );
      }

      // Datos generales.
      setDiagnostico(
        recetaObtenida.diagnostico ?? ''
      );

      setRecomendaciones(
        recetaObtenida.recomendaciones ?? ''
      );

      // Medicamentos registrados.
      const detallesMedicamentos = Array.isArray(
        recetaObtenida.detalle_receta
      )
        ? recetaObtenida.detalle_receta
        : [];

      setMedicamentos(
        detallesMedicamentos.map((item) => ({
          medicamento_id: String(
            item.medicamento_id ?? ''
          ),

          nombre_medicamento:
            obtenerNombreMedicamento(item),

          concentracion:
            item.medicamentos?.concentracion ?? '',

          dosis: item.dosis ?? '',

          condicion_ingesta:
            item.condicion_ingesta ?? '',

          frecuencia: item.frecuencia ?? '',

          duracion_tratamiento:
            item.duracion_tratamiento ?? '',
        }))
      );

      setMedicamentosDisponibles(
        medicamentosObtenidos ?? []
      );

      setTiposDieta(tiposDietaObtenidos ?? []);

      // Dieta registrada.
      if (dietaObtenida) {
        const tipo = dietaObtenida.tipo_dieta ?? '';

        setTieneDieta(true);
        setTipoDietaSeleccionado(tipo);

        const detalle =
          dietaObtenida.detalle_dieta &&
          typeof dietaObtenida.detalle_dieta === 'object' &&
          !Array.isArray(dietaObtenida.detalle_dieta)
            ? dietaObtenida.detalle_dieta
            : {};

        setDetalleDieta({
          ...crearDetalleDietaVacio(tipo),
          ...detalle,
        });
      } else {
        setTieneDieta(false);
        setTipoDietaSeleccionado('');
        setDetalleDieta({});
      }
    } catch (error) {
      log.error(
        '[RECETAS] Error cargando pantalla de edición:',
        error
      );

      setErrorGuardar(
        error?.message ||
        'No fue posible cargar los datos de la receta.'
      );
    } finally {
      setCargando(false);
    }
  }, [recetaId]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // ==========================================================
  // MENÚ LATERAL
  // ==========================================================

  function abrirMenu() {
    setMenuAbierto(true);
  }

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  // ==========================================================
  // MEDICAMENTOS
  // ==========================================================

  function quitarMedicamento(indice) {
    setMedicamentos((actuales) =>
      actuales.filter(
        (_, posicion) => posicion !== indice
      )
    );

    setErrorGuardar('');
  }

  function actualizarMedicamento(indice, campo, valor) {
    setMedicamentos((actuales) =>
      actuales.map((medicamento, posicion) =>
        posicion === indice
          ? {
              ...medicamento,
              [campo]: valor,
            }
          : medicamento
      )
    );

    setErrorGuardar('');
  }

  function abrirSelectorMedicamento(indice) {
    setIndiceMedicamentoSeleccionado(indice);
    setModalMedicamentosVisible(true);
  }

  // Igual que el campo Receta: al elegir el medicamento se
  // completan dosis, frecuencia, duración e indicaciones. Si la
  // receta no tiene medicamento, elegir uno lo agrega (no hay
  // botón "Agregar medicamento").
  async function seleccionarMedicamento(medicamento) {
    const indice = indiceMedicamentoSeleccionado ?? 0;
    const sugerida = await obtenerPosologiaSugeridaServicio(medicamento);

    const nuevo = {
      medicamento_id: String(medicamento.medicamento_id),
      nombre_medicamento: medicamento.nombre_medicamento,
      concentracion: medicamento.concentracion ?? '',
      dosis: sugerida.dosis,
      condicion_ingesta: sugerida.condicion_ingesta,
      frecuencia: sugerida.frecuencia,
      duracion_tratamiento: sugerida.duracion_tratamiento,
    };

    setMedicamentos((actuales) => {
      // Si ya estaba en otra fila, no se repite.
      const sinRepetir = actuales.filter(
        (item, posicion) =>
          posicion === indice ||
          String(item.medicamento_id) !== nuevo.medicamento_id
      );

      if (sinRepetir.length === 0) return [nuevo];

      return sinRepetir.map((item, posicion) =>
        posicion === Math.min(indice, sinRepetir.length - 1) ? nuevo : item
      );
    });

    setModalMedicamentosVisible(false);
    setIndiceMedicamentoSeleccionado(null);
    setErrorGuardar('');
  }

  // ==========================================================
  // DIETA
  // ==========================================================

  function abrirSelectorDieta() {
    setModalDietasVisible(true);
  }

  function seleccionarDieta(tipo) {
    setTipoDietaSeleccionado(tipo);
    setDetalleDieta(crearDetalleDietaVacio(tipo));
    setTieneDieta(true);

    setModalDietasVisible(false);
    setErrorGuardar('');
  }

  function actualizarCampoDieta(campo, valor) {
    setDetalleDieta((actual) => ({
      ...actual,
      [campo]: valor,
    }));

    setErrorGuardar('');
  }

  function quitarDieta() {
    setTieneDieta(false);
    setTipoDietaSeleccionado('');
    setDetalleDieta({});
    setErrorGuardar('');
  }

  // ==========================================================
  // VALIDACIONES
  // ==========================================================

  function validarFormulario() {
    if (!recetaId || Number(recetaId) <= 0) {
      setErrorGuardar(
        'El identificador de la receta no es válido.'
      );

      return false;
    }

    for (
      let indice = 0;
      indice < medicamentos.length;
      indice += 1
    ) {
      const medicamento = medicamentos[indice];

      if (!medicamento.medicamento_id) {
        setErrorGuardar(
          `Selecciona el medicamento de la fila ${indice + 1}.`
        );

        return false;
      }

      if (
        !Number.isSafeInteger(
          Number(medicamento.medicamento_id)
        ) ||
        Number(medicamento.medicamento_id) <= 0
      ) {
        setErrorGuardar(
          `El medicamento de la fila ${indice + 1} no es válido.`
        );

        return false;
      }

      if (!normalizarTexto(medicamento.dosis)) {
        setErrorGuardar(
          `Ingresa la dosis del medicamento ${indice + 1}.`
        );

        return false;
      }
    }

    if (tieneDieta) {
      if (!normalizarTexto(tipoDietaSeleccionado)) {
        setErrorGuardar(
          'Debes seleccionar un tipo de dieta.'
        );

        return false;
      }

      // Dieta vacía: se guarda la receta sin dieta (no bloquea).
    }

    return true;
  }

  // ==========================================================
  // SOLICITAR CONFIRMACIÓN PARA GUARDAR
  // ==========================================================

  function solicitarGuardarCambios() {
    if (guardando) return;

    setErrorGuardar('');

    // Validar antes de mostrar la confirmación.
    if (!validarFormulario()) {
      return;
    }

    // No se actualiza la base de datos todavía.
    setModalConfirmacionVisible(true);
  }

  // ==========================================================
  // EJECUTAR ACTUALIZACIÓN DE LA RECETA
  // ==========================================================

  async function ejecutarGuardado() {
    // El ref bloquea al instante (el estado tarda un render): un
    // doble toque en "Guardar" no envía la edición dos veces.
    if (guardando || guardandoRef.current) return;

    guardandoRef.current = true;
    setModalConfirmacionVisible(false);
    setErrorGuardar('');

    try {
      setGuardando(true);

      const medicamentosNormalizados =
        medicamentos.map((item) => ({
          medicamento_id: Number(
            item.medicamento_id
          ),

          dosis: normalizarTexto(item.dosis),

          condicion_ingesta:
            normalizarTexto(
              item.condicion_ingesta
            ) || null,

          frecuencia:
            normalizarTexto(
              item.frecuencia
            ) || null,

          duracion_tratamiento:
            normalizarTexto(
              item.duracion_tratamiento
            ) || null,
        }));

      const dietaConDatos =
        tieneDieta &&
        Object.values(detalleDieta).some(
          (valor) => normalizarTexto(valor) !== ''
        );

      const dieta = dietaConDatos
        ? {
            tipo_dieta: tipoDietaSeleccionado,
            detalle_dieta: detalleDieta,
          }
        : null;

      const datosActualizacion = {
        receta_id: Number(recetaId),
        diagnostico: normalizarTexto(diagnostico),
        recomendaciones:
          normalizarTexto(recomendaciones),
        medicamentos: medicamentosNormalizados,
        dieta,
      };

      log.debug(
        '[RECETAS] Enviando actualización:',
        datosActualizacion
      );

      const resultado = await editarRecetaServicio(
        datosActualizacion
      );

      log.debug(
        '[RECETAS] Resultado de actualización:',
        resultado
      );

      // La función SQL devuelve BOOLEAN TRUE.
      if (resultado !== true) {
        throw new Error(
          'La base de datos no confirmó la actualización de la receta.'
        );
      }

      log.debug(
        '[RECETAS] Receta actualizada correctamente.'
      );

      // Mostrar confirmación de éxito.
      setModalExitoVisible(true);
    } catch (error) {
      log.error(
        '[RECETAS] Error guardando receta:',
        error
      );

      setErrorGuardar(
        error?.message ||
        'Ocurrió un error al actualizar la receta.'
      );
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  // ==========================================================
  // PANTALLA DE CARGA
  // ==========================================================

  if (cargando) {
    return (
      <View style={styles.contenedor}>
        <EncabezadoPetCare
          migas={[
            { etiqueta: 'Inicio', ruta: '/inicio' },
            { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
            { etiqueta: 'Detalle de atención', ruta: '/atenciones/detalleAtencion', params: { atencion_id: atencionId } },
            { etiqueta: 'Editar receta' },
          ]}
          onAbrirMenu={abrirMenu}
        />

        <MenuLateralDerecho
          visible={menuAbierto}
          onCerrar={cerrarMenu}
        />

        <View style={styles.cargando}>
          <ActivityIndicator
            size="large"
            color="#16845B"
          />

          <Text style={styles.textoCargando}>
            Cargando información de la receta...
          </Text>
        </View>
      </View>
    );
  }

  // ==========================================================
  // VISTA PRINCIPAL
  // ==========================================================

  return (
    <View style={styles.contenedor}>
      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
          { etiqueta: 'Detalle de atención', ruta: '/atenciones/detalleAtencion', params: { atencion_id: atencionId } },
          { etiqueta: 'Editar receta' },
        ]}
        onAbrirMenu={abrirMenu}
      />

      <MenuLateralDerecho
        visible={menuAbierto}
        onCerrar={cerrarMenu}
      />

      {/* ================================================== */}
      {/* MODAL: CONFIRMAR ACTUALIZACIÓN */}
      {/* ================================================== */}

      <Modal
        visible={modalConfirmacionVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setModalConfirmacionVisible(false)
        }
      >
        <View style={styles.fondoModalConfirmacion}>
          <View style={styles.contenedorModalConfirmacion}>
            <View style={styles.iconoConfirmacion}>
              <Text style={styles.textoIconoConfirmacion}>
                ?
              </Text>
            </View>

            <Text style={styles.tituloConfirmacion}>
              Confirmar cambios
            </Text>

            <Text style={styles.mensajeConfirmacion}>
              ¿Está seguro de que desea guardar los cambios
              realizados en esta receta médica?
            </Text>

            <Text style={styles.textoAyudaConfirmacion}>
              Se actualizarán los datos de la receta,
              sus medicamentos y la dieta asociada.
            </Text>

            <View style={styles.botonesConfirmacion}>
              <Pressable
                style={({ pressed }) => [
                  styles.botonRevisar,
                  pressed && styles.botonPresionado,
                ]}
                onPress={() =>
                  setModalConfirmacionVisible(false)
                }
                disabled={guardando}
              >
                <Text style={styles.textoBotonRevisar}>
                  Revisar
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.botonConfirmarGuardar,
                  pressed && styles.botonPresionado,
                  guardando && styles.botonDeshabilitado,
                ]}
                onPress={ejecutarGuardado}
                disabled={guardando}
              >
                <Text style={styles.textoBotonConfirmar}>
                  Sí, guardar
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================================================== */}
      {/* MODAL: ACTUALIZACIÓN EXITOSA */}
      {/* ================================================== */}

      <Modal
        visible={modalExitoVisible}
        transparent
        animationType="fade"
        onRequestClose={regresarAlDetalle}
      >
        <View style={styles.fondoModalConfirmacion}>
          <View style={styles.contenedorModalConfirmacion}>
            <View style={styles.iconoExito}>
              <Text style={styles.textoIconoExito}>
                ✓
              </Text>
            </View>

            <Text style={styles.tituloConfirmacion}>
              ¡Receta actualizada!
            </Text>

            <Text style={styles.mensajeConfirmacion}>
              Los cambios de la receta médica se guardaron
              correctamente.
            </Text>

            <Pressable
              style={({ pressed }) => [
                styles.botonExito,
                pressed && styles.botonPresionado,
              ]}
              onPress={regresarAlDetalle}
            >
              <Text style={styles.textoBotonExito}>
                Volver al detalle
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ================================================== */}
      {/* MODAL: SELECCIONAR MEDICAMENTO */}
      {/* ================================================== */}

      <Modal
        visible={modalMedicamentosVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setModalMedicamentosVisible(false)
        }
      >
        <Pressable
          style={styles.fondoModal}
          onPress={() =>
            setModalMedicamentosVisible(false)
          }
        >
          <Pressable
            style={styles.contenedorModal}
            onPress={() => {}}
          >
            <Text style={styles.tituloModal}>
              Seleccionar medicamento
            </Text>

            <ScrollView style={styles.listaModal}>
              {medicamentosDisponibles.map(
                (medicamento) => (
                  <Pressable
                    key={String(
                      medicamento.medicamento_id
                    )}
                    style={styles.elementoSeleccion}
                    onPress={() =>
                      seleccionarMedicamento(medicamento)
                    }
                  >
                    <Text style={styles.nombreSeleccion}>
                      {medicamento.nombre_medicamento}
                    </Text>

                    <Text style={styles.detalleSeleccion}>
                      {medicamento.concentracion ||
                        'Sin concentración'}

                      {medicamento.categoria
                        ? ` · ${medicamento.categoria}`
                        : ''}
                    </Text>
                  </Pressable>
                )
              )}

              {medicamentosDisponibles.length === 0 && (
                <Text style={styles.textoSecundario}>
                  No hay medicamentos activos disponibles.
                </Text>
              )}
            </ScrollView>

            <Pressable
              style={styles.botonCancelarModal}
              onPress={() =>
                setModalMedicamentosVisible(false)
              }
            >
              <Text style={styles.textoCancelarModal}>
                Cerrar
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ================================================== */}
      {/* MODAL: SELECCIONAR TIPO DE DIETA */}
      {/* ================================================== */}

      <Modal
        visible={modalDietasVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setModalDietasVisible(false)
        }
      >
        <Pressable
          style={styles.fondoModal}
          onPress={() =>
            setModalDietasVisible(false)
          }
        >
          <Pressable
            style={styles.contenedorModal}
            onPress={() => {}}
          >
            <Text style={styles.tituloModal}>
              Seleccionar tipo de dieta
            </Text>

            <ScrollView style={styles.listaModal}>
              {tiposDieta.map((tipo, indice) => {
                const nombre =
                  tipo.nombre ??
                  tipo.tipo_dieta ??
                  '';

                return (
                  <Pressable
                    key={String(
                      tipo.tipo_dieta_id ??
                      nombre ??
                      indice
                    )}
                    style={styles.elementoSeleccion}
                    onPress={() =>
                      seleccionarDieta(nombre)
                    }
                  >
                    <Text style={styles.nombreSeleccion}>
                      {nombre}
                    </Text>
                  </Pressable>
                );
              })}

              {tiposDieta.length === 0 && (
                <Text style={styles.textoSecundario}>
                  No se encontraron tipos de dieta activos.
                </Text>
              )}
            </ScrollView>

            <Pressable
              style={styles.botonCancelarModal}
              onPress={() =>
                setModalDietasVisible(false)
              }
            >
              <Text style={styles.textoCancelarModal}>
                Cerrar
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ================================================== */}
      {/* CONTENIDO */}
      {/* ================================================== */}

      <KeyboardAvoidingView
        style={styles.contenido}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          contentContainerStyle={styles.contenidoInterno}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* RUTA DE NAVEGACIÓN */}


          {/* TÍTULO */}

          <View style={styles.encabezadoTitulo}>
            <BotonVolver onPress={cancelarEdicion} disabled={guardando} />

            <View style={styles.textosEncabezado}>
              <Text style={styles.titulo}>
                Editar receta médica
              </Text>

              <Text style={styles.subtitulo}>
                Receta N.º {recetaId}
              </Text>
            </View>
          </View>

          {/* DATOS GENERALES */}

          <Seccion titulo="Datos generales">
            <CampoTexto
              etiqueta="Diagnóstico"
              valor={diagnostico}
              onChangeText={setDiagnostico}
              multiline
            />

            <CampoTexto
              etiqueta="Recomendaciones"
              valor={recomendaciones}
              onChangeText={setRecomendaciones}
              multiline
            />
          </Seccion>

          {/* MEDICAMENTOS */}

          <View style={styles.seccion}>
            {medicamentos.length === 0 && (
              <>
                <Text style={styles.etiqueta}>Medicamento</Text>

                <Pressable
                  style={styles.selector}
                  onPress={() => abrirSelectorMedicamento(0)}
                >
                  <View style={styles.textoSelectorContenedor}>
                    <Text style={styles.textoSelector}>
                      Seleccionar medicamento
                    </Text>
                  </View>

                  <Text style={styles.flechaSelector}>⌄</Text>
                </Pressable>
              </>
            )}

            {medicamentos.map(
              (medicamento, indice) => (
                <View
                  key={`medicamento-${indice}`}
                  style={styles.tarjetaMedicamento}
                >
                  <View style={styles.filaTituloTarjeta}>
                    <Text style={styles.subtituloTarjeta}>
                      Medicamento {indice + 1}
                    </Text>

                    <Pressable
                      onPress={() =>
                        quitarMedicamento(indice)
                      }
                      style={styles.botonQuitar}
                    >
                      <Text style={styles.textoQuitar}>
                        Quitar
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.etiqueta}>
                    Medicamento
                  </Text>

                  <Pressable
                    style={styles.selector}
                    onPress={() =>
                      abrirSelectorMedicamento(indice)
                    }
                  >
                    <View
                      style={styles.textoSelectorContenedor}
                    >
                      <Text style={styles.textoSelector}>
                        {medicamento.nombre_medicamento ||
                          'Seleccionar medicamento'}
                      </Text>

                      {!!medicamento.concentracion && (
                        <Text style={styles.detalleSeleccion}>
                          {medicamento.concentracion}
                        </Text>
                      )}
                    </View>

                    <Text style={styles.flechaSelector}>
                      ⌄
                    </Text>
                  </Pressable>

                  <CampoTexto
                    etiqueta="Dosis"
                    valor={medicamento.dosis}
                    onChangeText={(valor) =>
                      actualizarMedicamento(
                        indice,
                        'dosis',
                        valor
                      )
                    }
                  />

                  <CampoTexto
                    etiqueta="Condición de ingesta"
                    valor={medicamento.condicion_ingesta}
                    onChangeText={(valor) =>
                      actualizarMedicamento(
                        indice,
                        'condicion_ingesta',
                        valor
                      )
                    }
                  />

                  <CampoTexto
                    etiqueta="Frecuencia"
                    valor={medicamento.frecuencia}
                    onChangeText={(valor) =>
                      actualizarMedicamento(
                        indice,
                        'frecuencia',
                        valor
                      )
                    }
                  />

                  <CampoTexto
                    etiqueta="Duración del tratamiento"
                    valor={medicamento.duracion_tratamiento}
                    onChangeText={(valor) =>
                      actualizarMedicamento(
                        indice,
                        'duracion_tratamiento',
                        valor
                      )
                    }
                  />
                </View>
              )
            )}

          </View>

          {/* DIETA */}

          <Seccion titulo="Dieta indicada">
            {tieneDieta ? (
              <>
                <Text style={styles.etiqueta}>
                  Tipo de dieta
                </Text>

                <Pressable
                  style={styles.selector}
                  onPress={abrirSelectorDieta}
                >
                  <Text style={styles.textoSelector}>
                    {tipoDietaSeleccionado}
                  </Text>

                  <Text style={styles.flechaSelector}>
                    ⌄
                  </Text>
                </Pressable>

                {Object.entries(detalleDieta).map(
                  ([campo, valor]) => (
                    <CampoTexto
                      key={campo}
                      etiqueta={campo
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, (letra) =>
                          letra.toUpperCase()
                        )}
                      valor={valor}
                      onChangeText={(nuevoValor) =>
                        actualizarCampoDieta(
                          campo,
                          nuevoValor
                        )
                      }
                      multiline
                    />
                  )
                )}

                <Pressable
                  style={styles.botonRetirarDieta}
                  onPress={quitarDieta}
                >
                  <Text style={styles.textoRetirarDieta}>
                    Retirar dieta de esta receta
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.textoSecundario}>
                  Esta receta no tiene una dieta asociada.
                </Text>

                <Pressable
                  style={styles.botonAgregar}
                  onPress={abrirSelectorDieta}
                >
                  <Text style={styles.textoBotonAgregar}>
                    + Agregar dieta
                  </Text>
                </Pressable>
              </>
            )}
          </Seccion>

          {/* MENSAJE DE ERROR */}

          {errorGuardar !== '' && (
            <View style={styles.contenedorError}>
              <Text style={styles.errorGuardar}>
                {errorGuardar}
              </Text>
            </View>
          )}

          {/* BOTONES FINALES */}

          <View style={styles.botonesFinales}>
            <Pressable
              style={({ pressed }) => [
                styles.botonSecundario,
                pressed && styles.botonPresionado,
                guardando && styles.botonDeshabilitado,
              ]}
              onPress={cancelarEdicion}
              disabled={guardando}
            >
              <Text style={styles.textoBotonSecundario}>
                Cancelar
              </Text>
            </Pressable>

            <View style={styles.botonGuardarContenedor}>
              <BotonPrincipal
                texto="Guardar cambios"
                onPress={solicitarGuardarCambios}
                deshabilitado={guardando}
                cargando={guardando}
              />
            </View>
          </View>

          {/* PIE */}

          <Text style={styles.pie}>
            PetCare · Seguimiento de atención veterinaria
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ============================================================
// ESTILOS
// ============================================================

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },

  contenido: {
    flex: 1,
  },

  contenidoInterno: {
    padding: 18,
    paddingBottom: 45,
  },

  cargando: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },

  textoCargando: {
    color: '#64736D',
    marginTop: 12,
  },

  rutaNavegacion: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 13,
  },

  rutaTexto: {
    color: '#75827C',
    fontSize: 12,
    fontWeight: '600',
  },

  rutaSeparador: {
    color: '#AAB5AF',
    fontSize: 12,
    marginHorizontal: 7,
  },

  rutaActual: {
    color: '#16845B',
    fontSize: 12,
    fontWeight: '800',
  },

  encabezadoTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },

  botonVolver: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E5F2EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  iconoVolver: {
    color: '#16845B',
    fontSize: 32,
    lineHeight: 35,
    marginTop: -3,
  },

  textosEncabezado: {
    flex: 1,
  },

  titulo: {
    color: '#173C32',
    fontSize: 22,
    fontWeight: '800',
  },

  subtitulo: {
    color: '#75827C',
    fontSize: 12,
    marginTop: 3,
  },

  seccion: {
    backgroundColor: '#FFFFFF',
    padding: 17,
    borderRadius: 14,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#E1EAE5',
  },

  tituloSeccion: {
    color: '#173C32',
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 13,
  },

  campo: {
    marginBottom: 13,
  },

  etiqueta: {
    color: '#75827C',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },

  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
    color: '#263B33',
    backgroundColor: '#FFFFFF',
    fontSize: 14,
  },

  inputMultiline: {
    minHeight: 85,
  },

  tarjetaMedicamento: {
    borderWidth: 1,
    borderColor: '#E1EAE5',
    borderRadius: 11,
    padding: 12,
    marginBottom: 13,
  },

  filaTituloTarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },

  subtituloTarjeta: {
    color: '#16845B',
    fontSize: 15,
    fontWeight: '800',
  },

  botonQuitar: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 7,
    backgroundColor: '#FCEBEC',
  },

  textoQuitar: {
    color: '#C43D3D',
    fontSize: 12,
    fontWeight: '700',
  },

  selector: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    borderRadius: 9,
    paddingHorizontal: 12,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  textoSelectorContenedor: {
    flex: 1,
  },

  textoSelector: {
    color: '#263B33',
    fontSize: 14,
    fontWeight: '600',
  },

  flechaSelector: {
    color: '#16845B',
    fontSize: 22,
    marginLeft: 10,
  },

  botonAgregar: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#16845B',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },

  textoBotonAgregar: {
    color: '#16845B',
    fontSize: 13,
    fontWeight: '800',
  },

  textoSecundario: {
    color: '#64736D',
    fontSize: 13,
    lineHeight: 20,
  },

  botonRetirarDieta: {
    alignSelf: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: '#FCEBEC',
    borderRadius: 8,
    marginTop: 8,
  },

  textoRetirarDieta: {
    color: '#C43D3D',
    fontSize: 12,
    fontWeight: '700',
  },

  // MENSAJE DE ERROR

  contenedorError: {
    backgroundColor: '#FCEBEC',
    borderWidth: 1,
    borderColor: '#F2CACA',
    borderRadius: 9,
    padding: 12,
    marginBottom: 12,
  },

  errorGuardar: {
    color: '#C43D3D',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },

  // BOTONES FINALES

  botonesFinales: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 5,
  },

  botonSecundario: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderRadius: 9,
    backgroundColor: '#E7EEEA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  textoBotonSecundario: {
    color: '#52635B',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  botonGuardarContenedor: {
    flex: 1,
    minWidth: 0,
  },

  botonPrincipal: {
    width: '100%',
    minHeight: 46,
    borderRadius: 9,
    backgroundColor: '#16845B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  textoBotonPrincipal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },

  botonPresionado: {
    opacity: 0.75,
  },

  botonDeshabilitado: {
    opacity: 0.6,
  },

  pie: {
    color: '#64736D',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 25,
  },

  // MODALES DE SELECCIÓN

  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(12, 28, 22, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  contenedorModal: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '75%',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 18,
  },

  tituloModal: {
    color: '#173C32',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12,
  },

  listaModal: {
    flexGrow: 0,
  },

  elementoSeleccion: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1EF',
  },

  nombreSeleccion: {
    color: '#263B33',
    fontSize: 14,
    fontWeight: '700',
  },

  detalleSeleccion: {
    color: '#75827C',
    fontSize: 12,
    marginTop: 4,
  },

  botonCancelarModal: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    backgroundColor: '#E7EEEA',
    borderRadius: 9,
  },

  textoCancelarModal: {
    color: '#52635B',
    fontSize: 13,
    fontWeight: '700',
  },

  // MODAL DE CONFIRMACIÓN Y ÉXITO

  fondoModalConfirmacion: {
    flex: 1,
    backgroundColor: 'rgba(12, 28, 22, 0.50)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  contenedorModalConfirmacion: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
  },

  iconoConfirmacion: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#E5F2EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  textoIconoConfirmacion: {
    color: '#16845B',
    fontSize: 30,
    fontWeight: '800',
  },

  iconoExito: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#E5F2EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  textoIconoExito: {
    color: '#16845B',
    fontSize: 31,
    fontWeight: '800',
  },

  tituloConfirmacion: {
    color: '#173C32',
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },

  mensajeConfirmacion: {
    color: '#52635B',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },

  textoAyudaConfirmacion: {
    color: '#75827C',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 8,
  },

  botonesConfirmacion: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },

  // Ambos botones tienen flex: 1 y las mismas dimensiones.
  botonRevisar: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    backgroundColor: '#E7EEEA',
    alignItems: 'center',
    justifyContent: 'center',
  },

  botonConfirmarGuardar: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 9,
    backgroundColor: '#16845B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoBotonRevisar: {
    color: '#52635B',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },

  textoBotonConfirmar: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },

  botonExito: {
    width: '100%',
    minHeight: 46,
    borderRadius: 9,
    backgroundColor: '#16845B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 22,
  },

  textoBotonExito: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
