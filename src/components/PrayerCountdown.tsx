import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

type PrayerName = 'Subuh' | 'Dzuhur' | 'Ashar' | 'Maghrib' | 'Isya';

const PRAYER_ORDER: PrayerName[] = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

interface PrayerCountdownProps {
  timings: Record<PrayerName, string>;
  variant?: 'shell' | 'light';
}

function getSecondsInWibDay(nowMs: number): number {
  const wib = new Date(nowMs + WIB_OFFSET_MS);
  return wib.getUTCHours() * 3600 + wib.getUTCMinutes() * 60 + wib.getUTCSeconds();
}

function computeNextPrayer(timings: Record<PrayerName, string>, nowMs: number) {
  const nowSec = getSecondsInWibDay(nowMs);

  let targetName: PrayerName = 'Subuh';
  let diffSec = 0;
  let found = false;

  for (const name of PRAYER_ORDER) {
    const [hh, mm] = timings[name].split(':').map(Number);
    const targetSec = hh * 3600 + mm * 60;
    if (targetSec > nowSec) {
      targetName = name;
      diffSec = targetSec - nowSec;
      found = true;
      break;
    }
  }

  if (!found) {
    const [hh, mm] = timings.Subuh.split(':').map(Number);
    const tomorrowSubuhSec = 24 * 3600 + hh * 3600 + mm * 60;
    targetName = 'Subuh';
    diffSec = tomorrowSubuhSec - nowSec;
  }

  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');

  return { name: targetName, remaining: `${h}:${m}:${s}` };
}

export function PrayerCountdown({ timings, variant = 'shell' }: PrayerCountdownProps) {
  const [countdown, setCountdown] = useState(() => computeNextPrayer(timings, Date.now()));

  useEffect(() => {
    setCountdown(computeNextPrayer(timings, Date.now()));
    const timer = setInterval(() => {
      setCountdown(computeNextPrayer(timings, Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, [timings]);

  const isShell = variant === 'shell';

  return (
    <div
      className={`inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap ${
        isShell ? 'text-white/85' : 'text-[#55625B]'
      }`}
    >
      <Clock className={`w-3.5 h-3.5 shrink-0 ${isShell ? 'text-white/75' : 'text-[#107E3E]'}`} />
      <span className="whitespace-nowrap">
        Menuju {countdown.name}{' '}
        <strong className={`font-semibold tabular-nums ${isShell ? 'text-white' : 'text-[#1B2620]'}`}>
          {countdown.remaining}
        </strong>
      </span>
    </div>
  );
}
