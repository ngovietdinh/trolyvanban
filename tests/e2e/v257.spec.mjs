// v2.57: Hồ sơ vụ án (Cơ quan điều tra) → tab "Án lệ liên quan": theo tội danh và theo nội dung hồ sơ; xem, xuất Word.
import { test, expect } from '@playwright/test';
import { trackErrors, freshApp } from './helpers.mjs';

/** Tạo hồ sơ thẳng qua kho dữ liệu (biểu mẫu tạo hồ sơ đã có kiểm thử riêng ở legal.spec) rồi mở hồ sơ. */
async function newCase(page, { td = [], tomTat = '' } = {}) {
  await freshApp(page, '#cases');
  const id = await page.evaluate(
    async ({ td, tomTat }) => (await import('/assets/js/legal/repo.js')).casesRepo.save({ ten: 'Vụ tham ô tại Ban QLDA huyện Yên Mô', toiDanh: td, tomTat, persons: [] }).id,
    { td, tomTat },
  );
  await page.goto(`/app.html#cases/${id}`);
  await expect(page.locator('.case-head h1')).toHaveText('Vụ tham ô tại Ban QLDA huyện Yên Mô');
}

test.describe('v2.57 — án lệ liên quan trong hồ sơ vụ án', () => {
  test('theo tội danh và theo nội dung; xem, xuất Word; tab nằm trên đường dẫn', async ({ page }) => {
    const t = trackErrors(page);
    await newCase(page, { td: ['353', '222'], tomTat: 'Kế toán lập chứng từ khống chiếm đoạt tiền ngân sách, giá trị tài sản bị chiếm đoạt được xác định theo tổng số tiền các lần chiếm đoạt.' });
    await page.locator('[data-tab="an-le"]').click();
    await expect(page).toHaveURL(/#cases\/[^/]+\/an-le$/);
    const body = page.locator('[data-body]');
    // Theo tội danh: án lệ 19/2018/AL ghi Điều 353 (tham ô).
    await expect(body.locator('.al-rel').filter({ hasText: '19/2018/AL' })).toContainText('Điều 353');
    // Theo nội dung: cụm từ khóa "tài sản bị chiếm đoạt" của án lệ 29/2019/AL.
    await expect(body.locator('.al-rel').filter({ hasText: '29/2019/AL' })).toContainText('tài sản bị chiếm đoạt');
    await expect(body).toContainText('Giải pháp pháp lý');
    // Xem toàn văn.
    await body.locator('[data-alr-view="19/2018/AL"]').click();
    const dlg = page.locator('.modal').filter({ hasText: 'Án lệ 19/2018/AL' });
    await expect(dlg.locator('.al-view')).toContainText('Giải pháp pháp lý');
    const [dl] = await Promise.all([page.waitForEvent('download'), dlg.locator('[data-al-word]').click()]);
    expect(dl.suggestedFilename()).toMatch(/^an-le-19-2018-al\.docx$/i);
    await dlg.locator('[data-close]').last().click();
    // Xuất cả danh sách.
    const [dl2] = await Promise.all([page.waitForEvent('download'), body.locator('[data-alr-word-all]').click()]);
    expect(dl2.suggestedFilename()).toMatch(/^tuyen-tap-\d+-an-le\.docx$/i);
    // Tải lại trang vẫn ở tab Án lệ liên quan.
    await page.reload();
    await expect(page.locator('[data-tab="an-le"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-body] .al-rel').first()).toBeVisible();
    t.assertClean();
  });

  test('hồ sơ chưa có tội danh và nội dung: nói rõ thiếu gì, có nút ghi tội danh', async ({ page }) => {
    await newCase(page);
    await page.locator('[data-tab="an-le"]').click();
    const body = page.locator('[data-body]');
    await expect(body).toContainText('Hồ sơ chưa ghi tội danh');
    await expect(body).toContainText('Chưa đủ nội dung để so');
    await body.locator('[data-al-edit]').click();
    // Hộp thoại tự đặt con trỏ vào ô đầu tiên sau 30ms: chờ xong rồi mới gõ, kẻo chữ rơi vào ô tên vụ án.
    await expect(page.locator('#c-ten')).toBeFocused();
    await page.fill('#c-td', '123');
    await page.locator('.modal button[type="submit"]').click();
    await expect(page.locator('[data-body] .al-rel').filter({ hasText: '01/2016/AL' })).toBeVisible();
  });

  test('không tải được dữ liệu án lệ: báo lỗi, bấm Tải lại được', async ({ page }) => {
    let fail = true;
    await page.route('**/assets/data/an-le.json', (r) => (fail ? r.fulfill({ status: 503, body: '' }) : r.continue()));
    await newCase(page, { td: ['353'] });
    await page.locator('[data-tab="an-le"]').click();
    await expect(page.locator('[data-body]')).toContainText('Chưa tải được dữ liệu án lệ');
    fail = false;
    await page.locator('[data-al-retry]').click();
    await expect(page.locator('[data-body] .al-rel').filter({ hasText: '19/2018/AL' })).toBeVisible();
  });
});
