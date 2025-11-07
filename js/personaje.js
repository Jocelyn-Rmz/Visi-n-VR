import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import {
  createRenderer,
  createBasicScene,
  createLights,
  addGround,
  handleResize,
  setupVR,
  makeCamera
} from "./common.js";

const scene = createBasicScene();
createLights(scene);
addGround(scene);

// Cámara base (para modo no-VR)
const camera = makeCamera();
camera.near = 0.01;
camera.far  = 1000;
camera.updateProjectionMatrix();
camera.position.set(0, 1.6, 3);

const renderer = createRenderer();
renderer.xr.enabled = true; // por si setupVR no lo hace
renderer.xr.setReferenceSpaceType?.("local-floor"); // altura real en VR
document.body.appendChild(renderer.domElement);

// Controles SOLO en modo no-VR
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;

setupVR(renderer, document.body);
handleResize(camera, renderer);

// =============================
//   Carga del personaje (FBX)
// =============================
const loader = new FBXLoader();
let mixer = null;
let character = null;

loader.load(
  "assets/models/character/Reaction.fbx",
  (fbx) => {
    // Escala típica de FBX grande
    fbx.scale.setScalar(0.01);

    // Sombras si tu renderer/luces/piso soportan
    fbx.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    // Acomodar pivote para apoyar en el piso y centrar
    normalizeModelTransform(fbx);

    // Posición por defecto (no-VR): frente a la cámara
    placeModelInFrontOfCamera(fbx, camera, 2.5);

    scene.add(fbx);
    character = fbx;

    // Animación
    mixer = new THREE.AnimationMixer(fbx);
    if (fbx.animations && fbx.animations.length) {
      const action = mixer.clipAction(fbx.animations[0]);
      action.play();
    }
  },
  undefined,
  (err) => console.error("Error cargando FBX:", err)
);

// ==========================================
//  Helpers para posicionar y normalizar FBX
// ==========================================
function normalizeModelTransform(root) {
  // Ajusta para que el modelo se apoye en y=0 y quede centrado
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Mover el modelo de modo que su centro XZ quede en (0,0)
  root.position.x -= center.x;
  root.position.z -= center.z;

  // Bajar/ subir para que base toque y=0 (usar min.y)
  const minY = box.min.y;
  root.position.y -= minY;

  // Opcional: orientar al +Z (mirando a -Z es forward de cámara)
  // Lo dejaremos sin girar aquí; lo orientamos hacia la cámara al colocarlo.
}

function placeModelInFrontOfCamera(root, cam, distance = 2.0) {
  const camWorldPos = new THREE.Vector3();
  const forward = new THREE.Vector3();

  cam.getWorldPosition(camWorldPos);
  cam.getWorldDirection(forward); // dirección hacia delante del HMD/cámara

  // Poner el personaje "distance" metros al frente
  const targetPos = camWorldPos.clone().add(forward.multiplyScalar(distance));
  root.position.set(targetPos.x, 0, targetPos.z);

  // Orientar el personaje para que mire a la cámara
  root.lookAt(camWorldPos.x, root.position.y, camWorldPos.z);
}

// =======================================================
//  Integración VR: recolocar frente al usuario al iniciar
// =======================================================
renderer.xr.addEventListener("sessionstart", () => {
  // Desactiva OrbitControls durante VR
  controls.enabled = false;

  // Cuando arranca VR, la cámara pasa a ser la del HMD
  // Reposiciona el personaje a 2 m al frente del usuario
  const xrCam = renderer.xr.getCamera(camera); // cámara VR combinada
  if (character) placeModelInFrontOfCamera(character, xrCam, 2.0);
});

renderer.xr.addEventListener("sessionend", () => {
  // Reactiva OrbitControls al salir de VR
  controls.enabled = true;

  // Reposiciona el personaje frente a la cámara “desktop”
  if (character) placeModelInFrontOfCamera(character, camera, 2.5);
});

// ====== Loop ======
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (mixer) mixer.update(dt);

  // Solo actualizar controles si están activos (no en VR)
  if (controls.enabled) controls.update();

  renderer.render(scene, camera);
});
