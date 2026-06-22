/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, AlertCircle, CheckCircle2, UserCheck, Eye, EyeOff } from 'lucide-react';
import { HandData, GameSettings } from '../types';

interface WebcamTrackerProps {
  onHandUpdate: (data: HandData) => void;
  settings: GameSettings;
  isActive: boolean;
}

// Global script load states to prevent duplicate network loads in SPA React lifecycle
let scriptsLoadedPromise: Promise<void> | null = null;

function loadMediaPipeScripts(): Promise<void> {
  if (scriptsLoadedPromise) return scriptsLoadedPromise;

  scriptsLoadedPromise = new Promise((resolve, reject) => {
    // Check if already defined
    if ((window as any).Hands && (window as any).Camera) {
      resolve();
      return;
    }

    const cameraScript = document.createElement('script');
    cameraScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js';
    cameraScript.async = true;

    cameraScript.onload = () => {
      const handsScript = document.createElement('script');
      handsScript.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js';
      handsScript.async = true;

      handsScript.onload = () => {
        resolve();
      };
      handsScript.onerror = () => reject(new Error('Failed to load MediaPipe Hands SDK'));
      document.head.appendChild(handsScript);
    };

    cameraScript.onerror = () => reject(new Error('Failed to load MediaPipe Camera SDK'));
    document.head.appendChild(cameraScript);
  });

  return scriptsLoadedPromise;
}

