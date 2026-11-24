import type { LegalContent } from "./types";

/**
 * General refund policy. Every rule comes from docs/02-business/pricing-fee-business.md
 * (sections 5 to 7); change that document first when a rule changes.
 */
export const REFUND_POLICY: LegalContent = {
  vi: {
    code: "TKE-REF",
    title: "Chính sách hoàn vé chung",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "Quy định chung của Tickeasy về việc hoàn tiền khi bạn tự hủy vé, khi ban tổ chức hủy sự kiện hoặc suất diễn, và khi thanh toán về trễ. Mỗi sự kiện còn có chính sách hoàn vé riêng của ban tổ chức, hiển thị trên trang sự kiện và ở bước thanh toán.",
    sections: [
      {
        id: "pham-vi",
        title: "Phạm vi áp dụng",
        blocks: [
          { type: "p", text: "Chính sách này áp dụng cho mọi vé mua qua Tickeasy. Mỗi vé chỉ hợp lệ cho đúng một suất diễn; muốn tham dự nhiều suất, bạn mua vé riêng cho từng suất." },
          { type: "p", text: "Khi bạn tự hủy vé, mức hoàn do ban tổ chức (BTC) chọn từ các mẫu chính sách mà nền tảng cung cấp lúc tạo sự kiện. Mọi chính sách của BTC đều phải nằm trong khung của chính sách chung này." },
          { type: "p", text: "Bạn xem chính sách hoàn vé của từng sự kiện trên trang sự kiện và ở bước thanh toán. Bạn xác nhận đã đọc chính sách này trước khi thanh toán." },
        ],
      },
      {
        id: "tu-huy-ve",
        title: "Khi bạn tự hủy vé",
        blocks: [
          { type: "p", text: "BTC chọn một trong hai mẫu chính sách sau cho sự kiện của mình:" },
          {
            type: "table",
            caption: "Các mẫu chính sách hoàn vé khi người mua tự hủy",
            head: ["Mẫu", "Nội dung"],
            rows: [
              ["Không hoàn", "Vé đã thanh toán không được hoàn tiền với bất kỳ lý do nào."],
              ["Hoàn có điều kiện thời gian", "Tỷ lệ hoàn phụ thuộc vào thời điểm bạn yêu cầu hủy so với giờ diễn. Ví dụ: hoàn 70% nếu yêu cầu trước 14 ngày, hoàn 50% nếu yêu cầu trước 7 ngày, sát ngày diễn hơn thì không hoàn."],
            ],
          },
          { type: "p", text: "Tỷ lệ hoàn ở mọi mức trong chính sách của BTC không vượt quá 80% giá vé. Nền tảng có thể điều chỉnh mức trần này và sẽ áp dụng mức đang hiệu lực." },
          { type: "p", text: "Yêu cầu hủy đúng chính sách được hệ thống xử lý tự động và hoàn tiền mà không cần người duyệt." },
          { type: "p", text: "Phần tiền không hoàn (tối thiểu 20% giá vé) là tiền phạt hủy vé, dùng để bù các chi phí phát sinh khi hoàn vé, gồm phí cổng thanh toán và phí nền tảng." },
          { type: "note", text: "Ví dụ: vé 500.000đ, chính sách hoàn 70%. Bạn nhận lại 350.000đ; 150.000đ còn lại là tiền phạt hủy vé." },
        ],
      },
      {
        id: "btc-huy",
        title: "Khi ban tổ chức hủy sự kiện hoặc suất diễn",
        blocks: [
          { type: "p", text: "Khi BTC hủy sự kiện, bạn được hoàn 100% giá vé, bất kể chính sách hoàn vé mà BTC đã chọn. Nền tảng không thu phí nền tảng đối với các vé này." },
          { type: "p", text: "BTC bắt buộc phải ra thông báo chính thức về việc hủy. Từ lúc sự kiện bị hủy, nền tảng đóng băng toàn bộ tiền đang giữ của sự kiện để bảo đảm việc hoàn tiền." },
          { type: "p", text: "Với sự kiện có nhiều suất diễn, BTC có thể hủy riêng một suất. Các quy định trên áp dụng cho vé của suất bị hủy; vé của các suất còn lại không bị ảnh hưởng." },
        ],
      },
      {
        id: "thanh-toan-tre",
        title: "Khi thanh toán về trễ",
        blocks: [
          { type: "p", text: "Nếu kết quả thanh toán chỉ về sau khi thời gian giữ chỗ (10 phút) đã hết và ghế hoặc số lượng vé không còn, hệ thống tự động hoàn 100% cho bạn." },
          { type: "p", text: "Tickeasy chịu toàn bộ phí cổng thanh toán của giao dịch này. Bạn không phải trả bất kỳ khoản nào." },
        ],
      },
      {
        id: "phuong-thuc",
        title: "Cách thức hoàn tiền",
        blocks: [
          { type: "p", text: "Tiền được hoàn về chính cổng thanh toán mà bạn đã dùng để mua vé, từ khoản tiền nền tảng đang giữ cho sự kiện." },
          { type: "p", text: "Bạn theo dõi yêu cầu hủy và trạng thái hoàn tiền trong mục vé và đơn hàng của tài khoản." },
        ],
      },
      {
        id: "lien-he",
        title: "Liên hệ và khiếu nại",
        blocks: [
          { type: "p", text: "Nếu bạn cho rằng một khoản hoàn tiền chưa đúng với chính sách này, hãy liên hệ bộ phận hỗ trợ theo thông tin ở cuối tài liệu, kèm mã đơn hàng để chúng tôi kiểm tra." },
        ],
      },
    ],
  },
  en: {
    code: "TKE-REF",
    title: "General refund policy",
    version: "v1.0",
    updated: "24/11/2026",
    summary:
      "Tickeasy's general rules for refunds when you cancel a ticket yourself, when the organizer cancels an event or a performance, and when a payment arrives late. Each event also has the organizer's own refund policy, shown on the event page and at checkout.",
    sections: [
      {
        id: "scope",
        title: "Scope",
        blocks: [
          { type: "p", text: "This policy applies to every ticket bought through Tickeasy. A ticket is valid for exactly one performance; to attend several performances, buy a separate ticket for each." },
          { type: "p", text: "When you cancel a ticket yourself, the refund is set by the organizer, who picks one of the policy templates the platform offers when creating the event. Every organizer policy must stay within the limits of this general policy." },
          { type: "p", text: "You can read each event's refund policy on the event page and at checkout. You confirm that you have read it before paying." },
        ],
      },
      {
        id: "self-cancel",
        title: "When you cancel a ticket",
        blocks: [
          { type: "p", text: "The organizer picks one of these two templates for the event:" },
          {
            type: "table",
            caption: "Refund templates when a buyer cancels",
            head: ["Template", "Terms"],
            rows: [
              ["No refund", "A paid ticket is not refunded for any reason."],
              ["Time-based refund", "The refund rate depends on when you request the cancellation relative to the performance time. For example: 70% if you request more than 14 days ahead, 50% more than 7 days ahead, and no refund closer to the date."],
            ],
          },
          { type: "p", text: "No rate in an organizer's policy exceeds 80% of the ticket price. The platform may change this ceiling and applies the one in force." },
          { type: "p", text: "A request that follows the policy is processed automatically and refunded without manual approval." },
          { type: "p", text: "The part that is not refunded (at least 20% of the ticket price) is a cancellation charge that covers the costs of refunding, including the payment gateway fee and the platform fee." },
          { type: "note", text: "Example: a 500,000 VND ticket with a 70% refund policy. You receive 350,000 VND back; the remaining 150,000 VND is the cancellation charge." },
        ],
      },
      {
        id: "organizer-cancel",
        title: "When the organizer cancels an event or a performance",
        blocks: [
          { type: "p", text: "When the organizer cancels an event, you are refunded 100% of the ticket price, whatever refund policy the organizer chose. The platform charges no platform fee on these tickets." },
          { type: "p", text: "The organizer must issue an official cancellation notice. From the moment an event is cancelled, the platform freezes all money held for the event to guarantee the refunds." },
          { type: "p", text: "For an event with several performances, the organizer may cancel a single one. The rules above apply to the tickets of the cancelled performance; tickets for the remaining performances are not affected." },
        ],
      },
      {
        id: "late-payment",
        title: "When a payment arrives late",
        blocks: [
          { type: "p", text: "If a payment result arrives only after the 10-minute hold has expired and the seat or ticket quantity is no longer available, the system automatically refunds you 100%." },
          { type: "p", text: "Tickeasy bears the whole payment gateway fee of this transaction. You pay nothing." },
        ],
      },
      {
        id: "how",
        title: "How refunds are paid",
        blocks: [
          { type: "p", text: "The money returns to the same payment gateway you used to buy the ticket, from the amount the platform holds for the event." },
          { type: "p", text: "You can follow cancellation requests and refund status in the tickets and orders section of your account." },
        ],
      },
      {
        id: "contact",
        title: "Contact and complaints",
        blocks: [
          { type: "p", text: "If you believe a refund does not match this policy, contact support using the details at the end of this document and include your order number so we can check it." },
        ],
      },
    ],
  },
};
