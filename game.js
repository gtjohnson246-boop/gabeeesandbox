import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";

const canvas = document.querySelector("#world");
const startScreen = document.querySelector("#start-screen");
const pauseScreen = document.querySelector("#pause-screen");
const prompt = document.querySelector("#prompt");
const toast = document.querySelector("#toast");
const playerPosition = new THREE.Vector3(0, 1.7, 8);
const clock = new THREE.Clock();
const loader = new GLTFLoader();
const keys = new Set();
const targets = [];
const colliders = [];

const scene = new THREE.Scene();
scene.background = new THREE.Color("#b5c3c0");
scene.fog = new THREE.Fog("#b5c3c0", 22, 48);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 100);
camera.position.copy(playerPosition);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

scene.add(new THREE.HemisphereLight("#edf4e9", "#65716a", 2.2));
const sun = new THREE.DirectionalLight("#fff4d8", 3.2);
sun.position.set(-8, 15, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -23;
sun.shadow.camera.right = 23;
sun.shadow.camera.top = 23;
sun.shadow.camera.bottom = -23;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(48, 48),
  new THREE.MeshStandardMaterial({ color: "#b8c2bd", roughness: 0.92 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(48, 48, "#7b8b83", "#9aa79f");
grid.position.y = 0.012;
grid.material.transparent = true;
grid.material.opacity = 0.46;
scene.add(grid);

const boundaryMaterial = new THREE.MeshStandardMaterial({ color: "#84918b", roughness: 0.9 });
for (const [x, z, width, depth] of [[0, -24, 48, 0.24], [0, 24, 48, 0.24], [-24, 0, 0.24, 48], [24, 0, 0.24, 48]]) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, depth), boundaryMaterial);
  wall.position.set(x, 0.11, z);
  wall.receiveShadow = true;
  scene.add(wall);
}

const mats = {
  dark: new THREE.MeshStandardMaterial({ color: "#35403d", roughness: 0.76 }),
  lime: new THREE.MeshStandardMaterial({ color: "#c2f289", roughness: 0.55 }),
  coral: new THREE.MeshStandardMaterial({ color: "#d97858", roughness: 0.72 }),
  cream: new THREE.MeshStandardMaterial({ color: "#e5ddc8", roughness: 0.8 }),
  blue: new THREE.MeshStandardMaterial({ color: "#6d9c9b", roughness: 0.8 }),
  wood: new THREE.MeshStandardMaterial({ color: "#9b7955", roughness: 0.88 }),
};

function box(width, height, depth, material, position, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  colliders.push({ x: position[0], z: position[2], halfWidth: width / 2, halfDepth: depth / 2 });
  return mesh;
}

function canOccupy(x, z) {
  const playerRadius = 0.38;
  for (const collider of colliders) {
    if (collider.disabled) continue;
    const closestX = THREE.MathUtils.clamp(x, collider.x - collider.halfWidth, collider.x + collider.halfWidth);
    const closestZ = THREE.MathUtils.clamp(z, collider.z - collider.halfDepth, collider.z + collider.halfDepth);
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < playerRadius * playerRadius) return false;
  }
  return true;
}

function movePlayerAxis(axis, amount) {
  const nextX = axis === "x" ? playerPosition.x + amount : playerPosition.x;
  const nextZ = axis === "z" ? playerPosition.z + amount : playerPosition.z;
  if (canOccupy(nextX, nextZ)) {
    playerPosition.x = nextX;
    playerPosition.z = nextZ;
  }
}

function makeTarget(x, z, color, label) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  colliders.push({ x, z, halfWidth: 0.5, halfDepth: 0.5 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.18, 12), mats.dark);
  base.position.y = 0.09;
  base.castShadow = true;
  group.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.18, 8), mats.wood);
  post.position.y = 0.74;
  post.castShadow = true;
  group.add(post);
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.84 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.43, 0.78, 10), bodyMat);
  body.position.y = 1.34;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), mats.cream);
  head.position.y = 1.93;
  head.castShadow = true;
  group.add(head);
  const targetDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 12), mats.coral);
  targetDisk.rotation.x = Math.PI / 2;
  targetDisk.position.set(0, 1.35, 0.385);
  group.add(targetDisk);
  scene.add(group);
  const collider = colliders[colliders.length - 1];
  targets.push({ group, health: 3, label, center: new THREE.Vector3(x, 1.35, z), collider });
}

