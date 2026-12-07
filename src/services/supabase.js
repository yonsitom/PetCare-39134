import { createLogger } from '../utils/logger';
const log = createLogger('src/services/supabase.js');

import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Faltan EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY. Configúralas en el archivo .env local.'
  );
}

// Almacenamiento para navegador.
// La comprobación evita acceder a window durante SSR.
const almacenamientoWeb = {
  getItem: async (clave) => {
    if (typeof window === 'undefined') return null;

    try {
      return window.localStorage.getItem(clave);
    } catch (error) {
      log.error('Error al leer la sesión web:', error);
      return null;
    }
  },

  setItem: async (clave, valor) => {
    if (typeof window === 'undefined') return;

    try {
      window.localStorage.setItem(clave, valor);
    } catch (error) {
      log.error('Error al guardar la sesión web:', error);
    }
  },

  removeItem: async (clave) => {
    if (typeof window === 'undefined') return;

    try {
      window.localStorage.removeItem(clave);
    } catch (error) {
      log.error('Error al eliminar la sesión web:', error);
    }
  },
};

// Android/iOS usan SecureStore para proteger la sesión en el dispositivo.
// Web usa localStorage porque SecureStore no ofrece almacenamiento web.
const almacenamientoNativo = {
  getItem: (clave) => SecureStore.getItemAsync(clave),
  setItem: (clave, valor) => SecureStore.setItemAsync(clave, valor),
  removeItem: (clave) => SecureStore.deleteItemAsync(clave),
};

const almacenamientoSesion =
  Platform.OS === 'web' ? almacenamientoWeb : almacenamientoNativo;

export const supabase = createClient(
  supabaseUrl,
  supabaseKey,
  {
    auth: {
      storage: almacenamientoSesion,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
