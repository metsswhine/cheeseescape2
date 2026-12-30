import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { GameState, GraphicsQuality } from './types';

export interface PostProcessFrameState {
  time: number;
  dt: number;
  gameState: GameState;
  phase: 'outbound' | 'return';
  /** Player forward speed ratio (~0 idle, 1.0 normal cruise, 1.3-1.8 boost/return rush) */
  speedRatio: number;
  /** Normalized player lateral movement velocity (-1..1) separated from camera */
  playerLateralVel: number;
  /** Camera panning velocity normalized (-1..1) for distinct camera motion feel */
  cameraPanVel: number;
  /** 0..1 giant cat proximity danger */
  catDanger: number;
  /** Active speed boost pad / turbo cheese */
  boostActive: boolean;
  /** Distance from camera to focus subject (player mouse) in world units */
  focusDistance: number;
  /** Camera clipping planes for true depth linearization */
  cameraNear: number;
  cameraFar: number;
}

const CINEMA_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uNear: { value: 0.1 },
    uFar: { value: 260 },
    // Dynamic DOF
    uDofEnabled: { value: 1.0 },
    uFocusDist: { value: 11.5 },
    uFocusRange: { value: 18.0 },
    uDofStrength: { value: 0.0 },
    // Motion Blur (separated camera vs character)
    uBlurSamples: { value: 8.0 },
    uRadialBlur: { value: 0.0 },
    uPanBlur: { value: new THREE.Vector2(0, 0) },
    uCharLateral: { value: 0.0 },
    // Chromatic aberration & Vignette
    uChromatic: { value: 0.0005 },
    uVignette: { value: 0.18 },
    // Color grading (Lift / Gamma / Gain in linear HDR)
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGamma: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.04 },
    // Event-driven screen effects
    uSpeedLines: { value: 0.0 },
    uDangerPulse: { value: 0.0 },
    uImpactFlash: { value: 0.0 },
    uPickupColor: { value: new THREE.Color(0xffd74a) },
    uPickupGlow: { value: 0.0 },
    uGoalFlare: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uNear;
    uniform float uFar;

    uniform float uDofEnabled;
    uniform float uFocusDist;
    uniform float uFocusRange;
    uniform float uDofStrength;

    uniform float uBlurSamples;
    uniform float uRadialBlur;
    uniform vec2 uPanBlur;
    uniform float uCharLateral;

    uniform float uChromatic;
    uniform float uVignette;

    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;

    uniform float uSpeedLines;
    uniform float uDangerPulse;
    uniform float uImpactFlash;
    uniform vec3 uPickupColor;
    uniform float uPickupGlow;
    uniform float uGoalFlare;

    varying vec2 vUv;

    float linearizeDepth(float fragCoordZ) {
      float zNdc = fragCoordZ * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - zNdc * (uFar - uNear)));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      vec2 toEdge = uv - 0.5;
      float aspect = uResolution.x / max(1.0, uResolution.y);
      vec2 aspectVec = vec2(toEdge.x * aspect, toEdge.y);
      float distFromCenter = length(aspectVec);
      float edgeMask = smoothstep(0.18, 0.78, distFromCenter);

      // --- 1. Depth of Field (real hardware DepthTexture on High tier) ---
      vec3 col;
      float coc = 0.0;
      if (uDofEnabled > 0.5 && uDofStrength > 0.001) {
        float depth = linearizeDepth(texture2D(tDepth, uv).x);
        float diff = (depth - uFocusDist) / max(1.0, uFocusRange);
        // Stronger soft background bokeh, gentler foreground blur to preserve runner readability
        coc = diff > 0.0 ? clamp(diff, 0.0, 1.0) : clamp(-diff * 0.55, 0.0, 0.65);
        coc *= uDofStrength;
      }

      // --- 2. Motion Blur (camera radial/pan + subtle peripheral character dodge streak) ---
      vec2 radialDir = toEdge * (uRadialBlur * edgeMask);
      vec2 panDir = uPanBlur * (0.45 + 0.55 * edgeMask);
      // Slight lateral streak toward outer bottom/mid regions (never smearing center mouse)
      float dodgeMask = smoothstep(0.14, 0.62, abs(toEdge.x)) * (1.0 - smoothstep(0.4, 0.95, abs(toEdge.y)));
      vec2 charDir = vec2(uCharLateral * dodgeMask * 0.012, 0.0);
      vec2 blurVec = radialDir + panDir + charDir;
      float blurLen = length(blurVec);

      // Clamp total blur vector so gameplay stays crisp
      if (blurLen > 0.022) {
        blurVec *= (0.022 / blurLen);
      }

      if (blurLen > 0.0007 || coc > 0.0007) {
        vec3 acc = vec3(0.0);
        float totalW = 0.0;

        // Motion blur taps along combined camera + character velocity vector
        if (uBlurSamples > 6.0) {
          const int N = 8;
          for (int i = 0; i < N; i++) {
            float t = (float(i) / float(N - 1)) - 0.5;
            vec2 sUv = clamp(uv + blurVec * t, 0.001, 0.999);
            float w = 1.0 - abs(t) * 0.5;
            acc += texture2D(tDiffuse, sUv).rgb * w;
            totalW += w;
          }
        } else {
          const int N4 = 4;
          for (int i = 0; i < N4; i++) {
            float t = (float(i) / float(N4 - 1)) - 0.5;
            vec2 sUv = clamp(uv + blurVec * t, 0.001, 0.999);
            float w = 1.0 - abs(t) * 0.4;
            acc += texture2D(tDiffuse, sUv).rgb * w;
            totalW += w;
          }
        }
        col = acc / max(0.0001, totalW);

        // Soft circular Poisson bokeh blend for real Depth of Field (background/extreme foreground)
        if (uDofEnabled > 0.5 && coc > 0.0008) {
          vec2 texel = (1.0 / max(vec2(1.0), uResolution)) * (coc * 9.5);
          vec3 dofAcc = col;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2( 1.00,  0.00), 0.001, 0.999)).rgb;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2( 0.50,  0.86), 0.001, 0.999)).rgb;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2(-0.50,  0.86), 0.001, 0.999)).rgb;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2(-1.00,  0.00), 0.001, 0.999)).rgb;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2(-0.50, -0.86), 0.001, 0.999)).rgb;
          dofAcc += texture2D(tDiffuse, clamp(uv + texel * vec2( 0.50, -0.86), 0.001, 0.999)).rgb;
          col = mix(col, dofAcc / 7.0, smoothstep(0.0, 0.35, coc));
        }
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // --- 3. Subtle Radial Chromatic Aberration (strongest on outer edges / impacts / speed) ---
      float caAmount = uChromatic * (distFromCenter * distFromCenter);
      if (caAmount > 0.00005) {
        vec2 caOffset = normalize(toEdge + vec2(0.00001)) * caAmount;
        float r = texture2D(tDiffuse, clamp(uv + caOffset, 0.001, 0.999)).r;
        float b = texture2D(tDiffuse, clamp(uv - caOffset, 0.001, 0.999)).b;
        col.r = mix(col.r, r, 0.72);
        col.b = mix(col.b, b, 0.72);
      }

      // --- 4. Film Color Grading (Lift / Gamma / Gain + soft contrast + selective saturation) ---
      // Prevent extreme highlights from clipping harshly before OutputPass ACESFilmicToneMapping
      col = max(col, vec3(0.0));
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.38, luma);
      float highMask = smoothstep(0.45, 1.4, luma);

      col = col + uLift * shadowMask * 0.06;
      col = pow(max(col, vec3(0.0001)), 1.0 / max(uGamma, vec3(0.5)));
      col = col * mix(vec3(1.0), uGain, 0.35 + 0.65 * highMask);

      // Gentle midtone contrast around perceptual middle-grey in linear space
      col = mix(col, col * col * 3.0, (uContrast - 1.0) * 0.22 * (1.0 - smoothstep(0.5, 1.6, luma)));

      // Preserve crisp natural skin/cheese colors while slightly deepening muted tones
      float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float satFactor = mix(uSaturation, 1.0, smoothstep(0.75, 1.5, newLuma) * 0.4);
      col = mix(vec3(newLuma), col, satFactor);

      // --- 5. Dynamic Speed Lines (boost / high-speed dash only, zero center clutter) ---
      if (uSpeedLines > 0.01) {
        float angle = atan(aspectVec.y, aspectVec.x);
        float rays = pow(max(0.0, sin(angle * 28.0 + floor(uTime * 18.0) * 1.7)), 14.0);
        float rays2 = pow(max(0.0, sin(angle * 19.0 - floor(uTime * 22.0) * 2.3 + 1.1)), 18.0);
        float streakNoise = hash12(vec2(floor(angle * 48.0), floor(uTime * 16.0)));
        float radialMask = smoothstep(0.44, 0.86, distFromCenter);
        float lines = (rays * 0.65 + rays2 * 0.55) * (0.45 + 0.55 * streakNoise) * radialMask * uSpeedLines;
        col += vec3(1.0, 0.96, 0.84) * (lines * 0.55);
      }

      // --- 6. Event Flashes (impact, pickup glow, goal celebration flare) ---
      if (uPickupGlow > 0.004) {
        float pickupMask = 0.25 + 0.75 * smoothstep(0.15, 0.9, distFromCenter);
        col += uPickupColor * (uPickupGlow * pickupMask * 0.26);
      }
      if (uImpactFlash > 0.004) {
        float impactRim = smoothstep(0.18, 0.85, distFromCenter);
        col += vec3(1.0, 0.52, 0.32) * (uImpactFlash * impactRim * 0.32);
      }
      if (uGoalFlare > 0.004) {
        vec2 flarePos = vec2(0.0, 0.14);
        float flareDist = length(aspectVec - flarePos);
        float sunGlow = exp(-flareDist * 2.4);
        col += vec3(1.0, 0.84, 0.42) * (sunGlow * uGoalFlare * 0.42);
      }

      // --- 7. Vignette + Cat Danger Tension Pulse ---
      float vig = smoothstep(0.32, 0.96, distFromCenter);
      col *= (1.0 - vig * uVignette);
      if (uDangerPulse > 0.005) {
        float dangerRim = smoothstep(0.32, 0.92, distFromCenter);
        vec3 dangerCol = mix(vec3(0.45, 0.04, 0.03), vec3(0.95, 0.14, 0.08), dangerRim);
        col = mix(col, dangerCol, clamp(dangerRim * uDangerPulse * 0.52, 0.0, 0.58));
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

const QUALITY_STORAGE_KEY = 'cheese_escape_graphics_quality';

export function loadSavedGraphicsQuality(isSoftwareGl: boolean, isMobile: boolean): GraphicsQuality {
  if (isSoftwareGl) return 'low';
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  } catch {
    // Ignore storage errors
  }
  return isMobile ? 'medium' : 'high';
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, quality);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Cinema-grade post-processing pipeline built for WebGL2 / Three.js r188:
 *  - High: EffectComposer (HalfFloat + hardware DepthTexture) -> Half-res UnrealBloomPass
 *          -> Unified CinemaPass (true Depth-of-Field, Motion Blur, CA, Lift/Gamma/Gain
 *             Color Grading, Vignette, Speed Lines, Danger/Impact/Pickup/Goal Effects)
 *          -> OutputPass (ACESFilmicToneMapping + sRGB)
 *  - Medium: Same pipeline without DOF texture reads and 4-tap motion blur for mobile 60fps
 *  - Low: Direct renderer.render() with zero extra full-screen passes
 */
