// DeleteWorkflowButton: delete a stored workflow (DELETE /workflows/{name}).
// The confirm button stays disabled until the exact workflow name is typed.

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, type ApiError } from '../../api'
import { useStore } from '../../store'
import { ConfirmModal } from '../ConfirmModal'
import { useI18n } from '../../i18n'

interface DeleteWorkflowButtonProps {
  name: string
  /** Called after the delete succeeds, so the caller can refresh its list. */
  onDeleted?: (name: string) => void
}

export function DeleteWorkflowButton({ name, onDeleted }: DeleteWorkflowButtonProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const showNotice = useStore(s => s.showWorkflowNotice)

  const handleConfirm = async () => {
    if (loading) return
    setLoading(true)
    try {
      await api.deleteWorkflow(name)
      showNotice({ type: 'success', message: t('wf.delete.deleted', { name }) })
      setOpen(false)
      onDeleted?.(name)
    } catch (e) {
      const err = e as ApiError
      showNotice({ type: 'error', message: err?.detail || err?.message || t('wf.delete.failed') })
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('wf.delete.aria', { name })}
        className="inline-flex items-center gap-1 rounded-lg border border-red-900/60 px-2 py-1 text-xs text-red-300 hover:bg-red-950/40"
      >
        <Trash2 size={13} aria-hidden="true" /> {t('wf.delete.button')}
      </button>
      <ConfirmModal
        open={open}
        title={t('wf.delete.title')}
        message={t('wf.delete.message')}
        details={[{ label: t('wf.delete.detailWorkflow'), value: name }]}
        confirmLabel={t('wf.delete.confirm')}
        variant="danger"
        loading={loading}
        confirmationText={name}
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
