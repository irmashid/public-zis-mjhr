import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatHijriDate, HIJRI_MONTHS, resolveHijriSourceDate } from '../src/lib/utils';

describe('formatHijriDate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('memiliki 12 nama bulan Hijriah baku bahasa Indonesia', () => {
    expect(HIJRI_MONTHS).toEqual([
      'Muharram',
      'Safar',
      'Rabiul Awal',
      'Rabiul Akhir',
      'Jumadil Awal',
      'Jumadil Akhir',
      'Rajab',
      "Sya'ban",
      'Ramadhan',
      'Syawal',
      'Dzulqaidah',
      'Dzulhijjah',
    ]);
  });

  it('memformat 26 Desember 2026 menjadi tanggal Hijriah baku dengan Rajab dan akhiran H', () => {
    const date = new Date('2026-12-26T19:00:00+07:00');
    const formatted = formatHijriDate(date);

    expect(formatted).toBe('17 Rajab 1448 H');
    expect(formatted).not.toContain('Juli');
    expect(formatted).not.toContain('Rejeb');
    expect(formatted).not.toContain('SM');
    expect(formatted).not.toContain('AH');
  });

  it('menerapkan aturan pergantian hari Hijriah saat waktu Maghrib WIB', () => {
    const beforeMaghrib = new Date('2026-12-26T14:35:00+07:00');
    const atMaghrib = new Date('2026-12-26T18:05:00+07:00');
    const afterMaghrib = new Date('2026-12-26T19:30:00+07:00');

    expect(resolveHijriSourceDate(beforeMaghrib, '18:05').getTime()).toBe(
      beforeMaghrib.getTime() - 24 * 60 * 60 * 1000
    );
    expect(resolveHijriSourceDate(atMaghrib, '18:05').getTime()).toBe(atMaghrib.getTime());

    expect(formatHijriDate(beforeMaghrib, '18:05')).toBe('16 Rajab 1448 H');
    expect(formatHijriDate(atMaghrib, '18:05')).toBe('17 Rajab 1448 H');
    expect(formatHijriDate(afterMaghrib, '18:05')).toBe('17 Rajab 1448 H');
  });

  it('menggunakan fallback matematis bila Intl.DateTimeFormat mengembalikan tahun Masehi', () => {
    const RealDateTimeFormat = Intl.DateTimeFormat;
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (
      this: unknown,
      locale?: string | string[],
      options?: Intl.DateTimeFormatOptions
    ) {
      if (typeof locale === 'string' && locale.includes('islamic-umalqura')) {
        return {
          formatToParts: () => [
            { type: 'month', value: '12' },
            { type: 'literal', value: '/' },
            { type: 'day', value: '26' },
            { type: 'literal', value: '/' },
            { type: 'year', value: '2026' },
          ],
        } as unknown as Intl.DateTimeFormat;
      }
      return new RealDateTimeFormat(locale, options);
    } as unknown as typeof Intl.DateTimeFormat);

    const formatted = formatHijriDate(new Date('2026-12-26T19:00:00+07:00'));
    expect(formatted).toBe('17 Rajab 1448 H');
    expect(formatted).toMatch(/^\d{1,2} .+ 14\d{2} H$/);
    expect(formatted).not.toContain('2026');
    expect(formatted).not.toContain('SM');
  });

  it('menggunakan fallback matematis bila Intl.DateTimeFormat melempar error', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
      throw new RangeError('Unsupported calendar');
    } as unknown as typeof Intl.DateTimeFormat);

    const beforeMaghrib = new Date('2026-12-26T14:35:00+07:00');
    const afterMaghrib = new Date('2026-12-26T19:00:00+07:00');

    expect(formatHijriDate(beforeMaghrib, '18:05')).toBe('16 Rajab 1448 H');
    expect(formatHijriDate(afterMaghrib, '18:05')).toBe('17 Rajab 1448 H');
  });
});
