/**
 * PETCARE - Avisos que funcionan en celular y en web.
 *
 * Alert.alert de React Native no muestra nada en el navegador,
 * por eso algunos mensajes "no salían". En web se usa
 * window.alert / window.confirm.
 */
import { Alert, Platform } from 'react-native';

export function avisar(titulo, mensaje, alCerrar) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(mensaje ? `${titulo}\n\n${mensaje}` : titulo);
    }
    alCerrar?.();
    return;
  }

  Alert.alert(
    titulo,
    mensaje,
    alCerrar ? [{ text: 'Aceptar', onPress: alCerrar }] : undefined
  );
}

export function confirmar(titulo, mensaje, alConfirmar, textoConfirmar = 'Aceptar') {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${titulo}\n\n${mensaje}`)) {
      alConfirmar?.();
    }
    return;
  }

  Alert.alert(titulo, mensaje, [
    { text: 'Cancelar', style: 'cancel' },
    { text: textoConfirmar, onPress: alConfirmar },
  ]);
}
