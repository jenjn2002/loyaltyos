export type CustomerGuideTopic = {
  id: string;
  title: string;
  area: string;
  image: "home" | "claim" | "checkin" | "wallet" | "transactions" | "notifications" | "projects" | "rewards" | "badges" | "profile";
  purpose: string;
  steps: string[];
  result: string;
  notes?: string[];
  scenarios?: { title: string; when: string; steps: string[]; expected: string; help?: string }[];
};

export const customerGuide: CustomerGuideTopic[] = [
  {
    id: "home-balance",
    title: "Trang chủ, số dư và hạng thành viên",
    area: "Bắt đầu",
    image: "home",
    purpose: "Xem nhanh số dư của từng loại điểm, tiến độ lên hạng, các điểm đang chờ nhận và những hoạt động đang mở cho bạn.",
    steps: [
      "Đăng nhập bằng tài khoản thành viên được cấp, rồi mở Trang chủ.",
      "Xem từng ví điểm riêng; loại điểm và đơn vị hiển thị theo cấu hình chương trình.",
      "Nếu có mục điểm đang chờ nhận, mở mục đó để xem campaign, số điểm và hạn nhận trước khi quyết định claim.",
      "Xem hạng hiện tại và điều kiện lên hạng. Nếu hạng có nhiều điều kiện điểm, từng điều kiện được hiển thị riêng.",
    ],
    result: "Trang chủ là nơi tổng quan; lịch sử đầy đủ nằm ở Thêm → Giao dịch, còn thao tác về điểm nằm ở Điểm hoặc Phần thưởng.",
    notes: ["Số điểm pending chưa phải số dư có thể dùng.", "Điểm có ngày hết hạn sẽ có ghi chú số ngày còn lại; chính sách hết hạn phụ thuộc cấu hình loại điểm."],
  },
  {
    id: "claim-points",
    title: "Nhận điểm từ campaign",
    area: "Điểm và ví",
    image: "claim",
    purpose: "Một campaign có thể tự cộng điểm vào ví hoặc yêu cầu thành viên chủ động nhận (claim) trước khi điểm được ghi nhận.",
    steps: [
      "Trên Trang chủ, mở thẻ Điểm đang chờ nhận hoặc mở chuông ở góc trên / Thêm → Thông báo để tìm campaign.",
      "Kiểm tra tên campaign, loại điểm, số điểm và thời hạn nhận.",
      "Nhấn Nhận điểm / Claim để xác nhận. Không cần claim nếu campaign đã tự động cấp điểm.",
      "Mở Điểm để kiểm tra số dư hoặc Thêm → Giao dịch để kiểm tra giao dịch mới.",
    ],
    result: "Claim thành công sẽ ghi điểm vào đúng ví theo campaign; trạng thái chờ nhận được gỡ khỏi danh sách.",
    notes: ["Nút claim chỉ xuất hiện với phần thưởng còn hiệu lực và đang chờ nhận.", "Không nhấn nhiều lần nếu màn hình đang xử lý; làm mới trang để kiểm tra trạng thái trước."],
    scenarios: [
      { title: "Nhận 25 P trước hạn campaign", when: "Ví dụ minh họa: thẻ campaign cho biết còn 25 P đang chờ nhận và hạn claim là 20/12/2026; bạn claim ngày 18/12.", steps: ["Mở thẻ trên Home hoặc thông báo và kiểm tra đúng tên campaign, số điểm cùng hạn claim.", "Nhấn Nhận điểm/Claim một lần và chờ kết quả.", "Mở Points để xem số dư, hoặc Transactions để tìm khoản Earn mới."], expected: "Khi claim thành công, 25 P được cộng vào ví và thẻ chờ nhận biến mất.", help: "Nếu campaign đã tự cộng điểm thì không cần claim; kiểm tra Transactions trước khi thử lại." },
    ],
  },
  {
    id: "checkin",
    title: "Điểm danh nhận điểm",
    area: "Điểm và ví",
    image: "checkin",
    purpose: "Nếu chương trình có mở campaign điểm danh, bạn có thể ghi nhận hoạt động trong ngày và xem lịch hoạt động dạng ô màu.",
    steps: [
      "Mở Trang chủ và tìm thẻ Điểm danh. Thẻ chỉ hiện khi chương trình điểm danh đang được bật.",
      "Xem loại điểm và phần thưởng đang áp dụng, sau đó nhấn Điểm danh hôm nay.",
      "Kiểm tra lịch: ngày điểm danh thành công được tô màu; màn hình hiển thị tổng số ngày trong khoảng lịch sử.",
      "Nếu campaign dùng chế độ claim, mở phần điểm đang chờ nhận để hoàn tất claim.",
    ],
    result: "Mỗi event chỉ ghi nhận một lần trong ngày theo múi giờ của event. Cách ghi điểm có thể là tự động hoặc chờ claim.",
    notes: ["Không thấy thẻ điểm danh nghĩa là hiện không có campaign điểm danh khả dụng cho bạn.", "Không thể điểm danh bù cho ngày cũ bằng nút này."],
    scenarios: [
      { title: "Điểm danh trong một ngày cụ thể", when: "Ví dụ minh họa: campaign ngày 10/12/2026 trao 5 P và đang dùng chế độ claim.", steps: ["Ngày 10/12 theo ngày địa phương của event, nhấn Điểm danh hôm nay một lần.", "Kiểm tra ô ngày 10/12 được đánh dấu trong lịch.", "Mở Điểm đang chờ nhận và claim 5 P nếu campaign yêu cầu; sau đó kiểm tra ví hoặc giao dịch."], expected: "Event được ghi nhận một lần trong ngày; 5 P chỉ vào ví sau khi claim thành công.", help: "Điểm thưởng thực tế và chế độ tự cấp/claim phụ thuộc campaign đang hiển thị." },
    ],
  },
  {
    id: "transactions",
    title: "Lịch sử giao dịch",
    area: "Điểm và ví",
    image: "transactions",
    purpose: "Theo dõi điểm đã nhận, sử dụng, chuyển, đổi, điều chỉnh, hết hạn hoặc được hoàn lại; dòng giao dịch giải thích nguồn gốc bằng tên dễ hiểu.",
    steps: [
      "Mở Thêm ở thanh điều hướng dưới cùng, rồi chọn Giao dịch.",
      "Chọn bộ lọc phù hợp như Earn, Redeem, Adjustment, Received by me, Given by me, Exchange, Expiry hoặc Reversal.",
      "Mở rộng một dòng để đọc campaign/reward/người thực hiện, ghi chú, thời gian, số điểm và số dư sau giao dịch.",
      "Nếu vừa thực hiện thao tác, làm mới danh sách để xem trạng thái mới nhất.",
    ],
    result: "Lịch sử chỉ đọc; nếu cần giải thích giao dịch lạ, gửi ngày, loại điểm và mã giao dịch cho quản trị viên.",
    notes: ["Các bộ lọc chỉ giới hạn danh sách hiển thị, không thay đổi số dư.", "Yêu cầu đổi điểm đang chờ duyệt có thể đã trừ điểm tạm thời; trạng thái xem tại Thêm → Thông báo hoặc Điểm → Exchange & requests."],
  },
  {
    id: "credits",
    title: "Điểm: gửi recognition và đổi điểm",
    area: "Điểm và ví",
    image: "wallet",
    purpose: "Tùy cấu hình, trang Điểm cho phép gửi recognition cho đồng nghiệp hoặc gửi yêu cầu đổi điểm theo tỷ lệ đã thiết lập.",
    steps: [
      "Mở Điểm; chỉ các thao tác mà chương trình cho phép mới xuất hiện.",
      "Với Give Recognition, chọn ví nguồn, số dư hoặc allowance nếu được bật, loại điểm nhận hợp lệ và người nhận.",
      "Nhập số điểm và thông điệp/category nếu được yêu cầu; xem trước tỷ lệ quy đổi, giới hạn và tổng điểm nhận.",
      "Kiểm tra lại người nhận và nội dung rồi xác nhận. Đọc kết quả để biết giao dịch đã ghi nhận hay đang chờ.",
      "Với Exchange, chọn hình thức và số điểm, xem trước rồi gửi yêu cầu; theo dõi trạng thái tại Thông báo hoặc lịch sử exchange.",
    ],
    result: "Chuyển điểm tuân theo loại điểm đích, tỷ lệ, hạn mức theo chu kỳ và giới hạn người nhận do admin cấu hình. Exchange trừ đúng giá credit đã cấu hình và hoàn tất ngay.",
    notes: ["Exchange voucher là ghi nhận nội bộ, không phải cam kết chi tiền hoặc thanh toán tự động.", "Nếu giao dịch exchange bị từ chối hoặc hủy, điểm được hoàn theo quy trình của hệ thống.", "Không gửi thông tin nhạy cảm trong thông điệp ghi nhận."],
  },
  {
    id: "notifications",
    title: "Thông báo và trạng thái đã đọc",
    area: "Tài khoản",
    image: "notifications",
    purpose: "Thông báo giúp theo dõi campaign cần claim, yêu cầu trao đổi điểm, các kết quả liên quan đến tài khoản.",
    steps: [
      "Nhấn chuông ở góc trên bên phải hoặc mở Thêm → Thông báo; số đỏ biểu thị số thông báo chưa đọc.",
      "Mở một thông báo để xem nội dung và đi tới trang liên quan nếu có liên kết.",
      "Dùng Đánh dấu đã đọc / Chưa đọc trên từng thẻ để quản lý trạng thái.",
      "Dùng Đánh dấu tất cả đã đọc nếu muốn dọn toàn bộ thông báo chưa đọc.",
    ],
    result: "Số đỏ giảm theo từng thông báo được đánh dấu đã đọc; trạng thái chưa đọc có thể bật lại từ thẻ thông báo.",
    notes: ["Thông báo đã đọc vẫn còn trong danh sách; chỉ trạng thái và số đếm thay đổi.", "Không thấy email hoặc SMS không có nghĩa là thao tác thất bại; kênh gửi phụ thuộc cấu hình thông báo."],
    scenarios: [
      { title: "Đánh dấu một thông báo đã đọc", when: "Ví dụ minh họa: chuông có 3 thông báo chưa đọc, trong đó có nhắc lô P hết hạn ngày 25/12/2026.", steps: ["Mở thông báo và đọc nội dung, ngày hết hạn và loại điểm.", "Chọn Đánh dấu đã đọc trên thẻ đó.", "Kiểm tra số chưa đọc giảm từ 3 xuống 2; thông báo vẫn còn trong danh sách."], expected: "Chỉ trạng thái đã đọc thay đổi; việc đánh dấu không gia hạn batch hoặc đổi số dư." },
    ],
  },
  {
    id: "rewards",
    title: "Đổi Rewards",
    area: "Sử dụng điểm",
    image: "rewards",
    purpose: "Rewards hiển thị các phần thưởng đang khả dụng và số điểm/loại điểm cần dùng để đổi.",
    steps: [
      "Mở Rewards để duyệt danh mục; chọn reward để xem mô tả, giá, tồn kho và điều kiện.",
      "Kiểm tra ví được yêu cầu, số dư hiện tại, giới hạn hạng thành viên và trạng thái còn hàng.",
      "Chọn Redeem, xác nhận ví/chi phí và gửi yêu cầu.",
      "Mở danh sách phần thưởng đã đổi, nhấn Sử dụng khi dùng reward. Reward đã dùng sẽ rời danh sách khả dụng.",
    ],
    result: "Khi đổi thành công, điểm bị trừ theo xác nhận. Reward khả dụng đến khi bạn nhấn Sử dụng.",
    notes: ["Wishlist được lưu trên trình duyệt hiện tại.", "Reward bị ẩn, hết hàng hoặc không đủ điều kiện sẽ không thể đổi.", "Reward đã sử dụng không thể dùng lại."],
  },
  {
    id: "badges",
    title: "Badges và thành tích",
    area: "Sử dụng điểm",
    image: "badges",
    purpose: "Badges cho biết các thành tích thành viên đã đạt và những mục tiêu chưa mở khóa.",
    steps: [
      "Mở Thêm → Huy hiệu; xem số badge đã mở khóa trên tổng số badge.",
      "Chọn Tất cả, Đã mở khóa hoặc Chưa mở khóa để lọc. Nhấn vào một thẻ badge để mở cửa sổ chi tiết.",
      "Trong cửa sổ, đọc mô tả, trạng thái, ngày mở khóa nếu có và tiến độ hiện tại/mục tiêu nếu badge đang khóa.",
      "Hoàn thành hoạt động đáp ứng điều kiện; tải lại Huy hiệu sau khi sự kiện được xử lý.",
      "Muốn xem badge của đồng nghiệp, mở Đồng nghiệp, tìm và chọn nhân viên để mở hồ sơ, rồi nhấn một badge đã nhận để đọc mô tả.",
    ],
    result: "Cửa sổ chi tiết giải thích điều kiện đã cấu hình và tiến độ có thể đo được; badge đã mở khóa được lưu trong thành tích.",
    notes: ["Badge thủ công có thể không có thanh tiến độ.", "Badge không tự cộng điểm trừ khi chương trình ghi rõ."],
    scenarios: [
      { title: "Đọc tiến độ trong chi tiết badge", when: "Ví dụ minh họa: thẻ badge đang khóa hiển thị 4/5 hoạt động.", steps: ["Nhấn thẻ badge để mở cửa sổ chi tiết.", "Đọc mô tả để biết loại hoạt động được tính; đối chiếu tiến độ 4/5.", "Sau hoạt động kế tiếp, tải lại Badges để xem hệ thống đã xử lý sự kiện chưa."], expected: "Bạn biết còn thiếu một đơn vị theo bộ đếm đang hiển thị và không phải tự suy đoán điều kiện.", help: "Nếu mô tả trống hoặc hoạt động đã ghi nhận nhưng tiến độ không đổi, gửi tên badge và thời gian hoạt động cho quản trị viên." },
      { title: "Xem badge đã nhận của đồng nghiệp", when: "Bạn muốn xem mô tả badge đã mở khóa trên hồ sơ một nhân viên.", steps: ["Mở Đồng nghiệp và tìm theo tên, email hoặc phòng ban.", "Chọn nhân viên để mở hồ sơ và tìm mục Huy hiệu đã nhận.", "Nhấn badge để mở cửa sổ chi tiết, đọc mô tả và ngày nhận nếu có."], expected: "Cửa sổ hiển thị mô tả của badge đã nhận trên hồ sơ đồng nghiệp.", help: "Trang Đồng nghiệp chỉ hiển thị badge đã nhận của nhân viên; badge đang khóa xem ở trang Huy hiệu của tài khoản bạn." },
    ],
  },
  {
    id: "profile",
    title: "Hồ sơ và tùy chọn cá nhân",
    area: "Tài khoản",
    image: "profile",
    purpose: "Quản lý một số thông tin hồ sơ, ảnh đại diện, ngôn ngữ, giao diện, lựa chọn nhận thông báo và tải bản sao dữ liệu cá nhân.",
    steps: [
      "Mở Thêm → Hồ sơ; kiểm tra email, điện thoại, phòng ban và các trường tùy chỉnh đang hiển thị.",
      "Nhấn Edit để sửa thông tin được phép; chọn tệp ảnh nếu muốn cập nhật ảnh đại diện.",
      "Nhấn Save để lưu hoặc Cancel để bỏ thay đổi.",
      "Chọn ngôn ngữ, chế độ sáng/tối/tự động và tùy chọn kênh thông báo nếu có.",
      "Dùng Export my data để yêu cầu tải bản sao dữ liệu cá nhân.",
    ],
    result: "Thay đổi được lưu vào hồ sơ thành viên và hiển thị lại sau khi tải dữ liệu mới.",
    notes: ["Email đăng nhập có thể do tổ chức quản lý và không sửa được tại đây.", "Chỉ tải ảnh bạn có quyền sử dụng; ảnh được xử lý lại trước khi lưu.", "Tùy chọn nhận thông báo không thay đổi việc hệ thống lưu thông báo trong ứng dụng."],
    scenarios: [
      { title: "Đổi ngôn ngữ và giao diện", when: "Ví dụ minh họa: tài khoản đang dùng English và giao diện tối; bạn muốn chuyển sang Tiếng Việt và giao diện sáng.", steps: ["Mở Thêm → Hồ sơ và chọn Tiếng Việt trong phần ngôn ngữ; lựa chọn được áp dụng ngay.", "Chọn giao diện sáng để đổi cách hiển thị trong trình duyệt hiện tại.", "Mở lại trang để xác nhận các lựa chọn đã áp dụng."], expected: "Ngôn ngữ và giao diện hiển thị theo lựa chọn mới; dữ liệu hồ sơ khác không đổi.", help: "Một số trường như email đăng nhập do tổ chức quản lý và không chỉnh sửa được." },
    ],
  },
];

