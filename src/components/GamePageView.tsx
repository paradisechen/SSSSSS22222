import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Images,
  MoreHorizontal,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AdaptivePalette, GameItem, SkylineConfig } from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { BottomControllerGlyph } from './BottomControllerGlyph';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { UiKitAvatar } from './UiKitAvatar';
import { HlsVideoPlayer } from './HlsVideoPlayer';
import { cache } from '../utils/cache';
import {
  vibrateAppLaunch,
  vibrateOverlayOpen,
  vibrateSoftBump,
  vibrateSoftToggle,
} from '../utils/haptics';

interface GamePageViewProps {
  game: GameItem;
  config: SkylineConfig;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  onPlayRequest: (game: GameItem) => void;
  onToggleFavorite: (gameId: string) => void;
  onTrailerResolved?: (gameId: string, videoId: string) => void;
  onOpenGameEdit: () => void;
  onClose: () => void;
}

function formatExactHours(hours: number): string {
  const totalMins = Math.max(0, Math.round((Number(hours) || 0) * 60));
  if (totalMins === 0) return '0m played';
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m played`;
  if (mins === 0) return `${hrs}h played`;
  return `${hrs}h ${mins}m played`;
}

export function GamePageView({
  game,
  config,
  palette,
  metrics,
  onPlayRequest,
  onToggleFavorite,
  onTrailerResolved,
  onOpenGameEdit,
  onClose,
}: GamePageViewProps) {
  const [focusedBtn, setFocusedBtn] = useState<'back' | 'play' | 'options' | 'mute'>('play');
  const [optionsFocusIdx, setOptionsFocusIdx] = useState<0 | 1>(0);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showPhotosModal, setShowPhotosModal] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [trailerMuted, setTrailerMuted] = useState(true);
  const [wikiSummary, setWikiSummary] = useState<string>(
    () => cache.get<string>(`wiki:${game.title}`) || ''
  );
  const [resolvedStream, setResolvedStream] = useState<{ url: string; kind: 'hls' | 'mp4' } | null>(
    () => cache.get<{ url: string; kind: 'hls' | 'mp4' }>(`trailer:${game.title}`)
  );
  const [resolvedYoutubeId, setResolvedYoutubeId] = useState<string>(
    () => game.youtubeVideoId || cache.get<string>(`trailer-yt:${game.title}`) || ''
  );
  const [ytCandidates, setYtCandidates] = useState<string[]>(() =>
    game.youtubeVideoId ? [game.youtubeVideoId] : []
  );
  const [ytCandIdx, setYtCandIdx] = useState<number>(0);
  const [trailerReady, setTrailerReady] = useState<boolean>(false);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytFailoverTimerRef = useRef<number | null>(null);

  const galleryPhotos = Array.from(
    new Set(
      [
        ...(game.screenshots ?? []),
        game.backgroundUrl,
        game.coverUrl,
      ].filter((u): u is string => Boolean(u && u.trim()))
    )
  );

  // Immediately start lightweight HLS/MP4 trailer, falling back seamlessly to YouTube gameplay trailer for ANY game
  useEffect(() => {
    let cancelled = false;
    const wikiKey = `wiki:${game.title}`;
    const trailerKey = `trailer:${game.title}`;
    const ytTrailerKey = `trailer-yt:${game.title}`;
    const cachedWiki = cache.get<string>(wikiKey);
    const cachedTrailer = cache.get<{ url: string; kind: 'hls' | 'mp4'; videoId?: string }>(trailerKey);
    const cachedYt = game.youtubeVideoId || cache.get<string>(ytTrailerKey) || '';

    setWikiSummary(cachedWiki || '');
    setResolvedStream(cachedTrailer ? { url: cachedTrailer.url, kind: cachedTrailer.kind } : null);
    setResolvedYoutubeId(cachedYt);
    setYtCandidates(cachedYt ? [cachedYt] : []);
    setYtCandIdx(0);
    setTrailerReady(false);

    if (!cachedWiki) {
      fetch(`/api/wikipedia/summary?title=${encodeURIComponent(game.title)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((wiki) => {
          if (!cancelled && wiki?.extract) {
            const text = String(wiki.extract);
            cache.set(wikiKey, text, 30 * 60 * 1000);
            setWikiSummary(text);
          }
        })
        .catch(() => {
          /* keep game summary */
        });
    }

    const resolveYoutubeFallback = async () => {
      if (cancelled) return;
      try {
        const cleanTitle = game.title
          .replace(/\s*\([^)]*\)/g, '')
          .replace(/\s*\[[^\]]*\]/g, '')
          .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch\s*2?|PS2|GameCube|Wii|PC|DX|HD|Download|Free|USA|Europe|Japan)\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim() || game.title;
        let ytRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanTitle)}&strict=1`).catch(() => null);
        let ytData = ytRes && ytRes.ok
          ? ((await ytRes.json()) as { found?: boolean; videoId?: string; videoIds?: string[] })
          : null;
        if (!ytData?.found || !ytData.videoId) {
          ytRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanTitle)}`).catch(() => null);
          ytData = ytRes && ytRes.ok
            ? ((await ytRes.json()) as { found?: boolean; videoId?: string; videoIds?: string[] })
            : null;
        }
        const candList = Array.from(
          new Set([
            ...(cachedYt ? [cachedYt] : []),
            ...(Array.isArray(ytData?.videoIds) ? ytData.videoIds : []),
            ...(ytData?.videoId ? [ytData.videoId] : []),
          ].filter(Boolean))
        );
        if (!cancelled && candList.length > 0) {
          cache.set(ytTrailerKey, candList[0], 30 * 60 * 1000);
          setYtCandidates(candList);
          setYtCandIdx(0);
          setResolvedYoutubeId(candList[0]);
          onTrailerResolved?.(game.id, candList[0]);
        }
      } catch {
        /* keep artwork background cleanly */
      }
    };

    if (cachedYt) {
      void resolveYoutubeFallback();
    }

    if (!cachedTrailer) {
      fetch(`/api/video/resolve?q=${encodeURIComponent(game.title)}&strict=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              ok?: boolean;
              kind?: 'hls' | 'mp4';
              proxyUrl?: string;
              streamUrl?: string;
              videoId?: string;
            } | null
          ) => {
            if (cancelled) return;
            if (data?.ok && (data.proxyUrl || data.streamUrl)) {
              const entry = {
                url: data.proxyUrl || data.streamUrl!,
                kind: (data.kind || 'hls') as 'hls' | 'mp4',
                videoId: data.videoId,
              };
              cache.set(trailerKey, entry, 30 * 60 * 1000);
              setResolvedStream({ url: entry.url, kind: entry.kind });
              if (data.videoId) onTrailerResolved?.(game.id, data.videoId);
            } else {
              void resolveYoutubeFallback();
            }
          }
        )
        .catch(() => {
          void resolveYoutubeFallback();
        });
    }

    return () => {
      cancelled = true;
    };
  }, [game.id, game.title, game.youtubeVideoId, onTrailerResolved]);

  // Listen to YouTube IFrame API playback state; advance candidate or reveal clean artwork if embed fails
  useEffect(() => {
    if (!resolvedYoutubeId || resolvedStream) return;

    const advanceOrFallbackToArt = () => {
      if (ytFailoverTimerRef.current) {
        window.clearTimeout(ytFailoverTimerRef.current);
        ytFailoverTimerRef.current = null;
      }
      setTrailerReady(false);
      const nextIdx = ytCandIdx + 1;
      if (nextIdx < ytCandidates.length) {
        setYtCandIdx(nextIdx);
        setResolvedYoutubeId(ytCandidates[nextIdx]);
      } else {
        setResolvedYoutubeId('');
      }
    };

    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data) as {
          event?: string;
          info?: number | { playerState?: number };
        };
        if (msg.event === 'onError') {
          advanceOrFallbackToArt();
          return;
        }
        if (msg.event === 'infoDelivery' || msg.event === 'initialDelivery') {
          if (typeof msg.info === 'object' && msg.info !== null) {
            const st = msg.info.playerState;
            if (st === 1 || st === 3) {
              if (ytFailoverTimerRef.current) {
                window.clearTimeout(ytFailoverTimerRef.current);
                ytFailoverTimerRef.current = null;
              }
              setTrailerReady(true);
            }
          }
        }
      } catch {
        // ignore non-JSON messages
      }
    };

    window.addEventListener('message', onMessage);
    ytFailoverTimerRef.current = window.setTimeout(() => {
      advanceOrFallbackToArt();
    }, 5500);

    return () => {
      window.removeEventListener('message', onMessage);
      if (ytFailoverTimerRef.current) {
        window.clearTimeout(ytFailoverTimerRef.current);
        ytFailoverTimerRef.current = null;
      }
    };
  }, [resolvedStream, resolvedYoutubeId, ytCandIdx, ytCandidates]);

  useEffect(() => {
    if (!ytIframeRef.current?.contentWindow || !resolvedYoutubeId) return;
    ytIframeRef.current.contentWindow.postMessage(
      JSON.stringify({
        event: 'command',
        func: trailerMuted ? 'mute' : 'unMute',
        args: [],
      }),
      '*'
    );
  }, [resolvedYoutubeId, trailerMuted]);

  const [clockText, setClockText] = useState(() => {
    const d = new Date();
    const h = d.getHours();
    const m = d.getMinutes().toString().padStart(2, '0');
    if (config.timeFormat === '24hr') return `${h.toString().padStart(2, '0')}:${m}`;
    const p = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 || 12}:${m} ${p}`;
  });
  const [batteryPct, setBatteryPct] = useState(86);
  const [batteryRevealed, setBatteryRevealed] = useState(false);
  const batteryRevealTimerRef = useRef<number | null>(null);

  const triggerBatteryReveal = () => {
    if (!config.showBatteryPercent) {
      if (batteryRevealTimerRef.current !== null) {
        window.clearTimeout(batteryRevealTimerRef.current);
        batteryRevealTimerRef.current = null;
      }
      setBatteryRevealed(false);
      return;
    }
    setBatteryRevealed(true);
    if (batteryRevealTimerRef.current !== null) {
      window.clearTimeout(batteryRevealTimerRef.current);
    }
    batteryRevealTimerRef.current = window.setTimeout(() => {
      setBatteryRevealed(false);
      batteryRevealTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    triggerBatteryReveal();
    return () => {
      if (batteryRevealTimerRef.current !== null) {
        window.clearTimeout(batteryRevealTimerRef.current);
        batteryRevealTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.showBatteryPercent, game.id]);

  useEffect(() => {
    let mounted = true;
    type BatLike = EventTarget & { level: number; charging: boolean };
    let batRef: BatLike | null = null;
    const syncBat = (bat: BatLike) => {
      if (!mounted) return;
      setBatteryPct(Math.max(1, Math.min(100, Math.round((bat.level ?? 0.86) * 100))));
    };
    const onCharge = () => {
      if (batRef) {
        syncBat(batRef);
        triggerBatteryReveal();
      }
    };
    const onLevel = () => {
      if (batRef) syncBat(batRef);
    };
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatLike> };
    if (typeof nav.getBattery === 'function') {
      nav.getBattery().then((bat) => {
        if (!mounted) return;
        batRef = bat;
        syncBat(bat);
        bat.addEventListener('chargingchange', onCharge);
        bat.addEventListener('levelchange', onLevel);
      }).catch(() => {});
    }
    return () => {
      mounted = false;
      if (batRef) {
        batRef.removeEventListener('chargingchange', onCharge);
        batRef.removeEventListener('levelchange', onLevel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.showBatteryPercent]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      const h = d.getHours();
      const m = d.getMinutes().toString().padStart(2, '0');
      setClockText(
        config.timeFormat === '24hr'
          ? `${h.toString().padStart(2, '0')}:${m}`
          : `${h % 12 || 12}:${m} ${h >= 12 ? 'PM' : 'AM'}`
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, [config.timeFormat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        vibrateSoftBump();
        if (showPhotosModal) setShowPhotosModal(false);
        else if (showOptionsMenu) setShowOptionsMenu(false);
        else onClose();
        return;
      }

      if (showPhotosModal) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setPhotoIdx((p) => (p + 1) % Math.max(1, galleryPhotos.length));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setPhotoIdx((p) => (p - 1 + Math.max(1, galleryPhotos.length)) % Math.max(1, galleryPhotos.length));
        }
        return;
      }

      if (showOptionsMenu) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setOptionsFocusIdx((i) => (i === 0 ? 1 : 0));
        } else if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
          e.preventDefault();
          e.stopPropagation();
          vibrateOverlayOpen();
          setShowOptionsMenu(false);
          if (optionsFocusIdx === 0) onOpenGameEdit();
          else {
            setPhotoIdx(0);
            setShowPhotosModal(true);
          }
        }
        return;
      }

      const hasTrailer = Boolean((resolvedStream || resolvedYoutubeId) && trailerReady);
      if (lower === 'y' && hasTrailer) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setTrailerMuted((m) => !m);
        return;
      }

      const order: ('back' | 'play' | 'options')[] = ['back', 'play', 'options'];
      if (e.key === 'ArrowUp' && hasTrailer) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedBtn('mute');
      } else if (e.key === 'ArrowDown' && focusedBtn === 'mute') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedBtn('play');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedBtn((cur) => {
          const idx = order.indexOf(cur === 'mute' ? 'play' : cur);
          return order[(idx + 1) % order.length];
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedBtn((cur) => {
          const idx = order.indexOf(cur === 'mute' ? 'play' : cur);
          return order[(idx - 1 + order.length) % order.length];
        });
      } else if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        if (focusedBtn === 'mute') {
          vibrateSoftToggle();
          setTrailerMuted((m) => !m);
        } else if (focusedBtn === 'back') {
          vibrateSoftBump();
          onClose();
        } else if (focusedBtn === 'play') {
          vibrateAppLaunch();
          onPlayRequest(game);
        } else {
          vibrateSoftBump();
          setOptionsFocusIdx(0);
          setShowOptionsMenu((v) => !v);
        }
      } else if (lower === 'x') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        onToggleFavorite(game.id);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [
    focusedBtn,
    galleryPhotos.length,
    game,
    onClose,
    onOpenGameEdit,
    onPlayRequest,
    onToggleFavorite,
    optionsFocusIdx,
    resolvedStream,
    resolvedYoutubeId,
    showOptionsMenu,
    showPhotosModal,
    trailerReady,
  ]);

  const h = metrics.viewportHeight;
  const fontScale = (config.systemFontScalePct || 100) / 100;
  const padX = Math.max(28, Math.round(metrics.screenMargin * 1.05));
  const coverSize = Math.max(88, Math.round(h * 0.2));
  const actionBtnSize = Math.max(46, Math.round(h * 0.076));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} Game Page`}
      data-testid="game-page-view"
      className="animate-ns2-fade absolute inset-0 z-40 flex flex-col justify-between overflow-hidden select-none bg-black text-white"
    >
      {/* Top-Half Artwork / Trailer Video Blending Seamlessly into Pure Black Lower Half */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[58%] overflow-hidden pointer-events-none bg-black"
      >
        <img
          src={game.backgroundUrl || game.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover scale-105 ${game.coverCropClass ?? ''}`}
        />

        {resolvedStream && !showPhotosModal ? (
          <div
            data-testid="game-page-trailer-bg"
            className="absolute inset-0 overflow-hidden pointer-events-none"
          >
            <HlsVideoPlayer
              src={resolvedStream.url}
              kind={resolvedStream.kind}
              muted={trailerMuted}
              loop
              autoPlay
              fadeInOnReady
              onReady={() => setTrailerReady(true)}
              onError={() => {
                setResolvedStream(null);
                setTrailerReady(false);
              }}
              className="w-full h-full object-cover scale-105 pointer-events-none transition-opacity duration-500"
            />
          </div>
        ) : resolvedYoutubeId && !showPhotosModal ? (
          <div
            data-testid="game-page-trailer-bg"
            className="absolute inset-0 overflow-hidden pointer-events-none"
          >
            <iframe
              ref={ytIframeRef}
              key={resolvedYoutubeId}
              src={`https://www.youtube.com/embed/${resolvedYoutubeId}?autoplay=1&mute=1&controls=0&modestbranding=1&iv_load_policy=3&rel=0&playsinline=1&loop=1&playlist=${resolvedYoutubeId}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
              title={`${game.title} Trailer`}
              onLoad={() => {
                const postListening = () => {
                  ytIframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: 'listening' }),
                    '*'
                  );
                };
                postListening();
                window.setTimeout(postListening, 350);
                ytIframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
                  '*'
                );
                ytIframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({
                    event: 'command',
                    func: trailerMuted ? 'mute' : 'unMute',
                    args: [],
                  }),
                  '*'
                );
              }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              className={`w-full h-full border-0 scale-[1.35] pointer-events-none transition-opacity duration-700 ${
                trailerReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        ) : null}

        {/* Pronounced Radial Corner Vignette so Corner Metadata & Clock Read Crisply */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0.04) 24%, rgba(0,0,0,0.58) 68%, rgba(0,0,0,0.92) 100%)',
          }}
        />

        {/* Smooth Top Edge & Vertical Bottom Gradient into Solid Black */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.08) 26%, rgba(0,0,0,0.16) 46%, rgba(0,0,0,0.78) 78%, #000000 100%)',
          }}
        />
      </div>

      {/* Top Status Strip */}
      <div
        className="relative z-10 flex items-center justify-between"
        style={{
          paddingLeft: `${padX}px`,
          paddingRight: `${padX}px`,
          paddingTop: `${Math.max(18, Math.round(h * 0.036))}px`,
        }}
      >
        <div
          className="flex items-center gap-2 font-ud-regular text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          style={{ fontSize: `${Math.round(13 * fontScale)}px` }}
        >
          <span>{game.developer}</span>
          <span>·</span>
          <span>{game.releaseYear}</span>
          <span>·</span>
          <span>{game.genre}</span>
        </div>

        <div className="flex items-center gap-4 text-white font-ud-semibold drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          {(resolvedStream || resolvedYoutubeId) && trailerReady && (
            <button
              type="button"
              onClick={() => {
                vibrateSoftToggle();
                setTrailerMuted((m) => !m);
              }}
              data-testid="game-page-sound-toggle"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 text-[11px] font-ud-medium text-white/90 cursor-pointer"
              style={{
                border: focusedBtn === 'mute' ? `2px solid ${palette.borderPrimary}` : '1px solid rgba(255,255,255,0.15)',
              }}
            >
              {trailerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{trailerMuted ? 'Muted' : 'Audio On'}</span>
            </button>
          )}
          <span
            data-testid="game-page-clock"
            style={{ fontSize: `${Math.round(metrics.statusFontSize * 1.25 * fontScale)}px` }}
            className="tabular-nums font-ud-bold"
          >
            {clockText}
          </span>
          {config.showBatteryPercent && batteryRevealed && (
            <span
              style={{ fontSize: `${Math.round(metrics.statusFontSize * 1.15 * fontScale)}px` }}
              className="tabular-nums transition-opacity duration-300"
            >
              {batteryPct}%
            </span>
          )}
        </div>
      </div>

      {/* Lower Half Pure Black Showcase: Cover + Metadata, Big Title, Short Readable Description, Minimalist Controls */}
      <div
        className="relative z-10 flex flex-col justify-end gap-4"
        style={{
          paddingLeft: `${padX}px`,
          paddingRight: `${padX}px`,
          paddingBottom: `${Math.max(20, Math.round(h * 0.04))}px`,
        }}
      >
        {/* Cover Frame + Subtle Metadata Badges */}
        <div className="flex items-end gap-5 flex-wrap">
          <div
            className="overflow-hidden shrink-0 bg-[#14161B] shadow-2xl"
            style={{
              width: `${coverSize}px`,
              height: `${coverSize}px`,
              borderRadius: `${Math.max(12, Math.round(coverSize * 0.14))}px`,
              border: '1.5px solid rgba(255,255,255,0.18)',
            }}
          >
            <img
              src={game.coverUrl}
              alt={game.title}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover block ${game.coverCropClass ?? ''}`}
            />
          </div>

          <div
            data-testid="game-page-activity"
            className="flex flex-col gap-2 pb-1"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="px-3 py-1 rounded-lg font-ud-semibold text-white/95"
                style={{
                  fontSize: `${Math.round(Math.max(12, h * 0.02) * fontScale)}px`,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  border: `1px solid ${palette.borderPrimary}`,
                }}
              >
                {game.platform}
              </span>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-ud-medium bg-white/8 text-white/85 border border-white/10"
                style={{ fontSize: `${Math.round(Math.max(12, h * 0.02) * fontScale)}px` }}
              >
                <Clock className="w-3.5 h-3.5 text-[#4FD1FF]" />
                <span>{formatExactHours(game.playTimeHours)}</span>
              </span>
              {(game.lastPlayedAt || game.lastPlayedByUser) && (
                <span
                  className="px-3 py-1 rounded-lg font-ud-regular bg-white/6 text-white/75 border border-white/8"
                  style={{ fontSize: `${Math.round(Math.max(12, h * 0.02) * fontScale)}px` }}
                >
                  {game.lastPlayedByUser ? `${game.lastPlayedByUser}` : ''}
                  {game.lastPlayedByUser && game.lastPlayedAt ? ' · ' : ''}
                  {game.lastPlayedAt || ''}
                </span>
              )}
            </div>

            {game.playedByUsers && game.playedByUsers.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                {game.playedByUsers.map((stamp, idx) => (
                  <div
                    key={`${stamp.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/8 border border-white/10"
                  >
                    <UiKitAvatar
                      characterId={stamp.characterId}
                      size={Math.max(20, Math.round(h * 0.034))}
                      roundedClass="rounded-full"
                    />
                    <span
                      className="font-ud-medium text-white/85"
                      style={{ fontSize: `${Math.round(Math.max(11, h * 0.019) * fontScale)}px` }}
                    >
                      {stamp.name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Larger Title & Short Concise Easily Readable Description */}
        <div className="max-w-3xl space-y-2">
          <h1
            data-testid="game-page-title"
            className="font-ud-bold leading-[1.08] tracking-tight text-white"
            style={{ fontSize: `${Math.round(Math.max(38, h * 0.084) * fontScale)}px` }}
          >
            {game.title}
          </h1>
          <p
            data-testid="game-page-wiki-summary"
            className="font-ud-regular text-white/75 leading-relaxed line-clamp-3 max-w-2xl"
            style={{ fontSize: `${Math.round(Math.max(14, h * 0.024) * fontScale)}px` }}
          >
            {wikiSummary || game.summary}
          </p>
        </div>

        {/* Subtle Minimalist Action Controls */}
        <div className="flex items-center justify-between pt-1">
          <div className="relative flex items-center gap-3">
            <button
              type="button"
              data-testid="game-page-back"
              aria-label="Back to Home"
              onMouseEnter={() => setFocusedBtn('back')}
              onClick={() => {
                vibrateSoftBump();
                onClose();
              }}
              className="rounded-full flex items-center justify-center cursor-pointer transition-all active:scale-95 focus:outline-none backdrop-blur-md"
              style={{
                width: `${actionBtnSize}px`,
                height: `${actionBtnSize}px`,
                backgroundColor: focusedBtn === 'back' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.07)',
                border: focusedBtn === 'back' ? `2px solid ${palette.borderPrimary}` : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <ArrowLeft className="w-5 h-5 text-white/90" />
            </button>

            <button
              type="button"
              data-testid="game-page-play"
              onMouseEnter={() => setFocusedBtn('play')}
              onClick={() => {
                vibrateAppLaunch();
                onPlayRequest(game);
              }}
              className="px-7 rounded-full flex items-center gap-2.5 font-ud-semibold cursor-pointer transition-all active:scale-95 focus:outline-none backdrop-blur-md"
              style={{
                height: `${actionBtnSize}px`,
                fontSize: `${Math.round(Math.max(15, h * 0.024) * fontScale)}px`,
                backgroundColor: focusedBtn === 'play' ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.1)',
                color: focusedBtn === 'play' ? '#0B0D12' : 'rgba(255,255,255,0.9)',
                border: focusedBtn === 'play' ? `2px solid ${palette.borderPrimary}` : '1px solid rgba(255,255,255,0.16)',
              }}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play</span>
            </button>

            <button
              type="button"
              data-testid="game-page-options"
              aria-label="More Options"
              onMouseEnter={() => setFocusedBtn('options')}
              onClick={() => {
                vibrateSoftBump();
                setShowOptionsMenu((v) => !v);
              }}
              className="rounded-full flex items-center justify-center cursor-pointer transition-all active:scale-95 focus:outline-none backdrop-blur-md"
              style={{
                width: `${actionBtnSize}px`,
                height: `${actionBtnSize}px`,
                backgroundColor: showOptionsMenu
                  ? palette.borderPrimary
                  : focusedBtn === 'options'
                    ? 'rgba(255,255,255,0.18)'
                    : 'rgba(255,255,255,0.07)',
                border: focusedBtn === 'options' ? `2px solid ${palette.borderPrimary}` : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <MoreHorizontal className="w-5 h-5 text-white/90" />
            </button>

            {/* (...) Menu strictly contains: Edit Info & View More */}
            {showOptionsMenu && (
              <div
                data-testid="game-page-options-menu"
                className="absolute bottom-20 left-32 w-56 rounded-xl p-2 space-y-1.5 z-20 shadow-xl"
                style={{ backgroundColor: 'rgba(20, 22, 28, 0.96)', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <button
                  type="button"
                  data-testid="game-page-opt-edit"
                  onMouseEnter={() => setOptionsFocusIdx(0)}
                  onClick={() => {
                    vibrateOverlayOpen();
                    setShowOptionsMenu(false);
                    onOpenGameEdit();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-ud-semibold hover:bg-white/10 cursor-pointer text-left"
                  style={{
                    backgroundColor: optionsFocusIdx === 0 ? 'rgba(255,255,255,0.14)' : 'transparent',
                    border: optionsFocusIdx === 0 ? `1.5px solid ${palette.borderPrimary}` : '1.5px solid transparent',
                  }}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Edit Info</span>
                </button>
                <button
                  type="button"
                  data-testid="game-page-opt-view-more"
                  onMouseEnter={() => setOptionsFocusIdx(1)}
                  onClick={() => {
                    vibrateOverlayOpen();
                    setShowOptionsMenu(false);
                    setPhotoIdx(0);
                    setShowPhotosModal(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-ud-semibold hover:bg-white/10 cursor-pointer text-left"
                  style={{
                    backgroundColor: optionsFocusIdx === 1 ? 'rgba(255,255,255,0.14)' : 'transparent',
                    border: optionsFocusIdx === 1 ? `1.5px solid ${palette.borderPrimary}` : '1.5px solid transparent',
                  }}
                >
                  <Images className="w-4 h-4" />
                  <span>View More</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-5">
            <BottomControllerGlyph size={metrics.helpIconSize} color="#FFFFFF" />
            <div className="flex items-center gap-2 text-xs font-ud-regular text-white/90">
              <SwitchPdfIcon button="B" size={20} fillColor="#FFFFFF" cutoutColor="#101216" />
              <span>Back</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-ud-regular text-white/90">
              <SwitchPdfIcon button="A" size={20} fillColor="#FFFFFF" cutoutColor="#101216" />
              <span>Play</span>
            </div>
          </div>
        </div>
      </div>

      {/* View More Photo Gallery Overlay */}
      {showPhotosModal && (
        <div
          data-testid="game-page-photos-modal"
          className="animate-ns2-fade absolute inset-0 z-50 bg-black/92 flex flex-col justify-between p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-ud-bold text-lg">{game.title} — Gallery ({photoIdx + 1} / {galleryPhotos.length})</h2>
            <button
              type="button"
              onClick={() => setShowPhotosModal(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-ud-bold cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close (B)</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center gap-4 py-4">
            <button
              type="button"
              onClick={() => setPhotoIdx((p) => (p - 1 + galleryPhotos.length) % galleryPhotos.length)}
              className="p-3 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <div className="h-full max-w-[78%] flex items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black">
              <img
                src={galleryPhotos[photoIdx] || game.coverUrl}
                alt={`${game.title} Screenshot ${photoIdx + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <button
              type="button"
              onClick={() => setPhotoIdx((p) => (p + 1) % galleryPhotos.length)}
              className="p-3 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              aria-label="Next photo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-2.5 overflow-x-auto py-1">
            {galleryPhotos.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPhotoIdx(i)}
                className="w-24 h-14 rounded-lg overflow-hidden cursor-pointer shrink-0 transition-transform"
                style={{
                  border: i === photoIdx ? `3px solid ${palette.borderPrimary}` : '2px solid rgba(255,255,255,0.2)',
                }}
              >
                <img src={src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
