# TECHSTACK

Công nghệ dùng để hiện thực [DESIGN.md](DESIGN.md). Nguyên tắc: thành phần headless, giao diện lấy hoàn toàn từ token; mỗi nhu cầu chỉ một thư viện; dùng API có sẵn của nền tảng khi đủ. Lựa chọn công nghệ quan trọng phải ghi ADR trong `docs/06-adr/`.

## Đang có

Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind CSS 4, ESLint 9. Cần Node.js 20 trở lên.

## Sẽ dùng

| Nhu cầu | Thư viện | Ghi chú |
|---|---|---|
| Thành phần headless | `react-aria-components` | Bọc `I18nProvider` theo locale để lịch, số hiển thị đúng `vi-VN` |
| Biến thể class | `class-variance-authority`, `clsx`, `tailwind-merge` | Tên biến thể trùng tên component trong DESIGN.md |
| Icon | `lucide-react` | Bộ icon duy nhất, nét 1,75px |
| Toast | `sonner` | Style lại theo token, chỉ cho sự kiện nền |
| Sơ đồ ghế | SVG tự dựng + `react-zoom-pan-pinch` | |
| Bản đồ | `@vis.gl/react-google-maps` | Chỉ tải khi người dùng chạm vào ảnh bản đồ tĩnh |
| Dữ liệu | Server Components; `@tanstack/react-query` phía client | React Query cho ghế, giữ chỗ, thanh toán, trạng thái vé |
| Trạng thái đặt vé | `zustand` | Một store cho luồng đặt vé |
| Biểu mẫu | `react-hook-form`, `zod`, `@hookform/resolvers` | |
| Đa ngôn ngữ | `next-intl` | `vi` mặc định, `en` |
| Ngày giờ | `date-fns`, `@date-fns/tz` | Hiển thị theo `Asia/Ho_Chi_Minh`, dữ liệu là UTC |
| Tiền | `Intl.NumberFormat` | VND, số nguyên |
| QR động | `qrcode` (SVG) + Web Crypto HMAC-SHA256 | Không log `qrKey` |
| Ví vé offline | `idb-keyval` + `public/sw.js` tự viết | Không dùng plugin PWA chỉ chạy được với webpack |
| Font | `next/font/google` | Người mua và BTC: Plus Jakarta Sans variable, JetBrains Mono 500 (`src/app/fonts.ts`), thay Geist. Admin: IBM Plex Sans 400/500/600, IBM Plex Mono 400 (`src/app/admin-fonts.ts`, chỉ layout admin dùng để không tải trên trang người mua). Mọi font dùng subset `latin` và `vietnamese` |
| Kiểm thử | `vitest`, `@testing-library/react`, `@playwright/test`, `@axe-core/playwright` | E2E ở 375px và 1280px |
| Lint, format | `@google/design.md`, `prettier` + `prettier-plugin-tailwindcss`, `eslint-plugin-jsx-a11y` | |

Chưa chốt: kênh cập nhật ghế realtime (SSE hay WebSocket); trong lúc chờ, dùng polling của React Query. CAPTCHA (NFR06) hoãn lại giai đoạn sau (hướng phát triển: Cloudflare Turnstile + đếm đăng nhập sai bằng Redis).

## Không dùng

- shadcn/ui giữ nguyên theme, MUI, Ant Design, Chakra, Mantine, Bootstrap, DaisyUI: kéo theo giao diện mặc định.
- `framer-motion`, GSAP, AOS, `animate.css`, Lottie: chỉ cần CSS transition.
- `react-icons`, Heroicons, Font Awesome: đã dùng lucide.
- `moment`, `dayjs`, `axios`, Redux, styled-components hoặc CSS-in-JS runtime, `swiper`: đã có lựa chọn tương ứng ở bảng trên, hoặc dùng `scroll-snap` của CSS.

## Token: DESIGN.md → Tailwind

```json
"design:lint": "designmd lint ../../docs/08-uidesign/DESIGN.md",
"design:export": "designmd export --format css-tailwind ../../docs/08-uidesign/DESIGN.md > src/styles/theme.css"
```

- Không sửa tay `theme.css`. Sửa DESIGN.md, chạy lint (phải 0 lỗi, 0 cảnh báo), rồi export.
- CLI 0.4.0 chưa export `components`, `lineHeight`, `fontFeature`, `fontVariation`. Phải tự khai báo `--text-*--line-height` và `tabular-nums` trong `globals.css`.
- `--font-*` được export dưới dạng tên font. Ánh xạ lại sang biến CSS của `next/font`.

**Token admin ([ADMIN_DESIGN.md](ADMIN_DESIGN.md))**

```json
"design:lint:admin": "designmd lint ../../docs/08-uidesign/ADMIN_DESIGN.md",
"design:export:admin": "designmd export --format css-tailwind ../../docs/08-uidesign/ADMIN_DESIGN.md | node scripts/prefix-theme.mjs admin > src/styles/admin-theme.css"
```

- Token admin trùng tên với DESIGN.md (`primary`, `ink`, `border`...) nhưng khác giá trị. `scripts/prefix-theme.mjs` thêm tiền tố `admin-` khi export, nên class admin là `bg-admin-primary`, `text-admin-body-md`, `rounded-admin-md`, `h-admin-row`, không ghi đè token người mua. Component admin chỉ dùng class có tiền tố `admin-`.
- Không sửa tay `admin-theme.css`. Phần CLI chưa export (line-height, `tabular-nums`, ánh xạ font, đổ bóng) khai báo trong `src/styles/admin.css`.
- Layout admin đặt `data-surface="admin"` và `adminFontVariables` lên phần tử gốc để đổi nền, màu chữ và font mặc định.
