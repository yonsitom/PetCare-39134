/**
 * ============================================================
 * PETCARE - INDICADORES HISTÓRICOS
 * Archivo: src/app/indicadores/paginaPrincipal.jsx
 * ============================================================
 *
 * Vista -> Controlador (cargarIndicadores) -> Servicio -> DAO
 * (función petcare_obtener_indicadores_v1 de Supabase).
 *
 * - Filtro por periodo con calendario (funciona también en web)
 *   y accesos rápidos: este mes, últimos 30 días, este año, todo.
 * - Resumen con los indicadores clave y secciones con barras de
 *   distribución y porcentajes.
 * - Exportar PDF detallado con la solución común
 *   services/reportes/compartirPDF.js (la misma de Seguimiento).
 *   Los errores se muestran con el modal propio (ModalMensaje).
 * ============================================================
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { router } from 'expo-router';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import MenuLateralDerecho from '../../components/layout/MenuLateralDerecho';
import BotonVolver from '../../components/layout/BotonVolver';
import CampoFecha, { formatearFechaCorta } from '../../components/comunes/CampoFecha';

import { cargarIndicadores } from '../../controllers/indicadores/indicadoresControlador';
import { compartirPDF } from '../../services/reportes/compartirPDF';
import { useModalMensaje } from '../../components/comunes/ModalMensaje';
import {
  calcularResumen,
  entradasDesglose,
  generarHTMLIndicadores,
} from '../../utils/pdf/plantillaIndicadores';
import { fechaHoyISO } from '../../utils/agendaCitas';

const C = {
  primario: '#12665E',
  claro: '#E8F5F1',
  fondo: '#F4F7F7',
  titulo: '#153A36',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#E1E9E7',
  verde: '#15803D',
  ambar: '#B45309',
  rojo: '#B42318',
  gris: '#94A3B8',
};

// Paleta para las barras de distribución (tonos de la app).
const PALETA = ['#12665E', '#2A9D8F', '#5FB3A6', '#B45309', '#64748B', '#8E6BBE', '#B42318'];

const num = (valor) => {
  const n = Number(valor ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const etiqueta = (clave) =>
  String(clave ?? '')
    .replace(/_/g, ' ')
    .replace(/^\w/, (l) => l.toUpperCase());

function rangoRapido(tipo) {
  const hoy = new Date();
  const iso = (d) => fechaHoyISO(d);

  if (tipo === 'mes') return [iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), iso(hoy)];
  if (tipo === '30') return [iso(new Date(hoy.getTime() - 29 * 86400000)), iso(hoy)];
  if (tipo === 'anio') return [iso(new Date(hoy.getFullYear(), 0, 1)), iso(hoy)];

  return ['', ''];
}

// ------------------------------------------------------------
// Componentes de presentación
// ------------------------------------------------------------

function Kpi({ titulo, valor, detalle, color = C.primario }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiTitulo}>{titulo}</Text>
      <Text style={[styles.kpiValor, { color }]}>{valor}</Text>
      {detalle ? <Text style={styles.kpiDetalle}>{detalle}</Text> : null}
    </View>
  );
}

function Metricas({ elementos }) {
  return (
    <View style={styles.metricas}>
      {elementos.map(([titulo, valor, color]) => (
        <View key={titulo} style={styles.metrica}>
          <Text style={[styles.metricaValor, color && { color }]}>
            {num(valor).toLocaleString('es-PE')}
          </Text>
          <Text style={styles.metricaTitulo}>{titulo}</Text>
        </View>
      ))}
    </View>
  );
}

function Distribucion({ titulo, datos }) {
  const filas = entradasDesglose(datos).sort((a, b) => b[1] - a[1]);
  const total = filas.reduce((s, [, v]) => s + v, 0);

  if (filas.length === 0) return null;

  return (
    <View style={styles.distribucion}>
      <Text style={styles.distribucionTitulo}>{titulo}</Text>

      {/* Barra apilada */}
      <View style={styles.barraApilada}>
        {filas.map(([nombre, valor], i) =>
          valor > 0 ? (
            <View
              key={nombre}
              style={{ flex: valor, backgroundColor: PALETA[i % PALETA.length] }}
            />
          ) : null
        )}
      </View>

      {filas.map(([nombre, valor], i) => (
        <View key={nombre} style={styles.filaDistribucion}>
          <View style={[styles.punto, { backgroundColor: PALETA[i % PALETA.length] }]} />
          <Text style={styles.nombreDistribucion} numberOfLines={1}>
            {etiqueta(nombre)}
          </Text>
          <Text style={styles.valorDistribucion}>{valor.toLocaleString('es-PE')}</Text>
          <Text style={styles.porcentaje}>
            {total ? `${Math.round((valor / total) * 100)} %` : '—'}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Seccion({ titulo, descripcion, children }) {
  return (
    <View style={styles.seccion}>
      <Text style={styles.seccionTitulo}>{titulo}</Text>
      {descripcion ? <Text style={styles.seccionDescripcion}>{descripcion}</Text> : null}
      {children}
    </View>
  );
}

// ------------------------------------------------------------
// Pantalla
// ------------------------------------------------------------

export default function IndicadoresHistoricos() {
  const [datos, setDatos] = useState(null);
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [rangoActivo, setRangoActivo] = useState('todo');
  const [menuVisible, setMenuVisible] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState('');
  const { mostrar: mostrarMensaje, modal: modalMensaje } = useModalMensaje();

  const avisar = (titulo, mensaje) =>
    mostrarMensaje({ variante: 'error', titulo, mensaje });

  const consultarDatos = useCallback(async (desde, hasta, mostrarCarga = true) => {
    if (mostrarCarga) setCargando(true);
    else setActualizando(true);

    setError('');

    try {
      const resultado = await cargarIndicadores({
        fechaInicio: desde || null,
        fechaFin: hasta || null,
      });

      if (!resultado?.correcto) {
        setDatos(null);
        setError(resultado?.mensaje || 'No fue posible cargar los indicadores.');
        return;
      }

      setDatos(resultado.datos);
    } catch (e) {
      setDatos(null);
      setError(e?.message || 'Ocurrió un error al consultar los indicadores.');
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  useEffect(() => {
    consultarDatos('', '', true);
  }, [consultarDatos]);

  function elegirRapido(tipo) {
    const [desde, hasta] = rangoRapido(tipo);
    setFechaInicio(desde);
    setFechaFin(hasta);
    setRangoActivo(tipo);
    consultarDatos(desde, hasta, true);
  }

  function aplicarFiltros() {
    if (fechaInicio && fechaFin && fechaInicio > fechaFin) {
      avisar('Periodo inválido', 'La fecha de inicio no puede ser posterior a la fecha de fin.');
      return;
    }

    setRangoActivo('personalizado');
    consultarDatos(fechaInicio, fechaFin, true);
  }

  async function exportarPDF() {
    if (!datos) {
      avisar('Sin información', 'Primero deben cargarse los indicadores.');
      return;
    }

    try {
      setExportando(true);

      const html = generarHTMLIndicadores(datos, { fechaInicio, fechaFin });

      await compartirPDF(
        html,
        `Indicadores_${fechaInicio || 'inicio'}_${fechaFin || fechaHoyISO()}`,
        { tituloDialogo: 'Compartir reporte de indicadores' }
      );
    } catch (e) {
      avisar('Error al exportar', e?.message || 'No fue posible generar el reporte PDF.');
    } finally {
      setExportando(false);
    }
  }

  const resumen = useMemo(() => calcularResumen(datos ?? {}), [datos]);
  const at = datos?.atenciones ?? {};
  const ac = datos?.actividades ?? {};
  const se = datos?.seguimiento ?? {};
  const ma = datos?.mascotas ?? {};
  const us = datos?.usuarios ?? {};

  const textoPeriodo =
    fechaInicio || fechaFin
      ? `${formatearFechaCorta(fechaInicio) || 'Inicio'} – ${formatearFechaCorta(fechaFin) || 'Hoy'}`
      : 'Todo el historial';

  return (
    <View style={styles.contenedor}>
      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Administración', ruta: '/administracion/administracion' },
          { etiqueta: 'Indicadores históricos' },
        ]}
        onAbrirMenu={() => setMenuVisible(true)}
      />

      <MenuLateralDerecho visible={menuVisible} onCerrar={() => setMenuVisible(false)} />

      {modalMensaje}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.contenido}
        refreshControl={
          <RefreshControl
            refreshing={actualizando}
            onRefresh={() => consultarDatos(fechaInicio, fechaFin, false)}
            colors={[C.primario]}
          />
        }
      >
        {/* Título */}
        <View style={styles.filaTitulo}>
          <BotonVolver onPress={() => router.replace('/administracion/administracion')} />

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.titulo}>Indicadores históricos</Text>
            <Text style={styles.subtitulo}>Periodo: {textoPeriodo}</Text>
          </View>

          <TouchableOpacity
            style={[styles.botonPDF, (exportando || !datos) && styles.deshabilitado]}
            onPress={exportarPDF}
            disabled={exportando || !datos}
            accessibilityLabel="Exportar reporte detallado en PDF"
          >
            <Text style={styles.textoBotonPDF}>
              {exportando ? 'Generando…' : '⇩ PDF'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filtros */}
        <View style={styles.tarjetaFiltros}>
          <View style={styles.rapidos}>
            {[
              ['todo', 'Todo'],
              ['mes', 'Este mes'],
              ['30', 'Últimos 30 días'],
              ['anio', 'Este año'],
            ].map(([clave, texto]) => (
              <TouchableOpacity
                key={clave}
                style={[styles.chip, rangoActivo === clave && styles.chipActivo]}
                onPress={() => elegirRapido(clave)}
              >
                <Text style={[styles.chipTexto, rangoActivo === clave && styles.chipTextoActivo]}>
                  {texto}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.filaFechas}>
            <CampoFecha
              etiqueta="Desde"
              valor={fechaInicio}
              onCambiar={setFechaInicio}
              fechaMaxima={fechaFin || fechaHoyISO()}
              marcarRango={{ desde: fechaInicio, hasta: fechaFin }}
            />
            <CampoFecha
              etiqueta="Hasta"
              valor={fechaFin}
              onCambiar={setFechaFin}
              fechaMaxima={fechaHoyISO()}
              marcarRango={{ desde: fechaInicio, hasta: fechaFin }}
            />
          </View>

          <TouchableOpacity style={styles.botonAplicar} onPress={aplicarFiltros}>
            <Text style={styles.textoAplicar}>Aplicar periodo</Text>
          </TouchableOpacity>
        </View>

        {cargando ? (
          <View style={styles.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={styles.secundario}>Calculando indicadores...</Text>
          </View>
        ) : error ? (
          <View style={styles.tarjetaError}>
            <Text style={styles.errorTitulo}>No se pudieron cargar los indicadores</Text>
            <Text style={styles.secundario}>{error}</Text>
            <TouchableOpacity
              style={styles.botonAplicar}
              onPress={() => consultarDatos(fechaInicio, fechaFin, true)}
            >
              <Text style={styles.textoAplicar}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : datos ? (
          <>
            {/* Resumen */}
            <View style={styles.kpis}>
              <Kpi titulo="Atenciones" valor={resumen.atenciones} detalle={resumen.finalizacion === null ? null : `${resumen.finalizacion} % finalizadas`} />
              <Kpi titulo="Actividades" valor={resumen.actividades} detalle={`${resumen.pendientes} pendientes`} />
              <Kpi
                titulo="Cumplimiento"
                valor={resumen.cumplimiento === null ? '—' : `${resumen.cumplimiento} %`}
                detalle="Completadas / cerradas"
                color={resumen.cumplimiento !== null && resumen.cumplimiento < 70 ? C.ambar : C.verde}
              />
              <Kpi titulo="Vencidas" valor={resumen.vencidas} detalle={`${resumen.porVencer} por vencer`} color={resumen.vencidas > 0 ? C.rojo : C.primario} />
            </View>

            <Seccion titulo="Atenciones" descripcion="Atenciones veterinarias registradas.">
              <Metricas elementos={[['Total', at.total], ['Activas', at.activas, C.primario], ['Finalizadas', at.finalizadas, C.verde]]} />
              <Distribucion titulo="Por estado" datos={at.por_estado} />
            </Seccion>

            <Seccion titulo="Actividades" descripcion="Estado y tipo de las actividades.">
              <Metricas
                elementos={[
                  ['Total', ac.total],
                  ['Pendientes', ac.pendientes, C.ambar],
                  ['Completadas', ac.completadas, C.verde],
                  ['No realizadas', ac.no_realizadas, C.rojo],
                ]}
              />
              <Distribucion titulo="Por tipo" datos={ac.por_tipo} />
              <Distribucion titulo="Por estado" datos={ac.por_estado} />
            </Seccion>

            <Seccion titulo="Seguimiento" descripcion="Cumplimiento de fechas.">
              <Metricas
                elementos={[
                  ['Pendientes', se.pendientes, C.ambar],
                  ['Completadas', se.completadas, C.verde],
                  ['Vencidas', se.vencidas, C.rojo],
                  ['Por vencer', se.por_vencer, C.ambar],
                ]}
              />
            </Seccion>

            <View style={styles.dosColumnas}>
              <Seccion titulo="Mascotas" descripcion="Registro de pacientes.">
                <Metricas elementos={[['Total', ma.total], ['Activas', ma.activas, C.verde], ['Inactivas', ma.inactivas, C.gris]]} />
                <Distribucion titulo="Por especie" datos={ma.por_especie} />
              </Seccion>

              <Seccion titulo="Usuarios" descripcion="Personal con acceso.">
                <Metricas elementos={[['Total', us.total], ['Activos', us.activos, C.verde], ['Inactivos', us.inactivos, C.gris]]} />
                <Distribucion titulo="Por rol" datos={us.por_rol} />
              </Seccion>
            </View>

            <Text style={styles.nota}>
              El PDF incluye todas estas cifras con su detalle y porcentajes. En la web, elige «Guardar como PDF» en el diálogo de impresión.
            </Text>
          </>
        ) : (
          <View style={styles.tarjetaError}>
            <Text style={styles.secundario}>No hay información para el periodo elegido.</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: C.fondo },
  scroll: { flex: 1, minHeight: 0 },
  contenido: { padding: 18, paddingBottom: 40, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 14 },
  titulo: { color: C.titulo, fontSize: 23, fontWeight: '800' },
  subtitulo: { color: C.secundario, fontSize: 12, marginTop: 3 },
  botonPDF: { backgroundColor: C.primario, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  textoBotonPDF: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  deshabilitado: { opacity: 0.55 },
  tarjetaFiltros: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: C.borde, padding: 14, marginBottom: 14 },
  rapidos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: C.borde, backgroundColor: '#FFFFFF' },
  chipActivo: { backgroundColor: C.primario, borderColor: C.primario },
  chipTexto: { color: C.texto, fontSize: 12.5, fontWeight: '600' },
  chipTextoActivo: { color: '#FFFFFF', fontWeight: '800' },
  filaFechas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  botonAplicar: { marginTop: 12, backgroundColor: C.claro, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  textoAplicar: { color: C.primario, fontWeight: '800' },
  centrado: { alignItems: 'center', gap: 10, paddingVertical: 40 },
  secundario: { color: C.secundario, fontSize: 13, textAlign: 'center' },
  tarjetaError: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: C.borde, padding: 18, alignItems: 'center', gap: 6 },
  errorTitulo: { color: C.rojo, fontWeight: '800', fontSize: 15 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 6 },
  kpi: { flexGrow: 1, flexBasis: 150, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: C.borde, padding: 14 },
  kpiTitulo: { color: C.secundario, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  kpiValor: { fontSize: 28, fontWeight: '800', marginTop: 4 },
  kpiDetalle: { color: C.secundario, fontSize: 12, marginTop: 2 },
  seccion: { flexGrow: 1, flexBasis: 300, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: C.borde, padding: 16, marginTop: 12 },
  seccionTitulo: { color: C.titulo, fontSize: 16, fontWeight: '800' },
  seccionDescripcion: { color: C.secundario, fontSize: 12, marginTop: 2, marginBottom: 10 },
  metricas: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 12, backgroundColor: C.fondo, paddingVertical: 10 },
  metrica: { flexGrow: 1, flexBasis: 70, alignItems: 'center', paddingVertical: 4 },
  metricaValor: { color: C.texto, fontSize: 20, fontWeight: '800' },
  metricaTitulo: { color: C.secundario, fontSize: 11, marginTop: 2 },
  distribucion: { marginTop: 14 },
  distribucionTitulo: { color: C.texto, fontSize: 12.5, fontWeight: '800', marginBottom: 8 },
  barraApilada: { flexDirection: 'row', height: 10, borderRadius: 6, overflow: 'hidden', backgroundColor: '#EEF2F1', marginBottom: 8 },
  filaDistribucion: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, gap: 8 },
  punto: { width: 9, height: 9, borderRadius: 5 },
  nombreDistribucion: { flex: 1, color: C.texto, fontSize: 13 },
  valorDistribucion: { color: C.texto, fontSize: 13, fontWeight: '800', minWidth: 36, textAlign: 'right' },
  porcentaje: { color: C.secundario, fontSize: 12, minWidth: 42, textAlign: 'right' },
  dosColumnas: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  nota: { color: C.secundario, fontSize: 12, textAlign: 'center', marginTop: 16 },
});
