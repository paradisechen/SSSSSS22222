import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Home,
  Wifi,
  Zap,
} from 'lucide-react';
import type { AdaptivePalette, GameItem, NewsFeedItem, SkylineConfig } from '../types/skyline';
import { GENERAL_NEWS_FALLBACK_BY_CATEGORY, GENERAL_NEWS_FALLBACK_ITEMS } from '../utils/rssFeedParser';
import { vibrateSoftBump, vibrateSoftToggle } from '../utils/haptics';

interface SecondaryModalsProps {
  activeModal: 'suspend';
  selectedGame: GameItem | null;
  palette: AdaptivePalette;
  config: SkylineConfig;
  onClose: () => void;
  onToggleFavorite?: (gameId: string) => void;
  onToggleBacklog?: (gameId: string) => void;
  onLaunchGame?: (game: GameItem) => void;
  onOpenNewsFromLock?: () => void;
}

function formatLockClock(date: Date, format: '12hr' | '24hr'): string {
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  if (format === '24hr') {
    return `${hours.toString().padStart(2, '0')}:${minutes}`;
  }
  const period = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${minutes} ${period}`;
}

export function SecondaryModals({
  activeModal,
  selectedGame,
  palette,
  config,
  onClose,
  onOpenNewsFromLock,
}: SecondaryModalsProps) {

  // Switchboard Lock Screen state (3x A press unlock + 3 Location News items + Ken Burns cycling backdrop)
  const [pressCount, setPressCount] = useState(0);
  const [topNews, setTopNews] = useState<NewsFeedItem[]>(() => {
    const locFallback = GENERAL_NEWS_FALLBACK_BY_CATEGORY.location;
    return (locFallback && locFallback.length >= 3 ? locFallback : GENERAL_NEWS_FALLBACK_ITEMS).slice(0, 3);
  });
  const [newsSlideIdx, setNewsSlideIdx] = useState(0);
  const [clockText, setClockText] = useState(() => formatLockClock(new Date(), config.timeFormat));
  const [batteryPct, setBatteryPct] = useState(86);
  const [isCharging, setIsCharging] = useState(false);
  const [batteryRevealed, setBatteryRevealed] = useState(false);
  const revealTimerRef = useRef<number | null>(null);

  const triggerBatteryReveal = useCallback(() => {
    if (!config.showBatteryPercent) {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
      setBatteryRevealed(false);
      return;
    }
    setBatteryRevealed(true);
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
    }
    revealTimerRef.current = window.setTimeout(() => {
      setBatteryRevealed(false);
      revealTimerRef.current = null;
    }, 5000);
  }, [config.showBatteryPercent]);

  useEffect(() => {
    if (activeModal !== 'suspend') return;
    setPressCount(0);
    setNewsSlideIdx(0);
    setClockText(formatLockClock(new Date(), config.timeFormat));
    triggerBatteryReveal();

    const timer = window.setInterval(() => {
      setClockText(formatLockClock(new Date(), config.timeFormat));
    }, 15000);

    const slideTimer = window.setInterval(() => {
      setNewsSlideIdx((prev) => (prev + 1) % 3);
    }, 6500);

    let cancelled = false;
    let newsCountry = 'Puerto Rico';
    try {
      const savedCountry = localStorage.getItem('skyline2_news_country_v1');
      if (savedCountry && savedCountry.trim()) newsCountry = savedCountry.trim();
    } catch {
      // ignore storage errors
    }
    fetch(`/api/feeds/news?category=location&country=${encodeURIComponent(newsCountry)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json && Array.isArray(json.items) && json.items.length > 0) {
          setTopNews(json.items.slice(0, 3));
        }
      })
      .catch(() => {
        // Keep location fallback 3 top news items
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearInterval(slideTimer);
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };
  }, [activeModal, config.timeFormat, triggerBatteryReveal]);

  useEffect(() => {
    let mounted = true;
    type BatLike = EventTarget & { level: number; charging: boolean };
    let batRef: BatLike | null = null;
    const syncBat = (bat: BatLike) => {
      if (!mounted) return;
      setBatteryPct(Math.max(1, Math.min(100, Math.round((bat.level ?? 0.86) * 100))));
      setIsCharging(Boolean(bat.charging));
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
  }, [triggerBatteryReveal]);

  const handleLockButtonPress = useCallback(() => {
    vibrateSoftToggle();
    setPressCount((prev) => {
      const next = Math.min(3, prev + 1);
      if (next >= 3) {
        vibrateSoftBump();
        window.setTimeout(() => {
          onClose();
        }, 140);
      }
      return next;
    });
  }, [onClose]);

  useEffect(() => {
    if (activeModal !== 'suspend') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const lower = e.key.toLowerCase();
      if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleLockButtonPress();
      } else if (e.key === 'Escape' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPressCount(0);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeModal, handleLockButtonPress]);

  if (activeModal === 'suspend') {
    const BatteryGlyph = isCharging
      ? BatteryCharging
      : batteryPct >= 75
        ? BatteryFull
        : batteryPct >= 35
          ? BatteryMedium
          : BatteryLow;
    const isDark = palette.isDark;
    const panelBg = isDark ? 'rgba(7,8,11,0.52)' : 'rgba(235,235,235,0.58)';
    const solidContrastBg = isDark ? '#07080B' : '#EBEBEB';
    const inkColor = isDark ? '#FFFFFF' : '#1E1E1E';
    const dotBg = isDark ? '#FFFFFF' : '#111111';
    const fallbackImg =
      selectedGame?.backgroundUrl ||
      selectedGame?.coverUrl ||
      '/src/assets/images/cover_azure_horizon_1795374632225.jpg';
    const newsBackdropImages = [0, 1, 2].map(
      (idx) => topNews[idx]?.imageUrl || fallbackImg
    );

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nintendo Switchboard Lock Screen"
        data-testid="switchboard-lock-screen"
        data-theme-mode={isDark ? 'dark' : 'light'}
        className="animate-ns2-fade absolute inset-0 z-50 flex overflow-hidden select-none"
        style={{ backgroundColor: solidContrastBg }}
      >
        {/* Top 3 Headline News Ken Burns Slideshow Layer Behind Frosted Glass */}
        <div
          aria-hidden="true"
          data-testid="sleep-news-ken-burns"
          className="absolute inset-0 overflow-hidden pointer-events-none"
        >
          {newsBackdropImages.map((imgUrl, idx) => {
            const isActiveSlide = newsSlideIdx % newsBackdropImages.length === idx;
            return (
              <img
                key={`${idx}-${imgUrl}`}
                src={imgUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fbApplied !== '1') {
                    img.dataset.fbApplied = '1';
                    img.src = fallbackImg;
                  }
                }}
                className={`absolute inset-0 w-full h-full object-cover blur-xl transition-opacity duration-[1600ms] ease-in-out ${
                  idx % 2 === 0 ? 'animate-sleep-ken-burns-a' : 'animate-sleep-ken-burns-b'
                }`}
                style={{
                  opacity: isActiveSlide ? (isDark ? 0.62 : 0.5) : 0,
                }}
              />
            );
          })}
        </div>

        {/* Left Sidebar: Frosted Dark Switchboard + 3 Top News */}
        <aside
          className={`relative z-10 w-[27.5%] h-full text-white flex flex-col shrink-0 backdrop-blur-lg ${
            isDark ? 'bg-[#111216]/72 border-r border-white/10' : 'bg-[#191A1E]/76'
          }`}
        >
          <div className="pt-5 pb-3.5 px-4 flex flex-col items-center justify-center text-center shrink-0">
            <div className="text-3xl font-ud-bold tracking-wider leading-none mb-1.5">
              &minus; / +
            </div>
            <div className="text-xs font-ud-regular text-white/90 tracking-tight">
              Nintendo Switchboard
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-2.5 px-3 pb-3">
            {topNews.slice(0, 3).map((news, idx) => (
              <button
                key={news.id || idx}
                type="button"
                data-testid={`lock-news-card-${idx}`}
                onClick={() => {
                  vibrateSoftToggle();
                  if (onOpenNewsFromLock) onOpenNewsFromLock();
                }}
                className="relative flex-1 min-h-0 w-full overflow-hidden rounded-sm bg-[#2D2F36] text-left cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <img
                  src={news.imageUrl || '/src/assets/images/cover_azure_horizon_1795374632225.jpg'}
                  alt={news.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fbApplied !== '1') {
                      img.dataset.fbApplied = '1';
                      img.src = '/src/assets/images/cover_azure_horizon_1795374632225.jpg';
                    }
                  }}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <div className="text-[11px] font-ud-bold leading-snug text-white line-clamp-2 drop-shadow-sm">
                    {news.title}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Right Main Panel: Frosted Inverted Dark HUD / Light Frost HUD */}
        <section
          onClick={handleLockButtonPress}
          className="relative z-10 flex-1 h-full flex flex-col justify-between cursor-pointer backdrop-blur-lg transition-colors duration-200"
          style={{ backgroundColor: panelBg, color: inkColor }}
        >
          {/* Top-Right Flat Status Bar (No Bubble) */}
          <div className="flex items-center justify-end gap-3.5 px-7 pt-5 shrink-0">
            <span className="font-ud-regular tabular-nums text-sm" style={{ color: inkColor }}>
              {clockText}
            </span>
            {config.showWifi && (
              <Wifi className="w-4 h-4" style={{ color: inkColor }} strokeWidth={2.2} />
            )}
            <div className="flex items-center gap-1.5">
              {(config.showBatteryPercent && (batteryRevealed || isCharging || batteryPct <= 20)) && (
                <span
                  className="inline-flex items-center gap-0.5 font-ud-regular tabular-nums text-sm transition-opacity duration-300"
                  style={{ color: isCharging ? '#34D399' : batteryPct <= 10 ? '#EF4444' : batteryPct <= 20 ? '#FACC15' : inkColor }}
                >
                  {isCharging && <Zap className="w-3.5 h-3.5 fill-current shrink-0" />}
                  <span>{batteryPct}%</span>
                </span>
              )}
              <BatteryGlyph
                className="w-5 h-5"
                style={{ color: isCharging ? '#34D399' : batteryPct <= 10 ? '#EF4444' : batteryPct <= 20 ? '#FACC15' : inkColor }}
                strokeWidth={2}
              />
            </div>
          </div>

          {/* Center HOME Menu Circle + 3 Dots Appearing on A Press */}
          <div className="flex flex-col items-center justify-center px-6">
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center transition-transform duration-100 active:scale-95"
              style={{
                border: `5px solid ${inkColor}`,
                transform: pressCount > 0 ? 'scale(1.03)' : 'scale(1)',
              }}
            >
              <Home className="w-12 h-12 fill-current" style={{ color: inkColor }} strokeWidth={1.8} />
            </div>

            <div className="mt-3 text-base font-ud-medium tracking-tight" style={{ color: inkColor }}>
              HOME Menu
            </div>

            {/* 3 Dots appearing progressively below HOME Menu as user presses A */}
            <div
              data-testid="lock-a-dots"
              aria-label={`Unlock progress ${pressCount} of 3`}
              className="mt-4 h-4 flex items-center justify-center gap-3.5"
            >
              {[0, 1, 2].map((dotIdx) => {
                const filled = dotIdx < pressCount;
                return (
                  <span
                    key={dotIdx}
                    data-testid={`lock-dot-${dotIdx}`}
                    className={`w-3 h-3 rounded-full transition-all duration-150 ${
                      filled ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
                    }`}
                    style={{ backgroundColor: dotBg }}
                  />
                );
              })}
            </div>
          </div>

          {/* Bottom Center: (A) Start Prompt */}
          <div className="pb-10 flex items-center justify-center shrink-0">
            <button
              type="button"
              data-testid="lock-a-start-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleLockButtonPress();
              }}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full cursor-pointer hover:opacity-80 active:scale-95 transition-transform focus:outline-none"
            >
              <span
                className="w-7 h-7 rounded-full font-ud-bold text-sm flex items-center justify-center"
                style={{
                  backgroundColor: inkColor,
                  color: solidContrastBg,
                }}
              >
                A
              </span>
              <span className="font-ud-medium text-lg" style={{ color: inkColor }}>
                Start
              </span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return null;
}
