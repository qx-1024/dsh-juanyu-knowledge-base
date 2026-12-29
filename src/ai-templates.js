// AI 分析模板库：系统预设可覆盖，自定义模板与覆盖保存在浏览器本地。
import { AI_PRESETS } from './ai-prompt.js';

export const AI_TEMPLATE_STORAGE_KEY = 'kb.aiTemplates.v1';
export const AI_TEMPLATE_LIMITS = { custom: 20, name: 40, description: 100, instruction: 4000 };

const SYSTEM_DESCRIPTIONS = {
  analyze: '提炼要点、解释概念，并提出值得继续追问的问题。',
  summary: '用要点与结论快速概括材料。',
  critique: '查找逻辑漏洞、遗漏、矛盾与需要核实的说法。',
  actions: '把内容变成带优先级的可执行清单。',
  compare: '比较多份资料的共识、差异与冲突，并标注依据。',
};

const COMPARE_INSTRUCTION = [
  '请对比这些资料，不要急着下结论。',
  '1. 先用一小段分别概括每份资料的核心观点与用途，并标注资料编号。',
  '2. 再按主要主题列出它们的共识、差异和直接冲突；每条都注明来自哪份资料，引用时区分事实、观点与推测。',
  '3. 指出资料之间在覆盖范围、时间或前提上的不一致，特别留意彼此矛盾的说法。',
  '4. 如果资料不足以判断，请明确说明缺什么；最后给出综合结论、适用场景与值得继续核实的行动清单。',
].join('\n');

export const SYSTEM_AI_TEMPLATES = [
  ...AI_PRESETS.map(function (p) {
    return { id: p.id, name: p.label, description: SYSTEM_DESCRIPTIONS[p.id] || '', instruction: p.instruction, system: true };
  }),
  { id: 'compare', name: '对比分析', description: SYSTEM_DESCRIPTIONS.compare, instruction: COMPARE_INSTRUCTION, system: true },
];

export const AI_TEMPLATE_VARIABLES = [
  { name: 'title', label: '单篇标题；多篇时为“共 N 篇资料”' },
  { name: 'titleList', label: '全部资料的标题，用顿号分隔' },
  { name: 'path', label: '单篇路径；多篇时为来源数量说明' },
  { name: 'format', label: '资料格式；多篇时为“多篇资料”' },
  { name: 'scope', label: '范围；多篇资料为“多篇资料”' },
  { name: 'kind', label: '文件类型' },
  { name: 'count', label: '资料份数' },
  { name: 'chars', label: '资料总字数（截断前）' },
  { name: 'sourceList', label: '带编号的来源清单' },
  { name: 'date', label: '今天（本地日期 YYYY-MM-DD）' },
];

function defaultStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_err) { return null; }
}

function cleanText(value, max, label, required) {
  const text = String(value == null ? '' : value).replace(/\r\n?/g, '\n').trim();
  if (required && !text) throw new Error(label + '不能为空。');
  if (Array.from(text).length > max) throw new Error(label + '最多 ' + max + ' 个字符。');
  return text;
}

