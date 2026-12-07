/**
 * ============================================================
 * PETCARE - PLANTILLA PDF DE INDICADORES HISTÓRICOS (detallada)
 * ============================================================
 *
 * Genera el HTML del reporte a partir de lo que devuelve la
 * función petcare_obtener_indicadores_v1. Es "dirigida por datos":
 * además de las secciones conocidas (atenciones, actividades,
 * seguimiento, mascotas, usuarios), incluye CUALQUIER otro dato
 * que devuelva la función, para que el PDF muestre toda la
 * información aunque la función crezca.
 *
 * Cada tabla trae cantidad y porcentaje sobre el total.
 * ============================================================
 */

const num = (valor) => {
  const n = Number(valor ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const esc = (valor) =>
  String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Solo la primera letra de cada palabra (separadas por espacio):
// \b\w fallaba con tildes ("VacunacióN").
const etiqueta = (clave) =>
  String(clave ?? '')
    .replace(/_/g, ' ')
    .split(' ')
    .map((palabra) => (palabra ? palabra[0].toUpperCase() + palabra.slice(1) : palabra))
    .join(' ');

const pct = (parte, total) =>
  total > 0 ? `${((num(parte) / total) * 100).toFixed(1)} %` : '—';

const fechaLegible = (iso) => {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : 'Todo el historial';
};

/** Convierte un desglose (objeto o arreglo) en [[nombre, cantidad]]. */
export function entradasDesglose(valor) {
  if (!valor) return [];

  if (Array.isArray(valor)) {
    return valor.map((item, i) =>
      item && typeof item === 'object'
        ? [
            item.nombre ?? item.rol ?? item.estado ?? item.tipo ?? item.especie ?? `Elemento ${i + 1}`,
            num(item.total ?? item.cantidad ?? item.valor),
          ]
        : [`Elemento ${i + 1}`, num(item)]
    );
  }

  if (typeof valor === 'object') {
    return Object.entries(valor).map(([k, v]) => [k, num(v)]);
  }

  return [];
}

const SECCIONES = [
  { clave: 'atenciones', titulo: 'Atenciones', descripcion: 'Atenciones veterinarias registradas en el periodo.' },
  { clave: 'actividades', titulo: 'Actividades', descripcion: 'Actividades de las atenciones por estado y tipo.' },
  { clave: 'seguimiento', titulo: 'Seguimiento', descripcion: 'Cumplimiento de actividades y fechas.' },
  { clave: 'mascotas', titulo: 'Mascotas', descripcion: 'Mascotas registradas y su distribución.' },
  { clave: 'usuarios', titulo: 'Usuarios', descripcion: 'Cuentas del personal y sus roles.' },
];

/** Indicadores clave calculados (también los usa la pantalla). */
export function calcularResumen(datos = {}) {
  const at = datos.atenciones ?? {};
  const ac = datos.actividades ?? {};
  const se = datos.seguimiento ?? {};
  const ma = datos.mascotas ?? {};

  const cerradas = num(ac.completadas) + num(ac.no_realizadas);

  return {
    atenciones: num(at.total),
    actividades: num(ac.total),
    cumplimiento: cerradas > 0 ? Math.round((num(ac.completadas) / cerradas) * 100) : null,
    pendientes: num(ac.pendientes ?? se.pendientes),
    vencidas: num(se.vencidas),
    porVencer: num(se.por_vencer),
    mascotasActivas: num(ma.activas),
    finalizacion: num(at.total) > 0 ? Math.round((num(at.finalizadas) / num(at.total)) * 100) : null,
  };
}

function tablaValores(objeto) {
  const escalares = Object.entries(objeto).filter(
    ([, v]) => v === null || ['number', 'string', 'boolean'].includes(typeof v)
  );

  if (escalares.length === 0) return '';

  const total = num(objeto.total);

  return `
    <table>
      <thead><tr><th>Indicador</th><th class="n">Valor</th><th class="n">% del total</th></tr></thead>
      <tbody>
        ${escalares
          .map(
            ([k, v]) => `
          <tr>
            <td>${esc(etiqueta(k))}</td>
            <td class="n">${typeof v === 'number' ? num(v).toLocaleString('es-PE') : esc(v)}</td>
            <td class="n">${k === 'total' || typeof v !== 'number' ? '—' : pct(v, total)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function tablaDesglose(titulo, valor) {
  const filas = entradasDesglose(valor).sort((a, b) => b[1] - a[1]);
  const total = filas.reduce((s, [, v]) => s + v, 0);

  return `
    <div class="bloque">
    <h3>${esc(titulo)}</h3>
    <table>
      <thead><tr><th>Descripción</th><th class="n">Cantidad</th><th class="n">%</th><th class="barra-col"></th></tr></thead>
      <tbody>
        ${
          filas.length
            ? filas
                .map(
                  ([k, v]) => `
          <tr>
            <td>${esc(etiqueta(k))}</td>
            <td class="n">${v.toLocaleString('es-PE')}</td>
            <td class="n">${pct(v, total)}</td>
            <td class="barra-col"><div class="barra"><span style="width:${total ? (v / total) * 100 : 0}%"></span></div></td>
          </tr>`
                )
                .join('')
            : '<tr><td colspan="4" class="vacio">Sin datos en el periodo.</td></tr>'
        }
      </tbody>
      <tfoot><tr><td>Total</td><td class="n">${total.toLocaleString('es-PE')}</td><td class="n">${total ? '100 %' : '—'}</td><td></td></tr></tfoot>
    </table>
    </div>`;
}

function seccion(numero, titulo, descripcion, objeto) {
  const datos = objeto && typeof objeto === 'object' ? objeto : {};
  const desgloses = Object.entries(datos).filter(
    ([, v]) => v && typeof v === 'object'
  );

  return `
    <section class="seccion">
      <div class="seccion-cab">
        <span class="seccion-num">${String(numero).padStart(2, '0')}</span>
        <div>
          <h2>${esc(titulo)}</h2>
          <p>${esc(descripcion)}</p>
        </div>
      </div>
      ${tablaValores(datos) || '<p class="vacio">Sin indicadores en el periodo.</p>'}
      ${desgloses.map(([k, v]) => tablaDesglose(`${titulo} por ${etiqueta(k).replace(/^Por /i, '').toLowerCase()}`, v)).join('')}
    </section>`;
}

export function generarHTMLIndicadores(datos = {}, { fechaInicio, fechaFin, generadoPor } = {}) {
  const inicio = datos?.filtros?.fecha_inicio || fechaInicio;
  const fin = datos?.filtros?.fecha_fin || fechaFin;
  const r = calcularResumen(datos);
  const ahora = new Date();
  const generado = ahora.toLocaleString('es-PE', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const conocidas = new Set([...SECCIONES.map((s) => s.clave), 'filtros']);
  const otras = Object.entries(datos ?? {}).filter(
    ([k, v]) => !conocidas.has(k) && v && typeof v === 'object'
  );

  const kpis = [
    ['Atenciones', r.atenciones],
    ['Actividades', r.actividades],
    ['Cumplimiento', r.cumplimiento === null ? '—' : `${r.cumplimiento} %`],
    ['Pendientes', r.pendientes],
    ['Vencidas', r.vencidas],
    ['Mascotas activas', r.mascotasActivas],
  ];

  let n = 0;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Indicadores PetCare ${esc(fechaLegible(inicio))} - ${esc(fechaLegible(fin))}</title>
<style>
  @page { size: A4; margin: 16mm 14mm 18mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #203432; font-size: 11px; margin: 0; }
  .cab { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #12665E; padding-bottom: 10px; }
  .marca { color: #12665E; font-size: 22px; font-weight: 800; letter-spacing: .5px; }
  .sub { color: #64748B; font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; }
  .meta { text-align: right; color: #64748B; font-size: 10px; line-height: 1.5; }
  h1 { font-size: 20px; margin: 18px 0 4px; color: #153A36; }
  .periodo { color: #64748B; margin-bottom: 14px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 18px; }
  .kpi { border: 1px solid #E1E9E7; border-radius: 10px; padding: 10px 12px; background: #F8FBFA; }
  .kpi span { display: block; color: #64748B; font-size: 9.5px; text-transform: uppercase; letter-spacing: .6px; }
  .kpi strong { display: block; color: #12665E; font-size: 20px; margin-top: 3px; }
  .seccion { margin-top: 16px; page-break-inside: auto; }
  .seccion-cab { display: flex; gap: 10px; align-items: center; margin-bottom: 8px; }
  .seccion-num { background: #12665E; color: #fff; font-weight: 800; border-radius: 8px; padding: 6px 8px; font-size: 12px; }
  h2 { margin: 0; font-size: 15px; color: #153A36; }
  .seccion-cab p { margin: 2px 0 0; color: #64748B; }
  h3 { font-size: 12px; color: #12665E; margin: 12px 0 6px; page-break-after: avoid; }
  .bloque, .seccion-cab { page-break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; page-break-inside: avoid; }
  th { background: #E8F5F1; color: #12665E; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .4px; padding: 6px 8px; }
  td { border-bottom: 1px solid #EEF2F1; padding: 6px 8px; }
  tfoot td { font-weight: 800; border-top: 2px solid #D0E2DE; border-bottom: 0; }
  .n { text-align: right; white-space: nowrap; }
  .barra-col { width: 28%; }
  .barra { height: 7px; background: #EEF2F1; border-radius: 4px; overflow: hidden; }
  .barra span { display: block; height: 100%; background: #12665E; }
  .vacio { color: #94A3B8; font-style: italic; }
  .nota { margin-top: 18px; padding: 10px 12px; border-left: 3px solid #12665E; background: #F4F7F7; color: #475569; }
  .pie { margin-top: 22px; border-top: 1px solid #E1E9E7; padding-top: 8px; color: #94A3B8; font-size: 9px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="cab">
    <div>
      <div class="marca">PetCare</div>
      <div class="sub">Centro Veterinario del Sur E.I.R.L.</div>
    </div>
    <div class="meta">
      Generado: ${esc(generado)}<br />
      ${generadoPor ? `Por: ${esc(generadoPor)}<br />` : ''}
      Documento: Indicadores históricos
    </div>
  </div>

  <h1>Reporte detallado de indicadores</h1>
  <div class="periodo">Periodo: <strong>${esc(fechaLegible(inicio))}</strong> al <strong>${esc(fechaLegible(fin))}</strong></div>

  <div class="kpis">
    ${kpis.map(([t, v]) => `<div class="kpi"><span>${esc(t)}</span><strong>${esc(v)}</strong></div>`).join('')}
  </div>

  ${SECCIONES.map((s) => seccion(++n, s.titulo, s.descripcion, datos?.[s.clave])).join('')}
  ${otras.map(([k, v]) => seccion(++n, etiqueta(k), 'Información adicional devuelta por el sistema.', v)).join('')}

  <div class="nota">
    <strong>Cómo leer este reporte.</strong> El cumplimiento es el porcentaje de
    actividades completadas sobre las ya cerradas (completadas + no realizadas).
    Los porcentajes de cada tabla se calculan sobre el total de esa misma tabla.
  </div>

  <div class="pie">
    <span>PetCare · Sistema de gestión veterinaria</span>
    <span>Reporte generado automáticamente</span>
  </div>
</body>
</html>`;
}
