import {
  buildTree,
  depthOf,
  descendantIds,
  moveProblem,
} from './category-rules';

const nodes = [
  { id: 'a', parentId: null, sortOrder: 1 },
  { id: 'b', parentId: 'a', sortOrder: 0 },
  { id: 'c', parentId: 'b', sortOrder: 0 },
  { id: 'd', parentId: null, sortOrder: 0 },
];

describe('category rules', () => {
  it('measures depth and finds descendants', () => {
    expect(depthOf('c', new Map(nodes.map((n) => [n.id, n])))).toBe(3);
    expect(descendantIds('a', nodes).sort()).toEqual(['a', 'b', 'c']);
  });
  it('refuses a move into itself or its own descendant', () => {
    expect(moveProblem('a', 'a', nodes)).toMatch(/inside itself/);
    expect(moveProblem('a', 'c', nodes)).toMatch(/inside itself/);
  });
  it('refuses going deeper than 3 levels, counting the subtree moved', () => {
    expect(moveProblem(null, 'c', nodes)).toMatch(/3 levels/); // new child of a depth-3 node
    expect(moveProblem('a', 'd', nodes)).toMatch(/3 levels/); // a(+b,c) under d => depth 4
    expect(moveProblem('d', 'a', nodes)).toBeNull();
  });
  it('allows root and reports a missing parent', () => {
    expect(moveProblem('c', null, nodes)).toBeNull();
    expect(moveProblem('c', 'zzz', nodes)).toMatch(/not found/);
  });
  it('builds an ordered tree', () => {
    const tree = buildTree(nodes);
    expect(tree.map((t) => t.item.id)).toEqual(['d', 'a']);
    expect(tree[1].children[0].children[0].item.id).toBe('c');
  });
});
