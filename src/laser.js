import * as THREE from 'three/webgpu';
import { segmentSphere } from './collision.js';

const BOLT_SPEED = 450;
const FIRE_DELAY = 0.18;
const LIFE = 1.4;

export class Lasers {
  constructor(scene, alphaTex) {
    this.material = new THREE.MeshBasicNodeMaterial({
      color: new THREE.Color(8, 1.2, 0.8),
      alphaMap: alphaTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flat = new THREE.PlaneGeometry(1.4, 14);
    flat.rotateX(-Math.PI / 2);
    const upright = flat.clone();
    upright.rotateZ(Math.PI / 2);

    this.bolts = [];
    for (let i = 0; i < 40; i++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(flat, this.material), new THREE.Mesh(upright, this.material));
      group.visible = false;
      scene.add(group);
      this.bolts.push({ group, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, alive: false });
    }
    this.cooldown = 0;
    this.prev = new THREE.Vector3();
  }

  fire(origins, shipVel) {
    if (this.cooldown > 0) return false;
    for (const o of origins) {
      const b = this.bolts.find(x => !x.alive);
      if (!b) break;
      b.pos.copy(o);
      b.vel.set(0, 0, -BOLT_SPEED).add(shipVel);
      b.life = LIFE;
      b.alive = true;
      b.group.visible = true;
      b.group.position.copy(b.pos);
    }
    this.cooldown = FIRE_DELAY;
    return true;
  }

  update(dt, field, onHit) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const b of this.bolts) {
      if (!b.alive) continue;
      this.prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;
      let best = null, bestT = Infinity;
      for (const a of field.list) {
        if (!a.alive) continue;
        const t = segmentSphere(this.prev, b.pos, a.pos, a.r);
        if (t !== null && t < bestT) { bestT = t; best = a; }
      }
      if (best) {
        b.alive = false;
        onHit(best);
      }
      if (b.life <= 0) b.alive = false;
      b.group.visible = b.alive;
      b.group.position.copy(b.pos);
    }
  }

  clear() {
    for (const b of this.bolts) { b.alive = false; b.group.visible = false; }
    this.cooldown = 0;
  }
}
