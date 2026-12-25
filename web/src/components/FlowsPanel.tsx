import { useState, useEffect } from 'react'
import { api, Flow, AgentProfileInfo, ProviderInfo } from '../api'
import { useStore } from '../store'
import { ConfirmModal } from './ConfirmModal'
import { useModalPresence } from './useModalPresence'
import { Clock, Play, Trash2, Plus, ChevronDown, ChevronRight, Loader2, X } from 'lucide-react'
import { CustomSelect } from './CustomSelect'
import { useI18n, type MessageKey } from '../i18n'

const SCHEDULE_PRESETS: { labelKey: MessageKey; cron: string }[] = [
  { labelKey: 'flows.preset.every5m', cron: '*/5 * * * *' },
  { labelKey: 'flows.preset.every15m', cron: '*/15 * * * *' },
  { labelKey: 'flows.preset.everyHour', cron: '0 * * * *' },
  { labelKey: 'flows.preset.every6h', cron: '0 */6 * * *' },
  { labelKey: 'flows.preset.daily9am', cron: '0 9 * * *' },
  { labelKey: 'flows.preset.weekdays9am', cron: '0 9 * * 1-5' },
  { labelKey: 'flows.preset.weeklyMon9am', cron: '0 9 * * 1' },
  { labelKey: 'flows.preset.monthly1st', cron: '0 0 1 * *' },
]

const CUSTOM_CRON_VALUE = '__custom__'

