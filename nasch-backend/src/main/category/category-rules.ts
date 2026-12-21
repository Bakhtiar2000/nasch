export const MAX_CATEGORY_DEPTH = 3;

type Node = { id: string; parentId: string | null };

/** Depth of a node (root = 1), following parents; `Infinity` on a loop. */
export function depthOf(id: string, byId: Map<string, Node>): number {
  let depth = 1;
  const seen = new Set<string>([id]);
  let current = byId.get(id)?.parentId ?? null;
  while (current) {
    if (seen.has(current)) return Infinity;
    seen.add(current);
    depth += 1;
    current = byId.get(current)?.parentId ?? null;
  }
  return depth;
}

/** Ids of `id` and everything beneath it. */
export function descendantIds(id: string, nodes: Node[]): string[] {
  const children = new Map<string, string[]>();
  for (const n of nodes)
    if (n.parentId)
      children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id]);
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (out.includes(cur)) continue;
    out.push(cur);
    stack.push(...(children.get(cur) ?? []));
  }
  return out;
}

/** Height of the subtree under `id` (a leaf is 1). */
function subtreeHeight(id: string, nodes: Node[]): number {
  const kids = nodes.filter((n) => n.parentId === id);
  return (
    1 +
    (kids.length ? Math.max(...kids.map((k) => subtreeHeight(k.id, nodes))) : 0)
  );
}

/**
 * Why moving `id` under `newParentId` (null = root) is refused, or null if fine:
 * a category cannot be inside itself, and the tree stays at most 3 deep.
 */
export function moveProblem(
  id: string | null,
  newParentId: string | null,
  nodes: Node[],
): string | null {
  if (!newParentId) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (!byId.has(newParentId)) return 'Parent category not found';
  if (id && descendantIds(id, nodes).includes(newParentId))
    return 'A category cannot be moved inside itself';
  const parentDepth = depthOf(newParentId, byId);
  const below = id ? subtreeHeight(id, nodes) : 1;
  if (parentDepth + below > MAX_CATEGORY_DEPTH)
    return `Categories can be at most ${MAX_CATEGORY_DEPTH} levels deep`;
  return null;
}

export interface TreeNode<T> {
  item: T;
  children: TreeNode<T>[];
}

export function buildTree<T extends Node & { sortOrder: number }>(
  items: T[],
): TreeNode<T>[] {
  const byParent = new Map<string | null, T[]>();
  for (const i of items)
    byParent.set(i.parentId, [...(byParent.get(i.parentId) ?? []), i]);
  const make = (parent: string | null): TreeNode<T>[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({ item, children: make(item.id) }));
  return make(null);
}
