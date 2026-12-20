/**
 * What the phone knows, built from GameToCompanionEvents. The real link (useGhostlink) and the
 * mock (useMockGhostlink) both feed events through `reduceLink`, so the screens see one shape
 * and the mock exercises the same code path as the real game.
 */
import type {
  AlertLevel,
  CommsMessage,
  CompanionSnapshot,
  FrameTarget,
  GameToCompanionEvent,
  IntelEntry,
  MapSnapshot,
} from '../shared/events';

export interface ActionFeedback {
  requestId: string;
  accepted: boolean;
  reason?: string;
  /** Local ms timestamp when the result arrived. */
  at: number;
}

export interface CameraFrame {
  cameraId: string;
  time: number;
  image: string;
  width: number;
  height: number;
  targets: FrameTarget[];
  /** Local ms timestamp when the frame arrived (for "signal lost"). */
  receivedAt: number;
}

export interface HackPromptInfo {
  hackId: string;
  kind: 'camera';
  targetId: string;
  targetName: string;
  seed: number;
  receivedAt: number;
}

export interface LinkData {
  map: MapSnapshot | null;
  state: CompanionSnapshot | null;
  comms: CommsMessage[];
  intel: IntelEntry[];
  alert: { level: AlertLevel; reason: string; at: number } | null;
  /** Latest result, plus the recent ones by request id. */
  lastResult: ActionFeedback | null;
  results: Record<string, ActionFeedback>;
  /** Camera the phone asked to watch (null = none). Kept here so a reconnect can ask again. */
  watching: string | null;
  frame: CameraFrame | null;
  hackPrompt: HackPromptInfo | null;
}

export const EMPTY_LINK: LinkData = {
  map: null,
  state: null,
  comms: [],
  intel: [],
  alert: null,
  lastResult: null,
  results: {},
  watching: null,
  frame: null,
  hackPrompt: null,
};

/** Local actions the phone applies to its own copy (never sent). */
export type LocalAction =
  | { type: 'LOCAL_WATCH'; cameraId: string | null }
  | { type: 'LOCAL_CLEAR_PROMPT'; hackId?: string }
  | { type: 'LOCAL_RESET' };

const MAX_RESULTS = 24;
const MAX_COMMS = 200;

export function reduceLink(d: LinkData, e: GameToCompanionEvent | LocalAction, now = Date.now()): LinkData {
  switch (e.type) {
    case 'MAP':
      // A new MAP means a (re)started session: drop what belonged to the old one.
      return { ...EMPTY_LINK, map: e.map, watching: d.watching };
    case 'SESSION_STATE': {
      const next: LinkData = { ...d, state: e.state };
      // Stop showing a feed whose camera is no longer watchable.
      if (d.watching) {
        const cam = e.state.devices.find((x) => x.id === d.watching);
        if (!cam || !cam.actions.includes('watch')) {
          next.watching = null;
          next.frame = null;
        }
      }
      return next;
    }
    case 'COMMS':
      if (d.comms.some((m) => m.id === e.message.id)) return d;
      return { ...d, comms: [...d.comms, e.message].slice(-MAX_COMMS) };
    case 'INTEL_DISCOVERED':
      if (d.intel.some((i) => i.id === e.intel.id)) return d;
      return { ...d, intel: [...d.intel, e.intel] };
    case 'ALERT_LEVEL_CHANGED':
      return { ...d, alert: { level: e.level, reason: e.reason, at: now } };
    case 'ACTION_RESULT': {
      const r: ActionFeedback = { requestId: e.requestId, accepted: e.accepted, reason: e.reason, at: now };
      const entries = Object.entries({ ...d.results, [e.requestId]: r })
        .sort((a, b) => a[1].at - b[1].at)
        .slice(-MAX_RESULTS);
      return { ...d, lastResult: r, results: Object.fromEntries(entries) };
    }
    case 'HACK_PROMPT':
      return {
        ...d,
        hackPrompt: {
          hackId: e.hackId,
          kind: e.kind,
          targetId: e.targetId,
          targetName: e.targetName,
          seed: e.seed,
          receivedAt: now,
        },
      };
    case 'CAMERA_FRAME':
      // Late frames from a camera we stopped watching are dropped.
      if (e.cameraId !== d.watching) return d;
      return {
        ...d,
        frame: {
          cameraId: e.cameraId,
          time: e.time,
          image: e.image,
          width: e.width,
          height: e.height,
          targets: e.targets,
          receivedAt: now,
        },
      };
    case 'LOCAL_WATCH':
      if (e.cameraId === d.watching) return d;
      return { ...d, watching: e.cameraId, frame: null };
    case 'LOCAL_CLEAR_PROMPT':
      if (!d.hackPrompt || (e.hackId && d.hackPrompt.hackId !== e.hackId)) return d;
      return { ...d, hackPrompt: null };
    case 'LOCAL_RESET':
      return EMPTY_LINK;
    default:
      return d;
  }
}
