# Đối chiếu Credit Program Rule Book V2

> Các bảng review giữ lại trạng thái tại thời điểm phát hiện. R1–R17 đã có kết quả khắc phục/deploy tương ứng ở cuối tài liệu; phần đối chiếu yêu cầu chat + Rule Book ngày 2026-12-01 ghi riêng các khoảng trống chức năng còn mở.

> R12–R14 cũng đã được khắc phục và deploy: Import có xử lý batch quá hạn, cycle lưu múi giờ công ty, expiry/reset lớn được chia lượt. Bản cuối qua 170 kiểm thử liên quan; xem bằng chứng và giới hạn ở cuối tài liệu.

> **R15–R17 đã được khắc phục và deploy ngày 2026-12-01.** Bản cuối qua168kiểm thử liên quan, gồm ca500người Seed và1000batch expiry/reset; xem kết quả khắc phục cuối tài liệu. Bảng rà soát bên dưới mô tả trạng thái trước sửa.

Nguồn: file người dùng cung cấp **091126 Credit Program Rule Book.pdf**, bản 2.0 ngày 08–09/11/2026, 16 trang. Đối chiếu ngày 2026-11-30 với các yêu cầu đã xác nhận trong cuộc trao đổi. Đây là đối chiếu tính năng; các con số chính sách của từng công ty do Super Admin thiết lập.

## Các quyết định được ưu tiên

| Nội dung khác nhau | Luồng áp dụng |
| --- | --- |
| PDF mô tả bank P/R; yêu cầu đã làm rõ ưu tiên fund một tổng | Giữ bank chung chưa phân loại, chọn P/R khi Seed. Dashboard thể hiện tổng còn lại và phần đã phân bổ P/R. Correction không tính thành điểm đã phân bổ. |
| PDF V2 bỏ Exchange; yêu cầu ban đầu giữ voucher/exchange | Người dùng đã xác nhận chuyển sang V2: mọi đổi thưởng mới qua Redeem, cash voucher chỉ dùng P-credit. Exchange cũ giữ để tra cứu; các API ghi mới trả `EXCHANGE_MOVED_TO_REDEEM` (410). |
| PDF còn mô tả pending/fulfilled; yêu cầu trong chat bỏ fulfillment | Giữ nút Use và danh sách phần thưởng khả dụng. Đã Use thì rời danh sách; không tạo tác vụ fulfillment hoặc approval. Use chỉ khả dụng từ ngày nhận đã ghi trên redemption. |
| PDF nhắc đề xuất/approval ngoài các dịp thường xuyên; yêu cầu bỏ workflow | Không phục hồi workflow/project. HR Seed trực tiếp, bắt buộc lý do và audit. Event chạy trực tiếp theo lịch đã cấu hình. |
| Import trước đây có hai cách thay đổi điểm | Giữ quyết định mới nhất: Import member chỉ nhận số dư mục tiêu. Bulk Seed bảng phân bổ là chức năng riêng, sử dụng số điểm tăng/giảm cho từng người, không tạo hoặc sửa hồ sơ member. |
| R allowance trong PDF nằm chung ví; chat chốt thêm điều kiện allowance nếu có | Give luôn trừ số dư đã Seed. Hạn mức kỳ, nếu cấu hình, chỉ là giới hạn chi tiêu; làm mới bộ đếm không tạo hoặc xóa điểm trong ví. |

## Đối chiếu chức năng

| Điều khoản PDF | Chức năng | Kết quả |
| --- | --- | --- |
| §3, §3.1, trang 5–6 | Hai loại P/R; Seed giữ loại; Give P→R, R→R | Giữ hai ví, Give theo tỷ lệ 1:1 và chặn chuyển R→P. P dùng màu vàng, R màu xanh trong template; cấu hình thương hiệu riêng vẫn được giữ. |
| §5.1, trang 7; §13, trang 13 | Giá trị một credit dùng chung công ty, có phiên bản/ngày hiệu lực/lý do | Program Book và lịch sử giá trị credit; chỉ Owner/Super Admin có quyền thay đổi. Phiên bản được thêm mới, không sửa bản cũ. Nhắc rà soát giá reward thủ công và rà soát giá trị credit hằng năm. Không tự định giá hoặc tự đổi giá reward. |
| §5.2–5.3, trang 7; §14.1–14.2, trang 14 | Give đơn/hàng loạt, lời nhắn, category tùy chọn, không Give bản thân | Có, luôn bắt buộc lời nhắn. Hạn mức kỳ/cặp và hạn mức năm kiểm tra cùng số dư. Hạn mức năm tính chung P và R theo múi giờ công ty, không tính hai lần bên nhận. |
| §5.4–5.6, trang 8; §13–14.4, trang 13–15 | Seed cộng/trừ, nhiều người với số điểm khác nhau và lý do riêng | Có Seed đơn, nhóm cùng số điểm và upload bảng CSV/XLSX riêng. Bảng phân bổ trả kết quả từng dòng; dòng lỗi không ghi điểm. Gửi lại cùng idempotency key giữ kết quả đã có, không cấp/trừ điểm lần nữa. |
| §6, trang 8 | Số dư không âm, offboard clear điểm và giữ lịch sử | Chặn âm cả bank lẫn P/R. Nhân sự nghỉ việc không nhận/Give/redeem hoặc đăng nhập; clear ví không hoàn bank. Tái tuyển không khôi phục số dư cũ. |
| §7.1, trang 9 | Một redemption kết hợp P/R, tổng bằng một giá reward | Có giá credit chung và thanh toán từng ví; một redemption có một hoặc hai dòng ledger/payment. Thiếu điểm ở bất kỳ ví nào thì rollback cả yêu cầu và stock. Reward cũ có giá P/R khác nhau cần được HR xác nhận lại một giá chung; hệ thống không tự chọn giá thấp/cao. |
| §7.1, trang 9; §13, trang 13 | Voucher, hiện vật, ngày nghỉ, cash; thêm loại trong tương lai | Có trường loại reward, giao diện cho bốn loại Phase 1; API và dữ liệu dùng mã mở để có thể bổ sung loại sau. Cash chỉ chấp nhận P; reward không phải cash có thể nhận P, R hoặc cả hai. |
| §7.1–7.2, trang 9 | Redeem mở cả kỳ, nhận vào ngày cố định | Program Book cấu hình tháng/quý/nửa năm/năm, ngày đầu kỳ và ngày nhận tính trong kỳ. Qua ngày nhận thì yêu cầu mới chuyển sang ngày nhận kỳ sau; kỳ ngắn dùng ngày cuối kỳ. Chính sách được thông báo trên Home/Collection. Kỳ chưa cấu hình hoặc chưa bắt đầu thì chưa redeem. |
| §7.2, trang 9 | Cash voucher, giá trị credit và mức tối thiểu | Cash dùng P-credit, kiểm tra tổng credit so với ngưỡng tối thiểu. Hiển thị số tiền trước xác nhận, gửi kèm phiên bản giá trị đã xem; phiên bản đổi thì yêu cầu xác nhận lại. Mã voucher, tổng tiền, tiền tệ, giá trị credit, các ví và ngày nhận được lưu tại thời điểm đổi. Khoản tiền lớn dùng Decimal, không bị giới hạn bởi Int32 của số lượng credit. |
| §7.3, trang 9 | Seed trừ để sửa sai, lý do và audit | Có; không hoàn bank. Giữ số dư trước/sau, actor, loại điểm và hạn thực tế của batch trong ledger/audit. |
| §7.4, trang 9–10 | Hạn từng batch, mặc định/override, FEFO, báo trước 15 ngày | Hạn mặc định trong Program Book, từng lần Seed có thể chọn hạn khác. Chi tiêu lấy batch hết hạn sớm trước. Nhắc trước 15 ngày vẫn áp dụng khi cấu hình cũ bỏ sót. Bảng số dư gộp lượng điểm cùng ngày hết hạn, còn dữ liệu batch gốc vẫn tách biệt trong ledger/lots. |
| §8, trang 10; §13, trang 13; §15.2, trang 15 | Badges và giải thưởng cuối năm | Giữ badge/milestone; bổ sung danh hiệu theo năm, ngưỡng Give/nhận/tổng số dư hoặc chọn nhân sự trực tiếp. HR đánh giá và trao; chạy lại không trao trùng, member xem trong bộ huy hiệu. Danh hiệu năm không bị engine badge thường tự mở khóa. |
| §9–10, trang 10; §13, trang 12–14 | Bank oversight, dashboard, immutable ledger/audit/export | Có. Bank chưa phân bổ clear cuối kỳ theo quyết định trong chat; không clear điểm đã Seed. Dashboard dùng tổng bank và phân bổ P/R, không tính correction thành Seed. Export redemption có tổng điểm, từng ví, mã voucher, tiền và phiên bản giá trị, ngày nhận. Có export lịch sử giá trị credit. |
| §11–12, trang 10–12 | Vai trò và member-only access | Giữ phân tầng Owner → Super Admin → Admin/Auditor → member; Finance chỉ đọc/audit/export. Admin thực hiện Seed, không sử dụng API peer Give bằng admin session. Member chỉ xem giao dịch/phần thưởng của mình. |

## Cấu hình công ty cần nhập

- Super Admin thiết lập giá trị credit, tiền tệ và ngày hiệu lực. Không suy ra giá trị này từ một rate Exchange cũ.
- Thiết lập kỳ redemption, ngày bắt đầu và ngày nhận. Khi chưa cấu hình, hệ thống giải thích rõ thay vì tự chọn lịch nhận.
- HR/Super Admin xác nhận giá credit chung và stock của mỗi reward. Với cash reward, giá trị tiền = credit sử dụng × giá trị credit của công ty tại lúc xác nhận.
- Hạn mức Give theo năm và credit tối thiểu cho cash là tùy chọn; để trống nghĩa là công ty chưa áp thêm giới hạn đó. Hạn mức kỳ/cặp hiện có vẫn áp dụng.
- Hướng dẫn nhận reward/cash voucher nhập trên reward. Phần mềm phát hành và lưu chứng từ; không tự chuyển tiền/payroll khi chưa có tích hợp.

## Dữ liệu cũ và nâng cấp

Migration `20261130170000_rulebook_v2_redemption` chỉ thêm cấu trúc/projection, cấu hình P/R và catalog cho rate đã đủ cấu hình. Không thay đổi số dư, điểm đã chi, stock reward cũ hoặc ledger/hash lịch sử. Payment của redemption cũ được bổ sung từ transaction cũ để hỗ trợ đối soát. Rate đang hoạt động có mệnh giá/giá credit hợp lệ trở thành reward; rate biến thiên hoặc thiếu policy không được tự gán giá. Không tự tạo giá trị credit công ty.

Migration được bọc `BEGIN/COMMIT`. Kiểm thử nâng cấp dùng dữ liệu **giả lập**, không sao chép database production: ledger/hash/số dư và reward cũ giữ nguyên; hai voucher đủ cấu hình chuyển đúng catalog; rate thiếu cấu hình không bị đưa vào catalog; cash không có giá R-credit. Kiểm thử cố tình lỗi trước commit xác nhận các bảng/cột mới rollback và các chỉ số tài chính cũ giữ nguyên.

