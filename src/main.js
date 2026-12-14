import * as THREE from 'three/webgpu';
import {
  vec2, vec3, vec4, float, atan, asin, fract, select, abs, dFdx, dFdy, texture, mix, dot, smoothstep,
  positionGeometry, normalWorld, pass, uniform, screenUV,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { paintSky, paintPlanet, paintRock, paintHull, paintLaser, paintFlash, colourTexture, dataTexture } from './textures.js';
import { makeShip } from './ship.js';
import { AsteroidField } from './asteroids.js';
import { Lasers } from './laser.js';
import { Explosions } from './effects.js';
import { CameraRig } from './cameras.js';
import { spheresHit } from './collision.js';
import { Hud } from './hud.js';

const PLANET_Z = -6000;
const PLANET_R = 400;
const WIN_R = PLANET_R * 1.5;
const MIN_SPEED = 30, MAX_SPEED = 85, START_SPEED = 50;
const BOUND_X = 50, BOUND_Y = 34;
const SKY_R = 9000;

await new Promise(r => setTimeout(r, 30));

const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 12000);

const sunDir = new THREE.Vector3(1, 0.35, 0.25).normalize();
const sun = new THREE.DirectionalLight(0xfff2dd, 3.2);
sun.position.copy(sunDir).multiplyScalar(1000);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x6677aa, 0x120c0a, 0.35));

const sphUV = d => vec2(
  atan(d.z, d.x).div(2 * Math.PI).add(0.5),
  asin(d.y.clamp(-1, 1)).div(Math.PI).add(0.5));

function wrapped(tex, st) {
  const st2 = vec2(fract(st.x.add(0.5)), st.y);
  const pick = d => select(abs(d(st).x).lessThan(abs(d(st2).x)), d(st), d(st2));
  return texture(tex, st).grad(pick(dFdx), pick(dFdy));
}

const skyTex = colourTexture(paintSky(), renderer);
const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
skyMat.colorNode = wrapped(skyTex, sphUV(positionGeometry.normalize()));
const sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 64, 32), skyMat);
sky.renderOrder = -1;
scene.add(sky);

const star = new THREE.Mesh(
  new THREE.SphereGeometry(160, 32, 16),
  new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(9, 7, 4.5) }));
scene.add(star);

const planetPaint = paintPlanet();
const planetTex = colourTexture(planetPaint.color, renderer);
const lightsTex = colourTexture(planetPaint.lights, renderer);
const sunU = uniform(sunDir);
const planetDir = positionGeometry.normalize();
const planetMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0 });
planetMat.colorNode = wrapped(planetTex, sphUV(planetDir));
const night = float(1).sub(smoothstep(-0.15, 0.1, dot(normalWorld, sunU)));
planetMat.emissiveNode = wrapped(lightsTex, sphUV(planetDir)).rgb.mul(night).mul(1.6);
const planetTilt = new THREE.Group();
planetTilt.position.set(0, 0, PLANET_Z);
planetTilt.rotation.z = 0.3;
scene.add(planetTilt);
const planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 128, 64), planetMat);
planetTilt.add(planet);

const rock = paintRock();
const rockTex = colourTexture(rock.color, renderer, true);
const rockNormal = dataTexture(rock.normal, renderer, true);
const rockMat = new THREE.MeshStandardNodeMaterial({
  map: rockTex,
  normalMap: rockNormal,
  normalScale: new THREE.Vector2(1.3, 1.3),
  roughness: 0.95,
  metalness: 0,
});

const hullPaint = paintHull();
const ship = makeShip({
  color: colourTexture(hullPaint.color, renderer),
  normal: dataTexture(hullPaint.normal, renderer),
  emissive: colourTexture(hullPaint.emissive, renderer),
});
scene.add(ship.root);

const markerMat = new THREE.MeshBasicNodeMaterial({ color: 0xff6a3a });
const field = new AsteroidField(scene, rockMat, markerMat, 90);
const lasers = new Lasers(scene, dataTexture(paintLaser(), renderer));
const explosions = new Explosions(scene, rockTex, colourTexture(paintFlash(), renderer));

const shipMarkerGeo = new THREE.CircleGeometry(6, 3);
shipMarkerGeo.rotateZ(Math.PI / 2);
shipMarkerGeo.rotateX(-Math.PI / 2);
const shipMarker = new THREE.Mesh(shipMarkerGeo, new THREE.MeshBasicNodeMaterial({ color: 0x4dff88 }));
shipMarker.layers.set(1);
ship.root.add(shipMarker);
const planetMarkerGeo = new THREE.CircleGeometry(PLANET_R, 48);
planetMarkerGeo.rotateX(-Math.PI / 2);
const planetMarker = new THREE.Mesh(planetMarkerGeo, new THREE.MeshBasicNodeMaterial({ color: 0x3a8cff }));
planetMarker.position.set(0, 0, PLANET_Z);
planetMarker.layers.set(1);
scene.add(planetMarker);

