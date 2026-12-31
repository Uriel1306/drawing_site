import { describe, expect, it } from 'vitest';
import { toCsv } from '../backend/src/lib/csv';

describe('toCsv', () => {
  it('starts with a BOM, quotes every field and ends lines with CRLF', () => {
    expect(toCsv([['שם', 'סה״כ'], ['נועה "נו" לוי', 150], ['a,b\nc', null]])).toBe(
      '\uFEFF"שם","סה״כ"\r\n"נועה ""נו"" לוי","150"\r\n"a,b\nc",""\r\n',
    );
  });

  it.each(['=HYPERLINK("x")', '+972521234567', '-1+1', '@SUM(A1)', '\t=1', '\r=1', '  =1', '\u00a0=1'])('defuses %j', (value) => {
    expect(toCsv([[value]])).toBe(`\uFEFF"'${value.replaceAll('"', '""')}"\r\n`);
  });

  it('leaves ordinary text alone', () => {
    expect(toCsv([['052-123-4567', 'a=b', 'SB-2026-ABCDEF']])).toBe('\uFEFF"052-123-4567","a=b","SB-2026-ABCDEF"\r\n');
  });
});
