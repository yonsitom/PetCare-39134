import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';

/**
 * Solo web: la página se marca en español y sin traducción
 * automática. Con el idioma por defecto ("en"), Chrome traduce la
 * app, envuelve los textos en <font> y React luego falla con
 * "Failed to execute 'removeChild' on 'Node'" al cambiar un texto
 * (por ejemplo el botón "Generando PDF...").
 */
function marcarIdiomaWeb() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;

  document.documentElement.lang = 'es';
  document.documentElement.setAttribute('translate', 'no');
  document.body?.classList.add('notranslate');

  if (!document.querySelector('meta[name="google"]')) {
    const meta = document.createElement('meta');
    meta.name = 'google';
    meta.content = 'notranslate';
    document.head.appendChild(meta);
  }
}

// Configuración principal de navegación de PetCare.
export default function RootLayout() {
  useEffect(() => {
    marcarIdiomaWeb();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
