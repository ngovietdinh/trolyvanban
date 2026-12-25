// v2.60: AI gợi ý điều luật theo vụ việc — che thông tin, đồng ý trước khi gửi, đối chiếu câu trích.
import { test, expect } from '@playwright/test';
import { freshApp, mockClaude, setApiKey, trackErrors } from './helpers.mjs';

const VU = 'Ngày 12/03/2026, tổ công tác kiểm tra nhà Trần Văn Bình (căn cước 001088012345) tại xã Bình An, thu 02 giấy phép lái xe và 01 thẻ căn cước nghi giả cùng 01 con dấu tròn nghi giả. Bình khai đặt mua qua mạng.';
const CHON = '{"tinhTiet":[{"moTa":"Thẻ căn cước nghi giả","vanBan":["can-cuoc"],"tuKhoa":["làm giả thẻ căn cước"]},{"moTa":"Con dấu nghi giả","vanBan":["xp-antt","van-ban-bia"],"tuKhoa":["con dấu giả"]}]}';

/** Trả lời bước 2: chọn đúng mã theo nội dung các điều đã gửi, kèm một câu trích bịa. */
function chon(p) {
  const ma = (re) => p.match(new RegExp(`<dieu ma="(\\d+)">\\n${re}`))?.[1];
  return JSON.stringify({
    goiY: [
      { ma: +ma('Luật Căn cước, Điều 7\\.'), viec: 'dh', tinhTiet: 'Thẻ căn cước thu tại nhà [họ tên 1] nghi bị làm giả', trich: 'Làm giả, sửa chữa, cố ý làm sai lệch nội dung thẻ căn cước' },
      { ma: +ma('Nghị định 282/2025/NĐ-CP, Điều 16\\.'), viec: 'hc', tinhTiet: 'Con dấu tròn nghi giả, nếu không đủ dấu hiệu tội phạm', trich: 'Sử dụng con dấu giả' },
      { ma: 1, viec: 'dh', tinhTiet: 'Câu trích không có trong luật', trich: 'Phạt tù từ 03 năm đến 07 năm đối với người mua' },
    ],
  });
}

test.describe('AI gợi ý theo vụ việc', () => {
  test('che thông tin, hỏi đồng ý, đối chiếu câu trích, bỏ câu bịa', async ({ page }) => {
    const t = trackErrors(page);
    const calls = await mockClaude(page, (b) => (b.messages[0].content.includes('DANH MỤC VĂN BẢN') ? CHON : chon(b.messages[0].content)));
    await freshApp(page);
    await setApiKey(page, 'anthropic', 'sk-ant-good', 'claude-opus-5-5');
    await page.goto('/app.html#legal/341');
    const g = page.locator('.gyai');
    await g.getByLabel('Tóm tắt vụ việc').fill('ngắn');
    await g.getByRole('button', { name: 'Xem nội dung sẽ gửi' }).click();
    await expect(g.locator('.gyai-loi')).toBeVisible();
    await g.getByLabel('Tóm tắt vụ việc').fill(VU);
    await g.getByRole('button', { name: 'Xem nội dung sẽ gửi' }).click();
    const gui = g.getByLabel('Nội dung sẽ gửi tới Claude');
    await expect(gui).toHaveValue(/\[họ tên 1\]/);
    await expect(gui).not.toHaveValue(/Trần Văn Bình|001088012345|Bình khai/);
    expect(calls.length).toBe(0); // chưa đồng ý thì chưa gửi gì
    await g.getByRole('button', { name: 'Đồng ý, gửi tới Claude' }).click();
    await expect(g.locator('.gyai-tom')).toContainText('Giữ lại 2 điều', { timeout: 20_000 });
    await expect(g.locator('.gyai-tom')).toContainText('1 câu trích không khớp nguyên văn');
    expect(calls.length).toBe(2);
    expect(JSON.stringify(calls.map((c) => c.raw))).not.toMatch(/Trần Văn Bình|001088012345/);
    const cc = g.locator('.tv-rel tr', { hasText: 'Luật Căn cước' });
    await expect(cc).toContainText('Trần Văn Bình'); // tên thật chỉ ghép lại trên máy
    await expect(cc.locator('a')).toHaveAttribute('href', '#thu-vien/vb/can-cuoc/7?k=7');
    await expect(g).not.toContainText('Phạt tù từ 03 năm');
    t.assertClean();
  });

  test('AI trả lời sai mẫu thì báo lỗi, giữ nội dung để gửi lại; chưa khai báo AI thì chỉ đường', async ({ page }) => {
    await mockClaude(page, () => 'xin lỗi');
    await freshApp(page, '#legal/341');
    const g = page.locator('.gyai');
    await expect(g).toContainText('Khai báo AI trong Cài đặt');
    await setApiKey(page, 'anthropic', 'sk-ant-good', 'claude-opus-5-5');
    await page.goto('/app.html#legal/341');
    await g.getByLabel('Tóm tắt vụ việc').fill(VU);
    await g.getByRole('button', { name: 'Xem nội dung sẽ gửi' }).click();
    await g.getByRole('button', { name: /Đồng ý/ }).click();
    await expect(g.locator('[role="alert"]')).toContainText('không đúng mẫu');
    await expect(g.getByRole('button', { name: 'Gửi lại' })).toBeVisible();
  });

  test('hồ sơ vụ án: lấy sẵn tóm tắt; điện thoại không cuộn ngang', async ({ page }) => {
    await mockClaude(page, (b) => (b.messages[0].content.includes('DANH MỤC VĂN BẢN') ? CHON : chon(b.messages[0].content)));
    await freshApp(page);
    await setApiKey(page, 'anthropic', 'sk-ant-good', 'claude-opus-5-5');
    await page.goto('/app.html#cases');
    await page.click('[data-new]');
    await page.fill('#c-ten', 'Vụ giấy tờ giả');
    await page.fill('#c-td', '341');
    await page.locator('.modal textarea').first().fill(VU);
    await page.click('.modal button[type="submit"]');
    await expect(page).toHaveURL(/#cases\/.+/);
    await page.click('[data-tab="mau"]');
    const g = page.locator('.gyai');
    await expect(g.getByLabel('Tóm tắt vụ việc')).toHaveValue(VU);
    await expect(page.locator('.ag-grp', { hasText: 'Văn bản chuyên ngành liên quan' })).toBeVisible();
    await page.setViewportSize({ width: 375, height: 800 });
    await g.getByRole('button', { name: 'Xem nội dung sẽ gửi' }).click();
    await g.getByRole('button', { name: /Đồng ý/ }).click();
    await expect(g.locator('.gyai-tom')).toContainText('Giữ lại 2 điều', { timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
