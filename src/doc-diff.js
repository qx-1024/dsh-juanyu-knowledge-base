// 按行对比两份文本，输出可直接并排渲染的对齐行；纯函数。
export function splitDiffLines(text) {
  const normalized = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!normalized) return [];
  return normalized.split('\n');
}

export function diffLines(leftText, rightText, options) {
  const a = splitDiffLines(leftText);
  const b = splitDiffLines(rightText);
  const maxCells = (options && Number(options.maxCells)) || 1000000;
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix += 1;
  const am = a.slice(prefix, a.length - suffix);
  const bm = b.slice(prefix, b.length - suffix);
  const ops = [];
  for (let i = 0; i < prefix; i++) ops.push({ type: 'same', left: a[i], right: b[i] });
  let fallback = false;
  if (am.length * bm.length > maxCells) {
    fallback = true;
    am.forEach(function (line) { ops.push({ type: 'del', left: line, right: '' }); });
    bm.forEach(function (line) { ops.push({ type: 'add', left: '', right: line }); });
  } else if (am.length === 0) {
    bm.forEach(function (line) { ops.push({ type: 'add', left: '', right: line }); });
  } else if (bm.length === 0) {
    am.forEach(function (line) { ops.push({ type: 'del', left: line, right: '' }); });
  } else {
    const n = am.length, m = bm.length;
    const width = m + 1;
    const dp = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * width + j] = am[i] === bm[j] ? dp[(i + 1) * width + j + 1] + 1 : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (am[i] === bm[j]) { ops.push({ type: 'same', left: am[i], right: bm[j] }); i += 1; j += 1; }
      else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) { ops.push({ type: 'del', left: am[i], right: '' }); i += 1; }
      else { ops.push({ type: 'add', left: '', right: bm[j] }); j += 1; }
    }
    while (i < n) { ops.push({ type: 'del', left: am[i], right: '' }); i += 1; }
    while (j < m) { ops.push({ type: 'add', left: '', right: bm[j] }); j += 1; }
  }
  for (let k = 0; k < suffix; k++) {
    const la = a[a.length - suffix + k], rb = b[b.length - suffix + k];
    ops.push({ type: 'same', left: la, right: rb });
  }
  let leftNo = 0, rightNo = 0, added = 0, removed = 0, unchanged = 0;
  const rows = ops.map(function (op) {
    const row = { type: op.type, left: op.left, right: op.right, leftNo: null, rightNo: null };
    if (op.type !== 'add') { leftNo += 1; row.leftNo = leftNo; }
    if (op.type !== 'del') { rightNo += 1; row.rightNo = rightNo; }
    if (op.type === 'add') added += 1;
    else if (op.type === 'del') removed += 1;
    else unchanged += 1;
    return row;
  });
  return { rows: rows, stats: { added: added, removed: removed, unchanged: unchanged, totalLeft: a.length, totalRight: b.length }, fallback: fallback, tooLarge: fallback };
}
