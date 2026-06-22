/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, ShieldAlert, Award, Zap, Sparkles, Snowflake, Flame } from 'lucide-react';
import { GameState, ControlMode, HandData, GameSettings, GameStats, Ball, Particle, Shockwave, PowerUpType, PowerUpState, SparkleLine, BallType, ElementType } from '../types';
import { synther } from '../utils/audio';

interface GameCanvasProps {
  gameState: GameState;
  controlMode: ControlMode;
  handData: HandData;
  settings: GameSettings;
  stats: GameStats;
  onStatsChange: (newStats: GameStats | ((prev: GameStats) => GameStats)) => void;
  onGameOver: () => void;
}

export default function GameCanvas({
  gameState,
  controlMode,
  handData,
  settings,
  stats,
  onStatsChange,
  onGameOver
}: GameCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Core Game State Variables stored in Refs for sub-tick speed loop consistency
  const ballsRef = useRef<Ball[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const lineSparklesRef = useRef<SparkleLine[]>([]);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const floatingTextsRef = useRef<{ id: string; x: number; y: number; text: string; color: string; scale: number; alpha: number; vy: number }[]>([]);

  const nextBossScoreRef = useRef<number>(100);
  const bossActiveRef = useRef<boolean>(false);
  const lastBossSpawnTimeRef = useRef<number>(0);
  
  // Stats tracked in loop
  const statsRef = useRef<GameStats>(stats);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  // Keep handData tracked in ref to avoid breaking requestAnimationFrame loops on coordinates updates
  const handDataRef = useRef<HandData>(handData);
  useEffect(() => {
    handDataRef.current = handData;
  }, [handData]);

  // Calibration/cursor ref
  const cursorRef = useRef<{ x: number; y: number; vx: number; vy: number }>({ x: 0, y: 0, vx: 0, vy: 0 });
  const lastRawCoords = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const isPinchingRef = useRef<boolean>(false);
  const prevPinchingRef = useRef<boolean>(false);

  // Screen Shake Ref
  const isShaking = useRef<number>(0); // remaining units of shake offset

  // Power Up Active States
  const [activePowerUps, setActivePowerUps] = useState<PowerUpState[]>([]);
  const activePowerUpsRef = useRef<PowerUpState[]>([]);
  
  const updatePowerUpsState = (updater: (prev: PowerUpState[]) => PowerUpState[]) => {
    setActivePowerUps((prev) => {
      const next = updater(prev);
      activePowerUpsRef.current = next;
      return next;
    });
  };

  // Dimensions
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 800, height: 600 });

  // Handle Resize securely with Observer to protect coordinates
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      if (!entries || !entries[0]) return;
      
      // Use requestAnimationFrame to defer the dimension changes safely outside the browser layout cycle
      requestAnimationFrame(() => {
        if (!containerRef.current) return;
        const entry = entries[0];
        if (!entry) return;
        const { width, height } = entry.contentRect;
        // Guarantee some minimum viewport
        const validWidth = Math.max(width, 320);
        const validHeight = Math.max(height, 400);

        setDimensions({ width: validWidth, height: validHeight });

        if (canvasRef.current) {
          canvasRef.current.width = validWidth;
          canvasRef.current.height = validHeight;
        }
      });
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Helper: Trigger vibration haptics safely (avoid strict sandboxing warnings)
  const triggerHaptic = useCallback((pattern: number | number[]) => {
    if (!settings.hapticEnabled) return;
    try {
      if ('vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch (e) {
      // Ignored if forbidden in sandboxed framing
    }
  }, [settings.hapticEnabled]);

  // Helper: Create floating particle splash when popping
  const spawnExplosion = (x: number, y: number, color: string, isBig: boolean = false) => {
    const particleCount = isBig ? 32 : 14;
    const array: Particle[] = [];
    
    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (isBig ? 3 : 1.5) + Math.random() * (isBig ? 6 : 4);
      array.push({
        id: Math.random().toString(),
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isBig ? 1 : 0.5), // slight upward offset
        color,
        alpha: 1.0,
        size: 3 + Math.random() * 5,
        decay: 0.015 + Math.random() * 0.02,
        gravity: 0.15,
      });
    }

    particlesRef.current.push(...array);
  };

  // Helper: Create a glowing expanding wave
  const spawnShockwave = (x: number, y: number, color: string, maxRadiusValue: number = 100) => {
    shockwavesRef.current.push({
      id: Math.random().toString(),
      x,
      y,
      currentRadius: 10,
      maxRadius: maxRadiusValue,
      color,
      alpha: 1.0,
      width: 4,
    });
  };

  // Main Pop Trigger logic shared by all pointer actions
  const attemptPopAt = (clickX: number, clickY: number, forcePop: boolean = false) => {
    let poppedAny = false;
    let hitABomb = false;
    const currentBalls = [...ballsRef.current];
    const keepBalls: Ball[] = [];
    
    // Combo multiplier system:
    // 5-9 pops -> 2X
    // 10-14 pops -> 3X
    // 15-19 pops -> 4X
    // 20+ pops -> 5X!
    let comboMultiplier = 1;
    const currentStreak = statsRef.current.streak;
    if (currentStreak >= 20) comboMultiplier = 5;
    else if (currentStreak >= 15) comboMultiplier = 4;
    else if (currentStreak >= 10) comboMultiplier = 3;
    else if (currentStreak >= 5) comboMultiplier = 2;

    const goldMultiplier = activePowerUpsRef.current.some(p => p.type === 'GOLD') ? 2 : 1;
    const totalMultiplier = comboMultiplier * goldMultiplier;

    for (const ball of currentBalls) {
      const dx = ball.x - clickX;
      const dy = ball.y - clickY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      const hitRadius = ball.radius + 16; // generous hitboxes
      if (dist < hitRadius && (!settings.gestureType || settings.gestureType === 'HOVER' || forcePop)) {
        
        // Handle BOSS HIT first
        if (ball.ballType === 'BOSS' && ball.hp !== undefined) {
          poppedAny = true;
          ball.hp -= 1;
          
          if (ball.hp > 0) {
            // Flash and push
            ball.speedX = (Math.random() - 0.5) * 11;
            ball.speedY = (Math.random() - 0.5) * 4 - 0.5;
            ball.radius = 45 + (ball.hp / 20) * 35;
            ball.color = `hsl(${(ball.hp * 18) % 360}, 100%, 55%)`;
            
            spawnExplosion(clickX, clickY, ball.color, false);
            isShaking.current = 10;
            synther.playPop(1.4 + (20 - ball.hp) * 0.05);
            triggerHaptic(50);
            
            keepBalls.push(ball); // Keep boss in play!
            continue;
          } else {
            // Defeated!
            isShaking.current = 30;
            spawnExplosion(ball.x, ball.y, '#fbbf24', true);
            spawnShockwave(ball.x, ball.y, '#f43f5e', 220);
            spawnShockwave(ball.x, ball.y, '#fbbf24', 160);
            synther.playLevelUp();
            triggerHaptic([100, 50, 100]);
            
            // Spawn 3 rewarding powerups
            const powerupsList: PowerUpType[] = ['FREEZE', 'BLAST', 'SHIELD', 'GOLD'];
            for (let i = 0; i < 3; i++) {
              const randPu = powerupsList[Math.floor(Math.random() * powerupsList.length)];
              const puColor = randPu === 'FREEZE' ? '#38bdf8' : (randPu === 'BLAST' ? '#f97316' : (randPu === 'SHIELD' ? '#eab308' : '#fbbf24'));
              ballsRef.current.push({
                id: Math.random().toString(),
                x: ball.x + (Math.random() - 0.5) * 120,
                y: ball.y - 40 - i * 30,
                radius: 24,
                speedY: -2.5 - Math.random() * 2,
                speedX: (Math.random() - 0.5) * 5,
                color: puColor,
                isPowerUp: true,
                powerUpType: randPu,
                scoreValue: 15,
                pulsePhase: Math.random() * Math.PI,
                sinOffset: Math.random() * Math.PI,
                sinAmplitude: 0.15,
              });
            }

            bossActiveRef.current = false;
            nextBossScoreRef.current += 100;

            // Award points for boss defeat
            const earned = 50 * totalMultiplier;
            onStatsChange(prev => ({
              ...prev,
              score: prev.score + earned,
              ballsPopped: prev.ballsPopped + 1,
              highScore: Math.max(prev.highScore, prev.score + earned),
              streak: prev.streak + 1
            }));
            
            // Floating text
            floatingTextsRef.current.push({
              id: Math.random().toString(),
              x: ball.x,
              y: ball.y - 30,
              text: `BOSS SLAIN! +${earned}`,
              color: '#fbbf24',
              scale: 1.8,
              alpha: 1.0,
              vy: -2.0,
            });
            continue;
          }
        }

        // Handle RED BOMB POP (Lose life!)
        if (ball.ballType === 'RED') {
          hitABomb = true;
          spawnExplosion(ball.x, ball.y, '#ef4444', true);
          spawnShockwave(ball.x, ball.y, '#ef4444', 150);
          isShaking.current = 15;
          synther.playMiss();
          triggerHaptic([300]);

          onStatsChange(prev => {
            const nextLives = Math.max(0, prev.lives - 1);
            if (nextLives <= 0) {
              setTimeout(() => {
                onGameOver();
              }, 12);
            }
            return {
              ...prev,
              lives: nextLives,
              streak: 0, // Reset combo
            };
          });
          continue; // Gone!
        }

        // Handle BLACK SPLITTER POP
        if (ball.ballType === 'BLACK') {
          poppedAny = true;
          spawnExplosion(ball.x, ball.y, '#475569', true);
          spawnShockwave(ball.x, ball.y, '#1e1b4b', 120);
          isShaking.current = 12;
          synther.playBlast();
          triggerHaptic([60, 60]);

          // Split into 3 mini balls!
          const angles = [Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4];
          angles.forEach(angle => {
            const spY = -Math.sin(angle) * (4 + Math.random() * 3);
            const spX = Math.cos(angle) * (4 + Math.random() * 3);
            ballsRef.current.push({
              id: Math.random().toString(),
              x: ball.x,
              y: ball.y,
              radius: 12,
              speedY: spY,
              speedX: spX,
              color: Math.random() < 0.5 ? '#22c55e' : '#3b82f6',
              isPowerUp: false,
              scoreValue: Math.random() < 0.5 ? 2 : 4,
              pulsePhase: Math.random() * Math.PI,
              sinOffset: Math.random() * Math.PI,
              sinAmplitude: 0.1,
              ballType: Math.random() < 0.5 ? 'MINI_GREEN' : 'MINI_BLUE',
            });
          });
          
          // Count initial pop points
          const earned = ball.scoreValue * totalMultiplier;
          onStatsChange(prev => ({
            ...prev,
            score: prev.score + earned,
            ballsPopped: prev.ballsPopped + 1,
            highScore: Math.max(prev.highScore, prev.score + earned),
            streak: prev.streak + 1,
          }));

          floatingTextsRef.current.push({
            id: Math.random().toString(),
            x: ball.x,
            y: ball.y - 12,
            text: `SPLIT! +${earned}`,
            color: '#a855f7',
            scale: 1.2,
            alpha: 1.0,
            vy: -1.7,
          });
          continue;
        }

        // Standard or PowerUp Ball Pop
        poppedAny = true;
        let scoreBase = ball.scoreValue;
        
        // Element weak counters double score!
        let elementalCombo = false;
        if (ball.elementWeakness && settings.elementType === ball.elementWeakness) {
          elementalCombo = true;
          scoreBase *= 2; // double base reward!

          // Special element trigger
          if (settings.elementType === 'FIRE') {
            spawnExplosion(ball.x, ball.y, '#f97316', true);
            isShaking.current = 12;
            synther.playPop(0.7); // Low fiery thump
          } else if (settings.elementType === 'ICE') {
            spawnExplosion(ball.x, ball.y, '#38bdf8', false);
            synther.playFreeze();
            // Slow down close surrounding balls
            ballsRef.current.forEach(other => {
              const od = Math.sqrt((other.x - ball.x) ** 2 + (other.y - ball.y) ** 2);
              if (od < 150) {
                other.speedY *= 0.35;
                if (other.speedY < 0.3) other.speedY = 0.3;
              }
            });
          } else if (settings.elementType === 'LIGHTNING') {
            spawnExplosion(ball.x, ball.y, '#ec4899', false);
            // Snap electrical sparkles in Canvas
            lineSparklesRef.current.push({
              x: ball.x,
              y: ball.y,
              color: '#fdf0d5',
              size: 20,
              alpha: 0.8,
            });
            synther.playGold();
            
            // Pop up to 3 closest balls!
            let chainPopCount = 0;
            const victims = [...ballsRef.current]
              .filter(o => o.id !== ball.id && o.ballType !== 'BOSS' && o.ballType !== 'RED')
              .map(o => ({ distance: Math.sqrt((o.x - ball.x) ** 2 + (o.y - ball.y) ** 2), ball: o }))
              .sort((a, b) => a.distance - b.distance);

            for (const victim of victims) {
              if (chainPopCount < 3 && victim.distance < 180) {
                const vk_ball = victim.ball;
                chainPopCount++;
                // Draw lightning arc in lineSparkles trail
                lineSparklesRef.current.push({
                  x: (ball.x + vk_ball.x) / 2,
                  y: (ball.y + vk_ball.y) / 2,
                  color: '#a855f7',
                  size: 15,
                  alpha: 0.6
                });
                
                setTimeout(() => {
                  attemptPopAt(vk_ball.x, vk_ball.y, true);
                }, chainPopCount * 65);
              }
            }
          }
        }

        spawnExplosion(ball.x, ball.y, ball.color, ball.isPowerUp || elementalCombo);
        spawnShockwave(ball.x, ball.y, ball.color, (ball.isPowerUp || elementalCombo) ? 140 : 65);
        isShaking.current = (ball.isPowerUp || elementalCombo) ? 14 : 5;

        let scoredAmount = scoreBase * totalMultiplier;

        if (ball.isPowerUp && ball.powerUpType) {
          triggerPowerUp(ball.powerUpType, ball.x, ball.y);
        } else {
          const pitch = 0.8 + (statsRef.current.streak % 10) * 0.055;
          synther.playPop(pitch);
          triggerHaptic(40);
        }

        // Floating message pop action
        floatingTextsRef.current.push({
          id: Math.random().toString(),
          x: ball.x,
          y: ball.y - 10,
          text: elementalCombo ? `MATCH x2! +${scoredAmount}` : `+${scoredAmount}`,
          color: ball.color,
          scale: elementalCombo ? 1.4 : 1.0,
          alpha: 1.0,
          vy: -1.8,
        });

        onStatsChange(prev => {
          const newScore = prev.score + scoredAmount;
          const nextStreak = prev.streak + 1;
          const nextHighScore = Math.max(prev.highScore, newScore);
          
          if (nextStreak > 0 && nextStreak % 5 === 0) {
            // Trigger dynamic overlay floating milestone streak notation
            setTimeout(() => {
              floatingTextsRef.current.push({
                id: Math.random().toString(),
                x: clickX,
                y: clickY - 30,
                text: `COMBO x${nextStreak}!`,
                color: '#ec4899',
                scale: 1.6,
                alpha: 1.2,
                vy: -2.2,
              });
            }, 50);
          }
          
          return {
            ...prev,
            score: newScore,
            streak: nextStreak,
            highScore: nextHighScore,
            ballsPopped: prev.ballsPopped + 1,
          };
        });

      } else {
        keepBalls.push(ball);
      }
    }

    if (poppedAny || hitABomb) {
      ballsRef.current = keepBalls;
    }
  };

  // Trigger Powerup effects
  const triggerPowerUp = (type: PowerUpType, x: number, y: number) => {
    let duration = 5000; // default duration 5 seconds
    let powerColor = '#38bdf8';

    if (type === 'FREEZE') {
      synther.playFreeze();
      triggerHaptic([60, 40, 60]);
      powerColor = '#06b6d4'; // teal/cyan
    } else if (type === 'BLAST') {
      synther.playBlast();
      triggerHaptic([150, 50, 150]);
      powerColor = '#f97316'; // orange/flame
      isShaking.current = 25; // Massive blast shake!
      
      // Clear out normal balls and award pop scores
      const multiplier = Math.max(1, Math.floor(statsRef.current.streak / 5));
      let pointsAwarded = 0;
      let count = 0;

      ballsRef.current.forEach(ball => {
        if (!ball.isPowerUp) {
          spawnExplosion(ball.x, ball.y, ball.color, false);
          pointsAwarded += ball.scoreValue * multiplier;
          count++;
        }
      });
      
      ballsRef.current = ballsRef.current.filter(b => b.isPowerUp); // Only keep powerups

      if (count > 0) {
        onStatsChange(prev => ({
          ...prev,
          score: prev.score + pointsAwarded,
          ballsPopped: prev.ballsPopped + count,
          highScore: Math.max(prev.highScore, prev.score + pointsAwarded),
        }));
      }
    } else if (type === 'SHIELD') {
      synther.playShield();
      triggerHaptic([40, 100, 40]);
      powerColor = '#eab308'; // yellow/gold
      duration = 10000; // shield lasts 10s or till pop
      onStatsChange(prev => ({ ...prev, shieldActive: true }));
    } else if (type === 'GOLD') {
      synther.playGold();
      triggerHaptic([50, 50, 50, 50]);
      powerColor = '#fbbf24'; // rich golden amber
      duration = 7500;
    }

    // Add overlay active power up banner
    updatePowerUpsState((prev) => {
      // Remove same type if already active and overwrite
      const filtered = prev.filter((p) => p.type !== type);
      return [...filtered, { type, durationLeft: duration, maxDuration: duration }];
    });
  };

  // Dynamic Spawning based on level progression
  const lastSpawnTime = useRef<number>(0);
  
  const spawnBall = useCallback(() => {
    const levelCoef = Math.min(14, statsRef.current.level + (statsRef.current.score / 70));
    
    // 14% chance for powerup ball
    const isPowerUpRoll = Math.random() < 0.14;
    let type: PowerUpType | undefined;
    let ballType: BallType = 'GREEN';
    let radius = 21 + Math.random() * 10;
    let color = '#22c55e'; // Green
    let scoreVal = 1;
    let weakness: ElementType | undefined;
    
    if (isPowerUpRoll) {
      const rollType = Math.random();
      if (rollType < 0.25) {
        type = 'FREEZE';
        color = '#38bdf8'; // frosty blue
        scoreVal = 15;
      } else if (rollType < 0.5) {
        type = 'BLAST';
        color = '#f97316'; // flaming orange
        scoreVal = 15;
      } else if (rollType < 0.75) {
        type = 'SHIELD';
        color = '#eab308'; // glowing gold
        scoreVal = 15;
      } else {
        type = 'GOLD';
        color = '#fbbf24'; // shiny rich gold
        scoreVal = 25;
      }
      radius = 28; // slightly larger for visibility
    } else {
      // Standard Balls
      const typeRoll = Math.random();
      
      const canSpawnBomb = statsRef.current.score > 15 || settings.gameMode === 'HARDCORE';
      const canSpawnBlack = statsRef.current.score > 30;
      const canSpawnGold = statsRef.current.score > 40;
      
      if (canSpawnGold && typeRoll < 0.08) {
        ballType = 'GOLDEN';
        color = '#fbbf24'; // liquid gold
        radius = 23;
        scoreVal = 10;
      } else if (canSpawnBlack && typeRoll >= 0.08 && typeRoll < 0.18) {
        ballType = 'BLACK';
        color = '#000000'; // void black
        radius = 26;
        scoreVal = 3;
      } else if (canSpawnBomb && typeRoll >= 0.18 && typeRoll < 0.31) {
        ballType = 'RED';
        color = '#ef4444'; // hazardous crimson
        radius = 22;
        scoreVal = 0;
      } else if (typeRoll >= 0.31 && typeRoll < 0.60) {
        ballType = 'BLUE';
        color = '#3b82f6'; // blue value
        radius = 17;
        scoreVal = 5;
      } else {
        ballType = 'GREEN';
        color = '#22c55e'; // default green
        radius = 20;
        scoreVal = 1;
      }
      
      // 35% chance to assign counter elements to green / blue balls
      if ((ballType === 'GREEN' || ballType === 'BLUE') && Math.random() < 0.35) {
        const elRoll = Math.random();
        if (elRoll < 0.33) {
          weakness = 'FIRE'; // weak against fire finger
          color = '#06b6d4'; // Ice ball (cyan)
        } else if (elRoll < 0.66) {
          weakness = 'ICE'; // weak against ice finger
          color = '#f97316'; // Fire ball (blaze orange)
        } else {
          weakness = 'LIGHTNING'; // weak against lightning finger
          color = '#a855f7'; // Spark ball (purple)
        }
      }
    }

    // Starting speed is slightly faster for hardcore/survival
    const startingBoost = settings.gameMode === 'HARDCORE' ? 1.0 : (settings.gameMode === 'SURVIVAL' ? 0.6 : 0.0);
    const baseMinSpeed = 1.3 + levelCoef * 0.38 + startingBoost;
    const baseMaxSpeed = 2.6 + levelCoef * 0.63 + startingBoost;
    let speedY = baseMinSpeed + Math.random() * (baseMaxSpeed - baseMinSpeed);

    if (ballType === 'BLUE') {
      speedY *= 1.25; // rapide!
    }

    // Apply freeze powerup damper
    if (activePowerUpsRef.current.some((p) => p.type === 'FREEZE')) {
      speedY *= 0.35;
    }

    const speedX = (Math.random() - 0.5) * (0.4 + levelCoef * 0.16);
    const x = radius + Math.random() * (dimensions.width - radius * 2);

    ballsRef.current.push({
      id: Math.random().toString(),
      x,
      y: -radius,
      radius,
      speedY,
      speedX,
      color,
      isPowerUp: isPowerUpRoll,
      powerUpType: type,
      scoreValue: scoreVal,
      pulsePhase: Math.random() * Math.PI * 2,
      sinOffset: Math.random() * Math.PI,
      sinAmplitude: Math.random() * 0.45,
      ballType,
      elementWeakness: weakness,
    });
  }, [dimensions.width, settings.gameMode]);

  // Main animation render cycle
  useEffect(() => {
    let frameId: number;
    let lastTime = performance.now();

    const loop = (timestamp: number) => {
      if (gameState !== 'PLAYING') {
        frameId = requestAnimationFrame(loop);
        return;
      }

      const delta = timestamp - lastTime;
      lastTime = timestamp;

      // Update Powerup Durations
      updatePowerUpsState((prev) => {
        const next = prev
          .map((p) => ({ ...p, durationLeft: p.durationLeft - delta }))
          .filter((p) => {
            const alive = p.durationLeft > 0;
            if (!alive && p.type === 'SHIELD') {
              onStatsChange(state => ({ ...state, shieldActive: false }));
            }
            return alive;
          });
        return next;
      });

      // Check Boss Spawn trigger
      // Ensures Boss only falls once every 30 seconds (30000 ms) and not continuously one after another
      if (!bossActiveRef.current && statsRef.current.score >= nextBossScoreRef.current) {
        const timeSinceLastBoss = timestamp - lastBossSpawnTimeRef.current;
        if (lastBossSpawnTimeRef.current === 0 || timeSinceLastBoss >= 30000) {
          bossActiveRef.current = true;
          lastBossSpawnTimeRef.current = timestamp;
          
          // spawn a boss spheres!
          synther.playLevelUp();
          triggerHaptic([200, 100, 200]);
          isShaking.current = 35;
          
          ballsRef.current.push({
            id: 'BOSS_SPHERION',
            x: dimensions.width / 2,
            y: -90,
            radius: 75,
            speedY: 0.55,
            speedX: 0,
            color: '#f43f5e',
            isPowerUp: false,
            scoreValue: 50,
            pulsePhase: 0,
            sinOffset: 0,
            sinAmplitude: 0,
            ballType: 'BOSS',
            hp: 20,
            maxHp: 20,
          });

          floatingTextsRef.current.push({
            id: Math.random().toString(),
            x: dimensions.width / 2,
            y: dimensions.height / 2 - 50,
            text: "ALERT: BOSS SPHERION HAS ARRIVED!",
            color: '#ef4444',
            scale: 1.8,
            alpha: 1.8,
            vy: -0.5,
          });
        }
      }

      // Spawn manager
      // Spawning interval gets shorter as level and score advance
      // Normal balls fall continuously during the whole round including boss sequences
      const baseInterval = Math.max(300, 1500 - (statsRef.current.level - 1) * 120 - Math.min(1000, statsRef.current.score * 1.5));
      if (timestamp - lastSpawnTime.current > baseInterval) {
        spawnBall();
        lastSpawnTime.current = timestamp;
      }

      // Check level-up threshold (every 15 balls popped climbs a level)
      const calculatedLevel = 1 + Math.floor(statsRef.current.ballsPopped / 15);
      if (calculatedLevel > statsRef.current.level) {
        onStatsChange((prev) => ({ ...prev, level: calculatedLevel }));
        synther.playLevelUp();
        triggerHaptic([100, 50, 100, 50, 150]);
        // Visual level blast
        spawnShockwave(dimensions.width / 2, dimensions.height / 2, '#a855f7', 350);
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.save();

        // Screen shake implementation
        if (isShaking.current > 0) {
          const dx = (Math.random() - 0.5) * isShaking.current;
          const dy = (Math.random() - 0.5) * isShaking.current;
          ctx.translate(dx, dy);
          isShaking.current *= 0.9; // decay shake
          if (isShaking.current < 0.5) isShaking.current = 0;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // CAMERA AS BACKGROUND (AR-style room backdrop)
        if (settings.cameraAsBackground) {
          const videoEl = document.getElementById('webcam_tracker_video') as HTMLVideoElement;
          if (videoEl && videoEl.readyState >= 2) {
            ctx.save();
            if (settings.cameraMirrored) {
              ctx.translate(canvas.width, 0);
              ctx.scale(-1, 1);
            }
            ctx.globalAlpha = 0.58; // blend elegantly
            ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            ctx.globalAlpha = 1.0;
            ctx.restore();
          }
        }

        // Render Background Grid aesthetic (only of camera background is NOT active to keep visual clarity)
        if (!settings.cameraAsBackground) {
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.15)';
          ctx.lineWidth = 1;
          const gridGap = 40;
          for (let x = 0; x < canvas.width; x += gridGap) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
          }
          for (let y = 0; y < canvas.height; y += gridGap) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
          }
        }

        // Render Lava/Death floor at the bottom
        const hasShield = statsRef.current.shieldActive;
        const groundGrad = ctx.createLinearGradient(0, canvas.height - 12, 0, canvas.height);
        if (hasShield) {
          groundGrad.addColorStop(0, 'rgba(234, 179, 8, 0.4)');
          groundGrad.addColorStop(1, 'rgba(234, 179, 8, 0.9)');
        } else {
          groundGrad.addColorStop(0, 'rgba(244, 63, 94, 0.25)'); // Red neon
          groundGrad.addColorStop(1, 'rgba(244, 63, 94, 0.8)');
        }
        ctx.fillStyle = groundGrad;
        ctx.fillRect(0, canvas.height - 12, canvas.width, 14);

        if (hasShield) {
          // Draw electrical energy waves for shield
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 3;
          ctx.shadowColor = '#eab308';
          ctx.shadowBlur = 15;
          ctx.beginPath();
          const amp = 4;
          const wavePhase = (timestamp / 120) % (Math.PI * 2);
          for (let x = 0; x < canvas.width; x += 10) {
            const y = canvas.height - 12 + Math.sin(x * 0.05 + wavePhase) * amp;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.shadowBlur = 0; // reset
        }

        // UPDATE & RENDER BALLS
        const keepBalls: Ball[] = [];
        for (const ball of ballsRef.current) {
          // Horizontal physics weave
          ball.pulsePhase += 0.04;
          const sinForce = Math.sin(ball.pulsePhase + ball.sinOffset) * ball.sinAmplitude;
          ball.x += ball.speedX + sinForce;
          ball.y += ball.speedY;

          // Wall bounces
          if (ball.x - ball.radius < 0) {
            ball.x = ball.radius;
            ball.speedX = -ball.speedX;
          } else if (ball.x + ball.radius > canvas.width) {
            ball.x = canvas.width - ball.radius;
            ball.speedX = -ball.speedX;
          }

          // Bottom ground collision detection
          if (ball.y - ball.radius > canvas.height - 12) {
            if (ball.isPowerUp) {
              // Missed powerups disappear harmlessly, no score loss
              continue;
            }
            if (ball.ballType === 'RED') {
              // Missed hazard bomb balls disappear harmlessly, player is rewarded for NOT popping it!
              continue;
            }
            if (ball.ballType === 'BOSS') {
              // Bounce BOSS back up so it doesn't fall off-limits
              ball.y = canvas.height - 110;
              ball.speedY = -Math.abs(ball.speedY) - 0.5;
              keepBalls.push(ball);
              continue;
            }

            // Missed normal ball!
            if (settings.gameMode === 'ZEN') {
              // In ZEN Mode, no losing lives! Simply show floating splash notation and relax
              synther.playPop(0.5);
              spawnShockwave(ball.x, canvas.height - 15, '#22c55e', 80);
              onStatsChange(prev => ({ ...prev, streak: 0 }));
              continue;
            }

            if (statsRef.current.shieldActive) {
              // Shield absorbs the blow!
              onStatsChange(prev => ({ ...prev, shieldActive: false, streak: 0 }));
              updatePowerUpsState(curr => curr.filter(p => p.type !== 'SHIELD'));
              synther.playMiss();
              triggerHaptic([100, 100]);
              spawnShockwave(ball.x, canvas.height - 15, '#eab308', 220);
            } else {
              // Deduct a life
              synther.playMiss();
              triggerHaptic([300]);
              spawnShockwave(ball.x, canvas.height - 15, '#f43f5e', 180);
              
              onStatsChange(prev => {
                const nextLives = prev.lives - 1;
                const nextStreak = 0; // Break multiplier streak
                if (nextLives <= 0) {
                  // Wait, avoid trigger over directly in loop sub-tick, fire separately
                  setTimeout(() => {
                    onGameOver();
                  }, 10);
                }
                return {
                  ...prev,
                  lives: nextLives,
                  streak: nextStreak,
                  ballsMissed: prev.ballsMissed + 1,
                };
              });
            }
            continue; // ball drops out of active list
          }

          // Draw the ball glowing effect
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
          
          ctx.shadowColor = ball.ballType === 'RED' ? '#ef4444' : ball.color;
          ctx.shadowBlur = ball.isPowerUp ? 18 : (ball.ballType === 'BOSS' ? 25 : 8);
          
          const grad = ctx.createRadialGradient(
            ball.x - ball.radius * 0.3,
            ball.y - ball.radius * 0.3,
            2,
            ball.x,
            ball.y,
            ball.radius
          );
          
          if (ball.ballType === 'RED') {
            grad.addColorStop(0, '#ff8888');
            grad.addColorStop(0.3, '#ef4444');
            grad.addColorStop(1, '#7f1d1d');
          } else if (ball.ballType === 'BLACK') {
            grad.addColorStop(0, '#475569');
            grad.addColorStop(0.4, '#0f172a');
            grad.addColorStop(1, '#000000');
          } else if (ball.ballType === 'GOLDEN') {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.3, '#fbbf24');
            grad.addColorStop(1, '#78350f');
          } else {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.3, ball.color);
            grad.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
          }
          
          ctx.fillStyle = grad;
          ctx.fill();

          // Stroke border
          ctx.strokeStyle = ball.ballType === 'RED' ? '#f43f5e' : (ball.isPowerUp ? '#fbbf24' : '#ffffff');
          ctx.lineWidth = (ball.isPowerUp || ball.ballType === 'BOSS') ? 3 : 1;
          ctx.stroke();

          // Specific interior graphic styles
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          
          if (ball.isPowerUp && ball.powerUpType) {
            ctx.font = 'bold 11px font-mono, monospace';
            let initial = ball.powerUpType.substring(0, 1);
            if (ball.powerUpType === 'GOLD') initial = '2X';
            ctx.fillText(initial, ball.x, ball.y);
          } else if (ball.ballType === 'RED') {
            ctx.font = 'bold 12px sans-serif';
            ctx.fillText('💣', ball.x, ball.y);
            // Draw dangerous spiked outline
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4 + timestamp / 600;
              const sx = ball.x + Math.cos(a) * ball.radius;
              const sy = ball.y + Math.sin(a) * ball.radius;
              const ex = ball.x + Math.cos(a) * (ball.radius + 6);
              const ey = ball.y + Math.sin(a) * (ball.radius + 6);
              ctx.moveTo(sx, sy);
              ctx.lineTo(ex, ey);
            }
            ctx.stroke();
          } else if (ball.ballType === 'BLACK') {
            ctx.font = 'bold 9px font-sans';
            ctx.fillStyle = '#ec4899';
            ctx.fillText('SPLIT', ball.x, ball.y);
          } else if (ball.ballType === 'GOLDEN') {
            ctx.font = 'bold 12px sans-serif';
            ctx.fillText('⭐', ball.x, ball.y);
          } else if (ball.elementWeakness) {
            ctx.font = 'bold 11px sans-serif';
            const sym = ball.elementWeakness === 'FIRE' ? '🔥' : (ball.elementWeakness === 'ICE' ? '❄' : '⚡');
            ctx.fillText(sym, ball.x, ball.y);
          }

          // Draw critical HP meter for the active Boss Spherion
          if (ball.ballType === 'BOSS' && ball.hp !== undefined && ball.maxHp !== undefined) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(ball.x - 50, ball.y - ball.radius - 20, 100, 6);
            ctx.fillStyle = '#f43f5e';
            const hpPercent = ball.hp / ball.maxHp;
            ctx.fillRect(ball.x - 50, ball.y - ball.radius - 20, 100 * hpPercent, 6);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.strokeRect(ball.x - 50, ball.y - ball.radius - 20, 100, 6);
            
            ctx.fillStyle = '#ffffff';
            ctx.font = '900 10px font-sans';
            ctx.shadowColor = '#000000';
            ctx.shadowBlur = 4;
            ctx.fillText(`SPHERION: ${ball.hp} HP`, ball.x, ball.y - ball.radius - 28);
            ctx.shadowBlur = 0;
            
            // Draw cool energy forcefields around boss
            ctx.strokeStyle = ball.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(ball.x, ball.y, ball.radius + 8 + Math.sin(timestamp / 100) * 4, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.shadowBlur = 0; // Reset blur for speed
          keepBalls.push(ball);
        }
        ballsRef.current = keepBalls;

        // UPDATE & RENDER SHOCKWAVES
        const keepWaves: Shockwave[] = [];
        for (const wave of shockwavesRef.current) {
          wave.currentRadius += 4.5;
          wave.alpha -= 0.025;
          if (wave.alpha > 0) {
            ctx.beginPath();
            ctx.arc(wave.x, wave.y, wave.currentRadius, 0, Math.PI * 2);
            ctx.strokeStyle = wave.color;
            ctx.globalAlpha = wave.alpha;
            ctx.lineWidth = wave.width;
            ctx.stroke();
            ctx.globalAlpha = 1.0; // reset
            keepWaves.push(wave);
          }
        }
        shockwavesRef.current = keepWaves;

        // UPDATE & RENDER PARTICLES
        const keepParticles: Particle[] = [];
        for (const p of particlesRef.current) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.gravity) p.vy += p.gravity;
          p.alpha -= p.decay;

          if (p.alpha > 0) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.alpha;
            ctx.fill();
            ctx.globalAlpha = 1.0;
            keepParticles.push(p);
          }
        }
        particlesRef.current = keepParticles;

        // UPDATE & RENDER FLOATING TEXTS list
        const keepTexts: any[] = [];
        for (const t of floatingTextsRef.current) {
          t.y += t.vy;
          t.alpha -= 0.02;
          if (t.alpha > 0) {
            ctx.save();
            ctx.globalAlpha = t.alpha;
            ctx.font = `black 900 italic tracking-wide ${Math.floor(13 * t.scale)}px sans-serif`;
            ctx.fillStyle = t.color;
            ctx.shadowColor = '#000000';
            ctx.shadowBlur = 4;
            ctx.textAlign = 'center';
            ctx.fillText(t.text, t.x, t.y);
            ctx.restore();
            keepTexts.push(t);
          }
        }
        floatingTextsRef.current = keepTexts;

        // UPDATE & RENDER CURSOR TRAIL & LINES
        // Generate cursor sparkle lines trailing
        if (controlMode === 'MOUSE' || handData.handDetected) {
          const col = controlMode === 'MOUSE' ? '#6366f1' : (handData.isPinching ? '#22c55e' : '#a855f7');
          lineSparklesRef.current.push({
            x: cursorRef.current.x,
            y: cursorRef.current.y,
            color: col,
            size: 4 + Math.random() * 4,
            alpha: 1.0,
          });
        }

        const keepSparkles: SparkleLine[] = [];
        for (const sp of lineSparklesRef.current) {
          sp.alpha -= 0.04;
          if (sp.alpha > 0) {
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
            ctx.fillStyle = sp.color;
            ctx.globalAlpha = sp.alpha;
            ctx.fill();
            ctx.globalAlpha = 1.0;
            keepSparkles.push(sp);
          }
        }
        lineSparklesRef.current = keepSparkles;


        // RENDER SMOOTHED USER CURSOR
        let currentPointerModeActive = false;
        const activeHand = (window as any).__lastHandData || handDataRef.current;
        if (controlMode === 'CAMERA_HAND' && activeHand && activeHand.indexTip) {
          const targetCoordsX = activeHand.indexTip.x * canvas.width;
          const targetCoordsY = activeHand.indexTip.y * canvas.height;

          // Initialize immediately if starting at origin to prevent sliding entry lag
          if (cursorRef.current.x === 0 && cursorRef.current.y === 0) {
            cursorRef.current.x = targetCoordsX;
            cursorRef.current.y = targetCoordsY;
          }

          // Calculate displacement to adapt LERP weight dynamically (acting like a lightweight 1euro filter)
          const dx = targetCoordsX - cursorRef.current.x;
          const dy = targetCoordsY - cursorRef.current.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          // Enhanced LERP weights for snappy feel and zero delay
          const minLerp = 0.40;
          const maxLerp = 0.95;
          const speedThreshold = 50; // Lower threshold to activate speed-based response quicker
          const lerpFactor = minLerp + (maxLerp - minLerp) * Math.min(1.0, dist / speedThreshold);

          cursorRef.current.x += dx * lerpFactor;
          cursorRef.current.y += dy * lerpFactor;
          currentPointerModeActive = true;

          // Track pinch click transition
          isPinchingRef.current = activeHand.isPinching;
          if (isPinchingRef.current) {
            // Trigger immediate pop on initial pinch, and continuous slice popping when dragging while pinched
            attemptPopAt(cursorRef.current.x, cursorRef.current.y, true);
          } else {
            // Under hover pop
            attemptPopAt(cursorRef.current.x, cursorRef.current.y, false);
          }
          prevPinchingRef.current = isPinchingRef.current;

        } else if (controlMode === 'MOUSE') {
          // Simply match cursor properties
          currentPointerModeActive = true;
          // Hover pops on mouse drag, or just hover directly
          attemptPopAt(cursorRef.current.x, cursorRef.current.y, false);
        }

        // Render actual Cursor marker rings
        if (currentPointerModeActive) {
          const isCamPinch = controlMode === 'CAMERA_HAND' && activeHand && activeHand.isPinching;
          
          ctx.save();
          // Draw pointer ring glow
          ctx.shadowColor = isCamPinch ? '#22c55e' : '#818cf8';
          ctx.shadowBlur = 15;
          ctx.beginPath();
          ctx.arc(cursorRef.current.x, cursorRef.current.y, isCamPinch ? 12 : 18, 0, Math.PI * 2);
          ctx.strokeStyle = isCamPinch ? '#22c55e' : '#ffffff';
          ctx.lineWidth = isCamPinch ? 5 : 2.5;
          ctx.stroke();

          // Outer crosshairs
          ctx.beginPath();
          ctx.arc(cursorRef.current.x, cursorRef.current.y, isCamPinch ? 5 : 6, 0, Math.PI * 2);
          ctx.fillStyle = isCamPinch ? '#22c55e' : '#818cf8';
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }

      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [gameState, controlMode, settings, dimensions, spawnBall, onGameOver]);

  // Clean state variables when starting a fresh round
  useEffect(() => {
    if (gameState === 'PLAYING') {
      ballsRef.current = [];
      particlesRef.current = [];
      shockwavesRef.current = [];
      lineSparklesRef.current = [];
      floatingTextsRef.current = [];
      bossActiveRef.current = false;
      nextBossScoreRef.current = 100;
      lastBossSpawnTimeRef.current = 0;
    }
  }, [gameState]);

  // Hook mouse coordinates directly for fast mouse tracking
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (controlMode !== 'MOUSE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    cursorRef.current.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    cursorRef.current.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  };

  // Click handler to force popping things instantly underneath
  const handleMouseClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (controlMode !== 'MOUSE') return;
    attemptPopAt(cursorRef.current.x, cursorRef.current.y, true);
  };

  // Touch handlers for mobile/tablet drag support
  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (controlMode !== 'MOUSE') return;
    const canvas = canvasRef.current;
    if (!canvas || e.touches.length === 0) return;

    const touch = e.touches[0];
    if (!touch) return;
    const rect = canvas.getBoundingClientRect();
    cursorRef.current.x = ((touch.clientX - rect.left) / rect.width) * canvas.width;
    cursorRef.current.y = ((touch.clientY - rect.top) / rect.height) * canvas.height;

    // Direct pop on touch swipe
    attemptPopAt(cursorRef.current.x, cursorRef.current.y, false);
  };

  return (
    <div id="game_canvas_frame_root" className="relative flex-1 bg-black/35 border-2 border-white/5 rounded-[40px] overflow-hidden flex flex-col justify-between shadow-[0_0_50px_rgba(0,0,0,0.5)]" ref={containerRef}>
      {/* Upper floating game stat widgets */}
      <div className="absolute top-5 left-5 right-5 z-20 pointer-events-none flex flex-wrap items-center justify-between gap-3">
        {/* Streak / Combo widget */}
        <div className="flex gap-3 items-center">
          <div className="px-4 py-2 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 flex items-center gap-2 shadow-xl">
            <Flame className={`h-4 w-4 ${stats.streak >= 5 ? 'text-pink-500 animate-pulse' : 'text-slate-400'}`} />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              STREAK: <strong className="text-white font-black">{stats.streak}</strong>
            </span>
          </div>

          {stats.streak >= 5 && (
            <div className="px-3.5 py-1.5 bg-white text-black rounded-xl text-[10px] font-black uppercase tracking-widest animate-bounce shadow-[0_0_15px_rgba(255,255,255,0.2)]">
              ×{Math.max(1, Math.floor(stats.streak / 5))} Bonus!
            </div>
          )}
        </div>

        {/* Dynamic active powerup timers list */}
        <div className="flex gap-2 items-center">
          {activePowerUps.map((pu) => (
            <div
              key={pu.type}
              className="px-4 py-2 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 flex items-center gap-2.5 shadow-xl animate-fadeIn text-xs font-bold uppercase tracking-wider text-white"
            >
              {pu.type === 'FREEZE' && (
                <>
                  <Snowflake size={14} className="text-cyan-400 animate-spin" />
                  <span className="text-cyan-300 font-extrabold text-[10px]">SLOWMOTION</span>
                </>
              )}
              {pu.type === 'BLAST' && (
                <>
                  <Flame size={14} className="text-orange-400 animate-bounce" />
                  <span className="text-orange-300 font-extrabold text-[10px]">TACTICAL CLEAR</span>
                </>
              )}
              {pu.type === 'SHIELD' && (
                <>
                  <ShieldAlert size={14} className="text-pink-400 animate-pulse" />
                  <span className="text-pink-300 font-extrabold text-[10px]">SHIELD</span>
                </>
              )}
              {pu.type === 'GOLD' && (
                <>
                  <Award size={14} className="text-yellow-400 animate-pulse" />
                  <span className="text-yellow-350 font-extrabold text-[10px]">GOLD 2X</span>
                </>
              )}

              {/* Progress visual pill percentage */}
              <span className="text-[10px] text-slate-400 font-mono">
                {Math.ceil(pu.durationLeft / 1000)}s
              </span>

              <div className="w-12 h-1 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full ${
                    pu.type === 'FREEZE' ? 'bg-cyan-500' :
                    pu.type === 'BLAST' ? 'bg-orange-500' :
                    pu.type === 'SHIELD' ? 'bg-pink-500 shadow-[0_0_10px_#ec4899]' : 'bg-yellow-500'
                  }`}
                  style={{ width: `${(pu.durationLeft / pu.maxDuration) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Drawing Stage canvas */}
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onClick={handleMouseClick}
        onTouchMove={handleTouchMove}
        onTouchStart={handleTouchMove}
        className="w-full h-full block cursor-crosshair select-none bg-transparent"
      />

      {/* Overlay indicator to begin */}
      {gameState === 'PAUSED' && (
        <div id="game_pause_overlay" className="absolute inset-0 z-30 bg-[#050112]/80 backdrop-blur-md flex flex-col items-center justify-center text-center p-4">
          <div className="p-8 bg-black/40 border-2 border-white/5 rounded-[40px] max-w-sm w-full shadow-2xl backdrop-blur-md">
            <Zap className="text-white mx-auto mb-4 animate-pulse drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]" size={48} />
            <h3 className="text-xl font-black italic tracking-tighter text-white uppercase">GAME PAUSED</h3>
            <p className="text-xs text-slate-400 mt-2">Ready to resume popping?</p>
          </div>
        </div>
      )}
    </div>
  );
}