export class CinematicPostProcessor {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private quality: GraphicsQuality;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinemaPass: ShaderPass | null = null;
  private depthRT: THREE.WebGLRenderTarget | null = null;
  private outputPass: OutputPass | null = null;

  // Dynamic smoothed state
  private smoothDof = 0;
  private smoothRadial = 0;
  private smoothPanX = 0;
  private smoothLat = 0;
  private smoothChromatic = 0.0004;
  private smoothVignette = 0.16;
  private smoothSpeedLines = 0;
  private smoothDanger = 0;

  // Event-triggered transient pulses
  private impactPulse = 0;
  private pickupPulse = 0;
  private pickupColor = new THREE.Color(0xffd74a);
  private goalFlare = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    isSoftwareGl: boolean,
    initialQuality: GraphicsQuality,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isSoftwareGl = isSoftwareGl;
    this.quality = isSoftwareGl ? 'low' : initialQuality;

    if (!this.isSoftwareGl && this.quality !== 'low') {
      this.buildComposer();
    }
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  public setQuality(next: GraphicsQuality): void {
    const resolved: GraphicsQuality = this.isSoftwareGl ? 'low' : next;
    if (this.quality === resolved) return;
    this.quality = resolved;
    saveGraphicsQuality(resolved);

    if (resolved === 'low') {
      this.disposeComposer();
      return;
    }

    if (!this.composer) {
      this.buildComposer();
    }
    this.applyQualityUniforms();
  }

