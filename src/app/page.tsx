import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-10">
      <h1 className="text-2xl font-semibold">Akıllı Ürün Merkezi</h1>
      <p className="text-neutral-600 dark:text-neutral-400">
        Tek QR ile çok dilli dijital kılavuz, kaynaklı AI servis asistanı ve 3D/AR.
      </p>
      <div className="flex flex-col gap-2 text-sm">
        <Link href="/p/pk-200" className="underline">
          Örnek ürün sayfası: /p/pk-200
        </Link>
        <Link href="/c/ornek-makine" className="underline">
          Örnek firma sayfası: /c/ornek-makine
        </Link>
      </div>
    </main>
  );
}
