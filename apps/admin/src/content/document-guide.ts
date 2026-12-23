export type AdminGuideTopic = {
  id: string;
  title: string;
  group: string;
  route: string;
  image: "dashboard" | "members" | "table" | "wallet" | "bank" | "roles" | "automation" | "campaign" | "project" | "reward" | "export" | "settings";
  purpose: string;
  prerequisites?: string;
  steps: string[];
  result: string;
  notes?: string[];
  scenarios?: { title: string; when: string; steps: string[]; expected: string; help?: string }[];
};

export const adminGuide: AdminGuideTopic[] = [
  {
    id: "dashboard", title: "Dashboard và dashboard riêng", group: "Tổng quan và quản trị", route: "/", image: "dashboard",
    purpose: "Xem chỉ số vận hành và thêm widget dựng sẵn vào dashboard cá nhân; không tạo truy vấn hoặc biểu đồ tùy ý.",
    steps: ["Mở Dashboard, chọn khoảng ngày và nhấn thẻ để xem chi tiết phân trang.", "Chọn Customize dashboard; trong khung hiện trên trang, chọn Metric và nhập Title nếu muốn.", "Chọn Add widget để thêm và tự lưu widget; dùng biểu tượng xóa trên thẻ để gỡ widget không cần.", "Kéo thả hoặc dùng mũi tên để sắp xếp các thẻ; bố cục được lưu theo tài khoản."],
    result: "Layout được lưu vào tài khoản Admin và đồng bộ giữa các thiết bị; widget không thay thế Ledger hoặc báo cáo chi tiết.",
    notes: ["Dashboard có thể khác nhau tùy dữ liệu và quyền xem.", "Nếu số tổng không khớp kỳ vọng, mở định nghĩa chỉ số và kiểm tra ngày, loại điểm, trạng thái giao dịch."],
  },
  {
    id: "roles-permissions", title: "Roles & permissions", group: "Tổng quan và quản trị", route: "/permissions", image: "roles",
    purpose: "Tạo vai trò quản trị riêng và cấp quyền theo nhóm tính năng, để mỗi nhân viên chỉ truy cập đúng phần việc cần thiết.",
    prerequisites: "Cần quyền quản lý phân quyền. Quyền truy cập admin và quyền trên từng chức năng được kiểm tra riêng.",
    steps: ["Mở Roles & permissions; chọn một role để xem hoặc chỉnh quyền.", "Tạo role mới với tên mô tả công việc, ví dụ Người duyệt chiến dịch.", "Bật từng quyền cần thiết hoặc dùng Chọn tất cả/Bỏ chọn tất cả ở một nhóm hay toàn bộ role; kiểm tra lại trước khi lưu.", "Lưu role, gán role cho tài khoản admin phù hợp và đăng nhập thử bằng tài khoản có phạm vi thấp."],
    result: "Menu và các thao tác được kiểm soát theo capability của role; thay đổi quyền có thể áp dụng ngay hoặc sau khi tải lại phiên.",
    notes: ["Cấp quyền tối thiểu cần dùng; quyền manage thường cho phép thay đổi dữ liệu.", "Không xóa hoặc hạ quyền tài khoản quản trị cuối cùng khi chưa xác nhận còn người quản trị khác."],
  },
  {
    id: "members", title: "Members và hồ sơ thành viên", group: "Thành viên và dữ liệu", route: "/members", image: "members",
    purpose: "Tìm thành viên, xem trạng thái/hồ sơ, kiểm tra ví và lịch sử; các trường tùy chỉnh giúp lưu dữ liệu phục vụ phân nhóm.",
    steps: ["Tìm bằng tên, email hoặc mã thành viên; dùng bộ lọc để thu hẹp danh sách.", "Mở hồ sơ thành viên để xem thông tin, trường tùy chỉnh, ví và giao dịch.", "Chọn Edit để sửa các trường được phép, sau đó lưu và kiểm tra lịch sử nếu cần.", "Khi cần dừng tài khoản, dùng thao tác Deactivate theo quy trình nội bộ; chỉ dùng Delete nếu đã xác nhận hậu quả."],
    result: "Hồ sơ cập nhật được lưu và hành động quản trị có thể xuất hiện trong Logs/Ledger tùy loại thao tác.",
    notes: ["Deactivate giữ lịch sử nhưng xóa số dư hiện hành; kích hoạt lại không tự khôi phục số dư đã xóa.", "Delete không xóa lịch sử giao dịch đã phát sinh nhưng loại thành viên khỏi danh sách hoạt động và xóa số dư ví.", "Email không được đảm bảo là duy nhất ở tầng dữ liệu; không dùng email thay cho memberId khi cần xác định chính xác bản ghi."],
  },
  {
    id: "member-fields", title: "Member fields", group: "Thành viên và dữ liệu", route: "/member-fields", image: "members",
    purpose: "Tạo các thuộc tính bổ sung của thành viên như ngày sinh, phòng ban hoặc mã nội bộ; có thể dùng field phù hợp trong segment/event.",
    steps: ["Mở Member fields và tạo field với tên hiển thị, key ổn định và kiểu dữ liệu phù hợp.", "Chọn có bắt buộc hay không và cấu hình các tùy chọn của kiểu dữ liệu nếu có.", "Lưu, cập nhật hồ sơ thành viên hoặc mẫu import để điền giá trị.", "Dùng field đó trong Rule Builder hoặc event nếu kiểu dữ liệu được hỗ trợ."],
    result: "Field mới xuất hiện trong các màn hình được thiết kế để sử dụng custom field.",
    notes: ["Chọn kiểu Date cho ngày tháng cần lọc/trigger; không lưu ngày dưới dạng text tùy ý.", "Đổi key sau khi đã có dữ liệu có thể làm mất liên kết điều kiện cũ; nên tạo key mới thay vì đổi tùy tiện."],
  },
  {
    id: "member-import", title: "Import hoặc cập nhật hàng loạt thành viên", group: "Thành viên và dữ liệu", route: "/credits/import", image: "table",
    purpose: "Tạo thành viên mới hoặc cập nhật hồ sơ/số dư qua tệp, đồng thời cho phép chọn trường sẽ được nhập.",
    prerequisites: "Chuẩn bị CSV, XLSX hoặc JSON với header rõ ràng; sao lưu bản dữ liệu trước các đợt cập nhật lớn.",
    steps: ["Mở Member import, tải file mẫu hoặc chọn file dữ liệu.", "Chọn các trường cần import. Trường mandatory được đánh dấu sẵn và không thể bỏ chọn.", "Kiểm tra nhận diện header, mapping cột, định dạng ngày/điểm và chế độ create/update.", "Editable import preview chỉ cho sửa nội dung file đã đọc; đây không phải bước dry-run hay validation.", "Chỉ chọn Import members khi đã sẵn sàng ghi dữ liệu; thao tác này cập nhật dữ liệu ngay. Sau đó xem kết quả thành công/thất bại và kiểm tra một số member."],
    result: "Email bắt buộc khi tạo mới; memberId có thể dùng để định danh bản ghi cập nhật. Trường bị bỏ chọn không được ghi từ file.",
    notes: ["Các cột balance_CODE đặt số dư đích; cột point_CODE dùng để cộng/trừ phát sinh điểm. Không hoán đổi hai quy ước này.", "Tệp không có trường status thường không yêu cầu đổi status. Header bị thiếu/sai hoặc point type không tồn tại cần sửa trước khi chạy lại.", "Import điểm có thể thay đổi số dư thật; thử trên một nhóm nhỏ và đối chiếu ledger trước khi import lớn."],
  },
  {
    id: "point-types", title: "Point type registry và hạn dùng", group: "Điểm, ví và sổ cái", route: "/point-types", image: "wallet",
    purpose: "Định nghĩa các loại điểm, cách hiển thị và những thao tác nào được phép: issue, chuyển, đổi reward, exchange, expiry và bank.",
    steps: ["Mở Point type registry để xem các loại điểm; tạo mới hoặc mở Edit.", "Đặt tên/mã/đơn vị và trạng thái; cấu hình hiển thị cho customer.", "Chọn expiry policy, khả năng chuyển/đổi và các quy tắc liên quan.", "Nếu cho phép chuyển điểm, cấu hình ma trận loại nguồn → loại đích, tỷ lệ và giới hạn.", "Lưu rồi kiểm tra trên campaign, wallet adjustment hoặc customer portal tùy cấu hình."],
    result: "Point type là nền tảng cho số dư, giao dịch và các luồng issue. Ma trận chuyển không tự cho phép các đích chưa cấu hình.",
    notes: ["AFTER_DAYS tính theo ngày tạo point type, không khởi động lại khi mỗi grant được nhận; FIXED_DATE dùng cùng mốc ngày; PER_GRANT dùng hạn riêng cho từng grant; NEVER không đặt hạn.", "Nếu mốc expiry đã qua, grant mới thuộc loại đó có thể không hợp lệ.", "Thay đổi policy có thể ảnh hưởng các giao dịch mới; kiểm tra tác động với số dư hiện có trước khi lưu."],
  },
  {
    id: "wallet-adjustments", title: "Wallet adjustments", group: "Điểm, ví và sổ cái", route: "/credits/wallets", image: "wallet",
    purpose: "Điều chỉnh số điểm của một thành viên bằng thao tác có lý do, để sửa sai hoặc ghi nhận nghiệp vụ được cho phép.",
    prerequisites: "Cần quyền wallet manage; kiểm tra member và point type trước khi xác nhận.",
    steps: ["Mở Wallet adjustments, tìm member và chọn đúng point type.", "Chọn Add hoặc Remove, nhập số nguyên điểm và lý do rõ ràng.", "Kiểm tra phần xác nhận; Add có thể cần bank khả dụng, Remove trả điểm về bank theo quy tắc hiện tại.", "Xác nhận rồi tra Ledger theo member, actor hoặc thời gian."],
    result: "Số dư ví và ledger được cập nhật cùng lý do; adjustment được ghi nhận là giao dịch quản trị.",
    notes: ["Không dùng adjustment thay cho campaign nếu cần audience, event, claim hoặc báo cáo campaign.", "Kiểm tra dấu +/- và point type kỹ; thao tác điều chỉnh có thể ảnh hưởng điểm spendable ngay lập tức."],
  },
  {
    id: "issuance-rules", title: "Point issuance rules", group: "Điểm, ví và sổ cái", route: "/issuance-rules", image: "automation",
    purpose: "Đây là trang hướng dẫn/điểm vào cho cơ chế cấp điểm; event định nghĩa khi nào sự kiện xảy ra, campaign định nghĩa audience, điểm và chính sách phê duyệt.",
    steps: ["Mở Point issuance để phân biệt campaign standing cho dịp thường lệ với campaign Approval required cho dịp ngoại lệ.", "Chọn Open campaign builder để tạo campaign và cấu hình audience, event/trigger, point type, số điểm, claim/auto và ngân sách.", "Nếu cần event mới, mở Configure event definitions để tạo occurrence; quay lại campaign và chọn event đó.", "Với campaign ngoại lệ, chọn Approval required, ghi justification và Submit for approval; với campaign standing, lưu/activate theo quy trình."],
    result: "Không có rule cấp điểm độc lập được tạo ở trang này; quá trình tự động được cấu hình bằng Event definition + Campaign.",
    notes: ["Phê duyệt campaign áp dụng cho cấu hình, audience, lịch và ngân sách campaign; khác với proposal cấp điểm cho một member.", "Draft hoặc pending approval chưa phát điểm."],
  },
  {
    id: "banks-cycles", title: "Banks và bank cycles", group: "Điểm, ví và sổ cái", route: "/credits/banks", image: "bank",
    purpose: "Quản lý quỹ điểm trung tâm, các lần nạp và chu kỳ phân bổ; chọn giữ hoặc xóa số dư bank khi đóng cycle.",
    steps: ["Chọn point type và xem số bank hiện có.", "Mở cycle trước khi nạp bank; nhập thời gian bắt đầu/kết thúc (gồm giờ, phút, giây), ghi chú và chọn có xóa bank khi đóng hay không.", "Nạp bank bằng số điểm và lý do; theo dõi opening, giao dịch và allocation. Có thể chỉnh thời gian cycle sang tương lai.", "Khi đóng, nhập lý do đóng và xác nhận người thực hiện.", "Mở chi tiết cycle để rà các giao dịch và số closing; số dư bank được giữ hoặc xóa theo tùy chọn của cycle."],
    result: "Cycle đóng được lưu cùng thời gian, actor, lý do và lịch sử giao dịch. Allocated thể hiện tổng ròng sau các khoản trả/hoàn đủ điều kiện.",
    notes: ["Adjustment REMOVE và hoàn điểm dự án có thể trả điểm về bank/cycle theo loại giao dịch.", "Không dùng số gross issue thay cho allocated ròng khi đối chiếu cycle.", "Fund bank tạo lịch sử bank funding, không phải giao dịch ví của member."],
  },
  {
    id: "ledger", title: "Ledger và lịch sử bank funding", group: "Điểm, ví và sổ cái", route: "/credits/ledger", image: "table",
    purpose: "Đối soát giao dịch điểm và nguồn tiền của hệ thống: ai thao tác, cho member nào, loại điểm gì, nguồn/lý do và số dư sau.",
    steps: ["Mở Ledger và chọn nhóm giao dịch hoặc bộ lọc bank funding.", "Lọc theo thời gian, actor/action, member/email, point type hoặc cycle.", "Đọc các cột actor, action type, target employee/member, source, reason, amount, balance after và thời điểm.", "Mở chi tiết dòng để xem metadata nghiệp vụ; xuất dữ liệu qua Data export nếu cần file báo cáo."],
    result: "Ledger là nguồn đối chiếu phát sinh; Logs tập trung vào hành động trong ứng dụng và payload audit.",
    notes: ["Member email giúp nhận diện người nhận nhưng nên đối chiếu thêm memberId khi có email trùng.", "Nếu dòng bank funding không gắn target member thì đây có thể là giao dịch quỹ, không phải thiếu dữ liệu member."],
  },
  {
    id: "segments", title: "Segments: phân nhóm member", group: "Phân nhóm và thành tích", route: "/segments", image: "table",
    purpose: "Tạo nhóm động bằng điều kiện member hoặc nhóm static do admin chọn thủ công; campaign và tier có thể dùng segment tùy cấu hình.",
    steps: ["Mở Segments; chọn tạo dynamic segment hoặc static segment.", "Với dynamic, thêm điều kiện theo thông tin member/số dư/sự kiện được hỗ trợ và chọn AND hoặc OR.", "Xem estimated members, lưu rồi mở danh sách thành viên khớp để kiểm tra.", "Với static, tìm kiếm member, chọn từng người hoặc Select all trong phạm vi kết results rồi lưu."],
    result: "Dynamic segment được tính lại theo dữ liệu; static segment giữ danh sách thành viên đã chọn.",
    notes: ["Kiểm tra múi giờ/ngày và kiểu dữ liệu khi lọc date.", "Xem kỹ danh sách member trước khi gắn segment vào campaign phát điểm."],
  },
  {
    id: "recognition-categories", title: "Recognition categories", group: "Phân nhóm và thành tích", route: "/credits/categories", image: "members",
    purpose: "Quản lý danh mục lý do/cách ghi nhận được thành viên chọn khi gửi recognition; giúp hoạt động trao điểm có ngữ cảnh dễ hiểu.",
    steps: ["Mở Recognition categories trong nhóm Automation & governance.", "Tạo tên/nhãn danh mục và chọn trạng thái active nếu muốn hiển thị cho member.", "Lưu, rồi kiểm tra Give Recognition ở customer portal bằng một luồng thử phù hợp."],
    result: "Danh mục đang bật xuất hiện trong thao tác recognition; danh mục không hoạt động không nên dùng cho giao dịch mới.",
    notes: ["Danh mục chỉ phân loại lý do, không tự thay đổi tỷ lệ hay quyền chuyển điểm.", "Đặt nhãn rõ ràng để member và người kiểm tra hiểu cùng một ý."],
  },
  {
    id: "tiers-badges", title: "Tiers và Badges", group: "Phân nhóm và thành tích", route: "/tiers", image: "table",
    purpose: "Tiers biểu diễn cấp bậc dựa trên ngưỡng nhiều loại điểm; badges biểu diễn điều kiện/thành tích riêng.",
    steps: ["Với Tier, đặt tên/màu/thứ tự và thêm một hay nhiều ngưỡng theo point type.", "Chọn AND nếu phải đạt tất cả điều kiện hoặc OR nếu chỉ cần đạt một điều kiện.", "Với Badge, mở Badges → tạo mới, thêm mô tả/ảnh và các điều kiện; chọn AND/OR.", "Lưu rồi xem phần customer preview và kiểm tra một member mẫu đạt/chưa đạt."],
    result: "Customer thấy hạng/tiến độ theo các điều kiện đã cấu hình; badge đủ điều kiện được mở tự động, một số badge có thể chỉ cấp thủ công.",
    notes: ["Không nhầm badge với reward/điểm: chỉ cấp thêm lợi ích nếu cấu hình riêng ghi rõ.", "Kiểm tra đơn vị điểm và logic AND/OR trước khi kích hoạt."],
  },
  {
    id: "events", title: "Event definitions", group: "Automation, campaign và duyệt", route: "/event-definitions", image: "automation",
    purpose: "Định nghĩa thời điểm/sự kiện để campaign có thể chạy tự động, như đăng ký mới, ngày sinh theo field ngày, ngày cố định, check-in, manual hoặc event tích hợp.",
    steps: ["Tạo event definition với key duy nhất, tên hiển thị và loại occurrence.", "Với annual member date, chọn field kiểu Date hoặc ngày tạo account theo nhu cầu; đặt timezone và quy tắc ngày đặc biệt nếu có.", "Với ngày cố định, chọn ngày một lần hoặc lặp hàng năm; với check-in/manual/external, đọc mô tả trigger.", "Lưu event ở trạng thái inactive để kiểm tra cấu hình; sau xác nhận, activate.", "Chọn event trong campaign và theo dõi kết quả ở trạng thái issuance."],
    result: "Event active có thể kích hoạt campaign gắn với nó. Scheduled events được kiểm tra định kỳ; registration được gửi lúc tạo member; event external cần được hệ thống tích hợp báo cáo.",
    notes: ["Đặt tên event không tự phát sinh event external.", "Manual là thao tác chạy một lần do admin thực hiện sau quy trình phù hợp, không phải nút điểm danh customer.", "Inactive event không nên được kỳ vọng sẽ issue campaign."],
  },
  {
    id: "campaigns", title: "Campaigns: tự động cấp hoặc chờ member claim", group: "Automation, campaign và duyệt", route: "/campaigns", image: "campaign",
    purpose: "Tạo chương trình thưởng theo audience, event và point type; có thể là campaign mặc định hoặc campaign yêu cầu phê duyệt.",
    steps: ["Chọn Create campaign. Ở Occasion, nhập tên, chọn trigger event và policy Standing hoặc Approval required; policy approval yêu cầu justification.", "Ở Recipients, chọn audience/segment cần nhận.", "Ở Reward, chọn point type, award amount, AUTO để tự issue hoặc CLAIM để member tự nhận; cấu hình giới hạn sử dụng nếu cần.", "Ở Schedule, chọn tự chạy hoặc ngày cụ thể; cấu hình lịch theo nhu cầu.", "Ở Review, chọn Calculate Estimate và Recalculate sau khi sửa audience/award. Lưu Draft hoặc Submit for approval; campaign Standing được tạo rồi Activate từ danh sách khi sẵn sàng.", "Theo dõi issuance status và danh sách member; dùng Refresh để lấy trạng thái mới."],
    result: "AUTO phát sinh ví khi event chạy; CLAIM tạo mục chờ nhận. Campaign approval-required chỉ hoạt động sau khi được duyệt và kích hoạt theo quy trình.",
    notes: ["Run campaign now thực sự chạy cấp điểm/tạo claim, không phải preview; chỉ dùng khi đã kiểm tra audience, amount và trạng thái.", "Edit campaign đã duyệt có thể yêu cầu phê duyệt lại.", "Ước lượng impact phụ thuộc audience hiện tại và giới hạn per-member/budget; tính lại sau khi đổi cấu hình.", "Không nhầm budget trống (unlimited) với 0 điểm."],
  },
  {
    id: "workflows-approvals", title: "Workflows và Approval inbox", group: "Automation, campaign và duyệt", route: "/workflows", image: "automation",
    purpose: "Workflow định tuyến các loại yêu cầu có approval handler trong app đến người/role duyệt; Inbox xử lý yêu cầu đang chờ.",
    steps: ["Trong Workflows, chọn action key được hệ thống hỗ trợ và đặt workflow active.", "Thêm các layer, approver user hoặc role và điều kiện ANY, ALL hoặc COUNT theo quy định.", "Lưu; chỉ yêu cầu mới sẽ được tạo theo workflow active hiện tại.", "Trong Approval inbox, mở yêu cầu, đọc chi tiết và dữ liệu liên quan; chỉ người được phân công ở layer hiện tại mới xử lý.", "Chọn Approve hoặc Reject; khi từ chối nhập lý do/bình luận; kiểm tra History sau thao tác."],
    result: "Yêu cầu đi tiếp qua các layer hoặc hoàn tất/từ chối. Người tạo không thể tự duyệt yêu cầu của chính mình.",
    notes: ["Không phải mọi CRUD đều có approval; chỉ action key đã nối với handler mới tạo được yêu cầu.", "Yêu cầu đang chạy giữ snapshot workflow/assignee tại lúc gửi; sửa workflow không tự chuyển người duyệt của yêu cầu cũ.", "Chỉ workflow active áp dụng cho yêu cầu mới."],
  },
  {
    id: "approval-inbox", title: "Approval inbox: xử lý và tra cứu yêu cầu", group: "Automation, campaign và duyệt", route: "/approvals", image: "automation",
    purpose: "Xem các yêu cầu được giao cho bạn ở layer hiện tại, đưa ra quyết định và xem lịch sử phê duyệt.",
    steps: ["Mở Approval inbox hoặc chọn thông báo phê duyệt cần xử lý.", "Mở request, đọc action/subject, người gửi, lý do và dữ liệu chi tiết.", "Approve để chuyển tiếp/hoàn tất theo workflow hoặc Reject và ghi nhận lý do.", "Mở History để kiểm tra các bước và người đã ra quyết định."],
    result: "Badge số chờ duyệt giảm khi thông báo được đánh dấu đã đọc; trạng thái nghiệp vụ chỉ đổi khi quyết định được submit thành công.",
    notes: ["Mở thông báo không đồng nghĩa request đã được approve.", "Chỉ approver đúng ở layer hiện tại mới thao tác được; không tự duyệt yêu cầu của mình."],
  },
  {
    id: "projects", title: "Group projects: kế hoạch, escrow và issue", group: "Automation, campaign và duyệt", route: "/projects", image: "project",
    purpose: "PM lập kế hoạch và xin duyệt ngân sách theo từng loại điểm; sau khi được duyệt, PM mời thành viên, xác nhận hoàn tất và xin duyệt phân bổ điểm.",
    steps: ["Tạo project plan, điền thông tin dự án, custom fields và ngân sách mong muốn theo từng point type.", "Lưu Draft hoặc Submit for approval; xử lý bình luận/từ chối rồi chỉnh sửa và gửi lại nếu cần.", "Khi kế hoạch được duyệt, activate project để PM mời/enroll member; member cần accept nếu được yêu cầu.", "PM xác nhận project hoàn thành khi công việc thực tế đã xong; không cần tạo task/checklist trong hệ thống.", "Nhập phân bổ theo số điểm hoặc phần trăm cho từng member/point type; mô tả và bằng chứng phân phối nếu có là thông tin nội bộ, không hiển thị cho member.", "Gửi yêu cầu issue để duyệt; sau khi approve, điểm được cấp từ project escrow. Đóng project để trả phần escrow còn dư về bank."],
    result: "Ngân sách được reserve vào escrow khi duyệt plan; award approval issue từ escrow nên không trừ bank lần thứ hai. Từ chối có thể yêu cầu chỉnh sửa/resubmit.",
    notes: ["Thông tin ngân sách, mô tả phân phối và bằng chứng chỉ dành cho admin/PM có quyền phù hợp; không chia sẻ ảnh chụp tài chính với member.", "Project manager tự xác nhận khi công việc đã hoàn tất; không cần task trong ứng dụng.", "Giá trị % được quy đổi theo ngân sách được duyệt; số phân bổ phải hợp lệ theo số nguyên và không vượt quỹ còn lại."],
  },
  {
    id: "rewards", title: "Rewards và redemption history", group: "Campaign, reward và đổi điểm", route: "/rewards", image: "reward",
    purpose: "Tạo catalog phần thưởng, đặt giá theo loại điểm, tồn kho/điều kiện và kiểm tra các redemption/fulfillment.",
    steps: ["Tạo reward với tên, mô tả, ảnh, category, trạng thái và thời gian áp dụng.", "Đặt giá theo từng point type; cấu hình stock hoặc để trống theo ý nghĩa unlimited của form.", "Nếu cần, giới hạn theo tier và kiểm tra trang customer với member đủ/không đủ điều kiện.", "Mở redemption history để tìm member theo tên/email và cập nhật/đối chiếu trạng thái fulfillment."],
    result: "Customer có thể đổi khi reward active, còn đủ điều kiện, còn hàng (nếu giới hạn stock) và có đủ điểm.",
    notes: ["Đổi reward trừ điểm; fulfillment/giao hàng không nhất thiết được tích hợp tự động với hệ thống bên ngoài.", "Không nhập stock 0 nếu ý nghĩa mong muốn là không giới hạn."],
  },
  {
    id: "coupons", title: "Coupons và tạo batch code", group: "Campaign, reward và đổi điểm", route: "/rewards/coupons", image: "reward",
    purpose: "Tạo và quản lý batch mã coupon với prefix, số lượng và một số quy tắc sử dụng/hiển thị.",
    steps: ["Mở Coupons hoặc Generate batch.", "Điền tên/prefix, số lượng mã, giới hạn và ngày hiệu lực theo form.", "Kiểm tra preview/tổng số mã trước khi tạo batch.", "Mở batch để xem trạng thái và tải thông tin qua các thao tác được cấp quyền."],
    result: "Mã được tạo trong LoyaltyOS để quản lý. Kết nối checkout/purchase bên ngoài hiện không được giả định trong tài liệu này.",
    notes: ["Bảo vệ file mã như dữ liệu nhạy cảm; chỉ chia sẻ với người nhận có thẩm quyền.", "Kiểm tra ngày bắt đầu/kết thúc để tránh mã dùng ngoài dự kiến."],
  },
  {
    id: "exchange", title: "Exchange vouchers", group: "Campaign, reward và đổi điểm", route: "/credits/exchange", image: "wallet",
    purpose: "Quản lý phiên bản tỷ lệ đổi điểm và các yêu cầu exchange của member qua vòng đời pending/approved/completed/rejected/cancelled.",
    steps: ["Thiết lập tỷ lệ exchange mới, chọn ngày hết hạn hoặc No expiry; chọn No cumulative limit hoặc đặt hạn mức theo số ngày. Mỗi tỷ giá mới được version hóa.", "Mở request history, lọc trạng thái và mở yêu cầu để kiểm tra point, số lượng, member và tỷ lệ snapshot.", "Nếu request có workflow POINT_EXCHANGE, xử lý tại Approval inbox theo các bước và người duyệt đã cấu hình; khi hoàn tất nghiệp vụ bên ngoài, chọn Complete và nhập external completion reference.", "Kiểm tra trạng thái cuối và ledger/notification liên quan."],
    result: "Mỗi yêu cầu giữ tỷ giá snapshot tại lúc tạo. Từ chối/hủy có thể hoàn điểm theo luồng xử lý.",
    notes: ["Exchange voucher là bản ghi kế toán nội bộ; không đồng nghĩa app đã chuyển tiền/thực hiện giao dịch bên ngoài.", "Không hoàn tất nếu chưa có xác nhận nghiệp vụ thực tế hoặc reference theo quy trình tổ chức."],
  },
  {
    id: "logs", title: "Logs và audit trail", group: "Báo cáo và thông báo", route: "/logs", image: "table",
    purpose: "Tra cứu hành động đã thực hiện: ai làm, hành động/tính năng nào, loại actor, thời điểm và chi tiết payload được lưu.",
    steps: ["Mở Logs và dùng bộ lọc từ khóa, actor, action, actor type, feature và khoảng ngày.", "Mở bản ghi để xem chi tiết payload; dùng member/project/campaign ID để lần về màn hình nghiệp vụ.", "Nếu cần file, vào Data export và chọn dataset audit/log nếu quyền cho phép.", "Đối chiếu Logs (hành động) với Ledger (phát sinh điểm) và Approval history (quyết định duyệt)."],
    result: "Ba nguồn trả lời ba câu hỏi khác nhau: thao tác nào đã chạy, điểm đã thay đổi ra sao, và ai đã duyệt.",
    notes: ["Không phải mọi yêu cầu thất bại đều tạo audit record; kiểm tra server log nếu action chưa commit.", "Payload có thể chứa dữ liệu nghiệp vụ; chỉ chia sẻ phần cần thiết."],
  },
  {
    id: "data-export", title: "Data export", group: "Báo cáo và thông báo", route: "/exports", image: "export",
    purpose: "Xuất các trường có tên dễ hiểu từ dataset được phép thay vì nhận dump JSON khó đọc.",
    steps: ["Chọn dataset cần dùng, ví dụ Members, Ledger, Bank cycles, Campaigns, Events hoặc approvals.", "Tích chọn đúng các trường cần xuất và đọc nhãn/giải thích để hiểu cột.", "Áp dụng bộ lọc/phạm vi nếu có; kiểm tra capability yêu cầu và số lượng bản ghi.", "Xuất CSV và mở thử vài dòng trước khi gửi cho người khác."],
    result: "File chỉ chứa các trường đã chọn và phạm vi mà quyền truy cập cho phép.",
    notes: ["Chỉ xuất dữ liệu cần thiết; member balances, email và audit payload có thể nhạy cảm.", "Không có password/token/session secrets trong bộ export.", "Bản export có giới hạn dung lượng/số dòng; chia nhỏ bộ lọc khi vượt giới hạn."],
  },
  {
    id: "notification-templates", title: "Notification templates", group: "Báo cáo và thông báo", route: "/notification-templates", image: "automation",
    purpose: "Quản lý nội dung thông báo theo trigger/kênh và chỉnh sửa nhiều ngôn ngữ cùng lúc; danh sách biến cho biết giá trị có thể chèn.",
    steps: ["Chọn loại thông báo/trigger và channel.", "Xem danh sách biến được hỗ trợ như member.firstName, member.email, campaign.name hoặc points.", "Điền subject/body riêng cho từng locale đang được hệ thống hỗ trợ.", "Lưu và kiểm tra preview nếu có; kiểm tra template dùng cả ngôn ngữ customer hiện chọn."],
    result: "Thông báo phát sinh từ trigger sẽ dùng nội dung theo locale/kênh đã cấu hình.",
    notes: ["Chỉ dùng biến trong danh sách; tên biến tự đặt có thể render rỗng.", "Không đưa mật khẩu, token, mã bí mật hoặc thông tin nhạy cảm vào template."],
  },
  {
    id: "settings", title: "Settings và đăng nhập Microsoft 365", group: "Báo cáo và thông báo", route: "/settings", image: "settings",
    purpose: "Cấu hình các tùy chọn hệ thống như Microsoft 365 sign-in và các tham số tích hợp dành cho quản trị viên.",
    prerequisites: "Cần quyền settings manage; thông tin tenant/client/callback phải do quản trị Microsoft 365/IT cung cấp.",
    steps: ["Mở Settings và chỉ bật Microsoft sign-in sau khi xác nhận tenant, client ID, scope và callback URL.", "Nhập/kiểm tra cấu hình môi trường theo hướng dẫn IT; không lấy secret từ trình duyệt hoặc tài liệu chia sẻ.", "Lưu cấu hình, thử luồng bằng tài khoản được phép và kiểm tra admin approval nếu đó là chính sách tạo admin account.", "Ghi lại người thay đổi và thời điểm theo audit policy."],
    result: "Đăng nhập Microsoft chỉ hoạt động với tenant/callback đã được cấu hình hợp lệ; tạo admin account có thể cần được admin hiện hữu duyệt.",
    notes: ["Không ghi hoặc chụp secret, client secret, token hay recovery code trong Logs/tài liệu.", "Thay đổi sai callback/tenant có thể khóa luồng đăng nhập; giữ tài khoản quản trị dự phòng."],
  },
];

