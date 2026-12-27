# GearLoop · Code sau sửa và kết quả hồi quy DR-F01–F07

Baseline v2.0.0 là `10b10953cf2f193c4d92668db5169b8c2474263c`. Bản sửa phân trang F01 là `67a9ac76e81f52a75c77c5e21217011df56c70c6`. Commit cục bộ `328fa04bd6fa72d841d51e3503648b3998e2a175` kế thừa F01 và sửa F02–F07. Các phép thử chạy trên PostgreSQL demo riêng. Typecheck và build production đều đạt.

**Kết quả tổng:** 7/7 ca đích đạt. Vitest đạt **813/813 test ở 71 file**. Bài thử F06 đối chiếu công thức dự tính mà form sử dụng với booking và bút toán trong PostgreSQL. Bài thử F07 dùng chính luồng xuất bản tin của Owner và kiểm hai lần restart khi ba bảng giao dịch còn trống.

| Finding | Vị trí trước và thay đổi đã triển khai | Kết quả ca hồi quy |
|---|---|---|
| F01 | `OwnerUtilizationTable.tsx` lấy `limit` đang nhập. Hai nút đổi trang dùng `pagination.limit` đã áp dụng. | Đổi ô 20 → 10 rồi bấm Trang sau vẫn gửi cỡ 20, trùng 0 ID. |
| F02 | `booking.service.ts` trả ngày về FREE mà chưa so khớp cảnh báo. Bản sửa gọi matcher trong transaction khi hủy, từ chối hoặc hủy khẩn cấp giải phóng ngày. | Hủy đơn khiến kết quả tìm kiếm 0 → 1. Linh nhận đúng một NTF-014. Lưu tin tiếp không gửi lặp. |
| F03 | `public-item-repository.ts` giữ mốc UTC từ lúc nạp module. Bản sửa tạo projection cho mỗi lần gọi `findPublicItemById`. | Trong cùng tiến trình, sau 00:00:01 UTC, ngày FREE đầu tiên chuyển từ 27/12 sang 28/12 và khớp DB. |
| F04 | `resolveListingRequest` bỏ trường sai rồi tìm theo truy vấn còn lại. `ItemSearchForm` kiểm tra schema trước khi gửi GET. | Submit ngày đảo ngược hiện lỗi, giữ nguyên URL và tin Sony. Submit ngày hợp lệ điều hướng bình thường. |
| F05 | `RenterBookingList.tsx` ghi phiếu tự áp dụng. Bản sửa hướng dẫn người thuê chọn phiếu khi gửi yêu cầu. | Bỏ chọn thì giảm 0, phiếu còn AVAILABLE. Chọn phiếu thì có giảm giá. |
| F06 | Chi tiết dùng tỷ lệ của tin, form dùng trần 50% cố định. Service chi tiết dùng policy hiện hành và chuyển trần sang form. | Trần 50% cho cùng 19.250.000 đồng. Trần 20% cho cùng 11.000.000 đồng ở chi tiết, công thức form, booking và ledger. |
| F07 | Startup trong `Dockerfile` chạy `db:seed`. CMD sau sửa chạy migration và khởi động app. Nạp dữ liệu mẫu là bước setup riêng trên DB demo mới. | Cả hai lần restart riêng app đều giữ đúng tin #5 trong danh sách Owner và giữ API ở HTTP 200. |
