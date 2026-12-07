import { validarTerminoBusquedaPropietarios } from '../validacionesBusquedaPropietarios';

describe('validarTerminoBusquedaPropietarios', () => {
  test('acepta nombres y documentos con caracteres permitidos', () => {
    expect(validarTerminoBusquedaPropietarios('María O\'Connor-2')).toMatchObject({
      valido: true,
      termino: 'María O\'Connor-2',
    });
  });

  test.each(['', '   ', 'a,estado.eq.Inactivo', 'x)or(id.eq.1', 'foo(bar)'])(
    'rechaza el término inseguro %s',
    (termino) => {
      expect(validarTerminoBusquedaPropietarios(termino).valido).toBe(false);
    }
  );
});
