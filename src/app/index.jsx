import { createLogger } from '../utils/logger';
const log = createLogger('src/app/index.jsx');
﻿import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { supabase } from '../services/supabase';

import FormularioInicioSesion from '../components/autenticacion/FormularioInicioSesion';
import { crearControladorInicioSesion } from '../controllers/autenticacion/iniciarSesionControlador';
import { iniciarSesionConCorreo } from '../services/autentificacion/autenticacionServicio';

import { verificarCuentaActiva } from '../services/autentificacion/perfilServicio';
import { verificarSesionPersistida } from '../services/persistencia/sesionPersistenciaServicio';

const COLORES = {
  fondo: '#F4F8F7',
  verde: '#239B75',
  texto: '#263238',
  secundario: '#626E6A',
};

export default function PantallaInicioSesion() {
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [tipoMensaje, setTipoMensaje] = useState('advertencia');
  const [inicioExitoso, setInicioExitoso] = useState(false);
  const [verificandoSesion, setVerificandoSesion] = useState(true);

  const componenteActivo = useRef(false);
  const procesando = useRef(false);
  const navegando = useRef(false);
  const controladorRef = useRef(null);

  // RF01: crear una sola instancia del controlador.
  if (!controladorRef.current) {
    controladorRef.current = crearControladorInicioSesion({
      autenticar: iniciarSesionConCorreo,
      verificarCuentaActiva,
      cerrarSesion: async () => {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      },
      limiteIntentos: 5,
    });
  }

  // RF04: verificar la sesión persistida al abrir la aplicación.
  useEffect(() => {
    let cancelado = false;
    componenteActivo.current = true;

    async function comprobarSesionGuardada() {
      try {
        const resultado = await verificarSesionPersistida({
          auth: supabase.auth,
          verificarCuentaActiva,
        });

        if (cancelado || !componenteActivo.current) return;

        if (resultado?.autorizada) {
          navegando.current = true;
          router.replace('/inicio');
          return;
        }
      } catch (error) {
        log.error(
          'RF04 - Error al comprobar la sesión:',
          error?.message || error
        );
      } finally {
        if (!cancelado && componenteActivo.current) {
          setVerificandoSesion(false);
        }
      }
    }

    comprobarSesionGuardada();

    return () => {
      cancelado = true;
      componenteActivo.current = false;
    };
  }, []);

  const mostrarMensaje = useCallback((texto, tipo = 'advertencia') => {
    if (!componenteActivo.current) return;
    setMensaje(texto || '');
    setTipoMensaje(tipo || 'advertencia');
  }, []);

  const limpiarMensaje = useCallback(() => {
    if (inicioExitoso) return;
    setMensaje('');
    setTipoMensaje('advertencia');
  }, [inicioExitoso]);

  // RF01: autenticar, verificar autorización y navegar al panel.
  const iniciarSesion = async (correo, contrasena) => {
    if (
      procesando.current ||
      navegando.current ||
      inicioExitoso ||
      verificandoSesion
    ) {
      return;
    }

    procesando.current = true;
    setCargando(true);
    limpiarMensaje();

    try {
      log.debug('RF01: iniciando autenticación.');

      const resultado = await controladorRef.current.iniciarSesion(
        correo,
        contrasena
      );

      log.debug('RF01: resultado del controlador:', {
        autenticado: resultado?.autenticado,
        redirigir: resultado?.redirigir,
        tipoMensaje: resultado?.tipoMensaje,
        mensaje: resultado?.mensaje,
      });

      if (!componenteActivo.current) return;

      mostrarMensaje(resultado?.mensaje, resultado?.tipoMensaje);

      if (!resultado?.autenticado || !resultado?.redirigir) {
        return;
      }

      // Evitar doble envío mientras se navega.
      navegando.current = true;
      setInicioExitoso(true);

      log.debug('RF01: navegando al panel /inicio.');

      // Navegar directamente, sin depender de un temporizador.
      router.replace('/inicio');
    } catch (error) {
      log.error('RF01 - Error al iniciar sesión:', error);

      if (componenteActivo.current) {
        navegando.current = false;
        setInicioExitoso(false);

        mostrarMensaje(
          'No se pudo iniciar sesión. Inténtelo nuevamente.',
          'error'
        );
      }
    } finally {
      procesando.current = false;

      if (componenteActivo.current) {
        setCargando(false);
      }
    }
  };

  // RF03: recuperar contraseña.
const recuperarContrasena = () => {
  if (cargando || inicioExitoso || navegando.current) return;
  limpiarMensaje();
  router.push('/usuario/recuperarContrasena');
};

  if (verificandoSesion) {
    return (
      <SafeAreaView style={estilos.pantalla}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORES.fondo} />
        <View style={estilos.cargandoSesion}>
          <ActivityIndicator size="large" color={COLORES.verde} />
          <Text style={estilos.textoCargando}>
            Verificando acceso a PetCare...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={estilos.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORES.fondo} />

      <ScrollView
        contentContainerStyle={estilos.contenido}
        keyboardShouldPersistTaps="handled"
      >
        <View style={estilos.encabezado}>
<View style={estilos.contenedorLogo}>
  <Image
    source={require('../../assets/images/icon.png')}
    style={estilos.logoImagen}
    resizeMode="contain"
  />
</View>
          <Text style={estilos.nombreAplicacion}>PetCare</Text>
          <Text style={estilos.descripcionAplicacion}>
            Clínica Veterinaria
          </Text>
        </View>

        <FormularioInicioSesion
          onIniciarSesion={iniciarSesion}
          cargando={cargando || navegando.current}
          mensaje={mensaje}
          tipoMensaje={tipoMensaje}
          onLimpiarMensaje={limpiarMensaje}
          onRecuperarContrasena={recuperarContrasena}
        />

        <Text style={estilos.piePagina}>
          © PetCare - Clínica Veterinaria
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  pantalla: {
    flex: 1,
    backgroundColor: COLORES.fondo,
  },
  contenido: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 30,
  },
  cargandoSesion: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoCargando: {
    marginTop: 12,
    fontSize: 14,
    color: COLORES.secundario,
  },
  encabezado: {
    alignItems: 'center',
    marginBottom: 27,
  },
  contenedorLogo: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#DDF4EA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logo: {
    fontSize: 35,
  },
  nombreAplicacion: {
    fontSize: 29,
    fontWeight: '800',
    color: COLORES.verde,
  },
  descripcionAplicacion: {
    fontSize: 14,
    color: COLORES.secundario,
    marginTop: 3,
  },
  piePagina: {
    marginTop: 26,
    fontSize: 12,
    color: '#858D89',
    textAlign: 'center',
  },
logoImagen: {
  width: 70,
  height: 70,
  borderRadius: 35,
},
});