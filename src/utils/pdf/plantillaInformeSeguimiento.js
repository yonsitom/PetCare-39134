
/**
 * ============================================================
 * PETCARE - PLANTILLA HTML DEL INFORME DE SEGUIMIENTO
 * ============================================================
 *
 * RF20: Historial completo de la mascota.
 * RF53: Recetas y medicamentos.
 * RF54: Dietas.
 *
 * Incluye:
 * - Mascota y propietario.
 * - Atenciones y todos sus campos.
 * - Actividades y detalles específicos.
 * - Consultas, medicaciones, vacunas y otros procedimientos.
 * - Medicamentos y catálogo.
 * - Recetas, detalles y dietas.
 * - Citas y actividades relacionadas.
 *
 * Los campos adicionales se muestran automáticamente.
 * Diseño A4 compatible con impresión y PDF.
 *
 * v5: todo se agrupa POR ATENCIÓN y sin repetidos (los datos llegan
 * ya organizados y deduplicados desde informeSeguimientoServicio):
 * cada atención muestra sus citas, actividades, recetas con sus
 * medicamentos y dieta, y sus evoluciones, en orden cronológico.
 * Un medicamento aparece una sola vez (en su receta); las citas ya
 * no repiten el detalle completo de cada actividad.
 * ============================================================
 */

