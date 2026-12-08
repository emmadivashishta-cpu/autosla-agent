import { useId } from 'react';

export function TelemetryShieldMark({ className = 'w-9 h-9', animated = false }) {
  const uid = useId().replace(/:/g, '');
  const strokeGradId = `autosla-stroke-${uid}`;
  const fillGradId = `autosla-fill-${uid}`;
  const glowFilterId = `autosla-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={strokeGradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={fillGradId} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312E81" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#083344" stopOpacity="0.75" />
        </linearGradient>
        <filter id={glowFilterId} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Rounded Hexagonal Shield */}
      <path
        d="M32 5C33.4 5 34.8 5.4 36 6.1L51.5 15.1C53.9 16.5 55.4 19.1 55.4 21.9V35.2C55.4 44.8 47.4 52.8 35.1 58.1C33.1 59 30.9 59 28.9 58.1C16.6 52.8 8.6 44.8 8.6 35.2V21.9C8.6 19.1 10.1 16.5 12.5 15.1L28 6.1C29.2 5.4 30.6 5 32 5Z"
        fill={`url(#${fillGradId})`}
        stroke={`url(#${strokeGradId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Inner subtle shield highlight */}
      <path
        d="M32 10.5L47.5 19.5C49.2 20.5 50.2 22.3 50.2 24.3V34.8C50.2 42.1 43.8 48.3 33.6 52.8C32.6 53.3 31.4 53.3 30.4 52.8C20.2 48.3 13.8 42.1 13.8 34.8V24.3C13.8 22.3 14.8 20.5 16.5 19.5L32 10.5Z"
        stroke="#38BDF8"
        strokeOpacity="0.16"
        strokeWidth="1"
      />

      {/* Telemetry Pulse Line resolving into Checkmark */}
      <path
        d="M15 34.5H21.5L25 26L29.5 40.5L34 31L37.5 36.5L48 24.5"
        stroke="#E0F2FE"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? 'animate-pulse' : ''}
      />

      {/* Glowing Emerald Live-Status Dot */}
      <circle
        cx="49"
        cy="14"
        r="5.5"
        fill="#10B981"
        fillOpacity="0.28"
        className="animate-ping"
      />
      <circle
        cx="49"
        cy="14"
        r="4.2"
        fill="#10B981"
        stroke="#020617"
        strokeWidth="1.8"
        filter={`url(#${glowFilterId})`}
      />
    </svg>
  );
}

export default function BrandLogo({ size = 'md', showSubtitle = false, animated = false }) {
  const sizes = {
    sm: { icon: 'w-8 h-8', text: 'text-base' },
    md: { icon: 'w-9 h-9', text: 'text-lg' },
    lg: { icon: 'w-14 h-14', text: 'text-3xl' },
  };
  const cfg = sizes[size] || sizes.md;

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <TelemetryShieldMark className={cfg.icon} animated={animated} />
      <div>
        <div className="flex items-center gap-2">
          <span className={`font-extrabold tracking-tight leading-none ${cfg.text}`}>
            <span className="text-white">Auto</span>
            <span className="bg-gradient-to-r from-indigo-400 via-sky-400 to-cyan-400 bg-clip-text text-transparent">
              SLA
            </span>
          </span>
          {size !== 'lg' && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/10 text-cyan-300 border border-cyan-500/25">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Live Agent
            </span>
          )}
        </div>
        {showSubtitle && (
          <p className="text-xs text-slate-400 hidden md:block mt-0.5">
            99.9% Telemetry Verification & Policy-Gated INR Resolution
          </p>
        )}
      </div>
    </div>
  );
}
