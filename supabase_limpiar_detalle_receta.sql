-- ============================================================
--  PETCARE - LIMPIAR MEDICAMENTOS REPETIDOS EN RECETAS
--  (NO EJECUTADO. Revisar antes: SQL Editor -> New query)
-- ============================================================
--
--  Causa: la edición usaba editar_receta_completa, que insertaba
--  los medicamentos recibidos sin revisar los existentes. Cada
--  edición/eliminación sumaba filas en detalle_receta.
--  La app ya no usa esa función para los medicamentos.
--
--  Ejecutar por partes, en orden.
-- ============================================================

-- 1. VER los repetidos (no cambia nada).
SELECT receta_id,
       medicamento_id,
       COUNT(*)               AS filas,
       MAX(detalle_receta_id) AS fila_que_se_conserva
FROM detalle_receta
GROUP BY receta_id, medicamento_id
HAVING COUNT(*) > 1
ORDER BY receta_id;

-- 2. BORRAR los repetidos. Se conserva la fila más reciente de
--    cada (receta, medicamento), que es la de la última edición.
BEGIN;

DELETE FROM detalle_receta d
USING (
  SELECT receta_id, medicamento_id, MAX(detalle_receta_id) AS conservar
  FROM detalle_receta
  GROUP BY receta_id, medicamento_id
  HAVING COUNT(*) > 1
) r
WHERE d.receta_id = r.receta_id
  AND d.medicamento_id = r.medicamento_id
  AND d.detalle_receta_id <> r.conservar;

-- Debe devolver 0 filas:
SELECT receta_id, medicamento_id, COUNT(*)
FROM detalle_receta
GROUP BY receta_id, medicamento_id
HAVING COUNT(*) > 1;

COMMIT;   -- o ROLLBACK; si algo no se ve bien

-- 3. (RECOMENDADO) Impedir que vuelva a pasar: un medicamento solo
--    una vez por receta. Si algún trigger o función todavía
--    duplicara filas, desde ahora dará un error en lugar de
--    duplicar en silencio (y así sabremos cuál es).
ALTER TABLE detalle_receta
  DROP CONSTRAINT IF EXISTS detalle_receta_receta_medicamento_unico;

ALTER TABLE detalle_receta
  ADD CONSTRAINT detalle_receta_receta_medicamento_unico
  UNIQUE (receta_id, medicamento_id);
