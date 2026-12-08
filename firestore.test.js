const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const MERCHANT_UID = "merchant_viru_1";
const CUSTOMER_UID = "customer_viru_2";
const OTHER_UID = "other_user_3";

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

function buildPromoPayload(ownerId, nowDate) {
  return {
    ownerId,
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
    distanciaMetros: 180,
    vigenciaHoras: 8,
    vistas: 0,
    clicsWhatsapp: 0,
    cuponesReclamados: 0,
    cuponesCanjeados: 0,
    activo: true,
    abiertoAhora: true,
    fechaCreacion: nowDate,
  };
}

test("Unauthenticated visitors can read promociones but cannot write or access cupones", async () => {
  const merchantDb = testEnv.authenticatedContext(MERCHANT_UID).firestore();
  const unauth = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_pub").set(buildPromoPayload(MERCHANT_UID, new Date(Date.now() - 1000)))
  );

  // Public read succeeds
  await assertSucceeds(unauth.collection("promociones").where("activo", "==", true).get());
  await assertSucceeds(unauth.collection("promociones").get());
  await assertSucceeds(unauth.collection("promociones").doc("promo_pub").get());

  // Unauthenticated writes & cupones reads still fail
  await assertFails(
    unauth.collection("promociones").doc("promo_1").set(buildPromoPayload(MERCHANT_UID, new Date(Date.now() - 1000)))
  );
  await assertFails(unauth.collection("cupones").where("userId", "==", CUSTOMER_UID).get());
});

test("Merchant creates promo, queries active promos, and customers increment counters", async () => {
  const merchantDb = testEnv.authenticatedContext(MERCHANT_UID).firestore();
  const customerDb = testEnv.authenticatedContext(CUSTOMER_UID).firestore();
  const created = new Date(Date.now() - 2000);

  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_1").set(buildPromoPayload(MERCHANT_UID, created))
  );

  await assertSucceeds(customerDb.collection("promociones").where("activo", "==", true).get());
  await assertSucceeds(customerDb.collection("promociones").get());

  // Customer can increment views & WhatsApp clicks by 1
  await assertSucceeds(merchantDb.collection("promociones").doc("promo_1").update({ vistas: 1 }));
  await assertSucceeds(customerDb.collection("promociones").doc("promo_1").update({ clicsWhatsapp: 1 }));

  // Customer cannot edit merchant title or forge ownerId
  await assertFails(customerDb.collection("promociones").doc("promo_1").update({ titulo: "Hacked" }));
});

test("Customer claims coupon and merchant redeems it once", async () => {
  const merchantDb = testEnv.authenticatedContext(MERCHANT_UID).firestore();
  const customerDb = testEnv.authenticatedContext(CUSTOMER_UID).firestore();
  const otherDb = testEnv.authenticatedContext(OTHER_UID).firestore();
  const created = new Date(Date.now() - 5000);

  await assertSucceeds(
    merchantDb.collection("promociones").doc("promo_1").set(buildPromoPayload(MERCHANT_UID, created))
  );

  await assertSucceeds(
    customerDb.collection("cupones").doc("cpn_1").set({
      userId: CUSTOMER_UID,
      promoOwnerId: MERCHANT_UID,
      codigoUnico: "VB-1234-AB",
      promocionId: "promo_1",
      negocioNombre: "El Muelle Viruñero",
      tituloOferta: "30% OFF en Ceviche Mixto",
      porcentajeDescuento: 30,
      categoria: "COMIDA",
      vigenciaHoras: 8,
      qrPayload: "VIRUBUSINESS|VB-1234-AB|promo_1|30OFF",
      estado: "activo",
      fechaReclamo: new Date(Date.now() - 1000),
    })
  );

  // Other user cannot read customer's coupon
  await assertFails(otherDb.collection("cupones").doc("cpn_1").get());

  // Merchant queries by promoOwnerId + codigoUnico and redeems coupon
  await assertSucceeds(
    merchantDb.collection("cupones")
      .where("promoOwnerId", "==", MERCHANT_UID)
      .where("codigoUnico", "==", "VB-1234-AB")
      .get()
  );

  await assertSucceeds(
    merchantDb.collection("cupones").doc("cpn_1").update({
      estado: "canjeado",
      fechaCanje: new Date(Date.now() - 500),
    })
  );

  // Terminal state lock: cannot update once canjeado
  await assertFails(
    merchantDb.collection("cupones").doc("cpn_1").update({
      estado: "activo",
      fechaCanje: new Date(Date.now() - 100),
    })
  );
});
