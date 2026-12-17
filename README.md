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

## Quản lý tài khoản

- Thêm người: thêm dòng trong file PHÂN QUYỀN (USER_NAME, role, HO_TEN, ACTIVE = TRUE) và ghi mật khẩu tạm vào cột "MẬT KHẨU TẠM". Lần đăng nhập đầu sẽ phải đổi mật khẩu.
- Quên mật khẩu: admin vào menu tài khoản → Quản lý tài khoản → Đặt lại.
- Khoá tài khoản: đặt ACTIVE = FALSE.

## Kiểm tra

```
node test/backend.test.js
```
