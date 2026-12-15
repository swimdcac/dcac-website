import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import './Modal.css'

interface Props {
  open: boolean
  /** Called however the dialog closes: the ✕, Escape, or a click on the backdrop. */
  onClose: () => void
  /** id of the heading inside `head` that names the dialog. */
  labelledBy: string
  /** Shown beside the close button. */
  head: ComponentChildren
  children?: ComponentChildren
  className?: string
}

/** A native modal <dialog>, opened and closed by the `open` prop. */
export function Modal({ open, onClose, labelledBy, head, children, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    else if (!open && el.open) el.close()
    // showModal() blocks interaction but not scrolling, so pin the page ourselves.
    document.body.classList.toggle('modal-open', open)
    return () => document.body.classList.remove('modal-open')
  }, [open])

  return (
    <dialog
      className={className ? `modal ${className}` : 'modal'}
      ref={ref}
      onClose={onClose}
      // The dialog box is the backdrop; the padded inner div swallows content clicks.
      onClick={e => { if (e.target === ref.current) ref.current?.close() }}
      aria-labelledby={labelledBy}
    >
      {open && (
        <div className="modal-inner">
          <div className="modal-head">
            <div>{head}</div>
            <button className="modal-x" type="button" onClick={() => ref.current?.close()} aria-label="Close">
              ✕
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
