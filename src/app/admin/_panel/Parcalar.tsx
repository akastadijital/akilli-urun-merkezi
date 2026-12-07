// Sahip: B. Panel ekranlarının ortak küçük parçaları ("yok" nedeni, soluk metin rengi).
export const SOLUK = "text-[#5c6b79] dark:text-[#93a1ae]";

export function Yok({ neden }: { neden: string }) {
  return (
    <p className={`mt-2 border-l-2 border-dashed border-[#b5c0ca] pl-3 text-sm dark:border-[#4a5866] ${SOLUK}`}>
      {neden}
    </p>
  );
}
