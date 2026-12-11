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

export const SUPER_ADMIN_EMAIL = "tvacila@gmail.com";
export const DEFAULT_ADMIN_WHATSAPP = "+51907487029";
export const DEFAULT_VIRU_CENTER = { lat: -8.4167, lng: -78.75 };

export interface UserGeoLocation {
  lat: number;
  lng: number;
}

export type LocationPermissionStatus =
  | "prompt"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable";

export function buildActivationWhatsappUrl(
  phone: string = DEFAULT_ADMIN_WHATSAPP
): string {
  const digits = phone.replace(/\D/g, "") || "51907487029";
  return `https://wa.me/${digits}?text=Hola%2C%20tengo%20un%20negocio%20en%20Vir%C3%BA%20y%20quiero%20activar%20mi%20cuenta%20en%20Vir%C3%BA%20Business`;
}

export function buildPlanWhatsappUrl(
  planName: string,
  priceLabel: string,
  phone: string = DEFAULT_ADMIN_WHATSAPP
): string {
  const digits = phone.replace(/\D/g, "") || "51907487029";
  const text = encodeURIComponent(
    `Hola, quiero contratar el ${planName} de ${priceLabel} en Virú Business`
  );
  return `https://wa.me/${digits}?text=${text}`;
}

export type MerchantAccessRole =
  | "loading"
  | "super_admin"
  | "authorized"
  | "freemium";

export interface AuthorizedMerchant {
  email: string;
  businessName: string;
  isActive: boolean;
  addedBy: string;
  addedAtMillis: number;
  expiresAtMillis: number | null;
}

export function isMerchantExpired(
  merchant: AuthorizedMerchant,
  nowMillis: number = Date.now()
): boolean {
  return (
    merchant.expiresAtMillis !== null && merchant.expiresAtMillis <= nowMillis
  );
}

export function isMerchantEntitledNow(
  merchant: AuthorizedMerchant | null | undefined,
  nowMillis: number = Date.now()
): boolean {
  return Boolean(
    merchant && merchant.isActive && !isMerchantExpired(merchant, nowMillis)
  );
}

export function formatExpiryDateShort(expiresAtMillis: number | null): string {
  if (expiresAtMillis === null) return "Sin vencimiento";
  try {
    return new Intl.DateTimeFormat("es-PE", {
      timeZone: "America/Lima",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(expiresAtMillis));
  } catch {
    const d = new Date(expiresAtMillis);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
}

export function defaultVipExpiryIsoDate(daysAhead = 30): string {
  const target = new Date(Date.now() + daysAhead * 86_400_000);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(target);
    const y = parts.find((p) => p.type === "year")?.value ?? "";
    const m = parts.find((p) => p.type === "month")?.value ?? "";
    const d = parts.find((p) => p.type === "day")?.value ?? "";
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return target.toISOString().slice(0, 10);
}

export function parseIsoDateToEndOfDayMillis(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // America/Lima is fixed UTC-5 year-round; 23:59:59.999 Lima = 04:59:59.999 UTC next day.
  return Date.UTC(year, month - 1, day, 28, 59, 59, 999);
}

export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

export function isSuperAdminEmail(raw: string | null | undefined): boolean {
  return normalizeEmail(raw) === SUPER_ADMIN_EMAIL;
}

export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
  const atIndex = email.indexOf("@");
  const dotIndex = email.lastIndexOf(".");
  return (
    email.length >= 5 &&
    !email.includes(" ") &&
    !email.includes("/") &&
    atIndex > 0 &&
    dotIndex > atIndex + 1 &&
    dotIndex < email.length - 1
  );
}

export interface BusinessPromo {
  id: string;
  ownerId: string;
  userId: string;
  ownerEmail: string;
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
  directionsClicks: number;
  couponsClaimed: number;
  couponsRedeemed: number;
  isActive: boolean;
  isMerchantCreated: boolean;
  isFeatured: boolean;
}

export function isPromoOwnedBy(
  promo: BusinessPromo,
  uid?: string | null,
  email?: string | null
): boolean {
  const normUserEmail = normalizeEmail(email);
  const normPromoEmail = normalizeEmail(promo.ownerEmail);
  const matchesEmail = Boolean(
    normPromoEmail && normUserEmail && normPromoEmail === normUserEmail
  );
  const matchesUid = Boolean(
    uid && (promo.userId === uid || promo.ownerId === uid)
  );
  return matchesEmail || matchesUid;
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
  totalDirectionsClicks: number;
  totalPromosCount: number;
}

export function calculatePromoConversionRate(promo: BusinessPromo): number {
  if (promo.viewsCount <= 0) return 0;
  const interactions =
    promo.whatsappClicks + promo.directionsClicks + promo.couponsClaimed;
  return (interactions * 100) / promo.viewsCount;
}

export function formatConversionRate(ratePercent: number): string {
  return `${Math.max(0, ratePercent).toFixed(1)}%`;
}

export function buildPromoReportWhatsappText(promo: BusinessPromo): string {
  const conversion = formatConversionRate(calculatePromoConversionRate(promo));
  const discountLabel =
    promo.discountPercent > 0 ? ` (-${promo.discountPercent}% OFF)` : "";
  return [
    "*Reporte de Rendimiento - Virú Business*",
    `Comercio: ${promo.businessName}`,
    `Oferta: ${promo.offerTitle}${discountLabel}`,
    "",
    `• Vistas totales: ${promo.viewsCount}`,
    `• Clics a WhatsApp: ${promo.whatsappClicks}`,
    `• Clics en 'Cómo llegar': ${promo.directionsClicks}`,
    `• Cupones generados: ${promo.couponsClaimed}`,
    `• Cupones canjeados en caja: ${promo.couponsRedeemed}`,
    `• Tasa de conversión: ${conversion}`,
    "",
    "Virú · Comercios y ofertas locales",
  ].join("\n");
}

export function buildPromoReportWhatsappUrl(promo: BusinessPromo): string {
  return `https://wa.me/?text=${encodeURIComponent(
    buildPromoReportWhatsappText(promo)
  )}`;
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
  latitude?: number;
  longitude?: number;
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

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0, Math.round(earthRadiusMeters * c));
}

