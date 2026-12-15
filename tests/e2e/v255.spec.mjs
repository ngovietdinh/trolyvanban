// v2.55: Tải sách bình luận và gói biểu mẫu đang lưu trên máy về thành tệp, nạp lại ở trang / máy khác.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { trackErrors, freshApp } from './helpers.mjs';
import { buildPack } from '../../assets/js/legal/mau-pack.js';
import { templateDocx, indexDocx } from '../fixtures/mau-synth.mjs';

// Sách mẫu tự tạo (không phải sách thật).
const BOOK = ['BÌNH LUẬN KHOA HỌC', 'BỘ LUẬT HÌNH SỰ MẪU', 'PHẦN THỨ HAI', 'CÁC TỘI PHẠM', 'CHƯƠNG XVI', 'CÁC TỘI XÂM PHẠM SỞ HỮU', ...Array.from({ length: 55 }, (_, i) => `Điều ${168 + i}. Tội mẫu số ${168 + i}\nNội dung điều luật mẫu ${168 + i}.\nBình luận\nBình luận mẫu của điều ${168 + i}.`)].join('\n');

test.describe('v2.55 — tải sách bình luận, gói biểu mẫu về để chuyển sang trang khác', () => {
  test('sách bình luận: Tải sách về → gỡ → nạp lại tệp vừa tải, nội dung giữ nguyên', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#binh-luan');
    await page.locator('[data-bl-file]').first().setInputFiles({ name: 'binh-luan-mau.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK) });
    await expect(page.locator('.bl-toc')).toContainText('Điều 173.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-bl-export]')]);
    expect(dl.suggestedFilename()).toBe('Binh-luan-BLHS-2015.json');
    const saved = readFileSync(await dl.path());
    page.once('dialog', (d) => d.accept());
    await page.locator('.bl-more summary').click();
    await page.click('[data-bl-remove]');
    await page.click('[data-yes]');
    await expect(page.locator('.bl-empty')).toBeVisible();
    await page.locator('[data-bl-file]').first().setInputFiles({ name: 'Binh-luan-BLHS-2015.json', mimeType: 'application/json', buffer: saved });
    await expect(page.locator('.bl-toc')).toContainText('Điều 173.');
    await page.goto('/app.html#binh-luan/173');
    await expect(page.locator('.bl-page')).toContainText('Bình luận mẫu của điều 173.');
    t.assertClean();
  });

  test('gói biểu mẫu: Tải gói về → gỡ → nạp lại tệp vừa tải', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#forms');
    const { bytes } = await buildPack([
      { name: '2. Danh mục 315 mẫu.docx', data: indexDocx() },
      { name: '27. Quyết định mẫu thử.docx', data: templateDocx() },
      { name: '2A. Biên bản mẫu thử.docx', data: templateDocx() },
    ]);
    await page.setInputFiles('[data-mau-import]', { name: 'goi-mau-thu.zip', mimeType: 'application/zip', buffer: Buffer.from(bytes) });
    await expect(page.locator('.toast').filter({ hasText: 'Đã nạp 2 biểu mẫu chính thức' })).toBeVisible();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mau-export]')]);
    expect(dl.suggestedFilename()).toMatch(/^mau-pack-TT128-2-mau\.zip$/);
    const saved = readFileSync(await dl.path());
    page.once('dialog', (d) => d.accept());
    await page.click('[data-mau-remove]');
    await expect(page.locator('.tt-mau-empty')).toBeVisible();
    await page.setInputFiles('[data-mau-import]', { name: dl.suggestedFilename(), mimeType: 'application/zip', buffer: saved });
    await expect(page.locator('.toast').filter({ hasText: 'Đã nạp 2 biểu mẫu chính thức' }).last()).toBeVisible();
    await page.fill('[data-q]', '27');
    await expect(page.locator('a.tt-form-item[href="#forms/m27"]')).toContainText('Mẫu 27');
    t.assertClean();
  });
});