const RADAR = 110;
const radarRT = new THREE.RenderTarget(256, 256);
const radarCam = new THREE.OrthographicCamera(-RADAR, RADAR, RADAR, -RADAR, 1, 1500);
radarCam.rotation.x = -Math.PI / 2;
radarCam.layers.set(1);

const pipeline = new THREE.RenderPipeline(renderer);
const colour = pass(scene, camera).getTextureNode('output');
const speedU = uniform(0);
const hitU = uniform(0);
const aspectU = uniform(innerWidth / innerHeight);
const toCentre = screenUV.sub(0.5);
let blurred = vec3(0);
for (let i = 0; i < 8; i++) blurred = blurred.add(colour.sample(screenUV.sub(toCentre.mul(speedU.mul(i / 8)))).rgb);
const glow = bloom(colour, 0.9, 0.4, 0.85);
const vignette = float(1).sub(toCentre.length().mul(0.9).pow(2.5));
let final = blurred.div(8).add(glow.rgb).mul(vignette);
const edge = toCentre.length().mul(1.7).clamp(0, 1);
final = mix(final, vec3(1, 0.05, 0.05), hitU.mul(edge).mul(0.8));
const m = screenUV.sub(vec2(0.82, 0.04)).div(vec2(0.16, aspectU.mul(0.16)));
const r = m.sub(0.5).length();
const radarColour = texture(radarRT.texture, m).rgb.add(vec3(0.0, 0.07, 0.04));
final = select(r.lessThan(0.5), radarColour, final);
final = select(abs(r.sub(0.5)).lessThan(0.012), vec3(0.3, 1, 0.6), final);
pipeline.outputNode = vec4(final, 1);

const hud = new Hud();
const rig = new CameraRig(camera);
const keys = {};
const game = { state: 'start', speed: START_SPEED, lives: 3, score: 0, time: 0, invuln: 0, hit: 0 };
const lateral = new THREE.Vector3();
const shipVel = new THREE.Vector3();
const zero = new THREE.Vector3();

function resetGame() {
  ship.root.position.set(0, 0, 0);
  ship.hull.rotation.set(0, 0, 0);
  ship.root.visible = true;
  ship.hull.visible = true;
  lateral.set(0, 0, 0);
  shipVel.set(0, 0, 0);
  Object.assign(game, { speed: START_SPEED, lives: 3, score: 0, time: 0, invuln: 0, hit: 0 });
  field.reset();
  lasers.clear();
  explosions.clear();
}

function startIntro() {
  resetGame();
  rig.startIntro(ship.root.position);
  game.state = 'intro';
  hud.showScreen(null);
}

function gunPositions() {
  return ship.guns.map(g => g.getWorldPosition(new THREE.Vector3()));
}

function updateShip(dt) {
  const ix = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  const iy = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
  if (keys.KeyW) game.speed += 22 * dt;
  if (keys.KeyS) game.speed -= 22 * dt;
  game.speed = THREE.MathUtils.clamp(game.speed, MIN_SPEED, MAX_SPEED);
  const k = 1 - Math.exp(-6 * dt);
  lateral.x += (ix * 32 - lateral.x) * k;
  lateral.y += (iy * 24 - lateral.y) * k;
  shipVel.set(lateral.x, lateral.y, -game.speed);
  const p = ship.root.position;
  p.addScaledVector(shipVel, dt);
  if (Math.abs(p.x) > BOUND_X) { p.x = Math.sign(p.x) * BOUND_X; lateral.x = 0; }
  if (Math.abs(p.y) > BOUND_Y) { p.y = Math.sign(p.y) * BOUND_Y; lateral.y = 0; }
  ship.hull.rotation.z = -lateral.x * 0.018;
  ship.hull.rotation.x = lateral.y * 0.012;
  if (keys.Space) lasers.fire(gunPositions(), shipVel);
}

function onLaserHit(a) {
  field.kill(a);
  explosions.spawn(a.pos, a.r, a.colour);
  if (game.state === 'play') game.score++;
}

