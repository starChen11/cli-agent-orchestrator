// DeleteRunButton — explicit run deletion (#504 / U8, FR-11). A destructive
// action gated behind the reused ConfirmModal, invoking the U7 DELETE endpoint.
// On success it refreshes the run list, clears the selected run, and notifies.
//
// DeleteRunDialog is the confirm on its own, opened by its caller: the run
// page's More menu closes before the dialog opens, so the dialog cannot live
// inside the menu.

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, type ApiError } from '../../api'
import { useStore } from '../../store'
import { ConfirmModal } from '../ConfirmModal'
import { useI18n } from '../../i18n'

interface DeleteRunButtonProps {
  runId: string
  workflowName: string
}

export interface DeleteRunDialogProps extends DeleteRunButtonProps {
  open: boolean
  onClose: () => void
}

export function DeleteRunDialog({ runId, workflowName, open, onClose }: DeleteRunDialogProps) {
  const { t } = useI18n()
  const [loading, setLoading] = useState(false)
  const showNotice = useStore(s => s.showWorkflowNotice)
  const fetchWorkflowRuns = useStore(s => s.fetchWorkflowRuns)
  const clearSelectedRun = useStore(s => s.clearSelectedRun)

  const handleConfirm = async () => {
    setLoading(true)
    try {
      await api.deleteWorkflowRun(runId)
      showNotice({ type: 'success', message: t('wf.deleteRun.deleted', { id: runId.slice(0, 8) }) })
      clearSelectedRun()
      await fetchWorkflowRuns()
      onClose()
    } catch (e) {
      const err = e as ApiError
      showNotice({ type: 'error', message: err?.detail || err?.message || t('wf.deleteRun.failed') })
    } finally {
      setLoading(false)
    }
  }

  return (
    <ConfirmModal
      open={open}
      title={t('wf.deleteRun.title')}
      message={t('wf.deleteRun.message')}
      details={[
        { label: t('wf.deleteRun.detailRun'), value: runId },
        { label: t('wf.deleteRun.detailWorkflow'), value: workflowName },
      ]}
      confirmLabel={t('wf.deleteRun.confirm')}
      variant="danger"
      loading={loading}
      onConfirm={handleConfirm}
      onCancel={onClose}
    />
  )
}

export function DeleteRunButton({ runId, workflowName }: DeleteRunButtonProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('wf.deleteRun.aria')}
        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-300 bg-red-950/40 hover:bg-red-900/50 rounded-lg transition-colors focus:outline-hidden focus:ring-2 focus:ring-red-500"
      >
        <Trash2 size={14} aria-hidden="true" />
        {t('wf.deleteRun.button')}
      </button>
      <DeleteRunDialog runId={runId} workflowName={workflowName} open={open} onClose={() => setOpen(false)} />
    </>
  )
}
