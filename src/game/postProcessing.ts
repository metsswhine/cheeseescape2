import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type {
  GameState,
  GraphicsPreset,
  GraphicsQuality,
  GraphicsSettings,
} from './types';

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
  /** Camera clipping planes & FOV for true depth/normal reconstruction */
  cameraNear: number;
  cameraFar: number;
  cameraFovDeg: number;
  /** Active stage fog color & density for height-attenuated volumetric haze */
  fogColor: number;
  fogDensity: number;
}

const CINEMA_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uNear: { value: 0.1 },
    uFar: { value: 260 },
    uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(56 * 0.5)) },
    uAspect: { value: 1.77 },
    // Lightweight single-pass Depth-based SSAO / Contact AO
    uSsaoEnabled: { value: 1.0 },
    uSsaoSamples: { value: 10.0 },
    uSsaoStrength: { value: 0.42 },
    // Lightweight Screen-Space Reflection Sheen (SSR-lite for glossy lower surfaces)
    uSsrStrength: { value: 0.16 },
    // Distance-scaled hand-drawn warm-brown ink contours (reuses tDepth & viewNormal, zero extra pass!)
    uOutlineStrength: { value: 0.42 },
    uOutlineColor: { value: new THREE.Color(0x332018) },
    // Delicate warm animated-film grain
    uPaperGrain: { value: 0.012 },
    // Height-attenuated Volumetric Fog (kept crisp to avoid white wash)
    uVolFogEnabled: { value: 1.0 },
    uFogColor: { value: new THREE.Color(0xe5cca4) },
    uFogDensity: { value: 0.003 },
    // Dynamic DOF
    uDofEnabled: { value: 1.0 },
    uFocusDist: { value: 11.5 },
    uFocusRange: { value: 18.0 },
    uDofStrength: { value: 0.0 },
    // Motion Blur (separated camera vs character)
    uMotionBlurEnabled: { value: 1.0 },
    uBlurSamples: { value: 8.0 },
    uRadialBlur: { value: 0.0 },
    uPanBlur: { value: new THREE.Vector2(0, 0) },
    uCharLateral: { value: 0.0 },
    // Chromatic aberration & Vignette
    uChromatic: { value: 0.00045 },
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
    uniform float uTanHalfFov;
    uniform float uAspect;

    uniform float uSsaoEnabled;
    uniform float uSsaoSamples;
    uniform float uSsaoStrength;
    uniform float uSsrStrength;
    uniform float uOutlineStrength;
    uniform vec3 uOutlineColor;
    uniform float uPaperGrain;

    uniform float uVolFogEnabled;
    uniform vec3 uFogColor;
    uniform float uFogDensity;

    uniform float uDofEnabled;
    uniform float uFocusDist;
    uniform float uFocusRange;
    uniform float uDofStrength;

    uniform float uMotionBlurEnabled;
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

    vec3 reconstructViewPos(vec2 uv, float linearZ) {
      vec2 ndc = uv * 2.0 - 1.0;
      return vec3(
        ndc.x * uAspect * uTanHalfFov * linearZ,
        ndc.y * uTanHalfFov * linearZ,
        -linearZ
      );
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // Reconstruct approximate view-space normal using nearest depth finite differences
    vec3 reconstructNormal(vec2 uv, float centerZ, vec2 invRes) {
      vec3 pC = reconstructViewPos(uv, centerZ);
      float zR = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(invRes.x, 0.0), 0.001, 0.999)).x);
      float zL = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(invRes.x, 0.0), 0.001, 0.999)).x);
      float zU = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(0.0, invRes.y), 0.001, 0.999)).x);
      float zD = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(0.0, invRes.y), 0.001, 0.999)).x);

      vec3 dx = abs(zR - centerZ) < abs(centerZ - zL)
        ? reconstructViewPos(uv + vec2(invRes.x, 0.0), zR) - pC
        : pC - reconstructViewPos(uv - vec2(invRes.x, 0.0), zL);
      vec3 dy = abs(zU - centerZ) < abs(centerZ - zD)
        ? reconstructViewPos(uv + vec2(0.0, invRes.y), zU) - pC
        : pC - reconstructViewPos(uv - vec2(0.0, invRes.y), zD);

      vec3 n = cross(dx, dy);
      float len = length(n);
      return len > 0.00001 ? n / len : vec3(0.0, 0.0, 1.0);
    }

    // Lightweight single-pass Depth-based SSAO / Contact AO
    float computeSSAO(vec2 uv, float centerZ, vec3 viewNormal, vec2 invRes) {
      if (centerZ > 68.0 || centerZ < 0.25) return 1.0;

      // Golden-angle rotated kernel prevents banding without needing a noise texture
      float rot = hash12(uv * uResolution) * 6.2831853;
      float cs = cos(rot);
      float sn = sin(rot);
      mat2 rotMat = mat2(cs, -sn, sn, cs);

      // Adaptive world-space radius scaled gently in screen space
      float screenRadius = clamp(18.0 / max(2.2, centerZ), 2.5, 16.0);
      vec2 radiusUv = invRes * screenRadius;
      float bias = 0.055 + centerZ * 0.0045;
      float occlusion = 0.0;
      float totalW = 0.0;

      // 10 deterministic spiral directions (uses first 6 on medium tier)
      const vec2 DIRS[10] = vec2[10](
        vec2( 0.28,  0.12),
        vec2(-0.18,  0.34),
        vec2(-0.42, -0.14),
        vec2( 0.16, -0.46),
        vec2( 0.56,  0.22),
        vec2(-0.34,  0.60),
        vec2(-0.70, -0.22),
        vec2( 0.30, -0.74),
        vec2( 0.84,  0.34),
        vec2(-0.48,  0.80)
      );

      int count = uSsaoSamples > 7.0 ? 10 : 6;
      for (int i = 0; i < 10; i++) {
        if (i >= count) break;
        vec2 offset = (rotMat * DIRS[i]) * radiusUv;
        vec2 sUv = clamp(uv + offset, 0.001, 0.999);
        float sZ = linearizeDepth(texture2D(tDepth, sUv).x);
        float depthDelta = centerZ - sZ;

        // Ignore distant foreground bleed-through while accentuating close contact seams
        float rangeCheck = smoothstep(0.0, 1.0, (0.95 + centerZ * 0.03) / max(0.05, abs(depthDelta)));
        float occ = smoothstep(bias, bias + 0.38, depthDelta) * rangeCheck;
        occlusion += occ;
        totalW += 1.0;
      }

      // Fade smoothly toward far plane and soften upward-facing grazing sky edges
      float distFade = 1.0 - smoothstep(28.0, 68.0, centerZ);
      float normalBoost = 0.72 + 0.28 * (1.0 - abs(viewNormal.z));
      float ao = 1.0 - (occlusion / max(1.0, totalW)) * uSsaoStrength * distFade * normalBoost;
      return clamp(ao, 0.58, 1.0);
    }

    // Lightweight SSR-lite sheen on upward-facing glossy lower-viewport surfaces
    vec3 computeSSRLite(vec2 uv, float centerZ, vec3 viewNormal, vec3 viewPos, vec3 baseCol) {
      if (uSsrStrength <= 0.005 || uv.y > 0.68 || centerZ > 42.0 || centerZ < 0.8) {
        return vec3(0.0);
      }
      // Focus strictly on horizontal/floor-like planes facing upward in view space
      float upMask = smoothstep(0.55, 0.88, viewNormal.y);
      if (upMask <= 0.01) return vec3(0.0);

      vec3 viewDir = normalize(viewPos);
      // Simple Schlick Fresnel approximation
      float fresnel = pow(1.0 - clamp(dot(-viewDir, viewNormal), 0.0, 1.0), 3.2);
      float surfaceMask = upMask * (1.0 - smoothstep(0.45, 0.68, uv.y)) * (1.0 - smoothstep(18.0, 42.0, centerZ));
      float weight = surfaceMask * (0.18 + 0.82 * fresnel) * uSsrStrength;
      if (weight <= 0.003) return vec3(0.0);

      // Short 6-step vertical screen-space march searching above the hit pixel
      float stepLen = clamp(0.022 + (1.0 / max(2.0, centerZ)) * 0.08, 0.018, 0.055);
      vec3 refl = vec3(0.0);
      float hitConf = 0.0;
      for (int i = 1; i <= 6; i++) {
        vec2 rUv = vec2(uv.x, uv.y + float(i) * stepLen);
        if (rUv.y > 0.96) break;
        float rZ = linearizeDepth(texture2D(tDepth, rUv).x);
        // Accept rays hitting nearby objects/lights sitting above the floor plane
        if (rZ > centerZ * 0.55 && rZ < centerZ * 1.35) {
          float edgeFade = 1.0 - float(i) / 7.0;
          vec3 sampleCol = texture2D(tDiffuse, rUv).rgb;
          float lum = dot(sampleCol, vec3(0.2126, 0.7152, 0.0722));
          // Favor bright specular reflections (lamps, cheese glow, sky windows) over muddy midtones
          float specMask = smoothstep(0.22, 0.95, lum);
          refl += sampleCol * edgeFade * (0.35 + 0.65 * specMask);
          hitConf += edgeFade;
        }
      }
      if (hitConf <= 0.01) return vec3(0.0);
      refl /= hitConf;
      // Modulate gently by base albedo brightness so dark wood doesn't look mirror-wet
      float baseLuma = dot(baseCol, vec3(0.2126, 0.7152, 0.0722));
      return refl * weight * clamp(0.45 + baseLuma * 0.85, 0.35, 1.05);
    }

    void main() {
      vec2 uv = vUv;
      vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
      vec2 toEdge = uv - 0.5;
      float aspect = uResolution.x * invRes.y;
      vec2 aspectVec = vec2(toEdge.x * aspect, toEdge.y);
      float distFromCenter = length(aspectVec);
      float edgeMask = smoothstep(0.18, 0.78, distFromCenter);

      // Single hardware depth fetch shared by SSAO, SSR-lite, Contours, Volumetric Fog, and DOF
      float centerZ = linearizeDepth(texture2D(tDepth, uv).x);
      bool needNormals = (uSsaoEnabled > 0.5 || uSsrStrength > 0.005 || uOutlineStrength > 0.005) && centerZ < 68.0;
      vec3 viewNormal = needNormals ? reconstructNormal(uv, centerZ, invRes) : vec3(0.0, 0.0, 1.0);
      vec3 viewPos = (uSsrStrength > 0.005 || uVolFogEnabled > 0.5)
        ? reconstructViewPos(uv, centerZ)
        : vec3(0.0, 0.0, -centerZ);

      // --- 1. Depth of Field (real hardware DepthTexture) ---
      vec3 col;
      float coc = 0.0;
      if (uDofEnabled > 0.5 && uDofStrength > 0.001) {
        float diff = (centerZ - uFocusDist) / max(1.0, uFocusRange);
        coc = diff > 0.0 ? clamp(diff, 0.0, 1.0) : clamp(-diff * 0.55, 0.0, 0.65);
        coc *= uDofStrength;
      }

      // --- 2. Motion Blur (camera radial/pan + subtle peripheral character dodge streak) ---
      vec2 blurVec = vec2(0.0);
      if (uMotionBlurEnabled > 0.5) {
        vec2 radialDir = toEdge * (uRadialBlur * edgeMask);
        vec2 panDir = uPanBlur * (0.45 + 0.55 * edgeMask);
        float dodgeMask = smoothstep(0.14, 0.62, abs(toEdge.x)) * (1.0 - smoothstep(0.4, 0.95, abs(toEdge.y)));
        vec2 charDir = vec2(uCharLateral * dodgeMask * 0.012, 0.0);
        blurVec = radialDir + panDir + charDir;
        float blurLen = length(blurVec);
        if (blurLen > 0.022) {
          blurVec *= (0.022 / blurLen);
        }
      }
      float finalBlurLen = length(blurVec);

      if (finalBlurLen > 0.0007 || coc > 0.0007) {
        vec3 acc = vec3(0.0);
        float totalW = 0.0;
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

        if (uDofEnabled > 0.5 && coc > 0.0008) {
          vec2 texel = invRes * (coc * 9.5);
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

      // --- 3. Depth-based SSAO / Contact Shading ---
      if (uSsaoEnabled > 0.5) {
        float ao = computeSSAO(uv, centerZ, viewNormal, invRes);
        col *= ao;
      }

      // --- 3b. Theatrical Distance-Scaled Warm-Umber Ink Contours (crisp foreground, soft far background) ---
      if (uOutlineStrength > 0.005 && centerZ > 0.5 && centerZ < 64.0) {
        // Clear, delicate ink on characters & foreground props, tapering smoothly into distant background art
        float oStepPx = mix(1.48, 0.58, smoothstep(5.0, 44.0, centerZ));
        vec2 oStep = invRes * oStepPx;
        float zR = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(oStep.x, 0.0), 0.001, 0.999)).x);
        float zL = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(oStep.x, 0.0), 0.001, 0.999)).x);
        float zU = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(0.0, oStep.y), 0.001, 0.999)).x);
        float zD = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(0.0, oStep.y), 0.001, 0.999)).x);

        float maxDiff = max(max(abs(zR - centerZ), abs(zL - centerZ)), max(abs(zU - centerZ), abs(zD - centerZ)));
        float edgeThresh = max(0.055, centerZ * 0.032);
        float depthEdge = smoothstep(edgeThresh, edgeThresh * 1.95, maxDiff);

        float creaseEdge = 0.0;
        if (centerZ < 30.0) {
          vec3 nR = reconstructNormal(clamp(uv + vec2(oStep.x, 0.0), 0.001, 0.999), zR, invRes);
          vec3 nU = reconstructNormal(clamp(uv + vec2(0.0, oStep.y), 0.001, 0.999), zU, invRes);
          float nDiff = max(1.0 - dot(viewNormal, nR), 1.0 - dot(viewNormal, nU));
          creaseEdge = smoothstep(0.24, 0.54, nDiff) * (1.0 - smoothstep(14.0, 30.0, centerZ)) * 0.72;
        }

        float distFade = 1.0 - smoothstep(24.0, 58.0, centerZ);
        float inkMask = clamp(max(depthEdge, creaseEdge) * distFade * uOutlineStrength, 0.0, 0.62);
        col = mix(col, uOutlineColor * (0.32 + 0.52 * col), inkMask);
      }

      // --- 4. Lightweight SSR-lite sheen on glossy lower-viewport surfaces ---
      if (uSsrStrength > 0.005) {
        col += computeSSRLite(uv, centerZ, viewNormal, viewPos, col);
      }

      // --- 5. Whisper-Light Painterly Atmospheric Depth (airy cool-slate tint, ZERO white haze!) ---
      if (uVolFogEnabled > 0.5 && centerZ > 28.0) {
        float heightFactor = exp(-max(0.0, viewPos.y + 3.0) * 0.28);
        float distFactor = 1.0 - exp(-pow(max(0.0, centerZ - 28.0) * uFogDensity * 0.58, 1.45));
        float haze = clamp(distFactor * (0.048 * heightFactor + 0.012), 0.0, 0.015);
        vec3 depthTint = mix(uFogColor * 0.88, vec3(dot(uFogColor, vec3(0.28, 0.48, 0.24))) * vec3(0.80, 0.88, 1.05), 0.55);
        col = mix(col, depthTint, haze);
      }

      // --- 6. Subtle Radial Chromatic Aberration (outer edges / impacts / boost) ---
      float caAmount = uChromatic * (distFromCenter * distFromCenter);
      if (caAmount > 0.00005) {
        vec2 caOffset = normalize(toEdge + vec2(0.00001)) * caAmount;
        float r = texture2D(tDiffuse, clamp(uv + caOffset, 0.001, 0.999)).r;
        float b = texture2D(tDiffuse, clamp(uv - caOffset, 0.001, 0.999)).b;
        col.r = mix(col.r, r, 0.72);
        col.b = mix(col.b, b, 0.72);
      }

      // --- 7. Film Color Grading (Lift / Gamma / Gain + soft contrast + selective saturation) ---
      col = max(col, vec3(0.0));
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.38, luma);
      float highMask = smoothstep(0.45, 1.4, luma);

      col = col + uLift * shadowMask * 0.055;
      col = pow(max(col, vec3(0.0001)), 1.0 / max(uGamma, vec3(0.5)));
      col = col * mix(vec3(1.0), uGain, 0.35 + 0.65 * highMask);

      col = mix(col, col * col * 3.0, (uContrast - 1.0) * 0.22 * (1.0 - smoothstep(0.5, 1.6, luma)));

      float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float satFactor = mix(uSaturation, 1.0, smoothstep(0.78, 1.5, newLuma) * 0.35);
      col = mix(vec3(newLuma), col, satFactor);

      // --- 7b. Delicate Warm Watercolor / Gouache Paper Grain ---
      if (uPaperGrain > 0.001) {
        float grain = (hash12(floor(uv * uResolution * 0.5)) - 0.5) * uPaperGrain;
        col += vec3(grain * 1.06, grain * 0.98, grain * 0.86);
      }

      // --- 8. Dynamic Speed Lines (boost / high-speed dash only) ---
      if (uSpeedLines > 0.01) {
        float angle = atan(aspectVec.y, aspectVec.x);
        float rays = pow(max(0.0, sin(angle * 28.0 + floor(uTime * 18.0) * 1.7)), 14.0);
        float rays2 = pow(max(0.0, sin(angle * 19.0 - floor(uTime * 22.0) * 2.3 + 1.1)), 18.0);
        float streakNoise = hash12(vec2(floor(angle * 48.0), floor(uTime * 16.0)));
        float radialMask = smoothstep(0.44, 0.86, distFromCenter);
        float lines = (rays * 0.65 + rays2 * 0.55) * (0.45 + 0.55 * streakNoise) * radialMask * uSpeedLines;
        col += vec3(1.0, 0.96, 0.84) * (lines * 0.55);
      }

      // --- 9. Event Flashes (impact, pickup glow, goal celebration flare) ---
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

      // --- 10. Vignette + Cat Danger Tension Pulse ---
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

