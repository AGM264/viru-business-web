import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  or,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";
import { VIRU_CENTER_COORDS, VIRU_SAMPLE_PROMOS } from "../data/seedData";
import {
  CATEGORY_META,
  DEFAULT_ADMIN_WHATSAPP,
  evaluateBusinessSchedule,
  isSuperAdminEmail,
  isValidCoordinatePair,
  isValidEmailFormat,
  normalizeEmail,
  parseManualOpenStatus,
  parsePromoCategory,
  resolveValidCoordinatePair,
  sanitizeTimeHHmm,
  type AuthorizedMerchant,
  type BusinessPromo,
  type Coupon,
  type CouponRedeemResult,
  type ManualOpenStatus,
  type PublishPromoInput,
} from "../types/promo";

const COLLECTION_PROMOCIONES = "promociones";
const COLLECTION_CUPONES = "cupones";
const COLLECTION_AUTHORIZED_MERCHANTS = "comercios_autorizados";
const COLLECTION_CONFIG = "configuracion";
const DOC_PLATFORM_CONFIG = "plataforma";

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  return fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value.trim())
        : Number.NaN;
  const n = Number.isFinite(raw) ? Math.round(raw) : fallback;
  return Math.min(max, Math.max(min, n));
}

function mapDocToPromo(
  id: string,
  data: Record<string, unknown>,
  currentUid: string,
  currentEmail = ""
): BusinessPromo {
  const category = parsePromoCategory(data.categoria);
  const validHours = clampInt(data.vigenciaHoras, 1, 168, 12);
  const createdAtMillis = toMillis(data.fechaCreacion, Date.now());
  const ownerId = typeof data.ownerId === "string" ? data.ownerId : "";
  const userId =
    typeof data.userId === "string" && data.userId ? data.userId : ownerId;
  const ownerEmail =
    typeof data.ownerEmail === "string" ? normalizeEmail(data.ownerEmail) : "";
  const normUserEmail = normalizeEmail(currentEmail);
  const isOwner =
    (ownerEmail && normUserEmail && ownerEmail === normUserEmail) ||
    (Boolean(currentUid) && (userId === currentUid || ownerId === currentUid));
  const openTime = sanitizeTimeHHmm(data.horaApertura, "08:00");
  const closeTime = sanitizeTimeHHmm(data.horaCierre, "22:00");
  const is24Hours = data.es24Horas === true;
  const manualStatus = parseManualOpenStatus(data.estadoManual);
  const schedule = evaluateBusinessSchedule(
    openTime,
    closeTime,
    is24Hours,
    manualStatus
  );
  const resolvedCoords = resolveValidCoordinatePair(
    data.lat,
    data.lng,
    data.latitud,
    data.longitud
  );

  return {
    id,
    ownerId,
    userId,
    ownerEmail,
    businessName: typeof data.negocio === "string" ? data.negocio : "Comercio Virú",
    subcategory: typeof data.subcategoria === "string" ? data.subcategoria : "",
    neighborhood: typeof data.zona === "string" ? data.zona : "Virú Centro",
    category,
    offerTitle: typeof data.titulo === "string" ? data.titulo : "",
    description: typeof data.descripcion === "string" ? data.descripcion : "",
    discountPercent: clampInt(data.porcentajeDescuento, 0, 90, 0),
    validHours,
    createdAtMillis,
    expiresAtMillis: createdAtMillis + validHours * 3_600_000,
    isOpenNow: schedule.isOpen,
    openTime,
    closeTime,
    is24Hours,
    manualStatus,
    address: typeof data.direccion === "string" ? data.direccion : "Av. Virú, 320",
    latitude: resolvedCoords.lat,
    longitude: resolvedCoords.lng,
    whatsappPhone:
      typeof data.whatsapp === "string" ? data.whatsapp : "+51949101999",
    imageKey:
      typeof data.imagenUrl === "string"
        ? data.imagenUrl
        : CATEGORY_META[category].defaultImageKey,
    viewsCount:
      typeof data.vistas === "number" ? Math.max(0, Math.round(data.vistas)) : 0,
    whatsappClicks:
      typeof data.clicsWhatsapp === "number"
        ? Math.max(0, Math.round(data.clicsWhatsapp))
        : 0,
    directionsClicks:
      typeof data.clicsComoLlegar === "number"
        ? Math.max(0, Math.round(data.clicsComoLlegar))
        : 0,
    couponsClaimed:
      typeof data.cuponesReclamados === "number"
        ? Math.max(0, Math.round(data.cuponesReclamados))
        : 0,
    couponsRedeemed:
      typeof data.cuponesCanjeados === "number"
        ? Math.max(0, Math.round(data.cuponesCanjeados))
        : 0,
    isActive: data.activo !== false,
    isMerchantCreated: Boolean(isOwner),
    isFeatured: data.destacado === true,
  };
}

