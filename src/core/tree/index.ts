// Family tree layout: who is in me's part of the family, which row each person stands in, the order within each
// row, the parent groups for the connector lines, and the generations of the Family Record Page.
// Pure TypeScript on top of src/core/graph: no React, DOM, window, document, storage or crypto.
// Every function is pure and never mutates its input. Spec: .kiro/specs/tree-and-record-page/

export type { TreePosition, TreeUnion, TreeLayout, RegisterGeneration } from './types';

export { comparePeople } from './compare';
export { layoutTree } from './layout';
export { registerGenerations } from './register';

export const MODULE_NAME = 'core/tree';
