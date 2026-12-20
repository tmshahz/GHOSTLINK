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

export function IconCams() {
  return (
    <svg {...svg}>
      <rect x="3" y="7" width="12" height="10" rx="1.5" />
      <path d="M15 10.5 21 7v10l-6-3.5" />
      <circle cx="7" cy="12" r="1.2" fill="currentColor" />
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

export function IconLock({ size = 16 }: { size?: number }) {
  return (
    <svg {...svg} width={size} height={size}>
      <rect x="6" y="11" width="12" height="9" rx="1" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

export function IconFollow({ on }: { on: boolean }) {
  return (
    <svg {...svg} width={20} height={20}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      {on && <circle cx="12" cy="12" r="2.5" fill="currentColor" />}
    </svg>
  );
}

export function IconPlus() {
  return (
    <svg {...svg} width={18} height={18}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconMinus() {
  return (
    <svg {...svg} width={18} height={18}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function IconClose({ size = 18 }: { size?: number }) {
  return (
    <svg {...svg} width={size} height={size}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function IconChevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg {...svg} width={20} height={20}>
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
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

export function IconBreach() {
  return (
    <svg {...svg} width={20} height={20}>
      <circle cx="6" cy="12" r="2" />
      <circle cx="18" cy="6" r="2" />
      <circle cx="18" cy="18" r="2" />
      <path d="M8 11 16 7M8 13l8 4" />
    </svg>
  );
}

export function DeviceIcon({ type, size = 18 }: { type: DeviceType; size?: number }) {
  const props = { ...svg, width: size, height: size };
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
  if (type === 'charge') {
    return (
      <svg {...props}>
        <rect x="5" y="8" width="14" height="10" rx="1" />
        <path d="M9 8V5h6v3M12 11v4" />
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
  switch (kind) {
    case 'tranq-pistol':
    case 'tranq-darts':
      return (
        <svg {...svg}>
          <path d="M3 13h11l2-3h4v3h-2l-1 4H9l-1-4H3z" />
          <path d="M16 10V8" />
        </svg>
      );
    case 'pistol':
    case 'pistol-ammo':
      return (
        <svg {...svg}>
          <path d="M3 9h15v3h-6l-1 2h-2l-1 5H5l1-7H3z" />
        </svg>
      );
    case 'knife':
      return (
        <svg {...svg}>
          <path d="M4 20 15 9l3-5-5 3L4 18zM9 15l-2-2" />
        </svg>
      );
    case 'knuckles':
      return (
        <svg {...svg}>
          <rect x="3" y="8" width="18" height="6" rx="3" />
          <circle cx="7" cy="11" r="1.4" />
          <circle cx="12" cy="11" r="1.4" />
          <circle cx="17" cy="11" r="1.4" />
          <path d="M6 14l2 5h8l2-5" />
        </svg>
      );
    case 'binoculars':
      return (
        <svg {...svg}>
          <circle cx="7" cy="15" r="4" />
          <circle cx="17" cy="15" r="4" />
          <path d="M10 13V6H7L5 12M14 13V6h3l2 6M10 9h4" />
        </svg>
      );
    case 'noise-maker':
      return (
        <svg {...svg}>
          <circle cx="12" cy="13" r="4" />
          <path d="M12 5v3M7 7.5 8.6 9M17 7.5 15.4 9M5 13H3M21 13h-2" />
        </svg>
      );
    case 'emp':
      return (
        <svg {...svg}>
          <path d="M13 3 6 13h6l-1 8 7-11h-6z" />
        </svg>
      );
    case 'c4':
      return (
        <svg {...svg}>
          <rect x="4" y="7" width="16" height="11" rx="1" />
          <path d="M8 7v11M12 7v11M16 7v11M18 4l-2 3" />
        </svg>
      );
    default:
      return (
        <svg {...svg}>
          <circle cx="12" cy="12" r="5" />
        </svg>
      );
  }
}
