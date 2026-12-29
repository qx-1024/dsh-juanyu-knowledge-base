/**
 * Tree selection helpers for the file navigator in batch mode.
 *
 * A selected folder always carries its whole subtree, and a folder becomes
 * selected once every direct child is selected. Keeping that invariant makes
 * the checkbox state, the displayed selection count and the batch payload
 * agree with each other.
 */

export function subtreePaths(node) {
  const out = [];
  const stack = node ? [node] : [];
  while (stack.length) {
    const current = stack.pop();
    if (!current || !current.path) continue;
    out.push(current.path);
    if (current.type === 'dir' && Array.isArray(current.children)) {
      for (let i = current.children.length - 1; i >= 0; i -= 1) stack.push(current.children[i]);
    }
  }
  return out;
}

export function parentPaths(path) {
  const segments = String(path || '').split('/').slice(0, -1);
  const out = [];
  let current = '';
  segments.forEach(function (segment) {
    current = current ? current + '/' + segment : segment;
    if (current) out.push(current);
  });
  return out;
}

/**
 * Toggle a node. Selecting checks its descendants and then promotes any
 * ancestor whose children are all checked; clearing removes descendants and
 * demotes every ancestor so it can no longer look fully checked.
 */
export function toggleTreeSelection(selected, node, nodeMap) {
  const next = new Set(selected || []);
  if (!node || !node.path) return next;
  const wasSelected = next.has(node.path);
  const subtree = subtreePaths(node);
  if (wasSelected) {
    subtree.forEach(function (p) { next.delete(p); });
    parentPaths(node.path).forEach(function (ancestor) { next.delete(ancestor); });
    return next;
  }
  subtree.forEach(function (p) { next.add(p); });
  const ancestors = parentPaths(node.path).reverse();
  ancestors.forEach(function (ancestor) {
    const parent = nodeMap && nodeMap.get(ancestor);
    const children = parent && parent.type === 'dir' && Array.isArray(parent.children) ? parent.children : [];
    if (children.length && children.every(function (child) { return next.has(child.path); })) next.add(ancestor);
    else next.delete(ancestor);
  });
  return next;
}

/**
 * After the disk tree changes, drop vanished paths and demote folders that
 * have unselected direct children (for example a new file appeared).
 */
export function reconcileTreeSelection(selected, nodeMap) {
  const next = new Set();
  (selected || []).forEach(function (p) { if (nodeMap && nodeMap.has(p)) next.add(p); });
  let changed = true;
  while (changed) {
    changed = false;
    Array.from(next).forEach(function (p) {
      const node = nodeMap.get(p);
      if (node && node.type === 'dir' && Array.isArray(node.children) && node.children.length && !node.children.every(function (child) { return next.has(child.path); })) {
        next.delete(p);
        changed = true;
      }
    });
  }
  return next;
}

/** Folders with at least one selected descendant but not fully selected. */
export function indeterminatePaths(selected, nodeMap) {
  const out = new Set();
  (selected || []).forEach(function (p) {
    if (nodeMap && !nodeMap.has(p)) return;
    parentPaths(p).forEach(function (ancestor) {
      const node = nodeMap && nodeMap.get(ancestor);
      if (node && node.type === 'dir' && !out.has(ancestor) && !(selected && selected.has && selected.has(ancestor))) out.add(ancestor);
    });
  });
  return out;
}
