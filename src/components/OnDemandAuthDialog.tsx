import { useState } from "react";
import { Ticket, X } from "lucide-react";
import type { BusinessPromo } from "../types/promo";
import { CategoryBadge } from "./CategoryBadge";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { ViruLogo } from "./ViruLogo";

interface OnDemandAuthDialogProps {
  open: boolean;
  targetPromo: BusinessPromo | null;
  onClose: () => void;
}

export function OnDemandAuthDialog({
  open,
  targetPromo,
  onClose,
}: OnDemandAuthDialogProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[440px] rounded-[28px] bg-[#1E293B] border border-[#334155] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <ViruLogo sizeClass="w-10 h-10" />
            <span className="text-base font-bold text-[#F8FAFC]">
              Virú Business
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#CBD5E1] hover:bg-[#283548] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {targetPromo ? (
          <div className="rounded-2xl bg-[#4C190D]/70 border border-[#FF5A36]/30 p-3.5 mb-4 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
              <CategoryBadge category={targetPromo.category} />
              {targetPromo.discountPercent > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-[#FF5A36] text-white text-[11px] font-extrabold">
                  -{targetPromo.discountPercent}% OFF
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-[#F8FAFC]">
              {targetPromo.businessName}
            </p>
            <p className="text-xs text-[#FFD8CE]">{targetPromo.offerTitle}</p>
          </div>
        ) : (
          <div className="flex justify-center mb-4">
            <div className="w-14 h-14 rounded-2xl bg-[#4C190D] flex items-center justify-center text-[#FF5A36]">
              <Ticket className="w-7 h-7" />
            </div>
          </div>
        )}

        <div className="text-center space-y-2 mb-5">
          <h2 className="text-xl font-extrabold text-[#F8FAFC]">
            {targetPromo
              ? "Inicia sesión para guardar tu cupón"
              : "Inicia sesión en Virú Business"}
          </h2>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            {targetPromo
              ? "Conecta tu cuenta de Google para generar tu código QR al instante, guardarlo en Mis Cupones y mostrarlo en caja."
              : "Guarda tus cupones QR, reclama descuentos locales y accede al panel de comercios de Virú."}
          </p>
        </div>

        {errorMessage && (
          <div className="mb-4 rounded-xl bg-[#7F1D1D]/60 border border-[#F87171]/30 px-3 py-2.5 text-xs text-[#FEE2E2] text-center">
            {errorMessage}
          </div>
        )}

        <GoogleSignInButton onError={setErrorMessage} />

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full py-2.5 text-sm font-semibold text-[#CBD5E1] hover:text-white transition"
        >
          Ahora no, seguir explorando
        </button>
      </div>
    </div>
  );
}