const SETTINGS_STORAGE_KEY = 'cheese_escape_graphics_settings_v2';

export function buildPresetSettings(
  preset: GraphicsPreset,
  isSoftwareGl: boolean,
  isMobile: boolean,
): GraphicsSettings {
  if (isSoftwareGl || preset === 'low') {
    return {
      preset: isSoftwareGl ? 'low' : preset,
      resolutionScale: isSoftwareGl ? 0.8 : 0.78,
      shadowQuality: isSoftwareGl ? 'off' : 'medium',
      reflectionQuality: 'low',
      ssaoEnabled: false,
      aaEnabled: false,
      particleScale: 0.45,
      toneMapping: 'aces',
      dofEnabled: false,
      motionBlurEnabled: false,
      volumetricFogEnabled: false,
    };
  }
  if (preset === 'medium' || (preset === 'auto' && isMobile)) {
    return {
      preset,
      resolutionScale: 0.88,
      shadowQuality: 'medium',
      reflectionQuality: 'medium',
      ssaoEnabled: true,
      aaEnabled: true,
      particleScale: 0.75,
      toneMapping: 'agx',
      dofEnabled: false,
      motionBlurEnabled: true,
      volumetricFogEnabled: true,
    };
  }
  // 'high' or desktop 'auto'
  return {
    preset,
    resolutionScale: 1.0,
    shadowQuality: 'high',
    reflectionQuality: 'high',
    ssaoEnabled: true,
    aaEnabled: true,
    particleScale: 1.0,
    toneMapping: 'agx',
    dofEnabled: true,
    motionBlurEnabled: true,
    volumetricFogEnabled: true,
  };
}

