import * as THREE from 'three/webgpu';
import { bezier, bezierTangent, PiecewiseBezier } from './bezier.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const VIEWS = {
  chase: { pos: V(0, 5, 17), look: V(0, 1.2, -30) },
  cockpit: { pos: V(0, 1.05, -1.6), look: V(0, 1.0, -60) },
};

const CHASE_LAG = 0.5;

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.lookVel = new THREE.Vector3();
    this.view = 'chase';
    this.trans = null;
    this.intro = null;
    this.free = null;
  }

  startIntro(shipPos) {
    const chase = VIEWS.chase;
    this.intro = {
      path: new PiecewiseBezier(
        [V(80, 40, -160), V(-40, 14, -40), chase.pos.clone()],
        V(40, 30, -175),
        [V(-10, 22, -95), V(-12, 6, 32)],
        5.2,
      ),
      look: [V(0, 0.5, 0), V(0, 0.5, 0), chase.look.clone(), chase.look.clone()],
    };
    this.view = 'chase';
    this.trans = null;
    this.updateIntro(0, shipPos);
  }

  updateIntro(dt, shipPos) {
    const it = this.intro;
    const done = it.path.advance(dt);
    const local = new THREE.Vector3(), localVel = new THREE.Vector3();
    it.path.evaluate(local, localVel);
    this.pos.copy(shipPos).add(local);
    this.vel.copy(localVel);
    const u = it.path.u;
    bezier(it.look[0], it.look[1], it.look[2], it.look[3], u, this.look).add(shipPos);
    this.lookVel.set(0, 0, 0);
    if (done) this.intro = null;
    return done;
  }

  switchView(shipPos, shipVel) {
    if (this.trans) return;
    this.startTransition(this.view === 'chase' ? 'cockpit' : 'chase', 1.0, shipPos, shipVel);
  }

  startTransition(to, duration, shipPos, shipVel) {
    const target = VIEWS[to];
    const p0 = this.pos.clone().sub(shipPos);
    const l0 = this.look.clone().sub(shipPos);
    const relVel = this.vel.clone().sub(shipVel);
    const relLookVel = this.lookVel.clone().sub(shipVel);
    this.trans = {
      to,
      duration,
      t: 0,
      P: [p0, p0.clone().addScaledVector(relVel, duration / 3), target.pos.clone(), target.pos.clone()],
      L: [l0, l0.clone().addScaledVector(relLookVel, duration / 3), target.look.clone(), target.look.clone()],
    };
  }

  stepTransition(dt, shipPos, shipVel) {
    const tr = this.trans;
    tr.t = Math.min(1, tr.t + dt / tr.duration);
    const p = bezier(tr.P[0], tr.P[1], tr.P[2], tr.P[3], tr.t);
    const v = bezierTangent(tr.P[0], tr.P[1], tr.P[2], tr.P[3], tr.t).divideScalar(tr.duration);
    this.pos.copy(shipPos).add(p);
    this.vel.copy(shipVel).add(v);
    const l = bezier(tr.L[0], tr.L[1], tr.L[2], tr.L[3], tr.t);
    const lv = bezierTangent(tr.L[0], tr.L[1], tr.L[2], tr.L[3], tr.t).divideScalar(tr.duration);
    this.look.copy(shipPos).add(l);
    this.lookVel.copy(shipVel).add(lv);
    if (tr.t >= 1) {
      this.view = tr.to;
      this.trans = null;
      return true;
    }
    return false;
  }

  follow(point, velocity, target, targetVel, T, u) {
    const p0 = point.clone();
    const p1 = p0.clone().addScaledVector(velocity, T / 3);
    const p3 = target.clone().addScaledVector(targetVel, T);
    const p2 = p3.clone().addScaledVector(targetVel, -T / 3);
    bezier(p0, p1, p2, p3, u, point);
    bezierTangent(p0, p1, p2, p3, u, velocity).divideScalar(T);
  }

  update(dt, shipPos, shipVel) {
    if (this.trans) {
      this.stepTransition(dt, shipPos, shipVel);
      return;
    }
    const v = VIEWS[this.view];
    if (this.view === 'cockpit') {
      this.pos.copy(shipPos).add(v.pos);
      this.look.copy(shipPos).add(v.look);
      this.vel.copy(shipVel);
      this.lookVel.copy(shipVel);
      return;
    }
    if (dt <= 0) return;
    const u = Math.min(1, dt / CHASE_LAG);
    this.follow(this.pos, this.vel, shipPos.clone().add(v.pos), shipVel, CHASE_LAG, u);
    this.follow(this.look, this.lookVel, shipPos.clone().add(v.look), shipVel, CHASE_LAG, u);
  }

  startFree() {
    if (this.trans) {
      this.view = this.trans.to;
      this.trans = null;
    }
    const dir = this.look.clone().sub(this.pos).normalize();
    this.free = { yaw: Math.atan2(dir.x, dir.z), pitch: Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)) };
    this.vel.set(0, 0, 0);
    this.lookVel.set(0, 0, 0);
  }

  turnFree(dx, dy) {
    this.free.yaw -= dx * 0.004;
    this.free.pitch = THREE.MathUtils.clamp(this.free.pitch - dy * 0.004, -1.5, 1.5);
  }

  updateFree(dt, keys) {
    const { yaw, pitch } = this.free;
    const fwd = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = V(-Math.cos(yaw), 0, Math.sin(yaw));
    const move = new THREE.Vector3();
    if (keys.KeyW) move.add(fwd);
    if (keys.KeyS) move.sub(fwd);
    if (keys.KeyD) move.add(right);
    if (keys.KeyA) move.sub(right);
    if (keys.KeyE) move.y += 1;
    if (keys.KeyQ) move.y -= 1;
    const speed = keys.ShiftLeft || keys.ShiftRight ? 160 : 40;
    this.vel.copy(move).multiplyScalar(speed);
    this.pos.addScaledVector(this.vel, dt);
    this.look.copy(this.pos).addScaledVector(fwd, 20);
    this.lookVel.copy(this.vel);
  }

  startReturn(shipPos) {
    this.free = null;
    this.startTransition(this.view, 1.8, shipPos, new THREE.Vector3());
  }

  apply() {
    this.cam.position.copy(this.pos);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.look);
  }
}
