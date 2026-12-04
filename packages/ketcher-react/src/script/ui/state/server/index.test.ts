import { vi } from 'vitest';
import { Atom, Bond, Struct, Vec2 } from 'ketcher-core';
import type Editor from 'src/script/editor';
import { serverCall } from './index';

// serverCall reads only these members, so the stubs carry just them
const createEditor = (members: object): Editor =>
  Object.assign(Object.create(null), members);

const createServer = (members: object): Parameters<typeof serverCall>[1] =>
  Object.assign(Promise.resolve(), members);

const createEthane = () => {
  const struct = new Struct();
  const begin = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));
  const end = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(1, 0) }));

  struct.bonds.add(new Bond({ begin, end, type: Bond.PATTERN.TYPE.SINGLE }));

  return struct;
};

describe('serverCall', () => {
  it('sends only the selected bonds when no atoms are selected', async () => {
    const method = vi.fn();
    const server = createServer({ layout: method });
    const editor = createEditor({
      selection: () => ({ bonds: [0] }),
      struct: createEthane,
    });

    await serverCall(editor, server, 'layout', {});

    const [{ selected, struct }] = method.mock.calls[0];
    const { mol0 } = JSON.parse(struct);

    expect(selected).toBeUndefined();
    expect(mol0.bonds[0].selected).toBe(true);
    expect(
      mol0.atoms.some((atom: { selected?: boolean }) => atom.selected),
    ).toBe(false);
  });

  it.each(['clean', 'calculate'] as const)(
    'sends the atoms of the selected bonds for %s',
    async (methodName) => {
      const method = vi.fn();
      const server = createServer({ [methodName]: method });
      const editor = createEditor({
        selection: () => ({ bonds: [0] }),
        explicitSelected: () => ({ atoms: [0, 1], bonds: [0] }),
        struct: createEthane,
      });

      await serverCall(editor, server, methodName, {});

      const [{ selected, struct }] = method.mock.calls[0];
      const { mol0 } = JSON.parse(struct);

      expect(selected).toEqual([0, 1]);
      expect(mol0.bonds[0].selected).toBe(true);
      expect(
        mol0.atoms.every((atom: { selected?: boolean }) => atom.selected),
      ).toBe(true);
    },
  );

  it.each(['clean', 'calculate'] as const)(
    'sends only the selected atoms for %s when atoms are selected',
    async (methodName) => {
      const method = vi.fn();
      const server = createServer({ [methodName]: method });
      const explicitSelected = vi.fn(() => ({ atoms: [0, 1], bonds: [0] }));
      const editor = createEditor({
        // a rectangle around one atom that also catches its bond
        selection: () => ({ atoms: [0], bonds: [0] }),
        explicitSelected,
        struct: createEthane,
      });

      await serverCall(editor, server, methodName, {});

      const [{ selected }] = method.mock.calls[0];

      expect(selected).toEqual([0]);
      expect(explicitSelected).not.toHaveBeenCalled();
    },
  );
});