export const FREEMIUM_LIMIT_FRIENDLY_MESSAGE =
  "Ya usaste tu 1 anuncio gratis. Desliza hacia abajo para elegir un Plan VIP y publicar más ofertas.";

export class FreemiumLimitError extends Error {
  constructor(message = FREEMIUM_LIMIT_FRIENDLY_MESSAGE) {
    super(message);
    this.name = "FreemiumLimitError";
  }
}

function hasPermissionText(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes("missing or insufficient permissions") ||
    lower.includes("permission-denied") ||
    lower.includes("permission_denied") ||
    lower.includes("insufficient permissions") ||
    lower.includes("permission")
  );
}

export function isPermissionDeniedError(
  err: unknown,
  visited = new Set<unknown>()
): boolean {
  if (err == null) return false;
  if (err instanceof FreemiumLimitError) return true;
  if (typeof err === "string") {
    return hasPermissionText(err);
  }
  if (typeof err === "object") {
    if (visited.has(err)) return false;
    visited.add(err);
    const obj = err as {
      code?: unknown;
      name?: unknown;
      message?: unknown;
      cause?: unknown;
      details?: unknown;
      customData?: unknown;
    };
    if (typeof obj.code === "string" && hasPermissionText(obj.code)) {
      return true;
    }
    if (typeof obj.name === "string" && hasPermissionText(obj.name)) {
      return true;
    }
    if (typeof obj.message === "string" && hasPermissionText(obj.message)) {
      return true;
    }
    if (typeof obj.details === "string" && hasPermissionText(obj.details)) {
      return true;
    }
    if (obj.cause !== undefined && isPermissionDeniedError(obj.cause, visited)) {
      return true;
    }
    if (
      obj.customData !== undefined &&
      isPermissionDeniedError(obj.customData, visited)
    ) {
      return true;
    }
  }
  return hasPermissionText(String(err));
}

