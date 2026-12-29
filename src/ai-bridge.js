// DSH 客户端桥接：发现当前会话与输入框，使用官方草稿初始化接口，只预填草稿、不发送。
export function getCurrentSessionId(ctx) {
  try {
    const adapter = ctx && ctx.uiSession && ctx.uiSession.adapter;
    const current = adapter && adapter.current;
    if (!current || typeof current.getSnapshot !== 'function') return null;
    const snap = current.getSnapshot();
    return snap && typeof snap.key === 'string' && snap.key ? snap.key : null;
  } catch (_err) { return null; }
}

export function getCurrentInput(ctx) {
  const sessionId = getCurrentSessionId(ctx);
  if (!sessionId) return null;
  try {
    const sessions = ctx && ctx.sessions;
    const conversation = ctx && ctx.conversation;
    if (!sessions || typeof sessions.binding !== 'function' || !conversation || !conversation.input || typeof conversation.input.for !== 'function') return null;
    const binding = sessions.binding(sessionId);
    if (!binding || !binding.ctx) return null;
    const input = conversation.input.for(binding.ctx);
    if (!input) return null;
    return { sessionId: sessionId, binding: binding, input: input };
  } catch (_err) { return null; }
}

export function resolveCurrentWorkspaceId(ctx) {
  const sessionId = getCurrentSessionId(ctx);
  if (!sessionId) return null;
  try {
    const list = ctx && ctx.workspaces && ctx.workspaces.list && ctx.workspaces.list.getSnapshot();
    const items = (list && list.items) || [];
    for (const item of items) {
      if (item && Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId)) return item.workspaceId || null;
    }
  } catch (_err) { /* fall through */ }
  return null;
}

export function aiBridgeAvailable(ctx) {
  return !!(ctx && ctx.conversation && ctx.conversation.input && typeof ctx.conversation.input.for === 'function' && typeof ctx.conversation.input.requestDraftInitialization === 'function' && ctx.sessions && typeof ctx.sessions.binding === 'function' && ctx.uiSession && ctx.layout && typeof ctx.layout.selectPanel === 'function');
}

export function inspectCurrentDraft(ctx) {
  if (!aiBridgeAvailable(ctx)) {
    return { available: false, hasCurrent: false, hasDraft: false, draftLength: 0, phase: null, busy: false, reason: '当前 DSH 版本没有提供会话草稿接口。' };
  }
  const cur = getCurrentInput(ctx);
  if (!cur) {
    return { available: true, hasCurrent: false, hasDraft: false, draftLength: 0, phase: null, busy: false, reason: '当前没有可用的对话会话，可以改为新建对话。' };
  }
  let snap = null;
  try { snap = cur.input.state && cur.input.state.getSnapshot ? cur.input.state.getSnapshot() : null; } catch (_err) { snap = null; }
  const draft = snap && typeof snap.draft === 'string' ? snap.draft : '';
  const phase = snap && snap.phase ? snap.phase : 'plain';
  const busy = ['adjudicating', 'claimed', 'submitting', 'sending'].includes(phase);
  return {
    available: true,
    hasCurrent: true,
    sessionId: cur.sessionId,
    hasDraft: draft.length > 0,
    draftLength: Array.from(draft).length,
    draftPreview: draft.slice(0, 90),
    phase: phase,
    busy: busy,
    reason: busy ? '当前对话正在处理消息，暂时不能写入草稿。' : null,
  };
}

function assertPrompt(prompt) {
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('提示词为空，请先输入要分析的内容或要求。');
}

function draftInitError(result) {
  if (result === 'blocked') return new Error('会话正在处理消息或暂时不能写入，请等待完成后再试。');
  if (result === 'preserved') return new Error('现有草稿被保留，未写入新内容。请刷新草稿状态后重试。');
  return new Error('未能写入对话草稿，请稍后重试。');
}

/**
 * 把提示词写入当前会话或新会话的输入框。只调用 requestDraftInitialization，不调用 submit。
 * whenDraftExists: 'append' 保留已有草稿并追加段落（默认，避免覆盖用户内容）；'replace' 显式替换。
 */
export async function applyAiPrompt(ctx, options) {
  const opts = options || {};
  const prompt = opts.prompt;
  assertPrompt(prompt);
  if (!aiBridgeAvailable(ctx)) throw new Error('当前 DSH 版本不支持预填会话草稿，请升级 DSH 后重试。');
  const whenDraftExists = opts.whenDraftExists === 'replace' ? 'replace' : 'append';
  const target = opts.target === 'new' ? 'new' : 'current';
  if (target === 'current') {
    const cur = getCurrentInput(ctx);
    if (!cur) throw new Error('当前没有可用的对话会话，请选择“新对话”。');
    let result;
    try { result = ctx.conversation.input.requestDraftInitialization(cur.binding, { prompt: prompt, whenDraftExists: whenDraftExists }); } catch (err) { throw new Error('无法写入当前对话：' + ((err && err.message) || String(err))); }
    if (result !== 'applied') throw draftInitError(result);
    ctx.layout.selectPanel(null);
    return { mode: 'current', sessionId: cur.sessionId, whenDraftExists: whenDraftExists };
  }
  const workspaceId = resolveCurrentWorkspaceId(ctx);
  const initialize = function (sessionId) {
    const binding = ctx.sessions.binding(sessionId);
    if (!binding || !binding.ctx) throw new Error('无法找到新对话的输入会话。');
    const result = ctx.conversation.input.requestDraftInitialization(binding, { prompt: prompt, whenDraftExists: whenDraftExists });
    if (result !== 'applied') throw draftInitError(result);
  };
  if (workspaceId && ctx.uiWorkspace && typeof ctx.uiWorkspace.openWorkspace === 'function') {
    let preparedSessionId = null;
    await ctx.uiWorkspace.openWorkspace(workspaceId, function (sessionId) {
      initialize(sessionId);
      preparedSessionId = sessionId;
    });
    if (!preparedSessionId) throw new Error('写入被新的导航操作中止了，请重试。');
    ctx.layout.selectPanel(null);
    return { mode: 'new', sessionId: preparedSessionId, whenDraftExists: whenDraftExists };
  }
  if (!ctx.uiWorkspace || typeof ctx.uiWorkspace.startSession !== 'function') throw new Error('当前 DSH 版本不支持新建带草稿的对话。');
  ctx.uiWorkspace.startSession(undefined, { prompt: prompt, whenDraftExists: whenDraftExists });
  ctx.layout.selectPanel(null);
  return { mode: 'new', sessionId: null, whenDraftExists: whenDraftExists, deferred: true };
}

export function focusCurrentInput(ctx) {
  try {
    const cur = getCurrentInput(ctx);
    if (cur && cur.input && typeof cur.input.focus === 'function') cur.input.focus();
  } catch (_err) { /* focus is best-effort */ }
}
