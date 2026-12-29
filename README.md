# SOS · Zone 1

Web app cho team sales Zone 1 (HCM): thông tin cửa hàng, liên hệ, assortment, CTKM, POG, theo dõi vấn đề và tiến độ.

- Giao diện: các file ở thư mục gốc, chạy trên GitHub Pages.
- Máy chủ: `backend/Code.gs`, chạy trên Google Apps Script, đọc và ghi thẳng vào Google Sheets.
- Chạy thử không cần máy chủ: mở trang với `?mock=1` (dữ liệu giả).

## Cấu hình

`config.js`:

```js
window.SOS_CONFIG = { API_URL: 'https://script.google.com/macros/s/…/exec' };
```

Trong project Apps Script, thêm file `Config.gs` (không đưa lên GitHub):

```js
var SOS_IDS = { STORE_MASTER: '…', CAM_NANG: '…', USERS: '…', POG_ROOT: '…' };
```

Lần đầu chạy hàm `setup()` trong trình chỉnh sửa Apps Script, sau đó Deploy → Web app → Execute as: Me, Who has access: Anyone.

## Luồng case

Người phụ trách và thời hạn dưới đây là mặc định app điền sẵn, người tạo đổi được khi tạo hoặc sửa case.

- Giao tự động theo cột "Cơ chế đặt hàng" trong Store list: `Tập trung` (non-PO) → KAM của chuỗi, `Chuỗi lai` (PO) → SS của cửa hàng.
- Hạn tự động từ lúc tạo: Hụt hàng 4 ngày không tính Chủ nhật, loại khác 3 ngày.
- Trạng thái: Mở → Có PO đang giao (SO/Trade, KAM, SS) → Đã giao xong một phần PO (nếu nhiều PO giao lần lượt, vẫn tính hạn) → Đã giao xong PO (SO/Trade, KAM, SS, nhập ngày giao xong, mặc định hôm nay) → Đóng. Các bước PO chỉ có ở case hụt hàng. Trễ hạn là cờ riêng (cột "Trễ hạn?"), không phải trạng thái. Giao xong rồi thì không còn tính trễ hạn.
- Đóng: SS quản lý cửa hàng, KAM, SO/Trade, cần ảnh chụp tại cửa hàng (trừ loại Assortment). Đóng được cả khi PO chưa giao xong.
- Quá hạn giao PO: hiện cảnh báo trong app cho SS của cửa hàng, KAM của chuỗi và SO/Trade.

## Quản lý tài khoản

- Thêm người: thêm dòng trong file PHÂN QUYỀN (USER_NAME, role, HO_TEN, ACTIVE = TRUE) và ghi mật khẩu tạm vào cột "MẬT KHẨU TẠM". Lần đăng nhập đầu sẽ phải đổi mật khẩu.
- Quên mật khẩu: admin vào menu tài khoản → Quản lý tài khoản → Đặt lại.
- Khoá tài khoản: đặt ACTIVE = FALSE.

## Kiểm tra

```
node test/backend.test.js
```
