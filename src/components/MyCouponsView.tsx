import { useState } from "react";
import type { User } from "firebase/auth";
import { CheckCircle2, Clock, Compass, QrCode, Ticket } from "lucide-react";
import {
  formatRemainingHours,
  type Coupon,
  type CouponFilterTab,
} from "../types/promo";
import { CategoryBadge } from "./CategoryBadge";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface MyCouponsViewProps {
  user: User | null;
  activeCoupons: Coupon[];
  redeemedCoupons: Coupon[];
  selectedFilter: CouponFilterTab;
  onSelectFilter: (filter: CouponFilterTab) => void;
  onOpenCouponQr: (coupon: Coupon) => void;
  onNavigateToExplore: () => void;
}

export function MyCouponsView({
  user,
  activeCoupons,
  redeemedCoupons,
  selectedFilter,
  onSelectFilter,
  onOpenCouponQr,
  onNavigateToExplore,
}: MyCouponsViewProps) {
  const [authError, setAuthError] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="p-4 space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F8FAFC]">
            Mis Cupones
          </h1>
          <p className="text-xs text-[#CBD5E1] mt-0.5">
            Presenta tu código QR en caja para aplicar el descuento
          </p>
        </div>

        <div className="rounded-[24px] bg-[#1E293B] border border-[#334155] px-6 py-8 flex flex-col items-center text-center gap-3.5 shadow-lg">
          <div className="w-16 h-16 rounded-[18px] bg-[#4C190D] flex items-center justify-center text-[#FF5A36]">
            <Ticket className="w-8 h-8" />
          </div>

          <h2 className="text-xl font-extrabold text-[#F8FAFC]">
            Guarda tus cupones QR
          </h2>
          <p className="text-sm text-[#CBD5E1] max-w-sm leading-relaxed">
            Inicia sesión con Google para guardar tus cupones reclamados,
            revisar su vigencia y mostrarlos al pagar en los comercios de Virú.
          </p>

          {authError && (
            <div className="w-full rounded-xl bg-[#7F1D1D]/70 border border-[#F87171]/40 px-3 py-2 text-xs text-[#FEE2E2]">
              {authError}
            </div>
          )}

          <div className="w-full pt-1">
            <GoogleSignInButton onError={setAuthError} />
          </div>
        </div>
      </div>
    );
  }

  const displayed =
    selectedFilter === "active" ? activeCoupons : redeemedCoupons;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F8FAFC]">
            Mis Cupones
          </h1>
          <p className="text-xs text-[#CBD5E1] mt-0.5">
            Presenta tu código QR en caja para aplicar el descuento
          </p>
        </div>

        <span className="shrink-0 px-3 py-1 rounded-full bg-[#4C190D] text-[#FF5A36] text-xs font-bold">
          {activeCoupons.length} activos
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onSelectFilter("active")}
          className={`h-9 px-4 rounded-full text-xs font-bold border transition ${
            selectedFilter === "active"
              ? "bg-[#111827] text-white border-[#475569]"
              : "bg-[#1E293B] text-[#CBD5E1] border-[#334155]"
          }`}
        >
          Activos ({activeCoupons.length})
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter("redeemed")}
          className={`h-9 px-4 rounded-full text-xs font-bold border transition ${
            selectedFilter === "redeemed"
              ? "bg-[#059669] text-white border-[#059669]"
              : "bg-[#1E293B] text-[#CBD5E1] border-[#334155]"
          }`}
        >
          Canjeados ({redeemedCoupons.length})
        </button>
      </div>

      {displayed.length === 0 ? (
        <div className="rounded-[24px] bg-[#1E293B] border border-[#334155] px-6 py-9 flex flex-col items-center text-center gap-3">
          <div className="w-16 h-16 rounded-[18px] bg-[#4C190D] flex items-center justify-center text-[#FF5A36]">
            <Ticket className="w-8 h-8" />
          </div>
          <h2 className="text-base font-bold text-[#F8FAFC]">
            {selectedFilter === "active"
              ? "Aún no tienes cupones guardados"
              : "Aún no has canjeado cupones"}
          </h2>
          <p className="text-sm text-[#CBD5E1] max-w-sm">
            {selectedFilter === "active"
              ? "Explora las ofertas de Virú y toca Obtener Cupón para generar tu código QR."
              : "Cuando un comercio valide tu cupón QR en caja, aparecerá aquí tu historial."}
          </p>
          {selectedFilter === "active" && (
            <button
              type="button"
              onClick={onNavigateToExplore}
              className="viru-gradient-btn mt-1 h-12 px-5 rounded-[14px] text-white font-bold text-sm inline-flex items-center gap-2 shadow-md"
            >
              <Compass className="w-4 h-4" />
              <span>Explorar ofertas</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {displayed.map((coupon) => (
            <article
              key={coupon.id}
              onClick={() => onOpenCouponQr(coupon)}
              className={`rounded-[20px] bg-[#1E293B] p-4 border cursor-pointer transition hover:border-[#FF5A36]/50 ${
                coupon.isRedeemed
                  ? "opacity-75 border-[#334155]"
                  : "border-[#FF5A36]/30 shadow-md"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <CategoryBadge category={coupon.category} />

                {coupon.isRedeemed ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                    Canjeado
                  </span>
                ) : coupon.discountPercent > 0 ? (
                  <span className="px-2.5 py-1 rounded-[10px] bg-[#FF5A36] text-white text-[11px] font-extrabold">
                    -{coupon.discountPercent}% OFF
                  </span>
                ) : null}
              </div>

              <h3 className="text-lg font-extrabold text-[#F8FAFC]">
                {coupon.businessName}
              </h3>
              <p className="text-sm text-[#CBD5E1] line-clamp-2">
                {coupon.offerTitle}
              </p>

              <div className="border-t border-[#334155] my-3" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="block text-[10px] font-bold text-[#CBD5E1]">
                    CÓDIGO
                  </span>
                  <span className="font-mono text-base font-bold text-[#F8FAFC]">
                    {coupon.code}
                  </span>
                  {!coupon.isRedeemed && (
                    <span className="flex items-center gap-1 text-[11px] text-[#CBD5E1] mt-0.5">
                      <Clock className="w-3 h-3" />
                      {formatRemainingHours(coupon.expiresAtMillis)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCouponQr(coupon);
                  }}
                  className={`h-11 px-4 rounded-[12px] text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    coupon.isRedeemed
                      ? "bg-[#283548] text-[#F8FAFC]"
                      : "bg-[#111827] text-white hover:bg-[#0F172A]"
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>{coupon.isRedeemed ? "Ver detalle" : "Mostrar QR"}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
