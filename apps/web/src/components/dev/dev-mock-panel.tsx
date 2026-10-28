"use client";

import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { ORG_ROUTES, orgEventPath } from "@/config/org-routes";
import {
  bookingTicketsPath,
  eventDetailPath,
  paymentResultPath,
  RETURN_URL_PARAM,
  ROUTES,
  ticketCancelPath,
  ticketDetailPath,
  waitingRoomPath,
} from "@/config/routes";
import { forgetWaitingRoomEntryId } from "@/lib/waiting-room/entry-storage";
import {
  MOCK_WAITING_ROOM_COOKIE,
  MOCK_WAITING_ROOM_EVENT_SLUG,
  MOCK_WAITING_ROOM_SCENARIOS,
  MOCK_WAITING_ROOM_SESSION_ID,
  resetMockWaitingRoom,
  type MockWaitingRoomScenario,
} from "@/mocks/waiting-room.mock";
import {
  findMockUpcomingSessionId,
  MOCK_BOOKING_COOKIE,
  MOCK_BOOKING_SCENARIOS,
  resetMockBooking,
  type MockBookingScenario,
} from "@/mocks/booking.mock";
import { MOCK_VOUCHER_CODES } from "@/mocks/checkout.mock";
import { MOCK_MOMO_OUTCOMES, seedMockPaymentResult, type MockMomoOutcome } from "@/mocks/payment.mock";
import {
  MOCK_TICKETS_COOKIE,
  MOCK_TICKETS_SCENARIOS,
  mockCancelTicketLinks,
  mockTicketDetailLinks,
  type MockTicketsScenario,
} from "@/mocks/tickets.mock";
import {
  MOCK_CANCELLATION_COOKIE,
  MOCK_CANCELLATION_OUTCOMES,
  resetMockCancellations,
  type MockCancellationOutcome,
} from "@/mocks/cancellation-state.mock";
import { clearStoredBookingFlow } from "@/stores/booking-store";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import {
  MOCK_ASSIGNED_EVENT_IDS,
  MOCK_ORG_EVENT_SCENARIOS,
  MOCK_ORG_ROLE_COOKIE,
  MOCK_ORG_STATUS_COOKIE,
  MOCK_ORG_ROLES,
  type MockOrgRole,
} from "@/mocks/org-workspace.mock";
import {
  applyMockApplicationPreset,
  MOCK_APPLICATION_PRESETS,
  MOCK_TAKEN_TAX_CODE,
  MOCK_VALID_OTP,
  type MockApplicationPreset,
} from "@/mocks/organizer-application.mock";
import { MOCK_SESSION_ACCOUNT_KEY, MOCK_SESSION_VALUES } from "@/mocks/session.mock";
import { MOCK_GOOGLE_ACCOUNT } from "@/mocks/mock-accounts";
import { MOCK_PROFILE_COOKIE, MOCK_PROFILE_SCENARIOS, type MockProfileScenario } from "@/mocks/profile.mock";
import { MOCK_ORDERS_COOKIE, MOCK_ORDERS_SCENARIOS } from "@/mocks/orders.mock";
import { orderDetailPath } from "@/config/orders";
import { MOCK_EMAIL_OTP, MOCK_EXPIRED_EMAIL_OTP, MOCK_OTP_MAX_ATTEMPTS } from "@/mocks/auth.mock";
import { MOCK_CAPTCHA_AFTER_FAILURES, MOCK_PASSWORD, MOCK_SIGN_IN_ACCOUNTS, startMockSession } from "@/mocks/sign-in.mock";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { resolvePostLoginPath } from "@/lib/auth/return-url";
import {
  MOCK_ADMIN_FAILURE_COOKIE,
  MOCK_PLATFORM_ROLE_COOKIE,
  type MockAdminFailure,
} from "@/mocks/admin.mock";

