import { createLogger } from '../../utils/logger';
const log = createLogger('src/components/propietarios/RegistrarPropietario.jsx');
/**
 * ============================================================
 * PETCARE - REGISTRAR PROPIETARIO
 * ============================================================
 *
 * Datos personales + (opcional) contacto de referencia.
 * Vista -> Controlador (propietarioControlador) -> Servicio -> DAO.
 * La vista no consulta Supabase.
 *
 * Contacto de referencia:
 * - Checkbox desmarcado al inicio. Al marcarlo aparecen sus campos.
 * - Al desmarcarlo los campos se ocultan, se limpian y no se guardan.
 * - Si el contacto no se puede guardar, el propietario tampoco se
 *   guarda (transacción) y se avisa con un mensaje claro.
 * ============================================================
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import FormularioPropietario from './formularioPropietario';
import SeccionContactoReferencia from './SeccionContactoReferencia';
import { useModalMensaje } from '../comunes/ModalMensaje';
import {
  CONTACTO_VACIO,
  PARENTESCOS,
  registrarPropietarioConContacto,
  validarContactoReferencia,
  validarDisponibilidad,
} from '../../controllers/propietarios/propietarioControlador';
import { esCelularValido, esCorreoValido, esDniValido, filtrarCampo } from '../../utils/validacionesComunes';

const C = {
  primario: '#187C72',
  texto: '#253746',
  secundario: '#64748B',
  borde: '#DCE4E8',
  fondo: '#F5F8FA',
  blanco: '#FFFFFF',
  error: '#C62828',
};

const DATOS_INICIALES = {
  nombre: '',
  apellido: '',
  documento_identidad: '',
  telefono: '',
  correo: '',
  direccion: '',
  observaciones: '',
};

const MENSAJE_DNI = 'El DNI ya está registrado. Ingrese otro DNI antes de continuar.';
const MENSAJE_CORREO = 'El correo electrónico ya se encuentra registrado.';

export default function RegistrarPropietario({
  onCancelar,
  onVolver,
  onRegistrado,
}) {
  const [datos, setDatos] = useState(DATOS_INICIALES);
  const [errores, setErrores] = useState({});
  const [campoConError, setCampoConError] = useState('');
  const [mensajeGeneral, setMensajeGeneral] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [modalConfirmacion, setModalConfirmacion] = useState(false);

  // Contacto de referencia (opcional).
  const [agregarContacto, setAgregarContacto] = useState(false);
  const [contacto, setContacto] = useState(CONTACTO_VACIO);
  const [erroresContacto, setErroresContacto] = useState({});

  const { mostrar: mostrarMensaje, modal: modalMensaje } = useModalMensaje();

  // Actualiza el dato y elimina el error del campo que se está corrigiendo.
  const actualizarCampo = (campo, valor) => {
    setDatos((actuales) => ({
      ...actuales,
      [campo]: filtrarCampo(campo, valor),
    }));

    setErrores((actuales) => ({
      ...actuales,
      [campo]: '',
    }));

    setCampoConError((actual) => (
      actual === campo ? '' : actual
    ));

    setMensajeGeneral('');
  };

  // Marcar / desmarcar el checkbox. Al desmarcar se limpia todo:
  // esos datos NO se guardan.
  const cambiarAgregarContacto = (activo) => {
    setAgregarContacto(activo);
    setContacto(CONTACTO_VACIO);
    setErroresContacto({});
    setMensajeGeneral('');
  };

  const actualizarCampoContacto = (campo, valor) => {
    const filtrado =
      campo === 'celular' || campo === 'correo'
        ? filtrarCampo(campo, valor)
        : valor;

    setContacto((actual) => ({ ...actual, [campo]: filtrado }));
    setErroresContacto((actuales) => ({ ...actuales, [campo]: '' }));
    setMensajeGeneral('');
  };

  // Valida los datos antes de solicitar confirmación.
  const validarFormulario = () => {
    const nuevosErrores = {};

    const nombre = datos.nombre.trim();
    const apellido = datos.apellido.trim();
    const dni = datos.documento_identidad.trim();
    const telefono = datos.telefono.trim().replace(/\s+/g, '');
    const correo = datos.correo.trim().toLowerCase();

    const obligatorios = {
      nombre,
      apellido,
      documento_identidad: dni,
      telefono,
      correo,
    };

    Object.entries(obligatorios).forEach(([campo, valor]) => {
      if (!valor) {
        nuevosErrores[campo] = 'Este campo es obligatorio.';
      }
    });

    if (dni && !esDniValido(dni)) {
      nuevosErrores.documento_identidad =
        'Verifique el formato del DNI ingresado.';
    }

    const telefonoNormalizado = telefono.replace(/^\+51/, '');

    if (telefono && !esCelularValido(telefonoNormalizado)) {
      nuevosErrores.telefono =
        'Verifique el formato de los datos ingresados.';
    }

    if (
      correo &&
      !esCorreoValido(correo)
    ) {
      nuevosErrores.correo =
        'Verifique el formato del correo electrónico ingresado.';
    }

    const orden = [
      'nombre',
      'apellido',
      'documento_identidad',
      'telefono',
      'correo',
    ];

    const primerError = orden.find((campo) => nuevosErrores[campo]) || '';

    // El contacto solo se valida si el checkbox está marcado.
    const validacionContacto = agregarContacto
      ? validarContactoReferencia(contacto)
      : { valido: true, errores: {} };

    setErrores(nuevosErrores);
    setCampoConError(primerError);
    setErroresContacto(validacionContacto.errores);

    if (Object.keys(nuevosErrores).length > 0 || !validacionContacto.valido) {
      setMensajeGeneral(
        Object.keys(nuevosErrores).length > 0
          ? 'Complete los campos obligatorios para continuar.'
          : 'Revise los datos del contacto de referencia.'
      );
      return false;
    }

    setMensajeGeneral('');
    return true;
  };

  const limpiarDatos = () => ({
    ...datos,
    nombre: datos.nombre.trim(),
    apellido: datos.apellido.trim(),
    documento_identidad: datos.documento_identidad.trim(),
    telefono: datos.telefono.trim().replace(/\s+/g, ''),
    correo: datos.correo.trim().toLowerCase(),
    direccion: datos.direccion.trim(),
    observaciones: datos.observaciones.trim(),
  });

  // Muestra el error de DNI o correo repetido debajo de su campo.
  const marcarDuplicado = (codigo) => {
    if (codigo === 'DUPLICADO_DNI') {
      setErrores((actuales) => ({ ...actuales, documento_identidad: MENSAJE_DNI }));
      setCampoConError('documento_identidad');
      setMensajeGeneral('');
      return true;
    }

    if (codigo === 'DUPLICADO_CORREO') {
      setErrores((actuales) => ({ ...actuales, correo: MENSAJE_CORREO }));
      setCampoConError('correo');
      setMensajeGeneral('');
      return true;
    }

    return false;
  };

  const revisarDatos = async () => {
    if (guardando || !validarFormulario()) return;

    setGuardando(true);
    setErrores({});
    setCampoConError('');
    setMensajeGeneral('');

    try {
      const respuesta = await validarDisponibilidad(limpiarDatos());

      if (respuesta.exito) {
        setModalConfirmacion(true);
      } else if (!marcarDuplicado(respuesta.error?.code)) {
        setMensajeGeneral(
          'No se pudieron verificar los datos. Intente nuevamente.'
        );
        log.error('Error al validar duplicados:', respuesta.error);
      }
    } finally {
      setGuardando(false);
    }
  };

  // Registra después de que el usuario confirme.
  const confirmarRegistro = async () => {
    if (guardando) return;

    setGuardando(true);
    setMensajeGeneral('');

    const datosLimpios = limpiarDatos();

    try {
      const respuesta = await registrarPropietarioConContacto(datosLimpios, {
        agregarContacto,
        contacto: agregarContacto ? contacto : null,
      });

      setModalConfirmacion(false);

      if (respuesta.exito) {
        setDatos(DATOS_INICIALES);
        setErrores({});
        setCampoConError('');
        cambiarAgregarContacto(false);

        // Regresa al listado; el padre mostrará el mensaje verde.
        if (onRegistrado) {
          onRegistrado(respuesta.datos?.propietario || datosLimpios);
        }
        return;
      }

      log.error('Error al registrar propietario:', respuesta.error);

      if (marcarDuplicado(respuesta.codigo)) return;

      if (respuesta.codigo === 'CONTACTO_INVALIDO' && respuesta.errores) {
        setErroresContacto(respuesta.errores);
      }

      const mensaje =
        respuesta.mensaje || 'No se pudo registrar al propietario. Intente nuevamente.';

      setMensajeGeneral(mensaje);

      // Si el problema fue el contacto, se avisa con un modal: el
      // propietario tampoco se guardó (no quedan datos a medias).
      if (agregarContacto) {
        mostrarMensaje({
          variante: 'error',
          titulo: 'No se guardó el registro',
          mensaje,
        });
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={estilos.contenedor}>
      
      <FormularioPropietario
        datos={datos}
        actualizarCampo={actualizarCampo}
        errores={errores}
        campoConError={campoConError}
        guardando={guardando}
        onCancelar={onCancelar || onVolver}
        onContinuar={revisarDatos}
        mensajeGeneral={mensajeGeneral}
        seccionAdicional={
          <SeccionContactoReferencia
            activo={agregarContacto}
            onCambiarActivo={cambiarAgregarContacto}
            contacto={contacto}
            onCambiarCampo={actualizarCampoContacto}
            errores={erroresContacto}
            parentescos={PARENTESCOS}
            deshabilitado={guardando}
          />
        }
      />

      {guardando && (
        <View style={estilos.capaCarga}>
          <ActivityIndicator size="large" color={C.primario} />
          <Text style={estilos.textoCarga}>
            Registrando propietario...
          </Text>
        </View>
      )}

      {/* Confirmación previa al registro. */}
      <Modal
        visible={modalConfirmacion}
        transparent
        animationType="fade"
        onRequestClose={() => setModalConfirmacion(false)}
      >
        <View style={estilos.fondoModal}>
          <View style={estilos.modal}>
            <Text style={estilos.tituloModal}>
              Confirmar registro
            </Text>

            <Text style={estilos.descripcionModal}>
              ¿Desea registrar al propietario con los siguientes datos?
            </Text>

            <ScrollView
              style={estilos.datosConfirmacion}
              showsVerticalScrollIndicator={false}
            >
              <FilaResumen etiqueta="Nombres" valor={datos.nombre} />
              <FilaResumen etiqueta="Apellidos" valor={datos.apellido} />
              <FilaResumen
                etiqueta="DNI"
                valor={datos.documento_identidad}
              />
              <FilaResumen etiqueta="Celular" valor={datos.telefono} />
              <FilaResumen etiqueta="Correo" valor={datos.correo} />
              <FilaResumen
                etiqueta="Dirección"
                valor={datos.direccion || 'No especificada'}
              />
              <FilaResumen
                etiqueta="Observaciones"
                valor={datos.observaciones || 'Sin observaciones'}
              />

              {agregarContacto ? (
                <>
                  <Text style={estilos.subtituloResumen}>Contacto de referencia</Text>
                  <FilaResumen etiqueta="Nombres y apellidos" valor={contacto.nombres_apellidos} />
                  <FilaResumen etiqueta="Parentesco" valor={contacto.parentesco} />
                  <FilaResumen etiqueta="Celular" valor={contacto.celular} />
                  <FilaResumen etiqueta="Correo" valor={contacto.correo || 'No especificado'} />
                </>
              ) : null}
            </ScrollView>

            <View style={estilos.botonesModal}>
              <TouchableOpacity
                style={[estilos.botonModal, estilos.botonSecundario]}
                onPress={() => setModalConfirmacion(false)}
                disabled={guardando}
              >
                <Text style={estilos.textoSecundario}>
                  Volver a editar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[estilos.botonModal, estilos.botonPrincipal]}
                onPress={confirmarRegistro}
                disabled={guardando}
              >
                {guardando ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={estilos.textoPrincipal}>
                    Confirmar y guardar
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {modalMensaje}
    </View>
  );
}

