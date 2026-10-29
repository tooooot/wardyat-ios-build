module.exports = {
  crafts: [
    { id: 'ac', name: 'مكيفات', icon: 'ac_unit', osm: ['craft=hvac', 'shop=air_conditioning', 'shop=hvac'] },
    { id: 'plumbing', name: 'سباكة', icon: 'plumbing', osm: ['craft=plumber', 'shop=plumber', 'shop=bathroom_furnishing', 'shop=trade'] },
    { id: 'electric', name: 'كهرباء', icon: 'electrical_services', osm: ['craft=electrician', 'shop=electrical', 'shop=lighting'] },
    { id: 'paint', name: 'دهان', icon: 'format_paint', osm: ['craft=painter', 'shop=paint'] },
    { id: 'carpentry', name: 'نجارة', icon: 'carpenter', osm: ['craft=carpenter'] },
    { id: 'other', name: 'أخرى', icon: 'handyman', osm: [] },
  ],
  cities: [{ id: 'jeddah', name: 'جدة', lat: 21.5433, lng: 39.1728, radiusKm: 35 }, { id: 'rabigh', name: 'رابغ', lat: 22.7986, lng: 39.0349, radiusKm: 25 }],
  // ثوابت التوجيه (قابلة للتعديل عبر البيئة)
  directRadiusKm: Number(process.env.DIRECT_RADIUS_KM || 12),
  shopRadiusKm: Number(process.env.SHOP_RADIUS_KM || 25),
  scrapedRadiusKm: Number(process.env.SCRAPED_RADIUS_KM || 20),
  referralMinutes: Number(process.env.REFERRAL_MINUTES || 30),
  maxRounds: Number(process.env.MAX_ROUNDS || 2),
  blastMax: Number(process.env.BLAST_MAX || 20),
  requestMinutes: Number(process.env.REQUEST_MINUTES || 60),
  scrapedBatch: 3,
  shopCooldownHours: Number(process.env.SHOP_COOLDOWN_HOURS || 2),
  waTemplate: process.env.WA_TEMPLATE_SHOP || 'dalleni_shop_request',
  whatsappLive: process.env.WHATSAPP_LIVE === '1',
  devOtp: process.env.DEV_OTP === '1',
  // حسابا مراجعة المتجرين: جوالان ثابتان برمز ثابت (دخول للمراجِع فقط حين يكون الدخول بالرمز مغلقاً). حسابات اختبار معزولة لا تلمس بيانات حقيقية
  reviewPhones: String(process.env.REVIEW_PHONES || '').split(',').map((x) => x.trim()).filter(Boolean),
  reviewCode: String(process.env.REVIEW_CODE || ''),
  baseUrl: process.env.BASE_URL || 'https://moallem.wardyat.net',
  adminKey: process.env.ADMIN_KEY || '',
};
