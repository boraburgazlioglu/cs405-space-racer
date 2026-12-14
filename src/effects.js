import * as THREE from 'three/webgpu';

const PIECES = 14;

export class Explosions {
  constructor(scene, rockTex, flashTex) {
    this.max = 320;
    const mat = new THREE.MeshStandardNodeMaterial({ map: rockTex, roughness: 0.9 });
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), mat, this.max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.pieces = [];
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < this.max; i++) {
      this.mesh.setColorAt(i, white);
      this.pieces.push({
        pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0),
        spin: 0, size: 0, life: 0,
      });
    }
    this.flashes = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.SpriteNodeMaterial({
        map: flashTex,
        color: new THREE.Color(3, 2.2, 1.4),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.flashes.push({ sprite: s, life: 0, size: 1 });
    }
    this.next = 0;
    this.matrix = new THREE.Matrix4();
    this.dq = new THREE.Quaternion();
    this.hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.clear();
  }

  spawn(pos, radius, colour, count = PIECES) {
    for (let k = 0; k < count; k++) {
      const p = this.pieces[this.next];
      this.mesh.setColorAt(this.next, colour);
      this.next = (this.next + 1) % this.max;
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      p.pos.copy(pos).addScaledVector(dir, radius * 0.5);
      p.vel.copy(dir).multiplyScalar(10 + Math.random() * 25);
      p.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      p.spin = 2 + Math.random() * 6;
      p.size = radius * (0.15 + Math.random() * 0.25);
      p.life = 1.5 + Math.random();
    }
    this.mesh.instanceColor.needsUpdate = true;
    const f = this.flashes.find(x => x.life <= 0) || this.flashes[0];
    f.life = 0.6;
    f.size = radius * 4;
    f.sprite.position.copy(pos);
    f.sprite.visible = true;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.pieces[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      this.dq.setFromAxisAngle(p.axis, p.spin * dt);
      p.q.premultiply(this.dq);
      const s = p.size * Math.min(1, p.life);
      if (p.life <= 0) this.mesh.setMatrixAt(i, this.hidden);
      else this.mesh.setMatrixAt(i, this.matrix.compose(p.pos, p.q, new THREE.Vector3(s, s, s)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / 0.6);
      f.sprite.scale.setScalar(f.size * (1.3 - k * 0.7));
      f.sprite.material.opacity = k;
      if (f.life <= 0) f.sprite.visible = false;
    }
  }

  clear() {
    for (let i = 0; i < this.max; i++) {
      this.pieces[i].life = 0;
      this.mesh.setMatrixAt(i, this.hidden);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const f of this.flashes) { f.life = 0; f.sprite.visible = false; }
  }
}
