// Sözleşme tipleri için çalışma zamanı doğrulaması (API'ler dışarıdan gelen veriye güvenmez).
import { bayiKodu } from "@/modules/bayi/metin";
import {
  TRACK_EVENT_NAMES,
  type ChatRequest,
  type ChatTurn,
  type HandoffReason,
  type TrackEvent,
  type TrackEventName,
  type TrackSection,
} from "./contracts";
import { locales, sayfaDiliMi } from "./i18n";
import type { Locale } from "./types";

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TAG = /^[a-z0-9_]{1,64}$/;
/** /api/export revizyon biçimiyle aynı */
const REVISION = /^[\p{L}\p{N} ._()\-/]{1,40}$/u;
const AZAMI_BOLUM = 5000;
const SESSION = /^[A-Za-z0-9_-]{8,64}$/;
/** Kılavuz parçası kimliği (veritabanında uuid; testlerde "c1" gibi kısa): yalnızca ipucu, sunucu yüklenen parçalarda arar. */
const CHUNK_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_QUESTION_LENGTH = 2000;
export const MAX_HISTORY = 10;
export const MAX_TURN_LENGTH = 500;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asLocale(v: unknown): Locale | null {
  return typeof v === "string" && (locales as string[]).includes(v) ? (v as Locale) : null;
}

function bolumOku(v: unknown): TrackSection | null {
  if (!isRecord(v)) return null;
  const { locale, revision, no } = v;
  if (typeof locale !== "string" || !sayfaDiliMi(locale) || typeof revision !== "string" || !REVISION.test(revision)) return null;
  if (typeof no !== "number" || !Number.isInteger(no) || no < 0 || no > AZAMI_BOLUM) return null;
  return { locale, revision, no };
}

/** Geçerliyse TrackEvent, değilse null. Bilinmeyen alanlar atılır (serbest metin geçmez). */
export function parseTrackEvent(input: unknown): TrackEvent | null {
  if (!isRecord(input)) return null;
  const { event, productSlug, locale, sessionId, dealer } = input;
  if (
    typeof event !== "string" ||
    !(TRACK_EVENT_NAMES as readonly string[]).includes(event) ||
    typeof productSlug !== "string" ||
    !SLUG.test(productSlug) ||
    typeof locale !== "string" ||
    !sayfaDiliMi(locale) ||
    typeof sessionId !== "string" ||
    !SESSION.test(sessionId)
  ) {
    return null;
  }
  const bayi = bayiKodu(dealer);
  const section = event === "section_view" ? bolumOku(input.section) : undefined;
  if (section === null) return null;
  return { event: event as TrackEventName, productSlug, locale, sessionId, ...(bayi ? { dealer: bayi } : {}), ...(section ? { section } : {}) };
}

function gecmisOku(history: unknown): ChatTurn[] | null {
  if (!Array.isArray(history) || history.length > MAX_HISTORY) return null;
  const turns: ChatTurn[] = [];
  for (const t of history) {
    if (!isRecord(t) || (t.role !== "user" && t.role !== "assistant") || typeof t.text !== "string") return null;
    if (t.text.length > MAX_TURN_LENGTH) return null;
    turns.push({ role: t.role, text: t.text });
  }
  return turns;
}

const NEDENLER: HandoffReason[] = ["not_found", "tried", "safety", "price", "technical", "request"];

export interface ServisOzetiGovdesi {
  productSlug: string;
  sessionId: string;
  history: ChatTurn[];
  neden: HandoffReason;
  denenen?: string[];
  parca?: string;
  demo?: boolean;
}