## Các mục đã xác định là giai đoạn sau

- Payroll/timekeeping tự lấy giá trị credit: PDF §5.1, §16 xác định là bước tích hợp sau, cần nhà cung cấp, tenant và mapping. Hiện nhập giá trị thủ công có phiên bản.
- LMS: Phase 2 theo §8/§15.2; không tự cấp quyền hoặc nối dịch vụ bên ngoài trong đợt này.
- Microsoft 365 Shifts: đã kiểm tra API Graph v1.0 và điều kiện quyền trong [developer-api.md](developer-api.md). Chưa bật connector; lịch dự kiến không tự được coi là dữ liệu chấm công.
- Chọn tự động Seed R định kỳ hay HR Bulk Seed: §16 để công ty quyết định. Đợt này có Bulk Seed thủ công; chu kỳ bank có thể tự fund nhưng không tự tạo điểm trong ví nhân sự.

## Kiểm chứng bản V2

- 76 kiểm tra API tập trung, 3 kiểm tra giao diện chia ví/cash, 1 kiểm tra Import và 10 kiểm tra documentation đạt (90 tổng cộng).
- API, Admin, Customer build thành công; i18n parity đạt.
- Toàn bộ API suite: 430 đạt, 16 lỗi thuộc 5 file campaign/coupon/coalition/project/approval. Cùng 16 lỗi đã được tái hiện trên HEAD gốc; không coi suite tổng là xanh.
- Nâng cấp và rollback đã được kiểm chứng với dữ liệu giả lập trên PostgreSQL riêng; không sao chép dữ liệu nhân sự production để kiểm thử.
- Mẫu hướng dẫn tích hợp VI/EN đã chuyển sang luồng V2, bỏ hướng dẫn tạo point/Exchange/approval/project cũ. Nội dung CMS do công ty biên soạn không tự ghi đè; Admin có thể nhập mẫu mới từ trang Documentation.
- Đã deploy production ngày 2026-11-30. Migration V2 áp dụng thành công (67 migration, không còn pending/failed). API/Admin/Customer healthy, restart count 0. HTML, JS/CSS và API health qua cả 18080/18081 trả HTTP 200.
- Đối chiếu production trước/sau bằng số lượng, tổng số dư và hash tổng hợp xác nhận wallet, bank, ledger, redemptions và reward cũ giữ nguyên; không xuất payload cá nhân. Không chạy giao dịch thử tài chính trên production.
- Chưa commit thay đổi.

## Rà soát độc lập bổ sung cùng Luna xhigh — 2026-11-30

Phạm vi: ba Luna xhigh rà độc lập các nhóm tài chính, Redeem/phân quyền và giao diện; agent chính đối chiếu phát hiện với code hiện tại, PDF V2 và các quyết định đã xác nhận trong chat. Lượt này là review, không sửa/deploy ứng dụng hoặc tạo giao dịch thử trên production.

### Các mục còn cần xử lý

| ID | Mức | Tình huống và kết quả | Bằng chứng / nơi cần sửa |
| --- | --- | --- | --- |
| V2-R1 | P1 | P batch đã hết hạn vẫn có thể Give/Redeem trước khi worker xử lý. Give còn có thể chuyển P quá hạn thành R không hết hạn. Worker chạy mỗi ngày; một lượt expiry thường chỉ xử lý 500 lot. Thử 501 lot quá hạn thì còn 1 lot/số dư 1. | **Đã tái hiện** bằng image production hiện tại, PostgreSQL riêng và đồng hồ giả lập: Give 20, Redeem 10 từ batch quá hạn đều thành công. `apps/api/src/lib/wallets.ts:520–570,2640–2714`; `apps/api/src/lib/credit-setup.ts:292–297`. Cần kiểm tra hạn ngay trong giao dịch chi tiêu và xử lý hết backlog. |
| V2-R2 | P1 | Offboard đọc ví 100 trước khi khóa ledger. Một Seed +20 đồng thời hoàn tất, rồi clearance trừ 100 theo snapshot cũ: tài khoản INACTIVE vẫn còn 20. Tái kích hoạt có thể làm số dư này khả dụng trở lại. | **Đã tái hiện** với hai transaction trên DB giả lập. `apps/api/src/lib/wallets.ts:2903–2945`; status API `apps/api/src/routes/admin/credit-users.ts:876–884`. Cần khóa trước khi đọc member/ví, rồi clear và đổi trạng thái cùng giao dịch. |
| V2-R3 | P2 | Reward cũ có giá P/R khác nhau và chưa được HR xác nhận giá chung bị chặn trên UI mới, nhưng API vẫn nhận body `pointTypeId`. Service lấy `legacyPrice` để Redeem theo giá riêng ví, bỏ qua yêu cầu một giá chung. | **Xác nhận qua code, chưa chạy probe runtime**: `apps/api/src/routes/rewards.ts:214–225`; `apps/api/src/lib/wallets.ts:2520–2524`. Cần áp quy tắc giá chung cho cả request cũ lẫn mới. |
| V2-R4 | P2 | Seed +100 làm balance tăng 100 nhưng Received trong Points overview vẫn là 0. Luồng Seed ghi `ADJUSTMENT`, còn tổng Received bỏ action này; chart không phản ánh lượng điểm thực nhận từ HR. Seed giảm/correction cũng cần được phân loại rõ, không gộp thành peer Sent. | **Đã tái hiện qua API thật trên DB giả lập**: Seed 100 mỗi ví P/R, summary trả balance100/received0 cho cả hai. `apps/api/src/routes/credits.ts:186–203`; `apps/api/src/lib/wallets.ts:1741–1759`. Cần thống nhất nhóm Seed/correction trong các chỉ số và chi tiết theo kỳ. |
| V2-R5 | P2 | Một Redeem 40 P + 60 R tạo thông báo tổng 100 mang nhãn P. Ledger thanh toán đúng hai ví, nội dung thông báo sai loại/số điểm. | **Đã tái hiện qua handler Redeem**: payload notification `{amount:100,pointType:{code:"P"}}`. `apps/api/src/routes/rewards.ts:260–274` và template `apps/api/src/lib/credit-setup.ts:123–137`. Cần hiển thị tổng credit cùng breakdown từng ví. |
| V2-R6 | P2 | Huy hiệu thường dựa vào số dư có thể hiện unlocked khi đủ ngưỡng rồi quay lại locked sau chi tiêu: GET chỉ tính trạng thái hiện tại, không lưu lần đạt milestone; các thao tác Seed/Give/Redeem không kích hoạt lưu unlock. Không phải lỗi của danh hiệu cuối năm đã được cấp bằng chức năng riêng. | **Xác nhận qua code, chưa chạy probe runtime**: `packages/badges/src/badges-service.ts:294–325`; `apps/api/src/routes/members.ts:722–730`. Cần lưu sự kiện đạt milestone tại thời điểm thay đổi ví hoặc một đường đánh giá đáng tin cậy. Không quy kết P/R dùng wallet legacy: `Member.pointWallets` chính là `CustomPointWallet[]`. |
| V2-R7 | P2 | Tài liệu CMS đang publish vẫn hướng dẫn tạo Exchange, Projects và Workflows. Trang Document ưu tiên CMS khi configured, nên cập nhật template source chưa thay nội dung người dùng đang đọc. Program Book/Seed upload chưa được thêm vào CMS. | **Đã kiểm tra chỉ đọc trên production**: CMS configured, nội dung bước đầu vẫn là “Mở Điểm → Đổi điểm và yêu cầu”, “Mở Projects”, “Trong Workflows...”. `apps/portal/src/pages/document.tsx:189–205`; `apps/admin/src/pages/document.tsx:333–342`; `apps/api/src/routes/documentation.ts:133–153` bỏ qua slug đã tồn tại. Cần refresh đúng các default cũ, unpublish bài module bỏ, thêm V2; giữ nội dung tự biên soạn. Fallback login guide còn một chỉ dẫn Projects tại `apps/portal/src/content/document-guide-expanded.ts:91`. |

### Phần đã đối chiếu được

Code có các luồng chính: bank chung phân loại khi Seed, fund sau tạo cycle, correction không âm, chu kỳ lặp/tự fund/clear, chi tiêu không trừ bank lần nữa, Import chỉ target balance, Bulk Seed riêng, P/R cố định và hạn từng batch, Give dùng ví với hạn mức, trigger Event trong form/key tự sinh, cash P-only, non-cash chia P/R, Use theo ngày nhận, phân tầng vai trò và gỡ route/menu module cũ. Điều này không loại trừ các lỗi trường hợp biên đã ghi ở trên. Các phần UI được đọc source, chưa có một vòng thao tác browser đầy đủ theo từng vai trò trong lượt này.

Chưa thấy thêm lỗi phân quyền đã xác nhận trong nhóm Owner/Super Admin/Admin/Auditor/member. Không coi việc chưa tìm thấy là bằng chứng đã kiểm thử mọi tổ hợp quyền.

Cấu hình công ty còn phải nhập trong Program Book (lịch nhận, giá trị credit/cash, ngưỡng chính sách) vẫn là bước triển khai chính sách; không tự điền các con số thay công ty. Payroll/LMS/Shifts connector vẫn theo phạm vi giai đoạn sau/khảo sát đã ghi ở trên.

### Kiểm chứng và giới hạn

- Dùng database mới chỉ có dữ liệu giả lập, áp đủ 67 migration, chạy service/handler từ image production hiện tại. Không sao chép production DB và không chạy giao dịch tài chính thử trên production.
- Đã tái hiện 5 tình huống runtime: chi tiêu batch quá hạn, backlog 501 lot, Seed đồng thời offboard, Seed thiếu trong overview và thông báo Redeem chia ví sai nhãn.
- 37 test campaign/coupon đạt **trong bản sao kiểm thử sau khi bổ sung các method audit-chain còn thiếu trong mock** (`auditLog.findFirst`, `$queryRaw`). Không sửa test hay code workspace trong lượt này. Vì vậy 11 failure cũ ở hai file này là nợ test double, không đủ căn cứ gọi là 11 lỗi runtime.
- Chưa chạy lại toàn bộ suite/build; kết quả 90 kiểm tra tập trung và 430/16 API phía trên là của lượt triển khai trước.
- Phép thử giả lập bổ sung cho V2-R3/R6 bị automatic approval review từ chối trước khi chạy với lý do lượt này chỉ được hiểu là audit chỉ đọc. Dừng phép thử đó, tiếp tục đối chiếu code; không mô tả hai mục này là đã được tái hiện runtime.
- Các dịch vụ production vẫn healthy và restart count 0 khi kiểm tra cuối; không có bản fix ứng dụng mới được deploy trong lượt review này.

## Khắc phục sau review — 2026-11-30