export function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function toFiniteCoordinate(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim().replace(",", ".");
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function resolveValidCoordinatePair(
  lat: unknown,
  lng: unknown,
  fallbackLat: unknown = null,
  fallbackLng: unknown = null
): UserGeoLocation {
  const primaryLat = toFiniteCoordinate(lat);
  const primaryLng = toFiniteCoordinate(lng);
  if (
    primaryLat !== null &&
    primaryLng !== null &&
    isValidCoordinatePair(primaryLat, primaryLng)
  ) {
    return { lat: primaryLat, lng: primaryLng };
  }

  const secondaryLat = toFiniteCoordinate(fallbackLat);
  const secondaryLng = toFiniteCoordinate(fallbackLng);
  if (
    secondaryLat !== null &&
    secondaryLng !== null &&
    isValidCoordinatePair(secondaryLat, secondaryLng)
  ) {
    return { lat: secondaryLat, lng: secondaryLng };
  }

  return { ...DEFAULT_VIRU_CENTER };
}

export function parseGoogleMapsCoordinates(raw: string): UserGeoLocation | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    decoded = trimmed;
  }

  const patterns: RegExp[] = [
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/,
    /[?&](?:q|query|destination|ll|center)=(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/i,
    /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/,
  ];

  for (const regex of patterns) {
    const match = regex.exec(decoded);
    if (match) {
      const lat = Number.parseFloat(match[1]);
      const lng = Number.parseFloat(match[2]);
      if (isValidCoordinatePair(lat, lng)) {
        return { lat, lng };
      }
    }
  }
  return null;
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function formatDistance(meters: number): string {
  const roundedMeters = Math.max(0, Math.round(meters));
  return roundedMeters < 1000
    ? `${roundedMeters} m`
    : `${(roundedMeters / 1000).toFixed(1)} km`;
}

export function formatRemainingHours(expiresAtMillis: number): string {
  const diff = Math.max(0, expiresAtMillis - Date.now());
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 24) return `Vigente ${Math.floor(hours / 24)}d`;
  if (hours >= 1) return `Vigente ${hours}h`;
  return "Últimos min";
}
