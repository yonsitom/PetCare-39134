/**
 * ============================================================
 * PETCARE - FLUJO "EVOLUCIÓN" AL MARCAR UNA ACTIVIDAD REALIZADA
 * ============================================================
 *
 * Pantalla 4 (formulario) y pantalla 5 (confirmación).
 *
 *   const { abrir, elemento } = useFlujoEvolucion({ onRegistrada });
 *   abrir({ actividadIds: [12], citaId: 40, atencionId: 7,
 *           mascota: { nombre: 'Firulais', numero_historia: 'HC-001', especie: 'Perro' },
 *           descripcion: 'Vacunación' });
 *
 * Diseño PetCare: tarjeta superior con la foto (avatar), el nombre y
 * la atención de la mascota; chips de estado en verde / azul /
 * rojo-naranja; Observaciones obligatorias y Recomendaciones
 * opcionales; botones "Cancelar" y "✓ Guardar evolución".
 * Si no se reciben los datos de la mascota, se leen por la atención
 * o la actividad (Controlador -> Servicio -> DAO). La lógica de
 * guardado no cambia.
 *   ...
 *   {elemento}
 *
 * - Estado de la mascota (obligatorio): Favorable / Estable / Desfavorable.
 * - Observaciones (obligatorio). Recomendaciones (opcional).
 * - "Cancelar": no se guarda nada y la actividad sigue Pendiente.
 * - "Guardar evolución": guarda la evolución y marca la actividad
 *   como realizada en una sola operación. Luego muestra
 *   "¡Evolución registrada!" con "Volver al historial" (historial
 *   de la mascota en Seguimiento: sus atenciones y, en cada una, la
 *   pestaña Evolución).
 * ============================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';

import {
  ESTADOS_EVOLUCION,
  obtenerMascotaParaEvolucionControlador,
  registrarEvolucionControlador,
  validarEvolucion,
} from '../../controllers/evoluciones/evolucionesControlador';
import { estiloEstadoEvolucion } from './estadosEvolucion';
import { AvatarMascota, codigoAtencion, etiquetaHC } from '../seguimiento/elementosSeguimiento';

const C = {
  primario: '#12665E',
  primarioClaro: '#E8F5F1',
  texto: '#203432',
  secundario: '#64748B',
  borde: '#DCE6E4',
  fondoCampo: '#F8FBFA',
  error: '#C62828',
  fondoError: '#FFF1F0',
};

const MAX_OBSERVACIONES = 500;

const FORMULARIO_VACIO = { estado: '', observaciones: '', recomendaciones: '' };

export function useFlujoEvolucion({ onRegistrada, onCancelada } = {}) {
  const [contexto, setContexto] = useState(null); // datos de la actividad
  const [paso, setPaso] = useState('cerrado'); // cerrado | formulario | listo
  const [formulario, setFormulario] = useState(FORMULARIO_VACIO);
  const [errores, setErrores] = useState({});
  const [mensajeError, setMensajeError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const resultadoRef = useRef(null);
  const [mascotaLeida, setMascotaLeida] = useState(null);

  // Completa la tarjeta de la mascota si quien abrió el formulario
  // no envió su especie o su nombre (p. ej. Registrar actividad).
  useEffect(() => {
    if (paso !== 'formulario' || !contexto) return undefined;

    const faltaMascota = !contexto.mascota?.nombre || !contexto.mascota?.especie;
    const atencionId = contexto.atencionId ?? null;
    const actividadId = contexto.actividadId ?? contexto.actividadIds?.[0] ?? null;

    if (!faltaMascota && atencionId) return undefined;

    let vigente = true;

    // Nunca bloquea el formulario: si falla, la tarjeta usa lo recibido.
    Promise.resolve()
      .then(() => obtenerMascotaParaEvolucionControlador({ atencionId, actividadId }))
      .then((datos) => {
        if (vigente) setMascotaLeida(datos);
      })
      .catch(() => {});

    return () => {
      vigente = false;
    };
  }, [paso, contexto]);

  const abrir = useCallback((datos) => {
    setMascotaLeida(null);
    setContexto(datos);
    setFormulario(FORMULARIO_VACIO);
    setErrores({});
    setMensajeError('');
    setGuardando(false);
    setPaso('formulario');
  }, []);

  const cancelar = () => {
    if (guardando) return;
    setPaso('cerrado');
    onCancelada?.(contexto);
    setContexto(null);
  };

  const cambiar = (campo, valor) => {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
    setErrores((actuales) => ({ ...actuales, [campo]: '' }));
    setMensajeError('');
  };

  const guardar = async () => {
    if (guardando) return;

    const validacion = validarEvolucion(formulario);

    if (!validacion.valido) {
      setErrores(validacion.errores);
      return;
    }

    setGuardando(true);
    setMensajeError('');

    try {
      const resultado = await registrarEvolucionControlador({
        actividadIds: contexto?.actividadIds ?? [],
        citaId: contexto?.citaId ?? null,
        ...formulario,
      });

      resultadoRef.current = resultado;
      setPaso('listo');
      onRegistrada?.(resultado, contexto);
    } catch (error) {
      setMensajeError(error?.message || 'No se pudo registrar la evolución.');
    } finally {
      setGuardando(false);
    }
  };

  const volverAlHistorial = () => {
    const numeroHistoria =
      contexto?.mascota?.numero_historia ||
      resultadoRef.current?.evoluciones?.[0]?.mascota_id;

    setPaso('cerrado');
    setContexto(null);

    if (numeroHistoria) {
      router.push({
        pathname: '/seguimiento/mascota',
        params: { numeroHistoria: String(numeroHistoria) },
      });
    }
  };

  const mascota = {
    ...(mascotaLeida?.mascota ?? {}),
    ...Object.fromEntries(
      Object.entries(contexto?.mascota ?? {}).filter(([, valor]) => valor)
    ),
  };
  const atencionTarjeta = contexto?.atencionId ?? mascotaLeida?.atencion_id ?? null;

  const elemento = (
    <>
      {/* PANTALLA 4: FORMULARIO */}
      <Modal
        visible={paso === 'formulario'}
        transparent
        animationType="slide"
        onRequestClose={cancelar}
      >
        <KeyboardAvoidingView
          style={s.fondo}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={s.hoja}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={s.asa} />

              <View style={s.cabecera}>
                <View style={s.iconoCabecera}>
                  <Text style={s.iconoCabeceraTexto}>📈</Text>
                </View>
                <View style={s.cabeceraTextos}>
                  <Text style={s.titulo}>Registrar evolución</Text>
                  <Text style={s.ayuda}>
                    Registra cómo evolucionó la mascota para marcar la actividad como realizada.
                  </Text>
                </View>
              </View>

              {/* TARJETA DE LA MASCOTA */}
              <View style={s.tarjetaMascota} accessibilityRole="summary">
                <AvatarMascota especie={mascota.especie} tamano={56} />
                <View style={s.datosMascota}>
                  <Text style={s.nombreMascota} numberOfLines={1}>
                    {mascota.nombre || 'Mascota'}
                  </Text>
                  <Text style={s.lineaMascota} numberOfLines={1}>
                    {[
                      mascota.numero_historia ? etiquetaHC(mascota.numero_historia) : null,
                      mascota.especie,
                      mascota.raza,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Paciente'}
                  </Text>
                  <View style={s.filaChipsMascota}>
                    {atencionTarjeta ? (
                      <View style={s.chipAtencion}>
                        <Text style={s.chipAtencionTexto}>{codigoAtencion(atencionTarjeta)}</Text>
                      </View>
                    ) : null}
                    {contexto?.descripcion ? (
                      <Text style={s.actividadMascota} numberOfLines={2}>
                        {contexto.descripcion}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              <Text style={s.etiqueta}>
                Estado de la mascota <Text style={s.asterisco}>*</Text>
              </Text>
              <View style={s.chips} accessibilityRole="radiogroup">
                {ESTADOS_EVOLUCION.map((estado) => {
                  const e = estiloEstadoEvolucion(estado);
                  const elegido = formulario.estado === estado;

                  return (
                    <Pressable
                      key={estado}
                      style={[
                        s.chip,
                        { borderColor: elegido ? e.color : C.borde },
                        elegido && { backgroundColor: e.fondo },
                      ]}
                      accessibilityLabel={e.etiqueta}
                      onPress={() => cambiar('estado', estado)}
                      disabled={guardando}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: elegido }}
                    >
                      <View style={[s.puntoChip, { backgroundColor: e.color }]}>
                        {elegido ? <Text style={s.checkChip}>✓</Text> : null}
                      </View>
                      <Text style={[s.chipTexto, { color: elegido ? e.color : C.texto }]} numberOfLines={1}>
                        {e.etiqueta}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {errores.estado ? <Text style={s.error}>{errores.estado}</Text> : null}

              <Text style={s.etiqueta}>
                Observaciones <Text style={s.asterisco}>*</Text>
              </Text>
              <TextInput
                style={[s.campo, s.multilinea, errores.observaciones && s.campoError]}
                value={formulario.observaciones}
                onChangeText={(v) => cambiar('observaciones', v)}
                placeholder="¿Cómo respondió la mascota?"
                placeholderTextColor="#94A3B8"
                maxLength={MAX_OBSERVACIONES}
                multiline
                textAlignVertical="top"
                editable={!guardando}
                accessibilityLabel="Observaciones"
              />
              <View style={s.pieCampo}>
                {errores.observaciones ? (
                  <Text style={[s.error, s.errorPie]}>{errores.observaciones}</Text>
                ) : (
                  <View />
                )}
                <Text style={s.contador}>
                  {formulario.observaciones.length}/{MAX_OBSERVACIONES}
                </Text>
              </View>

              <Text style={s.etiqueta}>
                Recomendaciones <Text style={s.opcional}>(opcional)</Text>
              </Text>
              <TextInput
                style={[s.campo, s.multilinea]}
                value={formulario.recomendaciones}
                onChangeText={(v) => cambiar('recomendaciones', v)}
                placeholder="Indicaciones para el próximo control..."
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
                editable={!guardando}
                accessibilityLabel="Recomendaciones"
              />

              {mensajeError ? (
                <View style={s.alerta}>
                  <Text style={s.alertaTexto}>{mensajeError}</Text>
                </View>
              ) : null}

              <View style={s.botones}>
                <Pressable style={[s.boton, s.botonCancelar]} onPress={cancelar} disabled={guardando}>
                  <Text style={s.textoCancelar}>Cancelar</Text>
                </Pressable>

                <Pressable
                  style={[s.boton, s.botonGuardar, guardando && { opacity: 0.7 }]}
                  onPress={guardar}
                  disabled={guardando}
                  accessibilityRole="button"
                >
                  {guardando ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <View style={s.contenidoGuardar}>
                      <View style={s.circuloGuardar}>
                        <Text style={s.checkGuardar}>✓</Text>
                      </View>
                      <Text style={s.textoGuardar}>Guardar evolución</Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* PANTALLA 5: CONFIRMACIÓN */}
      <Modal visible={paso === 'listo'} transparent animationType="fade" onRequestClose={volverAlHistorial}>
        <View style={[s.fondo, s.centro]}>
          <View style={s.confirmacion}>
            <View style={s.circuloCheck}>
              <Text style={s.check}>✓</Text>
            </View>
            <Text style={s.tituloConfirmacion}>¡Evolución registrada!</Text>
            <Text style={s.textoConfirmacion}>
              La evolución de {contexto?.mascota?.nombre || 'la mascota'} se guardó y la actividad
              quedó como realizada.
            </Text>
            <Pressable style={[s.boton, s.botonGuardar, s.botonAncho]} onPress={volverAlHistorial}>
              <Text style={s.textoGuardar}>Volver al historial</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );

  return { abrir, elemento, abierto: paso !== 'cerrado' };
}

const s = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  centro: { justifyContent: 'center', alignItems: 'center', padding: 20 },
  hoja: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
  },
  asa: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D5E0DE',
    marginBottom: 14,
  },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconoCabecera: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.primarioClaro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoCabeceraTexto: { fontSize: 20 },
  cabeceraTextos: { flex: 1, minWidth: 0 },
  titulo: { color: C.texto, fontSize: 20, fontWeight: '800' },
  ayuda: { color: C.secundario, fontSize: 12, lineHeight: 17, marginTop: 2 },
  tarjetaMascota: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 12,
    borderRadius: 16,
    backgroundColor: C.primarioClaro,
    borderWidth: 1,
    borderColor: '#CFE8E1',
  },
  datosMascota: { flex: 1, minWidth: 0 },
  nombreMascota: { color: C.texto, fontSize: 17, fontWeight: '800' },
  lineaMascota: { color: C.secundario, fontSize: 12, marginTop: 2 },
  filaChipsMascota: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chipAtencion: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: C.primario,
  },
  chipAtencionTexto: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  actividadMascota: { flexShrink: 1, color: C.primario, fontSize: 12, fontWeight: '700' },
  etiqueta: { color: C.texto, fontSize: 14, fontWeight: '700', marginTop: 18, marginBottom: 8 },
  asterisco: { color: C.error },
  opcional: { color: C.secundario, fontSize: 12, fontWeight: '500' },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
  },
  puntoChip: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkChip: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', lineHeight: 12 },
  chipTexto: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  pieCampo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 4 },
  errorPie: { flex: 1, marginTop: 2 },
  contador: { color: '#94A3B8', fontSize: 11, marginLeft: 8 },
  campo: {
    borderWidth: 1,
    borderColor: C.borde,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.texto,
    fontSize: 14,
    backgroundColor: C.fondoCampo,
  },
  multilinea: { minHeight: 96 },
  campoError: { borderColor: C.error, backgroundColor: C.fondoError },
  error: { color: C.error, fontSize: 12, marginTop: 6 },
  alerta: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: C.fondoError,
    borderWidth: 1,
    borderColor: '#F2B8B5',
  },
  alertaTexto: { color: C.error, fontSize: 13, lineHeight: 18 },
  botones: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 6 },
  boton: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  botonAncho: { flex: 0, alignSelf: 'stretch', marginTop: 18 },
  botonCancelar: { borderWidth: 1, borderColor: C.borde, backgroundColor: '#FFFFFF' },
  botonGuardar: { backgroundColor: C.primario },
  textoCancelar: { color: C.texto, fontSize: 14, fontWeight: '700' },
  textoGuardar: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  contenidoGuardar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circuloGuardar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkGuardar: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  confirmacion: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  circuloCheck: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  check: { color: '#15803D', fontSize: 36, fontWeight: '900' },
  tituloConfirmacion: { color: C.texto, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  textoConfirmacion: { color: C.secundario, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
});
