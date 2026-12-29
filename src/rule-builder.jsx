import React from 'react';
import { Icon } from './icons.jsx';
import { FolderSelect } from './folder-select.jsx';
import { KIND_OPTIONS } from './util.js';

export const RULE_FIELD_DEFS = [
  { field: 'query', label: '关键词', hint: '空格分隔多个词，每个词都要命中' },
  { field: 'kind', label: '类型' },
  { field: 'tag', label: '标签' },
  { field: 'folder', label: '文件夹' },
];
export const RULE_MAX_DEPTH = 4;
export const RULE_MAX_CONDITIONS = 24;

function defaultForField(field) {
  if (field === 'kind') return 'markdown';
  return '';
}
function cleanField(field) {
  return RULE_FIELD_DEFS.some(function (f) { return f.field === field; }) ? field : 'query';
}

export function legacyCollectionRule(rule) {
  const children = [];
  if (rule && rule.query) children.push({ field: 'query', value: String(rule.query) });
  if (rule && rule.kind && rule.kind !== 'all') children.push({ field: 'kind', value: String(rule.kind) });
  if (rule && rule.tag) children.push({ field: 'tag', value: String(rule.tag) });
  if (rule && rule.folder) children.push({ field: 'folder', value: String(rule.folder) });
  return { op: 'and', children: children };
}

export function cloneRule(rule) {
  const op = rule && rule.op === 'or' ? 'or' : 'and';
  const children = rule && Array.isArray(rule.children) ? rule.children.map(function (child) {
    if (child && Array.isArray(child.children)) return cloneRule(child);
    return { field: cleanField(child && child.field), value: String(child && child.value != null ? child.value : '') };
  }) : [];
  return { op: op, children: children };
}

export function collectionRule(collection) {
  if (collection && collection.rule) return cloneRule(collection.rule);
  return legacyCollectionRule(collection || {});
}

export function countRuleConditions(rule) {
  if (!rule || !Array.isArray(rule.children)) return 0;
  return rule.children.reduce(function (count, child) {
    return count + (child && Array.isArray(child.children) ? countRuleConditions(child) : 1);
  }, 0);
}

function replaceAtPath(node, path, updater) {
  if (!path.length) return updater(node);
  const head = path[0];
  const children = node.children.slice();
  children[head] = replaceAtPath(node.children[head], path.slice(1), updater);
  return Object.assign({}, node, { children: children });
}

