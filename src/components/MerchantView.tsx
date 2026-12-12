import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  ImagePlus,
  Loader2,
  LocateFixed,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  PauseCircle,
  Pencil,
  PlayCircle,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Ticket,
  Trash2,
  TrendingUp,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import {
  CATEGORY_META,
  DEFAULT_VIRU_CENTER,
  buildActivationWhatsappUrl,
  buildPlanWhatsappUrl,
  buildPromoReportWhatsappUrl,
  calculatePromoConversionRate,
  defaultVipExpiryIsoDate,
  evaluateBusinessSchedule,
  formatConversionRate,
  formatExpiryDateShort,
  isMerchantExpired,
  isPromoOwnedBy,
  isValidCoordinatePair,
  parseGoogleMapsCoordinates,
  parseIsoDateToEndOfDayMillis,
  resolvePromoImageSrc,
  resolveValidCoordinatePair,
  type AuthorizedMerchant,
  type BusinessPromo,
  type Coupon,
  type CouponRedeemResult,
  type ManualOpenStatus,
  type MerchantAccessRole,
  type MerchantMetrics,
  type PromoCategory,
  type PublishPromoInput,
} from "../types/promo";
import {
  FREEMIUM_LIMIT_FRIENDLY_MESSAGE,
  formatFirestorePublishError,
  isPermissionDeniedError,
} from "../services/promoService";
import { compressImageFileToDataUrl } from "../utils/imageCompression";
import { CategoryBadge, CategoryIcon } from "./CategoryBadge";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { ViruLogo } from "./ViruLogo";

interface MerchantViewProps {
  user: User | null;
  accessRole: MerchantAccessRole;
  currentMerchantRecord: AuthorizedMerchant | null;
  promos: BusinessPromo[];
  manageablePromos: BusinessPromo[];
  authorizedMerchants: AuthorizedMerchant[];
  adminContactWhatsapp: string;
  currentMinutesOfDay: number;
  isLoadingPromos: boolean;
  metrics: MerchantMetrics;
  activeCoupons: Coupon[];
  upgradeModalOpen: boolean;
  onOpenUpgradeModal: () => void;
  onCloseUpgradeModal: () => void;
  onSignOut: () => void;
  onPublishPromo: (input: PublishPromoInput) => Promise<boolean>;
  onUpdatePromo: (promoId: string, input: PublishPromoInput) => Promise<void>;
  onUpdateManualStatus: (
    promo: BusinessPromo,
    status: ManualOpenStatus
  ) => Promise<void>;
  onTogglePromoActive: (promo: BusinessPromo) => Promise<void>;
  onTogglePromoFeatured: (promo: BusinessPromo) => Promise<void>;
  onDeletePromo: (promo: BusinessPromo) => Promise<void>;
  onLoadSamplePromos: () => Promise<void>;
  onRedeemCode: (rawCode: string) => Promise<CouponRedeemResult>;
  onAuthorizeMerchant: (
    email: string,
    businessName: string,
    expiresAtMillis: number | null
  ) => Promise<void>;
  onToggleAuthorizedMerchant: (merchant: AuthorizedMerchant) => Promise<void>;
  onRemoveAuthorizedMerchant: (merchant: AuthorizedMerchant) => Promise<void>;
  onSaveAdminWhatsapp: (phone: string) => Promise<void>;
  onNotify: (message: string) => void;
}

const CATEGORIES: PromoCategory[] = [
  "FARMACIA",
  "BAR_DISCOTECA",
  "COMIDA",
  "TIENDA",
];
const VALID_HOURS_OPTIONS = [4, 8, 12, 24, 48];

function parseDiscountInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.min(90, Math.max(0, parsed));
}

