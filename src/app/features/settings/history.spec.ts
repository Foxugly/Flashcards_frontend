import { History } from './history';

describe('History', () => {
  it('goes back and forth; a new change forgets what was undone', () => {
    const h = new History<string | null>(null);
    expect([h.canUndo(), h.canRedo(), h.undo(), h.redo()]).toEqual([false, false, undefined, undefined]);
    h.record('a');
    h.record('a');
    h.record('b');
    expect([h.undo(), h.undo(), h.canUndo()]).toEqual(['a', null, false]);
    expect([h.redo(), h.canRedo()]).toEqual(['a', true]);
    h.record('c');
    expect([h.canRedo(), h.undo()]).toEqual([false, 'a']);
  });

  it('what is typed in one field is one step, until something else happens', () => {
    const h = new History('');
    h.record('B', 'name');
    h.record('Bu', 'name');
    h.record('But', 'name');
    h.record('x', 'other');
    expect([h.undo(), h.undo()]).toEqual(['But', '']);
    h.record('1', 'name');
    h.seal();
    h.record('12', 'name');
    expect([h.undo(), h.undo()]).toEqual(['1', '']);
  });

  it('starts again, and keeps the last hundred steps', () => {
    const h = new History(0);
    for (let i = 1; i <= 150; i++) h.record(i);
    let n = 0;
    while (h.canUndo()) { h.undo(); n++; }
    expect(n).toBe(100);
    h.clear(7);
    expect([h.canUndo(), h.canRedo()]).toEqual([false, false]);
  });
});
