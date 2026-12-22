import { SistemMesaji } from "./_components/SistemMesaji";

// QR'dan açılan olmayan adres.
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <p className="text-4xl font-semibold">404</p>
      <SistemMesaji metin="yok" />
    </main>
  );
}
