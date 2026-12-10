import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { Compass, Store, Ticket } from "lucide-react";
import { CouponQrDialog } from "./components/CouponQrDialog";
import { ExploreView } from "./components/ExploreView";
import { MerchantView } from "./components/MerchantView";
import { MyCouponsView } from "./components/MyCouponsView";
import { OnDemandAuthDialog } from "./components/OnDemandAuthDialog";
import { auth } from "./firebase";
import {
  claimCoupon,
  loadSampleViruPromos,
  publishPromo,
  redeemCouponByCode,
  subscribePromos,
  subscribeUserCoupons,
  trackPromoView,
  trackWhatsappClick,
  updatePromo,
  updatePromoManualStatus,
} from "./services/promoService";
import {
  evaluateBusinessSchedule,
  getPeruMinutesOfDay,
  type AppTab,
  type BusinessPromo,
  type Coupon,
  type CouponFilterTab,
  type ManualOpenStatus,
  type MerchantMetrics,
  type PromoCategory,
  type PublishPromoInput,
} from "./types/promo";

export function App() {
  const [selectedTab, setSelectedTab] = useState<AppTab>("explore");
  const [user, setUser] = useState<User | null>(auth.currentUser);

  // Public real-time promos + live Peru clock ticker
  const [promos, setPromos] = useState<BusinessPromo[]>([]);
  const [peruMinutes, setPeruMinutes] = useState<number>(() =>
    getPeruMinutesOfDay()
  );
  const [isLoadingPromos, setIsLoadingPromos] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);

  // User-scoped real-time coupons
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  // Explore filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<PromoCategory | null>(null);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setPeruMinutes(getPeruMinutesOfDay());
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Coupon wallet state & modals
  const [couponFilter, setCouponFilter] = useState<CouponFilterTab>("active");
  const [activeQrCoupon, setActiveQrCoupon] = useState<Coupon | null>(null);

  // On-demand auth modal state (for Obtener Cupón / Entrar)
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingClaimPromo, setPendingClaimPromo] =
    useState<BusinessPromo | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingClaimRef = useRef<BusinessPromo | null>(null);
  pendingClaimRef.current = pendingClaimPromo;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  }, []);

  const executeClaimCoupon = useCallback(
    async (uid: string, promoId: string) => {
      try {
        const coupon = await claimCoupon(uid, promoId);
        setActiveQrCoupon(coupon);
      } catch {
        showToast("No se pudo generar el cupón en la nube.");
      }
    },
    [showToast]
  );

  // Observe Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setCoupons([]);
        setActiveQrCoupon(null);
        return;
      }

      const pending = pendingClaimRef.current;
      setPendingClaimPromo(null);
      setAuthModalOpen(false);
      if (pending) {
        void executeClaimCoupon(nextUser.uid, pending.id);
      }
    });
    return () => unsubscribe();
  }, [executeClaimCoupon]);

  // Subscribe to public active promos immediately (visitor + authenticated)
  useEffect(() => {
    setIsLoadingPromos(true);
    const unsubscribe = subscribePromos(
      user?.uid ?? "",
      (items) => {
        setPromos(items);
        setStreamError(null);
        setIsLoadingPromos(false);
      },
      (errMsg) => {
        setStreamError(errMsg);
        setIsLoadingPromos(false);
      }
    );
    return () => unsubscribe();
  }, [user?.uid]);

  // Subscribe to signed-in user's coupons
  useEffect(() => {
    if (!user?.uid) {
      setCoupons([]);
      return;
    }
    const unsubscribe = subscribeUserCoupons(
      user.uid,
      (items) => setCoupons(items),
      (errMsg) => setStreamError(errMsg)
    );
    return () => unsubscribe();
  }, [user?.uid]);

  const livePromos = useMemo(() => {
    return promos.map((p) => {
      const liveOpen = evaluateBusinessSchedule(
        p.openTime,
        p.closeTime,
        p.is24Hours,
        p.manualStatus,
        peruMinutes
      ).isOpen;
      return p.isOpenNow === liveOpen ? p : { ...p, isOpenNow: liveOpen };
    });
  }, [promos, peruMinutes]);

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return livePromos.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (onlyOpenNow && !p.isOpenNow) return false;
      if (!q) return true;
      return (
        p.businessName.toLowerCase().includes(q) ||
        p.offerTitle.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q) ||
        p.neighborhood.toLowerCase().includes(q)
      );
    });
  }, [livePromos, searchQuery, selectedCategory, onlyOpenNow]);

  const activeCoupons = useMemo(
    () => coupons.filter((c) => !c.isRedeemed),
    [coupons]
  );
  const redeemedCoupons = useMemo(
    () => coupons.filter((c) => c.isRedeemed),
    [coupons]
  );
  const claimedPromoIds = useMemo(
    () => new Set(activeCoupons.map((c) => c.promoId)),
    [activeCoupons]
  );

  const merchantMetrics: MerchantMetrics = useMemo(() => {
    const owned = user?.uid
      ? promos.filter((p) => p.ownerId === user.uid)
      : [];
    const source = owned.length > 0 ? owned : promos;
    return {
      totalViews: source.reduce((sum, p) => sum + p.viewsCount, 0),
      totalWhatsappClicks: source.reduce((sum, p) => sum + p.whatsappClicks, 0),
      totalCouponsClaimed: source.reduce((sum, p) => sum + p.couponsClaimed, 0),
      totalCouponsRedeemed: source.reduce(
        (sum, p) => sum + p.couponsRedeemed,
        0
      ),
      activePromosCount: source.length,
    };
  }, [promos, user?.uid]);

  function handleClaimOrOpenCoupon(promoId: string) {
    if (!user) {
      const target = promos.find((p) => p.id === promoId) ?? null;
      setPendingClaimPromo(target);
      setAuthModalOpen(true);
      return;
    }
    void executeClaimCoupon(user.uid, promoId);
  }

  function handleWhatsappClick(promo: BusinessPromo) {
    void trackWhatsappClick(user?.uid, promo.id);
    const digits = promo.whatsappPhone.replace(/\D/g, "");
    const message = encodeURIComponent(
      `Hola ${promo.businessName}, vi su oferta '${promo.offerTitle}' en Virú Business.`
    );
    window.open(`https://wa.me/${digits}?text=${message}`, "_blank", "noopener");
  }

  function handleDirectionsClick(promo: BusinessPromo) {
    window.open(
      `https://maps.google.com/?q=${promo.latitude},${promo.longitude}`,
      "_blank",
      "noopener"
    );
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast("Sesión cerrada correctamente.");
  }

  async function handlePublishPromo(input: PublishPromoInput) {
    if (!user) throw new Error("Inicia sesión con Google para publicar.");
    const created = await publishPromo(user.uid, input);
    setSelectedCategory(null);
    setOnlyOpenNow(false);
    setSearchQuery("");
    setSelectedTab("explore");
    showToast(
      `¡Anuncio publicado en la nube! ${created.businessName} ya está en Explorar.`
    );
  }

  async function handleUpdatePromo(promoId: string, input: PublishPromoInput) {
    if (!user) throw new Error("Inicia sesión con Google para editar.");
    await updatePromo(promoId, input);
    showToast("¡Anuncio actualizado correctamente!");
  }

  async function handleUpdateManualStatus(
    promo: BusinessPromo,
    status: ManualOpenStatus
  ) {
    if (!user) return;
    const mirrorOpen = evaluateBusinessSchedule(
      promo.openTime,
      promo.closeTime,
      promo.is24Hours,
      status,
      peruMinutes
    ).isOpen;
    try {
      await updatePromoManualStatus(promo.id, status, mirrorOpen);
      const label =
        status === "auto"
          ? `Horario automático activado para ${promo.businessName}.`
          : status === "abierto"
            ? `${promo.businessName} marcado como Forzado Abierto.`
            : `${promo.businessName} marcado como Forzado Cerrado.`;
      showToast(label);
    } catch {
      showToast("No se pudo actualizar el estado del negocio.");
    }
  }

  async function handleLoadSamplePromos() {
    if (!user) return;
    try {
      const count = await loadSampleViruPromos(user.uid);
      showToast(
        `${count} promociones de ejemplo de Virú cargadas en Firestore.`
      );
    } catch {
      showToast("No se pudieron cargar las promociones de ejemplo.");
    }
  }

  async function handleRedeemCode(rawCode: string) {
    if (!user) return { status: "not_found" as const, code: rawCode };
    return redeemCouponByCode(user.uid, rawCode);
  }

  return (
    <div className="min-h-screen bg-[#0F172A] text-[#F8FAFC] flex flex-col md:flex-row">
      {/* Desktop / Tablet Side Navigation Rail */}
      <aside className="hidden md:flex md:flex-col md:w-24 md:shrink-0 bg-[#1E293B] border-r border-[#334155] py-6 items-center gap-4 sticky top-0 h-screen">
        <NavItemButton
          active={selectedTab === "explore"}
          onClick={() => setSelectedTab("explore")}
          icon={<Compass className="w-5 h-5" />}
          label="Explorar"
        />
        <NavItemButton
          active={selectedTab === "coupons"}
          onClick={() => setSelectedTab("coupons")}
          icon={<Ticket className="w-5 h-5" />}
          label="Mis Cupones"
          badgeCount={activeCoupons.length}
        />
        <NavItemButton
          active={selectedTab === "merchant"}
          onClick={() => setSelectedTab("merchant")}
          icon={<Store className="w-5 h-5" />}
          label="Comercio"
        />
      </aside>

      {/* Main Content Container */}
      <main className="flex-1 pb-24 md:pb-8 flex justify-center">
        <div className="w-full max-w-[680px]">
          {selectedTab === "explore" && (
            <ExploreView
              user={user}
              promos={livePromos}
              filteredPromos={filteredPromos}
              currentMinutesOfDay={peruMinutes}
              claimedPromoIds={claimedPromoIds}
              isLoading={isLoadingPromos}
              streamError={streamError}
              searchQuery={searchQuery}
              selectedCategory={selectedCategory}
              onlyOpenNow={onlyOpenNow}
              onLoginClick={() => {
                setPendingClaimPromo(null);
                setAuthModalOpen(true);
              }}
              onSignOutClick={() => void handleSignOut()}
              onSearchChange={setSearchQuery}
              onSelectCategory={setSelectedCategory}
              onToggleOpenNow={setOnlyOpenNow}
              onPromoVisible={(promoId) => {
                void trackPromoView(user?.uid, promoId);
              }}
              onClaimCoupon={handleClaimOrOpenCoupon}
              onWhatsappClick={handleWhatsappClick}
              onDirectionsClick={handleDirectionsClick}
            />
          )}

          {selectedTab === "coupons" && (
            <MyCouponsView
              user={user}
              activeCoupons={activeCoupons}
              redeemedCoupons={redeemedCoupons}
              selectedFilter={couponFilter}
              onSelectFilter={setCouponFilter}
              onOpenCouponQr={setActiveQrCoupon}
              onNavigateToExplore={() => setSelectedTab("explore")}
            />
          )}

          {selectedTab === "merchant" && (
            <MerchantView
              user={user}
              promos={livePromos}
              currentMinutesOfDay={peruMinutes}
              isLoadingPromos={isLoadingPromos}
              metrics={merchantMetrics}
              activeCoupons={activeCoupons}
              onSignOut={() => void handleSignOut()}
              onPublishPromo={handlePublishPromo}
              onUpdatePromo={handleUpdatePromo}
              onUpdateManualStatus={handleUpdateManualStatus}
              onLoadSamplePromos={handleLoadSamplePromos}
              onRedeemCode={handleRedeemCode}
              onNotify={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#1E293B]/95 backdrop-blur-md border-t border-[#334155] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-3 h-16 max-w-[680px] mx-auto">
          <BottomTabButton
            active={selectedTab === "explore"}
            onClick={() => setSelectedTab("explore")}
            icon={<Compass className="w-5 h-5" />}
            label="Explorar"
          />
          <BottomTabButton
            active={selectedTab === "coupons"}
            onClick={() => setSelectedTab("coupons")}
            icon={<Ticket className="w-5 h-5" />}
            label="Mis Cupones"
            badgeCount={activeCoupons.length}
          />
          <BottomTabButton
            active={selectedTab === "merchant"}
            onClick={() => setSelectedTab("merchant")}
            icon={<Store className="w-5 h-5" />}
            label="Modo Comercio"
          />
        </div>
      </nav>

      {/* Modals & Toast */}
      <OnDemandAuthDialog
        open={authModalOpen}
        targetPromo={pendingClaimPromo}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingClaimPromo(null);
        }}
      />

      <CouponQrDialog
        coupon={activeQrCoupon}
        onClose={() => setActiveQrCoupon(null)}
        onCopyCode={(code) =>
          showToast(`Código ${code} copiado al portapapeles`)
        }
      />

      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#111827] border border-[#334155] text-xs font-semibold text-[#F8FAFC] shadow-2xl max-w-[90vw] text-center">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

function BottomTabButton({
  active,
  onClick,
  icon,
  label,
  badgeCount = 0,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  badgeCount?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition"
    >
      <div
        className={`relative px-4 py-1 rounded-full transition ${
          active
            ? "bg-[#4C190D] text-[#FF5A36]"
            : "text-[#CBD5E1] hover:text-white"
        }`}
      >
        {icon}
        {badgeCount > 0 && (
          <span className="absolute -top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5A36] text-white text-[10px] font-extrabold flex items-center justify-center">
            {badgeCount}
          </span>
        )}
      </div>
      <span className={active ? "text-[#FF5A36]" : "text-[#CBD5E1]"}>
        {label}
      </span>
    </button>
  );
}

function NavItemButton({
  active,
  onClick,
  icon,
  label,
  badgeCount = 0,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  badgeCount?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-20 py-2 flex flex-col items-center gap-1 text-[11px] font-bold transition"
    >
      <div
        className={`relative px-3.5 py-1.5 rounded-full transition ${
          active
            ? "bg-[#4C190D] text-[#FF5A36]"
            : "text-[#CBD5E1] hover:text-white"
        }`}
      >
        {icon}
        {badgeCount > 0 && (
          <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF5A36] text-white text-[10px] font-extrabold flex items-center justify-center">
            {badgeCount}
          </span>
        )}
      </div>
      <span className={active ? "text-[#FF5A36]" : "text-[#CBD5E1]"}>
        {label}
      </span>
    </button>
  );
}

export default App;
