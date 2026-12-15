import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const app = document.querySelector('#app');
app.innerHTML = `
  <canvas id="scene"></canvas>
  <div class="crosshair"></div>
  <div class="hint"><kbd>WASD</kbd> move <span>•</span> right-drag look <span>•</span> click NPC or <kbd>Space</kbd> stab</div>
  <div class="status">Tactical NPC</div>
`;

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc8d0ca);
scene.fog = new THREE.Fog(0xc8d0ca, 9, 18);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 1.65, 6.2);
camera.rotation.order = 'YXZ';
camera.rotation.set(-0.035, 0, 0);
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xe6edf4, 0x3b3d32, 2.2));
const sun = new THREE.DirectionalLight(0xfff1d2, 3.2);
sun.position.set(-4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -5;
sun.shadow.camera.right = 5;
sun.shadow.camera.top = 5;
sun.shadow.camera.bottom = -5;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(8, 64),
  new THREE.MeshStandardMaterial({ color: 0x777c72, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const ring = new THREE.Mesh(
  new THREE.RingGeometry(1.55, 1.58, 64),
  new THREE.MeshBasicMaterial({ color: 0xb6bdaf, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.012;
scene.add(ring);

const loader = new GLTFLoader();
let npc = null;
let mixer = null;
let idleAction = null;
let walkingAction = null;
let walkActive = false;
let bloodEffects = [];
let attackTime = 0;
let stabCount = 0;
let npcHealth = 1;

loader.load(`${import.meta.env.BASE_URL}assets/tactical_guy/scene.gltf`, (gltf) => {
  npc = gltf.scene;
  npc.position.set(0, 0, 0);
  npc.rotation.y = 0.12;
  npc.scale.setScalar(1);
  npc.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(npc);

  mixer = new THREE.AnimationMixer(npc);
  const idleClip = gltf.animations.find((clip) => clip.name === 'Idle');
  const walkingClip = gltf.animations.find((clip) => clip.name === 'Walking');
  idleAction = idleClip ? mixer.clipAction(idleClip) : null;
  walkingAction = walkingClip ? mixer.clipAction(walkingClip) : null;
  if (idleAction) idleAction.play();
  document.querySelector('.status').textContent = 'Tactical NPC • Ready';
});

const swordGroup = new THREE.Group();
const blade = new THREE.Mesh(
  new THREE.BoxGeometry(0.07, 1.25, 0.025),
  new THREE.MeshStandardMaterial({ color: 0xbfc7c8, metalness: 0.9, roughness: 0.25 })
);
blade.position.y = 0.62;
blade.castShadow = true;
const guard = new THREE.Mesh(
  new THREE.BoxGeometry(0.34, 0.055, 0.08),
  new THREE.MeshStandardMaterial({ color: 0x777d7d, metalness: 0.8, roughness: 0.3 })
);
guard.position.y = -0.02;
const grip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045, 0.045, 0.26, 12),
  new THREE.MeshStandardMaterial({ color: 0x252323, roughness: 0.8 })
);
grip.position.y = -0.16;
swordGroup.add(blade, guard, grip);
swordGroup.scale.setScalar(0.25);
swordGroup.position.set(0.1, -0.28, -1.1);
swordGroup.rotation.set(0.05, 0.2, -0.55);
camera.add(swordGroup);

const moveKeys = new Set();
const movement = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const mapBounds = 7.25;
const moveSpeed = 3.5;
const lookSensitivity = 0.0025;
let isLooking = false;

function spawnBlood(origin) {
  const count = 70;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = origin.x;
    positions[i * 3 + 1] = origin.y;
    positions[i * 3 + 2] = origin.z;
    velocities.push(new THREE.Vector3(
      (Math.random() - 0.25) * 2.2,
      0.8 + Math.random() * 2.4,
      (Math.random() - 0.5) * 2.0
    ));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0x8f0505,
    size: 0.045,
    sizeAttenuation: true,
    transparent: true,
    opacity: 1
  });
  const particles = new THREE.Points(geometry, material);
  particles.userData.velocities = velocities;
  particles.userData.life = 1.5;
  scene.add(particles);
  bloodEffects.push(particles);
}

function stab() {
  if (!npc || attackTime > 0) return;
  attackTime = 0.48;
  stabCount++;
  npcHealth = Math.max(0, npcHealth - 0.34);
  const hitOrigin = new THREE.Vector3(0.02, 1.28, 0);
  const towardCamera = new THREE.Vector3().subVectors(camera.position, npc.position);
  towardCamera.y = 0;
  hitOrigin.addScaledVector(towardCamera.normalize(), 0.42);
  spawnBlood(hitOrigin);
  document.querySelector('.status').textContent = `Tactical NPC • Hits: ${stabCount}`;

  if (walkingAction) {
    walkingAction.stop();
  }
  walkActive = false;
  if (idleAction) idleAction.reset().play();
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button === 2) {
    isLooking = true;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
    return;
  }
  if (event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  if (npc && raycaster.intersectObject(npc, true).length) {
    stab();
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!isLooking) return;
  camera.rotation.y -= event.movementX * lookSensitivity;
  camera.rotation.x = THREE.MathUtils.clamp(
    camera.rotation.x - event.movementY * lookSensitivity,
    -1.2,
    1.2
  );
});

canvas.addEventListener('pointerup', (event) => {
  if (event.button === 2) isLooking = false;
});
canvas.addEventListener('pointercancel', () => {
  isLooking = false;
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    moveKeys.add(event.code);
    event.preventDefault();
  } else if (event.code === 'Space') {
    event.preventDefault();
    stab();
  }
});

