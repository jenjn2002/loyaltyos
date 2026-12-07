/**
 * Focused, bilingual customer procedures. These entries deliberately keep one
 * member journey per article so each article can receive its own real UI capture.
 * The admin documentation editor currently owns publication and uploaded images.
 */

interface GuideScenario {
  title: string;
  when: string;
  steps: string[];
  expected: string;
  help?: string;
}

interface GuideLocaleContent {
  title: string;
  section: string;
  route: string;
  purpose: string;
  prerequisites?: string;
  steps: string[];
  result: string;
  notes: string[];
  scenarios: GuideScenario[];
  imageAlt?: string;
}

interface GuideArticleContent {
  vi: GuideLocaleContent;
  en: GuideLocaleContent;
}

export interface GuideArticle {
  id: string;
  audience: "CUSTOMER" | "ADMIN";
  slug: string;
  status: "DRAFT" | "PUBLISHED";
  sortOrder: number;
  imageKey: string | null;
  imageData: string | null;
  content: GuideArticleContent;
}

function article(
  slug: string,
  sortOrder: number,
  imageKey: string,
  vi: GuideLocaleContent,
  en: GuideLocaleContent,
): GuideArticle {
  return {
    id: `customer-${slug}`,
    audience: "CUSTOMER",
    slug,
    status: "PUBLISHED",
    sortOrder,
    imageKey,
    imageData: null,
    content: { vi, en },
  };
}

