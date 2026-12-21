/** Lyd, vibrasjon og varsler for koketimeren og påminnelser. */

let ctx: AudioContext | null = null;

export function beep(times = 3) {
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, now + i * 0.5);
      g.gain.exponentialRampToValueAtTime(0.4, now + i * 0.5 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.5 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(now + i * 0.5);
      o.stop(now + i * 0.5 + 0.4);
    }
  } catch {
    /* lyd er ikke tilgjengelig */
  }
}

/** Må kalles fra et trykk, slik at nettleseren tillater lyd senere. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    /* ignorer */
  }
}

export async function askNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function notify(title: string, body: string, tag?: string) {
  navigator.vibrate?.([400, 150, 400, 150, 400]);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts: NotificationOptions = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png' };
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
}

let wakeLock: WakeLockSentinel | null = null;
export async function keepAwake(on: boolean) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => (wakeLock = null));
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    /* ikke støttet eller avslått */
  }
}

/** Kalenderfil (.ics) for påminnelser, slik at telefonen varsler selv om appen er lukket. */
export function downloadIcs(filename: string, events: { date: string; title: string; description: string }[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bryggekongen//NO', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const d = e.date.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${crypto.randomUUID()}@bryggekongen`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Europe/Oslo:${d}T090000`,
      `DTEND;TZID=Europe/Oslo:${d}T093000`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.description)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
