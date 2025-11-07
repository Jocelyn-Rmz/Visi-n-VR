import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";

export function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  return renderer;
}

export function createBasicScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  return scene;
}

export function createLights(scene){
  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 0.8);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 1.0);
  dir.position.set(5,10,5);
  dir.castShadow = true;
  scene.add(dir);
}

export function addGround(scene){
  const geo = new THREE.PlaneGeometry(100,100);
  const mat = new THREE.MeshStandardMaterial({ color:0x20252f, roughness:1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI/2;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function handleResize(camera, renderer){
  function onResize(){
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);
}

export function setupVR(renderer, container){
  const btn = VRButton.createButton(renderer);
  // Oculta/mostrar UI cuando entras/sales de VR
  renderer.xr.addEventListener('sessionstart', ()=> {
    document.getElementById('ui')?.classList.add('hidden');
  });
  renderer.xr.addEventListener('sessionend', ()=> {
    document.getElementById('ui')?.classList.remove('hidden');
  });
  (container || document.body).appendChild(btn);
}

export function makeCamera(){
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth/window.innerHeight, 0.1, 200);
  camera.position.set(0, 1.6, 3); // altura “humana”
  return camera;
}
