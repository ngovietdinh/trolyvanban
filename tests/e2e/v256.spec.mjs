// v2.56: bộ 309 mẫu TT 128/2025/TT-BCA đi kèm phần mềm, nạp bằng một nút.
import { test, expect } from '@playwright/test';
import { trackErrors, freshApp } from './helpers.mjs';
import { buildPack } from '../../assets/js/legal/mau-pack.js';
import { templateDocx, indexDocx } from '../fixtures/mau-synth.mjs';

test.describe('v2.56 — nạp bộ mẫu TT 128 có sẵn', () => {
  test('gói đi kèm là gói 309 mẫu hợp lệ', async ({ request }) => {
    const res = await request.get('/assets/mau/mau-pack-TT128.zip');
    expect(res.ok()).toBe(true);
    expect((await res.body()).length).toBeGreaterThan(4_000_000);
  });

  test('chưa nạp: bấm Nạp bộ mẫu TT 128 có sẵn → danh mục hiện, có nút Tải gói về', async ({ page }) => {
    const t = trackErrors(page);
    // Thay gói thật bằng gói nhỏ để kiểm thử nhanh, không phụ thuộc dung lượng trình duyệt kiểm thử.
    const { bytes } = await buildPack([
      { name: '2. Danh mục 315 mẫu.docx', data: indexDocx() },
      { name: '27. Quyết định mẫu thử.docx', data: templateDocx() },
    ]);
    await page.route('**/assets/mau/mau-pack-TT128.zip', (r) => r.fulfill({ status: 200, contentType: 'application/zip', body: Buffer.from(bytes) }));
    await freshApp(page, '#forms');
    await expect(page.locator('.tt-mau-empty [data-mau-builtin]')).toBeVisible();
    await page.locator('[data-mau-builtin]').first().click();
    await expect(page.locator('.toast').filter({ hasText: 'Đã nạp 1 biểu mẫu chính thức' })).toBeVisible();
    await expect(page.locator('[data-mau-export]')).toBeVisible();
    await expect(page.locator('[data-mau-builtin]')).toHaveCount(0);
    t.assertClean();
  });

  test('tải gói lỗi: báo rõ, nút bấm lại được', async ({ page }) => {
    await page.route('**/assets/mau/mau-pack-TT128.zip', (r) => r.fulfill({ status: 404, body: '' }));
    await freshApp(page, '#forms');
    await page.locator('[data-mau-builtin]').first().click();
    await expect(page.locator('.toast').filter({ hasText: 'mã 404' })).toBeVisible();
    await expect(page.locator('[data-mau-builtin]').first()).toBeEnabled();
  });
});

test('biểu tượng màn hình chính: ảnh PNG cho iPhone (apple-touch-icon) và Android (manifest 192, 512, maskable)', async ({ page, request }) => {
  for (const u of ['/index.html', '/app.html']) {
    await page.goto(u);
    const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect((await request.get('/' + href)).headers()['content-type']).toContain('image/png');
  }
  const man = await (await request.get('/manifest.webmanifest')).json();
  const sizes = man.icons.filter((i) => i.type === 'image/png').map((i) => `${i.sizes}:${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
  for (const i of man.icons) expect((await request.get('/' + i.src)).ok()).toBe(true);
});
