import * as THREE from 'three';
import type { StageId } from './types';

export type EnvFamily =
  | 'warmSun'
  | 'amberCozy'
  | 'coolCrisp'
  | 'nightNeon'
  | 'forestMist'
  | 'arcticIce'
  | 'spookyNight';

export interface StageLightingMood {
  bgColor: number;
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  /** Offset relative to player look target */
  keyOffset: readonly [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** Opposite-side soft indirect bounce light (wall/floor color bleed, no shadows) */
  fillColor: number;
  fillIntensity: number;
  fillOffset: readonly [number, number, number];
  rimColor: number;
  rimIntensity: number;
  rimOffset: readonly [number, number, number];
  envFamily: EnvFamily;
  envIntensity: number;
  exposure: number;
  shaftColor: number;
  shaftOpacity: number;
  haloColor: number;
  haloOpacity: number;
  dustColor: number;
  dustOpacity: number;
}

interface EnvRecipe {
  zenith: number;
  midWall: number;
  floor: number;
  keyPanel: number;
  keyStrength: number;
  fillPanel: number;
  fillStrength: number;
  accentStrip: number;
  accentStrength: number;
  bg: number;
}

const ENV_RECIPES: Record<EnvFamily, EnvRecipe> = {
  warmSun: {
    zenith: 0xb7dcff,
    midWall: 0xe6dac6,
    floor: 0x795638,
    keyPanel: 0xfff3dc,
    keyStrength: 3.3,
    fillPanel: 0xa2c8f0,
    fillStrength: 1.4,
    accentStrip: 0xf8fbff,
    accentStrength: 1.4,
    bg: 0xdccdb6,
  },
  amberCozy: {
    zenith: 0xefd0a8,
    midWall: 0xc29972,
    floor: 0x5c3924,
    keyPanel: 0xffd196,
    keyStrength: 3.15,
    fillPanel: 0x8ea4d2,
    fillStrength: 1.3,
    accentStrip: 0xffe8c6,
    accentStrength: 1.3,
    bg: 0x947354,
  },
  coolCrisp: {
    zenith: 0xebf6ff,
    midWall: 0xdcebf0,
    floor: 0x7b9199,
    keyPanel: 0xffffff,
    keyStrength: 4.4,
    fillPanel: 0xd4f0f5,
    fillStrength: 2.1,
    accentStrip: 0xeefaff,
    accentStrength: 2.8,
    bg: 0xd2e4ea,
  },
  nightNeon: {
    zenith: 0x263259,
    midWall: 0x352c4d,
    floor: 0x1b1a2a,
    keyPanel: 0xffd49e,
    keyStrength: 3.9,
    fillPanel: 0x6aa8ff,
    fillStrength: 1.9,
    accentStrip: 0xff8c66,
    accentStrength: 2.4,
    bg: 0x22253f,
  },
  forestMist: {
    zenith: 0xcfead0,
    midWall: 0x5c8459,
    floor: 0x3b4e2b,
    keyPanel: 0xfff0b8,
    keyStrength: 4.5,
    fillPanel: 0x8cc29e,
    fillStrength: 1.75,
    accentStrip: 0xeaf7cf,
    accentStrength: 2.0,
    bg: 0x456b48,
  },
  arcticIce: {
    zenith: 0xe2f5ff,
    midWall: 0xb6dcf5,
    floor: 0x6fa6cf,
    keyPanel: 0xf4fbff,
    keyStrength: 4.6,
    fillPanel: 0x89c7f2,
    fillStrength: 2.2,
    accentStrip: 0xffffff,
    accentStrength: 3.1,
    bg: 0xaad4f0,
  },
  spookyNight: {
    zenith: 0x2c365c,
    midWall: 0x2a223b,
    floor: 0x1a1521,
    keyPanel: 0xc8daf7,
    keyStrength: 3.4,
    fillPanel: 0x7d6ca3,
    fillStrength: 1.45,
    accentStrip: 0xdcc4f2,
    accentStrength: 1.9,
    bg: 0x1b1729,
  },
};

const BASE_MOODS: Record<StageId, { out: StageLightingMood; ret: StageLightingMood }> = {
  kitchen: {
    out: {
      bgColor: 0xbfd0e2,
      fogColor: 0xb7c9dc,
      fogDensity: 0.00048,
      keyColor: 0xffecc8,
      keyIntensity: 3.12,
      keyOffset: [-18, 24, 15],
      hemiSky: 0x66a8f8,
      hemiGround: 0x5c3724,
      hemiIntensity: 0.66,
      fillColor: 0x74a4ea,
      fillIntensity: 0.34,
      fillOffset: [18, 9, 10],
      rimColor: 0xffc894,
      rimIntensity: 0.78,
      rimOffset: [14, 13, -24],
      envFamily: 'warmSun',
      envIntensity: 0.58,
      exposure: 0.94,
      shaftColor: 0xffebc2,
      shaftOpacity: 0.022,
      haloColor: 0xffdfa8,
      haloOpacity: 0.038,
      dustColor: 0xfff0d0,
      dustOpacity: 0.18,
    },
    ret: {
      bgColor: 0xb88668,
      fogColor: 0xa87860,
      fogDensity: 0.00072,
      keyColor: 0xffb670,
      keyIntensity: 2.98,
      keyOffset: [-21, 16, 13],
      hemiSky: 0x6c7cd0,
      hemiGround: 0x4b281a,
      hemiIntensity: 0.62,
      fillColor: 0x5c7cd4,
      fillIntensity: 0.38,
      fillOffset: [18, 8, 12],
      rimColor: 0xff804c,
      rimIntensity: 0.98,
      rimOffset: [14, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.56,
      exposure: 0.93,
      shaftColor: 0xffc088,
      shaftOpacity: 0.032,
      haloColor: 0xffa86a,
      haloOpacity: 0.055,
      dustColor: 0xffd8aa,
      dustOpacity: 0.22,
    },
  },
  living: {
    out: {
      bgColor: 0xbed0e2,
      fogColor: 0xb6c8dc,
      fogDensity: 0.00048,
      keyColor: 0xffedca,
      keyIntensity: 3.08,
      keyOffset: [-19, 23, 15],
      hemiSky: 0x68aaf8,
      hemiGround: 0x5c3926,
      hemiIntensity: 0.66,
      fillColor: 0x76a6ea,
      fillIntensity: 0.34,
      fillOffset: [18, 10, 10],
      rimColor: 0xffcc98,
      rimIntensity: 0.76,
      rimOffset: [12, 12, -24],
      envFamily: 'warmSun',
      envIntensity: 0.58,
      exposure: 0.95,
      shaftColor: 0xffebc4,
      shaftOpacity: 0.022,
      haloColor: 0xffe0ac,
      haloOpacity: 0.038,
      dustColor: 0xfff0d2,
      dustOpacity: 0.18,
    },
    ret: {
      bgColor: 0xb58366,
      fogColor: 0xa6765e,
      fogDensity: 0.00072,
      keyColor: 0xffb874,
      keyIntensity: 2.95,
      keyOffset: [-21, 15, 13],
      hemiSky: 0x6e7ed2,
      hemiGround: 0x49281a,
      hemiIntensity: 0.6,
      fillColor: 0x5c7cd4,
      fillIntensity: 0.36,
      fillOffset: [18, 9, 12],
      rimColor: 0xff8250,
      rimIntensity: 0.96,
      rimOffset: [12, 10, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.56,
      exposure: 0.93,
      shaftColor: 0xffc28a,
      shaftOpacity: 0.032,
      haloColor: 0xffaa6c,
      haloOpacity: 0.055,
      dustColor: 0xffdaac,
      dustOpacity: 0.22,
    },
  },
  classic: {
    out: {
      bgColor: 0xbfd0e2,
      fogColor: 0xb7c9dc,
      fogDensity: 0.00048,
      keyColor: 0xffecc8,
      keyIntensity: 3.1,
      keyOffset: [-18, 24, 15],
      hemiSky: 0x66a8f8,
      hemiGround: 0x5c3724,
      hemiIntensity: 0.66,
      fillColor: 0x74a4ea,
      fillIntensity: 0.34,
      fillOffset: [18, 9, 10],
      rimColor: 0xffc894,
      rimIntensity: 0.76,
      rimOffset: [14, 13, -24],
      envFamily: 'warmSun',
      envIntensity: 0.58,
      exposure: 0.94,
      shaftColor: 0xffebc2,
      shaftOpacity: 0.022,
      haloColor: 0xffdfa8,
      haloOpacity: 0.038,
      dustColor: 0xfff0d0,
      dustOpacity: 0.18,
    },
    ret: {
      bgColor: 0xb88668,
      fogColor: 0xa87860,
      fogDensity: 0.00072,
      keyColor: 0xffb670,
      keyIntensity: 2.96,
      keyOffset: [-21, 16, 13],
      hemiSky: 0x6c7cd0,
      hemiGround: 0x4b281a,
      hemiIntensity: 0.62,
      fillColor: 0x5c7cd4,
      fillIntensity: 0.38,
      fillOffset: [18, 8, 12],
      rimColor: 0xff804c,
      rimIntensity: 0.98,
      rimOffset: [14, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.56,
      exposure: 0.93,
      shaftColor: 0xffc088,
      shaftOpacity: 0.032,
      haloColor: 0xffa86a,
      haloOpacity: 0.055,
      dustColor: 0xffd8aa,
      dustOpacity: 0.22,
    },
  },
  kitchen2: {
    out: {
      bgColor: 0xbfd0e2,
      fogColor: 0xb7c9dc,
      fogDensity: 0.00048,
      keyColor: 0xffedca,
      keyIntensity: 3.1,
      keyOffset: [-18, 25, 15],
      hemiSky: 0x68aaf8,
      hemiGround: 0x5c3724,
      hemiIntensity: 0.66,
      fillColor: 0x76a6ea,
      fillIntensity: 0.34,
      fillOffset: [18, 9, 10],
      rimColor: 0xffca96,
      rimIntensity: 0.78,
      rimOffset: [14, 13, -24],
      envFamily: 'warmSun',
      envIntensity: 0.6,
      exposure: 0.94,
      shaftColor: 0xffebc4,
      shaftOpacity: 0.022,
      haloColor: 0xffe0ac,
      haloOpacity: 0.038,
      dustColor: 0xfff0d2,
      dustOpacity: 0.18,
    },
    ret: {
      bgColor: 0xb78568,
      fogColor: 0xa7775f,
      fogDensity: 0.00072,
      keyColor: 0xffb874,
      keyIntensity: 2.96,
      keyOffset: [-21, 16, 13],
      hemiSky: 0x6c7cd0,
      hemiGround: 0x4b281a,
      hemiIntensity: 0.62,
      fillColor: 0x5c7cd4,
      fillIntensity: 0.38,
      fillOffset: [18, 8, 12],
      rimColor: 0xff804c,
      rimIntensity: 0.98,
      rimOffset: [14, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.58,
      exposure: 0.93,
      shaftColor: 0xffc28a,
      shaftOpacity: 0.032,
      haloColor: 0xffaa6c,
      haloOpacity: 0.055,
      dustColor: 0xffdaac,
      dustOpacity: 0.22,
    },
  },
  attic: {
    out: {
      bgColor: 0x5c4736,
      fogColor: 0x543f2f,
      fogDensity: 0.0088,
      keyColor: 0xffe0a3,
      keyIntensity: 2.55,
      keyOffset: [-16, 22, 12],
      hemiSky: 0xd4b690,
      hemiGround: 0x3b2618,
      hemiIntensity: 0.72,
      fillColor: 0x8ea4c9,
      fillIntensity: 0.45,
      fillOffset: [16, 8, 10],
      rimColor: 0xffc97d,
      rimIntensity: 0.9,
      rimOffset: [12, 12, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.88,
      exposure: 1.12,
      shaftColor: 0xffdc96,
      shaftOpacity: 0.11,
      haloColor: 0xffcb7a,
      haloOpacity: 0.3,
      dustColor: 0xffe9b5,
      dustOpacity: 0.55,
    },
    ret: {
      bgColor: 0x432b22,
      fogColor: 0x3c251d,
      fogDensity: 0.01,
      keyColor: 0xffba78,
      keyIntensity: 2.35,
      keyOffset: [-18, 16, 12],
      hemiSky: 0xc2987c,
      hemiGround: 0x2b1710,
      hemiIntensity: 0.68,
      fillColor: 0x7d96c4,
      fillIntensity: 0.48,
      fillOffset: [16, 8, 10],
      rimColor: 0xff9254,
      rimIntensity: 1.02,
      rimOffset: [12, 10, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.82,
      exposure: 1.14,
      shaftColor: 0xffc07a,
      shaftOpacity: 0.11,
      haloColor: 0xffa860,
      haloOpacity: 0.32,
      dustColor: 0xffd7a0,
      dustOpacity: 0.55,
    },
  },
  kids: {
    out: {
      bgColor: 0xf7e3c8,
      fogColor: 0xf5e0c4,
      fogDensity: 0.0064,
      keyColor: 0xfff5de,
      keyIntensity: 2.32,
      keyOffset: [-16, 26, 16],
      hemiSky: 0xdef2ff,
      hemiGround: 0xb5865a,
      hemiIntensity: 0.92,
      fillColor: 0xffe2d6,
      fillIntensity: 0.54,
      fillOffset: [18, 10, 12],
      rimColor: 0xb5e0ff,
      rimIntensity: 0.72,
      rimOffset: [14, 13, -24],
      envFamily: 'warmSun',
      envIntensity: 1.0,
      exposure: 1.03,
      shaftColor: 0xfff4d4,
      shaftOpacity: 0.072,
      haloColor: 0xffedc4,
      haloOpacity: 0.22,
      dustColor: 0xfff6d8,
      dustOpacity: 0.38,
    },
    ret: {
      bgColor: 0xe9bfa0,
      fogColor: 0xe2b390,
      fogDensity: 0.0074,
      keyColor: 0xffca96,
      keyIntensity: 2.15,
      keyOffset: [-19, 17, 14],
      hemiSky: 0xffd9c4,
      hemiGround: 0x8a5438,
      hemiIntensity: 0.8,
      fillColor: 0xa8c2f0,
      fillIntensity: 0.5,
      fillOffset: [18, 9, 12],
      rimColor: 0xffa67a,
      rimIntensity: 0.9,
      rimOffset: [14, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.94,
      exposure: 1.03,
      shaftColor: 0xffcf9c,
      shaftOpacity: 0.088,
      haloColor: 0xffbe8a,
      haloOpacity: 0.28,
      dustColor: 0xffdfbc,
      dustOpacity: 0.42,
    },
  },
  storage: {
    out: {
      bgColor: 0x434b52,
      fogColor: 0x3b434a,
      fogDensity: 0.0082,
      keyColor: 0xedf2f5,
      keyIntensity: 2.5,
      keyOffset: [-14, 24, 12],
      hemiSky: 0xbacbd6,
      hemiGround: 0x3e444a,
      hemiIntensity: 0.78,
      fillColor: 0x8ca9bd,
      fillIntensity: 0.5,
      fillOffset: [16, 8, 10],
      rimColor: 0xd0e8f5,
      rimIntensity: 0.86,
      rimOffset: [12, 12, -22],
      envFamily: 'coolCrisp',
      envIntensity: 0.92,
      exposure: 1.12,
      shaftColor: 0xdcebf5,
      shaftOpacity: 0.068,
      haloColor: 0xcbe0ed,
      haloOpacity: 0.22,
      dustColor: 0xdce6ed,
      dustOpacity: 0.44,
    },
    ret: {
      bgColor: 0x362423,
      fogColor: 0x30201f,
      fogDensity: 0.0094,
      keyColor: 0xffcfad,
      keyIntensity: 2.25,
      keyOffset: [-18, 18, 12],
      hemiSky: 0xc9a8a0,
      hemiGround: 0x33201e,
      hemiIntensity: 0.72,
      fillColor: 0x7c9dc2,
      fillIntensity: 0.5,
      fillOffset: [16, 8, 10],
      rimColor: 0xff926b,
      rimIntensity: 0.96,
      rimOffset: [12, 10, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.86,
      exposure: 1.14,
      shaftColor: 0xffc6a3,
      shaftOpacity: 0.08,
      haloColor: 0xffaa85,
      haloOpacity: 0.26,
      dustColor: 0xffd5c0,
      dustOpacity: 0.46,
    },
  },
  matsuri: {
    out: {
      bgColor: 0x1e2240,
      fogColor: 0x1b1e38,
      fogDensity: 0.0062,
      keyColor: 0xffcf88,
      keyIntensity: 2.4,
      keyOffset: [-16, 20, 14],
      hemiSky: 0x4d5ea3,
      hemiGround: 0x6b3e24,
      hemiIntensity: 0.78,
      fillColor: 0xffa65c,
      fillIntensity: 0.55,
      fillOffset: [16, 8, 10],
      rimColor: 0x78aaff,
      rimIntensity: 0.95,
      rimOffset: [14, 12, -22],
      envFamily: 'nightNeon',
      envIntensity: 0.95,
      exposure: 1.14,
      shaftColor: 0xffc573,
      shaftOpacity: 0.06,
      haloColor: 0xffb35c,
      haloOpacity: 0.28,
      dustColor: 0xffd996,
      dustOpacity: 0.48,
    },
    ret: {
      bgColor: 0x261a32,
      fogColor: 0x22152c,
      fogDensity: 0.0072,
      keyColor: 0xffb66b,
      keyIntensity: 2.25,
      keyOffset: [-18, 17, 14],
      hemiSky: 0x6e478c,
      hemiGround: 0x5c2e1c,
      hemiIntensity: 0.76,
      fillColor: 0xff8d52,
      fillIntensity: 0.54,
      fillOffset: [16, 8, 10],
      rimColor: 0x80a8ff,
      rimIntensity: 1.0,
      rimOffset: [14, 10, -22],
      envFamily: 'nightNeon',
      envIntensity: 0.96,
      exposure: 1.15,
      shaftColor: 0xffb570,
      shaftOpacity: 0.068,
      haloColor: 0xff9d54,
      haloOpacity: 0.3,
      dustColor: 0xffcf8f,
      dustOpacity: 0.5,
    },
  },
  bathroom: {
    out: {
      bgColor: 0xdff2f2,
      fogColor: 0xd8eded,
      fogDensity: 0.006,
      keyColor: 0xfaffff,
      keyIntensity: 2.22,
      keyOffset: [-14, 26, 16],
      hemiSky: 0xebffff,
      hemiGround: 0x7e9da3,
      hemiIntensity: 0.94,
      fillColor: 0xc2e8ed,
      fillIntensity: 0.62,
      fillOffset: [18, 10, 12],
      rimColor: 0xd1f5ff,
      rimIntensity: 0.72,
      rimOffset: [14, 13, -24],
      envFamily: 'coolCrisp',
      envIntensity: 1.05,
      exposure: 0.99,
      shaftColor: 0xe6fbff,
      shaftOpacity: 0.06,
      haloColor: 0xdff7fa,
      haloOpacity: 0.2,
      dustColor: 0xebfafa,
      dustOpacity: 0.34,
    },
    ret: {
      bgColor: 0xbfd4dc,
      fogColor: 0xb6ccd6,
      fogDensity: 0.0068,
      keyColor: 0xe4f0f7,
      keyIntensity: 2.05,
      keyOffset: [-17, 19, 14],
      hemiSky: 0xd4e8f2,
      hemiGround: 0x627c85,
      hemiIntensity: 0.85,
      fillColor: 0x9ec9d9,
      fillIntensity: 0.56,
      fillOffset: [18, 9, 12],
      rimColor: 0xb2e1f5,
      rimIntensity: 0.84,
      rimOffset: [14, 11, -24],
      envFamily: 'coolCrisp',
      envIntensity: 1.0,
      exposure: 1.01,
      shaftColor: 0xd6f0fa,
      shaftOpacity: 0.065,
      haloColor: 0xc8e7f2,
      haloOpacity: 0.24,
      dustColor: 0xe2f3f7,
      dustOpacity: 0.38,
    },
  },
  graveyard: {
    out: {
      bgColor: 0x161224,
      fogColor: 0x181329,
      fogDensity: 0.0082,
      keyColor: 0xbfd2f5,
      keyIntensity: 2.25,
      keyOffset: [-18, 22, 12],
      hemiSky: 0x4b5685,
      hemiGround: 0x261f33,
      hemiIntensity: 0.72,
      fillColor: 0x806ba3,
      fillIntensity: 0.48,
      fillOffset: [16, 8, 10],
      rimColor: 0x9cc0ff,
      rimIntensity: 1.05,
      rimOffset: [12, 12, -22],
      envFamily: 'spookyNight',
      envIntensity: 0.9,
      exposure: 1.18,
      shaftColor: 0x9fb8eb,
      shaftOpacity: 0.075,
      haloColor: 0xb4cbf5,
      haloOpacity: 0.32,
      dustColor: 0xc4d4f7,
      dustOpacity: 0.42,
    },
    ret: {
      bgColor: 0x220e1e,
      fogColor: 0x240f21,
      fogDensity: 0.009,
      keyColor: 0xdfa6dc,
      keyIntensity: 2.15,
      keyOffset: [-18, 18, 12],
      hemiSky: 0x6b3e6e,
      hemiGround: 0x2b1224,
      hemiIntensity: 0.7,
      fillColor: 0x7087c2,
      fillIntensity: 0.5,
      fillOffset: [16, 8, 10],
      rimColor: 0xff8fc7,
      rimIntensity: 1.06,
      rimOffset: [12, 10, -22],
      envFamily: 'spookyNight',
      envIntensity: 0.92,
      exposure: 1.18,
      shaftColor: 0xd999d6,
      shaftOpacity: 0.075,
      haloColor: 0xd98cc9,
      haloOpacity: 0.3,
      dustColor: 0xebbde8,
      dustOpacity: 0.46,
    },
  },
  supermarket: {
    out: {
      bgColor: 0xeef4f8,
      fogColor: 0xe9f0f5,
      fogDensity: 0.0048,
      keyColor: 0xffffff,
      keyIntensity: 2.25,
      keyOffset: [-12, 28, 16],
      hemiSky: 0xf4f9ff,
      hemiGround: 0x9fa8b0,
      hemiIntensity: 0.95,
      fillColor: 0xdfeef7,
      fillIntensity: 0.64,
      fillOffset: [16, 12, 12],
      rimColor: 0xe6f2ff,
      rimIntensity: 0.68,
      rimOffset: [14, 14, -22],
      envFamily: 'coolCrisp',
      envIntensity: 1.06,
      exposure: 0.98,
      shaftColor: 0xf0f7ff,
      shaftOpacity: 0.045,
      haloColor: 0xf2f8ff,
      haloOpacity: 0.16,
      dustColor: 0xf2f7fc,
      dustOpacity: 0.28,
    },
    ret: {
      bgColor: 0xdce2ea,
      fogColor: 0xd4dbe5,
      fogDensity: 0.0056,
      keyColor: 0xffefe0,
      keyIntensity: 2.1,
      keyOffset: [-16, 20, 14],
      hemiSky: 0xe6ecf5,
      hemiGround: 0x878d99,
      hemiIntensity: 0.88,
      fillColor: 0xc2d5e8,
      fillIntensity: 0.56,
      fillOffset: [16, 10, 12],
      rimColor: 0xffc899,
      rimIntensity: 0.8,
      rimOffset: [14, 12, -22],
      envFamily: 'coolCrisp',
      envIntensity: 1.0,
      exposure: 1.0,
      shaftColor: 0xffebd6,
      shaftOpacity: 0.055,
      haloColor: 0xffe0c4,
      haloOpacity: 0.2,
      dustColor: 0xfff0e0,
      dustOpacity: 0.34,
    },
  },
  amusement: {
    out: {
      bgColor: 0x2f3b6e,
      fogColor: 0x2b3666,
      fogDensity: 0.0052,
      keyColor: 0xffe5b8,
      keyIntensity: 2.35,
      keyOffset: [-16, 22, 14],
      hemiSky: 0x708ad4,
      hemiGround: 0x633b66,
      hemiIntensity: 0.82,
      fillColor: 0xff9ec7,
      fillIntensity: 0.52,
      fillOffset: [16, 9, 10],
      rimColor: 0x7ce4ff,
      rimIntensity: 0.98,
      rimOffset: [14, 12, -22],
      envFamily: 'nightNeon',
      envIntensity: 1.02,
      exposure: 1.1,
      shaftColor: 0xffdfa8,
      shaftOpacity: 0.055,
      haloColor: 0xffcb99,
      haloOpacity: 0.26,
      dustColor: 0xffe6ba,
      dustOpacity: 0.42,
    },
    ret: {
      bgColor: 0x3d2247,
      fogColor: 0x381e42,
      fogDensity: 0.006,
      keyColor: 0xffc494,
      keyIntensity: 2.2,
      keyOffset: [-18, 18, 14],
      hemiSky: 0x995ca8,
      hemiGround: 0x4f2440,
      hemiIntensity: 0.78,
      fillColor: 0x7ab4ff,
      fillIntensity: 0.54,
      fillOffset: [16, 9, 10],
      rimColor: 0xff85c0,
      rimIntensity: 1.02,
      rimOffset: [14, 11, -22],
      envFamily: 'nightNeon',
      envIntensity: 1.02,
      exposure: 1.12,
      shaftColor: 0xffc299,
      shaftOpacity: 0.062,
      haloColor: 0xff9ec7,
      haloOpacity: 0.28,
      dustColor: 0xffd2b8,
      dustOpacity: 0.44,
    },
  },
  f1: {
    out: {
      bgColor: 0x1b243b,
      fogColor: 0x1a2238,
      fogDensity: 0.005,
      keyColor: 0xf0f6ff,
      keyIntensity: 2.55,
      keyOffset: [-14, 24, 16],
      hemiSky: 0x5c75b0,
      hemiGround: 0x2a2f3d,
      hemiIntensity: 0.78,
      fillColor: 0x82b3ff,
      fillIntensity: 0.56,
      fillOffset: [16, 9, 10],
      rimColor: 0xffa66b,
      rimIntensity: 0.96,
      rimOffset: [14, 12, -22],
      envFamily: 'nightNeon',
      envIntensity: 1.12,
      exposure: 1.12,
      shaftColor: 0xd4e6ff,
      shaftOpacity: 0.055,
      haloColor: 0xbfd8ff,
      haloOpacity: 0.24,
      dustColor: 0xdceaff,
      dustOpacity: 0.36,
    },
    ret: {
      bgColor: 0x1f1930,
      fogColor: 0x1b162b,
      fogDensity: 0.0058,
      keyColor: 0xd8e6ff,
      keyIntensity: 2.38,
      keyOffset: [-16, 20, 14],
      hemiSky: 0x625799,
      hemiGround: 0x2c2036,
      hemiIntensity: 0.76,
      fillColor: 0xff8f6e,
      fillIntensity: 0.52,
      fillOffset: [16, 9, 10],
      rimColor: 0x7ab8ff,
      rimIntensity: 1.0,
      rimOffset: [14, 11, -22],
      envFamily: 'nightNeon',
      envIntensity: 1.12,
      exposure: 1.14,
      shaftColor: 0xc2d8ff,
      shaftOpacity: 0.06,
      haloColor: 0xaac4ff,
      haloOpacity: 0.26,
      dustColor: 0xcfe0ff,
      dustOpacity: 0.38,
    },
  },
  ice: {
    out: {
      bgColor: 0xc2e6fa,
      fogColor: 0xbae0f7,
      fogDensity: 0.0058,
      keyColor: 0xf2fbff,
      keyIntensity: 2.25,
      keyOffset: [-16, 24, 16],
      hemiSky: 0xe3f6ff,
      hemiGround: 0x6ba8d1,
      hemiIntensity: 0.92,
      fillColor: 0x9cd3f5,
      fillIntensity: 0.6,
      fillOffset: [18, 10, 12],
      rimColor: 0xffffff,
      rimIntensity: 0.88,
      rimOffset: [14, 13, -24],
      envFamily: 'arcticIce',
      envIntensity: 1.12,
      exposure: 0.99,
      shaftColor: 0xdbf4ff,
      shaftOpacity: 0.072,
      haloColor: 0xe0f6ff,
      haloOpacity: 0.26,
      dustColor: 0xe8f8ff,
      dustOpacity: 0.44,
    },
    ret: {
      bgColor: 0x6f8db5,
      fogColor: 0x6683ab,
      fogDensity: 0.0068,
      keyColor: 0xc2def7,
      keyIntensity: 2.15,
      keyOffset: [-18, 18, 14],
      hemiSky: 0x8fb6db,
      hemiGround: 0x3b587d,
      hemiIntensity: 0.84,
      fillColor: 0x86c4f0,
      fillIntensity: 0.54,
      fillOffset: [18, 9, 12],
      rimColor: 0xa6e8ff,
      rimIntensity: 0.96,
      rimOffset: [14, 11, -24],
      envFamily: 'arcticIce',
      envIntensity: 1.06,
      exposure: 1.06,
      shaftColor: 0xb0dbff,
      shaftOpacity: 0.082,
      haloColor: 0xb8d9fa,
      haloOpacity: 0.3,
      dustColor: 0xd4ecff,
      dustOpacity: 0.48,
    },
  },
  jungle: {
    out: {
      bgColor: 0x3b6e44,
      fogColor: 0x396941,
      fogDensity: 0.0072,
      keyColor: 0xfff0c2,
      keyIntensity: 2.48,
      keyOffset: [-16, 26, 14],
      hemiSky: 0xc9ebba,
      hemiGround: 0x3b4d24,
      hemiIntensity: 0.84,
      fillColor: 0x88bf8e,
      fillIntensity: 0.54,
      fillOffset: [18, 9, 10],
      rimColor: 0xd4f08e,
      rimIntensity: 0.88,
      rimOffset: [14, 12, -22],
      envFamily: 'forestMist',
      envIntensity: 0.96,
      exposure: 1.08,
      shaftColor: 0xfff0a8,
      shaftOpacity: 0.095,
      haloColor: 0xffe494,
      haloOpacity: 0.28,
      dustColor: 0xeeffc4,
      dustOpacity: 0.46,
    },
    ret: {
      bgColor: 0x2c4727,
      fogColor: 0x284023,
      fogDensity: 0.0082,
      keyColor: 0xffd196,
      keyIntensity: 2.28,
      keyOffset: [-18, 17, 14],
      hemiSky: 0x9ec48e,
      hemiGround: 0x2e3319,
      hemiIntensity: 0.78,
      fillColor: 0x6ba68a,
      fillIntensity: 0.5,
      fillOffset: [18, 8, 12],
      rimColor: 0xffb366,
      rimIntensity: 0.96,
      rimOffset: [14, 11, -22],
      envFamily: 'forestMist',
      envIntensity: 0.9,
      exposure: 1.1,
      shaftColor: 0xffcf88,
      shaftOpacity: 0.095,
      haloColor: 0xffb86b,
      haloOpacity: 0.3,
      dustColor: 0xffe6a6,
      dustOpacity: 0.48,
    },
  },
  oldhouse: {
    out: {
      bgColor: 0x262129,
      fogColor: 0x231e26,
      fogDensity: 0.0082,
      keyColor: 0xcbd5f0,
      keyIntensity: 2.15,
      keyOffset: [-17, 22, 12],
      hemiSky: 0x6d688a,
      hemiGround: 0x332620,
      hemiIntensity: 0.74,
      fillColor: 0x9183b0,
      fillIntensity: 0.46,
      fillOffset: [16, 8, 10],
      rimColor: 0xaec4f5,
      rimIntensity: 0.98,
      rimOffset: [12, 12, -22],
      envFamily: 'spookyNight',
      envIntensity: 0.88,
      exposure: 1.16,
      shaftColor: 0xb0bfe8,
      shaftOpacity: 0.075,
      haloColor: 0xb8c7ed,
      haloOpacity: 0.28,
      dustColor: 0xd0d6ed,
      dustOpacity: 0.46,
    },
    ret: {
      bgColor: 0x1d1424,
      fogColor: 0x1a1221,
      fogDensity: 0.0092,
      keyColor: 0xc2a6e6,
      keyIntensity: 2.08,
      keyOffset: [-18, 18, 12],
      hemiSky: 0x685085,
      hemiGround: 0x291c24,
      hemiIntensity: 0.72,
      fillColor: 0x7b88bd,
      fillIntensity: 0.48,
      fillOffset: [16, 8, 10],
      rimColor: 0xd699ff,
      rimIntensity: 1.02,
      rimOffset: [12, 10, -22],
      envFamily: 'spookyNight',
      envIntensity: 0.88,
      exposure: 1.18,
      shaftColor: 0xbfa3eb,
      shaftOpacity: 0.08,
      haloColor: 0xc29ee8,
      haloOpacity: 0.3,
      dustColor: 0xd8c4f2,
      dustOpacity: 0.48,
    },
  },
  ofuro: {
    out: {
      bgColor: 0xd9e9e7,
      fogColor: 0xd2e3e1,
      fogDensity: 0.007,
      keyColor: 0xfff5e0,
      keyIntensity: 2.24,
      keyOffset: [-16, 24, 16],
      hemiSky: 0xe3f5f2,
      hemiGround: 0x8a7d68,
      hemiIntensity: 0.9,
      fillColor: 0xc5e3e0,
      fillIntensity: 0.6,
      fillOffset: [18, 10, 12],
      rimColor: 0xfff0d1,
      rimIntensity: 0.74,
      rimOffset: [14, 13, -24],
      envFamily: 'coolCrisp',
      envIntensity: 0.98,
      exposure: 1.01,
      shaftColor: 0xf2f7eb,
      shaftOpacity: 0.078,
      haloColor: 0xfff0d4,
      haloOpacity: 0.24,
      dustColor: 0xf0faf8,
      dustOpacity: 0.4,
    },
    ret: {
      bgColor: 0xb7cac9,
      fogColor: 0xafc2c2,
      fogDensity: 0.0078,
      keyColor: 0xe8f0ec,
      keyIntensity: 2.08,
      keyOffset: [-18, 18, 14],
      hemiSky: 0xcce0de,
      hemiGround: 0x6b6054,
      hemiIntensity: 0.84,
      fillColor: 0xa4c9c7,
      fillIntensity: 0.56,
      fillOffset: [18, 9, 12],
      rimColor: 0xffd9a8,
      rimIntensity: 0.82,
      rimOffset: [14, 11, -24],
      envFamily: 'coolCrisp',
      envIntensity: 0.96,
      exposure: 1.03,
      shaftColor: 0xe0f0eb,
      shaftOpacity: 0.08,
      haloColor: 0xdcebe6,
      haloOpacity: 0.26,
      dustColor: 0xe6f5f2,
      dustOpacity: 0.42,
    },
  },
  closet: {
    out: {
      bgColor: 0x47362a,
      fogColor: 0x403025,
      fogDensity: 0.0072,
      keyColor: 0xffe2b5,
      keyIntensity: 2.38,
      keyOffset: [-15, 22, 12],
      hemiSky: 0xcfb294,
      hemiGround: 0x3b271b,
      hemiIntensity: 0.78,
      fillColor: 0x99abc9,
      fillIntensity: 0.46,
      fillOffset: [16, 8, 10],
      rimColor: 0xffcc8f,
      rimIntensity: 0.9,
      rimOffset: [12, 12, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.9,
      exposure: 1.12,
      shaftColor: 0xffdc9e,
      shaftOpacity: 0.092,
      haloColor: 0xffc885,
      haloOpacity: 0.28,
      dustColor: 0xffe8bd,
      dustOpacity: 0.5,
    },
    ret: {
      bgColor: 0x34241e,
      fogColor: 0x2e1f1a,
      fogDensity: 0.0082,
      keyColor: 0xffc691,
      keyIntensity: 2.2,
      keyOffset: [-17, 17, 12],
      hemiSky: 0xbd947b,
      hemiGround: 0x291812,
      hemiIntensity: 0.72,
      fillColor: 0x8096bd,
      fillIntensity: 0.48,
      fillOffset: [16, 8, 10],
      rimColor: 0xff9a61,
      rimIntensity: 1.0,
      rimOffset: [12, 10, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.85,
      exposure: 1.14,
      shaftColor: 0xffc48f,
      shaftOpacity: 0.095,
      haloColor: 0xffad70,
      haloOpacity: 0.3,
      dustColor: 0xffd9ab,
      dustOpacity: 0.52,
    },
  },
  toyroom: {
    out: {
      bgColor: 0xfbe7cf,
      fogColor: 0xf7dfc4,
      fogDensity: 0.0058,
      keyColor: 0xfff6e0,
      keyIntensity: 2.38,
      keyOffset: [-15, 27, 16],
      hemiSky: 0xe3f4ff,
      hemiGround: 0xc28a59,
      hemiIntensity: 0.94,
      fillColor: 0xffe0cf,
      fillIntensity: 0.58,
      fillOffset: [18, 11, 12],
      rimColor: 0x99d9ff,
      rimIntensity: 0.78,
      rimOffset: [14, 14, -24],
      envFamily: 'warmSun',
      envIntensity: 1.04,
      exposure: 1.02,
      shaftColor: 0xfff2cf,
      shaftOpacity: 0.075,
      haloColor: 0xffebbf,
      haloOpacity: 0.24,
      dustColor: 0xfff5d4,
      dustOpacity: 0.36,
    },
    ret: {
      bgColor: 0xebc09a,
      fogColor: 0xe3b38b,
      fogDensity: 0.0068,
      keyColor: 0xffc88a,
      keyIntensity: 2.18,
      keyOffset: [-18, 18, 14],
      hemiSky: 0xffd9bd,
      hemiGround: 0x8a5130,
      hemiIntensity: 0.82,
      fillColor: 0xa4bff0,
      fillIntensity: 0.52,
      fillOffset: [18, 9, 12],
      rimColor: 0xff9b66,
      rimIntensity: 0.92,
      rimOffset: [14, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.96,
      exposure: 1.03,
      shaftColor: 0xffcf94,
      shaftOpacity: 0.09,
      haloColor: 0xffbd80,
      haloOpacity: 0.3,
      dustColor: 0xffdfbd,
      dustOpacity: 0.42,
    },
  },
  bookshelf: {
    out: {
      bgColor: 0x3e2f24,
      fogColor: 0x37291f,
      fogDensity: 0.0074,
      keyColor: 0xffe3b0,
      keyIntensity: 2.48,
      keyOffset: [-14, 24, 12],
      hemiSky: 0xd6b892,
      hemiGround: 0x332014,
      hemiIntensity: 0.76,
      fillColor: 0x8fa8cc,
      fillIntensity: 0.48,
      fillOffset: [16, 9, 10],
      rimColor: 0xffcc82,
      rimIntensity: 0.92,
      rimOffset: [12, 13, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.9,
      exposure: 1.13,
      shaftColor: 0xffdf9e,
      shaftOpacity: 0.105,
      haloColor: 0xffcb78,
      haloOpacity: 0.3,
      dustColor: 0xffecc0,
      dustOpacity: 0.54,
    },
    ret: {
      bgColor: 0x2e1f19,
      fogColor: 0x281b15,
      fogDensity: 0.0086,
      keyColor: 0xffb878,
      keyIntensity: 2.28,
      keyOffset: [-17, 17, 12],
      hemiSky: 0xc29378,
      hemiGround: 0x24140e,
      hemiIntensity: 0.7,
      fillColor: 0x7c92bd,
      fillIntensity: 0.48,
      fillOffset: [16, 8, 10],
      rimColor: 0xff8f52,
      rimIntensity: 1.02,
      rimOffset: [12, 11, -22],
      envFamily: 'amberCozy',
      envIntensity: 0.84,
      exposure: 1.15,
      shaftColor: 0xffc07a,
      shaftOpacity: 0.108,
      haloColor: 0xffa65e,
      haloOpacity: 0.32,
      dustColor: 0xffd7a2,
      dustOpacity: 0.54,
    },
  },
  walkincloset: {
    out: {
      bgColor: 0x4c3d35,
      fogColor: 0x44362f,
      fogDensity: 0.0068,
      keyColor: 0xfff0d4,
      keyIntensity: 2.42,
      keyOffset: [-14, 26, 14],
      hemiSky: 0xe6d6c3,
      hemiGround: 0x3f2e24,
      hemiIntensity: 0.82,
      fillColor: 0xb0c2d9,
      fillIntensity: 0.52,
      fillOffset: [18, 10, 12],
      rimColor: 0xffd6a6,
      rimIntensity: 0.92,
      rimOffset: [12, 14, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.98,
      exposure: 1.09,
      shaftColor: 0xffe8bd,
      shaftOpacity: 0.088,
      haloColor: 0xffd89e,
      haloOpacity: 0.28,
      dustColor: 0xfff0d4,
      dustOpacity: 0.46,
    },
    ret: {
      bgColor: 0x382824,
      fogColor: 0x31221e,
      fogDensity: 0.0078,
      keyColor: 0xffc99e,
      keyIntensity: 2.25,
      keyOffset: [-17, 19, 14],
      hemiSky: 0xcfa596,
      hemiGround: 0x2b1b17,
      hemiIntensity: 0.74,
      fillColor: 0x8ea4c9,
      fillIntensity: 0.5,
      fillOffset: [18, 9, 12],
      rimColor: 0xff9a6e,
      rimIntensity: 1.0,
      rimOffset: [12, 11, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.9,
      exposure: 1.12,
      shaftColor: 0xffc99e,
      shaftOpacity: 0.092,
      haloColor: 0xffb285,
      haloOpacity: 0.3,
      dustColor: 0xffdfbd,
      dustOpacity: 0.48,
    },
  },
  garden: {
    out: {
      bgColor: 0xd8f0d8,
      fogColor: 0xcbe8cc,
      fogDensity: 0.0056,
      keyColor: 0xfff5d4,
      keyIntensity: 2.55,
      keyOffset: [-16, 26, 15],
      hemiSky: 0xdff5ff,
      hemiGround: 0x5c7d42,
      hemiIntensity: 0.96,
      fillColor: 0xcff2d9,
      fillIntensity: 0.62,
      fillOffset: [18, 10, 10],
      rimColor: 0xffe69c,
      rimIntensity: 0.82,
      rimOffset: [12, 13, -24],
      envFamily: 'forestMist',
      envIntensity: 1.0,
      exposure: 1.05,
      shaftColor: 0xfff3b8,
      shaftOpacity: 0.09,
      haloColor: 0xfff2ba,
      haloOpacity: 0.34,
      dustColor: 0xfff7c2,
      dustOpacity: 0.5,
    },
    ret: {
      bgColor: 0xdcc098,
      fogColor: 0xd0b084,
      fogDensity: 0.0068,
      keyColor: 0xffc685,
      keyIntensity: 2.25,
      keyOffset: [-20, 17, 14],
      hemiSky: 0xffdfb8,
      hemiGround: 0x52452b,
      hemiIntensity: 0.8,
      fillColor: 0x9fc9b0,
      fillIntensity: 0.5,
      fillOffset: [18, 9, 12],
      rimColor: 0xff9d5c,
      rimIntensity: 0.96,
      rimOffset: [12, 10, -24],
      envFamily: 'amberCozy',
      envIntensity: 0.92,
      exposure: 1.04,
      shaftColor: 0xffcb8c,
      shaftOpacity: 0.1,
      haloColor: 0xffba73,
      haloOpacity: 0.36,
      dustColor: 0xffe4aa,
      dustOpacity: 0.52,
    },
  },
  aquarium: {
    out: {
      bgColor: 0x103c5c,
      fogColor: 0x13476b,
      fogDensity: 0.0066,
      keyColor: 0x9deeff,
      keyIntensity: 2.45,
      keyOffset: [-12, 28, 12],
      hemiSky: 0x72d8ff,
      hemiGround: 0x113652,
      hemiIntensity: 1.08,
      fillColor: 0x45b6e5,
      fillIntensity: 0.72,
      fillOffset: [18, 9, 10],
      rimColor: 0x8ef7eb,
      rimIntensity: 1.05,
      rimOffset: [10, 12, -24],
      envFamily: 'arcticIce',
      envIntensity: 1.08,
      exposure: 1.12,
      shaftColor: 0x8beeff,
      shaftOpacity: 0.125,
      haloColor: 0x6ce4ff,
      haloOpacity: 0.32,
      dustColor: 0xc2f6ff,
      dustOpacity: 0.58,
    },
    ret: {
      bgColor: 0x0b2642,
      fogColor: 0x0d2d4d,
      fogDensity: 0.0074,
      keyColor: 0x7cd8ff,
      keyIntensity: 2.25,
      keyOffset: [-14, 24, 12],
      hemiSky: 0x4da8e0,
      hemiGround: 0x0c243b,
      hemiIntensity: 0.92,
      fillColor: 0x6a7ef0,
      fillIntensity: 0.68,
      fillOffset: [18, 9, 12],
      rimColor: 0x66f5e0,
      rimIntensity: 1.15,
      rimOffset: [10, 11, -24],
      envFamily: 'nightNeon',
      envIntensity: 1.02,
      exposure: 1.15,
      shaftColor: 0x6cd8ff,
      shaftOpacity: 0.11,
      haloColor: 0x52c4ff,
      haloOpacity: 0.34,
      dustColor: 0xa6f2ff,
      dustOpacity: 0.6,
    },
  },
  fireworks: {
    out: {
      bgColor: 0x090d21,
      fogColor: 0x0c122e,
      fogDensity: 0.0042,
      keyColor: 0xffd29e,
      keyIntensity: 2.05,
      keyOffset: [-12, 24, 14],
      hemiSky: 0x3b4d8a,
      hemiGround: 0x1d1629,
      hemiIntensity: 0.88,
      fillColor: 0xff6e9c,
      fillIntensity: 0.68,
      fillOffset: [18, 12, 10],
      rimColor: 0x5ce1ff,
      rimIntensity: 1.18,
      rimOffset: [10, 14, -26],
      envFamily: 'nightNeon',
      envIntensity: 1.05,
      exposure: 1.18,
      shaftColor: 0xffd078,
      shaftOpacity: 0.04,
      haloColor: 0xff7aa8,
      haloOpacity: 0.24,
      dustColor: 0xffe49c,
      dustOpacity: 0.62,
    },
    ret: {
      bgColor: 0x120b26,
      fogColor: 0x190e33,
      fogDensity: 0.0046,
      keyColor: 0xffb88c,
      keyIntensity: 2.15,
      keyOffset: [-14, 22, 14],
      hemiSky: 0x54387d,
      hemiGround: 0x241326,
      hemiIntensity: 0.9,
      fillColor: 0x52e0ff,
      fillIntensity: 0.72,
      fillOffset: [18, 12, 12],
      rimColor: 0xffb347,
      rimIntensity: 1.25,
      rimOffset: [12, 14, -26],
      envFamily: 'nightNeon',
      envIntensity: 1.08,
      exposure: 1.2,
      shaftColor: 0xff9f68,
      shaftOpacity: 0.045,
      haloColor: 0xffcc66,
      haloOpacity: 0.28,
      dustColor: 0xffd585,
      dustOpacity: 0.68,
    },
  },
};

function createSoftHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.22, 'rgba(255, 250, 238, 0.46)');
  g.addColorStop(0.55, 'rgba(255, 240, 210, 0.12)');
  g.addColorStop(1.0, 'rgba(255, 240, 210, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPMREMEnvironment(
  pmrem: THREE.PMREMGenerator,
  recipe: EnvRecipe,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(recipe.bg);

  // Subtle architectural studio shell for believable multi-bounce GI
  const roomGeo = new THREE.BoxGeometry(28, 18, 28);
  const roomMat = new THREE.MeshBasicMaterial({ color: recipe.midWall, side: THREE.BackSide });
  const room = new THREE.Mesh(roomGeo, roomMat);
  room.position.y = 4;
  envScene.add(room);

  // Floor bounce card (warm wood / cool ice / mossy soil color bleed!)
  const floorGeo = new THREE.PlaneGeometry(26, 26);
  const floorMat = new THREE.MeshBasicMaterial({ color: recipe.floor });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.9;
  envScene.add(floor);

  // Sky / ceiling softbox panel
  const skyGeo = new THREE.PlaneGeometry(20, 20);
  const skyColor = new THREE.Color(recipe.zenith).multiplyScalar(1.45);
  const skyMat = new THREE.MeshBasicMaterial({ color: skyColor });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.rotation.x = Math.PI / 2;
  sky.position.y = 12.8;
  envScene.add(sky);

  // Main warm/directional window softbox (high radiance -> crisp ceramic/metal speculars)
  const keyGeo = new THREE.PlaneGeometry(9.5, 6.5);
  const keyColor = new THREE.Color(recipe.keyPanel).multiplyScalar(recipe.keyStrength);
  const keyMat = new THREE.MeshBasicMaterial({ color: keyColor, side: THREE.DoubleSide });
  const keyPanel = new THREE.Mesh(keyGeo, keyMat);
  keyPanel.position.set(-10.5, 6.5, 8);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  // Opposite cool/tinted wall bounce panel
  const fillGeo = new THREE.PlaneGeometry(11, 7);
  const fillColor = new THREE.Color(recipe.fillPanel).multiplyScalar(recipe.fillStrength);
  const fillMat = new THREE.MeshBasicMaterial({ color: fillColor, side: THREE.DoubleSide });
  const fillPanel = new THREE.Mesh(fillGeo, fillMat);
  fillPanel.position.set(11.5, 3.8, 3);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  // Narrow overhead rim accent strip (creates movie-style highlights on brushed steel & cheese edges)
  const stripGeo = new THREE.PlaneGeometry(14, 1.4);
  const stripColor = new THREE.Color(recipe.accentStrip).multiplyScalar(recipe.accentStrength);
  const stripMat = new THREE.MeshBasicMaterial({ color: stripColor, side: THREE.DoubleSide });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.position.set(3, 9.5, -10);
  strip.lookAt(0, 0, 0);
  envScene.add(strip);

  const rt = pmrem.fromScene(envScene, 0.035);

  // Immediately clean up temporary env scene GPU resources
  envScene.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mm) => mm.dispose());
      } else {
        m.material.dispose();
      }
    }
  });

  return rt;
}

const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHAFT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;

  void main() {
    // Soft bell curve horizontally (zero sharp quad edges)
    float edgeX = smoothstep(0.0, 0.42, vUv.x) * (1.0 - smoothstep(0.58, 1.0, vUv.x));
    edgeX = pow(edgeX, 1.35);

    // Stronger near upper window entry, gently feathering toward the countertop floor
    float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float beamGrad = mix(0.28, 1.0, vUv.y);

    // Very subtle animated shimmer like light drifting through floating dust
    float shimmer = 0.88 + 0.12 * sin(uTime * 0.55 + vUv.x * 7.5 + uPhase);

    float alpha = edgeX * vertical * beamGrad * shimmer * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Cinema-grade lighting, baked multi-bounce PMREM IBL, soft shadow penumbra,
 * subtle volumetric window light shafts, and stage-matched atmospheric depth.
 * Zero Geometry/Model/Hierarchy modifications and zero expensive post-processing passes.
 */
export class CinematicLightingRig {
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly keyLight: THREE.DirectionalLight;
  public readonly fillLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private pmrem: THREE.PMREMGenerator;
  private envCache = new Map<EnvFamily, THREE.WebGLRenderTarget>();
  private activeEnvFamily: EnvFamily | null = null;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private reflectionMultiplier = 1.0;

  private activeMood: StageLightingMood;
  private shaftGroup: THREE.Group;
  private shaftMaterials: THREE.ShaderMaterial[] = [];
  private shaftGeometry: THREE.PlaneGeometry;
  private haloSprite: THREE.Sprite;
  private haloTex: THREE.CanvasTexture;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    isMobile: boolean,
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;
    this.isMobile = isMobile;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.activeMood = BASE_MOODS.kitchen.out;

    // Horizon-matched exponential aerial perspective
    this.scene.background = new THREE.Color(this.activeMood.bgColor);
    this.fog = new THREE.FogExp2(this.activeMood.fogColor, this.activeMood.fogDensity);
    this.scene.fog = this.fog;

    // 1. Hemisphere indirect ambient (sky zenith + floor bounce color bleed)
    this.hemiLight = new THREE.HemisphereLight(
      this.activeMood.hemiSky,
      this.activeMood.hemiGround,
      this.activeMood.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    // 2. Primary Key Light with soft PCF penumbra & tightly framed shadow frustum
    this.keyLight = new THREE.DirectionalLight(
      this.activeMood.keyColor,
      this.activeMood.keyIntensity,
    );
    this.keyLight.castShadow = !isSoftwareGl;
    const shadowSize = isSoftwareGl || isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 82;
    const d = isMobile ? 23 : 21;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.radius = 2.1;
    this.keyLight.shadow.bias = -0.00032;
    this.keyLight.shadow.normalBias = 0.024;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // 3. Soft Opposite Bounce Fill Light (simulates wall/countertop reflected GI, zero shadow cost)
    this.fillLight = new THREE.DirectionalLight(
      this.activeMood.fillColor,
      this.activeMood.fillIntensity,
    );
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);

    // 4. Sculpted Rim / Back Light (separates foreground characters cleanly from background)
    this.rimLight = new THREE.DirectionalLight(
      this.activeMood.rimColor,
      this.activeMood.rimIntensity,
    );
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // 5. Ultra-cheap diagonal volumetric light shafts (additive soft shaders, mobile-friendly)
    this.shaftGroup = new THREE.Group();
    this.shaftGroup.name = 'cinematic_light_shafts';
    this.shaftGeometry = new THREE.PlaneGeometry(8.5, 24);
    const shaftOffsets = [
      { x: -3.5, y: 8.5, z: -16, rotZ: -0.44, rotY: 0.22, scaleX: 1.15, phase: 0.0 },
      { x: 1.2, y: 9.2, z: -34, rotZ: -0.42, rotY: 0.16, scaleX: 1.35, phase: 1.8 },
      { x: -2.0, y: 8.8, z: -56, rotZ: -0.46, rotY: 0.25, scaleX: 1.25, phase: 3.4 },
      ...(isMobile
        ? []
        : [{ x: 2.8, y: 9.5, z: -76, rotZ: -0.44, rotY: 0.18, scaleX: 1.4, phase: 5.1 }]),
    ];
    for (const s of shaftOffsets) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHAFT_VERT,
        fragmentShader: SHAFT_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color(this.activeMood.shaftColor) },
          uOpacity: { value: this.activeMood.shaftOpacity },
          uTime: { value: 0 },
          uPhase: { value: s.phase },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const mesh = new THREE.Mesh(this.shaftGeometry, mat);
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.set(0.08, s.rotY, s.rotZ);
      mesh.scale.set(s.scaleX, 1, 1);
      mesh.renderOrder = 2;
      this.shaftGroup.add(mesh);
      this.shaftMaterials.push(mat);
    }
    this.scene.add(this.shaftGroup);

    // 6. Subtle atmospheric horizon glow halo near key light source direction
    this.haloTex = createSoftHaloTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: this.haloTex,
      color: this.activeMood.haloColor,
      transparent: true,
      opacity: this.activeMood.haloOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.haloSprite = new THREE.Sprite(haloMat);
    this.haloSprite.scale.set(52, 52, 1);
    this.haloSprite.renderOrder = 0;
    this.scene.add(this.haloSprite);

    this.applyStageMood('kitchen', 'outbound');
  }

  private setEnvironmentFamily(family: EnvFamily): void {
    if (this.activeEnvFamily === family) return;
    let rt = this.envCache.get(family);
    if (!rt) {
      rt = buildPMREMEnvironment(this.pmrem, ENV_RECIPES[family]);
      this.envCache.set(family, rt);
    }
    this.scene.environment = rt.texture;
    this.activeEnvFamily = family;
  }

  public applyStageMood(
    stageId: StageId,
    phase: 'outbound' | 'return',
    dustParticles?: THREE.InstancedMesh,
  ): void {
    const moodPair = BASE_MOODS[stageId] ?? BASE_MOODS.kitchen;
    const mood = phase === 'return' ? moodPair.ret : moodPair.out;
    this.activeMood = mood;

    (this.scene.background as THREE.Color).setHex(mood.bgColor);
    this.fog.color.setHex(mood.fogColor);
    this.fog.density = mood.fogDensity;

    this.hemiLight.color.setHex(mood.hemiSky);
    this.hemiLight.groundColor.setHex(mood.hemiGround);
    this.hemiLight.intensity = mood.hemiIntensity;

    this.keyLight.color.setHex(mood.keyColor);
    this.keyLight.intensity = mood.keyIntensity;

    this.fillLight.color.setHex(mood.fillColor);
    this.fillLight.intensity = mood.fillIntensity;

    this.rimLight.color.setHex(mood.rimColor);
    this.rimLight.intensity = mood.rimIntensity;

    this.setEnvironmentFamily(mood.envFamily);
    this.scene.environmentIntensity = mood.envIntensity * this.reflectionMultiplier;

    // Calibrated tone-mapping exposure per stage prevents blown whites & crushed shadows
    this.renderer.toneMappingExposure = mood.exposure;

    for (const mat of this.shaftMaterials) {
      mat.uniforms.uColor.value.setHex(mood.shaftColor);
      mat.uniforms.uOpacity.value = this.isSoftwareGl ? mood.shaftOpacity * 0.65 : mood.shaftOpacity;
    }

    const haloMat = this.haloSprite.material as THREE.SpriteMaterial;
    haloMat.color.setHex(mood.haloColor);
    haloMat.opacity = mood.haloOpacity;

    if (dustParticles) {
      const dm = dustParticles.material as THREE.MeshBasicMaterial;
      if (dm && dm.color) {
        dm.color.setHex(mood.dustColor);
        dm.opacity = mood.dustOpacity;
      }
    }
  }

  public getFogState(): { color: number; density: number } {
    return {
      color: this.fog.color.getHex(),
      density: this.fog.density,
    };
  }

  public applyShadowQuality(quality: 'high' | 'medium' | 'off'): void {
    if (this.isSoftwareGl || quality === 'off') {
      this.keyLight.castShadow = false;
      this.renderer.shadowMap.enabled = false;
      return;
    }
    this.renderer.shadowMap.enabled = true;
    this.keyLight.castShadow = true;
    const targetSize = quality === 'high' ? 2048 : 1024;
    const radius = quality === 'high' ? 2.2 : 1.7;
    const frustum = quality === 'high' ? 21 : 23;
    this.keyLight.shadow.radius = radius;
    this.keyLight.shadow.camera.left = -frustum;
    this.keyLight.shadow.camera.right = frustum;
    this.keyLight.shadow.camera.top = frustum;
    this.keyLight.shadow.camera.bottom = -frustum;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    if (this.keyLight.shadow.mapSize.x !== targetSize || this.keyLight.shadow.mapSize.y !== targetSize) {
      this.keyLight.shadow.mapSize.set(targetSize, targetSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setReflectionMultiplier(mult: number): void {
    this.reflectionMultiplier = THREE.MathUtils.clamp(mult, 0.25, 1.35);
    this.scene.environmentIntensity = this.activeMood.envIntensity * this.reflectionMultiplier;
  }

  public update(elapsedTotal: number, focusX: number, focusZ: number): void {
    const m = this.activeMood;

    // Keep shadow frustum tightly anchored ahead of player for maximum contact sharpness
    this.keyLight.position.set(
      focusX + m.keyOffset[0],
      m.keyOffset[1],
      focusZ + m.keyOffset[2],
    );
    this.keyLight.target.position.set(focusX, 0, focusZ - 6);

    this.fillLight.position.set(
      focusX + m.fillOffset[0],
      m.fillOffset[1],
      focusZ + m.fillOffset[2],
    );
    this.fillLight.target.position.set(focusX, 0, focusZ - 5);

    this.rimLight.position.set(
      focusX + m.rimOffset[0],
      m.rimOffset[1],
      focusZ + m.rimOffset[2],
    );
    this.rimLight.target.position.set(focusX, 1.0, focusZ - 3);

    // Light shafts follow the corridor smoothly with gentle vertical drift
    this.shaftGroup.position.set(focusX, 0, focusZ + 2);
    for (const mat of this.shaftMaterials) {
      mat.uniforms.uTime.value = elapsedTotal;
    }

    // Horizon glow stays gently aligned toward the key light direction in the far sky
    this.haloSprite.position.set(
      focusX + m.keyOffset[0] * 1.9,
      Math.max(18, m.keyOffset[1] * 1.35),
      focusZ - 110,
    );
  }

  public dispose(): void {
    for (const rt of this.envCache.values()) {
      rt.dispose();
    }
    this.envCache.clear();
    this.pmrem.dispose();

    this.shaftGeometry.dispose();
    for (const mat of this.shaftMaterials) {
      mat.dispose();
    }
    this.shaftMaterials = [];
    this.scene.remove(this.shaftGroup);

    this.haloTex.dispose();
    (this.haloSprite.material as THREE.SpriteMaterial).dispose();
    this.scene.remove(this.haloSprite);
  }
}
