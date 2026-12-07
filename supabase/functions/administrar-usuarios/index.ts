// ============================================================
// PETCARE - EDGE FUNCTION administrar-usuarios (PS-03 / RF44)
// ============================================================
// Solo permite el registro de cuentas cuando la sesión pertenece a
// un Administrador cuyo perfil tiene estado_cuenta = 'Activo'.
// La service_role_key permanece exclusivamente en el entorno Supabase.
// ============================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const ROLES_VALIDOS = ['Administrador', 'Asistente'];
const REGEX_CORREO =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

type DatosUsuario = {
  accion?: unknown;
  nombres?: unknown;
  apellidos?: unknown;
  dni?: unknown;
  correo?: unknown;
  telefono?: unknown;
  direccion?: unknown;
  contrasena?: unknown;
  rol?: unknown;
};

function responder(status: number, cuerpo: Record<string, unknown>) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: CORS_HEADERS,
  });
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function correoValido(correo: string): boolean {
  return (
    correo.length <= 254 &&
    !correo.includes('..') &&
    !correo.startsWith('.') &&
    !correo.split('@')[0].endsWith('.') &&
    REGEX_CORREO.test(correo)
  );
}

function celularNormalizado(valor: string): string {
  let limpio = valor.replace(/[\s()-]/g, '');
  if (limpio.startsWith('+51')) limpio = limpio.slice(3);
  else if (limpio.startsWith('51') && limpio.length === 11) {
    limpio = limpio.slice(2);
  }
  return limpio;
}

function validarDatos(datos: DatosUsuario) {
  const errores: string[] = [];
  const nombres = texto(datos.nombres);
  const apellidos = texto(datos.apellidos);
  const dni = texto(datos.dni);
  const correo = texto(datos.correo).toLowerCase();
  const contrasena = typeof datos.contrasena === 'string'
    ? datos.contrasena
    : '';
  const rol = texto(datos.rol);
  const telefonoOriginal = texto(datos.telefono);
  const telefono = celularNormalizado(telefonoOriginal);
  const direccion = texto(datos.direccion) || null;

  if (!nombres) errores.push('Ingrese los nombres.');
  if (!apellidos) errores.push('Ingrese los apellidos.');
  if (!/^\d{8}$/.test(dni) || /^(\d)\1{7}$/.test(dni)) {
    errores.push('El DNI debe tener 8 dígitos y no puede repetir el mismo dígito.');
  }
  if (!correoValido(correo)) errores.push('Ingrese un correo válido.');
  if (
    contrasena.length < 8 ||
    !/\p{Lu}/u.test(contrasena) ||
    !/\p{Ll}/u.test(contrasena) ||
    !/\d/.test(contrasena)
  ) {
    errores.push(
      'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.'
    );
  }
  if (!ROLES_VALIDOS.includes(rol)) errores.push('El rol no es válido.');
  if (telefonoOriginal && !/^9\d{8}$/.test(telefono)) {
    errores.push('El celular debe tener 9 dígitos y comenzar con 9.');
  }

  return {
    errores,
    nombres,
    apellidos,
    dni,
    correo,
    contrasena,
    rol,
    telefono: telefono || null,
    direccion,
  };
}