makeTarget(-5, -9, "#6d9c9b", "BLUE TARGET");
makeTarget(0, -12, "#d4a967", "CENTER TARGET");
makeTarget(5, -9, "#bd7661", "CORAL TARGET");

// A few simple forms make the map feel like a usable test space without cluttering it.
box(2.4, 0.55, 2.4, mats.dark, [-8, 0.275, -3]);
box(2.0, 1.1, 2.0, mats.blue, [-8, 1.1, -3]);
box(2.4, 0.55, 2.4, mats.dark, [8, 0.275, -3]);
box(2.0, 1.1, 2.0, mats.coral, [8, 1.1, -3]);
for (let i = 0; i < 4; i++) box(1.05, 0.42, 0.9, i % 2 ? mats.wood : mats.cream, [-3.6 + i * 1.1, 0.21, 2.4], true);
box(3.2, 0.16, 1.4, mats.lime, [0, 0.08, -17], false);
box(0.12, 0.2, 3.4, mats.dark, [-1.6, 0.1, -17], false);
box(0.12, 0.2, 3.4, mats.dark, [1.6, 0.1, -17], false);

const pedestal = new THREE.Group();
pedestal.position.set(0, 0, 4.1);
scene.add(pedestal);
const pedestalTop = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.82, 0.24, 8), mats.dark);
pedestalTop.position.y = 0.12;
pedestalTop.castShadow = true;
pedestalTop.receiveShadow = true;
pedestal.add(pedestalTop);
const pedestalBand = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.035, 8), mats.lime);
pedestalBand.position.y = 0.25;
pedestal.add(pedestalBand);
const pedestalCollider = { x: 0, z: 4.1, halfWidth: 0.82, halfDepth: 0.82 };
colliders.push(pedestalCollider);

const handsPivot = new THREE.Group();
camera.add(handsPivot);
const handModel = new THREE.Group();
handModel.position.set(0.39, -0.37, -0.67);
handModel.rotation.set(-0.2, -0.35, 0.12);
handsPivot.add(handModel);

const weaponPivot = new THREE.Group();
camera.add(weaponPivot);
const heldSword = new THREE.Group();
heldSword.position.set(0.43, -0.3, -0.72);
heldSword.rotation.set(-0.12, 0, -0.38);
weaponPivot.add(heldSword);

let swordPickup = null;
let hasSword = false;
let yaw = 0;
let pitch = 0;
let verticalVelocity = 0;
let stamina = 100;
let attackUntil = 0;
let toastTimer;
let elapsed = 0;
let started = false;

function normalizeModel(model, size, standTall = false) {
  model.updateMatrixWorld(true);
  let bounds = new THREE.Box3().setFromObject(model);
  const dimensions = bounds.getSize(new THREE.Vector3());
  if (standTall) {
    const axis = dimensions.x > dimensions.y && dimensions.x > dimensions.z ? new THREE.Vector3(1, 0, 0)
      : dimensions.z > dimensions.y ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    model.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(0, 1, 0)));
    model.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(model);
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = bounds.getSize(new THREE.Vector3()).length();
  model.scale.multiplyScalar(size / maxDimension);
  model.position.addScaledVector(center, -size / maxDimension);
  model.updateMatrixWorld(true);
  return model;
}

function setShadows(model) {
  model.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
      if (part.material) {
        part.material.side = THREE.DoubleSide;
      }
    }
  });
}

loader.load("./models/hand/scene.gltf", (gltf) => {
  const model = normalizeModel(gltf.scene, 0.42);
  setShadows(model);
  handModel.add(model);
}, undefined, () => showToast("Couldn't load the hand model — check the model files."));

