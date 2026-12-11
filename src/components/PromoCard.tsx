import { useEffect, useRef } from "react";
import {
  Clock,
  MapPin,
  MessageCircle,
  Navigation,
  QrCode,
  Ticket,
} from "lucide-react";
import {
  calculateHaversineMeters,
  evaluateBusinessSchedule,
  formatDistance,
  formatRemainingHours,
  resolvePromoImageSrc,
  resolveValidCoordinatePair,
  type BusinessPromo,
  type LocationPermissionStatus,
  type UserGeoLocation,
} from "../types/promo";
import { CategoryBadge } from "./CategoryBadge";

interface PromoCardProps {
  promo: BusinessPromo;
  currentMinutesOfDay: number;
  userLocation: UserGeoLocation | null;
  locationStatus?: LocationPermissionStatus;
  isAlreadyClaimed: boolean;
  onVisible: (promoId: string) => void;
  onClaimCoupon: (promoId: string) => void;
  onWhatsappClick: (promo: BusinessPromo) => void;
  onDirectionsClick: (promo: BusinessPromo) => void;
}

export function PromoCard({
  promo,
  currentMinutesOfDay,
  userLocation,
  locationStatus = "prompt",
  isAlreadyClaimed,
  onVisible,
  onClaimCoupon,
  onWhatsappClick,
  onDirectionsClick,
}: PromoCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const trackedRef = useRef(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || trackedRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !trackedRef.current) {
          trackedRef.current = true;
          onVisible(promo.id);
        }
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [promo.id, onVisible]);

  const imgSrc = resolvePromoImageSrc(promo.imageKey, promo.category);
  const fallbackSrc = resolvePromoImageSrc("", promo.category);
  const schedule = evaluateBusinessSchedule(
    promo.openTime,
    promo.closeTime,
    promo.is24Hours,
    promo.manualStatus,
    currentMinutesOfDay
  );
  const targetCoords = resolveValidCoordinatePair(promo.latitude, promo.longitude);
  const locationPillText = userLocation
    ? formatDistance(
        calculateHaversineMeters(
          userLocation.lat,
          userLocation.lng,
          targetCoords.lat,
          targetCoords.lng
        )
      )
    : locationStatus === "requesting"
      ? "Ubicando GPS..."
      : promo.address.trim() || promo.neighborhood.trim() || "Centro de Virú";

  return (
    <article
      ref={cardRef}
      className={`rounded-[22px] bg-[#1E293B] border overflow-hidden transition-transform active:scale-[0.99] ${
        promo.isFeatured
          ? "border-[#F59E0B] ring-1 ring-[#FF8C00]/60 shadow-[0_0_24px_rgba(245,158,11,0.22)]"
          : "border-[#334155] shadow-lg"
      }`}
    >
      {/* Flexible uncropped photo header: blurred dark ambient backdrop + full object-contain image */}
      <div className="relative w-full min-h-[220px] max-h-[420px] bg-[#0B1120] overflow-hidden flex items-center justify-center">
        {/* Subtle blurred ambient background */}
        <img
          src={imgSrc}
          alt=""
          aria-hidden="true"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== window.location.origin + fallbackSrc) {
              target.src = fallbackSrc;
            }
          }}
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-[#0F172A]/45" />

        {/* Full uncropped foreground photo */}
        <img
          src={imgSrc}
          alt={`Foto de ${promo.businessName}`}
          loading="lazy"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== window.location.origin + fallbackSrc) {
              target.src = fallbackSrc;
            }
          }}
          className="relative z-10 w-full max-h-[420px] min-h-[220px] object-contain"
        />

        {/* Top & bottom legibility scrim */}
        <div className="absolute inset-0 z-10 bg-gradient-to-b from-black/45 via-transparent to-black/65 pointer-events-none" />

        {/* Top Row: ⭐ DESTACADO VIP Badge + Optional Discount Pill + Open/Closed Status */}
        <div className="absolute top-3 inset-x-3 z-20 flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {promo.isFeatured && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-[12px] bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#FF7A18] border border-[#FEF08A] text-[#1F1300] text-[11px] font-extrabold tracking-wide uppercase shadow-md">
                ⭐ DESTACADO
              </span>
            )}
            {promo.discountPercent > 0 && (
              <span className="px-3 py-1 rounded-[12px] bg-[#FF5A36] text-white text-xs font-extrabold shadow-md">
                -{promo.discountPercent}% OFF
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${
              schedule.isOpen
                ? "bg-[#D1FAE5] text-[#065F46]"
                : "bg-[#FEE2E2] text-[#DC2626]"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                schedule.isOpen ? "bg-[#059669]" : "bg-[#DC2626]"
              }`}
            />
            <span className="truncate max-w-[215px]">{schedule.badgeLabel}</span>
          </span>
        </div>

        {/* Bottom Overlay: Category Badge + Distance Pill */}
        <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2">
          <CategoryBadge category={promo.category} />

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111827]/85 text-white text-[11px] font-bold max-w-[195px]">
            <MapPin className="w-3.5 h-3.5 text-[#FF5A36] shrink-0" />
            <span className="truncate">{locationPillText}</span>
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-extrabold text-[#F8FAFC] truncate">
              {promo.businessName}
            </h3>
            <p className="text-xs text-[#CBD5E1] truncate">
              {promo.subcategory} · {promo.neighborhood}
            </p>
          </div>

          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#283548] text-[#CBD5E1] text-[11px] font-semibold">
            <Clock className="w-3 h-3" />
            {formatRemainingHours(promo.expiresAtMillis)}
          </span>
        </div>

        <p className="text-base font-bold text-[#F8FAFC] leading-snug">
          {promo.offerTitle}
        </p>

        <p className="text-sm text-[#CBD5E1] line-clamp-2 leading-relaxed">
          {promo.description}
        </p>

        <div className="pt-1 space-y-2.5">
          {isAlreadyClaimed ? (
            <button
              type="button"
              onClick={() => onClaimCoupon(promo.id)}
              className="w-full h-12 rounded-[14px] bg-[#6366F1] hover:bg-[#4F46E5] text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.985]"
            >
              <QrCode className="w-[18px] h-[18px]" />
              <span>Ver mi Cupón QR</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onClaimCoupon(promo.id)}
              className="viru-gradient-btn w-full h-12 rounded-[14px] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-[0.985]"
            >
              <Ticket className="w-[18px] h-[18px]" />
              <span>Obtener Cupón</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onWhatsappClick(promo)}
              className="h-12 rounded-[12px] border border-[#16A34A]/45 bg-[#16A34A]/10 hover:bg-[#16A34A]/20 text-[#4ADE80] font-bold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => onDirectionsClick(promo)}
              className="h-12 rounded-[12px] border border-[#2563EB]/45 bg-[#2563EB]/10 hover:bg-[#2563EB]/20 text-[#60A5FA] font-bold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Navigation className="w-4 h-4" />
              <span>Cómo llegar</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
