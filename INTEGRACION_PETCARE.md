# Integración de paquetes PetCare

Este proyecto reúne el código del paquete `PetCare_corregido_sin_credenciales.zip` y las actualizaciones de `PetCare_cambios.zip`.

## Cambios integrados

- Se incorporaron las pruebas actualizadas de validación de propietario (correo opcional) y de historial de atención (relación de mascota y nombre).
- Se integró el `tsconfig.json` que excluye la Edge Function Deno del compilado TypeScript de Expo.
- Se integró la Edge Function de administración de usuarios con validación del JWT, autorización estricta de Administrador activo, validaciones en servidor, control de DNI/correo duplicados y limpieza de la cuenta Auth si falla el guardado del perfil.
- Se consolidaron los scripts de seguridad para reutilizar `es_personal_petcare()` y retirar la función alternativa `es_usuario_activo()` cuando exista de una ejecución previa.
- Se añadieron instrucciones de seguridad y verificación en `supabase/seguridad/README.md`.

## Verificaciones estáticas realizadas al preparar este paquete

- Sintaxis Node de los dos archivos de pruebas y de los archivos JavaScript que corresponden a sus reglas: correcta.
- Sintaxis del script de respaldo Bash: correcta.
- Estructura YAML de los workflows CI y respaldo: correcta.
- Comprobación TypeScript de la Edge Function con declaraciones locales para las APIs Deno/Supabase: correcta.
- Integridad del contenido y ausencia de `.env`, claves privadas y credenciales incluidas: comprobadas.

## Verificaciones que todavía debe hacer el equipo

- Ejecutar `npm ci`, `npm test -- --runInBand` y `npm audit --audit-level=high` en un entorno con acceso al registro de npm.
- Ejecutar los SQL en el orden de la Tabla B.8 contra el proyecto Supabase real y guardar las salidas del script de verificación.
- Desplegar la Edge Function y probarla con cuentas de prueba Asistente y Administrador activo.
- Configurar `SUPABASE_DB_URL` en GitHub Actions, ejecutar el workflow de respaldo y comprobar una restauración en una base de prueba.
- Generar e instalar la APK y completar las pruebas en dispositivo.

Este ZIP contiene el proyecto de código, no contiene `.git` ni credenciales. Para conservar el historial, aplicar los cambios al repositorio original del equipo.