export function formatFirestorePublishError(
  err: unknown,
  fallback = "No se pudo guardar en Firestore."
): string {
  if (isPermissionDeniedError(err)) {
    return FREEMIUM_LIMIT_FRIENDLY_MESSAGE;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

function mapDocToCoupon(id: string, data: Record<string, unknown>): Coupon {
  const category = parsePromoCategory(data.categoria);
  const validHours = clampInt(data.vigenciaHoras, 1, 168, 12);
  const claimedAtMillis = toMillis(data.fechaReclamo, Date.now());
  const isRedeemed = data.estado === "canjeado";

  return {
    id,
    promoId: typeof data.promocionId === "string" ? data.promocionId : "",
    promoOwnerId: typeof data.promoOwnerId === "string" ? data.promoOwnerId : "",
    businessName:
      typeof data.negocioNombre === "string" ? data.negocioNombre : "",
    offerTitle:
      typeof data.tituloOferta === "string" ? data.tituloOferta : "",
    discountPercent: clampInt(data.porcentajeDescuento, 0, 90, 0),
    category,
    code: typeof data.codigoUnico === "string" ? data.codigoUnico : "",
    qrPayload: typeof data.qrPayload === "string" ? data.qrPayload : "",
    claimedAtMillis,
    expiresAtMillis: claimedAtMillis + validHours * 3_600_000,
    isRedeemed,
    redeemedAtMillis: data.fechaCanje ? toMillis(data.fechaCanje) : null,
  };
}

function generateUniqueCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 4; i++) {
    part1 += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  for (let i = 0; i < 2; i++) {
    part2 += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `VB-${part1}-${part2}`;
}

export function subscribePromos(
  currentUid: string,
  currentEmail: string,
  onData: (promos: BusinessPromo[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_PROMOCIONES),
    where("activo", "==", true)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items = snapshot.docs
        .map((d) =>
          mapDocToPromo(
            d.id,
            d.data({ serverTimestamps: "estimate" }),
            currentUid,
            currentEmail
          )
        )
        .sort(
          (a, b) =>
            Number(b.isFeatured) - Number(a.isFeatured) ||
            b.createdAtMillis - a.createdAtMillis
        );
      onData(items);
    },
    (error) => {
      onError(
        isPermissionDeniedError(error)
          ? FREEMIUM_LIMIT_FRIENDLY_MESSAGE
          : "No se pudieron sincronizar las promociones."
      );
    }
  );
}

export function subscribeManageablePromos(
  isAdmin: boolean,
  currentUid: string,
  currentEmail: string,
  onData: (promos: BusinessPromo[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  if (!currentUid) {
    onData([]);
    return () => undefined;
  }

  const normEmail = normalizeEmail(currentEmail);
  const promosRef = collection(db, COLLECTION_PROMOCIONES);
  const q = isAdmin
    ? query(promosRef)
    : normEmail
      ? query(
          promosRef,
          or(
            where("ownerEmail", "==", normEmail),
            where("userId", "==", currentUid),
            where("ownerId", "==", currentUid)
          )
        )
      : query(
          promosRef,
          or(
            where("userId", "==", currentUid),
            where("ownerId", "==", currentUid)
          )
        );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items = snapshot.docs
        .map((d) =>
          mapDocToPromo(
            d.id,
            d.data({ serverTimestamps: "estimate" }),
            currentUid,
            normEmail
          )
        )
        .sort(
          (a, b) =>
            Number(b.isFeatured) - Number(a.isFeatured) ||
            b.createdAtMillis - a.createdAtMillis
        );
      onData(items);
    },
    (error) => {
      onError(
        isPermissionDeniedError(error)
          ? FREEMIUM_LIMIT_FRIENDLY_MESSAGE
          : "No se pudieron cargar los anuncios del comercio."
      );
    }
  );
}

export function subscribeMerchantAuthorization(
  userEmail: string,
  onData: (record: AuthorizedMerchant | null) => void
): Unsubscribe {
  const normEmail = normalizeEmail(userEmail);
  if (!normEmail) {
    onData(null);
    return () => undefined;
  }

  return onSnapshot(
    doc(db, COLLECTION_AUTHORIZED_MERCHANTS, normEmail),
    { includeMetadataChanges: false },
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data({ serverTimestamps: "estimate" });
      onData({
        email: typeof data.email === "string" ? normalizeEmail(data.email) : normEmail,
        businessName:
          typeof data.negocioNombre === "string" ? data.negocioNombre : "",
        isActive: data.activo !== false,
        addedBy: typeof data.autorizadoPor === "string" ? data.autorizadoPor : "",
        addedAtMillis: toMillis(data.fechaAutorizacion, Date.now()),
        expiresAtMillis: data.fechaVencimiento
          ? toMillis(data.fechaVencimiento)
          : null,
      });
    },
    () => {
      onData(null);
    }
  );
}

export function subscribeAuthorizedMerchants(
  onData: (merchants: AuthorizedMerchant[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, COLLECTION_AUTHORIZED_MERCHANTS),
    { includeMetadataChanges: false },
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const data = d.data({ serverTimestamps: "estimate" });
          return {
            email: normalizeEmail(
              typeof data.email === "string" ? data.email : d.id
            ),
            businessName:
              typeof data.negocioNombre === "string" ? data.negocioNombre : "",
            isActive: data.activo !== false,
            addedBy:
              typeof data.autorizadoPor === "string" ? data.autorizadoPor : "",
            addedAtMillis: toMillis(data.fechaAutorizacion, Date.now()),
            expiresAtMillis: data.fechaVencimiento
              ? toMillis(data.fechaVencimiento)
              : null,
          };
        })
        .sort((a, b) => b.addedAtMillis - a.addedAtMillis);
      onData(items);
    },
    (error) => {
      onError(
        isPermissionDeniedError(error)
          ? FREEMIUM_LIMIT_FRIENDLY_MESSAGE
          : "No se pudieron cargar los comercios autorizados."
      );
    }
  );
}

export function subscribeAdminContactWhatsapp(
  onData: (phone: string) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTION_CONFIG, DOC_PLATFORM_CONFIG),
    { includeMetadataChanges: false },
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(DEFAULT_ADMIN_WHATSAPP);
        return;
      }
      const phone = snapshot.data()?.whatsappContacto;
      onData(
        typeof phone === "string" && phone.trim().length >= 6
          ? phone.trim()
          : DEFAULT_ADMIN_WHATSAPP
      );
    },
    () => {
      onData(DEFAULT_ADMIN_WHATSAPP);
    }
  );
}

