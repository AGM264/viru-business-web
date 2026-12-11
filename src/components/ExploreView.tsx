import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Loader2,
  LogOut,
  MapPin,
  Search,
  SearchX,
  UserCircle2,
  X,
} from "lucide-react";
import { VIRU_NEIGHBORHOOD_LABEL } from "../data/seedData";
import {
  CATEGORY_META,
  type BusinessPromo,
  type LocationPermissionStatus,
  type PromoCategory,
  type UserGeoLocation,
} from "../types/promo";
import { CategoryIcon } from "./CategoryBadge";
import { PromoCard } from "./PromoCard";
import { ViruLogo } from "./ViruLogo";

interface ExploreViewProps {
  user: User | null;
  promos: BusinessPromo[];
  filteredPromos: BusinessPromo[];
  currentMinutesOfDay: number;
  userLocation: UserGeoLocation | null;
  locationStatus: LocationPermissionStatus;
  claimedPromoIds: Set<string>;
  isLoading: boolean;
  streamError: string | null;
  searchQuery: string;
  selectedCategory: PromoCategory | null;
  onlyOpenNow: boolean;
  onRequestLocation: () => void;
  onLoginClick: () => void;
  onSignOutClick: () => void;
  onSearchChange: (value: string) => void;
  onSelectCategory: (category: PromoCategory | null) => void;
  onToggleOpenNow: (enabled: boolean) => void;
  onPromoVisible: (promoId: string) => void;
  onClaimCoupon: (promoId: string) => void;
  onWhatsappClick: (promo: BusinessPromo) => void;
  onDirectionsClick: (promo: BusinessPromo) => void;
}

const CATEGORIES: PromoCategory[] = [
  "FARMACIA",
  "BAR_DISCOTECA",
  "COMIDA",
  "TIENDA",
];

