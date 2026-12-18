import { Dialog } from '@base-ui/react/dialog';

export function ReviewDialog({open, onClose, title, children}) {
  return <Dialog.Root open={open} onOpenChange={value => { if (!value) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="review-shade"/>
      <Dialog.Popup className="review-sheet">
        <Dialog.Title>{title}</Dialog.Title>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

export default function ConfirmModal({modal, onClose}) {
  if (!modal) return null;
  const {title, message, confirmLabel = 'Confirm', danger, onConfirm} = modal;
  return <ReviewDialog open onClose={onClose} title={title}>
    <Dialog.Description>{message}</Dialog.Description>
    <div className="review-actions">
      <Dialog.Close className="action-btn">Cancel</Dialog.Close>
      <button className="submit-btn" data-danger={danger} onClick={() => { onClose(); onConfirm(); }}>{confirmLabel}</button>
    </div>
  </ReviewDialog>;
}