// Dev tool, not a product screen: Vietnamese only, no message catalog.
const ROLE_LABEL: Record<MockOrgRole, string> = {
  representative: "Người đại diện (Quản lý tổ chức)",
  manager: "Quản lý tổ chức",
  "event-manager": "Nhân viên quản lý sự kiện (được gán 4 sự kiện)",
  "event-manager-unassigned": "Nhân viên quản lý sự kiện (chưa được gán)",
  "checkin-staff": "Nhân viên soát vé",
  none: "Không thuộc tổ chức nào",
};

const DEFAULT_ROLE: MockOrgRole = "representative";

// Cookies written here are read by the proxy and the mocks; the panel re-renders on each write.
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function writeCookie(name: string, value: string | null) {
  document.cookie = value === null ? `${name}=; path=/; max-age=0` : `${name}=${value}; path=/`;
  listeners.forEach((listener) => listener());
}

function readCookie(cookies: string, name: string): string | null {
  const entry = cookies.split("; ").find((item) => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.split("=")[1] ?? "") : null;
}

function signIn() {
  writeCookie(SESSION_COOKIE_NAME, MOCK_SESSION_VALUES.active);
}

// A full page load resets the query cache and the mock's remembered role, so the workspace
// starts clean instead of reporting a role change mid-session.
function openWithRole(role: MockOrgRole, path: string) {
  signIn();
  writeCookie(MOCK_ORG_ROLE_COOKIE, role);
  window.location.assign(path);
}

// Registration needs an account outside any organization; an approved application makes the
// account the representative, as the gateway would.
function openApplicationPreset(preset: MockApplicationPreset) {
  signIn();
  writeCookie(MOCK_ORG_ROLE_COOKIE, preset === "approved" ? "representative" : "none");
  applyMockApplicationPreset(preset);
  const opensForm = preset === "none" || preset === "draft";
  window.location.assign(opensForm ? ROUTES.organizerRegistration : ROUTES.organizerApplication);
}

// Signs in as a platform admin and continues to `?returnUrl=` (pasted from the sign-in redirect),
// or to the default admin page "Việc cần xử lý".
function signInAsAdmin() {
  signIn();
  writeCookie(MOCK_PLATFORM_ROLE_COOKIE, "admin");
  const returnUrl = new URLSearchParams(window.location.search).get(RETURN_URL_PARAM);
  window.location.assign(resolvePostLoginPath(returnUrl, true));
}

// A personal account without a platform role: the admin area answers 403.
function openAdminWithoutRole() {
  signIn();
  writeCookie(MOCK_PLATFORM_ROLE_COOKIE, null);
  window.location.assign(ADMIN_ROUTES.inbox);
}

// The session cookie is still present, so the proxy lets the page load; the first admin call then
// reports the ended session and the app sends the admin to sign-in with the reason.
function openAdminWithEndedSession(value: string) {
  writeCookie(SESSION_COOKIE_NAME, value);
  writeCookie(MOCK_PLATFORM_ROLE_COOKIE, "admin");
  window.location.assign(ADMIN_ROUTES.users);
}

const WAITING_ROOM_EVENT_SLUG = "liveshow-ky-niem-20-nam-ca-hat";

// Empties the mock queue and this tab's remembered entry, so the visit joins with the scenario.
function openWaitingRoom(scenario: MockWaitingRoomScenario) {
  signIn();
  writeCookie(MOCK_WAITING_ROOM_COOKIE, scenario);
  resetMockWaitingRoom();
  forgetWaitingRoomEntryId(MOCK_WAITING_ROOM_SESSION_ID);
  window.location.assign(waitingRoomPath(MOCK_WAITING_ROOM_SESSION_ID, MOCK_WAITING_ROOM_EVENT_SLUG));
}

interface BookingTarget {
  label: string;
  /** Event whose nearest upcoming session opens, resolved on click (it depends on the clock). */
  slug?: string;
  /** Fixed session, for sessions that are cancelled, over or missing. */
  sessionId?: string;
}

