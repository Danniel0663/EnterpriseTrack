import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

test('dashboard shows real overview data and adapts to mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Resumen de operaciones' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ensamble de módulo hidráulico' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Avance por área' })).toBeVisible();
  if (process.env.ET_SCREENSHOT) {
    await mkdir(dirname(process.env.ET_SCREENSHOT), { recursive: true });
    await page.screenshot({ path: process.env.ET_SCREENSHOT, fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Resumen de operaciones' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('navigation').getByRole('link', { name: 'Inventario' }).click();
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
});

test('operator records work, issues material and resolves the stock alert', async ({ page }) => {
  const stamp = Date.now().toString().slice(-8);
  const title = 'Prueba de operación ' + stamp;
  const item = 'Repuesto de ensayo ' + stamp;
  await page.goto('/');
  await page.getByRole('button', { name: 'Nueva orden' }).click();
  await page.getByLabel('Título de la orden').fill(title);
  await page.getByLabel('Responsable').fill('Turno de prueba');
  await page.getByRole('button', { name: 'Crear orden' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  const orderId = new URL(page.url()).hash.split('/').at(-1) ?? '';
  expect(orderId).toMatch(/^\d+$/);

  await page.getByLabel('Avance (%)').fill('40');
  await page.getByLabel('Nota').fill('Montaje iniciado');
  await page.getByRole('button', { name: 'Guardar avance' }).click();
  await expect(page.getByText('Montaje iniciado', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Inventario' }).click();
  await page.getByRole('button', { name: 'Nuevo material' }).click();
  await page.getByLabel('Nombre del material').fill(item);
  await page.getByLabel('Código', { exact: true }).fill('ET-' + stamp);
  await page.getByLabel('Punto de reposición').fill('2');
  await page.getByRole('button', { name: 'Crear material' }).click();
  await expect(page.getByRole('heading', { name: item })).toBeVisible();
  await page.getByLabel('Cantidad', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  let dialog = page.getByRole('dialog');
  await expect(dialog.getByText('5 unid.', { exact: true })).toBeVisible();

  await page.getByLabel('Tipo de movimiento').selectOption('issue');
  await page.getByLabel('ID de la orden en ejecución').fill(orderId);
  await page.getByLabel('Cantidad', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  await expect(dialog.getByText('1 unid.', { exact: true })).toBeVisible();
  const stockHash = new URL(page.url()).hash;
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: /^Alertas/ }).click();
  await expect(page.getByText(item, { exact: true })).toBeVisible();
  await page.goto('/' + stockHash);
  await expect(page.getByRole('heading', { name: item })).toBeVisible();
  await page.getByLabel('Cantidad', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  await expect(page.getByRole('dialog').getByText('9 unid.', { exact: true })).toBeVisible();
  await page.goto('/#/alertas');
  await expect(page.getByRole('heading', { name: 'Alertas' })).toBeVisible();
  await expect(page.getByText('Ajuste de línea de empaque', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(item, { exact: true })).toHaveCount(0);

  await page.goto('/#/ordenes/' + orderId);
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText(item + ' · 4 unid.', { exact: true })).toBeVisible();
  await page.getByLabel('Estado', { exact: true }).selectOption('completed');
  await page.getByRole('button', { name: 'Guardar avance' }).click();
  await expect(dialog.getByText('Completada · 100%', { exact: true })).toBeVisible();
});
