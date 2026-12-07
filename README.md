# PetCare

Aplicación móvil/web para registrar atenciones veterinarias y realizar seguimiento de las actividades de cada mascota. Tecnologías principales: React Native, Expo, JavaScript y Supabase (Auth + PostgreSQL + PostgREST + Edge Functions).

## Requisitos

- Node.js 22 LTS recomendado (20 LTS o superior).
- npm y Git.
- Acceso a un proyecto Supabase.
- Expo CLI a través de `npx`; EAS CLI para compilar la APK.

## Instalación local

```bash
npm ci
cp .env.example .env
```

Completar `.env` con los valores `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` del proyecto. Son variables públicas del cliente; nunca colocar `SUPABASE_SERVICE_ROLE_KEY` ni la cadena PostgreSQL en este archivo.

```bash
npx expo start
npm run android
npm run web
```

## Pruebas

```bash
npm test -- --runInBand
npm audit --audit-level=high
```

El workflow `.github/workflows/ci.yml` ejecuta instalación reproducible, Jest y `npm audit` en push a `main`/`master`, pull requests y ejecución manual.

## Seguridad y funciones de Supabase

En un proyecto Supabase nuevo, ejecutar el modelo de base de datos del Anexo F y los scripts SQL listados en el orden de la Tabla B.8 del documento técnico. Los scripts `supabase/seguridad/01_seguridad_ps01_ps02.sql` y `02_verificacion_seguridad.sql` se ejecutan al final. Revisar `supabase/seguridad/README.md` para el orden de aplicación y las pruebas de autorización. El script consolidado reutiliza `es_personal_petcare()` y elimina la función alternativa `es_usuario_activo()` si quedó de una ejecución previa. Revisar los resultados reales del script de verificación antes de publicar.

La Edge Function se despliega con:

```bash
supabase login
supabase link --project-ref <project-ref>
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<valor>
supabase functions deploy administrar-usuarios
```

El secreto `SUPABASE_SERVICE_ROLE_KEY` se configura en Supabase y nunca se agrega al cliente móvil, al repositorio o al documento.

## Respaldo

El script `scripts/respaldo-db.sh` requiere `SUPABASE_DB_URL` y `pg_dump`/`psql`. Crea los archivos de esquema, datos del esquema `public` y membresías/permisos de roles. No incluye Auth users, Storage ni secretos de plataforma.

El workflow `.github/workflows/respaldo.yml` programa ejecución diaria a las 07:00 UTC (02:00 de Lima) y permite ejecución manual. Solo se ejecuta en repositorio privado y requiere configurar el secreto `SUPABASE_DB_URL` en GitHub Actions. Los artefactos se retienen siete días. La primera ejecución y una restauración de prueba deben verificarse antes de dar por operativo el respaldo.

## Estado de la entrega

Revisar `README_CALIFICABLE.md` y el documento `ProyectoFinal_PetCare_corregido.docx` para conocer los cambios incorporados y las evidencias aún pendientes: pruebas en la APK, auditoría real en Supabase, primera ejecución/restauración del respaldo y salida satisfactoria de CI/npm audit.