// Each target is one kind of event; the scenario radio picks what the gateway answers.
const BOOKING_TARGETS: BookingTarget[] = [
  { label: "Chỉ vé không đánh số (GA): Concert rock mùa thu", slug: "concert-rock-mua-thu" },
  {
    label: "Chỉ vé có ghế, 4 phân khu (một màu nhạt có viền): Đêm nhạc Trịnh Công Sơn",
    slug: "dem-nhac-trinh-cong-son-2026",
  },
  {
    label: "Kết hợp ghế có số và vé GA, ưu đãi nhóm, bước 2 hỏi số CCCD: Vòng chung kết bóng rổ",
    slug: "vong-chung-ket-bong-ro-quoc-gia",
  },
  { label: "Vé trẻ em 0 ₫ cạnh vé vào cửa trả phí (thử đơn 0 ₫): Triển lãm ảnh Hội An", slug: "trien-lam-anh-di-san-hoi-an" },
  { label: "Vé VIP đang bán giá ưu đãi (thử mã KHONGCONGDON, VIPONLY): Hội nghị khởi nghiệp", slug: "hoi-nghi-khoi-nghiep-sai-gon" },
  { label: "Hạng vé hết vé, chưa mở bán, hết thời gian bán kèm ghế VIP: Đêm jazz Hồ Tây", slug: "dem-jazz-ho-tay" },
  { label: "Sự kiện đang tạm dừng bán: Hội thảo chuyển đổi số", slug: "hoi-thao-chuyen-doi-so-mien-trung" },
  { label: "Suất diễn đã bị hủy: Triển lãm ảnh Hội An", sessionId: "6711b2e0d3c2b4e5f6070007-s5" },
  { label: "Suất diễn đã diễn ra: Đêm nhạc mùa hè 2026", sessionId: "6711b2e0d3c2b4e5f6070099-s1" },
  { label: "Suất diễn không tồn tại", sessionId: "khong-ton-tai" },
];

// Starts the scenario from a clean state: no mock hold, no stored selection or hold in this tab.
function openBooking(target: BookingTarget) {
  const sessionId = target.sessionId ?? (target.slug ? findMockUpcomingSessionId(target.slug) : null);
  if (!sessionId) return;
  signIn();
  resetMockBooking();
  clearStoredBookingFlow();
  window.location.assign(bookingTicketsPath(sessionId));
}

// Creates a paid-for order straight away (no steps 1 to 3) and opens its result page.
function openPaymentResult(outcome: MockMomoOutcome) {
  signIn();
  writeCookie(MOCK_BOOKING_COOKIE, null);
  resetMockBooking();
  clearStoredBookingFlow();
  const orderId = seedMockPaymentResult(outcome);
  if (orderId) window.location.assign(paymentResultPath(orderId));
}

// Signs in, picks what the ticket list answers and opens "Vé của tôi" with a full page load.
function openMyTickets(scenario: MockTicketsScenario) {
  signIn();
  writeCookie(MOCK_TICKETS_COOKIE, scenario);
  window.location.assign(ROUTES.myTickets);
}

// Signs in with the full ticket list and opens one ticket detail.
function openTicketDetail(ticketId: string) {
  signIn();
  writeCookie(MOCK_TICKETS_COOKIE, "normal");
  window.location.assign(ticketDetailPath(ticketId));
}

// Signs in with the full ticket list and opens "Yêu cầu hủy vé" of one ticket.
function openCancelTicket(ticketId: string) {
  signIn();
  writeCookie(MOCK_TICKETS_COOKIE, "normal");
  window.location.assign(ticketCancelPath(ticketId));
}

function openOrders(scenario: string) {
  signIn();
  writeCookie(MOCK_TICKETS_COOKIE, "normal");
  writeCookie(MOCK_ORDERS_COOKIE, scenario);
  window.location.assign(ROUTES.orders);
}

function openPendingOrder() {
  signIn();
  writeCookie(MOCK_BOOKING_COOKIE, null);
  writeCookie(MOCK_ORDERS_COOKIE, "normal");
  const orderId = seedMockPaymentResult("no-result");
  if (orderId) window.location.assign(orderDetailPath(orderId));
}

function pickCancellationOutcome(outcome: MockCancellationOutcome) {
  writeCookie(MOCK_CANCELLATION_COOKIE, outcome);
}

