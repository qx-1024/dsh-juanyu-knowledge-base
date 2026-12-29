import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';

export function AiSelectionBar({ selection, onAsk, onAdd, onDismiss }) {
  const barRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(function () {
    const el = barRef.current;
    if (!el || !selection || !selection.rect) return;
    const r = selection.rect;
    const w = el.offsetWidth || 120;
    const h = el.offsetHeight || 42;
    const host = el.offsetParent || el.closest('.kb-root');
    const hostRect = host ? host.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth || 1280, bottom: window.innerHeight || 800 };
    const minLeft = hostRect.left + 8;
    const maxLeft = hostRect.right - w - 8;
    const minTop = hostRect.top + 8;
    const maxTop = hostRect.bottom - h - 8;
    let left = r.left + r.width / 2 - w / 2;
    let top = r.top - h - 10;
    if (top < minTop) top = Math.min(maxTop, r.bottom + 10);
    left = Math.max(minLeft, Math.min(left, Math.max(minLeft, maxLeft)));
    top = Math.max(minTop, Math.min(top, Math.max(minTop, maxTop)));
    setPos({ left: Math.round(left - hostRect.left), top: Math.round(top - hostRect.top) });
  }, [selection && selection.text, selection && selection.rect && selection.rect.top, selection && selection.rect && selection.rect.left, selection && selection.rect && selection.rect.width]);

  useEffect(function () {
    function onDown(event) { if (barRef.current && !barRef.current.contains(event.target)) onDismiss(); }
    function onKey(event) { if (event.key === 'Escape') onDismiss(); }
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return function () {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onDismiss]);

  if (!selection) return null;
  const style = pos ? { left: pos.left + 'px', top: pos.top + 'px', visibility: 'visible' } : { left: 0, top: 0, visibility: 'hidden' };
  return (
    <div
      className="kb-ai-bar"
      ref={barRef}
      role="toolbar"
      aria-label="选区操作"
      style={style}
      onMouseDown={function (e) { e.preventDefault(); e.stopPropagation(); }}
    >
      <button
        type="button"
        className="kb-ai-bar-btn"
        title="用 AI 分析选中的文字（填入对话草稿，不自动发送）"
        aria-label="用 AI 分析选中的文字"
        onMouseDown={function (e) { e.preventDefault(); e.stopPropagation(); }}
        onClick={function (e) { e.preventDefault(); e.stopPropagation(); onAsk(); }}
      >
        <Icon name="sparkles" size={15} /><span>问 AI</span>
      </button>
      {onAdd && (
        <button
          type="button"
          className="kb-ai-bar-btn kb-ai-bar-add"
          title="把选中的文字加入资料篮，稍后和其他文档一起分析"
          aria-label="把选中的文字加入资料篮"
          onMouseDown={function (e) { e.preventDefault(); e.stopPropagation(); }}
          onClick={function (e) { e.preventDefault(); e.stopPropagation(); onAdd(); }}
        >
          <Icon name="plus" size={14} /><span>加入资料篮</span>
        </button>
      )}
    </div>
  );
}

export default AiSelectionBar;
