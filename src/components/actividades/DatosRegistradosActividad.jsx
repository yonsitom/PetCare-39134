/**
 * ============================================================
 * PETCARE - DATOS REGISTRADOS DE UNA ACTIVIDAD
 * ============================================================
 *
 * Muestra lo que realmente se registró en el módulo Actividades:
 * consulta, medicación, vacunación, esterilización, ecografía,
 * "Otros" y la información adicional (detalle).
 * La usan "Ver atención" (Citas) y Seguimiento.
 * ============================================================
 */
import React from 'react';

import { Dato, SinDatos, fecha, hora, texto } from '../seguimiento/elementosSeguimiento';

export const SECCIONES_ESPECIFICAS = [
  ['actividad_consulta', 'Consulta'],
  ['actividad_medicacion', 'Medicación'],
  ['actividad_vacunacion', 'Vacunación'],
  ['actividad_esterilizacion', 'Esterilización'],
  ['actividad_ecografia', 'Ecografía'],
  ['actividad_otro', 'Otros'],
];

// Campos internos que no aportan al usuario.
export const CAMPOS_OCULTOS = new Set([
  'actividad_id',
  'atencion_id',
  'receta_id',
  'dieta_id',
  'detalle_receta_id',
  'medicamento_id',
  'tipo_dieta_id',
  'perfil_id',
  'usuario_id',
  'responsable_id',
  'creado_por',
  'actualizado_por',
  'eliminado',
  'fecha_prevista',
  'medicamento',
]);

function etiquetaCampo(clave) {
  const textoClave = String(clave).replace(/_/g, ' ');
  return textoClave.charAt(0).toUpperCase() + textoClave.slice(1);
}

function valorCampo(clave, valor) {
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (/^\d{4}-\d{2}-\d{2}/.test(String(valor))) return fecha(valor, /T\d{2}:/.test(String(valor)));
  if (/^hora/.test(clave)) return hora(valor) || String(valor);
  return String(valor);
}

export function nombreMedicamento(registro) {
  return (
    registro?.medicamento?.nombre_medicamento ||
    registro?.medicamento?.nombre ||
    registro?.nombre_medicamento ||
    'Medicamento'
  );
}

/** Todos los campos con valor de un registro. */
export function CamposRegistro({ registro, excluir = [], mensajeVacio = 'Sin datos adicionales.' }) {
  const entradas = Object.entries(registro ?? {}).filter(
    ([clave, valor]) =>
      !CAMPOS_OCULTOS.has(clave) &&
      !excluir.includes(clave) &&
      valor !== null &&
      valor !== undefined &&
      typeof valor !== 'object' &&
      texto(valor) !== ''
  );

  if (entradas.length === 0) return mensajeVacio ? <SinDatos mensaje={mensajeVacio} /> : null;

  return entradas.map(([clave, valor]) => (
    <Dato key={clave} etiqueta={etiquetaCampo(clave)} valor={valorCampo(clave, valor)} />
  ));
}

/** ¿La actividad tiene datos registrados para mostrar? */
export function tieneDatosRegistrados(actividad) {
  const especificos = actividad?.datos_especificos ?? {};
  const detalle = actividad?.detalle;

  return (
    SECCIONES_ESPECIFICAS.some(([tabla]) => (especificos[tabla] ?? []).length > 0) ||
    (detalle && typeof detalle === 'object' && Object.keys(detalle).length > 0)
  );
}

/**
 * Datos específicos de la actividad (tal como se registraron).
 * `conTitulos`: muestra el nombre de cada bloque (Vacunación…).
 */
export default function DatosRegistradosActividad({ actividad, conTitulos = false }) {
  const especificos = actividad?.datos_especificos ?? {};
  const detalle =
    actividad?.detalle && typeof actividad.detalle === 'object' ? actividad.detalle : {};

  if (!tieneDatosRegistrados(actividad)) {
    return <SinDatos mensaje="Sin datos específicos registrados." />;
  }

  return (
    <>
      {SECCIONES_ESPECIFICAS.map(([tabla, titulo]) =>
        (especificos[tabla] ?? []).map((registro, indice) => (
          <React.Fragment key={`${tabla}-${indice}`}>
            {conTitulos ? <Dato etiqueta="Registro" valor={titulo} /> : null}
            {registro.medicamento_id ? (
              <Dato etiqueta="Medicamento" valor={nombreMedicamento(registro)} />
            ) : null}
            <CamposRegistro registro={registro} mensajeVacio="" />
          </React.Fragment>
        ))
      )}

      {Object.keys(detalle).length > 0 ? <CamposRegistro registro={detalle} mensajeVacio="" /> : null}
    </>
  );
}