export function MerchantView({
  user,
  accessRole,
  currentMerchantRecord,
  promos,
  manageablePromos,
  authorizedMerchants,
  adminContactWhatsapp,
  currentMinutesOfDay,
  isLoadingPromos,
  metrics,
  activeCoupons,
  upgradeModalOpen,
  onOpenUpgradeModal,
  onCloseUpgradeModal,
  onSignOut,
  onPublishPromo,
  onUpdatePromo,
  onUpdateManualStatus,
  onTogglePromoActive,
  onTogglePromoFeatured,
  onDeletePromo,
  onLoadSamplePromos,
  onRedeemCode,
  onAuthorizeMerchant,
  onToggleAuthorizedMerchant,
  onRemoveAuthorizedMerchant,
  onSaveAdminWhatsapp,
  onNotify,
}: MerchantViewProps) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminSection, setAdminSection] = useState<"ads" | "stores">("ads");

  // Store Management State (Super Admin)
  const [newMerchantEmail, setNewMerchantEmail] = useState("");
  const [newMerchantName, setNewMerchantName] = useState("");
  const [newMerchantExpiry, setNewMerchantExpiry] = useState(() =>
    defaultVipExpiryIsoDate(30)
  );
  const [isAddingMerchant, setIsAddingMerchant] = useState(false);
  const [addMerchantError, setAddMerchantError] = useState<string | null>(null);
  const [adminWhatsappDraft, setAdminWhatsappDraft] = useState(adminContactWhatsapp);
  const [isSavingWhatsapp, setIsSavingWhatsapp] = useState(false);
  const [promoPendingDelete, setPromoPendingDelete] = useState<BusinessPromo | null>(null);
  const [merchantPendingDelete, setMerchantPendingDelete] = useState<AuthorizedMerchant | null>(null);
  const [reportPromoId, setReportPromoId] = useState<string | null>(null);

  useEffect(() => {
    setAdminWhatsappDraft(adminContactWhatsapp);
  }, [adminContactWhatsapp]);

  // Publish / Edit Form State
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState<PromoCategory>("COMIDA");
  const [offerTitle, setOfferTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("+51949101999");
  const [address, setAddress] = useState("Av. Virú, 320");
  const [latitude, setLatitude] = useState<number>(DEFAULT_VIRU_CENTER.lat);
  const [longitude, setLongitude] = useState<number>(DEFAULT_VIRU_CENTER.lng);
  const [hasCustomCoords, setHasCustomCoords] = useState(false);
  const [mapsLinkInput, setMapsLinkInput] = useState("");
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [discountInput, setDiscountInput] = useState("");
  const [validHours, setValidHours] = useState(12);
  const [openTime, setOpenTime] = useState("08:00");
  const [closeTime, setCloseTime] = useState("18:00");
  const [is24Hours, setIs24Hours] = useState(false);
  const [manualStatus, setManualStatus] = useState<ManualOpenStatus>("auto");
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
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
  const formContainerRef = useRef<HTMLFormElement | null>(null);
  const pricingSectionRef = useRef<HTMLElement | null>(null);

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
  const parsedDiscount = parseDiscountInput(discountInput);
  const isSuperAdmin = accessRole === "super_admin";
  const isVip = accessRole === "authorized";
  const isFreemium = accessRole === "freemium";
  const canUseDashboard = accessRole !== "loading";

  const ownedPromoIds = new Set<string>();
  for (const p of [...manageablePromos, ...promos]) {
    if (isPromoOwnedBy(p, user.uid, user.email)) {
      ownedPromoIds.add(p.id);
    }
  }
  const ownedPromosCount = Math.max(metrics.totalPromosCount, ownedPromoIds.size);
  const isPublishBlockedByFreemiumLimit =
    !editingPromoId &&
    !isSuperAdmin &&
    !isVip &&
    canUseDashboard &&
    ownedPromosCount >= 1;

  function resetForm() {
    setEditingPromoId(null);
    setBusinessName("");
    setCategory("COMIDA");
    setOfferTitle("");
    setDescription("");
    setImageUrl("");
    setWhatsappPhone("+51949101999");
    setAddress("Av. Virú, 320");
    setLatitude(DEFAULT_VIRU_CENTER.lat);
    setLongitude(DEFAULT_VIRU_CENTER.lng);
    setHasCustomCoords(false);
    setMapsLinkInput("");
    setGpsStatusText(null);
    setDiscountInput("");
    setValidHours(12);
    setOpenTime("08:00");
    setCloseTime("18:00");
    setIs24Hours(false);
    setManualStatus("auto");
    setFormError(null);
  }

  function startEditingPromo(promo: BusinessPromo) {
    const safeCoords = resolveValidCoordinatePair(promo.latitude, promo.longitude);
    setEditingPromoId(promo.id);
    setBusinessName(promo.businessName);
    setCategory(promo.category);
    setOfferTitle(promo.offerTitle);
    setDescription(promo.description);
    setImageUrl(promo.imageKey);
    setWhatsappPhone(promo.whatsappPhone);
    setAddress(promo.address);
    setLatitude(safeCoords.lat);
    setLongitude(safeCoords.lng);
    setHasCustomCoords(true);
    setMapsLinkInput("");
    setGpsStatusText(
      `Ubicación guardada: ${safeCoords.lat.toFixed(5)}, ${safeCoords.lng.toFixed(5)}`
    );
    setDiscountInput(promo.discountPercent > 0 ? String(promo.discountPercent) : "");
    setValidHours(promo.validHours);
    setOpenTime(promo.openTime);
    setCloseTime(promo.closeTime);
    setIs24Hours(promo.is24Hours);
    setManualStatus(promo.manualStatus);
    setFormError(null);
    formContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleUseCurrentGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatusText("Tu navegador no admite GPS. Pega un enlace de Google Maps.");
      return;
    }

    const onSuccess = (position: GeolocationPosition) => {
      const lat = Number(position.coords.latitude.toFixed(6));
      const lng = Number(position.coords.longitude.toFixed(6));
      setIsLocatingGps(false);
      if (!isValidCoordinatePair(lat, lng)) {
        setGpsStatusText(
          "No pudimos validar las coordenadas GPS. Pega un enlace de Google Maps."
        );
        return;
      }
      setLatitude(lat);
      setLongitude(lng);
      setHasCustomCoords(true);
      setGpsStatusText(`GPS capturado: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      onNotify("Ubicación GPS exacta del local capturada.");
    };

    const onFinalError = (error: GeolocationPositionError) => {
      setIsLocatingGps(false);
      if (error.code === error.PERMISSION_DENIED) {
        setGpsStatusText(
          "Permiso de ubicación denegado. Actívalo o pega un enlace de Google Maps."
        );
      } else {
        setGpsStatusText(
          "No pudimos obtener el GPS ahora. Intenta de nuevo o pega un enlace de Google Maps."
        );
      }
    };

    setIsLocatingGps(true);
    setGpsStatusText(null);
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          onFinalError(error);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          onFinalError,
          {
            enableHighAccuracy: false,
            timeout: 10_000,
            maximumAge: 60_000,
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 0,
      }
    );
  }

  function handleMapsLinkChange(raw: string) {
    setMapsLinkInput(raw);
    const parsed = parseGoogleMapsCoordinates(raw);
    if (parsed) {
      setLatitude(parsed.lat);
      setLongitude(parsed.lng);
      setHasCustomCoords(true);
      setGpsStatusText(
        `Coordenadas detectadas: ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`
      );
    } else if (!raw.trim() && !hasCustomCoords) {
      setGpsStatusText(null);
    }
  }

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

  function scrollToPricingSection() {
    pricingSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handlePublishSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingPromoId && !isSuperAdmin) {
      if (!canUseDashboard) {
        setFormError("Verificando tu plan comercial en Firestore. Intenta nuevamente en un momento.");
        return;
      }
      if (!isVip && ownedPromosCount >= 1) {
        setFormError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        return;
      }
    }
    if (!businessName.trim()) {
      setFormError("Ingresa el nombre de tu negocio.");
      return;
    }
    if (!offerTitle.trim()) {
      setFormError("Ingresa el título de la oferta.");
      return;
    }
    if (isPublishing || isCompressing) return;

    const payload: PublishPromoInput = {
      businessName,
      category,
      offerTitle,
      description,
      discountPercent: parsedDiscount,
      validHours,
      openTime: is24Hours ? "00:00" : openTime,
      closeTime: is24Hours ? "23:59" : closeTime,
      is24Hours,
      manualStatus,
      imageUrl,
      whatsappPhone,
      address,
      latitude,
      longitude,
    };

    setFormError(null);
    setIsPublishing(true);
    try {
      if (editingPromoId) {
        await onUpdatePromo(editingPromoId, payload);
        resetForm();
      } else {
        const userEmailLower = (user?.email ?? "").trim().toLowerCase();
        if (userEmailLower !== "tvacila@gmail.com") {
          let hasActiveVipDoc = false;
          if (userEmailLower) {
            try {
              const vipSnap = await getDoc(
                doc(db, "comercios_autorizados", userEmailLower)
              );
              if (vipSnap.exists()) {
                const vipData = vipSnap.data();
                const isActive = vipData.activo !== false;
                const notExpired =
                  !vipData.fechaVencimiento ||
                  (typeof vipData.fechaVencimiento.toMillis === "function"
                    ? vipData.fechaVencimiento.toMillis() > Date.now()
                    : true);
                hasActiveVipDoc = isActive && notExpired;
              }
            } catch {
              hasActiveVipDoc = false;
            }
          }

          if (!hasActiveVipDoc) {
            if (userEmailLower) {
              const snapshot = await getDocs(
                query(
                  collection(db, "promociones"),
                  where("ownerEmail", "==", userEmailLower)
                )
              );
              if (snapshot.size >= 1) {
                setFormError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
                return;
              }
            }
            if (user?.uid) {
              const byUidSnap = await getDocs(
                query(
                  collection(db, "promociones"),
                  where("userId", "==", user.uid)
                )
              );
              if (byUidSnap.size >= 1) {
                setFormError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
                return;
              }
            }
          }
        }

        const published = await onPublishPromo(payload);
        if (published) {
          resetForm();
        } else {
          setFormError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        }
      }
    } catch (err) {
      const errMessage = (
        err instanceof Error ? err.message : String(err ?? "")
      ).toLowerCase();
      const errCode =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code ?? "").toLowerCase()
          : "";
      const isStrictSuperAdmin =
        (user?.email?.trim().toLowerCase() ?? "") === "tvacila@gmail.com";
      const isNonAdminAtLimit = !isStrictSuperAdmin && ownedPromosCount >= 1;

      if (
        isPermissionDeniedError(err) ||
        errMessage.includes("missing or insufficient permissions") ||
        errMessage.includes("permission-denied") ||
        errMessage.includes("insufficient permissions") ||
        errMessage.includes("permission") ||
        errCode.includes("permission") ||
        isNonAdminAtLimit
      ) {
        setFormError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
      } else {
        setFormError(
          formatFirestorePublishError(
            err,
            "No se pudo guardar en Firestore. Intenta nuevamente."
          )
        );
      }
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

  async function handleAuthorizeSubmit(e: FormEvent) {
    e.preventDefault();
    if (isAddingMerchant) return;
    const trimmedExpiry = newMerchantExpiry.trim();
    const expiresAtMillis = trimmedExpiry
      ? parseIsoDateToEndOfDayMillis(trimmedExpiry)
      : null;
    if (trimmedExpiry && expiresAtMillis === null) {
      setAddMerchantError(
        "Formato de fecha inválido. Usa YYYY-MM-DD (ej. 2026-12-31) o déjalo vacío."
      );
      return;
    }
    setAddMerchantError(null);
    setIsAddingMerchant(true);
    try {
      await onAuthorizeMerchant(
        newMerchantEmail,
        newMerchantName,
        expiresAtMillis
      );
      setNewMerchantEmail("");
      setNewMerchantName("");
      setNewMerchantExpiry(defaultVipExpiryIsoDate(30));
    } catch (err) {
      setAddMerchantError(
        err instanceof Error ? err.message : "No se pudo autorizar el correo."
      );
    } finally {
      setIsAddingMerchant(false);
    }
  }

  async function handleSaveWhatsappSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSavingWhatsapp) return;
    setIsSavingWhatsapp(true);
    try {
      await onSaveAdminWhatsapp(adminWhatsappDraft);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "No se pudo guardar el número."
      );
    } finally {
      setIsSavingWhatsapp(false);
    }
  }

  const accountLabel =
    user.email?.trim() || user.displayName?.trim() || "Comercio autenticado";

  function handleRequestActivationWhatsapp() {
    window.open(
      buildActivationWhatsappUrl(adminContactWhatsapp),
      "_blank",
      "noopener"
    );
  }

  return (
    <div className="p-4 space-y-4 pb-8">
      {/* Header + Account Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-extrabold text-[#F8FAFC]">
                Modo Comercio
              </h1>
              {isSuperAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#312E81] text-[#C7D2FE] text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Súper Admin
                </span>
              )}
              {isVip && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#064E3B] text-[#6EE7B7] text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  VIP Ilimitado
                </span>
              )}
              {isFreemium && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#4C190D] text-[#FF8A65] text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Gratis ({metrics.totalPromosCount}/1)
                </span>
              )}
            </div>
            <p className="text-xs text-[#CBD5E1] mt-0.5">
              {isSuperAdmin
                ? "Control total de anuncios, destacados y comercios VIP en Virú"
                : isVip
                  ? "Cuenta VIP ilimitada · Publica ofertas y valida cupones en caja"
                  : isFreemium
                    ? "Prueba gratis publicando hasta 1 anuncio activo en Virú"
                    : "Verificando plan comercial en Virú Business..."}
            </p>
          </div>
          <div className="w-11 h-11 rounded-[14px] bg-[#312E81] flex items-center justify-center text-[#818CF8]">
            {isSuperAdmin ? (
              <ShieldCheck className="w-6 h-6" />
            ) : (
              <Store className="w-6 h-6" />
            )}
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

      {!canUseDashboard && (
        <div className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-8 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-8 h-8 text-[#FF5A36] animate-spin" />
          <p className="text-sm font-semibold text-[#F8FAFC]">
            Verificando acceso de comercio...
          </p>
        </div>
      )}

      {/* Prominent Plan Status & VIP Plans Showcase Banner (always visible right under greeting) */}
      {canUseDashboard && (
        <div
          className={`rounded-[20px] bg-gradient-to-br ${
            isVip || isSuperAdmin
              ? "from-[#064E3B]/45 via-[#1E293B] to-[#0F172A] border-[#10B981]/50"
              : "from-[#FF5A36]/15 via-[#1E293B] to-[#0F172A] border-[#FF5A36]/50"
          } border p-4 space-y-3 shadow-lg`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isVip || isSuperAdmin
                  ? "bg-[#064E3B] text-[#34D399]"
                  : "bg-[#4C190D] text-[#FF5A36]"
              }`}
            >
              {isVip || isSuperAdmin ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-extrabold text-[#F8FAFC]">
                  {isSuperAdmin || isVip
                    ? "Plan VIP Activo"
                    : `Plan Gratuito: ${metrics.totalPromosCount} de 1 anuncio usado`}
                </p>
                {isSuperAdmin && (
                  <span className="px-2 py-0.5 rounded-full bg-[#312E81] text-[#C7D2FE] text-[10px] font-bold">
                    Súper Admin
                  </span>
                )}
                {isVip && currentMerchantRecord?.expiresAtMillis && (
                  <span className="px-2 py-0.5 rounded-full bg-[#064E3B] text-[#6EE7B7] text-[10px] font-bold">
                    Vence {formatExpiryDateShort(currentMerchantRecord.expiresAtMillis)}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#CBD5E1] mt-0.5 leading-relaxed">
                {isSuperAdmin
                  ? "Publicaciones ilimitadas, gestión de comercios y control total de anuncios destacados."
                  : isVip
                    ? "Publicaciones ilimitadas, estadísticas detalladas y soporte prioritario por WhatsApp."
                    : currentMerchantRecord && isMerchantExpired(currentMerchantRecord)
                      ? `Tu plan VIP venció el ${formatExpiryDateShort(currentMerchantRecord.expiresAtMillis)}. Ahora cuentas con 1 anuncio gratuito.`
                      : currentMerchantRecord && !currentMerchantRecord.isActive
                        ? "Tu cuenta VIP está pausada temporalmente. Puedes mantener hasta 1 anuncio gratuito."
                        : metrics.totalPromosCount >= 1
                          ? "Ya alcanzaste el límite gratuito. Pásate al Plan Comercio VIP o destaca tu oferta en Virú."
                          : "Publica 1 anuncio gratis o explora los paquetes VIP y Destacado para llegar a más vecinos."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenUpgradeModal}
            className="viru-gradient-btn w-full h-11 rounded-[14px] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition hover:brightness-105"
          >
            <span>💎 Ver Planes y Precios VIP</span>
          </button>
        </div>
      )}

      {canUseDashboard && isSuperAdmin && (
        <div className="rounded-[16px] bg-[#1E293B] border border-[#334155] p-1 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setAdminSection("ads")}
            className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              adminSection === "ads"
                ? "bg-[#0F172A] text-[#FF5A36] border border-[#FF5A36]/50"
                : "text-[#CBD5E1] hover:text-white"
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Anuncios ({manageablePromos.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminSection("stores")}
            className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              adminSection === "stores"
                ? "bg-[#0F172A] text-[#FF5A36] border border-[#FF5A36]/50"
                : "text-[#CBD5E1] hover:text-white"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Gestión de Comercios ({authorizedMerchants.length})</span>
          </button>
        </div>
      )}

      {canUseDashboard && isSuperAdmin && adminSection === "stores" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAuthorizeSubmit}
            className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-4 sm:p-5 space-y-3.5 shadow-lg"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#818CF8]" />
              <h2 className="text-base font-extrabold text-[#F8FAFC]">
                Autorizar nuevo comercio VIP
              </h2>
            </div>
            <p className="text-xs text-[#CBD5E1]">
              Agrega el correo de Google del cliente y su fecha de vencimiento
              para habilitarle publicaciones ilimitadas.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#CBD5E1] mb-1">
                Correo Google del comercio *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={newMerchantEmail}
                  onChange={(e) => {
                    setNewMerchantEmail(e.target.value);
                    setAddMerchantError(null);
                  }}
                  placeholder="ej. mirestaurante@gmail.com"
                  className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#CBD5E1] mb-1">
                Nombre del negocio (referencia)
              </label>
              <input
                type="text"
                value={newMerchantName}
                onChange={(e) => setNewMerchantName(e.target.value)}
                placeholder="Ej. Pollería Don Pepe"
                className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#CBD5E1]">
                Fecha de vencimiento (opcional)
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={newMerchantExpiry}
                  onChange={(e) => {
                    setNewMerchantExpiry(e.target.value);
                    setAddMerchantError(null);
                  }}
                  className="w-full h-11 pl-10 pr-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] [color-scheme:dark] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "+30 días", val: defaultVipExpiryIsoDate(30) },
                  { label: "+90 días", val: defaultVipExpiryIsoDate(90) },
                  { label: "1 año", val: defaultVipExpiryIsoDate(365) },
                  { label: "Sin límite", val: "" },
                ].map((preset) => {
                  const active = newMerchantExpiry === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setNewMerchantExpiry(preset.val);
                        setAddMerchantError(null);
                      }}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition ${
                        active
                          ? "bg-[#312E81] text-[#C7D2FE] border-[#6366F1]"
                          : "bg-[#0F172A] text-[#CBD5E1] border-[#334155]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {addMerchantError && (
              <div className="rounded-xl bg-[#7F1D1D]/70 border border-[#F87171]/40 px-3 py-2 text-xs text-[#FEE2E2]">
                {addMerchantError}
              </div>
            )}

            <button
              type="submit"
              disabled={isAddingMerchant}
              className="viru-gradient-btn w-full h-11 rounded-[14px] text-white font-bold text-xs inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isAddingMerchant ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Autorizando...</span>
                </>
              ) : (
                <span>Autorizar comercio VIP</span>
              )}
            </button>
          </form>

          <section className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#F8FAFC]">
                Comercios VIP autorizados
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#312E81] text-[#C7D2FE] text-xs font-bold">
                {authorizedMerchants.length}
              </span>
            </div>

            {authorizedMerchants.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Aún no has autorizado comercios VIP. Usa el formulario superior
                para activar clientes.
              </p>
            ) : (
              <div className="space-y-2.5">
                {authorizedMerchants.map((merchant) => {
                  const expired = isMerchantExpired(merchant);
                  return (
                    <div
                      key={merchant.email}
                      className="rounded-[14px] bg-[#0F172A] border border-[#334155] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-bold text-[#F8FAFC] truncate">
                            {merchant.businessName || "Comercio autorizado"}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              expired
                                ? "bg-[#FEE2E2] text-[#DC2626]"
                                : merchant.isActive
                                  ? "bg-[#D1FAE5] text-[#065F46]"
                                  : "bg-[#FEF3C7] text-[#111827]"
                            }`}
                          >
                            {expired
                              ? "Vencido"
                              : merchant.isActive
                                ? "Activo"
                                : "Pausado"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {merchant.email}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            expired ? "text-[#F87171]" : "text-[#94A3B8]"
                          }`}
                        >
                          Vence: {formatExpiryDateShort(merchant.expiresAtMillis)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onToggleAuthorizedMerchant(merchant)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                            merchant.isActive
                              ? "border-[#D97706]/50 text-[#FBBF24] hover:bg-[#283548]"
                              : "border-[#059669]/50 text-[#34D399] hover:bg-[#283548]"
                          }`}
                        >
                          {merchant.isActive ? "Pausar" : "Activar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMerchantPendingDelete(merchant)}
                          aria-label={`Quitar acceso a ${merchant.email}`}
                          className="w-8 h-8 rounded-lg border border-[#F87171]/40 text-[#F87171] hover:bg-[#7F1D1D]/40 flex items-center justify-center transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <form
            onSubmit={handleSaveWhatsappSubmit}
            className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-base font-extrabold text-[#F8FAFC]">
              WhatsApp de activación (Monetización)
            </h2>
            <p className="text-xs text-[#CBD5E1]">
              Número al que escribirán los negocios al tocar &quot;Solicitar
              activación por WhatsApp&quot;. Actual:{" "}
              <span className="font-bold text-white">
                {adminContactWhatsapp}
              </span>
            </p>
            <div className="flex gap-2">
              <input
                type="tel"
                value={adminWhatsappDraft}
                onChange={(e) => setAdminWhatsappDraft(e.target.value)}
                placeholder="+519..."
                className="flex-1 h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#FF5A36]"
              />
              <button
                type="submit"
                disabled={isSavingWhatsapp}
                className="h-11 px-4 rounded-[14px] border border-[#FF5A36]/60 bg-[#0F172A] hover:bg-[#283548] text-xs font-bold text-[#FF5A36] transition disabled:opacity-60"
              >
                {isSavingWhatsapp ? "..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {canUseDashboard && (!isSuperAdmin || adminSection === "ads") && (
        <>
          {/* Mini Analytics Dashboard */}
          <div className="space-y-2.5">
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {isSuperAdmin ? "Rendimiento global en Virú" : "Rendimiento en Virú"}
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

      {/* Publish / Edit Form OR Freemium 1-Promo Limit Warning Card */}
      {isPublishBlockedByFreemiumLimit ? (
        <section
          role="button"
          tabIndex={0}
          onClick={scrollToPricingSection}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              scrollToPricingSection();
            }
          }}
          className="rounded-[22px] bg-gradient-to-br from-[#FF5A36]/15 via-[#1E293B] to-[#0F172A] border border-[#FF5A36]/60 hover:border-[#FF5A36] p-6 text-center space-y-4 shadow-lg cursor-pointer transition"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#4C190D] text-[#FF5A36] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold text-[#F8FAFC]">
              Límite del Plan Gratuito alcanzado
            </h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              {FREEMIUM_LIMIT_FRIENDLY_MESSAGE}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              scrollToPricingSection();
            }}
            className="w-full h-12 rounded-[14px] bg-[#FF5A36] hover:bg-[#EA580C] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition"
          >
            <span>Ver Planes VIP</span>
          </button>
        </section>
      ) : (
      <form
        ref={formContainerRef}
        onSubmit={handlePublishSubmit}
        className="rounded-[22px] bg-[#1E293B] border border-[#334155] p-4 sm:p-5 space-y-4 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingPromoId ? (
              <Pencil className="w-5 h-5 text-[#FF5A36]" />
            ) : (
              <Store className="w-5 h-5 text-[#FF5A36]" />
            )}
            <h2 className="text-lg font-extrabold text-[#F8FAFC]">
              {editingPromoId ? "Editar anuncio" : "Publicar nuevo anuncio"}
            </h2>
          </div>

          {editingPromoId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1 rounded-lg bg-[#283548] text-xs font-bold text-[#CBD5E1] hover:text-white transition"
            >
              Cancelar
            </button>
          )}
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
            placeholder="Ej. 2x1 en café de especialidad o Gran Evento en Virú"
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

        {/* Image URL or Browser Resize Upload + Uncropped Preview */}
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
            <div className="relative w-full min-h-[180px] max-h-[320px] rounded-[14px] overflow-hidden border border-[#334155] bg-[#0B1120] flex items-center justify-center">
              <img
                src={resolvePromoImageSrc(imageUrl, category)}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-[#0F172A]/45" />
              <img
                src={resolvePromoImageSrc(imageUrl, category)}
                alt="Vista previa promocional"
                className="relative z-10 w-full max-h-[320px] min-h-[180px] object-contain"
              />
              <button
                type="button"
                onClick={() => setImageUrl("")}
                aria-label="Quitar imagen"
                className="absolute top-2 right-2 z-20 w-8 h-8 rounded-lg bg-[#111827]/85 text-white flex items-center justify-center hover:bg-[#111827]"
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
              Dirección escrita del local
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => {
                const val = e.target.value;
                setAddress(val);
                const detected = parseGoogleMapsCoordinates(val);
                if (detected) {
                  setLatitude(detected.lat);
                  setLongitude(detected.lng);
                  setHasCustomCoords(true);
                  setGpsStatusText(
                    `Coordenadas extraídas: ${detected.lat.toFixed(5)}, ${detected.lng.toFixed(5)}`
                  );
                }
              }}
              placeholder="Ej. Av. Virú 450, Virú"
              className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>
        </div>

        {/* GPS Location Capture + Optional Google Maps Link */}
        <div className="rounded-[16px] bg-[#0F172A] border border-[#334155] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#CBD5E1] inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF5A36]" />
              <span>Ubicación exacta del comercio (GPS)</span>
            </span>
            <span className="text-[11px] font-semibold text-[#94A3B8]">
              {hasCustomCoords
                ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
                : `Centro de Virú (${DEFAULT_VIRU_CENTER.lat.toFixed(4)}, ${DEFAULT_VIRU_CENTER.lng.toFixed(4)})`}
            </span>
          </div>

          <button
            type="button"
            disabled={isLocatingGps || isPublishing}
            onClick={handleUseCurrentGps}
            className="w-full h-11 px-3.5 rounded-[12px] bg-[#1E293B] hover:bg-[#283548] border border-[#FF5A36]/60 text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {isLocatingGps ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#FF5A36]" />
                <span>Obteniendo ubicación GPS actual...</span>
              </>
            ) : (
              <>
                <LocateFixed className="w-4 h-4 text-[#FF5A36]" />
                <span>📍 Usar mi ubicación GPS actual</span>
              </>
            )}
          </button>

          <div>
            <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
              O pega un enlace de Google Maps / coordenadas (opcional)
            </label>
            <input
              type="text"
              value={mapsLinkInput}
              onChange={(e) => handleMapsLinkChange(e.target.value)}
              placeholder="Ej. https://maps.google.com/?q=-8.4167,-78.7500"
              className="w-full h-10 px-3 rounded-[12px] bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
            />
          </div>

          {gpsStatusText && (
            <p className="text-[11px] font-semibold text-[#34D399]">
              {gpsStatusText}
            </p>
          )}
        </div>

        {/* Exact Discount Input (allows empty or 0 for events without discount) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#CBD5E1]">
              Porcentaje de descuento (%)
            </label>
            {parsedDiscount > 0 ? (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#4C190D] text-[#FF5A36] text-xs font-extrabold">
                -{parsedDiscount}% OFF
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#283548] text-[#CBD5E1] text-[11px] font-semibold">
                Sin etiqueta de %
              </span>
            )}
          </div>
          <input
            type="text"
            inputMode="numeric"
            value={discountInput}
            onChange={(e) => {
              const digitsOnly = e.target.value.replace(/\D/g, "");
              if (digitsOnly === "") {
                setDiscountInput("");
              } else {
                const n = Math.min(90, Number.parseInt(digitsOnly, 10));
                setDiscountInput(String(n));
              }
            }}
            placeholder="Ej. 50 (deja vacío o en 0 si es evento)"
            className="w-full h-11 px-3.5 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#FF5A36]"
          />
        </div>

        {/* Opening / Closing Schedule & 24h Toggle */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#CBD5E1] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#FF5A36]" />
              <span>Horario de atención (Perú)</span>
            </span>
            <span className="text-[11px] font-semibold text-[#94A3B8]">
              {is24Hours ? "Continuo 24h" : `${openTime} - ${closeTime}`}
            </span>
          </div>

          <div className="rounded-[14px] bg-[#0F172A] border border-[#334155] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#F8FAFC]">
                Abierto 24 horas
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Ideal para farmacias o servicios continuos
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={is24Hours}
              onClick={() => setIs24Hours((prev) => !prev)}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                is24Hours ? "bg-[#059669]" : "bg-[#334155]"
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                  is24Hours ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {!is24Hours && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Hora de apertura
                  </label>
                  <input
                    type="time"
                    value={openTime}
                    onChange={(e) => {
                      if (e.target.value) setOpenTime(e.target.value);
                    }}
                    className="w-full h-11 px-3 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm font-bold text-[#F8FAFC] [color-scheme:dark] focus:outline-none focus:border-[#FF5A36]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Hora de cierre
                  </label>
                  <input
                    type="time"
                    value={closeTime}
                    onChange={(e) => {
                      if (e.target.value) setCloseTime(e.target.value);
                    }}
                    className="w-full h-11 px-3 rounded-[14px] bg-[#0F172A] border border-[#334155] text-sm font-bold text-[#F8FAFC] [color-scheme:dark] focus:outline-none focus:border-[#FF5A36]"
                  />
                </div>
              </div>

              {openTime > closeTime && (
                <p className="text-[11px] font-semibold text-[#C4B5FD]">
                  Horario nocturno: abre a las {openTime} y cierra a las {closeTime} del día siguiente.
                </p>
              )}
            </div>
          )}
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

        {formError && (() => {
          const displayError = isPermissionDeniedError(formError)
            ? FREEMIUM_LIMIT_FRIENDLY_MESSAGE
            : formError;
          const isFreemiumLimitMessage =
            displayError === FREEMIUM_LIMIT_FRIENDLY_MESSAGE;
          return (
            <button
              type="button"
              onClick={() => {
                if (isFreemiumLimitMessage) {
                  scrollToPricingSection();
                }
              }}
              className={`w-full text-left rounded-xl bg-[#7F1D1D]/75 border border-[#F87171]/60 px-3.5 py-3 text-xs text-[#FEE2E2] transition ${
                isFreemiumLimitMessage
                  ? "cursor-pointer hover:border-[#FF5A36] hover:bg-[#7F1D1D]/90"
                  : "cursor-default"
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold leading-relaxed">{displayError}</p>
                  {isFreemiumLimitMessage && (
                    <p className="font-bold text-[#FDBA74]">
                      Toca aquí para ver Planes y Precios Virú Business ↓
                    </p>
                  )}
                </div>
              </div>
            </button>
          );
        })()}

        <div className="flex gap-2.5">
          {editingPromoId && (
            <button
              type="button"
              onClick={resetForm}
              className="h-[52px] px-4 rounded-[14px] border border-[#334155] bg-[#0F172A] text-sm font-bold text-[#CBD5E1] hover:text-white transition"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={isPublishing || isCompressing}
            className="viru-gradient-btn flex-1 h-[52px] rounded-[14px] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition disabled:opacity-60"
          >
            {isPublishing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{editingPromoId ? "Guardando..." : "Publicando..."}</span>
              </>
            ) : (
              <span>
                {editingPromoId ? "Guardar cambios" : "Publicar en Explorar"}
              </span>
            )}
          </button>
        </div>
      </form>
      )}

      {/* Published Ads Management List (Admin sees all; Merchant sees own only) */}
      {manageablePromos.length > 0 && (
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {isSuperAdmin
                ? `Todos los anuncios publicados (${manageablePromos.length})`
                : `Tus anuncios publicados (${manageablePromos.length})`}
            </h2>
          </div>

          <div className="space-y-3">
            {manageablePromos.map((promo) => {
              const thumbSrc = resolvePromoImageSrc(
                promo.imageKey,
                promo.category
              );
              const isBeingEdited = editingPromoId === promo.id;
              const schedule = evaluateBusinessSchedule(
                promo.openTime,
                promo.closeTime,
                promo.is24Hours,
                promo.manualStatus,
                currentMinutesOfDay
              );
              const isUpdatingThis = updatingStatusId === promo.id;
              return (
                <article
                  key={promo.id}
                  className={`rounded-[18px] bg-[#1E293B] border p-3.5 space-y-3 transition ${
                    isBeingEdited
                      ? "border-[#FF5A36]"
                      : promo.isFeatured
                        ? "border-[#F59E0B] ring-1 ring-[#FF8C00]/45"
                        : !promo.isActive
                          ? "border-[#D97706]/60"
                          : "border-[#334155]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative w-16 h-16 rounded-xl bg-[#0B1120] overflow-hidden shrink-0 flex items-center justify-center border border-[#334155]">
                      <img
                        src={thumbSrc}
                        alt={promo.businessName}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <CategoryBadge category={promo.category} />
                        {promo.isFeatured && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#FF7A18] border border-[#FEF08A] text-[#1F1300] text-[10px] font-extrabold uppercase tracking-wide">
                            ⭐ DESTACADO
                          </span>
                        )}
                        {promo.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-[#FF5A36] text-white text-[10px] font-extrabold">
                            -{promo.discountPercent}% OFF
                          </span>
                        )}
                        {!promo.isActive && (
                          <span className="px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#111827] text-[10px] font-extrabold">
                            Pausado
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#F8FAFC] truncate">
                        {promo.businessName}
                      </p>
                      <p className="text-xs text-[#CBD5E1] truncate">
                        {promo.offerTitle}
                      </p>
                      {isSuperAdmin && promo.ownerEmail && (
                        <p className="text-[11px] font-medium text-[#A5B4FC] truncate">
                          Cuenta: {promo.ownerEmail}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quick Actions: Editar, Pausar/Activar, Destacar (Super Admin), Eliminar */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => startEditingPromo(promo)}
                      className="flex-1 min-w-[80px] h-9 px-3 rounded-xl bg-[#283548] hover:bg-[#334155] border border-[#475569] text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#FF5A36]" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      disabled={isUpdatingThis}
                      onClick={async () => {
                        setUpdatingStatusId(promo.id);
                        try {
                          await onTogglePromoActive(promo);
                        } finally {
                          setUpdatingStatusId(null);
                        }
                      }}
                      className={`flex-1 min-w-[80px] h-9 px-3 rounded-xl bg-[#0F172A] hover:bg-[#283548] border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                        promo.isActive
                          ? "border-[#D97706]/50 text-[#FBBF24]"
                          : "border-[#059669]/50 text-[#34D399]"
                      }`}
                    >
                      {promo.isActive ? (
                        <>
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Activar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportPromoId(promo.id)}
                      className="h-9 px-3 rounded-xl bg-[#0F172A] hover:bg-[#312E81]/40 border border-[#6366F1]/50 text-[#A5B4FC] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Ver Reporte</span>
                    </button>

                    {user?.email?.trim().toLowerCase() === "tvacila@gmail.com" && (
                      <button
                        type="button"
                        disabled={isUpdatingThis}
                        onClick={async () => {
                          setUpdatingStatusId(promo.id);
                          try {
                            await onTogglePromoFeatured(promo);
                          } finally {
                            setUpdatingStatusId(null);
                          }
                        }}
                        className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition ${
                          promo.isFeatured
                            ? "bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]"
                            : "bg-[#0F172A] border-[#F59E0B]/50 text-[#FBBF24] hover:bg-[#283548]"
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            promo.isFeatured ? "fill-[#D97706] text-[#D97706]" : ""
                          }`}
                        />
                        <span>
                          {promo.isFeatured ? "Quitar destacado" : "Destacar"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setPromoPendingDelete(promo)}
                      aria-label={`Eliminar anuncio ${promo.businessName}`}
                      className="h-9 px-3 rounded-xl bg-[#0F172A] hover:bg-[#7F1D1D]/40 border border-[#F87171]/40 text-[#F87171] inline-flex items-center justify-center transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Live status & Manual Emergency Switch */}
                  <div className="pt-2 border-t border-[#334155]/70 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          schedule.isOpen
                            ? "bg-[#D1FAE5] text-[#065F46]"
                            : "bg-[#FEE2E2] text-[#DC2626]"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            schedule.isOpen ? "bg-[#059669]" : "bg-[#DC2626]"
                          }`}
                        />
                        {schedule.badgeLabel}
                      </span>

                      <span className="text-[11px] text-[#94A3B8] font-medium">
                        {promo.is24Hours
                          ? "24 horas"
                          : `Horario: ${promo.openTime} - ${promo.closeTime}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-[#CBD5E1] mr-0.5">
                        Control rápido:
                      </span>
                      {(
                        [
                          { id: "auto", label: "Auto", activeClass: "bg-[#312E81] text-white border-[#6366F1]" },
                          { id: "abierto", label: "Forzar Abierto", activeClass: "bg-[#065F46] text-[#D1FAE5] border-[#34D399]" },
                          { id: "cerrado", label: "Forzar Cerrado", activeClass: "bg-[#7F1D1D] text-[#FEE2E2] border-[#F87171]" },
                        ] as const
                      ).map((opt) => {
                        const isSelected = promo.manualStatus === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isUpdatingThis}
                            onClick={async () => {
                              setUpdatingStatusId(promo.id);
                              try {
                                await onUpdateManualStatus(promo, opt.id);
                              } finally {
                                setUpdatingStatusId(null);
                              }
                            }}
                            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition ${
                              isSelected
                                ? opt.activeClass
                                : "bg-[#0F172A] text-[#CBD5E1] border-[#334155] hover:border-[#475569]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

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

      {/* Vitrina de Planes y Precios (Monetización) */}
      <PricingPlansShowcase
        sectionRef={pricingSectionRef}
        isFreemium={isFreemium}
        isVip={isVip}
        onSelectPaidPlan={(planName, priceLabel) => {
          window.open(
            buildPlanWhatsappUrl(planName, priceLabel, adminContactWhatsapp),
            "_blank",
            "noopener"
          );
        }}
      />
        </>
      )}

      {/* Delete Promo Confirmation Modal */}
      {promoPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[400px] rounded-[22px] bg-[#1E293B] border border-[#334155] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#F8FAFC]">
              Eliminar anuncio
            </h3>
            <p className="text-xs text-[#CBD5E1]">
              ¿Seguro que deseas eliminar &quot;{promoPendingDelete.offerTitle}&quot; de{" "}
              <span className="font-bold text-white">
                {promoPendingDelete.businessName}
              </span>
              ? Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setPromoPendingDelete(null)}
                className="h-10 px-4 rounded-xl border border-[#334155] text-xs font-bold text-[#CBD5E1] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = promoPendingDelete;
                  setPromoPendingDelete(null);
                  await onDeletePromo(target);
                }}
                className="h-10 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-bold text-white"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Authorized Merchant Confirmation Modal */}
      {merchantPendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[400px] rounded-[22px] bg-[#1E293B] border border-[#334155] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#F8FAFC]">
              Quitar autorización
            </h3>
            <p className="text-xs text-[#CBD5E1]">
              ¿Deseas quitar el acceso de comercio a{" "}
              <span className="font-bold text-white">
                {merchantPendingDelete.email}
              </span>
              ? No podrá publicar ni editar promociones.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setMerchantPendingDelete(null)}
                className="h-10 px-4 rounded-xl border border-[#334155] text-xs font-bold text-[#CBD5E1] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = merchantPendingDelete;
                  setMerchantPendingDelete(null);
                  await onRemoveAuthorizedMerchant(target);
                }}
                className="h-10 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-bold text-white"
              >
                Quitar acceso
              </button>
            </div>
          </div>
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
                      {c.code}
                      {c.discountPercent > 0 ? ` (${c.discountPercent}%)` : ""}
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
                    {validatorResult.coupon.businessName}
                    {validatorResult.coupon.discountPercent > 0
                      ? ` · ${validatorResult.coupon.discountPercent}% OFF aplicado.`
                      : " · Cupón validado."}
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

      {/* Freemium Upgrade / Pricing Plans Modal */}
      {upgradeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-[26px] bg-[#1E293B] border border-[#334155] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-extrabold">
                <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                <span>Virú Business VIP</span>
              </span>
              <button
                type="button"
                onClick={onCloseUpgradeModal}
                aria-label="Cerrar modal"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#CBD5E1] hover:bg-[#283548]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="text-xl font-extrabold text-[#F8FAFC]">
                {isFreemium && metrics.totalPromosCount >= 1
                  ? "Alcanzaste tu límite de 1 anuncio gratis"
                  : "Planes y Precios Virú Business VIP"}
              </h2>
              <p className="text-xs text-[#CBD5E1]">
                Activa tu cuenta VIP o destaca tu oferta para aparecer primero frente a
                miles de vecinos en Virú que buscan ofertas hoy.
              </p>
            </div>

            <PricingPlansShowcase
              compact
              isFreemium={isFreemium}
              isVip={isVip}
              onSelectPaidPlan={(planName, priceLabel) => {
                onCloseUpgradeModal();
                window.open(
                  buildPlanWhatsappUrl(planName, priceLabel, adminContactWhatsapp),
                  "_blank",
                  "noopener"
                );
              }}
            />

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  onCloseUpgradeModal();
                  handleRequestActivationWhatsapp();
                }}
                className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#F8FAFC] underline underline-offset-2"
              >
                Atención comercial oficial por WhatsApp: {adminContactWhatsapp}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shareable Promo Analytics Report Modal */}
      {(() => {
        const activeReportPromo = reportPromoId
          ? manageablePromos.find((p) => p.id === reportPromoId) ?? null
          : null;
        if (!activeReportPromo) return null;
        const conversionText = formatConversionRate(
          calculatePromoConversionRate(activeReportPromo)
        );
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-[26px] bg-[#1E293B] border border-[#334155] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#312E81] text-[#A5B4FC] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-[#F8FAFC] truncate">
                      Reporte de Rendimiento
                    </h2>
                    <p className="text-xs text-[#CBD5E1] truncate">
                      {activeReportPromo.businessName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReportPromoId(null)}
                  aria-label="Cerrar reporte"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#CBD5E1] hover:bg-[#283548] shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#0F172A]/85 border border-[#334155] p-3.5 space-y-1.5">
                <p className="text-sm font-bold text-[#F8FAFC]">
                  {activeReportPromo.offerTitle}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <CategoryBadge category={activeReportPromo.category} />
                  {activeReportPromo.discountPercent > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FF5A36] text-white text-[10px] font-extrabold">
                      -{activeReportPromo.discountPercent}% OFF
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <ReportMetricTile
                  title="Vistas totales"
                  value={String(activeReportPromo.viewsCount)}
                  icon={<Eye className="w-4 h-4 text-[#818CF8]" />}
                />
                <ReportMetricTile
                  title="Clics a WhatsApp"
                  value={String(activeReportPromo.whatsappClicks)}
                  icon={<MessageCircle className="w-4 h-4 text-[#4ADE80]" />}
                />
                <ReportMetricTile
                  title="Clics en 'Cómo llegar'"
                  value={String(activeReportPromo.directionsClicks)}
                  icon={<MapPin className="w-4 h-4 text-[#60A5FA]" />}
                />
                <ReportMetricTile
                  title="Cupones generados"
                  value={String(activeReportPromo.couponsClaimed)}
                  icon={<Ticket className="w-4 h-4 text-[#FBBF24]" />}
                />
                <ReportMetricTile
                  title="Canjeados en caja"
                  value={String(activeReportPromo.couponsRedeemed)}
                  icon={<CheckCircle2 className="w-4 h-4 text-[#34D399]" />}
                />
                <ReportMetricTile
                  title="Tasa de conversión"
                  value={conversionText}
                  icon={<TrendingUp className="w-4 h-4 text-[#FF5A36]" />}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  window.open(
                    buildPromoReportWhatsappUrl(activeReportPromo),
                    "_blank",
                    "noopener"
                  );
                }}
                className="w-full h-12 rounded-[14px] bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Enviar resumen por WhatsApp</span>
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function PricingPlansShowcase({
  sectionRef,
  isFreemium,
  isVip,
  compact = false,
  onSelectPaidPlan,
}: {
  sectionRef?: RefObject<HTMLElement | null>;
  isFreemium: boolean;
  isVip: boolean;
  compact?: boolean;
  onSelectPaidPlan: (planName: string, priceLabel: string) => void;
}) {
  return (
    <section
      id={compact ? undefined : "planes-precios-viru"}
      ref={sectionRef}
      className="space-y-3 pt-1 scroll-mt-4"
    >
      {!compact && (
        <div>
          <h2 className="text-base font-extrabold text-[#F8FAFC]">
            Planes y Precios Virú Business
          </h2>
          <p className="text-xs text-[#CBD5E1]">
            Elige el plan ideal para hacer crecer tus ventas en Virú (Soles PEN)
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Plan Inicial - S/ 0/mes */}
        <div className="rounded-[20px] bg-[#0F172A]/85 border border-[#334155] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">Plan Inicial</h3>
              <span className="px-2 py-0.5 rounded-full bg-[#283548] text-[#CBD5E1] text-[10px] font-bold">
                {isFreemium ? "Actual" : "Base"}
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#F8FAFC]">S/ 0/mes</p>
            <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>1 anuncio activo</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Cupones QR básicos</span>
              </li>
            </ul>
          </div>
          <div className="h-9 rounded-xl border border-[#334155] bg-[#1E293B] text-[#94A3B8] text-xs font-bold flex items-center justify-center">
            {isFreemium ? "Plan gratuito activo" : "Incluido"}
          </div>
        </div>

        {/* Plan Comercio VIP - S/ 30/mes (Más popular) */}
        <div className="rounded-[20px] bg-gradient-to-b from-[#FF5A36]/20 via-[#1E293B] to-[#0F172A] border-2 border-[#FF5A36] p-4 flex flex-col justify-between gap-3 shadow-lg">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                Plan Comercio VIP
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-[#FF5A36] text-white text-[10px] font-extrabold whitespace-nowrap">
                {isVip ? "Activo · Popular" : "Más popular"}
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#FF7A59]">S/ 30/mes</p>
            <ul className="space-y-1.5 text-xs text-[#E2E8F0]">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Anuncios ilimitados</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Estadísticas detalladas</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Soporte prioritario</span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onSelectPaidPlan("Plan Comercio VIP", "S/ 30/mes")}
            className="w-full h-10 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow transition"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Contratar por WhatsApp</span>
          </button>
        </div>

        {/* Impulso Destacado - S/ 15/semana */}
        <div className="rounded-[20px] bg-gradient-to-b from-[#F59E0B]/20 via-[#1E293B] to-[#0F172A] border border-[#F59E0B] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                Impulso Destacado
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#F59E0B] to-[#FF7A18] text-[#1F1300] text-[10px] font-extrabold whitespace-nowrap">
                ⭐ DESTACADO
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#FBBF24]">
              S/ 15/semana
            </p>
            <ul className="space-y-1.5 text-xs text-[#E2E8F0]">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>
                  Aparición en los primeros lugares con borde dorado y etiqueta
                  ⭐ DESTACADO
                </span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onSelectPaidPlan("Impulso Destacado", "S/ 15/semana")}
            className="w-full h-10 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow transition"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Contratar por WhatsApp</span>
          </button>
        </div>
      </div>
    </section>
  );
}

function ReportMetricTile({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-[#0F172A]/85 border border-[#334155] p-3 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#CBD5E1]">
        {icon}
        <span className="leading-tight">{title}</span>
      </div>
      <p className="text-xl font-extrabold text-[#F8FAFC]">{value}</p>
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
