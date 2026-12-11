import { createRequire } from "node:module";
import { test, before, after, beforeEach } from "node:test";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ADMIN_UID = "admin_viru_uid";
const ADMIN_EMAIL = "tvacila@gmail.com";
const MERCHANT_UID = "merchant_viru_1";
const MERCHANT_EMAIL = "tienda@viru.pe";
const CUSTOMER_UID = "customer_viru_2";
const CUSTOMER_EMAIL = "cliente@viru.pe";
const OTHER_UID = "other_user_3";
const OTHER_EMAIL = "otro@viru.pe";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

function buildPromoPayload(ownerId, ownerEmail, nowDate, destacado = false) {
  return {
    ownerId,
    userId: ownerId,
    ownerEmail,
    negocio: "El Muelle Viruñero",
    subcategoria: "Restaurante · Cevichería",
    zona: "Centro de Virú",
    categoria: "COMIDA",
    titulo: "30% OFF en Ceviche Mixto",
    descripcion: "Pesca fresca del día",
    porcentajeDescuento: 30,
    imagenUrl: "ceviche",
    whatsapp: "+51949101001",
    direccion: "Av. Virú, 452",
    latitud: -8.4169,
    longitud: -78.7495,
    lat: -8.4169,
    lng: -78.7495,
    distanciaMetros: 180,
    vigenciaHoras: 8,
    vistas: 0,
    clicsWhatsapp: 0,
    clicsComoLlegar: 0,
    cuponesReclamados: 0,
    cuponesCanjeados: 0,
    activo: true,
    abiertoAhora: true,
    destacado,
    horaApertura: "08:00",
    horaCierre: "18:00",
    es24Horas: false,
    estadoManual: "auto",
    fechaCreacion: nowDate,
  };
}

function adminContext() {
  return testEnv.authenticatedContext(ADMIN_UID, {
    email: ADMIN_EMAIL,
    email_verified: true,
  });
}

function merchantContext() {
  return testEnv.authenticatedContext(MERCHANT_UID, {
    email: MERCHANT_EMAIL,
    email_verified: true,
  });
}

function customerContext() {
  return testEnv.authenticatedContext(CUSTOMER_UID, {
    email: CUSTOMER_EMAIL,
    email_verified: true,
  });
}

function otherContext() {
  return testEnv.authenticatedContext(OTHER_UID, {
    email: OTHER_EMAIL,
    email_verified: true,
  });
}

test("Only super admin tvacila@gmail.com can manage comercios_autorizados (with fechaVencimiento) and Freemium merchants can publish non-featured promos", async () => {
  const adminDb = adminContext().firestore();
  const merchantDb = merchantContext().firestore();
  const unverifiedSpoofDb = testEnv.authenticatedContext("spoof_uid", {
    email: ADMIN_EMAIL,
    email_verified: false,
  }).firestore();
  const now = new Date(Date.now() - 1000);
  const expiry = new Date(Date.now() + 30 * 86_400_000);

  // Unverified spoof of admin email is blocked
  await assertFails(
    unverifiedSpoofDb.collection("comercios_autorizados").doc(MERCHANT_EMAIL).set({
      email: MERCHANT_EMAIL,
      negocioNombre: "Spoof",
      activo: true,
      autorizadoPor: ADMIN_EMAIL,
      fechaAutorizacion: now,
    })
  );

  // Non-admin merchant cannot self-authorize
  await assertFails(
    merchantDb.collection("comercios_autorizados").doc(MERCHANT_EMAIL).set({
      email: MERCHANT_EMAIL,
      negocioNombre: "Mi Tienda",
      activo: true,
      autorizadoPor: MERCHANT_EMAIL,
      fechaAutorizacion: now,
    })
  );

  // Freemium merchant CAN create non-featured promo with own userId + ownerEmail, but CANNOT spoof userId or destacado=true
  await assertFails(
    merchantDb.collection("promociones").doc("promo_uid_spoof").set({
      ...buildPromoPayload(MERCHANT_UID, MERCHANT_EMAIL, now, false),
      userId: OTHER_UID,
    })
  );
  await assertFails(
    merchantDb.collection("promociones").doc("promo_destacado_spoof").set(buildPromoPayload(MERCHANT_UID, MERCHANT_EMAIL, now, true))
  );
  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_freemium").set(buildPromoPayload(MERCHANT_UID, MERCHANT_EMAIL, now, false))
  );

  // Super admin authorizes VIP merchant with expiration date
  await assertSucceeds(
    adminDb.collection("comercios_autorizados").doc(MERCHANT_EMAIL).set({
      email: MERCHANT_EMAIL,
      negocioNombre: "El Muelle Viruñero",
      activo: true,
      autorizadoPor: ADMIN_EMAIL,
      fechaAutorizacion: now,
      fechaVencimiento: expiry,
    })
  );

  // Merchant can read own authorization doc, but cannot list all or read another's
  await assertSucceeds(merchantDb.collection("comercios_autorizados").doc(MERCHANT_EMAIL).get());
  await assertFails(merchantDb.collection("comercios_autorizados").doc(OTHER_EMAIL).get());
  await assertFails(merchantDb.collection("comercios_autorizados").get());
});

