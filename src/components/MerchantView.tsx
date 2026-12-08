import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import type { User } from "firebase/auth";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  ImagePlus,
  Loader2,
  LogOut,
  MessageCircle,
  QrCode,
  ScanLine,
  Store,
  Ticket,
  UserCircle2,
  X,
} from "lucide-react";
import {
  CATEGORY_META,
  resolvePromoImageSrc,
  type BusinessPromo,
  type Coupon,
  type CouponRedeemResult,
  type MerchantMetrics,
  type PromoCategory,
  type PublishPromoInput,
} from "../types/promo";
import { compressImageFileToDataUrl } from "../utils/imageCompression";
import { CategoryIcon } from "./CategoryBadge";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { ViruLogo } from "./ViruLogo";

interface MerchantViewProps {
  user: User | null;
  promos: BusinessPromo[];
  isLoadingPromos: boolean;
  metrics: MerchantMetrics;
  activeCoupons: Coupon[];
  onSignOut: () => void;
  onPublishPromo: (input: PublishPromoInput) => Promise<void>;
  onLoadSamplePromos: () => Promise<void>;
  onRedeemCode: (rawCode: string) => Promise<CouponRedeemResult>;
  onNotify: (message: string) => void;
}

const CATEGORIES: PromoCategory[] = [
  "FARMACIA",
  "BAR_DISCOTECA",
  "COMIDA",
  "TIENDA",
];
const VALID_HOURS_OPTIONS = [4, 8, 12, 24, 48];

