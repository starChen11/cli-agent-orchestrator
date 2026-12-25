import { useState, useEffect, useRef } from 'react'
import { getToken, setToken } from '../auth'
import { api, AgentDirsSettings } from '../api'
import { useStore } from '../store'
import { FolderOpen, Plus, X, RefreshCw } from 'lucide-react'
import { FolderBrowserModal, normalizeDirForCompare } from './FolderBrowserModal'
import { useI18n } from '../i18n'

/** A small on/off switch (GH #280). */
function Toggle({ on, onClick, disabled, label }: {
  on: boolean
  onClick: () => void
  disabled?: boolean
  label: string
}) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      title={on ? t('settings.toggle.enabledTitle') : t('settings.toggle.disabledTitle')}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        on ? 'bg-emerald-600' : 'bg-gray-600'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
          on ? 'translate-x-[18px]' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

export function SettingsPanel() {
  const { locale, setLocale, t } = useI18n()
  const [settings, setSettings] = useState<AgentDirsSettings | null>(null)
  const [newDir, setNewDir] = useState('')
  const [browseOpen, setBrowseOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [profileCount, setProfileCount] = useState<number | null>(null)
  const [dupCount, setDupCount] = useState(0)
  const [tokenInput, setTokenInput] = useState('')
  const [hasToken, setHasToken] = useState(() => getToken() !== null)

  const { showSnackbar } = useStore()

  // The token card is rendered whether or not the protected settings loaded:
  // on an auth-enabled server the very first thing a user needs is a place to
  // enter the token, and that is exactly when `getAgentDirs()` answers 401.
  // After the token changes, the protected loads are retried.
  const saveToken = () => {
    if (!tokenInput.trim()) return
    if (!setToken(tokenInput)) {
      showSnackbar({ type: 'error', message: t('settings.token.storeFailed') })
      return
    }
    setTokenInput('')
    setHasToken(true)
    showSnackbar({ type: 'success', message: t('settings.token.saved') })
    load()
    refreshProfiles()
  }
  const clearToken = () => {
    if (!setToken(null)) {
      showSnackbar({ type: 'error', message: t('settings.token.clearFailed') })
      return
    }
    setHasToken(false)
    showSnackbar({ type: 'info', message: t('settings.token.cleared') })
    load()
    refreshProfiles()
  }

  const load = async () => {
    try {
      setSettings(await api.getAgentDirs())
    } catch {
      showSnackbar({ type: 'error', message: t('settings.loadFailed') })
    }
  }

  const refreshProfiles = async () => {
    try {
      const profiles = await api.listProfiles()
      setProfileCount(profiles.length)
      setDupCount(profiles.filter(p => (p.duplicated_in?.length ?? 0) > 0).length)
    } catch {}
  }

  useEffect(() => {
    load()
    refreshProfiles()
  }, [])

  // Every mutation persists immediately and re-reads the effective server
  // state, so the UI never claims a save that didn't stick (GH #281).
  const apply = async (
    data: { extra_dirs?: string[]; disabled_dirs?: string[] },
    message: string,
  ): Promise<boolean> => {
    if (busyRef.current) return false
    busyRef.current = true
    setBusy(true)
    try {
      const result = await api.setAgentDirs(data)
      setSettings(result)
      showSnackbar({ type: 'success', message })
      refreshProfiles()
      return true
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('settings.updateFailed') })
      await load()
      return false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const languageCard = (
    <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5" data-testid="language-settings-card">
      <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide mb-2">
        {t('settings.language.title')}
      </h3>
      <p className="text-xs text-gray-500 mb-4">
        {t('settings.language.desc')}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setLocale('zh-CN')}
          aria-pressed={locale === 'zh-CN'}
          data-testid="language-option-zh-CN"
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            locale === 'zh-CN'
              ? 'bg-emerald-600 text-white'
              : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
          }`}
        >
          {t('settings.language.zhCN')}
        </button>
        <button
          type="button"
          onClick={() => setLocale('en')}
          aria-pressed={locale === 'en'}
          data-testid="language-option-en"
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            locale === 'en'
              ? 'bg-emerald-600 text-white'
              : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
          }`}
        >
          {t('settings.language.en')}
        </button>
      </div>
    </div>
  )

  const tokenCard = (
    <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5" data-testid="access-token-card">
      <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide mb-4">
        {t('settings.token.title')}
      </h3>
      <p className="text-xs text-gray-500 mb-4">
        {t('settings.token.descBefore')}
        <code className="text-gray-400">Authorization: Bearer</code>
        {t('settings.token.descMid')}
        <code className="text-gray-400">/#token=…</code>
        {t('settings.token.descAfter')}
      </p>
      <div className="flex gap-2">
        <input
          type="password"
          value={tokenInput}
          onChange={e => setTokenInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && saveToken()}
          placeholder={hasToken ? t('settings.token.placeholderSet') : t('settings.token.placeholderEmpty')}
          autoComplete="off"
          data-testid="access-token-input"
          className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 font-mono focus:border-emerald-500 focus:outline-hidden"
        />
        <button
          onClick={saveToken}
          disabled={!tokenInput.trim()}
          data-testid="access-token-save"
          className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm px-4 py-2.5 rounded-lg transition-colors"
        >
          {t('common.save')}
        </button>
        <button
          onClick={clearToken}
          disabled={!hasToken}
          data-testid="access-token-clear"
          className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm px-4 py-2.5 rounded-lg transition-colors"
        >
          {t('common.clear')}
        </button>
      </div>
      <p className="text-xs text-gray-500 mt-3" data-testid="access-token-state">
        {hasToken ? t('settings.token.stateSet') : t('settings.token.stateEmpty')}
      </p>
    </div>
  )

  if (!settings) {
    return (
      <div className="space-y-6">
        {languageCard}
        {tokenCard}
        <div className="text-gray-500 text-sm py-8 text-center" data-testid="settings-loading">
          {hasToken
            ? t('settings.loading')
            : t('settings.loadingAuth')}
        </div>
      </div>
    )
  }

  const disabled = new Set(settings.disabled_dirs ?? [])
  // Provider defaults are de-duped by path (claude_code & codex share one).
  const defaultDirs = Array.from(new Set(Object.values(settings.agent_dirs))).filter(Boolean)
  const extraDirs = settings.extra_dirs.filter(d => !defaultDirs.includes(d))

  const toggle = (dir: string) => {
    const next = new Set(disabled)
    if (next.has(dir)) {
      next.delete(dir)
    } else {
      next.add(dir)
    }
    apply(
      { disabled_dirs: Array.from(next) },
      next.has(dir) ? t('settings.dir.disabled') : t('settings.dir.enabled'),
    )
  }

  const addDirPath = async (rawPath: string) => {
    const trimmed = rawPath.trim()
    if (!trimmed || busyRef.current) return
    const normalizedTarget = normalizeDirForCompare(trimmed)
    if ([...defaultDirs, ...extraDirs].some(d => normalizeDirForCompare(d) === normalizedTarget)) {
      showSnackbar({ type: 'info', message: t('settings.dir.alreadyExists') })
      return
    }
    setNewDir(trimmed)
    const ok = await apply({ extra_dirs: [...settings.extra_dirs, trimmed] }, t('settings.dir.added'))
    if (ok) setNewDir(curr => (curr === trimmed ? '' : curr))
  }

  const addDir = () => {
    void addDirPath(newDir)
  }

  const removeDir = (dir: string) => {
    apply(
      {
        extra_dirs: settings.extra_dirs.filter(d => d !== dir),
        disabled_dirs: (settings.disabled_dirs ?? []).filter(d => d !== dir),
      },
      t('settings.dir.removed'),
    )
  }

  const row = (dir: string, isDefault: boolean) => {
    const off = disabled.has(dir)
    return (
      <div
        key={dir}
        data-testid={`dir-row-${dir}`}
        className={`flex items-center gap-2.5 bg-gray-900/50 border border-gray-700/30 rounded-lg px-3 py-2.5 ${
          off ? 'opacity-55' : ''
        }`}
      >
        <FolderOpen size={14} className={off ? 'text-gray-500 shrink-0' : 'text-emerald-500 shrink-0'} />
        <span className="text-sm text-gray-300 font-mono flex-1 truncate" title={dir}>{dir}</span>
        {isDefault && (
          <span className="text-[10px] uppercase tracking-wide text-gray-500 shrink-0">{t('settings.dir.defaultBadge')}</span>
        )}
        <Toggle on={!off} onClick={() => toggle(dir)} disabled={busy} label={t('settings.dir.enableAria', { dir })} />
        {!isDefault && (
          <button
            onClick={() => removeDir(dir)}
            disabled={busy}
            className="text-gray-500 hover:text-red-400 transition-colors shrink-0 disabled:opacity-40"
            title={t('settings.dir.removeTitle')}
            aria-label={t('settings.dir.removeAria', { dir })}
          >
            <X size={14} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">
            {t('settings.dirs.title')}
          </h3>
          {profileCount !== null && (
            <span className="text-xs text-gray-500" data-testid="profile-count">
              {t('settings.dirs.discovered', { count: profileCount })}
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 mb-4">
          {t('settings.dirs.descBefore')}
          <code className="text-gray-400">.md</code>
          {t('settings.dirs.descAfter')}
        </p>

        {defaultDirs.length > 0 && (
          <>
            <div className="text-[10px] uppercase tracking-wide text-gray-500 mb-2">{t('settings.dirs.builtIn')}</div>
            <div className="space-y-2 mb-4">{defaultDirs.map(d => row(d, true))}</div>
          </>
        )}

        <div className="text-[10px] uppercase tracking-wide text-gray-500 mb-2">{t('settings.dirs.custom')}</div>
        {extraDirs.length > 0 ? (
          <div className="space-y-2 mb-4">{extraDirs.map(d => row(d, false))}</div>
        ) : (
          <div className="text-center py-5 mb-4 bg-gray-900/30 border border-dashed border-gray-700 rounded-lg">
            <p className="text-gray-500 text-sm">{t('settings.dirs.noCustom')}</p>
            <p className="text-gray-600 text-xs mt-1">{t('settings.dirs.noCustomHint')}</p>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={newDir}
            onChange={e => setNewDir(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addDir()}
            placeholder={t('settings.dirs.placeholder')}
            className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 font-mono focus:border-emerald-500 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => setBrowseOpen(true)}
            disabled={busy}
            data-testid="browse-dirs-button"
            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm px-4 py-2.5 rounded-lg transition-colors"
          >
            <FolderOpen size={14} /> {t('settings.dirs.browse')}
          </button>
          <button
            onClick={addDir}
            disabled={!newDir.trim() || busy}
            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm px-4 py-2.5 rounded-lg transition-colors"
          >
            <Plus size={14} /> {t('settings.dirs.add')}
          </button>
        </div>

        {dupCount > 0 && (
          <p className="text-xs text-amber-400/80 mt-4" data-testid="dup-note">
            {t(dupCount === 1 ? 'settings.dirs.dupNote.one' : 'settings.dirs.dupNote.other', { count: dupCount })}
          </p>
        )}
      </div>

      {languageCard}

      {tokenCard}

      <div className="flex items-center gap-3">
        <button
          onClick={() => { refreshProfiles(); showSnackbar({ type: 'info', message: t('settings.refreshingProfiles') }) }}
          className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white text-sm px-4 py-2.5 rounded-lg transition-colors"
        >
          <RefreshCw size={14} /> {t('settings.refreshProfiles')}
        </button>
      </div>

      <FolderBrowserModal
        open={browseOpen}
        initialPath={newDir.trim() || undefined}
        existingDirs={[...defaultDirs, ...extraDirs]}
        onClose={() => setBrowseOpen(false)}
        onSelect={path => {
          setBrowseOpen(false)
          void addDirPath(path)
        }}
      />
    </div>
  )
}