export const customerGuideExpanded: GuideArticle[] = [
  // screenshot target: Profile while signed out, password form, optional Microsoft button, then signed-in profile/logout.
  article("how-member-login", 1100, "profile", {
    title: "Đăng nhập và đăng xuất tài khoản thành viên", section: "Bắt đầu", route: "/profile",
    purpose: "Đăng nhập để mở các chức năng dành cho thành viên; Profile là nơi có form đăng nhập khi bạn chưa có phiên hợp lệ.",
    prerequisites: "Bạn cần tài khoản thành viên còn hoạt động và thông tin đăng nhập do tổ chức cấp. Nút Microsoft 365 chỉ xuất hiện nếu chương trình đã bật phương thức này.",
    steps: [
      "Chọn Thêm → Hồ sơ. Khi chưa đăng nhập, trang sẽ hiện form thay vì thông tin cá nhân.",
      "Nhập email đăng nhập của tài khoản thành viên vào ô Username, điền Password rồi chọn Đăng nhập.",
      "Nếu tổ chức bật Microsoft 365, chọn Tiếp tục với Microsoft 365 và hoàn tất xác thực bằng tài khoản công việc.",
      "Sau khi đăng nhập, thanh dưới có Trang chủ, Điểm, Phần thưởng và Thêm. Trong Thêm có Thông báo, Giao dịch, Huy hiệu, Hồ sơ và Hướng dẫn sử dụng.",
      "Khi dùng xong trên thiết bị dùng chung, mở Thêm → Hồ sơ và chọn Đăng xuất.",
    ],
    result: "Thông tin thành viên hiện trong Profile và phiên đăng nhập cho phép mở các trang có yêu cầu xác thực.",
    notes: ["Ô Username của cổng thành viên yêu cầu email đã đăng ký cho tài khoản; nếu không nhớ email nào được liên kết, hỏi quản trị viên.", "Đăng xuất sẽ xóa phiên trên trình duyệt hiện tại; hãy đóng cửa sổ Microsoft nếu cần kết thúc phiên SSO riêng."],
    scenarios: [
      { title: "Không thấy nút Microsoft 365", when: "Bạn muốn dùng tài khoản công ty nhưng chỉ thấy form Username/Password.", steps: ["Kiểm tra bạn đang ở Profile và chưa đăng nhập.", "Nếu nút vẫn không xuất hiện, dùng mật khẩu hoặc liên hệ quản trị viên để xác nhận Microsoft 365 đã được cấu hình cho chương trình."], expected: "Nút SSO chỉ xuất hiện khi chương trình công bố phương thức Microsoft cho thành viên.", help: "Không gửi mật khẩu công ty qua chat; nhờ quản trị viên kiểm tra cấu hình đăng nhập." },
      { title: "Dùng email thành viên trong ô Username", when: "Ví dụ minh họa: email đăng nhập đã đăng ký là member@example.test nhưng form ghi nhãn Username.", steps: ["Nhập member@example.test vào ô Username và nhập mật khẩu của tài khoản đó.", "Chọn Đăng nhập rồi chờ phản hồi.", "Sau khi vào được cổng, mở Thêm → Hồ sơ để xác nhận đúng tài khoản."], expected: "Form dùng email đã đăng ký làm Username; không cần tạo một username riêng.", help: "Nếu email không được nhận, nhờ quản trị viên xác minh email gắn với member account; không gửi mật khẩu." },
      { title: "Đăng nhập thất bại hoặc bị đưa về form", when: "Trang báo thông tin không hợp lệ hoặc phiên không được tạo.", steps: ["Kiểm tra email đã đăng ký và nhập lại chính xác vào ô Username.", "Kiểm tra trạng thái tài khoản với quản trị viên rồi thử lại một lần.", "Nếu đăng nhập Microsoft báo tài khoản không khả dụng, gửi thông báo lỗi cho quản trị viên thay vì tạo thêm tài khoản trùng."], expected: "Sau đăng nhập thành công, hồ sơ hiện trong Thêm → Hồ sơ và các chức năng xác thực khả dụng.", help: "Nếu email đúng nhưng vẫn bị trả về form, ghi lại thời điểm và phương thức đăng nhập để admin kiểm tra phiên/API." },
    ],
    imageAlt: "Form đăng nhập thành viên và hồ sơ sau khi đăng nhập",
  }, {
    title: "Member sign-in and sign-out", section: "Getting started", route: "/profile",
    purpose: "Sign in to use member features. Profile contains the sign-in form whenever there is no valid member session.",
    prerequisites: "You need an active member account and the sign-in details issued by your organization. The Microsoft 365 button appears only when the program enables that method.",
    steps: [
      "Select More → Profile. When signed out, the page shows a sign-in form instead of personal details.",
      "Enter the member account's sign-in email in the Username field, enter its Password, then select Sign in.",
      "If Microsoft 365 is enabled, select Continue with Microsoft 365 and complete authentication with your work account.",
      "After sign-in, the bottom navigation shows Home, Points, Rewards, and More. More contains Notifications, Transactions, Badges, Profile, and User guide.",
      "When finished on a shared device, open More → Profile and select Sign Out.",
    ],
    result: "Your member details appear in Profile and the session lets you open pages that require authentication.",
    notes: ["The member portal's Username field requires the email registered to the account; ask an administrator if you do not know which email is linked.", "Logging out clears the session in this browser. Close the Microsoft window too if you need to end its separate SSO session."],
    scenarios: [
      { title: "Microsoft 365 is not shown", when: "You want to use your work account but only see Username and Password.", steps: ["Confirm that you are on Profile and signed out.", "If the button is still missing, use password sign-in or ask your administrator whether Microsoft 365 is configured for members."], expected: "The SSO button appears only when the program exposes Microsoft sign-in to members.", help: "Do not share your work password in chat; ask the administrator to check sign-in configuration." },
      { title: "Use the member email in the Username field", when: "Illustrative example: the registered sign-in email is member@example.test, but the form is labeled Username.", steps: ["Enter member@example.test in Username and enter that account's password.", "Select Sign in and wait for the response.", "After sign-in, open More → Profile to confirm the correct account."], expected: "The form uses the registered email as Username; a separate username does not need to be created.", help: "If the email is rejected, ask an administrator to verify the email linked to the member account; never send your password." },
      { title: "Sign-in fails or returns to the form", when: "The page rejects the credentials or does not create a session.", steps: ["Check the registered email and enter it exactly in Username.", "Ask the administrator to confirm that the member account is active, then retry once.", "If Microsoft reports that the account is unavailable, share the error with your administrator instead of creating a duplicate account."], expected: "After sign-in, Profile is under More and authenticated pages are available from the navigation.", help: "If the email is correct but the form still returns, record the time and sign-in method so an administrator can check the session/API." },
    ],
    imageAlt: "Member sign-in form and signed-in profile",
  }),

  // screenshot target: Home balance cards with expiry countdown and the Points page wallet details.
  article("how-point-balances-expiry", 1120, "home", {
    title: "Đọc số dư từng ví và ngày hết hạn", section: "Điểm và ví", route: "/",
    purpose: "Xem số điểm có thể dùng trong từng loại ví và kiểm tra điểm nào sắp hết hạn.",
    prerequisites: "Đăng nhập thành viên. Ví chỉ xuất hiện nếu loại điểm được bật để thành viên xem.",
    steps: [
      "Mở Home và tìm khu vực Balance. Mỗi thẻ là một loại điểm riêng; không cộng P-credit với R-credit thành một số tổng.",
      "Đọc tên ví, số dư và unit label trên cùng một thẻ. Số dư không đồng nghĩa với allowance để Give nếu chương trình tách hai nguồn này.",
      "Đọc dòng hết hạn dưới từng ví: có thể là Does not expire, Expires in N days, Expires today, ngày cố định hoặc expiry được đặt theo từng lần cấp.",
      "Chọn View details hoặc mở Điểm để xem các ví và allowance (nếu có).",
      "Nếu cần biết số điểm đã phát sinh vào/ra, chọn Thêm → Giao dịch; số dư hiện tại không thay thế lịch sử.",
    ],
    result: "Bạn xác định được số dư riêng của từng loại điểm và mốc hết hạn đang áp dụng cho mỗi ví.",
    notes: ["Pending claim chưa nằm trong số dư có thể sử dụng cho Rewards hoặc Give.", "Số ngày còn lại là đếm tới ngày hết hạn đang lưu; chính sách phụ thuộc cấu hình loại điểm của tổ chức."],
    scenarios: [
      { title: "Một ví đang bằng 0", when: "Một loại điểm không có số dư hoặc không xuất hiện trên Home.", steps: ["Mở Điểm để xem các ví thành viên được phép thấy.", "Chọn Thêm → Giao dịch và kiểm tra mục claim đang chờ trên Home.", "Nếu loại điểm vẫn không xuất hiện, hỏi quản trị viên xem loại điểm có được bật cho thành viên không."], expected: "Bạn phân biệt được ví không được hiển thị, ví có số dư 0 và điểm còn đang chờ claim.", help: "Không suy ra điểm bị mất chỉ từ việc không thấy thẻ; yêu cầu admin kiểm tra cấu hình hiển thị và ledger." },
      { title: "Ngày hết hạn có vẻ không đổi", when: "Bạn muốn biết số ngày còn lại có giảm theo ngày hay thời hạn được cộng lại mỗi lần nhận.", steps: ["Đọc ngày/đếm ngược được hiển thị trên ví.", "Nếu cần giải thích quy tắc áp dụng cho một lần nhận cụ thể, ghi lại loại điểm và ngày giao dịch trong Transactions.", "Nhờ admin xác nhận expiry mode của point type; không tự tính lại hạn từ lần nhận gần nhất nếu setting dùng mốc cố định."], expected: "Bạn dùng ngày hết hạn được ứng dụng hiển thị làm mốc và biết khi nào cần admin xác nhận chính sách.", help: "Gửi ảnh ví cùng ngày nhận điểm gần nhất cho admin, không gửi mật khẩu." },
    ],
    imageAlt: "Số dư các loại điểm và nhãn ngày hết hạn trên Home",
  }, {
    title: "Read balances and expiry dates", section: "Points and wallets", route: "/",
    purpose: "Review the spendable balance in each point wallet and check which points are approaching expiry.",
    prerequisites: "Sign in as a member. A wallet appears only when its point type is visible to members.",
    steps: [
      "Open Home and find Balance. Each card is a separate point type; do not add P-credit and R-credit into one total.",
      "Read the wallet name, balance, and unit label on the same card. A balance is not the same as a Give allowance when the program separates those sources.",
      "Read the expiry line under each wallet. It may say Does not expire, Expires in N days, Expires today, show a fixed date, or indicate expiry is set per grant.",
      "Select View details or open Points to inspect wallets and any allowance.",
      "For points added or spent over time, select More → Transactions; the current balance is not a history.",
    ],
    result: "You can identify each point type's separate balance and the expiry currently applied to that wallet.",
    notes: ["Pending claims are not yet part of the balance available for Rewards or Give.", "The remaining-days label counts down to the stored expiry date; the organization's point-type settings determine the expiry policy."],
    scenarios: [
      { title: "A wallet shows zero", when: "A point type has no balance or does not appear on Home.", steps: ["Open Points to see member-visible wallets.", "Select More → Transactions and check any pending claim on Home.", "If the point type is still missing, ask the administrator whether it is enabled for members."], expected: "You can distinguish a hidden wallet, a zero balance, and points still waiting to be claimed.", help: "Do not assume points were lost just because a card is missing; ask an administrator to check visibility settings and the ledger." },
      { title: "The expiry date looks unexpected", when: "You need to know whether days remaining count down or each grant receives a new expiry.", steps: ["Use the date/countdown shown on the wallet.", "For a specific grant, note its point type and transaction date in Transactions.", "Ask an administrator to confirm the point type's expiry mode; do not recalculate from the latest grant if the setting uses a fixed date."], expected: "You use the displayed expiry as the source of truth and know when administrator confirmation is needed.", help: "Share a screenshot of the wallet and the relevant transaction date with the administrator; never share your password." },
    ],
    imageAlt: "Separate point balances and expiry labels on Home",
  }),

  // screenshot target: Home tier card with two point requirements and visible ALL/ANY qualification label.
  article("how-tier-progress", 1140, "home", {
    title: "Đọc điều kiện và tiến độ lên hạng", section: "Điểm và ví", route: "/",
    purpose: "Hiểu hạng hiện tại, hạng kế tiếp và phần điểm còn thiếu theo từng loại điểm.",
    prerequisites: "Chương trình cần cấu hình tier hiện tại và tier kế tiếp; nếu không có tier kế tiếp, thẻ sẽ không hiện thanh tiến độ.",
    steps: [
      "Trên Home, tìm thẻ Your Tier và đọc tên hạng hiện tại.",
      "Nếu có hạng tiếp theo, đọc thanh Progress và từng ô point type: earned / required cho biết tiến độ theo loại điểm; remaining cho biết phần còn thiếu.",
      "Khi có nhiều điều kiện, đọc nhãn Meet all requirements hoặc Meet any requirement. Đây là khác biệt giữa AND và OR; đừng tự cộng các loại điểm khác đơn vị.",
      "Để xem giao dịch làm thay đổi tiến độ, chọn Thêm → Giao dịch và lọc các điểm đã earn/reverse/expire.",
      "Nếu thẻ ghi bạn đang ở hạng cao nhất, sẽ không còn tiến độ lên tier tiếp theo để hiển thị.",
    ],
    result: "Bạn biết điều kiện nào còn thiếu và các điều kiện phải đồng thời đạt hay chỉ cần đạt một điều kiện.",
    notes: ["Thanh tiến độ chung không thay thế từng điều kiện theo point type.", "Điểm chờ claim chưa chắc đã được tính vào earned progress; hãy claim rồi kiểm tra lại."],
    scenarios: [
      { title: "Đọc tiến độ khi cần đạt tất cả điều kiện", when: "Ví dụ minh họa: tier kế tiếp yêu cầu 100 P và 60 R; card hiện 80/100 P, còn 20 P, và 60/60 R, còn 0 R. Nhãn là Meet all requirements.", steps: ["Đọc nhãn Meet all requirements để biết cần đạt đủ từng dòng.", "Xem remaining riêng: chỉ còn thiếu 20 P; không cộng 20 P với 0 R thành một loại điểm.", "Khi nhận thêm 20 P hợp lệ, tải lại Home và kiểm tra tier card."], expected: "Bạn biết còn thiếu 20 P và đã đủ điều kiện R; hạng chỉ có thể đổi khi mọi yêu cầu đạt." },
      { title: "Tiến độ chưa đổi sau khi nhận điểm", when: "Vừa claim hoặc vừa có giao dịch nhưng tier card còn số cũ.", steps: ["Mở Home lại hoặc tải lại dữ liệu sau khi thao tác hoàn tất.", "Kiểm tra giao dịch đã ghi thành công trong Transactions.", "Nếu balance đã cập nhật nhưng requirement vẫn không đổi, gửi tên tier và point type cho admin kiểm tra điều kiện tier."], expected: "Bạn tách được giao dịch chưa ghi nhận khỏi điều kiện tier chưa đạt.", help: "Không quy đổi hoặc cộng các point type bằng tay để dự đoán hạng; tier dùng đúng cấu hình của chương trình." },
      { title: "Không thấy tier card", when: "Home không hiển thị Your Tier.", steps: ["Xác nhận đã đăng nhập và dữ liệu Home đã tải xong.", "Nếu vẫn vắng, hỏi quản trị viên xem tier đang được cấu hình và có áp dụng cho thành viên của bạn không."], expected: "Tier card xuất hiện khi có tier phù hợp để hiển thị.", help: "Chụp Home sau khi tải xong và gửi cho admin nếu cấu hình đã có tier." },
    ],
    imageAlt: "Tier card với tiến độ và từng điều kiện điểm",
  }, {
    title: "Understand tier requirements and progress", section: "Points and wallets", route: "/",
    purpose: "Understand your current tier, the next tier, and the remaining amount for each point requirement.",
    prerequisites: "The program must configure a current and next tier. Without a next tier, the progress bar is not shown.",
    steps: [
      "On Home, find Your Tier and read your current tier name.",
      "If a next tier exists, read Progress and each point-type card: earned / required shows progress for that type; remaining shows what is still needed.",
      "When there are multiple requirements, read Meet all requirements or Meet any requirement. This is the difference between AND and OR; do not add unlike point types together.",
      "To review transactions that changed progress, select More → Transactions and inspect earned, reversed, or expired points.",
      "If the card says you are at the highest tier, there is no next-tier progress to display.",
    ],
    result: "You know which requirement remains and whether all requirements or only one must be met.",
    notes: ["The overall progress bar does not replace the per-point-type requirements.", "Points waiting to be claimed may not count as earned progress; claim them and check again."],
    scenarios: [
      { title: "Read progress when all requirements must be met", when: "Illustrative example: the next tier requires 100 P and 60 R; the card shows 80/100 P with 20 P remaining, and 60/60 R with 0 R remaining. The label is Meet all requirements.", steps: ["Read Meet all requirements to see that every row must be met.", "Review remaining values separately: only 20 P are missing; do not add P and R as if they were one point type.", "After receiving 20 eligible P, refresh Home and check the tier card."], expected: "You know that 20 P remain and the R requirement is met; the tier can change only after all requirements are met." },
      { title: "Progress did not change after points arrived", when: "You just claimed a reward or received a transaction but the tier card looks unchanged.", steps: ["Reopen Home or refresh its data after the action finishes.", "Confirm that the transaction was recorded in Transactions.", "If the balance changed but the requirement did not, send the tier and point-type names to the administrator to check its rule."], expected: "You can distinguish a transaction that did not post from a tier requirement that is still unmet.", help: "Do not manually convert point types to predict a tier; the tier uses the program's configured rules." },
      { title: "The tier card is missing", when: "Home does not show Your Tier.", steps: ["Confirm you are signed in and Home finished loading.", "If it remains absent, ask the administrator whether tiers are configured and apply to your member account."], expected: "A tier card appears when there is an applicable tier to display.", help: "If tiers are configured, send the administrator a screenshot of Home after it has loaded." },
    ],
    imageAlt: "Tier progress with separate point requirements",
  }),

  // screenshot target: Home Points waiting for you card with campaign/amount and the Claim points button, plus post-claim refreshed state.
  article("how-campaign-claim", 1160, "claim", {
    title: "Claim điểm đang chờ từ campaign", section: "Điểm và ví", route: "/",
    purpose: "Nhận phần điểm mà campaign được cấu hình ở chế độ member claim; campaign tự cấp điểm không cần thao tác claim.",
    prerequisites: "Đăng nhập và có ít nhất một claim đang chờ, còn hiệu lực trong mục Points waiting for you trên Home.",
    steps: [
      "Mở Home và tìm Points waiting for you. Thông báo có thể báo campaign mới; thao tác claim được thực hiện trên thẻ này.",
      "Kiểm tra tên campaign, số điểm, loại điểm và thông tin chương trình hiển thị trước khi nhận.",
      "Chọn Claim points một lần và chờ thao tác hoàn tất; không gửi lặp khi nút đang xử lý.",
      "Sau khi danh sách được làm mới, xác nhận claim đã biến mất khỏi danh sách chờ; mở Balance/Điểm và Thêm → Giao dịch để xác nhận ví và giao dịch.",
      "Nếu có nhiều claim, dùng Previous/Next trong chính thẻ để xem các trang còn lại.",
    ],
    result: "Claim hợp lệ được ghi nhận và điểm đi vào loại ví hiển thị trên claim; số pending giảm sau khi dữ liệu làm mới.",
    notes: ["Thông báo chỉ giúp nhận biết cập nhật; không mặc định rằng bấm vào thông báo sẽ claim điểm.", "Nếu campaign đã tự động cấp, không có claim chờ tương ứng; kiểm tra Balance và Transactions."],
    scenarios: [
      { title: "Claim điểm trước hạn", when: "Ví dụ minh họa: thẻ Home hiển thị campaign cấp 25 P và hạn nhận 20/12/2026; bạn mở thẻ vào ngày 18/12.", steps: ["Kiểm tra campaign name, loại điểm P, số 25 và hạn 20/12/2026.", "Chọn Claim points một lần và chờ kết quả.", "Sau khi tải lại, xác nhận mục không còn trong claim đang chờ; kiểm tra Balance và Transactions."], expected: "Nếu claim hợp lệ, 25 P được ghi vào ví và có giao dịch tương ứng; thời hạn không được kéo dài do mở thông báo." },
      { title: "Không thấy campaign cần claim", when: "Home không có thẻ hoặc danh sách không có campaign bạn mong đợi.", steps: ["Tải lại Home và kiểm tra trang claim tiếp theo nếu có.", "Mở chuông góc trên phải hoặc Thêm → Thông báo để đọc cập nhật campaign, rồi quay lại Home.", "Nếu thông báo nói đã tự động cấp, kiểm tra Balance/Điểm và Thêm → Giao dịch thay vì chờ claim."], expected: "Bạn biết claim ở Home, hoặc xác nhận campaign đã cấp tự động/không có claim khả dụng.", help: "Nếu admin xác nhận có claim đang chờ nhưng thẻ vẫn trống, gửi tên campaign và thời điểm thông báo cho admin." },
      { title: "Claim báo lỗi hoặc số dư chưa đổi", when: "Nút báo lỗi, đang quay lâu, hoặc claim biến mất nhưng bạn chưa thấy số dư.", steps: ["Không nhấn lặp ngay; tải lại Home để xem claim còn pending không.", "Mở Thêm → Giao dịch và Điểm để kiểm tra giao dịch/số dư sau khi claim.", "Nếu claim vẫn pending, thử lại một lần; nếu đã hết pending mà không có giao dịch, gửi thời gian, campaign name và ảnh lỗi cho admin."], expected: "Không tạo claim trùng và xác định được thao tác còn chờ hay đã được ghi nhận.", help: "Yêu cầu admin kiểm tra claim/ledger; không gửi mật khẩu hoặc mã xác thực." },
    ],
    imageAlt: "Claim points card trên Home trước khi nhận",
  }, {
    title: "Claim campaign points waiting for you", section: "Points and wallets", route: "/",
    purpose: "Claim a reward when its campaign requires a member action. Campaigns configured for automatic issuance do not need a claim.",
    prerequisites: "Sign in and have an eligible, unexpired claim in Points waiting for you on Home.",
    steps: [
      "Open Home and find Points waiting for you. A notification may tell you about a campaign; the claim action is on this card.",
      "Review the campaign name, amount, point type, and the program information shown before claiming.",
      "Select Claim points once and wait for it to finish; do not submit repeatedly while it is processing.",
      "After the list refreshes, confirm the item left the pending list; open Balance/Points and More → Transactions to verify the wallet and transaction.",
      "If several claims are available, use Previous/Next on the card to view other pages.",
    ],
    result: "A valid claim is recorded and points enter the wallet shown for that claim; the pending count decreases after refresh.",
    notes: ["A notification can announce a campaign; opening it does not necessarily claim points.", "An automatically issued campaign has no matching pending claim; check Balance and Transactions instead."],
    scenarios: [
      { title: "Claim points before the deadline", when: "Illustrative example: a Home card shows a campaign with 25 P and a claim deadline of 20 Dec 2026; you open it on 18 Dec.", steps: ["Check the campaign name, P point type, amount 25, and 20 Dec deadline.", "Select Claim points once and wait for the result.", "After refresh, confirm the item is no longer pending; check Balance and Transactions."], expected: "If eligible, 25 P is added to the wallet with a transaction; opening a notification does not extend the deadline." },
      { title: "The campaign is not available to claim", when: "Home has no claim card or does not list the campaign you expected.", steps: ["Refresh Home and check another claim page if pagination is available.", "Read the update from the top-right bell or More → Notifications, then return to Home to find Claim points.", "If the notice says points were issued automatically, check Balance/Points and More → Transactions rather than waiting for a claim."], expected: "You know that claims happen on Home, or confirm issuance was automatic/no claim is available.", help: "If an administrator confirms a pending claim exists but the card is empty, share the campaign name and notification time." },
      { title: "Claim failed or the balance did not change", when: "The button reports an error, spins for a long time, or the claim disappears without a visible balance change.", steps: ["Do not click repeatedly; refresh Home to see whether the claim is still pending.", "Check More → Transactions and Points for the transaction/balance after claiming.", "If still pending, retry once. If it is no longer pending but there is no transaction, send the time, campaign name, and error screenshot to an administrator."], expected: "You avoid duplicate requests and determine whether the claim is waiting or recorded.", help: "Ask an administrator to check the claim/ledger; do not share your password or verification code." },
    ],
    imageAlt: "Points waiting for you card before claiming",
  }),

  // screenshot target: Check-in card/button in the not-yet-checked-in state, then successful calendar mark and point/claim notice.
  article("how-daily-check-in", 1180, "checkin", {
    title: "Điểm danh và đọc lịch hoạt động", section: "Điểm và ví", route: "/",
    purpose: "Ghi nhận check-in trong ngày cho event khả dụng và xem những ngày đã tham gia trên lịch dạng ô.",
    prerequisites: "Đăng nhập và có ít nhất một check-in event đang hoạt động, áp dụng cho tài khoản của bạn.",
    steps: [
      "Trên Home, tìm thẻ event có nút Check in today. Nếu chương trình không cung cấp event khả dụng, thẻ sẽ không hiện.",
      "Đọc tên event và campaign/loại điểm/số điểm đang gắn với event; dữ liệu giải thưởng phụ thuộc campaign.",
      "Chọn Check in today một lần và chờ phản hồi trên thẻ.",
      "Ô ngày thành công chuyển màu xanh trên lịch; kiểm tra bộ đếm số ngày hoạt động và thông báo kết quả ngay dưới thẻ.",
      "Nếu kết quả nói điểm đang chờ claim, quay lại Points waiting for you trên Home và làm theo bài Claim campaign points.",
    ],
    result: "Event ghi nhận tối đa một check-in cho ngày event hiện tại; điểm có thể được cộng tự động hoặc chuyển thành claim tùy campaign.",
    notes: ["Múi giờ/ngày áp dụng theo event do chương trình cấu hình.", "Lịch hiển thị hoạt động trong khoảng lịch sử được giao diện cung cấp; check-in không tạo lại dữ liệu cho ngày đã qua."],
    scenarios: [
      { title: "Ghi nhận một ngày theo múi giờ event", when: "Ví dụ minh họa: event ghi ngày hiện tại là 10/12/2026 theo múi giờ đã cấu hình và campaign hiển thị thưởng 5 P.", steps: ["Đọc ngày event và mức thưởng 5 P trên thẻ; không lấy ngày trên thiết bị làm chuẩn nếu khác.", "Trong ngày event đang hiển thị, nhấn Check in today một lần.", "Kiểm tra ô 10/12 trên lịch đã chuyển màu; xem kết quả để biết 5 P đã cộng hay đang chờ claim."], expected: "Check-in được gắn với ngày 10/12 theo múi giờ event và chỉ ghi nhận một lần cho ngày đó.", help: "Nếu ngày trên thiết bị và ngày event khác nhau, lịch/API dùng ngày cấu hình cho event; hỏi admin nếu ngày hiển thị không như dự kiến." },
      { title: "Nút báo đã điểm danh hôm nay", when: "Nút bị khóa hoặc hiện Checked in today.", steps: ["Không cần gửi check-in lần nữa trong ngày đó.", "Kiểm tra ô ngày tương ứng đã được tô màu và xem điểm đã cộng hay đang chờ claim."], expected: "Bạn xác nhận check-in trong ngày đã được ghi nhận.", help: "Nếu ngày trên lịch không khớp với ngày bạn vừa thao tác, chụp thẻ và hỏi admin về múi giờ event." },
      { title: "Không thấy thẻ check-in", when: "Bạn không thấy event hoặc lịch trên Home.", steps: ["Tải lại Home và xác nhận tài khoản đã đăng nhập.", "Nếu vẫn không có, hỏi admin xem event/campaign còn Active, có áp dụng cho bạn và chưa bị tắt không."], expected: "Thẻ chỉ hiển thị cho event đang khả dụng với member.", help: "Không tạo check-in bằng cách gửi request thủ công; gửi tên event cho quản trị viên kiểm tra." },
    ],
    imageAlt: "Nút điểm danh cùng lịch hoạt động sau check-in",
  }, {
    title: "Daily check-in and activity calendar", section: "Points and wallets", route: "/",
    purpose: "Record a check-in for an available event today and review completed days in the contribution-style calendar.",
    prerequisites: "Sign in and have at least one active check-in event available to your account.",
    steps: [
      "On Home, find the event card with a Check in today button. The card is hidden if no event is available to you.",
      "Read the event name and the campaign/point type/amount associated with it; the reward depends on its campaign.",
      "Select Check in today once and wait for the card to respond.",
      "A successful date turns green on the calendar. Check the activity-day count and the result notice below the card.",
      "If the result says points are waiting to be claimed, return to Points waiting for you on Home and follow the Claim campaign points guide.",
    ],
    result: "An event records at most one check-in for its current event date; points may be issued automatically or become a claim, depending on the campaign.",
    notes: ["The event's configured timezone determines the applicable date.", "The calendar shows the history period provided by the interface; check-in cannot create a record for a past day."],
    scenarios: [
      { title: "Record a day in the event timezone", when: "Illustrative example: the event shows 10 Dec 2026 as today in its configured timezone and the campaign lists a 5 P reward.", steps: ["Read the event date and 5 P reward on the card; do not use the device date if it differs.", "While the displayed event date is current, select Check in today once.", "Check that 10 Dec turns green in the calendar; read the result to see whether 5 P was credited or is waiting to be claimed."], expected: "The check-in is attached to 10 Dec in the event timezone and is recorded once for that date.", help: "If the device date and event date differ, the calendar/API use the configured event date; ask an administrator if the displayed date seems wrong." },
      { title: "The button says you already checked in", when: "The button is disabled or reads Checked in today.", steps: ["Do not submit another check-in for that date.", "Confirm the matching calendar cell is green and check whether points were credited or are waiting to be claimed."], expected: "You confirm that today's check-in was recorded.", help: "If the calendar date differs from when you acted, capture the card and ask an administrator about the event timezone." },
      { title: "The check-in card is missing", when: "You cannot see the event or calendar on Home.", steps: ["Refresh Home and confirm you are signed in.", "If it remains missing, ask the administrator whether the event/campaign is active, applies to you, and has not been disabled."], expected: "The card appears only for an event currently available to the member.", help: "Do not create a check-in by sending a manual request; ask an administrator to check the event name." },
    ],
    imageAlt: "Check-in button and activity calendar after checking in",
  }),

  // screenshot target: Points > Give Recognition with source/destination, recipient search, amount/category/message, and confirmation/result.
  article("how-give-recognition", 1200, "wallet", {
    title: "Gửi Give Recognition cho đồng nghiệp", section: "Credits", route: "/credits",
    purpose: "Ghi nhận đồng nghiệp bằng loại điểm và ngân sách mà quản trị viên cho phép.",
    prerequisites: "Đăng nhập; cần có ví được bật Give và ít nhất một loại điểm đích hợp lệ. Message có thể bắt buộc theo cài đặt.",
    steps: [
      "Mở Điểm → Give Recognition. Nếu phần này không xuất hiện, tài khoản/loại điểm hiện không được bật quyền Give.",
      "Chọn Source point type. Nguồn điểm (số dư sở hữu hoặc allowance riêng) được quản trị viên cố định theo point type.",
      "Ở Recipient receives, chọn điểm đích/tỷ lệ được liệt kê; các đích không được admin cho phép sẽ không xuất hiện.",
      "Dùng Search colleagues để tìm người nhận, sau đó chọn người trong danh sách. Nếu được bật, dùng Add recipient để thêm người nhận; mỗi hàng nhập số điểm nguồn và thông điệp riêng tùy chọn.",
      "Nhập Amount theo đơn vị của ví nguồn; đọc Available source và Recipient total để hiểu tỷ lệ chuyển. Nhập Shared message nếu được yêu cầu và chọn Category nếu phù hợp.",
      "Kiểm tra lại người nhận, số điểm và nội dung. Chọn Confirm & send rồi xác nhận hộp thoại của trình duyệt.",
      "Sau phản hồi thành công, mở Điểm → Hoạt động và Thêm → Giao dịch để xác nhận; allowance hoặc số dư thay đổi theo cấu hình point type.",
    ],
    result: "Yêu cầu Give được ghi nhận theo tỷ lệ, allowance, hạn mức cặp người nhận và số người tối đa do admin cấu hình.",
    notes: ["Give allowance khác với số dư sở hữu; dùng allowance không có nghĩa điểm đó đã nằm trong wallet balance của bạn.", "Thông điệp/category có thể được thành viên khác nhìn thấy; không nhập thông tin cá nhân nhạy cảm."],
    scenarios: [
      { title: "Không tìm thấy đồng nghiệp", when: "Danh sách Recipient không có người cần gửi.", steps: ["Nhập tên, email hoặc phòng ban vào Search colleagues.", "Kiểm tra trang kết quả tiếp theo nếu danh sách có phân trang.", "Nếu vẫn không thấy, hỏi admin xem tài khoản người đó còn active và có thuộc cùng chương trình không."], expected: "Chỉ thành viên hiện trong danh sách mới có thể được chọn.", help: "Không chọn người có tên gần giống; xác minh email/phòng ban trước khi gửi." },
      { title: "Nút gửi đang bị khóa hoặc báo lỗi", when: "Thiếu người nhận, số tiền không hợp lệ, thiếu message bắt buộc hoặc không đủ allowance/số dư.", steps: ["Chọn đầy đủ người nhận và kiểm tra Amount lớn hơn 0, không vượt Available source.", "Kiểm tra nguồn/đích point type, bước số tiền và message bắt buộc.", "Nếu thao tác báo lỗi sau xác nhận, mở lại Điểm và Thêm → Giao dịch trước khi thử gửi lần nữa."], expected: "Form chỉ cho gửi dữ liệu hợp lệ; lỗi được xử lý mà không tạo lần Give lặp.", help: "Nếu vẫn bị chặn, gửi mã/lời báo lỗi cho admin kèm tên point type, không gửi nội dung nhạy cảm." },
    ],
    imageAlt: "Form Give Recognition với ví nguồn, người nhận và xác nhận",
  }, {
    title: "Send Give Recognition to a colleague", section: "Credits", route: "/credits",
    purpose: "Recognize a colleague with the point type and funding source allowed by your administrator.",
    prerequisites: "Sign in. You need a wallet with Give enabled and at least one permitted destination type. A message may be required by the point-type setting.",
    steps: [
      "Open Points and expand Give Recognition. If the section is absent, Give is not enabled for your account or point type.",
      "Choose Source point type. The administrator fixes whether that point type uses owned balance or a separate allowance.",
      "Under Recipient receives, select an allowed destination type/rate. Destinations not permitted by the administrator are not listed.",
      "Use Search colleagues and select the intended member. If enabled, use Add recipient for additional people; enter source points and an optional per-recipient message for each row.",
      "Enter Amount in the source wallet's units; read Available source and Recipient total to understand the conversion. Add a Shared message if required and choose a Category if appropriate.",
      "Review the recipient, points, and message. Select Confirm & send and confirm the browser prompt.",
      "After success, review Points → Activity and More → Transactions; the configured balance or allowance changes.",
    ],
    result: "The Give is recorded under the configured conversion rate, allowance, pair limit, and maximum-recipient rules.",
    notes: ["A Give allowance is separate from your owned wallet balance; spending it does not mean those points were already in your wallet.", "Messages/categories may be visible to other members; do not enter sensitive personal information."],
    scenarios: [
      { title: "A colleague is not listed", when: "The Recipient list does not contain the person you want to recognize.", steps: ["Search by name, email, or department.", "Check another result page if the directory is paginated.", "If still missing, ask the administrator whether the member is active and belongs to the same program."], expected: "Only listed members can be selected as recipients.", help: "Do not choose a similar name without confirming their email/department." },
      { title: "Send is disabled or fails", when: "A recipient is missing, amount is invalid, required message is blank, or balance/allowance is insufficient.", steps: ["Select each recipient and ensure Amount is positive and within Available source.", "Check source/destination point types, amount increments, and required message.", "If an error occurs after confirmation, reopen Points and More → Transactions before trying again."], expected: "The form accepts valid data and avoids repeating a Give that may already have posted.", help: "If it remains blocked, send the error text and point type to your administrator; omit sensitive message contents." },
    ],
    imageAlt: "Give Recognition form with source wallet, recipient, and confirmation",
  }),

  // screenshot target: Exchange points form with rate preview/period limit and the submit response documenting Pending; do not imply cash payout.
  article("how-submit-exchange", 1220, "wallet", {
    title: "Tạo yêu cầu Exchange points", section: "Credits", route: "/credits",
    purpose: "Gửi yêu cầu đổi điểm theo tỷ lệ và hình thức payout nội bộ đã được chương trình cấu hình.",
    prerequisites: "Đăng nhập; Exchange points chỉ xuất hiện nếu có tỷ lệ active. Cần đủ số dư và số điểm nằm trong giới hạn đang áp dụng.",
    steps: [
      "Mở Điểm → Đổi điểm và yêu cầu (Exchange points).",
      "Chọn Point type, sau đó chọn Payout type có sẵn (Cash hoặc Non-cash cùng phương thức được ghi cạnh lựa chọn).",
      "Nhập Amount; đọc Preview để kiểm tra giá trị quy đổi và giới hạn theo chu kỳ nếu giao diện hiển thị.",
      "Trước khi gửi, lưu ý hệ thống ghi nhận voucher nội bộ ở trạng thái Pending và trừ điểm khi tạo request; đây không phải lệnh trả tiền tự động.",
      "Chọn Submit exchange request một lần. Đọc document number; theo dõi trong Điểm → Đổi điểm và yêu cầu → My exchange requests.",
    ],
    result: "Một exchange request/voucher được tạo để người có thẩm quyền review; kết quả duyệt/hoàn tất hiển thị trong lịch sử request.",
    notes: ["Cash/Non-cash là thông tin của luồng voucher, không đảm bảo có thanh toán tự động từ ứng dụng.", "Đừng gửi lại khi request đang xử lý; dùng document number để nhận diện yêu cầu."],
    scenarios: [
      { title: "Không có Exchange points hoặc không có loại điểm", when: "Phần Exchange bị ẩn hoặc menu chọn trống.", steps: ["Xác nhận đã đăng nhập và mở đúng mục Điểm.", "Nếu vẫn không có, hỏi admin xem tỷ lệ Exchange đang active cho point type và tài khoản của bạn không."], expected: "Chỉ loại điểm có tỷ lệ active mới xuất hiện trong request form.", help: "Không tự quy đổi theo tỷ lệ cũ; tỷ lệ/giới hạn do admin cấu hình." },
      { title: "Không gửi được số điểm", when: "Nút gửi bị khóa hoặc ứng dụng báo vượt hạn mức/không đủ số dư.", steps: ["Kiểm tra ví của point type được chọn và số dư khả dụng.", "So sánh Amount với mức tối thiểu/tối đa, period limit và giá trị Preview.", "Nếu bạn vừa gửi request, kiểm tra My exchange requests trước khi tạo yêu cầu mới."], expected: "Request hợp lệ nằm trong số dư và điều kiện tỷ lệ hiện tại.", help: "Nếu số dư bị trừ nhưng request chưa xuất hiện, lưu document number/thời gian hoặc thông báo lỗi và liên hệ admin." },
    ],
    imageAlt: "Exchange form with payout type, point estimate, and period limit",
  }, {
    title: "Submit an exchange-points request", section: "Credits", route: "/credits",
    purpose: "Submit a request using the exchange rate and internal payout method configured for the program.",
    prerequisites: "Sign in. Exchange points appears only when an active rate exists. Your balance and amount must meet the current limits.",
    steps: [
      "Open Points and expand Exchange & requests.",
      "Choose a Point type, then an available Payout type (Cash or Non-cash with its listed mechanism).",
      "Enter Amount and read Preview for the converted value and any displayed cycle limit.",
      "Before submitting, note that the app creates an internal voucher in Pending status and deducts points when the request is created; it does not make an automatic payment.",
      "Select Submit exchange request once. Note the document number and track it under Points → Exchange & requests → My exchange requests.",
    ],
    result: "An exchange request/voucher is created for authorized review; its approval/completion status appears in request history.",
    notes: ["Cash/Non-cash describes the voucher workflow and does not guarantee automatic payment by the app.", "Do not resubmit while a request is processing; use its document number to identify it."],
    scenarios: [
      { title: "Exchange or a point type is missing", when: "The Exchange section is hidden or its selector is empty.", steps: ["Confirm you are signed in and viewing Points.", "If still missing, ask the administrator whether an Exchange rate is active for your point type/account."], expected: "Only point types with an active rate appear in the request form.", help: "Do not use an old rate manually; the administrator controls rates and limits." },
      { title: "The amount cannot be submitted", when: "Submit is disabled or the app reports a limit or balance issue.", steps: ["Check the selected point type's available wallet balance.", "Compare Amount with the minimum/maximum, period limit, and Preview.", "If you just submitted a request, check My exchange requests before creating another."], expected: "A valid request fits the available balance and current rate conditions.", help: "If points were deducted but no request appears, retain the document number/time or error text and contact the administrator." },
    ],
    imageAlt: "Exchange form with payout type, estimate, and period limit",
  }),

  // screenshot target: My exchange requests expanded, with PENDING and resolved status plus notes/reference fields.
  article("how-track-exchange", 1240, "wallet", {
    title: "Theo dõi trạng thái yêu cầu Exchange", section: "Credits", route: "/credits",
    purpose: "Biết yêu cầu đổi điểm đang chờ duyệt, đã được duyệt, bị từ chối/hủy hay đã hoàn tất.",
    prerequisites: "Đăng nhập và đã tạo ít nhất một exchange request. Lịch sử nằm trong Điểm → Đổi điểm và yêu cầu.",
    steps: [
      "Mở Điểm → Đổi điểm và yêu cầu; cuộn tới My exchange requests và mở mục này nếu đang thu gọn.",
      "Tìm theo document number, loại điểm, số điểm và badge trạng thái; dùng Previous/Next để xem trang khác.",
      "Đọc Value, Payout, Requested/Approved/Completed timestamps và approval/completion note hoặc reference nếu có.",
      "Nếu trạng thái vẫn Pending, request đang chờ người có thẩm quyền xử lý; không tạo request thứ hai cho cùng nhu cầu.",
      "Sau Rejected/Cancelled, kiểm tra Balance và Transactions xem phần điểm có được hoàn ghi nhận chưa. Sau Completed, đọc ghi chú/reference để biết xử lý đã được đánh dấu xong thế nào.",
    ],
    result: "Bạn có thể nhận biết request theo document number và biết bước xử lý gần nhất được hệ thống ghi nhận.",
    notes: ["Approved không nhất thiết đồng nghĩa Completed; các trạng thái là những bước riêng.", "Ứng dụng lưu voucher và trạng thái; không xem voucher Completed là bằng chứng tự động chuyển tiền nếu chương trình chưa tích hợp thanh toán."],
    scenarios: [
      { title: "Request vẫn Pending", when: "Chưa có Approved/Rejected/Completed.", steps: ["Mở lại My exchange requests và kiểm tra thời gian yêu cầu.", "Mở chuông góc trên phải hoặc Thêm → Thông báo để tìm cập nhật.", "Nếu quá thời gian tổ chức quy định, gửi document number cho admin để kiểm tra approval inbox."], expected: "Request vẫn được định danh, không bị gửi trùng trong lúc chờ.", help: "Chỉ admin/người phê duyệt mới có thể xử lý trạng thái." },
      { title: "Bị từ chối/hủy nhưng điểm chưa quay lại", when: "Request có trạng thái Rejected hoặc Cancelled nhưng số dư chưa phản ánh như bạn mong đợi.", steps: ["Làm mới Điểm rồi kiểm tra đúng point type.", "Mở Thêm → Giao dịch và tìm dòng reversal/refund liên quan tới request.", "Nếu không thấy sau khi trạng thái được cập nhật, gửi document number và dòng giao dịch cho admin."], expected: "Bạn kiểm tra phần hoàn bằng wallet/ledger thay vì chỉ dựa vào nhãn trạng thái.", help: "Không gửi request mới để bù điểm; admin cần xác minh ledger trước." },
    ],
    imageAlt: "Exchange request history showing status and processing notes",
  }, {
    title: "Track an exchange request", section: "Credits", route: "/credits",
    purpose: "See whether an exchange request is awaiting review, approved, rejected/cancelled, or completed.",
    prerequisites: "Sign in and have at least one exchange request. Its history is under Points → Exchange & requests.",
    steps: [
      "Open Points → Exchange & requests, scroll to My exchange requests, and expand it if collapsed.",
      "Find the document number, point type, amount, and status badge; use Previous/Next for other pages.",
      "Read Value, Payout, Requested/Approved/Completed times, and any approval/completion note or reference.",
      "If status is Pending, the request is waiting for authorized review; do not create a duplicate for the same need.",
      "After Rejected/Cancelled, check Balance and Transactions for a recorded refund. After Completed, read the note/reference to understand what the system recorded as finished.",
    ],
    result: "You can identify the request by document number and see the latest processing step recorded by the system.",
    notes: ["Approved does not necessarily mean Completed; they are separate workflow states.", "The app stores a voucher and its status. Do not treat Completed as proof of an automatic cash transfer unless the program has a payment integration."],
    scenarios: [
      { title: "The request remains Pending", when: "There is no Approved/Rejected/Completed status yet.", steps: ["Reopen My exchange requests and check when it was submitted.", "Check the top-right bell or More → Notifications for an update.", "If it exceeds your organization's expected review time, send its document number to the administrator to check the approval inbox."], expected: "The request remains identifiable and is not duplicated while waiting.", help: "Only an authorized administrator/approver can change its workflow status." },
      { title: "Points did not return after rejection/cancellation", when: "The request is Rejected or Cancelled but the balance has not changed as expected.", steps: ["Refresh Points and verify the correct point type.", "Open More → Transactions and look for a reversal/refund associated with the request.", "If no refund entry appears after the status update, send the document number and transaction history to the administrator."], expected: "You verify the refund in the wallet/ledger rather than relying only on the status label.", help: "Do not submit another request to compensate; an administrator should verify the ledger first." },
    ],
    imageAlt: "Exchange request history with state and processing notes",
  }),

  // screenshot target: Points > Activity feed with All my activity, Received by me, and Given by me choices.
  article("how-recognition-feed", 1260, "wallet", {
    title: "Xem Recognition feed", section: "Credits", route: "/credits",
    purpose: "Xem hoạt động Give Recognition của chính bạn và lọc theo hoạt động đã nhận hoặc đã gửi.",
    prerequisites: "Đăng nhập; mục Hoạt động hiển thị trong Điểm. Feed chỉ gồm hoạt động ghi nhận liên quan đến tài khoản của bạn.",
    steps: [
      "Mở Điểm → Hoạt động; cuộn xuống Recognition feed và mở mục nếu đang thu gọn.",
      "Chọn All my activity để xem toàn bộ hoạt động ghi nhận của bạn; Received by me để xem điểm bạn nhận; Given by me để xem điểm bạn đã gửi.",
      "Đọc tên người gửi hoặc người nhận, số điểm và unit, message, category và thời gian của từng dòng.",
      "Dùng Previous/Next để xem trang trước/sau; việc đổi filter quay về trang đầu.",
      "Nếu cần kiểm tra chính xác số dư của mình sau hoạt động, mở Transactions vì feed và ledger có mục đích khác nhau.",
    ],
    result: "Feed cho biết bối cảnh ghi nhận, còn Transactions cho biết dòng giao dịch và balance after của ví cá nhân.",
    notes: ["Feed chỉ hiển thị giao dịch ghi nhận có tài khoản của bạn là người gửi hoặc người nhận.", "Allowance đã dùng được hiển thị như điểm đã Give theo giao diện; nó không phải điểm được nhận vào ví."],
    scenarios: [
      { title: "Lọc một lần Give đã gửi và đã nhận", when: "Ví dụ minh họa: ngày 10/12/2026 bạn gửi 30 P cho đồng nghiệp, và đồng nghiệp khác gửi bạn 30 R.", steps: ["Chọn Given by me để tìm dòng của lần gửi 30 P và đọc tên người nhận.", "Chọn Received by me để tìm dòng +30 R và đọc tên người gửi.", "Mở Transactions nếu cần kiểm tra khoản trừ/cộng và số dư sau của từng ví."], expected: "Feed tách hoạt động đã gửi khỏi điểm nhận; cùng con số 30 không có nghĩa là cùng một giao dịch." },
      { title: "Feed không có dòng", when: "Recognition feed báo chưa có hoạt động.", steps: ["Đổi từ Received/Given sang All my activity để xem toàn bộ hoạt động của bạn.", "Kiểm tra trang đầu và point type/category đang chọn.", "Nếu giao dịch vừa gửi đã thành công, kiểm tra Thêm → Giao dịch rồi tải lại Điểm."], expected: "Bạn biết feed hiện không có hoạt động cá nhân phù hợp hoặc cần chờ đồng bộ hiển thị.", help: "Nếu giao dịch ledger có nhưng feed không xuất hiện, gửi transaction time cho admin kiểm tra." },
      { title: "Số điểm feed khác số dư", when: "Một hoạt động trong feed có số điểm nhưng wallet balance không giống số đó.", steps: ["Kiểm tra point type/unit và chiều Received/Given của dòng.", "Mở Thêm → Giao dịch để xem giao dịch và balance after.", "Không so sánh tổng hoạt động với số dư hiện tại vì số dư gồm nhiều giao dịch."], expected: "Bạn phân biệt được giá trị một recognition với số dư tích lũy.", help: "Gửi ngày, loại điểm và dòng giao dịch liên quan để admin đối soát." },
    ],
    imageAlt: "Recognition feed với bộ lọc All, Received by me và Given by me",
  }, {
    title: "View the Recognition feed", section: "Credits", route: "/credits",
    purpose: "Review Give Recognition activity and filter it to the scope you need.",
    prerequisites: "Sign in. The feed only shows recognition activity involving your account and may be empty if you have no activity.",
    steps: [
      "Open Points → Activity, scroll to Recognition feed, and expand it if collapsed.",
      "Choose All my activity for your recognition activity, Received by me for points you received, or Given by me for points you sent.",
      "Read who sent or received the points, the amount and unit, message, category, and timestamp for each entry.",
      "Use Previous/Next to change pages; selecting a filter returns to its first page.",
      "For your exact balance after an activity, open Transactions because the feed and ledger serve different purposes.",
    ],
    result: "The feed provides recognition context; Transactions provides the personal wallet transaction and balance after it.",
    notes: ["The feed only shows recognition transactions where you are the sender or recipient.", "Used allowance is shown as points given; it is not points received into your wallet."],
    scenarios: [
      { title: "Filter one Give sent and one received", when: "Illustrative example: on 10 Dec 2026 you send 30 P to a colleague, and another colleague sends you 30 R.", steps: ["Choose Given by me to find the 30 P sent row and read the recipient's name.", "Choose Received by me to find the +30 R row and read the sender's name.", "Open Transactions if you need the debit/credit and resulting balance in each wallet."], expected: "The feed separates points sent from points received; two amounts of 30 do not mean the same transaction." },
      { title: "The feed is empty", when: "Recognition feed says there is no activity.", steps: ["Switch from Received/Given to All my activity to see all of your activity.", "Check the first page and any selected point type/category.", "If a recent Give succeeded, check More → Transactions and refresh Points."], expected: "You can tell whether there is no personal activity matching the current filters or the feed needs a refresh.", help: "If a ledger entry exists but the feed does not, send the transaction time to an administrator." },
      { title: "Feed amount differs from balance", when: "An activity has an amount that does not match your current wallet balance.", steps: ["Check the point type/unit and whether the entry is Received or Given.", "Open More → Transactions to inspect the transaction and balance after it.", "Do not compare a single activity amount with the current balance, which reflects many transactions."], expected: "You distinguish one recognition amount from an accumulated wallet balance.", help: "Share the date, point type, and related transaction with the administrator for reconciliation." },
    ],
    imageAlt: "Recognition feed with All, Received by me, and Given by me filters",
  }),

  // screenshot target: Transactions filters in a horizontal strip and rows showing campaign/reward source, amount sign and balance after; no expanded-row state.
  article("how-transaction-filters", 1280, "transactions", {
    title: "Lọc và đọc lịch sử Transactions", section: "Điểm và ví", route: "/transactions",
    purpose: "Tra cứu các lần nhận, sử dụng, Give, exchange, adjustment, expiry hoặc reversal đã ghi vào ledger thành viên.",
    prerequisites: "Đăng nhập; lịch sử chỉ hiện giao dịch của tài khoản hiện tại.",
    steps: [
      "Chọn Thêm → Giao dịch ở thanh điều hướng dưới cùng.",
      "Chọn All hoặc một filter: Earn, Redeem, Adjustment, Received by me, Given by me, Give allowance used, Exchange, Expiry, Reversal.",
      "Đọc từng thẻ: tiêu đề/source (ví dụ tên campaign/reward nếu có), lý do hoặc message, ngày, số điểm có dấu +/−, unit và balance after.",
      "Dùng Previous/Next ở cuối trang khi có nhiều kết quả; đổi filter sẽ quay về trang đầu.",
      "Dùng tên source, ngày và point type để đối chiếu với Trang chủ/Điểm hoặc cung cấp cho quản trị viên khi cần hỗ trợ.",
    ],
    result: "Filter chỉ giới hạn các dòng hiển thị; nó không thay đổi số dư. Các dòng giao dịch là nội dung đọc trực tiếp, không có nút mở rộng.",
    notes: ["Dấu cộng/trừ biểu thị tác động của dòng đó; balance after là số dư sau giao dịch, không phải số điểm của giao dịch.", "Yêu cầu Exchange đang Pending theo dõi tại Điểm → Đổi điểm và yêu cầu → My exchange requests; ledger thể hiện phát sinh điểm."],
    scenarios: [
      { title: "Không tìm thấy giao dịch", when: "Filter hiện danh sách rỗng.", steps: ["Chuyển về All để bỏ điều kiện lọc.", "Kiểm tra các loại gần nghĩa, ví dụ Received by me thay vì Earn nếu là recognition.", "Dùng Previous/Next không thay đổi filter; nếu vừa thao tác hãy tải lại trang."], expected: "Bạn xác định được giao dịch có thể nằm dưới filter khác hoặc chưa được ghi nhận.", help: "Nếu thông báo thành công nhưng All vẫn không có dòng, gửi ngày/giờ và tên thao tác cho admin." },
      { title: "Balance after không giống Home", when: "Số dư cuối dòng khác số dư hiện tại.", steps: ["Kiểm tra ngày giao dịch; balance after là số tại thời điểm dòng được ghi.", "Mở trang cuối/gần nhất hoặc bỏ filter để xem các giao dịch phát sinh sau đó.", "Làm mới Trang chủ/Điểm để xem số dư hiện tại."], expected: "Bạn hiểu đây là ảnh chụp số dư theo thứ tự ledger chứ không phải live balance của hôm nay.", help: "Nếu giao dịch mới nhất vẫn mâu thuẫn với wallet hiện tại, gửi ảnh dòng và ví point type cho admin." },
    ],
    imageAlt: "Transactions filters and ledger rows with signed amount and resulting balance",
  }, {
    title: "Filter and read Transactions", section: "Points and wallets", route: "/transactions",
    purpose: "Look up member-ledger entries for points earned, redeemed, given, exchanged, adjusted, expired, or reversed.",
    prerequisites: "Sign in; the history contains transactions for your own account only.",
    steps: [
      "Select More → Transactions in the bottom navigation.",
      "Choose All or a filter: Earn, Redeem, Adjustment, Received by me, Given by me, Give allowance used, Exchange, Expiry, or Reversal.",
      "Read each card: title/source (such as a campaign/reward name when available), reason/message, date, signed amount (+/−), unit, and balance after.",
      "Use Previous/Next at the bottom when there are more results; choosing a filter returns to its first page.",
      "Use source name, date, and point type to compare with Home/Points or provide context to an administrator.",
    ],
    result: "Filters only limit visible entries; they do not change the balance. Transaction cards display their contents directly and have no expand control.",
    notes: ["The sign shows the effect of that entry; balance after is the wallet balance following it, not the entry amount.", "Track a Pending exchange request under Points → Exchange & requests → My exchange requests; the ledger shows point movements."],
    scenarios: [
      { title: "A transaction is not listed", when: "The selected filter returns no rows.", steps: ["Switch to All to remove the filter.", "Check related categories, for example Received by me instead of Earn for recognition.", "Previous/Next does not change the filter; refresh after a recent action."], expected: "You determine whether the transaction is under another filter or has not been recorded.", help: "If the success notice appeared but All is still empty, send the date/time and action name to an administrator." },
      { title: "Balance after differs from Home", when: "The row's ending balance is different from your current balance.", steps: ["Check the transaction date; balance after is the balance at the time that entry was recorded.", "Open All or the latest history page to look for later transactions.", "Refresh Home/Points to see the current balance."], expected: "You understand that this is a historical ledger balance, not today's live wallet balance.", help: "If the newest entry still conflicts with the wallet, share the row and point type with an administrator." },
    ],
    imageAlt: "Transaction filters and ledger entries with signed amount and resulting balance",
  }),

  // screenshot target: top-right bell and More unread badges, notification read controls, and a project link.
  article("how-notification-read-status", 1300, "notifications", {
    title: "Quản lý thông báo đã đọc và chưa đọc", section: "Tài khoản", route: "/notifications",
    purpose: "Theo dõi thông báo phát sinh và quản lý số chưa đọc hiển thị trên chuông góc trên phải và mục Thêm.",
    prerequisites: "Đăng nhập thành viên; số đỏ chỉ xuất hiện khi tài khoản còn thông báo chưa đọc.",
    steps: [
      "Mở trang bằng chuông góc trên phải hoặc chọn Thêm → Thông báo. Số đỏ là số unread, không phải tổng số thông báo.",
      "Đọc chủ đề, nội dung và thời gian. Bấm thẻ sẽ đánh dấu đã đọc; nếu có nút mở trang liên quan, chỉ chọn khi cần xem bản ghi đó.",
      "Dùng Mark as read hoặc Mark as unread trên từng thẻ để đổi trạng thái thủ công.",
      "Khi muốn xử lý tất cả, chọn Mark all as read. Danh sách vẫn còn; chỉ trạng thái đọc và số đếm thay đổi.",
      "Dùng Previous/Next để xem các trang khác; số đếm chuông đại diện cho unread của tài khoản, không chỉ trang đang mở.",
    ],
    result: "Sau khi một unread được đánh dấu đọc, bộ đếm giảm; khi bật unread lại, bộ đếm tăng tương ứng sau khi dữ liệu được làm mới.",
    notes: ["Đánh dấu đã đọc không xóa thông báo.", "Email/SMS/push phụ thuộc kênh và cài đặt tổ chức; thông báo trong ứng dụng được quản lý riêng trên trang này."],
    scenarios: [
      { title: "Đọc nhắc hạn rồi cập nhật số chưa đọc", when: "Ví dụ minh họa: ngày 10/12/2026 chuông có 3 thông báo chưa đọc, trong đó có nhắc 15 P hết hạn ngày 25/12/2026.", steps: ["Mở thông báo nhắc hạn và xác nhận loại điểm P, số 15 cùng ngày hết hạn.", "Chọn Mark as read trên thẻ đó.", "Kiểm tra số chưa đọc giảm từ 3 xuống 2; mở Points nếu muốn xem lại batch."], expected: "Thông báo vẫn ở trong danh sách; trạng thái đã đọc không gia hạn batch hoặc đổi số dư." },
      { title: "Đã đọc nhưng số đỏ chưa đổi", when: "Bạn đã chọn Mark as read nhưng số đỏ trên chuông góc trên phải hoặc mục Thêm chưa đổi.", steps: ["Chờ danh sách cập nhật rồi quay lại Thông báo hoặc tải lại trang.", "Kiểm tra đúng thông báo đã mất dấu unread; nếu nhiều trang, các thông báo ở trang khác vẫn có thể chưa đọc.", "So sánh header Unread với badge chuông/Thêm sau khi truy vấn được làm mới."], expected: "Badge chỉ phản ánh các mục unread còn lại; thông báo đã đọc vẫn nằm trong danh sách.", help: "Nếu badge vẫn sai sau refresh, chụp header Unread và hai badge điều hướng để admin đối chiếu unread-count API." },
      { title: "Thông báo không có liên kết", when: "Thẻ chỉ có chủ đề và nội dung, không có nút mở trang liên quan.", steps: ["Đọc nội dung và thời gian; không phải thông báo nào cũng có liên kết điều hướng.", "Mở trang phù hợp từ thanh dưới hoặc mục Thêm, ví dụ Điểm hoặc Trang chủ.", "Dùng mã giao dịch hoặc tên campaign trong thông báo để tìm đúng mục."], expected: "Bạn vẫn có thể dùng thông báo làm thông tin cập nhật dù thẻ không có liên kết.", help: "Chỉ mở liên kết bạn nhận biết và tin cậy." },
    ],
    imageAlt: "Unread notification badge and read/unread controls",
  }, {
    title: "Manage read and unread notifications", section: "Account", route: "/notifications",
    purpose: "Review updates and manage unread counts shown on the top-right bell and More menu.",
    prerequisites: "Sign in as a member. The red badge appears only when the account has unread notifications.",
    steps: [
      "Open Notifications from the top-right bell or select More → Notifications. The red number is the unread count, not the total number of notifications.",
      "Read the subject, body, and time. Clicking a card marks it read; if it has a link to a related page, use it only when you need to open that record.",
      "Use Mark as read or Mark as unread on an individual card to change its state manually.",
      "To process every unread item, select Mark all as read. The list remains; only read state and count change.",
      "Use Previous/Next to view other pages; the bell count covers the account's unread items, not just the current page.",
    ],
    result: "Marking an unread item as read decreases the count; marking it unread again increases the count after data refreshes.",
    notes: ["Marking a notification read does not delete it.", "Email/SMS/push depend on channel and organization settings; in-app notifications are managed separately here."],
    scenarios: [
      { title: "Read an expiry reminder and update the unread count", when: "Illustrative example: on 10 Dec 2026, the bell shows 3 unread notices, including a reminder that 15 P expires on 25 Dec 2026.", steps: ["Open the reminder and confirm point type P, amount 15, and expiry date.", "Select Mark as read on that card.", "Check that the unread count falls from 3 to 2; open Points if you want to review the batch."], expected: "The notice remains in the list; reading it does not extend the batch or change your balance." },
      { title: "The badge did not change after reading", when: "You selected Mark as read but the top-right bell or More badge still shows the old count.", steps: ["Wait for the list to update, then return to Notifications or refresh the page.", "Confirm the correct item lost its unread marker; unread items on other pages may remain.", "Compare the Unread header with the bell and More badge after the count query refreshes."], expected: "The badges reflect remaining unread items; read notifications stay in the list.", help: "If they remain incorrect after refresh, capture the Unread header and both navigation badges so an administrator can compare the unread-count API." },
      { title: "A notification has no link", when: "The card contains a subject and body but no link to a related page.", steps: ["Read its subject, body, and time; not every notification includes a navigation link.", "Open the relevant page from the bottom navigation or More, such as Points or Home.", "Use the transaction ID or campaign name in the notice to locate the record."], expected: "You can use a notification as an update even when the card has no link.", help: "Only open links you recognize and trust." },
    ],
    imageAlt: "Unread badge and notification read-state controls",
  }),

  // screenshot target: Projects Invitations tab with an active invitation and Accept/Decline actions; separately show a closed invitation.
  article("how-project-invitation", 1320, "projects", {
    title: "Xem và phản hồi lời mời Project", section: "Projects", route: "/projects",
    purpose: "Quyết định tham gia hay từ chối dự án nhóm được PM mời bạn vào.",
    prerequisites: "Đăng nhập và có lời mời project. Chỉ invitation của project đang Active mới nhận phản hồi.",
    steps: [
      "Mở Projects. Chọn Invitations; dùng Search projects nếu danh sách dài.",
      "Mở project và đọc tên, mô tả, Project manager và thông tin ngày được mời. Ngân sách và phân bổ điểm không hiển thị cho member.",
      "Nếu dự án đang Active và bạn muốn tham gia, chọn Accept invitation; nếu không tham gia, chọn Decline.",
      "Chờ thông báo Your response has been saved rồi kiểm tra tab Active hoặc History để xác nhận vị trí mới của dự án.",
      "Mở chuông góc trên phải hoặc Thêm → Thông báo nếu bạn đi tới project từ một thông báo có View project.",
    ],
    result: "Phản hồi được lưu vào membership; lời mời được chấp nhận chuyển sang Active, từ chối được lưu trong History.",
    notes: ["Không thể chấp nhận invitation khi project đã kết thúc/đóng.", "Việc Accept chỉ xác nhận tham gia; không đảm bảo nhận điểm."],
    scenarios: [
      { title: "Invitation đã đóng", when: "Project báo invitation closed hoặc nút Accept/Decline không còn.", steps: ["Kiểm tra trạng thái trong chi tiết project.", "Liên hệ PM để hỏi liệu dự án có thể được mở lại hoặc gửi lời mời mới không."], expected: "Invitation kết thúc không bị hiểu nhầm là lỗi nút.", help: "Thành viên không thể tự mở lại project từ trang này." },
      { title: "Project không xuất hiện", when: "Tab Invitations trống dù bạn nhận được thông báo.", steps: ["Chọn đúng tab Invitations, xóa cụm Search và tải lại danh sách.", "Mở lại từ nút View project trong notification nếu có.", "Nếu vẫn không thấy, gửi tên project/thời gian thông báo cho PM hoặc admin."], expected: "Bạn loại trừ filter tìm kiếm và kiểm tra membership hiện tại.", help: "Nếu membership chưa được tạo hoặc đã xóa, PM/admin cần xác nhận lời mời." },
    ],
    imageAlt: "Project invitation with Accept and Decline actions",
  }, {
    title: "Review and respond to a project invitation", section: "Projects", route: "/projects",
    purpose: "Decide whether to join or decline a group project invitation from a project manager.",
    prerequisites: "Sign in and have a project invitation. Only invitations for Active projects can be answered.",
    steps: [
      "Open Projects and select Invitations. Use Search projects if the list is long.",
      "Open the project and read its name, description, Project manager, and invitation date. Budget and point allocations are not visible to members.",
      "If the project is Active and you want to participate, select Accept invitation; otherwise select Decline.",
      "Wait for Your response has been saved, then check Active or History to confirm where the project moved.",
      "If you opened the project from a notification, use View project on the notice from the top-right bell or More → Notifications when available.",
    ],
    result: "Your response is saved to the membership; an accepted invitation moves to Active and a declined one remains in History.",
    notes: ["An invitation cannot be accepted after its project has ended or closed.", "Accepting confirms participation; it does not guarantee a point award."],
    scenarios: [
      { title: "The invitation is closed", when: "The project says the invitation is closed or no Accept/Decline actions are available.", steps: ["Check the project status in its details.", "Ask the project manager whether it can be reopened or a new invitation can be sent."], expected: "An ended invitation is recognized as unavailable rather than a broken button.", help: "A member cannot reopen a project from this page." },
      { title: "The project is missing", when: "Invitations is empty although you received a notice.", steps: ["Choose Invitations, clear Search, and refresh the list.", "Reopen from View project in the notification if that link is available.", "If it is still missing, send the project name and notice time to the PM or administrator."], expected: "You rule out a search filter and check the current membership list.", help: "If the membership was not created or has been removed, the PM/administrator must confirm the invitation." },
    ],
    imageAlt: "Project invitation with Accept and Decline buttons",
  }),

  // screenshot target: accepted active project with a team roster, and a completed project in read-only history.
  article("how-project-team", 1340, "projects", {
    title: "Xem nhóm và trạng thái dự án", section: "Projects", route: "/projects",
    purpose: "Xem đồng đội của project đã chấp nhận và theo dõi trạng thái dự án trong vòng đời của nó.",
    prerequisites: "Bạn đã Accept lời mời để xem roster. Chỉ participant đang hoạt động và chưa bị xóa được hiển thị.",
    steps: [
      "Mở Projects → Active và chọn project đã tham gia; dùng Search projects nếu cần.",
      "Trong Project team, xem tên, phòng ban và ảnh đại diện nếu có; nhãn Bạn đánh dấu tài khoản hiện tại.",
      "Lời mời chưa được chấp nhận không hiển thị như thành viên của roster.",
      "Khi PM hoàn tất hoặc đóng project, tìm project trong History để xem thông tin cơ bản ở chế độ chỉ đọc.",
    ],
    result: "Bạn xem được roster của những người đang tham gia mà không cần tra cứu member ID hoặc email.",
    notes: ["Trang Customer không hiển thị budget, escrow, số điểm cá nhân, mô tả phân phối nội bộ hay bằng chứng.", "PM xác nhận hoàn tất dựa trên công việc thực tế; không có danh sách task/checklist trong portal."],
    scenarios: [
      { title: "Roster trống", when: "Project team chưa liệt kê thành viên nào.", steps: ["Xác nhận membership của bạn đã ACCEPTED.", "Tải lại project để cập nhật danh sách.", "Nếu roster vẫn trống, hỏi PM xem có participant nào đang hoạt động trong project không."], expected: "Chỉ thành viên đã accept và còn hoạt động xuất hiện trong roster.", help: "Lời mời pending không được tính là người tham gia." },
      { title: "Không thấy thông tin tài chính", when: "Bạn chỉ thấy mô tả chung và roster, không thấy budget hay phân bổ điểm.", steps: ["Đây là hành vi bảo vệ thông tin project nội bộ.", "Liên hệ PM/admin nếu cần thông tin phục vụ công việc."], expected: "Trang Customer chỉ hiển thị thông tin project dành cho thành viên.", help: "Không dùng ảnh chụp hoặc endpoint admin để truy cập dữ liệu tài chính." },
    ],
    imageAlt: "Project team roster with the current member marked as You",
  }, {
    title: "View a project team and its status", section: "Projects", route: "/projects",
    purpose: "See the team on a project you joined and follow the project through its lifecycle.",
    prerequisites: "Accept the invitation to view the roster. Only active, non-deleted participants are shown.",
    steps: [
      "Open Projects → Active and select a project you joined. Use Search projects if needed.",
      "In Project team, see each member's name, department, and photo when available; You identifies your account.",
      "Invitations that have not been accepted are not shown as roster members.",
      "When the PM completes or closes a project, find it in History to review its basic read-only details.",
    ],
    result: "You can see current participants without looking up member IDs or email addresses.",
    notes: ["The customer page does not show the budget, escrow, individual point amounts, private distribution description, or evidence.", "The PM confirms completion based on the real work; there is no in-app task list or checklist in the portal."],
    scenarios: [
      { title: "The roster is empty", when: "Project team does not list any members.", steps: ["Confirm your membership is ACCEPTED.", "Refresh the project to update its roster.", "If it remains empty, ask the PM whether any active participants are enrolled."], expected: "Only members who accepted and remain active appear in the roster.", help: "Pending invitations do not count as participants." },
      { title: "Financial details are not shown", when: "You see the shared project description and roster but no budget or point allocations.", steps: ["This protects internal project information.", "Contact the PM/administrator if you need information for your work."], expected: "The customer page displays only information intended for project members.", help: "Do not use screenshots or admin endpoints to access financial data." },
    ],
    imageAlt: "Project team roster with the current member marked as You",
  }),

  // screenshot target: Rewards category chips, wishlist heart and active wishlist view, including an unavailable/out-of-stock example.
  article("how-browse-rewards-wishlist", 1360, "rewards", {
    title: "Duyệt Rewards, lọc danh mục và dùng Wishlist", section: "Rewards", route: "/rewards",
    purpose: "Tìm phần thưởng phù hợp, lưu reward quan tâm và quay lại danh sách yêu thích.",
    prerequisites: "Đăng nhập. Reward chỉ xuất hiện nếu đang active và có thể được member nhìn thấy.",
    steps: [
      "Mở Rewards; dùng các chip category để lọc danh mục hoặc chọn All để bỏ lọc.",
      "Đọc tên, hình ảnh, giá và nhãn Out of stock nếu được hiển thị; chạm vào reward để mở chi tiết.",
      "Chọn biểu tượng trái tim trên reward để thêm/bỏ khỏi wishlist.",
      "Chọn biểu tượng trái tim trên tiêu đề Rewards để bật/tắt chế độ chỉ xem wishlist.",
      "Nếu reward đã bị ẩn hoặc không còn khả dụng, mục đó có thể bị loại khỏi wishlist khi danh sách được tải lại.",
    ],
    result: "Bạn có thể lọc catalog và duyệt những reward đã lưu trên trình duyệt hiện tại.",
    notes: ["Wishlist lưu cục bộ trên trình duyệt; xóa dữ liệu trình duyệt hoặc đổi thiết bị có thể làm danh sách không còn.", "Wishlist chỉ để lưu ý, không giữ tồn kho và không đặt trước reward."],
    scenarios: [
      { title: "Wishlist trống hoặc reward biến mất", when: "Chế độ wishlist không hiện reward bạn đã đánh dấu.", steps: ["Tắt lọc wishlist để xác nhận reward còn trong catalog.", "Kiểm tra reward còn active/không bị ẩn và chọn lại trái tim nếu cần.", "Nếu đã đổi trình duyệt/thiết bị, wishlist cục bộ trước đó có thể không được đồng bộ."], expected: "Bạn biết reward còn khả dụng trong catalog và wishlist không phải dữ liệu tài khoản đồng bộ.", help: "Nếu reward còn active nhưng vẫn không hiện, chụp danh mục và thông báo lỗi để admin kiểm tra." },
      { title: "Reward hết hàng", when: "Thẻ hiện Out of stock hoặc trang chi tiết không cho Redeem.", steps: ["Không gửi lặp thao tác đổi.", "Quay lại danh mục để chọn reward khác hoặc đợi admin cập nhật tồn kho.", "Nếu số dư bị thay đổi dù không có xác nhận đổi thành công, kiểm tra Transactions."], expected: "Bạn tránh nhầm wishlist với đặt trước và không tạo yêu cầu đổi trùng.", help: "Gửi reward name và trạng thái hiển thị cho admin nếu tồn kho có vẻ sai." },
    ],
    imageAlt: "Rewards catalog with categories and wishlist controls",
  }, {
    title: "Browse Rewards, filter categories, and use Wishlist", section: "Rewards", route: "/rewards",
    purpose: "Find an appropriate reward, save items of interest, and return to your favorites.",
    prerequisites: "Sign in. Only active rewards visible to members appear in the catalog.",
    steps: [
      "Open Rewards. Use category chips to filter or select All to clear the category filter.",
      "Read the name, image, price, and any Out of stock label; select a reward to open its details.",
      "Select the heart on a reward card to add/remove it from your wishlist.",
      "Select the heart beside the Rewards heading to toggle wishlist-only mode.",
      "If a reward is hidden or unavailable, it may be removed from the wishlist when the list refreshes.",
    ],
    result: "You can filter the catalog and revisit rewards saved in the current browser.",
    notes: ["Wishlist is stored locally in this browser; clearing browser data or changing devices may remove it.", "A wishlist does not reserve stock or hold a reward for you."],
    scenarios: [
      { title: "The wishlist is empty or a reward disappeared", when: "Wishlist mode does not show an item you previously saved.", steps: ["Turn off wishlist-only mode to confirm the reward remains in the catalog.", "Check whether the reward is still active/visible and select its heart again if appropriate.", "If you changed browser/device, the previous local wishlist may not have synced."], expected: "You know the item is still available in the catalog and that wishlist data is not account-synced.", help: "If the reward is active but missing, capture the catalog and error for an administrator." },
      { title: "A reward is out of stock", when: "The card says Out of stock or its detail page does not allow Redeem.", steps: ["Do not repeatedly submit redemption.", "Return to the catalog to choose another reward or wait for the administrator to update stock.", "If your balance changed without a successful redemption confirmation, check Transactions."], expected: "You do not mistake wishlist for a reservation or create duplicate redemption requests.", help: "Send the reward name and displayed state to the administrator if stock looks incorrect." },
    ],
    imageAlt: "Rewards catalog with category and wishlist controls",
  }),

  // screenshot target: Reward detail with point-type wallet selector, available balance, eligibility/stock, first Redeem action and explicit confirm/cancel.
  article("how-redeem-reward", 1380, "rewards", {
    title: "Đổi một Reward và xác nhận trừ điểm", section: "Rewards", route: "/rewards",
    purpose: "Đổi reward bằng đúng loại ví điểm, sau khi kiểm tra điều kiện, số dư và tồn kho.",
    prerequisites: "Đăng nhập; reward đang khả dụng, bạn đủ điều kiện, còn hàng nếu reward có quản lý stock và có đủ điểm ở ví được chấp nhận.",
    steps: [
      "Trong Rewards, chọn reward để mở trang chi tiết; đọc mô tả, giá và điều kiện.",
      "Ở Pay with wallet, chọn point type được chấp nhận. Dòng Available cho biết số dư có thể dùng trong ví đó.",
      "Kiểm tra trạng thái tồn kho và mọi lý do/điều kiện màu cảnh báo trước khi tiếp tục.",
      "Chọn Redeem để mở bước xác nhận. Đọc lại nội dung rồi chọn Confirm để gửi hoặc Cancel để quay lại mà không gửi.",
      "Sau kết quả thành công, kiểm tra Rewarded trong trang Rewards và Transactions để xác nhận điểm đã dùng.",
    ],
    result: "Một redemption được ghi nhận cho reward và wallet đã chọn; trạng thái fulfillment theo dõi riêng trong Rewarded.",
    notes: ["Khi Confirm, điểm được trừ theo cấu hình redemption; Wishlist không thay thế bước xác nhận.", "Không nhấn Confirm nhiều lần nếu request đang xử lý."],
    scenarios: [
      { title: "Redeem bị khóa", when: "Nút Redeem disabled hoặc trang hiển thị lý do không đủ điều kiện.", steps: ["Kiểm tra ví đã chọn có đủ Available balance không.", "Kiểm tra reward còn stock và account/tier có thỏa điều kiện hiển thị không.", "Nếu reward có nhiều mức giá ví, chọn loại điểm mà bạn có thể sử dụng."], expected: "Nút khả dụng khi reward, wallet, stock và điều kiện thành viên đều hợp lệ.", help: "Nếu số dư/điều kiện đúng nhưng nút vẫn khóa, gửi reward name và ảnh detail cho admin." },
      { title: "Không rõ redemption đã gửi chưa", when: "Trang bị tải lại hoặc mất kết nối ngay sau Confirm.", steps: ["Không Confirm lần nữa ngay.", "Mở Rewards → Rewarded và Transactions để tìm kết quả mới nhất.", "Nếu chưa thấy sau khi tải lại, gửi thời gian và reward name cho admin kiểm tra redemption."], expected: "Bạn tránh đổi trùng khi kết quả request đầu tiên chưa rõ.", help: "Chỉ admin mới xác minh được giao dịch nếu trình duyệt mất phản hồi." },
    ],
    imageAlt: "Reward detail, wallet selection, and redemption confirmation",
  }, {
    title: "Redeem a reward and confirm the points", section: "Rewards", route: "/rewards",
    purpose: "Redeem a reward from the correct point wallet after checking eligibility, balance, and stock.",
    prerequisites: "Sign in; the reward is available, you are eligible, it is in stock if stock is managed, and the accepted wallet has enough points.",
    steps: [
      "In Rewards, select a reward to open its detail page; read its description, price, and conditions.",
      "Under Pay with wallet, choose an accepted point type. Available shows the spendable balance in that wallet.",
      "Check stock and any warning/reason shown before continuing.",
      "Select Redeem to open the confirmation step. Review it, then select Confirm to submit or Cancel to return without submitting.",
      "After success, check Rewarded in Rewards and Transactions to confirm the points used.",
    ],
    result: "A redemption is recorded for the selected reward and wallet; fulfillment is tracked separately under Rewarded.",
    notes: ["Confirm deducts points according to the redemption settings; Wishlist does not replace confirmation.", "Do not select Confirm repeatedly while a request is processing."],
    scenarios: [
      { title: "Redeem is locked", when: "The Redeem button is disabled or the page shows an eligibility reason.", steps: ["Check that the selected wallet has enough Available balance.", "Check reward stock and any account/tier conditions.", "If several wallet prices are listed, choose a point type you can use."], expected: "The action is available when reward, wallet, stock, and member conditions are valid.", help: "If the balance and eligibility look correct but the button remains disabled, send the reward name and detail screenshot to an administrator." },
      { title: "You are not sure whether redemption was submitted", when: "The page reloads or connection drops immediately after Confirm.", steps: ["Do not confirm again immediately.", "Open Rewards → Rewarded and Transactions to find the latest result.", "If it is still missing after refresh, send the time and reward name to an administrator to check the redemption."], expected: "You avoid duplicate redemption while the first result is unknown.", help: "An administrator can verify the transaction if the browser lost its response." },
    ],
    imageAlt: "Reward details, wallet selector, and confirmation before redemption",
  }),

  // screenshot target: Rewards > Rewarded expanded with reward name, points spent, timestamp, and PENDING/FULFILLED/CANCELLED examples.
  article("how-rewarded-fulfillment", 1400, "rewards", {
    title: "Theo dõi Rewarded và trạng thái fulfillment", section: "Rewards", route: "/rewards",
    purpose: "Xem lại reward đã redeem, điểm đã dùng và biết bộ phận phụ trách đã ghi nhận fulfillment tới đâu.",
    prerequisites: "Đăng nhập; đã có redemption hoặc muốn xác nhận Rewards history hiện đang trống.",
    steps: [
      "Mở Rewards và cuộn tới mục Rewarded; mở phần này nếu đang thu gọn.",
      "Đọc reward name, points spent, loại điểm và thời điểm redeemed.",
      "Đọc fulfillment status: Pending nghĩa là còn chờ xử lý; Fulfilled nghĩa là hệ thống đã ghi hoàn tất; Cancelled nghĩa là redemption đã bị hủy theo luồng quản trị.",
      "Dùng Previous/Next trong Rewarded để xem lịch sử ở trang khác.",
      "Nếu cần đối chiếu việc trừ điểm, mở Transactions và tìm reward name/loại điểm tương ứng.",
    ],
    result: "Bạn phân biệt được redemption đã tạo với fulfillment đã hoàn tất; nếu cần giao/hoàn tất ngoài app, status do tổ chức cập nhật.",
    notes: ["Pending không đảm bảo thời gian giao cụ thể; liên hệ người phụ trách reward nếu cần ETA.", "Không tạo redemption thứ hai chỉ vì fulfillment còn Pending."],
    scenarios: [
      { title: "Rewarded không có bản ghi", when: "Mục Rewarded báo chưa có phần thưởng đã đổi.", steps: ["Xác nhận redemption đã được xác nhận thành công chứ không chỉ mới thêm Wishlist.", "Refresh Rewards và kiểm tra các trang lịch sử.", "Nếu có giao dịch trừ điểm trong Transactions nhưng Rewarded trống, gửi thời gian/reward name cho admin."], expected: "Wishlist, request chưa gửi và redemption đã tạo được phân biệt rõ.", help: "Admin cần kiểm tra redemption record và fulfillment history." },
      { title: "Fulfillment đang Pending lâu", when: "Redemption có status Pending và chưa có ghi chú giao hàng.", steps: ["Ghi lại reward name, redeemed time và status.", "Đọc Notifications xem có hướng dẫn tiếp nhận không.", "Liên hệ admin/người phụ trách fulfillment; đừng gửi lại redemption."], expected: "Bạn theo dõi đúng redemption đang chờ xử lý.", help: "Customer không thể tự đổi fulfillment status." },
    ],
    imageAlt: "Rewarded history with fulfillment status and redeemed details",
  }, {
    title: "Track Rewarded and fulfillment status", section: "Rewards", route: "/rewards",
    purpose: "Review redeemed rewards, points spent, and the fulfillment progress recorded by the responsible team.",
    prerequisites: "Sign in; have a redemption or want to confirm that the Rewards history is currently empty.",
    steps: [
      "Open Rewards, scroll to Rewarded, and expand it if collapsed.",
      "Read the reward name, points spent, point type, and redemption time.",
      "Read fulfillment status: Pending means processing is still waiting; Fulfilled means completion was recorded; Cancelled means the redemption was cancelled through the admin workflow.",
      "Use Previous/Next in Rewarded to view other history pages.",
      "To reconcile the point deduction, open Transactions and find the matching reward name/point type.",
    ],
    result: "You can distinguish a created redemption from completed fulfillment; any off-app delivery/completion must be recorded by the organization.",
    notes: ["Pending does not promise a delivery time; contact the reward owner if you need an ETA.", "Do not create another redemption just because fulfillment is still Pending."],
    scenarios: [
      { title: "Rewarded has no record", when: "Rewarded says there are no redeemed rewards.", steps: ["Confirm the redemption was successfully confirmed and was not only added to Wishlist.", "Refresh Rewards and check other history pages.", "If Transactions shows a point deduction but Rewarded is empty, send the time/reward name to the administrator."], expected: "Wishlist, an unsubmitted request, and a created redemption are clearly distinguished.", help: "An administrator must check the redemption record and fulfillment history." },
      { title: "Fulfillment remains Pending", when: "A redemption is Pending and has no delivery note.", steps: ["Record the reward name, redeemed time, and status.", "Read Notifications for any pickup/delivery instructions.", "Contact the administrator/reward owner; do not submit the redemption again."], expected: "You follow up on the correct pending redemption.", help: "Members cannot change fulfillment status themselves." },
    ],
    imageAlt: "Rewarded history with fulfillment states and redemption details",
  }),

  // screenshot target: Badges All/Unlocked/Locked filters with one locked progress bar and one unlocked date.
  article("how-badges-progress", 1420, "badges", {
    title: "Xem Badges, mô tả và tiến độ", section: "Thành tích", route: "/badges",
    purpose: "Xem badge đã nhận/chưa mở khóa, mở mô tả trong cửa sổ chi tiết và kiểm tra tiến độ khi hệ thống đo được.",
    prerequisites: "Đăng nhập; chương trình cần có badge để danh sách có mục hiển thị.",
    steps: [
      "Chọn Thêm → Huy hiệu; đọc số badge đã mở khóa trên tổng số badge.",
      "Chọn All, Unlocked hoặc Locked để lọc danh sách.",
      "Nhấn thẻ badge để mở cửa sổ chi tiết; đọc mô tả, trạng thái và điều kiện hiển thị.",
      "Với badge Locked có thanh tiến độ, đọc currentValue/targetValue; với badge Unlocked, đọc ngày nhận nếu được hiển thị.",
      "Với badge Unlocked, đọc ngày mở khóa nếu được hiển thị.",
      "Hoàn thành hoạt động liên quan rồi tải lại Badges nếu bạn muốn xem tiến độ mới.",
      "Để xem badge của nhân viên khác, mở Đồng nghiệp, tìm và chọn nhân viên, rồi nhấn badge trong hồ sơ để đọc mô tả.",
    ],
    result: "Cửa sổ chi tiết hiển thị mô tả badge và tiến độ đo được; badge là thành tích riêng, không mặc định cộng điểm.",
    notes: ["Một số badge có thể do admin cấp thủ công nên không có progress bar để tự theo dõi.", "Sự kiện vừa phát sinh có thể chỉ cập nhật badge sau khi hệ thống xử lý xong."],
    scenarios: [
      { title: "Badge chưa mở khóa không có tiến độ", when: "Một badge Locked chỉ hiện biểu tượng/ tên mà không có current/target.", steps: ["Mở mô tả/điều kiện badge nếu có trên màn hình.", "Nếu không có điều kiện hoặc thời điểm cập nhật, hỏi admin xem badge này được cấp thủ công hay tự động."], expected: "Bạn không nhầm badge thủ công với một bộ đếm tự động.", help: "Gửi badge name cho admin để họ hướng dẫn điều kiện; không suy đoán bằng cách tạo giao dịch thử." },
      { title: "Badge chưa cập nhật sau sự kiện", when: "Bạn vừa hoàn tất hoạt động nhưng badge vẫn Locked.", steps: ["Kiểm tra sự kiện đã được ghi nhận trong Thêm → Giao dịch hoặc trang tính năng liên quan.", "Tải lại Huy hiệu sau khi giao dịch hoàn thành.", "Nếu sự kiện đã ghi nhận nhưng badge chưa đổi, gửi badge name và thời gian hoạt động cho admin."], expected: "Bạn xác nhận nguồn hoạt động trước khi yêu cầu kiểm tra badge rule.", help: "Chỉ admin có thể xác minh rule/cập nhật badge trong chương trình." },
      { title: "Đọc badge của đồng nghiệp", when: "Ví dụ minh họa: hồ sơ một nhân viên có 2 badge đã nhận; bạn cần biết một badge biểu thị điều gì.", steps: ["Mở Đồng nghiệp, tìm theo tên, email hoặc phòng ban.", "Chọn nhân viên để mở hồ sơ và tìm mục Huy hiệu đã nhận.", "Nhấn badge cần xem để mở cửa sổ chi tiết; đọc mô tả và ngày nhận nếu có."], expected: "Bạn xem được mô tả của badge đã nhận trên hồ sơ đồng nghiệp.", help: "Đồng nghiệp chỉ hiển thị badge đã nhận của người đó; badge đang khóa xem trên trang Huy hiệu của tài khoản bạn." },
    ],
    imageAlt: "Badges filters with progress and unlocked date",
  }, {
    title: "View badges, descriptions, and progress", section: "Achievements", route: "/badges",
    purpose: "Review earned/locked badges, open their descriptions in a detail dialog, and check progress when the system can measure it.",
    prerequisites: "Sign in; the program must have badges for the list to contain entries.",
    steps: [
      "Select More → Badges and read the unlocked count out of the total.",
      "Select All, Unlocked, or Locked to filter the list.",
      "Select a badge card to open its detail dialog; read the description, status, and visible conditions.",
      "For a Locked badge with a progress bar, read currentValue/targetValue; for an Unlocked badge, read its award date if shown.",
      "Complete the related activity and refresh Badges when you want to check for new progress.",
      "To see an employee's earned badges, open Colleagues, search for and select the employee, then select a badge on their profile to read its description.",
    ],
    result: "The detail dialog shows a badge description and measurable progress; a badge is an achievement and does not automatically award points.",
    notes: ["Some badges may be granted manually by an administrator and therefore have no self-service progress bar.", "A recent event may update a badge only after the system processes it."],
    scenarios: [
      { title: "A locked badge has no progress", when: "A Locked badge shows only an icon/name without current/target values.", steps: ["Read the badge description/condition if one is shown.", "If no condition or update timing is visible, ask the administrator whether it is manually granted or automatic."], expected: "You do not mistake a manual badge for an automatic counter.", help: "Send the badge name to the administrator for its conditions; do not create a test transaction to guess." },
      { title: "A badge did not update after an event", when: "You completed an activity but the badge remains Locked.", steps: ["Confirm the event was recorded in More → Transactions or its related feature.", "Refresh Badges after the transaction completes.", "If the activity is recorded but the badge is unchanged, send its name and activity time to an administrator."], expected: "You confirm the activity source before asking for a badge-rule check.", help: "Only an administrator can verify program rules or update badge configuration." },
      { title: "Read a colleague's badge", when: "Illustrative example: an employee profile lists 2 earned badges; you want to know what one represents.", steps: ["Open Colleagues and search by name, email, or department.", "Select the employee to open their profile and find Badges earned.", "Select the badge to open its detail dialog; read its description and award date if shown."], expected: "You can read the description of an earned badge on that colleague's profile.", help: "Colleagues shows the person's earned badges; use your own Badges page for locked badges." },
    ],
    imageAlt: "Badge filters with progress and an unlocked date",
  }),

  // screenshot target: Profile read-only data, Edit profile fields including custom DATE/SELECT, image file selection and preview/save.
  article("how-edit-profile-photo", 1440, "profile", {
    title: "Sửa thông tin hồ sơ và tải ảnh đại diện", section: "Tài khoản", route: "/profile",
    purpose: "Cập nhật các trường hồ sơ được phép, trường tùy chỉnh và ảnh đại diện của bạn.",
    prerequisites: "Đăng nhập. Chỉ các trường do chương trình cho phép sửa mới có thể thay đổi; một số trường custom do admin cấu hình.",
    steps: [
      "Chọn Thêm → Hồ sơ và xem thông tin hiện tại. Một số trường rỗng có thể không hiện ở chế độ xem.",
      "Chọn Edit profile để mở form; nhập First name, Last name, Department và các trường thành viên tùy chỉnh được cấp.",
      "Chọn loại dữ liệu tương ứng: date picker cho trường DATE, danh sách cho SELECT, checkbox cho BOOLEAN hoặc ô nhập cho text/number.",
      "Ở Profile photo, chọn tệp ảnh từ thiết bị. Kiểm tra preview trước khi lưu; ứng dụng xử lý ảnh rồi hiển thị trong form.",
      "Chọn Save để lưu và chờ hồ sơ tải lại; chọn Cancel để bỏ các thay đổi chưa lưu.",
    ],
    result: "Hồ sơ hiển thị các giá trị đã được lưu; trường bổ sung có thể chỉ hiện khi có giá trị hoặc đang ở chế độ Edit.",
    notes: ["Email đăng nhập/member ID có thể chỉ đọc và do tổ chức quản lý.", "Chọn ảnh bạn có quyền sử dụng. Nếu file không phải ảnh hợp lệ hoặc không đọc được, hãy chọn ảnh khác."],
    scenarios: [
      { title: "Không thấy trường sinh nhật/phòng ban hoặc trường khác", when: "Trường không hiện ở chế độ xem hoặc không có trong form Edit.", steps: ["Chọn Edit profile vì trường rỗng có thể bị ẩn khỏi phần xem.", "Nếu trường vẫn không có trong form, hỏi admin xem Member field đã tạo và được cho phép cập nhật chưa.", "Không tự tạo dữ liệu bằng cách dùng một trường có ý nghĩa khác."], expected: "Trường chỉ hiện ở nơi phù hợp với cấu hình và trạng thái có dữ liệu.", help: "Gửi tên field mong muốn và ảnh form Edit cho admin kiểm tra cấu hình member fields." },
      { title: "Ảnh không tải hoặc không được lưu", when: "Preview không xuất hiện hoặc sau Save ảnh cũ vẫn còn.", steps: ["Chọn tệp ảnh hợp lệ từ thiết bị và chờ preview hoàn tất.", "Nếu hiện lỗi, thử ảnh khác rồi chọn Save một lần.", "Sau khi lưu, tải lại Profile để xác nhận ảnh mới đã được tải từ server."], expected: "Ảnh hợp lệ được lưu trong hồ sơ; ảnh hỏng không thay đổi dữ liệu hiện tại.", help: "Nếu vẫn lỗi, gửi loại file/kích thước và thời gian thử để admin kiểm tra; không gửi ảnh riêng tư qua kênh không được phép." },
      { title: "Cập nhật ảnh 1200 × 800", when: "Ví dụ minh họa: bạn chọn một ảnh chân dung JPEG có kích thước 1200 × 800 pixel.", steps: ["Mở Edit profile → Profile photo và chọn ảnh từ thiết bị.", "Chờ preview; ứng dụng thu ảnh về kích thước dài nhất tối đa 512 pixel và mã hóa lại JPEG.", "Chọn Save, chờ thông báo lưu thành công rồi tải lại Profile để kiểm tra ảnh đại diện."], expected: "Ảnh mới xuất hiện sau khi lưu; kích thước preview dự kiến là 512 × 341 pixel." },
    ],
    imageAlt: "Profile editor with custom fields and profile-photo preview",
  }, {
    title: "Edit profile details and upload a photo", section: "Account", route: "/profile",
    purpose: "Update editable profile fields, custom member fields, and your profile photo.",
    prerequisites: "Sign in. Only fields the program allows members to edit can be changed; custom fields are configured by the administrator.",
    steps: [
      "Select More → Profile and review your current information. Some blank fields may be hidden in view mode.",
      "Select Edit profile to open the form; enter First name, Last name, Department, and any available custom fields.",
      "Use the matching input: a date picker for DATE, list for SELECT, checkbox for BOOLEAN, or text/number input.",
      "Under Profile photo, choose an image from your device. Check the preview before saving; the app processes the image and shows it in the form.",
      "Select Save and wait for the profile to reload; select Cancel to discard unsaved edits.",
    ],
    result: "The profile shows saved values; additional fields may appear only when populated or while editing.",
    notes: ["Login email/member ID may be read-only and managed by your organization.", "Choose an image you have permission to use. If a file is not a readable image, choose another one."],
    scenarios: [
      { title: "A birthday/department/custom field is missing", when: "A field is absent in view mode or does not appear in Edit.", steps: ["Select Edit profile because a blank value may be hidden in view mode.", "If the field is still absent from the form, ask the administrator whether the Member field exists and is editable by members.", "Do not put the value into a different field with another meaning."], expected: "A field appears only where its configuration and value allow it.", help: "Send the intended field name and a screenshot of Edit to the administrator to check member-field settings." },
      { title: "The photo does not upload or save", when: "No preview appears or the old photo remains after Save.", steps: ["Choose a supported image file and wait for the preview.", "If an error appears, try another image and select Save once.", "After saving, reload Profile to confirm the new image was fetched from the server."], expected: "A valid photo is saved; an unreadable image does not replace the current profile data.", help: "If it still fails, share the file type/size and attempt time with an administrator; do not send a private photo over an unauthorized channel." },
      { title: "Update a 1200 × 800 profile photo", when: "Illustrative example: you choose a portrait JPEG image that is 1200 × 800 pixels.", steps: ["Open Edit profile → Profile photo and select the image from your device.", "Wait for the preview; the app resizes the longest side to at most 512 pixels and re-encodes it as JPEG.", "Select Save, wait for success, then reload Profile to check the avatar."], expected: "The new photo appears after saving; its expected preview dimensions are 512 × 341 pixels." },
    ],
    imageAlt: "Profile editor with custom fields and photo preview",
  }),

  // screenshot target: Profile preferences with locale selector, light/dark/auto choices and each notification channel toggle.
  article("how-personal-settings", 1460, "profile", {
    title: "Đổi ngôn ngữ, giao diện và kênh thông báo", section: "Tài khoản", route: "/profile",
    purpose: "Cá nhân hóa ngôn ngữ/giao diện và chọn kênh bên ngoài mà bạn muốn nhận thông báo nếu chương trình hỗ trợ.",
    prerequisites: "Ngôn ngữ và theme có thể chỉnh trên Profile; tùy chọn kênh thông báo cần đăng nhập.",
    steps: [
      "Chọn Thêm → Hồ sơ và cuộn tới Preferences.",
      "Ở Language, chọn English hoặc Tiếng Việt. Giao diện đổi theo lựa chọn; nếu trang chưa đổi hoàn toàn, tải lại sau khi lưu cài đặt.",
      "Ở Theme, chọn Light, Dark hoặc Auto để đổi cách hiển thị trên trình duyệt hiện tại.",
      "Nếu đã đăng nhập, tìm Notification preferences và bật/tắt các kênh Email, SMS, Push hoặc In-app đang được cung cấp.",
      "Đợi trạng thái switch phản hồi rồi rời và quay lại Profile để kiểm tra cài đặt đã được tải lại.",
    ],
    result: "Giao diện hiển thị theo locale/theme đã chọn; kênh opted-in lưu lựa chọn nhận thông báo tương ứng.",
    notes: ["Tắt Email/SMS/Push không đồng nghĩa xóa thông báo trong app; quản lý đã đọc riêng ở Notifications.", "Một kênh có thể không được gửi nếu tổ chức chưa tích hợp/cấu hình kênh đó."],
    scenarios: [
      { title: "Đổi ngôn ngữ, giao diện và kênh Email", when: "Ví dụ minh họa: Profile đang dùng English, giao diện tối, Email bật và In-app bật.", steps: ["Trong Preferences, chọn Tiếng Việt; ngôn ngữ được áp dụng ngay.", "Chọn Light để đổi giao diện của trình duyệt hiện tại.", "Tắt Email và giữ In-app bật; chờ thông báo đã lưu rồi rời/quay lại Profile để kiểm tra."], expected: "Giao diện chuyển sang Tiếng Việt/sáng; Email tắt nhưng thông báo trong ứng dụng vẫn được giữ và xem riêng ở Notifications." },
      { title: "Không có Notification preferences", when: "Các công tắc kênh không xuất hiện.", steps: ["Xác nhận đang đăng nhập và Profile đã tải xong.", "Nếu vẫn vắng, hỏi admin xem cài đặt preference/kênh đã được bật cho chương trình chưa."], expected: "Chỉ cài đặt có sẵn cho thành viên mới hiện công tắc.", help: "Không có công tắc không chứng minh một thông báo in-app chưa được tạo; kiểm tra trang Notifications." },
      { title: "Ngôn ngữ hoặc theme quay lại", when: "Sau điều hướng, giao diện không giống lựa chọn vừa chọn.", steps: ["Mở lại Profile để đọc giá trị hiện tại.", "Chọn lại locale/theme và chờ trang cập nhật.", "Nếu theme vẫn cũ trên thiết bị, tải lại trang; nếu locale không lưu, báo admin/support."], expected: "Bạn xác nhận setting hiện tại thay vì dựa vào nhãn vừa bấm.", help: "Gửi loại trình duyệt, lựa chọn và ảnh trước/sau cho support; không cần gửi thông tin đăng nhập." },
    ],
    imageAlt: "Profile language, theme, and notification channel preferences",
  }, {
    title: "Change language, theme, and notification channels", section: "Account", route: "/profile",
    purpose: "Personalize language/theme and choose external notification channels you want to receive when supported by the program.",
    prerequisites: "Language and theme are available in Profile; notification-channel preferences require sign-in.",
    steps: [
      "Select More → Profile and scroll to Preferences.",
      "Under Language, select English or Tiếng Việt. The interface changes to that locale; if a page does not fully update, reload after the setting is applied.",
      "Under Theme, select Light, Dark, or Auto for the current browser display.",
      "When signed in, find Notification preferences and toggle the available Email, SMS, Push, or In-app channels.",
      "Wait for the switch to respond, then leave and reopen Profile to confirm the preference reloads.",
    ],
    result: "The interface uses the selected locale/theme; opted-in channels store your preference for those notification methods.",
    notes: ["Turning off Email/SMS/Push does not delete in-app notifications; manage read status separately in Notifications.", "A channel may not send messages if the organization has not integrated/configured it."],
    scenarios: [
      { title: "Change language, theme, and Email channel", when: "Illustrative example: Profile currently uses English and a dark theme, with Email and In-app enabled.", steps: ["Under Preferences, select Tiếng Việt; the language applies immediately.", "Select Light to change the current browser's theme.", "Turn Email off and leave In-app on; wait for the saved notice, then leave and reopen Profile to confirm."], expected: "The interface changes to Vietnamese/light; Email is off while in-app notifications remain available in Notifications." },
      { title: "Notification preferences are missing", when: "The channel toggles are not displayed.", steps: ["Confirm you are signed in and Profile finished loading.", "If still absent, ask the administrator whether preferences/channels are enabled for the program."], expected: "Only settings available to members show a toggle.", help: "Missing toggles do not prove an in-app notification was not created; check Notifications." },
      { title: "Language or theme reverted", when: "After navigation, the interface does not match your previous selection.", steps: ["Reopen Profile and check the current setting.", "Select the locale/theme again and wait for the page to update.", "If theme still looks old on the device, reload. If locale does not persist, contact support."], expected: "You confirm the active setting instead of relying on the label you last clicked.", help: "Share browser type, setting, and before/after screenshots with support; never send sign-in credentials." },
    ],
    imageAlt: "Profile language, theme, and notification preference controls",
  }),

  // screenshot target: Profile's Export my data action and a sanitized download result; do not capture actual personal data.
  article("how-export-member-data", 1480, "profile", {
    title: "Yêu cầu xuất bản sao dữ liệu cá nhân", section: "Tài khoản", route: "/profile",
    purpose: "Tạo yêu cầu tải bản sao dữ liệu liên quan tới tài khoản thành viên của bạn.",
    prerequisites: "Đăng nhập đúng tài khoản cần xuất; trình duyệt cần cho phép mở/tải file nếu hệ thống trả về liên kết tải.",
    steps: [
      "Chọn Thêm → Hồ sơ bằng tài khoản của chính bạn.",
      "Chọn Export my data và chờ trạng thái xử lý hoàn tất.",
      "Nếu trình duyệt mở tab mới hoặc bắt đầu tải file, chỉ lưu file ở thiết bị/tài khoản lưu trữ được tổ chức cho phép.",
      "Không gửi file chứa dữ liệu cá nhân vào nhóm chat công khai; chỉ chia sẻ theo quy trình bảo mật của tổ chức.",
      "Nếu không có file/link, ghi lại thời điểm và thông báo hiển thị rồi liên hệ quản trị viên/support.",
    ],
    result: "Ứng dụng trả về một liên kết/file xuất nếu yêu cầu được xử lý; đây là bản sao dữ liệu, không chỉnh sửa hồ sơ hiện tại.",
    notes: ["Chỉ export dữ liệu của tài khoản đã đăng nhập.", "Nếu cửa sổ bật lên bị chặn, cho phép pop-up cho website tin cậy rồi yêu cầu export lại khi chưa có kết quả trước đó."],
    scenarios: [
      { title: "Gửi yêu cầu xuất dữ liệu lúc 14:30", when: "Ví dụ minh họa: ngày 07/12/2026 lúc 14:30 bạn muốn tải bản sao dữ liệu cho tài khoản đang đăng nhập.", steps: ["Mở Thêm → Hồ sơ và kiểm tra email trên Profile là tài khoản cần xuất.", "Chọn Export my data; cho phép tab tải xuống nếu trình duyệt hỏi.", "Kiểm tra tab mới và Downloads để tìm file/liên kết; lưu ở nơi riêng tư được tổ chức cho phép."], expected: "Yêu cầu chỉ lấy dữ liệu của tài khoản hiện tại và không thay đổi hồ sơ; chỉ chia sẻ file qua kênh bảo mật." },
      { title: "Nút đang xử lý nhưng không thấy file", when: "Export my data quay hoặc không có tab/download mới.", steps: ["Kiểm tra danh sách tải xuống và tab mới của trình duyệt.", "Kiểm tra pop-up/download có bị trình duyệt chặn không.", "Nếu vẫn không có kết quả, không bấm liên tục; gửi thời gian yêu cầu cho support."], expected: "Bạn xác nhận file/link đã được trình duyệt nhận trước khi tạo yêu cầu khác.", help: "Admin/support có thể kiểm tra trạng thái GDPR export; không gửi nội dung file trừ khi được yêu cầu qua kênh bảo mật." },
      { title: "Bạn đang đăng nhập nhầm tài khoản", when: "Cần xuất dữ liệu cho account khác.", steps: ["Dừng trước khi chọn Export my data.", "Đăng xuất tài khoản hiện tại rồi đăng nhập đúng thành viên.", "Xác nhận email/member ID trên Profile trước khi tạo export."], expected: "Bản xuất gắn với đúng member account.", help: "Không dùng tài khoản admin để lấy bản export cá nhân của member khác." },
    ],
    imageAlt: "Export my data action on a member Profile",
  }, {
    title: "Request a copy of your member data", section: "Account", route: "/profile",
    purpose: "Request a downloadable copy of the data associated with your member account.",
    prerequisites: "Sign in to the account whose data you want to export. The browser must allow a download/new tab if the app returns a download link.",
    steps: [
      "Select More → Profile while signed in to your own account.",
      "Select Export my data and wait for processing to finish.",
      "If the browser opens a tab or downloads a file, store it only on a device/storage location approved by your organization.",
      "Do not share a file containing personal data in a public chat; use your organization's secure process.",
      "If there is no file/link, record the time and displayed message and contact an administrator/support.",
    ],
    result: "The app returns a download link/file if the request succeeds; it is a copy and does not edit your profile.",
    notes: ["Only data for the signed-in account is exported.", "If a pop-up is blocked, allow pop-ups for the trusted site and retry only when no previous result is available."],
    scenarios: [
      { title: "Request a data export at 14:30", when: "Illustrative example: on 7 Dec 2026 at 14:30, you want a copy for the account currently signed in.", steps: ["Open More → Profile and confirm the displayed email is the account to export.", "Select Export my data; allow a download/new tab if the browser asks.", "Check the new tab and Downloads for a file/link; store it in a private location approved by your organization."], expected: "The request covers the signed-in account and does not edit its profile; share the file only through an approved secure channel." },
      { title: "The button processed but no file appeared", when: "Export my data spins or no new tab/download appears.", steps: ["Check browser downloads and new tabs.", "Check whether the browser blocked a pop-up/download.", "If there is still no result, avoid repeated clicks and send the request time to support."], expected: "You check whether the browser received the file/link before making another request.", help: "An administrator/support agent can check GDPR export status; do not send the file contents unless asked through a secure channel." },
      { title: "You are signed in to the wrong account", when: "You need to export data for another account.", steps: ["Stop before selecting Export my data.", "Log out and sign in as the correct member.", "Confirm the email/member ID on Profile before requesting the export."], expected: "The export is associated with the intended member account.", help: "Do not use an administrator account to export another member's personal data." },
    ],
    imageAlt: "Export my data action on member Profile",
  }),
];

