export type Id = string;
export interface MetaEntry {
  key: string;
  value: string;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}
export type HierarchyKind = 'organisation' | 'site' | 'gate' | 'device';
export interface HierarchyNode {
  id: Id;
  label: string;
  kind: HierarchyKind;
  parentId: Id | null;
  hasChildren: boolean;
  /** The raw Device.kind (e.g. FACE_REC, IOT_CONTROLLER) — only set when `kind === 'device'`. */
  deviceKind: string | null;
}
export interface HierarchyTrail {
  organisation?: HierarchyNode;
  site?: HierarchyNode;
  gate?: HierarchyNode;
  device?: HierarchyNode;
}
