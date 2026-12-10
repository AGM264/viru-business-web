export type PromoCategory = "FARMACIA" | "BAR_DISCOTECA" | "COMIDA" | "TIENDA";

export interface CategoryMeta {
  id: PromoCategory;
  displayName: string;
  shortBadge: string;
  defaultImageKey: string;
  badgeBgClass: string;
  badgeTextClass: string;
  chipSelectedClass: string;
}

export const CATEGORY_META: Record<PromoCategory, CategoryMeta> = {
  FARMACIA: {
    id: "FARMACIA",
    displayName: "Farmacias",
    shortBadge: "Farmacia",
    defaultImageKey: "farmacia",
    badgeBgClass: "bg-[#CCFBF1]",
    badgeTextClass: "text-[#0F766E]",
    chipSelectedClass: "bg-[#0F766E] text-white border-[#0F766E]",
  },
  BAR_DISCOTECA: {
    id: "BAR_DISCOTECA",
    displayName: "Bares y Discotecas",
    shortBadge: "Bar & Club",
    defaultImageKey: "bar",
    badgeBgClass: "bg-[#EDE9FE]",
    badgeTextClass: "text-[#7C3AED]",
    chipSelectedClass: "bg-[#7C3AED] text-white border-[#7C3AED]",
  },
  COMIDA: {
    id: "COMIDA",
    displayName: "Comida",
    shortBadge: "Comida",
    defaultImageKey: "comida",
    badgeBgClass: "bg-[#FFEDD5]",
    badgeTextClass: "text-[#C2410C]",
    chipSelectedClass: "bg-[#C2410C] text-white border-[#C2410C]",
  },
  TIENDA: {
    id: "TIENDA",
    displayName: "Tiendas",
    shortBadge: "Tiendas",
    defaultImageKey: "tienda",
    badgeBgClass: "bg-[#DBEAFE]",
    badgeTextClass: "text-[#1D4ED8]",
    chipSelectedClass: "bg-[#1D4ED8] text-white border-[#1D4ED8]",
  },
};

export type ManualOpenStatus = "auto" | "abierto" | "cerrado";

export interface ScheduleStatus {
  isOpen: boolean;
  badgeLabel: string;
}

export interface BusinessPromo {
  id: string;
  ownerId: string;
  businessName: string;
  subcategory: string;
  neighborhood: string;
  category: PromoCategory;
  offerTitle: string;
  description: string;
  discountPercent: number;
  validHours: number;
  createdAtMillis: number;
  expiresAtMillis: number;
  distanceMeters: number;
  isOpenNow: boolean;
  openTime: string;
  closeTime: string;
  is24Hours: boolean;
  manualStatus: ManualOpenStatus;
  address: string;
  latitude: number;
  longitude: number;
  whatsappPhone: string;
  imageKey: string;
  viewsCount: number;
  whatsappClicks: number;
  couponsClaimed: number;
  couponsRedeemed: number;
  isMerchantCreated: boolean;
}

export interface Coupon {
  id: string;
  promoId: string;
  promoOwnerId: string;
  businessName: string;
  offerTitle: string;
  discountPercent: number;
  category: PromoCategory;
  code: string;
  qrPayload: string;
  claimedAtMillis: number;
  expiresAtMillis: number;
  isRedeemed: boolean;
  redeemedAtMillis: number | null;
}

export interface MerchantMetrics {
  totalViews: number;
  totalWhatsappClicks: number;
  totalCouponsClaimed: number;
  totalCouponsRedeemed: number;
  activePromosCount: number;
}

export interface PublishPromoInput {
  businessName: string;
  category: PromoCategory;
  offerTitle: string;
  description: string;
  discountPercent: number;
  validHours: number;
  openTime: string;
  closeTime: string;
  is24Hours: boolean;
  manualStatus: ManualOpenStatus;
  imageUrl: string;
  whatsappPhone: string;
  address: string;
}

export type CouponRedeemResult =
  | { status: "success"; coupon: Coupon }
  | { status: "already_redeemed"; coupon: Coupon }
  | { status: "not_found"; code: string };

export type AppTab = "explore" | "coupons" | "merchant";
export type CouponFilterTab = "active" | "redeemed";

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseManualOpenStatus(raw: unknown): ManualOpenStatus {
  if (raw === "abierto" || raw === "cerrado" || raw === "auto") {
    return raw;
  }
  return "auto";
}

