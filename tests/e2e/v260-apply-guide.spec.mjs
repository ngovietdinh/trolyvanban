// v2.60: gợi ý nghiên cứu, áp dụng — điều luật ↔ mẫu TT 128 ↔ chuyên ngành ↔ hồ sơ vụ án.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createZip, readZip } from '../../assets/js/lib/docx.js';
import { freshApp, trackErrors } from './helpers.mjs';

/** Gói rút gọn lấy từ gói thật: trình duyệt kiểm thử không đủ hạn mức lưu cả 309 mẫu. */
async function smallPack(page, ids) {
  const src = await readZip(readFileSync(new URL('../../assets/mau/mau-pack-TT128.zip', import.meta.url)));
  const meta = JSON.parse(new TextDecoder().decode(await src.read('mau-pack.json')));
  const forms = meta.forms.filter((f) => ids.includes(f.id));
  const docx = await Promise.all(ids.map(async (id) => ({ name: `docx/${id}.docx`, data: await src.read(`docx/${id}.docx`) })));
  const body = Buffer.from(createZip([{ name: 'mau-pack.json', data: JSON.stringify({ ...meta, forms, count: forms.length }) }, ...docx]));
  await page.route('**/assets/mau/mau-pack-TT128.zip', (r) => r.fulfill({ status: 200, contentType: 'application/zip', body }));
}

const ad = (page) => page.locator('.ag-sec');
const go = (page, hash) => page.evaluate((h) => (location.hash = h), hash);

test.describe('Gợi ý nghiên cứu, áp dụng', () => {
  test('điều BLTTHS → mẫu; điều chung gập lại; mở mẫu khi chưa nạp gói thì mời nạp', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien/vb/bltths-2015/143');
    await expect(ad(page)).toContainText('Mẫu văn bản áp dụng Điều 143');
    await expect(ad(page).locator('a', { hasText: 'Quyết định khởi tố vụ án hình sự' })).toHaveAttribute('href', '#forms/m27');
    await go(page, '#thu-vien/vb/bltths-2015/90');
    await expect(ad(page)).toContainText('phần mềm gợi ý');
    await go(page, '#thu-vien/vb/bltths-2015/36');
    await expect(ad(page)).toContainText('Điều chung');
    await expect(ad(page).locator('.ag-mau')).toBeHidden();
    await go(page, '#thu-vien/vb/bltths-2015/143');
    await ad(page).locator('a', { hasText: 'Quyết định khởi tố vụ án hình sự' }).first().click();
    await expect(page.locator('[data-mau-builtin]').first()).toBeVisible();
    t.assertClean();
  });

  test('Cây hỏi đáp Điều 174: thời hạn theo khoản, căn cứ mở nguyên văn, mẫu mang theo tội danh', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#legal/174');
    await expect(ad(page)).toContainText('Gợi ý nghiên cứu, áp dụng Điều 174', { timeout: 15_000 });
    const k4 = ad(page).locator('.ag-khung tbody tr').nth(3);
    await expect(k4).toContainText('Đặc biệt nghiêm trọng');
    await expect(k4).toContainText('2 lần, mỗi lần 04 tháng');
    const nc = ad(page).locator('.ag-grp', { hasText: 'biện pháp ngăn chặn' }).first();
    await nc.locator('summary').click();
    await expect(nc).toContainText('khoản 4 (mức cao nhất từ 20 năm tù trở lên)');
    await expect(nc.locator('a', { hasText: /^172$/ })).toHaveAttribute('href', '#thu-vien/vb/bltths-2015/172');
    await ad(page).locator('.ag-grp > summary', { hasText: 'Giám định' }).click();
    await expect(ad(page).locator('a[href="#forms/m178?dieu=174&cm=tai-chinh"]')).toBeVisible();
    await expect(ad(page)).not.toContainText('Pháp nhân thương mại');
    t.assertClean();
  });

  test('chuyên ngành: tội danh, việc cần làm; trang tội danh có đủ gợi ý, pháp nhân, xử phạt hành chính', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien/moi-truong');
    await page.locator('.tv-mucs a', { hasText: 'Việc và mẫu' }).click();
    await expect(page.locator('.ag-table')).toContainText('mức độ ô nhiễm môi trường');
    await expect(page.locator('.ag-table')).toContainText('Pháp nhân thương mại');
    await page.locator('.tv-mucs a', { hasText: 'Tội danh' }).click();
    await expect(page).toHaveURL(/muc=toi$/);
    await page.locator('.ag-toi a', { hasText: 'Điều 235' }).click();
    await expect(ad(page)).toContainText('Kê biên', { timeout: 15_000 });
    await page.click('[data-tv-toi-viec]');
    await expect(ad(page).locator('h2')).toBeInViewport();
    await expect(ad(page).locator('a', { hasText: 'Quyết định khởi tố bị can đối với pháp nhân' }).first()).toBeVisible();
    await expect(ad(page)).toContainText('412/2026/NĐ-CP');
    t.assertClean();
  });

  test('cả 15 chuyên ngành đều có tội danh và việc cần làm', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien');
    const ids = await page.locator('.tv-fields a[href^="#thu-vien/"]').evaluateAll((l) => [...new Set(l.map((a) => a.getAttribute('href')))]);
    expect(ids.length).toBe(15);
    for (const h of ids) {
      await go(page, `${h}?muc=viec`);
      await expect(page.locator('.ag-table tbody tr').first()).toBeVisible();
      await go(page, `${h}?muc=toi`);
      await expect(page.locator('.ag-toi td a').first()).toBeVisible();
    }
    t.assertClean();
  });

  test('hồ sơ vụ án: mở mẫu điền sẵn tên vụ, tội danh, nội dung giám định; lập xong thì ghi “đã lập”', async ({ page }) => {
    const t = trackErrors(page);
    await smallPack(page, ['m27', 'm178']);
    await freshApp(page, '#cases');
    await page.click('[data-new]');
    await page.fill('#c-ten', 'Vụ xả thải tại xã Bình An');
    await page.fill('#c-td', '235');
    await page.click('.modal button[type="submit"]');
    await expect(page).toHaveURL(/#cases\/.+/);
    await page.click('[data-tab="mau"]');
    await ad(page).locator('.ag-grp > summary', { hasText: 'Giám định' }).click();
    await ad(page).locator('a[href^="#forms/m178"]').first().click();
    await page.locator('[data-mau-builtin]').first().click();
    await expect(page.locator('.tt-can')).toContainText('205', { timeout: 20_000 });
    await expect(page.locator('[data-key="k16"]')).toHaveValue(/Giám định mẫu chất thải/);
    await expect(page.locator('#mf-case option:checked')).toHaveText(/Bình An/);
    await page.click('[data-save]');
    await go(page, '#cases');
    await page.locator('a', { hasText: 'Vụ xả thải tại xã Bình An' }).first().click();
    await page.click('[data-tab="mau"]');
    await expect(ad(page).locator('.ag-mau em', { hasText: 'đã lập' }).first()).toBeAttached();
    await ad(page).locator('.ag-grp summary', { hasText: 'khởi tố' }).first().click();
    await ad(page).locator('a[href^="#forms/m27?"]').click();
    await expect(page.locator('[data-key="dieuBLHS"]')).toHaveValue('235');
    await expect(page.locator('[data-key="tenVu"]')).toHaveValue('Vụ xả thải tại xã Bình An');
    t.assertClean();
  });
});