| Mục | Bản sửa và kiểm chứng |
| --- | --- |
| V2-R1 | Chặn batch hết hạn ngay trong debit; đọc ví tự xử lý lot quá hạn; xử lý toàn bộ backlog và trừ đúng lot. PostgreSQL test xác nhận chặn Give/Redeem, số dư sau đọc và expiry hết 501 batch trong một lần, giữ nguyên batch còn hạn. |
| V2-R2 | Khóa trước khi đọc số dư offboard; các nhánh cấp/hoàn mới kiểm tra active dưới khóa. Test concurrent Seed/offboard kết thúc với INACTIVE/balance0, Seed đến sau bị từ chối; ledger hash hợp lệ. |
| V2-R3 | Bỏ fallback giá riêng từng ví với cả request cũ. Test xác nhận reward khác giá bị chặn ở cả hai dạng; legacy cùng giá vẫn Redeem được. |
| V2-R4 | Received tính gross Seed tăng; điểm HR thu hồi có chỉ số/chart riêng `adjusted`, không gộp vào Sent. Test Seed100/thu30 cho received100/adjusted30/balance70. |
| V2-R5 | Tổng credit + breakdown từng ví trong notification; update chỉ các body mặc định đã biết. Test 40P+60R và bốn template email/in-app VI/EN đều đạt. |
| V2-R6 | Lưu milestone trước/sau biến động ví trong cùng transaction; GET bắt kịp huy hiệu legacy đủ điều kiện. Test badge đã đạt vẫn unlocked sau Give và có unlockedAt lưu thật. |
| V2-R7 | Manifest refresh có scope cụ thể, khớp cả revision template Git cũ, giữ authored text/media; row lock bảo vệ sửa đồng thời, replay không ghi trùng. Preflight production: 34 update, 24 draft, 3 insert; không có bài authored bị ghi đè. Bỏ chỉ dẫn Projects trong fallback login và không dùng screenshot V1 cho các flow đã đổi. |

Kiểm chứng: 86 test liên quan đạt (36 API, 28 badge/tier, 5 Customer, 11 Admin/document, 6 công cụ CMS). Có thêm kiểm thử PostgreSQL thực thi CMS: update default, bảo toàn authored text/ảnh/caption, archive, insert và chạy lại không thay đổi. API/Admin/Customer build thành công; i18n parity đạt.

Lượt full API đầu tiên có 433 pass/20 fail trên 453 test: 16 failure cũ đã nêu trước, 4 failure do test double chưa có model badge/member hoặc cho phép trừ vượt số dư. Các fixture liên quan đã cập nhật và cả 14 test của ba file đó đã chạy lại đạt. Không mô tả toàn bộ API suite là xanh; không thay đổi các module retired để làm test cũ chạy.

Đã deploy API/Admin/Customer thành công, healthy/restart0. Không cần migration schema mới (67 migration, không pending/failed). HTML, assets JS/CSS và API health qua 18080/18081 đều HTTP200.

CMS production đã áp dụng đúng **34 update, 24 chuyển draft, 3 insert** trong một transaction. Kiểm tra replay không còn thay đổi; public Customer guide không còn bài Projects/Exchange. Ba bài Program Book/Seed upload/Year-end awards đã publish. Cả bốn template Redeem đang có breakdown từng ví.

Dấu kiểm tài chính production trước/sau giống nhau: số dư wallet/bank, ledger và reward/redemption cũ giữ nguyên. Ledger integrity đạt; audit log kiểm tra 166 bản ghi, 0 lỗi hash. Không chạy giao dịch tài chính thử trên production. Các container/database/network kiểm thử riêng đã được dọn sau kiểm chứng. Chưa commit.

### Kiểm tra tương thích reset expiry sau offboard

Bổ sung trường hợp một đợt force expiry có cả nhân sự active và đã offboard: reset bỏ qua người inactive thay vì làm cả lượt reset rollback. Kiểm thử PostgreSQL riêng so sánh trước/sau bản bổ sung: bản trước trả MEMBER_NOT_FOUND; bản sửa khôi phục 100 cho người active, người inactive giữ 0; chạy lại khôi phục thêm 0 và ledger integrity đạt. Đã thêm regression case vào `rulebook-v2.integration.test.ts`. Đây là phép thử runtime bổ sung ngoài 86 test đã nêu, không phải giao dịch trên production. Bản API cuối đã build/deploy, kiểm tra guard có trong image đang chạy; API reference 279 endpoint đã generate/check trong môi trường có workspace dependencies. Health/assets hai cổng vẫn 200; financial fingerprints giữ nguyên, ledger integrity đạt và audit 166 bản ghi/0 lỗi. Môi trường kiểm thử bổ sung đã được dọn.

## Rà soát tiếp sau bản sửa — 2026-11-30

Lượt review này chỉ rà soát, chạy test trong container riêng và truy vấn tổng hợp chỉ đọc trên production. Bốn mục dưới đây mô tả lỗi trước khi sửa; đã được khắc phục trong lượt tiếp theo theo yêu cầu của người dùng, xem phần cuối tài liệu.

| ID | Mức | Phát hiện, điều kiện xảy ra và bằng chứng | Hướng xử lý |
| --- | --- | --- | --- |
| V2-R8 | P1 | Đường `WalletService.earn` cộng thẳng vào ví dù loại điểm có `bankEnabled: true`, không kiểm tra cycle hoặc trừ bank. `routes/events.ts:74–80` vẫn gọi đường này cho rule `purchase`; campaign purchase cũng dùng `earn`. Probe service bằng mock, không kết nối DB: cấp 50 R thành công, balance tăng 50, không có lần kiểm tra cycle/trừ bank/ghi bank transaction. Production hiện có **0 rule purchase hoạt động và 0 bonus campaign purchase/null hoạt động**; chưa xác định có giao dịch production bị ảnh hưởng. | Với P/R, cấp mới phải đi qua cùng kiểm tra bank/cycle với Seed và giữ idempotency; hoặc chặn đường integration cũ nếu không còn được hỗ trợ. Không hồi tố sửa ledger lịch sử. Nơi sửa: `apps/api/src/lib/wallets.ts:996`, `apps/api/src/routes/events.ts:75`, `packages/campaigns/src/service.ts:252`. |
| V2-R9 | P2 | API Force expiry nhận cả R-credit đặt `expiryMode: NEVER`. Guard chỉ kiểm tra actor và pointTypeId; khi force, truy vấn bỏ điều kiện expiresAt và không kiểm tra loại điểm. Probe service bằng mock: R không hết hạn có 50 điểm vẫn trả expiredPoints50 và balance0. UI ẩn nút với R chưa đủ bảo vệ API. | Xác thực loại điểm thuộc program và có chính sách expiry trước khi force/reset; từ chối R/NEVER, giữ Run expiry thường đúng phạm vi batch quá hạn. Nơi sửa: `apps/api/src/lib/wallets.ts:2663`, `apps/api/src/routes/credits.ts:718`. |
| V2-R10 | P2 | Card và dropdown Inactive members đều lọc `deletedAt: null`, trong khi offboard đặt statusINACTIVE đồng thời deletedAt khác null. Production kiểm tra chỉ đọc: **1 inactive, 1 có deletedAt, 0 được truy vấn dashboard tính tới**. Probe handler với mock cũng xác nhận card0/dropdown0 với một member đã offboard. | Thống nhất tiêu chí tài khoản nghỉ việc với luồng offboard, sửa cả count và danh sách chi tiết. Nơi sửa: `apps/api/src/routes/stats.ts:44,213`; đối chiếu `clearMemberWithTransaction`. |
| V2-R11 | P2 | Cycle lặp lấy ngày kết thúc đã bị clamp của kỳ trước làm mốc mới, nên sau tháng ngắn mất mốc ngày gốc: kết thúc 31/01 → 28/02 → 28/03. Probe hàm `createNextBankCycle` với fake repository xác nhận kết quả này. Kỳ theo ngày cuối tháng sẽ clear/fund sớm dần so với lịch gốc. | Lưu mốc lặp gốc hoặc quy tắc cuối tháng và tính mỗi kỳ từ mốc đó, thay vì lấy ngày clamp làm mốc kế tiếp. Nơi sửa: `apps/api/src/lib/wallets.ts:727–736`. |

### Kiểm chứng và giới hạn của lượt này

- **127 test tập trung đạt**: 93 API (13 file: wallet/bank/cycle/Give/summary/permission/expiry-related policy/notification/import/Use), 28 badge/tier, 6 CMS tool. Các lần chạy đầu gặp thiếu OpenSSL trong image kiểm thử; đã chọn đúng engine và chạy lại 93 API đạt, không còn unhandled errors ở lần chạy tập trung cuối.
- Thêm 4 probe chỉ dùng mock/fake repository trong container riêng để ghi nhận hành vi lỗi hiện tại. Đây là kiểm chứng service/handler, **không phải** thử nghiệm PostgreSQL đầu-cuối hoặc regression test chứng minh đã sửa. Source và log: `/tmp/loyaltyos-reaudit-confirmations.test.ts`, `/tmp/loyaltyos-reaudit-confirmations.log`; không thêm probe vào test suite workspace.
- Lượt chạy API tổng ghi nhận 411 pass (bao gồm 4 probe tạm), 16 failure cũ ở campaign/coupon/coalition/project/approval, 25 test tích hợp skip. Thêm một suite `admin-auth.test.ts` không chạy được 7 test do thiếu DATABASE_URL trong container cách ly; không quy kết đây là lỗi runtime production. Không coi toàn bộ suite là xanh. Log: `/tmp/loyaltyos-reaudit-full-api.log`.
- Giao diện được đối chiếu source. Không chạy browser theo từng vai trò; thử chạy test UI trong image dependency cũ bị thiếu liên kết Vitest/Testing Library, nên không dùng kết quả UI của lượt này để khẳng định đạt. Các kết quả build/test UI ghi ở phần trước thuộc lượt sửa/deploy trước.
- Container kiểm thử dùng `--network none`, không có env hoặc dữ liệu production. Truy vấn production ở lượt này chạy trong transaction `READ ONLY` và chỉ xuất số lượng tổng hợp, không xuất hồ sơ nhân sự hoặc thông tin xác thực.
- Cuối lượt: API/Admin/Customer healthy, restart0; hai trang HTTP18080/18081 trả200. `git diff --check` đạt. Không có bản ứng dụng mới được deploy trong lượt review này.

## Khắc phục V2-R8–R11 — 2026-11-30