  public setStageGrade(isNightOrMoody: boolean, isReturn: boolean): void {
    if (!this.cinemaPass) return;
    const u = this.cinemaPass.uniforms;
    if (isNightOrMoody) {
      // Cool deep shadow lift, crisp warm highlights, cinematic contrast
      u.uLift.value.set(-0.02, 0.0, 0.045);
      u.uGamma.value.set(1.02, 1.0, 1.03);
      u.uGain.value.set(1.06, 1.02, 0.96);
      u.uSaturation.value = 1.1;
      u.uContrast.value = 1.06;
    } else if (isReturn) {
      // Dramatic warm golden-amber chase grade while keeping mouse fur & cheese true
      u.uLift.value.set(0.02, -0.005, -0.025);
      u.uGamma.value.set(1.03, 0.99, 0.96);
      u.uGain.value.set(1.09, 1.01, 0.92);
      u.uSaturation.value = 1.12;
      u.uContrast.value = 1.07;
    } else {
      // Clean sunlit filmic Pixar grade: fresh subtle cool shadows, creamy warm highlights
      u.uLift.value.set(-0.015, 0.002, 0.028);
      u.uGamma.value.set(1.01, 1.01, 0.99);
      u.uGain.value.set(1.06, 1.03, 0.96);
      u.uSaturation.value = 1.08;
      u.uContrast.value = 1.04;
    }
  }

