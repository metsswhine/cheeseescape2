import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { COURSE_CONFIG } from './config';
import {
  buildHatMesh,
  buildShoeMesh,
  buildUniformMesh,
  disposeCostumeObject,
} from './costumeBuilder';
import { EMPTY_EQUIPPED, type EquippedCostume } from './costumes';
import { createCurvedWhiskerGeometry, createTaperedTubeGeometry } from './geometryCraft';
import { applyPainterlyShading, enhanceGLBMaterials, type PBRLibrary } from './pbrLibrary';
import type { CheeseAttachConfig, MouseProfile } from './types';

export type MouseAnimState = 'idle' | 'run' | 'jump' | 'carry' | 'celebrate';

interface ProceduralLimbRig {
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tailGroup: THREE.Group;
  earL: THREE.Mesh;
  earR: THREE.Mesh;
}

/**
 * Character wrapper that supports either:
 *  - Real cloned HeroMouse_v2.glb with independent AnimationMixer & cloned tinted materials
 *  - Composite multi-part Pixar-style procedural mouse preview (used ONLY when GLB is absent)
 *
 * Notice: Cheese is NEVER parented inside the model asset permanently; instead a dedicated
 * cheeseAnchor node tracks the head/hands and hosts the separate Cheese_v1.glb instance
 * only after the pickup event occurs.
 */
export class MouseCharacter {
  public readonly profile: MouseProfile;
  public readonly root: THREE.Group;
  public readonly modelContainer: THREE.Group;
  public readonly cheeseAnchor: THREE.Group;
  public readonly shadowMesh: THREE.Mesh;
  public readonly isUsingGLB: boolean;

  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<MouseAnimState, THREE.AnimationAction>> = {};
  private currentAnim: MouseAnimState | null = null;
  private rig: ProceduralLimbRig | null = null;
  private carryBlend = 0;

  // Expressive distressed / sad / pained face overlay (shown when near-captured or eaten)
  private distressGroup: THREE.Group | null = null;
  private tearMeshes: THREE.Mesh[] = [];
  private smileMeshes: THREE.Object3D[] = [];
  private eyeSparkleMeshes: THREE.Object3D[] = [];
  private isDistressed = false;
  private distressTime = 0;

  // Cosmetic costume anchors (bone-tracked on GLB, limb-tracked on procedural fallback)
  private hatAnchor: THREE.Group | null = null;
  private uniformAnchor: THREE.Group | null = null;
  private shoeLAnchor: THREE.Group | null = null;
  private shoeRAnchor: THREE.Group | null = null;
  private equippedCostume: EquippedCostume = { ...EMPTY_EQUIPPED };

  // GLB arm bone overrides so CarryCheese properly raises both arms overhead to cradle the cheese
  private leftArmBone: THREE.Bone | null = null;
  private rightArmBone: THREE.Bone | null = null;
  private carryArmLQuat: THREE.Quaternion | null = null;
  private carryArmRQuat: THREE.Quaternion | null = null;
  // Cute curled replacement tail pivot (replaces creepy long tubular GLB tail)
  private glbTailPivot: THREE.Group | null = null;

  // Dynamic runner state
  public laneIndex = 1;
  public offsetX = 0; // continuous lateral offset relative to track centerX(z)
  public targetOffsetX = 0;
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public grounded = true;
  public progress = 0; // 0 = start, 1 = cheese
  public speed = COURSE_CONFIG.baseOutboundSpeed;
  public hasCheese = false;
  public finishedReturn = false;
  public bumpTimer = 0;
  public bumpCooldown = 0;
  public boostTimer = 0;
  public boostFactor = 1.0;
  public boostCooldown = 0;
  public slowTimer = 0;
  public slowCooldown = 0;
  public laneWanderTimer = 1.5;
  public jumpCooldown = 0;
  public cheeseClaimOrder = 0;
  public finishOrder = 0;
  public eaten = false;
  public eatenTimer = 0;
  public animTime = 0;
  public laneRoll = 0;

  private pbr?: PBRLibrary;

  constructor(
    profile: MouseProfile,
    mouseGLTF: GLTF | null,
    contactShadowTex: THREE.CanvasTexture,
    pbr?: PBRLibrary,
  ) {
    this.profile = profile;
    this.pbr = pbr;
    this.root = new THREE.Group();
    this.root.name = `mouse_${profile.id}`;

    this.modelContainer = new THREE.Group();
    this.root.add(this.modelContainer);

    // Separate anchor for Cheese_v1.glb (always empty until pickup event!)
    this.cheeseAnchor = new THREE.Group();
    this.cheeseAnchor.name = `cheese_anchor_${profile.id}`;
    this.root.add(this.cheeseAnchor);

    // Grounded soft contact shadow
    const shadowGeo = new THREE.PlaneGeometry(1.9, 1.9);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.position.y = 0.03;
    this.root.add(this.shadowMesh);

    if (mouseGLTF) {
      this.isUsingGLB = true;
      this.buildFromGLB(mouseGLTF);
    } else {
      this.isUsingGLB = false;
      this.rig = this.buildProceduralPreview();
    }
  }