export default function WebcamTracker({ onHandUpdate, settings, isActive }: WebcamTrackerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mpHandsRef = useRef<any>(null);
  const mpCameraRef = useRef<any>(null);

  const [loadingState, setLoadingState] = useState<'IDLE' | 'LOADING_SCRIPTS' | 'INITIALIZING_MODELS' | 'CAMERA_CONNECTING' | 'READY' | 'ERROR'>('IDLE');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [showFeed, setShowFeed] = useState<boolean>(true);

  // Performance throttling tracking to avoid forcing 35+ full React re-renders/sec of App.tsx
  const lastPinchState = useRef<boolean>(false);
  const lastDetectState = useRef<boolean>(false);
  const lastEmitTime = useRef<number>(0);

  // High-performance micro-jitter smoothing filter refs
  const smoothedIndexTip = useRef<{ x: number; y: number } | null>(null);
  const smoothedThumbTip = useRef<{ x: number; y: number } | null>(null);

  // Initialize MediaPipe pipeline
  useEffect(() => {
    let active = true;

    if (!isActive) {
      cleanupCamera();
      return;
    }

    async function init() {
      try {
        setLoadingState('LOADING_SCRIPTS');
        await loadMediaPipeScripts();

        if (!active) return;
        setLoadingState('INITIALIZING_MODELS');

        const mpHandsClass = (window as any).Hands;
        if (!mpHandsClass) {
          throw new Error('MediaPipe Hands library could not be resolved from CDN namespace');
        }

        // Setup hands model
        const hands = new mpHandsClass({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 0,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });

        hands.onResults((results: any) => {
          if (!active) return;
          processResults(results);
        });

        mpHandsRef.current = hands;

        setLoadingState('CAMERA_CONNECTING');
        
        // Wait, camera_utils needs a web video element
        if (videoRef.current) {
          const mpCameraClass = (window as any).Camera;
          if (!mpCameraClass) {
            throw new Error('MediaPipe Camera SDK was not fully declared on global context');
          }

          let isProcessingFrame = false;
          const camera = new mpCameraClass(videoRef.current, {
            onFrame: async () => {
              if (videoRef.current && mpHandsRef.current && isActive) {
                // Ensure the video element is actively playing and holds a ready pixel frame buffer stream
                const videoStateReady = videoRef.current.readyState >= 2;
                const videoSizeValid = videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0;
                if (!videoStateReady || !videoSizeValid) {
                  return; // Don't trigger MediaPipe on empty or pre-loaded frames
                }

                if (isProcessingFrame) return; // Drop frame if previous is still running
                isProcessingFrame = true;
                try {
                  await mpHandsRef.current.send({ image: videoRef.current });
                } catch (e) {
                  console.warn('MediaPipe send process aborted:', e);
                } finally {
                  isProcessingFrame = false;
                }
              }
            },
            width: 480,
            height: 360,
          });

          await camera.start();
          mpCameraRef.current = camera;
          setCameraActive(true);
          setLoadingState('READY');
        }
      } catch (err: any) {
        console.error('Camera tracking setup failure:', err);
        if (active) {
          setLoadingState('ERROR');
          setErrorMessage(err.message || 'Make sure camera permissions are enabled in your browser settings.');
        }
      }
    }

    init();

    return () => {
      active = false;
      cleanupCamera();
    };
  }, [isActive]);

  const cleanupCamera = () => {
    try {
      if (mpCameraRef.current) {
        mpCameraRef.current.stop();
        mpCameraRef.current = null;
      }
      if (mpHandsRef.current) {
        mpHandsRef.current.close();
        mpHandsRef.current = null;
      }

      // Explicitly stop all video camera tracks
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
    } catch (e) {
      console.warn('Handling camera cleanup gracefully:', e);
    }
    setCameraActive(false);
  };

  // Coordinates processing
  const processResults = (results: any) => {
    const landmarks = results.multiHandLandmarks?.[0];
    const canvas = canvasRef.current;
    
    if (!landmarks) {
      smoothedIndexTip.current = null;
      smoothedThumbTip.current = null;

      const emptyData: HandData = {
        indexTip: null,
        thumbTip: null,
        isPinching: false,
        rawPinchDist: 1.0,
        handDetected: false,
      };

      // Always populate direct global access memory space instantly (refreshed by GameCanvas in rAF)
      (window as any).__lastHandData = emptyData;

      const now = performance.now();
      const stateChanged = lastDetectState.current !== false;
      if (stateChanged || now - lastEmitTime.current > 120) {
        lastPinchState.current = false;
        lastDetectState.current = false;
        lastEmitTime.current = now;
        onHandUpdate(emptyData);
      }

      // Clear the overlay if hand is missing
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    // Index finger tip is 8, thumb tip is 4
    const indexTipRaw = landmarks[8];
    const thumbTipRaw = landmarks[4];

    if (indexTipRaw && thumbTipRaw) {
      // Initialize smoothed values if first frame or recovered from lost tracking
      if (!smoothedIndexTip.current) {
        smoothedIndexTip.current = { x: indexTipRaw.x, y: indexTipRaw.y };
      }
      if (!smoothedThumbTip.current) {
        smoothedThumbTip.current = { x: thumbTipRaw.x, y: thumbTipRaw.y };
      }

      // Calculate instantaneous motion distance to dynamically scale EMA alpha weight
      const indexMoveDist = Math.sqrt(
        Math.pow(indexTipRaw.x - smoothedIndexTip.current.x, 2) + 
        Math.pow(indexTipRaw.y - smoothedIndexTip.current.y, 2)
      );

      // Dynamic alpha: if hand is moving fast (0.05+ frame-distance), use alpha = 0.96 (instant, no delay).
      // If hand is stationary/steady, scale down to alpha = 0.35 to filter out sensor noise and hand jitters.
      const lowAlpha = 0.35;
      const highAlpha = 0.96;
      const indexAlpha = lowAlpha + (highAlpha - lowAlpha) * Math.min(1.0, indexMoveDist / 0.05);

      const thumbMoveDist = Math.sqrt(
        Math.pow(thumbTipRaw.x - smoothedThumbTip.current.x, 2) + 
        Math.pow(thumbTipRaw.y - smoothedThumbTip.current.y, 2)
      );
      const thumbAlpha = lowAlpha + (highAlpha - lowAlpha) * Math.min(1.0, thumbMoveDist / 0.05);

      // Apply EMA filter
      smoothedIndexTip.current.x = indexAlpha * indexTipRaw.x + (1 - indexAlpha) * smoothedIndexTip.current.x;
      smoothedIndexTip.current.y = indexAlpha * indexTipRaw.y + (1 - indexAlpha) * smoothedIndexTip.current.y;

      smoothedThumbTip.current.x = thumbAlpha * thumbTipRaw.x + (1 - thumbAlpha) * smoothedThumbTip.current.x;
      smoothedThumbTip.current.y = thumbAlpha * thumbTipRaw.y + (1 - thumbAlpha) * smoothedThumbTip.current.y;

      // Use the filtered coordinates instead of indexTipRaw / thumbTipRaw!
      const activeX = smoothedIndexTip.current.x;
      const activeY = smoothedIndexTip.current.y;
      const thumbX = smoothedThumbTip.current.x;
      const thumbY = smoothedThumbTip.current.y;

      // Calculate 2D screen projected Euclidean distance (highly stable on webcams/mobile frames)
      const dx = activeX - thumbX;
      const dy = activeY - thumbY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Map sensitivity to threshold
      // Slider: 0.1 (hard) to 1.0 (easy)
      // Boosted base threshold slightly for ultra smooth, strain-free activation
      const threshold = 0.04 + settings.pinchSensitivity * 0.10;
      const isPinching = dist < threshold;

      const activeData: HandData = {
        indexTip: {
          x: settings.cameraMirrored ? 1.0 - activeX : activeX,
          y: activeY,
          z: indexTipRaw.z,
        },
        thumbTip: {
          x: settings.cameraMirrored ? 1.0 - thumbX : thumbX,
          y: thumbY,
          z: thumbTipRaw.z,
        },
        isPinching,
        rawPinchDist: dist,
        handDetected: true,
      };

      // Always populate direct global access memory space instantly (refreshed by GameCanvas in rAF)
      (window as any).__lastHandData = activeData;

      const now = performance.now();
      const stateChanged = isPinching !== lastPinchState.current || lastDetectState.current !== true;

      // Only invoke state update callback if action state transitions (pinch/detect) or after a light debounce delay
      if (stateChanged || now - lastEmitTime.current > 120) {
        lastPinchState.current = isPinching;
        lastDetectState.current = true;
        lastEmitTime.current = now;
        onHandUpdate(activeData);
      }

      // Overlay wireframe mesh feedback
      if (canvas && showFeed) {
        drawOverlay(canvas, landmarks, isPinching, dist, threshold);
      }
    }
  };

  const drawOverlay = (
    canvas: HTMLCanvasElement,
    landmarks: any[],
    isPinching: boolean,
    dist: number,
    threshold: number
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Setup dimensions matching the feed overlay
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';

    // Draw hand connection lines
    const drawConnections = (indices: number[], color: string) => {
      ctx.beginPath();
      indices.forEach((index, i) => {
        const pt = landmarks[index];
        if (!pt) return;
        const cx = settings.cameraMirrored ? canvas.width - (pt.x * canvas.width) : pt.x * canvas.width;
        const cy = pt.y * canvas.height;
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.strokeStyle = color;
      ctx.stroke();
    };

    // Thumb, fingers
    drawConnections([0, 1, 2, 3, 4], 'rgba(56, 189, 248, 0.5)'); // Cyan
    drawConnections([0, 5, 6, 7, 8], 'rgba(168, 85, 247, 0.5)'); // Purple
    drawConnections([5, 9, 13, 17], 'rgba(14, 165, 233, 0.4)');
    drawConnections([0, 17, 18, 19, 20], 'rgba(232, 121, 249, 0.4)');
    drawConnections([13, 14, 15, 16], 'rgba(232, 121, 249, 0.4)');
    drawConnections([9, 10, 11, 12], 'rgba(14, 165, 233, 0.4)');

    // Highlight Index tip & Thumb tip
    const ptIdx = landmarks[8];
    const ptThm = landmarks[4];
    if (ptIdx && ptThm) {
      const ix = settings.cameraMirrored ? canvas.width - (ptIdx.x * canvas.width) : ptIdx.x * canvas.width;
      const iy = ptIdx.y * canvas.height;
      
      const tx = settings.cameraMirrored ? canvas.width - (ptThm.x * canvas.width) : ptThm.x * canvas.width;
      const tyrannicalY = ptThm.y * canvas.height;

      // Draw a target arc indicating Pinch Range
      ctx.beginPath();
      ctx.arc(ix, iy, threshold * canvas.width, 0, Math.PI * 2);
      ctx.strokeStyle = isPinching ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Connecting spring line
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(tx, tyrannicalY);
      ctx.strokeStyle = isPinching ? '#22c55e' : 'rgba(244, 63, 94, 0.7)';
      ctx.lineWidth = isPinching ? 6 : 3;
      ctx.stroke();

      // Finger nodes
      ctx.beginPath();
      ctx.arc(ix, iy, 10, 0, Math.PI * 2);
      ctx.fillStyle = isPinching ? '#22c55e' : '#a855f7';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, tyrannicalY, 8, 0, Math.PI * 2);
      ctx.fillStyle = isPinching ? '#22c55e' : '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Add feedback text
      ctx.fillStyle = isPinching ? '#22c55e' : '#f43f5e';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(
        isPinching ? 'PINCH ACTIVE!' : 'AIR POINTER',
        ix + 15,
        iy
      );
    }
  };

  return (
    <div id="gesture_tracker_panel" className="relative bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl p-4 flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-full ${loadingState === 'READY' ? 'bg-green-500 animate-pulse' : 'bg-yellow-500 animate-pulse'}`}></div>
          <h4 className="font-mono text-xs font-bold text-slate-300">WEBCAM CALIBRATION</h4>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowFeed(!showFeed)}
            className="p-1 px-2 text-xs rounded bg-slate-800 text-slate-300 hover:bg-slate-700 transition flex items-center gap-1"
            title={showFeed ? "Hide Camera Preview" : "Show Camera Preview"}
          >
            {showFeed ? <EyeOff size={14} /> : <Eye size={14} />}
            <span className="font-mono text-[10px]">{showFeed ? "HIDE" : "SHOW"}</span>
          </button>
        </div>
      </div>

      {/* Main Video View Box */}
      <div className="relative w-full aspect-[4/3] max-w-[280px] sm:max-w-[320px] bg-black rounded-lg border border-slate-800 overflow-hidden">
        {(!showFeed && loadingState === 'READY') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 p-4 text-center">
            <UserCheck className="text-green-400 mb-2" size={40} />
            <p className="text-sm font-sans font-medium text-slate-200">Camera Working Backgrounded</p>
            <p className="text-xs text-slate-400 font-mono mt-1">High efficiency hand tracking is running smoothly</p>
          </div>
        )}

        <video
          ref={videoRef}
          id="webcam_tracker_video"
          className={`absolute inset-0 w-full h-full object-cover rounded-lg pointer-events-none ${settings.cameraMirrored ? 'scale-x-[-1]' : ''} ${!showFeed ? 'opacity-0 scale-0 invisible' : 'opacity-80'}`}
          playsInline
          muted
        />
        
        <canvas
          ref={canvasRef}
          width={480}
          height={360}
          className={`absolute inset-0 w-full h-full pointer-events-none z-10 ${!showFeed ? 'opacity-0 scale-0 invisible' : 'opacity-100'}`}
        />

        {/* Dynamic Loading State Screens */}
        {loadingState === 'LOADING_SCRIPTS' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 p-4 text-center">
            <RefreshCw className="text-indigo-400 animate-spin mb-3" size={32} />
            <p className="text-sm font-semibold text-slate-200 font-mono">LOADING MEDIA-PLANE SDK...</p>
            <p className="text-xs text-slate-400 mt-2">Connecting to CDN repository for browser WebAssembly runtimes...</p>
          </div>
        )}

        {loadingState === 'INITIALIZING_MODELS' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 p-4 text-center">
            <RefreshCw className="text-sky-400 animate-spin mb-3" size={32} />
            <p className="text-sm font-semibold text-slate-200 font-mono">WARMING UP MACHINE LEARNING...</p>
            <p className="text-xs text-slate-400 mt-2">Initializing Deep Joint Gesture recognition model inside WebGL frame...</p>
          </div>
        )}

        {loadingState === 'CAMERA_CONNECTING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 p-4 text-center">
            <Camera className="text-teal-400 animate-pulse mb-3" size={32} />
            <p className="text-sm font-semibold text-slate-200 font-mono">REQUESTING WEBCAM ACCESS...</p>
            <p className="text-xs text-slate-400 mt-2">Please allow camera permissions at the top of your frame.</p>
          </div>
        )}

        {loadingState === 'ERROR' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 p-4 text-center">
            <AlertCircle className="text-rose-500 mb-2" size={36} />
            <p className="text-sm font-semibold text-rose-400 font-mono">WEBCAM ERROR</p>
            <p className="text-xs text-slate-400 mt-2 px-2 select-text">{errorMessage}</p>
            <button
              onClick={() => {
                cleanupCamera();
                setLoadingState('LOADING_SCRIPTS');
                window.location.reload();
              }}
              className="mt-3 px-3 py-1.5 text-xs font-semibold bg-rose-900/30 text-rose-300 hover:bg-rose-900/60 rounded border border-rose-800 transition"
            >
              RETRACT CONTEXT
            </button>
          </div>
        )}
      </div>

      {/* Control Instruction Overlay */}
      {loadingState === 'READY' && (
        <div className="w-full mt-3 bg-slate-950 border border-slate-800/80 rounded-lg p-3 text-left">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 size={14} className="text-green-400" />
            <span className="text-xs font-bold text-slate-200 font-mono">SENSOR CALIBRATED</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans mt-1">
            {settings.gestureType === 'PINCH' ? (
              <>
                <strong className="text-purple-400">Pinch Mode:</strong> Put your index finger and thumb together to <strong className="text-purple-300">pop balls</strong>. Separate them to float.
              </>
            ) : (
              <>
                <strong className="text-indigo-400">Hover Mode:</strong> Moving the glowing hand cursor directly <strong className="text-indigo-300">over any ball</strong> pops it instantly!
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
