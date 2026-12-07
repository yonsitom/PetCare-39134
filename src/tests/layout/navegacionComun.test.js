/**
 * PETCARE - Navegación común:
 * - Breadcrumb: máximo 3 niveles ("… › Mascota › Detalle").
 * - Un único BotonVolver: ninguna pantalla dibuja su propia flecha.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockRouter = { replace: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));
jest.mock('../../components/layout/MenuLateralDerecho', () => () => null);

import EncabezadoPetCare, { recortarMigas } from '../../components/layout/EncabezadoPetCare';
import BotonVolver from '../../components/layout/BotonVolver';

const cuatro = [
  { etiqueta: 'Inicio', ruta: '/inicio' },
  { etiqueta: 'Atenciones', ruta: '/atenciones/atenciones' },
  { etiqueta: 'Mascota', ruta: '/mascotas' },
  { etiqueta: 'Detalle' },
];

describe('Breadcrumb', () => {
  test('con 3 o menos niveles no cambia', () => {
    expect(recortarMigas(cuatro.slice(1))).toEqual(cuatro.slice(1));
  });

  test('con más de 3 muestra "…" y los últimos 3', () => {
    const visibles = recortarMigas(cuatro);

    expect(visibles.map((m) => m.etiqueta)).toEqual(['…', 'Atenciones', 'Mascota', 'Detalle']);
    expect(visibles[0].ruta).toBe('/inicio'); // "…" lleva al tramo oculto
  });

  test('en pantalla: "…" navegable y solo 3 niveles con nombre', async () => {
    await render(<EncabezadoPetCare migas={cuatro} />);

    expect(screen.queryByText('Inicio')).toBeNull();
    expect(screen.getByText('Detalle')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Volver a Inicio'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/inicio');
  });
});

describe('BotonVolver único', () => {
  test('se dibuja con su etiqueta accesible y respeta disabled', async () => {
    const onPress = jest.fn();
    await render(<BotonVolver onPress={onPress} disabled />);

    expect(screen.getByLabelText('Volver')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Volver'));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('ninguna pantalla tiene su propia flecha de volver', () => {
    const raiz = path.join(__dirname, '..', '..');
    const permitidos = new Set([
      'components/layout/BotonVolver.jsx',
      'components/citas/CalendarioCitas.jsx', // flechas de mes, no de volver
      'components/mascotas/FormularioMascota.jsx', // flechas de mes
    ]);
    const conFlecha = [];

    const recorrer = (dir) => {
      fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
        const ruta = path.join(dir, e.name);
        if (e.isDirectory()) return e.name === 'tests' ? null : recorrer(ruta);
        if (!e.name.endsWith('.jsx')) return null;
        const rel = path.relative(raiz, ruta).split(path.sep).join('/');
        if (permitidos.has(rel)) return null;
        const codigo = fs.readFileSync(ruta, 'utf8');
        if (
          /<Text[^>]*>\s*(‹|←|\{'<'\}|\{"<"\}|\{'‹'\})\s*<\/Text>/.test(codigo)
        ) {
          conFlecha.push(rel);
        }
        return null;
      });
    };

    recorrer(raiz);
    expect(conFlecha).toEqual([]);
  });
});
