import * as THREE from 'three';
import type { GameState } from './types';

/**
 * Cinema-grade damped chase camera rig tailored for mobile vertical framing.
 * Upgrades:
 *  - Second-order inertia (velocity-damped vertical Y & dolly Z) for natural weight
 *  - Harmonic trauma shake (quadratic decay, zero harsh random jitter / anti-nausea)
 *  - Dynamic speed-linked dolly-back + FOV curve
 *  - Soft landing cushion dip after jumps/springs
 *  - Subtle damped lateral horizon roll (<= 0.022 rad) on dodges
 *
 * Core invariant preserved: NEVER flips orientation on the return leg — forward is always -Z
 * and the player remains strictly centered horizontally on sweeping S-curves.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3(0, 5.5, 11);
  private currentLook = new THREE.Vector3(0, 1.4, -10);
  private velY = 0;
  private velZ = 0;
  private currentRoll = 0;
  private lastPlayerX = 0;
  private landingDip = 0;
  private landingDipVel = 0;
  private trauma = 0;

  private readonly _targetPos = new THREE.Vector3();
  private readonly _targetLook = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(aspect < 0.8 ? 60 : 52, aspect, 0.2, 1600);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Adds smooth harmonic camera trauma (0..1) that decays quadratically */
  public addShake(amount: number): void {
    this.trauma = Math.min(1.0, Math.max(this.trauma, amount * 0.85));
  }

  /** Triggers a brief cushioned vertical dip on heavy jump/spring landings */
  public addLandingDip(strength: number): void {
    this.landingDipVel -= Math.min(6.5, strength * 3.8);
  }

  public snapTo(posX: number, posY: number, posZ: number, lookX: number, lookY: number, lookZ: number): void {
    this.currentPos.set(posX, posY, posZ);
    this.currentLook.set(lookX, lookY, lookZ);
    this.velY = 0;
    this.velZ = 0;
    this.landingDip = 0;
    this.landingDipVel = 0;
    this.currentRoll = 0;
    this.lastPlayerX = posX;
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /** Second-order critically damped spring step (smooth inertia, zero overshoot wobble) */
  private springDamp(
    current: number,
    target: number,
    vel: number,
    omega: number,
    dt: number,
  ): [number, number] {
    const exp = Math.exp(-omega * dt);
    const change = current - target;
    const temp = (vel + omega * change) * dt;
    const nextVel = (vel - omega * temp) * exp;
    const nextVal = target + (change + temp) * exp;
    return [nextVal, nextVel];
  }

  public update(
    dt: number,
    elapsed: number,
    state: GameState,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerHasCheese: boolean,
    speedRatio: number,
    catDanger: number,
    catPos: THREE.Vector3,
    isPortrait: boolean,
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const baseFov = isPortrait ? 62 : 52;
    let targetFov = baseFov;

    // Gentle speed-linked dolly-back (adds dramatic speed feel without straining eyes)
    const speedExcess = THREE.MathUtils.clamp(speedRatio - 1.0, 0, 0.9);
    const speedDolly = speedExcess * (isPortrait ? 1.15 : 1.35);

    if (state === 'title') {
      const sway = Math.sin(elapsed * 0.36) * 2.5;
      const breathe = Math.sin(elapsed * 0.52) * 0.28;
      this._targetPos.set(playerX + sway, 4.05 + breathe, 9.4 + Math.sin(elapsed * 0.24) * 0.55);
      this._targetLook.set(playerX, 1.45, -18);
      targetFov = isPortrait ? 57 : 47;
    } else if (state === 'countdown') {
      // Subtle heroic pull-in as countdown nears 0
      const sway = Math.sin(elapsed * 0.65) * 0.65;
      this._targetPos.set(playerX + sway, 4.65, 9.8);
      this._targetLook.set(playerX, 1.5, -15);
      targetFov = isPortrait ? 58 : 49;
    } else if (state === 'cheeseWait') {
      const sway = Math.sin(elapsed * 0.85) * 1.25;
      this._targetPos.set(playerX + sway, playerY + 2.75, playerZ + 7.0);
      this._targetLook.set(playerX, playerY + 1.45, playerZ - 3.5);
      targetFov = isPortrait ? 55 : 47;
    } else if (state === 'catReveal') {
      this._targetPos.set(playerX, playerY + 4.25, playerZ + 11.4);
      this._targetLook.set(playerX, 3.0, catPos.z);
      targetFov = isPortrait ? 64 : 55;
      this.trauma = Math.max(this.trauma, 0.36);
    } else if (state === 'clear') {
      const sway = Math.sin(elapsed * 0.72) * 0.85;
      const distClose = isPortrait ? 5.5 : 4.7;
      this._targetPos.set(
        playerX + sway,
        playerY + 1.82 + Math.sin(elapsed * 1.2) * 0.1,
        playerZ + distClose,
      );
      this._targetLook.set(playerX, playerY + 0.55, playerZ);
      targetFov = isPortrait ? 49 : 43;
    } else if (state === 'gameover') {
      this._targetPos.set(playerX, 3.75, playerZ + 9.2);
      this._targetLook.set(playerX, 2.7, catPos.z);
      targetFov = isPortrait ? 58 : 50;
    } else if (state === 'return') {
      // Return chase cam: strictly looks -Z, player always centered horizontally
      const distFront = (isPortrait ? 10.6 : 9.8) + speedDolly - catDanger * 0.35;
      const heightUp = isPortrait ? 4.9 : 4.35;
      // Subtle anti-nausea stride micro-bob
      const runBob = Math.sin(elapsed * 11.5) * 0.042 * Math.min(1, speedRatio);

      this._targetPos.set(
        playerX,
        heightUp + playerY * 0.4 + runBob,
        playerZ + distFront,
      );
      this._targetLook.set(
        playerX,
        1.92 + playerY * 0.26,
        playerZ - (9.5 + speedExcess * 2.2),
      );
      targetFov = Math.min(
        baseFov + 14,
        baseFov + speedExcess * 10 + 2.6 + catDanger * 5.2,
      );
    } else {
      // Outbound chase cam: behind mice looking -Z, strictly centered horizontally
      const distBack = (isPortrait ? 10.4 : 9.2) + speedDolly;
      const heightUp = isPortrait ? 5.3 : 4.6;
      const runBob = Math.sin(elapsed * 11.5) * 0.042 * Math.min(1, speedRatio);

      this._targetPos.set(
        playerX,
        heightUp + playerY * 0.46 + runBob,
        playerZ + distBack,
      );
      this._targetLook.set(
        playerX,
        1.55 + playerY * 0.36 + (playerHasCheese ? 0.32 : 0),
        playerZ - (14.0 + speedExcess * 2.5),
      );
      targetFov = Math.min(baseFov + 11, baseFov + speedExcess * 9.5);
    }

    const isActiveFollow = state === 'outbound' || state === 'return' || state === 'countdown';
    if (isActiveFollow) {
      // Strict center lock on X so curves of any width never pull the player off-center
      this.currentPos.x = this._targetPos.x;
      this.currentLook.x = this._targetLook.x;
    } else {
      this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this._targetPos.x, 6.0, safeDt);
      this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this._targetLook.x, 7.5, safeDt);
    }

    // Critically damped spring inertia on Y & Z for weighty filmic tracking
    const omegaY = isActiveFollow ? 8.5 : 5.5;
    const omegaZ = isActiveFollow ? 10.8 : 6.0;
    [this.currentPos.y, this.velY] = this.springDamp(
      this.currentPos.y,
      this._targetPos.y,
      this.velY,
      omegaY,
      safeDt,
    );
    [this.currentPos.z, this.velZ] = this.springDamp(
      this.currentPos.z,
      this._targetPos.z,
      this.velZ,
      omegaZ,
      safeDt,
    );

    // Cushioned vertical landing dip spring
    [this.landingDip, this.landingDipVel] = this.springDamp(
      this.landingDip,
      0,
      this.landingDipVel,
      11.5,
      safeDt,
    );

    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this._targetLook.y, 9.0, safeDt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this._targetLook.z, 10.5, safeDt);

    // Smooth FOV interpolation (capped rate prevents motion sickness)
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.8, safeDt);
    this.camera.updateProjectionMatrix();

    // Very subtle anti-nausea lateral horizon banking on turns/dodges (<= 0.022 rad)
    const latVel = (playerX - this.lastPlayerX) / safeDt;
    this.lastPlayerX = playerX;
    const targetRoll = isActiveFollow
      ? THREE.MathUtils.clamp(-latVel * 0.0014, -0.022, 0.022)
      : 0;
    this.currentRoll = THREE.MathUtils.damp(this.currentRoll, targetRoll, 7.5, safeDt);

    // Smooth multi-harmonic trauma shake (quadratic intensity, zero raw random jitter!)
    const activeTrauma = Math.min(
      1.0,
      this.trauma + (state === 'return' ? catDanger * 0.14 : 0),
    );
    const shakeMag = activeTrauma * activeTrauma;
    const sx =
      shakeMag > 0.001
        ? (Math.sin(elapsed * 37.0) * 0.6 + Math.sin(elapsed * 59.3) * 0.4) * shakeMag * 0.42
        : 0;
    const sy =
      shakeMag > 0.001
        ? (Math.cos(elapsed * 43.1) * 0.6 + Math.sin(elapsed * 67.7) * 0.4) * shakeMag * 0.34
        : 0;
    const sRoll =
      shakeMag > 0.001 ? Math.sin(elapsed * 31.7) * shakeMag * 0.018 : 0;

    this.trauma = Math.max(0, this.trauma - safeDt * 1.9);

    this.camera.position.set(
      this.currentPos.x + sx,
      this.currentPos.y + sy + this.landingDip,
      this.currentPos.z,
    );
    this.camera.lookAt(this.currentLook);

    const totalRoll = this.currentRoll + sRoll;
    if (Math.abs(totalRoll) > 0.0002) {
      this._forward.subVectors(this.currentLook, this.camera.position).normalize();
      this.camera.rotateOnWorldAxis(this._forward, totalRoll);
    }
  }
}
