import { CheckCircle2, Copy, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { Coupon } from "../types/promo";
import { CategoryBadge } from "./CategoryBadge";

interface CouponQrDialogProps {
  coupon: Coupon | null;
  onClose: () => void;
  onCopyCode: (code: string) => void;
}

export function CouponQrDialog({
  coupon,
  onClose,
  onCopyCode,
}: CouponQrDialogProps) {
  if (!coupon) return null;

  async function handleCopy() {
    if (!coupon) return;
    try {
      await navigator.clipboard.writeText(coupon.code);
      onCopyCode(coupon.code);
    } catch {
      onCopyCode(coupon.code);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[420px] rounded-[28px] bg-[#1E293B] border border-[#334155] p-6 shadow-2xl flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-2">
          <CategoryBadge category={coupon.category} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de cupón"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#CBD5E1] hover:bg-[#283548] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <h2 className="text-xl font-extrabold text-[#F8FAFC] text-center">
          {coupon.businessName}
        </h2>
        <p className="text-sm text-[#CBD5E1] text-center mt-1 mb-4">
          {coupon.offerTitle}
        </p>

        <div className="p-4 rounded-2xl bg-white shadow-md mb-4">
          <QRCodeSVG
            value={coupon.qrPayload || coupon.code}
            size={196}
            bgColor="#FFFFFF"
            fgColor="#111827"
            level="M"
          />
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full rounded-[14px] bg-[#283548] border border-[#334155] px-4 py-3.5 flex items-center justify-between hover:border-[#FF5A36]/60 transition"
        >
          <div className="text-left">
            <span className="block text-[10px] font-bold tracking-wider text-[#CBD5E1]">
              CÓDIGO PARA CAJA
            </span>
            <span className="font-mono text-xl font-bold text-[#F8FAFC]">
              {coupon.code}
            </span>
          </div>
          <Copy className="w-5 h-5 text-[#FF5A36]" />
        </button>

        <div className="w-full border-t border-[#334155] my-3.5" />

        <div className="flex items-start gap-2 text-xs text-[#CBD5E1] mb-4 w-full">
          <CheckCircle2
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              coupon.isRedeemed ? "text-[#CBD5E1]" : "text-[#34D399]"
            }`}
          />
          <span>
            {coupon.isRedeemed
              ? "Este cupón ya fue canjeado en caja."
              : "Muestra este QR o el código al pagar. Guardado en Mis Cupones."}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-[14px] bg-[#111827] hover:bg-[#0F172A] text-white font-bold text-sm transition"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
