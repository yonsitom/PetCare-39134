
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { supabase } from '../../services/supabase';
import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import { consultarMedicamentos } from '../../services/administracion/medicamentosService';
import BotonVolver from '../../components/layout/BotonVolver';

// RF52 — Catálogo de medicamentos.
// MVC: esta pantalla gestiona la interfaz y las acciones del usuario.
// Servicio: consulta los medicamentos mediante la capa de servicios.
// DAO: el acceso a la tabla medicamentos permanece en el DAO.
// Seguridad: solo usuarios activos con rol autorizado pueden consultar;
// únicamente el Administrador activo puede registrar nuevos medicamentos.

// Filtros en una sola línea, en este orden.
const FILTROS = ['Todos', 'Activos', 'Inactivos'];

export default function MedicamentosAdmin() {
  const [medicamentos, setMedicamentos] = useState([]);
  const [filtro, setFiltro] = useState('Todos');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [esAdministrador, setEsAdministrador] = useState(false);

  // RF52 — Verificar sesión, rol y estado de la cuenta.
  const cargarMedicamentos = useCallback(async () => {
    setCargando(true);
    setError('');
    setEsAdministrador(false);

    try {
      const { data: sesionData, error: sesionError } =
        await supabase.auth.getSession();

      if (sesionError) throw sesionError;

      const usuario = sesionData?.session?.user;

      if (!usuario) {
        router.replace('/');
        return;
      }

      const { data: perfil, error: perfilError } = await supabase
        .from('perfiles')
        .select('rol, estado_cuenta')
        .eq('perfil_id', usuario.id)
        .maybeSingle();

      if (perfilError) throw perfilError;

      if (
        !perfil ||
        perfil.estado_cuenta !== 'Activo' ||
        !['Administrador', 'Asistente'].includes(perfil.rol)
      ) {
        router.replace('/');
        return;
      }

      setEsAdministrador(perfil.rol === 'Administrador');

      const datos = await consultarMedicamentos({
        incluirInactivos: true,
      });

      setMedicamentos(Array.isArray(datos) ? datos : []);
    } catch (e) {
      setError(
        e?.message || 'No se pudo cargar el catálogo de medicamentos.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarMedicamentos();
    }, [cargarMedicamentos])
  );

  // RF52 — Filtrar por estado y por nombre, concentración o categoría.
  const medicamentosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase();

    return medicamentos.filter((medicamento) => {
      const activo = medicamento.activo === true;

      const coincideFiltro =
        filtro === 'Todos' ||
        (filtro === 'Activos' && activo) ||
        (filtro === 'Inactivos' && !activo);

      const coincideBusqueda =
        !texto ||
        [
          medicamento.nombre_medicamento,
          medicamento.concentracion,
          medicamento.categoria,
        ].some((valor) =>
          String(valor ?? '').toLocaleLowerCase().includes(texto)
        );

      return coincideFiltro && coincideBusqueda;
    });
  }, [medicamentos, filtro, busqueda]);

  // RF52 — Abrir el detalle del medicamento seleccionado.
  const abrirDetalle = (medicamento) => {
    router.push({
      pathname: '/medicamentosAdmin/detalleMedicamento',
      params: {
        id: String(medicamento.medicamento_id),
      },
    });
  };

  // RF de administración de medicamentos — Abrir el formulario de registro.
  const abrirRegistro = () => {
    if (!esAdministrador) {
      Alert.alert(
        'Acceso restringido',
        'Solo un administrador activo puede registrar medicamentos.'
      );
      return;
    }

    router.push('/medicamentosAdmin/registrarMedicamento');
  };

  // Pantallas angostas: chips más compactos antes que saltar de línea.
  const { width: anchoPantalla } = useWindowDimensions();
  const chipsCompactos = anchoPantalla < 360;

  return (
    <SafeAreaView style={estilos.contenedor}>
      <StatusBar barStyle="light-content" backgroundColor="#12665E" />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Administración', ruta: '/administracion/administracion' },
          { etiqueta: 'Medicamentos' },
        ]}
      />

      {/* El ScrollView ocupa el alto disponible (flex: 1 + minHeight: 0).
          Antes estaba dentro de una fila (flexDirection: 'row') que en
          web crecía con el contenido y la barra vertical no aparecía. */}
      <ScrollView
        style={estilos.areaContenido}
        contentContainerStyle={estilos.contenidoScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        {/* Encabezado */}
        <View style={estilos.encabezadoPagina}>
          <BotonVolver onPress={() => router.replace('/administracion/administracion')} />

          <View style={estilos.titulos}>
            <Text style={estilos.titulo}>Medicamentos</Text>
            <Text style={estilos.subtitulo}>
              Catálogo de medicamentos y vacunas.
            </Text>
          </View>

          {esAdministrador && (
            <TouchableOpacity
              style={estilos.botonNuevo}
              onPress={abrirRegistro}
              accessibilityRole="button"
              accessibilityLabel="Registrar nuevo medicamento"
              activeOpacity={0.8}
            >
              <Text style={estilos.textoBotonNuevo}>+ Nuevo</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Búsqueda */}
        <View style={estilos.busquedaContenedor}>
          <Text style={estilos.iconoBusqueda}>⌕</Text>
          <TextInput
            style={estilos.busqueda}
            placeholder="Buscar por nombre, concentración o categoría"
            placeholderTextColor="#8A9693"
            value={busqueda}
            onChangeText={setBusqueda}
            accessibilityLabel="Buscar medicamentos"
            returnKeyType="search"
          />
          {busqueda.length > 0 && (
            <TouchableOpacity onPress={() => setBusqueda('')} accessibilityLabel="Limpiar búsqueda">
              <Text style={estilos.limpiar}>×</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Filtros: una sola línea, chips del mismo alto */}
        <View style={estilos.filaFiltros}>
          {FILTROS.map((opcion) => {
            const seleccionado = filtro === opcion;

            return (
              <TouchableOpacity
                key={opcion}
                style={[
                  estilos.botonFiltro,
                  chipsCompactos && estilos.botonFiltroCompacto,
                  seleccionado && estilos.botonFiltroSeleccionado,
                ]}
                onPress={() => setFiltro(opcion)}
                accessibilityRole="button"
                accessibilityState={{ selected: seleccionado }}
              >
                <Text
                  style={[
                    estilos.textoFiltro,
                    chipsCompactos && estilos.textoFiltroCompacto,
                    seleccionado && estilos.textoFiltroSeleccionado,
                  ]}
                  numberOfLines={1}
                >
                  {opcion}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Estados de carga, error y resultados */}
        {cargando ? (
          <View style={estilos.estadoCarga}>
            <ActivityIndicator size="large" color="#12665E" />
            <Text style={estilos.textoEstado}>Cargando medicamentos...</Text>
          </View>
        ) : error ? (
          <View style={estilos.tarjetaEstado}>
            <Text style={estilos.tituloEstado}>No se pudo cargar el catálogo</Text>
            <Text style={estilos.mensajeEstado}>{error}</Text>
            <TouchableOpacity style={estilos.botonReintentar} onPress={cargarMedicamentos} accessibilityRole="button">
              <Text style={estilos.textoReintentar}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : medicamentosFiltrados.length === 0 ? (
          <View style={estilos.tarjetaEstado}>
            <Text style={estilos.iconoVacio}>💊</Text>
            <Text style={estilos.tituloEstado}>No se encontraron medicamentos</Text>
            <Text style={estilos.mensajeEstado}>
              {medicamentos.length === 0
                ? 'Todavía no hay medicamentos registrados.'
                : 'Prueba con otro término de búsqueda o cambia el filtro.'}
            </Text>
            {esAdministrador && (
              <TouchableOpacity style={estilos.botonReintentar} onPress={abrirRegistro} accessibilityRole="button">
                <Text style={estilos.textoReintentar}>+ Registrar medicamento</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <>
            <Text style={estilos.resultado}>
              {medicamentosFiltrados.length}{' '}
              {medicamentosFiltrados.length === 1 ? 'resultado' : 'resultados'}
            </Text>

            <View style={estilos.lista}>
              {medicamentosFiltrados.map((item) => {
                const activo = item.activo === true;
                const esVacuna = String(item.categoria ?? '').toLowerCase().startsWith('vacun');

                return (
                  <TouchableOpacity
                    key={String(item.medicamento_id)}
                    style={estilos.tarjetaMedicamento}
                    onPress={() => abrirDetalle(item)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver detalle de ${item.nombre_medicamento}`}
                  >
                    <View style={[estilos.iconoMedicamento, esVacuna && estilos.iconoVacuna]}>
                      <Text style={estilos.iconoTexto}>{esVacuna ? '💉' : '💊'}</Text>
                    </View>

                    <View style={estilos.informacionMedicamento}>
                      <Text style={estilos.nombreMedicamento} numberOfLines={1}>
                        {item.nombre_medicamento}
                      </Text>
                      <Text style={estilos.detalleMedicamento} numberOfLines={1}>
                        {[item.categoria || 'Medicamento', item.concentracion]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>

                    <View style={[estilos.etiquetaEstado, activo ? estilos.estadoActivo : estilos.estadoInactivo]}>
                      <View style={[estilos.puntoEstado, { backgroundColor: activo ? '#15803D' : '#B42318' }]} />
                      <Text style={[estilos.textoEstadoEtiqueta, activo ? estilos.textoActivo : estilos.textoInactivo]}>
                        {activo ? 'Activo' : 'Desactivado'}
                      </Text>
                    </View>

                    <Text style={estilos.chevron}>›</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: '#F4F7F7' },
  areaContenido: { flex: 1, minHeight: 0 },
  contenidoScroll: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 36,
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
  },
  encabezadoPagina: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 10 },
  botonVolver: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE6E4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flechaVolver: { color: '#12665E', fontSize: 32, lineHeight: 34, marginTop: -4 },
  titulos: { flex: 1, minWidth: 0 },
  titulo: { color: '#153A36', fontSize: 23, fontWeight: '800' },
  subtitulo: { color: '#64748B', fontSize: 12, marginTop: 3 },
  botonNuevo: { backgroundColor: '#12665E', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  textoBotonNuevo: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  busquedaContenedor: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E9E7',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  iconoBusqueda: { color: '#64748B', fontSize: 20, marginRight: 8 },
  busqueda: { flex: 1, minWidth: 0, color: '#203432', fontSize: 14, paddingVertical: 10 },
  limpiar: { color: '#64748B', fontSize: 22, paddingHorizontal: 4 },
  filaFiltros: { flexDirection: 'row', flexWrap: 'nowrap', gap: 8, marginTop: 12, marginBottom: 6 },
  botonFiltro: {
    flex: 1,
    minWidth: 0,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1E9E7',
  },
  botonFiltroSeleccionado: { backgroundColor: '#12665E', borderColor: '#12665E' },
  botonFiltroCompacto: { height: 32, paddingHorizontal: 6 },
  textoFiltro: { color: '#203432', fontSize: 13, fontWeight: '600' },
  textoFiltroCompacto: { fontSize: 11 },
  textoFiltroSeleccionado: { color: '#FFFFFF', fontWeight: '800' },
  resultado: { color: '#64748B', fontSize: 12, marginTop: 8, marginBottom: 8 },
  estadoCarga: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  textoEstado: { color: '#64748B', fontSize: 13 },
  tarjetaEstado: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    padding: 22,
    alignItems: 'center',
    marginTop: 14,
  },
  iconoVacio: { fontSize: 30, marginBottom: 6 },
  tituloEstado: { color: '#153A36', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  mensajeEstado: { color: '#64748B', fontSize: 13, textAlign: 'center', marginTop: 6 },
  botonReintentar: { marginTop: 14, backgroundColor: '#12665E', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  textoReintentar: { color: '#FFFFFF', fontWeight: '800' },
  lista: { gap: 10 },
  tarjetaMedicamento: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1E9E7',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
  },
  iconoMedicamento: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E8F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoVacuna: { backgroundColor: '#EEF2FF' },
  iconoTexto: { fontSize: 20 },
  informacionMedicamento: { flex: 1, minWidth: 0 },
  nombreMedicamento: { color: '#203432', fontSize: 15, fontWeight: '800' },
  detalleMedicamento: { color: '#64748B', fontSize: 12, marginTop: 3 },
  etiquetaEstado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  estadoActivo: { backgroundColor: '#E7F6EC' },
  estadoInactivo: { backgroundColor: '#FEE4E2' },
  puntoEstado: { width: 6, height: 6, borderRadius: 3 },
  textoEstadoEtiqueta: { fontSize: 11, fontWeight: '800' },
  textoActivo: { color: '#15803D' },
  textoInactivo: { color: '#B42318' },
  chevron: { color: '#9AA9A6', fontSize: 22 },
});