export function subscribeUserCoupons(
  uid: string,
  onData: (coupons: Coupon[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_CUPONES),
    where("userId", "==", uid)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapDocToCoupon(d.id, d.data({ serverTimestamps: "estimate" })))
        .sort((a, b) => {
          if (a.isRedeemed !== b.isRedeemed) {
            return a.isRedeemed ? 1 : -1;
          }
          return b.claimedAtMillis - a.claimedAtMillis;
        });
      onData(items);
    },
    (error) => {
      onError(
        isPermissionDeniedError(error)
          ? FREEMIUM_LIMIT_FRIENDLY_MESSAGE
          : "No se pudieron sincronizar tus cupones."
      );
    }
  );
}

async function hasUnlimitedPromoEntitlement(
  userEmail: string
): Promise<boolean> {
  if (isSuperAdminEmail(userEmail)) return true;
  const normEmail = normalizeEmail(userEmail);
  if (!normEmail) return false;
  try {
    const snap = await getDoc(doc(db, COLLECTION_AUTHORIZED_MERCHANTS, normEmail));
    if (!snap.exists()) return false;
    const data = snap.data();
    const isActive = data.activo !== false;
    if (!isActive) return false;
    if (data.fechaVencimiento) {
      return toMillis(data.fechaVencimiento) > Date.now();
    }
    return true;
  } catch {
    return false;
  }
}

async function ensureCanPublishNewPromo(
  uid: string,
  userEmail: string
): Promise<void> {
  if (await hasUnlimitedPromoEntitlement(userEmail)) return;
  const normEmail = normalizeEmail(userEmail);
  const promosRef = collection(db, COLLECTION_PROMOCIONES);

  if (normEmail) {
    const byEmailSnap = await getDocs(
      query(promosRef, where("ownerEmail", "==", normEmail))
    );
    if (byEmailSnap.size >= 1) {
      throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
    }
  }

  if (uid) {
    const byUserIdSnap = await getDocs(
      query(promosRef, where("userId", "==", uid), limit(1))
    );
    if (byUserIdSnap.size >= 1) {
      throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
    }

    const byOwnerIdSnap = await getDocs(
      query(promosRef, where("ownerId", "==", uid), limit(1))
    );
    if (byOwnerIdSnap.size >= 1) {
      throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
    }
  }
}

async function ensureCanActivateAnotherPromo(
  uid: string,
  userEmail: string
): Promise<void> {
  if (await hasUnlimitedPromoEntitlement(userEmail)) return;
  const normEmail = normalizeEmail(userEmail);
  const promosRef = collection(db, COLLECTION_PROMOCIONES);

  if (normEmail) {
    const byEmailSnap = await getDocs(
      query(promosRef, where("ownerEmail", "==", normEmail))
    );
    const activeByEmail = byEmailSnap.docs.filter(
      (d) => d.data().activo !== false
    ).length;
    if (activeByEmail >= 1) {
      throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
    }
  }

  if (uid) {
    const byUserIdSnap = await getDocs(
      query(promosRef, where("userId", "==", uid))
    );
    const activeByUid = byUserIdSnap.docs.filter(
      (d) => d.data().activo !== false
    ).length;
    if (activeByUid >= 1) {
      throw new FreemiumLimitError(FREEMIUM_LIMIT_FRIENDLY_MESSAGE);
    }
  }
}

