// Configuración ficticia exclusiva para pruebas automatizadas.
process.env.EXPO_PUBLIC_SUPABASE_URL ||= 'https://petcare-test.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||= 'test-publishable-key';


jest.mock(
  '@react-native-async-storage/async-storage',
  () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
