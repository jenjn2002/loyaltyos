# Đối chiếu yêu cầu vận hành P/R-credit

**Cập nhật 2026-12-04:** P/R credit policy đã gộp vào một trang **Program Book**; các link registry/editor cũ chuyển về trang này. Danh sách giữ/bỏ và nguồn theo từng mục có tại [checklist Program Book](tasks-program-book-2026-12-04.csv). Kỳ ngân sách Bank & cycles và thao tác Seed vẫn là luồng vận hành riêng.

**Cập nhật yêu cầu giao diện 2026-12-03:** Member import chỉ nhập hồ sơ; điểm nhập riêng ở Bulk Seed. Portal dùng email làm username. Coupon đã chuyển vào Voucher, Redeem cấp mã riêng; không còn tab Legacy exchange history. Chi tiết theo [checklist triển khai](tasks-members-vouchers-2026-12-03.csv).

## Danh sách theo Rule Book — rà soát 2026-12-03

Đã sửa và deploy 7 nhóm thiếu sót trong lượt này; 345 kiểm thử đã chọn đạt, với giới hạn legacy/stress ghi trong báo cáo V2.

Danh sách mới nhất là [102 checkpoint có nguồn theo từng mục/trang PDF](rulebook-requirements-2026-12-03.csv). Mỗi dòng phân biệt yêu cầu nguyên bản, quyết định chat được ưu tiên, hành vi triển khai, bằng chứng source và phạm vi kiểm chứng. Bảng này thay cho việc coi toàn bộ tính năng đang có trong source là yêu cầu của tài liệu.

| Nhóm | Tính năng tài liệu yêu cầu |
| --- | --- |
| Chính sách P/R | Hai ví, nguồn và cách dùng điểm, giá trị credit có phiên bản/ngày hiệu lực, rà soát giá trị và giá reward, hạn mức Give, công bố policy |
| Bank và cấp ngân sách | Bank công ty, fund và phân bổ, kiểm soát số dư không âm, theo dõi ngân sách; project assessment/budget phê duyệt ngoài app |
| Seed | Admin cộng/trừ, lý do, số dư trước/sau, audit, Seed từng người/hàng loạt/file phân bổ CSV/XLSX, báo cáo từng dòng |
| Give | Give một/nhiều người, lời nhắn/category, kiểm tra số dư/hạn mức, P→R hoặc R→R; feed và thông báo |
| Ví và vòng đời nhân sự | Số dư/từng lô P/hạn, không âm, offboard clear giữ lịch sử, rehire không khôi phục điểm cũ; cấp điểm theo dịp |
| Redeem | Catalog/tìm kiếm/stock, giá credit chung, kết hợp P/R cho reward không phải cash, cash chỉ P, xác nhận/số dư sau đổi, lịch/ngày nhận, chứng từ và lịch sử |
| Hạn điểm | Hạn theo Seed batch, mặc định và override, FEFO, nhắc trước 15 ngày, xử lý expiry, lịch sử |
| Công nhận | Badges/milestones và Year-End Appreciation Awards; LMS ở giai đoạn sau |
| Giao diện và quyền | Home, ví, Give/Bulk Give, feed, lịch sử, Collection, awards, inbox/Broadcasts, profile; Admin quản trị và User chỉ xem dữ liệu của mình |
| Đối soát | Dashboard, bộ lọc, ledger bất biến, audit actor/lý do/before-after, báo cáo và export cho Finance |

Các thay đổi chat đã chốt được giữ: bank tổng rồi mới phân P/R khi Seed; cycle luôn clear bank chưa phân bổ; Give dùng số dư và quota là điều kiện; cap năm riêng P/R; giờ Việt Nam; Use thay fulfillment; không approval/project/workflow UI; năm lớp tài khoản; Coupon gộp Rewards. Chúng không được ghi lại thành câu chữ nguyên bản của PDF.

LMS, tự tích hợp payroll/timekeeping và phương thức chuyển tiền thực tế chưa phải tính năng Phase 1 cần tự thêm. Giá trị ngân sách/credit/reward/cap cụ thể phải do công ty cấu hình; tỷ trọng R/P trong roadmap không được tự biến thành hạn mức cứng. Xem cột phạm vi trong CSV.

Đối chiếu ngày 2026-11-30. **Đã khắc phục và deploy các mục V2-R1–R14. Bản cuối cho Import/expiry/timezone qua170kiểm thử liên quan; xem bằng chứng và giới hạn kiểm thử trong [báo cáo V2](rulebook-v2-review.md).** Chi tiết API và luồng hiện tại nằm trong [credits.md](credits.md).

**Cập nhật 2026-12-01:** đã khắc phục/deploy V2-R15–R17. Expiry lưu lượt và snapshot để Resume/Reset từng run; earning projection loại điểm khôi phục khi xét huy hiệu; Seed nhóm lớn chia request và có kết quả từng nhân sự, tiếp tục sau gián đoạn không cấp trùng.168kiểm thử liên quan đạt; xem báo cáo V2 và giới hạn kiểm thử.

