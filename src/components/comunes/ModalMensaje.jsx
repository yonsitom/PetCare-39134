/**
 * ============================================================
 * PETCARE - MODAL DE MENSAJE (reemplaza Alert.alert)
 * ============================================================
 *
 * Funciona igual en Android, iOS y web (Alert.alert en web no
 * muestra nada y window.alert no tiene el estilo de la app).
 *
 * Variantes: 'exito' | 'error' | 'confirmacion' | 'info'
 *
 * Uso directo:
 *   <ModalMensaje
 *     visible={visible}
 *     variante="confirmacion"
 *     titulo="¿Confirmar registro?"
 *     mensaje="¿Desea registrar medicamento?"
 *     botones={[
 *       { texto: 'Cancelar', tipo: 'secundario', onPress: cerrar },
 *       { texto: 'Confirmar', onPress: guardar },
 *     ]}
 *     onCerrar={cerrar}
 *   />
 *
 * Uso con el hook (más cómodo):
 *   const { mostrar, modal } = useModalMensaje();
 *   mostrar({ variante: 'exito', titulo: 'Cita programada', mensaje: '...' });
 *   ...
 *   return (<>{...pantalla}{modal}</>);
 * ============================================================
 */

import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const VARIANTES = {
  exito: { icono: '✓', color: '#15803D', fondo: '#E7F6EC' },
  error: { icono: '!', color: '#B42318', fondo: '#FEE4E2' },
  confirmacion: { icono: '?', color: '#12665E', fondo: '#E8F5F1' },
  info: { icono: 'i', color: '#12665E', fondo: '#E8F5F1' },
};

export default function ModalMensaje({
  visible,
  variante = 'info',
  titulo,
  mensaje,
  botones,
  onCerrar,
  cargando = false,
}) {
  const estilo = VARIANTES[variante] ?? VARIANTES.info;
  const lista =
    Array.isArray(botones) && botones.length > 0
      ? botones
      : [{ texto: 'Aceptar', onPress: onCerrar }];

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      onRequestClose={() => !cargando && onCerrar?.()}
    >
      <View style={s.fondo}>
        <View style={s.tarjeta} accessibilityRole="alert">
          <View style={[s.icono, { backgroundColor: estilo.fondo }]}>
            <Text style={[s.iconoTexto, { color: estilo.color }]}>{estilo.icono}</Text>
          </View>

          {titulo ? <Text style={s.titulo}>{titulo}</Text> : null}
          {mensaje ? <Text style={s.mensaje}>{mensaje}</Text> : null}

          <View style={s.botones}>
            {lista.map((boton, indice) => {
              const secundario = boton.tipo === 'secundario';
              const peligro = boton.tipo === 'peligro';
              const esPrincipal = !secundario;

              return (
                <Pressable
                  key={`${boton.texto}-${indice}`}
                  disabled={cargando}
                  onPress={() => (boton.onPress ? boton.onPress() : onCerrar?.())}
                  style={[
                    s.boton,
                    secundario && s.botonSecundario,
                    esPrincipal && {
                      backgroundColor: peligro
                        ? '#B42318'
                        : variante === 'error'
                          ? '#B42318'
                          : '#12665E',
                    },
                    cargando && s.deshabilitado,
                  ]}
                  accessibilityRole="button"
                >
                  {cargando && esPrincipal ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={[s.textoBoton, secundario && s.textoSecundario]}>
                      {boton.texto}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Hook para mostrar mensajes con una sola línea.
 * mostrar({ variante, titulo, mensaje, botones, alCerrar })
 * Si no se pasan botones, muestra "Aceptar" y luego llama alCerrar.
 */
export function useModalMensaje() {
  const [config, setConfig] = useState(null);
  const configRef = useRef(null);

  const cerrar = useCallback(() => {
    const anterior = configRef.current;
    configRef.current = null;
    setConfig(null);
    anterior?.alCerrar?.();
  }, []);

  const mostrar = useCallback((opciones) => {
    configRef.current = opciones;
    setConfig(opciones);
  }, []);

  const modal = (
    <ModalMensaje
      visible={Boolean(config)}
      variante={config?.variante}
      titulo={config?.titulo}
      mensaje={config?.mensaje}
      cargando={config?.cargando}
      botones={
        config?.botones?.map((boton) => ({
          ...boton,
          onPress: () => {
            if (boton.onPress) boton.onPress(cerrar);
            else cerrar();
          },
        })) ?? [{ texto: 'Aceptar', onPress: cerrar }]
      }
      onCerrar={cerrar}
    />
  );

  return { mostrar, cerrar, modal };
}

const s = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  tarjeta: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: 'center',
  },
  icono: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  iconoTexto: { fontSize: 26, fontWeight: '800' },
  titulo: {
    color: '#153A36',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  mensaje: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  botones: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    width: '100%',
  },
  boton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  botonSecundario: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
  },
  textoBoton: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  textoSecundario: { color: '#203432' },
  deshabilitado: { opacity: 0.6 },
});
