import { describe, expect, it } from 'vitest';
import { isTopDialog, stackDialog } from './DialogShell';

describe('one dialog on screen at a time', () => {
  it('shows the newest, and goes back to the one under it', () => {
    const [a, b] = [Symbol(), Symbol()];
    const closeA = stackDialog(a, false);
    const closeB = stackDialog(b, false);
    expect([isTopDialog(a), isTopDialog(b)]).toEqual([false, true]);
    closeB();
    expect(isTopDialog(a)).toBe(true);
    closeA();
  });
  it('keeps news that can wait behind an open conversation', () => {
    const [talk, chapter] = [Symbol(), Symbol()];
    const closeTalk = stackDialog(talk, false);
    const closeChapter = stackDialog(chapter, true);
    expect([isTopDialog(talk), isTopDialog(chapter)]).toEqual([true, false]);
    closeTalk();
    expect(isTopDialog(chapter)).toBe(true);
    closeChapter();
  });
});