export function makeTemplateId() {
  return 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function normalizeTemplateInput(raw) {
  const input = raw || {};
  return {
    name: cleanText(input.name, AI_TEMPLATE_LIMITS.name, '模板名称', true),
    description: cleanText(input.description, AI_TEMPLATE_LIMITS.description, '模板说明', false),
    instruction: cleanText(input.instruction, AI_TEMPLATE_LIMITS.instruction, '分析要求', true),
  };
}

function systemBase(id) {
  return SYSTEM_AI_TEMPLATES.find(function (t) { return t.id === id; }) || null;
}

function resolveTemplates(overrides, custom) {
  const system = SYSTEM_AI_TEMPLATES.map(function (base) {
    const o = overrides[base.id];
    if (!o) return { ...base, modified: false };
    return {
      id: base.id,
      name: o.name != null ? o.name : base.name,
      description: o.description != null ? o.description : base.description,
      instruction: o.instruction != null ? o.instruction : base.instruction,
      system: true,
      modified: true,
    };
  });
  const own = custom.map(function (t) {
    return { id: t.id, name: t.name, description: t.description, instruction: t.instruction, system: false, modified: false };
  });
  return system.concat(own);
}

export function makeTemplateStore(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const overrides = {};
  if (input.overrides && typeof input.overrides === 'object') {
    for (const base of SYSTEM_AI_TEMPLATES) {
      const o = input.overrides[base.id];
      if (!o || typeof o !== 'object') continue;
      try {
        const merged = normalizeTemplateInput({
          name: o.name != null ? o.name : base.name,
          description: o.description != null ? o.description : base.description,
          instruction: o.instruction != null ? o.instruction : base.instruction,
        });
        if (merged.name !== base.name || merged.description !== base.description || merged.instruction !== base.instruction) {
          overrides[base.id] = merged;
        }
      } catch (_err) { /* ignore corrupted override */ }
    }
  }
  const custom = [];
  if (Array.isArray(input.custom)) {
    for (const item of input.custom) {
      if (custom.length >= AI_TEMPLATE_LIMITS.custom) break;
      if (!item || typeof item !== 'object') continue;
      try {
        const valid = normalizeTemplateInput(item);
        const id = typeof item.id === 'string' && /^tpl-[a-z0-9-]{3,40}$/i.test(item.id) ? item.id : makeTemplateId();
        if (custom.some(function (t) { return t.id === id; })) continue;
        custom.push({ id: id, ...valid });
      } catch (_err) { /* skip invalid custom template */ }
    }
  }
  return { overrides: overrides, custom: custom, templates: resolveTemplates(overrides, custom) };
}

export function loadAiTemplateStore(storage) {
  const s = storage || defaultStorage();
  if (!s) return makeTemplateStore(null);
  try {
    const text = s.getItem(AI_TEMPLATE_STORAGE_KEY);
    return makeTemplateStore(text ? JSON.parse(text) : null);
  } catch (_err) { return makeTemplateStore(null); }
}

export function saveAiTemplateStore(storage, state) {
  const s = storage || defaultStorage();
  if (!s) return false;
  try {
    s.setItem(AI_TEMPLATE_STORAGE_KEY, JSON.stringify({ version: 1, overrides: state.overrides || {}, custom: state.custom || [] }));
    return true;
  } catch (_err) { return false; }
}

export function getAiTemplate(state, id) {
  const list = state && state.templates ? state.templates : [];
  return list.find(function (t) { return t.id === id; }) || list.find(function (t) { return t.id === 'analyze'; }) || list[0] || SYSTEM_AI_TEMPLATES[0];
}

export function updateAiTemplate(state, id, patch) {
  const base = systemBase(id);
  if (base) {
    const prev = Object.assign({ id: base.id, name: base.name, description: base.description, instruction: base.instruction }, state.overrides[id] || {});
    const merged = Object.assign({}, prev, patch, { id: base.id });
    const valid = normalizeTemplateInput(merged);
    const overrides = { ...(state.overrides || {}) };
    const same = valid.name === base.name && valid.description === base.description && valid.instruction === base.instruction;
    if (same) delete overrides[id]; else overrides[id] = valid;
    return makeTemplateStore({ overrides: overrides, custom: state.custom || [] });
  }
  const current = (state.custom || []).find(function (t) { return t.id === id; });
  if (!current) throw new Error('这个模板已不存在，请刷新后重试。');
  if (patch && patch.id && patch.id !== id) throw new Error('不能修改模板 ID。');
  const valid = normalizeTemplateInput(Object.assign({}, current, patch, { id: current.id }));
  return makeTemplateStore({ overrides: state.overrides || {}, custom: (state.custom || []).map(function (t) { return t.id === id ? { id: t.id, ...valid } : t; }) });
}

export function resetAiTemplate(state, id) {
  if (!systemBase(id)) return state;
  const overrides = { ...(state.overrides || {}) };
  delete overrides[id];
  return makeTemplateStore({ overrides: overrides, custom: state.custom || [] });
}

export function resetAllSystemTemplates(state) {
  return makeTemplateStore({ overrides: {}, custom: state.custom || [] });
}

export function addCustomTemplate(state, input) {
  if ((state.custom || []).length >= AI_TEMPLATE_LIMITS.custom) throw new Error('最多保存 ' + AI_TEMPLATE_LIMITS.custom + ' 个自定义模板，请先删除不用的模板。');
  const valid = normalizeTemplateInput(input);
  let id = makeTemplateId();
  while (state.custom.some(function (t) { return t.id === id; })) id = makeTemplateId();
  return makeTemplateStore({ overrides: state.overrides || {}, custom: (state.custom || []).concat([{ id: id, ...valid }]) });
}

export function deleteCustomTemplate(state, id) {
  return makeTemplateStore({ overrides: state.overrides || {}, custom: (state.custom || []).filter(function (t) { return t.id !== id; }) });
}

export function renderAiTemplate(text, vars) {
  const map = vars || {};
  return String(text == null ? '' : text).replace(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g, function (whole, name) {
    return Object.prototype.hasOwnProperty.call(map, name) ? String(map[name] == null ? '' : map[name]) : whole;
  });
}