// Rule Book V2: keep built-in guide templates aligned with current flows.
const v2CustomerTopics = {
  "credits": {
    "title": "Give recognition",
    "section": "Credit Program V2",
    "route": "/credits",
    "purpose": "Give Recognition chuyển điểm từ ví P hoặc R của bạn sang ví R của đồng nghiệp theo giới hạn chương trình; trang này cho xem trước người nhận, tỷ lệ và lô P sẽ dùng.",
    "steps": [
      "Chọn nguồn P hoặc R, rồi chọn người nhận trong danh sách đồng nghiệp. Tìm theo tên, email hoặc phòng ban; chỉ người nhận hợp lệ được liệt kê.",
      "Đích nhận là ví R. Trong Rule Book V2, P→R và R→R dùng tỷ lệ 1:1; đối chiếu tỷ lệ đang hiển thị trước khi gửi.",
      "Với nguồn P, mặc định là Automatic · earliest expiry first; có thể chọn riêng một lô (batch). Nếu tự động, hệ thống có thể lấy từ nhiều lô theo hạn gần nhất.",
      "Nhập số nguyên, lời nhắn chung hoặc riêng và category nếu cần. Allowance (hạn mức Give) là trần chi trong kỳ, không phải điểm cộng vào ví; số dư sở hữu và allowance đều phải đủ.",
      "Kiểm tra tổng nguồn, người nhận, tỷ lệ, phần xem trước các lô và giới hạn còn lại; xác nhận rồi xem hoạt động/giao dịch gửi và nhận."
    ],
    "result": "Give trừ điểm khỏi ví sở hữu, đồng thời trừ allowance nếu ví nguồn có giới hạn kỳ; người nhận được cộng R theo tỷ lệ đã hiển thị và giao dịch được lưu ở hai phía.",
    "notes": ["Chọn một lô cụ thể nghĩa là chỉ dùng điểm từ lô đó; lô không đủ thì yêu cầu bị chặn dù tổng ví còn điểm.", "Không thể Give cho chính mình. Hạn mức theo cặp và năm có thể chặn giao dịch dù ví và allowance còn đủ."],
    "scenarios": [
      { title: "Give P theo lô hết hạn sớm nhất", when: "Ví dụ minh họa, không phải cấu hình mặc định: ngày 10/12/2026 bạn có 100 P; allowance Give còn 50 P. Lô A còn 20 P, hết hạn 15/12/2026; lô B còn 80 P, hết hạn 31/01/2027. Bạn gửi 30 P cho một đồng nghiệp.", steps: ["Giữ lựa chọn Automatic · earliest expiry first; phần xem trước phải hiện 20 P từ A và 10 P từ B.", "Xác nhận P→R ở tỷ lệ 1:1; kiểm tra người nhận và lời nhắn.", "Hệ thống trừ 30 P khỏi số dư sở hữu và 30 khỏi allowance còn lại; A còn 0, B còn 70.", "Mở hoạt động/giao dịch để xác nhận người nhận được cộng 30 R."], expected: "Ví P còn 70, allowance còn 20 và đồng nghiệp nhận 30 R; ngày lô hiển thị theo UTC+7.", help: "Số dư, allowance và ngày hết hạn trên màn hình của chương trình mới là giá trị áp dụng." },
      { title: "Allowance hoặc lô đã chọn không đủ", when: "Ví dụ minh họa: ví P có 100 P nhưng allowance còn 20 P; bạn nhập 25 P. Hoặc bạn chọn riêng lô chỉ còn 20 P rồi nhập 25 P.", steps: ["Đọc lý do khóa và phần Available source/phần xem trước lô.", "Nếu allowance thiếu, giảm Give xuống tối đa 20 P hoặc làm theo kỳ allowance của tổ chức.", "Nếu lô riêng thiếu, chọn Automatic để dùng nhiều lô hoặc giảm số điểm xuống mức lô đó còn lại.", "Xác nhận lại sau khi số dư, allowance, lô và các giới hạn đều hợp lệ."], expected: "Hệ thống chặn nếu vượt allowance hoặc lô đã chọn; Automatic vẫn không vượt allowance." },
      { title: "Không tìm thấy đồng nghiệp", when: "Người cần nhận không xuất hiện trong danh sách chọn.", steps: ["Tìm theo tên, email hoặc phòng ban; thử từ khóa ngắn hơn.", "Kiểm tra các kết quả/trang danh sách đang hiển thị.", "Nếu vẫn không thấy, hỏi quản trị viên xem tài khoản đã hoạt động và thuộc cùng chương trình chưa."], expected: "Bạn chỉ gửi cho một tài khoản thành viên được chọn và xác nhận đúng danh tính.", help: "Không chọn người có tên gần giống nếu chưa đối chiếu email hoặc phòng ban." }
    ]
  },
  "rewards": {
    "title": "Collection, Redeem và Use",
    "section": "Credit Program V2",
    "route": "/rewards",
    "purpose": "Đổi reward từ Rewards bằng đúng giá điểm, theo loại reward, giá trị tiền mặt đã cấu hình và lịch ngày nhận; theo dõi riêng việc Redeem và việc đánh dấu đã sử dụng.",
    "steps": [
      "Mở Rewards, chọn reward và đọc giá, tồn kho, mô tả, điều kiện, lịch/ngày nhận và hướng dẫn nhận thưởng.",
      "Reward không phải cash có thể dùng P, R hoặc chia hai ví nếu màn hình cho phép; tổng thanh toán phải bằng đúng giá. Reward cash chỉ nhận P.",
      "Với reward tiền mặt, xem số tiền quy đổi theo giá trị điểm hiện hành và ngưỡng P tối thiểu; nếu báo giá thay đổi trước khi xác nhận, đọc lại giá trị mới.",
      "Xác nhận Redeem để trừ điểm. Rewarded/My redeemed rewards hiển thị ngày nhận; nút Use chỉ khả dụng từ ngày đó.",
      "Nếu reward Voucher bật cấp mã, hệ thống gán một mã coupon riêng cho lần Redeem; nhập giá trị đơn hàng/kênh nếu được yêu cầu. Khi đánh dấu đã sử dụng thành công, reward rời Active và vào History.",
      "Reward tiền mặt không tự chuyển tiền. Làm theo hướng dẫn nhận/chi trả ghi trên reward hoặc hỏi HR."
    ],
    "result": "Redeem ghi nhận khoản trừ điểm và lịch nhận; Use ghi nhận reward đã sử dụng. Nếu reward bật cấp mã voucher, mã riêng gắn với lần đổi của bạn và trạng thái dùng nằm trong lịch sử.",
    "notes": ["Wishlist chỉ lưu để xem lại, không giữ hàng hoặc coupon và không trừ điểm.", "Ngày nhận là mốc sớm nhất có thể Use theo lịch chương trình; nó không tự xác nhận giao hàng hoặc thanh toán cash.", "Reward đã dùng không còn ở Active; mở History để đối chiếu."],
    "scenarios": [
      { title: "Chia giá reward giữa P và R", when: "Ví dụ minh họa: reward không phải cash có giá 150 điểm; ví P có đủ 90 P và ví R có đủ 60 R.", steps: ["Chọn 90 P và 60 R nếu trang cho phép chia hai ví.", "Kiểm tra tổng 90 + 60 = 150 trước khi xác nhận.", "Sau khi Redeem, mở Transactions: có thể thấy hai khoản trừ điểm, 90 P và 60 R; trong My redeemed rewards vẫn có một reward."], expected: "Tổng điểm bị trừ đúng bằng giá 150; một lần đổi có thể tạo nhiều dòng trừ điểm." },
      { title: "Sử dụng reward từ ngày nhận", when: "Ví dụ minh họa: ngày Redeem là 03/12/2026; lịch chương trình hiển thị ngày nhận kế tiếp là 15/12/2026.", steps: ["Mở My redeemed rewards → Active và đọc Receipt date.", "Trước 15/12, nút Mark as used chưa khả dụng; không cần đổi reward lần nữa.", "Từ 15/12 theo múi giờ chương trình, mở reward và nhấn Mark as used sau khi đã sử dụng.", "Xác nhận reward chuyển sang History với trạng thái Used."], expected: "Ngày nhận điều khiển thời điểm sử dụng; trạng thái đã sử dụng được lưu riêng với lần Redeem." },
      { title: "Cash reward chỉ dùng P", when: "Ví dụ giả định để minh họa: 1 P được quy đổi thành 1.000 VND, reward cash giá 50 P và mức tối thiểu là 20 P.", steps: ["Kiểm tra trang báo giá 50.000 VND và ngưỡng 20 P.", "Chọn P để thanh toán; R hoặc split P/R không được nhận cho cash.", "Xác nhận chỉ khi báo giá/version còn đúng; nếu giá trị credit thay đổi, tải lại và kiểm tra báo giá mới.", "Đọc hướng dẫn trên reward hoặc hỏi HR về quy trình nhận tiền."], expected: "50 P được ghi nhận theo giá trị cấu hình; ứng dụng không tự chuyển 50.000 VND vào tài khoản của bạn." },
      { title: "Nhận và dùng mã voucher", when: "Ví dụ voucher có mã coupon trong kho, ngày nhận 15/12/2026 và yêu cầu đơn hàng tối thiểu 200.000 VND qua kênh IN_APP (trong ứng dụng).", steps: ["Sau Redeem, mở My redeemed rewards và sao chép mã riêng được gán cho lần đổi này.", "Từ ngày nhận, nhập giá trị đơn hàng ít nhất 200.000 VND và chọn IN_APP nếu các trường này xuất hiện.", "Nhấn Mark as used một lần; nếu mã hết hạn, bị tắt hoặc điều kiện chưa đạt, đọc thông báo và liên hệ HR."], expected: "Mỗi lần đổi được gán một mã riêng cho thành viên; sau khi dùng, reward vào History và không thể dùng lại." }
    ]
  },
  "home-balance": {
    "title": "Số dư và hạn dùng",
    "section": "Credit Program V2",
    "route": "/",
    "purpose": "Xem số dư P/R có thể sử dụng, các lô P theo ngày hết hạn, allowance Give và dashboard theo khoảng thời gian đang chọn.",
    "steps": [
      "Home hiển thị số dư P và R riêng; chọn khoảng thời gian nếu muốn đổi phạm vi dashboard.",
      "Trong Points, mở chi tiết lô để xem điểm còn lại và ngày hết hạn từng lần Seed; thời gian lô P hiển thị theo giờ Việt Nam (UTC+7).",
      "Khi Give hoặc Redeem từ P ở chế độ tự động, hệ thống dùng lô hết hạn sớm nhất trước; có thể chọn riêng lô cho Give.",
      "Xem allowance còn lại như một giới hạn Give theo kỳ, không cộng vào số dư sở hữu. Điểm đang chờ claim chưa phải điểm có thể sử dụng cho tới khi claim thành công."
    ],
    "result": "Bạn có thể đối chiếu số dư ví với lô sắp hết hạn, allowance và lịch sử; mỗi lần Seed P giữ ngày hết hạn riêng.",
    "notes": ["Ngày hết hạn áp dụng cho lô tương ứng, không phải một ngày chung cho toàn ví P.", "Allowance không phải số điểm cộng thêm; Give còn phải nằm trong số dư sở hữu."],
    "scenarios": [
      { title: "Give/Redeem dùng nhiều lô", when: "Ví dụ minh họa: ngày 10/12/2026 bạn có lô P còn 30, hết hạn 15/12, và lô khác còn 70, hết hạn 31/01/2027; cần dùng 40 P.", steps: ["Mở chi tiết lô để xác nhận số còn lại và ngày hết hạn.", "Ở Give để Automatic hoặc khi Redeem, hệ thống lấy 30 P từ lô gần hạn rồi 10 P từ lô sau.", "Sau giao dịch, đối chiếu lô đầu còn 0 và lô sau còn 60 trong Points/Transactions."], expected: "Tổng số dư giảm 40 P; hệ thống ưu tiên điểm sắp hết hạn và ngày hiển thị theo UTC+7." }
    ]
  },
  "transactions": {
    "title": "Lịch sử giao dịch",
    "section": "Credit Program V2",
    "route": "/transactions",
    "purpose": "Đối chiếu từng lần Give, Redeem, điều chỉnh và hết hạn; một lần đổi có thể có nhiều dòng trừ điểm nếu thanh toán từ nhiều ví.",
    "steps": [
      "Mở Thêm → Giao dịch; lọc thời gian, loại điểm và tăng/giảm để thu hẹp danh sách.",
      "Mở từng dòng để xem người gửi/nhận, loại điểm, reward/lý do, thời gian và số dư sau khoản trừ/cộng.",
      "Nếu Redeem đã chia P/R, tìm các dòng cùng lần đổi/reward; một reward có thể tương ứng với hai khoản trừ điểm.",
      "Dùng tab Active/History trong Rewards để xem reward đã sử dụng chưa; bộ lọc Transactions chỉ đổi danh sách hiển thị."
    ],
    "result": "Lịch sử giao dịch cho biết điểm nào đã trừ/cộng và số dư sau đó; trạng thái Used/Cancelled của reward được xem ở Rewards → History.",
    "notes": ["Hai dòng trừ P/R không có nghĩa là hai reward nếu cùng thuộc một lần Redeem.", "Exchange chỉ là loại lịch sử cũ trong chương trình V2."],
    "scenarios": [
      { title: "Đọc một lần đổi chia hai ví trong lịch sử", when: "Ví dụ minh họa: một reward giá 150 điểm được đổi bằng 90 P + 60 R.", steps: ["Lọc Transactions theo thời gian và mở dòng Redeem 90 P.", "Tìm dòng 60 R cùng reward và đọc số dư sau khoản trừ ở từng ví.", "Mở Rewards → My redeemed rewards để xác nhận đây là một reward; kiểm tra Active/History để biết đã sử dụng chưa."], expected: "Bạn đối chiếu tổng 150 điểm và phân biệt khoản trừ điểm với trạng thái nhận/sử dụng reward." }
    ]
  }
};
for (const topic of customerGuide) {
  const entry = v2CustomerTopics[topic.id as keyof typeof v2CustomerTopics];
  if (entry) { const { section, route: _route, ...locale } = entry; Object.assign(topic, locale, { area: section }); }
  if (topic.id === "notifications") topic.purpose = "Theo dõi điểm nhận, nhắc hết hạn, Event và các thông báo tài khoản.";
}