function conditionText(condition) {
  if (!condition) return '';
  if (condition.field === 'kind') {
    if (!condition.value || condition.value === 'all') return '';
    const option = KIND_OPTIONS.find(function (k) { return k.value === condition.value; });
    return option ? option.label : condition.value;
  }
  if (condition.field === 'tag') return condition.value ? '#' + String(condition.value).replace(/^#+/, '') : '';
  return String(condition.value || '');
}

export function ruleSummary(node) {
  if (!node) return '';
  if (Array.isArray(node.children)) {
    const parts = node.children.map(ruleSummary).filter(Boolean);
    return parts.join(node.op === 'or' ? ' 或 ' : ' 且 ');
  }
  if (node.field === 'kind') return conditionText(node);
  if (node.field === 'query') return conditionText(node) ? '关键词「' + conditionText(node) + '」' : '';
  if (node.field === 'tag') return conditionText(node) ? '标签「' + conditionText(node) + '」' : '';
  if (node.field === 'folder') return conditionText(node) ? '文件夹「' + conditionText(node) + '」' : '';
  return '';
}

function ruleParts(node) {
  if (!node) return [];
  if (Array.isArray(node.children)) return node.children.map(ruleParts).flat();
  return [node];
}

export function ruleChips(collection) {
  const rule = collectionRule(collection);
  const fields = { query: '关键词', kind: '类型', tag: '标签', folder: '文件夹' };
  function convert(node, indexPath) {
    if (node && Array.isArray(node.children)) {
      const nested = node.children.map(function (child, i) { return convert(child, indexPath.concat(i)); }).filter(Boolean);
      if (!nested.length) return null;
      return {
        key: 'g-' + indexPath.join('-'),
        label: node.op === 'or' ? '任一' : '全部',
        value: nested.map(function (chip) { return chip.label + ' ' + chip.value; }).join(node.op === 'or' ? ' 或 ' : ' 且 '),
        group: true,
      };
    }
    const value = conditionText(node);
    if (!value) return null;
    return { key: 'c-' + indexPath.join('-'), label: fields[node.field] || node.field, value: value };
  }
  if (rule.children.length && rule.children.every(function (child) { return !Array.isArray(child.children); })) {
    return rule.children.map(function (child, i) { return convert(child, [i]); }).filter(Boolean);
  }
  const nested = convert(rule, []);
  return nested ? [nested] : [];
}

export function RuleBuilder({ rule, onChange, directories }) {
  const root = cloneRule(rule);
  const totalConditions = countRuleConditions(root);
  const list = Array.isArray(directories) ? directories : [];

  function mutate(nodePath, updater) {
    onChange(replaceAtPath(cloneRule(root), nodePath, updater));
  }
  function removeAt(nodePath) {
    if (!nodePath.length) return;
    const parentPath = nodePath.slice(0, -1);
    const index = nodePath[nodePath.length - 1];
    mutate(parentPath, function (parent) {
      return Object.assign({}, parent, { children: parent.children.filter(function (_child, i) { return i !== index; }) });
    });
  }
  function addChild(nodePath, node) {
    mutate(nodePath, function (parent) { return Object.assign({}, parent, { children: parent.children.concat(node) }); });
  }

  function Group({ node, nodePath, nodeDepth }) {
    const isRoot = nodePath.length === 0;
    const atLimit = totalConditions >= RULE_MAX_CONDITIONS;
    const canAddGroup = nodeDepth < RULE_MAX_DEPTH && !atLimit;
    return (
      <div className={'kb-rule-group' + (node.op === 'or' ? ' is-or' : '')} data-op={node.op} style={{ marginLeft: nodePath.length ? 10 : 0 }}>
        <div className="kb-rule-group-head">
          <div className="kb-rule-op" role="group" aria-label="条件组合方式">
            <button type="button" className={node.op === 'and' ? 'is-on' : ''} aria-pressed={node.op === 'and'} onClick={function () { mutate(nodePath, function (group) { return Object.assign({}, group, { op: 'and' }); }); }}>全部满足</button>
            <button type="button" className={node.op === 'or' ? 'is-on' : ''} aria-pressed={node.op === 'or'} onClick={function () { mutate(nodePath, function (group) { return Object.assign({}, group, { op: 'or' }); }); }}>任一满足</button>
          </div>
          <span className="kb-rule-join">{node.op === 'or' ? 'OR · 任一条件成立即可' : 'AND · 全部条件都要成立'}</span>
          {!isRoot && <button type="button" className="kb-rule-remove-group" onClick={function () { removeAt(nodePath); }} title="移除这个分组"><Icon name="close" size={12} />移除分组</button>}
        </div>
        <div className="kb-rule-children">
          {node.children.map(function (child, index) {
            const childPath = nodePath.concat(index);
            if (child && Array.isArray(child.children)) {
              return <Group key={childPath.join('-')} node={child} nodePath={childPath} nodeDepth={nodeDepth + 1} />;
            }
            const def = RULE_FIELD_DEFS.find(function (f) { return f.field === child.field; }) || RULE_FIELD_DEFS[0];
            return (
              <div className="kb-rule-cond" key={childPath.join('-')}>
                <div className="kb-rule-cond-top">
                  <div className="kb-rule-fieldtabs" role="group" aria-label="筛选字段">
                    {RULE_FIELD_DEFS.map(function (fieldDef) {
                      return <button type="button" key={fieldDef.field} className={child.field === fieldDef.field ? 'is-on' : ''} aria-pressed={child.field === fieldDef.field} onClick={function () { if (child.field === fieldDef.field) return; mutate(childPath, function (condition) { return { field: fieldDef.field, value: defaultForField(fieldDef.field) }; }); }}>{fieldDef.label}</button>;
                    })}
                  </div>
                  <button type="button" className="kb-rule-remove" aria-label="移除条件" title="移除条件" onClick={function () { removeAt(childPath); }}><Icon name="close" size={12} /></button>
                </div>
                <div className="kb-rule-value">
                  {child.field === 'query' && <input type="text" className="kb-rule-input" aria-label="关键词条件" placeholder="关键词，例如 卡片 笔记" value={child.value} onChange={function (event) { mutate(childPath, function (condition) { return Object.assign({}, condition, { value: event.target.value }); }); }} />}
                  {child.field === 'tag' && <input type="text" className="kb-rule-input" aria-label="标签条件" placeholder="标签，例如 项目 或 #项目" value={child.value} onChange={function (event) { mutate(childPath, function (condition) { return Object.assign({}, condition, { value: event.target.value }); }); }} />}
                  {child.field === 'kind' && <div className="kb-rule-kindchips" role="group" aria-label="类型条件">{KIND_OPTIONS.map(function (option) { return <button type="button" key={option.value} className={child.value === option.value ? 'is-on' : ''} aria-pressed={child.value === option.value} onClick={function () { mutate(childPath, function (condition) { return Object.assign({}, condition, { value: option.value }); }); }}>{option.label}</button>; })}</div>}
                  {child.field === 'folder' && <FolderSelect label="限定文件夹" value={child.value} options={list} onChange={function (value) { mutate(childPath, function (condition) { return Object.assign({}, condition, { value: value }); }); }} rootLabel="不限（全部文件夹）" />}
                  {child.field === 'query' && <small className="kb-rule-hint">{def.hint}</small>}
                </div>
              </div>
            );
          })}
        </div>
        {node.children.length === 0 && <div className="kb-rule-empty">这个分组还没有条件；空分组暂不限制文档。</div>}
        <div className="kb-rule-addrow">
          <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" disabled={atLimit} onClick={function () { addChild(nodePath, { field: 'query', value: '' }); }}><Icon name="plus" size={12} />添加条件</button>
          {
            nodeDepth < RULE_MAX_DEPTH && <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" disabled={!canAddGroup} onClick={function () { addChild(nodePath, { op: 'or', children: [{ field: 'tag', value: '' }, { field: 'kind', value: 'markdown' }] }); }}><Icon name="plus" size={12} />添加子分组（OR）</button>
          }
          <span className="kb-rule-limit">{totalConditions} / {RULE_MAX_CONDITIONS} 个条件 · 最多 {RULE_MAX_DEPTH} 层</span>
        </div>
      </div>
    );
  }

  return <div className="kb-rule-builder"><Group node={root} nodePath={[]} nodeDepth={1} /></div>;
}