- **R8:** Earnings của loại điểm có bank governance kiểm tra cycle và debit bank trong cùng transaction/ledger lock với credit. Retry kiểm tra ledger đã tồn tại trước khi debit bank: giữ kết quả cũ, không trừ bank của kỳ mới và không hồi tố charge EARN lịch sử. Test PostgreSQL xác nhận retry đồng thời chỉ có một allocation, thiếu bank/cycle rollback, replay legacy không trừ bank và hai earn vượt tổng ngân sách chỉ một yêu cầu thành công.
- **R9:** Force/reset kiểm tra loại điểm đúng program, từ chối R/NEVER bằng `POINT_EXPIRY_NOT_CONFIGURED` (409). Normal expiry và reset không chỉ định loại cũng loại R/NEVER. Test API xác nhận Force/reset R bị chặn, ID không tồn tại bị từ chối, kể cả lot R legacy có ngày sai cũng không bị normal expiry trừ. Luồng force/reset P, bỏ qua người offboard và backlog501 vẫn qua regression. Thông báo lỗi VI/EN đã bổ sung; lỗi bank insufficient đã đổi wording phù hợp Seed/allocation.
- **R10:** Card và dropdown inactive dùng statusINACTIVE, gồm các tài khoản offboard có deletedAt. Bộ lọc active vẫn giữ deletedAtnull. Test handler đạt; kiểm chứng handler của image production sau deploy cho **DB1/card1/dropdown1**.
- **R11:** Migration `20261130180000_bank_cycle_repeat_anchor` thêm `repeatAnchorAt`. Cycle mới lưu mốc kết thúc gốc; successor giữ mốc đó qua mọi lần clamp. Existing open repeating cycles lấy endsAt hiện đã cam kết làm mốc; không đổi startsAt/endsAt hoặc khoản tiền nào. Unit tests kiểm tra tháng/quý/nửa năm/năm, ngày30/31 và năm nhuận 29/02, giữ chính xác giờ/phút/giây/millisecond. PostgreSQL scheduler test xác nhận catch-up tới đúng 31/03 và chỉ fund kỳ hiện tại một lần. Export bank cycles có cột mốc lặp; tài liệu API/credits đã cập nhật.

**Kiểm chứng:** 97 API test đạt (12 file, gồm 21 Rule Book integration, 5 lifecycle integration, 3 Import integration); 34 i18n test đạt, parity518keys. Ba ứng dụng build thành công. API reference generate/check đạt279endpoint,106body/50queryschema. Không chạy lại full API suite trong lượt sửa này; 16 failure cũ và các giới hạn của lượt review phía trên vẫn được ghi nhận. Không có kiểm thử browser thủ công mới.

**Production:** đã deploy API/Admin/Customer; healthy, restart0. Có68migration, không migration failed; không có open repeating cycle thiếu anchor. HTML/JS/CSS/health qua cả18080/18081 đều200. Fingerprints tài chính trước/sau giống nhau (wallet/bank/ledger/redemption/reward); ledger integrity đạt; audit166bản ghi,0lỗi hash. Chỉ kiểm tra đọc trên production, không tạo giao dịch tài chính thử. Môi trường PostgreSQL/Redis/container/network kiểm thử riêng đã được dọn. Chưa commit.

## Rà soát sau deploy R8–R11 — 2026-11-30

Phạm vi: kiểm tra lại image API đang triển khai, mở rộng trường hợp biên ở Import/expiry/calendar. Dùng PostgreSQL và Redis mới trên network Docker `--internal`, áp đủ68migration và chỉ tạo dữ liệu giả lập. Không sao chép database hoặc env production. Lượt này không sửa logic ứng dụng, không deploy và không tạo giao dịch tài chính trên production.

| ID | Mức | Lỗi đã tái hiện | Nơi cần xử lý |
| --- | --- | --- | --- |
| V2-R12 | P2 | Import target balance lấy raw wallet balance, chưa xử lý batch đã quá hạn. Với ví có100P đều quá hạn, import target150 trả successRows1/raw balance150; ngay sau GET wallet xử lý expiry, balance chỉ còn50. Target100 cũng báo thành công nhưng GET trả0; target0 thì dòng import thất bại do debit chặn điểm quá hạn. Ledger vẫn hợp lệ; sai ở kết quả số dư mục tiêu. | `apps/api/src/routes/admin/credit-users.ts:630–649`. Cần settle batch quá hạn trước khi tính delta, cùng kiểm soát transaction/lock với việc đặt target; giữ nguyên retry Serializable và audit từng biến động. |
| V2-R13 | P2 | Mốc lặp đã giữ đúng ngày theo UTC, nhưng chưa giữ đúng tháng theo giờ công ty. Chọn kết thúc **31/01/2027 00:00 Asia/Ho_Chi_Minh** (`2027-01-30T17:00Z`), lặp1tháng: successor thành **01/03/2027 00:00**, thay vì **28/02/2027 00:00**. Probe chạy hàm compiled `createNextBankCycle` với fake repository, không ghi DB cho trường hợp này. Đây là giới hạn còn lại của R11, không phải ngày UTC31 bị trôi sang28 như trước. | `apps/api/src/lib/wallets.ts:730–737`; UI chuyển datetime-local sang UTC ở `apps/admin/src/pages/credits-management.tsx:814–817`. Cần lưu/quy định timezone của cycle và cộng tháng theo lịch tại timezone đó, bao gồm ngày cuối tháng/DST; giữ nguyên các instant đã chốt của kỳ hiện tại. |
| V2-R14 | P2 | Force expiry xử lý1000batch thành công; reset cùng run bị `P2028` do transaction mặc định5000ms. Probe có1000batch1P và3badge đang hoạt động: reset lỗi sau5269ms; balance vẫn0 và0dòng EXPIRATION_RESET vì toàn bộ transaction rollback. Ledger integrity vẫn đạt. Reset lượt nhỏ vẫn thành công. | `apps/api/src/lib/wallets.ts:2818–2873`. Cần xử lý batch theo từng phần có giới hạn, có thể tiếp tục an toàn bằng idempotency/reversedFromId, hoặc tối ưu và đặt timeout phù hợp với quy mô được hỗ trợ; tránh phụ thuộc timeout mặc định5giây cho cả program. |

### Bằng chứng và giới hạn của lượt rà soát này

- Probe Import gọi handler Fastify thật và WalletService từ **compiled image production** trên DB giả lập; ba kết quả target100/150/0 nêu trên đều đã tái hiện. Calendar probe gọi compiled helper; reset1000 chạy PostgreSQL thật. Script/log: `/tmp/loyaltyos-final-review-probes.mjs`, `/tmp/loyaltyos-final-review-probes.log`. Đây là probe chẩn đoán hành vi đang có lỗi, không phải test khẳng định đã sửa.
- Smoke assertions từ cùng image đạt: earn trừ bank, replay không trừ thêm, thiếu bank/cycle bị chặn, Force/resetR bị chặn, Force/resetP nhỏ hoạt động, mốc UTC31/01→28/02→31/03 đúng; ledger fixture hợp lệ. Script/log: `/tmp/loyaltyos-final-review-smoke.mjs`, `/tmp/loyaltyos-final-review-smoke.log`.
- Kiểm tra đọc production: ledger integrity đạt; audit166bản ghi/0lỗi; inactive DB1/card1/dropdown1;68migration,0failed,0open repeating cycle thiếu anchor. API/Admin/Customer healthy/restart0; HTML/JS/CSS/health trên18080/18081 đều200. Log tổng hợp không chứa hồ sơ cá nhân: `/tmp/loyaltyos-final-review-production.json`.
- Không chạy lại toàn bộ131test của lượt sửa trước hoặc full API suite; không bổ sung test vào workspace. 16failure cũ ở suite tổng vẫn là giới hạn đã ghi nhận, không coi là lỗi runtime mới được xác nhận trong lượt này. Không thực hiện một vòng browser đầy đủ theo từng vai trò.
- Đã dọn container/PostgreSQL/Redis/network kiểm thử riêng sau rà soát. R12–R14 còn mở tại thời điểm review; đã được xử lý ở lượt khắc phục bên dưới.

## Khắc phục R12–R14 — 2026-11-30

| Mục | Kết quả và kiểm chứng |
| --- | --- |
| R12 | Import lấy ledger lock trước khi ghi member và chụp số dư. Batch quá hạn được settle trong cùng Serializable transaction trước khi tính delta; mỗi ví có một ledger expiry tổng, metadata giữ từng lot/grant/ngày hết hạn. Test target0/100/150 đều đúng sau GET wallet; backlog500batch được xử lý một lần; thiếu bank rollback cả settlement và target. Test Give đồng thời xác nhận Give chờ target commit, không dùng chênh lệch cũ. |
| R13 | Cycle lưu `repeatTimezone` từ Program Book và giữ trên successor. Cộng tháng theo giờ công ty, giữ mốc gốc qua tháng ngắn/DST. Khi tính sẵn kỳ đầu, mốc ngày bắt đầu được giữ để không biến 28/02 thành ngày cố định. Tests VI/UTC/Berlin, DST gap/fold, ngày30/31 và29/02 đạt. UI hiển thị múi giờ cycle và giải thích timezone của ô nhập; export thêm timezone. Migration69 chỉ thêm/backfill timezone, giữ nguyên kỳ hiện tại. |
| R14 | Reset dùng các transaction tối đa25 nguồn expiry, có khóa ledger, chống đảo lại nguồn đã khôi phục, audit từng phần. Admin gửi các request100nguồn, mang cùng runId/cursor, hiển thị tiến độ; cả Run expiry và Force expiry cũng chia request100lot để tránh HTTP timeout. Test1000batch/3badge xác nhận Force và reset hoàn tất, mọi request dưới60giây, replay cộng thêm0. Test ngắt sau phần đầu xác nhận25điểm được giữ, retry chỉ khôi phục1điểm còn lại và không hồi sinh người offboard. Run/cursor khác program/type/mode bị chặn; lỗi gián đoạn có thông báo VI/EN và hướng dẫn chạy tiếp. |

**Kiểm thử:** 170 test liên quan đạt, gồm136API và34i18n. 134API đạt trong14file khi tách ca1000batch; sau đó ca1000 và ca phân trang natural expiry mới cùng ba regression expiry đã chạy lại đạt. Không đếm các regression chạy lại hai lần. Trong ca cuối, bước reset và replay mất147563ms tổng cộng; request Force lâu nhất9146ms, request reset lâu nhất16491ms. Đây là số đo trên môi trường kiểm thử, không phải SLA. Các lần chạy đầu dừng để bổ sung paging HTTP không được tính là kết quả đạt.

API/Admin/Customer build thành công. API reference generate/check đạt279endpoint/106body/50queryschema; i18n parity519keys. Đã cập nhật credits.md, developer-api.md, requirements matrix, export cycle và hướng dẫn ngay trên UI. Không chạy lại full API suite;16failure cũ đã ghi ở các phần trước chưa được xử lý trong phạm vi này. Không có vòng browser thủ công đầy đủ; luồng API được kiểm thử bằng Fastify/PostgreSQL riêng, UI qua typecheck/build và đối chiếu source.

**Deploy:** API/Admin/Customer healthy, restart0;69migration,0failed. HTML/JS/CSS/health qua18080/18081 đều200. Financial fingerprints trước/sau giống nhau; hash của startsAt/endsAt/anchor/status toàn bộ cycle cũng giữ nguyên. Ledger integrity đạt; audit production166bản ghi/0lỗi hash; inactive DB1/card1/dropdown1. Không có open repeating cycle thiếu anchor hoặc timezone không hợp lệ. Chỉ đọc trên production để kiểm chứng, không tạo giao dịch tài chính thử.

