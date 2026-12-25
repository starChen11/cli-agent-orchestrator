import { useState, useEffect, useRef } from 'react'
import { useStore } from '../store'
import { api, AgentProfileInfo, ProviderInfo } from '../api'
import { Bot, Play, Trash2, ChevronRight, Terminal as TermIcon, Monitor, Package, FolderOpen, Tag, Search, Mail, Plus, LogOut, Send, FileText, X } from 'lucide-react'
import { PromptPresets } from './PromptPresets'
import { TerminalView } from './TerminalView'
import { ConfirmModal } from './ConfirmModal'
import { InboxPanel } from './InboxPanel'
import { CustomSelect, SelectOption } from './CustomSelect'
import { TerminalMeta } from '../api'
import { StatusBadge } from './StatusBadge'
import { OutputViewer } from './OutputViewer'
import { AgentDescription } from './AgentDescription'
import { useModalPresence } from './useModalPresence'
import { useI18n, type MessageKey } from '../i18n'

export const FALLBACK_PROVIDERS = ['kiro_cli', 'claude_code', 'q_cli', 'codex', 'gemini_cli', 'hermes', 'kimi_cli', 'qwen_cli', 'copilot_cli', 'opencode_cli', 'cursor_cli', 'grok_cli', 'vibe']

const SOURCE_LABEL_KEYS: Record<string, MessageKey> = {
  'built-in': 'agentPanel.source.builtIn',
  'local': 'agentPanel.source.local',
  'kiro': 'agentPanel.source.kiro',
  'q_cli': 'agentPanel.source.qCli',
  'opencode_cli': 'agentPanel.source.openCode',
}

interface AgentPanelProps {
  /** Open the spawn dialog (the phone shell's "New agent" route). */
  openSpawn?: boolean
  /** Called whenever the spawn dialog closes, by cancel, backdrop, X or a successful spawn. */
  onSpawnClose?: () => void
}