export async function publishPromo(
  uid: string,
  userEmail: string,
  input: PublishPromoInput
): Promise<BusinessPromo> {
  const normEmail = normalizeEmail(userEmail);
  const cleanName = input.businessName.trim().slice(0, 100);
  const cleanTitle = input.offerTitle.trim().slice(0, 140);
  const cleanDesc = (
    input.description.trim() ||
    "Promoción exclusiva publicada para clientes en Virú."
  ).slice(0, 500);
  const cleanImage = (
    input.imageUrl.trim() || CATEGORY_META[input.category].defaultImageKey
  ).slice(0, 740_000);
  const cleanWhatsapp = (input.whatsappPhone.trim() || "+51949101999").slice(0, 30);
  const cleanAddress = (input.address.trim() || "Av. Virú, 320").slice(0, 160);

  if (!cleanName) throw new Error("Ingresa el nombre de tu negocio.");
  if (!cleanTitle) throw new Error("Ingresa el título de la oferta.");
  if (cleanWhatsapp.length < 6) {
    throw new Error("Ingresa un WhatsApp válido (mín. 6 caracteres).");
  }

  await ensureCanPublishNewPromo(uid, normEmail);

  const hasInputCoords =
    typeof input.latitude === "number" &&
    typeof input.longitude === "number" &&
    isValidCoordinatePair(input.latitude, input.longitude);
  const safeLat = hasInputCoords ? input.latitude! : VIRU_CENTER_COORDS.lat;
  const safeLng = hasInputCoords ? input.longitude! : VIRU_CENTER_COORDS.lng;
  const discountPercent = clampInt(input.discountPercent, 0, 90, 0);
  const validHours = clampInt(input.validHours, 1, 168, 12);
  const safeOpen = input.is24Hours
    ? "00:00"
    : sanitizeTimeHHmm(input.openTime, "08:00");
  const safeClose = input.is24Hours
    ? "23:59"
    : sanitizeTimeHHmm(input.closeTime, "18:00");
  const manualStatus = parseManualOpenStatus(input.manualStatus);
  const schedule = evaluateBusinessSchedule(
    safeOpen,
    safeClose,
    input.is24Hours,
    manualStatus
  );

  const docRef = doc(collection(db, COLLECTION_PROMOCIONES));
  const payload = {
    ownerId: uid,
    userId: uid,
    ownerEmail: normEmail,
    negocio: cleanName,
    subcategoria: `${CATEGORY_META[input.category].shortBadge} · Comercio de Virú`,
    zona: "Virú Centro",
    categoria: input.category,
    titulo: cleanTitle,
    descripcion: cleanDesc,
    porcentajeDescuento: discountPercent,
    imagenUrl: cleanImage,
    whatsapp: cleanWhatsapp,
    direccion: cleanAddress,
    lat: safeLat,
    lng: safeLng,
    latitud: safeLat,
    longitud: safeLng,
    distanciaMetros: 0,
    vigenciaHoras: validHours,
    vistas: 0,
    clicsWhatsapp: 0,
    clicsComoLlegar: 0,
    cuponesReclamados: 0,
    cuponesCanjeados: 0,
    activo: true,
    destacado: false,
    abiertoAhora: schedule.isOpen,
    horaApertura: safeOpen,
    horaCierre: safeClose,
    es24Horas: input.is24Hours,
    estadoManual: manualStatus,
    fechaCreacion: serverTimestamp(),
  };

  await setDoc(docRef, payload);

  const now = Date.now();
  return {
    id: docRef.id,
    ownerId: uid,
    userId: uid,
    ownerEmail: normEmail,
    businessName: cleanName,
    subcategory: payload.subcategoria,
    neighborhood: payload.zona,
    category: input.category,
    offerTitle: cleanTitle,
    description: cleanDesc,
    discountPercent,
    validHours,
    createdAtMillis: now,
    expiresAtMillis: now + validHours * 3_600_000,
    isOpenNow: schedule.isOpen,
    openTime: safeOpen,
    closeTime: safeClose,
    is24Hours: input.is24Hours,
    manualStatus,
    address: cleanAddress,
    latitude: safeLat,
    longitude: safeLng,
    whatsappPhone: cleanWhatsapp,
    imageKey: cleanImage,
    viewsCount: 0,
    whatsappClicks: 0,
    directionsClicks: 0,
    couponsClaimed: 0,
    couponsRedeemed: 0,
    isActive: true,
    isMerchantCreated: true,
    isFeatured: false,
  };
}

