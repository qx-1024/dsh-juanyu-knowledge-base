import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';

export function folderPathLabel(path, rootLabel) {
  return path ? String(path).replace(/\//g, ' / ') : (rootLabel || '根目录');
}

/**
 * Custom folder picker. A native select popup is painted by the operating
 * system and ignores the panel theme, so this listbox is rendered in the
 * panel itself. The popup is fixed to the viewport (the modal backdrop is its
 * containing block), which lets it float above the modal instead of being
 * clipped by the dialog body. Keyboard: arrows move, Enter/Space choose,
 * Esc closes only the picker, Tab closes it and returns to the trigger.
 */
export function FolderSelect({ label = '保存到', value, options, onChange, disabled = false, rootLabel = '根目录' }) {
  const list = Array.isArray(options) ? options : [];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [menuBox, setMenuBox] = useState(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const uid = useId().replace(/:/g, '');
  const labelId = 'kb-folder-label-' + uid;
  const valueId = 'kb-folder-value-' + uid;
  const listId = 'kb-folder-list-' + uid;
  const selectedIndex = Math.max(0, list.findIndex(function (item) { return item.path === value; }));
  const selected = list[selectedIndex] || { path: '', name: '根目录', count: 0 };
  const selectedLabel = folderPathLabel(selected.path, rootLabel);

  function openMenu() {
    if (disabled || list.length === 0) return;
    setActive(selectedIndex);
    setOpen(true);
  }
  function closeMenu(refocus) {
    setOpen(false);
    if (refocus && triggerRef.current) triggerRef.current.focus();
  }
  function choose(index) {
    const option = list[index];
    if (option) onChange(option.path);
    closeMenu(true);
  }
  function moveActive(delta, absolute) {
    if (!list.length) return;
    setActive(function (current) {
      if (absolute != null) return ((absolute % list.length) + list.length) % list.length;
      return (current + delta + list.length) % list.length;
    });
  }
  function toggle() {
    if (disabled) return;
    if (open) closeMenu(false); else openMenu();
  }

  useEffect(function () {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  // While open: outside presses close the picker without closing the modal;
  // viewport resizes or scrolls elsewhere close it so a fixed popup never
  // drifts away from its trigger. Scrolling inside the menu itself is fine.
  useEffect(function () {
    if (!open) return undefined;
    function onDocPointerDown(event) {
      const wrap = wrapRef.current;
      if (wrap && !wrap.contains(event.target)) setOpen(false);
    }
    function onViewportChange(event) {
      const wrap = wrapRef.current;
      if (event && event.type === 'scroll' && wrap && event.target instanceof Node && wrap.contains(event.target)) return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', onDocPointerDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return function () {
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open]);

  // The modal backdrop is transformed, so fixed coordinates resolve against
  // the overlay rather than the window. Subtract the overlay origin.
  useLayoutEffect(function () {
    if (!open) { setMenuBox(null); return; }
    const trigger = triggerRef.current;
    if (!trigger) return;
    const overlay = trigger.closest('.kb-overlay');
    const base = overlay ? overlay.getBoundingClientRect() : { left: 0, top: 0 };
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;
    const desired = Math.min(312, Math.max(58, list.length * 44 + 14));
    const below = vh - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const useAbove = below < Math.min(desired, 180) && above > below;
    const room = Math.max(0, useAbove ? above : below);
    const maxHeight = Math.min(312, Math.max(48, room));
    const height = Math.min(desired, maxHeight);
    const top = useAbove ? Math.max(margin, rect.top - gap - height) : rect.bottom + gap;
    const width = Math.min(rect.width, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - margin - width));
    setMenuBox({ left: left - base.left, top: top - base.top, width: width, maxHeight: maxHeight });
  }, [open, list.length]);

  useEffect(function () {
    if (!open || !menuBox) return;
    const node = optionRefs.current[Math.min(active, Math.max(0, list.length - 1))];
    if (node && typeof node.focus === 'function') {
      try { node.focus({ preventScroll: true }); } catch (_error) { node.focus(); }
    }
  }, [open, menuBox, active, list.length]);

  function onTriggerKeyDown(event) {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openMenu();
      else moveActive(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active); else openMenu();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); closeMenu(true);
    }
  }
  function onOptionKeyDown(event) {
    if (event.key === 'ArrowDown') { event.preventDefault(); moveActive(1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); moveActive(-1); }
    else if (event.key === 'Home') { event.preventDefault(); moveActive(0, 0); }
    else if (event.key === 'End') { event.preventDefault(); moveActive(0, list.length - 1); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(true); }
    else if (event.key === 'Tab') { event.preventDefault(); closeMenu(true); }
  }

  return (
    <div className="kb-field">
      <span id={labelId}>{label}</span>
      <div className="kb-combo" ref={wrapRef}>
        <button type="button" ref={triggerRef} className={'kb-combo-trigger' + (open ? ' is-open' : '')}
          disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
          aria-labelledby={labelId + ' ' + valueId} onClick={toggle} onKeyDown={onTriggerKeyDown}>
          <span className="kb-combo-lead"><Icon name="folder" size={15} /></span>
          <span className="kb-combo-value" id={valueId}>{selectedLabel}</span>
          <Icon name="chevron" size={15} className="kb-combo-caret" />
        </button>
        {open && menuBox && (
          <div className="kb-combo-menu" id={listId} role="listbox" aria-labelledby={labelId}
            style={{ left: menuBox.left + 'px', top: menuBox.top + 'px', width: menuBox.width + 'px', maxHeight: menuBox.maxHeight + 'px' }}>
            {list.map(function (item, index) {
              const isSelected = item.path === selected.path;
              return (
                <button type="button" key={item.path || '__root'} role="option" tabIndex={-1}
                  ref={function (node) { optionRefs.current[index] = node; }}
                  aria-selected={isSelected}
                  className={'kb-combo-option' + (isSelected ? ' is-selected' : '')}
                  onClick={function () { choose(index); }} onKeyDown={onOptionKeyDown}>
                  <span className="kb-combo-option-ico"><Icon name={item.path ? 'folder' : 'book'} size={15} /></span>
                  <span className="kb-combo-option-text">{folderPathLabel(item.path, rootLabel)}</span>
                  {item.count > 0 && <span className="kb-combo-option-count">{item.count} 篇</span>}
                  {isSelected && <span className="kb-combo-option-check"><Icon name="check" size={14} /></span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
