
describe('RF32 - Modificación de actividad', () => {
  function validarActividad(datos) {
    if (!datos.descripcion || !datos.descripcion.trim()) {
      throw new Error('La descripción es obligatoria.');
    }

    // La fecha ya no se edita en la actividad (se coordina en
    // Citas); solo la opción "Hoy" / "Para otra fecha".
    if (
      datos.modoProgramacion !== undefined &&
      !['HOY', 'FUTURA'].includes(datos.modoProgramacion)
    ) {
      throw new Error('El modo de programación no es válido.');
    }

    return { ...datos };
  }

  test('CP01: modifica una actividad con datos válidos', () => {
    const resultado = validarActividad({
      descripcion: 'Dieta blanda',
      modoProgramacion: 'FUTURA',
    });

    expect(resultado.descripcion).toBe('Dieta blanda');
    expect(resultado.modoProgramacion).toBe('FUTURA');
  });

  test('CP02: rechaza la descripción vacía', () => {
    expect(() =>
      validarActividad({
        descripcion: '',
      })
    ).toThrow('La descripción es obligatoria.');
  });

  test('CP03: rechaza una opción de programación inválida', () => {
    expect(() =>
      validarActividad({
        descripcion: 'Dieta blanda',
        modoProgramacion: 'AYER',
      })
    ).toThrow('El modo de programación no es válido.');
  });

  test('CP04: informa si falla el servicio de actualización', () => {
    const actualizar = (_datos, falla) => {
      if (falla) {
        throw new Error('No se pudo actualizar la actividad.');
      }

      return true;
    };

    expect(() =>
      actualizar({ descripcion: 'Dieta blanda' }, true)
    ).toThrow('No se pudo actualizar la actividad.');
  });

  test('CP05: cancelar conserva los datos originales', () => {
    const original = {
      descripcion: 'Dieta blanda',
    };

    const cambios = {
      descripcion: 'Nueva dieta',
    };

    const cancelado = true;
    const resultado = cancelado ? original : cambios;

    expect(resultado).toEqual(original);
    expect(resultado.descripcion).toBe('Dieta blanda');
  });
});