async function manejarSolicitud(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return responder(405, { success: false, message: 'Método no permitido.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error(JSON.stringify({ nivel: 'ERROR', evento: 'secretos_supabase_no_configurados' }));
    return responder(500, {
      success: false,
      message: 'La función no tiene configurados sus secretos de Supabase.',
    });
  }

  const authorization = req.headers.get('Authorization') ?? '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return responder(401, { success: false, message: 'Se requiere una sesión válida.' });
  }

  // El cliente público solo valida el JWT; el cliente administrativo se
  // usa después de comprobar que el solicitante es Administrador activo.
  const clienteUsuario = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: datosAutenticacion, error: errorAutenticacion } =
    await clienteUsuario.auth.getUser(token);

  if (errorAutenticacion || !datosAutenticacion?.user) {
    return responder(401, { success: false, message: 'La sesión no es válida o ha expirado.' });
  }

  const clienteAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: perfilSolicitante, error: errorPerfil } = await clienteAdmin
    .from('perfiles')
    .select('rol, estado_cuenta')
    .eq('perfil_id', datosAutenticacion.user.id)
    .maybeSingle();

  if (errorPerfil) {
    console.error(JSON.stringify({ nivel: 'ERROR', evento: 'consulta_perfil_solicitante_fallida' }));
    return responder(500, { success: false, message: 'No se pudo verificar el perfil solicitante.' });
  }

  // Fallar de forma cerrada: un estado NULL, ausente o distinto de Activo
  // nunca habilita operaciones administrativas.
  if (
    perfilSolicitante?.rol !== 'Administrador' ||
    perfilSolicitante?.estado_cuenta !== 'Activo'
  ) {
    console.warn(JSON.stringify({
      nivel: 'WARN',
      evento: 'administrar_usuarios_denegado',
      usuario_id: datosAutenticacion.user.id,
    }));
    return responder(403, {
      success: false,
      message: 'Solo un Administrador activo puede registrar usuarios.',
    });
  }

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return responder(400, { success: false, message: 'El cuerpo de la solicitud no es JSON válido.' });
  }

  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return responder(400, { success: false, message: 'El cuerpo de la solicitud no es válido.' });
  }

  const payload = cuerpo as DatosUsuario;
  if (payload.accion !== 'crear') {
    return responder(400, { success: false, message: 'La acción solicitada no está permitida.' });
  }

  const datos = validarDatos(payload);
  if (datos.errores.length > 0) {
    return responder(422, {
      success: false,
      message: datos.errores.join(' '),
    });
  }

  // Comprobar DNI duplicado antes de crear la cuenta de Auth.
  const { data: dniExistente, error: errorDni } = await clienteAdmin
    .from('perfiles')
    .select('perfil_id')
    .eq('documento_identidad', datos.dni)
    .maybeSingle();

  if (errorDni) {
    console.error(JSON.stringify({ nivel: 'ERROR', evento: 'consulta_dni_fallida' }));
    return responder(500, { success: false, message: 'No se pudo validar el DNI.' });
  }

  if (dniExistente) {
    return responder(409, { success: false, message: 'Ya existe un usuario con ese DNI.' });
  }

  const { data: nuevoUsuario, error: errorCrearUsuario } =
    await clienteAdmin.auth.admin.createUser({
      email: datos.correo,
      password: datos.contrasena,
      email_confirm: true,
      user_metadata: { nombres: datos.nombres, apellidos: datos.apellidos },
    });

  if (errorCrearUsuario || !nuevoUsuario?.user) {
    const correoDuplicado = /already|registered|exists/i.test(errorCrearUsuario?.message ?? '');
    return responder(correoDuplicado ? 409 : 500, {
      success: false,
      message: correoDuplicado
        ? 'El correo electrónico ya se encuentra registrado.'
        : 'No se pudo crear la cuenta de usuario.',
    });
  }

  const perfilNuevo = {
    perfil_id: nuevoUsuario.user.id,
    nombre_completo: `${datos.nombres} ${datos.apellidos}`.trim(),
    documento_identidad: datos.dni,
    telefono: datos.telefono,
    direccion: datos.direccion,
    rol: datos.rol,
    estado_cuenta: 'Activo',
  };

  // upsert también funciona si el proyecto ya tiene un trigger que crea
  // automáticamente el perfil a partir de auth.users.
  const { error: errorCrearPerfil } = await clienteAdmin
    .from('perfiles')
    .upsert(perfilNuevo, { onConflict: 'perfil_id' });

  if (errorCrearPerfil) {
    const { error: errorEliminarUsuario } = await clienteAdmin.auth.admin
      .deleteUser(nuevoUsuario.user.id);
    if (errorEliminarUsuario) {
      console.error(JSON.stringify({
        nivel: 'ERROR',
        evento: 'limpieza_usuario_huerfano_fallida',
        usuario_id: nuevoUsuario.user.id,
      }));
    }
    console.error(JSON.stringify({ nivel: 'ERROR', evento: 'crear_perfil_fallido' }));
    return responder(500, {
      success: false,
      message: 'No se pudo guardar el perfil del usuario. Verifica que el DNI no esté duplicado.',
    });
  }

  console.info(JSON.stringify({
    nivel: 'INFO',
    evento: 'usuario_creado',
    por: datosAutenticacion.user.id,
    nuevo_usuario: nuevoUsuario.user.id,
    rol: datos.rol,
  }));

  return responder(200, {
    success: true,
    message: 'Usuario registrado correctamente.',
    usuario: {
      id: nuevoUsuario.user.id,
      perfil_id: nuevoUsuario.user.id,
      correo: datos.correo,
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      rol: datos.rol,
    },
  });
}

Deno.serve(async (req: Request) => {
  try {
    return await manejarSolicitud(req);
  } catch (error) {
    console.error(JSON.stringify({
      nivel: 'ERROR',
      evento: 'error_no_controlado_administrar_usuarios',
      detalle: error instanceof Error ? error.message : 'Error desconocido',
    }));
    return responder(500, {
      success: false,
      message: 'Ocurrió un error interno al registrar el usuario.',
    });
  }
});
