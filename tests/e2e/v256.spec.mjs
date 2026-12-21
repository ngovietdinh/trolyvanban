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

test.describe('v2.56.3 — tải bộ cài máy tính', () => {
  const REL = 'https://api.github.com/repos/ngovietdinh/trolyvanban/releases/latest';
  const openDl = async (page) => {
    await freshApp(page);
    await page.locator('.sidebar [data-download-app], [data-download-app]').first().click();
    return page.locator('.dl-modal');
  };

  test('nút Windows tải bản thường, không lấy nhầm bản bảo mật đứng trước trong danh sách', async ({ page }) => {
    await page.route(REL, (r) =>
      r.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          tag_name: 'v9.2.0',
          assets: ['bao-mat-win-x64.exe', 'mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe'].map((x) => ({ name: `TroLyVanBan-9.2.0-${x}`, size: 262144000, browser_download_url: `https://github.com/ngovietdinh/trolyvanban/releases/download/v9.2.0/TroLyVanBan-9.2.0-${x}` })),
        }),
      }),
    );
    const dlg = await openDl(page);
    await expect(dlg.locator('.dl-card[data-dl="win"]')).toHaveAttribute('href', /\/TroLyVanBan-9\.2\.0-win-x64\.exe$/);
    await expect(dlg.locator('[data-dl="winSecure"]')).toHaveAttribute('href', /-bao-mat-win-x64\.exe$/);
  });

  test('GitHub API hết lượt (403): vẫn tải thẳng bộ cài, không mở trang GitHub', async ({ page }) => {
    await page.route(REL, (r) => r.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
    const dlg = await openDl(page);
    const v = await page.evaluate(async () => (await import('/assets/js/version.js')).APP_VERSION);
    const esc = v.replace(/\./g, '\\.');
    await expect(dlg.locator('.dl-card[data-dl="win"]')).toHaveAttribute('href', new RegExp(`/releases/download/v${esc}/TroLyVanBan-${esc}-win-x64\\.exe$`));
    await expect(dlg.locator('.dl-card[data-dl="macArm"]')).toHaveAttribute('href', new RegExp(`TroLyVanBan-${esc}-mac-arm64\\.dmg$`));
    await expect(dlg.locator('a[target="_blank"]')).toHaveCount(0);
    await expect(dlg).toContainText(`v${v}`);
  });
});
