import * as THREE from 'three/webgpu';
import { rng, noise3 } from './noise.js';

export const FIELD_X = 55, FIELD_Y = 38;

function rockGeometry(seed) {
  const g = new THREE.SphereGeometry(1, 40, 24);
  const n = noise3(seed);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const big = n(v.x * 1.4 + 5, v.y * 1.4, v.z * 1.4);
    const small = n(v.x * 4 + 9, v.y * 4 + 3, v.z * 4);
    v.multiplyScalar(0.72 + big * 0.45 + small * 0.12);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export class AsteroidField {
  constructor(scene, material, markerMaterial, count = 90) {
    this.count = count;
    this.kinds = 3;
    this.perKind = Math.ceil(count / this.kinds);
    this.meshes = [];
    for (let k = 0; k < this.kinds; k++) {
      const mesh = new THREE.InstancedMesh(rockGeometry(100 + k * 17), material, this.perKind);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.meshes.push(mesh);
    }
    const markerGeo = new THREE.CircleGeometry(1, 16);
    markerGeo.rotateX(-Math.PI / 2);
    this.markers = new THREE.InstancedMesh(markerGeo, markerMaterial, count);
    this.markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.markers.frustumCulled = false;
    this.markers.layers.set(1);
    scene.add(this.markers);
    this.list = [];
    this.matrix = new THREE.Matrix4();
    this.spin = new THREE.Quaternion();
    this.reset();
  }

  reset() {
    const R = rng(405);
    this.list = [];
    const colour = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      const kind = i % this.kinds;
      const slot = Math.floor(i / this.kinds);
      const near = R() < 0.5;
      const pos = new THREE.Vector3(
        near ? (R() - 0.5) * 24 : (R() - 0.5) * 100,
        near ? (R() - 0.5) * 16 : (R() - 0.5) * 66,
        -350 - ((i + R() * 0.8) / this.count) * 4950,
      );
      const size = 3 + R() * R() * 10;
      const scale = new THREE.Vector3(1 + (R() - 0.5) * 0.5, 1 + (R() - 0.5) * 0.5, 1 + (R() - 0.5) * 0.5).multiplyScalar(size);
      const vel = R() < 0.45
        ? new THREE.Vector3((R() - 0.5) * 16, (R() - 0.5) * 10, (R() - 0.5) * 6)
        : new THREE.Vector3();
      const axis = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R() * Math.PI * 2);
      colour.setHSL(0.04 + R() * 0.08, 0.12 + R() * 0.3, 0.38 + R() * 0.32);
      this.meshes[kind].setColorAt(slot, colour);
      this.list.push({
        kind, slot, pos, vel, scale, axis, q,
        spin: 0.2 + R() * 1.3,
        r: (scale.x + scale.y + scale.z) / 3,
        colour: colour.clone(),
        alive: true,
      });
    }
    for (const m of this.meshes) m.instanceColor.needsUpdate = true;
    this.update(0);
  }

  kill(a) {
    a.alive = false;
  }

  update(dt) {
    const M = this.matrix;
    const flat = new THREE.Quaternion();
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i];
      const mesh = this.meshes[a.kind];
      if (!a.alive) {
        M.makeScale(0, 0, 0);
        mesh.setMatrixAt(a.slot, M);
        this.markers.setMatrixAt(i, M);
        continue;
      }
      a.pos.addScaledVector(a.vel, dt);
      if (Math.abs(a.pos.x) > FIELD_X) a.vel.x = -Math.sign(a.pos.x) * Math.abs(a.vel.x);
      if (Math.abs(a.pos.y) > FIELD_Y) a.vel.y = -Math.sign(a.pos.y) * Math.abs(a.vel.y);
      this.spin.setFromAxisAngle(a.axis, a.spin * dt);
      a.q.premultiply(this.spin);
      M.compose(a.pos, a.q, a.scale);
      mesh.setMatrixAt(a.slot, M);
      M.compose(a.pos, flat, new THREE.Vector3(a.r, a.r, a.r));
      this.markers.setMatrixAt(i, M);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    this.markers.instanceMatrix.needsUpdate = true;
  }
}
