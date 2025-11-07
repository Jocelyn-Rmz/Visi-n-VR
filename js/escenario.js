// js/escenario.js
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  createRenderer, createBasicScene, createLights, addGround,
  handleResize, setupVR, makeCamera
} from "./common.js";

const scene = createBasicScene();
createLights(scene);

// Contenedor del mundo (se traslada/rota al entrar a VR)
const world = new THREE.Group();
scene.add(world);

// ⚠️ Comenta si tu GLTF ya trae terreno
addGround(world);

const camera   = makeCamera();
const renderer = createRenderer();
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.2, 0);

setupVR(renderer, document.body);
handleResize(camera, renderer);

const loader = new GLTFLoader();

// ===== Parámetros =====
const HEIGHTS = { human: 1.6, ground: 0.06 }; // 6cm “arrás de suelo”
let eyeMode = "human";                         // modo inicial
const WALL_MARGIN = 0.10;                      // % del radio para separarnos de paredes
const CEILING_SAFETY = 0.08;

let rootScene; // GLTF root
let spawn = new THREE.Vector3();
let look  = new THREE.Vector3();
let forward = new THREE.Vector3();

function groundYAt(root, x, z, topY){
  const ray = new THREE.Raycaster();
  ray.firstHitOnly = true;
  ray.set(new THREE.Vector3(x, topY, z), new THREE.Vector3(0,-1,0));
  const hit = ray.intersectObject(root, true)[0];
  return hit ? hit.point.y : null;
}

function computeSpawnFacing(root){
  const box    = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const sphere = new THREE.Sphere(); box.getBoundingSphere(sphere);
  const r = Math.max(0.5, sphere.radius);

  camera.near = Math.max(0.01, r/200);
  camera.far  = r*120;
  camera.updateProjectionMatrix();

  controls.target.copy(center);

  // pared más cercana desde el centro
  const dirs = [
    new THREE.Vector3( 1,0, 0), new THREE.Vector3(-1,0, 0),
    new THREE.Vector3( 0,0, 1), new THREE.Vector3( 0,0,-1),
    new THREE.Vector3( 1,0.5, 1).normalize(), new THREE.Vector3(-1,0.5, 1).normalize(),
    new THREE.Vector3( 1,0.5,-1).normalize(), new THREE.Vector3(-1,0.5,-1).normalize(),
  ];
  const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
  let best = null;
  for(const d of dirs){
    ray.set(center, d);
    const hit = ray.intersectObject(root, true)[0];
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }

  const margin = Math.max(1.0, r*WALL_MARGIN);
  let pos;
  if (best){
    const dir = best.point.clone().sub(center).normalize();
    pos = best.point.clone().addScaledVector(dir, margin);
    pos.y = Math.max(pos.y, box.max.y + Math.min(margin, r*CEILING_SAFETY)); // seguridad techo
  } else {
    // fallback
    const fovRad = THREE.MathUtils.degToRad(camera.fov*0.5);
    const dist = (r/Math.tan(fovRad))*1.25;
    pos = center.clone().addScaledVector(new THREE.Vector3(1,0.4,1).normalize(), dist);
  }

  // Altura según modo (humano/arras)
  const topY = box.max.y + r*2;
  const gy = groundYAt(root, pos.x, pos.z, topY);
  const eyeH = HEIGHTS[eyeMode];
  pos.y = (gy !== null ? gy : box.min.y) + eyeH;

  // aplicar en vista normal
  camera.position.copy(pos);
  controls.minDistance = r*0.12;
  controls.maxDistance = r*10;
  controls.update();

  // guardar pose para VR (mirada horizontal al centro)
  spawn.copy(camera.position);
  look.copy(center);
  forward.copy(look).sub(spawn).setY(0);
  if (forward.lengthSq() === 0) forward.set(0,0,-1);
  forward.normalize();
}

function applyVRTransform(){
  // mover/rotar el mundo para que el visor (origen) quede en spawn mirando a forward
  world.position.set(-spawn.x, -spawn.y, -spawn.z);
  const yaw = Math.atan2(forward.x, forward.z);
  world.rotation.set(0, -yaw, 0);
  camera.near = 0.01;
  camera.far  = Math.max(5000, camera.far);
  camera.updateProjectionMatrix();
}

// Eventos WebXR
renderer.xr.setReferenceSpaceType?.("local-floor");
renderer.xr.addEventListener("sessionstart", applyVRTransform);
renderer.xr.addEventListener("sessionend", () => {
  world.position.set(0,0,0);
  world.rotation.set(0,0,0);
  camera.updateProjectionMatrix();
});

// Botón UI: alternar altura
const uiBtn = document.createElement("button");
uiBtn.textContent = "Altura: Humano";
Object.assign(uiBtn.style, {
  position:"fixed", right:"12px", top:"12px", zIndex:20,
  padding:"10px 14px", borderRadius:"12px", border:"1px solid rgba(255,255,255,.3)",
  background:"rgba(0,0,0,.45)", color:"#fff", backdropFilter:"blur(8px)"
});
document.body.appendChild(uiBtn);

function toggleHeight(){
  eyeMode = (eyeMode === "human") ? "ground" : "human";
  uiBtn.textContent = `Altura: ${eyeMode === "human" ? "Humano" : "Arrás"}`;
  if (!rootScene) return;

  // Recalcular spawn con nueva altura
  computeSpawnFacing(rootScene);

  // Si ya estás en VR, re-aplicar el transform en caliente
  if (renderer.xr.isPresenting) applyVRTransform();
}
uiBtn.addEventListener("click", toggleHeight);

// Carga GLTF
loader.load(
  "assets/scenes/la_motilla_del_azuer/scene.gltf",
  (gltf) => {
    rootScene = gltf.scene || gltf.scenes[0];
    rootScene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    world.add(rootScene);
    computeSpawnFacing(rootScene);
  },
  undefined,
  (err) => console.error("Error GLTF:", err)
);

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

// Acceso rápido desde teclado (desktop): tecla G alterna altura
window.addEventListener("keydown", (e)=>{ if(e.key.toLowerCase()==="g") toggleHeight(); });