function checkCollisions() {
  if (game.invuln > 0) return;
  for (const a of field.list) {
    if (!a.alive || !spheresHit(ship.root.position, ship.radius, a.pos, a.r)) continue;
    field.kill(a);
    explosions.spawn(a.pos, a.r, a.colour);
    game.lives--;
    game.hit = 1;
    game.invuln = 2;
    if (game.lives <= 0) {
      game.state = 'over';
      ship.root.visible = false;
      shipVel.set(0, 0, 0);
      explosions.spawn(ship.root.position, 6, new THREE.Color(1, 0.7, 0.4), 40);
      hud.setFinal('over-score', game.score, game.time);
      hud.showScreen('over');
    } else {
      hud.message('-1 LIFE');
    }
    return;
  }
}

function checkWin() {
  if (ship.root.position.distanceTo(planetTilt.position) < WIN_R) {
    game.state = 'win';
    shipVel.set(0, 0, 0);
    hud.setFinal('win-score', game.score, game.time);
    hud.showScreen('win');
  }
}

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  const s = game.state;
  if (e.code === 'Enter') {
    if (s === 'start') startIntro();
    else if (s === 'intro') { rig.intro = null; game.state = 'play'; }
  } else if (e.code === 'KeyP') {
    if (s === 'play') { game.state = 'paused'; hud.showScreen('pause'); }
    else if (s === 'paused') { game.state = 'play'; hud.showScreen(null); }
  } else if (e.code === 'KeyG') {
    if (s === 'play' || s === 'paused') {
      game.state = 'god';
      hud.showScreen(null);
      rig.startFree();
    } else if (s === 'god') {
      game.state = 'godReturn';
      rig.startReturn(ship.root.position);
    }
  } else if (e.code === 'KeyC') {
    if (s === 'play') rig.switchView(ship.root.position, shipVel);
  } else if (e.code === 'KeyR') {
    if (s === 'play' || s === 'paused' || s === 'over' || s === 'win') startIntro();
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const canvas = renderer.domElement;
let dragging = false, lastX = 0, lastY = 0;
canvas.addEventListener('pointerdown', e => {
  if (game.state !== 'god') return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!dragging || game.state !== 'god') return;
  rig.turnFree(e.clientX - lastX, e.clientY - lastY);
  lastX = e.clientX;
  lastY = e.clientY;
});
canvas.addEventListener('pointerup', () => { dragging = false; });

function resize() {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  aspectU.value = camera.aspect;
}
addEventListener('resize', resize);
resize();

rig.startIntro(ship.root.position);
rig.apply();
hud.showScreen('start');
document.getElementById('loading').remove();

const MODE_LABEL = { god: 'GOD MODE · game paused', godReturn: 'returning to the game…' };
let last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const realDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const s = game.state;
  const frozen = s === 'paused' || s === 'god' || s === 'godReturn';
  const dt = frozen ? 0 : realDt;

  if (s === 'play') {
    game.time += dt;
    updateShip(dt);
  } else if (s !== 'over') {
    shipVel.set(0, 0, 0);
  }

  field.update(dt);
  lasers.update(dt, field, onLaserHit);
  explosions.update(dt);
  ship.animate(dt, s === 'play' ? game.speed : 20);
  planet.rotation.y += dt * 0.015;

  if (game.state === 'play') {
    game.invuln = Math.max(0, game.invuln - dt);
    ship.hull.visible = game.invuln <= 0 || Math.floor(game.invuln * 10) % 2 === 0;
    checkCollisions();
    if (game.state === 'play') checkWin();
  }
  game.hit = Math.max(0, game.hit - realDt * 1.8);

  if (s === 'start') rig.updateIntro(0, ship.root.position);
  else if (s === 'intro') { if (rig.updateIntro(realDt, ship.root.position)) game.state = 'play'; }
  else if (s === 'god') rig.updateFree(realDt, keys);
  else if (s === 'godReturn') { if (rig.stepTransition(realDt, ship.root.position, zero)) game.state = 'play'; }
  else rig.update(dt, ship.root.position, shipVel);
  rig.apply();

  sky.position.copy(camera.position);
  star.position.copy(camera.position).addScaledVector(sunDir, SKY_R * 0.9);

  const sp = ship.root.position;
  radarCam.position.set(sp.x, sp.y + 600, sp.z - RADAR * 0.75);
  speedU.value = s === 'play' ? 0.05 * Math.max(0, game.speed - 45) / 40 : 0;
  hitU.value = game.hit;

  const distance = sp.distanceTo(planetTilt.position) - WIN_R;
  hud.update(realDt, game, distance, MODE_LABEL[game.state] || (rig.view === 'cockpit' && s === 'play' ? 'COCKPIT' : ''));

  renderer.setRenderTarget(radarRT);
  renderer.render(scene, radarCam);
  renderer.setRenderTarget(null);
  pipeline.render();
});
