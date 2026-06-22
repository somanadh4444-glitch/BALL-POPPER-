/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GameState = 'MENU' | 'HOW_TO_PLAY' | 'CALIBRATING' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type ControlMode = 'MOUSE' | 'CAMERA_HAND';

export type GestureType = 'HOVER' | 'PINCH';

export type GameMode = 'CLASSIC' | 'SURVIVAL' | 'ZEN' | 'HARDCORE';

export type ElementType = 'FIRE' | 'ICE' | 'LIGHTNING';

export type BallType = 'GREEN' | 'BLUE' | 'GOLDEN' | 'RED' | 'BLACK' | 'MINI_GREEN' | 'MINI_BLUE' | 'BOSS';

export type PowerUpType = 'FREEZE' | 'BLAST' | 'SHIELD' | 'GOLD';

export interface PowerUpState {
  type: PowerUpType;
  durationLeft: number; // in milliseconds
  maxDuration: number;
}

export interface Ball {
  id: string;
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  color: string;
  isPowerUp: boolean;
  powerUpType?: PowerUpType;
  scoreValue: number;
  pulsePhase: number;
  sinOffset: number;
  sinAmplitude: number;
  ballType?: BallType;
  hp?: number;
  maxHp?: number;
  elementWeakness?: ElementType;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
  decay: number;
  gravity?: number;
  pulse?: boolean;
}

export interface SparkleLine {
  x: number;
  y: number;
  color: string;
  size: number;
  alpha: number;
}

export interface Shockwave {
  id: string;
  x: number;
  y: number;
  currentRadius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  width: number;
}

export interface HandData {
  indexTip: { x: number; y: number; z: number } | null;
  thumbTip: { x: number; y: number; z: number } | null;
  isPinching: boolean;
  rawPinchDist: number;
  handDetected: boolean;
}

export interface GameStats {
  score: number;
  highScore: number;
  level: number;
  streak: number;
  ballsPopped: number;
  ballsMissed: number;
  lives: number;
  shieldActive: boolean;
}

export interface GameSettings {
  muted: boolean;
  hapticEnabled: boolean;
  gestureType: GestureType;
  pinchSensitivity: number; // 0.0 to 1.0
  cameraMirrored: boolean;
  gameMode: GameMode;
  elementType: ElementType;
  cameraAsBackground: boolean;
}