| Phần | Hành vi cần có | Kết quả rà soát |
| --- | --- | --- |
| Import | Theo yêu cầu mới: chỉ hồ sơ nhân sự, email và mật khẩu tùy chọn | Không nhập balance/credit/expiry; dùng Bulk Seed riêng. Offboard qua trạng thái vẫn clear điểm không hoàn bank. |
| Bank | Fund tổng, chọn P/R khi seed; correction không làm âm bank | Đã có; bank tổng giữ ổn định khi tắt ví P |
| Cycle | Tạo trước fund; tháng/quý/nửa năm/năm; không sửa thời gian | Đã có; giữ mốc và múi giờ công ty qua tháng ngắn/DST; có dừng lặp để kết thúc policy cũ; kỳ hiện tại không bị dời khi nâng cấp |
| Đóng cycle | Luôn clear bank chưa phân bổ, giữ số dư member | Đã chốt; migration áp dụng cả cycle đang OPEN trước đây chọn giữ bank |
| Seed | Tìm tên/email, cộng/trừ không hoàn bank; nhóm cùng số điểm hoặc bảng phân bổ từng người | Có Bulk Seed CSV/XLSX riêng; nhóm cùng số điểm dùng batch10người/request, báo cáo từng nhân sự và Resume/idempotency; hạn P mặc định theo Program Book |
| Chi tiêu/offboard | Không trừ hoặc hoàn bank lần nữa | Đã kiểm thử redeem, exchange và offboard |
| Give R-credit | Nguồn điểm cần khớp ngân sách đã seed | Đã chốt: trừ ví đã seed và đồng thời kiểm tra quota kỳ nếu có; không có nguồn allowance riêng |
| Registry | P/R cố định; P có nhiều lựa chọn hạn, gắn vào từng batch lúc seed | Đã có; không cho tắt việc seed từ bank |
| Expiry / reset | Chỉ thao tác với loại có expiry; không khôi phục trùng hoặc hồi sinh người offboard | Chặn R/NEVER; Admin Run/Force/reset đều chia request nhỏ, cùng runId; reset commit từng phần có audit và chạy tiếp an toàn sau gián đoạn |
| Event | Đổi tên Campaign; quản lý trigger trong form; không nhập key | Đã có; bỏ lựa chọn manual/external và February 29 handling |
| Lịch Event | Joined date/trường DATE đúng nghĩa; onboarding tôn trọng số ngày chờ | Đã sửa; 29/2 tự chạy 28/2 trong năm không nhuận, kể cả cấu hình cũ |
| Reward | Có Use, đã dùng rời danh sách khả dụng; không fulfillment/approval | Đã có; Use giới hạn đúng member/program |
| Module bỏ | Approval, workflows, custom forms, projects, create point type và issuance | Đã gỡ khỏi menu/route đăng ký, giữ dữ liệu lịch sử |
| Sidebar | Policy/bank → nhân sự → cấp điểm → Event/reward/coupon → ledger/audit | Đã sắp lại |
| Voucher / Redeem | Theo xác nhận mới: chuyển Exchange vào Collection, cash chỉ P, non-cash kết hợp P/R | Xem đối chiếu V2; chứng từ cũ giữ nguyên, giá trị credit công ty có phiên bản và lịch nhận cố định |
| Tài khoản | Owner → Super Admin → Admin/Auditor; Admin tạo member | Đã có; Microsoft chỉ liên kết member đang hoạt động do Admin tạo, không tự tạo lại người offboard |
| Member | Xem lượng P theo từng hạn; bỏ Project | Đã có |
| Reason | Kiểm tra dữ liệu nhập cơ bản | Trim, tối thiểu 5 ký tự, có chữ, không chỉ lặp một ký tự |
| Microsoft Shifts | Tìm API và điều kiện tích hợp | Đã ghi trong developer-api.md; chưa triển khai connector |

## Kiểm chứng

- Bộ test review hiện có 77 trường hợp đạt, gồm kiểm thử PostgreSQL riêng về seed, bank, offboard, voucher và cycle.
- API, Admin và Customer build thành công.
- Bộ test API tổng: 390 đạt, 16 lỗi đã tái hiện trên HEAD gốc: campaign, coupon, coalition và các module project/approval cũ. Kết quả này không được coi là toàn bộ suite đã đạt.
- Đã deploy production ngày 2026-11-30 theo yêu cầu, sao lưu database trước deploy và áp dụng thành công 7 migration mới. API, Admin và Customer đều healthy; HTML, JS/CSS và API health qua hai cổng 18080/18081 đều trả HTTP 200. Chưa commit.

## Bổ sung sau lần đối chiếu

- Import chỉ còn số dư mục tiêu, không nhận các cột cộng/trừ điểm cũ. File mẫu và hướng dẫn đã cập nhật; ô trống giữ nguyên, số 0 clear điểm và không hoàn bank.
- Giao dịch import dùng Serializable và retry xung đột. Đã kiểm thử PostgreSQL thực tế: Give xảy ra sau khi import đọc số dư vẫn cho kết quả đúng mục tiêu, không trừ bank hoặc ghi ledger hai lần.
- Key trigger Event luôn do server sinh, kể cả client cũ gửi key rỗng. Đã bỏ câu chữ yêu cầu phê duyệt trong Event builder và gỡ API issuance-rules/issuance-proposals.
- 58 test liên quan đạt (57 API, 1 giao diện); API và Admin build thành công. Đã deploy lại cả API/Admin/Customer, sao lưu trước deploy, không cần migration mới. Kiểm tra HTML, JS/CSS, API health và xác nhận API cũ không có trên image production đều đạt. Chưa commit.

## Rule Book V2

Người dùng đã xác nhận chuyển Exchange sang Redeem theo V2. Đối chiếu đầy đủ theo điều khoản, các phần bổ sung và các quyết định được ưu tiên trong chat nằm tại [rulebook-v2-review.md](rulebook-v2-review.md). Các kết quả kiểm chứng/deploy ở trên là những bản trước đợt V2. Bản V2 đã đạt 90 kiểm tra tập trung, build cả ba ứng dụng và i18n parity; API suite tổng có 430 đạt/16 lỗi đã có trên HEAD gốc. Kết quả migration/deploy V2 được ghi trong báo cáo đối chiếu V2.