  private buildFromGLB(gltf: GLTF): void {
    // Use SkeletonUtils so skinned meshes get independent skeletons per mouse
    const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;

    // Normalize scale to match gameplay mouse height (~1.62 units) and ground feet at y=0
    // HeroMouse_v2.glb already faces -Z forward (nose -1.30, tail +1.59) with +Y up!
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxHeight = Math.max(size.y, 0.001);
    const targetHeight = 1.62;
    const targetScale = targetHeight / maxHeight;
    cloned.scale.setScalar(targetScale);
    cloned.position.set(
      -center.x * targetScale,
      -box.min.y * targetScale,
      -center.z * targetScale,
    );

    // Apply high-craft PBR fur/skin/eye/tooth upgrades first (cloned per mouse so no source mutation)
    if (this.pbr) {
      enhanceGLBMaterials(cloned, this.pbr);
    }

    // Apply color tint ONLY on cloned FUR materials for non-player mice
    // (never mutating source GLB materials, and keeping eyes/teeth/nose/paws intact!)
    const tintColor = new THREE.Color(this.profile.tintHex);
    const furKeywords = ['fur', 'ear shadow', 'coat', 'body', 'hair'];
    const preserveKeywords = ['eye', 'tooth', 'teeth', 'mouth', 'nose', 'pad', 'warm pink', 'sparkle'];

    // Differentiate fur softness & coat depth by body region (back, head/limbs, ears, cheeks/muzzle/belly)
    // cached per bucket to keep draw calls & shader compilations minimal!
    const regionMatCache = new Map<string, THREE.Material>();
    const getFurRegionBucket = (meshLower: string, matLower: string): 'body' | 'headLimb' | 'ear' | 'softCream' | null => {
      const isFurMat = furKeywords.some((k) => matLower.includes(k));
      const shouldPreserve = preserveKeywords.some((k) => matLower.includes(k));
      if (!isFurMat || shouldPreserve) return null;
      if (meshLower.includes('ear') && !meshLower.includes('inner') && !meshLower.includes('shadow')) return 'ear';
      if (meshLower.includes('cheek') || meshLower.includes('muzzle') || meshLower.includes('chest') || matLower.includes('cream gray')) {
        return 'softCream';
      }
      if (meshLower.includes('plump body') || meshLower.includes('body')) return 'body';
      if (meshLower.includes('head') || meshLower.includes('arm') || meshLower.includes('leg')) return 'headLimb';
      return null;
    };

    let headBone: THREE.Object3D | null = null;
    let bodyBone: THREE.Object3D | null = null;
    let leftLegBone: THREE.Object3D | null = null;
    let rightLegBone: THREE.Object3D | null = null;
    let furBaseMat: THREE.Material | null = null;
    cloned.traverse((obj) => {
      const lowerName = (obj.name || '').toLowerCase();
      if (lowerName.includes('fur tuft') || lowerName.includes('fur_tuft') || lowerName.includes('furtuft')) {
        // Hide all 105 bumpy Soft Fur Tuft spheres on the mouse surface
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Mesh).isMesh && (lowerName.includes('long curled tail') || lowerName.includes('long_curled_tail') || lowerName === 'tail')) {
        // Hide the long tubular GLB tail so we can mount a cute compact curled tail instead
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Bone).isBone) {
        if (obj.name === 'Head') headBone = obj;
        else if (obj.name === 'Body') bodyBone = obj;
        else if (obj.name === 'LeftLeg') leftLegBone = obj;
        else if (obj.name === 'RightLeg') rightLegBone = obj;
        else if (obj.name === 'LeftArm') this.leftArmBone = obj as THREE.Bone;
        else if (obj.name === 'RightArm') this.rightArmBone = obj as THREE.Bone;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.name.includes('Mouse Smile') || mesh.name.includes('Mouse_Smile')) {
          this.smileMeshes.push(mesh);
        }
        if (mesh.name.includes('Eye Sparkle') || mesh.name.includes('Eye_Sparkle')) {
          this.eyeSparkleMeshes.push(mesh);
        }
        if (mesh.material) {
          const adaptMat = (m: THREE.Material): THREE.Material => {
            const matName = (m.name || '').toLowerCase();
            const bucket = this.pbr ? getFurRegionBucket(lowerName, matName) : null;
            const cacheKey = `${m.uuid}:${bucket ?? 'base'}:${this.profile.isPlayer ? 'p' : 'ai'}`;
            const hit = regionMatCache.get(cacheKey);
            if (hit) return hit;

            const c = this.pbr && bucket ? m.clone() : !this.profile.isPlayer && !this.pbr ? m.clone() : m;
            const shouldPreserve = preserveKeywords.some((k) => matName.includes(k));
            const isFur = furKeywords.some((k) => matName.includes(k));

            if (!this.profile.isPlayer && !shouldPreserve && (isFur || matName === '') && 'color' in c && c.color instanceof THREE.Color) {
              c.color.copy(tintColor);
              if (matName.includes('cream gray')) {
                c.color.lerp(new THREE.Color(0xfff1d6), 0.38);
              } else if (matName.includes('ear shadow')) {
                c.color.multiplyScalar(0.72);
              }
            }

            if (this.pbr && bucket && c instanceof THREE.MeshStandardMaterial) {
              const softBundle = this.pbr.bundles.furSoft;
              const bodyBundle = this.pbr.bundles.fur;
              if (bucket === 'ear') {
                c.map = softBundle.map;
                c.normalMap = softBundle.normalMap;
                c.roughnessMap = softBundle.roughnessMap;
                c.aoMap = softBundle.aoMap;
                c.aoMapIntensity = 0.09;
                c.normalScale.set(0.075, 0.075);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.72;
                  c.sheenRoughness = 0.8;
                }
              } else if (bucket === 'softCream') {
                c.map = softBundle.map;
                c.normalMap = softBundle.normalMap;
                c.roughnessMap = softBundle.roughnessMap;
                c.aoMap = softBundle.aoMap;
                c.aoMapIntensity = 0.11;
                c.normalScale.set(0.1, 0.1);
                c.roughness = 0.96;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.78;
                  c.sheenRoughness = 0.76;
                }
              } else if (bucket === 'body') {
                c.map = bodyBundle.map;
                c.normalMap = bodyBundle.normalMap;
                c.roughnessMap = bodyBundle.roughnessMap;
                c.aoMap = bodyBundle.aoMap;
                c.aoMapIntensity = 0.17;
                c.normalScale.set(0.165, 0.165);
                c.roughness = 0.95;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.68;
                  c.sheenRoughness = 0.74;
                }
              } else {
                // head & limbs: smooth medium velvet down
                c.map = bodyBundle.map;
                c.normalMap = bodyBundle.normalMap;
                c.roughnessMap = bodyBundle.roughnessMap;
                c.aoMap = bodyBundle.aoMap;
                c.aoMapIntensity = 0.13;
                c.normalScale.set(0.125, 0.125);
                c.roughness = 0.95;
                if (c instanceof THREE.MeshPhysicalMaterial) {
                  c.sheen = 0.66;
                  c.sheenRoughness = 0.78;
                }
              }
              c.userData = { ...m.userData, pbrFamily: bucket === 'ear' || bucket === 'softCream' ? 'furSoft' : 'fur' };
            }

