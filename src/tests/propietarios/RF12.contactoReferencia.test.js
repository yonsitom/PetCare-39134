/**
 * PETCARE - Registro de propietario con contacto de referencia.
 */

import {
  crearContactoReferenciaServicio,
  validarContactoReferencia,
} from '../../services/propietario/contactoReferenciaServicio';

const contactoValido = {
  nombres_apellidos: 'María López',
  parentesco: 'Familiar',
  celular: '912345678',
  correo: '',
};

describe('validarContactoReferencia', () => {
  test('acepta un contacto válido (correo opcional vacío)', () => {
    expect(validarContactoReferencia(contactoValido)).toEqual({ valido: true, errores: {} });
  });

  test('exige nombre, parentesco y celular; correo solo si se escribe', () => {
    const r = validarContactoReferencia({ nombres_apellidos: '', parentesco: '', celular: '812', correo: 'malo@' });

    expect(Object.keys(r.errores).sort()).toEqual(['celular', 'correo', 'nombres_apellidos', 'parentesco']);
  });
});

describe('servicio de registro', () => {
  const crear = () => {
    const registrarPropietario = jest.fn(async (d) => ({ propietario_id: 1, ...d }));
    const registrarPropietarioConContacto = jest.fn(async (d, c) => ({
      propietario: { propietario_id: 2, ...d },
      contacto: { id: 9, propietario_id: 2, ...c },
    }));
    return {
      registrarPropietario,
      registrarPropietarioConContacto,
      ...crearContactoReferenciaServicio({ registrarPropietario, registrarPropietarioConContacto }),
    };
  };

  test('sin checkbox: registro normal y el contacto se ignora', async () => {
    const s = crear();
    const r = await s.registrarPropietarioConContactoServicio({ nombre: 'Ana' }, {
      agregarContacto: false,
      contacto: { nombres_apellidos: 'no debe guardarse' },
    });

    expect(s.registrarPropietario).toHaveBeenCalledWith({ nombre: 'Ana' });
    expect(s.registrarPropietarioConContacto).not.toHaveBeenCalled();
    expect(r.contacto).toBeNull();
  });

  test('con checkbox: guarda propietario y contacto juntos', async () => {
    const s = crear();
    const r = await s.registrarPropietarioConContactoServicio({ nombre: 'Ana' }, {
      agregarContacto: true,
      contacto: contactoValido,
    });

    expect(s.registrarPropietario).not.toHaveBeenCalled();
    expect(r.contacto.propietario_id).toBe(r.propietario.propietario_id);
  });

  test('contacto inválido: no se guarda nada', async () => {
    const s = crear();

    await expect(
      s.registrarPropietarioConContactoServicio({}, { agregarContacto: true, contacto: { celular: '1' } })
    ).rejects.toMatchObject({ code: 'CONTACTO_INVALIDO' });
    expect(s.registrarPropietarioConContacto).not.toHaveBeenCalled();
  });

  test('si falla el contacto en la base, el mensaje dice que el propietario NO se registró', async () => {
    const s = crear();
    s.registrarPropietarioConContacto.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'ERROR_REGISTRO' })
    );

    await expect(
      s.registrarPropietarioConContactoServicio({}, { agregarContacto: true, contacto: contactoValido })
    ).rejects.toThrow('el propietario tampoco se registró');
  });
});