/** `POST /api/servis-ozeti` gövdesi; geçersizse null. */
export function parseServisOzeti(input: unknown): ServisOzetiGovdesi | null {
  if (!isRecord(input)) return null;
  const { productSlug, sessionId, history, neden, denenen, parca, demo } = input;
  if (typeof productSlug !== "string" || !SLUG.test(productSlug) || typeof sessionId !== "string" || !SESSION.test(sessionId)) return null;
  const turns = gecmisOku(history);
  if (!turns || !NEDENLER.includes(neden as HandoffReason)) return null;
  if (denenen !== undefined && (!Array.isArray(denenen) || denenen.length > 12 || !denenen.every((d) => typeof d === "string" && d.length <= MAX_TURN_LENGTH)))
    return null;
  if (parca !== undefined && (typeof parca !== "string" || parca.length > 100)) return null;
  return {
    productSlug,
    sessionId,
    history: turns,
    neden: neden as HandoffReason,
    ...(denenen ? { denenen: denenen as string[] } : {}),
    ...(parca ? { parca } : {}),
    ...(demo === true ? { demo: true } : {}),
  };
}

export interface FotoGovdesi {
  sessionId: string;
  lang: string;
  /** Verilirse fotoğraftaki parça bu ürünün parça listesinde aranır */
  productSlug?: string;
  gorsel: { tur: "image/jpeg" | "image/png" | "image/webp"; veri: string };
}

/** Dosya imzası (base64'ün başı): bildirilen türle aynı olmalı. */
const IMZA: Record<FotoGovdesi["gorsel"]["tur"], RegExp> = {
  "image/jpeg": /^\/9j\//,
  "image/png": /^iVBORw0KGgo/,
  "image/webp": /^UklGR/,
};

/** `POST /api/foto` gövdesi; geçersizse null. */
export function parseFoto(input: unknown): FotoGovdesi | null {
  if (!isRecord(input) || !isRecord(input.gorsel)) return null;
  const { sessionId, lang, productSlug } = input;
  const { tur, veri } = input.gorsel;
  if (productSlug !== undefined && (typeof productSlug !== "string" || !SLUG.test(productSlug))) return null;
  if (typeof sessionId !== "string" || !SESSION.test(sessionId) || typeof lang !== "string" || !/^[a-z]{2}$/.test(lang)) return null;
  if (typeof tur !== "string" || !Object.hasOwn(IMZA, tur) || typeof veri !== "string") return null;
  const t = tur as FotoGovdesi["gorsel"]["tur"];
  if (veri.length < 100 || !IMZA[t].test(veri) || !/^[A-Za-z0-9+/]+={0,2}$/.test(veri)) return null;
  return { sessionId, lang, ...(productSlug ? { productSlug } : {}), gorsel: { tur: t, veri } };
}

/** Geçerliyse ChatRequest, değilse null. */
export function parseChatRequest(input: unknown): ChatRequest | null {
  if (!isRecord(input)) return null;
  const { productSlug, locale, sessionId, question, partContext, demo, history, choiceChunkId, lang, pageLang } = input;
  const loc = asLocale(locale);
  if (
    typeof productSlug !== "string" ||
    !SLUG.test(productSlug) ||
    !loc ||
    typeof sessionId !== "string" ||
    !SESSION.test(sessionId) ||
    typeof question !== "string"
  ) {
    return null;
  }
  const q = question.trim();
  if (q.length === 0 || q.length > MAX_QUESTION_LENGTH) return null;
  if (partContext !== undefined && (typeof partContext !== "string" || !TAG.test(partContext))) {
    return null;
  }
  if (demo !== undefined && typeof demo !== "boolean") return null;
  if (choiceChunkId !== undefined && (typeof choiceChunkId !== "string" || !CHUNK_ID.test(choiceChunkId))) return null;
  if (lang !== undefined && (typeof lang !== "string" || !/^[a-z]{2}$/.test(lang))) return null;
  if (pageLang !== undefined && (typeof pageLang !== "string" || !sayfaDiliMi(pageLang))) return null;
  const turns = history === undefined ? [] : gecmisOku(history);
  if (!turns) return null;
  return {
    productSlug,
    locale: loc,
    sessionId,
    question: q,
    ...(turns.length > 0 ? { history: turns } : {}),
    ...(partContext !== undefined ? { partContext } : {}),
    ...(demo === true ? { demo: true } : {}),
    ...(choiceChunkId !== undefined ? { choiceChunkId } : {}),
    ...(lang !== undefined ? { lang } : {}),
    ...(pageLang !== undefined ? { pageLang } : {}),
  };
}