// Opens "Hồ sơ và bảo mật" with a full page load, as the default buyer or the Google-only account.
function openProfile(scenario: MockProfileScenario, asGoogle: boolean) {
  if (asGoogle) startMockSession(MOCK_GOOGLE_ACCOUNT, false);
  else {
    sessionStorage.removeItem(MOCK_SESSION_ACCOUNT_KEY);
    signIn();
  }
  writeCookie(MOCK_PROFILE_COOKIE, scenario);
  window.location.assign(ROUTES.profile);
}

const ADMIN_FAILURE_LABEL: Record<MockAdminFailure, string> = {
  counts: "Số việc chờ trên thanh điều hướng tải lỗi",
  search: "Tìm kiếm toàn cục tải lỗi",
  page: "Trang Việc cần xử lý lỗi khi hiển thị (thử trang lỗi hệ thống)",
};

export function DevMockPanel() {
  const cookies = useSyncExternalStore(subscribe, () => document.cookie, () => "");
  const isSignedIn = readCookie(cookies, SESSION_COOKIE_NAME) === MOCK_SESSION_VALUES.active;
  const currentRole =
    MOCK_ORG_ROLES.find((role) => role === readCookie(cookies, MOCK_ORG_ROLE_COOKIE)) ?? DEFAULT_ROLE;
  const isSuspended = readCookie(cookies, MOCK_ORG_STATUS_COOKIE) === "suspended";
  const adminFailure = readCookie(cookies, MOCK_ADMIN_FAILURE_COOKIE);

  return (
    <main className="mx-auto flex w-full max-w-reading-max flex-col gap-2xl px-margin-mobile py-2xl">
      <header className="flex flex-col gap-sm">
        <p className="text-label-sm text-ink-subtle">Chỉ có khi chạy npm run dev</p>
        <h1 className="text-headline-lg text-ink">Đăng nhập giả</h1>
        <p className="text-body-md text-ink-muted">
          Chọn vai trò để đăng nhập và vào thẳng không gian tổ chức. Trang này sẽ bị xóa khi có chức năng
          đăng nhập thật.
        </p>
      </header>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Phiên đăng nhập</h2>
        <div className="flex flex-wrap items-center gap-md bg-surface p-lg">
          <p className="flex-1 text-body-md text-ink">
            {isSignedIn ? "Đang đăng nhập (Nguyễn Văn An)" : "Chưa đăng nhập"}
          </p>
          {isSignedIn ? (
            <button
              type="button"
              className={buttonVariants({ variant: "secondary", size: "compact" })}
              onClick={() => writeCookie(SESSION_COOKIE_NAME, null)}
            >
              Đăng xuất
            </button>
          ) : (
            <button
              type="button"
              className={buttonVariants({ variant: "secondary", size: "compact" })}
              onClick={signIn}
            >
              Đăng nhập giả
            </button>
          )}
          <a href={ROUTES.home} className={buttonVariants({ variant: "tertiary" })} onClick={signIn}>
            Vào trang người mua
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Trạng thái tổ chức</h2>
        <label className="flex min-h-tap-min cursor-pointer items-center gap-md bg-surface p-lg text-body-md text-ink">
          <input
            type="checkbox"
            className="size-lg accent-ink"
            checked={isSuspended}
            onChange={(event) => writeCookie(MOCK_ORG_STATUS_COOKIE, event.target.checked ? "suspended" : null)}
          />
          Tổ chức bị tạm khóa
        </label>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Vào không gian tổ chức với vai trò</h2>
        <ul className="flex flex-col bg-surface">
          {MOCK_ORG_ROLES.map((role) => (
            <li key={role} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center justify-between gap-md p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openWithRole(role, ORG_ROUTES.events)}
              >
                <span>{ROLE_LABEL[role]}</span>
                {isSignedIn && role === currentRole && (
                  <span className="text-label-sm text-ink-subtle">Vai trò hiện tại</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Khu vực quản trị nền tảng</h2>
        <p className="text-body-sm text-ink-muted">
          Trang /login dùng các tài khoản mock dưới đây, cùng mật khẩu{" "}
          <span className="font-mono">{MOCK_PASSWORD}</span>:{" "}
          {Object.entries(MOCK_SIGN_IN_ACCOUNTS)
            .map(([email, { isPlatformAdmin, account, emailVerified }]) =>
              `${email} (${
                isPlatformAdmin
                  ? "Quản lý nền tảng"
                  : account.status === "INACTIVE"
                    ? "bị khóa"
                    : emailVerified
                      ? "người mua"
                      : "chưa xác thực email"
              })`,
            )
            .join(", ")}
          . Mã OTP email đúng: <span className="font-mono">{MOCK_EMAIL_OTP}</span>, mã hết hạn:{" "}
          <span className="font-mono">{MOCK_EXPIRED_EMAIL_OTP}</span>, sai {MOCK_OTP_MAX_ATTEMPTS} lần thì
          mã bị hủy. Sai mật khẩu {MOCK_CAPTCHA_AFTER_FAILURES} lần liên tiếp thì hiện CAPTCHA.
        </p>
        <ul className="flex flex-col bg-surface">
          {[
            { label: "Đăng nhập Quản lý nền tảng (Lê Hoàng Phương Thảo)", onClick: signInAsAdmin },
            { label: "Mở khu vực quản trị bằng tài khoản thường (403)", onClick: openAdminWithoutRole },
            {
              label: "Mở khu vực quản trị với phiên đã hết hạn",
              onClick: () => openAdminWithEndedSession(MOCK_SESSION_VALUES.expired),
            },
            {
              label: "Mở khu vực quản trị với phiên đã bị thu hồi",
              onClick: () => openAdminWithEndedSession(MOCK_SESSION_VALUES.revoked),
            },
          ].map(({ label, onClick }) => (
            <li key={label} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={onClick}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-col bg-surface">
          {(Object.keys(ADMIN_FAILURE_LABEL) as MockAdminFailure[]).map((failure) => (
            <label
              key={failure}
              className="flex min-h-tap-min cursor-pointer items-center gap-md border-b border-border p-lg text-body-md text-ink last:border-b-0"
            >
              <input
                type="checkbox"
                className="size-lg accent-ink"
                checked={adminFailure === failure}
                onChange={(event) => writeCookie(MOCK_ADMIN_FAILURE_COOKIE, event.target.checked ? failure : null)}
              />
              {ADMIN_FAILURE_LABEL[failure]}
            </label>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Phòng chờ ảo</h2>
        <p className="text-body-sm text-ink-muted">
          Đăng nhập rồi vào hàng chờ của suất diễn liveshow kỷ niệm 20 năm (sự kiện mock duy nhất bật phòng
          chờ). Hàng chờ được làm trống trước mỗi lần mở. Thử mất kết nối thật bằng chế độ Offline của
          DevTools; thử nhiều tab bằng cách mở hàng chờ rồi mở thêm một tab mới.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_WAITING_ROOM_SCENARIOS.map(({ scenario, label }) => (
            <li key={scenario} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openWaitingRoom(scenario)}
              >
                {label}
              </button>
            </li>
          ))}
          <li className="border-b border-border last:border-b-0">
            <a
              href={waitingRoomPath(MOCK_WAITING_ROOM_SESSION_ID, MOCK_WAITING_ROOM_EVENT_SLUG)}
              target="_blank"
              rel="noreferrer"
              onClick={signIn}
              className="flex min-h-tap-min items-center p-lg text-body-md text-ink underline underline-offset-4 hover:bg-neutral"
            >
              Mở hàng chờ hiện tại ở tab mới (thử nhiều tab)
            </a>
          </li>
          <li className="border-b border-border last:border-b-0">
            <a
              href={eventDetailPath(WAITING_ROOM_EVENT_SLUG)}
              onClick={signIn}
              className="flex min-h-tap-min items-center p-lg text-body-md text-ink underline underline-offset-4 hover:bg-neutral"
            >
              Vào từ trang sự kiện (nút Chọn vé)
            </a>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Đặt vé bước 1 đến 3: Chọn vé, Thông tin, Thanh toán</h2>
        <p className="text-body-sm text-ink-muted">
          Chọn kịch bản rồi mở một loại sự kiện. Mỗi lần mở, giữ chỗ mock và lựa chọn đã lưu của tab được làm
          trống; các lỗi một lần (xung đột ghế, hết vé, vượt giới hạn, tạm dừng bán) chỉ xảy ra ở lần giữ chỗ
          đầu tiên. Ghế F5, F6 của mọi phân khu từ 6 hàng còn trống giữa F4 và F7 đã bán: chọn riêng F6 để thử
          ghế lẻ. Thử tải lại trang ở bước 1 hoặc bước 2 để kiểm tra lưu trạng thái.
        </p>
        <p className="text-body-sm text-ink-muted">
          Bước 2: hồ sơ mock có họ tên, email và số điện thoại; sửa họ tên hoặc số điện thoại để hiện tùy chọn
          cập nhật hồ sơ. Mã giảm giá mock (mã khác đều báo không tồn tại):
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_VOUCHER_CODES.map(({ code, label }) => (
            <li key={code} className="flex flex-wrap items-baseline gap-x-md border-b border-border p-lg last:border-b-0">
              <span className="font-mono text-code-md text-ink">{code}</span>
              <span className="text-body-sm text-ink-muted">{label}</span>
            </li>
          ))}
        </ul>
        <p className="text-body-sm text-ink-muted">
          Bước 3: chỉ MoMo đang bật (VNPAY đã cấu hình nhưng tắt). Thanh toán thành công mở trang MoMo giả lập, hiển
          thị số giao dịch đã tạo cho phiên giữ chỗ để kiểm tra idempotency key, và cho chọn kết quả MoMo trả về
          trước khi quay lại trang kết quả thanh toán. Kịch bản giữ chỗ sắp hết hạn (70 giây) dùng để thử hết giờ ở
          bước 3. Các lỗi bước 3 có ghi &quot;lần đầu&quot; chỉ xảy ra một lần mỗi lượt.
        </p>
        <fieldset className="flex flex-col bg-surface">
          <legend className="sr-only">Kịch bản đặt vé</legend>
          {MOCK_BOOKING_SCENARIOS.map(({ scenario, label }) => (
            <label
              key={scenario}
              className="flex min-h-tap-min cursor-pointer items-center gap-md border-b border-border p-lg text-body-md text-ink last:border-b-0"
            >
              <input
                type="radio"
                name="booking-scenario"
                className="size-lg accent-ink"
                checked={(readCookie(cookies, MOCK_BOOKING_COOKIE) ?? "normal") === scenario}
                onChange={() => writeCookie(MOCK_BOOKING_COOKIE, scenario satisfies MockBookingScenario)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <ul className="flex flex-col bg-surface">
          {BOOKING_TARGETS.map((target) => (
            <li key={target.label} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openBooking(target)}
              >
                {target.label}
              </button>
            </li>
          ))}
          <li className="border-b border-border last:border-b-0">
            <button
              type="button"
              className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
              onClick={() => {
                resetMockBooking();
                clearStoredBookingFlow();
                openWaitingRoom("admitted");
              }}
            >
              Chỉ vé có ghế, 2 vé mỗi tài khoản, qua phòng chờ ảo (đến lượt sau khoảng 15 giây): Liveshow 20 năm
            </button>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Kết quả thanh toán</h2>
        <p className="text-body-sm text-ink-muted">
          Mở thẳng trang kết quả của một đơn 2 vé Concert rock mùa thu, như vừa thanh toán xong trên MoMo. Trang
          luôn hiện &quot;Đang xác nhận thanh toán với MoMo&quot; trước (khoảng 4 giây), rồi mới đổi sang kết quả máy
          chủ trả về. Muốn đi đủ luồng thì đặt vé ở mục trên rồi chọn kết quả trên trang MoMo giả lập.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_MOMO_OUTCOMES.map(({ outcome, label }) => (
            <li key={outcome} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openPaymentResult(outcome)}
              >
                {label}
              </button>
            </li>
          ))}
          <li className="border-b border-border last:border-b-0">
            <a
              href={paymentResultPath("khong-ton-tai")}
              onClick={signIn}
              className="flex min-h-tap-min items-center p-lg text-body-md text-ink underline underline-offset-4 hover:bg-neutral"
            >
              Đơn hàng không tồn tại
            </a>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Vé của tôi</h2>
        <p className="text-body-sm text-ink-muted">
          Đăng nhập rồi mở Vé của tôi với kịch bản đã chọn. Giờ diễn tính từ giờ hiện tại nên luôn có 2 đơn diễn
          trong 24 giờ tới (mã QR đã mở). Thử ví vé offline: mở trang khi có mạng một lần để lưu vé, rồi bật chế độ
          Offline của DevTools và tải lại trang. Đăng xuất từ menu tài khoản để kiểm tra dữ liệu vé offline bị xóa.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_TICKETS_SCENARIOS.map(({ scenario, label }) => (
            <li key={scenario} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center justify-between gap-md p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openMyTickets(scenario)}
              >
                <span>{label}</span>
                {(readCookie(cookies, MOCK_TICKETS_COOKIE) ?? "normal") === scenario && (
                  <span className="shrink-0 text-label-sm text-ink-subtle">Đang chọn</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Chi tiết vé và mã QR động</h2>
        <p className="text-body-sm text-ink-muted">
          Đăng nhập rồi mở chi tiết vé ở trạng thái đã chọn (kịch bản danh sách vé đặt về đủ loại vé). Thử offline:
          mở vé có mã QR khi có mạng, bật chế độ Offline của DevTools rồi tải lại trang.
        </p>
        <ul className="flex flex-col bg-surface">
          {mockTicketDetailLinks().map(({ ticketId, label }) => (
            <li key={ticketId} className="border-b border-border last:border-b-0">
              <a
                href={ticketDetailPath(ticketId)}
                onClick={(event) => {
                  event.preventDefault();
                  openTicketDetail(ticketId);
                }}
                className="flex min-h-tap-min items-center p-lg text-body-md text-ink underline underline-offset-4 hover:bg-neutral"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Yêu cầu hủy vé</h2>
        <p className="text-body-sm text-ink-muted">
          Chọn kết quả máy chủ trả về khi gửi yêu cầu, rồi mở màn hình hủy vé của đơn đã chọn. Đơn đã hủy được lưu
          trên trình duyệt (vé chuyển Đã hủy ở Vé của tôi và chi tiết vé); bấm Đặt lại để các vé hợp lệ trở lại.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_CANCELLATION_OUTCOMES.map(({ outcome, label }) => (
            <li key={outcome} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center justify-between gap-md p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => pickCancellationOutcome(outcome)}
              >
                <span>{label}</span>
                {(readCookie(cookies, MOCK_CANCELLATION_COOKIE) ?? "refund-later") === outcome && (
                  <span className="shrink-0 text-label-sm text-ink-subtle">Đang chọn</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <ul className="flex flex-col bg-surface">
          {mockCancelTicketLinks().map(({ ticketId, label }) => (
            <li key={ticketId} className="border-b border-border last:border-b-0">
              <a
                href={ticketCancelPath(ticketId)}
                onClick={(event) => {
                  event.preventDefault();
                  openCancelTicket(ticketId);
                }}
                className="flex min-h-tap-min items-center p-lg text-body-md text-ink underline underline-offset-4 hover:bg-neutral"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={buttonVariants({ variant: "secondary", className: "self-start" })}
          onClick={resetMockCancellations}
        >
          Đặt lại các đơn đã hủy
        </button>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Lịch sử và chi tiết đơn hàng</h2>
        <ul className="divide-y divide-border bg-surface">
          {MOCK_ORDERS_SCENARIOS.map(({ value, label }) => <li key={value}>
            <button type="button" className="min-h-tap-min w-full p-lg text-left text-body-md text-ink hover:bg-neutral" onClick={() => openOrders(value)}>{label}</button>
          </li>)}
        </ul>
        <button type="button" className={buttonVariants({ variant: "secondary", className: "self-start" })} onClick={openPendingOrder}>Mở đơn chờ thanh toán còn hạn</button>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Hồ sơ và bảo mật</h2>
        <p className="text-body-sm text-ink-muted">
          Chọn kịch bản điều kiện xóa tài khoản rồi mở trang Hồ sơ. Mã OTP SMS và email đúng:{" "}
          <span className="font-mono">{MOCK_EMAIL_OTP}</span>, mã hết hạn:{" "}
          <span className="font-mono">{MOCK_EXPIRED_EMAIL_OTP}</span>, sai {MOCK_OTP_MAX_ATTEMPTS} lần thì mã bị hủy.
          Mật khẩu hiện tại của tài khoản email: <span className="font-mono">{MOCK_PASSWORD}</span>. Thay đổi hồ sơ
          được lưu theo tab; mở tab mới để bắt đầu lại.
        </p>
        <fieldset className="flex flex-col bg-surface">
          <legend className="sr-only">Kịch bản hồ sơ</legend>
          {MOCK_PROFILE_SCENARIOS.map(({ scenario, label }) => (
            <label
              key={scenario}
              className="flex min-h-tap-min cursor-pointer items-center gap-md border-b border-border p-lg text-body-md text-ink last:border-b-0"
            >
              <input
                type="radio"
                name="profile-scenario"
                className="size-lg accent-ink"
                checked={(readCookie(cookies, MOCK_PROFILE_COOKIE) ?? "tickets") === scenario}
                onChange={() => writeCookie(MOCK_PROFILE_COOKIE, scenario)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <ul className="flex flex-col bg-surface">
          {[
            { label: "Mở Hồ sơ bằng tài khoản email (Nguyễn Văn An)", asGoogle: false },
            { label: "Mở Hồ sơ bằng tài khoản Google chưa có mật khẩu (Phạm Quang Minh)", asGoogle: true },
          ].map(({ label, asGoogle }) => (
            <li key={label} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() =>
                  openProfile(
                    MOCK_PROFILE_SCENARIOS.find(
                      ({ scenario }) => scenario === readCookie(document.cookie, MOCK_PROFILE_COOKIE),
                    )?.scenario ?? "tickets",
                    asGoogle,
                  )
                }
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Đăng ký ban tổ chức</h2>
        <p className="text-body-sm text-ink-muted">
          Đăng nhập với tài khoản chưa thuộc tổ chức nào rồi mở hồ sơ ở trạng thái đã chọn. Mã SMS hợp lệ:{" "}
          <span className="font-mono">{MOCK_VALID_OTP}</span>. Mã số thuế đã được dùng:{" "}
          <span className="font-mono">{MOCK_TAKEN_TAX_CODE}</span>.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_APPLICATION_PRESETS.map(({ preset, scenario }) => (
            <li key={preset} className="border-b border-border last:border-b-0">
              <button
                type="button"
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                onClick={() => openApplicationPreset(preset)}
              >
                {scenario}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Sự kiện mock</h2>
        <p className="text-body-sm text-ink-muted">
          Mở với vai trò hiện tại: {ROLE_LABEL[currentRole]}.
        </p>
        <ul className="flex flex-col bg-surface">
          {MOCK_ORG_EVENT_SCENARIOS.map(({ id, scenario }) => {
            const path = orgEventPath(id);
            return (
              <li key={id} className="border-b border-border last:border-b-0">
                <a
                  href={path}
                  onClick={(event) => {
                    event.preventDefault();
                    openWithRole(currentRole, path);
                  }}
                  className="flex min-h-tap-min flex-col gap-xs p-lg hover:bg-neutral"
                >
                  <span className="text-body-md text-ink underline underline-offset-4">{scenario}</span>
                  <span className="text-body-sm text-ink-subtle tabular-nums">
                    …{id.slice(-4)}
                    {MOCK_ASSIGNED_EVENT_IDS.has(id) && " · được gán cho Nhân viên quản lý sự kiện"}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