describe('DAO', () => {
  const mockRpc = jest.fn();

  beforeAll(() => {
    jest.resetModules();
  });

  test('usa la función transaccional y traduce "falta el SQL"', async () => {
    jest.doMock('../../services/supabase', () => ({
      supabase: {
        rpc: (...a) => mockRpc(...a),
        from: () => ({ select: () => ({ or: async () => ({ data: [], error: null }), eq: () => ({ limit: async () => ({ data: [], error: null }), maybeSingle: async () => ({ data: null, error: null }) }), ilike: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
      },
    }));
    jest.doMock('../../dao/propietario/propietarioDAO', () => ({
      prepararDatosPropietario: (d) => ({ ...d, telefono: '+51987654321' }),
      validarDisponibilidadPropietario: async () => true,
    }));
    jest.doMock('../../utils/validacionesPropietario', () => ({
      validarDatosPropietario: () => ({ valido: true, errores: {} }),
    }));

    const dao = require('../../dao/propietario/contactosReferenciaDAO');

    mockRpc.mockResolvedValueOnce({ data: { propietario: { propietario_id: 5 }, contacto: { id: 1 } }, error: null });
    const r = await dao.registrarPropietarioConContactoDAO({ nombre: 'Ana' }, { ...contactoValido, celular: '912 345 678' });

    expect(mockRpc).toHaveBeenCalledWith('registrar_propietario_con_contacto', {
      p_propietario: { nombre: 'Ana', telefono: '+51987654321' },
      p_contacto: { nombres_apellidos: 'María López', parentesco: 'Familiar', celular: '912345678', correo: null },
    });
    expect(r.propietario.propietario_id).toBe(5);

    mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(dao.registrarPropietarioConContactoDAO({}, contactoValido)).rejects.toMatchObject({
      code: 'CONTACTOS_NO_CONFIGURADO',
    });

    mockRpc.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate key propietarios_documento_identidad_key' } });
    await expect(dao.registrarPropietarioConContactoDAO({}, contactoValido)).rejects.toMatchObject({
      code: 'DUPLICADO_DNI',
    });
  });
});


describe('editar propietario: contacto de referencia', () => {
  const crear = (contactos = []) => {
    const deps = {
      registrarPropietario: jest.fn(),
      registrarPropietarioConContacto: jest.fn(),
      actualizarPropietario: jest.fn(async (id, d) => ({ propietario_id: id, ...d })),
      consultarContactos: jest.fn(async () => contactos),
      guardarContacto: jest.fn(async (id, c, contactoId) => ({ id: contactoId ?? 30, propietario_id: id, ...c })),
      eliminarContactos: jest.fn(async () => true),
    };
    return { ...deps, ...crearContactoReferenciaServicio(deps) };
  };

  test('carga el contacto existente (checkbox marcado) o null', async () => {
    expect((await crear([{ id: 5 }]).obtenerContactoPropietarioServicio(1)).contacto).toEqual({ id: 5 });
    expect((await crear([]).obtenerContactoPropietarioServicio(1)).contacto).toBeNull();
  });

  test('sin tabla configurada no rompe la edición', async () => {
    const s = crear();
    s.consultarContactos.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'CONTACTOS_NO_CONFIGURADO' }));
    // Se reconstruye para usar el mock con el rechazo.
    expect(await s.obtenerContactoPropietarioServicio(1)).toEqual({ contacto: null, disponible: false });
  });

  test('agrega, modifica y elimina', async () => {
    const s = crear();
    const agregado = await s.actualizarPropietarioConContactoServicio(1, { nombre: 'A' }, { agregarContacto: true, contacto: contactoValido });
    expect(agregado.accionContacto).toBe('agregado');
    expect(s.guardarContacto).toHaveBeenLastCalledWith(1, contactoValido, null);

    const modificado = await s.actualizarPropietarioConContactoServicio(1, { nombre: 'A' }, { agregarContacto: true, contacto: contactoValido, contactoId: 30 });
    expect(modificado.accionContacto).toBe('modificado');

    const eliminado = await s.actualizarPropietarioConContactoServicio(1, { nombre: 'A' }, { agregarContacto: false, contactoId: 30 });
    expect(eliminado.accionContacto).toBe('eliminado');
    expect(s.eliminarContactos).toHaveBeenCalledWith(1);
  });

  test('contacto inválido: no se guarda nada', async () => {
    const s = crear();
    await expect(
      s.actualizarPropietarioConContactoServicio(1, { nombre: 'A' }, { agregarContacto: true, contacto: { ...contactoValido, celular: '123' } })
    ).rejects.toMatchObject({ code: 'CONTACTO_INVALIDO' });
    expect(s.actualizarPropietario).not.toHaveBeenCalled();
  });

  test('sin contacto antes ni ahora: solo actualiza el propietario', async () => {
    const s = crear();
    const r = await s.actualizarPropietarioConContactoServicio(1, { nombre: 'A' }, { agregarContacto: false });
    expect(r.accionContacto).toBeNull();
    expect(s.guardarContacto).not.toHaveBeenCalled();
    expect(s.eliminarContactos).not.toHaveBeenCalled();
  });
});