export function sanitizeTimeHHmm(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return TIME_HHMM_REGEX.test(trimmed) ? trimmed : fallback;
}

export function parseMinutesOfDay(hhmm: string): number {
  const safe = sanitizeTimeHHmm(hhmm, "08:00");
  const [hStr, mStr] = safe.split(":");
  const h = Number.parseInt(hStr, 10) || 0;
  const m = Number.parseInt(mStr, 10) || 0;
  return h * 60 + m;
}

export function getPeruMinutesOfDay(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Lima",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const rawHour = Number.parseInt(
      parts.find((p) => p.type === "hour")?.value ?? "0",
      10
    );
    const rawMin = Number.parseInt(
      parts.find((p) => p.type === "minute")?.value ?? "0",
      10
    );
    const hour = Number.isFinite(rawHour) ? rawHour % 24 : now.getHours();
    const min = Number.isFinite(rawMin) ? rawMin % 60 : now.getMinutes();
    return hour * 60 + min;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

export function isWithinSchedule(
  openTime: string,
  closeTime: string,
  currentMinutesOfDay: number
): boolean {
  const openMin = parseMinutesOfDay(openTime);
  const closeMin = parseMinutesOfDay(closeTime);
  if (openMin === closeMin) return true;
  if (openMin < closeMin) {
    return currentMinutesOfDay >= openMin && currentMinutesOfDay < closeMin;
  }
  return currentMinutesOfDay >= openMin || currentMinutesOfDay < closeMin;
}

export function evaluateBusinessSchedule(
  openTime: string,
  closeTime: string,
  is24Hours: boolean,
  manualStatus: ManualOpenStatus,
  currentMinutesOfDay: number = getPeruMinutesOfDay()
): ScheduleStatus {
  const safeOpen = sanitizeTimeHHmm(openTime, "08:00");
  const safeClose = sanitizeTimeHHmm(closeTime, "18:00");

  if (manualStatus === "cerrado") {
    return {
      isOpen: false,
      badgeLabel: is24Hours
        ? "Cerrado · Temporalmente"
        : `Cerrado · Abre a las ${safeOpen}`,
    };
  }

  if (manualStatus === "abierto") {
    return {
      isOpen: true,
      badgeLabel: is24Hours
        ? "Abierto 24 horas"
        : `Abierto ahora · Cierra a las ${safeClose}`,
    };
  }

  if (is24Hours) {
    return { isOpen: true, badgeLabel: "Abierto 24 horas" };
  }

  if (isWithinSchedule(safeOpen, safeClose, currentMinutesOfDay)) {
    return {
      isOpen: true,
      badgeLabel: `Abierto ahora · Cierra a las ${safeClose}`,
    };
  }

  return {
    isOpen: false,
    badgeLabel: `Cerrado · Abre a las ${safeOpen}`,
  };
}

export function parsePromoCategory(raw: unknown): PromoCategory {
  if (
    raw === "FARMACIA" ||
    raw === "BAR_DISCOTECA" ||
    raw === "COMIDA" ||
    raw === "TIENDA"
  ) {
    return raw;
  }
  return "TIENDA";
}

export function resolvePromoImageSrc(
  imageKeyOrUrl: string,
  fallbackCategory: PromoCategory
): string {
  const trimmed = imageKeyOrUrl.trim();
  if (
    trimmed.startsWith("data:image") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }

  const key = trimmed || CATEGORY_META[fallbackCategory].defaultImageKey;
  switch (key) {
    case "ceviche":
      return "/assets/promo-ceviche.jpg";
    case "comida":
      return "/assets/promo-comida.jpg";
    case "bar":
      return "/assets/promo-bar.jpg";
    case "farmacia":
      return "/assets/promo-farmacia.jpg";
    default:
      return "/assets/promo-tienda.jpg";
  }
}

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function formatRemainingHours(expiresAtMillis: number): string {
  const diff = Math.max(0, expiresAtMillis - Date.now());
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 24) return `Vigente ${Math.floor(hours / 24)}d`;
  if (hours >= 1) return `Vigente ${hours}h`;
  return "Últimos min";
}
