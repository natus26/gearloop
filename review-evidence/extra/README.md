# Bằng chứng DR-F08–F10

Các ca chạy trên GearLoop baseline
`10b10953cf2f193c4d92668db5169b8c2474263c`.

| Finding | Mức đề xuất | Hồ sơ | Kết quả |
| --- | --- | --- | --- |
| F08 · Nháp dùng chung khi đổi Owner | L2 | [Giải thích và demo](DR_NEW_DRAFT_ACCOUNT.md) | [JSON](draft-account-result.json) · [Ảnh](draft-account-lan-sees-mai.png) |
| F09 · Hai booking cùng thiết bị đều PICKED_UP | L3 | [Giải thích](DR_TWO_MORE_FINDINGS.md#a-l3-đề-xuất--hai-người-cùng-được-ghi-nhận-đang-giữ-một-thiết-bị) | [JSON](extra-two-results.json) |
| F10 · Tổng tiền vượt miền Int gây 500 | L2 | [Giải thích](DR_TWO_MORE_FINDINGS.md#b-l2-đề-xuất--giá-được-chấp-nhận-nhưng-tổng-tiền-làm-api-đặt-thuê-lỗi-500) | [JSON](extra-two-results.json) |

Đây là kết quả tái hiện trước sửa. Mức L3 của F09 là đề xuất dựa vào tính nhất
quán bàn giao, đặc tả chưa viết riêng quy tắc trả trễ. F10 là ca biên tổng tiền
lớn. Các ca F09–F10 gọi service thật, dùng PostgreSQL thật; F10 gọi thêm withApi.
F08 đã kiểm qua Edge. Các ca này chưa có bản vá và kết quả sau sửa.

## Chạy F08

Dựng baseline trên DB demo riêng, nạp tài khoản mẫu. Làm theo 8 bước của
[hồ sơ F08](DR_NEW_DRAFT_ACCOUNT.md#tự-demo). Tài khoản Mai và Lan có mật khẩu
mẫu demo123. Dùng cùng browser profile và cùng địa chỉ website.
[Script Playwright](draft-account-check.py) chạy với Edge trên Windows.
Script gốc dùng thư viện tại review_workspace/isolated/python-browser của
workspace review và địa chỉ localhost:14310. Có thể cấu hình thư viện
Playwright tương ứng trong môi trường riêng để chạy script.

## Chạy F09–F10 trên workspace review Windows

Cần image baseline `gearloop-review-10b1095-app:latest` đã dựng từ source
baseline, Docker Desktop và thư mục extra chứa các file tại đây. Trong
PowerShell, đứng ở thư mục extra:

```powershell
$ErrorActionPreference = 'Stop'
$extraPath = (Get-Location).Path
docker run -d --rm --name gearloop-extra-two-db -e POSTGRES_USER=gearloop -e POSTGRES_PASSWORD=gearloop -e POSTGRES_DB=gearloop --tmpfs /var/lib/postgresql/data postgres:16-alpine
if ($LASTEXITCODE) { throw 'Không tạo được DB demo riêng' }
try {
  docker run --rm --network container:gearloop-extra-two-db -e DATABASE_URL=postgresql://gearloop:gearloop@localhost:5432/gearloop -e AUTH_SECRET=demo-review-only --mount "type=bind,source=$extraPath,target=/evidence" gearloop-review-10b1095-app:latest sh -ec 'npx prisma migrate deploy && npm run db:seed && cp /evidence/extra-two-findings.ts /app/extra-two-findings.ts && node node_modules/tsx/dist/cli.mjs /app/extra-two-findings.ts'
  if ($LASTEXITCODE) { throw 'Ca kiểm chứng chưa hoàn tất, xem lỗi ở terminal' }
} finally {
  docker stop gearloop-extra-two-db
}
```

Script dùng các service nguyên bản. Bước tạo tin, đặt, duyệt, upload ảnh và
nhận thiết bị đều đi qua service. Đồng hồ nhận đồ được mô phỏng bằng tham số
now sẵn có để tạo ca A nhận trước, B nhận sau khi A hết lịch nhưng chưa trả.
File extra-two-results.json được ghi lại khi toàn bộ assertion đạt.
