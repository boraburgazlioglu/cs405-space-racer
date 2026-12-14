import * as THREE from 'three/webgpu';

export function bezier(p0, p1, p2, p3, t, out = new THREE.Vector3()) {
  const a = p0.clone().lerp(p1, t);
  const b = p1.clone().lerp(p2, t);
  const c = p2.clone().lerp(p3, t);
  const d = a.lerp(b, t);
  const e = b.lerp(c, t);
  return out.copy(d.lerp(e, t));
}

export function bezierTangent(p0, p1, p2, p3, t, out = new THREE.Vector3()) {
  const s = 1 - t;
  out.set(0, 0, 0);
  out.addScaledVector(p1.clone().sub(p0), 3 * s * s);
  out.addScaledVector(p2.clone().sub(p1), 6 * s * t);
  out.addScaledVector(p3.clone().sub(p2), 3 * t * t);
  return out;
}

export class PiecewiseBezier {
  constructor(anchors, firstHandle, inHandles, duration) {
    this.segments = [];
    let outHandle = firstHandle;
    for (let i = 0; i < anchors.length - 1; i++) {
      const p0 = anchors[i], p2 = inHandles[i], p3 = anchors[i + 1];
      this.segments.push([p0, outHandle, p2, p3]);
      outHandle = p3.clone().multiplyScalar(2).sub(p2);
    }
    this.duration = duration;
    this.u = 0;
  }

  advance(dt) {
    this.u = Math.min(1, this.u + dt / this.duration);
    return this.u >= 1;
  }

  evaluate(out, velocity) {
    const n = this.segments.length;
    const i = Math.min(n - 1, Math.floor(this.u * n));
    const t = this.u * n - i;
    const seg = this.segments[i];
    bezier(seg[0], seg[1], seg[2], seg[3], t, out);
    if (velocity) {
      bezierTangent(seg[0], seg[1], seg[2], seg[3], t, velocity);
      velocity.multiplyScalar(n / this.duration);
    }
    return out;
  }
}