// Rule Book V2: keep built-in guide templates aligned with current flows.
const rulebookV2 = {
  "program-book": {
    "vi": {
      "title": "Program Book: chính sách công ty",
      "section": "Credit Program V2",
      "route": "/credit-policy",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Giờ Việt Nam (UTC+7) dùng tự động. Super Admin thiết lập hai giới hạn Give năm riêng cho P/R và mức trần cash tại Program Book.",
        "Chọn kỳ Redeem theo tháng/quý/nửa năm/năm, ngày bắt đầu và ngày nhận trong kỳ. Chưa cấu hình hoặc chưa bắt đầu thì chưa Redeem.",
        "Thêm phiên bản giá trị một credit, tiền tệ, ngày hiệu lực và lý do. Rà soát giá reward thủ công khi đổi giá trị credit.",
        "Redemption cũ giữ nguyên giá trị, lịch nhận và số tiền đã xác nhận. Hệ thống không tự chuyển tiền."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Program Book: company policy",
      "section": "Credit Program V2",
      "route": "/credit-policy",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Vietnam time (UTC+7) is automatic. Super Admin sets the separate P/R yearly Give limits and cash maximum in Program Book.",
        "Configure a monthly/quarterly/half-yearly/yearly Redeem cycle, start date and receipt day. Redemption requires a configured, started cycle.",
        "Append a company credit-value version with currency, effective date and reason. Review reward prices manually after a value change.",
        "Existing redemptions keep their saved price, value and receipt date. The system does not transfer money."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "banks-cycles": {
    "vi": {
      "title": "Bank và chu kỳ",
      "section": "Credit Program V2",
      "route": "/credits/banks",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tạo cycle trước, nhập giờ phút giây và lịch lặp theo chính sách công ty. Không chỉnh sửa thời gian cycle đã tạo.",
        "Fund một tổng vào bank chung của cycle; chỉ phân loại P/R khi Seed cho nhân sự. Có thể cấu hình tự fund đầu kỳ tiếp theo.",
        "Giảm bank chỉ để sửa số nhập sai, phải có lý do; không thể giảm quá số đang có.",
        "Cuối kỳ hoặc Close cycle luôn clear bank chưa phân bổ. Điểm đã Seed giữ nguyên, không quay lại bank khi chi tiêu, thu hồi hoặc offboard."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Bank and cycles",
      "section": "Credit Program V2",
      "route": "/credits/banks",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Create a cycle first with time to the second and the company recurrence policy. Existing cycle times cannot be edited.",
        "Fund a common cycle budget; classify P/R only when seeding members. Configure automatic funding for later cycles if needed.",
        "Bank reductions correct input mistakes, require a reason and cannot exceed the available bank.",
        "Cycle expiry or closure always clears the unallocated bank. Spending, removal and offboarding never return seeded points to the bank."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "point-types": {
    "vi": {
      "title": "P-credit, R-credit và hạn từng batch",
      "section": "Credit Program V2",
      "route": "/point-types",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Chương trình chỉ có P-credit và R-credit, không tạo thêm loại điểm.",
        "Nhập số ngày hết hạn của từng lô khi Seed P; không cần danh sách hạn hoặc hạn mặc định.",
        "Hạn được gắn khi Seed từng batch, không tính từ ngày tạo loại điểm. Chi tiêu dùng batch sắp hết hạn trước; nhắc trước 15 ngày.",
        "Give P hoặc R đều chuyển thành R theo tỷ lệ 1:1, trừ ví người gửi và kiểm tra các hạn mức đã cấu hình."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "P-credit, R-credit and batch expiry",
      "section": "Credit Program V2",
      "route": "/point-types",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "The program provides only P-credit and R-credit. Additional point types cannot be created.",
        "Enter each P batch duration when Seeding; no allowed-duration list or default needs configuring.",
        "Expiry is assigned to each Seed batch, not point-type creation. Spending consumes the earliest expiry first; notices include 15 days before expiry.",
        "Giving P or R credits the recipient R at 1:1, debits the sender wallet and applies configured limits."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "wallet-adjustments": {
    "vi": {
      "title": "Seed và điều chỉnh ví",
      "section": "Credit Program V2",
      "route": "/credits/wallets",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tìm người bằng tên và email, chọn P/R rồi chọn tăng hoặc giảm điểm.",
        "Nhập số nguyên và lý do rõ ràng. P dùng hạn mặc định hoặc một hạn được cho phép khi Seed.",
        "Có thể chọn nhiều nhân sự với cùng phân bổ; Seed bảng phân bổ dành cho số lượng, loại điểm và lý do khác nhau từng người.",
        "Seed tăng trừ bank chung; Seed giảm không hoàn bank và không thể làm ví âm."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Seed and wallet adjustments",
      "section": "Credit Program V2",
      "route": "/credits/wallets",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Search by name and email, select P/R and add or remove credits.",
        "Enter a whole number and a meaningful reason. P additions require their own positive batch expiry duration.",
        "Select several members for the same allocation, or use Seed allocation upload for different amounts, types and reasons per person.",
        "Positive Seed debits the common bank. Removal does not return credits to the bank and cannot make a wallet negative."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "member-import": {
    "vi": {
      "title": "Import member: chỉ số dư mục tiêu",
      "section": "Credit Program V2",
      "route": "/credits/import",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tải mẫu, chọn cột hồ sơ cần cập nhật và dùng balance_P / balance_R nếu cần đặt số dư cuối cùng.",
        "Ví đang có 100: nhập 150 sẽ tăng 50; nhập 80 sẽ giảm 20. Để trống giữ nguyên; nhập 0 xóa số dư. Không dùng point_P / point_R.",
        "P tăng dùng hạn mặc định, hoặc expiry_days_P chọn một hạn được cho phép cho batch mới.",
        "Rà preview và thực hiện Import members; đọc kết quả từng dòng. Import ghi dữ liệu thật. Dùng Seed bảng phân bổ nếu muốn nhập cộng/trừ thay vì số dư đích."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Member import: target balances only",
      "section": "Credit Program V2",
      "route": "/credits/import",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Download the template, select profile columns, and use balance_P / balance_R to set final wallet balances if needed.",
        "For an existing balance of 100, importing 150 adds 50 and 80 removes 20. Blank preserves the balance; 0 clears it. Do not use point_P / point_R.",
        "A P increase uses the default duration, or expiry_days_P selects a permitted duration for the new batch.",
        "Review the editable preview, run Import members, then inspect each row result. Import writes real data. Use Seed allocation upload for signed changes instead of target balances."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "seed-import": {
    "vi": {
      "title": "Seed bảng phân bổ CSV/XLSX",
      "section": "Credit Program V2",
      "route": "/credits/wallets",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tải mẫu trong Seed bảng phân bổ, nhập memberId hoặc email nhận diện duy nhất, P/R, số điểm nguyên có dấu và lý do từng dòng.",
        "Có thể chọn hạn P từng dòng, nếu bỏ trống dùng hạn mặc định. Không dùng chức năng này để tạo hồ sơ nhân sự.",
        "Upload và đọc kết quả từng dòng. Dòng lỗi không ghi điểm, dòng hợp lệ được thực hiện.",
        "Gửi lại cùng yêu cầu giữ kết quả đã xử lý và không cấp trùng; sửa dữ liệu lỗi thành một lần phân bổ mới sau khi đối soát."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Seed allocation CSV/XLSX",
      "section": "Credit Program V2",
      "route": "/credits/wallets",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Download the Seed allocation template and enter a member ID or unique email, P/R, signed whole-credit amount and reason per row.",
        "Set the required positive P expiry duration for each addition row. This upload does not create member profiles.",
        "Upload and inspect each row result. Invalid rows do not change points; valid rows are applied.",
        "Retrying the same request retains completed results without duplicate credits. Reconcile failures before submitting corrected allocations as a new request."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "rewards": {
    "vi": {
      "title": "Collection và Redeem",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tạo voucher, hiện vật, ngày nghỉ hoặc cash reward với một giá credit chung, tồn kho và hướng dẫn nhận. Key được tạo tự động.",
        "Reward không phải cash nhận P, R hoặc kết hợp hai ví. Cash chỉ nhận P, số tiền bằng credit sử dụng nhân giá trị credit hiện hành trong Program Book.",
        "Member xem số tiền, ngày nhận và chia điểm từng ví trước khi xác nhận. Thay đổi giá trị credit yêu cầu xác nhận lại.",
        "Theo dõi redemption và thanh toán từng ví trong lịch sử/export. Member nhấn Use từ ngày nhận; đã dùng rời danh sách khả dụng. Không có fulfillment hoặc approval mới.",
        "Exchange cũ chỉ còn lịch sử đối soát; mọi đổi mới qua Collection → Redeem."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Collection and Redeem",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Create vouchers, physical gifts, leave or cash rewards with one common credit price, stock and receipt instructions. Keys are generated automatically.",
        "Non-cash rewards accept P, R or a combination. Cash accepts P only; cash value equals spent credits multiplied by the current Program Book value.",
        "Members review the money value, receipt date and wallet split before confirming. A changed credit value requires a fresh confirmation.",
        "Review redemptions and each wallet payment in history/exports. Members can select Use from the receipt date; used rewards leave the available list. There is no new fulfillment or approval flow.",
        "Old Exchange records remain available for accounting. All new redemptions use Collection → Redeem."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "campaigns": {
    "vi": {
      "title": "Event tự động",
      "section": "Credit Program V2",
      "route": "/campaigns",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Mở Event và tạo cấu hình thưởng, nhóm nhận, số điểm P/R và cơ chế tự nhận hoặc claim.",
        "Cấu hình trigger ngay trong form: ngày gia nhập của member, ngày theo trường Date, ngày cố định hoặc check-in.",
        "Key được tạo tự động; không có manual/external event hay lựa chọn xử lý 29/2. Hệ thống xử lý ngày đặc biệt.",
        "Kiểm tra ngân sách và lịch trước khi kích hoạt. Không cần approval/workflow/project."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Automated Events",
      "section": "Credit Program V2",
      "route": "/campaigns",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Open Events and configure the award, audience, P/R amount and automatic credit or claim mode.",
        "Configure the trigger in the same form: member joined date, a Date field, fixed date or check-in.",
        "Keys are generated automatically. Manual/external event and February 29 handling selectors are removed; special dates are handled automatically.",
        "Review the budget and schedule before activation. Approval, workflows and projects are not required."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "roles-permissions": {
    "vi": {
      "title": "Vai trò và luồng tạo tài khoản",
      "section": "Credit Program V2",
      "route": "/permissions",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Tự tạo vai trò và chọn quyền cho từng vai trò. Mọi vai trò tự tạo có cùng danh sách quyền và bắt đầu chưa có quyền. Owner là tài khoản gốc được bảo vệ; tài khoản hiện có giữ vai trò cũ đến khi được gán lại.",
        "Trong Administrator accounts, bấm Edit account để sửa tên hoặc đặt lại mật khẩu đăng nhập nội bộ. Để trống mật khẩu để giữ nguyên; mật khẩu mới cần nhập xác nhận và sẽ đăng xuất các phiên hiện có. Mật khẩu SSO được quản lý tại Microsoft.",
        "Cấp quyền quản lý tương ứng để vận hành bank, Program Book hoặc Setting. Quyền Quản lý phân quyền cho phép quản lý mọi vai trò tự tạo, tài khoản và duyệt SSO trong cùng công ty, trừ Owner.",
        "Để tạo vai trò chỉ xem, chỉ bật các quyền xem/audit/export cần thiết. Tài khoản mới và duyệt SSO chỉ chọn vai trò tự tạo. API kiểm tra quyền ở mỗi yêu cầu."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Roles and account creation",
      "section": "Credit Program V2",
      "route": "/permissions",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "Create your own roles and select their permissions. Every custom role has the same permission options and starts with no access. Owner is the protected installation account; existing accounts keep previous roles until reassigned.",
        "In Administrator accounts, select Edit account to change the name or reset the local login password. Leave password blank to keep it; a new password requires confirmation and signs out existing sessions. SSO passwords are managed by Microsoft.",
        "Grant the corresponding Manage capability for bank, Program Book or Setting. Manage permissions delegates company role/account management and SSO approvals, while Owner remains protected.",
        "For a read-only role, enable only the required view/audit/export capabilities. New accounts and SSO approvals require a custom role. The API checks permissions on every request."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  },
  "year-end-awards": {
    "vi": {
      "title": "Danh hiệu cuối năm",
      "section": "Credit Program V2",
      "route": "/year-end-awards",
      "purpose": "Sử dụng chương trình credit theo Rule Book V2.",
      "steps": [
        "Từ Badges mở Year-end awards, tạo danh hiệu theo năm.",
        "Chọn ngưỡng Give, nhận, số dư hoặc không xét tiêu chí điểm. Trong cùng form chọn toàn bộ nhân viên đang hoạt động hoặc tìm và chọn một/nhiều người cụ thể.",
        "Tạo chỉ lưu cấu hình. Bấm Trao giải hoặc Đánh giá và trao trên giải thưởng đã lưu; hệ thống áp dụng nhóm người nhận và tiêu chí, rồi mở popup lịch sử người nhận với thời gian trao, tìm kiếm và phân trang. Chạy lại không tạo huy hiệu trùng."
      ],
      "result": "Thao tác và giao dịch được lưu để đối soát.",
      "notes": [],
      "scenarios": []
    },
    "en": {
      "title": "Year-end awards",
      "section": "Credit Program V2",
      "route": "/year-end-awards",
      "purpose": "Operate the Credit Program under Rule Book V2.",
      "steps": [
        "From Badges open Year-end awards and create an award for a year.",
        "Choose a Give, received or balance threshold, or no credit criterion. In the same form choose All active employees or search and select specific employees.",
        "Create saves the configuration only. On the saved award click Assign award (manual) or Evaluate year and assign qualifying awards. The saved recipient group and credit criteria apply; recipient history opens in a popup with dates, search and pagination. Repeating does not duplicate badges."
      ],
      "result": "Changes and transactions retain their audit history.",
      "notes": [],
      "scenarios": []
    }
  }
};
for (const [id, entry] of Object.entries(rulebookV2)) {
  const topic = adminGuide.find((item) => item.id === id);
  const { section, route, scenarios: _scenarios, ...locale } = entry.vi;
  if (topic) Object.assign(topic, locale, { group: section, route });
  else adminGuide.push({ id, image: "wallet", group: section, route, ...locale });
}
for (let index = adminGuide.length - 1; index >= 0; index--) if ([
  "issuance-rules",
  "events",
  "workflows-approvals",
  "approval-inbox",
  "projects",
  "exchange"
].includes(adminGuide[index]!.id)) adminGuide.splice(index, 1);

// Current member and voucher flow (2026-12-03).
{ const topic = adminGuide.find(item => item.id === "member-import"); if (topic) Object.assign(topic, {"title": "Member import: chỉ hồ sơ nhân sự", "purpose": "Nhập hồ sơ và mật khẩu; tách biệt hoàn toàn với cấp/điều chỉnh điểm.", "steps": ["Mở Members → Member import và tải CSV mẫu.", "Chọn các trường hồ sơ cần cập nhật. Email dùng làm tên đăng nhập Portal; password là tùy chọn để cấp/reset mật khẩu.", "Không dùng balance_P, balance_R, point_CODE hoặc cột expiry trong file này. Dùng Bulk Seed import trong Seed credits để nhập điểm.", "Kiểm tra và nhập hồ sơ. Trạng thái INACTIVE vẫn offboard và clear ví theo chính sách."], "result": "Hồ sơ được cập nhật; không tự cấp/trừ điểm từ cột import.", "notes": ["Đổi email sẽ đồng bộ tên đăng nhập và kết thúc các phiên cũ. Email phải duy nhất trong công ty."]}); }
{ const topic = adminGuide.find(item => item.id === "members"); if (topic) Object.assign(topic, {"title": "Members và từng lô P-credit", "purpose": "Xem hồ sơ, email đăng nhập, số dư và hạn của từng lô P-credit.", "steps": ["Tìm nhân sự theo tên hoặc email.", "Mở Các lô P-credit và hạn sử dụng ở danh sách hoặc hồ sơ nhân sự để xem số còn lại, ngày cấp và ngày hết hạn theo giờ Việt Nam.", "Email là tên đăng nhập Portal, không nhập username riêng. Đặt mật khẩu nếu cần đăng nhập bằng mật khẩu.", "Đổi email trong hồ sơ sẽ cập nhật tên đăng nhập; offboard clear điểm, không hoàn bank."], "result": "Từng lô P vẫn riêng biệt, kể cả cùng ngày hết hạn.", "notes": ["Cùng một email không dùng cho hai hồ sơ trong một công ty."]}); }
{ const topic = adminGuide.find(item => item.id === "rewards"); if (topic) Object.assign(topic, {"title": "Rewards, voucher và kho mã coupon", "purpose": "Quản lý phần thưởng và mã voucher trong một luồng.", "steps": ["Mở Rewards → New reward. Chọn Voucher, đặt giá credit chung và ví được chấp nhận.", "Giữ Cấp mã coupon khi nhân sự đổi voucher, lưu voucher để quản lý mã.", "Sinh mã theo prefix/số lượng/độ dài và benefit, kênh, thời gian; hoặc thêm mã cũ chưa dùng thuộc cùng công ty. Mỗi mã được cấp riêng và dùng một lần.", "Trong kho mã, sao chép, xem lượt dùng, sửa điều kiện, bật/tắt hoặc archive. Xuất dữ liệu trong Reports → Data export.", "Khi đổi điểm, User nhận một mã chưa dùng; hết mã hợp lệ thì không trừ điểm. Dùng mã từ ngày nhận và theo điều kiện áp dụng."], "result": "Redeem, cấp mã, trừ điểm và stock commit cùng nhau; Use cập nhật cả coupon và lịch sử reward.", "notes": ["Mã đã cấp không được cấp lại. Hủy voucher chưa dùng sẽ hoàn credit và vô hiệu mã. Không có tab Legacy exchange history hoặc phê duyệt coupon."]}); }
{ const topic = adminGuide.find(item => item.id === "roles-permissions"); if (topic) Object.assign(topic, {"title": "Setting → Roles & permissions", "purpose": "Quản lý vai trò trong nhóm Setting.", "steps": ["Mở Setting → Roles & permissions.", "Chọn vai trò và cấp đúng quyền cần thiết. Quản lý mã voucher cần coupon.view/coupon.manage và quyền quản lý reward.", "Lưu và kiểm tra bằng tài khoản có quyền tương ứng."], "result": "Menu và API áp dụng quyền đã cấp.", "notes": []}); }
{ const topic = adminGuide.find(item => item.id === "coupons"); if (topic) Object.assign(topic, {"title": "Rewards, voucher và kho mã coupon", "purpose": "Quản lý phần thưởng và mã voucher trong một luồng.", "steps": ["Mở Rewards → New reward. Chọn Voucher, đặt giá credit chung và ví được chấp nhận.", "Giữ Cấp mã coupon khi nhân sự đổi voucher, lưu voucher để quản lý mã.", "Sinh mã theo prefix/số lượng/độ dài và benefit, kênh, thời gian; hoặc thêm mã cũ chưa dùng thuộc cùng công ty. Mỗi mã được cấp riêng và dùng một lần.", "Trong kho mã, sao chép, xem lượt dùng, sửa điều kiện, bật/tắt hoặc archive. Xuất dữ liệu trong Reports → Data export.", "Khi đổi điểm, User nhận một mã chưa dùng; hết mã hợp lệ thì không trừ điểm. Dùng mã từ ngày nhận và theo điều kiện áp dụng."], "result": "Redeem, cấp mã, trừ điểm và stock commit cùng nhau; Use cập nhật cả coupon và lịch sử reward.", "notes": ["Mã đã cấp không được cấp lại. Hủy voucher chưa dùng sẽ hoàn credit và vô hiệu mã. Không có tab Legacy exchange history hoặc phê duyệt coupon."]}); }

for (const topic of adminGuide) if (topic.id === "coupons") topic.route = "/rewards/new";

// Unified Program Book (2026-12-04).
{ const topic = adminGuide.find(item => item.id === "program-book"); if (topic) Object.assign(topic, {"title": "Program Book: chính sách P/R và công ty", "group": "Credit Program V2", "purpose": "Thiết lập chính sách credit tại một trang, theo Rule Book và các quyết định công ty.", "steps": ["Mở Policy & bank → Program Book. P/R credit policy đã gộp vào đây; link registry cũ cũng mở Program Book.", "Trong P-credit, nhập các mốc nhắc hết hạn bổ sung. Hạn của từng lô P được nhập trực tiếp khi Seed, không cần cấu hình danh sách hoặc hạn mặc định. Luôn có nhắc trước 15 ngày. R-credit không có hạn dùng.", "Thiết lập giới hạn Give năm, theo kỳ và theo cặp riêng cho từng ví. Give trừ ví sở hữu; hạn kỳ chỉ là điều kiện bổ sung. P→R và R→R cố định 1:1, luôn cần lời nhắn.", "Đặt lịch nhận thưởng, ngày đầu kỳ, ngày nhận và mức trần cash tùy chọn. Chỉ P được đổi tiền; R chỉ đổi thưởng không tiền mặt. Kỳ nhận thưởng khác kỳ ngân sách Bank & cycles.", "Bấm Save Program Book để lưu chính sách chung và hai ví cùng một lần. Hạn P được nhập riêng khi Seed.", "Trong Company credit value, thêm phiên bản chung công ty với tiền tệ, giờ hiệu lực Việt Nam và lý do. Rà soát giá reward thủ công; giao dịch cũ giữ giá trị đã ghi nhận.", "Khi cần xử lý hết hạn, mở nhóm vận hành P-credit. Chỉ người có quyền điều chỉnh ví mới có Run/Force/Reset expiry."], "result": "Mỗi cấu hình chỉ có một nơi nhập; thay đổi được ghi audit và không sửa số dư hoặc lịch sử khi lưu policy.", "notes": ["Quy tắc cố định không có bảng sửa tỷ lệ/đích nhận, nguồn allowance riêng hoặc ô JSON kỹ thuật.", "Auditor chỉ xem; Super Admin/Owner quản lý policy. Bank funding và Seed vẫn là các thao tác riêng."]}, { route: "/credit-policy" }); }

// Concrete examples for every currently active built-in Admin topic.
const adminGuideCoreScenarios: Partial<Record<AdminGuideTopic["id"], NonNullable<AdminGuideTopic["scenarios"]>>> = {
  dashboard: [{ title: "Đối chiếu điểm trong một tháng", when: "Cần xem điểm đã Seed và Redeem từ 01–30/11/2026.", steps: ["Đặt khoảng ngày trên Dashboard thành 01/11/2026–30/11/2026.", "Mở thẻ Credits Seeded hoặc Points redeemed để xem các dòng chi tiết trong cùng khoảng ngày.", "Nếu muốn giữ chỉ số trên trang cá nhân, chọn Customize dashboard, chọn metric và bấm Add widget."], expected: "Thẻ tổng quan và chi tiết dùng khoảng ngày đã chọn; widget mới được lưu cho tài khoản Admin hiện tại.", help: "Số dư hiện tại là ảnh chụp tại thời điểm xem, không phải tổng giao dịch của khoảng ngày." }],
  "roles-permissions": [{ title: "Cho phép xem campaign nhưng không chạy", when: "Một Admin cần theo dõi campaign nhưng không được kích hoạt hoặc chạy campaign.", steps: ["Trong Setting → Roles & permissions, tạo role chỉ có quyền xem campaign.", "Gán role cho tài khoản Admin thử nghiệm rồi đăng nhập bằng tài khoản đó.", "Mở danh sách campaign và kiểm tra các thao tác chạy/activate không được cấp."], expected: "Admin có thể xem danh sách theo quyền đã cấp nhưng không thực hiện thao tác campaign bị giới hạn.", help: "Nếu thiếu cả danh sách, kiểm tra quyền xem trước khi thêm quyền thay đổi dữ liệu." }],
  members: [{ title: "Xem hạn từng lô P-credit", when: "An nhận 50 P-credit ở hai lần Seed khác nhau, lần lượt chọn hạn 180 và 365 ngày.", steps: ["Mở danh sách Members và tìm An.", "Mở Các lô P-credit và hạn sử dụng ở dòng hoặc hồ sơ của An.", "Đối chiếu số còn lại, ngày cấp và ngày hết hạn của từng lần Seed."], expected: "Hai lô hiển thị riêng, mỗi lô có thời điểm cấp và hạn theo giờ Việt Nam.", help: "Tổng P-credit trong ví không cho biết hạn của từng lô; xem danh sách batch để đối chiếu." }],
  "member-fields": [{ title: "Thêm ngày kỷ niệm làm trường hồ sơ", when: "Công ty muốn lưu ngày bắt đầu làm việc để dùng trong lọc hoặc lịch sự kiện.", steps: ["Mở Member fields, nhập nhãn Ngày bắt đầu làm việc và chọn kiểu Date.", "Tạo field; hệ thống sinh key cho trường này.", "Điền một ngày vào hồ sơ nhân sự và chọn field đó khi cấu hình điều kiện hoặc lịch có hỗ trợ ngày hồ sơ."], expected: "Ngày được lưu như dữ liệu ngày và có thể được chọn trong những điều kiện hồ sơ hỗ trợ.", help: "Chọn Date nếu cần điều kiện ngày; trường Text không hoạt động như một ngày." }],
  "member-import": [{ title: "Cập nhật phòng ban mà không đổi ví", when: "Cập nhật department cho An theo memberId; muốn giữ nguyên trạng thái và số dư hiện tại.", steps: ["Trong Members → Member import, tải mẫu và chuẩn bị một dòng có memberId, department.", "Chọn memberId và department; không thêm cột điểm hoặc expiry, và bỏ status để giữ trạng thái hiện tại.", "Xem file rồi bấm Import members; kiểm tra kết quả của dòng An."], expected: "Department của An được cập nhật; trạng thái và ví không đổi vì không được đưa vào file hồ sơ.", help: "Member import chỉ dành cho hồ sơ. Dùng Bulk Seed import nếu cần cộng hoặc trừ credit." }],
  "wallet-adjustments": [{ title: "Seed hai batch P với hạn khác nhau", when: "Program Book cho phép hạn P 180 và 365 ngày, mặc định là 365; bank có đủ điểm.", steps: ["Mở Seed credits, tìm An, chọn P-credit và Seed +50.", "Chọn hạn batch 180 ngày rồi nhập lý do và xác nhận.", "Lặp lại lần Seed P tiếp theo với hạn 365 ngày; mở hồ sơ An để xem hai batch."], expected: "Bank giảm 50 ở lần Seed đầu; batch mới của An có hạn tính từ ngày cấp theo lựa chọn 180 ngày. Batch cũ giữ nguyên hạn riêng.", help: "Bỏ trống hạn sẽ dùng mặc định trong Program Book; R-credit không có hạn dùng." }],
  "banks-cycles": [{ title: "Cycle lặp tháng và tự nạp ngân sách", when: "Tạo cycle bắt đầu 01/01/2027 00:00, lặp mỗi 1 tháng và tự nạp 10.000 điểm mỗi kỳ.", steps: ["Trong Bank & cycles, chọn lịch lặp mỗi tháng, nhập giờ bắt đầu theo giờ Việt Nam và đặt Automatic funding là 10.000.", "Tạo cycle; hệ thống tính giờ kết thúc theo tháng và giờ bắt đầu.", "Seed 7.000 điểm trong kỳ đầu. Khi kỳ kết thúc, theo dõi cycle đóng và kỳ tiếp theo được mở."], expected: "Cycle đầu kết thúc lúc 00:00 ngày 01/02 theo giờ Việt Nam; 3.000 điểm bank chưa phân bổ được xóa. Cycle mới nhận khoản tự nạp 10.000 khi bắt đầu.", help: "Repeat chỉ áp dụng cho Bank cycle. Lịch nhận reward trong Program Book là một lịch riêng." }],
  ledger: [{ title: "Tìm giao dịch Seed theo lý do", when: "An được Seed +100 P-credit với lý do Project milestone.", steps: ["Mở Ledger và lọc theo member An hoặc memberId.", "Chọn P-credit và tìm giao dịch có lý do Project milestone.", "Mở dòng để xem số điểm, số dư sau giao dịch, người thực hiện và thời điểm."], expected: "Ledger hiển thị dòng Seed của An; giao dịch nạp bank được xem ở lịch sử bank riêng.", help: "Bank funding không gắn với một member wallet nên không nhất thiết xuất hiện như dòng của An." }],
  segments: [{ title: "Tạo nhóm nhân viên Sales tự cập nhật", when: "Cần nhóm động gồm nhân viên có Department là Sales.", steps: ["Mở Segments và tạo Dynamic segment.", "Thêm điều kiện Department equals Sales rồi xem Estimated members.", "Lưu và mở danh sách thành viên khớp để xác nhận vài hồ sơ."], expected: "Segment gồm các nhân viên khớp điều kiện và được tính lại theo dữ liệu hiện tại.", help: "Static segment giữ lựa chọn thành viên đã chọn; nó không tự tính lại theo điều kiện." }],
  "recognition-categories": [{ title: "Thêm lý do Give cho nhóm", when: "Nhân viên cần chọn lý do Hỗ trợ đồng đội khi gửi Give.", steps: ["Mở Recognition categories.", "Tạo category Hỗ trợ đồng đội và bật trạng thái active.", "Lưu, sau đó mở Give Recognition trên Portal để kiểm tra category xuất hiện."], expected: "Category active xuất hiện để chọn và được lưu cùng ngữ cảnh giao dịch Give.", help: "Category mô tả lý do; nó không thay đổi loại credit nhận hoặc tỷ lệ Give 1:1." }],
  "tiers-badges": [{ title: "Tạo hạng cần đạt cả P và R", when: "Hạng Silver yêu cầu ít nhất 100 P-credit và 50 R-credit.", steps: ["Tạo tier Silver và thêm ngưỡng P-credit 100 cùng ngưỡng R-credit 50.", "Chọn AND để yêu cầu đạt cả hai ngưỡng rồi lưu.", "Xem thử An có 120 P và 40 R, rồi Bình có 120 P và 50 R."], expected: "An chưa đạt Silver vì thiếu R-credit; Bình đạt khi cả hai ngưỡng đều đủ.", help: "P-credit và R-credit được so theo từng ví; không cộng hai số dư thành một ngưỡng chung." }],
  campaigns: [{ title: "Tự cấp điểm vào ngày sinh nhật", when: "Lịch Birthday đã active; campaign tặng 10 R-credit cho mọi member, chế độ Automatic issue.", steps: ["Trong Events, tạo campaign gắn lịch Birthday và chọn đối tượng nhận phù hợp.", "Chọn R-credit, nhập 10 điểm và chọn Automatic issue.", "Kiểm tra lịch/ngân sách, tạo campaign rồi activate khi sẵn sàng."], expected: "Khi lịch chạy, member đủ điều kiện nhận 10 R-credit tự động; campaign issuance ghi lại kết quả.", help: "Nếu chọn Member claim, hệ thống tạo claim; điểm chỉ vào ví sau khi member nhận claim." }],
  rewards: [{ title: "Tạo voucher có mã riêng cho mỗi lượt đổi", when: "Tạo voucher 200 credit nhận R-credit, stock 10; Program Book bắt đầu kỳ tháng ngày 01/12/2026, nhận reward ngày 25; mã giảm 10% và có hiệu lực 01/01–31/03/2027.", steps: ["Trong Rewards → New reward, chọn Voucher, đặt giá 200, chọn ví R, stock 10 và bật Active in catalog.", "Lưu voucher, giữ Issue a coupon code và sinh 10 mã với prefix TEAM, độ dài 8; đặt benefit 10% và validity theo ngày ví dụ.", "Member đủ 200 R đổi voucher ngày 20/01/2027; hệ thống trừ điểm ngay và đưa lượt đổi vào My Rewards → Active với receipt date 25/01.", "Trước 25/01, Mark as used chưa khả dụng. Từ receipt date, member chọn Mark as used sau khi đã dùng voucher; lượt đổi chuyển sang History."], expected: "Một mã unused được gắn riêng vào redemption; khi redeem thành công, 200 R bị trừ và stock giảm một. Mark as used ghi nhận coupon/reward đã dùng.", help: "Nếu bật cấp mã mà không còn mã hợp lệ, redemption không hoàn tất và không trừ credit. Mark as used không tự chuyển tiền hoặc giao hiện vật." }],
  coupons: [{ title: "Quản lý mã của voucher", when: "Voucher TEAM có 10 mã, mỗi mã giảm 10%, dùng một lần và hết hạn 31/03/2027.", steps: ["Mở trang chỉnh voucher và kho mã coupon.", "Kiểm tra mã chưa gán, số lượt dùng, hạn và trạng thái active.", "Sao chép mã để gửi cho đúng người nhận; sau khi mã đã gắn vào redemption, xem trạng thái ở kho và lịch sử reward."], expected: "Mỗi lượt đổi nhận một mã riêng; mã đã gắn cho member không được cấp lại cho người khác.", help: "Ngày hiệu lực của mã và ngày receipt phải cho phép member dùng mã; Use còn kiểm tra các điều kiện đã đặt." }],
  logs: [{ title: "Tìm thay đổi Program Book", when: "Cần xác nhận ai đã lưu hạn P mới trong tuần này.", steps: ["Mở Logs và đặt khoảng ngày bao gồm thời điểm thay đổi.", "Lọc actor là quản trị viên thực hiện và feature Program Book/configuration.", "Mở bản ghi để xem người thao tác, thời gian, lý do và các giá trị thay đổi."], expected: "Audit log hiển thị thay đổi đã lưu và người thực hiện để đối chiếu với policy hiện tại.", help: "Một request thất bại có thể không tạo log; kiểm tra trạng thái lưu trên trang trước khi kết luận." }],
  "data-export": [{ title: "Xuất ledger P/R cho một kỳ", when: "Cần đối chiếu giao dịch P/R trong tháng 11/2026.", steps: ["Trong Reports → Data export, chọn dataset P/R credit ledger.", "Chọn các cột Member name, Member email, Credit type, Transaction type, Amount, Reason và Transaction date.", "Xuất CSV rồi lọc Transaction date trong bảng tính về tháng 11/2026. Trang Data export không có bộ lọc bản ghi theo ngày."], expected: "CSV chỉ gồm các cột được chọn và giao dịch trong phạm vi quyền truy cập.", help: "Không cần xuất dữ liệu member hoặc audit rộng hơn nếu ledger đã trả lời câu hỏi." }],
  "notification-templates": [{ title: "Thông báo khi Admin Seed credit", when: "Muốn thông báo lý do và số điểm khi Admin cấp credit cho member.", steps: ["Mở Notification templates, chọn trigger credit.adjusted và channel IN_APP.", "Nhập nội dung cho vi-VN và en-US, dùng các biến được liệt kê như {{amount}}, {{pointType.name}} và {{reason}}.", "Lưu rồi xem preview bằng dữ liệu mẫu của từng locale."], expected: "Thông báo cấp credit dùng nội dung đúng locale và thay biến bằng số điểm, loại credit, lý do của giao dịch.", help: "Chỉ dùng biến được hỗ trợ cho trigger đang chọn; biến tự đặt có thể để trống." }],
  settings: [{ title: "Bật Microsoft 365 sign-in", when: "Công ty muốn bật đăng nhập Admin bằng Microsoft 365 cho tenant đã được IT phê duyệt.", steps: ["Xin tenant ID, client ID, scopes và callback URL từ quản trị Microsoft 365/IT.", "Mở Settings, nhập đúng giá trị được cấp và bật Microsoft sign-in.", "Lưu rồi thử bằng tài khoản được phép; kiểm tra luồng phê duyệt nếu tài khoản Admin mới đang chờ kích hoạt."], expected: "Tài khoản thuộc tenant đã cấu hình có thể đăng nhập; tài khoản Admin mới vẫn theo bước kích hoạt của Owner nếu đang pending.", help: "Tenant, scope và callback thay đổi theo môi trường; dùng giá trị thật do IT cung cấp." }],
  "program-book": [
    { title: "Ngày receipt 25 hằng tháng và lượt đổi cash", when: "Trong Program Book chọn Monthly, cycle start 01/12/2026, receipt day 25, cash maximum 500 P; giá trị credit là 1.000 VND. An có 500 P và đổi cash reward giá 200 P.", steps: ["An redeem 200 P ngày 10/12/2026 theo giờ Việt Nam; điểm bị trừ ngay và lượt đổi xuất hiện trong My Rewards → Active với receipt date 25/12.", "Trước ngày 25/12, nút Mark as used chưa khả dụng.", "Từ ngày 25/12, sau khi quy trình chi trả thực tế được xử lý, An chọn Mark as used; lượt đổi chuyển sang History → Used.", "Một member khác redeem ngày 26/12; mở lượt đổi để xem receipt date tháng sau."], expected: "Lượt ngày 10/12 có receipt date 25/12; lượt ngày 26/12 có receipt date 25/01/2027. Lượt cash lưu giá trị theo phiên bản đã xác nhận; Mark as used chỉ ghi nhận đã dùng, không tự chuyển tiền.", help: "Ngày receipt mở khóa thao tác Use trong Portal; nó không hoàn điểm và không tự thực hiện chi trả hoặc giao hàng." },
    { title: "Give P sang R và R sang R trong hạn mức", when: "Ví dụ cấu hình: P yearly 120, period 40/30 ngày, cùng recipient 25/30 ngày; R yearly 80, period 30/30 ngày, cùng recipient 20/30 ngày.", steps: ["Sender có 100 P và chưa Give trong các cửa sổ này; Give 20 P cho An kèm lời nhắn.", "Thử Give thêm 15 P cho An trong 30 ngày đó.", "Một sender khác có 40 R Give 10 R cho Bình kèm lời nhắn."], expected: "Lượt đầu trừ 20 P khỏi ví sender và cộng 20 R cho An; annual, period và pair usage của P được tính. Lượt 15 bị từ chối vì vượt pair cap, không ghi giao dịch mới. R→R trừ 10 R ví sender và cộng 10 R cho Bình; yearly, period và pair usage của R cũng được tính.", help: "Give luôn lấy từ ví sender; giới hạn kỳ là quota bổ sung, không phải ví điểm thay thế. Cả P→R và R→R đều 1:1." },
    { title: "Đổi giá trị credit từ ngày hiệu lực", when: "Ví dụ giá trị công ty hiện tại là 1 credit = 1.000 VND; muốn dùng 1.500 VND từ 01/01/2027.", steps: ["Trong Company credit value, thêm phiên bản 1.500 VND với effective time 01/01/2027 theo giờ Việt Nam và lý do.", "Rà soát giá các cash reward sau khi thêm phiên bản.", "Đối chiếu redemption trước và sau thời điểm hiệu lực."], expected: "Redemption sau thời điểm hiệu lực dùng phiên bản mới khi xác nhận; redemption đã hoàn tất giữ giá trị đã lưu.", help: "Đổi giá trị credit không tự đổi giá reward và không tự chuyển tiền cho member." },
  ],
  "seed-import": [{ title: "Nhập Seed cộng P và trừ P", when: "File có An nhận +100 P với expiryDays 180; Bình có sẵn P và cần sửa −10.", steps: ["Tải mẫu Bulk Seed và nhập email hoặc memberId, pointType, amount, expiryDays nếu là P grant, cùng reason cho từng dòng.", "Upload CSV/XLSX, xem kết quả theo dòng rồi chọn Apply Bulk Seed.", "Nếu thao tác bị gián đoạn, dùng Resume saved Bulk Seed để tiếp tục cùng batch."], expected: "An nhận P mới với hạn batch 180 ngày và bank bị trừ 100; Bình giảm 10 P, không hoàn điểm về bank. File không tạo hồ sơ member.", help: "Dòng lỗi không đổi ví; đọc report trước khi sửa và bắt đầu một batch mới." }],
  "year-end-awards": [{ title: "Trao badge theo điểm nhận từ đồng nghiệp trong năm", when: "Award năm 2026 yêu cầu nhận ít nhất 100 credit qua Give từ đồng nghiệp và chỉ xét An, Bình.", steps: ["Trong Badges → Year-end awards, tạo award cho năm 2026.", "Chọn Credits received from colleagues during the year, minimum 100 và Specific employees; tìm rồi chọn An, Bình.", "Lưu cấu hình, sau đó bấm Evaluate year and assign qualifying awards.", "Mở View recipients để xem người được trao và ngày trao."], expected: "Chỉ nhân viên được chọn và nhận đủ credit từ đồng nghiệp qua Give trong năm 2026 được gán badge; Seed/Event không được tính vào chỉ tiêu này. Lịch sử có tìm kiếm và phân trang.", help: "Create chỉ lưu cấu hình; cần chạy Evaluate year and assign để đánh giá điều kiện và trao badge." }],
};
for (const topic of adminGuide) {
  const scenarios = adminGuideCoreScenarios[topic.id];
  if (scenarios) topic.scenarios = scenarios;
}

// Correct current profile-field and voucher instructions alongside their examples.
{ const topic = adminGuide.find(item => item.id === "member-fields"); if (topic) Object.assign(topic, { steps: ["Mở Member fields, nhập nhãn hiển thị và chọn kiểu dữ liệu.", "Với SELECT, nhập các lựa chọn; tạo field để hệ thống sinh key ổn định.", "Cập nhật hồ sơ member hoặc mẫu import để điền giá trị.", "Dùng field trong segment hoặc event nếu loại dữ liệu đó được hỗ trợ."], notes: ["Chọn Date cho ngày cần dùng trong điều kiện ngày hoặc lịch sự kiện."] }); }
{ const topic = adminGuide.find(item => item.id === "rewards"); if (topic) Object.assign(topic, { steps: ["Mở Rewards → New reward. Chọn Voucher, đặt một giá credit chung, ví chấp nhận, stock và hướng dẫn nhận.", "Lưu voucher; giữ Issue a coupon code khi member redeem rồi sinh mã theo prefix, số lượng, độ dài, benefit và thời hạn.", "Member đủ điều kiện đổi điểm sẽ nhận một mã chưa dùng nếu còn mã hợp lệ; reward, mã, stock và debit được xử lý cùng giao dịch.", "Member có thể chọn Use từ ngày receipt; thao tác ghi nhận coupon/reward đã dùng theo điều kiện mã."], notes: ["Khi bật phát mã, không còn mã hợp lệ thì redemption không hoàn tất và không trừ credit.", "Mã đã gắn không cấp lại. Hủy redemption đang chờ sẽ hoàn credit và vô hiệu mã; Use không tự chuyển tiền hoặc giao hiện vật."] }); }
{ const topic = adminGuide.find(item => item.id === "coupons"); if (topic) Object.assign(topic, { steps: ["Mở voucher cần quản lý rồi vào kho mã coupon.", "Sinh mã theo prefix, số lượng, độ dài, benefit, giới hạn sử dụng và thời hạn; hoặc gắn mã chưa dùng thuộc cùng công ty.", "Xem trạng thái, ngày hiệu lực, lượt sử dụng và redemption đã nhận mã.", "Sao chép mã cho đúng người nhận; xuất dữ liệu từ Reports → Data export nếu cần."], notes: ["Mã đã gắn với một redemption không được cấp lại. Use kiểm tra hạn, trạng thái và điều kiện của coupon.", "Use ghi nhận coupon đã dùng; không thực hiện thanh toán hoặc giao hàng bên ngoài LoyaltyOS."] }); }
{ const topic = adminGuide.find(item => item.id === "program-book"); if (topic) topic.notes = ["Tất cả lịch và giới hạn năm dùng giờ Việt Nam (UTC+7). Lịch receipt khác Bank cycle.", "Give luôn trừ ví sender; đổi credit value không cập nhật lại giá reward hay các redemption đã xác nhận."]; }
for (let index = adminGuide.length - 1; index >= 0; index--) if (adminGuide[index]!.id === "point-types") adminGuide.splice(index, 1);
{ const topic = adminGuide.find(item => item.id === "members"); if (topic) topic.notes = [...(topic.notes ?? []), "Lịch offboard dùng ngày Việt Nam; lần chạy tiếp theo lúc 02:00 sẽ khóa tài khoản và clear điểm, không hoàn bank."]; }

const adminGuideCoreSummary: Partial<Record<AdminGuideTopic["id"], Pick<AdminGuideTopic, "purpose" | "result"> & Partial<Pick<AdminGuideTopic, "prerequisites" | "notes">>>> = {
  dashboard: { purpose: "Xem nhanh chỉ số thành viên và credit trong một khoảng ngày, mở chi tiết và lưu widget dựng sẵn vào dashboard cá nhân.", result: "Thẻ tổng quan và chi tiết theo ngày đã chọn; widget và thứ tự thẻ được lưu theo tài khoản Admin." },
  "roles-permissions": { purpose: "Tạo và phân quyền tài khoản quản trị để mỗi người chỉ mở được phần việc được giao.", result: "Menu và thao tác khả dụng theo role; quyền xem không tự cấp quyền thay đổi hoặc chạy dữ liệu." },
  members: { purpose: "Tìm hồ sơ nhân sự, xem số dư P/R và ngày hết hạn của từng batch P, rồi xử lý cập nhật hoặc offboard.", result: "Hồ sơ, ví và các lô P được hiển thị riêng để tra cứu; offboard xóa số dư theo quy trình và không trả điểm Seed về bank." },
  "member-fields": { purpose: "Định nghĩa dữ liệu bổ sung như phòng ban, ngày kỷ niệm hoặc mã nội bộ để lưu cùng hồ sơ.", result: "Field được lưu trong hồ sơ và dùng trong các segment/lịch có hỗ trợ đúng kiểu dữ liệu." },
  "member-import": { purpose: "Tạo hoặc cập nhật hồ sơ nhân sự hàng loạt; việc cộng/trừ credit được làm ở Bulk Seed riêng.", result: "Chỉ các field hồ sơ được chọn được cập nhật; file này không thay số dư ví." },
  "wallet-adjustments": { purpose: "Seed P/R vào ví nhân sự hoặc gỡ credit với lý do để thực hiện phân bổ và sửa sai.", result: "Seed dương ghi credit vào ví và trừ bank chung; Seed âm giảm ví nhưng không hoàn điểm về bank. Lô P mới giữ hạn được chọn riêng.", prerequisites: "Cần quyền Seed/điều chỉnh ví (`wallet.adjust`); Seed dương cần đủ bank và mọi thay đổi cần lý do." },
  "banks-cycles": { purpose: "Nạp và theo dõi ngân sách credit tập trung theo cycle, có thể đặt lịch lặp và tự fund từng kỳ.", result: "Cycle lưu thời gian, opening, allocation và giao dịch bank. Khi đến giờ kết thúc theo giờ Việt Nam, cycle tự đóng và xóa bank chưa phân bổ; cycle lặp tiếp theo được tạo và tự fund nếu đã cấu hình.", notes: ["Thời gian cycle dùng giờ Việt Nam (UTC+7). Stop repeating ngừng tạo kỳ sau; cycle hiện tại vẫn kết thúc và clear phần bank chưa phân bổ.", "Kỳ receipt reward trong Program Book không phải Bank cycle."] },
  ledger: { purpose: "Đối chiếu biến động P/R của member và giao dịch nạp/quản lý bank bằng lý do, người thao tác và thời điểm.", result: "Ledger cho thấy giao dịch ví và số dư sau đó; bank funding được tra ở lịch sử giao dịch bank riêng." },
  segments: { purpose: "Tạo nhóm động theo điều kiện hồ sơ hoặc nhóm static do Admin chọn thủ công để dùng trong các tính năng hỗ trợ segment.", result: "Dynamic segment khớp dữ liệu hiện tại; static segment giữ danh sách đã chọn." },
  "recognition-categories": { purpose: "Tạo nhãn lý do để member chọn khi gửi Give Recognition và giúp tra cứu ngữ cảnh giao dịch.", result: "Category active xuất hiện trong Give và được lưu cùng giao dịch; category không làm đổi số credit." },
  "tiers-badges": { purpose: "Thiết lập hạng theo ngưỡng P/R và huy hiệu theo điều kiện thành tích riêng.", result: "Member đạt các ngưỡng/điều kiện được cấu hình sẽ thấy tier hoặc badge tương ứng." },
  campaigns: { purpose: "Thiết lập sự kiện theo lịch, nhóm nhận, số credit P/R và cách cấp tự động hoặc chờ member claim.", result: "Campaign active chạy khi event tới lịch; hệ thống ghi nhận lượt cấp hoặc claim theo chế độ đã chọn." },
  rewards: { purpose: "Quản lý catalog reward, giá credit chung, stock, điều kiện nhận và mã voucher được cấp cho redemption.", result: "Redemption thành công trừ ví được chọn và stock; voucher code được gắn riêng, còn Mark as used ghi nhận trạng thái đã dùng." },
  coupons: { purpose: "Sinh và theo dõi mã của voucher theo benefit, thời hạn và giới hạn sử dụng.", result: "Mã chưa gán có thể cấp cho lượt redemption đủ điều kiện; mã đã gắn giữ với lượt đó và không được cấp lại." },
  logs: { purpose: "Tra ai đã thực hiện thay đổi nào, vào lúc nào và lý do nào được ghi nhận.", result: "Audit log cho thấy actor, feature, thời gian và chi tiết thay đổi đã lưu để đối chiếu." },
  "data-export": { purpose: "Tải CSV từ dataset được phép, chỉ gồm các field cần cho một lần đối soát hoặc báo cáo.", result: "File chứa các cột đã chọn và các bản ghi nằm trong phạm vi quyền truy cập." },
  "notification-templates": { purpose: "Chỉnh nội dung thông báo theo trigger, channel và locale bằng danh sách biến được hỗ trợ.", result: "Thông báo mới dùng template đã lưu cho đúng trigger, channel và ngôn ngữ của người nhận." },
  settings: { purpose: "Cấu hình tùy chọn hệ thống, trong đó có đăng nhập Microsoft 365 theo giá trị do IT cung cấp.", result: "Admin có thể dùng Microsoft sign-in khi tenant và callback cấu hình đúng; tài khoản Admin mới vẫn theo bước kích hoạt của Owner nếu đang chờ." },
  "program-book": { purpose: "Quản lý tại một nơi chính sách P/R, Give limits, lịch nhận reward, cash maximum và giá trị credit của công ty.", result: "Cấu hình được ghi audit và áp dụng cho giao dịch mới; số dư, redemption đã xác nhận và lịch sử cũ giữ nguyên.", notes: ["Tất cả lịch và giới hạn năm dùng giờ Việt Nam (UTC+7). Lịch receipt khác Bank cycle.", "Receipt day là thứ tự ngày tính từ đầu kỳ: ngày đầu kỳ là ngày 1. Ví dụ kỳ bắt đầu ngày 10, receipt day 5 thì ngày nhận là 14; không phải ngày 5 của tháng.", "Member announcement là thông báo về chính sách hiển thị cho member trên Portal.", "Give luôn trừ ví sender; đổi credit value không cập nhật lại giá reward hay các redemption đã xác nhận.", "Yearly, period và pair Give cap: để trống nghĩa là không đặt giới hạn đó; nhập 0 sẽ chặn Give theo giới hạn đó.", "Cash maximum chỉ áp dụng cho mỗi lần đổi cash reward bằng P, không áp dụng cho reward khác. Để trống thì không có mức trần; nhập 0 để chặn đổi cash, hoặc số nguyên dương làm giới hạn tối đa mỗi lần đổi."] },
  "seed-import": { purpose: "Nhập bảng CSV/XLSX để cộng hoặc trừ P/R cho member hiện có, mỗi dòng có số tiền và lý do riêng.", result: "Dòng hợp lệ được Seed và hiện kết quả; dòng lỗi không đổi ví. File Seed không tạo hoặc cập nhật hồ sơ nhân sự." },
  "year-end-awards": { purpose: "Lưu tiêu chí huy hiệu cuối năm, phạm vi nhân viên và thao tác đánh giá/trao huy hiệu.", result: "Sau khi Evaluate year and assign, member được chọn và đạt tiêu chí nhận badge; lịch sử người nhận ghi ngày trao." },
};
for (const topic of adminGuide) {
  const summary = adminGuideCoreSummary[topic.id];
  if (summary) Object.assign(topic, summary);
}

{ const topic = adminGuide.find(item => item.id === "year-end-awards"); if (topic) topic.notes = [...(topic.notes ?? []), "Delete xóa cấu hình giải và thu hồi các badge đã trao theo giải đó; lịch sử audit vẫn được giữ."]; }
{ const topic = adminGuide.find(item => item.id === "roles-permissions"); if (topic) topic.notes = [...(topic.notes ?? []), "Chỉ xóa được role tự tạo chưa gán cho tài khoản. Role mặc định như Super Admin, Admin và Auditor không thể xóa; màn hình hiển thị lý do."]; }

{ const topic = adminGuide.find(item => item.id === "program-book"); if (topic) {
  topic.steps = ["Cấu hình P/R Give limits, nhắc hết hạn và mức trần đổi thưởng tiền mặt trong Program Book.", "Ở Reward receipt and cash policy, chọn ngày bắt đầu và chu kỳ. Không lặp chọn ngày kết thúc làm ngày nhận; có lặp chọn tháng thứ mấy và ngày nhận. Xem trước từng kỳ rồi bấm Create receipt schedule. Không nhập ngày thứ N tính từ đầu kỳ nữa.", "Dừng lịch bằng Stop schedule và lý do. Trong Review redemptions, chọn tiếp tục phát thưởng đúng ngày đã hẹn hoặc hủy và hoàn điểm cho từng lượt chưa dùng.", "Khi hoàn, P còn hạn giữ hạn cũ; P đã hết hạn bắt buộc chọn hạn mới; R không hết hạn. Điểm hoàn về ví nhân viên, không về bank.", "Save Program Book lưu giới hạn credit và thông báo; lịch phát có nút tạo/dừng riêng. Company credit value quản lý các phiên bản giá trị credit."];
  topic.notes = ["Ví dụ bắt đầu 01/01, Quarterly, tháng thứ 3 ngày 25: 25/03, 25/06, 25/09, 25/12. Chọn ngày 31 sẽ dùng ngày cuối ở tháng ngắn hơn.", "Nhân viên đổi thưởng được từ ngày bắt đầu đã chọn. Dừng lịch giữ các lượt chưa dùng chờ quyết định; không hủy tự động và không sửa lượt đã dùng.", "Hủy/hoàn cần cả reward.manage và wallet.adjust; tạo/dừng lịch cần point_type.manage. Toàn bộ thao tác lưu audit.", "Lịch phát không tự chuyển khoản hoặc giao quà. Bank cycle quản lý ngân sách riêng."];
} }
