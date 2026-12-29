export const FEATURE_DEFS = [
  { key: 'import', label: '导入', icon: 'upload', description: '从本机选择文件导入知识库，也接受把外部文件拖入文件树。' },
  { key: 'export', label: '导出', icon: 'download', description: '导出单篇文档为 Markdown、纯文本或独立 HTML，以及导出智能分类。' },
  { key: 'print', label: '打印', icon: 'printer', description: '打印当前文档或另存为 PDF；PDF、Office 等格式会借助系统程序打印。' },
  { key: 'openExternal', label: '外部打开', icon: 'external', description: '用本机默认程序打开知识库中的原始文件。' },
  { key: 'stats', label: '统计', icon: 'chart', description: '查看文档、标签、连接与类型分布等知识库统计。' },
  { key: 'compare', label: '对比', icon: 'split', description: '并排比较两篇文档的行级差异，并生成对比分析提示词。' },
  { key: 'graph', label: '星图', icon: 'graph', description: '以黑白知识星图探索文档、标签与链接关系。' },
];

export const DEFAULT_FEATURES = Object.freeze({
  import: true, export: true, print: true, openExternal: true, stats: true, compare: true, graph: true,
});

export function normalizeFeatures(raw) {
  const out = Object.assign({}, DEFAULT_FEATURES);
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULT_FEATURES)) {
      if (typeof raw[key] === 'boolean') out[key] = raw[key];
    }
  }
  return out;
}

export function featureOn(features, key) {
  return !features || features[key] !== false;
}
