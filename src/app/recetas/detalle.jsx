import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/recetas/detalle.jsx');

/**
 * ============================================================
 * PETCARE - DETALLE COMPLETO DE RECETA
 *
 * RF53: Consultar, editar y eliminar recetas.
 * RF54: Consultar la dieta registrada.
 *
 * La receta pertenece directamente a una atención.
 *
 * Arquitectura:
 * Vista -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useLocalSearchParams, useRouter } from 'expo-router';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';

import {
  obtenerRecetaServicio,
  eliminarRecetaServicio,
} from '../../services/recetas/recetasServicio';

import { obtenerDietaServicio } from '../../services/dieta/dietaServicio';
import BotonVolver from '../../components/layout/BotonVolver';

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function obtenerParametro(valor) {
  if (Array.isArray(valor)) {
    return valor[0] ?? '';
  }

  return valor ?? '';
}

function tieneContenido(valor) {
  return (
    valor !== null &&
    valor !== undefined &&
    String(valor).trim() !== ''
  );
}

// ============================================================
// COMPONENTES AUXILIARES
// ============================================================

function Campo({ etiqueta, valor }) {
  if (!tieneContenido(valor)) {
    return null;
  }

  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <Text style={styles.valor}>{String(valor)}</Text>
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

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

export default function DetalleReceta() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const recetaId = String(obtenerParametro(params.receta_id)).trim();
  const atencionId = String(obtenerParametro(params.atencion_id)).trim();

  const [receta, setReceta] = useState(null);
  const [dieta, setDieta] = useState(null);

  const [cargando, setCargando] = useState(true);
  const [eliminando, setEliminando] = useState(false);

  const [menuAbierto, setMenuAbierto] = useState(false);
  const [modalAccionesVisible, setModalAccionesVisible] = useState(false);
  const [modalConfirmacionVisible, setModalConfirmacionVisible] = useState(false);

  // ==========================================================
  // CARGAR INFORMACIÓN
  // ==========================================================

  const cargarDetalle = useCallback(async () => {
    if (!recetaId || !/^\d+$/.test(recetaId) || Number(recetaId) <= 0) {
      log.error('[PetCare] Identificador de receta inválido:', recetaId);

      setReceta(null);
      setDieta(null);
      setCargando(false);
      return;
    }

    try {
      setCargando(true);

      const [recetaObtenida, dietaObtenida] = await Promise.all([
        obtenerRecetaServicio(recetaId),
        obtenerDietaServicio(recetaId),
      ]);

      setReceta(recetaObtenida ?? null);
      setDieta(dietaObtenida ?? null);

    } catch (error) {
      log.error('[PetCare] Error cargando detalle de receta:', error);

      Alert.alert(
        'Error',
        error?.message || 'No fue posible cargar la información de la receta.'
      );

      setReceta(null);
      setDieta(null);

    } finally {
      setCargando(false);
    }
  }, [recetaId]);

useEffect(() => {
  cargarDetalle();
}, [cargarDetalle]);

// Si la receta ya no existe, regresar al detalle de atención.
useEffect(() => {
  if (cargando || receta) return;

  const id = String(
    atencionId || receta?.atencion_id || ''
  ).trim();

  if (/^\d+$/.test(id) && Number(id) > 0) {
    router.replace({
      pathname: '/atenciones/detalleAtencion',
      params: { atencion_id: id },
    });
  }
}, [cargando, receta, atencionId, router]);

  // ==========================================================
  // MENÚ LATERAL
  // ==========================================================

  function abrirMenu() {
    setMenuAbierto(true);
    setModalAccionesVisible(false);
    setModalConfirmacionVisible(false);
  }

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  // ==========================================================
  // MODAL DE ACCIONES
  // ==========================================================

  function abrirModalAcciones() {
    if (!receta || eliminando) return;
    setModalAccionesVisible(true);
  }

  function cerrarModalAcciones() {
    setModalAccionesVisible(false);
  }

  // ==========================================================
  // EDITAR RECETA
  // ==========================================================

  function editarReceta() {
    if (!receta || eliminando) return;

    setModalAccionesVisible(false);

    router.push({
      pathname: '/recetas/editar',
      params: {
        receta_id: recetaId,
        atencion_id: atencionId || String(receta.atencion_id ?? ''),
      },
    });
  }

  // ==========================================================
  // SOLICITAR ELIMINACIÓN
  // ==========================================================

  function confirmarEliminacion() {
    if (eliminando || !receta) return;

    setModalAccionesVisible(false);
    setModalConfirmacionVisible(true);
  }

  function cancelarEliminacion() {
    if (eliminando) return;
    setModalConfirmacionVisible(false);
  }

  // ==========================================================
  // EJECUTAR ELIMINACIÓN
  // ==========================================================

  // ==========================================================
  // EJECUTAR ELIMINACIÓN
  // ==========================================================

  async function ejecutarEliminacion() {
    if (eliminando) return;

    const id = Number(recetaId);

    if (!Number.isSafeInteger(id) || id <= 0) {
      Alert.alert(
        'Error',
        'El identificador de la receta no es válido.'
      );
      return;
    }

    // Guardar la atención antes de limpiar los datos.
    const idAtencion =
      atencionId || String(receta?.atencion_id ?? '');

    setModalConfirmacionVisible(false);
    setEliminando(true);

    log.debug(
      '[PetCare] Solicitando eliminación lógica:',
      id
    );

    try {
      const resultado = await eliminarRecetaServicio(id);

      log.debug(
        '[PetCare] Respuesta de eliminación:',
        resultado
      );

      if (
        resultado?.correcto !== true ||
        resultado?.eliminado !== true
      ) {
        throw new Error(
          resultado?.mensaje ||
          'No se confirmó la eliminación de la receta.'
        );
      }

      setReceta(null);
      setDieta(null);

      Alert.alert(
        'Receta eliminada',
        'La receta dejó de estar disponible en el módulo de recetas. Su registro se conserva para el historial de cambios.',
        [
          {
            text: 'Aceptar',
            onPress: () => {
              volverAAtencion(idAtencion);
            },
          },
        ],
        { cancelable: false }
      );

    } catch (error) {
      log.error(
        '[PetCare] Error ejecutando eliminación:',
        error
      );

      Alert.alert(
        'No se pudo eliminar',
        error?.message ||
          'Ocurrió un error al eliminar la receta.'
      );

    } finally {
      setEliminando(false);
    }
  }

  // ==========================================================
  // VOLVER A LA ATENCIÓN
  // ==========================================================

  function volverAAtencion() {
  setMenuAbierto(false);
  setModalAccionesVisible(false);
  setModalConfirmacionVisible(false);

  const id = String(
    atencionId || receta?.atencion_id || ''
  ).trim();

  if (!/^\d+$/.test(id) || Number(id) <= 0) {
    Alert.alert(
      'No se pudo regresar',
      'No se encontró un identificador válido de la atención.'
    );
    return;
  }

  router.replace({
    pathname: '/atenciones/detalleAtencion',
    params: {
      atencion_id: id,
    },
  });
}
  // ==========================================================
  // DATOS
  // ==========================================================

  const medicamentos = Array.isArray(receta?.detalle_receta)
    ? receta.detalle_receta
    : [];

  const detalleDieta =
    dieta?.detalle_dieta &&
    typeof dieta.detalle_dieta === 'object' &&
    !Array.isArray(dieta.detalle_dieta)
      ? dieta.detalle_dieta
      : {};

  // ==========================================================
  // VISTA
  // ==========================================================

  return (
    <View style={styles.contenedor}>
      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
          { etiqueta: 'Detalle de atención', ruta: '/atenciones/detalleAtencion', params: { atencion_id: atencionId } },
          { etiqueta: 'Receta médica' },
        ]}
        onAbrirMenu={abrirMenu}
      />

      <MenuLateralDerecho
        visible={menuAbierto}
        onCerrar={cerrarMenu}
      />

      {/* MODAL DE ACCIONES */}

      <Modal
        visible={modalAccionesVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={cerrarModalAcciones}
      >
        <Pressable
          style={styles.fondoModal}
          onPress={cerrarModalAcciones}
        >
          <Pressable
            style={styles.contenedorModal}
            onPress={() => {}}
          >
            <View style={styles.encabezadoModal}>
              <Text style={styles.tituloModal}>
                Opciones de receta
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar opciones"
                onPress={cerrarModalAcciones}
                style={styles.botonCerrarModal}
              >
                <Text style={styles.iconoCerrarModal}>×</Text>
              </Pressable>
            </View>

            <Text style={styles.descripcionModal}>
              Selecciona la acción que deseas realizar.
            </Text>

            <Pressable
              style={styles.opcionModal}
              onPress={editarReceta}
            >
              <View style={styles.iconoEditarModal}>
                <Text style={styles.simboloEditar}>✎</Text>
              </View>

              <View style={styles.textosOpcionModal}>
                <Text style={styles.tituloOpcionModal}>
                  Editar información
                </Text>
                <Text style={styles.descripcionOpcionModal}>
                  Modificar diagnóstico, medicamentos y dieta.
                </Text>
              </View>

              <Text style={styles.flechaModal}>›</Text>
            </Pressable>

            <View style={styles.separadorModal} />

            <Pressable
              style={styles.opcionModal}
              onPress={confirmarEliminacion}
              disabled={eliminando}
            >
              <View style={styles.iconoEliminarModal}>
                <Text style={styles.simboloEliminar}>⌫</Text>
              </View>

              <View style={styles.textosOpcionModal}>
                <Text style={styles.tituloEliminarModal}>
                  Eliminar
                </Text>
                <Text style={styles.descripcionOpcionModal}>
                  Conservar el registro en Administración.
                </Text>
              </View>

              <Text style={styles.flechaModal}>›</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL DE CONFIRMACIÓN */}

      <Modal
        visible={modalConfirmacionVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={cancelarEliminacion}
      >
        <View style={styles.fondoModal}>
          <View style={styles.contenedorModal}>
            <Text style={styles.tituloModal}>
              ¿Eliminar receta?
            </Text>

            <Text style={styles.descripcionConfirmacion}>
              La receta dejará de aparecer en las consultas habituales.
              ¿Deseas continuar?
            </Text>

            <View style={styles.botonesConfirmacion}>
              <Pressable
                style={styles.botonCancelar}
                onPress={cancelarEliminacion}
                disabled={eliminando}
              >
                <Text style={styles.textoBotonCancelar}>
                  Cancelar
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.botonConfirmarEliminar,
                  eliminando && styles.botonDeshabilitado,
                ]}
                onPress={ejecutarEliminacion}
                disabled={eliminando}
              >
                {eliminando ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.textoBotonEliminar}>
                    Eliminar
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        style={styles.contenido}
        contentContainerStyle={styles.contenidoInterno}
        showsVerticalScrollIndicator={false}
      >
        {/* RUTA DE NAVEGACIÓN */}


        {/* TÍTULO Y ACCIONES */}

        <View style={styles.encabezadoTitulo}>
          <BotonVolver onPress={volverAAtencion} />

          <Text style={styles.titulo}>
            Detalle de receta médica
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Más opciones de receta"
            style={styles.botonAcciones}
            onPress={abrirModalAcciones}
            disabled={cargando || !receta || eliminando}
          >
            <Text style={styles.iconoAcciones}>⋮</Text>
          </Pressable>
        </View>

        <Text style={styles.subtitulo}>
          Información y tratamiento registrado para esta atención.
        </Text>

        {/* CARGANDO */}

        {cargando || eliminando ? (
          <View style={styles.cargando}>
            <ActivityIndicator size="large" color="#16845B" />
            <Text style={styles.textoCargando}>
              {eliminando
                ? 'Eliminando receta...'
                : 'Recuperando información...'}
            </Text>
          </View>
        ) : !receta ? (
          <View style={styles.vacio}>
            <Text style={styles.valor}>
              No se pudo recuperar la receta. Puede que haya sido eliminada.
            </Text>
          </View>
        ) : (
          <>
            {/* DATOS GENERALES */}

            <Seccion titulo="Datos generales de la receta">
              <Campo
                etiqueta="Código de receta"
                valor={receta.receta_id}
              />

              <Campo
                etiqueta="Atención asociada"
                valor={receta.atencion_id}
              />

              <Campo
                etiqueta="Fecha de registro"
                valor={
                  receta.fecha_registro
                    ? new Date(receta.fecha_registro).toLocaleString('es-PE')
                    : null
                }
              />

              <Campo
                etiqueta="Diagnóstico"
                valor={receta.diagnostico}
              />

              <Campo
                etiqueta="Recomendaciones"
                valor={receta.recomendaciones}
              />
            </Seccion>

            {/* MEDICAMENTOS */}

            <Seccion titulo="Medicamentos prescritos">
              {medicamentos.length === 0 ? (
                <Text style={styles.textoSecundario}>
                  No se registraron medicamentos en esta receta.
                </Text>
              ) : (
                medicamentos.map((medicamento, indice) => (
                  <View
                    key={String(
                      medicamento.detalle_receta_id ?? indice
                    )}
                    style={styles.tarjetaInterna}
                  >
                    <Text style={styles.subtituloTarjeta}>
                      Medicamento {indice + 1}
                    </Text>

                    <Campo
                      etiqueta="Nombre"
                      valor={medicamento.medicamentos?.nombre_medicamento}
                    />

                    <Campo
                      etiqueta="Concentración"
                      valor={medicamento.medicamentos?.concentracion}
                    />

                    <Campo
                      etiqueta="Categoría"
                      valor={medicamento.medicamentos?.categoria}
                    />

                    <Campo
                      etiqueta="Dosis"
                      valor={medicamento.dosis}
                    />

                    <Campo
                      etiqueta="Condición de ingesta"
                      valor={medicamento.condicion_ingesta}
                    />

                    <Campo
                      etiqueta="Frecuencia"
                      valor={medicamento.frecuencia}
                    />

                    <Campo
                      etiqueta="Duración del tratamiento"
                      valor={medicamento.duracion_tratamiento}
                    />
                  </View>
                ))
              )}
            </Seccion>

            {/* DIETA */}

            <Seccion titulo="Dieta indicada">
              {!dieta ? (
                <Text style={styles.textoSecundario}>
                  No se registró una dieta para esta receta.
                </Text>
              ) : (
                <>
                  <Campo
                    etiqueta="Código de dieta"
                    valor={dieta.dieta_id}
                  />

                  <Campo
                    etiqueta="Tipo de dieta"
                    valor={dieta.tipo_dieta}
                  />

                  {Object.entries(detalleDieta).map(([campo, valor]) => (
                    <Campo
                      key={campo}
                      etiqueta={campo
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, letra => letra.toUpperCase())}
                      valor={
                        typeof valor === 'object' && valor !== null
                          ? JSON.stringify(valor)
                          : valor
                      }
                    />
                  ))}
                </>
              )}
            </Seccion>
          </>
        )}

        <Text style={styles.pie}>
          PetCare · Seguimiento de atención veterinaria
        </Text>
      </ScrollView>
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
    marginBottom: 5,
  },

  botonVolver: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E5F2EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },

  iconoVolver: {
    color: '#16845B',
    fontSize: 32,
    fontWeight: '600',
    lineHeight: 35,
    marginTop: -3,
  },

  titulo: {
    flex: 1,
    color: '#173C32',
    fontSize: 23,
    fontWeight: '800',
  },

  botonAcciones: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 7,
  },

  iconoAcciones: {
    color: '#173C32',
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 30,
  },

  subtitulo: {
    color: '#64736D',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 5,
    marginBottom: 18,
    marginLeft: 45,
  },

  // MODALES

  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(12, 28, 22, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },

  contenedorModal: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    elevation: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },

  encabezadoModal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  tituloModal: {
    color: '#173C32',
    fontSize: 19,
    fontWeight: '800',
  },

  botonCerrarModal: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0F4F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconoCerrarModal: {
    color: '#52635B',
    fontSize: 25,
    lineHeight: 27,
  },

  descripcionModal: {
    color: '#718078',
    fontSize: 13,
    marginTop: 7,
    marginBottom: 15,
  },

  descripcionConfirmacion: {
    color: '#64736D',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
    marginBottom: 22,
  },

  botonesConfirmacion: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },

  botonCancelar: {
    flex: 1,
    minHeight: 43,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE8E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },

  textoBotonCancelar: {
    color: '#52635B',
    fontSize: 13,
    fontWeight: '700',
  },

  botonConfirmarEliminar: {
    flex: 1,
    minHeight: 43,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C43D3D',
  },

  textoBotonEliminar: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  botonDeshabilitado: {
    opacity: 0.65,
  },

  opcionModal: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 66,
    paddingVertical: 9,
  },

  iconoEditarModal: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: '#E6F3EC',
    alignItems: 'center',
    justifyContent: 'center',
  },

  simboloEditar: {
    color: '#16845B',
    fontSize: 22,
  },

  iconoEliminarModal: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: '#FCEBEC',
    alignItems: 'center',
    justifyContent: 'center',
  },

  simboloEliminar: {
    color: '#C43D3D',
    fontSize: 22,
  },

  textosOpcionModal: {
    flex: 1,
    marginLeft: 12,
  },

  tituloOpcionModal: {
    color: '#263B33',
    fontSize: 14,
    fontWeight: '800',
  },

  tituloEliminarModal: {
    color: '#C43D3D',
    fontSize: 14,
    fontWeight: '800',
  },

  descripcionOpcionModal: {
    color: '#75827C',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },

  flechaModal: {
    color: '#91A098',
    fontSize: 25,
    marginLeft: 7,
  },

  separadorModal: {
    height: 1,
    backgroundColor: '#EDF1EF',
    marginVertical: 5,
  },

  // CONTENIDO

  cargando: {
    padding: 35,
    alignItems: 'center',
  },

  textoCargando: {
    color: '#64736D',
    marginTop: 12,
  },

  vacio: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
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
    marginBottom: 12,
  },

  campo: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1EF',
  },

  etiqueta: {
    color: '#75827C',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },

  valor: {
    color: '#263B33',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 4,
  },

  textoSecundario: {
    color: '#64736D',
    fontSize: 14,
    lineHeight: 21,
  },

  tarjetaInterna: {
    borderWidth: 1,
    borderColor: '#E1EAE5',
    borderRadius: 11,
    padding: 12,
    marginBottom: 12,
  },

  subtituloTarjeta: {
    color: '#16845B',
    fontWeight: '800',
    fontSize: 15,
    marginBottom: 5,
  },

  pie: {
    color: '#64736D',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 25,
  },
});
