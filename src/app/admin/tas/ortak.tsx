"use client";
// Sahip: A. Taş showroom formlarının ortak parçaları.
import { useId } from "react";
import { GIRDI } from "../kurulum/_bilesen/alanlar";
import { SOLUK } from "../_panel/stil";
import type { TasDurumu } from "./durum";

export function Alan({ ad, etiket, ipucu, ...girdi }: { ad: string; etiket: string; ipucu?: string } & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-medium">
        {etiket}
      </label>
      <input id={id} name={ad} autoComplete="off" aria-describedby={ipucu ? `${id}-i` : undefined} className={`${GIRDI} mt-1`} {...girdi} />
      {ipucu && (
        <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`}>
          {ipucu}
        </p>
      )}
    </div>
  );
}

export function Secim({ ad, etiket, secenekler, ...girdi }: { ad: string; etiket: string; secenekler: readonly (readonly [string, string])[] } & React.ComponentProps<"select">) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-medium">
        {etiket}
      </label>
      <select id={id} name={ad} className={`${GIRDI} mt-1`} {...girdi}>
        {secenekler.map(([d, m]) => (
          <option key={d} value={d}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

export const Mesaj = ({ d }: { d: TasDurumu }) =>
  d.adim === "bos" ? null : (
    <p role={d.adim === "hata" ? "alert" : "status"} className={`text-sm ${d.adim === "hata" ? "text-[#b3261e] dark:text-[#f2b8b5]" : SOLUK}`}>
      {d.adim === "hata" ? d.neden : d.metin}
    </p>
  );
