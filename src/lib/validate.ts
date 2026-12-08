// Sözleşme tipleri için çalışma zamanı doğrulaması (API'ler dışarıdan gelen veriye güvenmez).
import {
  TRACK_EVENT_NAMES,
  type ChatRequest,
  type TrackEvent,
  type TrackEventName,
} from "./contracts";
import { locales } from "./i18n";
import type { Locale } from "./types";

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TAG = /^[a-z0-9_]{1,64}$/;
const SESSION = /^[A-Za-z0-9_-]{8,64}$/;
export const MAX_QUESTION_LENGTH = 2000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asLocale(v: unknown): Locale | null {
  return typeof v === "string" && (locales as string[]).includes(v) ? (v as Locale) : null;
}

/** Geçerliyse TrackEvent, değilse null. Bilinmeyen alanlar atılır (serbest metin geçmez). */
export function parseTrackEvent(input: unknown): TrackEvent | null {
  if (!isRecord(input)) return null;
  const { event, productSlug, locale, sessionId } = input;
  const loc = asLocale(locale);
  if (
    typeof event !== "string" ||
    !(TRACK_EVENT_NAMES as readonly string[]).includes(event) ||
    typeof productSlug !== "string" ||
    !SLUG.test(productSlug) ||
    !loc ||
    typeof sessionId !== "string" ||
    !SESSION.test(sessionId)
  ) {
    return null;
  }
  return { event: event as TrackEventName, productSlug, locale: loc, sessionId };
}

/** Geçerliyse ChatRequest, değilse null. */
export function parseChatRequest(input: unknown): ChatRequest | null {
  if (!isRecord(input)) return null;
  const { productSlug, locale, sessionId, question, partContext, demo } = input;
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
  return {
    productSlug,
    locale: loc,
    sessionId,
    question: q,
    ...(partContext !== undefined ? { partContext } : {}),
    ...(demo === true ? { demo: true } : {}),
  };
}
