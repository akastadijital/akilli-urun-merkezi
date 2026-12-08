// QR'dan açılan olmayan adres: dil başlığına bu sınırda erişilemediği için üç dil birlikte (error.tsx ile aynı yaklaşım).
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <p className="text-4xl font-semibold">404</p>
      <p className="text-lg">Sayfa bulunamadı. Lütfen QR kodu ya da bağlantıyı kontrol edin.</p>
      <p className="text-lg">Page not found. Please check the QR code or the link.</p>
      <p className="text-lg">Seite nicht gefunden. Bitte prüfen Sie den QR-Code oder den Link.</p>
    </main>
  );
}
