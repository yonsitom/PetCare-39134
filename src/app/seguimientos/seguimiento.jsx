
/**
 * ============================================================
 * PETCARE - SEGUIMIENTO (1/3): BUSCAR MASCOTA
 * ============================================================
 *
 * Flujo del módulo (3 pantallas):
 *   1. Buscar mascota                    (esta pantalla)
 *   2. Historial de la mascota           /seguimiento/mascota
 *   3. Detalle de atención (pestañas)    /seguimiento/detalle
 *
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 * ============================================================
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';

import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { router, useFocusEffect } from 'expo-router';

import { listarMascotasSeguimientoControlador } from '../../controllers/seguimiento/seguimientoDetalleControlador';

import EncabezadoPetCare from '../../components/layout/EncabezadoPetCare';
import BotonVolver from '../../components/layout/BotonVolver';
import {
  C,
  es,
  etiquetaHC,
  texto,
} from '../../components/seguimiento/elementosSeguimiento';

// Normaliza el texto para facilitar las búsquedas.
function normalizar(valor) {
  return texto(valor)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

// Obtiene la inicial del nombre de la mascota.
function obtenerInicial(nombre) {
  return nombre?.trim()?.charAt(0)?.toUpperCase() || '?';
}

// Obtiene el nombre del propietario si viene incluido
// en los datos entregados por el controlador.
function nombrePropietario(mascota) {
  const propietario = mascota?.propietarios || mascota?.propietario;

  if (!propietario) return 'No registrado';

  if (typeof propietario === 'string') {
    return propietario.trim() || 'No registrado';
  }

  return [
    propietario.nombre,
    propietario.apellido,
  ]
    .filter(Boolean)
    .join(' ')
    .trim() || propietario.nombre_completo || 'No registrado';
}

export default function SeguimientoMascotas() {
  const [mascotas, setMascotas] = useState([]);
  const [termino, setTermino] = useState('');
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const yaCargo = useRef(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (silencioso) setActualizando(true);
    else setCargando(true);

    setError('');

    try {
      const lista = await listarMascotasSeguimientoControlador();
      setMascotas(Array.isArray(lista) ? lista : []);
    } catch (e) {
      setError(e?.message || 'No se pudo cargar la lista de mascotas.');
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar(yaCargo.current);
      yaCargo.current = true;
    }, [cargar])
  );

  // Búsqueda por nombre o número de historia clínica.
  const visibles = useMemo(() => {
    const busqueda = normalizar(termino);

    if (!busqueda) return mascotas;

    return mascotas.filter((mascota) =>
      [mascota.nombre, mascota.numero_historia].some((valor) =>
        normalizar(valor).includes(busqueda)
      )
    );
  }, [mascotas, termino]);

  // Abre el historial de la mascota seleccionada.
  const abrirMascota = (mascota) =>
    router.push({
      pathname: '/seguimiento/mascota',
      params: { numeroHistoria: String(mascota.numero_historia) },
    });

  const volver = () => (
    router.canGoBack() ? router.back() : router.replace('/inicio')
  );

  // Encabezado visual de la lista.
  const encabezadoLista = (
    <View>
      <View style={s.tituloContenedor}>
        <BotonVolver onPress={volver} />

        <Text style={s.titulo}>Seguimiento</Text>
      </View>

      <Text style={s.subtitulo}>
        Consulta las atenciones, actividades pendientes y citas programadas de cada mascota.
      </Text>

      <View style={s.buscador}>
        <Text style={s.iconoBuscar}>⌕</Text>

        <TextInput
          style={s.input}
          value={termino}
          onChangeText={setTermino}
          placeholder="Buscar por nombre o historia clínica..."
          placeholderTextColor="#8A9996"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Buscar mascota por nombre o número de historia"
        />

        {termino.length > 0 && (
          <TouchableOpacity
            onPress={() => setTermino('')}
            accessibilityRole="button"
            accessibilityLabel="Limpiar búsqueda"
            style={s.botonLimpiar}
          >
            <Text style={s.limpiar}>×</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={s.cantidad}>
        {mascotas.length}{' '}
        {mascotas.length === 1
          ? 'mascota registrada'
          : 'mascotas registradas'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={es.pantalla}>
      <StatusBar barStyle="dark-content" backgroundColor={C.blanco} />

      <EncabezadoPetCare
        migas={[
          { etiqueta: 'Inicio', ruta: '/inicio' },
          { etiqueta: 'Seguimiento' },
        ]}
      />

      {cargando ? (
        <View style={es.contenido}>
          {encabezadoLista}

          <View style={es.centrado}>
            <ActivityIndicator size="large" color={C.primario} />
            <Text style={es.secundario}>Cargando mascotas...</Text>
          </View>
        </View>
      ) : (
        <FlatList
          style={es.scroll}
          contentContainerStyle={es.contenido}
          data={error ? [] : visibles}
          keyExtractor={(item) => String(item.numero_historia)}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={encabezadoLista}
          refreshControl={
            <RefreshControl
              refreshing={actualizando}
              onRefresh={() => cargar(true)}
              colors={[C.primario]}
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[es.tarjeta, s.tarjeta]}
              onPress={() => abrirMascota(item)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Ver historial de ${item.nombre}`}
            >
              <View style={s.avatar}>
                <Text style={s.inicial}>
                  {obtenerInicial(item.nombre)}
                </Text>
              </View>

              <View style={s.datos}>
                <Text style={s.nombre} numberOfLines={1}>
                  {item.nombre || 'Sin nombre'}
                </Text>

                <Text style={s.detalle} numberOfLines={1}>
                  {[item.especie, item.raza].filter(Boolean).join(' · ') ||
                    'Especie no registrada'}
                </Text>

                <Text style={s.historia} numberOfLines={1}>
                  Historia clínica: {etiquetaHC(item.numero_historia)}
                </Text>

                <Text style={s.propietario} numberOfLines={2}>
                  Propietario: {nombrePropietario(item)}
                </Text>
              </View>

              <Text style={s.flecha}>›</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            error ? (
              <View style={es.tarjetaError}>
                <Text style={es.errorTitulo}>
                  No se pudo cargar la información
                </Text>

                <Text style={es.error}>{error}</Text>

                <TouchableOpacity
                  style={[es.boton, s.reintentar]}
                  onPress={() => cargar(false)}
                >
                  <Text style={es.botonTexto}>Reintentar</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[es.tarjeta, s.tarjetaVacia]}>
                <Text style={s.vacio}>
                  {termino.trim()
                    ? 'No hay mascotas con ese nombre o número de historia.'
                    : 'Todavía no hay mascotas registradas.'}
                </Text>
              </View>
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tituloContenedor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },

  titulo: {
    color: C.texto,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },

  subtitulo: {
    color: C.secundario,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 20,
  },

  buscador: {
    width: '100%',
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.blanco,
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 11,
    paddingHorizontal: 12,
    marginBottom: 16,
  },

  iconoBuscar: {
    fontSize: 25,
    color: C.primario,
    marginRight: 8,
  },

  input: {
    flex: 1,
    minWidth: 0,
    color: C.texto,
    paddingVertical: 10,
    fontSize: 13,
  },

  botonLimpiar: {
    paddingHorizontal: 4,
  },

  limpiar: {
    fontSize: 24,
    color: C.secundario,
    paddingHorizontal: 5,
  },

  cantidad: {
    color: C.secundario,
    fontSize: 13,
    marginBottom: 16,
  },

  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 12,
    marginBottom: 10,
    backgroundColor: C.blanco,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#EDF1F1',
  },

  avatar: {
    width: 58,
    height: 58,
    borderRadius: 15,
    backgroundColor: '#E4F3F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  inicial: {
    color: C.primarioOscuro,
    fontSize: 25,
    fontWeight: '800',
  },

  datos: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  nombre: {
    color: C.texto,
    fontSize: 16,
    fontWeight: '800',
  },

  detalle: {
    color: C.secundario,
    fontSize: 13,
  },

  historia: {
    color: C.primarioOscuro,
    fontSize: 12,
    fontWeight: '600',
  },

  propietario: {
    color: C.texto,
    fontSize: 12,
    lineHeight: 17,
  },

  flecha: {
    color: '#93A6A1',
    fontSize: 29,
    fontWeight: '400',
    paddingLeft: 2,
  },

  tarjetaVacia: {
    justifyContent: 'center',
    paddingVertical: 18,
  },

  vacio: {
    color: C.secundario,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 12,
  },

  reintentar: {
    alignSelf: 'flex-start',
    marginTop: 12,
  },
});
