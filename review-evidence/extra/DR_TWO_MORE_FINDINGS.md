# Hai finding bổ sung đã kiểm chứng trên GearLoop

Baseline `10b10953cf2f193c4d92668db5169b8c2474263c`.
Đây là hai ứng viên bổ sung cho hồ sơ DR, độc lập với finding nháp tài khoản.
Mức L3/L2 dưới đây là đề xuất để bảo vệ.

Đã chạy các service thật của baseline, Prisma và PostgreSQL 16 riêng có đủ
13 migration và dữ liệu mẫu. Ca tiền thuê còn chạy qua withApi thật để kiểm
mã phản hồi. Chưa chạy hai ca bằng trình duyệt. Ca nhận đồ sử dụng tham số
now của service để mô phỏng thời gian và ảnh PNG hợp lệ qua saveConditionPhoto;
không sửa trực tiếp trạng thái booking để tạo kết quả.

[Script kiểm chứng](extra-two-findings.ts) · [Kết quả đầy đủ](extra-two-results.json)

## A. L3 đề xuất · Hai người cùng được ghi nhận đang giữ một thiết bị

### Tình huống và kết quả

Một thiết bị có hai đơn đã duyệt với lịch liên tiếp, không trùng ngày:

| Đơn | Người thuê | Ngày đặt |
| --- | --- | --- |
| A | an@gearloop.local | 01–02/07/2030 |
| B | linh@gearloop.local | 03–04/07/2030 |

Ngày 01/07, A nhận đồ bằng OTC hợp lệ và biên bản có ảnh, trạng thái PICKED_UP.
A chưa trả, không có biên bản RETURN. Đến 03/07, B cũng nhận đồ bằng OTC
và biên bản hợp lệ. Service tiếp tục cho qua.

Kết quả DB thật: Item #5 có Booking #1 và #2 đều PICKED_UP, thuộc hai Renter
khác nhau. Số biên bản trả của Booking #1 bằng 0.

Việc duyệt trước hai lịch liên tiếp là bình thường. Điểm sai xảy ra ở bước
xác nhận thực tế đã giao máy cho B trong khi hệ thống vẫn ghi A đang giữ máy.
Hậu quả là dữ liệu bàn giao không còn xác định được một người giữ thiết bị,
khó đối chiếu trách nhiệm và biên bản tình trạng nếu A trả trễ.
Ca này chưa kiểm chứng việc trừ cọc nhầm, nên chỉ ghi nguy cơ đối soát.

### Nguyên nhân và căn cứ

`src/server/services/condition-report.service.ts`, confirmBookingPickup,
dòng 613–785: kiểm quyền, trạng thái của đơn đang xét (dòng 685), OTC và
biên bản, rồi chuyển đơn sang PICKED_UP (dòng 713).
Không có kiểm tra đơn khác cùng itemId đang PICKED_UP.
Ràng buộc chiếm CalendarDay chỉ bảo vệ khoảng ngày đặt, nên không chặn ca
A đã quá hạn nhưng vẫn chưa hoàn tất trả.

US-010/AC-010-01 coi PICKED_UP là ghi nhận nhận thiết bị thực tế.
BR-005-01 bảo vệ trùng khoảng ngày, nhưng chưa viết riêng câu “một thiết bị
chỉ có một người đang giữ” cho trường hợp trả trễ. Khi bảo vệ cần nói rõ
khoảng trống này và trình bày hai trạng thái nhận đồ mâu thuẫn.
L3 được đề xuất vì phải xét trạng thái nhiều booking cùng thiết bị và giữ
quyết định bàn giao nhất quán trong giao dịch.

### Hướng sửa và test nhận sửa

Sau khi khóa item và booking bằng cơ chế sẵn có, trước khi tạo biên bản nhận,
kiểm xem còn đơn khác của item đang PICKED_UP không. Nếu có, từ chối xác nhận
nhận cho B và trả thông báo rõ để Owner xử lý đơn đang giữ máy.
Ưu tiên giữ nguyên nhánh retry idempotent của chính đơn đã nhận.

Kiểm A còn giữ → B bị chặn; A đã trả → B nhận được; hai yêu cầu nhận đồng thời
của cùng item không cùng thành công; hai thiết bị khác nhau nhận bình thường.

## B. L2 đề xuất · Giá được chấp nhận nhưng tổng tiền làm API đặt thuê lỗi 500

### Tình huống và kết quả

Owner tạo tin hợp lệ giá 36.000.000đ/ngày qua createOwnerItem, lịch mở đủ.
Không dùng voucher. Cả giá ngày và giá trị thay thế riêng lẻ nằm trong miền DB.

| Đặt thuê | Tổng tiền | Kết quả thật |
| --- | --- | --- |
| 60 ngày, 01/07–29/08/2030 | 2.160.000.000đ | HTTP response 500, ERR-SYS-001 |
| Đối chứng 59 ngày, 01/07–28/08/2030 | 2.124.000.000đ | Tạo đơn thành công |

Sau ca 60 ngày bị lỗi, số booking của tin vẫn là 0 và số CalendarDay BOOKED
vẫn là 0. Đã xác nhận rollback. Đây là lỗi xử lý đầu vào/giới hạn tiền,
không có bằng chứng thu tiền hoặc giữ cọc sai sau ca thất bại.

### Nguyên nhân và căn cứ

- `src/lib/validation/item.ts:168–177` kiểm tiền là số nguyên dương hợp lệ.
- `src/lib/validation/booking.ts:178` nhân đơn giá với số ngày mà chưa kiểm
  tổng tiền có nằm trong miền lưu trữ không.
- `prisma/schema.prisma:218` khai Booking.totalVnd là Int. PostgreSQL integer
  lưu tối đa 2.147.483.647. Tổng 60 ngày vượt mức này, tổng 59 ngày vẫn nằm trong mức.
- Lỗi thật phát sinh là PrismaClientUnknownRequestError; `withApi.ts:31–37`
  đổi lỗi chưa xử lý sang 500 ERR-SYS-001, người thuê chỉ được bảo thử lại.

Đặc tả yêu cầu chốt tổng tiền thuê theo đơn giá × thời lượng. Nếu ứng dụng chọn
giới hạn giá hoặc tổng tiền thì phải kiểm tra và thông báo rõ trước khi ghi DB.
L2 được đề xuất vì thiếu kiểm tra miền giá trị ở phép tính/tầng validation.
Ca này là điều kiện biên tổng tiền lớn; mức ảnh hưởng phổ biến thấp hơn ca A.

### Hướng sửa và test nhận sửa

Kiểm số tiền sau tính toán theo đúng kiểu dữ liệu lưu, trả lỗi validation
đọc được khi vượt giới hạn. Có thể thống nhất thêm giới hạn giá ngay trên form
và tài liệu. Nếu muốn mở rộng sức chứa phải cân nhắc đồng bộ các cột tài chính
và hợp đồng, thay đổi đó cần phạm vi riêng.

Kiểm giá trị dưới/sát/vượt mức giới hạn, tổng sau voucher, trường hợp tiền cọc,
và bảo toàn dữ liệu khi từ chối. Không sửa bằng cách cắt bớt hoặc làm tròn tổng
để ép vừa cột Int.

## Trạng thái

Hai ca đều REPRODUCED trong extra-two-results.json. Container DB tạm đã dừng
và thu hồi sau khi chạy. Hồ sơ này lưu bằng chứng trước sửa. Chưa có bản vá cho hai ca này.
