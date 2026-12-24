import * as T from 'three';
import { mulberry } from './levelMesh';

// A distant ridge rendered in five batches. Colours include aerial perspective.
export function headland() {
  const group = new T.Group(),
    random = mulberry(730),
    pose = new T.Object3D();
  function batch(geo: T.BufferGeometry, count: number, build: (i: number) => number) {
    const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ fog: false }), count);
    for (let i = 0; i < count; i++) {
      pose.rotation.set(0, 0, 0);
      const tint = build(i);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, new T.Color(tint));
    }
    group.add(mesh);
  }
  batch(new T.ConeGeometry(1, 1, 7), 58, (i) => {
    const h = 2 + random() * 7;
    pose.scale.set(h * 0.13, h, h * 0.11);
    pose.position.set(148 + random() * 85, 11 + h * 0.44, -0.8);
    return i % 2 ? 0x0a121c : 0x10202a;
  });
  const height = (x: number) => 8 + 37 * Math.exp(-((x - 191) ** 2) / 3300) + 6 * Math.sin(x * 0.08);
  batch(new T.DodecahedronGeometry(1), 120, (i) => {
    const x = i * 3.2 - 69;
    pose.position.set(x, -7, -39 + random() * 15);
    pose.scale.set(19, height(x) + 11 + random() * 5, 20);
    pose.rotation.y = random() * Math.PI;
    return [0x182a3a, 0x142332, 0x101d2d, 0x172532][i % 4];
  });
  batch(new T.ConeGeometry(1, 1, 6), 160, () => {
    const x = -20 + random() * 310,
      h = 4 + random() * 13;
    pose.scale.set(h * 0.092, h, h * 0.091);
    pose.position.set(x, height(x) * 0.71 + h / 2, -10 - random() * 9);
    return 0x0c1822;
  });
  batch(new T.BoxGeometry(), 18, (i) => {
    const x = 146 + (i % 6) * 16;
    pose.position.set(
      x,
      3 + Math.floor(i / 6) * 6 + Math.sin(i * 2.7) * 1.7,
      -6 - Math.floor(i / 6) * 5 - random() * 3,
    );
    pose.scale.set(16, 9, 7);
    return [0x3a3735, 0x202a39, 0x333437][i % 3];
  });
  batch(new T.BoxGeometry(), 10, (i) => {
    pose.position.set(188 + i * 3, 46, -35);
    pose.scale.set(3.2, i % 4 === 0 ? 14 : 10, 6);
    return i % 4 === 0 ? 0x9c784f : 0x6e5740;
  });
  batch(new T.BoxGeometry(), 50, (i) => {
    pose.position.set(
      i < 20 ? 188 + i * 1.45 : 147 + (i % 10) * 9,
      i < 20 ? 49 : 4 + Math.floor((i - 20) / 10) * 6,
      i < 20 ? -31 : -1 - Math.floor((i - 20) / 10) * 5,
    );
    pose.scale.set(i < 20 ? 0.45 : 1.3, 0.82, 0.35);
    return i % 3 ? 0xffbd6a : 0xffe6ad;
  });
  return group;
}

export function lightning(time: number) {
  const phase = (time + 25) % 37;
  const elapsed = phase > 11 ? phase - 11 : phase;
  return elapsed < 0.62 ? Math.sin((Math.PI * elapsed) / 0.62) * Math.exp(-elapsed * 3.3) : 0;
}
