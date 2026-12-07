# Seguridad de PetCare (PS-01, PS-02 y PS-03)

Esta carpeta contiene el SQL y el código de la Edge Function que respaldan las medidas de seguridad del proyecto.

| Archivo | Criterio | Función |
|---|---|---|
| `01_seguridad_ps01_ps02.sql` | PS-01 / PS-02 | Activa RLS, reemplaza políticas anteriores, limita operaciones administrativas, protege rol/estado/DNI y retira la función duplicada `es_usuario_activo()` para reutilizar `es_personal_petcare()`. |
| `02_verificacion_seguridad.sql` | PS-01 / PS-02 | Consultas de solo lectura para revisar RLS, políticas, permisos de `anon`, acceso al historial y existencia de una única función de personal activo. |
| `../functions/administrar-usuarios/index.ts` | PS-03 / RF44 | Valida JWT y exige `rol = 'Administrador'` y `estado_cuenta = 'Activo'` antes de registrar una cuenta. Valida los datos en el servidor. |

## Orden de aplicación

1. Aplicar primero el modelo de datos y los scripts de creación/ajuste de tablas de la Tabla B.8.
2. Ejecutar `01_seguridad_ps01_ps02.sql` en Supabase SQL Editor con permisos de propietario de la base de datos. Este es el script consolidado; si se hubiera aplicado una versión anterior que creaba `es_usuario_activo()`, el script elimina esa función al final, tras reemplazar las políticas que pudieran depender de ella.
3. Ejecutar `02_verificacion_seguridad.sql`. Guardar capturas de los resultados reales para el Anexo A. Los resultados esperados están indicados en los comentarios de cada consulta.
4. Desplegar la función desde la raíz del repositorio:

   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase functions deploy administrar-usuarios
   ```

5. Verificar en Supabase que `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` estén configuradas para la función. Supabase proporciona las dos primeras en el entorno administrado; la clave `service_role` debe permanecer como secreto y nunca debe incluirse en la aplicación, `.env` del cliente, GitHub público o el documento.
6. Probar la función con una sesión de Asistente: debe responder HTTP 403. Probar después con una cuenta Administrador activa y datos de prueba válidos. No utilizar credenciales personales o de producción en las capturas.

## Ejemplo de prueba de autorización

Sustituir los marcadores por el dominio del proyecto y el token temporal de una cuenta de prueba Asistente:

```bash
curl -i -X POST "https://<project-ref>.supabase.co/functions/v1/administrar-usuarios" \
  -H "Authorization: Bearer <TOKEN_ASISTENTE>" \
  -H "apikey: <ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"accion":"crear","nombres":"Prueba","apellidos":"PS03","dni":"12345678","correo":"ps03-prueba@example.com","contrasena":"Prueba2026","rol":"Asistente"}'
```

Resultado esperado con el token de Asistente: HTTP 403 y `success: false`. Para probar el flujo exitoso, usar un DNI/correo de prueba no registrado y eliminar la cuenta de prueba al finalizar.

**Importante:** el SQL y la función están versionados, pero su ejecución y los resultados en el proyecto remoto deben quedar documentados con evidencia real. La mera presencia de estos archivos no equivale a una prueba ejecutada.
