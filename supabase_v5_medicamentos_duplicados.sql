-- ============================================================
--  PETCARE v5 - BUG 7: "un medicamento aparece como 6 filas"
--  Supabase -> SQL Editor -> New query
--  Ejecútalo POR PASOS y en orden. Es seguro repetirlo.
-- ============================================================
--
--  ¿Guardado o consulta? Se revisa contando las filas DIRECTO en
--  las tablas (sin joins):
--    - 1 fila por medicamento  -> el problema era la CONSULTA.
--    - varias filas iguales    -> el problema era el GUARDADO.
--
--  Lo que ya se corrigió en la app (v5):
--    CONSULTA: cada actividad del Seguimiento mostraba TODAS las
--      recetas de su atención; con 6 actividades, el mismo
--      medicamento salía 6 veces. Ahora las recetas se ven una sola
--      vez (pestaña Recetas, PDF por atención) y toda consulta
--      deduplica por el id de la fila (detalle_receta_id) y por
--      (receta, medicamento).
--    GUARDADO: Registrar/Editar receta y Registrar actividad
--      bloquean el botón Guardar al primer toque (sin doble envío);
--      la edición de la receta actualiza la fila existente en vez de
--      insertar otra, y solo si algo cambió.
--
--  Este archivo: (1) diagnóstico, (2) limpieza de duplicados ya
--  guardados (deja 1 por grupo idéntico), (3) restricción UNIQUE
--  para que no vuelva a pasar, (4) comprobación.
--  No toca el catálogo de medicamentos (tabla medicamentos).
-- ============================================================


-- ------------------------------------------------------------
-- PASO 1. DIAGNÓSTICO (solo lectura)
-- ------------------------------------------------------------

-- 1.a Recetas: ¿hay el mismo medicamento varias veces en una receta?
SELECT receta_id,
       medicamento_id,
       COUNT(*)               AS filas,
       MAX(detalle_receta_id) AS fila_que_se_conserva
FROM public.detalle_receta
GROUP BY receta_id, medicamento_id
HAVING COUNT(*) > 1
ORDER BY filas DESC, receta_id;

-- 1.b Para revisar UNA receta concreta (cambia el 0 por su número):
-- SELECT * FROM public.detalle_receta WHERE receta_id = 0 ORDER BY detalle_receta_id;

-- 1.c Medicación registrada como actividad:
SELECT actividad_id, medicamento_id, COUNT(*) AS filas
FROM public.actividad_medicacion
GROUP BY actividad_id, medicamento_id
HAVING COUNT(*) > 1
ORDER BY filas DESC, actividad_id;

-- 1.d ¿Algún trigger que inserte en estas tablas? (si aparece uno
--     que no reconoces, avísanos antes de seguir)
SELECT event_object_table AS tabla, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('detalle_receta', 'actividad_medicacion', 'recetas')
ORDER BY 1, 2;

--  Si 1.a y 1.c no devuelven filas: el guardado está bien y lo que
--  se veía repetido era la consulta (ya corregida en la app).
--  Si devuelven filas: sigue con el PASO 2.


-- ------------------------------------------------------------
-- PASO 2. LIMPIEZA (conserva UNA fila por grupo idéntico)
--   - detalle_receta: la más reciente (detalle_receta_id mayor),
--     que es la de la última edición.
--   - actividad_medicacion: una por (actividad, medicamento).
-- ------------------------------------------------------------
BEGIN;

DELETE FROM public.detalle_receta d
USING (
  SELECT receta_id, medicamento_id, MAX(detalle_receta_id) AS conservar
  FROM public.detalle_receta
  GROUP BY receta_id, medicamento_id
  HAVING COUNT(*) > 1
) r
WHERE d.receta_id = r.receta_id
  AND d.medicamento_id = r.medicamento_id
  AND d.detalle_receta_id <> r.conservar;

-- Sin depender de cómo se llame su clave primaria: se usa ctid.
DELETE FROM public.actividad_medicacion a
USING public.actividad_medicacion b
WHERE a.actividad_id   = b.actividad_id
  AND a.medicamento_id = b.medicamento_id
  AND a.ctid < b.ctid;

-- Ambas deben devolver 0 filas:
SELECT 'detalle_receta' AS tabla, receta_id AS id, medicamento_id, COUNT(*)
FROM public.detalle_receta
GROUP BY receta_id, medicamento_id
HAVING COUNT(*) > 1
UNION ALL
SELECT 'actividad_medicacion', actividad_id, medicamento_id, COUNT(*)
FROM public.actividad_medicacion
GROUP BY actividad_id, medicamento_id
HAVING COUNT(*) > 1;

COMMIT;   -- o ROLLBACK; si algo no se ve bien


-- ------------------------------------------------------------
-- PASO 3. QUE NO VUELVA A PASAR: un medicamento una sola vez por
--         receta y por actividad. Si algo intentara duplicar, dará
--         un error en lugar de duplicar en silencio.
-- ------------------------------------------------------------
ALTER TABLE public.detalle_receta
  DROP CONSTRAINT IF EXISTS detalle_receta_receta_medicamento_unico;

ALTER TABLE public.detalle_receta
  ADD CONSTRAINT detalle_receta_receta_medicamento_unico
  UNIQUE (receta_id, medicamento_id);

ALTER TABLE public.actividad_medicacion
  DROP CONSTRAINT IF EXISTS actividad_medicacion_actividad_medicamento_unico;

ALTER TABLE public.actividad_medicacion
  ADD CONSTRAINT actividad_medicacion_actividad_medicamento_unico
  UNIQUE (actividad_id, medicamento_id);


-- ------------------------------------------------------------
-- PASO 4. COMPROBACIÓN RÁPIDA (1 medicamento -> 1 fila)
--   Cambia el 0 por el número de la receta que se veía repetida:
--   debe salir una fila por medicamento.
-- ------------------------------------------------------------
-- SELECT r.receta_id, m.nombre_medicamento, COUNT(*) AS filas
-- FROM public.detalle_receta r
-- JOIN public.medicamentos m ON m.medicamento_id = r.medicamento_id
-- WHERE r.receta_id = 0
-- GROUP BY r.receta_id, m.nombre_medicamento;
