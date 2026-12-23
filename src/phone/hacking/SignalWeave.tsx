/**
 * Signal Weave is gone. The game's old desktop fallback (src/game/ui/desktopLink.tsx, outside the
 * phone's lane) still imports this name, so it gets the new breach. Delete this file with that import.
 */
export { Breach as SignalWeave } from './Breach';
