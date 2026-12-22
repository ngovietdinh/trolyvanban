// v2.58: ô tìm thông minh ở mỗi mục Pháp luật; án lệ có sẵn, tự hiện theo tội danh (Cây hỏi đáp, trang điều BLHS).
import { test, expect } from '@playwright/test';
import { freshApp, trackErrors } from './helpers.mjs';

test.describe('Tìm thông minh trong Pháp luật', () => {
  test('BLHS: lời thường → kết quả xếp hạng, câu tìm trên URL, mở điều tô sáng, quay lại kết quả; số khoản mở đúng dòng', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/blhs-2015');
    const q = page.locator('[data-ls-q]');
    await expect(q).toBeVisible();
    await q.fill('an trom xe may');
    const res = page.locator('.ls-results');
    await expect(res.locator('.ls-also')).toContainText('trộm cắp tài sản');
    await expect(res.locator('li').first()).toContainText('Điều 173.');
    await expect(page).toHaveURL(/#bo-luat\/blhs-2015\?q=an\+trom\+xe\+may$/);
    await res.locator('li a').first().click();
    await expect(page).toHaveURL(/#bo-luat\/blhs-2015\/173\?q=/);
    await expect(page.locator('[data-bluat-article="173"] mark').first()).toBeVisible();
    await expect(q).toHaveValue('an trom xe may');
    await page.reload();
    await expect(page.locator('[data-bluat-article="173"] mark').first()).toBeVisible();
    await page.locator('.ls-back').click();
    await expect(res.locator('li').first()).toContainText('Điều 173.');
    // Gõ số khoản: chỉ gợi ý khi đang gõ, Enter mới mở và tô đúng khoản.
    await q.fill('k2 đ134');
    await expect(res.locator('li').first()).toContainText('Điều 134 khoản 2.');
    await q.press('Enter');
    await expect(page).toHaveURL(/#bo-luat\/blhs-2015\/134\?k=2$/);
    await expect(page.locator('.bl-vb p.bl-hit')).toHaveText(/^2\. /);
    // Tìm cùng câu ở bộ luật khác.
    await q.fill('giet nguoi');
    await page.locator('.ls-other a', { hasText: 'BLHS 1999' }).click();
    await expect(page).toHaveURL(/#bo-luat\/blhs-1999\?q=giet\+nguoi$/);
    await expect(page.locator('.ls-results li').first()).toContainText('Điều 93.');
    t.assertClean();
  });

  test('Nghị quyết, công văn, thông tư VKS, án lệ: mỗi trang có ô tìm; hiểu lời thường', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/vb/cv-732-2026');
    await page.fill('[data-ls-q]', 'tu hinh');
    await expect(page.locator('.ls-results h2')).toContainText('kết quả cho “tu hinh”');
    await page.locator('.ls-results li a').first().click();
    await expect(page).toHaveURL(/cv-732-2026\?q=tu\+hinh&a=/);
    await page.goto('/app.html#bo-luat/vks');
    await page.fill('[data-ls-q]', 'tai ngoai');
    await expect(page.locator('.ls-results .ls-also')).toContainText('bảo lĩnh');
    await expect(page.locator('.ls-results li').first()).toContainText('bảo lĩnh');
    await page.goto('/app.html#bo-luat/ttlt-05-2026');
    await page.fill('[data-ls-q]', 'điều 3');
    await page.press('[data-ls-q]', 'Enter');
    await expect(page).toHaveURL(/#bo-luat\/ttlt-05-2026\/3$/);
    await page.goto('/app.html#toa-an/an-le');
    await page.fill('[data-ls-q]', 'điều 123');
    await expect(page.locator('.al-table tbody tr')).toHaveCount(8);
    await expect(page).toHaveURL(/#toa-an\/an-le\?q=/);
    t.assertClean();
  });

  test('Cây hỏi đáp: tìm bằng lời thường; tội danh có phần Án lệ liên quan, xem toàn văn; trang điều BLHS cũng có', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#legal');
    await page.fill('[data-q]', 'an trom');
    await expect(page.locator('.lg-also')).toContainText('trộm cắp tài sản');
    await expect(page.locator('.lg-hits [data-crime="173"]')).toBeVisible();
    await page.goto('/app.html#legal/123');
    const sec = page.locator('[data-lg-anle] .al-rel-sec');
    await expect(sec).toContainText('Án lệ liên quan Điều 123');
    await expect(sec.locator('tbody tr', { hasText: '47/2021/AL' })).toBeVisible();
    await expect(sec.locator('tbody tr', { hasText: '01/2016/AL' })).toBeVisible();
    await sec.locator('[data-alr-view="47/2021/AL"]').click();
    await expect(page.locator('.modal .al-view')).toContainText('Tình huống án lệ');
    await page.locator('.modal [data-close]').last().click();
    await page.goto('/app.html#bo-luat/blhs-2015/173');
    await expect(page.locator('[data-bluat-anle] .al-rel-sec')).toContainText('74/2025/AL');
    // BLHS 2026: đổi số điều về BLHS 2015 để tìm án lệ (Điều 105 BLHS 2026 = Điều 123 BLHS 2015).
    await page.goto('/app.html#bo-luat/blhs-2026/105');
    await expect(page.locator('[data-bluat-anle] .al-rel-sec')).toContainText('47/2021/AL');
    t.assertClean();
  });

  test('điện thoại 375px: ô tìm và kết quả không cuộn ngang', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await freshApp(page, '#bo-luat/blhs-2015?q=lua+tien+qua+mang');
    await expect(page.locator('.ls-results li').first()).toContainText('Điều 174.');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(375);
    const h = await page.locator('[data-ls-q]').evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(44);
    // Kết quả nằm ngay dưới ô tìm, thấy được không cần cuộn.
    const top = await page.locator('.ls-results').evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeLessThan(800);
  });
});