loader.load("./models/sword/scene.gltf", (gltf) => {
  const pickupModel = normalizeModel(gltf.scene.clone(true), 1.15, true);
  setShadows(pickupModel);
  swordPickup = pickupModel;
  swordPickup.position.set(0, 0.6, 4.1);
  scene.add(swordPickup);

  const heldModel = normalizeModel(gltf.scene.clone(true), 0.92, true);
  setShadows(heldModel);
  heldSword.add(heldModel);
}, undefined, () => showToast("Couldn't load the sword model — check the model files."));

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2000);
}

function setHasSword(value) {
  hasSword = value;
  document.querySelector("#objective").textContent = value ? "Try it out on the targets" : "Find the sword";
  document.querySelector("#weapon-name").textContent = value ? "SHORT SWORD" : "EMPTY HANDS";
  document.querySelector("#weapon-count").textContent = value ? "02" : "01";
  document.querySelector("#slot-sword").textContent = value ? "SWORD" : "EMPTY";
  document.querySelector(".slot:nth-child(2)").classList.toggle("active", value);
  document.querySelector(".slot:nth-child(1)").classList.toggle("active", !value);
  handModel.visible = true;
  heldSword.visible = value;
}

function getFlatForward() {
  return new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
}

function interact() {
  if (!swordPickup || hasSword) return;
  const distance = Math.hypot(
    playerPosition.x - swordPickup.position.x,
    playerPosition.z - swordPickup.position.z
  );
  if (distance > 2.15) return;
  scene.remove(swordPickup);
  swordPickup = null;
  pedestal.visible = false;
  pedestalCollider.disabled = true;
  setHasSword(true);
  showToast("SWORD PICKED UP · READY TO SWING");
}

function attack() {
  const now = performance.now() / 1000;
  if (now < attackUntil) return;
  attackUntil = now + 0.44;
  showToast(hasSword ? "SWING!" : "POW!");
  const forward = getFlatForward();
  let closest = null;
  let closestDistance = Infinity;
  for (const target of targets) {
    if (target.health <= 0) continue;
    const offset = target.center.clone().sub(playerPosition);
    const distance = offset.length();
    offset.y = 0;
    offset.normalize();
    if (distance < (hasSword ? 3.4 : 1.8) && forward.dot(offset) > 0.79 && distance < closestDistance) {
      closest = target;
      closestDistance = distance;
    }
  }
  if (closest) {
    closest.health--;
    closest.group.scale.setScalar(closest.health === 0 ? 0.001 : 1);
    if (closest.health > 0) {
      closest.group.position.x += forward.x * 0.16;
      closest.group.position.z += forward.z * 0.16;
      closest.center.set(closest.group.position.x, 1.35, closest.group.position.z);
      closest.collider.x = closest.group.position.x;
      closest.collider.z = closest.group.position.z;
      showToast(`${closest.label} · ${closest.health} HIT${closest.health === 1 ? "" : "S"} LEFT`);
    } else {
      closest.collider.disabled = true;
      showToast(`${closest.label} DOWN · SPACE TO CELEBRATE`);
    }
  }
}

document.querySelector("#start-button").addEventListener("click", () => {
  started = true;
  canvas.requestPointerLock();
});
document.querySelector("#resume-button").addEventListener("click", () => canvas.requestPointerLock());
document.querySelector("#help-button").addEventListener("click", () => document.querySelector("#help-panel").classList.toggle("hidden"));
document.querySelector("#close-help").addEventListener("click", () => document.querySelector("#help-panel").classList.add("hidden"));

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    startScreen.classList.add("hidden");
    pauseScreen.classList.add("hidden");
  } else if (started) {
    keys.clear();
    pauseScreen.classList.remove("hidden");
  }
});

document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas) return;
  yaw -= event.movementX * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch - event.movementY * 0.002, -1.35, 1.35);
  camera.rotation.set(pitch, yaw, 0, "YXZ");
});