window.addEventListener('keyup', (event) => moveKeys.delete(event.code));
window.addEventListener('blur', () => moveKeys.clear());

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  if (mixer) mixer.update(delta);

  forward.set(-Math.sin(camera.rotation.y), 0, -Math.cos(camera.rotation.y));
  right.set(-forward.z, 0, forward.x);
  movement.set(0, 0, 0);
  if (moveKeys.has('KeyW') || moveKeys.has('ArrowUp')) movement.add(forward);
  if (moveKeys.has('KeyS') || moveKeys.has('ArrowDown')) movement.sub(forward);
  if (moveKeys.has('KeyD') || moveKeys.has('ArrowRight')) movement.add(right);
  if (moveKeys.has('KeyA') || moveKeys.has('ArrowLeft')) movement.sub(right);
  if (movement.lengthSq() > 0) {
    movement.normalize().multiplyScalar(moveSpeed * delta);
    camera.position.add(movement);
    const distanceFromCenter = Math.hypot(camera.position.x, camera.position.z);
    if (distanceFromCenter > mapBounds) {
      camera.position.x *= mapBounds / distanceFromCenter;
      camera.position.z *= mapBounds / distanceFromCenter;
    }
  }

  if (npc) {
    npc.position.y = Math.sin(elapsed * 1.7) * 0.012;
  }

  if (attackTime > 0) {
    attackTime -= delta;
    const progress = 1 - Math.max(0, attackTime) / 0.48;
    const reach = Math.sin(progress * Math.PI);
    swordGroup.position.set(0.1 - reach * 0.12, -0.28 + reach * 0.05, -1.1 - reach * 0.25);
    swordGroup.rotation.set(0.05 - reach * 0.45, 0.2, -0.55 + reach * 0.55);
  } else {
    swordGroup.position.set(0.1, -0.28, -1.1);
    swordGroup.rotation.set(0.05, 0.2, -0.55);
  }

  for (let i = bloodEffects.length - 1; i >= 0; i--) {
    const particles = bloodEffects[i];
    particles.userData.life -= delta;
    const geometry = particles.geometry;
    const position = geometry.attributes.position;
    const velocities = particles.userData.velocities;
    for (let j = 0; j < velocities.length; j++) {
      const velocity = velocities[j];
      velocity.y -= 7.5 * delta;
      position.array[j * 3] += velocity.x * delta;
      position.array[j * 3 + 1] += velocity.y * delta;
      position.array[j * 3 + 2] += velocity.z * delta;
      if (position.array[j * 3 + 1] < 0.025) {
        position.array[j * 3 + 1] = 0.025;
        velocity.set(0, 0, 0);
      }
    }
    position.needsUpdate = true;
    particles.material.opacity = Math.max(0, particles.userData.life / 1.5);
    if (particles.userData.life <= 0) {
      scene.remove(particles);
      geometry.dispose();
      particles.material.dispose();
      bloodEffects.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