Đã dọn PostgreSQL/Redis/container/network kiểm thử riêng. Log giữ tại `/tmp/loyaltyos-r12-fix-tests.log`, `/tmp/loyaltyos-r12-fix-expiry-final.log`, `/tmp/loyaltyos-r12-fix-production-check.json` và các log cùng prefix. Chưa commit.

## Rà soát tiếp — 2026-12-01

Lượt này kiểm tra sau bản sửa R12–R14, không sửa/deploy ứng dụng. Kiểm tra source các luồng Import, Seed, Give, Redeem, cycle và expiry; các probe dưới đây dùng **image API đang deploy**, PostgreSQL 15 riêng với 69 migration và chỉ dữ liệu giả lập. Các trường hợp cũng được tái hiện trên PostgreSQL 16 trước khi đối chứng lại bằng phiên bản lớn giống production.

| ID | Mức | Tái hiện và ảnh hưởng | Nơi xử lý / tiêu chí sửa |
| --- | --- | --- | --- |
| V2-R15 | P2 | Có101batch, Force trang đầu xóa100 và trả runA/hasMore. Giả lập mất kết nối trước trang sau; bấm Force lại theo code UI tạo runB và xóa1 còn lại. Reset trên UI không truyền runId nên chỉ khôi phục1 của runB;100 của runA vẫn bị expired. Nhấn Reset lại vẫn chọn runB. Điểm cũ vẫn có thể khôi phục bằng API nếu biết runA; đây là thiếu đường tiếp tục/chọn lượt trên giao diện, không phải mất dữ liệu ledger. | `apps/admin/src/pages/point-types.tsx:556–595`, `apps/api/src/lib/wallets.ts:2818–2828`. Giữ định danh lượt khi gián đoạn/reload, cho tiếp tục đúng lượt và chọn lượt cần Reset; refresh dữ liệu cả khi Force lỗi sau partial commit. Kiểm thử qua lỗi mạng sau trang đầu và sau khi server đã commit nhưng client chưa nhận response. |
| V2-R16 | P2 | Seed thực100P, badge yêu cầu `totalEarned >=150` đang khóa. Force100 rồi Reset100: balance trở lại100 đúng, nhưng `wallet.totalEarned` thành200 và badge được mở sai. `creditWallet` tăng totalEarned cho cả EXPIRATION_RESET; badge engine dùng trường này để tính milestone. Không phải Received trên Points overview bị cộng200. | `apps/api/src/lib/wallets.ts:468–474,2867–2872`, `packages/badges/src/repository.ts:206–209`. Phân biệt điểm mới và khôi phục khi tính tổng phục vụ milestone; lặp Force/Reset không được giúp đạt ngưỡng mới. Xem xét dữ liệu tổng/huy hiệu đã bị ảnh hưởng trước khi sửa số tổng; giữ ledger và các milestone đạt thật. |
| V2-R17 | P2 | `/admin/credits/adjust/bulk` nhận tối đa500member nhưng chạy tất cả trong một transaction30giây. Với500người, mỗi người+1P và3badge hoạt động, handler lỗi500 sau30059ms do transaction hết hạn;0transaction điểm được ghi, toàn bộ rollback. Đối chứng50người thành công201/count50 trong10808ms. Đây là luồng chọn nhiều người nhận cùng số điểm; không quy kết kết quả này cho upload bảng Seed riêng. | `apps/api/src/routes/credits.ts:622–626`. Xử lý nhóm lớn bằng công việc/những phần có giới hạn và idempotency/report rõ ràng, hoặc tối ưu đủ để thực hiện quy mô công bố. Quyết định rõ kết quả từng phần hay atomic; không chỉ tăng timeout vượt HTTP proxy. Kiểm thử500người với badge và chạy lại sau gián đoạn. |

Các số đo là trên môi trường kiểm thử, không phải SLA hoặc khẳng định nhóm500luôn lỗi ở mọi cấu hình. Cả ba lỗi được kiểm chứng bằng service/handler thật qua Fastify và Prisma; tình huống UI mất mạng được mô phỏng theo chuỗi request của source, chưa có browser automation.

**Kiểm tra bổ sung:** 52test API đạt trong6file (lịch cycle, Program Book, summary theo kỳ, Use reward, permissions và Give idempotency);6test refresh tài liệu đạt. Lần đầu chạy trên host thiếu dependency; lần đầu trong container có52assertion đạt nhưng1lỗi engine ngoài test. Sau khi dùng Prisma client/engine phù hợp, lượt cuối52test đạt và không có lỗi ngoài test (`/tmp/loyaltyos-r15-regressions-final.log`). Đây là kiểm tra hồi quy, không bao phủ R15–R17.

API reference check trong container review còn khác một trường suy luận: `GET /rewards/:id → minimumCashCredits` được generator suy ra `unknown` trong khi catalog hiện tại ghi `null`; vẫn279endpoint/106body/50queryschema. Không coi check này là đạt hoặc tự sửa artifact trong lượt review; cần đối chiếu môi trường generate/type resolution. Chưa xác định thêm lỗi vận hành từ chênh lệch metadata này.

Log và script tái hiện: `/tmp/loyaltyos-r15-probe-pg15.log`, `/tmp/loyaltyos-r15-control-pg15.log`, `/tmp/loyaltyos-r15-probe.mjs`, `/tmp/loyaltyos-r15-control.mjs`. Sau kiểm thử, ledger integrity của cả3program giả lập đều đạt. Kiểm tra chỉ đọc cho thấy API/Admin/Customer production healthy, restart0. Không tạo giao dịch tài chính thử hoặc sao chép database production. Chưa chạy lại full suite/build trong lượt review này; không coi hệ thống đã qua mọi tình huống.

Đã dọn các container/database/Redis/network kiểm thử riêng sau rà soát. Chỉ cập nhật hai tài liệu review/matrix trong workspace; chưa sửa/deploy ứng dụng.

## Khắc phục R15–R17 — 2026-12-01

| Mục | Hành vi đã triển khai |
| --- | --- |
| R15 | Lưu PointExpiryRun trước khi xử lý lot, định danh bằng requestKey được client lưu trước HTTP đầu tiên. Retry sau mất response đầu vẫn tiếp tục đúng lượt. Snapshot lấy đầu ledger dưới khóa; chỉ xử lý lot thuộc các grant trước snapshot, nên không xóa Seed mới hoặc điểm vừa Reset, kể cả đồng hồ không đổi. History phân trang gồm cả run cũ chỉ có ledger, chọn được run để Reset và Resume run còn dở. Force lỗi sau partial commit cũng refresh dữ liệu. |
| R16 | earnedWalletTotals tính tổng nhận thực bằng bộ đếm lịch sử trừ các khoản EXPIRATION_RESET/REVERSAL dương. Áp dụng cho wallet response, badge aggregate, point totals và tier qualification, gồm dữ liệu restore đã tồn tại. Hai lượt Force/Reset100 vẫn chỉ tính100điểm nhận; refund reward cũng không làm tăng earned milestone. Seed mới50sau đó mở đúng mốc150. Không sửa raw totalEarned/totalSpent, balance, ledger/hash hoặc các award đã có. |
| R17 | Selected-group Seed lưu input/key và checkpoint từng nhân sự trong CreditBulkBatch. Một request xử lý tối đa10người; mỗi người có transaction riêng cho bank/wallet/audit/report. Kết quả thành công được giữ; lỗi nghiệp vụ báo từng người, lỗi hạ tầng503cho tiếp tục cùng batch. UI có tiến độ, danh sách lỗi, Resume sau reload và dùng lại original input/key nếu mất response. Concurrent/replay không cấp trùng; batch khác program không được truy cập. API trả202nếu còn việc,201khi mọi người có kết quả; client tích hợp phải loop hasMore. Đây là thay đổi từ atomic nhóm sang kết quả từng nhân sự, được giải thích trên UI và trong credits.md/developer-api.md. |

Migration `20261201090000_resumable_credit_operations` chỉ thêm bảng run và cột input của bulk batch. Không cập nhật dữ liệu tài chính cũ. Phương án backfill hàng loạt bộ đếm cũ đã bị automatic approval review từ chối vì phạm vi/rủi ro dữ liệu; không thực hiện phương án đó. Bản cuối dùng projection chỉ đọc, bao phủ cả restore cũ mà vẫn giữ nguyên lịch sử.

**Kiểm chứng:**168test liên quan đạt:98API trong lượt cuối10file; ca500người Seed đã đạt trong lượt đầu và ca1000batch expiry/reset chạy riêng đạt trên bản cuối;34i18n,28badge/tier và6documentation. Không đếm các test chạy lặp/skipped. Lượt đầu có lỗi fault injection làm hỏng delegate Prisma; sau khi sửa test dùng transaction injection và dừng scheduler giữa test, lượt cuối đạt. Một lượt trung gian có race với scheduler và timeout5giây của test integration; lượt cuối dùng timeout30giây cho database, vẫn giữ assertion mỗi HTTP lớn dưới60giây. Chưa chạy lại full API suite;16failure cũ ngoài phạm vi vẫn được ghi ở các phần trước.

- 500người,3badge hoạt động:50request, request lâu nhất4246ms; gửi lại không có allocation/ledger mới. Ca này không bị ảnh hưởng bởi thay đổi snapshot expiry sau đó; logic Bulk Seed giữ nguyên.
- 1000batch,3badge hoạt động: Force và Reset hoàn tất; request Force lâu nhất9302ms, reset16166ms. Phần reset+replay mất149076ms; toàn bộ test214151ms. Đây là phép đo kiểm thử, không phải SLA.
- Client helper tests kiểm tra mất response đầu, lỗi trang sau, tạo lại component và giữ original recipient/input/key. Chưa có browser automation hoặc vòng thao tác đầy đủ mọi vai trò.
- Image Docker cuối cũng được thử qua handler compiled trên PostgreSQL15riêng: retry cùng expiry run, history/Reset, earning projection/badge, Seed12người qua202→201và replay không cấp trùng. Ledger integrity đạt; audit của170bản ghi giả lập không có hash sai.
- API/Admin/Customer build thành công; i18n parity520keys. API reference generate/check đạt280endpoint/106body/51queryschema; chênh lệch metadata được ghi ở lượt audit đã được thay bằng artifact regenerate đã check nhất quán.

**Deploy:** API/Admin/Customer healthy, restart0;70migration,0failed. HTML/JS/CSS/health qua18080/18081 đều200. Fingerprints trước/sau của balance, raw counters, wallet/bank ledger, lots, redemptions/rewards và thời gian/trạng thái cycle giống nhau. Production ledger integrity đạt;166audit/0lỗi hash; inactive DB/card/details đều1. Bảng expiry-run mới truy cập được; earned projection đã loại1087điểm restore cũ mà không cập nhật raw counter. Không chạy giao dịch tài chính thử hoặc sao chép production database.

Log lưu dưới `/tmp/loyaltyos-r15-fix-*`, gồm final-checks.log, large-expiry.log, tests.log (ca500), runtime.log, final-build.log, production-check.json, production-before.txt và production-after.txt. Đã dọn container/database/Redis/network test riêng sau hoàn tất. Chưa commit.


