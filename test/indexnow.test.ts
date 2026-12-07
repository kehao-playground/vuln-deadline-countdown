import { describe, expect, it } from 'vitest';
import { buildIndexNowBody, buildIndexNowUrls } from '../src/indexnow';

describe('indexnow', () => {
  it('首頁兩語言在前，每則公告中英文各一，去重', () => {
    const urls = buildIndexNowUrls(['a1', 'a1', 'b 2'], 'https://x.test');
    expect(urls).toEqual([
      'https://x.test/', 'https://x.test/en/',
      'https://x.test/a/a1', 'https://x.test/en/a/a1',
      'https://x.test/a/b%202', 'https://x.test/en/a/b%202',
    ]);
  });
  it('body 含 host、key、keyLocation', () => {
    expect(buildIndexNowBody(['https://x.test/'], 'https://x.test', 'k1')).toEqual({
      host: 'x.test', key: 'k1', keyLocation: 'https://x.test/k1.txt', urlList: ['https://x.test/'],
    });
  });
});