function FilaResumen({ etiqueta, valor }) {
  return (
    <View style={estilos.filaResumen}>
      <Text style={estilos.etiquetaFila}>{etiqueta}</Text>
      <Text style={estilos.valorFila}>{valor || '—'}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  subtituloResumen: {
    color: C.primario,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 4,
  },
  contenedor: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  alerta: {
    marginHorizontal: 18,
    marginTop: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  alertaError: {
    backgroundColor: '#FFF1F0',
    borderColor: '#F2B8B5',
  },
  alertaInformativa: {
    backgroundColor: '#F1F7F6',
    borderColor: '#CDE5E1',
  },
  textoAlerta: {
    color: C.error,
    fontSize: 13,
    lineHeight: 19,
  },
  fondoModal: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modal: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    backgroundColor: C.blanco,
    borderRadius: 16,
    padding: 22,
  },
  tituloModal: {
    fontSize: 21,
    fontWeight: '700',
    color: C.texto,
    marginBottom: 8,
  },
  descripcionModal: {
    fontSize: 14,
    color: C.secundario,
    lineHeight: 21,
    marginBottom: 14,
  },
  datosConfirmacion: {
    flexGrow: 0,
    marginBottom: 18,
  },
  filaResumen: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1F3',
  },
  etiquetaFila: {
    fontSize: 12,
    color: C.secundario,
    marginBottom: 4,
  },
  valorFila: {
    fontSize: 14,
    color: C.texto,
    fontWeight: '600',
  },
  botonesModal: {
    flexDirection: 'row',
    gap: 10,
  },
  botonModal: {
    flex: 1,
    minHeight: 46,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  botonSecundario: {
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
  },
  textoSecundario: {
    color: C.texto,
    fontWeight: '600',
    fontSize: 13,
    textAlign: 'center',
  },
  botonPrincipal: {
    backgroundColor: C.primario,
  },
  textoPrincipal: {
    color: C.blanco,
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  capaCarga: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoCarga: {
    marginTop: 12,
    color: C.texto,
    fontWeight: '600',
  },
});
