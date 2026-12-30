// Sahip: A. Panelin ekranları (tek liste): sol menü ve Ctrl+K araması buradan okur.
export const GRUPLAR = [
  {
    ad: "İş",
    ekranlar: [
      { ad: "İşler", href: "/admin/isler" },
      { ad: "Firmalar", href: "/admin/firmalar" },
      { ad: "Talepler", href: "/admin/talepler" },
      { ad: "Gelen kutusu", href: "/admin/gelen-kutusu" },
    ],
  },
  {
    ad: "Müşteriye",
    ekranlar: [
      { ad: "Taş showroom", href: "/admin/tas" },
      { ad: "Telefonda göster", href: "/admin/goster" },
      { ad: "Uyum", href: "/admin/uyum" },
      { ad: "Raporlar", href: "/admin/rapor" },
      { ad: "Ölçüm", href: "/admin" },
      { ad: "İlgi", href: "/admin/ilgi" },
    ],
  },
  {
    ad: "Sistem",
    ekranlar: [
      { ad: "Değişiklikler", href: "/admin/degisiklikler" },
      { ad: "Veri", href: "/admin/veri" },
      { ad: "Gelişim", href: "/admin/gelisim" },
    ],
  },
] as const;