## Đối chiếu yêu cầu chat + Rule Book và sửa trình bày — 2026-12-01

Nguồn chuẩn là các yêu cầu đã được người dùng chốt trong chat và `091126 Credit Program Rule Book.pdf` (16 trang), không phải toàn bộ module đang tồn tại trong code. Các quyết định chat được giữ: bank tổng chưa phân loại đến lúc Seed; luôn clear bank cuối cycle; Give trừ ví sở hữu và chịu allowance/cap nếu có; Import chỉ target balance; Exchange chuyển sang Redeem theo xác nhận V2; Use reward thay fulfillment; bỏ Projects/approval/custom workflows và tạo loại điểm mới. Cấu hình công ty phải do người có quyền nhập. LMS/payroll tự động thuộc giai đoạn sau; Shifts mới là yêu cầu khảo sát API. Không tính GiftCards/Coalition/GDPR/custom roles của module cũ thành chức năng bắt buộc còn thiếu.

Bảng chi tiết có nguồn, hiện trạng và bằng chứng source: [requirements-gap-review-2026-12-01.csv](requirements-gap-review-2026-12-01.csv). [feature-inventory-2026-12-01.csv](feature-inventory-2026-12-01.csv) là inventory module theo code; không thay thế baseline yêu cầu nghiệp vụ.

### Bốn phần chức năng còn mở

| ID | Yêu cầu / nguồn | Khoảng trống còn lại |
| --- | --- | --- |
| REQ-02 | Xem recognition toàn công ty, §13 trang14 | Có ngày/category/loại credit/member; còn thiếu lọc phòng ban và khoảng số điểm ở UI/API. |
| REQ-03 | Xem redemptions, §13 trang14 | Đã thêm page/pageSize/status cho trang từng reward. Còn thiếu từ ngày–đến ngày và màn tra cứu chung toàn công ty theo reward/status/date. Period của biểu đồ thống kê không phải filter lịch sử. |
| REQ-04 | Admin broadcasts, §12 trang12 | Có template/trigger/test-send một người và banner Program Book; chưa có composer/API gửi thông báo hệ thống tới nhóm hoặc toàn công ty. Bulk template update không phải broadcast. |
| REQ-05 | Audit batch Bulk Seed, §5.6 trang8 và §14.4 trang15 | Upload CSV/XLSX đã có audit tổng. Seed nhóm cùng số điểm có audit từng người và audit lỗi; nhánh hoàn tất thành công chưa có một event audit tổng kết batch. Report từng dòng vẫn có. |

REQ-09 là ghi chú phạm vi: nút Switch to sandbox đã gỡ; backend handoff và cấu hình cũ vẫn còn. Nếu “bỏ hẳn” bao gồm dọn backend thì cần xử lý tiếp. Không kết luận nút UI vẫn tồn tại.

### Phần trình bày đã sửa và deploy

- REQ-01: Home hiển thị tối đa5 recognition gần đây của chính User; gửi/nhận, đối tác, lời nhắn và lối mở đúng Activity. Dùng endpoint member-scoped đang có.
- REQ-06: Home/feed có disclosure Xem giao dịch; ID/action/counterparty/loại điểm/amount/balanceAfter/date/reason từ cùng bản ghi Give, không tạo endpoint hay ghi giao dịch mới.
- REQ-07: Transactions hiển thị hướng Give và tên/email người gửi hoặc nhận. balanceAfter từng ví đã có sẵn, được giữ lại.
- REQ-08: Give có status accessible, icon thành công chuyển động một lần và tôn trọng reduced motion; xác nhận được dịch, vẫn giữ validation/submit hiện có.
- Admin Redeem có lọc trạng thái, chọn20/50/100dòng, chuyển trang và tổng kết quả. Các card số người/số điểm trên trang ghi rõ phạm vi để tránh hiểu nhầm thành toàn bộ dữ liệu.
- Bank hiển thị ngân sách tổng; hướng dẫn funding đúng việc có thể nạp trước giờ bắt đầu cycle. Member import ghi rõ target balances và phân biệt với Seed cấp/giảm điểm từng người. Legacy Exchange dùng wording lịch sử chỉ đọc; mutation đã bị ẩn trước lượt này, không phải mới cho phép thao tác.
- Field help giải thích đúng owned wallet + allowance cap, P-batch expiry/R không hết hạn, P→R/R→R, bank tổng và Redeem cash P-only; bổ sung tiếng Việt và cập nhật trợ giúp khi đổi locale. Reward không phải cash có gợi ý chia giá giữa P và R.

### Kiểm chứng và triển khai

50test liên quan đạt:3Admin (phân trang/trạng thái/page-size và contextual help),13Customer (Home/Credits/Transactions, chia ví reward, summary period),34i18n; parity520keys. Lượt đầu có test fixture Home chưa cung cấp credit-policy, test transaction chưa đặt locale và selector card sai class; đã sửa fixture/selector, chạy lại toàn bộ nhóm UI đạt, không còn lỗi ngoài test. Bản cuối Portal typecheck đạt. Admin và Customer build Docker thành công; source UI/locale literal được đối chiếu tiếng Việt; `git diff --check` đạt. Chưa chạy full suite hoặc một vòng browser đầy đủ theo mọi vai trò; không dùng kiểm thử này để khẳng định bốn API/chức năng còn mở đã hoàn thành.

Chỉ deploy Admin và Customer bằng `--no-deps`; API container ID/image giữ nguyên, không có migration hoặc thao tác tài chính thử. Sau deploy cả ba healthy/restart0; HTML/JS/CSS và healthz qua18080/18081 trả200. Container kiểm thử độc lập dùng `--network none`, không có env hoặc database production; đã dọn sau kiểm thử. Log: `/tmp/loyaltyos-ux-*-tests-final.log`, `/tmp/loyaltyos-ux-i18n-tests.log`, `/tmp/loyaltyos-ux-typecheck.log`, `/tmp/loyaltyos-ux-*-build.log`, `/tmp/loyaltyos-ux-deploy.log`, `/tmp/loyaltyos-ux-http-check.json`. Chưa commit.


## Rà soát và sửa cách trình bày cùng 3 Luna — 2026-12-01

Thực hiện theo yêu cầu dễ hiểu, dễ dùng, dễ nhận biết, dễ học cho người mới và bố trí chức năng theo thứ tự. Ba Luna chia phạm vi: credit/bank/import/registry; Event/member/Program Book/reward Admin; hành trình Customer. Root xử lý menu/dashboard/tài khoản/template/awards, review patch và gom kiểm thử. Có một lượt Luna kiểm tra chéo riêng các patch của root; các vấn đề có ảnh hưởng được sửa trước khi deploy. Bảng17nhóm: [ui-usability-review-2026-12-01.csv](ui-usability-review-2026-12-01.csv).

### Hành vi giao diện cuối cùng

- Menu Admin chia Thiết lập chương trình → Vận hành hằng ngày → Báo cáo & audit. Các nhóm vẫn lọc theo capability; tự mở đúng nhóm khi truy cập từ shortcut. Thêm lối vào giải thưởng năm. Dashboard có hướng dẫn từng bước, nhãn theo quyền xem/quản lý và đường tới bank khi chưa có ngân sách khả dụng. Không gọi/list việc Project hoặc approval từ khu vực hướng dẫn cũ.
- Giữ kích thước card số liệu nhỏ và chart lớn theo yêu cầu đã chốt; không đổi số liệu hoặc công thức tài chính. Chuẩn hóa tên metric Seed/legacy Exchange, nút di chuyển kèm tên card và aria-controls. Khi GET layout lỗi, các thao tác ghi layout bị chặn đến lúc Retry thành công; tránh ghi đè danh sách widget chưa tải được.
- Bank/cycle, Seed, Member import và registry có hướng dẫn theo thứ tự, loading/error/empty và Retry. P expiry được giải thích là theo batch; Give period cap được phân biệt với ví. Form chỉnh point type không hiện như form mới trong lúc tải/lỗi. Member import vẫn chỉ target balance; Seed vẫn là cộng/giảm điểm.
- File Import/Seed: xóa nội dung cũ ngay khi chọn file; khóa gửi khi đang đọc hoặc file lỗi; sequence chống callback file cũ ghi đè file mới; khóa thao tác chỉnh dữ liệu lúc request đang chạy. Seed tách lỗi file và lỗi HTTP để có thể retry cùng payload/key, không hỏi confirmation lại khi tiếp tục cùng yêu cầu. Bank/single Seed giữ key khi retry payload không đổi, reset sau thành công; signature bank bao gồm loại bank. Request body/endpoint và quy tắc bank/wallet không đổi. Các xác nhận được giới hạn cho correction/Seed/import/close/restore có hậu quả cần đọc trước; Funding bình thường không thêm prompt.
- Event dùng wording nhất quán, giải thích lịch kích hoạt và điểm cho từng người. Member/reward lỗi tải có Retry; reward edit không mở form trống khi GET chưa thành công. Program Book nói rõ quyền chỉ xem và hiệu lực giá trị credit. Lớp tài khoản được mô tả đúng Owner→Super Admin→Admin/Auditor→User.
- Customer: hướng dẫn Give rõ ví gửi/ví nhận/allowance, recipient rows và lịch sử dễ đọc trên màn hình hẹp; policy đặt trước catalog; cash có giá P-credit/mệnh giá rõ; Review/Confirm Redeem phân biệt; sau Redeem mở trực tiếp phần thưởng đã đổi. Use có phản hồi, ngày nhận và trạng thái lỗi/trống/tải; Transactions ghi rõ balance-after và menu History; Profile có nhãn và phản hồi lưu/loading/error. Giữ Home5recognition và chi tiết giao dịch từ lượt trước.
- Template notification mới chỉ chọn sự kiện đang dùng; template cũ vẫn chỉnh/tra cứu trigger lịch sử. Lỗi tải danh sách không hiện như empty/CTA tạo đầu tiên, có Retry; lỗi mutation dùng alert. Awards có tiêu chí bằng câu đọc được, năm/nhãn ngưỡng, hướng dẫn manual recipients, kết quả thao tác và lỗi tải; người đã chọn không còn trong gợi ý.
- Bổ sung tiếng Việt cho literal Admin và copy EN/VI cho Customer. Các phần tra cứu phụ như logs/export/segments/badges/tiers được đối chiếu source về bố trí/state; không đổi những phần không có vấn đề rõ trong lượt này.

### Kiểm chứng và giới hạn

86test liên quan đạt:22Admin trong11file,30Customer trong7file,34i18n; parity520keys. Các test có ý nghĩa gồm navigation theo quyền/điều hướng ngoài sidebar; bảo toàn widget cũ sau lỗi GET layout; template hiện tại và legacy edit/error recovery; file không hợp lệ/empty/recovery/pending/stale callback; retry Seed cùng key và một confirmation; load error member/reward; awards tiêu chí/người nhận; chia ví cash/noncash và app navigation/profile/history.