            if (c instanceof THREE.MeshPhysicalMaterial && isFur && !shouldPreserve && !this.profile.isPlayer) {
              c.sheenColor.copy(c.color).lerp(new THREE.Color(0xfbf4ea), 0.45);
            }
            regionMatCache.set(cacheKey, c);
            return c;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(adaptMat)
            : adaptMat(mesh.material);
        }
        if (!furBaseMat && mesh.material && !Array.isArray(mesh.material)) {
          const mn = (mesh.material.name || '').toLowerCase();
          if (mn.includes('fur') && !mn.includes('ear shadow')) {
            furBaseMat = mesh.material;
          }
        }
      }
    });

    this.modelContainer.add(cloned);
    this.buildCuteTailGLB(bodyBone ?? cloned, furBaseMat, tintColor);
    this.buildDistressFaceGLB(cloned, headBone);
    this.buildCostumeAnchorsGLB(cloned, headBone, bodyBone, leftLegBone, rightLegBone);

    // Precompute overhead arm-raise quaternions (baked CarryCheese rotated arms backward!)
    if (this.leftArmBone) {
      const restQ = this.leftArmBone.quaternion.clone();
      const restDir = new THREE.Vector3(0, 1, 0).applyQuaternion(restQ).normalize();
      const targetDir = new THREE.Vector3(0.14, 0.95, -0.26).normalize();
      const deltaQ = new THREE.Quaternion().setFromUnitVectors(restDir, targetDir);
      this.carryArmLQuat = deltaQ.multiply(restQ).normalize();
    }
    if (this.rightArmBone) {
      const restQ = this.rightArmBone.quaternion.clone();
      const restDir = new THREE.Vector3(0, 1, 0).applyQuaternion(restQ).normalize();
      const targetDir = new THREE.Vector3(-0.14, 0.95, -0.26).normalize();
      const deltaQ = new THREE.Quaternion().setFromUnitVectors(restDir, targetDir);
      this.carryArmRQuat = deltaQ.multiply(restQ).normalize();
    }

    // Set up AnimationMixer & prefer EXACT clip names first (Idle, Run, Jump, CarryCheese, Celebrate)
    if (gltf.animations && gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(cloned);
      const findClip = (exactNames: string[], fallbackPatterns: string[]) => {
        for (const exact of exactNames) {
          const found = gltf.animations.find((c) => c.name === exact);
          if (found) return found;
        }
        for (const exact of exactNames) {
          const found = gltf.animations.find((c) => c.name.toLowerCase() === exact.toLowerCase());
          if (found) return found;
        }
        return gltf.animations.find((clip) =>
          fallbackPatterns.some((p) => clip.name.toLowerCase().includes(p)),
        );
      };

      const idleClip = findClip(['Idle'], ['idle', 'wait', 'stand', 'breath']);
      const runClip = findClip(['Run'], ['run', 'sprint', 'walk', 'jog']);
      const jumpClip = findClip(['Jump'], ['jump', 'hop', 'leap']);
      const carryClip = findClip(['CarryCheese'], ['carry', 'cheese', 'hold', 'lift']);
      const celebrateClip = findClip(['Celebrate'], ['celebrate', 'win', 'cheer', 'happy', 'dance']);

      const bind = (state: MouseAnimState, clip: THREE.AnimationClip | undefined, loop = true) => {
        if (!clip || !this.mixer) return;
        const action = this.mixer.clipAction(clip);
        action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
        action.clampWhenFinished = !loop;
        this.actions[state] = action;
      };

      bind('idle', idleClip ?? gltf.animations[0], true);
      bind('run', runClip ?? gltf.animations[0], true);
      bind('jump', jumpClip ?? runClip ?? gltf.animations[0], false);
      bind('carry', carryClip ?? runClip ?? gltf.animations[0], true);
      bind('celebrate', celebrateClip ?? idleClip ?? gltf.animations[0], true);
      this.setAnimState('idle');
    }
  }

  /**
   * High-craft 14-part Pixar-style articulated procedural mouse preview.
   * Only rendered when HeroMouse_v2.glb is not yet provided by the user.
   */
  private buildProceduralPreview(): ProceduralLimbRig {
    const furBundle = this.pbr?.bundles.fur;
    const furSoftBundle = this.pbr?.bundles.furSoft;
    const skinBundle = this.pbr?.bundles.skin;
    const furColor = new THREE.Color(this.profile.tintHex);
    const furMat = new THREE.MeshPhysicalMaterial({
      color: furColor,
      map: furBundle?.map ?? null,
      normalMap: furBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughnessMap: furBundle?.roughnessMap ?? null,
      aoMap: furBundle?.aoMap ?? null,
      aoMapIntensity: 0.14,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.64,
      sheenRoughness: 0.74,
      sheenColor: furColor.clone().lerp(new THREE.Color(0xffffff), 0.42),
      envMapIntensity: 0.52,
    });
    const bellyColor = new THREE.Color(this.profile.tintHex).lerp(new THREE.Color(0xfff6ea), 0.55);
    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: bellyColor,
      map: furSoftBundle?.map ?? furBundle?.map ?? null,
      normalMap: furSoftBundle?.normalMap ?? furBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.08, 0.08),
      roughnessMap: furSoftBundle?.roughnessMap ?? furBundle?.roughnessMap ?? null,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.76,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xfdf8f2),
      envMapIntensity: 0.48,
    });
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: this.profile.earHex,
      map: skinBundle?.map ?? null,
      normalMap: skinBundle?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: skinBundle?.roughnessMap ?? null,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x161214,
      roughness: 0.06,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.5,
      envMapIntensity: 1.5,
    });
    const gleamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0x2d2623,
      roughness: 0.42,
    });

    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0.56, 0);
    this.modelContainer.add(bodyGroup);

    // 1. Primary plump torso
    const torsoGeo = new THREE.SphereGeometry(0.41, 28, 22);
    torsoGeo.scale(0.92, 1.02, 1.15);
    const torso = new THREE.Mesh(torsoGeo, furMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // 2. Belly patch
    const bellyGeo = new THREE.SphereGeometry(0.32, 22, 16);
    bellyGeo.scale(0.84, 0.92, 0.72);
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.set(0, -0.05, -0.2);
    bodyGroup.add(belly);

    // 3. Cute head group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.42, -0.18);
    bodyGroup.add(headGroup);

    const headGeo = new THREE.SphereGeometry(0.32, 28, 22);
    headGeo.scale(1.06, 0.96, 1.04);
    const head = new THREE.Mesh(headGeo, furMat);
    head.castShadow = true;
    headGroup.add(head);

    // Snout
    const snoutGeo = new THREE.ConeGeometry(0.16, 0.28, 24);
    snoutGeo.rotateX(-Math.PI / 2);
    const snout = new THREE.Mesh(snoutGeo, bellyMat);
    snout.position.set(0, -0.05, -0.34);
    headGroup.add(snout);

    // Pink twitching nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), skinMat);
    nose.scale.set(1.12, 0.88, 0.95);
    nose.position.set(0, -0.02, -0.47);
    headGroup.add(nose);

    // Expressive big ears with rounded outer rim & cupped pink inner lining
    const makeEar = (side: -1 | 1) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.055, 28), furMat);
      ear.rotation.x = Math.PI / 2;
      ear.position.set(side * 0.27, 0.26, 0.04);
      ear.rotation.y = side * -0.22;
      ear.castShadow = true;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 10, 28), furMat);
      rim.rotation.x = Math.PI / 2;
      ear.add(rim);

      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.068, 24), skinMat);
      inner.position.y = -0.004;
      ear.add(inner);
      return ear;
    };
    const earL = makeEar(-1);
    const earR = makeEar(1);
    headGroup.add(earL, earR);

    // Glossy eyes with specular gleam
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), eyeMat);
      eye.position.set(side * 0.145, 0.05, -0.26);
      headGroup.add(eye);
      const gleam = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), gleamMat);
      gleam.position.set(side * 0.135 + 0.015, 0.07, -0.315);
      headGroup.add(gleam);
    }

    // Delicately drooping tapered whiskers
    const whiskerGeo = createCurvedWhiskerGeometry(0.34, 0.007, 0.04, 0.06);
    for (const side of [-1, 1] as const) {
      for (const tilt of [-0.18, 0.02, 0.22]) {
        const w = new THREE.Mesh(whiskerGeo, whiskerMat);
        w.scale.x = side;
        w.rotation.z = tilt * side * 0.55;
        w.position.set(side * 0.1, -0.055 + tilt * 0.045, -0.34);
        headGroup.add(w);
      }
    }

    // Front Arms (smoothly rotate UP to cradle cheese overhead during CarryCheese!)
    const makeArm = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 0.12, -0.14);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 10, 14), furMat);
      arm.position.set(0, -0.15, 0);
      arm.castShadow = true;
      pivot.add(arm);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), skinMat);
      paw.position.set(0, -0.31, -0.02);
      pivot.add(paw);
      return pivot;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);
    bodyGroup.add(armL, armR);

    // Hind Legs
    const makeLeg = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.22, -0.26, 0.14);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 10, 14), furMat);
      leg.position.set(0, -0.14, 0);
      leg.castShadow = true;
      pivot.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinMat);
      foot.scale.set(0.85, 0.52, 1.42);
      foot.position.set(0, -0.28, -0.08);
      pivot.add(foot);
      return pivot;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);
    bodyGroup.add(legL, legR);

    // Cute compact curled storybook tail with delicate taper & fluffy base tuft
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.17, 0.38);
    const tuftGeo = new THREE.SphereGeometry(0.055, 12, 10);
    const tuft = new THREE.Mesh(tuftGeo, furMat);
    tuft.scale.set(1.12, 0.92, 0.88);
    tuft.position.set(0, 0, 0.03);
    tailGroup.add(tuft);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.01, 0.11),
      new THREE.Vector3(0.04, 0.07, 0.2),
      new THREE.Vector3(0.085, 0.17, 0.22),
      new THREE.Vector3(0.06, 0.25, 0.16),
      new THREE.Vector3(0.015, 0.26, 0.11),
    ]);
    const tailGeo = createTaperedTubeGeometry(
      curve,
      20,
      10,
      (t) => 0.036 * Math.pow(1 - t, 1.3) + 0.01,
      true,
    );
    const tailMesh = new THREE.Mesh(tailGeo, skinMat);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);
    bodyGroup.add(tailGroup);

    this.buildDistressFaceProcedural(headGroup);

    const makeProcAnchor = (parent: THREE.Object3D, x: number, y: number, z: number, scale: number) => {
      const a = new THREE.Group();
      a.position.set(x, y, z);
      a.scale.setScalar(scale);
      parent.add(a);
      return a;
    };
    this.hatAnchor = makeProcAnchor(headGroup, 0, 0.27, -0.02, 0.44);
    this.uniformAnchor = makeProcAnchor(bodyGroup, 0, -0.02, 0, 0.56);
    this.shoeLAnchor = makeProcAnchor(legL, 0, -0.28, -0.08, 0.42);
    this.shoeRAnchor = makeProcAnchor(legR, 0, -0.28, -0.08, 0.42);

    return { bodyGroup, headGroup, armL, armR, legL, legR, tailGroup, earL, earR };
  }

  /**
   * Replaces HeroMouse_v2.glb's long tubular tail with a cute, compact, delicately curled
   * storybook tail tucked seamlessly into the rump via a small fluffy fur tuft.
   */
  private buildCuteTailGLB(
    parentTarget: THREE.Object3D,
    furBaseMat: THREE.Material | null,
    fallbackTint: THREE.Color,
  ): void {
    const pivot = new THREE.Group();
    pivot.name = 'cute_curled_tail';
    // Body bone sits at rest (0, 0.55, 0); rump surface at y=-0.07 is Z=0.69
    pivot.position.set(0, -0.07, 0.59);

    const furB = this.pbr?.bundles.fur;
    const skinB = this.pbr?.bundles.skin;
    const tuftMat =
      furBaseMat ??
      new THREE.MeshPhysicalMaterial({
        color: fallbackTint.clone(),
        map: furB?.map ?? null,
        normalMap: furB?.normalMap ?? null,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.94,
        sheen: 0.8,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xfff0d4),
      });
    if (!furBaseMat) applyPainterlyShading(tuftMat, 'fur');

    const tailMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6b4b2,
      map: skinB?.map ?? null,
      normalMap: skinB?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: skinB?.roughnessMap ?? null,
      roughness: 0.9,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xffece4),
      envMapIntensity: 0.45,
    });
    applyPainterlyShading(tailMat, 'fur');

    // Soft tiny fur tuft collar hides the tail root seamlessly against the plush body
    const tuftGeo = new THREE.SphereGeometry(0.078, 12, 10);
    const tuft = new THREE.Mesh(tuftGeo, tuftMat);
    tuft.scale.set(1.16, 0.94, 0.9);
    tuft.position.set(0, 0.0, 0.075);
    tuft.castShadow = true;
    pivot.add(tuft);

    // Compact, gracefully tapered little curled tail (peeks only ~0.18 units behind the rump!)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.01, 0.14),
      new THREE.Vector3(0.05, 0.08, 0.245),
      new THREE.Vector3(0.11, 0.195, 0.27),
      new THREE.Vector3(0.08, 0.295, 0.205),
      new THREE.Vector3(0.02, 0.305, 0.135),
    ]);
    const tailGeo = createTaperedTubeGeometry(
      curve,
      20,
      10,
      (t) => 0.044 * Math.pow(1 - t, 1.35) + 0.012,
      true,
    );
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);
    tailMesh.castShadow = true;
    tailMesh.receiveShadow = true;
    pivot.add(tailMesh);

    parentTarget.add(pivot);
    this.glbTailPivot = pivot;
  }

  private buildDistressFaceGLB(cloned: THREE.Group, headBone: THREE.Object3D | null): void {
    // Place sad/pained overlay precisely onto the HeroMouse_v2.glb front face
    // Face rest coords (unscaled GLB): Eyes (±0.29, 1.56, -1.08), Smile (0, 1.05, -1.21)
    const parentTarget = headBone ?? this.modelContainer;
    cloned.updateMatrixWorld(true);
    const group = new THREE.Group();
    group.name = 'mouse_distress_face';
    group.visible = false;

    const browMat = new THREE.MeshBasicMaterial({ color: 0x261614 });
    const winceMat = new THREE.MeshBasicMaterial({ color: 0x1e1110 });
    const frownMat = new THREE.MeshBasicMaterial({ color: 0x5c1a24 });
    const tearMat = new THREE.MeshPhysicalMaterial({
      color: 0x9de6ff,
      emissive: 0x4cc3f0,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.9,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    // Helper: add a tiny mesh at GLB-rest coordinates transformed into parentTarget's local frame
    const tempWorld = new THREE.Vector3();
    const toLocal = (gx: number, gy: number, gz: number): THREE.Vector3 => {
      tempWorld.set(gx, gy, gz);
      cloned.localToWorld(tempWorld);
      return parentTarget.worldToLocal(tempWorld.clone());
    };

    // Drooping sorrowful ハの字 eyebrows above each eye
    for (const side of [-1, 1] as const) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.06), browMat);
      brow.position.copy(toLocal(side * 0.28, 1.82, -1.08));
      brow.rotation.z = side * -0.46; // sloped down outward = pleading/sad!
      group.add(brow);

      // Squeezed-shut pained ＞ ＜ eye wince bars
      const wTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.07), winceMat);
      wTop.position.copy(toLocal(side * 0.29, 1.61, -1.11));
      wTop.rotation.z = side * 0.36;
      group.add(wTop);

      const wBot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.07), winceMat);
      wBot.position.copy(toLocal(side * 0.29, 1.50, -1.11));
      wBot.rotation.z = side * -0.36;
      group.add(wBot);

      // Glistening teardrop swelling below each outer eye corner
      const tear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), tearMat);
      tear.scale.set(0.85, 1.38, 0.72);
      tear.position.copy(toLocal(side * 0.42, 1.40, -1.09));
      tear.userData.baseY = tear.position.y;
      group.add(tear);
      this.tearMeshes.push(tear);
    }

    // Downturned trembling sad frown mouth over smile area
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.036, 8, 16, Math.PI), frownMat);
    frown.position.copy(toLocal(0, 0.99, -1.24));
    group.add(frown);

    // Match scale when attached under a bone vs container
    parentTarget.add(group);
    this.distressGroup = group;
  }

  private buildCostumeAnchorsGLB(
    cloned: THREE.Group,
    headBone: THREE.Object3D | null,
    bodyBone: THREE.Object3D | null,
    leftLegBone: THREE.Object3D | null,
    rightLegBone: THREE.Object3D | null,
  ): void {
    cloned.updateMatrixWorld(true);
    const modelQuat = new THREE.Quaternion();
    cloned.getWorldQuaternion(modelQuat);

    const createAnchor = (
      parentBone: THREE.Object3D | null,
      gx: number,
      gy: number,
      gz: number,
      name: string,
    ): THREE.Group => {
      const target = parentBone ?? this.modelContainer;
      const worldPos = new THREE.Vector3(gx, gy, gz);
      cloned.localToWorld(worldPos);

      const anchor = new THREE.Group();
      anchor.name = name;
      anchor.position.copy(target.worldToLocal(worldPos));

      // Align anchor local axes with cloned model rest axes (+Y up, -Z forward)
      const parentQuat = new THREE.Quaternion();
      target.getWorldQuaternion(parentQuat);
      anchor.quaternion.copy(parentQuat.invert().multiply(modelQuat));

      // Keep scale in GLB rest units regardless of whether parent is bone or normalized root
      if (parentBone) {
        anchor.scale.setScalar(1);
      } else {
        anchor.scale.copy(cloned.scale);
      }
      target.add(anchor);
      return anchor;
    };

    // Anchors tuned from HeroMouse_v2.glb rest bounding boxes:
    // Big Round Head max Y=2.21, ears at ±0.48 -> hat perched neatly on crown
    this.hatAnchor = createAnchor(headBone, 0, 2.08, -0.32, 'costume_anchor_hat');
    // Plump Body Y=0.05..1.59 -> torso wrap around center
    this.uniformAnchor = createAnchor(bodyBone, 0, 0.72, -0.02, 'costume_anchor_uniform');
    // Left/Right Foot Y=-0.01..0.29, X=±0.32, Z=-0.22
    this.shoeLAnchor = createAnchor(leftLegBone, -0.32, 0.11, -0.22, 'costume_anchor_shoeL');
    this.shoeRAnchor = createAnchor(rightLegBone, 0.32, 0.11, -0.22, 'costume_anchor_shoeR');
  }

  public getCostume(): EquippedCostume {
    return { ...this.equippedCostume };
  }

  public setCostume(equipped: EquippedCostume): void {
    const clearAndReplace = (anchor: THREE.Group | null, next: THREE.Group | null) => {
      if (!anchor) {
        disposeCostumeObject(next);
        return;
      }
      while (anchor.children.length > 0) {
        const child = anchor.children[0];
        anchor.remove(child);
        disposeCostumeObject(child);
      }
      if (next) anchor.add(next);
    };

    if (this.equippedCostume.hat !== equipped.hat) {
      this.equippedCostume.hat = equipped.hat;
      clearAndReplace(this.hatAnchor, equipped.hat ? buildHatMesh(equipped.hat) : null);
    }
    if (this.equippedCostume.uniform !== equipped.uniform) {
      this.equippedCostume.uniform = equipped.uniform;
      clearAndReplace(
        this.uniformAnchor,
        equipped.uniform ? buildUniformMesh(equipped.uniform) : null,
      );
    }
    if (this.equippedCostume.shoes !== equipped.shoes) {
      this.equippedCostume.shoes = equipped.shoes;
      clearAndReplace(this.shoeLAnchor, equipped.shoes ? buildShoeMesh(equipped.shoes) : null);
      clearAndReplace(this.shoeRAnchor, equipped.shoes ? buildShoeMesh(equipped.shoes) : null);
    }
  }

  private buildDistressFaceProcedural(headGroup: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'mouse_distress_face_proc';
    group.visible = false;

    const browMat = new THREE.MeshBasicMaterial({ color: 0x261614 });
    const frownMat = new THREE.MeshBasicMaterial({ color: 0x5c1a24 });
    const tearMat = new THREE.MeshPhysicalMaterial({
      color: 0x9de6ff,
      emissive: 0x4cc3f0,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.9,
      roughness: 0.08,
    });

    for (const side of [-1, 1] as const) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.025), browMat);
      brow.position.set(side * 0.14, 0.14, -0.29);
      brow.rotation.z = side * -0.46;
      group.add(brow);

      const wTop = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.025), browMat);
      wTop.position.set(side * 0.145, 0.068, -0.31);
      wTop.rotation.z = side * 0.36;
      group.add(wTop);

      const wBot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.025), browMat);
      wBot.position.set(side * 0.145, 0.032, -0.31);
      wBot.rotation.z = side * -0.36;
      group.add(wBot);

      const tear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), tearMat);
      tear.scale.set(0.85, 1.38, 0.72);
      tear.position.set(side * 0.2, 0.0, -0.29);
      tear.userData.baseY = tear.position.y;
      group.add(tear);
      this.tearMeshes.push(tear);
    }

    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12, Math.PI), frownMat);
    frown.position.set(0, -0.13, -0.38);
    group.add(frown);

    headGroup.add(group);
    this.distressGroup = group;
  }

  public setDistressed(active: boolean): void {
    if (this.isDistressed === active) return;
    this.isDistressed = active;
    if (this.distressGroup) {
      this.distressGroup.visible = active;
    }
    for (const s of this.smileMeshes) {
      s.visible = !active;
    }
    for (const sp of this.eyeSparkleMeshes) {
      sp.visible = !active;
    }
  }

  public setAnimState(next: MouseAnimState): void {
    if (this.currentAnim === next) return;
    const prev = this.currentAnim ? this.actions[this.currentAnim] : null;
    this.currentAnim = next;
    if (!this.mixer) return;
    const nextAction = this.actions[next];
    if (!nextAction) return;
    nextAction.reset().fadeIn(0.16).play();
    if (prev && prev !== nextAction) {
      prev.fadeOut(0.16);
    }
  }

  public update(
    dt: number,
    animState: MouseAnimState,
    cheeseConfig: CheeseAttachConfig,
    baseSpeed = COURSE_CONFIG.baseOutboundSpeed,
    facingY = 0,
  ): void {
    const isRunningState = animState === 'run' || animState === 'carry';
    const hustleFreq = animState === 'carry' ? 23.5 : animState === 'run' ? 20.5 : 4.2;
    this.animTime += dt * hustleFreq;
    if (this.isDistressed) {
      this.distressTime += dt;
    }
    this.setAnimState(animState);

    if (this.mixer) {
      const baseRate = animState === 'carry' ? 2.05 : animState === 'run' ? 1.82 : 1.0;
      const rate = isRunningState
        ? THREE.MathUtils.clamp((this.speed / Math.max(0.5, baseSpeed)) * baseRate, 1.4, 2.65)
        : 1.0;
      this.mixer.timeScale = rate;
      this.mixer.update(dt);
    }

    // Smooth carry pose blend for overhead cheese arms & bob
    const carryTarget = this.hasCheese || animState === 'carry' ? 1 : 0;
    this.carryBlend = THREE.MathUtils.damp(this.carryBlend, carryTarget, 10, dt);

    // Override GLB arm bones after mixer.update so both hands genuinely lift UP to hold cheese!
    if (
      this.leftArmBone &&
      this.rightArmBone &&
      this.carryArmLQuat &&
      this.carryArmRQuat &&
      this.carryBlend > 0.005
    ) {
      this.leftArmBone.quaternion.slerp(this.carryArmLQuat, this.carryBlend);
      this.rightArmBone.quaternion.slerp(this.carryArmRQuat, this.carryBlend);
    }

    // Gentle lively wag on the cute curled GLB replacement tail
    if (this.glbTailPivot) {
      const wagSpeed = isRunningState ? 1.25 : animState === 'celebrate' ? 1.65 : 0.6;
      const wagAmp = isRunningState ? 0.3 : animState === 'celebrate' ? 0.38 : 0.16;
      this.glbTailPivot.rotation.y = Math.sin(this.animTime * wagSpeed) * wagAmp;
      this.glbTailPivot.rotation.x = animState === 'jump' ? -0.2 : Math.cos(this.animTime * wagSpeed) * 0.06;
    }

    if (this.rig) {
      const s = Math.sin(this.animTime);
      const c = Math.cos(this.animTime);
      const isRunning = isRunningState;

      if (isRunning) {
        this.rig.bodyGroup.position.y = 0.56 + Math.abs(s) * 0.22;
        this.rig.bodyGroup.rotation.x = 0.22 - this.carryBlend * 0.08 + c * 0.08;
        this.rig.bodyGroup.rotation.z = s * 0.07;
        this.rig.legL.rotation.x = s * 1.18;
        this.rig.legR.rotation.x = -s * 1.18;
        this.rig.tailGroup.rotation.y = Math.sin(this.animTime * 1.15) * 0.65;
        this.rig.earL.rotation.x = Math.PI / 2 - 0.26 + Math.abs(s) * 0.24;
        this.rig.earR.rotation.x = Math.PI / 2 - 0.26 + Math.abs(c) * 0.24;
      } else if (animState === 'jump') {
        this.rig.bodyGroup.position.y = 0.62;
        this.rig.bodyGroup.rotation.x = -0.18;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = 0.65;
        this.rig.legR.rotation.x = -0.45;
        this.rig.tailGroup.rotation.x = -0.35;
      } else if (animState === 'celebrate') {
        this.rig.bodyGroup.position.y = 0.56 + Math.abs(Math.sin(this.animTime * 1.6)) * 0.34;
        this.rig.bodyGroup.rotation.x = -0.08;
        this.rig.bodyGroup.rotation.y = Math.sin(this.animTime * 0.8) * 0.3;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = Math.sin(this.animTime * 1.6) * 0.4;
        this.rig.legR.rotation.x = -Math.sin(this.animTime * 1.6) * 0.4;
      } else {
        this.rig.bodyGroup.position.y = 0.56 + s * 0.025;
        this.rig.bodyGroup.rotation.x = 0;
        this.rig.bodyGroup.rotation.y = 0;
        this.rig.bodyGroup.rotation.z = 0;
        this.rig.legL.rotation.x = 0;
        this.rig.legR.rotation.x = 0;
        this.rig.tailGroup.rotation.y = Math.sin(this.animTime * 0.55) * 0.25;
      }

      if (this.isDistressed) {
        // Droop ears flat in fear & recoil head slightly back
        this.rig.earL.rotation.x = Math.PI / 2 + 0.45;
        this.rig.earR.rotation.x = Math.PI / 2 + 0.45;
        this.rig.headGroup.rotation.x = -0.22 + Math.sin(this.distressTime * 36) * 0.06;
      } else {
        this.rig.headGroup.rotation.x = 0;
      }

      // Arms smoothly raise overhead to cradle Cheese_v1.glb!
      const runArmL = isRunning ? -s * 1.05 : 0;
      const runArmR = isRunning ? s * 1.05 : 0;
      const carryArmX = Math.PI - 0.36 + (isRunning ? Math.abs(s) * 0.14 : 0);
      const celebrateArmX = Math.PI - 0.2 + Math.sin(this.animTime * 2) * 0.22;

      if (animState === 'celebrate') {
        this.rig.armL.rotation.x = THREE.MathUtils.damp(this.rig.armL.rotation.x, celebrateArmX, 12, dt);
        this.rig.armR.rotation.x = THREE.MathUtils.damp(this.rig.armR.rotation.x, celebrateArmX, 12, dt);
        this.rig.armL.rotation.z = -0.22;
        this.rig.armR.rotation.z = 0.22;
      } else {
        this.rig.armL.rotation.x = THREE.MathUtils.lerp(runArmL, carryArmX, this.carryBlend);
        this.rig.armR.rotation.x = THREE.MathUtils.lerp(runArmR, carryArmX, this.carryBlend);
        this.rig.armL.rotation.z = THREE.MathUtils.lerp(0.18, -0.34, this.carryBlend);
        this.rig.armR.rotation.z = THREE.MathUtils.lerp(-0.18, 0.34, this.carryBlend);
      }
    }

    // Animate trembling tear droplets when distressed
    if (this.isDistressed) {
      const pulse = 1 + Math.sin(this.distressTime * 28) * 0.14;
      for (const tear of this.tearMeshes) {
        const baseY = (tear.userData.baseY as number) ?? tear.position.y;
        const drip = (this.distressTime * 0.18) % 0.16;
        tear.position.y = baseY - drip;
        tear.scale.set(0.85 * pulse, 1.38 * pulse, 0.72);
      }
    }

    // Update position & squash/stretch/lane bank + frantic hustle & distressed shudder!
    this.root.position.set(this.x, this.y, this.z);
    const zSign = Math.cos(facingY) >= 0 ? 1 : -1;
    const trembleX = this.isDistressed ? Math.sin(this.distressTime * 52) * 0.065 : 0;
    this.modelContainer.position.x = trembleX;

    if (animState === 'celebrate') {
      // Triumphant joyful victory hop + proud sway (works vividly for both GLB & procedural mice!)
      const hop = Math.abs(Math.sin(this.animTime * 1.35)) * 0.34;
      this.modelContainer.position.y = hop;
      this.modelContainer.rotation.x = 0;
      this.modelContainer.rotation.z = Math.sin(this.animTime * 0.9) * 0.085;
      this.modelContainer.rotation.y = facingY + Math.sin(this.animTime * 0.68) * 0.24;
    } else if (isRunningState) {
      // Energetic frantic scurrying bob + sprint forward lean + quick hustle wiggle!
      const bobAmp = animState === 'carry' ? 0.13 : 0.11;
      this.modelContainer.position.y = Math.abs(Math.sin(this.animTime)) * bobAmp;
      this.modelContainer.rotation.x = this.isDistressed
        ? -0.22 // recoiling in pain/fear!
        : (animState === 'carry' ? 0.1 : 0.12) * zSign;
      this.modelContainer.rotation.z =
        this.laneRoll * zSign + Math.sin(this.animTime * 0.95) * (this.isDistressed ? 0.095 : 0.048);
      if (this.bumpTimer > 0) {
        this.modelContainer.rotation.y = facingY + Math.sin(this.bumpTimer * 32) * 0.28;
      } else {
        this.modelContainer.rotation.y = THREE.MathUtils.damp(this.modelContainer.rotation.y, facingY, 14, dt);
      }
    } else {
      this.modelContainer.position.y = 0;
      this.modelContainer.rotation.x = this.isDistressed ? -0.18 : 0;
      this.modelContainer.rotation.z = this.laneRoll * zSign;
      if (this.bumpTimer > 0) {
        this.modelContainer.rotation.y = facingY + Math.sin(this.bumpTimer * 32) * 0.28;
      } else {
        this.modelContainer.rotation.y = THREE.MathUtils.damp(this.modelContainer.rotation.y, facingY, 12, dt);
      }
    }

    // Physically grounded contact shadow: crisp & dark at y=0, softens & widens smoothly with height
    this.shadowMesh.position.y = 0.03 - this.y;
    const heightRatio = THREE.MathUtils.clamp(this.y / 4.2, 0, 1);
    const shadowScale = 1 + heightRatio * 0.45;
    this.shadowMesh.scale.setScalar(shadowScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity =
      0.66 * (1 - heightRatio * 0.72);

    // Position the separate cheese anchor directly above head & raised hands
    const bob = Math.sin(this.animTime) * cheeseConfig.bobAmplitude * (animState === 'run' || animState === 'carry' ? 1 : 0.4);
    this.cheeseAnchor.position.set(
      cheeseConfig.offsetX * zSign,
      cheeseConfig.offsetY + bob,
      cheeseConfig.offsetZ * zSign,
    );
    this.cheeseAnchor.rotation.set(
      cheeseConfig.tiltX * zSign,
      facingY + (this.hasCheese ? Math.sin(this.animTime * 0.35) * 0.08 : 0),
      this.laneRoll * 0.7 * zSign,
    );
  }

  public resetForRun(laneIdx: number, z: number): void {
    this.laneIndex = laneIdx;
    this.offsetX = COURSE_CONFIG.laneX[laneIdx];
    this.targetOffsetX = this.offsetX;
    this.x = this.offsetX;
    this.y = 0;
    this.z = z;
    this.vy = 0;
    this.grounded = true;
    this.progress = 0;
    this.speed = COURSE_CONFIG.baseOutboundSpeed * this.profile.baseSpeedFactor;
    this.hasCheese = false;
    this.finishedReturn = false;
    this.bumpTimer = 0;
    this.bumpCooldown = 0;
    this.boostTimer = 0;
    this.boostFactor = 1.0;
    this.boostCooldown = 0;
    this.slowTimer = 0;
    this.slowCooldown = 0;
    this.jumpCooldown = 0;
    this.cheeseClaimOrder = 0;
    this.finishOrder = 0;
    this.eaten = false;
    this.eatenTimer = 0;
    this.distressTime = 0;
    this.setDistressed(false);
    this.laneRoll = 0;
    this.carryBlend = 0;
    this.root.visible = true;
    this.root.scale.setScalar(1);
    this.modelContainer.position.set(0, 0, 0);
    this.modelContainer.rotation.set(0, 0, 0);
    this.root.position.set(this.x, this.y, this.z);
  }
}
