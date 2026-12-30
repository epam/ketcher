import { type ReStruct, Pile } from 'ketcher-core';

/**
 * Ids of the S-groups that any of the given bonds belongs to.
 * Shared by the bond context menu items that act on S-groups.
 */
export const getBondsSGroupIds = (
  struct: ReStruct,
  bondIds: readonly number[],
): Pile<number> => {
  const sGroupIds = new Pile<number>();
  for (const bondId of bondIds) {
    struct.bonds
      .get(bondId)
      ?.b.getAttachedSGroups(struct.molecule)
      .forEach((sGroupId) => sGroupIds.add(sGroupId));
  }
  return sGroupIds;
};