export async function updatePromo(
  promoId: string,
  input: PublishPromoInput
): Promise<void> {
  const cleanName = input.businessName.trim().slice(0, 100);
  const cleanTitle = input.offerTitle.trim().slice(0, 140);
  const cleanDesc = (
    input.description.trim() ||
    "Promoción exclusiva publicada para clientes en Virú."
  ).slice(0, 500);
  const cleanImage = (
    input.imageUrl.trim() || CATEGORY_META[input.category].defaultImageKey
  ).slice(0, 740_000);
  const cleanWhatsapp = (input.whatsappPhone.trim() || "+51949101999").slice(0, 30);
  const cleanAddress = (input.address.trim() || "Av. Virú, 320").slice(0, 160);

  if (!cleanName) throw new Error("Ingresa el nombre de tu negocio.");
  if (!cleanTitle) throw new Error("Ingresa el título de la oferta.");
  if (cleanWhatsapp.length < 6) {
    throw new Error("Ingresa un WhatsApp válido (mín. 6 caracteres).");
  }

  const discountPercent = clampInt(input.discountPercent, 0, 90, 0);
  const validHours = clampInt(input.validHours, 1, 168, 12);
  const safeOpen = input.is24Hours
    ? "00:00"
    : sanitizeTimeHHmm(input.openTime, "08:00");
  const safeClose = input.is24Hours
    ? "23:59"
    : sanitizeTimeHHmm(input.closeTime, "18:00");
  const manualStatus = parseManualOpenStatus(input.manualStatus);
  const schedule = evaluateBusinessSchedule(
    safeOpen,
    safeClose,
    input.is24Hours,
    manualStatus
  );

  const updatePayload: Record<string, unknown> = {
    negocio: cleanName,
    subcategoria: `${CATEGORY_META[input.category].shortBadge} · Comercio de Virú`,
    categoria: input.category,
    titulo: cleanTitle,
    descripcion: cleanDesc,
    porcentajeDescuento: discountPercent,
    imagenUrl: cleanImage,
    whatsapp: cleanWhatsapp,
    direccion: cleanAddress,
    vigenciaHoras: validHours,
    abiertoAhora: schedule.isOpen,
    horaApertura: safeOpen,
    horaCierre: safeClose,
    es24Horas: input.is24Hours,
    estadoManual: manualStatus,
  };

  if (
    typeof input.latitude === "number" &&
    typeof input.longitude === "number" &&
    isValidCoordinatePair(input.latitude, input.longitude)
  ) {
    updatePayload.lat = input.latitude;
    updatePayload.lng = input.longitude;
    updatePayload.latitud = input.latitude;
    updatePayload.longitud = input.longitude;
  }

  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), updatePayload);
}

export async function updatePromoManualStatus(
  promoId: string,
  manualStatus: ManualOpenStatus,
  isOpenNowMirror: boolean
): Promise<void> {
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    estadoManual: manualStatus,
    abiertoAhora: isOpenNowMirror,
  });
}

export async function setPromoActiveState(
  promoId: string,
  active: boolean,
  uid = "",
  userEmail = ""
): Promise<void> {
  if (active && (uid || userEmail)) {
    await ensureCanActivateAnotherPromo(uid, userEmail);
  }
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    activo: active,
  });
}

export async function setPromoFeaturedState(
  adminEmail: string,
  promoId: string,
  featured: boolean
): Promise<void> {
  if (!isSuperAdminEmail(adminEmail)) {
    throw new Error("Solo el Súper Administrador puede destacar anuncios.");
  }
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    destacado: featured,
  });
}

export async function deletePromo(promoId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION_PROMOCIONES, promoId));
}

export async function authorizeMerchantEmail(
  adminEmail: string,
  email: string,
  businessName: string,
  expiresAtMillis: number | null = null
): Promise<void> {
  if (!isSuperAdminEmail(adminEmail)) {
    throw new Error("Solo el Súper Administrador puede autorizar comercios.");
  }
  const normalized = normalizeEmail(email);
  if (!isValidEmailFormat(normalized)) {
    throw new Error("Ingresa un correo electrónico válido.");
  }
  const normAdmin = normalizeEmail(adminEmail);
  const cleanBusiness = businessName.trim().slice(0, 100);
  const expiryValue =
    expiresAtMillis !== null ? Timestamp.fromMillis(expiresAtMillis) : null;
  const docRef = doc(db, COLLECTION_AUTHORIZED_MERCHANTS, normalized);
  const existing = await getDoc(docRef);
  if (existing.exists()) {
    await updateDoc(docRef, {
      negocioNombre: cleanBusiness,
      activo: true,
      autorizadoPor: normAdmin,
      fechaVencimiento: expiryValue,
    });
  } else {
    await setDoc(docRef, {
      email: normalized,
      negocioNombre: cleanBusiness,
      activo: true,
      autorizadoPor: normAdmin,
      fechaAutorizacion: serverTimestamp(),
      fechaVencimiento: expiryValue,
    });
  }
}

