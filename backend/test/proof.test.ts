import { describe, expect, it } from 'vitest';
import { csvCell } from '../src/modules/proof/proof.csv.js';

describe('csvCell', () => {
  it('quotes separators, quotes and line breaks', () => {
    expect(csvCell('Room 1, east')).toBe('"Room 1, east"');
    expect(csvCell('The "big" room')).toBe('"The ""big"" room"');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('defuses text that a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('+1')).toBe("'+1");
  });

  it('keeps numbers and empty values plain', () => {
    expect(csvCell(-2)).toBe('-2');
    expect(csvCell(null)).toBe('');
  });
});
