import { describe, expect, it } from 'vitest';
import { csvCell, resourcesCsv } from '@/features/backup/domain/backup-readme.utils';

describe('resources.csv', () => {
  it('quotes cells and neutralises spreadsheet formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b "c"')).toBe('"a,b ""c"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(resourcesCsv([{ kind: 'model', name: '@x', mime: 'm', size: 3, hash: 'h' }])).toBe(
      "kind,name,mime,size,hash\nmodel,'@x,m,3,h\n",
    );
  });
});
