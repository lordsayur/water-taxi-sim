import * as THREE from 'three';

const canvas = document.getElementById('app') as HTMLCanvasElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c5e8);
scene.fog = new THREE.Fog(0x87c5e8, 30, 90);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
camera.position.set(0, 8, 14);
camera.lookAt(0, 0, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x335577, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(10, 20, 8);
scene.add(sun);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400, 1, 1),
  new THREE.MeshStandardMaterial({ color: 0x2f7dbd, roughness: 0.4, metalness: 0.1 }),
);
water.rotation.x = -Math.PI / 2;
scene.add(water);

const taxi = new THREE.Group();
const hull = new THREE.Mesh(
  new THREE.BoxGeometry(3, 1, 1.2),
  new THREE.MeshStandardMaterial({ color: 0xf2c14e }),
);
const cabin = new THREE.Mesh(
  new THREE.BoxGeometry(1.2, 0.8, 1),
  new THREE.MeshStandardMaterial({ color: 0xffffff }),
);
cabin.position.set(-0.2, 0.9, 0);
taxi.add(hull, cabin);
taxi.position.y = 0.5;
scene.add(taxi);

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  taxi.position.y = 0.5 + Math.sin(t * 2) * 0.05;
  taxi.rotation.z = Math.sin(t * 2) * 0.03;
  renderer.render(scene, camera);
});
