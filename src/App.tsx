/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Gamepad2,
  Heart,
  RotateCcw,
  HelpCircle,
  Trophy,
  Play,
  Volume2,
  VolumeX,
  Pause,
  Camera,
  Laptop,
  ChevronLeft,
  Settings,
  Sparkles,
  Flame,
  Award
} from 'lucide-react';
import { GameState, ControlMode, HandData, GameSettings, GameStats } from './types';
import WebcamTracker from './components/WebcamTracker';
import GameCanvas from './components/GameCanvas';
import MainDashboard from './components/MainDashboard';
import { synther } from './utils/audio';

export default function App() {
  // Pull historical landmarks from local browser storage cache
  const [highScore, setHighScore] = useState<number>(() => {
    return Number(localStorage.getItem('ball_popper_high_score') || '0');
  });
  const [totalPopped, setTotalPopped] = useState<number>(() => {
    return Number(localStorage.getItem('ball_popper_total_popped') || '0');
  });

  // Game Coordination States
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [controlMode, setControlMode] = useState<ControlMode>('MOUSE');
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);

  // Interactive Live Hand Tracking Stream Coordinates
  const [handData, setHandData] = useState<HandData>({
    indexTip: null,
    thumbTip: null,
    isPinching: false,
    rawPinchDist: 1.0,
    handDetected: false,
  });

  // Player Settings Toggles
  const [settings, setSettings] = useState<GameSettings>({
    muted: false,
    hapticEnabled: true,
    gestureType: 'HOVER',
    pinchSensitivity: 0.5,
    cameraMirrored: true,
    gameMode: 'CLASSIC',
    elementType: 'FIRE',
    cameraAsBackground: false,
  });

  // Core Game Session Stats
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    highScore: highScore,
    level: 1,
    streak: 0,
    ballsPopped: 0,
    ballsMissed: 0,
    lives: 3,
    shieldActive: false,
  });

  // Setup initial mute status inside synth singleton
  useEffect(() => {
    synther.setMuted(settings.muted);
  }, [settings.muted]);

  // Synchronize high score to disk
  useEffect(() => {
    if (stats.score > highScore) {
      setHighScore(stats.score);
      localStorage.setItem('ball_popper_high_score', stats.score.toString());
    }
  }, [stats.score, highScore]);

  // Synchronize historical lifetime stats
  useEffect(() => {
    if (stats.ballsPopped > 0) {
      const incremented = totalPopped + 1;
      setTotalPopped(curr => curr + 1);
      localStorage.setItem('ball_popper_total_popped', incremented.toString());
    }
  }, [stats.ballsPopped]);

  // Trigger sound engine first click interaction unlock helper
  const unlockAudioContext = () => {
    synther.playPop(1.0);
  };

  const handleStartGame = () => {
    unlockAudioContext();
    const isHardcore = settings.gameMode === 'HARDCORE';
    if (isHardcore) {
      setControlMode('CAMERA_HAND');
    }
    setStats({
      score: 0,
      highScore: highScore,
      level: 1,
      streak: 0,
      ballsPopped: 0,
      ballsMissed: 0,
      lives: isHardcore ? 1 : (settings.gameMode === 'ZEN' ? 999 : 3),
      shieldActive: false,
    });
    setGameState('PLAYING');
    synther.playPop(1.2);
  };

  const handleGameOverTrigger = () => {
    setGameState('GAME_OVER');
    synther.playGameOver();
  };

  const handleRetryGame = () => {
    handleStartGame();
  };

  const togglePause = () => {
    if (gameState === 'PLAYING') {
      setGameState('PAUSED');
      synther.playPop(0.8);
    } else if (gameState === 'PAUSED') {
      setGameState('PLAYING');
      setShowLeaveConfirm(false);
      synther.playPop(1.2);
    }
  };

  const handleLeaveClick = () => {
    if (gameState === 'PLAYING' || gameState === 'PAUSED') {
      if (gameState === 'PLAYING') {
        setGameState('PAUSED');
      }
      setShowLeaveConfirm(true);
      synther.playPop(0.8);
    } else {
      setGameState('MENU');
      setShowLeaveConfirm(false);
    }
  };

  const handleCancelLeave = () => {
    setShowLeaveConfirm(false);
    setGameState('PLAYING');
    synther.playPop(1.1);
  };

  const handleConfirmLeave = () => {
    setShowLeaveConfirm(false);
    setGameState('MENU');
    synther.playPop(0.6);
  };

  return (
    <div id="app_frame" className="min-h-screen bg-[#050112] text-white flex flex-col font-sans select-none antialiased relative overflow-hidden">
      
      {/* Background Decorative Element Glows */}
      <div className="absolute top-0 left-0 w-full h-full opacity-35 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-15%] w-[45%] h-[45%] bg-purple-650 rounded-full blur-[140px]" />
        <div className="absolute bottom-[-10%] right-[-15%] w-[55%] h-[55%] bg-indigo-700/60 rounded-full blur-[160px]" />
      </div>

      {/* Header Bar */}
      <header className="border-b border-white/5 bg-black/45 backdrop-blur-md sticky top-0 z-40 px-4 py-3 md:px-8 relative">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          
          {/* Logo element */}
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-2xl bg-white text-black shadow-[0_0_20px_rgba(255,255,255,0.15)] flex items-center justify-center">
              <Gamepad2 size={18} />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-[0.3em] text-blue-400 font-bold leading-tight">Current Session</span>
              <span className="font-black italic tracking-tighter text-xl text-white">BALL POPPER</span>
            </div>
          </div>

          {/* Real-time stats header strip */}
          {gameState === 'PLAYING' && (
            <div className="flex items-center gap-6 md:gap-10 bg-white/5 border border-white/10 rounded-[20px] px-6 py-2.5 shadow-2xl backdrop-blur-md">
              {/* Score display */}
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400 mb-0.5">SCORE</span>
                <span className="text-2xl md:text-3xl font-black italic tracking-tighter leading-none text-white">
                  {stats.score.toLocaleString()}
                  <span className="text-blue-500 text-xs ml-1.5 not-italic font-bold uppercase">PTS</span>
                </span>
              </div>

              {/* Level indicator */}
              <div className="flex flex-col border-l border-white/10 pl-6">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400 mb-0.5">LEVEL</span>
                <span className="font-mono text-lg font-black text-white leading-none">LVL {stats.level}</span>
              </div>

              {/* Lives blocks rendering */}
              <div className="flex flex-col border-l border-white/10 pl-6">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-pink-400 mb-0.5">LIVES</span>
                {settings.gameMode === 'ZEN' ? (
                  <span className="text-pink-500 text-lg font-black tracking-tight leading-none drop-shadow-[0_0_10px_#ec4899]">
                    ∞ <span className="text-[10px] text-slate-400 font-bold ml-1 uppercase">ZEN</span>
                  </span>
                ) : settings.gameMode === 'HARDCORE' ? (
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="w-3.5 h-3.5 rounded-sm bg-red-600 shadow-[0_0_12px_#dc2626] animate-pulse" />
                    <span className="text-[10px] text-red-500 font-black tracking-wider uppercase">1 LIFE LIMIT</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mt-1">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-3.5 h-3.5 rounded-sm transition-all duration-300 ${
                          i < stats.lives
                            ? 'bg-pink-500 shadow-[0_0_12px_#ec4899]'
                            : 'bg-white/10 border border-white/5'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Navigation widgets */}
          <div className="flex items-center gap-3">
            {gameState !== 'MENU' && (
              <button
                onClick={handleLeaveClick}
                className="bg-white/10 hover:bg-white/20 transition-all text-white px-5 py-2 border border-white/20 rounded-2xl cursor-pointer text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              >
                <ChevronLeft size={14} />
                <span>LEAVE</span>
              </button>
            )}

            {gameState === 'MENU' && (
              <button
                onClick={() => setGameState('HOW_TO_PLAY')}
                className="bg-white/10 hover:bg-white/20 transition-all text-white px-5 py-2 border border-white/20 rounded-2xl cursor-pointer text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              >
                <HelpCircle size={14} className="text-indigo-400" />
                <span>CONTROLS</span>
              </button>
            )}

            {gameState === 'PLAYING' && (
              <button
                onClick={togglePause}
                className="p-2.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-2xl text-white transition cursor-pointer"
                title="Pause Game"
              >
                <Pause size={15} />
              </button>
            )}
          </div>

        </div>
      </header>

      {/* Main gaming panels */}
      <main className="flex-1 flex flex-col max-w-7xl w-full mx-auto p-4 md:p-6 overflow-hidden">
        
        {/* Menu & calibration panels */}
        {(gameState === 'MENU' || gameState === 'HOW_TO_PLAY') ? (
          <MainDashboard
            gameState={gameState}
            setGameState={setGameState}
            settings={settings}
            setSettings={setSettings}
            controlMode={controlMode}
            setControlMode={setControlMode}
            stats={stats}
            onStartGame={handleStartGame}
          />
        ) : (
          <div className="flex-1 flex flex-col md:flex-row gap-6 h-full min-h-[480px]">
            
            {/* Side-by-side tracker for webcam feed interaction */}
            {(controlMode === 'CAMERA_HAND' || settings.cameraAsBackground) && (
              <div className={`w-full md:w-80 shrink-0 flex flex-col gap-4 ${controlMode !== 'CAMERA_HAND' ? 'hidden' : ''}`}>
                <WebcamTracker
                  onHandUpdate={setHandData}
                  settings={settings}
                  isActive={true}
                />

                {/* Auxiliary instructions when camera is running */}
                {gameState === 'PLAYING' && (
                  <div className="hidden md:block p-4 bg-slate-905 border border-slate-900/60 rounded-2xl">
                    <span className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider block">QUICK REMINDER</span>
                    <p className="text-xs text-slate-400 leading-relaxed mt-1 font-sans">
                      Keep your entire hand visible within the camera frame overlay on the top. Avoid harsh backlights, which can interfere with finger detection filters.
                    </p>
                    <div className="flex items-center gap-1.5 mt-3 text-xs font-semibold text-slate-300">
                      <span>Input Mode:</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-950 border border-purple-800 text-purple-400 uppercase font-mono font-black">WEBCAM HAND</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Core Canvas stage card */}
            {gameState !== 'HOW_TO_PLAY' && (
              <div className="flex-1 flex flex-col relative z-10">
                {gameState === 'GAME_OVER' ? (
                  <div id="game_over_scoreboard" className="flex-1 bg-black/40 border-2 border-white/5 rounded-[40px] p-8 md:p-14 text-center flex flex-col items-center justify-center relative overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.8)] backdrop-blur-sm">
                    {/* Golden/indigo overlay glow */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-pink-500/10 blur-[100px] rounded-full pointer-events-none" />

                    <Award className="text-pink-500 mb-6 animate-pulse shrink-0 drop-shadow-[0_0_10px_#ec4899]" size={64} />
                    <h2 className="text-4xl md:text-5xl font-black italic tracking-tighter text-white uppercase">GAME OVER</h2>
                    <p className="text-sm font-mono text-slate-400 mt-2">The lava floor has overwhelmed your core systems!</p>

                    {/* Stats score card display */}
                    <div className="grid grid-cols-2 gap-4 mt-8 max-w-sm w-full">
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl flex flex-col justify-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">FINAL SCORE</span>
                        <span className="text-2xl font-black text-blue-400 mt-1">{stats.score.toLocaleString()}</span>
                      </div>
                      
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl flex flex-col justify-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">HIGH SCORE</span>
                        <span className="text-2xl font-black text-pink-500 mt-1">{stats.highScore.toLocaleString()}</span>
                      </div>

                      <div className="bg-white/5 border border-white/15 p-3.5 rounded-2xl flex flex-col justify-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">POPPED BYTES</span>
                        <span className="text-lg font-bold text-white mt-1">{stats.ballsPopped}</span>
                      </div>

                      <div className="bg-white/5 border border-white/15 p-3.5 rounded-2xl flex flex-col justify-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">MAX LEVEL</span>
                        <span className="text-lg font-bold text-purple-400 mt-1">LVL {stats.level}</span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 mt-10 w-full max-w-sm shrink-0">
                      <button
                        onClick={handleRetryGame}
                        className="flex-1 py-4 bg-white text-black hover:bg-slate-105 active:scale-[0.98] font-black rounded-2xl transition duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.15)] text-xs uppercase tracking-wider"
                      >
                        <RotateCcw size={14} />
                        PLAY YET AGAIN
                      </button>

                      <button
                        onClick={() => setGameState('MENU')}
                        className="py-4 px-8 rounded-2xl border-2 border-white/15 hover:bg-white/10 text-white text-xs font-black uppercase tracking-wider transition duration-200 cursor-pointer"
                      >
                        MENU
                      </button>
                    </div>

                  </div>
                ) : (
                  <>
                    <GameCanvas
                      gameState={gameState}
                      controlMode={controlMode}
                      handData={handData}
                      settings={settings}
                      stats={stats}
                      onStatsChange={setStats}
                      onGameOver={handleGameOverTrigger}
                    />

                    {/* Paused & Leave Confirmation Glassmorphic Overlay Panels */}
                    {gameState === 'PAUSED' && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-md rounded-[40px] z-[45] flex flex-col items-center justify-center p-6 text-center border-2 border-white/5 animate-fade-in">
                        {showLeaveConfirm ? (
                          <div className="max-w-md w-full p-8 bg-slate-900/95 rounded-[30px] border border-red-500/30 shadow-[0_0_50px_rgba(239,68,68,0.2)] flex flex-col items-center">
                            <span className="text-4xl mb-3">⚠️</span>
                            <h3 className="text-2xl font-black italic tracking-tight text-white uppercase">ABANDON ROUND?</h3>
                            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                              Are you sure you want to stop playing? All current progress, active level multipliers, and streak scores will be discarded.
                            </p>
                            <div className="flex gap-4 mt-6 w-full shrink-0">
                              <button
                                onClick={handleConfirmLeave}
                                className="flex-1 py-3 bg-red-600 hover:bg-red-700 active:scale-[0.98] transition font-black rounded-xl text-[11px] uppercase tracking-wider text-white shadow-[0_0_15px_rgba(220,38,38,0.3)] cursor-pointer"
                              >
                                YES, EXIT
                              </button>
                              <button
                                onClick={handleCancelLeave}
                                className="flex-1 py-3 bg-white/10 hover:bg-white/15 active:scale-[0.98] transition font-bold rounded-xl text-[11px] uppercase tracking-wider text-slate-350 cursor-pointer border border-white/10"
                              >
                                NO, CONTINUE
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="max-w-md w-full p-8 bg-slate-900/95 rounded-[30px] border border-blue-500/30 shadow-[0_0_50px_rgba(59,130,246,0.25)] flex flex-col items-center">
                            <span className="text-4xl mb-4 animate-bounce">⏸️</span>
                            <h3 className="text-2xl font-black italic tracking-tight text-white uppercase">GAME PAUSED</h3>
                            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                              Your current score of <strong className="text-sky-450 font-mono text-sm">{stats.score}</strong> is securely buffered. Take a deep breath!
                            </p>
                            
                            {/* Stats Info blocks */}
                            <div className="grid grid-cols-2 gap-3.5 my-5 w-full bg-black/40 p-3.5 rounded-2xl border border-white/5 shrink-0">
                              <div className="flex flex-col text-left">
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest leading-none mb-0.5">LEVEL REACHED</span>
                                <span className="text-sm font-black text-purple-400">LVL {stats.level}</span>
                              </div>
                              <div className="flex flex-col text-left">
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest leading-none mb-0.5">CURRENT STREAK</span>
                                <span className="text-sm font-black text-pink-400">COMBO x{stats.streak}</span>
                              </div>
                            </div>

                            <button
                              onClick={togglePause}
                              className="w-full py-4 bg-gradient-to-r from-blue-500 to-indigo-650 hover:scale-[1.01] active:scale-[0.99] transition font-black text-white text-xs uppercase tracking-wider rounded-xl shadow-[0_0_25px_rgba(99,102,241,0.45)] cursor-pointer flex items-center justify-center gap-2 shrink-0"
                            >
                              <Play size={13} fill="currentColor" />
                              RESUME PLAYING
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

          </div>
        )}
      </main>
    </div>
  );
}
