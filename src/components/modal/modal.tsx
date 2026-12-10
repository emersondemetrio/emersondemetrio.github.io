import { useEffect, useId, useRef } from "react";

type ModalProps = {
  title: string;
  visible: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  /** Wider box for big previews. */
  wide?: boolean;
};

/**
 * DaisyUI modal. With `onClose`, it also closes on Escape and on a click
 * outside the box, and moves keyboard focus into the box when it opens.
 */
export const Modal = ({ title, visible, onClose, children, wide = false }: ModalProps) => {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closable = !!onClose;

  // Focus moves in only when the modal opens, not on every re-render.
  useEffect(() => {
    if (visible) boxRef.current?.focus();
  }, [visible]);

  useEffect(() => {
    if (!visible || !closable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, closable]);

  return (
    <dialog
      className={visible ? "modal modal-open" : "modal"}
      aria-labelledby={titleId}
      aria-modal="true"
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className={`modal-box w-full max-w-full mx-4 outline-none ${
          wide ? "sm:max-w-2xl md:max-w-4xl lg:max-w-5xl" : "sm:max-w-lg md:max-w-2xl lg:max-w-4xl"
        }`}
      >
        <h3 id={titleId} className="font-bold text-lg">{title}</h3>
        {children}
        {onClose && (
          <div className="modal-action">
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
          </div>
        )}
      </div>
      {onClose && (
        <button type="button" className="modal-backdrop" aria-label="Close" onClick={onClose} />
      )}
    </dialog>
  );
};
