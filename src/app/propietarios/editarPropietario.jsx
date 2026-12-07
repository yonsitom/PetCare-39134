import { createLogger } from '../../utils/logger';
const log = createLogger('src/app/propietarios/editarPropietario.jsx');
/**
 * ============================================================
 * PETCARE - EDITAR PROPIETARIO
 * RF15: Modificar información del propietario.
 * ============================================================
 *
 * Arquitectura:
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 *
 * Contacto de referencia: si el propietario tiene uno, el checkbox
 * aparece marcado y con sus datos; si no, desmarcado. Se puede
 * agregar, modificar o quitar (desmarcar y guardar lo elimina), con
 * las mismas validaciones del registro.
 *
 * Funcionalidades:
 * - Consultar propietario por ID.
 * - Validar datos personales y de contacto.
 * - Confirmar la actualización mediante modal.
 * - Actualizar mediante el DAO.
 * - Mostrar mensajes de éxito y error.
 * - Compatible con Expo Web y dispositivos móviles.
 * ============================================================
 */

import React, {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';

import {
  obtenerPropietario,
  obtenerContactoPropietario,
  actualizarPropietarioConContacto,
  validarContactoReferencia,
  PARENTESCOS,
  CONTACTO_VACIO,
} from '../../controllers/propietarios/propietarioControlador';
import SeccionContactoReferencia from '../../components/propietarios/SeccionContactoReferencia';

import { supabase } from '../../services/supabase';
import { esCelularValido, esCorreoValido, esDniValido, filtrarCampo } from '../../utils/validacionesComunes';
import BotonVolver from '../../components/layout/BotonVolver';

// ============================================================
// COLORES
// ============================================================

const C = {
  primario: '#187C72',
  primarioOscuro: '#12665E',
  fondo: '#FFFFFF',
  fondoPantalla: '#F5F8F8',
  texto: '#243238',
  textoSecundario: '#6B7C80',
  borde: '#D9E2E3',
  error: '#C62828',
  obligatorio: '#D64545',
  blanco: '#FFFFFF',
  verdeClaro: '#E8F5F1',
  rojoClaro: '#FDECEC',
};

// ============================================================
// COMPONENTE PRINCIPAL
// ============================================================

export default function EditarPropietario() {
  const parametros = useLocalSearchParams();

  const propietarioId = Array.isArray(parametros.propietarioId)
    ? parametros.propietarioId[0]
    : parametros.propietarioId;

  // ----------------------------------------------------------
  // ESTADOS
  // ----------------------------------------------------------

  const [formulario, setFormulario] = useState({
    nombre: '',
    apellido: '',
    documento_identidad: '',
    telefono: '',
    correo: '',
    direccion: '',
    observaciones: '',
  });

  const [nombreUsuario, setNombreUsuario] = useState('');
  const [rolUsuario, setRolUsuario] = useState('');

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);

  const [errores, setErrores] = useState({});

  // Contacto de referencia.
  const [agregarContacto, setAgregarContacto] = useState(false);
  const [contacto, setContacto] = useState(CONTACTO_VACIO);
  const [contactoId, setContactoId] = useState(null);
  const [contactoOriginal, setContactoOriginal] = useState(null);
  const [erroresContacto, setErroresContacto] = useState({});
  const [contactosDisponibles, setContactosDisponibles] = useState(true);

  // Modales propios para que funcionen también en Expo Web.
  const [modalConfirmacion, setModalConfirmacion] = useState(false);

  const [modalResultado, setModalResultado] = useState(false);

  const [resultadoGuardado, setResultadoGuardado] = useState({
    tipo: '',
    titulo: '',
    mensaje: '',
  });

  // ----------------------------------------------------------
  // CARGAR PERFIL DEL USUARIO
  // ----------------------------------------------------------

  const cargarPerfilUsuario = useCallback(async () => {
    try {
      const { data: sesionData, error: sesionError } =
        await supabase.auth.getUser();

      if (sesionError) {
        throw sesionError;
      }

      const usuario = sesionData?.user;

      if (!usuario) {
        return;
      }

      const { data, error } = await supabase
        .from('perfiles')
        .select('nombre_completo, rol')
        .eq('perfil_id', usuario.id)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (data) {
        setNombreUsuario(data.nombre_completo ?? '');
        setRolUsuario(data.rol ?? '');
      }
    } catch (error) {
      log.error(
        'Error al cargar perfil del usuario:',
        error
      );
    }
  }, []);

  // ----------------------------------------------------------
  // CARGAR PROPIETARIO
  // ----------------------------------------------------------

  const cargarPropietario = useCallback(async () => {
    if (!propietarioId) {
      setCargando(false);

      setResultadoGuardado({
        tipo: 'error',
        titulo: 'Identificador requerido',
        mensaje: 'No se recibió el identificador del propietario.',
      });

      setModalResultado(true);
      return;
    }

    try {
      setCargando(true);

      const [respuesta, respuestaContacto] = await Promise.all([
        obtenerPropietario(propietarioId),
        obtenerContactoPropietario(propietarioId),
      ]);

      const propietario = respuesta?.exito ? respuesta.datos : null;

      if (!propietario) {
        throw new Error(
          respuesta?.mensaje ||
            'No se encontró la información del propietario.'
        );
      }

      // Contacto: marcado y lleno si existe; desmarcado si no.
      const actual = respuestaContacto?.exito
        ? respuestaContacto.datos?.contacto ?? null
        : null;

      setContactosDisponibles(
        respuestaContacto?.exito
          ? respuestaContacto.datos?.disponible !== false
          : true
      );
      setContactoOriginal(actual);
      setContactoId(actual?.id ?? null);
      setAgregarContacto(Boolean(actual));
      setContacto(
        actual
          ? {
              nombres_apellidos: actual.nombres_apellidos ?? '',
              parentesco: actual.parentesco ?? '',
              celular: actual.celular ?? '',
              correo: actual.correo ?? '',
            }
          : CONTACTO_VACIO
      );
      setErroresContacto({});

      setFormulario({
        nombre: propietario.nombre ?? '',
        apellido: propietario.apellido ?? '',
        documento_identidad:
          propietario.documento_identidad ?? '',
        telefono: String(propietario.telefono ?? '')
          .replace(/^\+51/, ''),
        correo: propietario.correo ?? '',
        direccion: propietario.direccion ?? '',
        observaciones: propietario.observaciones ?? '',
      });

    } catch (error) {
      log.error(
        'Error al cargar propietario:',
        error
      );

      setResultadoGuardado({
        tipo: 'error',
        titulo: 'Error al cargar',
        mensaje:
          error?.message ||
          'No fue posible cargar la información del propietario.',
      });

      setModalResultado(true);

    } finally {
      setCargando(false);
    }
  }, [propietarioId]);

  // ----------------------------------------------------------
  // EFECTO INICIAL
  // ----------------------------------------------------------

  useEffect(() => {
    cargarPerfilUsuario();
    cargarPropietario();
  }, [cargarPerfilUsuario, cargarPropietario]);

  // ----------------------------------------------------------
  // ACTUALIZAR CAMPO
  // ----------------------------------------------------------

  const actualizarCampo = (campo, valor) => {
    setFormulario((actual) => ({
      ...actual,
      [campo]: filtrarCampo(campo, valor),
    }));

    setErrores((actual) => ({
      ...actual,
      [campo]: '',
    }));
  };

  // ----------------------------------------------------------
  // CONTACTO DE REFERENCIA
  // ----------------------------------------------------------

  // Al desmarcar se limpian los campos (al guardar se elimina el
  // contacto). Al volver a marcar se recuperan los datos guardados.
  const cambiarAgregarContacto = (activo) => {
    setAgregarContacto(activo);
    setErroresContacto({});
    setContacto(
      activo && contactoOriginal
        ? {
            nombres_apellidos: contactoOriginal.nombres_apellidos ?? '',
            parentesco: contactoOriginal.parentesco ?? '',
            celular: contactoOriginal.celular ?? '',
            correo: contactoOriginal.correo ?? '',
          }
        : CONTACTO_VACIO
    );
  };

  const actualizarCampoContacto = (campo, valor) => {
    const filtrado =
      campo === 'celular' || campo === 'correo'
        ? filtrarCampo(campo, valor)
        : valor;

    setContacto((actual) => ({ ...actual, [campo]: filtrado }));
    setErroresContacto((actuales) => ({ ...actuales, [campo]: '' }));
  };

  // ----------------------------------------------------------
  // NORMALIZAR TELÉFONO
  // ----------------------------------------------------------

  const normalizarTelefono = (telefono) => {
    return String(telefono ?? '')
      .trim()
      .replace(/[\s()-]/g, '')
      .replace(/^\+51/, '');
  };

  // ----------------------------------------------------------
  // VALIDAR FORMULARIO
  // ----------------------------------------------------------

  const validarFormulario = () => {
    const nuevosErrores = {};

    const nombre = formulario.nombre.trim();
    const apellido = formulario.apellido.trim();
    const dni = formulario.documento_identidad.trim();

    const telefono = normalizarTelefono(
      formulario.telefono
    );

    const correo = formulario.correo.trim();

    if (!nombre) {
      nuevosErrores.nombre =
        'Ingrese el nombre del propietario.';
    }

    if (!apellido) {
      nuevosErrores.apellido =
        'Ingrese el apellido del propietario.';
    }

    if (!esDniValido(dni)) {
      nuevosErrores.documento_identidad =
        'El DNI debe contener exactamente 8 dígitos.';
    }

    if (!esCelularValido(telefono)) {
      nuevosErrores.telefono =
        'El teléfono debe tener 9 dígitos e iniciar con 9.';
    }

    // El correo es opcional.
    // Si se ingresa, debe tener un formato válido.
    if (
      correo &&
      !esCorreoValido(correo)
    ) {
      nuevosErrores.correo =
        'Ingrese un correo electrónico válido.';
    }

    setErrores(nuevosErrores);

    // El contacto solo se valida si el checkbox está marcado.
    const validacionContacto = agregarContacto
      ? validarContactoReferencia(contacto)
      : { valido: true, errores: {} };

    setErroresContacto(validacionContacto.errores);

    return (
      Object.keys(nuevosErrores).length === 0 &&
      validacionContacto.valido
    );
  };

  // ----------------------------------------------------------
  // PREPARAR DATOS ACTUALIZADOS
  // ----------------------------------------------------------

  const obtenerDatosActualizados = () => ({
    nombre: formulario.nombre.trim(),
    apellido: formulario.apellido.trim(),
    documento_identidad:
      formulario.documento_identidad.trim(),
    telefono: normalizarTelefono(formulario.telefono),
    correo: formulario.correo.trim(),
    direccion: formulario.direccion.trim(),
    observaciones: formulario.observaciones.trim(),
  });

  // ----------------------------------------------------------
  // MOSTRAR RESULTADO
  // ----------------------------------------------------------

  const mostrarResultado = (tipo, titulo, mensaje) => {
    setResultadoGuardado({
      tipo,
      titulo,
      mensaje,
    });

    setModalResultado(true);
  };

  // ----------------------------------------------------------
  // ACTUALIZAR PROPIETARIO
  // ----------------------------------------------------------

  const guardarCambios = async () => {
    if (guardando) {
      return;
    }

    if (!validarFormulario()) {
      setModalConfirmacion(false);

      mostrarResultado(
        'error',
        'Datos inválidos',
        'Verifique los campos señalados antes de guardar los cambios.'
      );

      return;
    }

    if (!propietarioId) {
      setModalConfirmacion(false);

      mostrarResultado(
        'error',
        'Identificador requerido',
        'No se puede actualizar el propietario porque falta su identificador.'
      );

      return;
    }

    try {
      setGuardando(true);
      setModalConfirmacion(false);

      const datosActualizados =
        obtenerDatosActualizados();

      const respuesta = await actualizarPropietarioConContacto(
        propietarioId,
        datosActualizados,
        {
          agregarContacto,
          contacto: agregarContacto ? contacto : null,
          contactoId,
        }
      );

      if (!respuesta?.exito) {
        if (respuesta?.codigo === 'CONTACTO_NO_GUARDADO') {
          // El propietario sí se guardó; solo falló el contacto.
          mostrarResultado(
            'error',
            'Contacto no guardado',
            respuesta.mensaje
          );
          return;
        }

        if (respuesta?.errores && respuesta?.codigo === 'CONTACTO_INVALIDO') {
          setErroresContacto(respuesta.errores);
        }

        const error = new Error(respuesta?.mensaje);
        error.code = respuesta?.codigo ?? respuesta?.error?.code;
        throw error;
      }

      // Lo guardado pasa a ser el contacto original.
      const guardado = respuesta.datos?.contacto ?? null;
      setContactoOriginal(guardado);
      setContactoId(guardado?.id ?? null);

      mostrarResultado(
        'exito',
        'Actualización exitosa',
        respuesta.mensaje
      );

    } catch (error) {
      log.error(
        'Error al actualizar propietario:',
        error
      );

      let mensaje =
        error?.message ||
        'No se pudieron guardar los cambios. Intente nuevamente.';

      if (error?.code === 'DUPLICADO_DNI') {
        mensaje =
          'El propietario ya se encuentra registrado con ese DNI.';
      } else if (error?.code === 'DUPLICADO_CORREO') {
        mensaje =
          'El correo electrónico ya se encuentra registrado por otro propietario.';
      } else if (error?.code === 'CONTACTO_INVALIDO') {
        mensaje =
          'Revise los datos del contacto de referencia.';
      } else if (error?.code === 'DATOS_INVALIDOS') {
        mensaje =
          'Los datos ingresados no cumplen las validaciones requeridas.';
      } else if (
        error?.code === '42501' ||
        error?.code === 'PGRST301'
      ) {
        mensaje =
          'No tienes permisos para modificar este propietario. Verifica tu sesión y los permisos de acceso.';
      } else if (error?.code === 'PROPIETARIO_NO_ENCONTRADO') {
        mensaje =
          'No se encontró el propietario que deseas actualizar. Comprueba que el registro siga existiendo.';
      }

      mostrarResultado(
        'error',
        'Error al actualizar',
        mensaje
      );

    } finally {
      setGuardando(false);
    }
  };

  // ----------------------------------------------------------
  // CONFIRMAR ACTUALIZACIÓN
  // ----------------------------------------------------------

  const confirmarActualizacion = () => {
    if (guardando) {
      return;
    }

    if (!validarFormulario()) {
      mostrarResultado(
        'error',
        'Datos inválidos',
        'Verifique los campos señalados antes de continuar.'
      );

      return;
    }

    if (!propietarioId) {
      mostrarResultado(
        'error',
        'Identificador requerido',
        'No se recibió el identificador del propietario.'
      );

      return;
    }

    setModalConfirmacion(true);
  };

  // ----------------------------------------------------------
  // VOLVER
  // ----------------------------------------------------------

  const volver = () => {
    if (guardando) {
      return;
    }

    router.back();
  };

  // ----------------------------------------------------------
  // ACEPTAR RESULTADO
  // ----------------------------------------------------------

  const aceptarResultado = () => {
    setModalResultado(false);

    if (resultadoGuardado.tipo === 'exito') {
      router.replace({
        pathname: '/propietarios/fichaPropietario',
        params: {
          propietarioId: String(propietarioId),
        },
      });
    }
  };

  // ----------------------------------------------------------
  // CAMPO REUTILIZABLE
  // ----------------------------------------------------------

  const renderCampo = ({
    etiqueta,
    campo,
    placeholder,
    multiline = false,
    teclado = 'default',
    maxLength,
  }) => (
    <View style={styles.grupoCampo} key={campo}>
      <Text style={styles.etiqueta}>
        {etiqueta}

        {[
          'nombre',
          'apellido',
          'documento_identidad',
          'telefono',
        ].includes(campo) && (
          <Text style={styles.obligatorio}> *</Text>
        )}
      </Text>

      <TextInput
        style={[
          styles.input,
          multiline && styles.inputMultilinea,
          errores[campo] ? styles.inputError : null,
        ]}
        value={formulario[campo]}
        onChangeText={(valor) =>
          actualizarCampo(campo, valor)
        }
        placeholder={placeholder}
        placeholderTextColor="#9AA8AA"
        keyboardType={teclado}
        multiline={multiline}
        numberOfLines={multiline ? 4 : 1}
        maxLength={maxLength}
        editable={!guardando}
        autoCapitalize={
          campo === 'correo' ? 'none' : 'sentences'
        }
        textAlignVertical={
          multiline ? 'top' : 'center'
        }
      />

      {!!errores[campo] && (
        <Text style={styles.textoError}>
          {errores[campo]}
        </Text>
      )}
    </View>
  );

  // ----------------------------------------------------------
  // PANTALLA DE CARGA
  // ----------------------------------------------------------

  if (cargando) {
    return (
      <SafeAreaView style={styles.contenedorPrincipal}>
        <StatusBar
          backgroundColor={C.primarioOscuro}
          barStyle="light-content"
        />

        <EncabezadoPetCare
          migas={[
            { etiqueta: 'Inicio', ruta: '/inicio' },
            { etiqueta: 'Propietarios', ruta: '/propietarios' },
            { etiqueta: 'Editar propietario' },
          ]}
          onAbrirMenu={() => setMenuAbierto(true)}
          onAbrirNotificaciones={() =>
            Alert.alert(
              'Notificaciones',
              'No hay notificaciones nuevas.'
            )
          }
        />

        <View style={styles.pantallaCarga}>
          <ActivityIndicator
            size="large"
            color={C.primario}
          />

          <Text style={styles.textoCargando}>
            Cargando información del propietario...
          </Text>
        </View>

        <MenuLateralDerecho
          visible={menuAbierto}
          onCerrar={() => setMenuAbierto(false)}
          nombreUsuario={nombreUsuario}
          rolUsuario={rolUsuario}
        />

        <Modal
          visible={modalResultado}
          transparent
          animationType="fade"
          onRequestClose={aceptarResultado}
        >
          <View style={styles.fondoModal}>
            <View style={styles.modal}>
              <Text style={styles.tituloModal}>
                {resultadoGuardado.titulo}
              </Text>

              <Text style={styles.mensajeModal}>
                {resultadoGuardado.mensaje}
              </Text>

              <TouchableOpacity
                style={styles.botonModalAceptar}
                onPress={aceptarResultado}
              >
                <Text style={styles.textoBotonModal}>
                  Aceptar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // ----------------------------------------------------------
  // VISTA PRINCIPAL
  // ----------------------------------------------------------

  return (
    <SafeAreaView style={styles.contenedorPrincipal}>
      <StatusBar
        backgroundColor={C.primarioOscuro}
        barStyle="light-content"
      />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Propietarios', ruta: '/propietarios' },
          { etiqueta: 'Editar propietario' },
        ]}
        onAbrirMenu={() => setMenuAbierto(true)}
        onAbrirNotificaciones={() =>
          Alert.alert(
            'Notificaciones',
            'No hay notificaciones nuevas.'
          )
        }
      />

      <KeyboardAvoidingView
        style={styles.teclado}
        behavior={
          Platform.OS === 'ios' ? 'padding' : undefined
        }
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.contenidoScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* MIGAS DE PAN */}


          {/* TÍTULO CON FLECHA DE REGRESO */}

          <View style={styles.filaTitulo}>
            <BotonVolver onPress={volver} disabled={guardando} />

            <View style={styles.bloqueTitulo}>
              <Text style={styles.titulo}>
                Editar propietario
              </Text>

              <Text style={styles.subtitulo}>
                Modifica la información personal y de contacto
                del propietario.
              </Text>
            </View>
          </View>

          {/* FORMULARIO */}

          <View style={styles.contenedorFormulario}>
            <Text style={styles.tituloSeccion}>
              Información personal
            </Text>

            <Text style={styles.descripcionSeccion}>
              Los campos marcados con * son obligatorios.
            </Text>

            {renderCampo({
              etiqueta: 'Nombre',
              campo: 'nombre',
              placeholder: 'Ingrese el nombre',
              maxLength: 100,
            })}

            {renderCampo({
              etiqueta: 'Apellido',
              campo: 'apellido',
              placeholder: 'Ingrese el apellido',
              maxLength: 100,
            })}

            {renderCampo({
              etiqueta: 'Documento de identidad (DNI)',
              campo: 'documento_identidad',
              placeholder: 'Ingrese los 8 dígitos del DNI',
              teclado: 'numeric',
              maxLength: 8,
            })}

            <View style={styles.separadorFormulario} />

            <Text style={styles.tituloSeccion}>
              Información de contacto
            </Text>

            {renderCampo({
              etiqueta: 'Teléfono',
              campo: 'telefono',
              placeholder: 'Ingrese el número de celular',
              teclado: 'phone-pad',
              maxLength: 9,
            })}

            {renderCampo({
              etiqueta: 'Correo electrónico',
              campo: 'correo',
              placeholder: 'ejemplo@correo.com',
              teclado: 'email-address',
              maxLength: 150,
            })}

            {renderCampo({
              etiqueta: 'Dirección',
              campo: 'direccion',
              placeholder: 'Ingrese la dirección',
              maxLength: 250,
            })}

            <View style={styles.separadorFormulario} />

            <Text style={styles.tituloSeccion}>
              Información adicional
            </Text>

            {renderCampo({
              etiqueta: 'Observaciones',
              campo: 'observaciones',
              placeholder:
                'Ingrese observaciones adicionales (opcional)',
              multiline: true,
              maxLength: 1000,
            })}

            <View style={styles.separadorFormulario} />

            {/* CONTACTO DE REFERENCIA */}
            <SeccionContactoReferencia
              activo={agregarContacto}
              onCambiarActivo={cambiarAgregarContacto}
              contacto={contacto}
              onCambiarCampo={actualizarCampoContacto}
              errores={erroresContacto}
              parentescos={PARENTESCOS}
              deshabilitado={guardando || !contactosDisponibles}
              textoCheckbox={
                contactoOriginal
                  ? 'Contacto de referencia (desmarca y guarda para quitarlo)'
                  : '¿Desea agregar un contacto de referencia?'
              }
            />

            {!contactosDisponibles ? (
              <Text style={styles.descripcionSeccion}>
                El contacto de referencia aún no está configurado en la base de datos.
              </Text>
            ) : contactoOriginal && !agregarContacto ? (
              <Text style={styles.avisoQuitar}>
                Al guardar se eliminará el contacto de referencia.
              </Text>
            ) : null}

            {/* BOTONES */}

            <View style={styles.contenedorBotones}>
              <TouchableOpacity
                style={styles.botonCancelar}
                onPress={volver}
                disabled={guardando}
              >
                <Text style={styles.textoBotonCancelar}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.botonGuardar,
                  guardando && styles.botonDeshabilitado,
                ]}
                onPress={confirmarActualizacion}
                disabled={guardando}
                activeOpacity={0.8}
              >
                {guardando ? (
                  <ActivityIndicator
                    color={C.blanco}
                    size="small"
                  />
                ) : (
                  <Text style={styles.textoBotonGuardar}>
                    Guardar cambios
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.espacioFinal} />
        </ScrollView>
      </KeyboardAvoidingView>

      <MenuLateralDerecho
        visible={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        nombreUsuario={nombreUsuario}
        rolUsuario={rolUsuario}
      />

      {/* =====================================================
          MODAL DE CONFIRMACIÓN
      ===================================================== */}

      <Modal
        visible={modalConfirmacion}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!guardando) {
            setModalConfirmacion(false);
          }
        }}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modal}>
            <View style={styles.iconoPregunta}>
              <Text style={styles.textoIconoPregunta}>
                ?
              </Text>
            </View>

            <Text style={styles.tituloModal}>
              Confirmar cambios
            </Text>

            <Text style={styles.mensajeModal}>
              ¿Estás seguro de que deseas guardar los cambios
              realizados en los datos del propietario?
            </Text>

            <View style={styles.filaBotonesModal}>
              <TouchableOpacity
                style={styles.botonModalCancelar}
                onPress={() => setModalConfirmacion(false)}
                disabled={guardando}
              >
                <Text style={styles.textoCancelarModal}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.botonModalAceptar}
                onPress={guardarCambios}
                disabled={guardando}
              >
                {guardando ? (
                  <ActivityIndicator color={C.blanco} />
                ) : (
                  <Text style={styles.textoBotonModal}>
                    Guardar
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          MODAL DE RESULTADO
      ===================================================== */}

      <Modal
        visible={modalResultado}
        transparent
        animationType="fade"
        onRequestClose={aceptarResultado}
      >
        <View style={styles.fondoModal}>
          <View style={styles.modal}>
            <View
              style={[
                styles.iconoResultado,
                resultadoGuardado.tipo === 'exito'
                  ? styles.iconoResultadoExito
                  : styles.iconoResultadoError,
              ]}
            >
              <Text
                style={[
                  styles.textoIconoResultado,
                  resultadoGuardado.tipo === 'exito'
                    ? styles.textoIconoExito
                    : styles.textoIconoError,
                ]}
              >
                {resultadoGuardado.tipo === 'exito' ? '✓' : '!'}
              </Text>
            </View>

            <Text style={styles.tituloModal}>
              {resultadoGuardado.titulo}
            </Text>

            <Text style={styles.mensajeModal}>
              {resultadoGuardado.mensaje}
            </Text>

            <TouchableOpacity
              style={styles.botonModalAceptar}
              onPress={aceptarResultado}
            >
              <Text style={styles.textoBotonModal}>
                Aceptar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ============================================================
// ESTILOS
// ============================================================

const styles = StyleSheet.create({
  contenedorPrincipal: {
    flex: 1,
    backgroundColor: C.fondoPantalla,
  },

  pantallaCarga: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  textoCargando: {
    marginTop: 14,
    color: C.textoSecundario,
    fontSize: 14,
  },

  teclado: {
    flex: 1,
  },

  scroll: {
    flex: 1,
  },

  contenidoScroll: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 30,
  },

  migas: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },

  textoMiga: {
    fontSize: 13,
    color: C.textoSecundario,
  },

  separadorMiga: {
    fontSize: 13,
    color: C.textoSecundario,
  },

  textoMigaActivo: {
    fontSize: 13,
    color: C.primario,
    fontWeight: '600',
  },

  filaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 22,
  },

  botonFlecha: {
    width: 42,
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoFlecha: {
    fontSize: 25,
    lineHeight: 29,
    fontWeight: '500',
    color: C.primario,
  },

  bloqueTitulo: {
    flex: 1,
    minWidth: 0,
  },

  titulo: {
    fontSize: 25,
    fontWeight: '700',
    color: C.texto,
    marginBottom: 7,
  },

  subtitulo: {
    fontSize: 14,
    color: C.textoSecundario,
    lineHeight: 21,
  },

  contenedorFormulario: {
    backgroundColor: C.blanco,
    borderRadius: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: C.borde,
    width: '100%',
    maxWidth: 950,
    alignSelf: 'center',
  },

  tituloSeccion: {
    fontSize: 17,
    color: C.texto,
    fontWeight: '700',
    marginBottom: 8,
  },

  avisoQuitar: {
    color: C.error,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },

  descripcionSeccion: {
    fontSize: 13,
    color: C.textoSecundario,
    marginBottom: 20,
  },

  grupoCampo: {
    marginBottom: 18,
  },

  etiqueta: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },

  obligatorio: {
    color: C.obligatorio,
  },

  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: C.texto,
    backgroundColor: C.blanco,
    fontSize: 14,
  },

  inputMultilinea: {
    minHeight: 105,
    paddingTop: 12,
  },

  inputError: {
    borderColor: C.error,
  },

  textoError: {
    color: C.error,
    fontSize: 12,
    marginTop: 6,
  },

  separadorFormulario: {
    height: 1,
    backgroundColor: C.borde,
    marginVertical: 15,
  },

  contenedorBotones: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: C.borde,
  },

  botonCancelar: {
    minWidth: 140,
    minHeight: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borde,
    paddingHorizontal: 18,
    backgroundColor: C.blanco,
  },

  textoBotonCancelar: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '600',
  },

  botonGuardar: {
    minWidth: 160,
    minHeight: 45,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 20,
    backgroundColor: C.primario,
  },

  botonDeshabilitado: {
    opacity: 0.65,
  },

  textoBotonGuardar: {
    color: C.blanco,
    fontSize: 14,
    fontWeight: '700',
  },

  espacioFinal: {
    height: 25,
  },

  // ----------------------------------------------------------
  // MODALES
  // ----------------------------------------------------------

  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modal: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: C.blanco,
    borderRadius: 14,
    padding: 25,
    alignItems: 'center',
    elevation: 8,
  },

  iconoPregunta: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.verdeClaro,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  textoIconoPregunta: {
    fontSize: 28,
    fontWeight: '700',
    color: C.primario,
  },

  iconoResultado: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  iconoResultadoExito: {
    backgroundColor: C.verdeClaro,
  },

  iconoResultadoError: {
    backgroundColor: C.rojoClaro,
  },

  textoIconoResultado: {
    fontSize: 29,
    fontWeight: '700',
  },

  textoIconoExito: {
    color: C.primario,
  },

  textoIconoError: {
    color: C.error,
  },

  tituloModal: {
    fontSize: 19,
    fontWeight: '700',
    color: C.texto,
    textAlign: 'center',
    marginBottom: 10,
  },

  mensajeModal: {
    fontSize: 14,
    lineHeight: 21,
    color: C.textoSecundario,
    textAlign: 'center',
    marginBottom: 20,
  },

  filaBotonesModal: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 5,
  },

  botonModalCancelar: {
    flex: 1,
    minHeight: 45,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borde,
    backgroundColor: C.blanco,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoCancelarModal: {
    color: C.texto,
    fontSize: 14,
    fontWeight: '600',
  },

  botonModalAceptar: {
    minWidth: 120,
    minHeight: 45,
    borderRadius: 8,
    paddingHorizontal: 20,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
  },

  textoBotonModal: {
    color: C.blanco,
    fontSize: 14,
    fontWeight: '700',
  },
});
