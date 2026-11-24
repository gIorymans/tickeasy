import type { LegalContent } from "./types";

/**
 * Terms of use. Rules come from docs/02-business (account-authorization, booking-reservation,
 * checkin and pricing-fee); change those documents first when a rule changes.
 */
export const TERMS_OF_USE: LegalContent = {
  vi: {
    code: "TKE-TOS",
    title: "Điều khoản sử dụng",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "Các quy định khi bạn tạo tài khoản, đặt vé và sử dụng vé trên Tickeasy. Bạn cần chấp thuận điều khoản này khi đăng ký và khi thanh toán.",
    sections: [
      {
        id: "gioi-thieu",
        title: "Giới thiệu và chấp thuận",
        blocks: [
          { type: "p", text: "Tickeasy là nền tảng bán vé sự kiện trực tuyến. Sự kiện do ban tổ chức (BTC) tổ chức; Tickeasy cung cấp nền tảng để BTC đăng sự kiện và bán vé, để bạn đặt, thanh toán, nhận và sử dụng vé." },
          { type: "p", text: "Khi tạo tài khoản hoặc đặt vé, bạn xác nhận đã đọc và đồng ý với điều khoản này cùng Chính sách dữ liệu cá nhân và Chính sách hoàn vé chung. Hệ thống lưu phiên bản và thời điểm bạn chấp thuận." },
        ],
      },
      {
        id: "tai-khoan",
        title: "Tài khoản",
        blocks: [
          { type: "p", text: "Tài khoản được định danh bằng email đã xác thực; mỗi email chỉ thuộc một tài khoản. Bạn đăng ký và đăng nhập bằng email với mật khẩu hoặc bằng Google." },
          { type: "p", text: "Đăng ký bằng email chỉ có hiệu lực sau khi bạn xác thực mã OTP gửi qua email. Email của tài khoản Google được xem là đã xác thực." },
          { type: "p", text: "Số điện thoại chỉ dùng để liên hệ hoặc xác thực nghiệp vụ, không dùng để đăng ký hay đăng nhập." },
          { type: "p", text: "Bạn chịu trách nhiệm giữ bí mật thông tin đăng nhập. Khi đổi hoặc đặt lại mật khẩu, các phiên đăng nhập khác của bạn bị thu hồi." },
        ],
      },
      {
        id: "dat-ve",
        title: "Đặt vé và thanh toán",
        blocks: [
          { type: "p", text: "Tickeasy không hỗ trợ mua vé dưới dạng khách. Bạn cần đăng nhập trước khi giữ chỗ và thanh toán." },
          { type: "p", text: "Bạn chọn rõ suất diễn khi mua vé. Sau khi bạn chọn ghế hoặc số lượng vé, hệ thống giữ chỗ trong tối đa 10 phút; hết thời gian mà chưa thanh toán, chỗ được trả về cho người khác." },
          { type: "p", text: "Đơn hàng cần có thông tin người nhận vé: họ tên, email và số điện thoại. Với sự kiện kiểm soát danh tính, BTC có thể yêu cầu thêm số CCCD hoặc số định danh. Thông tin được điền sẵn từ hồ sơ và bạn có thể sửa trước khi thanh toán; Tickeasy không xác thực lại thông tin liên hệ lúc mua vé." },
          { type: "p", text: "Số tiền phải trả được hiển thị đầy đủ trước khi bạn thanh toán. Thanh toán thực hiện qua cổng thanh toán điện tử được tích hợp trên Tickeasy." },
          { type: "p", text: "Số lượng vé mỗi tài khoản có thể mua cho một sự kiện bị giới hạn theo quy định của sự kiện đó." },
        ],
      },
      {
        id: "su-dung-ve",
        title: "Sử dụng vé và soát vé",
        blocks: [
          { type: "p", text: "Mỗi vé gắn với đúng một suất diễn. Mã QR của vé chỉ có hiệu lực trong khoảng thời gian soát vé của suất đó." },
          { type: "p", text: "Mỗi vé chỉ được soát thành công một lần. Sau lần đầu, mọi lần quét tiếp theo với cùng vé đều bị từ chối với thông báo vé đã được sử dụng." },
          { type: "p", text: "Mã QR là mã động. Bạn không nên chụp màn hình hoặc chuyển mã cho người khác: khi nhiều người cùng dùng một vé, lượt quét được ghi nhận sớm nhất là lượt hợp lệ." },
          { type: "p", text: "Khi không thể hiển thị mã QR, nhân viên soát vé có thể tìm vé bằng số điện thoại bạn đã nhập khi đặt vé và đối chiếu giấy tờ tùy thân khi cần." },
        ],
      },
      {
        id: "huy-hoan",
        title: "Hủy vé và hoàn tiền",
        blocks: [
          { type: "p", text: "Việc hủy vé và hoàn tiền tuân theo Chính sách hoàn vé chung của Tickeasy và chính sách hoàn vé của từng sự kiện, được hiển thị trước khi bạn thanh toán." },
          { type: "p", text: "Khi BTC hủy sự kiện hoặc một suất diễn, bạn được hoàn 100% giá vé theo chính sách hoàn vé chung." },
        ],
      },
      {
        id: "khoa-xoa",
        title: "Khóa và xóa tài khoản",
        blocks: [
          { type: "p", text: "Quản lý nền tảng có thể khóa tài khoản và phải ghi rõ lý do. Tài khoản bị khóa không đăng nhập được trên web hoặc ứng dụng soát vé. Vé đã mua vẫn có hiệu lực; bạn có thể liên hệ hỗ trợ để nhận vé." },
          { type: "p", text: "Bạn có thể yêu cầu xóa tài khoản và dữ liệu cá nhân trong mục hồ sơ. Việc xóa được thực hiện theo Chính sách dữ liệu cá nhân, gồm các điều kiện cần xử lý trước khi xóa." },
        ],
      },
      {
        id: "hanh-vi-cam",
        title: "Hành vi không được phép",
        blocks: [
          { type: "list", items: [
            "Gian lận khi mua vé, vượt giới hạn số vé hoặc dùng nhiều tài khoản để lách giới hạn đó.",
            "Sao chép, làm giả hoặc chuyển mã QR của vé để nhiều người cùng sử dụng.",
            "Truy cập trái phép, can thiệp hoặc làm gián đoạn hệ thống của Tickeasy.",
            "Cung cấp thông tin sai sự thật về danh tính hoặc thanh toán.",
          ] },
          { type: "p", text: "Tickeasy có thể khóa tài khoản vi phạm theo mục 6." },
        ],
      },
      {
        id: "thay-doi",
        title: "Thay đổi điều khoản",
        blocks: [
          { type: "p", text: "Khi điều khoản thay đổi, Tickeasy cập nhật phiên bản và ngày cập nhật ở đầu tài liệu. Việc bạn tiếp tục sử dụng dịch vụ sau khi điều khoản mới được công bố có nghĩa là bạn chấp thuận phiên bản mới." },
        ],
      },
    ],
  },
  en: {
    code: "TKE-TOS",
    title: "Terms of use",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "The rules that apply when you create an account, book tickets and use tickets on Tickeasy. You accept these terms when you sign up and when you pay.",
    sections: [
      {
        id: "introduction",
        title: "Introduction and acceptance",
        blocks: [
          { type: "p", text: "Tickeasy is an online event ticketing platform. Events are run by organizers; Tickeasy provides the platform on which organizers list events and sell tickets, and on which you book, pay for, receive and use tickets." },
          { type: "p", text: "By creating an account or booking a ticket you confirm that you have read and agree to these terms, the Privacy policy and the General refund policy. The system records the version you accepted and when." },
        ],
      },
      {
        id: "account",
        title: "Your account",
        blocks: [
          { type: "p", text: "An account is identified by a verified email address; each email belongs to one account. You sign up and sign in with an email and password or with Google." },
          { type: "p", text: "An email sign-up takes effect only after you verify the one-time code sent to your email. The email of a Google account is treated as verified." },
          { type: "p", text: "A phone number is used only for contact or operational verification, never to sign up or sign in." },
          { type: "p", text: "You are responsible for keeping your sign-in details secret. When you change or reset your password, your other sessions are revoked." },
        ],
      },
      {
        id: "booking",
        title: "Booking and payment",
        blocks: [
          { type: "p", text: "Tickeasy does not support guest checkout. You must sign in before holding seats and paying." },
          { type: "p", text: "You choose the performance when you buy. After you pick seats or quantities, the system holds them for up to 10 minutes; if you have not paid by then, they are released to other buyers." },
          { type: "p", text: "An order needs the ticket holder's details: full name, email and phone number. For events with identity control, the organizer may also require an ID card or identification number. The details are prefilled from your profile and you can edit them before paying; Tickeasy does not re-verify contact details at purchase." },
          { type: "p", text: "The amount you pay is shown in full before you pay. Payment is made through the electronic payment gateway integrated into Tickeasy." },
          { type: "p", text: "The number of tickets one account can buy for an event is limited by that event's rules." },
        ],
      },
      {
        id: "using-tickets",
        title: "Using tickets and check-in",
        blocks: [
          { type: "p", text: "Each ticket belongs to exactly one performance. Its QR code is valid only during that performance's check-in window." },
          { type: "p", text: "A ticket can be checked in successfully only once. After the first scan, every further scan of the same ticket is rejected as already used." },
          { type: "p", text: "The QR code is dynamic. Do not screenshot or pass the code to others: when several people use one ticket, the earliest recorded scan is the valid one." },
          { type: "p", text: "If you cannot show the QR code, check-in staff can look up your ticket by the phone number you gave when booking and check your ID if needed." },
        ],
      },
      {
        id: "refunds",
        title: "Cancellation and refunds",
        blocks: [
          { type: "p", text: "Cancellations and refunds follow Tickeasy's General refund policy and each event's own refund policy, both shown before you pay." },
          { type: "p", text: "When the organizer cancels an event or a performance, you are refunded 100% of the ticket price under the General refund policy." },
        ],
      },
      {
        id: "lock-delete",
        title: "Locking and deleting an account",
        blocks: [
          { type: "p", text: "Platform administrators may lock an account and must record the reason. A locked account cannot sign in on the web or the check-in app. Tickets already bought remain valid; you can contact support to receive them." },
          { type: "p", text: "You can request deletion of your account and personal data in your profile. Deletion follows the Privacy policy, including the conditions to resolve first." },
        ],
      },
      {
        id: "prohibited",
        title: "Prohibited conduct",
        blocks: [
          { type: "list", items: [
            "Ticket fraud, exceeding ticket limits, or using several accounts to get around those limits.",
            "Copying, forging or passing on a ticket's QR code so several people can use it.",
            "Unauthorized access to, interference with or disruption of Tickeasy's systems.",
            "Giving false information about your identity or payment.",
          ] },
          { type: "p", text: "Tickeasy may lock an account that breaks these rules, as described in section 6." },
        ],
      },
      {
        id: "changes",
        title: "Changes to these terms",
        blocks: [
          { type: "p", text: "When the terms change, Tickeasy updates the version and the update date at the top of this document. Continuing to use the service after the new terms are published means you accept the new version." },
        ],
      },
    ],
  },
};
