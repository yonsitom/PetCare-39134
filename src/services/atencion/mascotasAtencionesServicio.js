/**
 * ============================================================
 * PETCARE - MÓDULO ATENCIONES: MASCOTAS CON SU HISTORIAL
 * ============================================================
 *
 * El módulo Atenciones empieza por la lista de mascotas. Al
 * elegir una se ve su historial de ATENCIONES y desde ahí se abre
 * el detalle de cada atención.
 *
 * agruparAtencionesPorMascota une:
 *   - las mascotas activas (aunque aún no tengan atenciones), y
 *   - las mascotas que aparecen en alguna atención (aunque hoy
 *     estén inactivas, para no perder su historial).
 * ============================================================
 */

function primera(valor) {
  return Array.isArray(valor) ? valor[0] ?? null : valor ?? null;
}

function clave(valor) {
  return String(valor ?? '').trim().toUpperCase();
}

function esActiva(atencion) {
  return String(atencion?.estado ?? '').trim().toLowerCase() === 'activa';
}

export function agruparAtencionesPorMascota(mascotas = [], atenciones = []) {
  const porHistoria = new Map();

  const asegurar = (numeroHistoria, datosMascota) => {
    const id = clave(numeroHistoria);

    if (!id) return null;

    if (!porHistoria.has(id)) {
      const propietario = primera(datosMascota?.propietarios ?? datosMascota?.propietario);

      porHistoria.set(id, {
        numero_historia: datosMascota?.numero_historia ?? numeroHistoria,
        nombre: datosMascota?.nombre ?? 'Mascota sin nombre',
        especie: datosMascota?.especie ?? null,
        raza: datosMascota?.raza ?? null,
        estado: datosMascota?.estado ?? null,
        propietario: propietario ?? null,
        atenciones: [],
      });
    }

    return porHistoria.get(id);
  };

  (Array.isArray(mascotas) ? mascotas : []).forEach((mascota) =>
    asegurar(mascota?.numero_historia, mascota)
  );

  (Array.isArray(atenciones) ? atenciones : []).forEach((atencion) => {
    const mascota = primera(atencion?.mascotas ?? atencion?.mascota);
    const grupo = asegurar(atencion?.numero_historia ?? mascota?.numero_historia, mascota);

    if (!grupo) return;

    // Completa datos que la lista de mascotas no trae (apellido).
    const propietario = primera(mascota?.propietarios);
    if (propietario && !grupo.propietario?.apellido) {
      grupo.propietario = { ...(grupo.propietario ?? {}), ...propietario };
    }

    grupo.atenciones.push(atencion);
  });

  return [...porHistoria.values()]
    .map((grupo) => {
      const ordenadas = [...grupo.atenciones].sort((a, b) =>
        String(b?.fecha_inicio ?? '').localeCompare(String(a?.fecha_inicio ?? ''))
      );

      return {
        ...grupo,
        atenciones: ordenadas,
        total_atenciones: ordenadas.length,
        atenciones_activas: ordenadas.filter(esActiva).length,
        ultima_atencion: ordenadas[0]?.fecha_inicio ?? null,
      };
    })
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
}
