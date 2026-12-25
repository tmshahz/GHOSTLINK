import type { DeviceType, ItemKind } from '../shared/events';

const svg = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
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

export function IconFollow() {
  return (
    <svg {...svg} width={26} height={26}>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
}

/** The whole map in a frame. */
export function IconEstate() {
  return (
    <svg {...svg}>
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
      <path d="M9.5 9.5h5v5h-5z" fill="currentColor" />
    </svg>
  );
}

export function IconPause() {
  return (
    <svg {...svg} width={28} height={28} strokeWidth={4}>
      <path d="M8 6v12M16 6v12" />
    </svg>
  );
}

export function IconGuard() {
  return (
    <svg {...svg}>
      <path d="M7 8h10l-1.5-3h-7zM8.5 8v3a3.5 3.5 0 0 0 7 0V8M4.5 21v-4l4-2.5h7l4 2.5v4" />
    </svg>
  );
}

export function IconExit() {
  return (
    <svg {...svg}>
      <path d="M12 3l9 9-9 9-9-9z" />
      <path d="M12 8.5v7M8.5 12h7" />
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

export function IconClose({ size = 24 }: { size?: number }) {
  return (
    <svg {...svg} width={size} height={size}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

const CHEVRON = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7' };

export function IconChevron({ dir }: { dir: keyof typeof CHEVRON }) {
  return (
    <svg {...svg}>
      <path d={CHEVRON[dir]} />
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
  if (type === 'drone') {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="2.5" />
        <path d="M10 10 6 6M14 10l4-4M10 14l-4 4M14 14l4 4M3 6h6M15 6h6M3 18h6M15 18h6" />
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
    case 'smoke':
      return (
        <svg {...svg}>
          <path d="M8 21V11h6v10zM9.5 11V8h3v3M12.5 8h3" />
          <path d="M17 13c3 0 3-3 1-4 1-3-3-5-5-3-1-3-6-2-6 1-3 0-3 4-1 5" />
        </svg>
      );
    case 'night-vision':
    case 'thermal':
      return (
        <svg {...svg}>
          <path d="M3 8h7v8H3zM14 8h7v8h-7zM10 11h4" />
          {kind === 'thermal' ? <path d="M6.5 10v4M17.5 10v4" /> : <path d="M5 12h3M16 12h3" />}
        </svg>
      );
    case 'medkit':
      return (
        <svg {...svg}>
          <path d="M4 7h16v12H4zM9 7V4h6v3M12 10v6M9 13h6" />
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
