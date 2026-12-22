// v2.57: Văn bản phối hợp với Viện kiểm sát — danh sách, tìm trong nguyên văn, đọc từng điều; không gắn nhầm liên kết BLHS.
import { test, expect } from '@playwright/test';
import { freshApp, trackErrors } from './helpers.mjs';

test.describe('Văn bản phối hợp với Viện kiểm sát', () => {
  test('danh sách, tìm, mở điều, chuyển điều', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/vks');
    await expect(page.locator('.page-title')).toHaveText('Văn bản phối hợp với Viện kiểm sát');
    await expect(page.locator('.vks-table tbody tr')).toHaveCount(8);
    await page.fill('[data-ls-q]', 'bao linh');
    await expect(page.locator('.vks-results h2')).toContainText('kết quả cho');
    await page.locator('.vks-results a', { hasText: 'Áp dụng biện pháp bảo lĩnh' }).first().click();
    await expect(page).toHaveURL(/#bo-luat\/ttlt-01-2026\/21\?q=bao/);
    await expect(page.locator('[data-bluat-article="21"] .bl-title')).toHaveText('Điều 21. Áp dụng biện pháp bảo lĩnh');
    await expect(page.locator('.vks-toc [aria-current="true"]')).toContainText('Điều 21.');
    await page.getByRole('link', { name: 'Điều 22' }).first().click();
    await expect(page).toHaveURL(/#bo-luat\/ttlt-01-2026\/22$/);
    // Chữ "Điều N" trong thông tư không được gắn liên kết sang BLHS.
    await expect(page.locator('.vks-page .law-link')).toHaveCount(0);
    t.assertClean();
  });
  test('toàn văn, mục lục theo chương; liên kết từ trang BLHS; không cuộn ngang ở 375px', async ({ page }) => {
    const t = trackErrors(page);
    await page.setViewportSize({ width: 375, height: 800 });
    await freshApp(page, '#bo-luat');
    await page.click('[data-bluat-vks]');
    await expect(page).toHaveURL(/#bo-luat\/vks$/);
    await page.click('[data-vks-doc="ttlt-02-2026"]');
    await expect(page.locator('.bluat-info')).toContainText('01/05/2026');
    await expect(page.locator('.vks-page .bl-main .bl-article')).toHaveCount(23);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(375);
    t.assertClean();
  });
});