document.addEventListener("keydown", (event) => {
  if (document.pointerLockElement !== canvas) return;
  keys.add(event.code);
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  if (event.code === "KeyE") interact();
  if (event.code === "Space" && playerPosition.y <= 1.701 && !event.repeat) verticalVelocity = 5.2;
  if (event.code === "Escape") keys.clear();
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
canvas.addEventListener("mousedown", (event) => {
  if (event.button !== 0 || document.pointerLockElement !== canvas) return;
  attack();
});
canvas.addEventListener("click", () => {
  if (started && document.pointerLockElement !== canvas && !pauseScreen.classList.contains("hidden")) {
    canvas.requestPointerLock();
  }
});
window.addEventListener("blur", () => keys.clear());

function update(delta) {
  elapsed += delta;
  const locked = document.pointerLockElement === canvas;
  const forward = getFlatForward();
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const direction = new THREE.Vector3();
  if (keys.has("KeyW") || keys.has("ArrowUp")) direction.add(forward);
  if (keys.has("KeyS") || keys.has("ArrowDown")) direction.sub(forward);
  if (keys.has("KeyD") || keys.has("ArrowRight")) direction.add(right);
  if (keys.has("KeyA") || keys.has("ArrowLeft")) direction.sub(right);
  const moving = direction.lengthSq() > 0;
  const running = moving && keys.has("ShiftLeft") && stamina > 1;
  if (moving) {
    direction.normalize();
    const speed = running ? 7.3 : 4.4;
    if (locked) {
      movePlayerAxis("x", direction.x * speed * delta);
      movePlayerAxis("z", direction.z * speed * delta);
    }
  }
  if (running) stamina = Math.max(0, stamina - 29 * delta);
  else stamina = Math.min(100, stamina + 18 * delta);

  verticalVelocity -= 12 * delta;
  playerPosition.y = Math.max(1.7, playerPosition.y + verticalVelocity * delta);
  if (playerPosition.y === 1.7) verticalVelocity = 0;
  playerPosition.x = THREE.MathUtils.clamp(playerPosition.x, -22.4, 22.4);
  playerPosition.z = THREE.MathUtils.clamp(playerPosition.z, -22.4, 22.4);
  camera.position.copy(playerPosition);
  camera.rotation.set(pitch, yaw, 0, "YXZ");

  const speedScale = moving ? (running ? 1.5 : 1) : 0;
  handsPivot.position.y = Math.sin(elapsed * (running ? 15 : 10)) * 0.012 * speedScale;
  heldSword.position.y = -0.3 + Math.sin(elapsed * (running ? 15 : 10)) * 0.012 * speedScale;
  const swingProgress = (performance.now() / 1000 - attackUntil + 0.44) / 0.44;
  if (swingProgress >= 0 && swingProgress <= 1) {
    weaponPivot.rotation.x = -Math.sin(swingProgress * Math.PI) * 1.25;
    weaponPivot.rotation.z = Math.sin(swingProgress * Math.PI) * 0.75;
    handsPivot.rotation.z = Math.sin(swingProgress * Math.PI) * 0.25;
  } else {
    weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, 0, 12, delta);
    weaponPivot.rotation.z = THREE.MathUtils.damp(weaponPivot.rotation.z, 0, 12, delta);
    handsPivot.rotation.z = THREE.MathUtils.damp(handsPivot.rotation.z, 0, 12, delta);
  }

  if (swordPickup) {
    swordPickup.rotation.y += delta * 0.7;
    swordPickup.position.y = 0.6 + Math.sin(elapsed * 2.3) * 0.08;
    const close = Math.hypot(
      playerPosition.x - swordPickup.position.x,
      playerPosition.z - swordPickup.position.z
    ) < 2.15;
    prompt.innerHTML = close ? "<kbd>E</kbd> PICK UP SHORT SWORD" : "";
    prompt.classList.toggle("visible", close && locked);
  } else {
    prompt.classList.remove("visible");
  }

  document.querySelector("#stamina-meter").style.width = `${stamina}%`;
  document.querySelector("#stamina-value").textContent = `${Math.round(stamina)}`;
  document.querySelector("#coordinates").textContent = `X ${String(Math.round(playerPosition.x * 10)).padStart(3, "0")} · Z ${String(Math.round(playerPosition.z * 10)).padStart(3, "0")}`;
}

function frame() {
  const delta = Math.min(clock.getDelta(), 0.04);
  update(delta);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});