function escapar(valor) {
  return String(valor ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function nombreCampo(clave) {
  return String(clave ?? '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

function esFecha(clave) {
  return /fecha|created_at|updated_at|timestamp/i.test(String(clave));
}

function esValorVacio(valor) {
  return valor === null ||
    valor === undefined ||
    valor === '';
}

function formatearFecha(valor) {
  if (!valor) return '—';

  const date = new Date(valor);

  if (Number.isNaN(date.getTime())) {
    return escapar(valor);
  }

  return escapar(
    date.toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  );
}

function mostrar(valor, clave = '') {
  if (esValorVacio(valor)) return '—';

  if (esFecha(clave)) {
    return formatearFecha(valor);
  }

  if (typeof valor === 'boolean') {
    return valor ? 'Sí' : 'No';
  }

  if (typeof valor === 'object') {
    return escapar(JSON.stringify(valor, null, 2));
  }

  return escapar(valor);
}

function campo(etiqueta, valor, clave = '') {
  return `
    <div class="campo">
      <span class="etiqueta">${escapar(etiqueta)}</span>
      <span class="valor">${mostrar(valor, clave)}</span>
    </div>
  `;
}

/**
 * Renderiza automáticamente todos los campos de un objeto.
 * Los objetos y arreglos anidados también se muestran.
 */
// Campos que ya no se usan (Prompt 1: la actividad no tiene
// fecha propia; su fecha es la de la cita).
const CAMPOS_OCULTOS = ['fecha_prevista'];

function objetoComoCampos(objeto, excluir = []) {
  if (
    !objeto ||
    typeof objeto !== 'object' ||
    Array.isArray(objeto)
  ) {
    return '<p class="vacio">Sin información registrada.</p>';
  }

  const entradas = Object.entries(objeto).filter(
    ([clave, valor]) =>
      !excluir.includes(clave) &&
      !CAMPOS_OCULTOS.includes(clave) &&
      !esValorVacio(valor)
  );

  if (!entradas.length) {
    return '<p class="vacio">Sin información registrada.</p>';
  }

  return entradas.map(([clave, valor]) => {
    if (
      valor !== null &&
      typeof valor === 'object' &&
      !Array.isArray(valor)
    ) {
      return `
        <div class="campo-anidado">
          <h5>${escapar(nombreCampo(clave))}</h5>
          <div class="rejilla">
            ${objetoComoCampos(valor)}
          </div>
        </div>
      `;
    }

    if (Array.isArray(valor)) {
      return `
        <div class="campo-anidado ancho-completo">
          <h5>${escapar(nombreCampo(clave))}</h5>
          ${valor.length
            ? valor.map((elemento, indice) => `
                <div class="elemento-lista">
                  <strong>Registro ${indice + 1}</strong>
                  ${
                    elemento && typeof elemento === 'object'
                      ? `<div class="rejilla">${objetoComoCampos(elemento)}</div>`
                      : `<div>${mostrar(elemento)}</div>`
                  }
                </div>
              `).join('')
            : '<p class="vacio">Sin registros.</p>'
          }
        </div>
      `;
    }

    return campo(nombreCampo(clave), valor, clave);
  }).join('');
}

function seccionObjeto(titulo, objeto) {
  if (!objeto || typeof objeto !== 'object') {
    return `
      <h5>${escapar(titulo)}</h5>
      <p class="vacio">Sin información registrada.</p>
    `;
  }

  return `
    <h5>${escapar(titulo)}</h5>
    <div class="rejilla">
      ${objetoComoCampos(objeto)}
    </div>
  `;
}

/**
 * ACTIVIDADES
 */


function plantillaActividad(actividad, indice) {
  const consulta = actividad.datos_consulta ?? null;
  const detalle = actividad.detalle ?? null;

  // Solo las tablas de detalle que tienen datos (y sin repetir la
  // consulta, que ya se muestra en su propia sección).
  const datos = Object.fromEntries(
    Object.entries(actividad.datos_especificos ?? {}).filter(
      ([tabla, filas]) =>
        Array.isArray(filas) &&
        filas.length > 0 &&
        !(consulta && tabla === 'actividad_consulta')
    )
  );

  return `
    <article class="subtarjeta">
      <h4>
        Actividad ${indice + 1}:
        ${mostrar(actividad.tipo)}
      </h4>

      <div class="rejilla">
        ${objetoComoCampos(actividad, [
          'datos_especificos',
          'datos_consulta',
          'medicamento',
          'detalle',
          'citas',
        ])}
      </div>

      ${
        consulta
          ? seccionObjeto('Información de consulta', consulta)
          : ''
      }

      ${
        Object.keys(datos).length
          ? seccionObjeto('Datos registrados de la actividad', datos)
          : ''
      }

      ${
        detalle && Object.keys(detalle).length
          ? seccionObjeto('Detalle adicional', detalle)
          : ''
      }
    </article>
  `;
}

/**
 * MEDICAMENTOS DE UNA RECETA
 */
function plantillaMedicamento(medicamento, indice) {
  const datos = medicamento.medicamento ?? null;

  return `
    <article class="medicamento">
      <h5>
        Medicamento ${indice + 1}
        ${datos?.nombre_medicamento
          ? ` - ${mostrar(datos.nombre_medicamento)}`
          : ''
        }
      </h5>

      <div class="rejilla">
        ${objetoComoCampos(medicamento, ['medicamento'])}
      </div>

      ${datos
        ? seccionObjeto('Datos del catálogo', datos)
        : ''
      }
    </article>
  `;
}

/**
 * DIETAS
 */
function plantillaDieta(dieta) {
  if (!dieta) {
    return '<p class="vacio">No se registró una dieta para esta receta.</p>';
  }

  return `
    <div class="subtarjeta">
      <h5>Información de la dieta</h5>
      <div class="rejilla">
        ${objetoComoCampos(dieta)}
      </div>
    </div>
  `;
}

/**
 * RECETAS
 */
function plantillaReceta(receta, indice) {
  const medicamentos = Array.isArray(receta.detalle_receta)
    ? receta.detalle_receta
    : [];

  return `
    <article class="tarjeta">
      <h3>
        Receta ${indice + 1}
        - N.º ${mostrar(receta.receta_id)}
      </h3>

      <div class="rejilla">
        ${objetoComoCampos(receta, [
          'detalle_receta',
          'dieta',
        ])}
      </div>

      <h4>Medicamentos prescritos (${medicamentos.length})</h4>

      ${
        medicamentos.length
          ? medicamentos
              .map((medicamento, indiceMedicamento) =>
                plantillaMedicamento(
                  medicamento,
                  indiceMedicamento
                )
              )
              .join('')
          : '<p class="vacio">No se registraron medicamentos.</p>'
      }

      <h4>Dieta asociada</h4>
      ${plantillaDieta(receta.dieta)}
    </article>
  `;
}

/**
 * ATENCIONES
 */
function plantillaCitaAtencion(cita) {
  const actividades = Array.isArray(cita.actividades) ? cita.actividades : [];

  return `
    <tr>
      <td>${mostrar(cita.cita_id)}</td>
      <td>${mostrar(cita.fecha_programada)}${cita.hora_cita ? ` · ${mostrar(String(cita.hora_cita).slice(0, 5))}` : ''}</td>
      <td>${mostrar(cita.estado)}</td>
      <td>${actividades.length ? escapar(actividades.join(', ')) : '—'}</td>
      <td>${mostrar(cita.motivo_cita)}${
        cita.motivo_no_realizada
          ? `<br><em>No realizada: ${mostrar(cita.motivo_no_realizada)}</em>`
          : ''
      }</td>
    </tr>
  `;
}

function plantillaEvolucion(evolucion) {
  return `
    <article class="subtarjeta">
      <h5>
        ${formatearFecha(evolucion.fecha)} · ${mostrar(
          String(evolucion.estado ?? '').replace(/^./, (letra) => letra.toUpperCase())
        )}
        ${evolucion.actividad?.tipo ? ` · Tras: ${mostrar(evolucion.actividad.tipo)}` : ''}
      </h5>
      <div class="rejilla">
        ${campo('Observaciones', evolucion.observaciones)}
        ${evolucion.recomendaciones ? campo('Recomendaciones', evolucion.recomendaciones) : ''}
        ${evolucion.registrado_por_nombre ? campo('Registrado por', evolucion.registrado_por_nombre) : ''}
      </div>
    </article>
  `;
}

function plantillaAtencion(atencion, indice) {
  const actividades = Array.isArray(atencion.actividades)
    ? atencion.actividades
    : [];

  const recetas = Array.isArray(atencion.recetas)
    ? atencion.recetas
    : [];

  const citas = Array.isArray(atencion.citas) ? atencion.citas : [];
  const evoluciones = Array.isArray(atencion.evoluciones) ? atencion.evoluciones : [];

  return `
    <section class="seccion">
      <h2>
        Atención ${indice + 1}
        - N.º ${mostrar(atencion.atencion_id)}
      </h2>

      <article class="tarjeta">
        <h4>Información general de la atención</h4>

        <div class="rejilla">
          ${objetoComoCampos(atencion, [
            'actividades',
            'recetas',
            'citas',
            'evoluciones',
          ])}
        </div>
      </article>

      <h3>Citas (${citas.length})</h3>

      ${
        citas.length
          ? `
            <table class="tabla">
              <thead>
                <tr><th>N.º</th><th>Fecha y hora</th><th>Estado</th><th>Actividad</th><th>Motivo</th></tr>
              </thead>
              <tbody>${citas.map(plantillaCitaAtencion).join('')}</tbody>
            </table>
          `
          : '<p class="vacio">No hay citas registradas para esta atención.</p>'
      }

      <h3>Actividades (${actividades.length})</h3>

      ${
        actividades.length
          ? actividades
              .map((actividad, indiceActividad) =>
                plantillaActividad(
                  actividad,
                  indiceActividad
                )
              )
              .join('')
          : '<p class="vacio">No hay actividades registradas.</p>'
      }

      <h3>Recetas y medicamentos (${recetas.length})</h3>

      ${
        recetas.length
          ? recetas
              .map((receta, indiceReceta) =>
                plantillaReceta(
                  receta,
                  indiceReceta
                )
              )
              .join('')
          : '<p class="vacio">No hay recetas registradas.</p>'
      }

      <h3>Evoluciones (${evoluciones.length})</h3>

      ${
        evoluciones.length
          ? evoluciones.map(plantillaEvolucion).join('')
          : '<p class="vacio">No hay evoluciones registradas.</p>'
      }
    </section>
  `;
}

/**
 * INFORME PRINCIPAL
 */
export function generarHTMLInformeSeguimiento(informe) {
  if (!informe || typeof informe !== 'object') {
    throw new Error('No se recibieron datos para generar el informe.');
  }

  const mascota = informe.mascota ?? {};
  const propietario = mascota.propietario ?? {};

  const atenciones = Array.isArray(informe.atenciones)
    ? informe.atenciones
    : [];

  const citas = Array.isArray(informe.citas)
    ? informe.citas
    : [];

  const resumen = informe.resumen ?? {};

  const totalActividades = atenciones.reduce(
    (total, atencion) =>
      total + (Array.isArray(atencion.actividades)
        ? atencion.actividades.length
        : 0),
    0
  );

  const totalRecetas = atenciones.reduce(
    (total, atencion) =>
      total + (Array.isArray(atencion.recetas)
        ? atencion.recetas.length
        : 0),
    0
  );

  const nombrePropietario = [
    propietario.nombre,
    propietario.apellido,
    propietario.apellidos,
  ].filter(Boolean).join(' ');

  return `
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />

<title>Informe de seguimiento - PetCare</title>

<style>
  @page {
    size: A4;
    margin: 15mm 13mm 17mm;
  }

  * {
    box-sizing: border-box;
  }

  body {
    font-family: Arial, Helvetica, sans-serif;
    color: #263238;
    font-size: 10px;
    line-height: 1.5;
    margin: 0;
  }

  header {
    border-bottom: 3px solid #16866b;
    padding-bottom: 12px;
    margin-bottom: 18px;
  }

  .marca {
    color: #16866b;
    font-size: 24px;
    font-weight: bold;
    letter-spacing: 1px;
  }

  .subtitulo {
    color: #607d78;
    font-size: 11px;
  }

  h1 {
    font-size: 19px;
    margin: 15px 0 4px;
  }

  h2 {
    color: #126b58;
    font-size: 15px;
    border-bottom: 1px solid #b8d8cf;
    padding-bottom: 6px;
    margin-top: 20px;
  }

  h3 {
    color: #16866b;
    font-size: 12px;
    margin-top: 16px;
  }

  h4 {
    font-size: 11px;
    margin: 0 0 9px;
    color: #285b50;
  }

  h5 {
    font-size: 10px;
    margin: 12px 0 7px;
    color: #285b50;
  }

  .tarjeta {
    border: 1px solid #d7e4df;
    border-radius: 7px;
    padding: 11px;
    margin: 10px 0;
  }

  .subtarjeta {
    border: 1px solid #e0e9e5;
    border-left: 3px solid #16866b;
    border-radius: 5px;
    padding: 10px;
    margin: 9px 0;
  }

  .medicamento {
    background: #f5f8f6;
    padding: 9px;
    border-radius: 5px;
    margin: 7px 0;
  }

  .rejilla {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px 12px;
  }

  .campo {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 3px 0;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .etiqueta {
    color: #71817c;
    font-size: 8px;
    text-transform: uppercase;
    font-weight: bold;
  }

  .valor {
    color: #263238;
    font-size: 10px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .campo-anidado {
    grid-column: 1 / -1;
    border-top: 1px solid #e0e9e5;
    margin-top: 5px;
    padding-top: 5px;
  }

  .ancho-completo {
    width: 100%;
  }

  .elemento-lista {
    border: 1px solid #e0e9e5;
    padding: 8px;
    margin: 6px 0;
    border-radius: 4px;
  }

  .resumen {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
    margin: 12px 0;
  }

  .indicador {
    background: #eef6f2;
    border: 1px solid #d5e8df;
    border-radius: 5px;
    text-align: center;
    padding: 9px 4px;
  }

  .indicador strong {
    display: block;
    font-size: 17px;
    color: #16866b;
  }

  .indicador span {
    font-size: 8px;
    color: #52665f;
  }

  .vacio {
    color: #788781;
    font-style: italic;
  }

  .seccion {
    margin-top: 15px;
  }

  .salto {
    break-before: page;
    page-break-before: always;
  }

  footer {
    margin-top: 22px;
    border-top: 1px solid #d7e4df;
    padding-top: 8px;
    color: #788781;
    font-size: 8px;
    text-align: center;
  }

  @media print {
    body {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .tarjeta,
    .subtarjeta,
    .medicamento,
    .indicador {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    h2, h3, h4, h5 {
      break-after: avoid;
      page-break-after: avoid;
    }

    .campo, .elemento-lista {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .rejilla {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .tabla {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 12px;
    page-break-inside: avoid;
  }

  .tabla th,
  .tabla td {
    border: 1px solid #d9e2e3;
    padding: 5px 6px;
    text-align: left;
    vertical-align: top;
  }

  .tabla th {
    background: #e8f5f1;
    color: #12665e;
    font-size: 9px;
    text-transform: uppercase;
  }
</style>
</head>

<body>

<header>
  <div class="marca">PetCare</div>

  <div class="subtitulo">
    Sistema de seguimiento de atención veterinaria
  </div>

  <h1>Informe completo de seguimiento clínico</h1>

  <div>
    Generado: ${formatearFecha(informe.generado_en)}
  </div>
</header>

<section class="tarjeta">
  <h2>Información de la mascota</h2>

  <div class="rejilla">
    ${objetoComoCampos(mascota, ['propietario'])}
  </div>

  <h3>Información del propietario</h3>

  ${
    Object.keys(propietario).length
      ? `
        <div class="rejilla">
          ${objetoComoCampos(propietario)}
        </div>
      `
      : `
        <p class="vacio">No hay información del propietario.</p>
      `
  }

  ${
    nombrePropietario
      ? `<p><strong>Propietario:</strong> ${escapar(nombrePropietario)}</p>`
      : ''
  }
</section>

<div class="resumen">
  <div class="indicador">
    <strong>${mostrar(resumen.total_atenciones ?? atenciones.length)}</strong>
    <span>Atenciones</span>
  </div>

  <div class="indicador">
    <strong>${mostrar(resumen.total_actividades ?? totalActividades)}</strong>
    <span>Actividades</span>
  </div>

  <div class="indicador">
    <strong>${mostrar(resumen.total_recetas ?? totalRecetas)}</strong>
    <span>Recetas</span>
  </div>

  <div class="indicador">
    <strong>${mostrar(resumen.total_citas ?? citas.length)}</strong>
    <span>Citas</span>
  </div>
</div>

<h2>Historial completo de atenciones (orden cronológico)</h2>

${
  atenciones.length
    ? atenciones
        .map((atencion, indice) =>
          plantillaAtencion(atencion, indice)
        )
        .join('')
    : '<p class="vacio">No existen atenciones registradas.</p>'
}

${
  // Las citas van dentro de su atención. Aquí solo quedan las que
  // no se pudieron vincular a ninguna atención (registros antiguos).
  citas.length
    ? `
      <section class="seccion salto">
        <h2>Citas sin atención vinculada</h2>
        <table class="tabla">
          <thead>
            <tr><th>N.º</th><th>Fecha y hora</th><th>Estado</th><th>Actividad</th><th>Motivo</th></tr>
          </thead>
          <tbody>${citas.map(plantillaCitaAtencion).join('')}</tbody>
        </table>
      </section>
    `
    : ''
}

<footer>
  PetCare - Informe generado por el sistema de seguimiento veterinario.
  La información corresponde a los registros recuperados del sistema.
</footer>

</body>
</html>
  `;
}
