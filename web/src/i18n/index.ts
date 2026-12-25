import { useCallback } from 'react'
import { create } from 'zustand'
import type { Locale, TranslationParams } from './types'
import { commonEn, commonZhCN } from './locales/common'
import { dashboardEn, dashboardZhCN } from './locales/dashboard'
import { managementEn, managementZhCN } from './locales/management'
import { workflowsEn, workflowsZhCN } from './locales/workflows'

export type { Locale, TranslationParams } from './types'

export const STORAGE_KEY = 'cao-locale'

export const enMessages = {
  ...commonEn,
  ...dashboardEn,
  ...managementEn,
  ...workflowsEn,
} as const

export type MessageKey = keyof typeof enMessages

export const zhCNMessages: Record<MessageKey, string> = {
  ...commonZhCN,
  ...dashboardZhCN,
  ...managementZhCN,
  ...workflowsZhCN,
}

export const catalogs: Record<Locale, Record<MessageKey, string>> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
}

function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'zh-CN'
}

export function resolveInitialLocale(): Locale {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    if (isLocale(stored)) return stored
  } catch {
    // Ignore storage denial (e.g. private browsing) and fall back to browser language.
  }
  if (typeof navigator !== 'undefined') {
    const lang = (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase()
    if (lang.startsWith('zh')) return 'zh-CN'
  }
  return 'en'
}

function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale
  }
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  )
}

interface I18nState {
  locale: Locale
  setLocale: (locale: Locale) => void
  toggleLocale: () => void
  resetLocaleForTest: () => void
}

export const useI18nStore = create<I18nState>((set, get) => ({
  locale: resolveInitialLocale(),
  setLocale: (locale: Locale) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      // Ignore storage denial; locale still updates in memory for this session.
    }
    syncDocumentLang(locale)
    set({ locale })
  },
  toggleLocale: () => {
    const next: Locale = get().locale === 'zh-CN' ? 'en' : 'zh-CN'
    get().setLocale(next)
  },
  resetLocaleForTest: () => {
    const next = resolveInitialLocale()
    syncDocumentLang(next)
    set({ locale: next })
  },
}))

syncDocumentLang(useI18nStore.getState().locale)

export function translate(locale: Locale, key: MessageKey, params?: TranslationParams): string {
  const dict = catalogs[locale] ?? enMessages
  const template = dict[key] ?? enMessages[key] ?? key
  return interpolate(template, params)
}

export function t(key: MessageKey, params?: TranslationParams): string {
  return translate(useI18nStore.getState().locale, key, params)
}

export function useI18n() {
  const locale = useI18nStore(s => s.locale)
  const setLocale = useI18nStore(s => s.setLocale)
  const toggleLocale = useI18nStore(s => s.toggleLocale)
  const boundT = useCallback(
    (key: MessageKey, params?: TranslationParams) => translate(locale, key, params),
    [locale],
  )
  return { locale, setLocale, toggleLocale, t: boundT }
}

const STATUS_KEY_MAP: Record<string, MessageKey> = {
  IDLE: 'status.IDLE',
  PROCESSING: 'status.PROCESSING',
  COMPLETED: 'status.COMPLETED',
  WAITING_USER_ANSWER: 'status.WAITING_USER_ANSWER',
  ERROR: 'status.ERROR',
  STOPPED: 'status.STOPPED',
}

export function getStatusLabel(status: string | null | undefined, locale?: Locale): string {
  const normalized = status ? status.toUpperCase() : ''
  const key = STATUS_KEY_MAP[normalized] ?? 'status.UNKNOWN'
  return translate(locale ?? useI18nStore.getState().locale, key)
}