Lượt đầu tìm thấy defaultOpen không hợp lệ trên details, narrowing TypeScript của workflow step, thiếu import/non-null fixture ở test, mock thiếu configuredProgramId và assertion nav cũ. Đã sửa; lượt cuối22Admin,30Customer đều đạt, không có unhandled errors. Typecheck và build Docker cuối của cả hai giao diện đạt. API reference generator trong Admin build vẫn280endpoint/106body/51queryschema. Không chạy lại full API suite hoặc browser automation/kiểm tra thủ công đầy đủ mọi vai trò; không dùng source/CSS review để khẳng định mọi viewport đã được thử trên browser.

Chỉ deploy Admin/Customer bằng --no-deps. Sau deploy API/Admin/Customer healthy/restart0; HTML/JS/CSS/healthz qua18080/18081 đều200. API container ID và image giữ nguyên, không migration hoặc giao dịch tài chính thử trên production. Bốn chức năng còn thiếu REQ-02/03/04/05 trong bảng requirement vẫn mở; lượt này không bổ sung các API đó. Đã cập nhật lại line evidence trong CSV requirement.

Container test riêng --network none, không nhận env/database production; đã dọn sau kiểm chứng. Log lưu tại /tmp/loyaltyos-ux-round2-*, gồm admin-tests-passed.log, portal-tests-final.log, i18n-tests-final.log, admin-typecheck-passed.log, portal-typecheck-final.log, admin-build-final.log, portal-build-final.log, deploy.log và http-check.json. Chưa commit.


## Checklist chính sách, Event và Rewards — 2026-12-02

Theo10ý người dùng và2câu trả lời đã chốt: giữ các setting theo Rule Book, gom về một nơi; “nhiều date” là từng lô P-credit có hạn riêng. Checklist đầy đủ: [tasks-policy-rewards-2026-12-02.csv](tasks-policy-rewards-2026-12-02.csv).

- Company timezone cố định Asia/Ho_Chi_Minh (UTC+7), không có ô chọn/nhập; API policy từ chối timezone khác. Schedule mới/được chỉnh cũng lưu VN; các instant và timezone snapshot của cycle lịch sử được giữ.
- Yearly Give tách `yearlyGiveCapP`/`yearlyGiveCapR`, kiểm tra ví gửi trong năm Việt Nam. Period cap, pair cap và balance vẫn đồng thời áp dụng. Migration71 thêm hai mức nullable và chuyển một mức cũ (nếu có) sang mức mỗi ví; production trước deploy có1policy, không policy nào đặt cap chung, nên không có mức cũ cần chuyển. Cột combined cũ không còn được dùng khi Give. Portal thông báo hai mức riêng.
- Program Book là nơi chỉnh yearly caps, default P batch duration, lịch nhận reward/cash minimum, policy announcement và company credit value. Registry giữ danh sách hạn được phép, cap theo kỳ/cặp của ví; bank cycle giữ ngân sách công ty. Các setting này có vai trò khác nhau, không phải ba form chỉnh cùng một giá trị.
- Nguồn: Company credit value §5.1 trang7; lịch Redeem/fixed receipt day §7.1–7.2 trang9, Admin timing §13 trang13; optional cash minimum §7.2 trang9; Year-End Appreciation Awards §8 trang10, Admin awards §13 trang13. Ngày bắt đầu kỳ đầu là tham số triển khai để tính lịch; ô announcement là cách triển khai yêu cầu công bố thay đổi lịch/chính sách trong app, không phải một trường được tài liệu nêu riêng. Người dùng đã chốt giữ và gom setting. Separate yearly caps là yêu cầu chat mới, thay wording combined của tài liệu.
- Lỗi Point transfer target not found được xác định bằng truy vấn production READ ONLY: P có1rule P→P đã tắt cùng rule P→R đang bật. Validate trước đây yêu cầu mọi rule phải trỏ R nên lưu cấu hình khác cũng lỗi. Bản sửa kiểm tra tất cả target phải cùng program, chỉ bắt rule đang bật tuân P/R→R 1:1/non-archived; rule cũ đã tắt được giữ và không tự bật. Regression kiểm tra lưu được, active P target vẫn bị chặn và inactive target khác công ty vẫn bị chặn.
- Event có một Trigger schedules picker/editor nhúng, chọn lịch hiện có hoặc tạo lịch tại đó; bỏ selector Trigger event và khối Scheduled trigger lặp. Callback chọn lịch mới chạy sau khi refresh danh sách để parent validation có record tương ứng. Award/audience/date settings của Event vẫn giữ.
- Rewards có các mục Reward catalog, Coupon codes và Legacy exchange history, theo quyền hiện hữu. URL Coupon cũ redirect; API cũ không đổi. Giữ generator/prefix/length/type/limits/channels/dates/stacking/copy/filter/page/edit/activation/archive/stats/export. Không tạo approval request khi tạo/sinh/dùng code. Lịch sử Exchange được tách khỏi mã Coupon, chỉ đọc.
- Trong lúc kiểm tra chức năng Coupon, phát hiện UI/API input có isActive nhưng DB chưa có cột đó. Migration72 bổ sung boolean defaulttrue để giữ khả năng dùng của code đang tồn tại. Deactivate/Reactivate giờ thực sự hoạt động, validation/use chặn mã đã tắt; reactivate giữ số lượt đã dùng. Stats và export có trạng thái đúng; archive vẫn soft-delete. Không xóa hoặc viết lại redemption history.
- Menu đổi Daily operations thành Operations. Ví Customer bổ sung `creditBatches` cho từng grant và expiry, gồm số cấp ban đầu/còn lại/thời điểm cấp/hạn. Hai grant cùng expiry vẫn riêng; giữ `expiryLots` tổng theo ngày cho client cũ. Vẫn tiêu lô hết hạn sớm trước; R không có hạn. Giờ hiển thị chi tiết lô là VN.

### Kiểm chứng và deploy

129test liên quan đạt, không đếm chạy lại:51API (33case Rule Book/PostgreSQL và18unit;3case lớn500/1000không chạy ở lượt này),21Coupon package,7Admin,10Customer,34i18n,6documentation utility. Các lần chạy đầu gặp thiếu engine trên image test, chưa migrate DB, mock/selector không có i18next và assertion fixture Coupon.isActive; đã chuẩn bị engine/cơ sở dữ liệu riêng, sửa fixture và phát hiện/sửa thiếu cột active thực tế. Lượt cuối các nhóm được nêu đều đạt; không có giao dịch thử trên production.

Cả3ứng dụng typecheck và Docker build đạt; API reference generate/check280endpoint/106body/51queryschema; locale parity524keys. Cập nhật credits.md, developer-api.md, hướng dẫn built-in và export Coupon. Không chạy full API suite hoặc browser automation toàn hệ thống;3case lớn và các failure full-suite cũ ghi trước vẫn nằm ngoài lượt này.

Đã deploy API/Admin/Customer. Production72migration,0failed; compiled programBook trả VN và có hai trường cap; cột Coupon activation truy vấn được. Cả3healthy/restart0; HTML/JS/CSS/health qua18080/18081 và đường Coupon mới/cũ đều200. Fingerprints trước/sau giống nhau cho wallet, bank, ledger, lots, reward redemptions, cycles, credit-value versions và code/discount/usage/archive history của Coupon. Không ghi financial probe hoặc sao chép DB production. Dữ liệu và lịch sử hiện hữu giữ nguyên, chỉ bổ sung policy/config columns.

Môi trường kiểm thử dùng PostgreSQL15/Redis riêng, network Docker internal và dữ liệu giả; không nhận env/DB production. Đã dọn container/network test sau kiểm chứng. Log /tmp/loyaltyos-policy-* gồm api-regression.log, api-core.log, admin-tests-final.log, portal-tests.log, coupon-unit.log, i18n-final.log, doc-tests.log, build.log, deploy.log, production-check.json, http-check.json và financial-before/after.json. Chưa commit.


## Audit fixes released 2026-12-03

Closed all six new audit findings and four remaining requirements tracked in `review-2026-12-02.csv`. Give and allocation-file Seed keep scoped immutable recovery requests; disabled Give keeps transfer rules; reward pagination, Vietnam receipt dates and wallet-specific cap copy are corrected. Ledger now has department/category/absolute credit bounds. Rewards has company-wide/date-filtered redemption history. Broadcasts supports company/department/selected recipients with immutable audit, idempotent inbox creation, scoped recovery and optional push delivery tracking. Selected-group Seed has an exactly-once completion audit.

Validation: 114 unique focused/regression API tests (106 existing,4 audit-followup,4 broadcast),31 Admin,19 Customer,34 i18n and6 documentation tests passed;3 larger API stress cases were excluded from the regression run. API/Admin/Customer typechecks and production Docker builds passed. API reference verifies287 endpoints,107 body and55 query schemas; locale parity532 keys.

Deployment:73 migrations applied,0 failed; API/Admin/Customer healthy on current images with0 restarts;8 HTML/assets/health requests returned200. Read-only before/after fingerprints match for wallets, bank, credit/bank ledger, lots, redemptions, cycles, credit values and coupon history; ledger integrity passed. No production broadcast was sent (broadcast table remains empty). A private database backup was made before migration. All write tests ran in a disposable database. This is focused validation, not exhaustive browser testing of every device and role.


## Full Rule Book recheck — 2026-12-03

Three Luna xhigh reviews and the parent re-read the original 16-page PDF, then mapped 102 source-backed checkpoints in [rulebook-requirements-2026-12-03.csv](rulebook-requirements-2026-12-03.csv). All short source anchors were checked against their cited physical pages in the unchanged original PDF (SHA256 `18f487e70e07ca894214be4ab20ed968cb29371b4ef8299dbc4d155d7987d510`). The [requirements overview](credit-requirements-matrix.md) groups the actual features; chat overrides and company decisions remain explicit separate columns. Source review alone is not a claim that every screen has browser coverage.

Seven implementation gaps were addressed: atomic/exactly-once single-Seed audit across its route aliases; complete transactional Give/split-Redeem balance audit; actual remaining days in expiry reminders; post-Redeem wallet snapshots; member-owned Used/Cancelled history; consistent Vietnam calendar boundaries/timestamps; and P/R-only current wallets/manual Seed without deleting legacy history. The timezone followup includes Logs display with seconds/raw UTC tooltip and date filters.

Phase 2 LMS and payroll/timekeeping integrations remain future work as stated in the PDF. Company budget, credit value, reward prices, caps and periodic recognition policy remain company configuration, not invented application defaults. Actual cash disbursement remains outside the app; vouchers, value snapshots and Finance exports are implemented. Project assessment/budget approvals remain an external operating process.

The final Give cross-review also closed two replay defects: changed common/per-recipient messages or category fields now conflict under the same key, and nested request-key prefixes cannot contaminate another transfer's replay. New outgoing rows save a versioned request snapshot; legacy ledger rows/hashes are not rewritten. Redemption success additionally renders the committed reward/receipt/value/instruction snapshot and suppresses input validation after success.

