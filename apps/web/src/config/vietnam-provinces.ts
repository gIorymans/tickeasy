import type { CityDto } from "@/types/catalog";

/**
 * 34 provinces and centrally-governed municipalities of Vietnam effective 2025-07-01
 * (Resolution 202/2025/QH15). Legacy city codes (`HCM`, `HN`, `DN`, `CT`) are preserved
 * for compatibility with existing events and filters.
 */
export const VIETNAM_PROVINCES: readonly CityDto[] = [
  // 6 centrally-governed municipalities
  { code: "HN", name: { vi: "TP. Hà Nội", en: "Hanoi" } },
  { code: "HCM", name: { vi: "TP. Hồ Chí Minh", en: "Ho Chi Minh City" } },
  { code: "HP", name: { vi: "TP. Hải Phòng", en: "Hai Phong" } },
  { code: "DN", name: { vi: "TP. Đà Nẵng", en: "Da Nang" } },
  { code: "CT", name: { vi: "TP. Cần Thơ", en: "Can Tho" } },
  { code: "HUE", name: { vi: "TP. Huế", en: "Hue" } },
  // 28 provinces
  { code: "AGG", name: { vi: "An Giang", en: "An Giang" } },
  { code: "BNH", name: { vi: "Bắc Ninh", en: "Bac Ninh" } },
  { code: "CMU", name: { vi: "Cà Mau", en: "Ca Mau" } },
  { code: "CBG", name: { vi: "Cao Bằng", en: "Cao Bang" } },
  { code: "DLK", name: { vi: "Đắk Lắk", en: "Dak Lak" } },
  { code: "DBN", name: { vi: "Điện Biên", en: "Dien Bien" } },
  { code: "DNI", name: { vi: "Đồng Nai", en: "Dong Nai" } },
  { code: "DTP", name: { vi: "Đồng Tháp", en: "Dong Thap" } },
  { code: "GLI", name: { vi: "Gia Lai", en: "Gia Lai" } },
  { code: "HTH", name: { vi: "Hà Tĩnh", en: "Ha Tinh" } },
  { code: "HYN", name: { vi: "Hưng Yên", en: "Hung Yen" } },
  { code: "KHA", name: { vi: "Khánh Hòa", en: "Khanh Hoa" } },
  { code: "LCU", name: { vi: "Lai Châu", en: "Lai Chau" } },
  { code: "LDG", name: { vi: "Lâm Đồng", en: "Lam Dong" } },
  { code: "LSN", name: { vi: "Lạng Sơn", en: "Lang Son" } },
  { code: "LCI", name: { vi: "Lào Cai", en: "Lao Cai" } },
  { code: "NAN", name: { vi: "Nghệ An", en: "Nghe An" } },
  { code: "NBH", name: { vi: "Ninh Bình", en: "Ninh Binh" } },
  { code: "PTO", name: { vi: "Phú Thọ", en: "Phu Tho" } },
  { code: "QNI", name: { vi: "Quảng Ngãi", en: "Quang Ngai" } },
  { code: "QNH", name: { vi: "Quảng Ninh", en: "Quang Ninh" } },
  { code: "QTI", name: { vi: "Quảng Trị", en: "Quang Tri" } },
  { code: "SLA", name: { vi: "Sơn La", en: "Son La" } },
  { code: "TNH", name: { vi: "Tây Ninh", en: "Tay Ninh" } },
  { code: "TNN", name: { vi: "Thái Nguyên", en: "Thai Nguyen" } },
  { code: "THA", name: { vi: "Thanh Hóa", en: "Thanh Hoa" } },
  { code: "TQG", name: { vi: "Tuyên Quang", en: "Tuyen Quang" } },
  { code: "VLG", name: { vi: "Vĩnh Long", en: "Vinh Long" } },
] as const;
