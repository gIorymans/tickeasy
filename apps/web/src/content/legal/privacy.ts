import type { LegalContent } from "./types";

/**
 * Privacy policy. Facts come from docs/02-business (account-authorization, booking-reservation,
 * checkin); change those documents first when the handling of data changes.
 */
export const PRIVACY_POLICY: LegalContent = {
  vi: {
    code: "TKE-PRV",
    title: "Chính sách dữ liệu cá nhân",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "Tickeasy thu thập những dữ liệu nào, dùng vào việc gì, chia sẻ với ai và bạn có những quyền gì đối với dữ liệu của mình.",
    sections: [
      {
        id: "pham-vi",
        title: "Phạm vi",
        blocks: [
          { type: "p", text: "Chính sách này áp dụng cho dữ liệu cá nhân của người dùng trên website Tickeasy và ứng dụng soát vé, gồm người mua vé, thành viên ban tổ chức và nhân viên soát vé." },
        ],
      },
      {
        id: "du-lieu-thu-thap",
        title: "Dữ liệu chúng tôi thu thập",
        blocks: [
          {
            type: "table",
            caption: "Các nhóm dữ liệu được thu thập",
            head: ["Nhóm dữ liệu", "Nội dung", "Khi nào"],
            rows: [
              ["Tài khoản", "Email, họ tên, tên hiển thị, ảnh đại diện, thông tin đăng nhập (mật khẩu hoặc liên kết Google).", "Khi đăng ký và khi bạn cập nhật hồ sơ."],
              ["Liên hệ", "Số điện thoại, được xác minh bằng mã OTP khi nghiệp vụ yêu cầu.", "Khi bạn bổ sung vào hồ sơ hoặc khi đặt vé."],
              ["Người nhận vé", "Họ tên, email, số điện thoại; số CCCD hoặc số định danh với sự kiện kiểm soát danh tính.", "Khi đặt vé."],
              ["Đơn hàng và thanh toán", "Đơn hàng, vé, kết quả giao dịch và các khoản hoàn tiền.", "Khi mua vé và khi hủy hoặc hoàn vé."],
              ["Soát vé", "Thời điểm và kết quả quét vé của bạn.", "Khi bạn vào sự kiện."],
              ["Kỹ thuật", "Dữ liệu vận hành và nhật ký phục vụ bảo mật, chống gian lận và khắc phục sự cố.", "Khi bạn sử dụng dịch vụ."],
            ],
          },
          { type: "p", text: "Việc thanh toán diễn ra trên cổng thanh toán điện tử; Tickeasy nhận kết quả giao dịch để xử lý đơn hàng và không dùng dữ liệu đó cho mục đích khác." },
        ],
      },
      {
        id: "muc-dich",
        title: "Mục đích sử dụng",
        blocks: [
          { type: "list", items: [
            "Tạo và bảo vệ tài khoản, xác thực danh tính khi đăng nhập và các thao tác nhạy cảm.",
            "Giữ chỗ, xử lý thanh toán, phát hành vé và gửi xác nhận đơn hàng, vé và thông báo từ ban tổ chức.",
            "Soát vé tại cổng, gồm tìm vé thủ công bằng số điện thoại.",
            "Hủy vé, hoàn tiền, đối soát với cổng thanh toán và phục vụ kế toán.",
            "Phát hiện và ngăn chặn gian lận mua vé, bảo đảm an toàn hệ thống.",
            "Hỗ trợ và giải quyết khiếu nại của bạn.",
          ] },
        ],
      },
      {
        id: "chia-se",
        title: "Chia sẻ dữ liệu",
        blocks: [
          { type: "p", text: "Chúng tôi chỉ chia sẻ dữ liệu trong phạm vi cần thiết cho các mục đích ở mục 3:" },
          { type: "list", items: [
            "Ban tổ chức của sự kiện bạn mua vé: email để gửi thông báo, số điện thoại để tìm vé thủ công tại cổng, và số CCCD hoặc định danh nếu sự kiện yêu cầu kiểm soát danh tính.",
            "Nhân viên soát vé do ban tổ chức chỉ định, trong phạm vi suất diễn họ phụ trách.",
            "Cổng thanh toán điện tử, để xử lý thanh toán và hoàn tiền.",
            "Nhà cung cấp dịch vụ gửi email và SMS, để gửi mã xác thực, xác nhận và thông báo.",
            "Google, khi bạn chọn đăng nhập bằng Google.",
            "Cơ quan nhà nước có thẩm quyền, khi pháp luật yêu cầu.",
          ] },
          { type: "p", text: "Chúng tôi không bán dữ liệu cá nhân của bạn." },
        ],
      },
      {
        id: "quyen",
        title: "Quyền của bạn",
        blocks: [
          { type: "list", items: [
            "Xem và chỉnh sửa họ tên, tên hiển thị và ảnh đại diện trong hồ sơ.",
            "Thay đổi email, mật khẩu hoặc số điện thoại; các thay đổi này cần xác thực bằng mã OTP.",
            "Xem lịch sử đơn hàng, vé và yêu cầu hoàn tiền của mình.",
            "Yêu cầu xóa tài khoản và dữ liệu cá nhân theo mục 7.",
          ] },
        ],
      },
      {
        id: "dong-y",
        title: "Chấp thuận và phiên bản",
        blocks: [
          { type: "p", text: "Khi đăng ký, bạn chấp thuận chính sách này cùng Điều khoản sử dụng. Hệ thống lưu phiên bản và thời điểm bạn chấp thuận." },
        ],
      },
      {
        id: "xoa-tai-khoan",
        title: "Xóa tài khoản và lưu trữ dữ liệu",
        blocks: [
          { type: "p", text: "Bạn có thể yêu cầu xóa tài khoản và dữ liệu cá nhân. Nếu còn ràng buộc, hệ thống từ chối và hiển thị nội dung cần xử lý trước:" },
          {
            type: "table",
            caption: "Điều kiện cần xử lý trước khi xóa tài khoản",
            head: ["Ràng buộc", "Cách xử lý trước khi xóa"],
            rows: [
              ["Vé hợp lệ của suất diễn chưa diễn ra", "Chờ sự kiện kết thúc hoặc hoàn vé."],
              ["Yêu cầu hoàn tiền đang xử lý", "Chờ hoàn tất."],
              ["Là Người đại diện của một tổ chức", "Chuyển Người đại diện hoặc đóng tổ chức."],
            ],
          },
          { type: "p", text: "Khi xóa, dữ liệu định danh của bạn được ẩn danh hóa và tài khoản ngừng đăng nhập. Đơn hàng, giao dịch và vé được giữ ở dạng ẩn danh để phục vụ kế toán và đối soát với cổng thanh toán. Email được giải phóng và số điện thoại đã xác minh không còn gắn với tài khoản." },
        ],
      },
      {
        id: "thay-doi",
        title: "Thay đổi chính sách",
        blocks: [
          { type: "p", text: "Khi chính sách thay đổi, Tickeasy cập nhật phiên bản và ngày cập nhật ở đầu tài liệu." },
        ],
      },
    ],
  },
  en: {
    code: "TKE-PRV",
    title: "Privacy policy",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "What personal data Tickeasy collects, what it is used for, who it is shared with, and the rights you have over your data.",
    sections: [
      {
        id: "scope",
        title: "Scope",
        blocks: [
          { type: "p", text: "This policy covers the personal data of users of the Tickeasy website and the check-in app, including ticket buyers, organization members and check-in staff." },
        ],
      },
      {
        id: "data-collected",
        title: "Data we collect",
        blocks: [
          {
            type: "table",
            caption: "Groups of data collected",
            head: ["Group", "What", "When"],
            rows: [
              ["Account", "Email, full name, display name, avatar, sign-in details (password or Google link).", "When you sign up and when you update your profile."],
              ["Contact", "Phone number, verified by one-time code where the process requires it.", "When you add it to your profile or when you book."],
              ["Ticket holder", "Full name, email, phone number; ID card or identification number for events with identity control.", "When you book."],
              ["Orders and payments", "Orders, tickets, payment results and refunds.", "When you buy, and when you cancel or are refunded."],
              ["Check-in", "The time and result of your ticket scan.", "When you enter an event."],
              ["Technical", "Operational data and logs used for security, fraud prevention and troubleshooting.", "When you use the service."],
            ],
          },
          { type: "p", text: "Payment takes place on the electronic payment gateway; Tickeasy receives the transaction result to process the order and does not use it for other purposes." },
        ],
      },
      {
        id: "purposes",
        title: "How we use data",
        blocks: [
          { type: "list", items: [
            "Create and protect your account, and verify your identity when you sign in and for sensitive actions.",
            "Hold seats, process payment, issue tickets, and send order confirmations, tickets and organizer notices.",
            "Check tickets at the gate, including manual lookup by phone number.",
            "Cancel tickets, refund money, reconcile with the payment gateway and keep accounting records.",
            "Detect and prevent ticket fraud and keep the system safe.",
            "Support you and handle your complaints.",
          ] },
        ],
      },
      {
        id: "sharing",
        title: "Who we share data with",
        blocks: [
          { type: "p", text: "We share data only as far as needed for the purposes in section 3:" },
          { type: "list", items: [
            "The organizer of the event you buy for: your email to send notices, your phone number to look up tickets at the gate, and your ID number if the event requires identity control.",
            "Check-in staff appointed by the organizer, limited to the performances they handle.",
            "The electronic payment gateway, to process payments and refunds.",
            "Email and SMS providers, to send verification codes, confirmations and notices.",
            "Google, when you choose to sign in with Google.",
            "Competent state authorities, when the law requires it.",
          ] },
          { type: "p", text: "We do not sell your personal data." },
        ],
      },
      {
        id: "rights",
        title: "Your rights",
        blocks: [
          { type: "list", items: [
            "View and edit your full name, display name and avatar in your profile.",
            "Change your email, password or phone number; these changes need one-time code verification.",
            "View your order, ticket and refund history.",
            "Ask for your account and personal data to be deleted, as in section 7.",
          ] },
        ],
      },
      {
        id: "consent",
        title: "Consent and version",
        blocks: [
          { type: "p", text: "When you sign up, you accept this policy together with the Terms of use. The system records the version you accepted and when." },
        ],
      },
      {
        id: "deletion",
        title: "Account deletion and data retention",
        blocks: [
          { type: "p", text: "You can ask for your account and personal data to be deleted. If something is still pending, the system declines and shows what to resolve first:" },
          {
            type: "table",
            caption: "What to resolve before deleting an account",
            head: ["Constraint", "What to do before deleting"],
            rows: [
              ["Valid tickets for a performance that has not taken place", "Wait for the event to end, or get the tickets refunded."],
              ["A refund request in progress", "Wait for it to finish."],
              ["You are the Representative of an organization", "Transfer the Representative role or close the organization."],
            ],
          },
          { type: "p", text: "When your account is deleted, your identifying data is anonymized and the account can no longer sign in. Orders, transactions and tickets are kept in anonymous form for accounting and payment gateway reconciliation. The email is released and the verified phone number is no longer tied to the account." },
        ],
      },
      {
        id: "changes",
        title: "Changes to this policy",
        blocks: [
          { type: "p", text: "When the policy changes, Tickeasy updates the version and the update date at the top of this document." },
        ],
      },
    ],
  },
};
