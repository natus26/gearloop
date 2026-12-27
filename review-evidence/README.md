> Tài liệu lưu phiên kiểm thử gốc. Xem [bốn finding đang nộp](current-review.md) để dùng số thứ tự hiện hành.

# Minh chứng kiểm thử GearLoop DR-F01–F07

Bản gốc dùng để tái hiện là `10b1095`. Kết quả sau sửa trong thư mục này được ghi khi chạy bản gộp `328fa04` trên Docker và PostgreSQL riêng, gồm 7 ca đích và 813/813 test Vitest. Các nhánh `fix/dr-f01-…` đến `fix/dr-f07-…` chứa diff riêng để xem từng lỗi.

- [Log 7 ca đích](results/targeted.txt)
- [Log toàn bộ Vitest](results/vitest.txt)
- [Đối chiếu nguyên nhân và kết quả trước–sau](results/summary.md)

## Chuẩn bị

Trong một bản clone phục vụ demo, chọn commit cần thử và chạy Docker Compose gốc. Từ thư mục gốc của repo:

```powershell
docker compose -p gearloop-review-demo up -d --build
curl.exe -fsS http://127.0.0.1:4300/api/health
```

Chờ health trả `ok`. Thư mục minh chứng nằm trên nhánh `review/dr-test-evidence`. Nếu checkout baseline hoặc một nhánh sửa riêng, giữ các file trong thư mục này ở một clone riêng hoặc tải các script được liên kết. Trong ví dụ bên dưới, `$ev` là đường dẫn tuyệt đối tới thư mục `review-evidence`. Bản gốc tự nạp seed. Bản gộp cần nạp dữ liệu mẫu một lần trên DB demo mới:

```powershell
docker compose -p gearloop-review-demo exec app npm run db:seed
```

Các ca trình duyệt dùng Microsoft Edge, Python và Playwright. Cài Playwright bằng `python -m pip install playwright`. Khai báo `$env:GEARLOOP_DEMO_PASSWORD` bằng mật khẩu seed ghi trong README của dự án. Nếu dùng cổng khác, đặt `$env:GEARLOOP_TEST_BASE_URL` theo địa chỉ app thực tế.

## DR-F01

Dùng [fixture 24 thiết bị](cases/utilization-fixture.sql) cho Mai và [script Playwright](cases/utilization_pagination.py). Chạy trên DB demo riêng vì fixture tạo bản ghi. Script ghi JSON và ảnh cạnh file Python.

```powershell
Get-Content -Raw "$ev/cases/utilization-fixture.sql" | docker compose -p gearloop-review-demo exec -T db psql -X -U gearloop -d gearloop -v ON_ERROR_STOP=1
python -X utf8 "$ev/cases/utilization_pagination.py" before
```

Trên baseline, assertion dừng sau khi phát hiện Trang sau gửi cỡ 10 và lặp 10 ID. Sau khi build lại từ nhánh sửa và nạp cùng fixture, chạy với nhãn `after`. Kỳ vọng trang tiếp theo vẫn dùng cỡ 20, không trùng ID.

## DR-F02

Dùng [script ba tài khoản](cases/expanded_dr.py) trên baseline mới seed. Một lần chạy bao gồm F02, F04 và F05:

```powershell
python -X utf8 "$ev/cases/expanded_dr.py"
```

An đặt Sony, Linh lưu cảnh báo cho ngày vừa bị đặt, Mai duyệt rồi hủy. Đối chiếu số kết quả tìm kiếm 0 → 1 và số thông báo NTF-014 mới là 0. Script lưu lại tin làm đối chứng và ghi `DR-release-alert.json`. Bản sửa phải phát đúng một thông báo ngay sau hủy. Script trên được viết để xác nhận hành vi baseline.

## DR-F03

Dùng [script đổi mốc nửa đêm](cases/dr-midnight.cjs) khi Sony #1 còn rảnh hôm nay và ngày mai UTC:

```powershell
Get-Content -Raw "$ev/cases/dr-midnight.cjs" | docker compose -p gearloop-review-demo exec -T -w /app app node --require tsx/cjs
```

Baseline vẫn trả hôm qua sau 00:00:01 UTC. Khi chạy bản sửa, đổi assertion cuối sang ngày mới để xác nhận kết quả khớp DB.

## DR-F04

Dùng [script ba tài khoản](cases/expanded_dr.py) như F02. Script mở danh sách có Sony, nhập khoảng ngày đảo ngược ở tương lai, xác nhận baseline báo lỗi và thay danh sách bằng 0 tin. Bản sửa phải giữ URL và danh sách rồi cho gửi một khoảng ngày hợp lệ.

## DR-F05

Dùng [script ba tài khoản](cases/expanded_dr.py) như F02. Sau khi Mai hủy đơn đã duyệt, An đọc hướng dẫn trong lịch sử và thử đặt đơn mà không chọn phiếu. Baseline ghi tự áp dụng, đơn giảm 0 đồng và phiếu vẫn AVAILABLE. Bản sửa ghi rõ thao tác chọn phiếu.

## DR-F06

Dùng [script hai mức trần](cases/dr-deposit-preview.cjs) với Sony #1 còn ngày rảnh:

```powershell
Get-Content -Raw "$ev/cases/dr-deposit-preview.cjs" | docker compose -p gearloop-review-demo exec -T -w /app app node --require tsx/cjs
```

Baseline ở trần 20% báo 19.250.000 đồng khi booking và ledger giữ 11.000.000 đồng. Mỗi kịch bản rollback. Khi thử bản sửa, truyền `item.depositCapPercent` vào phép tính preview rồi kiểm chi tiết, preview, booking và ledger bằng nhau.

## DR-F07

1. Dựng một stack thử dùng DB demo mới. Đăng nhập bằng tài khoản Mai ghi trong README của dự án. Mở `/items/new`, đăng một thiết bị với ảnh PNG/JPG, lịch rảnh, điểm nhận đồ và tiêu đề duy nhất. Ghi ID mới. Mở `/api/items/<id>` và xác nhận HTTP 200.
2. Kiểm tra ba bảng trước khi restart. Kết quả cần là `0|0|0`.

   ```powershell
   $sql = 'SELECT (SELECT count(*) FROM "Booking"), (SELECT count(*) FROM "DepositLedger"), (SELECT count(*) FROM "AuditLog");'
   $sql | docker compose -p gearloop-review-demo exec -T db psql -X -U gearloop -d gearloop -At
   ```

3. Chỉ khởi động lại ứng dụng rồi đợi health báo sẵn sàng:

   ```powershell
   docker compose -p gearloop-review-demo restart app
   curl.exe --retry 30 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:4300/api/health
   ```

4. Mở lại cùng API và danh sách của Mai. Trên baseline, API trả 404 và danh sách mất tin. Trên bản sửa, hai lần restart giữ nguyên tin #5 và API vẫn trả 200.