export function loadSavedGraphicsSettings(
  isSoftwareGl: boolean,
  isMobile: boolean,
): GraphicsSettings {
  if (isSoftwareGl) {
    return buildPresetSettings('low', true, isMobile);
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
      const base = buildPresetSettings(
        parsed.preset === 'high' || parsed.preset === 'medium' || parsed.preset === 'low' || parsed.preset === 'auto'
          ? parsed.preset
          : 'auto',
        false,
        isMobile,
      );
      return {
        ...base,
        ...parsed,
        resolutionScale: THREE.MathUtils.clamp(
          typeof parsed.resolutionScale === 'number' ? parsed.resolutionScale : base.resolutionScale,
          0.65,
          1.0,
        ),
        particleScale: THREE.MathUtils.clamp(
          typeof parsed.particleScale === 'number' ? parsed.particleScale : base.particleScale,
          0.35,
          1.0,
        ),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return buildPresetSettings('auto', false, isMobile);
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function deriveLegacyQuality(settings: GraphicsSettings): GraphicsQuality {
  if (settings.preset === 'low') return 'low';
  if (settings.preset === 'high') return 'high';
  if (settings.preset === 'medium') return 'medium';
  if (settings.ssaoEnabled && settings.dofEnabled && settings.shadowQuality === 'high') return 'high';
  if (!settings.ssaoEnabled && !settings.volumetricFogEnabled && !settings.aaEnabled) return 'low';
  return 'medium';
}

/**
 * Single unified HDR post-processing pipeline (zero duplicate EffectComposers):
 *   1. RenderPass -> HalfFloat HDR buffer + dual hardware DepthTextures
 *   2. UnrealBloomPass -> half-res linear HDR bloom
 *   3. CinemaPass -> linear HDR depth-based SSAO, SSR-lite sheen, volumetric haze,
 *      tuned DOF, velocity-separated motion blur, CA, Lift/Gamma/Gain grading,
 *      vignette, speed lines, and event flashes
 *   4. OutputPass -> AgX or ACES Filmic tone mapping + sRGB encoding
 *   5. FXAAShader pass -> sRGB edge anti-aliasing (post-tone-map)
 *
 * When `preset === 'low'` (and no post-FX enabled) or software WebGL is detected,
 * renders directly via `renderer.render()` for maximum FPS while preserving user
 * resolution, shadow, reflection, particle, and tone-mapping preferences.
 */
export class CinematicPostProcessor {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private settings: GraphicsSettings;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinemaPass: ShaderPass | null = null;
  private outputPass: OutputPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private depthRT: THREE.WebGLRenderTarget | null = null;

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
    initialSettings: GraphicsSettings,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isSoftwareGl = isSoftwareGl;
    this.settings = isSoftwareGl
      ? buildPresetSettings('low', true, true)
      : { ...initialSettings };

    this.applyToneMapping();
    if (this.needsComposer()) {
      this.buildComposer();
    }
  }

  private needsComposer(): boolean {
    if (this.isSoftwareGl) return false;
    const s = this.settings;
    return (
      s.preset !== 'low' ||
      s.ssaoEnabled ||
      s.aaEnabled ||
      s.dofEnabled ||
      s.motionBlurEnabled ||
      s.volumetricFogEnabled
    );
  }

  private applyToneMapping(): void {
    this.renderer.toneMapping =
      this.settings.toneMapping === 'agx'
        ? THREE.AgXToneMapping
        : THREE.ACESFilmicToneMapping;
  }

  public getSettings(): GraphicsSettings {
    return { ...this.settings };
  }

  public getQuality(): GraphicsQuality {
    return deriveLegacyQuality(this.settings);
  }

  public applySettings(next: GraphicsSettings): void {
    this.settings = this.isSoftwareGl
      ? buildPresetSettings('low', true, true)
      : { ...next };

    this.applyToneMapping();

    if (!this.needsComposer()) {
      this.disposeComposer();
      return;
    }

    if (!this.composer) {
      this.buildComposer();
    }
    this.applySettingsUniforms();
  }

  public setStageGrade(isNightOrMoody: boolean, isReturn: boolean): void {
    if (!this.cinemaPass) return;
    const u = this.cinemaPass.uniforms;
    if (isNightOrMoody) {
      u.uLift.value.set(-0.024, -0.012, 0.036);
      u.uGamma.value.set(0.99, 0.995, 1.015);
      u.uGain.value.set(1.03, 1.01, 0.985);
      u.uSaturation.value = 1.28;
      u.uContrast.value = 1.13;
      u.uOutlineColor.value.setHex(0x18132b);
      u.uOutlineStrength.value = 0.46;
    } else if (isReturn) {
      // Theatrical golden-hour sunset palette: luminous amber highlights, deep violet-blue shadows, crisp warm-umber ink
      u.uLift.value.set(-0.012, -0.016, 0.024);
      u.uGamma.value.set(1.0, 0.99, 0.985);
      u.uGain.value.set(1.06, 1.005, 0.92);
      u.uSaturation.value = 1.31;
      u.uContrast.value = 1.14;
      u.uOutlineColor.value.setHex(0x26130f);
      u.uOutlineStrength.value = 0.5;
    } else {
      // Theatrical Japanese animated daylight palette: deep rich color separation, crisp cool shadows, ZERO white/yellow veil!
      u.uLift.value.set(-0.022, -0.012, 0.026);
      u.uGamma.value.set(0.99, 0.995, 1.01);
      u.uGain.value.set(1.03, 1.005, 0.98);
      u.uSaturation.value = 1.32;
      u.uContrast.value = 1.13;
      u.uOutlineColor.value.setHex(0x2f1b14);
      u.uOutlineStrength.value = 0.5;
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

    // Dual hardware DepthTexture so ping-pong swaps always preserve depth cleanly
    if (!this.composer.renderTarget2.depthTexture) {
      const depthTex2 = new THREE.DepthTexture(w, h);
      depthTex2.type = THREE.UnsignedIntType;
      this.composer.renderTarget2.depthTexture = depthTex2;
    }

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Half-res Bloom in linear HDR keeps sunlight & golden pickups soft without harsh whiteout
    const halfRes = new THREE.Vector2(
      Math.max(1, Math.floor(size.x / 2)),
      Math.max(1, Math.floor(size.y / 2)),
    );
    this.bloomPass = new UnrealBloomPass(halfRes, 0.055, 0.22, 1.32);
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

    this.fxaaPass = new ShaderPass(FXAAShader);
    this.fxaaPass.uniforms.resolution.value.set(1 / w, 1 / h);
    this.composer.addPass(this.fxaaPass);

    this.applySettingsUniforms();
  }

  private applySettingsUniforms(): void {
    if (!this.cinemaPass || !this.bloomPass || !this.fxaaPass) return;
    const s = this.settings;
    const isHigh = deriveLegacyQuality(s) === 'high';
    const u = this.cinemaPass.uniforms;

    u.uSsaoEnabled.value = s.ssaoEnabled ? 1.0 : 0.0;
    u.uSsaoSamples.value = isHigh ? 10.0 : 6.0;
    u.uSsaoStrength.value = isHigh ? 0.5 : 0.4;
    u.uSsrStrength.value =
      s.reflectionQuality === 'high' ? 0.08 : s.reflectionQuality === 'medium' ? 0.05 : 0.0;
    u.uOutlineStrength.value = s.preset === 'low' ? 0.36 : 0.5;
    u.uPaperGrain.value = 0.012;
    u.uVolFogEnabled.value = s.volumetricFogEnabled ? 1.0 : 0.0;
    u.uDofEnabled.value = s.dofEnabled ? 1.0 : 0.0;
    u.uMotionBlurEnabled.value = s.motionBlurEnabled ? 1.0 : 0.0;
    u.uBlurSamples.value = isHigh ? 8.0 : 4.0;

    // Restrained crisp bloom strictly on bright speculars & pickups (zero white haze wash)
    this.bloomPass.enabled = s.preset !== 'low' || s.volumetricFogEnabled;
    this.bloomPass.strength = isHigh ? 0.028 : 0.018;
    this.bloomPass.radius = isHigh ? 0.16 : 0.12;
    this.bloomPass.threshold = isHigh ? 1.48 : 1.54;

    this.fxaaPass.enabled = s.aaEnabled;
  }

  public resize(width: number, height: number): void {
    if (!this.composer || !this.bloomPass || !this.cinemaPass || !this.fxaaPass) return;
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(width * pr));
    const h = Math.max(1, Math.floor(height * pr));
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(width / 2)),
      Math.max(1, Math.floor(height / 2)),
    );
    this.cinemaPass.uniforms.uResolution.value.set(w, h);
    this.fxaaPass.uniforms.resolution.value.set(1 / w, 1 / h);
  }

  public render(state: PostProcessFrameState): void {
    if (!this.composer || !this.cinemaPass || !this.bloomPass) {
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

    // 1. Dynamic DOF (keep active running crystal clear so contours read sharply)
    const targetDof = !this.settings.dofEnabled
      ? 0.0
      : state.gameState === 'catReveal'
        ? 0.34
        : state.gameState === 'clear' || state.gameState === 'gameover'
          ? 0.28
          : state.gameState === 'title' || state.gameState === 'countdown'
            ? 0.2
            : 0.0;
    this.smoothDof = THREE.MathUtils.damp(this.smoothDof, targetDof, 4.5, dt);

    // 2. Velocity-separated Motion Blur
    const speedExcess =
      isPlaying && this.settings.motionBlurEnabled
        ? THREE.MathUtils.clamp((state.speedRatio - 0.72) / 0.95, 0, 1.3)
        : 0;
    const targetRadial =
      speedExcess * 0.0085 + (state.boostActive ? 0.009 : 0) + this.impactPulse * 0.006;
    const targetPanX =
      isPlaying && this.settings.motionBlurEnabled
        ? THREE.MathUtils.clamp(state.cameraPanVel, -1, 1) * 0.006
        : 0;
    const targetLat =
      isPlaying && this.settings.motionBlurEnabled
        ? THREE.MathUtils.clamp(state.playerLateralVel, -1, 1)
        : 0;

    this.smoothRadial = THREE.MathUtils.damp(this.smoothRadial, targetRadial, 8.0, dt);
    this.smoothPanX = THREE.MathUtils.damp(this.smoothPanX, targetPanX, 9.0, dt);
    this.smoothLat = THREE.MathUtils.damp(this.smoothLat, targetLat, 10.0, dt);

    // 3. Subtle Chromatic Aberration
    const targetCA =
      0.00034 +
      speedExcess * 0.0011 +
      (state.boostActive ? 0.0013 : 0) +
      this.impactPulse * 0.004 +
      state.catDanger * 0.0015;
    this.smoothChromatic = THREE.MathUtils.damp(this.smoothChromatic, targetCA, 10.0, dt);

    // 4. Vignette
    const targetVig = isDramatic
      ? 0.28
      : 0.14 + state.catDanger * 0.2 + (state.boostActive ? 0.06 : 0);
    this.smoothVignette = THREE.MathUtils.damp(this.smoothVignette, targetVig, 5.5, dt);

    // 5. Speed lines & danger pulse
    const targetSpeedLines = isPlaying
      ? Math.max(
          state.boostActive ? 0.9 : 0,
          THREE.MathUtils.clamp((state.speedRatio - 1.08) * 1.4, 0, 0.84),
        )
      : 0;
    this.smoothSpeedLines = THREE.MathUtils.damp(this.smoothSpeedLines, targetSpeedLines, 7.5, dt);

    const pulseWave = 0.72 + 0.28 * Math.sin(state.time * (5.5 + state.catDanger * 5.0));
    const targetDanger =
      state.gameState === 'return' || state.gameState === 'catReveal'
        ? state.catDanger * pulseWave
        : 0;
    this.smoothDanger = THREE.MathUtils.damp(this.smoothDanger, targetDanger, 8.0, dt);

    // Modulate Bloom delicately on pickup & goal moments (keep normal frames crisp & haze-free)
    const baseBloom = deriveLegacyQuality(this.settings) === 'high' ? 0.028 : 0.018;
    this.bloomPass.strength = baseBloom + this.pickupPulse * 0.09 + this.goalFlare * 0.08;

    // Upload uniforms
    const u = this.cinemaPass.uniforms;
    u.uTime.value = state.time;
    u.uNear.value = state.cameraNear;
    u.uFar.value = state.cameraFar;
    u.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(state.cameraFovDeg * 0.5));
    u.uAspect.value = this.camera.aspect || 1.77;
    u.uFogColor.value.setHex(state.fogColor);
    u.uFogDensity.value = state.fogDensity;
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
    if (this.fxaaPass) {
      this.fxaaPass.dispose();
      this.fxaaPass = null;
    }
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
