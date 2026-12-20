import type { DeviceType, ItemKind } from '../shared/events';

const svg = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export function IconMap() {
  return (
    <svg {...svg}>
      <path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </svg>
  );
}

export function IconNet() {
  return (
    <svg {...svg}>
      <circle cx="12" cy="12" r="3" />
      <circle cx="5" cy="7" r="2" />
      <circle cx="19" cy="7" r="2" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="17" r="2" />
      <path d="M7 8.2 10 10.4M17 8.2 14 10.4M7.6 16.6 10.2 13.8M16.4 15.8 13.8 13.6" />
    </svg>
  );
}

export function IconIntel() {
  return (
    <svg {...svg}>
      <path d="M7 4h8l4 4v12H7z" />
      <path d="M15 4v4h4M9 12h6M9 16h4" />
    </svg>
  );
}

export function IconKit() {
  return (
    <svg {...svg}>
      <rect x="4" y="8" width="16" height="11" rx="1.5" />
      <path d="M9 8V6.5A3 3 0 0 1 15 6.5V8M4 13h16" />
    </svg>
  );
}

export function IconComms() {
  return (
    <svg {...svg}>
      <path d="M5 6h14v9H9l-4 3z" />
    </svg>
  );
}

export function IconLock() {
  return (
    <svg {...svg} width={16} height={16}>
      <rect x="6" y="11" width="12" height="9" rx="1" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

export function IconFlash({ on }: { on: boolean }) {
  return (
    <svg {...svg} className={on ? 'flash-on' : undefined}>
      <path d="M9 3h6l-1 7h3l-7 11 1.5-8H8z" />
    </svg>
  );
}

export function DeviceIcon({ type }: { type: DeviceType }) {
  const props = { ...svg, width: 18, height: 18 };
  if (type === 'light') {
    return (
      <svg {...props}>
        <circle cx="12" cy="10" r="4" />
        <path d="M12 14v3M9 20h6M8 6 6.5 4.5M16 6l1.5-1.5" />
      </svg>
    );
  }
  if (type === 'camera') {
    return (
      <svg {...props}>
        <rect x="3" y="8" width="12" height="9" rx="1" />
        <path d="M15 11.5 21 8v9l-6-3.5" />
      </svg>
    );
  }
  if (type === 'door') {
    return (
      <svg {...props}>
        <path d="M6 20V5h12v15" />
        <circle cx="15" cy="12" r="0.8" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'terminal') {
    return (
      <svg {...props}>
        <rect x="4" y="5" width="16" height="11" rx="1" />
        <path d="M8 20h8M12 16v4" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

export function ItemIcon({ kind }: { kind: ItemKind }) {
  if (kind === 'tranq-pistol' || kind === 'tranq-darts') {
    return (
      <svg {...svg}>
        <path d="M3 13h11l2-3h4v3h-2l-1 4H9l-1-4H3z" />
        <path d="M16 10V8" />
      </svg>
    );
  }
  if (kind === 'noise-maker') {
    return (
      <svg {...svg}>
        <circle cx="12" cy="13" r="4" />
        <path d="M12 5v3M7 7.5 8.6 9M17 7.5 15.4 9M5 13H3M21 13h-2" />
      </svg>
    );
  }
  return (
    <svg {...svg}>
      <path d="M13 3 6 13h6l-1 8 7-11h-6z" />
    </svg>
  );
}
