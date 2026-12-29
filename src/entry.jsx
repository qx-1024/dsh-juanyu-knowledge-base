import React from 'react';
import { KnowledgeBaseApp } from './app.jsx';

const PANEL_ID = 'knowledge-base';

class KbErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error: error || new Error('未知渲染错误') };
  }

  componentDidCatch(error, info) {
    try { console.error('[knowledge-base] panel crashed', error, info); } catch (_err) { /* ignore */ }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const error = this.state.error;
    return (
      <div className="kb-crash" role="alert" style={{ padding: '32px', fontFamily: 'system-ui, sans-serif', color: '#3a2c20', background: '#fffaf2', height: '100%', overflow: 'auto', boxSizing: 'border-box' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: '20px' }}>卷屿面板遇到了一个错误</h2>
        <p style={{ margin: '0 0 16px', color: '#6b5b4a' }}>请重新加载页面后再试；如果仍然出现，请把下面的错误信息反馈给维护者。</p>
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#fff', border: '1px solid #e5dccd', borderRadius: '12px', padding: '14px', fontSize: '12px', lineHeight: 1.6 }}>{String(error && (error.stack || error.message) || error)}</pre>
      </div>
    );
  }
}

export const inject = ['connection', 'slots', 'conversation', 'sessions', 'uiSession', 'uiWorkspace', 'layout', 'workspaces'];

function PanelIcon({ active, size = 20 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size, height: size, opacity: active ? 1 : 0.8, color: 'currentColor' }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.5 5.5c2.8-.7 5.2-.4 7.3 1.2v12c-2.1-1.6-4.5-1.9-7.3-1.2z" />
        <path d="M20.5 5.5c-2.8-.7-5.2-.4-7.3 1.2v12c2.1-1.6 4.5-1.9 7.3-1.2z" />
        <path d="M16.8 4.2l.55 1.35 1.35.55-1.35.55-.55 1.35-.55-1.35-1.35-.55 1.35-.55z" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function apply(ctx) {
  const Panel = function KnowledgeBasePanel() {
    return <KbErrorBoundary><KnowledgeBaseApp ctx={ctx} /></KbErrorBoundary>;
  };
  ctx.slots.inject('sidebar.panellist', function () {
    return ctx.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 6,
      label: function () { return '卷屿'; },
    }, PanelIcon);
  });
  ctx.slots.inject('main', function () {
    return ctx.slots.register({ name: 'main', key: PANEL_ID }, Panel);
  });
}

export default { inject, apply };
