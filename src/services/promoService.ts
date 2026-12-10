import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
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
  evaluateBusinessSchedule,
  parseManualOpenStatus,
  parsePromoCategory,
  sanitizeTimeHHmm,
  type BusinessPromo,
  type Coupon,
  type CouponRedeemResult,
  type ManualOpenStatus,
  type PublishPromoInput,
} from "../types/promo";

const COLLECTION_PROMOCIONES = "promociones";
const COLLECTION_CUPONES = "cupones";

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
  currentUid: string
): BusinessPromo {
  const category = parsePromoCategory(data.categoria);
  const validHours = clampInt(data.vigenciaHoras, 1, 168, 12);
  const createdAtMillis = toMillis(data.fechaCreacion, Date.now());
  const ownerId = typeof data.ownerId === "string" ? data.ownerId : "";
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

  return {
    id,
    ownerId,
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
    distanceMeters:
      typeof data.distanciaMetros === "number"
        ? Math.max(50, Math.round(data.distanciaMetros))
        : 250,
    isOpenNow: schedule.isOpen,
    openTime,
    closeTime,
    is24Hours,
    manualStatus,
    address: typeof data.direccion === "string" ? data.direccion : "Av. Virú, 320",
    latitude:
      typeof data.latitud === "number" ? data.latitud : VIRU_CENTER_COORDS.lat,
    longitude:
      typeof data.longitud === "number" ? data.longitud : VIRU_CENTER_COORDS.lng,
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
    couponsClaimed:
      typeof data.cuponesReclamados === "number"
        ? Math.max(0, Math.round(data.cuponesReclamados))
        : 0,
    couponsRedeemed:
      typeof data.cuponesCanjeados === "number"
        ? Math.max(0, Math.round(data.cuponesCanjeados))
        : 0,
    isMerchantCreated: Boolean(currentUid) && ownerId === currentUid,
  };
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

function estimateDistanceMeters(lat: number, lng: number): number {
  const dLat = (lat - VIRU_CENTER_COORDS.lat) * 111_000;
  const dLng = (lng - VIRU_CENTER_COORDS.lng) * 109_500;
  const meters = Math.round(Math.hypot(dLat, dLng));
  return Math.min(50_000, Math.max(85, meters));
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
        .map((d) => mapDocToPromo(d.id, d.data({ serverTimestamps: "estimate" }), currentUid))
        .sort((a, b) => b.createdAtMillis - a.createdAtMillis);
      onData(items);
    },
    (error) => {
      onError(error.message || "No se pudieron sincronizar las promociones.");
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
      onError(error.message || "No se pudieron sincronizar tus cupones.");
    }
  );
}

export async function publishPromo(
  uid: string,
  input: PublishPromoInput
): Promise<BusinessPromo> {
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

  const jitterLat = VIRU_CENTER_COORDS.lat + (Math.random() * 0.006 - 0.003);
  const jitterLng = VIRU_CENTER_COORDS.lng + (Math.random() * 0.006 - 0.003);
  const distanceMeters = estimateDistanceMeters(jitterLat, jitterLng);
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
    latitud: jitterLat,
    longitud: jitterLng,
    distanciaMetros: distanceMeters,
    vigenciaHoras: validHours,
    vistas: 0,
    clicsWhatsapp: 0,
    cuponesReclamados: 0,
    cuponesCanjeados: 0,
    activo: true,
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
    distanceMeters,
    isOpenNow: schedule.isOpen,
    openTime: safeOpen,
    closeTime: safeClose,
    is24Hours: input.is24Hours,
    manualStatus,
    address: cleanAddress,
    latitude: jitterLat,
    longitude: jitterLng,
    whatsappPhone: cleanWhatsapp,
    imageKey: cleanImage,
    viewsCount: 0,
    whatsappClicks: 0,
    couponsClaimed: 0,
    couponsRedeemed: 0,
    isMerchantCreated: true,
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

  await updateDoc(doc(db, COLLECTION_PROMOCIONES, promoId), {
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
  });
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

export async function loadSampleViruPromos(uid: string): Promise<number> {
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
      latitud: sample.latitude,
      longitud: sample.longitude,
      distanciaMetros: sample.distanceMeters,
      vigenciaHoras: sample.validHours,
      vistas: sample.viewsCount,
      clicsWhatsapp: sample.whatsappClicks,
      cuponesReclamados: sample.couponsClaimed,
      cuponesCanjeados: sample.couponsRedeemed,
      activo: true,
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
  rawCode: string
): Promise<CouponRedeemResult> {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) return { status: "not_found", code: "" };

  const extractedCode =
    normalized.startsWith("VIRUBUSINESS|") || normalized.startsWith("BARRIOPROMO|")
      ? normalized.split("|")[1] || normalized
      : normalized;

  const ownerQuery = query(
    collection(db, COLLECTION_CUPONES),
    where("promoOwnerId", "==", uid),
    where("codigoUnico", "==", extractedCode),
    limit(1)
  );
  let matchSnap = await getDocs(ownerQuery);

  if (matchSnap.empty) {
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
