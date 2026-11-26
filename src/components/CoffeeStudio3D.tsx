import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, Maximize2, Minimize2, RotateCcw } from 'lucide-react';

type StudioFinish = 'brass' | 'copper' | 'stoneware';
type CameraPresetKey = 'hero' | 'pourover' | 'roaster' | 'top';

interface CameraPreset {
  id: CameraPresetKey;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', label: 'Studio Hero', position: [3.8, 2.5, 4.4], target: [0.0, 0.72, 0.0] },
  { id: 'pourover', label: 'V60 Carafe', position: [-1.1, 1.55, 2.35], target: [-1.05, 0.78, 0.05] },
  { id: 'roaster', label: 'Roaster Tray', position: [2.25, 1.8, 2.2], target: [1.15, 0.55, -0.05] },
  { id: 'top', label: 'Bench Plan', position: [0.0, 4.6, 1.4], target: [0.0, 0.5, 0.0] },
];

const FINISH_OPTIONS: { id: StudioFinish; label: string; swatch: string }[] = [
  { id: 'brass', label: 'Brass & Walnut', swatch: '#C8913A' },
  { id: 'copper', label: 'Copper & Obsidian', swatch: '#B35C37' },
  { id: 'stoneware', label: 'Stoneware & Oak', swatch: '#D7C7B2' },
];

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dummyMatrix = new THREE.Matrix4();
const _dummyQuat = new THREE.Quaternion();
const _dummyEuler = new THREE.Euler();
const _dummyPos = new THREE.Vector3();
const _dummyScale = new THREE.Vector3();
const _tempColor = new THREE.Color();

function createWoodCounterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#D9C7B2';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 10 + Math.cos(y * 0.11) * 5;
    const tone = 196 + Math.floor(Math.sin(y * 0.09 + wave * 0.1) * 14);
    ctx.strokeStyle = `rgb(${tone}, ${tone - 18}, ${tone - 36})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + wave, 340, y - wave, 512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(39, 19, 16, 0.55)');
  grad.addColorStop(0.55, 'rgba(39, 19, 16, 0.18)');
  grad.addColorStop(1, 'rgba(39, 19, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function CoffeeStudio3D() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('hero');
  const [finish, setFinish] = useState<StudioFinish>('brass');
  const [exploded, setExploded] = useState(0);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const presetRef = useRef<CameraPresetKey>('hero');
  const finishRef = useRef<StudioFinish>('brass');
  const explodedRef = useRef<number>(0);
  const requestRenderRef = useRef<() => void>(() => {});
  const startPresetTransitionRef = useRef<(key: CameraPresetKey) => void>(() => {});
  const applyFinishRef = useRef<(next: StudioFinish) => void>(() => {});

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let frameId = 0;
    let disposed = false;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    const onContextRestored = () => {
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0xefe6d8);
    scene.background = bgColor;
    scene.fog = new THREE.Fog(0xefe6d8, 10, 24);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 45);
    camera.position.set(...CAMERA_PRESETS[0].position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 9.0;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.update();

    // Lighting rig: warm key + cool/warm hemisphere + soft rim + softbox
    const hemiLight = new THREE.HemisphereLight(0xe0ecff, 0x6b4c35, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(4.5, 6.2, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 18;
    const d = 4.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf6d39c, 0.85);
    rimLight.position.set(-4.2, 3.6, -4.5);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xfff6ea, 2.4, 3.5, 1.8);
      softbox.position.set(-2.5, 3.2, 2.5);
      softbox.lookAt(0, 0.6, 0);
      scene.add(softbox);
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const woodTex = createWoodCounterTexture(maxAnisotropy);
    const shadowTex = createContactShadowTexture();

    // Barista tasting counter (seated below y = 0 so props sit flush at y = 0)
    const counterGeo = new THREE.BoxGeometry(10, 0.24, 5.5);
    const counterMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.04,
    });
    const counter = new THREE.Mesh(counterGeo, counterMat);
    counter.position.set(0, -0.12, 0);
    counter.receiveShadow = true;
    scene.add(counter);

    const floorGeo = new THREE.PlaneGeometry(36, 36);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe6dac7,
      roughness: 0.92,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.241;
    scene.add(floor);

    // Shared PBR Materials
    const metalAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8913a,
      metalness: 0.92,
      roughness: 0.18,
      anisotropy: 0.8,
      anisotropyRotation: Math.PI / 4,
    });

    const woodAccentMat = new THREE.MeshStandardMaterial({
      color: 0x3e2723,
      roughness: 0.58,
      metalness: 0.05,
    });

    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7f1e7,
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });

    const kettleBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x26211e,
      roughness: 0.34,
      metalness: 0.78,
      clearcoat: 0.25,
    });

    const filterPaperMat = new THREE.MeshStandardMaterial({
      color: 0xe8d9c3,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const coffeeLiquidMat = new THREE.MeshPhysicalMaterial({
      color: 0x2c140b,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      transmission: isSoftwareGl ? 0 : 0.9,
      transparent: true,
      opacity: isSoftwareGl ? 0.35 : 1,
      ior: 1.5,
      thickness: 0.45,
      attenuationColor: new THREE.Color(0xfff4e6),
      depthWrite: false,
      clearcoat: 1.0,
    });

    const castIronMat = new THREE.MeshStandardMaterial({
      color: 0x24201e,
      roughness: 0.68,
      metalness: 0.72,
    });

    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    const disposableGeos: THREE.BufferGeometry[] = [counterGeo, floorGeo];

    function addContactShadow(x: number, z: number, scaleX: number, scaleZ: number) {
      const geo = new THREE.PlaneGeometry(scaleX, scaleZ);
      disposableGeos.push(geo);
      const mesh = new THREE.Mesh(geo, contactMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.01, z);
      scene.add(mesh);
    }

    // -------------------------------------------------------------------------
    // 1. COMPOSITE POUR-OVER STAND & V60 CARAFE ASSEMBLY (8 parts, bottom-center y=0)
    // -------------------------------------------------------------------------
    const pourOverGroup = new THREE.Group();
    pourOverGroup.position.set(-1.05, 0, 0.05);

    const baseGeo = new THREE.BoxGeometry(0.86, 0.08, 0.66);
    disposableGeos.push(baseGeo);
    const standBase = new THREE.Mesh(baseGeo, woodAccentMat);
    standBase.position.y = 0.04;
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    pourOverGroup.add(standBase);

    const pillarGeo = new THREE.CylinderGeometry(0.036, 0.042, 1.32, 24);
    disposableGeos.push(pillarGeo);
    const pillar = new THREE.Mesh(pillarGeo, metalAccentMat);
    pillar.position.set(-0.26, 0.74, -0.14);
    pillar.castShadow = true;
    pourOverGroup.add(pillar);

    const armGeo = new THREE.BoxGeometry(0.32, 0.035, 0.055);
    disposableGeos.push(armGeo);
    const arm = new THREE.Mesh(armGeo, metalAccentMat);
    arm.position.set(-0.1, 1.14, -0.02);
    arm.rotation.y = -0.35;
    arm.castShadow = true;
    pourOverGroup.add(arm);

    const ringGeo = new THREE.TorusGeometry(0.24, 0.022, 16, 48);
    disposableGeos.push(ringGeo);
    const dripperRing = new THREE.Mesh(ringGeo, metalAccentMat);
    dripperRing.rotation.x = Math.PI / 2;
    dripperRing.position.set(0.06, 1.14, 0.06);
    dripperRing.castShadow = true;
    pourOverGroup.add(dripperRing);

    // Carafe glass (LatheGeometry)
    const carafePts = [
      new THREE.Vector2(0.0, 0.08),
      new THREE.Vector2(0.27, 0.08),
      new THREE.Vector2(0.3, 0.24),
      new THREE.Vector2(0.26, 0.56),
      new THREE.Vector2(0.15, 0.78),
      new THREE.Vector2(0.19, 0.9),
    ];
    const carafeGeo = new THREE.LatheGeometry(carafePts, 36);
    carafeGeo.computeTangents();
    disposableGeos.push(carafeGeo);
    const carafeMesh = new THREE.Mesh(carafeGeo, glassMat);
    carafeMesh.position.set(0.06, 0, 0.06);
    carafeMesh.renderOrder = 2;
    pourOverGroup.add(carafeMesh);

    // Brewed coffee volume inside carafe
    const coffeeVolPts = [
      new THREE.Vector2(0.0, 0.1),
      new THREE.Vector2(0.245, 0.1),
      new THREE.Vector2(0.27, 0.25),
      new THREE.Vector2(0.24, 0.44),
      new THREE.Vector2(0.0, 0.44),
    ];
    const coffeeVolGeo = new THREE.LatheGeometry(coffeeVolPts, 32);
    disposableGeos.push(coffeeVolGeo);
    const coffeeVolMesh = new THREE.Mesh(coffeeVolGeo, coffeeLiquidMat);
    coffeeVolMesh.position.set(0.06, 0, 0.06);
    coffeeVolMesh.renderOrder = 1;
    pourOverGroup.add(coffeeVolMesh);

    // Ceramic V60 dripper cone (exploded target lifts upward)
    const v60Pts = [
      new THREE.Vector2(0.055, 0.0),
      new THREE.Vector2(0.11, 0.01),
      new THREE.Vector2(0.08, 0.06),
      new THREE.Vector2(0.32, 0.46),
      new THREE.Vector2(0.34, 0.48),
      new THREE.Vector2(0.305, 0.48),
      new THREE.Vector2(0.065, 0.07),
    ];
    const v60Geo = new THREE.LatheGeometry(v60Pts, 36);
    disposableGeos.push(v60Geo);
    const v60Mesh = new THREE.Mesh(v60Geo, ceramicMat);
    v60Mesh.position.set(0.06, 1.06, 0.06);
    v60Mesh.castShadow = true;
    pourOverGroup.add(v60Mesh);

    // Paper filter + wet bloom bed (explodes higher)
    const filterGeo = new THREE.ConeGeometry(0.28, 0.4, 32, 1, true);
    disposableGeos.push(filterGeo);
    const filterMesh = new THREE.Mesh(filterGeo, filterPaperMat);
    filterMesh.rotation.x = Math.PI;
    filterMesh.position.set(0.06, 1.31, 0.06);
    pourOverGroup.add(filterMesh);

    // Tasting cup beside carafe
    const cupPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.11, 0.02),
      new THREE.Vector2(0.155, 0.24),
      new THREE.Vector2(0.165, 0.26),
      new THREE.Vector2(0.142, 0.26),
      new THREE.Vector2(0.1, 0.06),
      new THREE.Vector2(0.0, 0.06),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPts, 32);
    disposableGeos.push(cupGeo);
    const cupMesh = new THREE.Mesh(cupGeo, ceramicMat);
    cupMesh.position.set(-0.56, 0.0, 0.56);
    cupMesh.castShadow = true;
    pourOverGroup.add(cupMesh);

    const cupCoffeeGeo = new THREE.CylinderGeometry(0.132, 0.125, 0.02, 24);
    disposableGeos.push(cupCoffeeGeo);
    const cupCoffee = new THREE.Mesh(cupCoffeeGeo, coffeeLiquidMat);
    cupCoffee.position.set(-0.56, 0.2, 0.56);
    pourOverGroup.add(cupCoffee);

    scene.add(pourOverGroup);
    addContactShadow(-1.02, 0.1, 1.35, 1.15);
    addContactShadow(-1.61, 0.61, 0.52, 0.52);

    // -------------------------------------------------------------------------
    // 2. GOOSENECK KETTLE (4 parts, centered near x=0, z=0.25)
    // -------------------------------------------------------------------------
    const kettleGroup = new THREE.Group();
    kettleGroup.position.set(0.02, 0, 0.28);

    const kettlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.29, 0.0),
      new THREE.Vector2(0.31, 0.04),
      new THREE.Vector2(0.24, 0.52),
      new THREE.Vector2(0.20, 0.60),
      new THREE.Vector2(0.175, 0.61),
    ];
    const kettleGeo = new THREE.LatheGeometry(kettlePts, 36);
    disposableGeos.push(kettleGeo);
    const kettleBody = new THREE.Mesh(kettleGeo, kettleBodyMat);
    kettleBody.castShadow = true;
    kettleBody.receiveShadow = true;
    kettleGroup.add(kettleBody);

    // Stepped Lid + Walnut Knob (animated on explode)
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.61, 0);
    const lidDiscGeo = new THREE.CylinderGeometry(0.185, 0.195, 0.032, 32);
    const lidKnobGeo = new THREE.CylinderGeometry(0.048, 0.038, 0.055, 20);
    disposableGeos.push(lidDiscGeo, lidKnobGeo);
    const lidDisc = new THREE.Mesh(lidDiscGeo, metalAccentMat);
    const lidKnob = new THREE.Mesh(lidKnobGeo, woodAccentMat);
    lidKnob.position.y = 0.042;
    lidGroup.add(lidDisc, lidKnob);
    kettleGroup.add(lidGroup);

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.26, 0.12, 0),
      new THREE.Vector3(-0.42, 0.22, 0),
      new THREE.Vector3(-0.48, 0.48, 0),
      new THREE.Vector3(-0.56, 0.64, 0),
    ]);
    const spoutGeo = new THREE.TubeGeometry(spoutCurve, 24, 0.024, 14, false);
    disposableGeos.push(spoutGeo);
    const spoutMesh = new THREE.Mesh(spoutGeo, kettleBodyMat);
    spoutMesh.castShadow = true;
    kettleGroup.add(spoutMesh);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.21, 0.5, 0),
      new THREE.Vector3(0.41, 0.48, 0),
      new THREE.Vector3(0.43, 0.22, 0),
      new THREE.Vector3(0.28, 0.11, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.024, 12, false);
    disposableGeos.push(handleGeo);
    const handleMesh = new THREE.Mesh(handleGeo, woodAccentMat);
    handleMesh.castShadow = true;
    kettleGroup.add(handleMesh);

    scene.add(kettleGroup);
    addContactShadow(0.02, 0.28, 0.95, 0.95);

    // -------------------------------------------------------------------------
    // 3. MINIATURE DRUM ROASTER & BEAN COOLING TRAY (InstancedMesh beans)
    // -------------------------------------------------------------------------
    const roasterGroup = new THREE.Group();
    roasterGroup.position.set(1.22, 0, -0.05);

    const plinthGeo = new THREE.BoxGeometry(1.15, 0.08, 0.95);
    disposableGeos.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, castIronMat);
    plinth.position.y = 0.04;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    roasterGroup.add(plinth);

    const trayWallGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.14, 36, 1, true);
    const trayFloorGeo = new THREE.CylinderGeometry(0.405, 0.405, 0.02, 36);
    const trayRimGeo = new THREE.TorusGeometry(0.41, 0.018, 12, 40);
    disposableGeos.push(trayWallGeo, trayFloorGeo, trayRimGeo);

    const trayWall = new THREE.Mesh(trayWallGeo, castIronMat);
    trayWall.position.set(-0.08, 0.15, 0.1);
    trayWall.castShadow = true;
    roasterGroup.add(trayWall);

    const trayFloor = new THREE.Mesh(trayFloorGeo, metalAccentMat);
    trayFloor.position.set(-0.08, 0.09, 0.1);
    trayFloor.receiveShadow = true;
    roasterGroup.add(trayFloor);

    const trayRim = new THREE.Mesh(trayRimGeo, metalAccentMat);
    trayRim.rotation.x = Math.PI / 2;
    trayRim.position.set(-0.08, 0.22, 0.1);
    roasterGroup.add(trayRim);

    const drumGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.56, 32);
    const hopperGeo = new THREE.CylinderGeometry(0.18, 0.06, 0.24, 24);
    disposableGeos.push(drumGeo, hopperGeo);

    const drum = new THREE.Mesh(drumGeo, castIronMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0.05, 0.68, -0.22);
    drum.castShadow = true;
    roasterGroup.add(drum);

    const drumBand1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.255, 0.016, 12, 36),
      metalAccentMat
    );
    drumBand1.rotation.y = Math.PI / 2;
    drumBand1.position.set(-0.18, 0.68, -0.22);
    disposableGeos.push(drumBand1.geometry);
    roasterGroup.add(drumBand1);

    const drumBand2 = drumBand1.clone();
    drumBand2.position.x = 0.28;
    roasterGroup.add(drumBand2);

    const hopper = new THREE.Mesh(hopperGeo, metalAccentMat);
    hopper.position.set(0.05, 1.05, -0.22);
    hopper.castShadow = true;
    roasterGroup.add(hopper);

    // InstancedMesh of 44 roasted coffee beans inside the cooling tray
    const beanGeo = new THREE.SphereGeometry(0.036, 12, 10);
    beanGeo.scale(1.35, 0.72, 0.95);
    disposableGeos.push(beanGeo);
    const beanMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.04,
    });
    const beanCount = 44;
    const beanMesh = new THREE.InstancedMesh(beanGeo, beanMat, beanCount);
    for (let i = 0; i < beanCount; i++) {
      const r = 0.05 + ((i * 73) % 100) * 0.0029;
      const theta = i * 2.39996;
      _dummyPos.set(
        -0.08 + Math.cos(theta) * r,
        0.115 + (i % 3) * 0.012,
        0.1 + Math.sin(theta) * r
      );
      _dummyEuler.set((i % 5) * 0.22, theta, ((i * 3) % 7) * 0.18);
      _dummyQuat.setFromEuler(_dummyEuler);
      const s = 0.88 + ((i * 19) % 10) * 0.028;
      _dummyScale.set(s, s, s);
      _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
      beanMesh.setMatrixAt(i, _dummyMatrix);

      const shade = 0.16 + ((i * 13) % 7) * 0.016;
      _tempColor.setRGB(shade * 1.4, shade * 0.78, shade * 0.48);
      beanMesh.setColorAt(i, _tempColor);
    }
    beanMesh.instanceMatrix.needsUpdate = true;
    if (beanMesh.instanceColor) beanMesh.instanceColor.needsUpdate = true;
    beanMesh.computeBoundingSphere();
    roasterGroup.add(beanMesh);

    scene.add(roasterGroup);
    addContactShadow(1.22, -0.05, 1.55, 1.35);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // -------------------------------------------------------------------------
    // Camera Transition, Explosion Damping & On-Demand Render Loop
    // -------------------------------------------------------------------------
    let camTransitionActive = false;
    let currentExploded = 0;
    let lastTickMs = performance.now();
    let renderBusy = false;
    let renderDirty = false;

    const applyFinish = (next: StudioFinish) => {
      finishRef.current = next;
      if (next === 'brass') {
        metalAccentMat.color.setHex(0xc8913a);
        metalAccentMat.roughness = 0.18;
        metalAccentMat.metalness = 0.92;
        woodAccentMat.color.setHex(0x3e2723);
        kettleBodyMat.color.setHex(0x26211e);
        ceramicMat.color.setHex(0xf7f1e7);
      } else if (next === 'copper') {
        metalAccentMat.color.setHex(0xc86d44);
        metalAccentMat.roughness = 0.2;
        metalAccentMat.metalness = 0.94;
        woodAccentMat.color.setHex(0x1f1b19);
        kettleBodyMat.color.setHex(0xb85d38);
        ceramicMat.color.setHex(0x2f2a27);
      } else {
        metalAccentMat.color.setHex(0x9a8f82);
        metalAccentMat.roughness = 0.34;
        metalAccentMat.metalness = 0.65;
        woodAccentMat.color.setHex(0x8c6d4f);
        kettleBodyMat.color.setHex(0xe8dfd1);
        ceramicMat.color.setHex(0xf3ece0);
      }
      requestRender();
    };
    applyFinishRef.current = applyFinish;

    const startPresetTransition = (key: CameraPresetKey) => {
      presetRef.current = key;
      const found = CAMERA_PRESETS.find((p) => p.id === key) ?? CAMERA_PRESETS[0];
      _targetPos.set(...found.position);
      _targetLook.set(...found.target);
      camTransitionActive = true;
      requestRender();
    };
    startPresetTransitionRef.current = startPresetTransition;

    const onControlStart = () => {
      camTransitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;

        let needsMoreFrames = false;

        // Smooth exploded-view layer separation
        const targetExplode = explodedRef.current;
        if (Math.abs(currentExploded - targetExplode) > 0.002) {
          currentExploded = THREE.MathUtils.damp(currentExploded, targetExplode, 9, dt);
          needsMoreFrames = true;
        } else {
          currentExploded = targetExplode;
        }
        v60Mesh.position.y = 1.06 + currentExploded * 0.42;
        filterMesh.position.y = 1.31 + currentExploded * 0.78;
        lidGroup.position.y = 0.61 + currentExploded * 0.34;
        hopper.position.y = 1.05 + currentExploded * 0.28;

        // Smooth camera preset damping
        if (camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7, dt);
          if (
            camera.position.distanceTo(_targetPos) < 0.015 &&
            controls.target.distanceTo(_targetLook) < 0.015
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camTransitionActive = false;
          } else {
            needsMoreFrames = true;
          }
        }

        const didOrbitUpdate = controls.update();
        if (didOrbitUpdate && !isSoftwareGl && camTransitionActive) {
          needsMoreFrames = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    requestRender();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposableGeos.forEach((g) => g.dispose());
      [
        counterMat,
        floorMat,
        metalAccentMat,
        woodAccentMat,
        ceramicMat,
        kettleBodyMat,
        filterPaperMat,
        coffeeLiquidMat,
        glassMat,
        castIronMat,
        contactMat,
        beanMat,
      ].forEach((m) => m.dispose());
      woodTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    explodedRef.current = exploded / 100;
    requestRenderRef.current();
  }, [exploded]);

  const handlePresetClick = (id: CameraPresetKey) => {
    setActivePreset(id);
    startPresetTransitionRef.current(id);
  };

  const handleFinishClick = (next: StudioFinish) => {
    setFinish(next);
    applyFinishRef.current(next);
  };

  return (
    <section
      aria-labelledby="studio-3d-heading"
      className={
        isExpanded
          ? 'fixed inset-0 z-50 bg-[#EFE6D8] flex flex-col'
          : 'relative rounded-3xl overflow-hidden border border-[#C8913A]/25 bg-[#EFE6D8] shadow-[0_12px_36px_-8px_rgba(62,39,35,0.12)]'
      }
    >
      <div
        className={
          isExpanded
            ? 'relative w-full h-full'
            : 'relative w-full h-[500px] sm:h-[560px] lg:h-[600px]'
        }
      >
        {webglUnavailable ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 bg-[#EFE6D8]">
            <h3 id="studio-3d-heading" className="font-serif text-2xl font-semibold text-[#3E2723]">
              3D Pour-Over &amp; Drum Roaster Studio
            </h3>
            <p className="text-sm text-[#52443D] mt-2 max-w-md">
              Interactive WebGL preview is unavailable on this browser hardware. Standard brewing specs
              remain available below.
            </p>
          </div>
        ) : (
          <div ref={canvasMountRef} className="w-full h-full" />
        )}

        {/* Top-left minimal editorial title overlay (solid/rgba surface, zero backdrop-blur) */}
        <div
          className="pointer-events-none absolute top-4 left-4 right-4 flex items-start justify-between gap-3 z-10"
        >
          <div
            className="pointer-events-auto rounded-2xl px-4 py-2.5 border border-[#C8913A]/25 shadow-sm"
            style={{ backgroundColor: 'rgba(255, 253, 249, 0.92)' }}
          >
            <p className="text-[11px] font-medium text-[#815600]">
              Interactive 3D Barista Bench · Drag to Orbit · Scroll to Zoom
            </p>
            <h2
              id="studio-3d-heading"
              className="font-serif text-lg md:text-xl font-semibold text-[#1C1C1C]"
            >
              Valencia V60 Stand &amp; Cooling Drum
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Exit fullscreen 3D studio' : 'Expand 3D studio'}
            className="pointer-events-auto min-w-[40px] min-h-[40px] px-3 py-2 rounded-full border border-[#C8913A]/30 text-xs font-medium text-[#3E2723] inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            style={{ backgroundColor: 'rgba(255, 253, 249, 0.92)' }}
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isExpanded ? 'Exit Cinema' : 'Cinema View'}</span>
          </button>
        </div>

        {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, no backdrop-filter) */}
        <div
          className="absolute left-1/2 -translate-x-1/2 bottom-4 z-10 flex flex-col items-center"
          style={{ maxWidth: 'min(900px, 94vw)', width: 'max-content' }}
        >
          <button
            type="button"
            onClick={() => setControlsCollapsed((c) => !c)}
            className="mb-1.5 px-3.5 py-1 rounded-full border border-[#DFD5C5] text-[11px] font-medium text-[#3E2723] inline-flex items-center gap-1 shadow-sm cursor-pointer"
            style={{ backgroundColor: 'rgba(255, 253, 249, 0.95)' }}
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Studio Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!controlsCollapsed && (
            <div
              className="rounded-2xl border border-[#C8913A]/25 px-4 py-3 shadow-[0_8px_24px_rgba(39,19,16,0.12)] flex flex-wrap items-center justify-center gap-4 md:gap-5"
              style={{ backgroundColor: 'rgba(255, 253, 249, 0.94)' }}
            >
              {/* Camera Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CAMERA_PRESETS.map((preset) => {
                  const active = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetClick(preset.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#3E2723] text-[#FFFDF9]'
                          : 'bg-[#FAF6EF] text-[#52443D] border border-[#DFD5C5] hover:border-[#C8913A]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Exploded Assembly Slider */}
              <div className="flex items-center gap-2 border-l border-[#DFD5C5] pl-3">
                <label
                  htmlFor="studio-explode-slider"
                  className="text-xs font-medium text-[#52443D] whitespace-nowrap"
                >
                  Inspect Layers
                </label>
                <input
                  id="studio-explode-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={exploded}
                  onChange={(e) => setExploded(Number(e.target.value))}
                  className="w-24 sm:w-28 accent-[#6B3A1F] cursor-pointer"
                />
                <span className="text-xs font-semibold text-[#3E2723] tabular-nums w-8 text-right">
                  {exploded}%
                </span>
              </div>

              {/* Material Finish Swatches */}
              <div className="flex items-center gap-2 border-l border-[#DFD5C5] pl-3">
                {FINISH_OPTIONS.map((opt) => {
                  const active = finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      onClick={() => handleFinishClick(opt.id)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                        active ? 'border-[#3E2723] scale-110' : 'border-[#DFD5C5]'
                      }`}
                      style={{ backgroundColor: opt.swatch }}
                    />
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setExploded(0);
                    handlePresetClick('hero');
                  }}
                  title="Reset Camera & Layers"
                  aria-label="Reset Camera & Layers"
                  className="ml-1 w-7 h-7 rounded-full border border-[#DFD5C5] bg-[#FAF6EF] flex items-center justify-center text-[#3E2723] hover:border-[#C8913A] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
