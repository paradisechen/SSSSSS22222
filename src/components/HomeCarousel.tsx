import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Heart, LayoutGrid } from 'lucide-react';
import type { AdaptivePalette, FocusZone, GameItem } from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { vibrateHoldEdit, vibrateSoftToggle } from '../utils/haptics';
import { UiKitGameCardBadgeIcon } from './UiKitIcons';

interface HomeCarouselProps {
  games: GameItem[];
  selectedIndex: number;
  focusZone: FocusZone;
  metrics: Switch2LayoutMetrics;
  palette: AdaptivePalette;
  onSelectIndex: (index: number) => void;
  onActivateItem: (index: number) => void;
  onLongPressEdit: (game: GameItem, index: number) => void;
}

export function HomeCarousel({
  games,
  selectedIndex,
  focusZone,
  metrics,
  palette,
  onSelectIndex,
  onActivateItem,
  onLongPressEdit,
}: HomeCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const isGamesFocused = focusZone === 'games';
  const totalCount = games.length + 1;
  const lastScrolledIdxRef = useRef<number>(selectedIndex);
  const borderOverhang = metrics.borderGap + metrics.borderStroke;
  const titleHeadroom =
    metrics.gameTitleFontSize + metrics.gameTitleBottomOffset + borderOverhang + 10;

  const [selectorRect, setSelectorRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    radius: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, radius: metrics.borderOuterRadius, ready: false });

  useLayoutEffect(() => {
    const updateSelector = () => {
      const btn = itemRefs.current[selectedIndex];
      const scroller = scrollerRef.current;
      const wrapper = btn?.parentElement;
      if (!wrapper || !scroller) return;
      const allIndex = totalCount - 1;
      const allSize = metrics.allSoftCardSize;
      const allRadius = Math.max(12, Math.round(allSize * 0.12));
      const targetRadius =
        selectedIndex === allIndex ? allRadius + borderOverhang : metrics.borderOuterRadius;
      setSelectorRect({
        left: wrapper.offsetLeft,
        top: wrapper.offsetTop,
        width: wrapper.offsetWidth,
        height: wrapper.offsetHeight,
        radius: targetRadius,
        ready: true,
      });
    };

    updateSelector();
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSelector);
    ro.observe(scroller);
    return () => ro.disconnect();
  }, [
    selectedIndex,
    totalCount,
    borderOverhang,
    metrics.allSoftCardSize,
    metrics.borderOuterRadius,
    metrics.cardSize,
    metrics.cardGap,
  ]);

  useEffect(() => {
    if (lastScrolledIdxRef.current === selectedIndex) return;
    lastScrolledIdxRef.current = selectedIndex;
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedIndex]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  return (
    <section
      aria-label="Game Library Carousel"
      className="relative z-20 flex-1 flex flex-col justify-center w-full min-h-0"
    >
      <div
        ref={scrollerRef}
        data-testid="game-carousel"
        className="relative flex items-center overflow-x-auto no-scrollbar w-full"
        style={{
          paddingLeft: `${metrics.screenMargin + borderOverhang}px`,
          paddingRight: `${metrics.screenMargin + borderOverhang}px`,
          paddingTop: `${titleHeadroom}px`,
          paddingBottom: `${borderOverhang + 16}px`,
          gap: `${metrics.cardGap}px`,
        }}
      >
        {/* Single Fluid Floating Selection Border Gliding Smoothly Across Tiles */}
        {selectorRect.ready && (
          <div
            aria-hidden="true"
            data-testid="selection-border"
            className="pointer-events-none absolute left-0 top-0 z-30 will-change-transform transition-[transform,width,height,border-radius,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translate3d(${selectorRect.left - borderOverhang}px, ${selectorRect.top - borderOverhang}px, 0)`,
              width: `${selectorRect.width + borderOverhang * 2}px`,
              height: `${selectorRect.height + borderOverhang * 2}px`,
              borderRadius: `${selectorRect.radius}px`,
              padding: `${metrics.borderStroke}px`,
              background: palette.iridescentGradient,
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
              opacity: isGamesFocused ? 1 : 0.72,
            }}
          />
        )}

        {games.map((game, index) => {
          const isSelected = selectedIndex === index;

          return (
            <div
              key={game.id}
              className="relative shrink-0 flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${metrics.cardSize}px`,
                height: `${metrics.cardSize}px`,
                transform: isSelected && isGamesFocused ? 'scale(1.015)' : 'scale(1)',
              }}
            >
              {/* Selected Game Name + UI Kit Game Card Icon Above Cover */}
              <div
                aria-hidden={!isSelected}
                data-testid={isSelected ? 'selected-game-title' : undefined}
                className={`absolute left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-2 font-ud-regular tracking-tight whitespace-nowrap transition-all duration-200 ease-out ${
                  isSelected ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                }`}
                style={{
                  bottom: `${metrics.cardSize + borderOverhang + metrics.gameTitleBottomOffset}px`,
                  color: palette.gameTitleColor,
                  fontSize: `${metrics.gameTitleFontSize}px`,
                  maxWidth: `${Math.round(metrics.cardSize * 2.1)}px`,
                }}
              >
                <UiKitGameCardBadgeIcon
                  size={Math.max(16, Math.round(metrics.gameTitleFontSize * 0.88))}
                  color={palette.gameTitleColor}
                />
                <span className="truncate">{game.title}</span>
              </div>

              {/* Cover Tile — hold press opens GameEditOverlay */}
              <button
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                data-testid={`game-card-${index}`}
                aria-label={`${game.title}${isSelected ? ' (Selected)' : ''}`}
                aria-pressed={isSelected}
                onPointerDown={() => {
                  clearHold();
                  longPressFiredRef.current = false;
                  holdTimerRef.current = window.setTimeout(() => {
                    longPressFiredRef.current = true;
                    vibrateHoldEdit();
                    onLongPressEdit(game, index);
                  }, 520);
                }}
                onPointerUp={clearHold}
                onPointerLeave={clearHold}
                onPointerCancel={clearHold}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearHold();
                  vibrateHoldEdit();
                  onLongPressEdit(game, index);
                }}
                onClick={() => {
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  if (isSelected) {
                    onActivateItem(index);
                  } else {
                    vibrateSoftToggle();
                    onSelectIndex(index);
                  }
                }}
                className="relative z-10 w-full h-full overflow-hidden cursor-pointer focus:outline-none transition-transform duration-150 active:scale-[0.97]"
                style={{
                  borderRadius: `${metrics.cardRadius}px`,
                  backgroundColor: palette.cardSurface,
                  boxShadow: 'none',
                }}
              >
                <img
                  src={game.coverUrl}
                  alt={game.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover block ${game.coverCropClass ?? ''}`}
                />

                {game.favorite && (
                  <span
                    aria-label="Favorited"
                    data-testid={`game-fav-heart-${index}`}
                    className="absolute top-2.5 right-2.5 rounded-full flex items-center justify-center transition-colors duration-200"
                    style={{
                      width: `${Math.max(24, Math.round(metrics.cardSize * 0.105))}px`,
                      height: `${Math.max(24, Math.round(metrics.cardSize * 0.105))}px`,
                      backgroundColor: palette.favoriteHeartBg,
                    }}
                  >
                    <Heart
                      className="fill-current"
                      style={{
                        width: `${Math.max(13, Math.round(metrics.cardSize * 0.055))}px`,
                        height: `${Math.max(13, Math.round(metrics.cardSize * 0.055))}px`,
                        color: palette.favoriteHeartIcon,
                      }}
                    />
                  </span>
                )}
              </button>
            </div>
          );
        })}

        {/* All Software Tile */}
        {(() => {
          const allIndex = totalCount - 1;
          const isSelected = selectedIndex === allIndex;
          const allSize = metrics.allSoftCardSize;
          const allRadius = Math.max(12, Math.round(allSize * 0.12));

          return (
            <div
              className="relative shrink-0 flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${allSize}px`,
                height: `${allSize}px`,
                transform: isSelected && isGamesFocused ? 'scale(1.015)' : 'scale(1)',
              }}
            >
              <div
                aria-hidden={!isSelected}
                className={`absolute left-1/2 -translate-x-1/2 pointer-events-none text-center font-ud-bold tracking-tight whitespace-nowrap transition-all duration-200 ease-out ${
                  isSelected ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                }`}
                style={{
                  bottom: `${allSize + borderOverhang + metrics.gameTitleBottomOffset}px`,
                  color: palette.gameTitleColor,
                  fontSize: `${metrics.gameTitleFontSize}px`,
                }}
              >
                All Software
              </div>

              <button
                ref={(el) => {
                  itemRefs.current[allIndex] = el;
                }}
                type="button"
                data-testid="all-software-tile"
                aria-label="All Software"
                onClick={() => {
                  if (isSelected) {
                    onActivateItem(allIndex);
                  } else {
                    vibrateSoftToggle();
                    onSelectIndex(allIndex);
                  }
                }}
                className="relative z-10 w-full h-full flex items-center justify-center overflow-hidden cursor-pointer focus:outline-none transition-transform duration-150 active:scale-[0.97]"
                style={{
                  borderRadius: `${allRadius}px`,
                  backgroundColor: palette.statusPillBg,
                  boxShadow: 'none',
                }}
              >
                <LayoutGrid
                  style={{
                    width: `${Math.round(allSize * 0.42)}px`,
                    height: `${Math.round(allSize * 0.42)}px`,
                    color: palette.topBarIcon,
                  }}
                  strokeWidth={2}
                />
              </button>
            </div>
          );
        })()}
      </div>
    </section>
  );
}
