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
  FREEMIUM_LIMIT_FRIENDLY_MESSAGE,
  FreemiumLimitError,
  authorizeMerchantEmail,
  claimCoupon,
  deletePromo,
  isPermissionDeniedError,
  loadSampleViruPromos,
  publishPromo,
  redeemCouponByCode,
  removeAuthorizedMerchant,
  setAuthorizedMerchantActive,
  setPromoActiveState,
  setPromoFeaturedState,
  subscribeAdminContactWhatsapp,
  subscribeAuthorizedMerchants,
  subscribeManageablePromos,
  subscribeMerchantAuthorization,
  subscribePromos,
  subscribeUserCoupons,
  trackDirectionsClick,
  trackPromoView,
  trackWhatsappClick,
  updateAdminContactWhatsapp,
  updatePromo,
  updatePromoManualStatus,
} from "./services/promoService";
import {
  DEFAULT_ADMIN_WHATSAPP,
  buildGoogleMapsDirectionsUrl,
  evaluateBusinessSchedule,
  getPeruMinutesOfDay,
  isMerchantEntitledNow,
  isPromoOwnedBy,
  isSuperAdminEmail,
  isValidCoordinatePair,
  type AppTab,
  type AuthorizedMerchant,
  type BusinessPromo,
  type Coupon,
  type CouponFilterTab,
  type LocationPermissionStatus,
  type ManualOpenStatus,
  type MerchantAccessRole,
  type MerchantMetrics,
  type PromoCategory,
  type PublishPromoInput,
  type UserGeoLocation,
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

  // User-scoped real-time coupons & role access state
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [merchantAuthRecord, setMerchantAuthRecord] =
    useState<AuthorizedMerchant | null>(null);
  const [merchantAuthLoading, setMerchantAuthLoading] = useState(false);
  const [manageablePromos, setManageablePromos] = useState<BusinessPromo[]>([]);
  const [authorizedMerchants, setAuthorizedMerchants] = useState<
    AuthorizedMerchant[]
  >([]);
  const [adminContactWhatsapp, setAdminContactWhatsapp] = useState<string>(
    DEFAULT_ADMIN_WHATSAPP
  );

  // Explore filters & real user GPS location
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<PromoCategory | null>(null);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [userLocation, setUserLocation] = useState<UserGeoLocation | null>(null);
  const [locationStatus, setLocationStatus] =
    useState<LocationPermissionStatus>("prompt");

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setPeruMinutes(getPeruMinutesOfDay());
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const requestExploreLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setUserLocation(null);
      setLocationStatus("unavailable");
      return;
    }

    const applyPosition = (position: GeolocationPosition) => {
      const { latitude, longitude } = position.coords;
      if (isValidCoordinatePair(latitude, longitude)) {
        setUserLocation({ lat: latitude, lng: longitude });
        setLocationStatus("granted");
      } else {
        setUserLocation(null);
        setLocationStatus("unavailable");
      }
    };

    setLocationStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      applyPosition,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setUserLocation(null);
          setLocationStatus("denied");
          return;
        }
        // Fallback to network/Wi-Fi accuracy if high-accuracy GPS times out or is unavailable
        navigator.geolocation.getCurrentPosition(
          applyPosition,
          (fallbackError) => {
            setUserLocation(null);
            setLocationStatus(
              fallbackError.code === fallbackError.PERMISSION_DENIED
                ? "denied"
                : "unavailable"
            );
          },
          {
            enableHighAccuracy: false,
            timeout: 10_000,
            maximumAge: 120_000,
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8_000,
        maximumAge: 30_000,
      }
    );
  }, []);

  useEffect(() => {
    if (selectedTab === "explore" && locationStatus === "prompt") {
      requestExploreLocation();
    }
  }, [selectedTab, locationStatus, requestExploreLocation]);

  useEffect(() => {
    if (
      selectedTab !== "explore" ||
      locationStatus !== "granted" ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (isValidCoordinatePair(latitude, longitude)) {
          setUserLocation({ lat: latitude, lng: longitude });
        }
      },
      () => undefined,
      {
        enableHighAccuracy: false,
        timeout: 15_000,
        maximumAge: 30_000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [selectedTab, locationStatus]);

  // Coupon wallet state & modals
  const [couponFilter, setCouponFilter] = useState<CouponFilterTab>("active");
  const [activeQrCoupon, setActiveQrCoupon] = useState<Coupon | null>(null);

  // On-demand auth modal state (for Obtener Cupón / Entrar) & Freemium upgrade modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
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
      user?.email ?? "",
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
  }, [user?.uid, user?.email]);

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

  const userIsAdmin = isSuperAdminEmail(user?.email);

  // Subscribe to current user's merchant authorization doc & platform WhatsApp contact
  useEffect(() => {
    if (!user?.uid) {
      setMerchantAuthRecord(null);
      setMerchantAuthLoading(false);
      setAdminContactWhatsapp(DEFAULT_ADMIN_WHATSAPP);
      return;
    }

    const unsubWhatsapp = subscribeAdminContactWhatsapp((phone) => {
      setAdminContactWhatsapp(phone);
    });

    if (userIsAdmin || !user.email) {
      setMerchantAuthRecord(null);
      setMerchantAuthLoading(false);
      return () => unsubWhatsapp();
    }

    setMerchantAuthLoading(true);
    const unsubAuthDoc = subscribeMerchantAuthorization(user.email, (record) => {
      setMerchantAuthRecord(record);
      setMerchantAuthLoading(false);
    });

    return () => {
      unsubWhatsapp();
      unsubAuthDoc();
    };
  }, [user?.uid, user?.email, userIsAdmin]);

  // Subscribe to manageable promos (all for Super Admin; strictly own promos for merchants)
  useEffect(() => {
    if (!user?.uid) {
      setManageablePromos([]);
      return;
    }
    const unsubscribe = subscribeManageablePromos(
      userIsAdmin,
      user.uid,
      user.email ?? "",
      (items) => setManageablePromos(items),
      () => setManageablePromos([])
    );
    return () => unsubscribe();
  }, [user?.uid, user?.email, userIsAdmin]);

  // Subscribe to comercios_autorizados directory (Super Admin only)
  useEffect(() => {
    if (!user?.uid || !userIsAdmin) {
      setAuthorizedMerchants([]);
      return;
    }
    const unsubscribe = subscribeAuthorizedMerchants(
      (items) => setAuthorizedMerchants(items),
      () => setAuthorizedMerchants([])
    );
    return () => unsubscribe();
  }, [user?.uid, userIsAdmin]);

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

  const accessRole: MerchantAccessRole = useMemo(() => {
    if (!user) return "freemium";
    if (userIsAdmin) return "super_admin";
    if (merchantAuthLoading) return "loading";
    if (isMerchantEntitledNow(merchantAuthRecord)) return "authorized";
    return "freemium";
  }, [user, userIsAdmin, merchantAuthLoading, merchantAuthRecord]);

  const isolatedManageablePromos = useMemo(() => {
    if (!user) return [];
    let base: BusinessPromo[];
    if (userIsAdmin) {
      base = manageablePromos;
    } else {
      const seenIds = new Set<string>();
      base = [];
      for (const p of [...manageablePromos, ...livePromos]) {
        if (seenIds.has(p.id)) continue;
        if (isPromoOwnedBy(p, user.uid, user.email)) {
          seenIds.add(p.id);
          base.push(p);
        }
      }
      base.sort(
        (a, b) =>
          Number(b.isFeatured) - Number(a.isFeatured) ||
          b.createdAtMillis - a.createdAtMillis
      );
    }
    return base.map((p) => {
      const liveOpen = evaluateBusinessSchedule(
        p.openTime,
        p.closeTime,
        p.is24Hours,
        p.manualStatus,
        peruMinutes
      ).isOpen;
      return p.isOpenNow === liveOpen ? p : { ...p, isOpenNow: liveOpen };
    });
  }, [manageablePromos, livePromos, user, userIsAdmin, peruMinutes]);

  const merchantMetrics: MerchantMetrics = useMemo(() => {
    return {
      totalViews: isolatedManageablePromos.reduce((sum, p) => sum + p.viewsCount, 0),
      totalWhatsappClicks: isolatedManageablePromos.reduce(
        (sum, p) => sum + p.whatsappClicks,
        0
      ),
      totalCouponsClaimed: isolatedManageablePromos.reduce(
        (sum, p) => sum + p.couponsClaimed,
        0
      ),
      totalCouponsRedeemed: isolatedManageablePromos.reduce(
        (sum, p) => sum + p.couponsRedeemed,
        0
      ),
      activePromosCount: isolatedManageablePromos.filter((p) => p.isActive).length,
      totalDirectionsClicks: isolatedManageablePromos.reduce(
        (sum, p) => sum + p.directionsClicks,
        0
      ),
      totalPromosCount: isolatedManageablePromos.length,
    };
  }, [isolatedManageablePromos]);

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
    void trackDirectionsClick(user?.uid, promo.id);
    window.open(
      buildGoogleMapsDirectionsUrl(promo.latitude, promo.longitude),
      "_blank",
      "noopener"
    );
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast("Sesión cerrada correctamente.");
  }

  async function handlePublishPromo(input: PublishPromoInput): Promise<boolean> {
    if (!user) throw new Error("Inicia sesión con Google para publicar.");
    if (!userIsAdmin) {
      if (merchantAuthLoading) {
        showToast("Verificando tu plan comercial, intenta en un segundo.");
        return false;
      }
      if (!isMerchantEntitledNow(merchantAuthRecord) && merchantMetrics.totalPromosCount >= 1) {
        showToast(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        return false;
      }
    }
    try {
      const created = await publishPromo(user.uid, user.email ?? "", input);
      setSelectedCategory(null);
      setOnlyOpenNow(false);
      setSearchQuery("");
      setSelectedTab("explore");
      showToast(
        `¡Anuncio publicado en la nube! ${created.businessName} ya está en Explorar.`
      );
      return true;
    } catch (err) {
      if (err instanceof FreemiumLimitError || isPermissionDeniedError(err)) {
        showToast(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
      }
      throw err;
    }
  }

  async function handleUpdatePromo(promoId: string, input: PublishPromoInput) {
    if (!user) throw new Error("Inicia sesión con Google para editar.");
    try {
      await updatePromo(promoId, input);
      showToast("¡Anuncio actualizado correctamente!");
    } catch (err) {
      if (err instanceof FreemiumLimitError || isPermissionDeniedError(err)) {
        showToast(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
      }
      throw err;
    }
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

  async function handleTogglePromoActive(promo: BusinessPromo) {
    if (!user) return;
    const nextActive = !promo.isActive;
    try {
      await setPromoActiveState(
        promo.id,
        nextActive,
        user.uid,
        user.email ?? ""
      );
      showToast(
        nextActive
          ? `${promo.businessName} reactivado y visible en Explorar.`
          : `${promo.businessName} pausado (oculto de Explorar).`
      );
    } catch (err) {
      if (err instanceof FreemiumLimitError || isPermissionDeniedError(err)) {
        showToast(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
        return;
      }
      showToast("No tienes permiso para pausar o activar este anuncio.");
    }
  }

  async function handleTogglePromoFeatured(promo: BusinessPromo) {
    if (!user?.email) return;
    const nextFeatured = !promo.isFeatured;
    try {
      await setPromoFeaturedState(user.email, promo.id, nextFeatured);
      showToast(
        nextFeatured
          ? `${promo.businessName} marcado como Destacado.`
          : `${promo.businessName} quitado de Destacados.`
      );
    } catch {
      showToast("No se pudo cambiar el estado Destacado.");
    }
  }

  async function handleDeletePromo(promo: BusinessPromo) {
    if (!user) return;
    try {
      await deletePromo(promo.id);
      showToast(`Anuncio de ${promo.businessName} eliminado.`);
    } catch {
      showToast("No se pudo eliminar el anuncio.");
    }
  }

  async function handleLoadSamplePromos() {
    if (!user) return;
    try {
      const count = await loadSampleViruPromos(user.uid, user.email ?? "");
      showToast(
        `${count} promociones de ejemplo de Virú cargadas en Firestore.`
      );
    } catch {
      showToast("No se pudieron cargar las promociones de ejemplo.");
    }
  }

  async function handleRedeemCode(rawCode: string) {
    if (!user) return { status: "not_found" as const, code: rawCode };
    return redeemCouponByCode(user.uid, rawCode, userIsAdmin);
  }

  async function handleAuthorizeMerchant(
    email: string,
    businessName: string,
    expiresAtMillis: number | null
  ) {
    if (!user?.email) throw new Error("Sesión inválida.");
    await authorizeMerchantEmail(user.email, email, businessName, expiresAtMillis);
    showToast(`Comercio VIP ${email.trim().toLowerCase()} autorizado correctamente.`);
  }

  async function handleToggleAuthorizedMerchant(merchant: AuthorizedMerchant) {
    if (!user?.email) return;
    try {
      await setAuthorizedMerchantActive(
        user.email,
        merchant.email,
        !merchant.isActive
      );
      showToast(
        merchant.isActive
          ? `Acceso pausado para ${merchant.email}.`
          : `Acceso reactivado para ${merchant.email}.`
      );
    } catch {
      showToast("No se pudo actualizar el acceso del comercio.");
    }
  }

  async function handleRemoveAuthorizedMerchant(merchant: AuthorizedMerchant) {
    if (!user?.email) return;
    try {
      await removeAuthorizedMerchant(user.email, merchant.email);
      showToast(`Comercio ${merchant.email} eliminado de la lista.`);
    } catch {
      showToast("No se pudo eliminar el comercio.");
    }
  }

  async function handleSaveAdminWhatsapp(phone: string) {
    if (!user?.email) throw new Error("Sesión inválida.");
    await updateAdminContactWhatsapp(user.email, phone);
    showToast("Número de contacto de activación actualizado.");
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
              userLocation={userLocation}
              locationStatus={locationStatus}
              claimedPromoIds={claimedPromoIds}
              isLoading={isLoadingPromos}
              streamError={streamError}
              searchQuery={searchQuery}
              selectedCategory={selectedCategory}
              onlyOpenNow={onlyOpenNow}
              onRequestLocation={requestExploreLocation}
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
              accessRole={accessRole}
              currentMerchantRecord={merchantAuthRecord}
              promos={livePromos}
              manageablePromos={isolatedManageablePromos}
              authorizedMerchants={authorizedMerchants}
              adminContactWhatsapp={adminContactWhatsapp}
              currentMinutesOfDay={peruMinutes}
              isLoadingPromos={isLoadingPromos}
              metrics={merchantMetrics}
              activeCoupons={activeCoupons}
              upgradeModalOpen={upgradeModalOpen}
              onOpenUpgradeModal={() => setUpgradeModalOpen(true)}
              onCloseUpgradeModal={() => setUpgradeModalOpen(false)}
              onSignOut={() => void handleSignOut()}
              onPublishPromo={handlePublishPromo}
              onUpdatePromo={handleUpdatePromo}
              onUpdateManualStatus={handleUpdateManualStatus}
              onTogglePromoActive={handleTogglePromoActive}
              onTogglePromoFeatured={handleTogglePromoFeatured}
              onDeletePromo={handleDeletePromo}
              onLoadSamplePromos={handleLoadSamplePromos}
              onRedeemCode={handleRedeemCode}
              onAuthorizeMerchant={handleAuthorizeMerchant}
              onToggleAuthorizedMerchant={handleToggleAuthorizedMerchant}
              onRemoveAuthorizedMerchant={handleRemoveAuthorizedMerchant}
              onSaveAdminWhatsapp={handleSaveAdminWhatsapp}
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
