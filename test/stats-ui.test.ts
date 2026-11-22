import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLang } from '../public/i18n.js';
import { renderStats } from '../public/ui/stats.js';

class FakeElement {
  textContent = '';
  style: Record<string, string> = {};
  children: FakeElement[] = [];
  constructor(public tagName: string) {}
  append(...children: FakeElement[]) { this.children.push(...children); }
  replaceChildren(...children: FakeElement[]) { this.children = children; }
}

describe('renderStats', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('僅有負數且缺少 recordLater 時仍顯示年度、空中位數和零筆', () => {
    const summary = new FakeElement('span');
    const body = new FakeElement('div');
    vi.stubGlobal('document', {
      getElementById: (id: string) => id === 'stats-summary' ? summary : body,
      createElement: (tag: string) => new FakeElement(tag),
    });
    setLang('en');
    renderStats({
      coverage: { pending: 0 },
      stats: { n: 0, excludedOld: 2, histogram: [{ key: 'd0', count: 0 }], byYear: [{ year: '2023', n: 0, median: null }] },
    });
    expect(summary.textContent).toBe('No time gap data yet');
    const table = body.children.find((node) => node.tagName === 'table')!;
    expect(table.children[1].children.map((cell) => cell.textContent)).toEqual(['2023', '0', '—', '0']);
    expect(body.children.at(-1)!.textContent).toContain('0 CVEs whose NICS advisory');
    expect(body.children.at(-1)!.textContent).toContain('as are 2 CVEs');
  });
});
