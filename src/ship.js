import * as THREE from 'three/webgpu';

export function makeShip(tex) {
  const hullMat = new THREE.MeshStandardNodeMaterial({
    map: tex.color,
    normalMap: tex.normal,
    emissiveMap: tex.emissive,
    emissive: 0xffffff,
    emissiveIntensity: 2.5,
    roughness: 0.45,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardNodeMaterial({
    color: 0x3a3f49,
    normalMap: tex.normal,
    roughness: 0.55,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshStandardNodeMaterial({
    color: 0x16304a,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
  });
  const flameMat = new THREE.MeshBasicNodeMaterial({
    color: new THREE.Color(1.6, 0.75, 0.3),
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.1, 6, 20), hullMat);
  body.rotation.x = -Math.PI / 2;
  hull.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 20), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.1;
  hull.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  canopy.scale.set(1, 0.8, 1.9);
  canopy.position.set(0, 0.55, -1.3);
  hull.add(canopy);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 1.6), hullMat);
  fin.position.set(0, 1.15, 2.0);
  hull.add(fin);

  const dish = new THREE.Group();
  dish.position.set(0, 1.85, 2.2);
  hull.add(dish);
  const dishMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.1, 0.12, 16), darkMat);
  dishMesh.rotation.z = 0.4;
  dish.add(dishMesh);

  const flames = [];
  const guns = [];

  const mainFlame = new THREE.Group();
  mainFlame.position.z = 3.0;
  hull.add(mainFlame);
  const mainCone = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3, 16, 1, true), flameMat);
  mainCone.rotation.x = Math.PI / 2;
  mainCone.position.z = 1.5;
  mainFlame.add(mainCone);
  flames.push(mainFlame);

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.9, -0.15, 0.8);
    wing.rotation.z = side * 0.06;
    hull.add(wing);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.2), hullMat);
    plate.position.x = side * 1.6;
    wing.add(plate);

    const engine = new THREE.Group();
    engine.position.set(side * 3.0, 0, 0.3);
    wing.add(engine);

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 3.0, 16), darkMat);
    pod.rotation.x = -Math.PI / 2;
    engine.add(pod);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.08, 8, 24), hullMat);
    ring.position.z = 1.5;
    engine.add(ring);

    const flame = new THREE.Group();
    flame.position.z = 1.5;
    engine.add(flame);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.4, 14, 1, true), flameMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 1.2;
    flame.add(cone);
    flames.push(flame);

    const gun = new THREE.Object3D();
    gun.position.set(0, 0, -2.2);
    engine.add(gun);
    guns.push(gun);
  }

  let time = 0;
  return {
    root,
    hull,
    guns,
    radius: 3,
    animate(dt, speed) {
      time += dt;
      flames.forEach((f, i) => {
        const flicker = 1 + 0.15 * Math.sin(time * 40 + i * 2.1) + 0.08 * Math.sin(time * 67 + i);
        f.scale.set(0.8, 0.8, (0.3 + speed / 140) * flicker);
      });
      dish.rotation.y += dt * 3;
    },
  };
}