// Rule Book V2: keep built-in guide templates aligned with current flows.
const v2CustomerProcedures = {
  "how-point-balances-expiry": {
    "vi": {
      "title": "Số dư và hạn dùng",
      "section": "Credit Program V2",
      "route": "/",
      "purpose": "Xem điểm P/R hiện có, từng batch P theo ngày hết hạn, allowance Give và tổng dashboard theo khoảng thời gian đang chọn.",
      "steps": [
        "Home hiển thị số dư P và R riêng; đổi bộ lọc thời gian để xem dashboard của kỳ khác.",
        "Mở Points → chi tiết batch để xem số điểm còn lại và ngày hết hạn của từng lần Seed P. Ngày/giờ batch hiển thị theo giờ Việt Nam (UTC+7).",
        "Give P ở chế độ Automatic và Redeem P sẽ lấy batch hết hạn sớm nhất trước; ở Give, bạn cũng có thể chọn riêng một batch.",
        "Allowance còn lại là giới hạn Give trong kỳ, không phải số điểm cộng thêm. Điểm đang chờ claim chỉ dùng được sau khi claim thành công."
      ],
      "result": "Bạn đối chiếu được số dư từng ví với batch sắp hết hạn, allowance và lịch sử; mỗi lần Seed P giữ ngày hết hạn riêng.",
      "notes": ["Hạn dùng gắn với từng batch, không phải một ngày chung cho toàn ví P.", "Allowance không phải điểm trong ví; Give vẫn cần đủ số dư sở hữu."],
      "scenarios": [
        { title: "Một giao dịch dùng nhiều batch P", when: "Ví dụ minh họa, không phải cấu hình mặc định: ngày 10/12/2026, batch A còn 30 P và hết hạn 15/12; batch B còn 70 P và hết hạn 31/01/2027. Bạn cần dùng 40 P.", steps: ["Mở chi tiết để kiểm tra số còn lại và hạn của từng batch.", "Chọn Automatic trong Give, hoặc redeem reward bằng P; hệ thống lấy 30 P từ batch gần hạn rồi 10 P từ batch tiếp theo.", "Sau giao dịch, kiểm tra batch A còn 0 và batch B còn 60 trong Points/Transactions."], expected: "Tổng số dư giảm 40 P; hệ thống dùng điểm sắp hết hạn trước và ngày hiển thị theo UTC+7." }
      ]
    },
    "en": {
      "title": "Balances and expiry",
      "section": "Credit Program V2",
      "route": "/",
      "purpose": "Review current P/R balances, each P batch by expiry date, Give allowance, and dashboard totals for the selected time period.",
      "steps": [
        "Home shows P and R balances separately; change the time filter to view another dashboard period.",
        "Open Points → batch details to see the remaining amount and expiry for each P Seed. Batch times display in Vietnam time (UTC+7).",
        "Automatic Give and Redeem from P consume the earliest-expiring batch first; Give also lets you choose one batch explicitly.",
        "Remaining allowance is a period Give limit, not extra points in your wallet. Points waiting to be claimed are usable only after a successful claim."
      ],
      "result": "Compare each wallet balance with its expiring batches, allowance, and history; every P Seed retains its own expiry date.",
      "notes": ["Expiry belongs to each batch, not one shared date for the whole P wallet.", "Allowance is not wallet balance; Give still requires enough owned points."],
      "scenarios": [
        { title: "One transaction uses multiple P batches", when: "Illustrative example, not a default configuration: on 10 Dec 2026, Batch A has 30 P left and expires 15 Dec; Batch B has 70 P and expires 31 Jan 2027. You need to spend 40 P.", steps: ["Open batch details to check each remaining amount and expiry.", "Select Automatic for Give, or redeem a reward with P; the system uses 30 P from the nearer expiry, then 10 P from the next batch.", "After the transaction, check that Batch A has 0 and Batch B has 60 in Points/Transactions."], expected: "The balance falls by 40 P; points with the earlier expiry are consumed first, and dates display in UTC+7." }
      ]
    }
  },
  "how-give-recognition": {
    "vi": {
      "title": "Give recognition",
      "section": "Credit Program V2",
      "route": "/credits",
      "purpose": "Gửi recognition từ ví P hoặc R của bạn sang ví R của đồng nghiệp; xem trước tỷ lệ, số điểm, lô P và giới hạn trước khi xác nhận.",
      "steps": [
        "Mở Points → Give Recognition; chọn nguồn P hoặc R và người nhận trong danh sách đồng nghiệp. Tìm theo tên, email hoặc phòng ban.",
        "Đích nhận là R; Rule Book V2 dùng tỷ lệ P→R và R→R là 1:1. Kiểm tra tỷ lệ hiển thị cho nguồn đã chọn.",
        "Với nguồn P, Automatic · earliest expiry first được chọn sẵn; hoặc chọn một batch cụ thể để chỉ dùng điểm từ batch đó.",
        "Nhập số điểm nguyên, lời nhắn chung/riêng và category nếu cần. Tổng Give phải nằm trong cả số dư sở hữu và allowance còn lại nếu ví có allowance.",
        "Xem tổng nguồn, số người nhận, batch preview và hạn mức; xác nhận rồi kiểm tra activity/giao dịch gửi và nhận."
      ],
      "result": "Give trừ điểm khỏi ví sở hữu và trừ allowance nếu được cấu hình; người nhận nhận R theo tỷ lệ hiển thị. Giao dịch được ghi cho cả người gửi và người nhận.",
      "notes": ["Allowance là hạn mức chi trong kỳ, không phải một ví điểm riêng hoặc điểm được cộng vào balance.", "Chọn batch cụ thể chỉ cho phép dùng batch đó. Hạn mức theo cặp/năm và yêu cầu lời nhắn vẫn có thể chặn thao tác."],
      "scenarios": [
        { title: "Gửi 30 P theo hạn batch", when: "Ví dụ minh họa, không phải cấu hình mặc định: ngày 10/12/2026 có 100 P sở hữu và allowance còn 50 P. Batch A còn 20 P, hết hạn 15/12; batch B còn 80 P, hết hạn 31/01/2027. Bạn gửi 30 P cho một đồng nghiệp.", steps: ["Giữ Automatic · earliest expiry first; preview cho thấy 20 P từ A và 10 P từ B.", "Xác nhận người nhận và tỷ lệ P→R là 1:1.", "Sau khi gửi, hệ thống trừ 30 P khỏi balance và 30 khỏi allowance; A còn 0, B còn 70.", "Mở Points → Activity hoặc Transactions để xác nhận người nhận được cộng 30 R."], expected: "Balance P còn 70, allowance còn 20 và đồng nghiệp nhận 30 R; thời gian batch theo UTC+7." },
        { title: "Allowance hoặc batch riêng không đủ", when: "Ví dụ minh họa: ví P có 100 P nhưng allowance còn 20 P; bạn nhập 25 P. Hoặc bạn chọn batch chỉ còn 20 P rồi nhập 25 P.", steps: ["Đọc lý do khóa cùng Available source và batch preview.", "Nếu allowance thiếu, giảm xuống tối đa 20 P hoặc làm theo kỳ allowance của tổ chức.", "Nếu chỉ batch đã chọn thiếu, chọn Automatic để dùng nhiều batch hoặc giảm số điểm xuống mức batch đó còn lại.", "Gửi sau khi số dư, allowance, batch và giới hạn khác đều hợp lệ."], expected: "Hệ thống chặn khi vượt allowance hoặc batch đã chọn; Automatic vẫn không vượt allowance." },
        { title: "Không tìm thấy đồng nghiệp cần gửi", when: "Tên người nhận không xuất hiện trong danh sách Give Recognition.", steps: ["Tìm theo tên, email hoặc phòng ban; thử từ khóa ngắn hơn.", "Kiểm tra các kết quả và trang danh sách hiện tại.", "Nếu vẫn không thấy, hỏi quản trị viên xem thành viên đang hoạt động và thuộc chương trình này không."], expected: "Chỉ người nhận có trong danh sách mới được chọn; kiểm tra danh tính trước khi gửi.", help: "Không chọn người cùng tên nếu chưa xác nhận email hoặc phòng ban." }
      ]
    },
    "en": {
      "title": "Give recognition",
      "section": "Credit Program V2",
      "route": "/credits",
      "purpose": "Send recognition from your P or R wallet to a colleague's R wallet; review the ratio, points, P batch, and limits before confirming.",
      "steps": [
        "Open Points → Give Recognition; choose P or R as the source and select a colleague from the list. Search by name, email, or department.",
        "The destination is R; under Rule Book V2, P→R and R→R use a 1:1 ratio. Check the ratio shown for the selected source.",
        "For P, Automatic · earliest expiry first is selected by default; or choose one batch to spend only from it.",
        "Enter a whole-point amount and any shared/individual message or category. The Give total must fit both owned balance and remaining allowance, if configured.",
        "Review the source total, recipients, batch preview, and limits; confirm and check sent/received activity."
      ],
      "result": "Give deducts from the owned wallet and any configured allowance; the recipient receives R at the displayed ratio. Transactions are recorded for both sender and recipient.",
      "notes": ["Allowance is a period spending cap, not a separate point wallet or extra balance.", "Choosing one batch allows spending only from that batch. Pair/yearly limits and a required message can also block the action."],
      "scenarios": [
        { title: "Send 30 P by batch expiry", when: "Illustrative example, not a default configuration: on 10 Dec 2026 you have 100 owned P and 50 P of allowance remaining. Batch A has 20 P and expires 15 Dec; Batch B has 80 P and expires 31 Jan 2027. You send 30 P to a colleague.", steps: ["Keep Automatic · earliest expiry first selected; the preview shows 20 P from A and 10 P from B.", "Confirm the recipient and the 1:1 P→R ratio.", "After sending, the system deducts 30 P from balance and 30 from allowance; A has 0 and B has 70.", "Open Points → Activity or Transactions to confirm the colleague received 30 R."], expected: "P balance is 70, allowance remaining is 20, and the colleague receives 30 R; batch times display in UTC+7." },
        { title: "Allowance or selected batch is too small", when: "Illustrative example: the P wallet has 100 P but only 20 P of allowance remains; you enter 25 P. Or you select a batch with 20 P and enter 25 P.", steps: ["Read the disabled-action reason, Available source, and batch preview.", "If allowance is short, reduce the amount to 20 P or less or follow your organization's allowance cycle.", "If the selected batch is short, choose Automatic to use multiple batches or reduce the amount to its remaining balance.", "Send only after balance, allowance, batch, and other limits are valid."], expected: "The system blocks amounts over the allowance or selected batch; Automatic still cannot exceed the allowance." },
        { title: "A colleague is missing", when: "The recipient does not appear in Give Recognition.", steps: ["Search by name, email, or department; try a shorter term.", "Check the displayed results and current page.", "If the colleague is still missing, ask an administrator whether the member is active and belongs to this program."], expected: "Only listed colleagues can be selected; confirm their identity before sending.", help: "Do not select someone with the same name without checking their email or department." }
      ]
    }
  },
  "how-redeem-reward": {
    "vi": {
      "title": "Collection, Redeem và Use",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Đổi reward bằng đúng giá credit và điều kiện đang hiển thị; lịch ngày nhận xác định khi nào bạn có thể đánh dấu đã sử dụng.",
      "steps": [
        "Mở Rewards, chọn reward và đọc giá, tồn kho, điều kiện, hướng dẫn nhận và ngày nhận dự kiến.",
        "Reward không phải cash có thể dùng P, R hoặc chia hai ví nếu tùy chọn xuất hiện; tổng phải bằng đúng giá. Cash chỉ thanh toán bằng P.",
        "Với cash, kiểm tra giá trị tiền tính theo giá trị credit hiện hành và số P tối thiểu; nếu báo giá đổi trước khi xác nhận, kiểm tra lại.",
        "Xác nhận Redeem để trừ điểm. Mở My redeemed rewards để đọc ngày nhận và theo dõi reward trong Active.",
        "Từ ngày nhận theo múi giờ chương trình, đánh dấu đã sử dụng sau khi dùng reward. Voucher được gán mã coupon riêng và có thể yêu cầu giá trị đơn hàng/kênh.",
        "Reward cash không tự chuyển tiền; theo hướng dẫn nhận trên reward hoặc hỏi HR."
      ],
      "result": "Redeem ghi nhận khoản trừ điểm và ngày nhận; thao tác đánh dấu đã sử dụng là bước riêng, sau đó reward chuyển từ Active sang History.",
      "notes": ["Wishlist không giữ hàng/coupon và không trừ điểm.", "Ngày nhận không có nghĩa reward đã giao hoặc cash đã được thanh toán.", "Reward cash chỉ nhận P; reward thường có thể có lựa chọn ví khác."],
      "scenarios": [
        { title: "Chia một giá reward giữa hai ví", when: "Ví dụ minh họa: reward không phải cash có giá 150 credit; bạn có 90 P và 60 R.", steps: ["Nếu form cho chia ví, nhập 90 P và 60 R.", "Kiểm tra 90 + 60 đúng bằng giá 150 rồi xác nhận.", "Trong Transactions có thể thấy khoản trừ 90 P và khoản trừ 60 R; trong My redeemed rewards vẫn có một reward."], expected: "Tổng điểm trừ đúng bằng 150; hai dòng khoản trừ không phải hai reward." },
        { title: "Ngày nhận khóa nút sử dụng", when: "Ví dụ minh họa: redeem ngày 03/12/2026 và lịch chương trình hiển thị ngày nhận tiếp theo 15/12/2026.", steps: ["Mở My redeemed rewards → Active và đọc Receipt date.", "Trước ngày 15/12, nút Mark as used chưa khả dụng; không redeem lại.", "Từ 15/12 theo múi giờ chương trình, nhấn Mark as used khi đã sử dụng reward.", "Mở History để xác nhận trạng thái Used."], expected: "Ngày nhận là mốc sớm nhất để sử dụng; trạng thái Used được ghi riêng sau đó." },
        { title: "Định giá reward cash", when: "Ví dụ giả định để minh họa: giá trị 1 P là 1.000 VND; reward cash giá 50 P, ngưỡng cấu hình là 20 P.", steps: ["Đối chiếu giá trị hiển thị 50.000 VND và ngưỡng 20 P.", "Chọn P; R hoặc chia P/R không được chấp nhận cho cash.", "Nếu giá trị credit vừa đổi, tải lại báo giá và kiểm tra trước khi xác nhận.", "Theo hướng dẫn của reward hoặc hỏi HR về cách nhận tiền."], expected: "Hệ thống ghi nhận giá trị theo cấu hình hiện hành, nhưng không tự chuyển tiền vào tài khoản thành viên." },
        { title: "Mã voucher riêng cho lần Redeem", when: "Ví dụ voucher có ngày nhận 15/12/2026, tối thiểu đơn hàng 200.000 VND và chỉ dùng qua kênh IN_APP (trong ứng dụng).", steps: ["Sau Redeem, mở My redeemed rewards và sao chép mã được gán riêng cho lần đổi này.", "Từ ngày nhận, nhập đơn hàng ít nhất 200.000 VND và chọn IN_APP nếu form yêu cầu.", "Nhấn Mark as used một lần; kiểm tra hạn mã và điều kiện nếu nút chưa khả dụng."], expected: "Mỗi redemption nhận mã coupon riêng; sau khi dùng, reward được lưu trong History và không thể dùng lại." }
      ]
    },
    "en": {
      "title": "Collection, Redeem and Use",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Redeem a reward at its displayed credit price and conditions; the receipt date determines when you can mark it as used.",
      "steps": [
        "Open Rewards, choose a reward, and read its price, stock, eligibility, receipt instructions, and expected receipt date.",
        "A non-cash reward may use P, R, or a split when that option is shown; the total must equal the exact price. Cash accepts P only.",
        "For cash, review the money value calculated from the current credit value and the minimum P requirement; review again if the quote changes before confirmation.",
        "Confirm Redeem to deduct points. Open My redeemed rewards to read the receipt date and find the item under Active.",
        "From the receipt date in the program timezone, mark the reward as used after using it. A Voucher gets a private coupon code and may require a purchase amount/channel.",
        "Cash rewards do not transfer money automatically; follow the receipt instructions or ask HR."
      ],
      "result": "Redeem records the point deduction and receipt date; marking an item as used is a separate action that moves it from Active to History.",
      "notes": ["Wishlist does not reserve stock/coupons or deduct points.", "The receipt date does not mean the reward has been delivered or cash has been paid.", "Cash rewards accept P only; regular rewards may offer other wallet choices."],
      "scenarios": [
        { title: "Split one reward price across two wallets", when: "Illustrative example: a non-cash reward costs 150 credits; you have 90 P and 60 R.", steps: ["If split payment is offered, enter 90 P and 60 R.", "Check that 90 + 60 equals the 150 price, then confirm.", "Transactions may show a 90 P deduction and a 60 R deduction; My redeemed rewards still shows one reward."], expected: "The total deduction is 150; two deduction rows do not mean two rewards." },
        { title: "Receipt date gates Use", when: "Illustrative example: you redeem on 3 Dec 2026 and the program schedule shows the next receipt date as 15 Dec 2026.", steps: ["Open My redeemed rewards → Active and read Receipt date.", "Before 15 Dec, Mark as used is unavailable; do not redeem again.", "On or after 15 Dec in the program timezone, select Mark as used after using the reward.", "Open History to confirm Used status."], expected: "The receipt date is the earliest use date; Used is recorded separately afterward." },
        { title: "Cash reward valuation", when: "Illustrative assumption: 1 P is valued at VND 1,000; a cash reward costs 50 P and has a configured minimum of 20 P.", steps: ["Compare the displayed VND 50,000 value and 20 P minimum.", "Choose P; R or a P/R split is not accepted for cash.", "If the credit value has just changed, refresh the quote and review it before confirming.", "Follow the reward instructions or ask HR how the money is received."], expected: "The system records value under the current configuration but does not transfer money to the member's bank account." },
        { title: "Private voucher code for a redemption", when: "Example voucher: receipt date 15 Dec 2026, minimum purchase VND 200,000, and IN_APP channel only.", steps: ["After Redeem, open My redeemed rewards and copy the code assigned to this redemption.", "From the receipt date, enter an order of at least VND 200,000 and choose IN_APP if requested.", "Select Mark as used once; check the code expiry and conditions if the action is unavailable."], expected: "Each redemption receives its own coupon code; after use, the reward stays in History and cannot be used again." }
      ]
    }
  },
  "how-rewarded-fulfillment": {
    "vi": {
      "title": "Theo dõi ngày nhận và sử dụng reward",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Theo dõi reward đã redeem, ngày nhận, điều kiện sử dụng và lịch sử sau khi đánh dấu đã sử dụng.",
      "steps": [
        "Mở Rewards → My redeemed rewards và chọn Active để xem reward đang chờ nhận hoặc sử dụng.",
        "Đọc reward name, khoản điểm đã trừ, ngày Redeem, Receipt date và hướng dẫn nhận trên reward.",
        "Nếu ngày nhận còn ở phía trước, chờ tới ngày đó theo múi giờ chương trình; nút Mark as used chưa khả dụng trước mốc này.",
        "Với Voucher, sao chép mã được gán riêng; nhập số tiền mua/kênh nếu yêu cầu, rồi đánh dấu đã sử dụng sau khi dùng.",
        "Mở History và lọc Used hoặc Cancelled để xem trạng thái lưu lại. Nếu reward chờ xử lý ngoài ứng dụng, liên hệ người phụ trách thay vì redeem lần nữa."
      ],
      "result": "Active hiển thị reward chưa dùng và ngày có thể sử dụng; sau thao tác thành công, reward chuyển sang History với thời điểm đã dùng.",
      "notes": ["Ngày nhận cho phép bắt đầu sử dụng, không cam kết ngày giao hoặc thanh toán cash.", "Reward ở trạng thái chờ không có nghĩa thao tác Redeem thất bại; đừng tạo redemption trùng."],
      "scenarios": [
        { title: "Reward chưa đến ngày nhận", when: "Ví dụ minh họa: reward hiển thị Receipt date là 15/12/2026, hôm nay là 14/12/2026.", steps: ["Để reward trong Active và kiểm tra lại Receipt date theo múi giờ chương trình.", "Không nhấn lại Redeem; trước ngày nhận, Mark as used bị khóa.", "Từ 15/12, mở reward để đánh dấu đã sử dụng nếu đã dùng."], expected: "Reward vẫn có một redemption; ngày nhận mở khóa bước Use mà không tạo lần đổi thứ hai." },
        { title: "Voucher cần điều kiện trước khi đánh dấu đã dùng", when: "Voucher hiển thị mã riêng, hạn sử dụng 31/12/2026, đơn hàng tối thiểu 200.000 VND và kênh IN_APP (trong ứng dụng).", steps: ["Kiểm tra mã đang hoạt động và chưa hết hạn.", "Nhập giá trị đơn hàng tối thiểu 200.000 VND và chọn IN_APP nếu các trường xuất hiện.", "Nếu chưa thỏa điều kiện, hoàn tất thông tin đúng trước khi nhấn Mark as used; không chia sẻ mã riêng công khai.", "Sau khi thành công, kiểm tra reward trong History → Used."], expected: "Mã được dùng cho đúng redemption/member; trạng thái và thời điểm dùng được giữ trong History." }
      ]
    },
    "en": {
      "title": "Track a reward's receipt date and use",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Track redeemed rewards, receipt dates, use requirements, and history after marking a reward as used.",
      "steps": [
        "Open Rewards → My redeemed rewards and choose Active to see items waiting to be received or used.",
        "Read the reward name, points deducted, redemption date, Receipt date, and receipt instructions.",
        "If the receipt date is in the future, wait until that date in the program timezone; Mark as used is unavailable before then.",
        "For a Voucher, copy the code assigned to your redemption; enter a purchase amount/channel if requested, then mark it used after using it.",
        "Open History and filter Used or Cancelled to review the saved status. If off-app fulfillment is still pending, contact its owner instead of redeeming again."
      ],
      "result": "Active shows rewards not yet used and their use date; after a successful action, a reward moves to History with its use time.",
      "notes": ["The receipt date opens the use window; it does not promise delivery or cash payment.", "A pending reward does not mean Redeem failed; do not create a duplicate redemption."],
      "scenarios": [
        { title: "The reward's receipt date has not arrived", when: "Illustrative example: the reward shows a Receipt date of 15 Dec 2026 and today is 14 Dec 2026.", steps: ["Leave the reward in Active and check Receipt date in the program timezone.", "Do not submit Redeem again; Mark as used is unavailable before the receipt date.", "On or after 15 Dec, open the reward and mark it used if you have used it."], expected: "There is still one redemption; the receipt date opens Use without creating a second redemption." },
        { title: "A voucher needs its conditions before use", when: "A voucher shows a private code, expiry 31 Dec 2026, minimum purchase VND 200,000, and IN_APP channel.", steps: ["Check that the code is active and not expired.", "Enter a purchase amount of at least VND 200,000 and choose IN_APP if the fields are shown.", "If a condition is unmet, provide the correct details before selecting Mark as used; do not share the private code publicly.", "After success, check the reward under History → Used."], expected: "The code is used by the correct redemption/member; status and use time remain in History." }
      ]
    }
  },
  "how-browse-rewards-wishlist": {
    "vi": {
      "title": "Duyệt Rewards và lưu Wishlist",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Tìm reward theo danh mục, xem điều kiện đang áp dụng và lưu mục muốn xem lại trong Wishlist của trình duyệt.",
      "steps": [
        "Mở Rewards; dùng category chip và ô tìm kiếm để lọc tên, mô tả hoặc danh mục.",
        "Đọc tên, giá, tồn kho và nhãn Cash nếu có; mở chi tiết để xem mô tả, điều kiện, ví được chấp nhận và lịch nhận.",
        "Nhấn trái tim trên reward để thêm/bỏ khỏi Wishlist. Trái tim cạnh tiêu đề chuyển giữa xem tất cả và chỉ xem mục đã lưu.",
        "Wishlist được lưu trên trình duyệt hiện tại; tải trang ở trình duyệt khác có thể không thấy cùng danh sách.",
        "Wishlist không giữ tồn kho, coupon hoặc giá. Muốn đổi thưởng, mở chi tiết và hoàn tất bước Redeem riêng."
      ],
      "result": "Bạn có thể quay lại reward đã lưu, nhưng trước khi Redeem cần kiểm tra lại tồn kho, giá, điều kiện và loại ví.",
      "notes": ["Chỉ xác nhận Redeem mới trừ điểm.", "Reward bị ngừng/không còn khả dụng có thể bị bỏ khỏi Wishlist khi danh sách tải lại không kèm tìm kiếm."],
      "scenarios": [
        { title: "Reward đã lưu nhưng vừa hết hàng", when: "Ví dụ minh họa: bạn lưu reward giá 150 credit ngày 10/12; đến ngày 12/12, trang hiển thị Out of stock.", steps: ["Mở Wishlist và kiểm tra nhãn tồn kho hiện tại.", "Không coi việc đã lưu là giữ hàng hoặc giữ giá; mở chi tiết để xem có còn Redeem được không.", "Nếu chưa có hàng, bỏ khỏi Wishlist hoặc quay lại sau; chỉ xác nhận Redeem khi nút khả dụng và điều kiện hợp lệ."], expected: "Wishlist chỉ là lối tắt cá nhân; không phát sinh khoản trừ điểm hay giữ coupon." }
      ]
    },
    "en": {
      "title": "Browse Rewards and save a Wishlist",
      "section": "Credit Program V2",
      "route": "/rewards",
      "purpose": "Find rewards by category, review current eligibility, and save items to the browser's Wishlist for later.",
      "steps": [
        "Open Rewards; use category chips and search to filter by name, description, or category.",
        "Read the name, price, stock, and any Cash label; open details for description, eligibility, accepted wallets, and receipt schedule.",
        "Select a reward's heart to add/remove it from Wishlist. The heart beside the heading switches between all rewards and saved items only.",
        "Wishlist is saved in the current browser; another browser may not have the same list.",
        "Wishlist does not reserve stock, a coupon, or a price. To redeem, open the reward and complete the separate Redeem steps."
      ],
      "result": "You can return to saved rewards, but check stock, price, eligibility, and accepted wallet again before Redeem.",
      "notes": ["Only a confirmed Redeem deducts points.", "An inactive/unavailable reward may be removed from Wishlist when the list reloads without a search filter."],
      "scenarios": [
        { title: "A saved reward is now out of stock", when: "Illustrative example: you save a reward costing 150 credits on 10 Dec; on 12 Dec the page shows Out of stock.", steps: ["Open Wishlist and check its current stock label.", "Do not treat saving as reserving stock or price; open details to see whether Redeem is available.", "If stock is unavailable, remove it from Wishlist or check later; confirm Redeem only when the action and conditions are valid."], expected: "Wishlist is a personal shortcut; no points are deducted and no coupon is reserved." }
      ]
    }
  },
  "how-transaction-filters": {
    "vi": {
      "title": "Lịch sử giao dịch",
      "section": "Credit Program V2",
      "route": "/transactions",
      "purpose": "Lọc và đối chiếu điểm cộng/trừ theo từng ví; lịch sử giao dịch và trạng thái reward đã sử dụng là hai màn hình liên quan nhưng khác nhau.",
      "steps": [
        "Mở Thêm → Giao dịch; lọc thời gian, loại điểm và tăng/giảm để tìm giao dịch.",
        "Mở dòng để đọc người gửi/nhận, reward, lý do, thời điểm, số điểm và số dư sau khoản đó.",
        "Với Redeem chia P/R, tìm các khoản trừ cùng redemption/reward; tổng của chúng bằng giá reward.",
        "Để xem reward đã dùng chưa, mở Rewards → My redeemed rewards → Active hoặc History."
      ],
      "result": "Transactions giải thích số điểm thay đổi ở mỗi ví; Rewards History cho biết reward đã Used hay Cancelled.",
      "notes": ["Hai khoản trừ P/R thuộc một redemption không phải hai reward.", "Bộ lọc chỉ đổi các dòng hiển thị; không thay đổi số dư."],
      "scenarios": [
        { title: "Đối chiếu một reward thanh toán bằng hai ví", when: "Ví dụ minh họa: reward giá 150 được đổi bằng 90 P và 60 R.", steps: ["Lọc theo ngày Redeem và mở khoản trừ 90 P.", "Tìm khoản trừ 60 R cho cùng reward, rồi đọc số dư sau ở cả hai ví.", "Mở Rewards → My redeemed rewards để thấy một reward; xem Active/History để kiểm tra việc sử dụng."], expected: "Bạn khớp tổng 150 credit và không nhầm hai khoản trừ với hai lần Redeem." }
      ]
    },
    "en": {
      "title": "Transaction history",
      "section": "Credit Program V2",
      "route": "/transactions",
      "purpose": "Filter and reconcile credits added or deducted from each wallet; transaction history and reward-used status are related but separate views.",
      "steps": [
        "Open More → Transactions and filter by time, point type, and credit/debit to find a transaction.",
        "Expand a row to read sender/recipient, reward, reason, time, amount, and balance after that entry.",
        "For a P/R split Redeem, find the deductions for the same redemption/reward; their total equals the reward price.",
        "To check whether a reward was used, open Rewards → My redeemed rewards → Active or History."
      ],
      "result": "Transactions explain each wallet balance change; Rewards History shows whether a reward is Used or Cancelled.",
      "notes": ["Two P/R deductions for one redemption are not two rewards.", "Filters change which rows are shown, not your balance."],
      "scenarios": [
        { title: "Reconcile a reward paid from two wallets", when: "Illustrative example: a reward costing 150 was redeemed with 90 P and 60 R.", steps: ["Filter to the redemption date and open the 90 P deduction.", "Find the 60 R deduction for the same reward and read the resulting balances in both wallets.", "Open Rewards → My redeemed rewards to see one reward; check Active/History for use status."], expected: "You match the 150-credit total without mistaking two deductions for two Redeems." }
      ]
    }
  }
};
for (const item of customerGuideExpanded) if (item.slug in v2CustomerProcedures) item.content = v2CustomerProcedures[item.slug as keyof typeof v2CustomerProcedures];
for (let index = customerGuideExpanded.length - 1; index >= 0; index--) if (/^how-(project|submit-exchange|track-exchange)/.test(customerGuideExpanded[index]!.slug)) customerGuideExpanded.splice(index, 1);