export function MerchantView({
  user,
  promos,
  isLoadingPromos,
  metrics,
  activeCoupons,
  onSignOut,
  onPublishPromo,
  onLoadSamplePromos,
  onRedeemCode,
  onNotify,
}: MerchantViewProps) {
  const [authError, setAuthError] = useState<string | null>(null);

  // Publish Form State
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState<PromoCategory>("COMIDA");
  const [offerTitle, setOfferTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("+51949101999");
  const [address, setAddress] = useState("Av. Virú, 320");
  const [discountPercent, setDiscountPercent] = useState(25);
  const [validHours, setValidHours] = useState(12);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Validator Dialog State
  const [validatorOpen, setValidatorOpen] = useState(false);
  const [validatorCode, setValidatorCode] = useState("");
  const [validatorResult, setValidatorResult] =
    useState<CouponRedeemResult | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!user) {
    return (
      <div className="px-6 py-8 flex flex-col items-center justify-center min-h-[75vh]">
        <div className="w-full max-w-[440px] flex flex-col items-center gap-4">
          <ViruLogo sizeClass="w-16 h-16" />

          <div className="text-center space-y-1">
            <h1 className="text-2xl font-extrabold text-[#F8FAFC]">
              Modo Comercio
            </h1>
            <p className="text-sm font-semibold text-[#FF5A36]">
              Acceso para negocios locales de Virú
            </p>
          </div>

          <div className="w-full rounded-[22px] bg-[#1E293B] border border-[#334155] p-5 space-y-3.5">
            <FeatureRow
              icon={<Store className="w-5 h-5 text-[#FF5A36]" />}
              title="Publica ofertas en segundos"
              subtitle="Sube fotos desde tu celular y aparece al instante en Explorar."
            />
            <FeatureRow
              icon={<Eye className="w-5 h-5 text-[#FF5A36]" />}
              title="Métricas reales de tu local"
              subtitle="Consulta vistas, clics a WhatsApp y cupones canjeados."
            />
            <FeatureRow
              icon={<ScanLine className="w-5 h-5 text-[#FF5A36]" />}
              title="Valida cupones en caja"
              subtitle="Canjea los códigos VB-XXXX-XX de tus clientes de forma segura."
            />
          </div>

          {authError && (
            <div className="w-full rounded-xl bg-[#7F1D1D]/70 border border-[#F87171]/40 px-3 py-2.5 text-xs text-[#FEE2E2] text-center">
              {authError}
            </div>
          )}

          <GoogleSignInButton onError={setAuthError} />

          <p className="text-xs text-[#CBD5E1] text-center">
            Inicia sesión con tu cuenta de Google para publicar promociones y
            gestionar tu comercio.
          </p>
        </div>
      </div>
    );
  }

  const isDataUrl = imageUrl.trim().toLowerCase().startsWith("data:image");

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFormError(null);
    setIsCompressing(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 800);
      setImageUrl(dataUrl);
      onNotify("Foto optimizada (máx. 800px) lista para publicar.");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "No pudimos procesar la imagen seleccionada."
      );
    } finally {
      setIsCompressing(false);
    }
  }

  async function handlePublishSubmit(e: FormEvent) {
    e.preventDefault();
    if (!businessName.trim()) {
      setFormError("Ingresa el nombre de tu negocio.");
      return;
    }
    if (!offerTitle.trim()) {
      setFormError("Ingresa el título de la oferta.");
      return;
    }
    if (isPublishing || isCompressing) return;

    setFormError(null);
    setIsPublishing(true);
    try {
      await onPublishPromo({
        businessName,
        category,
        offerTitle,
        description,
        discountPercent,
        validHours,
        imageUrl,
        whatsappPhone,
        address,
      });
      setBusinessName("");
      setOfferTitle("");
      setDescription("");
      setImageUrl("");
      setDiscountPercent(25);
      setValidHours(12);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "No se pudo publicar en Firestore."
      );
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleSeedClick() {
    if (isSeeding) return;
    setIsSeeding(true);
    try {
      await onLoadSamplePromos();
    } finally {
      setIsSeeding(false);
    }
  }

  async function handleValidate(overrideCode?: string) {
    const code = (overrideCode ?? validatorCode).trim().toUpperCase();
    if (!code || isValidating) return;
    setValidatorCode(code);
    setIsValidating(true);
    try {
      const result = await onRedeemCode(code);
      setValidatorResult(result);
    } finally {
      setIsValidating(false);
    }
  }

  const accountLabel =
    user.email?.trim() || user.displayName?.trim() || "Comercio autenticado";

  return (
    <div className="p-4 space-y-4 pb-8">
      {/* Header + Account Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold text-[#F8FAFC]">
              Modo Comercio
            </h1>
            <p className="text-xs text-[#CBD5E1] mt-0.5">
              Publica promociones en Firestore y valida cupones en caja
            </p>
          </div>
          <div className="w-11 h-11 rounded-[14px] bg-[#312E81] flex items-center justify-center text-[#818CF8]">
            <Store className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-[14px] bg-[#1E293B] border border-[#334155] px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserCircle2 className="w-5 h-5 text-[#FF5A36] shrink-0" />
            <span className="text-xs font-medium text-[#F8FAFC] truncate">
              {accountLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#FF5A36] hover:bg-[#283548] transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Mini Analytics Dashboard */}
      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-[#F8FAFC]">
          Rendimiento en Virú
        </h2>

        <div className="grid grid-cols-3 gap-2.5">
          <MetricCard
            title="Vistas"
            value={metrics.totalViews}
            icon={<Eye className="w-4 h-4 text-[#818CF8]" />}
            iconBg="bg-[#312E81]"
          />
          <MetricCard
            title="WhatsApp"
            value={metrics.totalWhatsappClicks}
            icon={<MessageCircle className="w-4 h-4 text-[#34D399]" />}
            iconBg="bg-[#064E3B]"
          />
          <MetricCard
            title="Canjeados"
            value={metrics.totalCouponsRedeemed}
            icon={<Ticket className="w-4 h-4 text-[#FF5A36]" />}
            iconBg="bg-[#4C190D]"
          />
        </div>

        {/* Validate Coupon CTA */}
        <div className="rounded-[18px] bg-[#111827] border border-[#334155] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">
              Validar cupón en caja
            </p>
            <p className="text-xs text-white/75 mt-0.5">
              Escanea o ingresa el código QR del cliente
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setValidatorCode("");
              setValidatorResult(null);
              setValidatorOpen(true);
            }}
            className="viru-gradient-btn shrink-0 h-11 px-4 rounded-[14px] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
          >
            <QrCode className="w-4 h-4" />
            <span>Validar</span>
          </button>
        </div>
      </div>

      {/* Publish Form */}
      <form
        onSubmit={handlePublishSubmit}
        className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-4 sm:p-5 space-y-4 shadow-lg"
      >
        <div className="flex items-center gap-2">
          <Store className="w-5 h-5 text-[#FF5A36]" />
          <h2 className="text-lg font-extrabold text-[#F8FAFC]">
            Publicar nuevo anuncio
          </h2>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
            Nombre del negocio *
          </label>
          <input
            type="text"
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value);
              setFormError(null);
            }}
            placeholder="Ej. Cevichería Virú o Ferretería El Sol"
            className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
            Categoría del comercio
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-9 px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition ${
                    selected
                      ? meta.chipSelectedClass
                      : "bg-[#0F172A] text-[#CBD5E1] border-[#334155]"
                  }`}
                >
                  <CategoryIcon
                    category={cat}
                    className={`w-3.5 h-3.5 ${
                      selected ? "text-white" : meta.badgeTextClass
                    }`}
                  />
                  <span>{meta.displayName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
            Título de la oferta *
          </label>
          <input
            type="text"
            value={offerTitle}
            onChange={(e) => {
              setOfferTitle(e.target.value);
              setFormError(null);
            }}
            placeholder="Ej. 2x1 en café de especialidad y medialunas"
            className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
            Descripción y condiciones
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalla qué incluye la promoción y cómo aprovecharla..."
            className="w-full p-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
          />
        </div>

        {/* Image URL or Browser Resize Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#CBD5E1]">
            Imagen de la promoción (URL o dispositivo)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="url"
              disabled={isDataUrl || isCompressing}
              value={isDataUrl ? "" : imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setFormError(null);
              }}
              placeholder={
                isDataUrl
                  ? "Foto optimizada adjunta (máx. 800px)"
                  : "https://... (opcional)"
              }
              className="flex-1 min-w-0 h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] disabled:opacity-70 focus:outline-none focus:border-[#FF5A36]"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isCompressing || isPublishing}
              onClick={() => fileInputRef.current?.click()}
              className="shrink-0 h-11 px-3.5 rounded-[14px] border border-[#334155] bg-[#0F172A] hover:bg-[#283548] text-xs font-bold text-[#F8FAFC] inline-flex items-center gap-1.5 transition"
            >
              {isCompressing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4 text-[#FF5A36]" />
              )}
              <span>Subir foto</span>
            </button>
          </div>

          {imageUrl.trim() && (
            <div className="relative h-28 w-full rounded-[14px] overflow-hidden border border-[#334155]">
              <img
                src={resolvePromoImageSrc(imageUrl, category)}
                alt="Vista previa promocional"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl("")}
                aria-label="Quitar imagen"
                className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-[#111827]/80 text-white flex items-center justify-center hover:bg-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
              WhatsApp
            </label>
            <input
              type="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#CBD5E1] mb-1.5">
              Dirección
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>
        </div>

        {/* Discount Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#CBD5E1]">
              Porcentaje de descuento
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#4C190D] text-[#FF5A36] text-xs font-extrabold">
              {discountPercent}% OFF
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={70}
            step={5}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(Number(e.target.value))}
            className="w-full accent-[#FF5A36]"
          />
        </div>

        {/* Validity Hours */}
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#CBD5E1]">
            Horas de vigencia
          </span>
          <div className="flex flex-wrap gap-2">
            {VALID_HOURS_OPTIONS.map((hours) => (
              <button
                key={hours}
                type="button"
                onClick={() => setValidHours(hours)}
                className={`h-9 px-3 rounded-[10px] text-xs font-bold border transition ${
                  validHours === hours
                    ? "bg-[#111827] text-white border-[#FF5A36]"
                    : "bg-[#0F172A] text-[#CBD5E1] border-[#334155]"
                }`}
              >
                {hours}h
              </button>
            ))}
          </div>
        </div>

        {formError && (
          <div className="rounded-xl bg-[#7F1D1D]/70 border border-[#F87171]/40 px-3 py-2.5 text-xs text-[#FEE2E2]">
            {formError}
          </div>
        )}

        <button
          type="submit"
          disabled={isPublishing || isCompressing}
          className="viru-gradient-btn w-full h-[52px] rounded-[14px] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition disabled:opacity-60"
        >
          {isPublishing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Publicando...</span>
            </>
          ) : (
            <span>Publicar en Explorar</span>
          )}
        </button>
      </form>

      {/* Discrete Virú Sample Loader when promociones collection is empty */}
      {promos.length === 0 && !isLoadingPromos && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={isSeeding}
            onClick={handleSeedClick}
            className="text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center gap-2 py-2 px-3 rounded-lg transition"
          >
            {isSeeding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isSeeding
                ? "Cargando ejemplos..."
                : "Cargar promociones de ejemplo de Virú"}
            </span>
          </button>
        </div>
      )}

      {/* Coupon Validator Modal */}
      {validatorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[440px] rounded-[26px] bg-[#1E293B] border border-[#334155] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanLine className="w-5 h-5 text-[#FF5A36]" />
                <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                  Validar Cupón
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setValidatorOpen(false)}
                aria-label="Cerrar validador"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#CBD5E1] hover:bg-[#283548]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#111827] p-4 flex flex-col items-center text-center gap-1.5">
              <ScanLine className="w-9 h-9 text-[#FF5A36]" />
              <p className="text-xs text-white/85">
                Ingresa el código del cliente o selecciona uno activo
              </p>
            </div>

            <input
              type="text"
              value={validatorCode}
              onChange={(e) => {
                setValidatorCode(e.target.value.toUpperCase());
                setValidatorResult(null);
              }}
              placeholder="Código de cupón (ej. VB-XXXX-XX)"
              className="w-full h-12 px-4 rounded-[14px] bg-[#0F172A] border border-[#334155] font-mono text-base font-bold text-[#F8FAFC] placeholder:font-sans placeholder:font-normal placeholder:text-sm placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
            />

            {activeCoupons.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#CBD5E1]">
                  Cupones activos listos para probar:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeCoupons.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleValidate(c.code)}
                      className="px-2.5 py-1 rounded-lg bg-[#0F172A] border border-[#334155] font-mono text-[11px] font-bold text-[#F8FAFC] hover:border-[#FF5A36]"
                    >
                      {c.code} ({c.discountPercent}%)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {validatorResult?.status === "success" && (
              <div className="rounded-[14px] bg-[#D1FAE5] p-3 flex items-start gap-2.5 text-[#065F46]">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold">
                    ¡Cupón {validatorResult.coupon.code} canjeado!
                  </p>
                  <p>
                    {validatorResult.coupon.businessName} ·{" "}
                    {validatorResult.coupon.discountPercent}% OFF aplicado.
                  </p>
                </div>
              </div>
            )}

            {validatorResult?.status === "already_redeemed" && (
              <div className="rounded-[14px] bg-[#FEF3C7] p-3 flex items-start gap-2.5 text-[#111827]">
                <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
                <p className="text-xs font-medium">
                  El cupón {validatorResult.coupon.code} ya fue canjeado
                  anteriormente.
                </p>
              </div>
            )}

            {validatorResult?.status === "not_found" && (
              <div className="rounded-[14px] bg-[#FEE2E2] p-3 flex items-start gap-2.5 text-[#DC2626]">
                <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-xs font-medium">
                  No encontramos un cupón con código {validatorResult.code}.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={!validatorCode.trim() || isValidating}
              onClick={() => handleValidate()}
              className="viru-gradient-btn w-full h-12 rounded-[14px] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isValidating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>Canjear en Caja</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  title,
  value,
  icon,
  iconBg,
}: {
  title: string;
  value: number;
  icon: ReactNode;
  iconBg: string;
}) {
  return (
    <div className="rounded-[18px] bg-[#1E293B] border border-[#334155] p-3 space-y-2">
      <div
        className={`w-8 h-8 rounded-[10px] ${iconBg} flex items-center justify-center`}
      >
        {icon}
      </div>
      <p className="text-xl font-extrabold text-[#F8FAFC]">{value}</p>
      <p className="text-[11px] font-semibold text-[#CBD5E1]">{title}</p>
    </div>
  );
}

function FeatureRow({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="pt-0.5 shrink-0">{icon}</div>
      <div>
        <p className="text-sm font-bold text-[#F8FAFC]">{title}</p>
        <p className="text-xs text-[#CBD5E1] mt-0.5">{subtitle}</p>
      </div>
    </div>
  );
}
