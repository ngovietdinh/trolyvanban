// v2.59: Thư viện pháp luật — chuyên ngành, đọc nguyên văn, tìm nhanh và toàn văn, gợi ý theo tội danh.
import { test, expect } from '@playwright/test';
import { freshApp, trackErrors } from './helpers.mjs';

test.describe('Thư viện pháp luật', () => {
  test('trang chính: chuyên ngành, tìm khi gõ, Enter tìm toàn văn, câu tìm giữ trên URL', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien');
    await expect(page.locator('h1')).toHaveText('Thư viện pháp luật');
    await expect(page.locator('.tv-fields a', { hasText: 'Môi trường' })).toBeVisible();
    const q = page.locator('[data-ls-q]');
    await q.fill('luat bao ve moi truong');
    await expect(page.locator('.tv-results a').first()).toContainText('Luật Bảo vệ môi trường');
    await q.fill('nồng độ cồn');
    await q.press('Enter');
    const full = page.locator('[data-tv-full-out]');
    await expect(full.locator('.tv-grp').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.tv-prog')).toHaveCount(0, { timeout: 20_000 });
    await expect(full).toContainText('168/2024/NĐ-CP');
    await expect(full.locator('mark').first()).toBeVisible();
    await expect(page).toHaveURL(/#thu-vien\?.*nv=1/);
    await full.locator('.tv-grp li a').first().click();
    await expect(page.locator('.tv-article mark').first()).toBeVisible();
    await page.goBack();
    await expect(full.locator('.tv-grp').first()).toBeVisible({ timeout: 20_000 });
    t.assertClean();
  });

  test('chuyên ngành → văn bản → điều; mục lục, chú thích, chuyển điều, văn bản không có', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien/moi-truong');
    await page.locator('.tv-docs a', { hasText: 'Luật Bảo vệ môi trường' }).first().click();
    await expect(page).toHaveURL(/#thu-vien\/vb\/bvmt$/);
    await expect(page.locator('.tv-article[data-tv-art="171"]')).toContainText('Điều khoản chuyển tiếp');
    await expect(page.locator('.tv-info')).toContainText('72/2020/QH14');
    await page.fill('[data-ls-q]', 'điều 3');
    await page.press('[data-ls-q]', 'Enter');
    await expect(page).toHaveURL(/#thu-vien\/vb\/bvmt\/3$/);
    await expect(page.locator('.tv-article')).toHaveCount(1);
    await expect(page.locator('.tv-article h2')).toContainText('Điều 3. Giải thích từ ngữ');
    await expect(page.locator('[data-tv-toc] [aria-current="true"]')).toContainText('Điều 3.');
    await page.locator('.bl-nav').first().getByRole('link', { name: 'Điều 4' }).click();
    await expect(page.locator('.tv-article h2')).toContainText('Điều 4.');
    await page.goto('/app.html#thu-vien/vb/khong-co');
    await expect(page.locator('.page-sub')).toContainText('Không có văn bản này');
    t.assertClean();
  });

  test('theo tội danh: bảng văn bản nên xem; trang điều BLHS và Cây hỏi đáp cũng có', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#thu-vien/toi');
    await page.fill('[data-ls-q]', 'làm giả con dấu');
    await page.locator('.tv-toi a', { hasText: 'Điều 341.' }).click();
    await expect(page).toHaveURL(/#thu-vien\/toi\/341$/);
    // Luật Căn cước chỉ đi kèm điều kiện; bấm vào thì mở đúng khoản được trích.
    const cc = page.locator('.tv-rel tr', { hasText: 'Luật Căn cước' });
    await expect(cc).toHaveCount(1);
    await expect(cc).toContainText('Chỉ khi giấy tờ giả là thẻ căn cước');
    await expect(cc.locator('a')).toHaveAttribute('href', '#thu-vien/vb/can-cuoc/7?k=7');
    await page.goto('/app.html#bo-luat/blhs-2015/341');
    await expect(page.locator('[data-bluat-tv] .tv-rel')).toContainText('Sử dụng con dấu giả');
    t.assertClean();
  });

  test('điện thoại 375px: không cuộn ngang ở các trang', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 780 });
    await freshApp(page, '#thu-vien');
    for (const h of ['', '/moi-truong', '/vb/xp-moi-truong/20', '/toi/235', '/toi']) {
      await page.goto(`/app.html#thu-vien${h}`);
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForTimeout(400);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over, h).toBeLessThanOrEqual(0);
    }
  });
});
