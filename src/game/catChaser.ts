import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CAT_CONFIG } from './config';
import {
  createCatBellGeometry,
  createCurvedClawGeometry,
  createCurvedFangGeometry,
  createCurvedWhiskerGeometry,
  createSculptedEarGeometry,
  createTaperedTubeGeometry,
} from './geometryCraft';
import { applyPainterlyShading, type PBRLibrary } from './pbrLibrary';

/**
 * Giant comical-scary kitchen cat chaser.
 * Currently built as a rich composite 18-part Three.js Group as requested
 * (since no cat GLB exists yet), structured with replaceWithGLB() so a
 * future Cat GLB can be swapped in seamlessly.
 */
export type ChaserVariant = 'cat' | 'tiger' | 'bakeneko' | 'spirit';

/**
 * Hand-painted porcelain Noh/Oni mask texture for the secret phantom boss.
 * Uses sumi ink contours, hollow eye streaks, delicate gold leaf accents,
 * and subtle lacquer age shading.
 */
function createNohOniMaskTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory-bone porcelain base
  const bg = ctx.createRadialGradient(size * 0.5, size * 0.44, 30, size * 0.5, size * 0.5, size * 0.56);
  bg.addColorStop(0, '#faf3e4');
  bg.addColorStop(0.62, '#ede0c8');
  bg.addColorStop(1, '#c9b498');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle hand-painted brush dapple & lacquer craquelure
  for (let i = 0; i < 90; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * size;
    const r = 10 + (i % 7) * 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 98, 74, 0.035)' : 'rgba(255, 252, 240, 0.05)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted dark violet-plum & crimson vertical Noh-spirit eye streaks
  for (const side of [-1, 1] as const) {
    const ex = size * 0.5 + side * 86;

    // Upper streak above eyebrow tapering down toward eye
    const upGrad = ctx.createLinearGradient(ex, size * 0.14, ex, size * 0.42);
    upGrad.addColorStop(0, 'rgba(64, 38, 92, 0.0)');
    upGrad.addColorStop(0.35, 'rgba(72, 36, 98, 0.72)');
    upGrad.addColorStop(1, 'rgba(24, 12, 32, 0.92)');
    ctx.fillStyle = upGrad;
    ctx.beginPath();
    ctx.moveTo(ex - side * 14, size * 0.16);
    ctx.quadraticCurveTo(ex + side * 6, size * 0.28, ex + side * 2, size * 0.41);
    ctx.lineTo(ex - side * 22, size * 0.41);
    ctx.quadraticCurveTo(ex - side * 28, size * 0.28, ex - side * 14, size * 0.16);
    ctx.fill();

    // Lower cheek streak curving downward toward chin (classic spirit-mask sorrow/menace)
    const dnGrad = ctx.createLinearGradient(ex, size * 0.48, ex, size * 0.86);
    dnGrad.addColorStop(0, 'rgba(30, 14, 34, 0.92)');
    dnGrad.addColorStop(0.45, 'rgba(138, 28, 48, 0.72)');
    dnGrad.addColorStop(1, 'rgba(64, 24, 58, 0.0)');
    ctx.fillStyle = dnGrad;
    ctx.beginPath();
    ctx.moveTo(ex - side * 24, size * 0.47);
    ctx.lineTo(ex + side * 22, size * 0.47);
    ctx.quadraticCurveTo(ex + side * 20, size * 0.68, ex - side * 2, size * 0.84);
    ctx.quadraticCurveTo(ex - side * 26, size * 0.68, ex - side * 24, size * 0.47);
    ctx.fill();

    // Subtle vermilion cheek blush accent
    const blush = ctx.createRadialGradient(
      size * 0.5 + side * 134,
      size * 0.56,
      6,
      size * 0.5 + side * 134,
      size * 0.56,
      58,
    );
    blush.addColorStop(0, 'rgba(196, 48, 56, 0.28)');
    blush.addColorStop(1, 'rgba(196, 48, 56, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(size * 0.5 + side * 134, size * 0.56, 58, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft forehead diamond crest (Oni/shrine motif) in vermilion & antique gold
  ctx.save();
  ctx.translate(size * 0.5, size * 0.22);
  ctx.fillStyle = '#b4232d';
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(18, 0);
  ctx.lineTo(0, 28);
  ctx.lineTo(-18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffe6a3';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tall fierce-serene Noh eyebrows (sumi ink)
  ctx.strokeStyle = '#18111c';
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + side * 34, size * 0.34);
    ctx.quadraticCurveTo(size * 0.5 + side * 88, size * 0.26, size * 0.5 + side * 144, size * 0.35);
    ctx.stroke();
    // Delicate upper brow gold hairline
    ctx.strokeStyle = 'rgba(208, 160, 68, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + side * 42, size * 0.315);
    ctx.quadraticCurveTo(size * 0.5 + side * 88, size * 0.245, size * 0.5 + side * 136, size * 0.325);
    ctx.stroke();
    ctx.strokeStyle = '#18111c';
  }

  // Hollow almond eye sockets
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(size * 0.5 + side * 86, size * 0.44);
    ctx.rotate(side * -0.11);
    // Socket bevel shadow
    ctx.fillStyle = 'rgba(50, 26, 48, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    // Deep ink hollow
    ctx.fillStyle = '#09060c';
    ctx.beginPath();
    ctx.moveTo(-44, 2);
    ctx.quadraticCurveTo(0, -28, 44, -2);
    ctx.quadraticCurveTo(0, 24, -44, 2);
    ctx.closePath();
    ctx.fill();
    // Gold lacquer eye-rim accent
    ctx.strokeStyle = 'rgba(218, 174, 78, 0.72)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();
  }

  // Subtle carved nose bridge shadow & nostrils
  const noseGrad = ctx.createLinearGradient(size * 0.5 - 24, size * 0.52, size * 0.5 + 24, size * 0.52);
  noseGrad.addColorStop(0, 'rgba(110, 82, 62, 0.22)');
  noseGrad.addColorStop(0.5, 'rgba(255, 252, 244, 0.16)');
  noseGrad.addColorStop(1, 'rgba(110, 82, 62, 0.22)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(size * 0.5 - 24, size * 0.46, 48, 72);
  ctx.fillStyle = '#241820';
  ctx.beginPath();
  ctx.ellipse(size * 0.5 - 12, size * 0.59, 6, 4, 0.35, 0, Math.PI * 2);
  ctx.ellipse(size * 0.5 + 12, size * 0.59, 6, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Eerie wide crescent Noh-Oni mouth (black lacquer cavern + vermilion rim)
  ctx.save();
  ctx.translate(size * 0.5, size * 0.72);
  ctx.fillStyle = '#14080e';
  ctx.beginPath();
  ctx.moveTo(-78, -6);
  ctx.quadraticCurveTo(0, 38, 78, -6);
  ctx.quadraticCurveTo(0, 12, -78, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b4232d';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle painted ivory-gold fang hints inside the crescent mouth
  ctx.fillStyle = '#f2e6cc';
  for (const fx of [-42, -18, 0, 18, 42]) {
    const h = Math.abs(fx) === 42 ? 11 : 7;
    ctx.beginPath();
    ctx.moveTo(fx - 5, -2 + Math.abs(fx) * 0.03);
    ctx.lineTo(fx, -2 + Math.abs(fx) * 0.03 + h);
    ctx.lineTo(fx + 5, -2 + Math.abs(fx) * 0.03);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class CatChaser {
  public readonly root: THREE.Group;
  private modelGroup: THREE.Group;
  private customGLBGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private variant: ChaserVariant = 'cat';

  // Articulated procedural parts
  private headGroup!: THREE.Group;
  private jawGroup!: THREE.Group;
  private pawL!: THREE.Group;
  private pawR!: THREE.Group;
  private tailGroup!: THREE.Group;
  private tailSecondGroup!: THREE.Group;
  private pupilL!: THREE.Mesh;
  private pupilR!: THREE.Mesh;
  private collar!: THREE.Mesh;
  private bell!: THREE.Mesh;
  private mouthAnchor!: THREE.Object3D;

  // Variant materials & accessory groups
  private pbr?: PBRLibrary;
  private mainFurMat!: THREE.MeshPhysicalMaterial;
  private deepFurMat!: THREE.MeshPhysicalMaterial;
  private chestMat!: THREE.MeshPhysicalMaterial;
  private noseMat!: THREE.MeshPhysicalMaterial;
  private innerEarMat!: THREE.MeshStandardMaterial;
  private eyeMat!: THREE.MeshPhysicalMaterial;
  private collarMat!: THREE.MeshStandardMaterial;
  private tigerAccessories!: THREE.Group;
  private tigerHeadAccessories!: THREE.Group;
  private tigerTailStripes!: THREE.Group;
  private bakenekoAccessories!: THREE.Group;
  private bakenekoHeadAccessories!: THREE.Group;
  private onibiOrbs: THREE.Mesh[] = [];
  private ofudaTag!: THREE.Group;

  // Secret boss: Noh/Oni masked phantom spirit ("spirit")
  private spiritGroup!: THREE.Group;
  private spiritMaskGroup!: THREE.Group;
  private spiritJawGroup!: THREE.Group;
  private spiritArmL!: THREE.Group;
  private spiritArmR!: THREE.Group;
  private spiritOuterRobe!: THREE.Mesh;
  private spiritVeilRobe!: THREE.Mesh;
  private spiritEyeL!: THREE.Mesh;
  private spiritEyeR!: THREE.Mesh;
  private spiritMouthAnchor!: THREE.Object3D;
  private spiritWisps: THREE.Mesh[] = [];
  private spiritRibbons: THREE.Mesh[] = [];
  private spiritMaskTex: THREE.CanvasTexture | null = null;

  // Chase state
  public active = false;
  public x = 0;
  public y = 0;
  public z = 0;
  public distanceBehind = CAT_CONFIG.startGap;
  public speed = 15;
  public slideVx = 0;
  public animTime = 0;
  public revealProgress = 0; // 0..1 dramatic entrance
  public chompTimer = 0;
  private readonly chompDuration = 0.68;
  /** 0..1 proactive wide-open mouth lunge while approaching a mouse at full speed */
  public preOpenAmount = 0;

  constructor(contactShadowTex: THREE.CanvasTexture, pbr?: PBRLibrary) {
    this.pbr = pbr;
    this.root = new THREE.Group();
    this.root.name = 'giant_cat_chaser';
    this.root.visible = false;

    this.modelGroup = new THREE.Group();
    this.root.add(this.modelGroup);

    // Massive ground shadow matching low stretched stalking body
    const shGeo = new THREE.PlaneGeometry(10.5, 14.5);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const shadow = new THREE.Mesh(shGeo, shMat);
    shadow.position.y = 0.04;
    this.root.add(shadow);

    this.buildProceduralCat();
    this.buildProceduralSpirit();
  }

  private buildProceduralCat(): void {
    const furB = this.pbr?.bundles.fur;
    const skinB = this.pbr?.bundles.skin;
    const fabB = this.pbr?.bundles.fabric;
    const metalB = this.pbr?.bundles.metalAged;
    const cerB = this.pbr?.bundles.ceramic;

    // Clean stylized storybook indigo-charcoal fur so the giant cat silhouette reads vividly
    const blackFurMat = new THREE.MeshPhysicalMaterial({
      color: 0x262138,
      map: furB?.map ?? null,
      normalMap: furB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: furB?.roughnessMap ?? null,
      aoMap: furB?.aoMap ?? null,
      aoMapIntensity: 0.2,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.85,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0x7c86b8),
      envMapIntensity: 0.42,
    });
    const deepFurMat = new THREE.MeshPhysicalMaterial({
      color: 0x191628,
      map: furB?.map ?? null,
      normalMap: furB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: furB?.roughnessMap ?? null,
      aoMap: furB?.aoMap ?? null,
      aoMapIntensity: 0.22,
      roughness: 0.95,
      metalness: 0.0,
      sheen: 0.68,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0x5a648f),
      envMapIntensity: 0.36,
    });
    const chestMat = new THREE.MeshPhysicalMaterial({
      color: 0x35304c,
      map: furB?.map ?? null,
      normalMap: furB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: furB?.roughnessMap ?? null,
      aoMap: furB?.aoMap ?? null,
      aoMapIntensity: 0.18,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.85,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0x989ec4),
      envMapIntensity: 0.42,
    });
    const noseMat = new THREE.MeshPhysicalMaterial({
      color: 0x452832,
      map: skinB?.map ?? null,
      normalMap: skinB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: skinB?.roughnessMap ?? null,
      roughness: 0.56,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.64,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({
      color: 0x6b2e3a,
      map: skinB?.map ?? null,
      normalMap: skinB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughnessMap: skinB?.roughnessMap ?? null,
      roughness: 0.86,
    });
    // Glowing sinister amber-yellow eyes for stark contrast against storybook fur
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe44d,
      emissive: 0xffa600,
      emissiveIntensity: 1.15,
      roughness: 0.08,
      clearcoat: 0.95,
      clearcoatRoughness: 0.04,
      ior: 1.5,
      envMapIntensity: 1.35,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x060406 });
    const teethMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef8ec,
      map: cerB?.map ?? null,
      normalMap: cerB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.08, 0.08),
      emissive: 0x3b3022,
      emissiveIntensity: 0.32,
      roughness: 0.26,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.18,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xb0282f,
      map: fabB?.map ?? null,
      normalMap: fabB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: fabB?.roughnessMap ?? null,
      aoMap: fabB?.aoMap ?? null,
      aoMapIntensity: 0.24,
      roughness: 0.88,
    });
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0xd9a638,
      map: metalB?.map ?? null,
      normalMap: metalB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: metalB?.roughnessMap ?? null,
      aoMap: metalB?.aoMap ?? null,
      aoMapIntensity: 0.4,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.3,
    });
    const clawMat = new THREE.MeshPhysicalMaterial({
      color: 0xeae0d0,
      map: cerB?.map ?? null,
      normalMap: cerB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.36,
      clearcoat: 0.25,
      clearcoatRoughness: 0.26,
    });

    applyPainterlyShading(blackFurMat, 'fur');
    applyPainterlyShading(deepFurMat, 'fur');
    applyPainterlyShading(chestMat, 'fur');
    applyPainterlyShading(noseMat, 'fabric');
    applyPainterlyShading(innerEarMat, 'fur');
    applyPainterlyShading(collarMat, 'fabric');
    applyPainterlyShading(bellMat, 'metal');
    applyPainterlyShading(teethMat, 'default');
    applyPainterlyShading(clawMat, 'default');

    this.mainFurMat = blackFurMat;
    this.deepFurMat = deepFurMat;
    this.chestMat = chestMat;
    this.noseMat = noseMat;
    this.innerEarMat = innerEarMat;
    this.eyeMat = eyeMat;
    this.collarMat = collarMat;

    // Low, elongated predatory torso crouching close to the floor (higher smooth tessellation)
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.35, 32, 24), blackFurMat);
    body.scale.set(0.98, 0.72, 1.62);
    body.position.set(0, 1.62, 1.25);
    body.castShadow = true;
    this.modelGroup.add(body);

    // Muscular shoulder blades & haunch silhouettes bridging torso to limbs
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 16), blackFurMat);
      shoulder.scale.set(0.76, 0.88, 1.14);
      shoulder.position.set(side * 1.48, 1.68, -1.05);
      shoulder.castShadow = true;
      this.modelGroup.add(shoulder);

      const haunch = new THREE.Mesh(new THREE.SphereGeometry(1.26, 22, 16), blackFurMat);
      haunch.scale.set(0.78, 0.84, 1.22);
      haunch.position.set(side * 1.44, 1.56, 2.75);
      haunch.castShadow = true;
      this.modelGroup.add(haunch);
    }

    // Subtle arched spine ridge catching overhead light
    const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 3.6, 12, 20), deepFurMat);
    spine.rotation.x = Math.PI / 2 - 0.08;
    spine.scale.set(0.85, 1.0, 0.52);
    spine.position.set(0, 2.55, 1.15);
    this.modelGroup.add(spine);

    // Low sleek chest ruff pushing forward
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 18), chestMat);
    chest.scale.set(0.95, 0.76, 0.95);
    chest.position.set(0, 1.38, -1.65);
    this.modelGroup.add(chest);

    // Deep crimson collar + sculpted crimped brass bell with suspension ring
    this.collar = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.19, 18, 48), collarMat);
    this.collar.rotation.x = Math.PI / 2 + 0.42;
    this.collar.position.set(0, 1.98, -1.85);
    this.modelGroup.add(this.collar);

    this.bell = new THREE.Mesh(createCatBellGeometry(0.38, 28), bellMat);
    this.bell.position.set(0, 1.22, -3.28);
    const bellLoop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16), bellMat);
    bellLoop.position.set(0, 0.4, 0);
    this.bell.add(bellLoop);
    this.modelGroup.add(this.bell);

    // Head dropped LOW and thrust forward to devour mice near the ground!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.88, -2.58);
    this.modelGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(2.05, 32, 24), blackFurMat);
    head.scale.set(1.18, 0.84, 1.1);
    head.castShadow = true;
    this.headGroup.add(head);

    // Cupped, curved feline ears pinned back aggressively (subtle organic asymmetry!)
    const outerEarGeo = createSculptedEarGeometry(0.84, 1.9, 0.28);
    const innerEarGeo = createSculptedEarGeometry(0.46, 1.24, 0.12);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(outerEarGeo, deepFurMat);
      ear.position.set(side * 1.46, 0.72, 0.42);
      ear.rotation.z = side * -(0.52 + (side === 1 ? 0.05 : 0));
      ear.rotation.y = side * -0.24;
      ear.rotation.x = 0.48;
      ear.castShadow = true;
      this.headGroup.add(ear);

      const innerEar = new THREE.Mesh(innerEarGeo, innerEarMat);
      innerEar.position.set(side * 1.44, 0.74, 0.28);
      innerEar.rotation.z = ear.rotation.z;
      innerEar.rotation.y = ear.rotation.y;
      innerEar.rotation.x = ear.rotation.x;
      this.headGroup.add(innerEar);
    }

    // Menacing narrow slanted eyes + curved crescent eyelids wrapping the eye contours
    const makeEye = (side: -1 | 1) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 18), eyeMat);
      eye.scale.set(1.28, 0.34, 0.52);
      eye.position.set(side * 0.94, 0.26, -1.94);
      eye.rotation.z = side * 0.28;
      this.headGroup.add(eye);

      const pupil = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 8, 12), pupilMat);
      pupil.position.set(side * 0.94, 0.26, -2.24);
      pupil.rotation.z = side * 0.14;
      this.headGroup.add(pupil);

      // Curved sculpted upper brow arch (replaces boxy lid!)
      const upperBrowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.74, -0.06, 0.22),
        new THREE.Vector3(-0.18, 0.1, -0.04),
        new THREE.Vector3(0.42, 0.08, -0.02),
        new THREE.Vector3(0.78, -0.1, 0.24),
      ]);
      const upperLid = new THREE.Mesh(
        createTaperedTubeGeometry(upperBrowCurve, 14, 10, (t) => 0.18 + Math.sin(t * Math.PI) * 0.08),
        deepFurMat,
      );
      upperLid.position.set(side * 0.94, 0.5, -2.02);
      upperLid.rotation.z = side * 0.32;
      this.headGroup.add(upperLid);

      // Curved lower lid wrapping cleanly underneath the eye
      const lowerLidCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.62, 0.06, 0.16),
        new THREE.Vector3(0, -0.05, -0.04),
        new THREE.Vector3(0.62, 0.06, 0.16),
      ]);
      const lowerLid = new THREE.Mesh(
        createTaperedTubeGeometry(lowerLidCurve, 12, 8, (t) => 0.095 + Math.sin(t * Math.PI) * 0.04),
        deepFurMat,
      );
      lowerLid.position.set(side * 0.94, 0.04, -2.0);
      lowerLid.rotation.z = side * 0.24;
      this.headGroup.add(lowerLid);
      return pupil;
    };
    this.pupilL = makeEye(-1);
    this.pupilR = makeEye(1);

    // Sleek dark muzzle pads & rounded sculpted nose leather
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.72, 22, 16), chestMat);
      cheek.scale.set(1.06, 0.88, 0.98);
      cheek.position.set(side * 0.62, -0.34, -2.02);
      this.headGroup.add(cheek);
    }
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.24, 0.12);
    noseShape.quadraticCurveTo(0, 0.19, 0.24, 0.12);
    noseShape.quadraticCurveTo(0.28, -0.02, 0.06, -0.18);
    noseShape.quadraticCurveTo(0, -0.22, -0.06, -0.18);
    noseShape.quadraticCurveTo(-0.28, -0.02, -0.24, 0.12);
    const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 4,
      curveSegments: 12,
    });
    noseGeo.center();
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, -0.06, -2.48);
    this.headGroup.add(nose);

    // Delicately curved, drooping silver whiskers with natural variation
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xc8ccd4 });
    for (const side of [-1, 1] as const) {
      for (const [idx, tilt] of ([-0.18, 0.0, 0.18] as const).entries()) {
        const wGeo = createCurvedWhiskerGeometry(
          2.35 + (idx === 1 ? 0.35 : 0),
          0.032,
          0.24 + idx * 0.06,
          0.42 + (side === 1 ? 0.08 : 0),
        );
        const w = new THREE.Mesh(wGeo, whiskerMat);
        w.position.set(side * 0.65, -0.34 + tilt * 0.28, -2.35);
        w.scale.x = side;
        w.rotation.z = side * tilt * 0.45;
        this.headGroup.add(w);
      }
    }

    // Articulated chomping lower jaw with recurved fangs, rounded incisors & sculpted tongue
    // NOTE: head faces -Z, so NEGATIVE rotation.x hinges the lower jaw WIDE OPEN downward!
    const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x5c0a18 });
    const tongueMat = new THREE.MeshPhysicalMaterial({
      color: 0xd94456,
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    });

    // Dark crimson upper palate backing behind upper fangs so gaping mouth reads solidly from camera
    const upperPalate = new THREE.Mesh(new THREE.SphereGeometry(0.86, 20, 14), mouthCavityMat);
    upperPalate.scale.set(1.06, 0.36, 0.96);
    upperPalate.position.set(0, -0.58, -1.84);
    this.headGroup.add(upperPalate);

    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.62, -1.48);
    this.headGroup.add(this.jawGroup);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.88, 22, 16), blackFurMat);
    jaw.scale.set(1.18, 0.48, 1.12);
    jaw.position.set(0, -0.24, -0.48);
    this.jawGroup.add(jaw);

    const mouthInside = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14), mouthCavityMat);
    mouthInside.scale.set(1.08, 0.38, 0.98);
    mouthInside.position.set(0, 0.02, -0.52);
    this.jawGroup.add(mouthInside);

    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 14), tongueMat);
    tongue.scale.set(0.95, 0.34, 1.42);
    tongue.position.set(0, 0.14, -0.66);
    this.jawGroup.add(tongue);

    // Prominent gleaming recurved upper & lower fangs + sculpted incisor rows
    const upperFangGeo = createCurvedFangGeometry(0.92, 0.19);
    const lowerFangGeo = createCurvedFangGeometry(0.76, 0.16);
    for (const side of [-1, 1] as const) {
      const upperFang = new THREE.Mesh(upperFangGeo, teethMat);
      upperFang.position.set(side * 0.58, -0.36, -2.32);
      upperFang.rotation.x = -0.1;
      this.headGroup.add(upperFang);

      const lowerFang = new THREE.Mesh(lowerFangGeo, teethMat);
      lowerFang.position.set(side * 0.5, 0.02, -1.04);
      lowerFang.rotation.x = Math.PI - 0.12;
      this.jawGroup.add(lowerFang);
    }
    const incisorGeo = createCurvedFangGeometry(0.32, 0.085);
    for (const tx of [-0.27, -0.09, 0.09, 0.27]) {
      const upIncisor = new THREE.Mesh(incisorGeo, teethMat);
      upIncisor.position.set(tx, -0.44, -2.34);
      this.headGroup.add(upIncisor);

      const loIncisor = new THREE.Mesh(incisorGeo, teethMat);
      loIncisor.scale.setScalar(0.84);
      loIncisor.position.set(tx * 0.88, 0.04, -1.06);
      loIncisor.rotation.x = Math.PI;
      this.jawGroup.add(loIncisor);
    }

    // Anchor point inside the wide-open mouth where eaten mice get pulled into!
    this.mouthAnchor = new THREE.Object3D();
    this.mouthAnchor.position.set(0, -0.82, -2.18);
    this.headGroup.add(this.mouthAnchor);

    // Crouched stalking front paws with sculpted toe knuckles & hooked claws
    const clawGeo = createCurvedClawGeometry(0.74, 0.12);
    const makePaw = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 2.02, 1.38, -1.42);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.48, 12, 20), blackFurMat);
      leg.position.set(0, -0.62, -0.25);
      leg.rotation.x = 0.35;
      leg.castShadow = true;
      pivot.add(leg);
      const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.86, 24, 18), deepFurMat);
      pawPad.scale.set(1.12, 0.56, 1.42);
      pawPad.position.set(0, -1.16, -0.82);
      pivot.add(pawPad);

      for (const c of [-0.44, 0, 0.44]) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10), blackFurMat);
        toe.scale.set(0.95, 0.78, 1.25);
        toe.position.set(c, -1.2, -1.72);
        pivot.add(toe);

        const claw = new THREE.Mesh(clawGeo, clawMat);
        claw.position.set(c, -1.14, -1.94);
        pivot.add(claw);
      }
      return pivot;
    };
    this.pawL = makePaw(-1);
    this.pawR = makePaw(1);
    this.modelGroup.add(this.pawL, this.pawR);

    // Low sinuous tapered feline tail lashing behind close to the ground
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 1.55, 4.15);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.25, -0.22, 1.4),
      new THREE.Vector3(-0.35, 0.08, 2.75),
      new THREE.Vector3(0.2, 0.72, 3.85),
    ]);
    const tail = new THREE.Mesh(
      createTaperedTubeGeometry(curve, 28, 16, (t) => 0.42 - t * 0.2),
      blackFurMat,
    );
    tail.castShadow = true;
    this.tailGroup.add(tail);
    this.modelGroup.add(this.tailGroup);

    // === TIGER VARIANT ACCESSORIES (bold black stripes across body/head/tail + cheek ruff tufts) ===
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x130e0c, roughness: 0.78 });
    this.tigerAccessories = new THREE.Group();
    this.tigerAccessories.visible = false;
    this.modelGroup.add(this.tigerAccessories);

    for (const sz of [-0.6, 0.35, 1.3, 2.25, 3.15]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.19, 8, 22, Math.PI * 1.15), stripeMat);
      band.position.set(0, 1.66, sz);
      band.rotation.z = -Math.PI * 0.075;
      band.scale.set(1.16, 0.9, 1.0);
      this.tigerAccessories.add(band);
    }
    // Foreleg stripes
    for (const side of [-1, 1] as const) {
      for (const py of [-0.28, -0.78]) {
        const legBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 6, 14), stripeMat);
        legBand.rotation.x = Math.PI / 2;
        legBand.position.set(side * 2.02, 1.38 + py, -1.62);
        this.tigerAccessories.add(legBand);
      }
    }

    this.tigerHeadAccessories = new THREE.Group();
    this.tigerHeadAccessories.visible = false;
    this.headGroup.add(this.tigerHeadAccessories);
    // Bold tiger forehead "王" (king) stripes & fierce cheek stripes
    const kingBarV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 0.32), stripeMat);
    kingBarV.position.set(0, 1.06, -1.96);
    kingBarV.rotation.x = -0.52;
    this.tigerHeadAccessories.add(kingBarV);
    for (const hy of [0.88, 1.16, 1.4]) {
      const kingBarH = new THREE.Mesh(new THREE.BoxGeometry(1.06 - (hy - 0.88) * 0.5, 0.14, 0.28), stripeMat);
      kingBarH.position.set(0, hy, -1.98 + (hy - 0.88) * 0.48);
      kingBarH.rotation.x = -0.5;
      this.tigerHeadAccessories.add(kingBarH);
    }
    for (const side of [-1, 1] as const) {
      // Wide muscular tiger cheek ruff
      const ruff = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.35, 10), chestMat);
      ruff.position.set(side * 2.18, -0.22, -0.55);
      ruff.rotation.z = side * -1.42;
      ruff.rotation.y = side * -0.25;
      this.tigerHeadAccessories.add(ruff);
      for (const cy of [-0.1, -0.45]) {
        const cStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.26), stripeMat);
        cStripe.position.set(side * 1.56, cy, -1.68);
        cStripe.rotation.z = side * 0.28;
        cStripe.rotation.y = side * -0.5;
        this.tigerHeadAccessories.add(cStripe);
      }
    }

    this.tigerTailStripes = new THREE.Group();
    this.tigerTailStripes.visible = false;
    this.tailGroup.add(this.tigerTailStripes);
    for (const u of [0.22, 0.4, 0.58, 0.76, 0.92]) {
      const pt = curve.getPoint(u);
      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), stripeMat);
      ring.scale.set(1.02, 1.02, 0.65);
      ring.position.copy(pt);
      this.tigerTailStripes.add(ring);
    }

    // === BAKENEKO (化け猫) YOKAI ACCESSORIES (twin split tails, orbiting 鬼火 spirit flames, dangling お札 talisman) ===
    this.bakenekoAccessories = new THREE.Group();
    this.bakenekoAccessories.visible = false;
    this.modelGroup.add(this.bakenekoAccessories);

    // Second forked tail mirroring the main tail so it unmistakably reads as 二股尻尾!
    this.tailSecondGroup = new THREE.Group();
    this.tailSecondGroup.position.set(0.38, 1.58, 4.1);
    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.55, 0.15, 1.3),
      new THREE.Vector3(1.15, 0.75, 2.55),
      new THREE.Vector3(0.65, 1.65, 3.55),
    ]);
    const tail2 = new THREE.Mesh(
      createTaperedTubeGeometry(curve2, 26, 14, (t) => 0.38 - t * 0.18),
      blackFurMat,
    );
    tail2.castShadow = true;
    const tipGlowMat = new THREE.MeshBasicMaterial({ color: 0x62ffd8, transparent: true, opacity: 0.75 });
    const tipGlow2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), tipGlowMat);
    tipGlow2.position.set(0.65, 1.72, 3.58);
    this.tailSecondGroup.add(tail2, tipGlow2);
    const tipGlow1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), tipGlowMat);
    tipGlow1.position.set(0.2, 0.78, 3.9);
    this.bakenekoAccessories.add(this.tailSecondGroup);
    this.tailGroup.add(tipGlow1);
    // Keep tipGlow1 visible only when bakenekoAccessories is visible
    tipGlow1.userData.bakenekoOnly = true;

    // 4 eerie floating Hitodama / Onibi (鬼火) spirit flames hovering beside the yokai!
    const onibiCyanMat = new THREE.MeshBasicMaterial({ color: 0x5fffe0, transparent: true, opacity: 0.85 });
    const onibiPurpleMat = new THREE.MeshBasicMaterial({ color: 0xc072ff, transparent: true, opacity: 0.82 });
    this.onibiOrbs = [];
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 12, 10),
        i % 2 === 0 ? onibiCyanMat : onibiPurpleMat,
      );
      const flameTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.88, 8),
        i % 2 === 0 ? onibiCyanMat : onibiPurpleMat,
      );
      flameTip.position.y = 0.56;
      orb.add(flameTip);
      this.bakenekoAccessories.add(orb);
      this.onibiOrbs.push(orb);
    }

    // Dangling worn white paper Ofuda talisman (お札) from the red rope collar
    this.ofudaTag = new THREE.Group();
    this.ofudaTag.position.set(0, 1.16, -3.32);
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xf4ebd3,
      map: this.pbr?.bundles.paper.map ?? null,
      normalMap: this.pbr?.bundles.paper.normalMap ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.pbr?.bundles.paper.roughnessMap ?? null,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const ofuda = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.24, 0.06), paperMat);
    ofuda.position.y = -0.35;
    const inkMat = new THREE.MeshBasicMaterial({ color: 0xc41a2b });
    const seal1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.09), inkMat);
    seal1.position.set(0, -0.05, 0);
    const seal2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.09), inkMat);
    seal2.position.set(0, -0.45, 0);
    this.ofudaTag.add(ofuda, seal1, seal2);
    this.bakenekoAccessories.add(this.ofudaTag);

    // Subtle ghostly brow markings & mottled pale patches on bakeneko head
    this.bakenekoHeadAccessories = new THREE.Group();
    this.bakenekoHeadAccessories.visible = false;
    this.headGroup.add(this.bakenekoHeadAccessories);
    const swirlMat = new THREE.MeshBasicMaterial({ color: 0xb05cff });
    const foreMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), swirlMat);
    foreMark.position.set(0, 0.92, -2.02);
    foreMark.scale.set(1.2, 0.72, 0.45);
    this.bakenekoHeadAccessories.add(foreMark);
  }

  /**
   * Builds the secret phantom boss inspired by Japanese Noh/Oni masks
   * and tall floating ink-robed spirit folklore.
   */
  private buildProceduralSpirit(): void {
    const fabB = this.pbr?.bundles.fabric;
    const cerB = this.pbr?.bundles.ceramic;
    const metalB = this.pbr?.bundles.metalAged;

    this.spiritGroup = new THREE.Group();
    this.spiritGroup.name = 'secret_noh_oni_spirit';
    this.spiritGroup.visible = false;
    this.root.add(this.spiritGroup);

    // Rich deep sumi-indigo velvet cloak catching moonlight violet sheen
    const robeMat = new THREE.MeshPhysicalMaterial({
      color: 0x110c1c,
      map: fabB?.map ?? null,
      normalMap: fabB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: fabB?.roughnessMap ?? null,
      roughness: 0.9,
      metalness: 0.0,
      sheen: 0.95,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(0x6c58a6),
      side: THREE.DoubleSide,
      envMapIntensity: 0.42,
    });
    const veilMat = new THREE.MeshStandardMaterial({
      color: 0x221738,
      emissive: 0x120921,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.62,
      roughness: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cordMat = new THREE.MeshStandardMaterial({
      color: 0xa81f2b,
      map: fabB?.map ?? null,
      roughness: 0.82,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xdca842,
      map: metalB?.map ?? null,
      roughness: 0.34,
      metalness: 0.86,
      envMapIntensity: 1.25,
    });
    applyPainterlyShading(robeMat, 'fabric');
    applyPainterlyShading(cordMat, 'fabric');
    applyPainterlyShading(goldMat, 'metal');

    // Primary towering bell-shaped flowing ink robe (hovering 0.28 units above ground!)
    const robeProfile = [
      new THREE.Vector2(0.0, 6.75),
      new THREE.Vector2(0.92, 6.62),
      new THREE.Vector2(1.48, 5.95),
      new THREE.Vector2(1.62, 5.05),
      new THREE.Vector2(1.92, 3.8),
      new THREE.Vector2(2.38, 2.25),
      new THREE.Vector2(2.75, 0.95),
      new THREE.Vector2(3.15, 0.28),
    ];
    const robeGeo = new THREE.LatheGeometry(robeProfile, 32);
    this.spiritOuterRobe = new THREE.Mesh(robeGeo, robeMat);
    this.spiritOuterRobe.scale.set(0.95, 1.0, 1.12);
    this.spiritOuterRobe.castShadow = true;
    this.spiritGroup.add(this.spiritOuterRobe);

    // Translucent layered mist skirt billowing slightly wider below
    const veilProfile = [
      new THREE.Vector2(1.95, 4.1),
      new THREE.Vector2(2.45, 2.7),
      new THREE.Vector2(3.02, 1.25),
      new THREE.Vector2(3.68, 0.16),
    ];
    this.spiritVeilRobe = new THREE.Mesh(new THREE.LatheGeometry(veilProfile, 28), veilMat);
    this.spiritVeilRobe.scale.set(1.0, 1.0, 1.18);
    this.spiritGroup.add(this.spiritVeilRobe);

    // Shadowy overhanging cowl hood framing the luminous white mask
    const hood = new THREE.Mesh(new THREE.SphereGeometry(2.02, 26, 20), robeMat);
    hood.scale.set(0.98, 1.28, 1.08);
    hood.position.set(0, 5.15, -0.35);
    hood.castShadow = true;
    this.spiritGroup.add(hood);

    // Deep pitch-black void recess directly behind the mask & maw
    const faceVoidMat = new THREE.MeshBasicMaterial({ color: 0x050208 });
    const faceVoid = new THREE.Mesh(new THREE.SphereGeometry(1.42, 20, 16), faceVoidMat);
    faceVoid.scale.set(0.94, 1.32, 0.85);
    faceVoid.position.set(0, 4.65, -1.25);
    this.spiritGroup.add(faceVoid);

    // Trailing tattered ink ribbons behind the cloak (+Z local = trailing back)
    const ribbonAngles = [-0.55, -0.18, 0.18, 0.55];
    this.spiritRibbons = [];
    for (let i = 0; i < ribbonAngles.length; i++) {
      const ang = ribbonAngles[i];
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.sin(ang) * 1.4, 4.2 - (i % 2) * 0.4, Math.cos(ang) * 1.55),
        new THREE.Vector3(Math.sin(ang) * 2.1, 2.7, Math.cos(ang) * 2.55),
        new THREE.Vector3(Math.sin(ang) * 2.5, 1.55, Math.cos(ang) * 3.85),
        new THREE.Vector3(Math.sin(ang) * 2.1, 1.15, Math.cos(ang) * 4.85),
      ]);
      const rib = new THREE.Mesh(
        createTaperedTubeGeometry(rCurve, 18, 8, (t) => 0.42 * (1 - t * 0.82)),
        i % 2 === 0 ? robeMat : veilMat,
      );
      this.spiritGroup.add(rib);
      this.spiritRibbons.push(rib);
    }

    // Crimson & gold knotted kumihimo shrine cord collar under the mask
    const collarCord = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.14, 14, 38), cordMat);
    collarCord.rotation.x = Math.PI / 2 + 0.22;
    collarCord.position.set(0, 3.35, -0.78);
    this.spiritGroup.add(collarCord);
    for (const side of [-1, 1] as const) {
      const knotRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 18), goldMat);
      knotRing.position.set(side * 0.42, 3.16, -2.18);
      this.spiritGroup.add(knotRing);
    }

    // === HAND-PAINTED NOH / ONI MASK ===
    this.spiritMaskGroup = new THREE.Group();
    this.spiritMaskGroup.position.set(0, 4.78, -1.78);
    this.spiritGroup.add(this.spiritMaskGroup);

    this.spiritMaskTex = createNohOniMaskTexture();
    const maskMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.spiritMaskTex,
      normalMap: cerB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.42,
      clearcoatRoughness: 0.26,
      emissive: 0x3b2c1d,
      emissiveIntensity: 0.24,
      envMapIntensity: 0.72,
    });
    applyPainterlyShading(maskMat, 'default');

    // Elongated sculpted oval Noh mask shell facing -Z (UVs mapped cleanly onto front face!)
    const maskGeo = new THREE.SphereGeometry(1.38, 32, 26, Math.PI * 0.06, Math.PI * 0.88, 0.12, Math.PI - 0.24);
    // Rotate so UV center faces -Z local cleanly
    maskGeo.rotateY(Math.PI);
    const maskPos = maskGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < maskPos.count; i++) {
      const x = maskPos.getX(i);
      const y = maskPos.getY(i);
      const z = maskPos.getZ(i);
      // Taper gently toward chin for classic elegant Noh-Oni face contour
      const chinTaper = y < 0 ? 1 - Math.min(0.28, (-y / 1.38) * 0.34) : 1.0;
      maskPos.setXYZ(i, x * 0.88 * chinTaper, y * 1.24, z * 0.56);
    }
    maskGeo.computeVertexNormals();
    const maskShell = new THREE.Mesh(maskGeo, maskMat);
    maskShell.castShadow = true;
    this.spiritMaskGroup.add(maskShell);

    // Subtle dark lacquer backing behind mask rim
    const maskBack = new THREE.Mesh(new THREE.SphereGeometry(1.16, 20, 16), faceVoidMat);
    maskBack.scale.set(0.84, 1.18, 0.44);
    maskBack.position.z = 0.22;
    this.spiritMaskGroup.add(maskBack);

    // Glowing amber-crimson spirit embers inside the hollow eye sockets
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff4c65 });
    const eyeEmberGeo = new THREE.SphereGeometry(0.14, 12, 10);
    this.spiritEyeL = new THREE.Mesh(eyeEmberGeo, emberMat);
    this.spiritEyeL.scale.set(1.5, 0.65, 0.6);
    this.spiritEyeL.position.set(-0.39, 0.16, -0.78);
    this.spiritEyeR = new THREE.Mesh(eyeEmberGeo, emberMat);
    this.spiritEyeR.scale.set(1.5, 0.65, 0.6);
    this.spiritEyeR.position.set(0.39, 0.16, -0.78);
    this.spiritMaskGroup.add(this.spiritEyeL, this.spiritEyeR);

    // Sculpted curved Oni horns emerging from mask brow (ivory tip, vermilion root!)
    const hornMat = new THREE.MeshPhysicalMaterial({
      color: 0xeed9ba,
      map: cerB?.map ?? null,
      roughness: 0.36,
      clearcoat: 0.35,
      emissive: 0x3b120e,
      emissiveIntensity: 0.14,
    });
    const hornRingMat = new THREE.MeshStandardMaterial({
      color: 0xb0212b,
      roughness: 0.55,
    });
    applyPainterlyShading(hornMat, 'default');
    for (const side of [-1, 1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.58, 1.24, -0.34),
        new THREE.Vector3(side * 0.92, 1.78, -0.22),
        new THREE.Vector3(side * 1.12, 2.38, -0.02),
        new THREE.Vector3(side * 0.96, 2.86, 0.12),
      ]);
      const horn = new THREE.Mesh(
        createTaperedTubeGeometry(hornCurve, 18, 10, (t) => 0.22 * (1 - t * 0.84)),
        hornMat,
      );
      horn.castShadow = true;
      this.spiritMaskGroup.add(horn);

      const hBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), hornRingMat);
      hBand.position.set(side * 0.62, 1.32, -0.32);
      hBand.rotation.x = Math.PI / 2 - 0.3;
      hBand.rotation.y = side * 0.45;
      this.spiritMaskGroup.add(hBand);
    }

    // === CAVERN-OPENING SPIRIT MAW (below the mask!) ===
    const mawMat = new THREE.MeshBasicMaterial({ color: 0x4f0716 });
    const mawToothMat = new THREE.MeshStandardMaterial({
      color: 0xf4e8d2,
      emissive: 0x3b2a22,
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });
    this.spiritJawGroup = new THREE.Group();
    this.spiritJawGroup.position.set(0, 3.22, -1.52);
    this.spiritGroup.add(this.spiritJawGroup);

    const mawHollow = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 16), mawMat);
    mawHollow.scale.set(1.06, 0.62, 0.86);
    mawHollow.position.set(0, -0.25, -0.45);
    this.spiritJawGroup.add(mawHollow);

    const mawRim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.18, 12, 26), robeMat);
    mawRim.scale.set(1.02, 0.62, 0.9);
    mawRim.position.set(0, -0.22, -0.78);
    this.spiritJawGroup.add(mawRim);

    const spiritFangGeo = createCurvedFangGeometry(0.46, 0.1);
    for (const fx of [-0.62, -0.31, 0, 0.31, 0.62]) {
      const fUp = new THREE.Mesh(spiritFangGeo, mawToothMat);
      fUp.position.set(fx, 0.22, -1.04);
      this.spiritJawGroup.add(fUp);
      const fLo = new THREE.Mesh(spiritFangGeo, mawToothMat);
      fLo.scale.setScalar(0.85);
      fLo.rotation.x = Math.PI;
      fLo.position.set(fx * 0.9, -0.58, -1.02);
      this.spiritJawGroup.add(fLo);
    }

    this.spiritMouthAnchor = new THREE.Object3D();
    this.spiritMouthAnchor.position.set(0, 3.05, -2.05);
    this.spiritGroup.add(this.spiritMouthAnchor);

    // === BILLOWING SHADOW SLEEVES & REACHING SPIRIT CLAWS ===
    const clawMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8d0c4,
      emissive: 0x3b2c4e,
      emissiveIntensity: 0.22,
      roughness: 0.45,
    });
    const spiritClawGeo = createCurvedClawGeometry(0.68, 0.085);
    const makeSleeve = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.65, 3.72, -0.35);

      const sleeve = new THREE.Mesh(
        new THREE.ConeGeometry(1.18, 3.25, 16, 1, true),
        robeMat,
      );
      sleeve.scale.set(0.72, 1.0, 1.15);
      sleeve.position.set(side * 0.22, -1.15, -0.85);
      sleeve.rotation.x = 0.68;
      sleeve.rotation.z = side * -0.26;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), faceVoidMat);
      palm.scale.set(0.9, 0.65, 1.25);
      palm.position.set(side * 0.28, -2.0, -1.85);
      pivot.add(palm);

      for (const fi of [-0.24, 0, 0.24]) {
        const finger = new THREE.Mesh(spiritClawGeo, clawMat);
        finger.position.set(side * 0.28 + fi, -1.96, -2.18);
        finger.rotation.x = 0.22;
        pivot.add(finger);
      }
      return pivot;
    };
    this.spiritArmL = makeSleeve(-1);
    this.spiritArmR = makeSleeve(1);
    this.spiritGroup.add(this.spiritArmL, this.spiritArmR);

    // === 5 ORBITING HITODAMA SPIRIT WISPS (Jade & Lantern Gold) ===
    const jadeMat = new THREE.MeshBasicMaterial({ color: 0x62ffe0, transparent: true, opacity: 0.85 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.88 });
    this.spiritWisps = [];
    for (let i = 0; i < 5; i++) {
      const m = i % 2 === 0 ? jadeMat : lanternMat;
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), m);
      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.92, 8), m);
      tailCone.position.y = 0.56;
      wisp.add(tailCone);
      this.spiritGroup.add(wisp);
      this.spiritWisps.push(wisp);
    }

    // Store default cat state cleanly
    this.setVariant('cat');
  }

  /** Switches visual appearance between Black Cat, Jungle Tiger (虎), Haunted Bakeneko (化け猫), and Secret Noh-Oni Spirit (仮面の大鬼) */
  public setVariant(variant: ChaserVariant): void {
    this.variant = variant;
    const isSpirit = variant === 'spirit';
    const isTiger = variant === 'tiger';
    const isBake = variant === 'bakeneko';

    if (this.spiritGroup) {
      this.spiritGroup.visible = isSpirit;
    }
    this.modelGroup.visible = !isSpirit && !this.customGLBGroup;
    if (this.customGLBGroup) {
      this.customGLBGroup.visible = !isSpirit;
    }
    if (isSpirit) {
      return;
    }

    // Body fur & features
    if (isTiger) {
      this.mainFurMat.color.setHex(0xde6b1b);
      this.mainFurMat.roughness = 0.88;
      this.mainFurMat.metalness = 0.0;
      this.mainFurMat.sheenColor.setHex(0xffc97d);
      this.deepFurMat.color.setHex(0x1e130b);
      this.deepFurMat.sheenColor.setHex(0x523b2a);
      this.chestMat.color.setHex(0xf5e5c6);
      this.chestMat.sheenColor.setHex(0xfff8eb);
      this.noseMat.color.setHex(0x281414);
      this.innerEarMat.color.setHex(0xf0c99e);
      this.eyeMat.color.setHex(0xffe040);
      this.eyeMat.emissive.setHex(0xff8c00);
      this.eyeMat.emissiveIntensity = 1.1;
      this.collar.visible = false;
      this.bell.visible = false;
    } else if (isBake) {
      this.mainFurMat.color.setHex(0x3a3247);
      this.mainFurMat.roughness = 0.84;
      this.mainFurMat.metalness = 0.04;
      this.mainFurMat.sheenColor.setHex(0x9a78d6);
      this.deepFurMat.color.setHex(0x161120);
      this.deepFurMat.sheenColor.setHex(0x5c428a);
      this.chestMat.color.setHex(0xd4c9b8);
      this.noseMat.color.setHex(0x88203c);
      this.innerEarMat.color.setHex(0x702652);
      this.eyeMat.color.setHex(0x7affdf);
      this.eyeMat.emissive.setHex(0x26d8b8);
      this.eyeMat.emissiveIntensity = 1.65;
      this.collarMat.color.setHex(0x9e1620);
      this.collar.visible = true;
      this.bell.visible = false;
    } else {
      this.mainFurMat.color.setHex(0x15151b);
      this.mainFurMat.roughness = 0.84;
      this.mainFurMat.metalness = 0.04;
      this.mainFurMat.sheenColor.setHex(0x525d7a);
      this.deepFurMat.color.setHex(0x0a0a0e);
      this.deepFurMat.sheenColor.setHex(0x3a4258);
      this.chestMat.color.setHex(0x22222b);
      this.chestMat.sheenColor.setHex(0x646e88);
      this.noseMat.color.setHex(0x2a1c22);
      this.innerEarMat.color.setHex(0x451b26);
      this.eyeMat.color.setHex(0xffe44d);
      this.eyeMat.emissive.setHex(0xffae00);
      this.eyeMat.emissiveIntensity = 1.25;
      this.collarMat.color.setHex(0x7c1018);
      this.collar.visible = true;
      this.bell.visible = true;
    }

    this.tigerAccessories.visible = isTiger;
    this.tigerHeadAccessories.visible = isTiger;
    this.tigerTailStripes.visible = isTiger;
    this.bakenekoAccessories.visible = isBake;
    this.bakenekoHeadAccessories.visible = isBake;
    this.tailGroup.children.forEach((child) => {
      if (child.userData.bakenekoOnly) child.visible = isBake;
    });
  }

  /** Trigger snapping bite/gulp animation without reducing chase speed! */
  public triggerChomp(): void {
    this.chompTimer = this.chompDuration;
  }

  /** World position right inside the active chaser's snapping jaws / spirit maw */
  public getMouthWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    if (this.variant === 'spirit') {
      return this.spiritMouthAnchor.getWorldPosition(out);
    }
    return this.mouthAnchor.getWorldPosition(out);
  }

  /**
   * Drop-in hook to replace the temporary procedural cat with a real GLB later.
   */
  public replaceWithGLB(gltf: GLTF): void {
    this.modelGroup.visible = false;
    if (this.customGLBGroup) {
      this.root.remove(this.customGLBGroup);
    }
    const clone = gltf.scene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.customGLBGroup = clone;
    this.root.add(clone);
    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(clone);
      this.mixer.clipAction(gltf.animations[0]).play();
    }
  }

  public reset(): void {
    this.active = false;
    this.root.visible = false;
    this.distanceBehind = CAT_CONFIG.startGap;
    this.x = 0;
    this.y = 0;
    this.z = CAT_CONFIG.startGap;
    this.slideVx = 0;
    this.revealProgress = 0;
    this.animTime = 0;
    this.chompTimer = 0;
    this.preOpenAmount = 0;
  }

  public activate(playerZ: number, startGap = CAT_CONFIG.startGap, chaseSpeed = 16): void {
    this.activateAt(playerZ - startGap, playerZ, chaseSpeed);
  }

  public activateAt(spawnZ: number, playerZ: number, chaseSpeed = 16): void {
    this.active = true;
    this.root.visible = true;
    // Cat emerges from behind the mice (-Z side, Cat Den!) and chases toward +Z (the camera!)
    this.z = spawnZ;
    this.distanceBehind = Math.max(0, playerZ - this.z);
    this.x = 0;
    this.slideVx = 0;
    this.revealProgress = 0;
    this.chompTimer = 0;
    this.preOpenAmount = 0;
    this.speed = chaseSpeed;
    this.root.rotation.set(0, Math.PI, 0);
    this.root.position.set(this.x, 0, this.z);
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    chaseSpeed: number,
    _playerBumped: boolean,
    trackCenterX?: number,
    slippery = false,
  ): { distance: number; danger: number; caught: boolean } {
    if (!this.active) {
      return { distance: 99, danger: 0, caught: false };
    }

    this.animTime += dt * 9.0;
    this.revealProgress = Math.min(1, this.revealProgress + dt * 0.9);
    if (this.chompTimer > 0) {
      this.chompTimer = Math.max(0, this.chompTimer - dt);
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Relentless CONSTANT speed — never eases off when close and never slows down while eating!
    if (chaseSpeed > 0) {
      this.speed = chaseSpeed;
      this.z += this.speed * dt;
    }
    this.distanceBehind = Math.max(0, playerZ - this.z);

    // Track player lane relative to winding course centerline so cat stays on the track!
    const targetCatX =
      trackCenterX !== undefined
        ? trackCenterX + (playerX - trackCenterX) * 0.65
        : playerX * 0.65;
    let skidRoll = 0;
    let skidYaw = 0;
    if (slippery) {
      // Slippery icy drift: cat lunges sideways with momentum, fishtails & banks!
      const dx = targetCatX - this.x;
      this.slideVx += dx * 8.2 * dt;
      this.slideVx = THREE.MathUtils.damp(this.slideVx, 0, 1.55, dt);
      this.slideVx = THREE.MathUtils.clamp(this.slideVx, -16.5, 16.5);
      this.x += this.slideVx * dt;
      if (trackCenterX !== undefined) {
        const maxOff = 5.4;
        if (this.x < trackCenterX - maxOff) {
          this.x = trackCenterX - maxOff;
          if (this.slideVx < 0) this.slideVx *= -0.35;
        } else if (this.x > trackCenterX + maxOff) {
          this.x = trackCenterX + maxOff;
          if (this.slideVx > 0) this.slideVx *= -0.35;
        }
      }
      skidRoll = THREE.MathUtils.clamp(-this.slideVx * 0.032, -0.34, 0.34);
      skidYaw = THREE.MathUtils.clamp(this.slideVx * 0.042, -0.44, 0.44);
    } else {
      this.slideVx = 0;
      this.x = THREE.MathUtils.damp(this.x, targetCatX, 4.6, dt);
    }

    // Low stalking predatory gait OR eerie hovering phantom glide (facing +Z toward the camera!)
    const s = Math.sin(this.animTime);
    const danger = THREE.MathUtils.clamp(
      1 - (this.distanceBehind - CAT_CONFIG.catchDistance) / CAT_CONFIG.dangerRange,
      0,
      1,
    );

    if (this.variant === 'spirit') {
      // Smooth ominous floating glide above the floor
      const hoverY = 0.24 + Math.sin(this.animTime * 0.48) * 0.28;
      this.root.position.set(this.x, hoverY, this.z);
      // Lean ominously forward as closing in on the mice
      const leanPitch = -0.14 - this.preOpenAmount * 0.14 - (this.chompTimer > 0 ? 0.12 : 0);
      this.root.rotation.set(leanPitch, Math.PI + skidYaw, Math.sin(this.animTime * 0.36) * 0.045 + skidRoll);

      // Billowing robe sway
      const robeFlare = 1.0 + Math.sin(this.animTime * 0.65) * 0.038;
      this.spiritOuterRobe.scale.set(0.95 * robeFlare, 1.0, 1.12 * (2.0 - robeFlare * 0.96));
      this.spiritVeilRobe.rotation.y = Math.sin(this.animTime * 0.42) * 0.22;

      // Trailing ink ribbons wave gently in the slipstream
      for (let i = 0; i < this.spiritRibbons.length; i++) {
        this.spiritRibbons[i].rotation.y = Math.sin(this.animTime * 0.72 + i * 1.1) * 0.14;
        this.spiritRibbons[i].rotation.x = Math.cos(this.animTime * 0.58 + i * 0.9) * 0.06;
      }

      // Eerie mask tilt & gaping cavernous maw when lunging / swallowing!
      let mawScaleY = 0.14 + Math.abs(Math.sin(this.animTime * 0.5)) * 0.24 + danger * 0.32;
      let maskTiltX = 0.06 + Math.sin(this.animTime * 0.42) * 0.04;
      let maskY = 4.78 + Math.sin(this.animTime * 0.52) * 0.08;
      let sleeveReach = 0.15 + this.preOpenAmount * 0.78;

      mawScaleY = THREE.MathUtils.lerp(mawScaleY, 1.28, this.preOpenAmount);
      maskTiltX = THREE.MathUtils.lerp(maskTiltX, 0.24, this.preOpenAmount);

      if (this.chompTimer > 0) {
        const u = 1 - this.chompTimer / this.chompDuration;
        if (u < 0.48) {
          const k = u / 0.48;
          mawScaleY = THREE.MathUtils.lerp(1.15, 1.65, Math.sin(k * Math.PI * 0.5));
          maskTiltX = THREE.MathUtils.lerp(0.2, 0.38, k);
          maskY = THREE.MathUtils.lerp(4.78, 5.18, k);
          sleeveReach = 1.05;
        } else {
          const k = (u - 0.48) / 0.52;
          mawScaleY = THREE.MathUtils.lerp(1.65, 0.25, k);
          maskTiltX = THREE.MathUtils.lerp(0.38, 0.06, k);
          maskY = THREE.MathUtils.lerp(5.18, 4.78, k);
          sleeveReach = THREE.MathUtils.lerp(1.05, 0.2, k);
        }
      }

      this.spiritMaskGroup.position.y = maskY;
      this.spiritMaskGroup.rotation.set(maskTiltX, 0, Math.sin(this.animTime * 0.33) * 0.06);
      this.spiritJawGroup.visible = mawScaleY > 0.22;
      this.spiritJawGroup.scale.set(0.7 + mawScaleY * 0.32, mawScaleY, 0.8 + mawScaleY * 0.22);

      // Wide kimono sleeves surge forward to snatch prey
      this.spiritArmL.rotation.x = -0.18 - sleeveReach * 0.72 + Math.sin(this.animTime * 0.6) * 0.06;
      this.spiritArmL.rotation.z = 0.08 + sleeveReach * 0.22;
      this.spiritArmR.rotation.x = -0.18 - sleeveReach * 0.72 - Math.sin(this.animTime * 0.6) * 0.06;
      this.spiritArmR.rotation.z = -0.08 - sleeveReach * 0.22;

      // Glowing embers track the player laterally inside the hollow sockets
      const eyeOffset = THREE.MathUtils.clamp((playerX - this.x) * 0.04, -0.12, 0.12);
      this.spiritEyeL.position.x = -0.39 + eyeOffset;
      this.spiritEyeR.position.x = 0.39 + eyeOffset;
      const emberPulse = 0.92 + Math.sin(this.animTime * 2.4) * 0.18 + danger * 0.35;
      this.spiritEyeL.scale.set(1.5 * emberPulse, 0.65 * emberPulse, 0.6);
      this.spiritEyeR.scale.set(1.5 * emberPulse, 0.65 * emberPulse, 0.6);

      // Orbiting Hitodama wisps
      for (let i = 0; i < this.spiritWisps.length; i++) {
        const wisp = this.spiritWisps[i];
        const ang = this.animTime * 0.24 + (i * Math.PI * 2) / this.spiritWisps.length;
        const rad = 3.25 + Math.sin(this.animTime * 0.55 + i) * 0.48;
        wisp.position.set(
          Math.cos(ang) * rad,
          3.15 + Math.sin(this.animTime * 0.78 + i * 1.35) * 1.35,
          Math.sin(ang) * 2.35,
        );
        wisp.scale.setScalar(0.84 + Math.sin(this.animTime * 1.9 + i) * 0.16);
      }
    } else {
      const prowlBob = slippery ? Math.abs(s) * 0.14 : Math.abs(s) * 0.24;
      this.root.position.set(this.x, prowlBob, this.z);
      this.root.rotation.set(0, Math.PI + skidYaw, s * 0.032 + skidRoll);

      if (this.modelGroup.visible) {
        this.pawL.rotation.x = s * 0.78;
        this.pawR.rotation.x = -s * 0.78;

        // Default low stalking head & jaw posture — NEGATIVE jawRotX swings lower jaw DOWN open!
        let headY = 1.88 + Math.abs(s) * 0.08;
        let headZ = -2.58;
        let headRotX = 0.08;
        const basePant = -0.18 - Math.abs(Math.sin(this.animTime * 1.3)) * (0.24 + danger * 0.36);
        // When lunging close behind ANY mouse at full speed, throw jaws WIDE open to bare fangs!
        let jawRotX = THREE.MathUtils.lerp(basePant, -1.06, this.preOpenAmount);
        headRotX = THREE.MathUtils.lerp(headRotX, 0.24, this.preOpenAmount);
        headZ = THREE.MathUtils.lerp(headZ, -3.05, this.preOpenAmount);

        // Dramatic full-speed Chomp / Swallow animation when devouring a mouse!
        if (this.chompTimer > 0) {
          const u = 1 - this.chompTimer / this.chompDuration; // 0 -> 1
          if (u < 0.42) {
            // Hold gaping wide-open mouth forward with gleaming fangs visible!
            const k = u / 0.42;
            jawRotX = THREE.MathUtils.lerp(-0.92, -1.24, Math.sin(k * Math.PI * 0.5));
            headZ = THREE.MathUtils.lerp(-2.95, -3.38, k);
            headY = THREE.MathUtils.lerp(1.88, 1.56, k);
            headRotX = THREE.MathUtils.lerp(0.18, 0.32, k);
          } else if (u < 0.68) {
            // Violent snap shut onto the mouse!
            const k = (u - 0.42) / 0.26;
            jawRotX = THREE.MathUtils.lerp(-1.24, -0.02, k);
            headZ = THREE.MathUtils.lerp(-3.38, -2.72, k);
            headY = THREE.MathUtils.lerp(1.56, 2.02, k);
            headRotX = THREE.MathUtils.lerp(0.32, 0.04, k);
          } else {
            // Quick running gulp nod back into stalking prowl
            const k = (u - 0.68) / 0.32;
            jawRotX = THREE.MathUtils.lerp(-0.02, -0.22, k) - Math.sin(k * Math.PI) * 0.32;
            headZ = THREE.MathUtils.lerp(-2.72, -2.58, k);
            headY = THREE.MathUtils.lerp(2.02, 1.88, k);
            headRotX = THREE.MathUtils.lerp(0.04, 0.08, k);
          }
        }

        this.headGroup.position.set(0, headY, headZ);
        this.headGroup.rotation.set(headRotX, 0, -s * 0.045);
        this.jawGroup.rotation.x = jawRotX;
        this.tailGroup.rotation.y = Math.sin(this.animTime * 0.7) * 0.42;
        this.tailGroup.rotation.z = Math.sin(this.animTime * 0.5) * 0.18;
        this.bell.rotation.z = Math.sin(this.animTime * 1.4) * 0.42;

        if (this.variant === 'bakeneko') {
          this.tailSecondGroup.rotation.y = -Math.sin(this.animTime * 0.78 + 0.9) * 0.46;
          this.tailSecondGroup.rotation.z = Math.cos(this.animTime * 0.52) * 0.2;
          this.ofudaTag.rotation.z = Math.sin(this.animTime * 1.35) * 0.36;
          this.ofudaTag.rotation.x = Math.abs(Math.sin(this.animTime * 0.8)) * 0.22;
          for (let i = 0; i < this.onibiOrbs.length; i++) {
            const orb = this.onibiOrbs[i];
            const ang = this.animTime * 0.28 + (i * Math.PI) / 2;
            const r = 3.6 + Math.sin(this.animTime * 0.6 + i) * 0.45;
            orb.position.set(
              Math.cos(ang) * r,
              2.6 + Math.sin(this.animTime * 0.95 + i * 1.6) * 0.85,
              -0.6 + Math.sin(ang) * 2.2,
            );
            orb.scale.setScalar(0.88 + Math.sin(this.animTime * 2.1 + i) * 0.16);
          }
        }

        // Narrow glowing pupils lock menacingly onto the player
        const eyeOffset = THREE.MathUtils.clamp((playerX - this.x) * 0.05, -0.18, 0.18);
        this.pupilL.position.x = -0.94 + eyeOffset;
        this.pupilR.position.x = 0.94 + eyeOffset;
      }
    }

    const caught = this.distanceBehind <= CAT_CONFIG.catchDistance;
    return { distance: this.distanceBehind, danger, caught };
  }
}