export function FlowsPanel() {
  const { t } = useI18n()
  const cronToLabel = (cron: string): string => {
    const preset = SCHEDULE_PRESETS.find(p => p.cron === cron)
    return preset ? t(preset.labelKey) : cron
  }
  const { showSnackbar } = useStore()

  // Flow list state
  const [flows, setFlows] = useState<Flow[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [togglingFlow, setTogglingFlow] = useState<string | null>(null)
  const [runningFlow, setRunningFlow] = useState<string | null>(null)

  // Delete confirmation state
  const [pendingDelete, setPendingDelete] = useState<Flow | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Create modal state
  const [showCreateModal, setShowCreateModal] = useState(false)
  useModalPresence(showCreateModal)
  const [name, setName] = useState('')
  const [schedule, setSchedule] = useState('')
  const [scheduleMode, setScheduleMode] = useState<'preset' | 'custom'>('preset')
  const [agentProfile, setAgentProfile] = useState('')
  const [provider, setProvider] = useState('')
  const [promptTemplate, setPromptTemplate] = useState('')
  const [creating, setCreating] = useState(false)

  // Profiles & providers for dropdowns
  const [profiles, setProfiles] = useState<AgentProfileInfo[]>([])
  const [providers, setProviders] = useState<ProviderInfo[]>([])

  const fetchFlows = async () => {
    try {
      const data = await api.listFlows()
      setFlows(data)
    } catch {
      setFlows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFlows()
    api.listProfiles()
      .then(p => setProfiles(p))
      .catch(() => {})
    api.listProviders()
      .then(p => {
        setProviders(p)
        const firstInstalled = p.find(prov => prov.installed)
        if (firstInstalled) setProvider(firstInstalled.name)
      })
      .catch(() => {})
  }, [])

  const resetForm = () => {
    setName('')
    setSchedule('')
    setScheduleMode('preset')
    setAgentProfile('')
    setPromptTemplate('')
  }

  const handleCreate = async () => {
    if (!name.trim() || !schedule.trim() || !agentProfile.trim() || !promptTemplate.trim()) return
    setCreating(true)
    try {
      await api.createFlow({
        name: name.trim(),
        schedule: schedule.trim(),
        agent_profile: agentProfile.trim(),
        provider: provider || undefined,
        prompt_template: promptTemplate,
      })
      showSnackbar({ type: 'success', message: t('flows.created', { name: name.trim() }) })
      resetForm()
      setShowCreateModal(false)
      await fetchFlows()
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('flows.createFailed') })
    } finally {
      setCreating(false)
    }
  }

  const handleToggle = async (flow: Flow) => {
    setTogglingFlow(flow.name)
    try {
      if (flow.enabled) {
        await api.disableFlow(flow.name)
        showSnackbar({ type: 'success', message: t('flows.disabled', { name: flow.name }) })
      } else {
        await api.enableFlow(flow.name)
        showSnackbar({ type: 'success', message: t('flows.enabled', { name: flow.name }) })
      }
      await fetchFlows()
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('flows.toggleFailed') })
    } finally {
      setTogglingFlow(null)
    }
  }

  const handleRun = async (flow: Flow) => {
    setRunningFlow(flow.name)
    try {
      await api.runFlow(flow.name)
      showSnackbar({ type: 'success', message: t('flows.executed', { name: flow.name }) })
      await fetchFlows()
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('flows.runFailed') })
    } finally {
      setRunningFlow(null)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await api.deleteFlow(pendingDelete.name)
      showSnackbar({ type: 'success', message: t('flows.deleted', { name: pendingDelete.name }) })
      await fetchFlows()
    } catch (e: any) {
      showSnackbar({ type: 'error', message: e.message || t('flows.deleteFailed') })
    } finally {
      setDeleting(false)
      setPendingDelete(null)
    }
  }

  if (loading) {
    return <div className="text-gray-500 text-sm py-8 text-center">{t('flows.loading')}</div>
  }

  const scheduleSelectOptions = [
    ...SCHEDULE_PRESETS.map(p => ({
      value: p.cron,
      label: t(p.labelKey),
      sublabel: p.cron,
    })),
    { value: CUSTOM_CRON_VALUE, label: t('flows.preset.custom'), sublabel: t('flows.preset.customSub') },
  ]

  return (
    <div className="space-y-6">
      {/* Flow List */}
      <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wide">
            {t('flows.header', { count: flows.length })}
          </h3>
          <button
            onClick={() => { resetForm(); setShowCreateModal(true) }}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={14} />
            {t('flows.createFlow')}
          </button>
        </div>

        {flows.length === 0 ? (
          <div className="text-center py-8">
            <Clock size={32} className="mx-auto text-gray-600 mb-3" />
            <p className="text-gray-500 text-sm">{t('flows.empty')}</p>
            <p className="text-gray-600 text-xs mt-1">
              {t('flows.emptyBefore')}<code className="text-emerald-400">cao schedule add &lt;file.md&gt;</code>
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {flows.map(f => (
              <div key={f.name} className="bg-gray-900/50 border border-gray-700/30 rounded-lg">
                {/* Row header */}
                <div
                  className="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-800/50 transition-colors"
                  onClick={() => setExpanded(expanded === f.name ? null : f.name)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Clock size={14} className="text-gray-400 shrink-0" />
                    <span className="text-sm text-gray-200 font-medium truncate">{f.name}</span>
                    <span className="text-xs text-gray-500 shrink-0" title={f.schedule}>
                      {cronToLabel(f.schedule)}
                    </span>
                    <span className="text-xs text-gray-500 shrink-0">{f.agent_profile}</span>
                    {f.provider && (
                      <span className="text-xs text-gray-600 shrink-0">{f.provider}</span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${f.enabled ? 'bg-emerald-900/50 text-emerald-400' : 'bg-gray-700 text-gray-400'}`}>
                      {f.enabled ? t('flows.state.enabled') : t('flows.state.disabled')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    {/* Toggle enable/disable */}
                    <button
                      onClick={e => { e.stopPropagation(); handleToggle(f) }}
                      disabled={togglingFlow === f.name}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        f.enabled ? 'bg-emerald-600' : 'bg-gray-600'
                      } ${togglingFlow === f.name ? 'opacity-50' : ''}`}
                      title={f.enabled ? t('flows.disableTitle') : t('flows.enableTitle')}
                    >
                      {togglingFlow === f.name ? (
                        <Loader2 size={12} className="absolute left-1/2 -translate-x-1/2 animate-spin text-white" />
                      ) : (
                        <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                          f.enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`} />
                      )}
                    </button>

                    {/* Run Now */}
                    <button
                      onClick={e => { e.stopPropagation(); handleRun(f) }}
                      disabled={runningFlow === f.name}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg transition-colors"
                      title={t('flows.runNowTitle')}
                    >
                      {runningFlow === f.name ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Play size={12} />
                      )}
                      {runningFlow === f.name ? t('flows.running') : t('flows.runNow')}
                    </button>

                    {/* Delete */}
                    <button
                      onClick={e => { e.stopPropagation(); setPendingDelete(f) }}
                      className="p-1.5 text-gray-500 hover:text-red-400 transition-colors rounded-sm"
                      title={t('flows.deleteTitle')}
                    >
                      <Trash2 size={14} />
                    </button>

                    {/* Expand chevron */}
                    {expanded === f.name ? (
                      <ChevronDown size={14} className="text-gray-500" />
                    ) : (
                      <ChevronRight size={14} className="text-gray-500" />
                    )}
                  </div>
                </div>

                {/* Expanded details */}
                {expanded === f.name && (
                  <div className="px-3 pb-3 text-xs text-gray-400 space-y-3 border-t border-gray-700/30 pt-3">
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                      <div>{t('flows.detail.schedule')} <span className="text-gray-300 font-mono">{f.schedule}</span></div>
                      <div>{t('flows.detail.provider')} <span className="text-gray-300">{f.provider || t('flows.detail.default')}</span></div>
                      <div>{t('flows.detail.profile')} <span className="text-gray-300">{f.agent_profile}</span></div>
                      <div>{t('flows.detail.lastRun')} <span className="text-gray-300">{f.last_run ? new Date(f.last_run).toLocaleString() : t('flows.detail.never')}</span></div>
                      <div>{t('flows.detail.nextRun')} <span className="text-gray-300">{f.next_run ? new Date(f.next_run).toLocaleString() : t('flows.detail.na')}</span></div>
                      {f.file_path && (
                        <div className="col-span-2">{t('flows.detail.file')} <span className="text-gray-300 font-mono">{f.file_path}</span></div>
                      )}
                    </div>
                    {f.prompt_template && (
                      <div>
                        <div className="text-[11px] text-gray-500 uppercase tracking-wider mb-1.5">{t('flows.detail.prompt')}</div>
                        <div className="bg-gray-950/60 border border-gray-700/30 rounded-lg p-3 text-sm text-gray-300 font-mono whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                          {f.prompt_template}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Flow Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setShowCreateModal(false)} />
          <div className="relative bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl shadow-black/50 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            {/* Modal header */}
            <div className="flex items-center justify-between p-5 border-b border-gray-700/50">
              <div>
                <h3 className="text-base font-semibold text-gray-200">{t('flows.createFlow')}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {t('flows.modal.createDesc')}
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-gray-500 hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-700/50"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('flows.modal.name')}</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="my-daily-review"
                  className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('flows.modal.schedule')}</label>
                <CustomSelect
                  value={scheduleMode === 'custom' ? CUSTOM_CRON_VALUE : schedule}
                  onChange={val => {
                    if (val === CUSTOM_CRON_VALUE) {
                      setScheduleMode('custom')
                      setSchedule('')
                    } else {
                      setScheduleMode('preset')
                      setSchedule(val)
                    }
                  }}
                  placeholder={t('flows.modal.pickSchedule')}
                  options={scheduleSelectOptions}
                />
                {scheduleMode === 'custom' && (
                  <input
                    type="text"
                    value={schedule}
                    onChange={e => setSchedule(e.target.value)}
                    placeholder="*/30 * * * *"
                    className="w-full mt-2 bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 font-mono focus:border-emerald-500 focus:outline-hidden"
                    autoFocus
                  />
                )}
                {schedule && (
                  <p className="text-[11px] text-emerald-500/70 mt-1.5">
                    {cronToLabel(schedule)}{scheduleMode === 'custom' && schedule ? ` — ${schedule}` : ''}
                  </p>
                )}
              </div>

              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">{t('flows.modal.agentProfile')}</label>
                  {profiles.length > 0 ? (
                    <CustomSelect
                      value={agentProfile}
                      onChange={setAgentProfile}
                      placeholder={t('flows.modal.selectProfile')}
                      options={profiles.map(p => ({
                        value: p.name,
                        label: p.name,
                        sublabel: p.description || undefined,
                      }))}
                    />
                  ) : (
                    <input
                      type="text"
                      value={agentProfile}
                      onChange={e => setAgentProfile(e.target.value)}
                      placeholder={t('flows.modal.profilePlaceholder')}
                      className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 focus:border-emerald-500 focus:outline-hidden"
                    />
                  )}
                </div>
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">{t('flows.modal.provider')}</label>
                  <CustomSelect
                    value={provider}
                    onChange={setProvider}
                    placeholder={t('flows.modal.providerDefault')}
                    options={providers.map(p => ({
                      value: p.name,
                      label: p.name.replace(/_/g, ' '),
                      sublabel: !p.installed ? t('flows.modal.notInstalled') : undefined,
                      disabled: !p.installed,
                    }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1">{t('flows.modal.prompt')}</label>
                <textarea
                  value={promptTemplate}
                  onChange={e => setPromptTemplate(e.target.value)}
                  placeholder={t('flows.modal.promptPlaceholder')}
                  rows={5}
                  className="w-full bg-gray-900 border border-gray-700 text-gray-200 text-sm rounded-lg px-3 py-2.5 font-mono focus:border-emerald-500 focus:outline-hidden resize-y"
                />
              </div>
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-end gap-3 p-5 border-t border-gray-700/50">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleCreate}
                disabled={!name.trim() || !schedule.trim() || !agentProfile.trim() || !promptTemplate.trim() || creating}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                {creating ? t('flows.modal.creating') : t('flows.createFlow')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={!!pendingDelete}
        title={t('flows.modal.deleteTitle')}
        message={t('flows.modal.deleteMessage')}
        details={pendingDelete ? [
          { label: t('flows.modal.labelName'), value: pendingDelete.name },
          { label: t('flows.modal.labelSchedule'), value: pendingDelete.schedule },
          { label: t('flows.modal.labelProfile'), value: pendingDelete.agent_profile },
          { label: t('flows.modal.labelProvider'), value: pendingDelete.provider || t('flows.detail.default') },
        ] : []}
        confirmLabel={t('flows.modal.deleteConfirm')}
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