export async function setAuthorizedMerchantActive(
  adminEmail: string,
  email: string,
  active: boolean
): Promise<void> {
  if (!isSuperAdminEmail(adminEmail)) {
    throw new Error("Solo el Súper Administrador puede modificar comercios.");
  }
  const normalized = normalizeEmail(email);
  await updateDoc(doc(db, COLLECTION_AUTHORIZED_MERCHANTS, normalized), {
    activo: active,
    autorizadoPor: normalizeEmail(adminEmail),
  });
}

export async function removeAuthorizedMerchant(
  adminEmail: string,
  email: string
): Promise<void> {
  if (!isSuperAdminEmail(adminEmail)) {
    throw new Error("Solo el Súper Administrador puede eliminar comercios.");
  }
  const normalized = normalizeEmail(email);
  await deleteDoc(doc(db, COLLECTION_AUTHORIZED_MERCHANTS, normalized));
}

export async function updateAdminContactWhatsapp(
  adminEmail: string,
  phone: string
): Promise<void> {
  if (!isSuperAdminEmail(adminEmail)) {
    throw new Error("Solo el Súper Administrador puede cambiar el WhatsApp de contacto.");
  }
  const cleanPhone = phone.trim().slice(0, 30);
  if (cleanPhone.length < 6) {
    throw new Error("Ingresa un número de WhatsApp válido (mín. 6 caracteres).");
  }
  await setDoc(doc(db, COLLECTION_CONFIG, DOC_PLATFORM_CONFIG), {
    whatsappContacto: cleanPhone,
    actualizadoPor: normalizeEmail(adminEmail),
  });
}

export async function loadSampleViruPromos(
  uid: string,
  userEmail: string
): Promise<number> {
  const normEmail = normalizeEmail(userEmail);
  const batch = writeBatch(db);
  for (const sample of VIRU_SAMPLE_PROMOS) {
    const docRef = doc(collection(db, COLLECTION_PROMOCIONES));
    const schedule = evaluateBusinessSchedule(
      sample.openTime,
      sample.closeTime,
      sample.is24Hours,
      "auto"
    );
    batch.set(docRef, {
      ownerId: uid,
      userId: uid,
      ownerEmail: normEmail,
      negocio: sample.businessName,
      subcategoria: sample.subcategory,
      zona: sample.neighborhood,
      categoria: sample.category,
      titulo: sample.offerTitle,
      descripcion: sample.description,
      porcentajeDescuento: sample.discountPercent,
      imagenUrl: sample.imageKey,
      whatsapp: sample.whatsappPhone,
      direccion: sample.address,
      lat: sample.latitude,
      lng: sample.longitude,
      latitud: sample.latitude,
      longitud: sample.longitude,
      distanciaMetros: 0,
      vigenciaHoras: sample.validHours,
      vistas: sample.viewsCount,
      clicsWhatsapp: sample.whatsappClicks,
      clicsComoLlegar: sample.directionsClicks,
      cuponesReclamados: sample.couponsClaimed,
      cuponesCanjeados: sample.couponsRedeemed,
      activo: true,
      destacado: false,
      abiertoAhora: schedule.isOpen,
      horaApertura: sample.openTime,
      horaCierre: sample.closeTime,
      es24Horas: sample.is24Hours,
      estadoManual: "auto",
      fechaCreacion: serverTimestamp(),
    });
  }
  await batch.commit();
  return VIRU_SAMPLE_PROMOS.length;
}

