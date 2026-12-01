/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { FastForward, Pause, Play, Rewind, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';

interface HlsVideoPlayerProps {
  src: string;
  kind?: 'hls' | 'mp4';
  muted?: boolean;
  volume?: number;
  fadeVolume?: boolean;
  controls?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  fadeInOnReady?: boolean;
  poster?: string;
  className?: string;
  wrapperClassName?: string;
  style?: React.CSSProperties;
  showControlsOverlay?: boolean;
  nintendoLowerThird?: boolean;
  aspectMode?: number;
  onCycleAspect?: () => void;
  onPrevVideo?: () => void;
  onNextVideo?: () => void;
  onEnded?: () => void;
  'data-testid'?: string;
  onReady?: () => void;
  onError?: () => void;
}

const HLS_QUALITY_CAP_KEY = 'skyline2_hls_max_height_v1';

function readSavedHlsMaxHeight(): number {
  try {
    const raw = Number(localStorage.getItem(HLS_QUALITY_CAP_KEY) || '0');
    return Number.isFinite(raw) && raw >= 240 ? raw : 0;
  } catch {
    return 0;
  }
}

function saveHlsMaxHeight(height: number): void {
  try {
    if (height >= 240) {
      localStorage.setItem(HLS_QUALITY_CAP_KEY, String(height));
    }
  } catch {
    // ignore storage errors
  }
}

export function HlsVideoPlayer({
  src,
  kind = 'hls',
  muted = true,
  volume = 1,
  fadeVolume = false,
  controls = false,
  autoPlay = true,
  loop = true,
  playsInline = true,
  fadeInOnReady = false,
  poster,
  className = '',
  wrapperClassName = '',
  style,
  showControlsOverlay = false,
  nintendoLowerThird = false,
  aspectMode = 0,
  onCycleAspect,
  onPrevVideo,
  onNextVideo,
  onEnded,
  'data-testid': testId,
  onReady,
  onError,
}: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const userPausedRef = useRef(false);
  const scrubTimerRef = useRef<number | null>(null);
  const lastTimeSecRef = useRef<number>(-1);
  const [ready, setReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [isMuted, setIsMuted] = useState(muted);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [scrubbingDir, setScrubbingDir] = useState<-1 | 0 | 1>(0);
  type LowerControlKey = 'prev' | 'rw' | 'play' | 'ff' | 'next' | 'aspect' | 'mute';
  const [focusedCtrl, setFocusedCtrl] = useState<LowerControlKey>('play');

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !src) return;
    setReady(false);
    userPausedRef.current = false;
    if (fadeVolume && !muted) {
      videoEl.volume = 0;
    }

    const startPlayback = () => {
      if (!autoPlay || userPausedRef.current) return;
      videoEl.play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(() => {
          // If unmuted autoplay is blocked by browser policy, play muted so video frames always show
          if (!videoEl.muted) {
            videoEl.muted = true;
            setIsMuted(true);
            videoEl.play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          } else {
            setIsPlaying(false);
          }
        });
    };

    const isHls =
      kind === 'hls' ||
      (!src.includes('kind=mp4') &&
        (/\.m3u8(\?|$)/i.test(src) ||
          src.includes('/api/video/hls') ||
          src.includes('/api/lamovie/hls') ||
          src.includes('/api/watched/hls')));

    if (!isHls) {
      videoEl.src = src;
      startPlayback();
      return () => {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      };
    }

    if (Hls.isSupported()) {
      const conn = (navigator as unknown as {
        connection?: { downlink?: number; effectiveType?: string; saveData?: boolean };
      }).connection;
      const isSlowInitial =
        Boolean(conn?.saveData) ||
        conn?.effectiveType === '3g' ||
        conn?.effectiveType === '2g' ||
        (Number(conn?.downlink || 0) > 0 && Number(conn?.downlink || 0) < 4);

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: 0,
        manifestLoadingTimeOut: 4000,
        levelLoadingTimeOut: 4000,
        fragLoadingTimeOut: 4500,
        abrEwmaDefaultEstimate: isSlowInitial ? 1_800_000 : 5_500_000,
        abrBandWidthFactor: 0.9,
        abrBandWidthUpFactor: 0.72,
        abrEwmaFastVoD: 3.0,
        abrEwmaSlowVoD: 9.0,
        abrEwmaFastLive: 3.0,
        abrEwmaSlowLive: 9.0,
        capLevelToPlayerSize: false,
        maxBufferLength: 40,
        maxMaxBufferLength: 85,
        backBufferLength: 25,
        maxBufferHole: 0.5,
        nudgeMaxRetry: 5,
      });
      hlsRef.current = hls;
      const stallTimes: number[] = [];
      let lastStallAt = Date.now();
      const recoveryTimer = window.setInterval(() => {
        if (Date.now() - lastStallAt >= 25_000 && hls.autoLevelCapping >= 0) {
          const maxIdx = (hls.levels?.length || 1) - 1;
          if (hls.autoLevelCapping < maxIdx) {
            hls.autoLevelCapping = hls.autoLevelCapping + 1;
            const nextH = Number(hls.levels?.[hls.autoLevelCapping]?.height || 0);
            if (nextH >= 240) saveHlsMaxHeight(nextH);
          } else {
            hls.autoLevelCapping = -1;
          }
          lastStallAt = Date.now();
        }
      }, 25_000);

      hls.loadSource(src);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        if (Array.isArray(data?.levels) && data.levels.length > 0) {
          const savedMaxH = readSavedHlsMaxHeight();
          if (savedMaxH > 0) {
            let capIdx = -1;
            for (let i = data.levels.length - 1; i >= 0; i--) {
              const h = Number(data.levels[i]?.height || 0);
              if (h > 0 && h <= savedMaxH) {
                capIdx = i;
                break;
              }
            }
            if (capIdx >= 0) hls.autoLevelCapping = capIdx;
          } else {
            hls.autoLevelCapping = -1;
          }
          hls.startLevel = 0;
        }
        startPlayback();
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal && data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
          const now = Date.now();
          lastStallAt = now;
          stallTimes.push(now);
          while (stallTimes.length > 0 && now - stallTimes[0] > 15_000) {
            stallTimes.shift();
          }
          if (stallTimes.length >= 3) {
            const cur = hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel;
            if (cur > 0) {
              const lowerIdx = cur - 1;
              hls.autoLevelCapping = lowerIdx;
              const lowerH = Number(hls.levels?.[lowerIdx]?.height || 0);
              if (lowerH >= 240) saveHlsMaxHeight(lowerH);
              stallTimes.length = 0;
            }
          }
          return;
        }
        if (data.fatal) {
          window.clearInterval(recoveryTimer);
          if (hlsRef.current === hls) hlsRef.current = null;
          hls.destroy();
          onError?.();
        }
      });
      return () => {
        window.clearInterval(recoveryTimer);
        if (hlsRef.current === hls) hlsRef.current = null;
        hls.destroy();
      };
    }

    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = src;
      startPlayback();
      return () => {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      };
    }

    onError?.();
  }, [autoPlay, fadeVolume, kind, muted, onError, src]);

  useEffect(() => {
    setIsMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const targetVol = Math.max(0, Math.min(1, volume));
    if (!fadeVolume || isMuted) {
      v.volume = targetVol;
      return;
    }
    if (!ready) {
      v.volume = 0;
      return;
    }
    let step = 0;
    const steps = 18;
    const startVol = Math.min(targetVol, Math.max(0, v.volume));
    const fadeTimer = window.setInterval(() => {
      step += 1;
      const frac = Math.min(1, step / steps);
      if (videoRef.current) {
        videoRef.current.volume = startVol + (targetVol - startVol) * frac;
      }
      if (step >= steps) {
        window.clearInterval(fadeTimer);
      }
    }, 45);
    return () => window.clearInterval(fadeTimer);
  }, [fadeVolume, isMuted, ready, volume]);

  useEffect(() => {
    return () => {
      if (scrubTimerRef.current) window.clearInterval(scrubTimerRef.current);
    };
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      userPausedRef.current = false;
      try {
        hlsRef.current?.startLoad();
      } catch {
        // ignore if already loading
      }
      v.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      userPausedRef.current = true;
      v.pause();
      setIsPlaying(false);
    }
  };

  const seekFluidly = (nextTimeSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    const maxD = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 9999;
    const clamped = Math.max(0, Math.min(maxD - 0.15, nextTimeSec));
    v.currentTime = clamped;
    setCurrentTime(clamped);
    // Keep going fluidly while scrubbing unless explicitly paused
    if (!userPausedRef.current && v.paused) {
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const startHoldScrub = (dir: -1 | 1) => {
    if (scrubTimerRef.current) window.clearInterval(scrubTimerRef.current);
    setScrubbingDir(dir);
    if (videoRef.current) {
      seekFluidly(videoRef.current.currentTime + dir * 2);
    }
    scrubTimerRef.current = window.setInterval(() => {
      if (videoRef.current) {
        seekFluidly(videoRef.current.currentTime + dir * 3);
      }
    }, 90);
  };

  const stopHoldScrub = () => {
    setScrubbingDir(0);
    if (scrubTimerRef.current) {
      window.clearInterval(scrubTimerRef.current);
      scrubTimerRef.current = null;
    }
  };

  const formatTime = (secs: number) => {
    if (Number.isNaN(secs) || secs <= 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!nintendoLowerThird) return;
    const ctrlOrder: LowerControlKey[] = [
      ...(onPrevVideo ? (['prev'] as LowerControlKey[]) : []),
      'rw',
      'play',
      'ff',
      ...(onNextVideo ? (['next'] as LowerControlKey[]) : []),
      ...(onCycleAspect ? (['aspect'] as LowerControlKey[]) : []),
      'mute',
    ];
    if (!ctrlOrder.includes(focusedCtrl)) setFocusedCtrl('play');

    const onKey = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setFocusedCtrl((cur) => {
          const i = ctrlOrder.indexOf(cur);
          return ctrlOrder[(i - 1 + ctrlOrder.length) % ctrlOrder.length];
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setFocusedCtrl((cur) => {
          const i = ctrlOrder.indexOf(cur);
          return ctrlOrder[(i + 1) % ctrlOrder.length];
        });
      } else if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (focusedCtrl === 'prev') onPrevVideo?.();
        else if (focusedCtrl === 'rw' && videoRef.current) seekFluidly(videoRef.current.currentTime - 8);
        else if (focusedCtrl === 'play') togglePlay();
        else if (focusedCtrl === 'ff' && videoRef.current) seekFluidly(videoRef.current.currentTime + 8);
        else if (focusedCtrl === 'next') onNextVideo?.();
        else if (focusedCtrl === 'aspect') onCycleAspect?.();
        else if (focusedCtrl === 'mute') setIsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [focusedCtrl, nintendoLowerThird, onCycleAspect, onNextVideo, onPrevVideo]);

  const computedStyle = fadeInOnReady
    ? {
        ...style,
        opacity: ready ? style?.opacity ?? 1 : 0,
      }
    : style;

  const hasAbsoluteLayout = /\b(?:absolute|inset-0)\b/.test(className);
  const resolvedWrapperClass = wrapperClassName
    ? wrapperClassName
    : hasAbsoluteLayout
      ? 'absolute inset-0 w-full h-full group flex items-center justify-center'
      : 'relative w-full h-full group flex items-center justify-center';

  return (
    <div className={resolvedWrapperClass}>
      <video
        ref={videoRef}
        data-testid={testId}
        muted={isMuted}
        controls={controls && !showControlsOverlay && !nintendoLowerThird}
        autoPlay={autoPlay}
        loop={loop}
        playsInline={playsInline}
        poster={poster}
        preload="auto"
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          if (!ready && v.readyState >= 2) {
            setReady(true);
          }
          if (nintendoLowerThird || showControlsOverlay) {
            const sec = Math.floor(v.currentTime);
            if (sec !== lastTimeSecRef.current) {
              lastTimeSecRef.current = sec;
              setCurrentTime(v.currentTime);
            }
          }
        }}
        onLoadedData={() => {
          setReady(true);
        }}
        onDurationChange={() => {
          if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
            setDuration(videoRef.current.duration);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
        }}
        onPlaying={() => {
          setReady(true);
          setIsPlaying(true);
          onReady?.();
        }}
        onCanPlay={() => {
          setReady(true);
          if (autoPlay && !userPausedRef.current && videoRef.current?.paused) {
            videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
          }
          onReady?.();
        }}
        onPause={() => {
          setIsPlaying(false);
        }}
        onEnded={() => onEnded?.()}
        onError={() => onError?.()}
        className={className}
        style={computedStyle}
      />

      {nintendoLowerThird && (
        <div
          data-testid="nintendo-lower-third-player"
          className="absolute inset-x-0 bottom-0 z-30 bg-[#08090D]/95 border-t border-white/15 px-6 pt-3.5 pb-4 flex flex-col gap-3"
        >
          {/* Fluid Timeline Scrubber (does not pause when scrubbing) */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-ud-bold tabular-nums text-white w-12">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={(e) => seekFluidly(Number(e.target.value))}
              className="flex-1 h-2.5 bg-white/25 rounded-full appearance-none cursor-pointer accent-[#E60012]"
            />
            <span className="text-xs font-ud-bold tabular-nums text-white/60 w-12 text-right">
              {formatTime(duration)}
            </span>
          </div>

          {/* Way Bigger Flat Nintendo Black Media Buttons with D-Pad Focus */}
          <div className="relative flex items-center justify-center gap-3.5">
            {onPrevVideo && (
              <button
                type="button"
                data-testid="player-prev-video"
                onClick={() => {
                  setFocusedCtrl('prev');
                  onPrevVideo();
                }}
                className={`w-16 h-12 rounded-xl text-white flex items-center justify-center cursor-pointer active:scale-95 transition ${
                  focusedCtrl === 'prev'
                    ? 'bg-[#232734] border-2 border-white ring-2 ring-white/50'
                    : 'bg-[#15171E] hover:bg-[#232734] border-2 border-white/25'
                }`}
                aria-label="Previous video"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>
            )}

            <button
              type="button"
              onMouseDown={() => {
                setFocusedCtrl('rw');
                startHoldScrub(-1);
              }}
              onMouseUp={stopHoldScrub}
              onMouseLeave={stopHoldScrub}
              onTouchStart={() => startHoldScrub(-1)}
              onTouchEnd={stopHoldScrub}
              onClick={() => {
                setFocusedCtrl('rw');
                if (videoRef.current) seekFluidly(videoRef.current.currentTime - 8);
              }}
              className={`w-18 h-12 rounded-xl border-2 text-white flex items-center justify-center cursor-pointer active:scale-95 transition ${
                scrubbingDir < 0 || focusedCtrl === 'rw'
                  ? 'bg-[#2A2E3B] border-white ring-2 ring-white/50'
                  : 'bg-[#15171E] hover:bg-[#232734] border-white/25'
              }`}
              aria-label="Rewind"
            >
              <Rewind className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              data-testid="player-play-pause"
              onClick={() => {
                setFocusedCtrl('play');
                togglePlay();
              }}
              className={`w-24 h-14 rounded-2xl text-white flex items-center justify-center cursor-pointer active:scale-95 transition ${
                focusedCtrl === 'play'
                  ? 'bg-[#1E212B] border-2 border-white ring-2 ring-white/60'
                  : 'bg-[#111216] hover:bg-[#1E212B] border-2 border-white/50'
              }`}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
            </button>

            <button
              type="button"
              onMouseDown={() => {
                setFocusedCtrl('ff');
                startHoldScrub(1);
              }}
              onMouseUp={stopHoldScrub}
              onMouseLeave={stopHoldScrub}
              onTouchStart={() => startHoldScrub(1)}
              onTouchEnd={stopHoldScrub}
              onClick={() => {
                setFocusedCtrl('ff');
                if (videoRef.current) seekFluidly(videoRef.current.currentTime + 8);
              }}
              className={`w-18 h-12 rounded-xl border-2 text-white flex items-center justify-center cursor-pointer active:scale-95 transition ${
                scrubbingDir > 0 || focusedCtrl === 'ff'
                  ? 'bg-[#2A2E3B] border-white ring-2 ring-white/50'
                  : 'bg-[#15171E] hover:bg-[#232734] border-white/25'
              }`}
              aria-label="Fast Forward"
            >
              <FastForward className="w-5 h-5 fill-current" />
            </button>

            {onNextVideo && (
              <button
                type="button"
                data-testid="player-next-video"
                onClick={() => {
                  setFocusedCtrl('next');
                  onNextVideo();
                }}
                className={`w-16 h-12 rounded-xl text-white flex items-center justify-center cursor-pointer active:scale-95 transition ${
                  focusedCtrl === 'next'
                    ? 'bg-[#232734] border-2 border-white ring-2 ring-white/50'
                    : 'bg-[#15171E] hover:bg-[#232734] border-2 border-white/25'
                }`}
                aria-label="Next video"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            )}

            <div className="absolute right-0 flex items-center gap-2">
              {onCycleAspect && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusedCtrl('aspect');
                    onCycleAspect();
                  }}
                  className={`w-14 h-12 rounded-xl text-white flex items-center justify-center cursor-pointer transition ${
                    focusedCtrl === 'aspect'
                      ? 'bg-[#232734] border-2 border-white ring-2 ring-white/50'
                      : 'bg-[#15171E] hover:bg-[#232734] border-2 border-white/25'
                  }`}
                  aria-label="Aspect Ratio"
                >
                  <span
                    className={`block border-2 border-white rounded-sm ${
                      aspectMode === 2
                        ? 'w-4 h-4'
                        : aspectMode === 1
                          ? 'w-6 h-3.5'
                          : aspectMode === 3
                            ? 'w-6 h-4 bg-white/40'
                            : 'w-5 h-3.5'
                    }`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFocusedCtrl('mute');
                  setIsMuted((m) => !m);
                }}
                className={`w-14 h-12 rounded-xl text-white flex items-center justify-center cursor-pointer transition ${
                  focusedCtrl === 'mute'
                    ? 'bg-[#232734] border-2 border-white ring-2 ring-white/50'
                    : 'bg-[#15171E] hover:bg-[#232734] border-2 border-white/25'
                }`}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {showControlsOverlay && !nintendoLowerThird && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-3 px-4 py-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent opacity-90 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={togglePlay}
            className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
          </button>

          <span className="text-xs font-mono-tabular text-white shrink-0">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => seekFluidly(Number(e.target.value))}
            className="flex-1 h-1.5 bg-white/30 rounded-lg appearance-none cursor-pointer accent-[#E50914]"
          />

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  );
}
