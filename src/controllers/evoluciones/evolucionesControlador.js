/**
 * PETCARE - CONTROLADOR: EVOLUCIONES
 * Vista -> Controlador -> Servicio -> DAO -> Supabase.
 */
import {
  ESTADOS_EVOLUCION,
  contarPorEstado,
  listarEvolucionesPorAtencionServicio,
  listarEvolucionesPorMascotaServicio,
  obtenerMascotaParaEvolucionServicio,
  registrarEvolucionServicio,
  validarEvolucion,
} from '../../services/evoluciones/evolucionesServicio';

export { ESTADOS_EVOLUCION, contarPorEstado, validarEvolucion };

export async function registrarEvolucionControlador(datos) {
  return registrarEvolucionServicio(datos ?? {});
}

export async function listarEvolucionesPorAtencionControlador(atencionId) {
  return listarEvolucionesPorAtencionServicio(atencionId);
}

export async function listarEvolucionesPorMascotaControlador(numeroHistoria, opciones) {
  return listarEvolucionesPorMascotaServicio(numeroHistoria, opciones);
}

export async function obtenerMascotaParaEvolucionControlador(datos) {
  return obtenerMascotaParaEvolucionServicio(datos ?? {});
}