export function ExploreView({
  user,
  promos,
  filteredPromos,
  currentMinutesOfDay,
  userLocation,
  locationStatus,
  claimedPromoIds,
  isLoading,
  streamError,
  searchQuery,
  selectedCategory,
  onlyOpenNow,
  onRequestLocation,
  onLoginClick,
  onSignOutClick,
  onSearchChange,
  onSelectCategory,
  onToggleOpenNow,
  onPromoVisible,
  onClaimCoupon,
  onWhatsappClick,
  onDirectionsClick,
}: ExploreViewProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const userLabel =
    user?.displayName?.trim() || user?.email?.trim() || "Usuario Virú";
  const userInitial = userLabel.charAt(0).toUpperCase();

  return (
    <div className="px-4 pt-2 pb-6 space-y-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ViruLogo />
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-2xl font-extrabold text-[#F8FAFC] leading-tight truncate">
              Virú Business
            </h1>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1] truncate mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF5A36] shrink-0" />
              <span className="truncate">{VIRU_NEIGHBORHOOD_LABEL}</span>
              {userLocation ? (
                <span className="shrink-0 text-[10px] font-bold text-[#34D399]">
                  · GPS activo
                </span>
              ) : locationStatus === "requesting" ? (
                <span className="shrink-0 text-[10px] font-bold text-[#FBBF24]">
                  · Ubicando...
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestLocation}
                  className="shrink-0 text-[10px] font-bold text-[#FF5A36] underline hover:text-[#FF7A18]"
                >
                  · Activar GPS
                </button>
              )}
            </p>
          </div>
        </div>

        {/* Top-Right Compact Login Button or Profile Avatar */}
        {!user ? (
          <button
            type="button"
            onClick={onLoginClick}
            className="shrink-0 h-10 px-3 rounded-full bg-[#1E293B] border border-[#FF5A36]/55 text-[#FF5A36] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#283548] transition"
          >
            <UserCircle2 className="w-4 h-4" />
            <span>Entrar</span>
          </button>
        ) : (
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={`Perfil de ${userLabel}`}
              className="w-10 h-10 rounded-full border-2 border-[#FF5A36] overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#FF6A28] to-[#E11D74] text-white font-bold text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[#FF5A36]/60"
            >
              {user.photoURL && !avatarError ? (
                <img
                  src={user.photoURL}
                  alt={userLabel}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{userInitial}</span>
              )}
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#1E293B] border border-[#334155] shadow-2xl z-30 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#334155]">
                  <p className="text-sm font-bold text-[#F8FAFC] truncate">
                    {userLabel}
                  </p>
                  {user.email && user.email !== userLabel && (
                    <p className="text-xs text-[#CBD5E1] truncate mt-0.5">
                      {user.email}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOutClick();
                  }}
                  className="w-full px-4 py-3 text-left text-sm font-semibold text-[#F8FAFC] hover:bg-[#283548] flex items-center gap-2.5 transition"
                >
                  <LogOut className="w-4 h-4 text-[#FF5A36]" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#CBD5E1] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar comercios, ofertas o zonas de Virú…"
          className="w-full h-12 pl-11 pr-10 rounded-2xl bg-[#1E293B] border border-[#334155] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF5A36]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Limpiar búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#CBD5E1] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => onSelectCategory(null)}
          className={`shrink-0 h-9 px-4 rounded-full text-xs font-bold border transition ${
            selectedCategory === null
              ? "bg-[#111827] text-white border-[#475569]"
              : "bg-[#1E293B] text-[#CBD5E1] border-[#334155] hover:border-[#475569]"
          }`}
        >
          Todos
        </button>

        {CATEGORIES.map((category) => {
          const meta = CATEGORY_META[category];
          const selected = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(selected ? null : category)}
              className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition ${
                selected
                  ? meta.chipSelectedClass
                  : "bg-[#1E293B] text-[#CBD5E1] border-[#334155] hover:border-[#475569]"
              }`}
            >
              <CategoryIcon
                category={category}
                className={`w-3.5 h-3.5 ${
                  selected ? "text-white" : meta.badgeTextClass
                }`}
              />
              <span>{meta.displayName}</span>
            </button>
          );
        })}
      </div>

      {/* Abierto ahora + Live Offer Count */}
      <div className="rounded-[14px] bg-[#1E293B] border border-[#334155] px-3.5 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" />
          <span className="text-sm font-bold text-[#F8FAFC]">
            Abierto ahora
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#4C190D] text-[#FF5A36] text-[11px] font-bold">
            {filteredPromos.length} ofertas
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={onlyOpenNow}
          onClick={() => onToggleOpenNow(!onlyOpenNow)}
          className={`relative w-12 h-7 rounded-full transition-colors ${
            onlyOpenNow ? "bg-[#059669]" : "bg-[#334155]"
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
              onlyOpenNow ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Stream Error Banner */}
      {streamError && (
        <div className="rounded-[14px] bg-[#7F1D1D]/70 border border-[#F87171]/40 p-3.5 text-xs text-[#FEE2E2]">
          {streamError}
        </div>
      )}

      {/* Feed States */}
      {isLoading && promos.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-8 h-8 text-[#FF5A36] animate-spin" />
          <p className="text-sm text-[#CBD5E1]">
            Sincronizando promociones de Virú...
          </p>
        </div>
      ) : filteredPromos.length === 0 ? (
        <div className="py-10 px-6 flex flex-col items-center text-center gap-2.5">
          <SearchX className="w-12 h-12 text-[#CBD5E1]" />
          <h2 className="text-base font-bold text-[#F8FAFC]">
            {promos.length === 0
              ? "Aún no hay promociones activas en la nube"
              : "No encontramos ofertas con ese filtro"}
          </h2>
          <p className="text-sm text-[#CBD5E1] max-w-sm">
            {promos.length === 0
              ? "Abre la pestaña Modo Comercio para publicar un anuncio o cargar promociones de ejemplo de Virú."
              : "Prueba otra categoría o desactiva el filtro de Abierto ahora."}
          </p>
          {promos.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                onSelectCategory(null);
                onToggleOpenNow(false);
              }}
              className="mt-1 px-4 py-2 text-sm font-bold text-[#FF5A36] hover:underline"
            >
              Restablecer filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPromos.map((promo) => (
            <PromoCard
              key={promo.id}
              promo={promo}
              currentMinutesOfDay={currentMinutesOfDay}
              userLocation={userLocation}
              locationStatus={locationStatus}
              isAlreadyClaimed={claimedPromoIds.has(promo.id)}
              onVisible={onPromoVisible}
              onClaimCoupon={onClaimCoupon}
              onWhatsappClick={onWhatsappClick}
              onDirectionsClick={onDirectionsClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}
