// Sahip: A. Bir değişikliğin alanları (eski → yeni); ilk üçü açık, kalanı açılır. Panel ve müşteri sayfası ortak kullanır.
import type { DegisiklikAlani } from "@/modules/panel/degisiklikler";
import { ODAK, SOLUK, VURGU } from "../_panel/stil";

const ACIK_ALAN = 3;

function Alan({ a }: { a: DegisiklikAlani }) {
  return (
    <li className="break-words [overflow-wrap:anywhere]">
      <span className={SOLUK}>{a.ad}: </span>
      {a.once !== null && a.sonra !== null ? (
        <>
          <del className={`no-underline ${SOLUK}`}>{a.once}</del>
          <span aria-hidden> → </span>
          <span className="sr-only"> yeni değer: </span>
          <ins className="font-medium no-underline">{a.sonra}</ins>
        </>
      ) : (
        (a.sonra ?? a.once)
      )}
    </li>
  );
}

export function Alanlar({ liste }: { liste: DegisiklikAlani[] }) {
  return (
    <>
      <ul className="flex flex-col gap-1">
        {liste.slice(0, ACIK_ALAN).map((a) => (
          <Alan key={a.ad} a={a} />
        ))}
      </ul>
      {liste.length > ACIK_ALAN && (
        <details>
          <summary className={`mt-1 cursor-pointer rounded-[2px] text-xs font-medium ${VURGU} ${ODAK}`}>{liste.length - ACIK_ALAN} alan daha</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {liste.slice(ACIK_ALAN).map((a) => (
              <Alan key={a.ad} a={a} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
