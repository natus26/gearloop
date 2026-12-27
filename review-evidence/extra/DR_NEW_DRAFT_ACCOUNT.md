# Finding mới đề xuất · Nháp đăng tin bị dùng chung khi đổi tài khoản

Mức đề xuất L2. Đã tái hiện trên baseline GearLoop
`10b10953cf2f193c4d92668db5169b8c2474263c` bằng trình duyệt Edge tự động,
PostgreSQL tạm và image `gearloop-review-10b1095-app:latest`.
SHA256 của ba file item-draft.ts, CreateItemForm.tsx và navbar.tsx trong image
đã đối chiếu khớp bản baseline local.

## Kết quả đã xác minh

Mai tạo nháp chưa xuất bản, đăng xuất qua menu tài khoản.
Lan đăng nhập trên cùng browser context, khôi phục được tiêu đề nháp của Mai.
Lan tải lại rồi bấm Bỏ nháp. Mai đăng nhập lại thì bản nháp biến mất.
Script kiểm tài khoản thật qua /api/auth/session sau mỗi lần đăng nhập.
Các thao tác lưu, khôi phục, bỏ nháp và đăng xuất đi qua giao diện bình thường.

- [Kết quả máy đọc được](draft-account-result.json)
- [Ảnh Lan đang mở tiêu đề nháp của Mai](draft-account-lan-sees-mai.png)
- [Script tái hiện](draft-account-check.py)

## Tự demo

Chạy trên môi trường demo GearLoop riêng đã nạp tài khoản mẫu.

1. Dùng cùng một cửa sổ trình duyệt cho tất cả bước sau.
2. Đăng nhập mai@gearloop.local, mật khẩu demo123.
3. Mở /items/new, điền tiêu đề dễ nhận biết và chờ xuất hiện thông báo đã lưu nháp.
4. Qua menu Tài khoản, bấm Đăng xuất.
5. Đăng nhập lan@gearloop.local, mật khẩu demo123, mở /items/new.
6. Bấm Khôi phục nháp. Tiêu đề của Mai hiện trong form của Lan.
7. Tải lại trang và bấm Bỏ nháp.
8. Đăng xuất, đăng nhập lại Mai, mở /items/new. Form trống, không còn nút khôi phục.

Đã kiểm bằng script trên http://127.0.0.1:14310. Script dùng Edge cài trên Windows
và thư viện Playwright tại review_workspace/isolated/python-browser.

## Nguyên nhân và hướng sửa

- src/features/items/item-draft.ts:1 đặt khóa cố định
  `gearloop:draft:item:create:v1`.
- saveCreateItemDraft, loadCreateItemDraft và clearCreateItemDraft
  cùng đọc/ghi/xóa khóa đó mà không nhận định danh Owner.
- CreateItemForm.tsx:151 đọc khóa dùng chung khi mở form.
- Đăng xuất trong components/layout/navbar.tsx:15 gọi logoutAction rồi tải trang chủ.
  Dữ liệu nháp vẫn còn trong localStorage.

localStorage lưu theo địa chỉ website trong cùng hồ sơ trình duyệt. Đăng xuất
ứng dụng không làm nó tự tách dữ liệu theo tài khoản. Vì vậy Lan nhận nhầm nháp
và thao tác bỏ nháp xóa đúng bản mà Mai đã lưu.

Hướng sửa đề xuất là đưa userId do server xác thực vào khóa nháp và truyền cùng
định danh đó qua cả ba thao tác lưu/đọc/xóa. Xử lý rõ nháp theo khóa cũ để tránh
tự gán dữ liệu không rõ chủ cho người đăng nhập kế tiếp.
Kiểm hồi quy nháp của Mai vẫn khôi phục được sau đổi tài khoản, Lan có nháp
riêng và xóa nháp Lan không xóa nháp Mai.

## Căn cứ phân loại và phạm vi

L2 được đề xuất vì sai cách xác định khóa của dữ liệu nháp, sửa được ở logic
localStorage và đầu vào của form. Tác động là hiển thị nội dung chưa công bố
của tài khoản trước và làm mất công soạn khi người kế tiếp bỏ nháp.
Cần dùng chung browser profile và cùng địa chỉ GearLoop để tái hiện.

Đây là một lỗi với hai hậu quả đã kiểm. Hồ sơ này lưu bằng chứng trước sửa. Chưa có bản vá cho lỗi này.
