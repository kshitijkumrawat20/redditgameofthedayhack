import { useEffect, useState } from 'react';

function formatUtcCountdown(): string {
  const now = new Date();
  const nextUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function UtcCountdown({ prefix = 'Next Mission' }: { prefix?: string }) {
  const [text, setText] = useState(formatUtcCountdown);

  useEffect(() => {
    const id = window.setInterval(() => setText(formatUtcCountdown()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span>
      {prefix}: <strong>{text}</strong> UTC
    </span>
  );
}
