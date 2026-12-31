// Sahip: A. Yedeğin kapsamı: her tablo için karar burada durur; Veri ekranı girmeyenleri buradan yazar.
// Yeni tablo eklenince kapsam.test.ts düşer: YEDEKTE'ye ekleyip disa-aktar/ice-aktar'a yaz ya da YEDEK_DISI'na nedenini yaz.
export const YEDEKTE = [
  "companies", "products", "parts", "assets_3d", "manuals", "manual_chunks", "error_codes", "approvals", "showroom_approvals", "model_approvals", "model_drafts",
  "dealers", "lead_contacts", "deliveries", "handovers", "requests", "kurulum_taslagi", "stone_companies", "stone_slabs", "stone_evidence",
] as const;

/** Tablolar, ekranda görünen ad ve neden. */
export const YEDEK_DISI: { tablolar: readonly string[]; ad: string; neden: string }[] = [
  { tablolar: ["analytics_events", "chat_logs", "leads", "stone_events"], ad: "Ölçüm, sohbet ve ilgi kayıtları", neden: "oturum numarası taşır ve süreyle saklanır; kopyası bilgisayarlarda birikmesin" },
  { tablolar: ["change_log"], ad: "Değişiklik kaydı", neden: "kişi adı taşır ve bulunduğu ortamın kanıtıdır; yeni ortam kendi kaydını tutar" },
  { tablolar: ["approval_requests"], ad: "Üretici onay bağlantıları ve red kararları", neden: "gizli bağlantı bilgisi taşır; verilmiş onaylar kılavuzla birlikte girer. Reddedilmiş taslağı geri yükledikten sonra yayınlamayın, yeni onay bağlantısı gönderin" },
  { tablolar: ["model_unapproved"], ad: "Onay kaydı olmayan eski 3D model işareti", neden: "onaysız model yeniden yayına çıkmaz; geri yüklenince onay bekleyen taslak olur" },
  { tablolar: ["customer_links"], ad: "Müşteri sayfası bağlantıları", neden: "gizli bağlantı bilgisi taşır; yeni ortamda yeniden oluşturulur" },
  { tablolar: ["translation_items", "translation_terms"], ad: "Çeviri çalışma kayıtları ve terim listesi", neden: "taslağı kurulmuş ya da yayınlanmış çeviriler kılavuz olarak girer; yarım kalan çeviri yeniden başlar" },
  { tablolar: ["part_looks"], ad: "Fotoğraftan parça tanıma görünüşleri", neden: "3D modelden yeniden üretilir (3D model, Fotoğraftan tanımayı hazırla)" },
  { tablolar: ["hiz_siniri"], ad: "Hız sınırı sayaçları", neden: "bir günden eskisi zaten silinir" },
];