test("Super admin can edit, pause, feature (destacado), and delete any business promo while non-owners/non-admins cannot", async () => {
  const adminDb = adminContext().firestore();
  const merchantDb = merchantContext().firestore();
  const otherDb = otherContext().firestore();
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const now = new Date(Date.now() - 1000);

  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_pub").set(buildPromoPayload(MERCHANT_UID, MERCHANT_EMAIL, now, false))
  );

  // Public read succeeds
  await assertSucceeds(unauthDb.collection("promociones").where("activo", "==", true).get());
  await assertSucceeds(unauthDb.collection("promociones").doc("promo_pub").get());

  // Other user cannot edit or delete merchant's promo
  await assertFails(otherDb.collection("promociones").doc("promo_pub").update({ titulo: "Hack" }));
  await assertFails(otherDb.collection("promociones").doc("promo_pub").delete());

  // Owner cannot self-promote to destacado=true
  await assertFails(merchantDb.collection("promociones").doc("promo_pub").update({ destacado: true }));

  // Super admin can feature (destacado), edit, pause (activo: false), and delete any promo
  await assertSucceeds(
    adminDb.collection("promociones").doc("promo_pub").update({
      destacado: true,
      titulo: "Editado por Admin",
      activo: false,
      porcentajeDescuento: 45,
    })
  );
  await assertSucceeds(adminDb.collection("promociones").doc("promo_pub").delete());
});

test("Merchant edits own promo schedule & discount and customers increment counters & claim coupons", async () => {
  const adminDb = adminContext().firestore();
  const merchantDb = merchantContext().firestore();
  const customerDb = customerContext().firestore();
  const otherDb = otherContext().firestore();
  const created = new Date(Date.now() - 5000);

  await assertSucceeds(
    adminDb.collection("comercios_autorizados").doc(MERCHANT_EMAIL).set({
      email: MERCHANT_EMAIL,
      negocioNombre: "El Muelle Viruñero",
      activo: true,
      autorizadoPor: ADMIN_EMAIL,
      fechaAutorizacion: created,
    })
  );
  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_1").set(buildPromoPayload(MERCHANT_UID, MERCHANT_EMAIL, created))
  );

  // Customer increments views, WhatsApp clicks & directions clicks (+1 only)
  await assertSucceeds(customerDb.collection("promociones").doc("promo_1").update({ vistas: 1 }));
  await assertSucceeds(customerDb.collection("promociones").doc("promo_1").update({ clicsWhatsapp: 1 }));
  await assertSucceeds(customerDb.collection("promociones").doc("promo_1").update({ clicsComoLlegar: 1 }));
  await assertFails(customerDb.collection("promociones").doc("promo_1").update({ clicsComoLlegar: 5 }));

  // Owner updates own promo schedule, discount & GPS coordinates
  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_1").update({
      titulo: "Evento cultural sin costo",
      porcentajeDescuento: 0,
      direccion: "Av. Virú 450, Virú",
      latitud: -8.4152,
      longitud: -78.7481,
      lat: -8.4152,
      lng: -78.7481,
      horaApertura: "21:00",
      horaCierre: "03:00",
      es24Horas: false,
      estadoManual: "cerrado",
      abiertoAhora: false,
    })
  );
  await assertFails(
    merchantDb.collection("promociones").doc("promo_1").update({
      lat: 120.0,
    })
  );

  // Customer claims coupon and merchant redeems it once
  await assertSucceeds(
    customerDb.collection("cupones").doc("cpn_1").set({
      userId: CUSTOMER_UID,
      promoOwnerId: MERCHANT_UID,
      codigoUnico: "VB-1234-AB",
      promocionId: "promo_1",
      negocioNombre: "El Muelle Viruñero",
      tituloOferta: "Evento cultural sin costo",
      porcentajeDescuento: 0,
      categoria: "COMIDA",
      vigenciaHoras: 8,
      qrPayload: "VIRUBUSINESS|VB-1234-AB|promo_1|EVENTO",
      estado: "activo",
      fechaReclamo: new Date(Date.now() - 1000),
    })
  );

  await assertFails(otherDb.collection("cupones").doc("cpn_1").get());
  await assertSucceeds(
    merchantDb.collection("cupones").doc("cpn_1").update({
      estado: "canjeado",
      fechaCanje: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    merchantDb.collection("cupones").doc("cpn_1").update({
      estado: "activo",
      fechaCanje: new Date(Date.now() - 100),
    })
  );
});
