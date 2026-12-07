
import React, { useCallback, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase } from '../../services/supabase';
import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import BotonVolver from '../../components/layout/BotonVolver';
import { registrarMedicamento as crearMedicamento } from '../../services/administracion/medicamentosService';

const CATEGORIAS = ['Medicamento', 'Vacuna'];

export default function RegistrarMedicamento() {
  const router = useRouter();

  const [nombre, setNombre] = useState('');
  const [concentracion, setConcentracion] = useState('');
  const [categoria, setCategoria] = useState('Medicamento');

  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [verificandoAcceso, setVerificandoAcceso] = useState(true);

  // Estado del modal de confirmación.
  const [modalExitoVisible, setModalExitoVisible] = useState(false);
  const [mensajeExito, setMensajeExito] = useState('');

  // RF: validar que solo un administrador activo acceda al registro.
  useFocusEffect(
    useCallback(() => {
      let vigente = true;

      async function verificarAcceso() {
        try {
          setVerificandoAcceso(true);

          const { data: sesionData, error: sesionError } =
            await supabase.auth.getSession();

          if (sesionError) throw sesionError;

          const usuario = sesionData?.session?.user;

          if (!usuario) {
            router.replace('/');
            return;
          }

          const { data: perfil, error: perfilError } = await supabase
            .from('perfiles')
            .select('rol, estado_cuenta')
            .eq('perfil_id', usuario.id)
            .maybeSingle();

          if (perfilError) throw perfilError;

          if (
            !perfil ||
            perfil.rol !== 'Administrador' ||
            perfil.estado_cuenta !== 'Activo'
          ) {
            Alert.alert(
              'Acceso denegado',
              'Solo un administrador activo puede registrar medicamentos.',
              [{ text: 'Aceptar', onPress: () => router.replace('/inicio') }]
            );
            return;
          }
        } catch (error) {
          Alert.alert(
            'Error de acceso',
            error?.message || 'No fue posible verificar los permisos.'
          );
          router.replace('/inicio');
        } finally {
          if (vigente) setVerificandoAcceso(false);
        }
      }

      verificarAcceso();

      return () => {
        vigente = false;
      };
    }, [router])
  );

  // RF: validar los campos antes de enviar el registro.
  function validarFormulario() {
    const nuevosErrores = {};
    const nombreLimpio = nombre.trim();
    const concentracionLimpia = concentracion.trim();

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

    if (!CATEGORIAS.includes(categoria)) {
      nuevosErrores.categoria = 'Seleccione una categoría válida.';
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  }

  // RF: registrar medicamento usando la capa de servicio y el DAO.
  async function guardarMedicamento() {
    if (guardando || verificandoAcceso) return;
    if (!validarFormulario()) return;

    try {
      setGuardando(true);

      const nuevoMedicamento = await crearMedicamento({
        nombre_medicamento: nombre.trim(),
        concentracion: concentracion.trim() || null,
        categoria,
      });

      setMensajeExito(
        `Se registró el medicamento "${nuevoMedicamento.nombre_medicamento}".`
      );
      setModalExitoVisible(true);
    } catch (error) {
      Alert.alert(
        'No se pudo registrar',
        error?.message ||
          'Ocurrió un error al guardar el medicamento. Inténtelo nuevamente.'
      );
    } finally {
      setGuardando(false);
    }
  }

  function limpiarFormulario() {
    setNombre('');
    setConcentracion('');
    setCategoria('Medicamento');
    setErrores({});
  }

  if (verificandoAcceso) {
    return (
      <View style={styles.cargando}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.textoCargando}>
          Verificando permisos de acceso...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.contenedor}>
      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Administración', ruta: '/administracion/administracion' },
          { etiqueta: 'Medicamentos', ruta: '/medicamentosAdmin/medicamentos' },
          { etiqueta: 'Agregar medicamento' },
        ]}
      />

      <View style={styles.contenido}>
        <ScrollView
          style={styles.areaFormulario}
          showsVerticalScrollIndicator
          contentContainerStyle={styles.contenidoScroll}
          keyboardShouldPersistTaps="handled"
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Título con la flecha de regreso al lado (como el resto). */}
            <View style={styles.filaTitulo}>
              <BotonVolver
                onPress={() => router.replace('/medicamentosAdmin/medicamentos')}
                disabled={guardando}
              />

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.titulo}>Agregar medicamento</Text>
                <Text style={styles.descripcion}>
                  Completa los datos para agregarlo al catálogo.
                </Text>
              </View>
            </View>

            <View style={styles.tarjeta}>
              <Text style={styles.etiqueta}>
                Nombre del medicamento <Text style={styles.obligatorio}>*</Text>
              </Text>

              <TextInput
                style={[
                  styles.input,
                  errores.nombre && styles.inputError,
                ]}
                value={nombre}
                onChangeText={(valor) => {
                  setNombre(valor);
                  if (errores.nombre) {
                    setErrores((actuales) => ({
                      ...actuales,
                      nombre: undefined,
                    }));
                  }
                }}
                placeholder="Ej. Amoxicilina"
                placeholderTextColor="#94a3b8"
                maxLength={120}
                editable={!guardando}
                accessibilityLabel="Nombre del medicamento"
              />

              {errores.nombre ? (
                <Text style={styles.textoError}>{errores.nombre}</Text>
              ) : null}

              <Text style={styles.ayuda}>
                Máximo 120 caracteres.
              </Text>

              <Text style={styles.etiqueta}>Concentración</Text>

              <TextInput
                style={[
                  styles.input,
                  errores.concentracion && styles.inputError,
                ]}
                value={concentracion}
                onChangeText={(valor) => {
                  setConcentracion(valor);
                  if (errores.concentracion) {
                    setErrores((actuales) => ({
                      ...actuales,
                      concentracion: undefined,
                    }));
                  }
                }}
                placeholder="Ej. 500 mg"
                placeholderTextColor="#94a3b8"
                maxLength={80}
                editable={!guardando}
                accessibilityLabel="Concentración del medicamento"
              />

              {errores.concentracion ? (
                <Text style={styles.textoError}>
                  {errores.concentracion}
                </Text>
              ) : null}

              <Text style={styles.ayuda}>
                Campo opcional. Máximo 80 caracteres.
              </Text>

              <Text style={styles.etiqueta}>
                Categoría <Text style={styles.obligatorio}>*</Text>
              </Text>

              <View style={styles.opcionesCategoria}>
                {CATEGORIAS.map((opcion) => {
                  const seleccionada = categoria === opcion;

                  return (
                    <TouchableOpacity
                      key={opcion}
                      style={[
                        styles.opcion,
                        seleccionada && styles.opcionSeleccionada,
                      ]}
                      onPress={() => {
                        setCategoria(opcion);
                        setErrores((actuales) => ({
                          ...actuales,
                          categoria: undefined,
                        }));
                      }}
                      disabled={guardando}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: seleccionada }}
                    >
                      <View
                        style={[
                          styles.radio,
                          seleccionada && styles.radioSeleccionado,
                        ]}
                      >
                        {seleccionada ? (
                          <View style={styles.radioInterior} />
                        ) : null}
                      </View>

                      <Text
                        style={[
                          styles.textoOpcion,
                          seleccionada && styles.textoOpcionSeleccionada,
                        ]}
                      >
                        {opcion}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {errores.categoria ? (
                <Text style={styles.textoError}>{errores.categoria}</Text>
              ) : null}

              <View style={styles.nota}>
                <Text style={styles.textoNota}>
                  El medicamento se registrará como activo y estará disponible
                  en el catálogo. La fecha de registro se asigna automáticamente.
                </Text>
              </View>

              {/* Solo dos acciones: Cancelar y Guardar. */}
              <View style={styles.botones}>
                <TouchableOpacity
                  style={styles.botonSecundario}
                  onPress={() => router.replace('/medicamentosAdmin/medicamentos')}
                  disabled={guardando}
                >
                  <Text style={styles.textoBotonSecundario}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.botonPrincipal,
                    guardando && styles.botonDeshabilitado,
                  ]}
                  onPress={guardarMedicamento}
                  disabled={guardando}
                >
                  {guardando ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.textoBotonPrincipal}>Guardar</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </ScrollView>
      </View>

      {/* Modal personalizado de confirmación de registro. */}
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

            <Text style={styles.modalTitulo}>¡Registro exitoso!</Text>

            <Text style={styles.modalMensaje}>{mensajeExito}</Text>

            <TouchableOpacity
              style={styles.modalBoton}
              activeOpacity={0.85}
              onPress={() => {
                setModalExitoVisible(false);
                router.replace('/medicamentosAdmin/medicamentos');
              }}
            >
              <Text style={styles.modalTextoBoton}>Aceptar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  contenedor: {
    flex: 1,
    backgroundColor: '#F4F7F7',
  },
  contenido: {
    flex: 1,
    minHeight: 0,
  },
  areaFormulario: {
    flex: 1,
    minHeight: 0,
  },
  contenidoScroll: {
    padding: 18,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  cargando: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    gap: 12,
  },
  textoCargando: {
    color: '#475569',
    fontSize: 15,
  },
  miga: {
    color: '#64748b',
    fontSize: 13,
    marginBottom: 12,
  },
  titulo: {
    fontSize: 23,
    fontWeight: '800',
    color: '#153A36',
  },
  descripcion: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  tarjeta: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  etiqueta: {
    color: '#203432',
    fontWeight: '700',
    fontSize: 13,
    marginTop: 14,
    marginBottom: 8,
  },
  obligatorio: {
    color: '#dc2626',
  },
  input: {
    width: '100%',
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#DCE6E4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#203432',
    backgroundColor: '#ffffff',
    fontSize: 15,
  },
  inputError: {
    borderColor: '#dc2626',
  },
  textoError: {
    color: '#b91c1c',
    fontSize: 13,
    marginTop: 6,
  },
  ayuda: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 5,
  },
  opcionesCategoria: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#DCE6E4',
    borderRadius: 9,
    minWidth: 150,
  },
  opcionSeleccionada: {
    borderColor: '#12665E',
    backgroundColor: '#E8F5F1',
  },
  radio: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  radioSeleccionado: {
    borderColor: '#12665E',
  },
  radioInterior: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#12665E',
  },
  textoOpcion: {
    color: '#475569',
    fontSize: 14,
  },
  textoOpcionSeleccionada: {
    color: '#0F5A53',
    fontWeight: '600',
  },
  nota: {
    backgroundColor: '#E8F5F1',
    borderRadius: 12,
    padding: 12,
    marginTop: 24,
  },
  textoNota: {
    color: '#12665E',
    fontSize: 13,
    lineHeight: 20,
  },
  botones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 22,
  },
  botonPrincipal: {
    backgroundColor: '#12665E',
    paddingHorizontal: 20,
    minHeight: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  botonDeshabilitado: {
    opacity: 0.6,
  },
  textoBotonPrincipal: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  botonSecundario: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#DCE6E4',
    paddingHorizontal: 20,
    minHeight: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoBotonSecundario: {
    color: '#203432',
    fontWeight: '600',
  },
  botonCancelar: {
    alignSelf: 'flex-end',
    paddingVertical: 14,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  textoCancelar: {
    color: '#475569',
    fontWeight: '600',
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
