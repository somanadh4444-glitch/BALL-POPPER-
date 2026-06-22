/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Play, Sparkles, Volume2, VolumeX, Shield, Award, Flame, MousePointer, Camera, Zap, HelpCircle, RefreshCw, Smartphone } from 'lucide-react';
import { GameSettings, GameStats, ControlMode, GameState, GestureType, GameMode, ElementType } from '../types';
import { synther } from '../utils/audio';

interface MainDashboardProps {
  gameState: GameState;
  setGameState: (state: GameState) => void;
  settings: GameSettings;
  setSettings: React.Dispatch<React.SetStateAction<GameSettings>>;
  controlMode: ControlMode;
  setControlMode: (mode: ControlMode) => void;
  stats: GameStats;
  onStartGame: () => void;
}

export default function MainDashboard({
  gameState,
  setGameState,
  settings,
  setSettings,
  controlMode,
  setControlMode,
  stats,
  onStartGame,
}: MainDashboardProps) {

  const handleMuteToggle = () => {
    const isMuted = !settings.muted;
    synther.setMuted(isMuted);
    setSettings((prev) => ({ ...prev, muted: isMuted }));
    if (!isMuted) synther.playPop(1.5);
  };

  const handleHapticToggle = () => {
    const active = !settings.hapticEnabled;
    setSettings((prev) => ({ ...prev, hapticEnabled: active }));
    if (active) {
      try {
        if ('vibrate' in navigator) {
          navigator.vibrate([40, 40]);
        }
      } catch (e) {}
    }
  };

  const handleModeChange = (mode: ControlMode) => {
    setControlMode(mode);
    synther.playPop(1.2);
  };

  const handleGestureChange = (type: GestureType) => {
    setSettings((prev) => ({ ...prev, gestureType: type }));
    synther.playPop(1.4);
  };

  const testHapticVibe = () => {
    try {
      if ('vibrate' in navigator) {
        navigator.vibrate([100]);
      }
    } catch (e) {}
  };

  return (
    <div id="dashboard_panel" className="w-full max-w-4xl mx-auto flex flex-col gap-8 p-1 md:p-4 select-none relative z-10">
      
      {/* Title Hero Block */}
      <div className="text-center py-10 md:py-12 bg-black/40 backdrop-blur-md border-2 border-white/5 rounded-[40px] relative overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.8)]">
        {/* Glow effect */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-36 bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />

        <div className="flex justify-center items-center gap-3 mb-2">
          <span className="text-[10px] uppercase tracking-[0.3em] text-blue-400 font-bold">Interactive Canvas Spectacle</span>
        </div>

        <h1 className="text-5xl md:text-6xl font-black italic tracking-tighter leading-none text-white uppercase mb-4">
          BALL POPPER
        </h1>
        <p className="text-xs md:text-sm text-slate-400 font-sans max-w-md mx-auto leading-relaxed">
          Destroy falling spheres before they hit the lava zone! Build up multipliers with flawless timing and capture dynamic powerups.
        </p>

        {/* Global Sound and Vibration Controls */}
        <div className="flex items-center justify-center gap-3 mt-6">
          <button
            onClick={handleMuteToggle}
            className={`px-5 py-2.5 rounded-2xl border transition duration-200 flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider ease-out cursor-pointer ${
              settings.muted
                ? 'bg-[#ec4899]/10 border-[#ec4899]/30 text-pink-400'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
          >
            {settings.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {settings.muted ? 'MUTED' : 'AUDIO ON'}
          </button>

          <button
            onClick={handleHapticToggle}
            className={`px-5 py-2.5 rounded-2xl border transition duration-200 flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider ease-out cursor-pointer ${
              !settings.hapticEnabled
                ? 'bg-white/5 border-white/5 text-slate-500'
                : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-350 hover:bg-indigo-500/20'
            }`}
          >
            <Smartphone size={14} />
            {settings.hapticEnabled ? 'HAPTICS ON' : 'HAPTICS OFF'}
          </button>
        </div>
      </div>

      {gameState === 'MENU' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 relative z-10">
          {/* Main Selection Area */}
          <div className="md:col-span-7 flex flex-col gap-6">

            {/* Game Mode Cards */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-6 shadow-2xl">
              <span className="text-[10px] uppercase tracking-[0.2em] text-pink-400 font-bold mb-4 block">SELECT GAME MODE</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, gameMode: 'CLASSIC' }));
                    synther.playPop(1.1);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    settings.gameMode === 'CLASSIC'
                      ? 'bg-gradient-to-br from-white to-slate-100 text-black border-transparent shadow-[0_0_20px_rgba(255,255,255,0.1)]'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-black uppercase tracking-wider block">🟢 CLASSIC</span>
                  <span className={`text-[9.5px] font-sans mt-1 block leading-tight ${settings.gameMode === 'CLASSIC' ? 'text-slate-700' : 'text-slate-400'}`}>
                    3 Lives. Score progression.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, gameMode: 'SURVIVAL' }));
                    synther.playPop(1.3);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    settings.gameMode === 'SURVIVAL'
                      ? 'bg-gradient-to-br from-white to-slate-100 text-black border-transparent shadow-[0_0_20px_rgba(255,255,255,0.1)]'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-black uppercase tracking-wider block">⚡ SURVIVAL</span>
                  <span className={`text-[9.5px] font-sans mt-1 block leading-tight ${settings.gameMode === 'SURVIVAL' ? 'text-slate-700' : 'text-slate-400'}`}>
                    Speed climbs forever.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, gameMode: 'ZEN' }));
                    synther.playPop(1.5);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    settings.gameMode === 'ZEN'
                      ? 'bg-gradient-to-br from-white to-slate-100 text-black border-transparent shadow-[0_0_20px_rgba(255,255,255,0.1)]'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-black uppercase tracking-wider block">🌸 ZEN MODE</span>
                  <span className={`text-[9.5px] font-sans mt-1 block leading-tight ${settings.gameMode === 'ZEN' ? 'text-slate-700' : 'text-slate-400'}`}>
                    Relaxing. No losing limits!
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, gameMode: 'HARDCORE' }));
                    synther.playPop(0.8);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    settings.gameMode === 'HARDCORE'
                      ? 'bg-gradient-to-br from-rose-500 to-red-600 text-white border-transparent shadow-[0_0_20px_rgba(239,68,68,0.35)]'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-black uppercase tracking-wider block">💀 HARDCORE</span>
                  <span className={`text-[9.5px] font-sans mt-1 block leading-tight ${settings.gameMode === 'HARDCORE' ? 'text-rose-100' : 'text-rose-450'}`}>
                    Webcam only, 1 life limit! Fast.
                  </span>
                </button>
              </div>
            </div>

            {/* Element Weapon Choice */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-6 shadow-2xl">
              <span className="text-[10px] uppercase tracking-[0.2em] text-pink-400 font-bold mb-4 block">
                CHOOSE ELEMENTAL MAGIC WEAPON
              </span>
              <p className="text-[10.5px] text-slate-400 mb-3 leading-relaxed">
                Popping matching weakness spheres gives <strong className="text-white">DOUBLE SCORE</strong> & elemental pop chain reactions!
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, elementType: 'FIRE' }));
                    synther.playPop(0.7);
                  }}
                  className={`p-2 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    settings.elementType === 'FIRE'
                      ? 'bg-gradient-to-br from-orange-500 to-red-650 text-white border-transparent shadow-[0_0_20px_rgba(249,115,22,0.3)] font-black'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-lg">🔥</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">FIRE</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, elementType: 'ICE' }));
                    synther.playPop(1.5);
                  }}
                  className={`p-2 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    settings.elementType === 'ICE'
                      ? 'bg-gradient-to-br from-cyan-400 to-blue-600 text-white border-transparent shadow-[0_0_20px_rgba(6,182,212,0.3)] font-black'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-lg">❄️</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">ICE</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(prev => ({ ...prev, elementType: 'LIGHTNING' }));
                    synther.playPop(2.0);
                  }}
                  className={`p-2 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    settings.elementType === 'LIGHTNING'
                      ? 'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white border-transparent shadow-[0_0_20px_rgba(168,85,247,0.3)] font-black'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <span className="text-lg">⚡</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">THUNDER</span>
                </button>
              </div>
            </div>

            {/* AR Live Webcam Background Toggle */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-5 shadow-2xl flex flex-col sm:flex-row items-center gap-4 justify-between">
              <div>
                <h4 className="text-xs font-black text-white">📷 AR CAMERA ROOM ENVIRONMENT</h4>
                <p className="text-[10.5px] text-slate-400 mt-1 max-w-[280px] leading-snug">
                  Unites live camera behind standard grid, bringing falling drops right into your room context!
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSettings(prev => ({ ...prev, cameraAsBackground: !prev.cameraAsBackground }));
                  synther.playPop(1.3);
                }}
                className={`px-4 py-2 w-full sm:w-auto text-center rounded-xl text-[10px] font-mono font-black border tracking-wider cursor-pointer transition-all ${
                  settings.cameraAsBackground
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 border-transparent text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {settings.cameraAsBackground ? 'AR BACKDROP ACTIVE' : 'GRID BACKDROP'}
              </button>
            </div>
            
            {/* Control Option Cards */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-6 shadow-2xl">
              <span className="text-[10px] uppercase tracking-[0.2em] text-blue-400 font-bold mb-4 block">CHOOSE CONTROL INPUT</span>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Camera Gesture Control Option */}
                <button
                  onClick={() => handleModeChange('CAMERA_HAND')}
                  className={`p-5 rounded-2xl border text-left transition-all duration-300 flex flex-col justify-between cursor-pointer ${
                    controlMode === 'CAMERA_HAND'
                      ? 'bg-white text-black border-transparent shadow-[0_0_25px_rgba(255,255,255,0.15)] font-bold'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <div className="flex justify-between items-center w-full mb-4">
                    <Camera size={24} className={controlMode === 'CAMERA_HAND' ? 'text-black' : 'text-slate-400'} />
                    <span className={`font-mono text-[9px] px-2 py-0.5 rounded font-extrabold uppercase ${controlMode === 'CAMERA_HAND' ? 'bg-black text-white' : 'bg-white/10 text-white'}`}>WEBCAM</span>
                  </div>
                  <h3 className="font-extrabold text-sm tracking-tight">Option 1: Gesture Camera</h3>
                  <p className={`text-[11px] mt-2 leading-relaxed font-sans ${controlMode === 'CAMERA_HAND' ? 'text-slate-800' : 'text-slate-400'}`}>
                    Uses AI computer-vision to track index finger tip position through standard laptop webcam. Pop in mid-air via physical pinches!
                  </p>
                </button>

                {/* Mouse Option */}
                <button
                  onClick={() => handleModeChange('MOUSE')}
                  className={`p-5 rounded-2xl border text-left transition-all duration-300 flex flex-col justify-between cursor-pointer ${
                    controlMode === 'MOUSE'
                      ? 'bg-white text-black border-transparent shadow-[0_0_25px_rgba(255,255,255,0.15)] font-bold'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <div className="flex justify-between items-center w-full mb-4">
                    <MousePointer size={22} className={controlMode === 'MOUSE' ? 'text-black' : 'text-slate-400'} />
                    <span className={`font-mono text-[9px] px-2 py-0.5 rounded font-extrabold uppercase ${controlMode === 'MOUSE' ? 'bg-black text-white' : 'bg-white/10 text-white'}`}>MOUSE</span>
                  </div>
                  <h3 className="font-extrabold text-sm tracking-tight">Option 2: Classic Mouse</h3>
                  <p className={`text-[11px] mt-2 leading-relaxed font-sans ${controlMode === 'MOUSE' ? 'text-slate-800' : 'text-slate-400'}`}>
                    Click and drag directly over balls on screen to instantly burst them. Extremely fast response with classic arcade layout.
                  </p>
                </button>
              </div>

              {/* Hand Detection Configuration Toggles */}
              {controlMode === 'CAMERA_HAND' && (
                <div className="mt-5 p-4 bg-white/5 border border-white/10 rounded-2xl animate-fadeIn space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-400">CAMERA STREAM MIRRORING:</span>
                    <button
                      onClick={() => setSettings(prev => ({ ...prev, cameraMirrored: !prev.cameraMirrored }))}
                      className={`px-3 py-1 text-xs rounded font-mono font-bold cursor-pointer ${
                        settings.cameraMirrored ? 'bg-white text-black text-[10px] font-black' : 'bg-white/10 border border-white/10 text-white text-[10px]'
                      }`}
                    >
                      {settings.cameraMirrored ? 'MIRRORED' : 'STANDARD'}
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-xs text-slate-400">POINTER POP STYLE:</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleGestureChange('HOVER')}
                        className={`p-2 rounded-xl text-[10px] font-bold tracking-wider cursor-pointer border ${
                          settings.gestureType === 'HOVER'
                            ? 'bg-white text-black border-transparent font-black'
                            : 'bg-white/5 border-white/10 text-slate-450 hover:bg-white/10 text-white'
                        }`}
                      >
                        HOVER POP (FAST & COZY)
                      </button>
                      <button
                        onClick={() => handleGestureChange('PINCH')}
                        className={`p-2 rounded-xl text-[10px] font-bold tracking-wider cursor-pointer border ${
                          settings.gestureType === 'PINCH'
                            ? 'bg-white text-black border-transparent font-black'
                            : 'bg-white/5 border-white/10 text-slate-450 hover:bg-white/10 text-white'
                        }`}
                      >
                        PINCH AIR TAP (TACTILE)
                      </button>
                    </div>
                  </div>

                  {settings.gestureType === 'PINCH' && (
                    <div className="space-y-1 animate-fadeIn">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>PINCH PIN SENSITIVITY:</span>
                        <span className="text-pink-500 font-bold">{Math.round(settings.pinchSensitivity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="1.0"
                        step="0.05"
                        value={settings.pinchSensitivity}
                        onChange={(e) => setSettings(prev => ({ ...prev, pinchSensitivity: parseFloat(e.target.value) }))}
                        className="w-full h-1 bg-white/15 rounded-lg appearance-none cursor-pointer accent-white"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Launch CTA */}
            <button
              onClick={onStartGame}
              className="w-full py-4.5 rounded-2xl bg-white hover:bg-slate-105 active:scale-[0.98] transition-all text-black font-black uppercase text-sm tracking-widest cursor-pointer shadow-[0_0_30px_rgba(255,255,255,0.2)]"
            >
              LAUNCH GAME ARENA
            </button>
          </div>

          {/* Stats & Power-up Sideboard */}
          <div className="md:col-span-5 flex flex-col gap-6">
            
            {/* High-Score & Stats Box */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-6 shadow-2xl flex flex-col justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] text-blue-400 font-bold mb-3 block">YOUR HISTORIC MILESTONES</span>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10">
                    <div className="flex items-center gap-2">
                      <Award className="text-yellow-400" size={16} />
                      <span className="text-xs font-mono font-medium text-slate-300">PERSONAL RECORD:</span>
                    </div>
                    <span className="text-base font-black text-yellow-400">{stats.highScore.toLocaleString()} pts</span>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10">
                    <div className="flex items-center gap-2">
                      <Sparkles className="text-pink-400" size={15} />
                      <span className="text-xs font-mono font-medium text-slate-300">TOTAL POPPED:</span>
                    </div>
                    <span className="text-sm font-bold text-white">{stats.ballsPopped} balls</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center gap-2">
                <HelpCircle size={15} className="text-blue-400 shrink-0" />
                <p className="text-[10px] text-slate-500 leading-normal font-sans">
                  Scores persist securely in local browser cache. Clear caches to reset landmarks.
                </p>
              </div>
            </div>

            {/* Instruction Legend */}
            <div className="bg-black/40 backdrop-blur-sm border-2 border-white/5 rounded-[30px] p-6 shadow-2xl">
              <span className="text-[10px] uppercase tracking-[0.2em] text-blue-400 font-bold mb-4 block">TACTICAL POWER-UP ROSTER</span>
              <div className="space-y-4">
                
                {/* Freeze */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 font-bold font-mono text-xs shrink-0 shadow">F</div>
                  <div>
                    <h4 className="text-xs font-bold text-cyan-300">SLOW-MOTION FREEZE</h4>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">Cryo-freezes incoming velocity forces down by 65% for 5 seconds for strategic sorting.</p>
                  </div>
                </div>

                {/* Blast */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-center text-orange-400 font-bold font-mono text-xs shrink-0 shadow">B</div>
                  <div>
                    <h4 className="text-xs font-bold text-orange-300">CHAIN REACTION BLAST</h4>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">Detonates immediately, wiping out all static spheres across coordinate planes instantly with bonus multiplier weights.</p>
                  </div>
                </div>

                {/* Shield */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-pink-500/10 border border-pink-500/30 flex items-center justify-center text-pink-400 font-bold font-mono text-xs shrink-0 shadow">S</div>
                  <div>
                    <h4 className="text-xs font-bold text-pink-300">MAGNET SHIELD BARRIER</h4>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">Spawns a glowing grid across the lava layer absorbing a ball let down, saving your core lives factor.</p>
                  </div>
                </div>

                {/* Gold */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-yellow-500/10 border border-yellow-500/30 flex items-center justify-center text-yellow-400 font-bold font-mono text-xs shrink-0 shadow">2X</div>
                  <div>
                    <h4 className="text-xs font-bold text-yellow-350">DOUBLE GOLD MUTATOR</h4>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">Activates temporary 2X reward multiplier modifiers across all active and incoming ball captures.</p>
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

      {/* HOW TO PLAY PANEL */}
      {gameState === 'HOW_TO_PLAY' && (
        <div className="bg-black/45 backdrop-blur-md border-2 border-white/5 rounded-[40px] p-8 md:p-10 shadow-2xl relative z-10 space-y-6">
          <div className="flex items-center gap-2 border-b border-white/5 pb-4">
            <HelpCircle className="text-blue-400" size={20} />
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-white">HOW ARE COGNITIVE INTERACTIVE GESTURES CONTROLLED?</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 leading-relaxed">
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-white mb-2">Option 1: Camera Gesture Controller (Wasm model)</h3>
                <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2.5">
                  <li>Allow the application to access your webcam stream in the frame pop-up.</li>
                  <li>Stand roughly 2-4 feet back from the computer facing the camera.</li>
                  <li>Hold up your hand clearly in front of the lens. You will watch a purple skeletal tracking outline lock onto your primary hand joints.</li>
                  <li>
                    {settings.gestureType === 'PINCH' ? (
                      <span>Bring your <strong className="text-pink-400">thumb and index finger together</strong> to pinch/air-pop spheres!</span>
                    ) : (
                      <span>Hover the mapped pointer <strong className="text-blue-450 text-blue-400 font-bold">directly over the balls</strong> to instantly burst them.</span>
                    )}
                  </li>
                </ol>
              </div>

              <div>
                <h3 className="text-sm font-bold text-white mb-2">Option 2: Classic Mouse / Touch Pointer</h3>
                <ul className="list-disc list-inside text-xs text-slate-400 space-y-2.5">
                  <li>Traditional mouse interface operating at standard canvas tick scales.</li>
                  <li>Simply drag or hover over balls to burst them, or click cleanly underneath them to detonate. Works on iPad and phone touch drags immediately!</li>
                </ul>
              </div>
            </div>

            <div className="space-y-4 bg-white/[0.02] border border-white/5 p-6 rounded-2xl">
              <span className="text-[10px] uppercase tracking-[0.2em] text-indigo-400 font-bold block">DIFFICULTY & ARCADE PROGRESSION METALLICS</span>
              <ul className="text-xs text-slate-350 space-y-3.5">
                <li className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shadow-[0_0_5px_#3b82f6] shrink-0" />
                  <span><strong>Consecutive Combo Multiplier:</strong> Every 5 successful continuous pops raises your combo multiplier tier. Losing a single ball resets this!</span>
                </li>
                <li className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-1.5 shadow-[0_0_5px_#a855f7] shrink-0" />
                  <span><strong>Adaptive Gravity:</strong> Game Level scales up every 15 pops. Balls fall faster, drift through dynamic horizontal wind forces, and spawn at a significantly denser rate!</span>
                </li>
                <li className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-pink-500 mt-1.5 shadow-[0_0_5px_#ec4899] shrink-0" />
                  <span><strong>Three Core Hearts:</strong> You start with 3 lives. Missing normal spheres drains your health. Collect Shield powerups to establish defenses!</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-white/5">
            <button
              onClick={() => setGameState('MENU')}
              className="bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs uppercase tracking-wider px-6 py-3 rounded-2xl transition cursor-pointer"
            >
              BACK TO SETTINGS
            </button>
            <button
              onClick={onStartGame}
              className="bg-white hover:bg-slate-105 text-black font-black uppercase text-xs tracking-wider px-6 py-3 rounded-2xl cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.15)]"
            >
              PLAY NOW
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
