/**
 * ============================================================
 * PETCARE - ENCABEZADO COMÚN
 * ============================================================
 *
 * Barra verde superior + ruta de navegación (breadcrumb).
 *
 * - Si la pantalla NO pasa `onAbrirMenu`, el encabezado abre su
 *   propio menú lateral. Así TODAS las pantallas tienen el menú
 *   funcionando sin repetir código.
 * - `migas` dibuja la ruta debajo de la barra:
 *     migas={[
 *       { etiqueta: 'Inicio', ruta: '/inicio' },
 *       { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
 *       { etiqueta: 'Detalle' },            // actual (sin ruta)
 *     ]}
 *   Cada tramo con ruta se puede pulsar.
 * - Se muestran como máximo 3 niveles; si hay más, aparece "…"
 *   seguido de los últimos 3 (recortarMigas). Todo en una línea.
 * ============================================================
 */

import React, { useState } from 'react';

import {
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';

import MenuLateralDerecho from './MenuLateralDerecho';

const COLORES = {
  verdeOscuro: '#12665E',
  verdeClaro: '#D0E9E4',
  blanco: '#FFFFFF',
  fondoBoton: 'rgba(255,255,255,0.13)',
  fondoMigas: '#F4F7F6',
  bordeMigas: '#E1E9E7',
  textoMiga: '#187C72',
  textoActual: '#203432',
  separador: '#9AA9A6',
};

// Máximo de niveles visibles en la ruta. Si hay más, se muestran
// "…" y los últimos tres (p. ej. "… › Mascota › Detalle").
export const MAXIMO_MIGAS = 3;

/**
 * Deja la ruta en máximo MAXIMO_MIGAS niveles. Los tramos ocultos
 * se reemplazan por "…", que lleva al último tramo oculto que
 * tenga destino (así no se pierde la navegación).
 */
export function recortarMigas(migas, maximo = MAXIMO_MIGAS) {
  const lista = Array.isArray(migas) ? migas.filter(Boolean) : [];

  if (lista.length <= maximo) return lista;

  const ocultas = lista.slice(0, lista.length - maximo);
  const destino = [...ocultas]
    .reverse()
    .find((miga) => miga.ruta || typeof miga.onPress === 'function');

  return [
    {
      etiqueta: '…',
      esElipsis: true,
      ruta: destino?.ruta,
      params: destino?.params,
      onPress: destino?.onPress,
      accesible: `Volver a ${destino?.etiqueta ?? 'la sección anterior'}`,
    },
    ...lista.slice(-maximo),
  ];
}

function MigasPan({ migas }) {
  const visibles = recortarMigas(migas);

  if (visibles.length === 0) return null;

  return (
    <View style={estilos.migas} accessibilityRole="header">
      {visibles.map((miga, indice) => {
        const esUltima = indice === visibles.length - 1;
        const navegable =
          (Boolean(miga.ruta) || typeof miga.onPress === 'function') && !esUltima;

        return (
          <View
            key={`${miga.etiqueta}-${indice}`}
            style={[estilos.tramo, esUltima && estilos.tramoActual]}
          >
            {navegable ? (
              <TouchableOpacity
                style={estilos.tramoBoton}
                onPress={() => {
                  // onPress: para vistas internas (p. ej. volver de la
                  // ficha a la lista dentro de la misma pantalla).
                  if (typeof miga.onPress === 'function') return miga.onPress();

                  return miga.params
                    ? router.replace({ pathname: miga.ruta, params: miga.params })
                    : router.replace(miga.ruta);
                }}
                accessibilityRole="link"
                accessibilityLabel={miga.accesible ?? miga.etiqueta}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={estilos.textoMiga} numberOfLines={1}>
                  {miga.etiqueta}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text
                style={esUltima ? estilos.textoActual : estilos.textoMiga}
                numberOfLines={1}
              >
                {miga.etiqueta}
              </Text>
            )}

            {!esUltima && <Text style={estilos.separador}>›</Text>}
          </View>
        );
      })}
    </View>
  );
}

function EncabezadoPetCare({
  onAbrirMenu,
  onAbrirNotificaciones,
  titulo = 'PetCare',
  mostrarNotificaciones = true,
  migas,
}) {
  // Menú propio para las pantallas que no gestionan uno.
  const [menuPropio, setMenuPropio] = useState(false);
  const usaMenuPropio = typeof onAbrirMenu !== 'function';

  const abrirMenu = usaMenuPropio
    ? () => setMenuPropio(true)
    : onAbrirMenu;

  return (
    <View style={estilos.contenedor}>
      <StatusBar
        backgroundColor={COLORES.verdeOscuro}
        barStyle="light-content"
      />

      <View style={estilos.encabezado}>
        <View style={estilos.marca}>
          <View style={estilos.textosMarca}>
            <Text style={estilos.nombreVeterinaria}>VETERINARIA</Text>
            <Text style={estilos.nombrePetCare}>{titulo}</Text>
          </View>
        </View>

        <View style={estilos.acciones}>
          {mostrarNotificaciones && onAbrirNotificaciones && (
            <TouchableOpacity
              style={estilos.botonAccion}
              onPress={onAbrirNotificaciones}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Abrir notificaciones"
            >
              <Text style={estilos.iconoNotificacion}>♧</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={estilos.botonMenu}
            onPress={abrirMenu}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Abrir menú lateral"
          >
            <View style={estilos.lineaMenu} />
            <View style={estilos.lineaMenu} />
            <View style={estilos.lineaMenu} />
          </TouchableOpacity>
        </View>
      </View>

      <MigasPan migas={migas} />

      {usaMenuPropio && (
        <MenuLateralDerecho
          visible={menuPropio}
          onCerrar={() => setMenuPropio(false)}
        />
      )}
    </View>
  );
}

export { EncabezadoPetCare, MigasPan };
export default EncabezadoPetCare;

const estilos = StyleSheet.create({
  contenedor: {
    width: '100%',
    alignSelf: 'stretch',
    flexShrink: 0,
    backgroundColor: COLORES.verdeOscuro,
  },

  encabezado: {
    width: '100%',
    minHeight: 94,
    paddingTop: 28,
    paddingHorizontal: 22,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  marca: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },

  textosMarca: {
    justifyContent: 'center',
  },

  nombreVeterinaria: {
    color: COLORES.verdeClaro,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 2,
  },

  nombrePetCare: {
    color: COLORES.blanco,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  acciones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  botonAccion: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: COLORES.fondoBoton,
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconoNotificacion: {
    color: COLORES.blanco,
    fontSize: 22,
    fontWeight: '600',
  },

  botonMenu: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORES.fondoBoton,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },

  lineaMenu: {
    width: 19,
    height: 2,
    borderRadius: 2,
    backgroundColor: COLORES.blanco,
  },

  migas: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 9,
    backgroundColor: COLORES.fondoMigas,
    borderBottomWidth: 1,
    borderBottomColor: COLORES.bordeMigas,
  },

  // Una sola línea: los tramos anteriores se acortan con "…" si no
  // caben (máx. 120 px) y el actual usa el espacio restante.
  tramo: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },

  tramoActual: {
    flexShrink: 1,
    minWidth: 0,
  },

  tramoBoton: {
    maxWidth: 120,
  },

  textoMiga: {
    maxWidth: 120,
    color: COLORES.textoMiga,
    fontSize: 12.5,
    fontWeight: '700',
  },

  textoActual: {
    flexShrink: 1,
    color: COLORES.textoActual,
    fontSize: 12.5,
    fontWeight: '600',
  },

  separador: {
    color: COLORES.separador,
    fontSize: 14,
    marginHorizontal: 6,
  },
});
