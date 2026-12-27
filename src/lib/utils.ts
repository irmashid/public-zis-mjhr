export function cn(...inputs: (string | undefined | null | false)[]): string {
  return inputs.filter(Boolean).join(' ');
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatLiter(amount: number): string {
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)} Liter`;
}

export function formatThousands(value: number): string {
  if (!value) return '';
  return new Intl.NumberFormat('id-ID').format(value);
}

export function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString.includes('T') ? isoString : `${isoString.replace(' ', 'T')}Z`);
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function formatPct(part: number, total: number): string {
  if (total <= 0) return '0,0%';
  return `${((part / total) * 100).toFixed(1).replace('.', ',')}%`;
}

export interface PageSubtotalItem {
  muzakkiCount: number;
  zakatType: 'uang' | 'beras' | 'mal';
  zakatMoneyAmount: number;
  zakatRiceAmount: number;
  infaqAmount: number;
}

export interface PageSubtotals {
  muzakkiSum: number;
  moneyZakatSum: number;
  riceZakatSum: number;
  infaqSum: number;
}

export function computePageSubtotals(items: readonly PageSubtotalItem[]): PageSubtotals {
  let muzakkiSum = 0;
  let moneyZakatSum = 0;
  let riceZakatSum = 0;
  let infaqSum = 0;

  for (const tx of items) {
    muzakkiSum += tx.muzakkiCount;
    if (tx.zakatType === 'beras') {
      riceZakatSum += tx.zakatRiceAmount;
    } else {
      moneyZakatSum += tx.zakatMoneyAmount;
    }
    infaqSum += tx.infaqAmount;
  }

  return { muzakkiSum, moneyZakatSum, riceZakatSum, infaqSum };
}

export function sanitizeSpreadsheetCell(value: string): string {
  if (!value) return value;
  const firstChar = value[0];
  if (
    firstChar === '=' ||
    firstChar === '+' ||
    firstChar === '-' ||
    firstChar === '@' ||
    firstChar === '\t' ||
    firstChar === '\r' ||
    /^\s+[=+\-@]/.test(value)
  ) {
    return `'${value}`;
  }
  return value;
}

export const HIJRI_MONTHS = [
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
] as const;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function getJakartaHourMinute(date: Date): { hour: number; minute: number } {
  try {
    const jakartaTime = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Jakarta',
    }).format(date);
    const [hour, minute] = jakartaTime.split(':').map(Number);
    if (Number.isFinite(hour) && Number.isFinite(minute)) {
      return { hour, minute };
    }
  } catch {
    // Fallback ke perhitungan offset WIB (UTC+7) jika Intl gagal.
  }
  const wibDate = new Date(date.getTime() + WIB_OFFSET_MS);
  return { hour: wibDate.getUTCHours(), minute: wibDate.getUTCMinutes() };
}

/**
 * Menentukan tanggal sumber Hijriah berdasarkan waktu Maghrib (WIB).
 * Hari pada kalender Hijriah berganti saat Maghrib, sehingga sebelum Maghrib
 * tanggal Hijriah masih mengikuti hari sebelumnya.
 */
export function resolveHijriSourceDate(now: Date = new Date(), maghribTime?: string | null): Date {
  if (!maghribTime) return now;
  const [mH, mM] = maghribTime.split(':').map(Number);
  if (!Number.isFinite(mH) || !Number.isFinite(mM)) return now;

  const { hour: nowH, minute: nowM } = getJakartaHourMinute(now);
  if (nowH * 60 + nowM < mH * 60 + mM) {
    return new Date(now.getTime() - DAY_MS);
  }
  return now;
}

/**
 * Konversi matematis tanggal Masehi (WIB) ke kalender Hijriah tabular (algoritma Kuwaiti)
 * sebagai fallback apabila browser tidak mendukung `islamic-umalqura`.
 */
function gregorianWibToHijriTabular(date: Date): { day: number; month: number; year: number } {
  const wibDate = new Date(date.getTime() + WIB_OFFSET_MS);
  let y = wibDate.getUTCFullYear();
  let m = wibDate.getUTCMonth() + 1;
  const gDay = wibDate.getUTCDate();

  if (m < 3) {
    y -= 1;
    m += 12;
  }

  let a = Math.floor(y / 100);
  let b = 2 - a + Math.floor(a / 4);
  if (y < 1583) b = 0;
  if (y === 1582) {
    if (m > 10) b = -10;
    if (m === 10) {
      b = 0;
      if (gDay > 4) b = -10;
    }
  }

  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + gDay + b - 1524;

  const iyear = 10631 / 30;
  const epochastro = 1948084;
  const shift1 = 8.01 / 60;

  let z = jd - epochastro;
  const cyc = Math.floor(z / 10631);
  z = z - 10631 * cyc;
  const j = Math.floor((z - shift1) / iyear);
  const year = 30 * cyc + j;
  z = z - Math.floor(j * iyear + shift1);
  let month = Math.floor((z + 28.5001) / 29.5);
  if (month === 13) month = 12;
  const day = z - Math.floor(29.5001 * month - 29);

  return { day, month, year };
}

function formatHijriParts(day: number, month: number, year: number): string {
  return `${day} ${HIJRI_MONTHS[month - 1]} ${year} H`;
}

/**
 * Memformat tanggal ke kalender Hijriah berbahasa Indonesia secara konsisten lintas browser.
 * Hanya mengekstrak bagian numerik dari `Intl.DateTimeFormat` (tanpa teks bulan/era ICU)
 * dan menggunakan fallback algoritma Kuwaiti bila kalender `islamic-umalqura` tidak didukung.
 */
export function formatHijriDate(date: Date = new Date(), maghribTime?: string | null): string {
  const targetDate = resolveHijriSourceDate(date, maghribTime);

  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(targetDate);

    const dayPart = parts.find((p) => p.type === 'day')?.value;
    const monthPart = parts.find((p) => p.type === 'month')?.value;
    const yearPart = parts.find((p) => p.type === 'year')?.value;

    const day = dayPart ? Number.parseInt(dayPart, 10) : Number.NaN;
    const month = monthPart ? Number.parseInt(monthPart, 10) : Number.NaN;
    const year = yearPart ? Number.parseInt(yearPart, 10) : Number.NaN;

    if (
      Number.isInteger(day) &&
      day >= 1 &&
      day <= 30 &&
      Number.isInteger(month) &&
      month >= 1 &&
      month <= 12 &&
      Number.isInteger(year) &&
      year >= 1300 &&
      year <= 1700
    ) {
      return formatHijriParts(day, month, year);
    }
  } catch {
    // Fallback ke konversi matematis di bawah bila Intl melempar error.
  }

  const fallback = gregorianWibToHijriTabular(targetDate);
  return formatHijriParts(fallback.day, fallback.month, fallback.year);
}
