import { useEffect, useId, useRef, type ReactNode } from 'react'
import { personById } from '../people'
import { severityTone, statusTone } from '../format'
import type { IncidentStatus, Severity } from '../types'

export function Badge({
  tone,
  children,
}: {
  tone: 'red' | 'amber' | 'blue' | 'green' | 'gray'
  children: ReactNode
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={severityTone(severity)}>{severity}</Badge>
}

export function StatusBadge({ status }: { status: IncidentStatus }) {
  return <Badge tone={statusTone(status)}>{status}</Badge>
}

export function OwnerChip({ ownerId }: { ownerId: string }) {
  const person = personById(ownerId)
  return (
    <span className="owner-chip">
      <span className="avatar" aria-hidden="true">
        {person.initials}
      </span>
      <span>{person.name}</span>
    </span>
  )
}

export function Dialog({
  title,
  children,
  confirmLabel,
  confirmTone = 'primary',
  onConfirm,
  onClose,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  confirmTone?: 'primary' | 'error'
  onConfirm: () => void
  onClose: () => void
}) {
  const titleId = useId()
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    confirmRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        {children}
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${confirmTone === 'error' ? 'btn-error' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export interface ToastItem {
  id: string
  title: string
  detail: string
}

export function ToastStack({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div className="toast" key={toast.id}>
          <strong>{toast.title}</strong>
          <span>{toast.detail}</span>
        </div>
      ))}
    </div>
  )
}
