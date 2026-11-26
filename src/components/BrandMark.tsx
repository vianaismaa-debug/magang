export function BrandLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kominfoBrandGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#kominfoBrandGrad)" />
      <path
        d="M11 18.5L15.8 23L25.5 13"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="24" r="2.2" fill="#BAE6FD" />
    </svg>
  );
}

const AVATAR_TONES = [
  'bg-sky-100 text-sky-800',
  'bg-teal-100 text-teal-800',
  'bg-indigo-100 text-indigo-800',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-800',
];

export function InitialsAvatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md';
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'IM').toUpperCase();

  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  const dims = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-xs';

  return (
    <span
      aria-hidden="true"
      className={`${dims} ${tone} rounded-xl font-bold inline-flex items-center justify-center shrink-0 font-display`}
    >
      {initials}
    </span>
  );
}
