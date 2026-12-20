/**
 * The mock companion (phone.html?mock=1). Loaded lazily by App so players linking to a real
 * game never download the mock estate, session and feed painter.
 */
import { Companion } from './App';
import { useMockGhostlink } from './useMockGhostlink';

export default function MockLinked() {
  const g = useMockGhostlink();
  return <Companion g={g} code="MOCK" onReset={() => undefined} />;
}
