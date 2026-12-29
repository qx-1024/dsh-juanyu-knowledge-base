import React, { useRef } from 'react';

/**
 * Shared modal backdrop for every knowledge-base dialog.
 * All pointer/click events are contained here. Backdrop dismissal happens on
 * click (after pointerup), never on pointerdown, so dismissing a dialog can
 * never turn the same gesture into a click on a control behind it.
 */
export function ModalShell({ label, className, onDismiss, children }) {
  const downOnBackdrop = useRef(false);

  function block(event) { event.stopPropagation(); }
  function rememberDown(event) {
    event.stopPropagation();
    downOnBackdrop.current = event.target === event.currentTarget;
  }
  function handleClick(event) {
    event.stopPropagation();
    const startedOnBackdrop = downOnBackdrop.current && event.target === event.currentTarget;
    downOnBackdrop.current = false;
    if (startedOnBackdrop && typeof onDismiss === 'function') onDismiss();
  }

  return (
    <div
      className={'kb-overlay' + (className ? ' ' + className : '')}
      role="dialog" aria-modal="true" aria-label={label}
      onPointerDown={rememberDown}
      onPointerUp={block}
      onMouseDown={rememberDown}
      onMouseUp={block}
      onClick={handleClick}
      onDoubleClick={block}
      onContextMenu={block}
    >
      {children}
    </div>
  );
}