export async function claimCoupon(uid: string, promoId: string): Promise<Coupon> {
  const existingQuery = query(
    collection(db, COLLECTION_CUPONES),
    where("userId", "==", uid),
    where("promocionId", "==", promoId),
    where("estado", "==", "activo"),
    limit(1)
  );
  const existingSnap = await getDocs(existingQuery);
  if (!existingSnap.empty) {
    const firstDoc = existingSnap.docs[0];
    return mapDocToCoupon(firstDoc.id, firstDoc.data({ serverTimestamps: "estimate" }));
  }

  const promoRef = doc(db, COLLECTION_PROMOCIONES, promoId);
  const promoSnap = await getDoc(promoRef);
  if (!promoSnap.exists()) {
    throw new Error("La promoción ya no está disponible.");
  }
  const promoData = promoSnap.data({ serverTimestamps: "estimate" });
  const category = parsePromoCategory(promoData.categoria);
  const discountPercent = clampInt(promoData.porcentajeDescuento, 0, 90, 0);
  const validHours = clampInt(promoData.vigenciaHoras, 1, 168, 12);
  const code = generateUniqueCode();
  const qrPayload = `VIRUBUSINESS|${code}|${promoSnap.id}|${
    discountPercent > 0 ? `${discountPercent}OFF` : "EVENTO"
  }`;
  const promoOwnerId =
    typeof promoData.ownerId === "string" ? promoData.ownerId : uid;
  const businessName =
    typeof promoData.negocio === "string" ? promoData.negocio : "Comercio Virú";
  const offerTitle =
    typeof promoData.titulo === "string" ? promoData.titulo : "";

  const couponRef = doc(collection(db, COLLECTION_CUPONES));
  await setDoc(couponRef, {
    userId: uid,
    promoOwnerId,
    codigoUnico: code,
    promocionId: promoSnap.id,
    negocioNombre: businessName,
    tituloOferta: offerTitle,
    porcentajeDescuento: discountPercent,
    categoria: category,
    vigenciaHoras: validHours,
    qrPayload,
    estado: "activo",
    fechaReclamo: serverTimestamp(),
  });

  await updateDoc(promoRef, {
    cuponesReclamados: increment(1),
  });

  const now = Date.now();
  return {
    id: couponRef.id,
    promoId: promoSnap.id,
    promoOwnerId,
    businessName,
    offerTitle,
    discountPercent,
    category,
    code,
    qrPayload,
    claimedAtMillis: now,
    expiresAtMillis: now + validHours * 3_600_000,
    isRedeemed: false,
    redeemedAtMillis: null,
  };
}

export async function redeemCouponByCode(
  uid: string,
  rawCode: string,
  isAdmin = false
): Promise<CouponRedeemResult> {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) return { status: "not_found", code: "" };

  const extractedCode =
    normalized.startsWith("VIRUBUSINESS|") || normalized.startsWith("BARRIOPROMO|")
      ? normalized.split("|")[1] || normalized
      : normalized;

  let matchSnap = isAdmin
    ? await getDocs(
        query(
          collection(db, COLLECTION_CUPONES),
          where("codigoUnico", "==", extractedCode),
          limit(1)
        )
      )
    : await getDocs(
        query(
          collection(db, COLLECTION_CUPONES),
          where("promoOwnerId", "==", uid),
          where("codigoUnico", "==", extractedCode),
          limit(1)
        )
      );

  if (matchSnap.empty && !isAdmin) {
    const userQuery = query(
      collection(db, COLLECTION_CUPONES),
      where("userId", "==", uid),
      where("codigoUnico", "==", extractedCode),
      limit(1)
    );
    matchSnap = await getDocs(userQuery);
  }

  if (matchSnap.empty) {
    return { status: "not_found", code: extractedCode };
  }

  const couponDoc = matchSnap.docs[0];
  const coupon = mapDocToCoupon(
    couponDoc.id,
    couponDoc.data({ serverTimestamps: "estimate" })
  );

  if (coupon.isRedeemed) {
    return { status: "already_redeemed", coupon };
  }

  await updateDoc(doc(db, COLLECTION_CUPONES, couponDoc.id), {
    estado: "canjeado",
    fechaCanje: serverTimestamp(),
  });

  if (coupon.promoId) {
    await updateDoc(doc(db, COLLECTION_PROMOCIONES, coupon.promoId), {
      cuponesCanjeados: increment(1),
    }).catch(() => undefined);
  }

  return {
    status: "success",
    coupon: {
      ...coupon,
      isRedeemed: true,
      redeemedAtMillis: Date.now(),
    },
  };
}

export async function trackPromoView(
  uid: string | undefined,
  promoId: string
): Promise<void> {
  if (!uid || !promoId) return;
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    vistas: increment(1),
  }).catch(() => undefined);
}

export async function trackWhatsappClick(
  uid: string | undefined,
  promoId: string
): Promise<void> {
  if (!uid || !promoId) return;
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    clicsWhatsapp: increment(1),
  }).catch(() => undefined);
}

export async function trackDirectionsClick(
  uid: string | undefined,
  promoId: string
): Promise<void> {
  if (!uid || !promoId) return;
  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
    clicsComoLlegar: increment(1),
  }).catch(() => undefined);
}
