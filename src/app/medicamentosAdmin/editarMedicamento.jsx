import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/medicamentosAdmin/editarMedicamento.jsx');

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../services/supabase';
import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';
import {
  consultarMedicamentoPorId,
  editarMedicamento as actualizarMedicamento,
} from '../../services/administracion/medicamentosService';
import BotonVolver from '../../components/layout/BotonVolver';

const C = {
  primario: '#187C72',
  primarioOscuro: '#12665E',
  fondo: '#F5F8F8',
  blanco: '#FFFFFF',
  texto: '#243746',
  secundario: '#72818D',
  borde: '#DCE6E3',
  rojo: '#B42318',
  rojoFondo: '#FDECEC',
  verde: '#25834B',
};

const CATEGORIAS = ['Medicamento', 'Vacuna'];

export default function EditarMedicamento() {
  const { id } = useLocalSearchParams();

  const [nombreUsuario, setNombreUsuario] = useState('Usuario');
  const [rolUsuario, setRolUsuario] = useState('Asistente');
  const [menuAbierto, setMenuAbierto] = useState(false);

  const [medicamento, setMedicamento] = useState(null);
  const [nombre, setNombre] = useState('');
  const [concentracion, setConcentracion] = useState('');
  const [categoria, setCategoria] = useState('Medicamento');

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState('');
  const [errores, setErrores] = useState({});

  // Estado del modal de confirmación.
  const [modalExitoVisible, setModalExitoVisible] = useState(false);
  const [idMedicamentoActualizado, setIdMedicamentoActualizado] = useState(null);

  const esAdministrador =
    String(rolUsuario).trim().toLowerCase() === 'administrador';

  const cargarPerfil = useCallback(async () => {
    const {
      data: { user },
      error: errorUsuario,
    } = await supabase.auth.getUser();

    if (errorUsuario) throw errorUsuario;

    if (!user) {
      router.replace('/');
      return false;
    }

    const { data, error } = await supabase
      .from('perfiles')
      .select('nombre_completo, rol, estado_cuenta')
      .eq('perfil_id', user.id)
      .single();

    if (error) throw error;

    if (
      String(data.estado_cuenta || '').trim().toLowerCase() !== 'activo'
    ) {
      await supabase.auth.signOut();
      Alert.alert('Cuenta inactiva', 'Tu cuenta no se encuentra activa.');
      router.replace('/');
      return false;
    }

    setNombreUsuario(data.nombre_completo || 'Usuario');
    setRolUsuario(data.rol || 'Asistente');

    if (String(data.rol || '').trim().toLowerCase() !== 'administrador') {
      Alert.alert(
        'Acceso restringido',
        'Solo un administrador puede editar medicamentos.',
        [{ text: 'Aceptar', onPress: () => router.replace('/inicio') }]
      );
      return false;
    }

    return true;
  }, []);

  const cargarMedicamento = useCallback(async () => {
    try {
      setCargando(true);
      setErrorCarga('');

      if (!id || Array.isArray(id) || !/^\d+$/.test(String(id))) {
        throw new Error('El identificador del medicamento no es válido.');
      }

      const registro = await consultarMedicamentoPorId(Number(id));

      if (!registro) {
        throw new Error('No se encontró el medicamento solicitado.');
      }

      if (registro.activo !== true) {
        throw new Error(
          'Este medicamento está desactivado. Reactívalo antes de editarlo.'
        );
      }

      setMedicamento(registro);
      setNombre(registro.nombre_medicamento || '');
      setConcentracion(registro.concentracion || '');
      setCategoria(registro.categoria || 'Medicamento');
    } catch (e) {
      log.error('Error al cargar medicamento para editar:', e);
      setErrorCarga(
        e?.message || 'No se pudo cargar la información del medicamento.'
      );
    } finally {
      setCargando(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      let vigente = true;

      const inicializar = async () => {
        try {
          const autorizado = await cargarPerfil();

          if (vigente && autorizado) {
            await cargarMedicamento();
          } else if (vigente) {
            setCargando(false);
          }
        } catch (e) {
          log.error('Error al inicializar edición:', e);

          if (vigente) {
            setErrorCarga(
              e?.message || 'No se pudo inicializar la pantalla.'
            );
            setCargando(false);
          }
        }
      };

      inicializar();

      return () => {
        vigente = false;
      };
    }, [cargarPerfil, cargarMedicamento])
  );

  const validarFormulario = () => {
    const nuevosErrores = {};
    const nombreLimpio = nombre.trim();
    const concentracionLimpia = concentracion.trim();
    const categoriaLimpia = categoria.trim();

    if (!nombreLimpio) {
      nuevosErrores.nombre = 'Ingrese el nombre del medicamento.';
    } else if (nombreLimpio.length > 120) {
      nuevosErrores.nombre =
        'El nombre no puede superar los 120 caracteres.';
    }

    if (concentracionLimpia.length > 80) {
      nuevosErrores.concentracion =
        'La concentración no puede superar los 80 caracteres.';
    }

    if (!categoriaLimpia) {
      nuevosErrores.categoria = 'Seleccione una categoría.';
    }

    setErrores(nuevosErrores);

    return Object.keys(nuevosErrores).length === 0;
  };

  const guardarCambios = async () => {
    if (guardando || !medicamento) return;

    if (!esAdministrador) {
      Alert.alert(
        'Acceso restringido',
        'Solo un administrador puede editar medicamentos.'
      );
      return;
    }

    if (!validarFormulario()) return;

    try {
      setGuardando(true);

      // RF de administración de medicamentos:
      // la pantalla valida los datos y delega la actualización al servicio.
      // El servicio utiliza el DAO para guardar los cambios en Supabase.
      const actualizado = await actualizarMedicamento(
        medicamento.medicamento_id,
        {
          nombre_medicamento: nombre.trim(),
          concentracion: concentracion.trim(),
          categoria: categoria.trim(),
        }
      );

      const registroFinal = actualizado || {
        ...medicamento,
        nombre_medicamento: nombre.trim(),
        concentracion: concentracion.trim(),
        categoria: categoria.trim(),
      };

      setIdMedicamentoActualizado(registroFinal.medicamento_id);
      setModalExitoVisible(true);
    } catch (e) {
      log.error('Error al guardar medicamento:', e);

      Alert.alert(
        'No se pudo guardar',
        e?.message || 'Ocurrió un error al actualizar el medicamento.'
      );
    } finally {
      setGuardando(false);
    }
  };

  const cancelar = () => {
    router.replace({
      pathname: '/medicamentosAdmin/detalleMedicamento',
      params: { id: String(id) },
    });
  };

  const cerrarSesion = async () => {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setMenuAbierto(false);
      router.replace('/');
    } catch (e) {
      Alert.alert('Error', 'No se pudo cerrar la sesión.');
    }
  };

  if (!cargando && !esAdministrador && !errorCarga) {
    return (
      <SafeAreaView style={styles.contenedor}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.estadoCentro}>
          <Text style={styles.titulo}>Acceso restringido</Text>
          <Text style={styles.descripcion}>
            Solo un administrador puede editar medicamentos.
          </Text>
          <TouchableOpacity
            style={styles.botonPrimario}
            onPress={() => router.replace('/inicio')}
          >
            <Text style={styles.textoBotonPrimario}>Volver al inicio</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.contenedor}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Administración', ruta: '/administracion/administracion' },
          { etiqueta: 'Medicamentos', ruta: '/medicamentosAdmin/medicamentos' },
          { etiqueta: 'Editar' },
        ]}
        nombreUsuario={nombreUsuario}
        rolUsuario={rolUsuario}
        onAbrirMenu={() => setMenuAbierto(true)}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.encabezadoPagina}>
            <BotonVolver onPress={cancelar} />

            <View style={styles.bloqueTitulo}>
              <Text style={styles.titulo}>Editar medicamento</Text>
              <Text style={styles.descripcion}>
                Actualiza la información del medicamento registrado.
              </Text>
            </View>
          </View>

          {cargando ? (
            <View style={styles.estadoCentro}>
              <ActivityIndicator size="large" color={C.primario} />
              <Text style={styles.textoCarga}>
                Cargando datos del medicamento...
              </Text>
            </View>
          ) : errorCarga ? (
            <View style={styles.tarjeta}>
              <Text style={styles.tituloError}>
                No se pudo abrir el medicamento
              </Text>
              <Text style={styles.textoError}>{errorCarga}</Text>

              <TouchableOpacity
                style={styles.botonPrimario}
                onPress={cargarMedicamento}
              >
                <Text style={styles.textoBotonPrimario}>Reintentar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.botonSecundario}
                onPress={() =>
                  router.replace('/medicamentosAdmin/medicamentos')
                }
              >
                <Text style={styles.textoBotonSecundario}>
                  Volver al listado
                </Text>
              </TouchableOpacity>
            </View>
          ) : medicamento ? (
            <View style={styles.tarjeta}>
              <View style={styles.tituloTarjeta}>
                <View style={styles.icono}>
                  <Text style={styles.iconoTexto}>💊</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.nombreTarjeta}>
                    {medicamento.nombre_medicamento}
                  </Text>
                  <Text style={styles.codigo}>
                    Código: {medicamento.medicamento_id}
                  </Text>
                </View>
              </View>

              <View style={styles.aviso}>
                <Text style={styles.textoAviso}>
                  Solo se actualizarán los datos del medicamento. Su estado
                  activo no será modificado.
                </Text>
              </View>

              <Text style={styles.etiqueta}>
                Nombre del medicamento <Text style={styles.asterisco}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.campo,
                  errores.nombre ? styles.campoError : null,
                ]}
                value={nombre}
                onChangeText={(valor) => {
                  setNombre(valor);
                  if (errores.nombre) {
                    setErrores((anterior) => ({
                      ...anterior,
                      nombre: '',
                    }));
                  }
                }}
                placeholder="Ej. Amoxicilina"
                placeholderTextColor="#9AA7AF"
                maxLength={120}
                editable={!guardando}
                returnKeyType="next"
                accessibilityLabel="Nombre del medicamento"
              />
              {errores.nombre ? (
                <Text style={styles.mensajeError}>{errores.nombre}</Text>
              ) : (
                <Text style={styles.ayuda}>Máximo 120 caracteres.</Text>
              )}

              <Text style={styles.etiqueta}>Concentración</Text>
              <TextInput
                style={[
                  styles.campo,
                  errores.concentracion ? styles.campoError : null,
                ]}
                value={concentracion}
                onChangeText={(valor) => {
                  setConcentracion(valor);
                  if (errores.concentracion) {
                    setErrores((anterior) => ({
                      ...anterior,
                      concentracion: '',
                    }));
                  }
                }}
                placeholder="Ej. 250 mg o 1.5 mg/mL"
                placeholderTextColor="#9AA7AF"
                maxLength={80}
                editable={!guardando}
                returnKeyType="next"
                accessibilityLabel="Concentración del medicamento"
              />
              {errores.concentracion ? (
                <Text style={styles.mensajeError}>
                  {errores.concentracion}
                </Text>
              ) : (
                <Text style={styles.ayuda}>
                  Campo opcional. Máximo 80 caracteres.
                </Text>
              )}

              <Text style={styles.etiqueta}>
                Categoría <Text style={styles.asterisco}>*</Text>
              </Text>
              <View style={styles.categorias}>
                {CATEGORIAS.map((opcion) => {
                  const seleccionada = categoria === opcion;

                  return (
                    <TouchableOpacity
                      key={opcion}
                      style={[
                        styles.opcionCategoria,
                        seleccionada && styles.opcionSeleccionada,
                      ]}
                      onPress={() => {
                        setCategoria(opcion);
                        setErrores((anterior) => ({
                          ...anterior,
                          categoria: '',
                        }));
                      }}
                      disabled={guardando}
                    >
                      <Text
                        style={[
                          styles.textoCategoria,
                          seleccionada && styles.textoCategoriaSeleccionada,
                        ]}
                      >
                        {seleccionada ? '✓  ' : ''}
                        {opcion}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {errores.categoria ? (
                <Text style={styles.mensajeError}>{errores.categoria}</Text>
              ) : null}

              <View style={styles.separadorFicha} />

              <Text style={styles.etiqueta}>Estado actual</Text>
              <View style={styles.estadoActivo}>
                <View style={styles.puntoActivo} />
                <Text style={styles.textoEstadoActivo}>Activo</Text>
              </View>

              <View style={styles.acciones}>
                <TouchableOpacity
                  style={[
                    styles.botonGuardar,
                    guardando && styles.botonDeshabilitado,
                  ]}
                  onPress={guardarCambios}
                  disabled={guardando}
                >
                  {guardando ? (
                    <ActivityIndicator color={C.blanco} />
                  ) : (
                    <Text style={styles.textoBotonGuardar}>
                      Guardar cambios
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.botonSecundario}
                  onPress={cancelar}
                  disabled={guardando}
                >
                  <Text style={styles.textoBotonSecundario}>Cancelar</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <MenuLateralDerecho
        visible={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        nombreUsuario={nombreUsuario}
        rolUsuario={rolUsuario}
        onCerrarSesion={cerrarSesion}
      />

      {/* Modal personalizado de confirmación de edición. */}
      <Modal
        visible={modalExitoVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.modalFondo}>
          <View style={styles.modalTarjeta}>
            <View style={styles.modalIconoExito}>
              <Text style={styles.modalCheck}>✓</Text>
            </View>

            <Text style={styles.modalTitulo}>¡Cambios guardados!</Text>

            <Text style={styles.modalMensaje}>
              El medicamento se actualizó correctamente.
            </Text>

            <TouchableOpacity
              style={styles.modalBoton}
              activeOpacity={0.85}
              onPress={() => {
                setModalExitoVisible(false);
                router.replace({
                  pathname: '/medicamentosAdmin/detalleMedicamento',
                  params: {
                    id: String(idMedicamentoActualizado),
                  },
                });
              }}
            >
              <Text style={styles.modalTextoBoton}>Aceptar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: C.fondo,
  },
  flex: {
    flex: 1,
  },
  contenido: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 30,
  },
  migas: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  enlaceMiga: {
    color: C.primario,
    fontSize: 13,
    fontWeight: '600',
  },
  separador: {
    color: C.secundario,
    fontSize: 13,
  },
  migaActual: {
    color: C.secundario,
    fontSize: 13,
  },
  encabezadoPagina: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  botonVolver: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flechaVolver: {
    color: C.primario,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -3,
  },
  bloqueTitulo: {
    flex: 1,
  },
  titulo: {
    color: C.texto,
    fontSize: 23,
    fontWeight: '800',
  },
  descripcion: {
    color: C.secundario,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  tarjeta: {
    backgroundColor: C.blanco,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.borde,
    padding: 20,
    marginBottom: 20,
  },
  tituloTarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 18,
  },
  icono: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2F2EE',
  },
  iconoTexto: {
    fontSize: 27,
  },
  nombreTarjeta: {
    color: C.texto,
    fontSize: 17,
    fontWeight: '800',
  },
  codigo: {
    color: C.secundario,
    fontSize: 12,
    marginTop: 5,
  },
  aviso: {
    backgroundColor: '#EAF5F3',
    borderRadius: 9,
    padding: 12,
    marginBottom: 20,
  },
  textoAviso: {
    color: C.primarioOscuro,
    fontSize: 12,
    lineHeight: 18,
  },
  etiqueta: {
    color: C.texto,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 14,
  },
  asterisco: {
    color: C.rojo,
  },
  campo: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: C.texto,
    backgroundColor: C.blanco,
    fontSize: 14,
  },
  campoError: {
    borderColor: C.rojo,
    backgroundColor: '#FFFAFA',
  },
  ayuda: {
    color: C.secundario,
    fontSize: 11,
    marginTop: 5,
  },
  mensajeError: {
    color: C.rojo,
    fontSize: 12,
    marginTop: 5,
  },
  categorias: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  opcionCategoria: {
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    borderRadius: 9,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  opcionSeleccionada: {
    borderColor: C.primario,
    backgroundColor: '#EAF5F3',
  },
  textoCategoria: {
    color: C.secundario,
    fontSize: 13,
    fontWeight: '600',
  },
  textoCategoriaSeleccionada: {
    color: C.primarioOscuro,
    fontWeight: '800',
  },
  separadorFicha: {
    height: 1,
    backgroundColor: C.borde,
    marginTop: 22,
    marginBottom: 8,
  },
  estadoActivo: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderRadius: 20,
    backgroundColor: '#E8F6EC',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  puntoActivo: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.verde,
  },
  textoEstadoActivo: {
    color: C.verde,
    fontSize: 12,
    fontWeight: '800',
  },
  acciones: {
    gap: 10,
    marginTop: 24,
  },
  botonGuardar: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotonGuardar: {
    color: C.blanco,
    fontSize: 14,
    fontWeight: '800',
  },
  botonDeshabilitado: {
    opacity: 0.65,
  },
  botonSecundario: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 14,
  },
  textoBotonSecundario: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '700',
  },
  estadoCentro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  textoCarga: {
    color: C.secundario,
    fontSize: 13,
    marginTop: 12,
  },
  tituloError: {
    color: C.rojo,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  textoError: {
    color: C.secundario,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 10,
  },
  botonPrimario: {
    minHeight: 44,
    borderRadius: 9,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 18,
  },
  textoBotonPrimario: {
    color: C.blanco,
    fontSize: 13,
    fontWeight: '800',
  },

  // Estilos del modal de confirmación.
  modalFondo: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalTarjeta: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 25,
    paddingTop: 30,
    paddingBottom: 24,
    alignItems: 'center',
    elevation: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  modalIconoExito: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#E8F6EC',
    borderWidth: 1,
    borderColor: '#B8E5C5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  modalCheck: {
    color: '#25834B',
    fontSize: 39,
    fontWeight: '800',
    lineHeight: 45,
  },
  modalTitulo: {
    color: '#203432',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalMensaje: {
    color: '#64748B',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 24,
  },
  modalBoton: {
    width: '100%',
    minHeight: 47,
    borderRadius: 11,
    backgroundColor: '#12665E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTextoBoton: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