  public triggerImpact(intensity = 0.8): void {
    this.impactPulse = Math.max(this.impactPulse, THREE.MathUtils.clamp(intensity, 0.1, 1.2));
  }

  public triggerPickupGlow(colorHex = 0xffd74a, intensity = 0.9): void {
    this.pickupColor.setHex(colorHex);
    this.pickupPulse = Math.max(this.pickupPulse, THREE.MathUtils.clamp(intensity, 0.1, 1.2));
  }

  public triggerGoalFlare(): void {
    this.goalFlare = 1.0;
  }

  public clearTransientEffects(): void {
    this.impactPulse = 0;
    this.pickupPulse = 0;
    this.goalFlare = 0;
  }

  private buildComposer(): void {
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(size.x * pr));
    const h = Math.max(1, Math.floor(size.y * pr));

    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;

    this.depthRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      depthTexture,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(this.renderer, this.depthRT);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(size.x, size.y);

    // Ensure ping-pong buffer 2 also has a hardware DepthTexture so every frame swaps cleanly
    if (!this.composer.renderTarget2.depthTexture) {
      const depthTex2 = new THREE.DepthTexture(w, h);
      depthTex2.type = THREE.UnsignedIntType;
      this.composer.renderTarget2.depthTexture = depthTex2;
    }

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Half-res Bloom keeps glowing items & bright sunlight soft without whiteout or GPU spikes
    const halfRes = new THREE.Vector2(Math.max(1, Math.floor(size.x / 2)), Math.max(1, Math.floor(size.y / 2)));
    this.bloomPass = new UnrealBloomPass(halfRes, 0.24, 0.42, 0.88);
    this.composer.addPass(this.bloomPass);

