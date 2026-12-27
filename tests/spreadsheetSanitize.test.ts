import { describe, expect, it } from 'vitest';
import { sanitizeSpreadsheetCell } from '../src/lib/utils';

describe('sanitizeSpreadsheetCell', () => {
  it('mengawali karakter berbahaya formula dengan tanda petik tunggal', () => {
    expect(sanitizeSpreadsheetCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(sanitizeSpreadsheetCell('-1+1')).toBe("'-1+1");
    expect(sanitizeSpreadsheetCell('@SUM(1+1)')).toBe("'@SUM(1+1)");
    expect(sanitizeSpreadsheetCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetCell('\r=1+1')).toBe("'\r=1+1");
  });

  it('menangani leading whitespace sebelum karakter formula', () => {
    expect(sanitizeSpreadsheetCell('  =1+1')).toBe("'  =1+1");
    expect(sanitizeSpreadsheetCell(' +2+2')).toBe("' +2+2");
    expect(sanitizeSpreadsheetCell(' -2+2')).toBe("' -2+2");
    expect(sanitizeSpreadsheetCell(' @SUM(A1)')).toBe("' @SUM(A1)");
  });

  it('tidak mengubah teks normal maupun string kosong', () => {
    expect(sanitizeSpreadsheetCell('')).toBe('');
    expect(sanitizeSpreadsheetCell('Ahmad Fauzan')).toBe('Ahmad Fauzan');
    expect(sanitizeSpreadsheetCell('ZKT-1447-0001')).toBe('ZKT-1447-0001');
    expect(sanitizeSpreadsheetCell('1447 H')).toBe('1447 H');
    expect(sanitizeSpreadsheetCell('Zakat Uang')).toBe('Zakat Uang');
    expect(sanitizeSpreadsheetCell('user@masjid.local')).toBe('user@masjid.local');
  });
});
