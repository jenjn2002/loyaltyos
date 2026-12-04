# Cấp điểm theo Event

Trang **Events** thay cho Campaigns. Trong form Event, mở **Trigger event → Create or manage trigger schedules** để cấu hình lịch. Khóa trigger được server tự sinh. Không có trang Event definitions riêng, không nhập Event key và không tạo trigger Manual/External.

Các lựa chọn gồm check-in, onboarding, ngày hằng năm của nhân sự, ngày cố định hằng năm và ngày diễn ra một lần. `joinedAt` được hiển thị là **Joined date**. Ngày 29/2 tự chạy vào 28/2 trong năm không nhuận. Múi giờ mặc định là Asia/Ho_Chi_Minh.

Chọn trigger, đối tượng, P/R-credit, số điểm và thời gian hoạt động rồi lưu Event. Không cần approval workflow. Có thể lưu nháp và kích hoạt sau. Với P-credit, chọn hạn batch từ danh sách do Super Admin cấu hình; ngày hết hạn được tính khi điểm thực sự được seed hoặc claim.

Scheduler phát sinh các dịp đến hạn. Điểm được cấp tự động hoặc tạo lượt claim theo chế độ chọn trong Event. Mỗi Event/member/lần phát sinh được xử lý một lần; trừ bank tổng, tạo lot và ledger commit cùng giao dịch. Thiếu ngân sách hoặc hạn không hợp lệ sẽ không cấp điểm một phần.

Luồng cũ giữ dữ liệu lịch sử để đối soát; API không đăng ký các trang workflow, approval, project và custom form nữa.