    const cinemaPass = new ShaderPass(CINEMA_SHADER);
    cinemaPass.uniforms.tDepth.value = depthTexture;
    cinemaPass.uniforms.uResolution.value.set(w, h);
    const origRender = cinemaPass.render.bind(cinemaPass);
    cinemaPass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
      if (readBuffer.depthTexture) {
        cinemaPass.uniforms.tDepth.value = readBuffer.depthTexture;
      }
      origRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    };
    this.cinemaPass = cinemaPass;
    this.composer.addPass(this.cinemaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.applyQualityUniforms();
  }

  private applyQualityUniforms(): void {
    if (!this.cinemaPass || !this.bloomPass) return;
    const isHigh = this.quality === 'high';
    this.cinemaPass.uniforms.uDofEnabled.value = isHigh ? 1.0 : 0.0;
    this.cinemaPass.uniforms.uBlurSamples.value = isHigh ? 8.0 : 4.0;
    this.bloomPass.strength = isHigh ? 0.26 : 0.18;
    this.bloomPass.radius = isHigh ? 0.44 : 0.34;
    this.bloomPass.threshold = isHigh ? 0.86 : 0.94;
  }

  public resize(width: number, height: number): void {
    if (!this.composer || !this.bloomPass || !this.cinemaPass) return;
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
    this.cinemaPass.uniforms.uResolution.value.set(
      Math.max(1, Math.floor(width * pr)),
      Math.max(1, Math.floor(height * pr)),
    );
  }

  public render(state: PostProcessFrameState): void {
    if (this.quality === 'low' || !this.composer || !this.cinemaPass || !this.bloomPass) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, state.dt));
    const isPlaying = state.gameState === 'outbound' || state.gameState === 'return';
    const isDramatic =
      state.gameState === 'title' ||
      state.gameState === 'countdown' ||
      state.gameState === 'catReveal' ||
      state.gameState === 'clear' ||
      state.gameState === 'gameover';

    // Decay transient event pulses cleanly
    this.impactPulse = Math.max(0, this.impactPulse - dt * 3.2);
    this.pickupPulse = Math.max(0, this.pickupPulse - dt * 2.5);
    this.goalFlare = THREE.MathUtils.damp(
      this.goalFlare,
      state.gameState === 'clear' ? 0.42 : 0,
      state.gameState === 'clear' ? 2.2 : 3.0,
      dt,
    );

    // 1. Dynamic DOF: subtle during gameplay for clarity, richer during title/clear/reveal/gameover
    const targetDof =
      this.quality !== 'high'
        ? 0.0
        : state.gameState === 'catReveal'
          ? 0.62
          : state.gameState === 'clear' || state.gameState === 'gameover'
            ? 0.56
            : state.gameState === 'title' || state.gameState === 'countdown'
              ? 0.48
              : 0.14;
    this.smoothDof = THREE.MathUtils.damp(this.smoothDof, targetDof, 4.5, dt);

    // 2. Dynamic Motion Blur (zero when stationary; smooth boost-weighted streak at high speed)
    const speedExcess = isPlaying ? THREE.MathUtils.clamp((state.speedRatio - 0.72) / 0.95, 0, 1.3) : 0;
    const targetRadial =
      speedExcess * 0.0085 + (state.boostActive ? 0.009 : 0) + this.impactPulse * 0.006;
    const targetPanX = isPlaying ? THREE.MathUtils.clamp(state.cameraPanVel, -1, 1) * 0.006 : 0;
    const targetLat = isPlaying ? THREE.MathUtils.clamp(state.playerLateralVel, -1, 1) : 0;

    this.smoothRadial = THREE.MathUtils.damp(this.smoothRadial, targetRadial, 8.0, dt);
    this.smoothPanX = THREE.MathUtils.damp(this.smoothPanX, targetPanX, 9.0, dt);
    this.smoothLat = THREE.MathUtils.damp(this.smoothLat, targetLat, 10.0, dt);

    // 3. Subtle Chromatic Aberration (barely perceptible in calm play, kicks subtly on boost/impact/danger)
    const targetCA =
      0.00038 +
      speedExcess * 0.0012 +
      (state.boostActive ? 0.0014 : 0) +
      this.impactPulse * 0.0042 +
      state.catDanger * 0.0016;
    this.smoothChromatic = THREE.MathUtils.damp(this.smoothChromatic, targetCA, 10.0, dt);

    // 4. Vignette (very light normally; gently deepens under tension or cinematic moments)
    const targetVig = isDramatic
      ? 0.28
      : 0.14 + state.catDanger * 0.2 + (state.boostActive ? 0.06 : 0);
    this.smoothVignette = THREE.MathUtils.damp(this.smoothVignette, targetVig, 5.5, dt);

    // 5. Speed lines & danger pulse
    const targetSpeedLines = isPlaying
      ? Math.max(state.boostActive ? 0.92 : 0, THREE.MathUtils.clamp((state.speedRatio - 1.08) * 1.4, 0, 0.85))
      : 0;
    this.smoothSpeedLines = THREE.MathUtils.damp(this.smoothSpeedLines, targetSpeedLines, 7.5, dt);

    const pulseWave = 0.72 + 0.28 * Math.sin(state.time * (5.5 + state.catDanger * 5.0));
    const targetDanger =
      state.gameState === 'return' || state.gameState === 'catReveal'
        ? state.catDanger * pulseWave
        : 0;
    this.smoothDanger = THREE.MathUtils.damp(this.smoothDanger, targetDanger, 8.0, dt);

    // Modulate Bloom delicately on pickup & goal moments (never harsh/overblown)
    const baseBloom = this.quality === 'high' ? 0.25 : 0.17;
    this.bloomPass.strength =
      baseBloom + this.pickupPulse * 0.16 + this.goalFlare * 0.14;

    // Upload uniforms
    const u = this.cinemaPass.uniforms;
    u.uTime.value = state.time;
    u.uNear.value = state.cameraNear;
    u.uFar.value = state.cameraFar;
    u.uFocusDist.value = state.focusDistance;
    u.uFocusRange.value = isDramatic ? 14.0 : 24.0;
    u.uDofStrength.value = this.smoothDof;
    u.uRadialBlur.value = this.smoothRadial;
    u.uPanBlur.value.set(this.smoothPanX, 0);
    u.uCharLateral.value = this.smoothLat;
    u.uChromatic.value = this.smoothChromatic;
    u.uVignette.value = this.smoothVignette;
    u.uSpeedLines.value = this.smoothSpeedLines;
    u.uDangerPulse.value = this.smoothDanger;
    u.uImpactFlash.value = this.impactPulse;
    u.uPickupColor.value.copy(this.pickupColor);
    u.uPickupGlow.value = this.pickupPulse;
    u.uGoalFlare.value = this.goalFlare;

    this.composer.render();
  }

  private disposeComposer(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.outputPass) {
      this.outputPass.dispose();
      this.outputPass = null;
    }
    if (this.cinemaPass) {
      this.cinemaPass.dispose();
      this.cinemaPass = null;
    }
    if (this.composer) {
      this.composer.renderTarget2.depthTexture?.dispose();
      this.composer.dispose();
      this.composer = null;
    }
    if (this.depthRT) {
      this.depthRT.depthTexture?.dispose();
      this.depthRT.dispose();
      this.depthRT = null;
    }
  }

  public dispose(): void {
    this.disposeComposer();
  }
}
