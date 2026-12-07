# PetCare — correcciones técnicas para revisión de la rúbrica

Esta entrega separa lo implementado en el repositorio de lo que todavía requiere acceso al proyecto real de Supabase, GitHub o un dispositivo Android.

## Implementado en el código

- Logger estructurado en `src/utils/logger.js`: genera JSON por evento con fecha ISO, nivel, módulo, mensaje y contexto; oculta valores de contraseñas, tokens, DNI, correos y credenciales. Se sustituyeron 446 llamadas de `console` por el logger en 91 archivos de producción. En producción se emiten `WARN` y `ERROR`; `DEBUG` e `INFO` se mantienen para desarrollo.
- Cliente Supabase configurado con `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`; ya no hay URL ni clave escritas en `src/services/supabase.js`.
- Sesión nativa almacenada con `expo-secure-store`; la versión web conserva `localStorage`.
- Validación del texto de búsqueda de propietarios para rechazar comas, paréntesis y operadores que alteren el filtro PostgREST.
- Scripts SQL de seguridad en `supabase/seguridad/`: políticas RLS, reglas administrativas y consultas de verificación. Se conserva una sola función para validar personal activo (`es_personal_petcare()`); la versión consolidada elimina una definición alternativa (`es_usuario_activo()`) que podía duplicar esa responsabilidad.
- Edge Function `supabase/functions/administrar-usuarios/index.ts`: verifica JWT y exige que el perfil tenga exactamente `rol = 'Administrador'` y `estado_cuenta = 'Activo'`; valida DNI, correo, teléfono, contraseña y rol en el servidor. Usa `upsert` para cubrir proyectos que creen el perfil mediante un trigger de Auth y elimina la cuenta de Auth si falla el guardado del perfil.
- Pruebas actualizadas: la validación de propietarios considera el correo opcional en RF12 y RF20 comprueba que el historial entregue la mascota relacionada y su nombre.
- `tsconfig.json` excluye `supabase/functions` porque la Edge Function se ejecuta en Deno y no forma parte de la compilación TypeScript de Expo.
- Workflow `ci.yml`: instala con `npm ci`, ejecuta Jest y corre `npm audit` en push y pull request.
- Workflow `respaldo.yml` y script `scripts/respaldo-db.sh`: programan un respaldo diario a las 02:00 de Lima (07:00 UTC) y generan `respaldo_esquema.sql`, `respaldo_datos.sql` y `respaldo_roles.sql` como artefactos temporales de siete días. El workflow se niega a ejecutarse desde un repositorio público para no publicar datos personales.
- `.env.example` y `.gitignore` para evitar subir credenciales y respaldos.

## Configuración obligatoria antes de ejecutar

1. Copiar `.env.example` a `.env` y completar la URL y la clave publishable/anon del proyecto Supabase. No colocar `SUPABASE_SERVICE_ROLE_KEY` en la app móvil.
2. Configurar el secreto `SUPABASE_DB_URL` en un repositorio privado de GitHub. Es la cadena de conexión PostgreSQL del proyecto; no debe escribirse en el código ni en un archivo versionado.
3. Configurar `SUPABASE_SERVICE_ROLE_KEY` como secreto del entorno de Supabase para la Edge Function. Luego desplegarla con `supabase functions deploy administrar-usuarios`.
4. Ejecutar los scripts SQL en el orden del Anexo B.8. Para el detalle de aplicación, revisar `supabase/seguridad/README.md`. Después ejecutar `supabase/seguridad/02_verificacion_seguridad.sql` y guardar capturas de los resultados reales en el Anexo A.
5. Ejecutar localmente `npm ci`, `npm test -- --runInBand` y `npm audit --audit-level=high`. Adjuntar capturas de los resultados reales.
6. Ejecutar manualmente el workflow de respaldo una vez configurado el secreto; comprobar que el artefacto contiene los tres SQL. Restaurar los archivos en un proyecto de prueba y documentar la captura.
7. Generar e instalar la APK con EAS Build, registrar el modelo y versión de Android del dispositivo de prueba, completar las mediciones RNF y las pruebas funcionales y de aceptación.

## Limitaciones que no se deben presentar como verificadas

- La suite Jest no se pudo reejecutar en el entorno de edición: el ejecutable extraído `node_modules/.bin/jest` devolvió `Permission denied` y la invocación directa no encontró el preset `jest-expo`. Ejecutar `npm ci` en un entorno limpio y confirmar la suite en GitHub Actions.
- El `npm audit` no pudo consultar el registro de npm desde el entorno de edición por un error DNS (`EAI_AGAIN registry.npmjs.org`). PS-09 queda pendiente hasta ejecutar el análisis con conexión.
- No se ejecutaron los scripts SQL contra el proyecto alojado de Supabase ni se generó una captura del Security Advisor. El código de las políticas ya está en el repositorio; su efectividad en el proyecto remoto debe comprobarse.
- No se generó la APK, no se midieron tiempos en un dispositivo y no se aportó acta de aceptación. Por ello no se inventan valores ni capturas.
- Se confirmaron 35 pantallas con acceso directo a `supabase` dentro de `src/app/`. La separación MVC/DAO no está completa; el Anexo B lo declara como deuda técnica. El conteo proviene del escaneo del código entregado.
- La URL exacta de GitHub y las contribuciones individuales no aparecen en el ZIP recibido y deben completarse con información del equipo.

## Sobre la limpieza del ZIP

La entrega depurada omite `.git` (incluido su historial), `.env`, `node_modules`, `dist`, `.expo`, `.claude`, `src.zip`, archivos CAMBIOS, copias de respaldo y datos de trabajo. Los respaldos SQL pueden contener datos personales y se generan solo en ejecuciones privadas de GitHub Actions; no se versionan. El ZIP no incluye `.git`; aplicar los cambios sobre el repositorio original para conservar el historial y configurar su URL real.
