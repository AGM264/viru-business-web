import type { PromoCategory } from "../types/promo";

export interface ViruSamplePromo {
  businessName: string;
  subcategory: string;
  neighborhood: string;
  category: PromoCategory;
  offerTitle: string;
  description: string;
  discountPercent: number;
  validHours: number;
  distanceMeters: number;
  isOpenNow: boolean;
  openTime: string;
  closeTime: string;
  is24Hours: boolean;
  address: string;
  latitude: number;
  longitude: number;
  whatsappPhone: string;
  imageKey: string;
  viewsCount: number;
  whatsappClicks: number;
  directionsClicks: number;
  couponsClaimed: number;
  couponsRedeemed: number;
}

export const VIRU_NEIGHBORHOOD_LABEL = "Virú · Comercios y ofertas locales";
export const VIRU_CENTER_COORDS = { lat: -8.4167, lng: -78.75 };

export const VIRU_SAMPLE_PROMOS: ViruSamplePromo[] = [
  {
    businessName: "El Muelle Viruñero",
    subcategory: "Restaurante · Cevichería & Criollo",
    neighborhood: "Centro de Virú",
    category: "COMIDA",
    offerTitle: "30% OFF en Ceviche Mixto + Chicharrón",
    description:
      "Pesca fresca del día, camote glaseado y cancha crocante. Válido para consumo en salón o para llevar.",
    discountPercent: 30,
    validHours: 8,
    distanceMeters: 180,
    isOpenNow: true,
    openTime: "09:00",
    closeTime: "17:00",
    is24Hours: false,
    address: "Av. Virú, 452",
    latitude: -8.4169,
    longitude: -78.7495,
    whatsappPhone: "+51949101001",
    imageKey: "ceviche",
    viewsCount: 412,
    whatsappClicks: 49,
    directionsClicks: 34,
    couponsClaimed: 64,
    couponsRedeemed: 28,
  },
  {
    businessName: "Botica Salud Virú 24h",
    subcategory: "Farmacia · Cuidado y Vitaminas",
    neighborhood: "Plaza de Armas",
    category: "FARMACIA",
    offerTitle: "20% DTO en Bloqueadores y Vitaminas",
    description:
      "Atención farmacéutica todo el día y descuento directo en dermocosmética, suplementos y cuidado familiar.",
    discountPercent: 20,
    validHours: 12,
    distanceMeters: 230,
    isOpenNow: true,
    openTime: "00:00",
    closeTime: "23:59",
    is24Hours: true,
    address: "Jr. Libertad, 128",
    latitude: -8.4161,
    longitude: -78.7506,
    whatsappPhone: "+51949101002",
    imageKey: "farmacia",
    viewsCount: 295,
    whatsappClicks: 37,
    directionsClicks: 28,
    couponsClaimed: 41,
    couponsRedeemed: 19,
  },
  {
    businessName: "La Casona Restobar Virú",
    subcategory: "Bar & Música en Vivo",
    neighborhood: "Puente Virú",
    category: "BAR_DISCOTECA",
    offerTitle: "2x1 en Chilcanos y Cócteles de Maracuyá",
    description:
      "Disfruta de nuestra barra norteña con música en vivo y piqueos calientes. Presenta tu QR antes de la medianoche.",
    discountPercent: 50,
    validHours: 6,
    distanceMeters: 350,
    isOpenNow: true,
    openTime: "18:00",
    closeTime: "02:00",
    is24Hours: false,
    address: "Av. Panamericana Norte Km 512",
    latitude: -8.4184,
    longitude: -78.7521,
    whatsappPhone: "+51949101003",
    imageKey: "bar",
    viewsCount: 528,
    whatsappClicks: 73,
    directionsClicks: 51,
    couponsClaimed: 92,
    couponsRedeemed: 44,
  },
  {
    businessName: "Boutique Estilo Norte",
    subcategory: "Tienda de Ropa & Calzado",
    neighborhood: "Centro de Virú",
    category: "TIENDA",
    offerTitle: "25% OFF en Moda Urbana y Zapatillas",
    description:
      "Nueva colección de temporada en camisas de lino, polos oversize y calzado casual. Aplica en tienda física.",
    discountPercent: 25,
    validHours: 24,
    distanceMeters: 410,
    isOpenNow: true,
    openTime: "09:30",
    closeTime: "20:30",
    is24Hours: false,
    address: "Calle Independencia, 214",
    latitude: -8.4152,
    longitude: -78.7488,
    whatsappPhone: "+51949101004",
    imageKey: "tienda",
    viewsCount: 240,
    whatsappClicks: 22,
    directionsClicks: 19,
    couponsClaimed: 33,
    couponsRedeemed: 14,
  },
  {
    businessName: "Ferretería & Servicios San Pedro",
    subcategory: "Ferretería · Hogar y Agro",
    neighborhood: "Víctor Raúl",
    category: "TIENDA",
    offerTitle: "15% OFF en Herramientas y Pinturas",
    description:
      "Todo en herramientas eléctricas, grifería, pinturas y servicio técnico garantizado para el hogar y el agro.",
    discountPercent: 15,
    validHours: 48,
    distanceMeters: 520,
    isOpenNow: false,
    openTime: "07:30",
    closeTime: "18:00",
    is24Hours: false,
    address: "Av. Víctor Raúl Haya de la Torre, 89",
    latitude: -8.4201,
    longitude: -78.7475,
    whatsappPhone: "+51949101005",
    imageKey: "tienda",
    viewsCount: 164,
    whatsappClicks: 18,
    directionsClicks: 12,
    couponsClaimed: 19,
    couponsRedeemed: 8,
  },
  {
    businessName: "Eclipse Club Virú",
    subcategory: "Discoteca & Lounge",
    neighborhood: "El Carmelo",
    category: "BAR_DISCOTECA",
    offerTitle: "40% OFF en Zona VIP + Bebida Bienvenida",
    description:
      "La mejor noche de Virú con DJ invitado, luces neon y ambiente seguro. Cupos limitados por noche.",
    discountPercent: 40,
    validHours: 10,
    distanceMeters: 670,
    isOpenNow: false,
    openTime: "21:00",
    closeTime: "04:00",
    is24Hours: false,
    address: "Av. Virú, 790",
    latitude: -8.4215,
    longitude: -78.7532,
    whatsappPhone: "+51949101006",
    imageKey: "bar",
    viewsCount: 310,
    whatsappClicks: 41,
    directionsClicks: 29,
    couponsClaimed: 47,
    couponsRedeemed: 21,
  },
];