export function AgentPanel({ openSpawn = false, onSpawnClose }: AgentPanelProps = {}) {
  const { t } = useI18n()
  const sourceLabel = (src: string) => SOURCE_LABEL_KEYS[src] ? t(SOURCE_LABEL_KEYS[src]) : src
  const { sessions, fetchSessions, activeSession, activeSessionDetail, selectSession, createSession, deleteSession, terminalStatuses, setTerminalStatus } = useStore()
  const [provider, setProvider] = useState('kiro_cli')
  const [profile, setProfile] = useState('')
  const [creating, setCreating] = useState(false)
  // Synchronous in-flight lock: prevents a second submit (rapid double-click or
  // Enter in the form inputs, which bypass the button's disabled state) from
  // firing before the `creating` state re-renders and creating a duplicate session.
  const creatingRef = useRef(false)
  const [liveTerminal, setLiveTerminal] = useState<{ id: string; provider?: string; agentProfile?: string | null } | null>(null)
  const [profiles, setProfiles] = useState<AgentProfileInfo[]>([])
  const [loadingProfiles, setLoadingProfiles] = useState(true)
  const [providers, setProviders] = useState<ProviderInfo[]>([])

  useEffect(() => {
    api.listProviders()
      .then(p => {
        setProviders(p)
        // Default to first installed provider
        const firstInstalled = p.find(prov => prov.installed)
        if (firstInstalled) setProvider(firstInstalled.name)
      })
      .catch(() => {})
  }, [])
  const [pendingClose, setPendingClose] = useState<TerminalMeta | null>(null)
  const [closingTerminal, setClosingTerminal] = useState<string | null>(null)
  const [sessionSearch, setSessionSearch] = useState('')
  const [inboxTerminalId, setInboxTerminalId] = useState<string | null>(null)
  const [workingDirectory, setWorkingDirectory] = useState('')
  const [sessionName, setSessionName] = useState('')
  const [terminalWorkDirs, setTerminalWorkDirs] = useState<Record<string, string | null>>({})
  const [showAddAgent, setShowAddAgent] = useState(false)
  const [addProvider, setAddProvider] = useState('kiro_cli')
  const [addProfile, setAddProfile] = useState('')
  const [addWorkDir, setAddWorkDir] = useState('')
  const [addingAgent, setAddingAgent] = useState(false)
  const [pendingExit, setPendingExit] = useState<TerminalMeta | null>(null)
  const [exitingTerminal, setExitingTerminal] = useState<string | null>(null)
  const [sendInputOpen, setSendInputOpen] = useState<Record<string, boolean>>({})
  const [sendInputValues, setSendInputValues] = useState<Record<string, string>>({})
  const [sendingInput, setSendingInput] = useState<string | null>(null)
  const { showSnackbar } = useStore()
  const [outputTerminalId, setOutputTerminalId] = useState<string | null>(null)
  // "Shut down all sessions" (the `cao shutdown --all` equivalent): one confirm,
  // then each session is deleted in turn and a single summary is shown.
  const [confirmShutdownAll, setConfirmShutdownAll] = useState(false)
  const [shuttingDownAll, setShuttingDownAll] = useState(false)
  const handleShutdownAll = async () => {
    setShuttingDownAll(true)
    const failed: string[] = []
    for (const s of sessions) {
      try {
        await api.deleteSession(s.name)
      } catch {
        failed.push(s.name)
      }
    }
    if (activeSession && !failed.includes(activeSession)) selectSession(null)
    await fetchSessions()
    setShuttingDownAll(false)
    setConfirmShutdownAll(false)
    const done = sessions.length - failed.length
    showSnackbar(failed.length
      ? { type: 'error', message: t('agentPanel.shutdownAllPartial', { done, failed: failed.join(', ') }) }
      : { type: 'success', message: t('agentPanel.shutdownAllDone', { done }) })
  }
  const [showSpawnModal, setShowSpawnModal] = useState(openSpawn)
  useModalPresence(showSpawnModal)
  useEffect(() => { setShowSpawnModal(openSpawn) }, [openSpawn])
  const closeSpawnModal = () => {
    setShowSpawnModal(false)
    onSpawnClose?.()
  }

  const handleDeleteTerminal = async () => {
    if (!pendingClose) return
    const id = pendingClose.id
    setClosingTerminal(id)
    try {
      await api.deleteTerminal(id)
      if (liveTerminal?.id === id) setLiveTerminal(null)
      if (activeSession) await selectSession(activeSession)
      showSnackbar({ type: 'success', message: t('agentPanel.terminalClosed', { id }) })
    } catch (e: any) {
      showSnackbar({
        type: 'error',
        message: e.detail || e.message || t('agentPanel.terminalCloseFailed', { id }),
      })
    }
    setClosingTerminal(null)
    setPendingClose(null)
  }

  const handleExitTerminal = async () => {
    if (!pendingExit) return
    const id = pendingExit.id
    setExitingTerminal(id)
    try {
      await api.exitTerminal(id)
      if (activeSession) await selectSession(activeSession)
      showSnackbar({ type: 'success', message: t('agentPanel.exitSent', { id }) })
    } catch {
      showSnackbar({ type: 'error', message: t('agentPanel.exitFailed', { id }) })
    }
    setExitingTerminal(null)
    setPendingExit(null)
  }

  const handleSendInput = async (terminalId: string) => {
    const message = (sendInputValues[terminalId] || '').trim()
    if (!message) return
    setSendingInput(terminalId)
    try {
      await api.sendInput(terminalId, message, true)
      setSendInputValues(prev => ({ ...prev, [terminalId]: '' }))
      showSnackbar({ type: 'success', message: t('agentPanel.messageSent', { id: terminalId }) })
    } catch (error) {
      const failure = error as { status?: number; kind?: string }
      showSnackbar({ type: 'error', message: failure.status === 409 && failure.kind === 'terminal_waiting_for_answer'
        ? t('dashboard.snackbar.waitingForAnswer') : t('agentPanel.sendFailed', { id: terminalId }) })
    }
    setSendingInput(null)
  }

  useEffect(() => {
    api.listProfiles()
      .then(p => { setProfiles(p); setLoadingProfiles(false) })
      .catch(() => setLoadingProfiles(false))
  }, [])

  useEffect(() => {
    if (activeSession) {
      selectSession(activeSession)
      const interval = setInterval(() => selectSession(activeSession), 5000)
      return () => clearInterval(interval)
    }
  }, [activeSession])

  // Poll terminal statuses for visible terminals in the session detail
  useEffect(() => {
    if (!activeSessionDetail?.terminals.length) return
    const terminalIds = activeSessionDetail.terminals.map(t => t.id)
    const fetchStatuses = () => {
      terminalIds.forEach(id => {
        api.getTerminalStatus(id)
          .then(status => { if (status) setTerminalStatus(id, status) })
          .catch(() => {})
      })
    }
    fetchStatuses()
    const interval = setInterval(fetchStatuses, 3000)
    return () => clearInterval(interval)
  }, [activeSessionDetail?.terminals.map(t => t.id).join(',')])

  const handleCreate = async () => {
    if (creatingRef.current || !profile.trim()) return
    creatingRef.current = true
    setCreating(true)
    try {
      const created = await createSession(provider, profile.trim(), workingDirectory.trim() || undefined, sessionName.trim() || undefined)
      if (openSpawn && created === false) return
      closeSpawnModal()
      setProfile('')
      setWorkingDirectory('')
      setSessionName('')
    } finally {
      setCreating(false)
      creatingRef.current = false
    }
  }

  const openTerminal = (terminalId: string, provider?: string, agentProfile?: string | null) => {
    setLiveTerminal({ id: terminalId, provider, agentProfile })
  }

  // Fetch working directories for terminals in session detail
  useEffect(() => {
    if (!activeSessionDetail?.terminals.length) return
    activeSessionDetail.terminals.forEach(t => {
      if (terminalWorkDirs[t.id] === undefined) {
        api.getWorkingDirectory(t.id)
          .then(res => setTerminalWorkDirs(prev => ({ ...prev, [t.id]: res.working_directory })))
          .catch(() => setTerminalWorkDirs(prev => ({ ...prev, [t.id]: null })))
      }
    })
  }, [activeSessionDetail?.terminals.map(t => t.id).join(',')])

  const handleAddAgent = async () => {
    if (!addProfile.trim() || !activeSession) return
    setAddingAgent(true)
    try {
      await api.addTerminalToSession(activeSession, addProvider, addProfile.trim(), addWorkDir.trim() || undefined)
      showSnackbar({ type: 'success', message: t('agentPanel.agentAdded') })
      setShowAddAgent(false)
      setAddProfile('')
      setAddWorkDir('')
      if (activeSession) await selectSession(activeSession)
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('agentPanel.addFailed') })
    }
    setAddingAgent(false)
  }

  // Group profiles by source
  const profilesBySource = profiles.reduce<Record<string, AgentProfileInfo[]>>((acc, p) => {
    const key = p.source || 'unknown'
    if (!acc[key]) acc[key] = []
    acc[key].push(p)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Sessions List */}
      <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">
            {t('agentPanel.sessionsHeader', { count: sessions.length })}
          </h3>
          <div className="flex items-center gap-2">
            {sessions.length > 3 && (
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={e => setSessionSearch(e.target.value)}
                  placeholder={t('agentPanel.filterSessions')}
                  className="bg-gray-900 border border-gray-700 text-gray-200 text-xs rounded-lg pl-8 pr-3 py-1.5 w-48 focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            )}
            {sessions.length > 0 && (
              <button
                onClick={() => setConfirmShutdownAll(true)}
                className="flex items-center gap-2 border border-red-800/70 text-red-300 hover:bg-red-900/30 text-sm font-medium px-3 py-2 rounded-lg transition-colors"
              >
                <Trash2 size={14} />
                {t('agentPanel.shutDownAll')}
              </button>
            )}
            <button
              onClick={() => setShowSpawnModal(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              <Plus size={14} />
              {t('agentPanel.spawnAgent')}
            </button>
          </div>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          {t('agentPanel.sessionsDesc')}
        </p>
        {sessions.length === 0 ? (
          <p className="text-gray-500 text-sm">{t('agentPanel.noSessions')}</p>
        ) : (
          <div className="space-y-2">
            {sessions.filter(s => !sessionSearch || s.id.includes(sessionSearch) || s.name.includes(sessionSearch)).map(s => (
              <div
                key={s.id}
                className={`flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors ${
                  activeSession === s.id ? 'bg-emerald-900/30 border border-emerald-700/50' : 'bg-gray-900/50 border border-gray-700/30 hover:bg-gray-800/80'
                }`}
                onClick={() => selectSession(activeSession === s.id ? null : s.id)}
              >
                <div className="flex items-center gap-3">
                  <Bot size={16} className="text-emerald-400" />
                  <span className="text-sm text-gray-200 font-mono">{s.id}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${s.status === 'active' ? 'bg-emerald-900/50 text-emerald-400' : 'bg-gray-700 text-gray-400'}`}>
                    {s.status}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={e => { e.stopPropagation(); deleteSession(s.id) }}
                    className="p-1.5 text-gray-500 hover:text-red-400 transition-colors rounded-sm"
                    title={t('agentPanel.deleteSessionTitle')}
                  >
                    <Trash2 size={14} />
                  </button>
                  <ChevronRight size={14} className={`text-gray-500 transition-transform ${activeSession === s.id ? 'rotate-90' : ''}`} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Session Detail */}
      {activeSessionDetail && (
        <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">
              {t('agentPanel.terminalsIn', { session: activeSession ?? '' })}
            </h3>
            <button
              onClick={() => setShowAddAgent(!showAddAgent)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-400 hover:text-emerald-400 bg-gray-900/50 hover:bg-gray-900 border border-gray-700/50 hover:border-emerald-700/50 rounded-lg transition-colors"
              title={t('agentPanel.addAgentTitle')}
            >
              <Plus size={14} />
              {t('agentPanel.addAgent')}
            </button>
          </div>

          {/* Add Agent Inline Form */}
          {showAddAgent && (
            <div className="mb-4 p-4 bg-gray-900/70 border border-gray-700/50 rounded-lg space-y-3">
              <p className="text-xs text-gray-500">
                {t('agentPanel.addAgentDesc')}
              </p>
              <div className="flex gap-3 items-end flex-wrap">
                <div className="min-w-[160px]">
                  <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.provider')}</label>
                  <CustomSelect
                    value={addProvider}
                    onChange={setAddProvider}
                    placeholder={t('agentPanel.selectProvider')}
                    options={(providers.length > 0 ? providers : FALLBACK_PROVIDERS.map(n => ({ name: n, binary: '', installed: true }))).map(p => ({
                      value: p.name,
                      label: p.name.replace(/_/g, ' '),
                      sublabel: !p.installed ? t('agentPanel.notInstalled') : undefined,
                      disabled: !p.installed,
                    }))}
                  />
                </div>
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.agentProfile')}</label>
                  {profiles.length > 0 ? (
                    <CustomSelect
                      value={addProfile}
                      onChange={setAddProfile}
                      placeholder={t('agentPanel.selectProfile')}
                      options={profiles.map(p => ({
                        value: p.name,
                        label: p.name,
                        sublabel: p.description || undefined,
                        group: sourceLabel(p.source),
                      }))}
                    />
                  ) : (
                    <input
                      type="text"
                      value={addProfile}
                      onChange={e => setAddProfile(e.target.value)}
                      placeholder={t('agentPanel.profilePlaceholder')}
                      className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                    />
                  )}
                </div>
                <button
                  onClick={handleAddAgent}
                  disabled={!addProfile.trim() || addingAgent}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  <Plus size={14} />
                  {addingAgent ? t('agentPanel.adding') : t('agentPanel.add')}
                </button>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.workingDirectory')}</label>
                <div className="relative">
                  <FolderOpen size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    value={addWorkDir}
                    onChange={e => setAddWorkDir(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAddAgent()}
                    placeholder={t('agentPanel.workDirOptionalPlaceholder')}
                    className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm font-mono rounded-lg pl-9 pr-3 py-2 focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {activeSessionDetail.terminals.map(term => (
              <div key={term.id} className="bg-gray-900/50 border border-gray-700/30 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between mb-0.5">
                  <div className="flex items-center gap-3">
                    <TermIcon size={14} className="text-gray-400" />
                    <span className="text-sm font-mono text-gray-300">{term.id}</span>
                    <StatusBadge status={terminalStatuses[term.id] || null} />
                    <span className="text-xs text-gray-500">{term.provider}</span>
                    {term.agent_profile && <span className="text-xs text-emerald-400">{term.agent_profile}</span>}
                    {term.ephemeral === true && <span className="text-[10px] text-amber-300">{t('dashboard.terminal.ephemeral')}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setInboxTerminalId(term.id)}
                      className="relative flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('agentPanel.viewInboxTitle')}
                      aria-label={(term.pending_inbox_count ?? 0) > 1 ? t('dashboard.terminal.inboxPendingAria', { count: term.pending_inbox_count ?? 0 }) : t('agentPanel.inbox')}
                    >
                      <Mail size={14} />
                      {t('agentPanel.inbox')}
                      {(term.pending_inbox_count ?? 0) > 1 && (
                        <span aria-hidden="true" className="pointer-events-none absolute -top-2.5 -right-1 flex h-4 min-w-4 items-center justify-center whitespace-nowrap rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white">
                          {term.pending_inbox_count}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => openTerminal(term.id, term.provider, term.agent_profile)}
                      className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('agentPanel.openTerminalTitle')}
                    >
                      <Monitor size={14} />
                      {t('agentPanel.openTerminal')}
                    </button>
                    <button
                      onClick={() => setOutputTerminalId(term.id)}
                      className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('agentPanel.viewOutputTitle')}
                    >
                      <FileText size={14} />
                      {t('agentPanel.output')}
                    </button>
                    <button
                      onClick={() => setPendingExit(term as TerminalMeta)}
                      disabled={exitingTerminal === term.id}
                      className="flex items-center gap-2 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('agentPanel.gracefulExitTitle')}
                    >
                      <LogOut size={14} />
                      {exitingTerminal === term.id ? t('agentPanel.exiting') : t('agentPanel.gracefulExit')}
                    </button>
                    <button
                      onClick={() => setPendingClose(term as TerminalMeta)}
                      disabled={closingTerminal === term.id}
                      className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('agentPanel.closeTerminalTitle')}
                    >
                      <Trash2 size={14} />
                      {closingTerminal === term.id ? t('agentPanel.closing') : t('agentPanel.close')}
                    </button>
                  </div>
                </div>
                <AgentDescription className="mt-0.5!" id={term.id} description={term.description} onSaved={description => {
                  useStore.setState(state => ({ activeSessionDetail: state.activeSessionDetail ? {
                    ...state.activeSessionDetail,
                    terminals: state.activeSessionDetail.terminals.map(terminal => terminal.id === term.id ? { ...terminal, description } : terminal),
                  } : null }))
                  const selectedSession = useStore.getState().activeSession
                  if (selectedSession) void selectSession(selectedSession)
                }} />
                {/* Working Directory Display */}
                {terminalWorkDirs[term.id] && (
                  <div className="flex items-center gap-1.5" title={terminalWorkDirs[term.id]!}>
                    <FolderOpen size={12} className="text-gray-600 shrink-0" />
                    <span className="text-xs font-mono text-gray-500 truncate max-w-[400px]">{terminalWorkDirs[term.id]}</span>
                  </div>
                )}
                {/* Quick Send Input */}
                {!sendInputOpen[term.id] ? (
                  <button
                    onClick={() => setSendInputOpen(prev => ({ ...prev, [term.id]: true }))}
                    className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                  >
                    {t('agentPanel.messageAgent')}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sendInputValues[term.id] || ''}
                      onChange={e => setSendInputValues(prev => ({ ...prev, [term.id]: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') handleSendInput(term.id) }}
                      placeholder={t('agentPanel.typeMessage')}
                      className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 text-sm font-mono rounded-lg px-3 py-1.5 focus:border-emerald-500 focus:outline-hidden"
                      autoFocus
                    />
                    <PromptPresets
                      current={sendInputValues[term.id] || ''}
                      onInsert={text => setSendInputValues(prev => ({ ...prev, [term.id]: text }))}
                    />
                    <button
                      onClick={() => handleSendInput(term.id)}
                      disabled={sendingInput === term.id || !(sendInputValues[term.id] || '').trim()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg transition-colors"
                    >
                      <Send size={12} />
                      {sendingInput === term.id ? t('agentPanel.sending') : t('agentPanel.send')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inbox Panel */}
      {inboxTerminalId && (
        <InboxPanel terminalId={inboxTerminalId} onClose={() => setInboxTerminalId(null)} />
      )}

      {/* Live Terminal */}
      {liveTerminal && (
        <TerminalView
          terminalId={liveTerminal.id}
          provider={liveTerminal.provider}
          agentProfile={liveTerminal.agentProfile}
          onClose={() => setLiveTerminal(null)}
        />
      )}

      {/* Output Viewer Modal */}
      {outputTerminalId && (
        <OutputViewer
          terminalId={outputTerminalId}
          onClose={() => setOutputTerminalId(null)}
        />
      )}

      {/* Close Confirmation Modal */}
      <ConfirmModal
        open={!!pendingClose}
        title={t('agentPanel.modal.closeTitle')}
        message={t('agentPanel.modal.closeMessage')}
        details={pendingClose ? [
          { label: t('agentPanel.detail.terminalId'), value: pendingClose.id },
          { label: t('agentPanel.detail.provider'), value: pendingClose.provider },
          { label: t('agentPanel.detail.profile'), value: pendingClose.agent_profile || t('agentPanel.modal.none') },
          { label: t('agentPanel.detail.session'), value: pendingClose.tmux_session },
        ] : []}
        confirmLabel={t('agentPanel.modal.closeConfirm')}
        variant="danger"
        loading={!!closingTerminal}
        onConfirm={handleDeleteTerminal}
        onCancel={() => setPendingClose(null)}
      />

      {/* Shut Down All Sessions Confirmation Modal */}
      <ConfirmModal
        open={confirmShutdownAll}
        title={t('agentPanel.modal.shutdownAllTitle')}
        message={t('agentPanel.modal.shutdownAllMessage')}
        details={[{ label: t('agentPanel.modal.sessionsLabel'), value: sessions.map(s => s.name).join(', ') || t('agentPanel.modal.none') }]}
        confirmLabel={t('agentPanel.modal.shutdownAllConfirm')}
        variant="danger"
        loading={shuttingDownAll}
        onConfirm={handleShutdownAll}
        onCancel={() => setConfirmShutdownAll(false)}
      />

      {/* Graceful Exit Confirmation Modal */}
      <ConfirmModal
        open={!!pendingExit}
        title={t('agentPanel.modal.exitTitle')}
        message={t('agentPanel.modal.exitMessage')}
        details={pendingExit ? [
          { label: t('agentPanel.detail.terminalId'), value: pendingExit.id },
          { label: t('agentPanel.detail.provider'), value: pendingExit.provider },
          { label: t('agentPanel.detail.profile'), value: pendingExit.agent_profile || t('agentPanel.modal.none') },
          { label: t('agentPanel.detail.session'), value: pendingExit.tmux_session },
        ] : []}
        confirmLabel={t('agentPanel.modal.exitConfirm')}
        variant="warning"
        loading={!!exitingTerminal}
        onConfirm={handleExitTerminal}
        onCancel={() => setPendingExit(null)}
      />

      {/* Spawn Agent Modal */}
      {showSpawnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => closeSpawnModal()} />
          <div className="relative bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl shadow-black/50 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            {/* Modal header */}
            <div className="flex items-center justify-between p-5 border-b border-gray-700/50">
              <div>
                <h3 className="text-base font-semibold text-gray-200">{t('agentPanel.spawnAgent')}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {t('agentPanel.spawn.desc')}
                </p>
              </div>
              <button
                onClick={() => closeSpawnModal()}
                className="p-1.5 text-gray-500 hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-700/50"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.provider')}</label>
                <CustomSelect
                  value={provider}
                  onChange={setProvider}
                  placeholder={t('agentPanel.selectProvider')}
                  options={(providers.length > 0 ? providers : FALLBACK_PROVIDERS.map(n => ({ name: n, binary: '', installed: true }))).map(p => ({
                    value: p.name,
                    label: p.name.replace(/_/g, ' '),
                    sublabel: !p.installed ? t('agentPanel.notInstalled') : undefined,
                    disabled: !p.installed,
                  }))}
                />
              </div>

              <div>
                <label htmlFor={profiles.length === 0 && !loadingProfiles ? "spawn-profile" : undefined} className="block text-xs text-gray-500 mb-1">{t('agentPanel.agentProfile')}</label>
                {loadingProfiles ? (
                  <div className="bg-gray-900 border border-gray-700 text-gray-500 text-sm rounded-lg px-3 py-2.5">{t('agentPanel.spawn.loadingProfiles')}</div>
                ) : profiles.length > 0 ? (
                  <CustomSelect
                    searchable
                    searchPlaceholder={t('agentPanel.spawn.searchProfiles')}
                    noResultsMessage={t('agentPanel.spawn.noProfilesMatch')}
                    ariaLabel={t('agentPanel.agentProfile')}
                    value={profile}
                    onChange={setProfile}
                    placeholder={t('agentPanel.selectProfile')}
                    options={profiles.map(p => ({
                      value: p.name,
                      label: p.name,
                      sublabel: p.description || undefined,
                      group: sourceLabel(p.source),
                    }))}
                  />
                ) : (
                  <input
                    id="spawn-profile"
                    type="text"
                    value={profile}
                    onChange={e => setProfile(e.target.value)}
                    placeholder={t('agentPanel.profilePlaceholder')}
                    className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.spawn.sessionName')} <span className="text-gray-600">{t('agentPanel.optional')}</span></label>
                <div className="relative">
                  <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    value={sessionName}
                    onChange={e => setSessionName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleCreate()}
                    placeholder={t('agentPanel.spawn.sessionNamePlaceholder')}
                    className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg pl-9 pr-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('agentPanel.workingDirectory')} <span className="text-gray-600">{t('agentPanel.optional')}</span></label>
                <div className="relative">
                  <FolderOpen size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="text"
                    value={workingDirectory}
                    onChange={e => setWorkingDirectory(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleCreate()}
                    placeholder={t('agentPanel.workDirHomePlaceholder')}
                    className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm font-mono rounded-lg pl-9 pr-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Quick-pick profiles */}
              {profiles.length > 0 && (
                <div>
                  <label className="block text-xs text-gray-500 mb-2">{t('agentPanel.spawn.quickPick')}</label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {profiles.slice(0, 12).map(p => (
                      <button
                        key={`${p.source}-${p.name}`}
                        onClick={() => setProfile(p.name)}
                        className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-all ${
                          profile === p.name
                            ? 'bg-emerald-900/30 border-emerald-700/50 text-emerald-300'
                            : 'bg-gray-900/50 border-gray-700/30 hover:bg-gray-800/80 text-gray-300'
                        }`}
                      >
                        <span className="font-medium">{p.name}</span>
                        <span className="text-[10px] text-gray-600 ml-1.5">{sourceLabel(p.source)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-end gap-3 p-5 border-t border-gray-700/50">
              <button
                onClick={() => closeSpawnModal()}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleCreate}
                disabled={!profile.trim() || creating}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
              >
                <Play size={14} />
                {creating ? t('agentPanel.spawn.spawning') : t('agentPanel.spawnAgent')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