Validation includes a full Customer run (68 tests), 29 current Admin test files (104 tests), i18n (34 tests, parity 532 keys), six documentation utility tests, and focused PostgreSQL/API regression coverage. A wider Admin run initially reported 32 failures: five obsolete cycle-edit tests were replaced by two current-flow assertions, Logs exposed and fixed a real timezone bug, and three legacy Exchange/approval test files (26 cases) remain excluded from the current-flow run. They were retained, not silently deleted; the whole legacy Admin suite is not claimed green. Three larger API stress cases (500/1000) were not run. No exhaustive browser/device/role pass was performed.

During the final API rerun, a global transaction fault-injection spy and a 5-second cycle integration timeout were unstable with accumulated synthetic fixtures and concurrent image compilation. The spy now targets only reset-batch transactions; the regression rerun uses fresh disposable data and a 30-second default integration timeout. This changes the test harness, not the financial reset algorithm.

### Final validation and deployment

345 unique tests passed across the selected checks: 133 API (114 regression plus 19 other focused cases), 104 Admin, 68 Customer, 34 i18n and 6 documentation tests. The final API rerun passed 114/114 selected cases on fresh synthetic data, excluding the three larger stress cases. API/Admin/Customer typechecks and Docker production builds passed. API reference verifies 287 endpoints / 107 body / 55 query schemas; locale parity is 532 keys. This count does not claim the retained legacy Exchange/approval test files passed.

Deployed all three applications on 2026-12-03. All are healthy on their latest images with zero restarts; eight HTML/JS/CSS/health checks across ports 18080/18081 returned 200. Production remains on 73 applied migrations, zero failed; this release adds no migration. Read-only integrity checks cover 48 credit transactions, 7 wallets and 2 banks with no hash/balance issues. Before/after fingerprints match for wallets, bank, credit/bank ledger, lots, redemptions, bank cycles, credit values and coupon history. The database was backed up privately before deployment; no financial probe or broadcast was written to production.

Evidence is saved under `output/rulebook-recheck-2026-12-03/`, including cited-page source-anchor validation, final test/build logs, health checks, image checks and financial fingerprints. Temporary PostgreSQL/Redis/test containers and their isolated network are removed after verification. No commit was created by this task.


## Member import, email login and private Voucher codes — 2026-12-03

Implemented all eight items in `tasks-members-vouchers-2026-12-03.csv`: Credit policy before Program Book; Setting naming and nested Roles & permissions; separate P batch amounts/expiry in member list/profile; email-based Portal login; profile-only Member import; populated Bulk Seed CSV; and Coupon tools embedded in Voucher New/Edit with private code issuance and no Legacy exchange history screen.

New Voucher rewards require code issuance. Older Voucher rewards retain manual delivery until an administrator enables issuance or attaches unused codes. Save the voucher first, then generate codes or adopt unused unassigned company codes. Each private code is single-use. Codes must be valid through the receipt date; catalogue stock is capped by eligible unused inventory. Redeem commits credit/stock/code assignment together and returns the same code on retry. Only the owner can use it; purchase/channel/receipt/active/expiry rules are checked. Use and the Coupon API update both coupon usage and reward Used history under transaction/row locks. Cancelled issued codes remain assigned and inactive, preventing reissue. Metrics increment only after commit; exports retain old fields and add reward/redemption/code references.

Migration74 adds code associations and the normalized company/email unique index, and synchronizes existing credential aliases without changing passwords. Production preflight found zero duplicate email groups or credential accounts without email. Existing financial records, coupon codes/usage and catalogue stock/prices remain unchanged.

Verification: 206 API tests across21 files passed (3 larger stress cases excluded),109 selected Admin tests across32 files passed,70 Customer tests across18 files passed,21 Coupon package tests,34 i18n tests and6 documentation tests passed:446 unique selected tests. The final metrics/use followup re-ran13 API cases,21 Coupon cases and the Voucher editor test successfully; reruns are not counted twice. API/Admin/Customer typechecks and production builds passed. Locale parity540 keys; API reference288 endpoints/109 body/55 query schemas. The same three retained legacy Admin Exchange/approval files remain outside the current-flow run; this is not a claim that every legacy test or browser/device combination passed.

Deployment: API/Admin/Customer healthy on latest images with zero restarts; eight HTML/assets/health requests on18080/18081 returned200. Production74 applied migrations,0failed,0 mismatched email aliases. Financial/password/catalogue fingerprints before/after match. Wallet/bank/ledger integrity and audit hash verification passed. Database backup is private; all financial write tests used a disposable database, with no production probe or coupon issuance.

Documentation: refreshed4 defaults matching committed sources and12 matching exact pre-change defaults reconstructed from the unchanged source before the current-task appended overrides. The latter are explicitly labelled retained-workspace provenance, not a fabricated Git revision. Both paths compare full old default text, lock/recheck before updates, preserve image columns and latest uploaded screenshots, and append audit records. No authored text was guessed from slugs/titles or overwritten. Audit integrity and financial/password fingerprints were checked again after the16 documentation changes.

Evidence is under `output/member-voucher-update-2026-12-03/`, including test/build/health logs, before/after digests, the reviewed CMS plans and workspace maintenance script. Test containers/network and temporary production maintenance files are removed after verification. No commit was created.

Final validity-time followup: Coupon generation had sent datetime-local strings without an offset, which the server could interpret seven hours late. Voucher/reward availability and Coupon create/edit now display and serialize Vietnam UTC+7 consistently, with seconds. A regression covers 23:59:59 VN →16:59:59Z, browser-normalized .000 seconds, invalid calendar dates, and the actual generator request. Six scoped Admin checks passed; the one additional helper test increases the unique selected total from445 to446. Admin was rebuilt/redeployed after this followup.

After the final Admin-only redeploy, all three running containers again match their latest images and are healthy with zero restarts. HTML/JS/CSS/health checks passed on both ports; financial/password/catalogue fingerprints still match the pre-migration snapshot. The audit chain has184 verifiable records and0 invalid hashes.


### Follow-up fixes — 2026-12-03

The four findings in `review-followup-2026-12-03.csv` have been implemented:

- Voucher inventory creation/generation enables private-code issuance transactionally. Reward updates recheck the saved flag under the shared program ledger lock; a stale editor cannot disable issuance after code creation. Generation/audit failure rolls back both inventory and activation. The editor locks the enabled checkbox after generation without discarding unsaved reward details.
- Searching saved rewards no longer removes nonmatching entries from local storage. Cleanup still applies to completed, unfiltered availability results.
- Profile import resolves existing emails case-insensitively, including legacy mixed-case member records.
- Coupon create/generation and partial date edits reject equal/reversed validity boundaries. Partial updates compare with saved dates under a row lock; removing an expiry remains supported. Admin generation/edit forms show the error directly, using Vietnam time.

Verification uses a disposable PostgreSQL/Redis stack. The four reproductions now pass, with additional checks for rollback, stale activation settings, partial date edits and the existing private-code/ownership/Use/import flows. Production data inspection found zero legacy Vouchers with inventory but issuance disabled, so no repair migration is necessary. Full evidence is under `output/review-fixes-2026-12-03/`.

Deployment verified: API, Admin and Portal run their latest images, healthy with zero restarts. 115 distinct selected tests passed (40 API, 24 Coupon package, 6 Admin, 11 Portal, 34 i18n); all three app typechecks and production builds passed. API reference verified at 288 routes / 109 body / 55 query schemas. Eight HTTP page/asset/health checks returned 200. All financial/password/catalogue projections match before/after; ledger integrity covers 48 transactions, 7 wallets and 2 banks; audit integrity covers 184 records with no invalid hashes. No production redemption or financial test was written. No new migration or data repair was required (74 applied, zero failed). Backup: `/home/hung/backups/loyaltyos/20261203-before-review-fixes.dump` (mode 600).


### Unified Program Book — 2026-12-04

Re-read the original Rule Book pages5–10 and13 (§3, §5, §6, §7 and §13), retaining the explicit chat overrides for a common bank, separate P/R yearly caps and balance-funded Give with optional period caps. The14-item source-backed checklist is `tasks-program-book-2026-12-04.csv`.

The Admin has one Program Book entry: P policy, R policy, reward timing/cash minimum/announcement and a versioned company credit value. Allowed P durations, their default and additional warnings are together; the15-day warning is fixed. R has no expiry editor. The editable generic transfer matrix/ratio, source selector, technical JSON, primary/code/visibility/sort controls and duplicate multiple-recipient switch are removed from this policy screen. Existing names, branding, integration metadata, legacy flags, balances and history remain stored and API-compatible. Force/Reset expiry remains an explicit collapsed P operation under wallet.adjust. Bank funding cycles stay separate from reward receipt cycles.

A new atomic Program Book endpoint saves both wallets and company policy with audit/rollback under the ledger lock. Legacy clients coordinate expiry-option/default changes with the same lock. P→R/R→R rules remain fixed at1:1. API reference now covers290 routes,110 body schemas and55 query schemas. Existing export dataset keys/columns remain compatible; moving the policy UI does not change the underlying point or transaction records.

The four findings from `review-second-2026-12-03.csv` are also addressed: credit-value input and Redeem filtering use Vietnam time; offboarding date validation/worker cutoff and daily02:00 cron use the Vietnam calendar; the old UTC repeat schedule is replaced with one deduplicated catch-up job so the transition cannot skip due work; the profile copy states clearance without bank refund; the post-redemption link opens Active with the issued voucher visible. Predeploy read-only inspection found no overdue lots or due offboarding accounts.

CMS maintenance is narrowly scoped to three exact built-in defaults plus retirement of the duplicate point-types overview. The Program Book CMS text matched the complete original generated V2 source manifest at `/tmp/loyaltyos-v2-fix-cms-manifest.json`; other defaults matched the captured pre-edit workspace source. Provenance hashes are retained in the manifest. Custom text and uploaded media are preserved; no fabricated Git provenance or generic refresh-policy relaxation is used.

Verified deployment: all three applications run latest images, healthy with zero restarts.188 distinct selected checks passed (110 API,29 Admin,9 Portal,34 i18n,6 documentation);3 large stress cases remain skipped. Three app typechecks and production builds passed. Eight page/JS/CSS/health HTTP checks returned200; anonymous Program Book access returns401. Ledger integrity:48 transactions,7 wallets,2 banks, no issues. Audit integrity:191 records, no invalid hashes.74 migrations applied, zero failed; no structural migration was needed. Financial, password, catalogue and policy/transfer configuration digests match before/after.

The live expiry/offboarding schedule has exactly one daily02:00 entry with timezone Asia/Ho_Chi_Minh. CMS applied3 exact-default updates and retired1 merged overview; replay has no remaining writes. The original PDF was read without modification. Backup `/home/hung/backups/loyaltyos/20261204-before-unified-program-book.dump` is mode600. Evidence is in `output/program-book-2026-12-04/`. Validation covers focused unit/component and disposable PostgreSQL integration cases; it is not exhaustive browser/device coverage.
