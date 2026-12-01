import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Globe, Maximize2, Minimize2, Newspaper, Pause, Play, RefreshCw, Tv, Type, X } from 'lucide-react';
import type {
  AdaptivePalette,
  ArticleReaderPayload,
  BrowserOpenMode,
  GeneralNewsCategoryId,
  NewsCategoryId,
  NewsFeedItem,
  NewsFeedResponse,
  NsoCategoryId,
} from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import {
  GENERAL_NEWS_FALLBACK_BY_CATEGORY,
  NEWS_FALLBACK_BY_CATEGORY,
  upgradeImageUrl,
} from '../utils/rssFeedParser';
import { formatCleanMediaTitle } from '../utils/lamovieParser';
import { cache } from '../utils/cache';
import { vibrateSectionOpen, vibrateSoftToggle } from '../utils/haptics';
import { BottomControllerGlyph } from './BottomControllerGlyph';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { UiKitNewsIcon, UiKitNsoIcon } from './UiKitIcons';
import { HlsVideoPlayer } from './HlsVideoPlayer';

interface NewsGridViewProps {
  mode: 'nso' | 'news';
  browserMode: BrowserOpenMode;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  onOpenInBrowser: (url: string) => void;
  onClose: () => void;
}

const NSO_CATEGORIES: { id: NsoCategoryId; label: string }[] = [
  { id: 'nintendo', label: 'Nintendo' },
  { id: 'action', label: 'Action' },
  { id: 'rpg', label: 'RPG' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'indie', label: 'Indie' },
  { id: 'multiplayer', label: 'Multiplayer' },
];

const COUNTRY_STORAGE_KEY = 'skyline2_news_country_v1';
const PRESET_COUNTRIES = [
  'Puerto Rico',
  'United States',
  'Mexico',
  'Spain',
  'Dominican Republic',
  'Colombia',
  'Argentina',
  'Japan',
  'United Kingdom',
];

function extractYouTubeEmbedUrl(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m =
    s.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{6,})/i) ||
    s.match(/[?&]v=([A-Za-z0-9_-]{6,})/) ||
    s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
  if (m?.[1]) {
    return `https://www.youtube.com/embed/${m[1]}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1`;
  }
  return '';
}

const NEWS_ASPECT_STORAGE_KEY = 'skyline2_news_aspect_v1';
const READER_TEXT_SCALES = [1, 1.25, 1.5, 1.75] as const;

function normalizeFeedImageUrl(raw?: string): string {
  const s = upgradeImageUrl(String(raw || '').trim());
  if (!s) return '';
  if (s.includes('assets.nintendo.com') && s.includes('/f_auto')) {
    return s.replace(/\/f_auto(?=[,/])/g, '/f_jpg');
  }
  if (s.includes('auto=webp')) {
    return s.replace(/auto=webp/gi, 'format=jpg');
  }
  return s;
}

function toWebJpgProxyUrl(raw: string, width = 960): string {
  const clean = String(raw || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean) || clean.includes('wsrv.nl')) return '';
  return `https://wsrv.nl/?url=${encodeURIComponent(clean)}&output=jpg&w=${width}&q=90&n=-1`;
}

function shortNsoPreview(text: string): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nintendo Online update & showcase highlight.';
  if (clean.length <= 72) return clean;
  return `${clean.slice(0, 69).trimEnd()}...`;
}

function cleanNewsTvTitle(rawTitle: string): string {
  let s = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!s) return 'Live Broadcast';
  s = s
    .replace(/\[(live|breaking|watch|video|official|hd|4k|update)[^\]]*\]/gi, ' ')
    .replace(/\((live|breaking|watch|video|official|hd|4k)\)/gi, ' ')
    .replace(/^(live|breaking\s*news|watch\s*live)\s*[:|\-–—]\s*/i, '')
    .replace(/#[A-Za-z0-9_]+/g, ' ')
    .replace(/\s+\|\s+[^|]{2,45}$/, '')
    .replace(/\s+[–—-]\s+(?:CNN|BBC|NBC|ABC|CBS|Fox News|Sky News|Reuters|AP|Bloomberg|CNBC|IGN|Nintendo|GameSpot|ESPN|Telemundo|Univision|El Nuevo Día|Primera Hora|Metro|YouTube).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.includes(' - ') && s.lastIndexOf(' - ') > 16) {
    const tail = s.slice(s.lastIndexOf(' - ') + 3).trim();
    if (tail.length <= 28 && tail.split(' ').length <= 4) {
      s = s.slice(0, s.lastIndexOf(' - ')).trim();
    }
  }
  if (s.length > 62) {
    const cut = s.slice(0, 59);
    const sp = cut.lastIndexOf(' ');
    s = `${(sp > 30 ? cut.slice(0, sp) : cut).trimEnd()}...`;
  }
  return s;
}

function shortNewsSummary(raw: string): string {
  const clean = String(raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Latest report from today.';
  if (clean.length <= 82) return clean;
  const cut = clean.slice(0, 79);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trimEnd()}...`;
}

interface SavedNewsNavState {
  category?: NewsCategoryId;
  focusedCatIdx?: number;
  pageIdx?: number;
  focusedIdx?: number;
  focusZone?: 'cats' | 'grid';
}

function loadNewsNavState(mode: 'nso' | 'news'): SavedNewsNavState {
  try {
    const raw = sessionStorage.getItem(`skyline2_news_nav_state_${mode}`);
    if (!raw) return {};
    return (JSON.parse(raw) as SavedNewsNavState) || {};
  } catch {
    return {};
  }
}

export function NewsGridView({
  mode,
  browserMode,
  palette,
  metrics,
  onOpenInBrowser,
  onClose,
}: NewsGridViewProps) {
  const initialNav = useRef<SavedNewsNavState>(loadNewsNavState(mode)).current;
  const [locationCountry, setLocationCountry] = useState<string>(() => {
    try {
      return localStorage.getItem(COUNTRY_STORAGE_KEY) || 'Puerto Rico';
    } catch {
      return 'Puerto Rico';
    }
  });
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [countryDraft, setCountryDraft] = useState(locationCountry);

  const activeCategories: { id: NewsCategoryId; label: string }[] = useMemo(
    () =>
      mode === 'nso'
        ? NSO_CATEGORIES
        : [
            { id: 'latest', label: 'Latest' },
            { id: 'location', label: locationCountry },
            { id: 'politics', label: 'Politics' },
            { id: 'economy', label: 'Economy' },
            { id: 'tech', label: 'Tech' },
            { id: 'entertainment', label: 'Entertainment' },
            { id: 'sports', label: 'Sports' },
            { id: 'xcom', label: 'X.com' },
          ],
    [mode, locationCountry]
  );

  const [category, setCategory] = useState<NewsCategoryId>(
    initialNav.category || (mode === 'nso' ? 'nintendo' : 'latest')
  );
  const [focusZone, setFocusZone] = useState<'cats' | 'grid'>(initialNav.focusZone || 'grid');
  const [focusedCatIdx, setFocusedCatIdx] = useState(
    typeof initialNav.focusedCatIdx === 'number' ? initialNav.focusedCatIdx : 0
  );

  const [items, setItems] = useState<NewsFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMoreFromServer, setHasMoreFromServer] = useState(true);
  const [serverBatchPage, setServerBatchPage] = useState(1);
  const [pageIdx, setPageIdx] = useState(
    typeof initialNav.pageIdx === 'number' && initialNav.pageIdx >= 0 ? initialNav.pageIdx : 0
  );
  const [focusedIdx, setFocusedIdx] = useState(
    typeof initialNav.focusedIdx === 'number' && initialNav.focusedIdx >= 0 ? initialNav.focusedIdx : 0
  );

  const [activeArticle, setActiveArticle] = useState<NewsFeedItem | null>(null);
  const [articleDetails, setArticleDetails] = useState<ArticleReaderPayload | null>(null);
  const [articleLoading, setArticleLoading] = useState(false);
  const [playingVideoFullscreen, setPlayingVideoFullscreen] = useState(false);
  const [tvMode, setTvMode] = useState(false);
  const [tvIndex, setTvIndex] = useState(0);
  const [tvAspectMode, setTvAspectMode] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(NEWS_ASPECT_STORAGE_KEY));
      return Number.isFinite(saved) && saved >= 0 && saved <= 3 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [tvPaused, setTvPaused] = useState(false);
  const [tvFrosted, setTvFrosted] = useState(false);
  const [tvVideoReady, setTvVideoReady] = useState(false);
  const [tvTitleOverlayVisible, setTvTitleOverlayVisible] = useState(false);
  const [tvLogoOverlayVisible, setTvLogoOverlayVisible] = useState(false);
  const [tvControlsOpen, setTvControlsOpen] = useState(false);
  const [tvFocusedControl, setTvFocusedControl] = useState<number>(1);
  const [tvFeedVideos, setTvFeedVideos] = useState<
    Array<{ id: string; title: string; summary?: string; imageUrl: string; videoUrl: string; embedUrl: string }>
  >([]);
  const [tvStreamState, setTvStreamState] = useState<{
    url: string;
    kind: 'hls' | 'mp4';
    embedUrl: string;
    loading: boolean;
  }>({ url: '', kind: 'mp4', embedUrl: '', loading: false });
  const [readerTextScaleIdx, setReaderTextScaleIdx] = useState(2); // default 1.5x (150%) for comfort

  const latestReqIdRef = useRef(0);
  const tvReqIdRef = useRef(0);
  const tvFrostTimerRef = useRef<number | null>(null);
  const tvTitleTimerRef = useRef<number | null>(null);
  const tvLogoTimerRef = useRef<number | null>(null);
  const tvControlsTimerRef = useRef<number | null>(null);
  const skipInitialPageResetRef = useRef<boolean>(
    Boolean((initialNav.pageIdx && initialNav.pageIdx > 0) || (initialNav.focusedIdx && initialNav.focusedIdx > 0))
  );
  const prevModeRef = useRef(mode);
  const tvVideoRef = useRef<HTMLVideoElement | null>(null);
  const tvIframeRef = useRef<HTMLIFrameElement | null>(null);
  const storyScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(NEWS_ASPECT_STORAGE_KEY, String(tvAspectMode));
    } catch {
      // ignore storage errors
    }
  }, [tvAspectMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        `skyline2_news_nav_state_${mode}`,
        JSON.stringify({ category, focusedCatIdx, pageIdx, focusedIdx, focusZone })
      );
    } catch {
      // ignore session storage errors
    }
  }, [mode, category, focusedCatIdx, pageIdx, focusedIdx, focusZone]);

  useEffect(() => {
    return () => {
      if (tvFrostTimerRef.current) window.clearTimeout(tvFrostTimerRef.current);
      if (tvTitleTimerRef.current) window.clearTimeout(tvTitleTimerRef.current);
      if (tvLogoTimerRef.current) window.clearTimeout(tvLogoTimerRef.current);
      if (tvControlsTimerRef.current) window.clearTimeout(tvControlsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;
    const saved = loadNewsNavState(mode);
    setCategory(saved.category || (mode === 'nso' ? 'nintendo' : 'latest'));
    setFocusedCatIdx(typeof saved.focusedCatIdx === 'number' ? saved.focusedCatIdx : 0);
    setPageIdx(typeof saved.pageIdx === 'number' && saved.pageIdx >= 0 ? saved.pageIdx : 0);
    setFocusedIdx(typeof saved.focusedIdx === 'number' && saved.focusedIdx >= 0 ? saved.focusedIdx : 0);
    setFocusZone(saved.focusZone || 'grid');
    skipInitialPageResetRef.current = Boolean(
      (saved.pageIdx && saved.pageIdx > 0) || (saved.focusedIdx && saved.focusedIdx > 0)
    );
    setActiveArticle(null);
    setPlayingVideoFullscreen(false);
    setTvMode(false);
    setShowCountryPicker(false);
  }, [mode]);

  useEffect(() => {
    setTvFeedVideos([]);
  }, [mode, category, locationCountry]);

  const applyCountry = useCallback((nextCountryRaw: string) => {
    const clean = nextCountryRaw.trim() || 'Puerto Rico';
    setLocationCountry(clean);
    setCountryDraft(clean);
    setShowCountryPicker(false);
    setCategory('location');
    setFocusedCatIdx(1);
    setFocusZone('grid');
    try {
      localStorage.setItem(COUNTRY_STORAGE_KEY, clean);
    } catch {
      /* ignore */
    }
  }, []);

  const fetchFeed = useCallback(
    async (forceRefresh = false, nextBatchPage = 1, append = false) => {
      const reqId = ++latestReqIdRef.current;
      const validCat =
        mode === 'nso'
          ? (category in NEWS_FALLBACK_BY_CATEGORY ? (category as NsoCategoryId) : 'nintendo')
          : (category in GENERAL_NEWS_FALLBACK_BY_CATEGORY
              ? (category as GeneralNewsCategoryId)
              : 'latest');

      const cacheKey = `feed_${mode}_${validCat}_${validCat === 'location' ? locationCountry.toLowerCase() : 'global'}_p${nextBatchPage}`;
      if (!forceRefresh) {
        const cached = cache.get<NewsFeedResponse>(cacheKey);
        if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
          if (append) {
            setItems((prev) => {
              const seen = new Set(prev.map((x) => x.id));
              return [...prev, ...cached.items.filter((x) => !seen.has(x.id))];
            });
          } else {
            setItems(cached.items);
            if (skipInitialPageResetRef.current) {
              skipInitialPageResetRef.current = false;
            } else {
              setPageIdx(0);
              setFocusedIdx(0);
            }
          }
          setHasMoreFromServer(Boolean(cached.hasMore));
          setServerBatchPage(nextBatchPage);
          setLoading(false);
          setRefreshing(false);
          return;
        }
      }

      if (!append) {
        setItems([]);
        if (skipInitialPageResetRef.current) {
          skipInitialPageResetRef.current = false;
        } else {
          setPageIdx(0);
          setFocusedIdx(0);
        }
        setServerBatchPage(1);
      }
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const sp = new URLSearchParams();
        sp.set('page', String(nextBatchPage));
        sp.set('category', validCat);
        if (mode === 'news' && validCat === 'location') sp.set('country', locationCountry);
        if (forceRefresh) sp.set('refresh', '1');

        const endpoint =
          mode === 'nso'
            ? `/api/feeds/nso?${sp.toString()}`
            : `/api/feeds/news?${sp.toString()}`;
        const res = await fetch(endpoint);
        const json = (await res.json()) as NewsFeedResponse;
        if (reqId !== latestReqIdRef.current) return;

        const hasAuthenticMedia = (x: NewsFeedItem): boolean => {
          const hasImg = Boolean(x.imageUrl && x.imageUrl.trim().length > 0 && !x.imageUrl.startsWith('/src/assets/'));
          const hasVid = Boolean(x.videoUrl && x.videoUrl.trim().length > 0);
          return hasImg || hasVid;
        };

        const resolveItemImage = (x: NewsFeedItem): NewsFeedItem => {
          const normImg = normalizeFeedImageUrl(x.imageUrl);
          if (normImg) return { ...x, imageUrl: normImg };
          const ytId =
            x.videoUrl?.match(/\/embed\/([A-Za-z0-9_-]{6,})/)?.[1] ||
            x.videoUrl?.match(/[?&]v=([A-Za-z0-9_-]{6,})/)?.[1];
          if (ytId) {
            return { ...x, imageUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` };
          }
          return x;
        };

        if (Array.isArray(json.items) && json.items.length > 0) {
          const validIncoming = json.items.filter(hasAuthenticMedia).map(resolveItemImage);
          cache.set(
            cacheKey,
            {
              items: validIncoming,
              source: json.source,
              page: nextBatchPage,
              hasMore: Boolean(json.hasMore),
            },
            10 * 60 * 1000
          );
          if (append) {
            setItems((prev) => {
              const seen = new Set(prev.map((x) => x.id));
              const extra = validIncoming.filter((x) => !seen.has(x.id));
              return [...prev, ...extra];
            });
          } else {
            setItems(validIncoming);
          }
          setHasMoreFromServer(Boolean(json.hasMore));
          setServerBatchPage(nextBatchPage);
        } else if (!append) {
          const offlineFallback =
            mode === 'nso'
              ? NEWS_FALLBACK_BY_CATEGORY[validCat as NsoCategoryId]
              : GENERAL_NEWS_FALLBACK_BY_CATEGORY[validCat as GeneralNewsCategoryId];
          setItems(offlineFallback.filter(hasAuthenticMedia).map(resolveItemImage));
          setHasMoreFromServer(false);
        }
      } catch {
        if (!append && reqId === latestReqIdRef.current) {
          const offlineFallback =
            mode === 'nso'
              ? NEWS_FALLBACK_BY_CATEGORY[validCat as NsoCategoryId]
              : GENERAL_NEWS_FALLBACK_BY_CATEGORY[validCat as GeneralNewsCategoryId];
          setItems(
            offlineFallback.filter(
              (x) => Boolean((x.imageUrl && x.imageUrl.trim()) || (x.videoUrl && x.videoUrl.trim()))
            )
          );
        }
      } finally {
        if (reqId === latestReqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [mode, category, locationCountry]
  );

  useEffect(() => {
    fetchFeed(false, 1, false);
  }, [fetchFeed]);

  const openStoryReader = useCallback(async (item: NewsFeedItem) => {
    setActiveArticle(item);
    setPlayingVideoFullscreen(false);
    storyScrollRef.current?.scrollTo({ top: 0 });

    const artKey = `article:${item.url}`;
    const cachedArt = cache.get<ArticleReaderPayload>(artKey);
    if (cachedArt) {
      setArticleDetails(cachedArt);
      setArticleLoading(false);
      return;
    }

    setArticleDetails(null);
    setArticleLoading(true);
    try {
      const articleRes = await fetch(
        `/api/feeds/article?url=${encodeURIComponent(item.url)}&title=${encodeURIComponent(item.title)}`
      ).catch(() => null);
      if (articleRes && articleRes.ok) {
        const payload = (await articleRes.json()) as ArticleReaderPayload;
        cache.set(artKey, payload, 10 * 60 * 1000);
        setArticleDetails(payload);
      }
    } catch {
      // Keep item fallback text
    } finally {
      setArticleLoading(false);
    }
  }, []);

  const tvChannels = useMemo(() => {
    if (tvFeedVideos.length > 0) return tvFeedVideos;
    const newestFirst = [...items].sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
    if (mode === 'nso') {
      const ytNintendo = newestFirst.filter((x) => /youtube\.com|youtu\.be/i.test(x.videoUrl || x.url));
      if (ytNintendo.length > 0) {
        return ytNintendo.map((x) => ({
          id: x.id,
          title: x.title,
          summary: x.summary,
          imageUrl: x.imageUrl,
          videoUrl: x.videoUrl || x.url,
          embedUrl: extractYouTubeEmbedUrl(x.videoUrl || x.url),
        }));
      }
    }
    const withVid = newestFirst.filter((x) => Boolean(x.videoUrl && x.videoUrl.trim()));
    const base = withVid.length > 0 ? withVid : newestFirst;
    return base.map((x) => ({
      id: x.id,
      title: x.title,
      summary: x.summary,
      imageUrl: x.imageUrl,
      videoUrl: x.videoUrl || '',
      embedUrl: extractYouTubeEmbedUrl(x.videoUrl || ''),
    }));
  }, [items, mode, tvFeedVideos]);

  const activeTvItem = tvMode && tvChannels.length > 0 ? tvChannels[tvIndex % tvChannels.length] : null;

  const triggerTvTitleOverlay = useCallback(() => {
    setTvTitleOverlayVisible(true);
    setTvLogoOverlayVisible(true);
    if (tvTitleTimerRef.current) window.clearTimeout(tvTitleTimerRef.current);
    if (tvLogoTimerRef.current) window.clearTimeout(tvLogoTimerRef.current);
    tvTitleTimerRef.current = window.setTimeout(() => {
      setTvTitleOverlayVisible(false);
    }, 5000);
    tvLogoTimerRef.current = window.setTimeout(() => {
      setTvLogoOverlayVisible(false);
    }, 10000);
  }, []);

  const revealTvControls = useCallback(() => {
    setTvControlsOpen(true);
    if (tvControlsTimerRef.current) window.clearTimeout(tvControlsTimerRef.current);
    tvControlsTimerRef.current = window.setTimeout(() => {
      setTvControlsOpen(false);
    }, 5500);
  }, []);

  const triggerTvFrosted = useCallback((ms = 750) => {
    setTvFrosted(true);
    if (tvFrostTimerRef.current) window.clearTimeout(tvFrostTimerRef.current);
    tvFrostTimerRef.current = window.setTimeout(() => {
      setTvFrosted(false);
    }, ms);
  }, []);

  const resolvePlayableStream = useCallback(
    async (title: string, rawVideoUrl?: string, presetEmbedUrl?: string) => {
      const reqId = ++tvReqIdRef.current;
      const raw = String(rawVideoUrl || '').trim();
      setTvPaused(false);
      setTvVideoReady(false);
      if (presetEmbedUrl && !/\.(mp4|webm|m4v|m3u8)(\?|$)/i.test(raw)) {
        setTvStreamState({
          url: '',
          kind: 'mp4',
          embedUrl: presetEmbedUrl,
          loading: false,
        });
        return;
      }
      if (/\.(mp4|webm|m4v|m3u8)(\?|$)/i.test(raw)) {
        setTvStreamState({
          url: raw,
          kind: /\.m3u8/i.test(raw) ? 'hls' : 'mp4',
          embedUrl: '',
          loading: false,
        });
        return;
      }

      setTvStreamState({ url: '', kind: 'mp4', embedUrl: '', loading: true });
      try {
        const sp = new URLSearchParams();
        if (title) sp.set('title', title);
        if (raw) sp.set('videoUrl', raw);
        sp.set('strict', '1');
        sp.set('mode', mode);
        sp.set('category', category);
        if (mode === 'news') sp.set('country', locationCountry);
        const res = await fetch(`/api/feeds/tv-stream?${sp.toString()}`);
        const json = (await res.json()) as {
          streamUrl?: string;
          kind?: 'hls' | 'mp4';
          embedUrl?: string;
        };
        if (reqId !== tvReqIdRef.current) return;
        setTvStreamState({
          url: json.streamUrl || '',
          kind: json.kind === 'hls' ? 'hls' : 'mp4',
          embedUrl: json.embedUrl || extractYouTubeEmbedUrl(raw),
          loading: false,
        });
      } catch {
        if (reqId !== tvReqIdRef.current) return;
        setTvStreamState({
          url: '',
          kind: 'mp4',
          embedUrl: extractYouTubeEmbedUrl(raw),
          loading: false,
        });
      }
    },
    [category, locationCountry, mode]
  );

  const openNewsTvMode = useCallback(
    async (preferred?: NewsFeedItem | null) => {
      triggerTvFrosted(650);
      setTvTitleOverlayVisible(false);
      setTvLogoOverlayVisible(false);
      setTvMode(true);
      setTvPaused(false);
      setTvVideoReady(false);
      setPlayingVideoFullscreen(false);
      setTvStreamState({ url: '', kind: 'mp4', embedUrl: '', loading: true });

      try {
        const sp = new URLSearchParams({ mode, category });
        if (mode === 'news') sp.set('country', locationCountry);
        const r = await fetch(`/api/feeds/tv-videos?${sp.toString()}`);
        if (r.ok) {
          const data = (await r.json()) as {
            videos?: Array<{ id: string; title: string; summary?: string; imageUrl: string; videoUrl: string; embedUrl: string }>;
          };
          if (Array.isArray(data.videos) && data.videos.length > 0) {
            setTvFeedVideos(data.videos);
            setTvIndex(0);
            const first = data.videos[0];
            void resolvePlayableStream(first.title, first.videoUrl, first.embedUrl);
            return;
          }
        }
      } catch {
        // fallback to loaded feed items
      }

      if (tvChannels.length > 0) {
        let startIdx = 0;
        if (preferred) {
          const matchIdx = tvChannels.findIndex((x) => x.id === preferred.id);
          if (matchIdx >= 0) startIdx = matchIdx;
        }
        setTvIndex(startIdx);
        const target = tvChannels[startIdx];
        void resolvePlayableStream(target.title, target.videoUrl, target.embedUrl);
      } else {
        setTvStreamState({ url: '', kind: 'mp4', embedUrl: '', loading: false });
      }
    },
    [category, locationCountry, mode, resolvePlayableStream, triggerTvFrosted, tvChannels]
  );

  const stepTvVideo = useCallback(
    (delta: -1 | 1) => {
      if (tvChannels.length === 0) return;
      triggerTvFrosted(650);
      setTvTitleOverlayVisible(false);
      setTvLogoOverlayVisible(false);
      const nextIdx = (tvIndex + delta + tvChannels.length) % tvChannels.length;
      setTvIndex(nextIdx);
      const target = tvChannels[nextIdx];
      void resolvePlayableStream(target.title, target.videoUrl, target.embedUrl);
    },
    [resolvePlayableStream, triggerTvFrosted, tvChannels, tvIndex]
  );

  // Show title for 5s then keep logo 5s longer (10s total) on ready, and repeat every 15 minutes during playback
  useEffect(() => {
    if (!tvMode) {
      setTvTitleOverlayVisible(false);
      setTvLogoOverlayVisible(false);
      if (tvTitleTimerRef.current) window.clearTimeout(tvTitleTimerRef.current);
      if (tvLogoTimerRef.current) window.clearTimeout(tvLogoTimerRef.current);
      return;
    }
    if (tvVideoReady && !tvStreamState.loading) {
      triggerTvTitleOverlay();
    }
    if (tvPaused) return;
    const liveRepeat = window.setInterval(() => {
      triggerTvTitleOverlay();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(liveRepeat);
  }, [tvIndex, tvMode, tvPaused, tvStreamState.loading, tvVideoReady, triggerTvTitleOverlay]);

  const toggleTvPlayPause = useCallback(() => {
    setTvPaused((wasPaused) => {
      const nextPaused = !wasPaused;
      if (tvVideoRef.current) {
        if (nextPaused) tvVideoRef.current.pause();
        else tvVideoRef.current.play().catch(() => {});
      }
      if (tvIframeRef.current?.contentWindow) {
        tvIframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: nextPaused ? 'pauseVideo' : 'playVideo',
            args: [],
          }),
          '*'
        );
      }
      return nextPaused;
    });
  }, []);

  // Auto-advance TV mode when YouTube IFrame finishes playing (playerState === 0)
  useEffect(() => {
    if (!tvMode) return;
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data) as { event?: string; info?: { playerState?: number } };
        if (msg.event === 'infoDelivery' && msg.info?.playerState === 0) {
          stepTvVideo(1);
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [stepTvVideo, tvMode]);

  const launchVideoFullscreen = useCallback(() => {
    if (!activeArticle) return;
    setTvMode(false);
    setPlayingVideoFullscreen(true);
    const rawVid = articleDetails?.videoUrl || activeArticle.videoUrl || '';
    void resolvePlayableStream(activeArticle.title, rawVid);
  }, [activeArticle, articleDetails, resolvePlayableStream]);

  const switchArticleByDelta = useCallback(
    (delta: -1 | 1) => {
      if (!activeArticle || items.length === 0) return;
      const curIdx = items.findIndex((x) => x.id === activeArticle.id);
      const safeCur = curIdx >= 0 ? curIdx : 0;
      const nextIdx = (safeCur + delta + items.length) % items.length;
      setPageIdx(Math.floor(nextIdx / 4));
      setFocusedIdx(nextIdx % 4);
      openStoryReader(items[nextIdx]);
    },
    [activeArticle, items, openStoryReader]
  );

  const cycleTextSize = useCallback(() => {
    setReaderTextScaleIdx((i) => (i + 1) % READER_TEXT_SCALES.length);
  }, []);

  const totalPages = Math.max(1, Math.ceil(items.length / 4));
  const pageItems = items.slice(pageIdx * 4, pageIdx * 4 + 4);

  const goNextPage = useCallback(() => {
    if (pageIdx + 1 < totalPages) {
      setPageIdx((p) => p + 1);
      setFocusedIdx(0);
    } else if (hasMoreFromServer && !loading) {
      fetchFeed(false, serverBatchPage + 1, true).then(() => {
        setPageIdx((p) => p + 1);
        setFocusedIdx(0);
      });
    }
  }, [fetchFeed, hasMoreFromServer, loading, pageIdx, serverBatchPage, totalPages]);

  const handleOpenExternalUrl = useCallback(
    (targetUrl: string) => {
      if (browserMode === 'in-app') {
        onOpenInBrowser(targetUrl);
      } else {
        const isAndroid = /android/i.test(navigator.userAgent);
        if (isAndroid) {
          window.location.href = `googlechrome://navigate?url=${encodeURIComponent(targetUrl)}`;
        } else {
          const link = document.createElement('a');
          link.href = targetUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }
    },
    [browserMode, onOpenInBrowser]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          e.preventDefault();
          target.blur();
          setShowCountryPicker(false);
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (tvMode) setTvMode(false);
        else if (playingVideoFullscreen) setPlayingVideoFullscreen(false);
        else if (activeArticle) setActiveArticle(null);
        else onClose();
        return;
      }

      if (tvMode) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          revealTvControls();
          return;
        }
        if (lower === 'q' || e.key === '[') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          stepTvVideo(-1);
          return;
        }
        if (lower === 'e' || e.key === ']') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          stepTvVideo(1);
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (tvControlsOpen) {
            revealTvControls();
            setTvFocusedControl((c) => (c + 3) % 4);
          } else {
            stepTvVideo(-1);
          }
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (tvControlsOpen) {
            revealTvControls();
            setTvFocusedControl((c) => (c + 1) % 4);
          } else {
            stepTvVideo(1);
          }
          return;
        }
        if (lower === 'y' || lower === 'z') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setTvAspectMode((m) => (m + 1) % 4);
          return;
        }
        if (e.key === 'Enter' || lower === 'a' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (tvControlsOpen) {
            revealTvControls();
            if (tvFocusedControl === 0) stepTvVideo(-1);
            else if (tvFocusedControl === 1) toggleTvPlayPause();
            else if (tvFocusedControl === 2) stepTvVideo(1);
            else if (tvFocusedControl === 3) setTvAspectMode((m) => (m + 1) % 4);
          } else {
            toggleTvPlayPause();
          }
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }

      if (activeArticle) {
        if (playingVideoFullscreen) {
          if (lower === 'q' || e.key === '[') {
            e.preventDefault();
            e.stopPropagation();
            switchArticleByDelta(-1);
          } else if (lower === 'e' || e.key === ']') {
            e.preventDefault();
            e.stopPropagation();
            switchArticleByDelta(1);
          }
          return;
        }
        // LB / RB switch Prev / Next News Story in Reader
        if (lower === 'q' || e.key === '[') {
          e.preventDefault();
          e.stopPropagation();
          switchArticleByDelta(-1);
          return;
        }
        if (lower === 'e' || e.key === ']') {
          e.preventDefault();
          e.stopPropagation();
          switchArticleByDelta(1);
          return;
        }
        // X or Y cycles text size in Reader
        if (lower === 'x' || lower === 'y') {
          e.preventDefault();
          e.stopPropagation();
          cycleTextSize();
          return;
        }
        if (lower === 't') {
          e.preventDefault();
          e.stopPropagation();
          void openNewsTvMode(activeArticle);
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'PageDown') {
          e.preventDefault();
          e.stopPropagation();
          storyScrollRef.current?.scrollBy({ top: e.key === 'PageDown' ? 220 : 120, behavior: 'smooth' });
        } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
          e.preventDefault();
          e.stopPropagation();
          storyScrollRef.current?.scrollBy({ top: e.key === 'PageUp' ? -220 : -120, behavior: 'smooth' });
        } else if (e.key === 'Enter' && hasGenuineVideo) {
          e.preventDefault();
          e.stopPropagation();
          launchVideoFullscreen();
        }
        return;
      }

      if (lower === 't') {
        e.preventDefault();
        e.stopPropagation();
        void openNewsTvMode(pageItems[focusedIdx] ?? null);
        return;
      }

      // Grid LB / RB switches Prev / Next Page
      if (lower === 'q' || e.key === '[') {
        e.preventDefault();
        e.stopPropagation();
        if (pageIdx > 0) {
          setPageIdx((p) => Math.max(0, p - 1));
          setFocusedIdx(0);
        }
        return;
      }
      if (lower === 'e' || e.key === ']') {
        e.preventDefault();
        e.stopPropagation();
        goNextPage();
        return;
      }

      if (lower === 'x') {
        e.preventDefault();
        e.stopPropagation();
        fetchFeed(true, 1, false);
        return;
      }

      if (focusZone === 'cats') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          const next = (focusedCatIdx + 1) % activeCategories.length;
          setFocusedCatIdx(next);
          setCategory(activeCategories[next].id);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          const prev = (focusedCatIdx - 1 + activeCategories.length) % activeCategories.length;
          setFocusedCatIdx(prev);
          setCategory(activeCategories[prev].id);
        } else if (e.key === 'ArrowDown' || e.key === 'Enter' || lower === 'a') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone('grid');
          setFocusedIdx(0);
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx + 1 < pageItems.length) {
          setFocusedIdx((p) => p + 1);
        } else {
          goNextPage();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx > 0) {
          setFocusedIdx((p) => p - 1);
        } else if (pageIdx > 0) {
          setPageIdx((p) => p - 1);
          setFocusedIdx(3);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedIdx((p) => (p + 2 < pageItems.length ? p + 2 : p));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx - 2 >= 0) {
          setFocusedIdx((p) => p - 2);
        } else {
          setFocusZone('cats');
        }
      } else if ((e.key === 'Enter' || lower === 'a') && pageItems[focusedIdx]) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSectionOpen();
        // Always open the in-app story reader, never jump straight to external browser
        openStoryReader(pageItems[focusedIdx]);
      }
    };

    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [
    activeCategories,
    activeArticle,
    articleDetails,
    cycleTextSize,
    fetchFeed,
    focusZone,
    focusedCatIdx,
    focusedIdx,
    goNextPage,
    handleOpenExternalUrl,
    launchVideoFullscreen,
    mode,
    onClose,
    openNewsTvMode,
    openStoryReader,
    pageIdx,
    pageItems,
    playingVideoFullscreen,
    revealTvControls,
    stepTvVideo,
    switchArticleByDelta,
    toggleTvPlayPause,
    tvControlsOpen,
    tvFocusedControl,
    tvMode,
  ]);

  const h = metrics.viewportHeight;
  const padX = Math.max(24, Math.round(metrics.screenMargin * 0.92));
  const isDark = palette.isDark;
  const bg = isDark ? '#16181D' : '#EFEFEF';
  const cardBg = isDark ? '#23262F' : '#FFFFFF';
  const textMain = isDark ? '#F3F4F6' : '#181B20';
  const textMuted = isDark ? '#B0B7C3' : '#4B5563';
  const divider = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
  const accentColor = mode === 'nso' ? '#E60012' : '#2BAB23';
  const readerTextScale = READER_TEXT_SCALES[readerTextScaleIdx] ?? 1.5;

  const resolvedHeroImage = normalizeFeedImageUrl(
    (activeArticle && articleDetails?.heroImageUrl) || activeArticle?.imageUrl || ''
  );
  const rawArticleVideo = (activeArticle && articleDetails?.videoUrl) || activeArticle?.videoUrl || '';
  const directMediaVideo = /\.(mp4|webm|m4v|m3u8)(\?|$)/i.test(rawArticleVideo) ? rawArticleVideo : '';
  const youtubeEmbedVideo = extractYouTubeEmbedUrl(rawArticleVideo);
  const otherEmbedVideo = !directMediaVideo && !youtubeEmbedVideo && /^https?:\/\//i.test(rawArticleVideo) ? rawArticleVideo : '';
  const activeVideoStream = directMediaVideo
    ? { url: directMediaVideo, kind: directMediaVideo.includes('.m3u8') ? ('hls' as const) : ('mp4' as const) }
    : null;
  const hasGenuineVideo = Boolean(activeVideoStream || youtubeEmbedVideo || otherEmbedVideo);

  const fallbackParagraphs = activeArticle
    ? [
        ...(activeArticle.content || '')
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean),
      ]
    : [];
  if (activeArticle && fallbackParagraphs.length === 0 && activeArticle.summary?.trim()) {
    fallbackParagraphs.push(activeArticle.summary.trim());
  }
  if (activeArticle && fallbackParagraphs.length === 0) {
    fallbackParagraphs.push(
      `${activeArticle.sourceName} — ${activeArticle.title}. Use Open below to view the full original article.`
    );
  }

  const storyParagraphs =
    activeArticle && articleDetails?.paragraphs && articleDetails.paragraphs.length > 0
      ? articleDetails.paragraphs
      : fallbackParagraphs;
  const storyBlocks =
    activeArticle && articleDetails?.blocks && articleDetails.blocks.length > 0
      ? articleDetails.blocks.filter((blk) => blk.type !== 'image' && blk.content.trim().length > 0)
      : storyParagraphs.map((p) => ({ type: 'text' as const, content: p }));
  const finalStoryBlocks =
    storyBlocks.length > 0 ? storyBlocks : fallbackParagraphs.map((p) => ({ type: 'text' as const, content: p }));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'nso' ? 'Online' : 'News'}
      data-testid={mode === 'nso' ? 'nso-view' : 'news-view'}
      className="animate-ns2-fade absolute inset-0 z-40 flex flex-col overflow-hidden select-none"
      style={{ backgroundColor: bg, color: textMain }}
    >
      {/* Top Header + Controller-Selectable Genre Bookmarks */}
      <div style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}>
        <div
          className="flex items-center justify-between gap-4"
          style={{ height: `${Math.max(50, Math.round(h * 0.11))}px` }}
        >
          <div className="flex items-center gap-3 shrink-0">
            {mode === 'nso' ? (
              <UiKitNsoIcon size={30} highlighted={true} />
            ) : (
              <UiKitNewsIcon size={30} />
            )}
            <h1
              className="font-ud-bold tracking-tight"
              style={{ fontSize: `${Math.max(19, Math.round(h * 0.038))}px` }}
            >
              {mode === 'nso' ? 'Online' : 'News'}
            </h1>
          </div>

          <nav
            aria-label="Categories"
            data-testid="news-category-bar"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1"
          >
            {activeCategories.map((cat, idx) => {
              const active = category === cat.id;
              const isCatFocused = focusZone === 'cats' && focusedCatIdx === idx;
              const isFilled = active && focusZone === 'cats';
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`news-cat-${cat.id}`}
                  onClick={() => {
                    vibrateSoftToggle();
                    if (cat.id === 'location' && category === 'location') {
                      setShowCountryPicker((v) => !v);
                    } else {
                      setCategory(cat.id);
                      setFocusedCatIdx(idx);
                      setFocusZone('grid');
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-full whitespace-nowrap cursor-pointer focus:outline-none transition-all inline-flex items-center gap-1.5 ${
                    active ? 'font-ud-bold' : 'font-ud-semibold'
                  }`}
                  style={{
                    fontSize: `${Math.max(12, Math.round(h * 0.021))}px`,
                    backgroundColor: isFilled ? accentColor : cardBg,
                    color: isFilled ? '#FFFFFF' : textMain,
                    border: isCatFocused
                      ? `2.5px solid ${palette.dockRingColor}`
                      : active
                        ? `2.5px solid ${accentColor}`
                        : `1px solid ${divider}`,
                  }}
                >
                  {cat.id === 'location' && <Globe className="w-3.5 h-3.5" />}
                  <span>{cat.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              data-testid="news-tv-btn"
              onClick={() => void openNewsTvMode(pageItems[focusedIdx] ?? null)}
              className="px-3.5 py-1.5 rounded-full whitespace-nowrap cursor-pointer focus:outline-none text-xs font-ud-bold inline-flex items-center gap-1.5 text-white shrink-0 hover:opacity-90"
              style={{
                backgroundColor: '#E60012',
                border: '2px solid #FFFFFF',
              }}
              title={
                mode === 'nso'
                  ? 'Watch Official Nintendo YouTube TV (Left/Right change, A play/pause)'
                  : 'Watch Category News TV (Left/Right change, A play/pause)'
              }
            >
              <Tv className="w-3.5 h-3.5" />
              <span>TV</span>
            </button>
            {mode === 'news' && (
              <button
                type="button"
                data-testid="news-country-btn"
                onClick={() => setShowCountryPicker((v) => !v)}
                className="px-3 py-1.5 rounded-full whitespace-nowrap cursor-pointer focus:outline-none text-xs font-ud-bold inline-flex items-center gap-1 shrink-0"
                style={{
                  backgroundColor: showCountryPicker ? '#0EA5E9' : cardBg,
                  color: showCountryPicker ? '#FFFFFF' : textMain,
                  border: `1px solid ${divider}`,
                }}
                title="Change Country / Location News"
              >
                <span>Country</span>
              </button>
            )}
          </nav>
        </div>
        <div className="w-full h-px" style={{ backgroundColor: divider }} />
      </div>

      {/* Inline Country Selector Strip for Location-Based News */}
      {mode === 'news' && showCountryPicker && !activeArticle && (
        <div
          data-testid="news-country-picker"
          className="shrink-0 flex flex-wrap items-center gap-2 py-2.5 border-b"
          style={{
            paddingLeft: `${padX}px`,
            paddingRight: `${padX}px`,
            backgroundColor: isDark ? '#1D2028' : '#E5E7EB',
            borderColor: divider,
          }}
        >
          <span className="text-xs font-ud-bold opacity-80 flex items-center gap-1">
            <Globe className="w-3.5 h-3.5" />
            <span>Region:</span>
          </span>
          {PRESET_COUNTRIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => applyCountry(c)}
              className="px-2.5 py-1 rounded-full text-xs font-ud-semibold cursor-pointer"
              style={{
                backgroundColor: c.toLowerCase() === locationCountry.toLowerCase() ? accentColor : cardBg,
                color: c.toLowerCase() === locationCountry.toLowerCase() ? '#FFFFFF' : textMain,
                border: `1px solid ${divider}`,
              }}
            >
              {c}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyCountry(countryDraft);
            }}
            className="flex items-center gap-1.5 ml-auto"
          >
            <input
              type="text"
              value={countryDraft}
              onChange={(e) => setCountryDraft(e.target.value)}
              placeholder="Country name..."
              className="px-2.5 py-1 rounded-md text-xs border focus:outline-none select-text"
              style={{
                backgroundColor: cardBg,
                color: textMain,
                borderColor: divider,
                width: '150px',
              }}
            />
            <button
              type="submit"
              className="px-3 py-1 rounded-md text-xs font-ud-bold text-white cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => setShowCountryPicker(false)}
              className="p-1 rounded-md cursor-pointer opacity-70 hover:opacity-100"
              aria-label="Close country picker"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Main 2x2 Squared Cards Grid */}
      <div
        className="flex-1 flex flex-col justify-center min-h-0"
        style={{
          paddingLeft: `${padX}px`,
          paddingRight: `${padX}px`,
          paddingTop: `${Math.max(12, Math.round(h * 0.022))}px`,
          paddingBottom: `${Math.max(10, Math.round(h * 0.02))}px`,
        }}
      >
        {loading && pageItems.length === 0 ? (
          <div className="grid grid-cols-2 grid-rows-2 gap-4 h-full">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl"
                style={{ backgroundColor: cardBg, opacity: 0.75 }}
              />
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 text-sm opacity-70">
            <Newspaper className="w-8 h-8" />
            <span>No articles available in this feed right now.</span>
          </div>
        ) : (
          <div
            data-testid="news-2x2-grid"
            className="grid grid-cols-2 grid-rows-2 gap-4 h-full min-h-0"
          >
            {pageItems.map((item, idx) => {
              const isSelected = focusZone === 'grid' && focusedIdx === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`news-card-${idx}`}
                  onMouseEnter={() => {
                    setFocusZone('grid');
                    setFocusedIdx(idx);
                  }}
                  onClick={() => openStoryReader(item)}
                  className="relative flex flex-col overflow-hidden text-left cursor-pointer focus:outline-none transition-transform duration-150"
                  style={{
                    backgroundColor: cardBg,
                    borderRadius: '10px',
                    boxShadow: 'none',
                  }}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-30"
                      style={{
                        borderRadius: '10px',
                        border: `3.5px solid #E60012`,
                      }}
                    />
                  )}

                  <div
                    className="w-full h-1/2 overflow-hidden shrink-0 relative"
                    style={{
                      background: `linear-gradient(135deg, ${accentColor}38 0%, #1C2029 58%, #12151C 100%)`,
                    }}
                  >
                    {normalizeFeedImageUrl(item.imageUrl) && (
                      <img
                        src={toWebJpgProxyUrl(normalizeFeedImageUrl(item.imageUrl), 720) || normalizeFeedImageUrl(item.imageUrl)}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          const stage = img.dataset.fbStage || '0';
                          const directNorm = normalizeFeedImageUrl(item.imageUrl);
                          if (stage === '0' && directNorm && img.src !== directNorm) {
                            img.dataset.fbStage = '1';
                            img.src = directNorm;
                          } else {
                            img.style.display = 'none';
                          }
                        }}
                        className="w-full h-full object-cover block"
                      />
                    )}
                    <span
                      className="absolute top-2 left-2 px-2.5 py-0.5 rounded text-[11px] font-ud-bold text-white"
                      style={{ backgroundColor: 'rgba(0,0,0,0.72)' }}
                    >
                      {item.sourceName}
                    </span>
                    {item.videoUrl && (
                      <span
                        className="absolute top-2 right-2 px-2 py-0.5 rounded text-[11px] font-ud-bold text-white flex items-center gap-1"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Video</span>
                      </span>
                    )}
                  </div>

                  <div className="w-full h-1/2 px-4 py-2 flex flex-col justify-center gap-1 min-h-0">
                    <h3
                      className="font-ud-bold leading-tight line-clamp-2 tracking-tight"
                      style={{
                        fontSize: `${Math.max(20, Math.round(h * 0.041))}px`,
                        color: textMain,
                      }}
                    >
                      {mode === 'news' ? cleanNewsTvTitle(item.title) : item.title}
                    </h3>
                    <p
                      className="font-ud-regular leading-snug line-clamp-1"
                      style={{
                        fontSize: `${Math.max(13, Math.round(h * 0.023))}px`,
                        color: textMuted,
                      }}
                    >
                      {mode === 'nso' ? shortNsoPreview(item.summary) : shortNewsSummary(item.summary)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Controller Bar */}
      <footer style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}>
        <div className="w-full h-px" style={{ backgroundColor: divider }} />
        <div
          className="flex items-center justify-between"
          style={{ height: `${Math.max(42, Math.round(h * 0.088))}px` }}
        >
          <div className="flex items-center gap-4">
            <BottomControllerGlyph size={metrics.helpIconSize} color={textMain} />

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="news-prev-page"
                disabled={pageIdx <= 0}
                onClick={() => {
                  setPageIdx((p) => Math.max(0, p - 1));
                  setFocusedIdx(0);
                }}
                aria-label="Previous news page (L1)"
                className="flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer disabled:opacity-35 hover:bg-black/5"
              >
                <SwitchPdfIcon
                  button="L1"
                  size={20}
                  fillColor={textMain}
                  cutoutColor={bg}
                />
                <span className="text-xs font-ud-semibold">Prev</span>
              </button>
              <span
                data-testid="news-page-indicator"
                className="text-xs font-mono-tabular"
                style={{ color: textMuted }}
              >
                {pageIdx + 1} / {totalPages}
                {hasMoreFromServer ? '+' : ''}
              </span>
              <button
                type="button"
                data-testid="news-next-page"
                disabled={pageIdx + 1 >= totalPages && !hasMoreFromServer}
                onClick={goNextPage}
                aria-label="Next news page (R1)"
                className="flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer disabled:opacity-35 hover:bg-black/5"
              >
                <SwitchPdfIcon
                  button="R1"
                  size={20}
                  fillColor={textMain}
                  cutoutColor={bg}
                />
                <span className="text-xs font-ud-semibold">
                  {pageIdx + 1 >= totalPages && hasMoreFromServer ? 'Load More' : 'Next'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              data-testid="news-refresh-btn"
              onClick={() => fetchFeed(true, 1, false)}
              className="flex items-center gap-2 cursor-pointer hover:opacity-75"
            >
              <SwitchPdfIcon
                button="X"
                size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                fillColor={textMain}
                cutoutColor={bg}
              />
              <span
                className="font-ud-semibold flex items-center gap-1"
                style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 cursor-pointer hover:opacity-75"
            >
              <SwitchPdfIcon
                button="B"
                size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                fillColor={textMain}
                cutoutColor={bg}
              />
              <span
                className="font-ud-semibold"
                style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
              >
                Back
              </span>
            </button>

            {pageItems[focusedIdx] && (
              <button
                type="button"
                onClick={() => openStoryReader(pageItems[focusedIdx])}
                className="flex items-center gap-2 cursor-pointer hover:opacity-75"
              >
                <SwitchPdfIcon
                  button="A"
                  size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                  fillColor={textMain}
                  cutoutColor={bg}
                />
                <span
                  className="font-ud-semibold"
                  style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
                >
                  Open
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* FULLSCREEN News Reader: L/R prev/next story, X/Y text size, Simple Fullscreen Play Video */}
      {activeArticle && (
        <article
          data-testid="news-full-reader"
          className="absolute inset-0 z-50 flex flex-col overflow-hidden"
          style={{ backgroundColor: bg, color: textMain }}
        >
          {/* Unified Scroll Container: Hero Photo + Headline + Paragraphs + Inline Small Photos all scroll together */}
          <div
            ref={storyScrollRef}
            data-scroll-container="true"
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar"
          >
            {/* Top Photo Banner inside scroll container so scrolling moves photo + text smoothly */}
            <div
              data-testid="news-reader-hero"
              className="relative w-full overflow-hidden shrink-0"
              style={{
                height: `${Math.max(210, Math.round(h * 0.48))}px`,
                background: `linear-gradient(135deg, ${accentColor}44 0%, #191D26 55%, #0F1117 100%)`,
              }}
            >
              {resolvedHeroImage && (
                <img
                  key={resolvedHeroImage}
                  src={toWebJpgProxyUrl(resolvedHeroImage, 1440) || resolvedHeroImage}
                  alt={activeArticle.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    const stage = img.dataset.fbStage || '0';
                    if (stage === '0' && resolvedHeroImage && img.src !== resolvedHeroImage) {
                      img.dataset.fbStage = '1';
                      img.src = resolvedHeroImage;
                    } else {
                      img.style.display = 'none';
                    }
                  }}
                  className="w-full h-full object-cover block animate-news-ken-burns"
                />
              )}

              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 pointer-events-none"
                style={{
                  background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.78) 100%)',
                }}
              />

              <div className="absolute top-3.5 left-5 flex items-center gap-2.5">
                <span
                  className="px-3 py-1 rounded-full text-xs font-ud-bold text-white"
                  style={{ backgroundColor: '#E60012' }}
                >
                  {activeArticle.sourceName}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-ud-semibold bg-black/70 text-white">
                  {activeArticle.publishedAt}
                </span>
              </div>

              {hasGenuineVideo && (
                <button
                  type="button"
                  data-testid="news-play-video-fullscreen"
                  onClick={launchVideoFullscreen}
                  className="absolute bottom-4 right-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-ud-bold text-white cursor-pointer hover:scale-105 transition-transform shadow-lg focus:outline-none"
                  style={{ backgroundColor: '#E60012', fontSize: `${Math.max(13, Math.round(h * 0.024))}px` }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Video</span>
                </button>
              )}
            </div>

            {/* Complete Story Body + Inline Paragraph Photos */}
            <div
              style={{
                paddingLeft: `${padX * 1.15}px`,
                paddingRight: `${padX * 1.15}px`,
                paddingTop: '18px',
                paddingBottom: '22px',
              }}
            >
              <h2
                className="font-ud-bold leading-tight tracking-tight mb-3.5"
                style={{ fontSize: `${Math.round(Math.max(28, h * 0.056) * Math.min(1.25, readerTextScale))}px` }}
              >
                {activeArticle.title}
              </h2>

              {articleLoading && (
                <p className="text-xs font-ud-semibold mb-2.5" style={{ color: accentColor }}>
                  Loading complete story...
                </p>
              )}

              <div data-testid="news-story-paragraphs" className="space-y-3.5 pb-4">
                {finalStoryBlocks.map((blk, i) => (
                  <p
                    key={`p-${i}`}
                    className="font-ud-regular leading-relaxed"
                    style={{
                      fontSize: `${Math.round(Math.max(16, h * 0.029) * readerTextScale)}px`,
                      color: isDark ? '#E5E7EB' : '#23272F',
                    }}
                  >
                    {blk.content}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Reader Bottom Bar: Prev/Next Story (LB/RB), Text Size (X/Y), Play Video / Open, Back (B) */}
          <footer style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}>
            <div className="w-full h-px" style={{ backgroundColor: divider }} />
            <div
              className="flex items-center justify-between gap-4"
              style={{ height: `${Math.max(52, Math.round(h * 0.1))}px` }}
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-testid="news-open-browser"
                  onClick={() => handleOpenExternalUrl(activeArticle.url)}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl font-ud-bold text-white cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: '#E60012',
                    fontSize: `${Math.max(13, Math.round(h * 0.024))}px`,
                  }}
                >
                  <span>Open</span>
                  <ExternalLink className="w-4 h-4" />
                </button>

                {hasGenuineVideo && (
                  <button
                    type="button"
                    data-testid="news-play-video-in-app"
                    onClick={launchVideoFullscreen}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-ud-bold text-white cursor-pointer focus:outline-none hover:opacity-90"
                    style={{ backgroundColor: '#0EA5E9' }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Video</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="news-reader-prev"
                  onClick={() => switchArticleByDelta(-1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-ud-semibold cursor-pointer hover:opacity-80"
                  style={{ backgroundColor: cardBg, border: `1px solid ${divider}` }}
                >
                  <SwitchPdfIcon button="L1" size={16} fillColor={textMain} cutoutColor={cardBg} />
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  data-testid="news-reader-next"
                  onClick={() => switchArticleByDelta(1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-ud-semibold cursor-pointer hover:opacity-80"
                  style={{ backgroundColor: cardBg, border: `1px solid ${divider}` }}
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <SwitchPdfIcon button="R1" size={16} fillColor={textMain} cutoutColor={cardBg} />
                </button>
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  data-testid="news-reader-text-size"
                  onClick={cycleTextSize}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-ud-semibold cursor-pointer hover:opacity-80"
                  style={{ backgroundColor: cardBg, border: `1px solid ${divider}` }}
                >
                  <SwitchPdfIcon button="X" size={16} fillColor={textMain} cutoutColor={cardBg} />
                  <Type className="w-3.5 h-3.5" />
                  <span>{Math.round(readerTextScale * 100)}%</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="flex items-center gap-2 cursor-pointer hover:opacity-75"
                >
                  <SwitchPdfIcon
                    button="B"
                    size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                    fillColor={textMain}
                    cutoutColor={bg}
                  />
                  <span
                    className="font-ud-semibold"
                    style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
                  >
                    Back
                  </span>
                </button>
              </div>
            </div>
          </footer>

        </article>
      )}

      {/* Pure Edge-to-Edge Fullscreen TV Mode: Clear-to-Frosted Loading, Crisp Playing, 5s Clean Title + 10s ParadiseTV Logo Corner Overlay */}
      {tvMode && (
        <div
          data-testid="news-tv-fullscreen"
          onClick={toggleTvPlayPause}
          className="absolute inset-0 z-[70] bg-black overflow-hidden flex items-center justify-center"
        >
          {/* Ambient Clear-to-Frosted Backdrop */}
          {normalizeFeedImageUrl(activeTvItem?.imageUrl) && (
            <img
              src={normalizeFeedImageUrl(activeTvItem?.imageUrl)}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className={`absolute inset-0 w-full h-full object-cover scale-105 pointer-events-none transition-all duration-700 ${
                tvVideoReady && !tvFrosted && !tvStreamState.loading
                  ? 'blur-sm opacity-35'
                  : tvStreamState.loading || tvFrosted
                    ? 'blur-2xl opacity-75'
                    : 'blur-0 opacity-85'
              }`}
            />
          )}

          {tvStreamState.url ? (
            <video
              ref={tvVideoRef}
              key={tvStreamState.url}
              src={tvStreamState.url}
              autoPlay
              playsInline
              onPlaying={() => setTvVideoReady(true)}
              onCanPlay={() => setTvVideoReady(true)}
              onEnded={() => stepTvVideo(1)}
              className={`relative z-10 transition-all duration-500 ${
                tvVideoReady ? 'opacity-100' : 'opacity-0'
              } ${
                tvAspectMode === 2
                  ? 'aspect-square h-full max-w-full object-contain'
                  : tvAspectMode === 1
                    ? 'aspect-video w-full max-h-full object-contain'
                    : tvAspectMode === 3
                      ? 'w-full h-full object-cover'
                      : 'w-full h-full object-contain'
              }`}
            />
          ) : tvStreamState.embedUrl ? (
            <iframe
              ref={tvIframeRef}
              key={tvStreamState.embedUrl}
              src={tvStreamState.embedUrl}
              onLoad={() => {
                setTvVideoReady(true);
                tvIframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({ event: 'listening' }),
                  '*'
                );
              }}
              title={activeTvItem?.title || 'TV Broadcast'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className={`relative z-10 w-full h-full border-0 bg-transparent pointer-events-none transition-opacity duration-500 ${
                tvVideoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : null}

          {/* Smooth Frosted Glass Scrim While Switching / Loading (Zero Loading Cards) */}
          <div
            className={`absolute inset-0 z-20 pointer-events-none backdrop-blur-2xl bg-black/35 transition-opacity duration-700 flex items-center justify-center ${
              !tvVideoReady && (tvFrosted || tvStreamState.loading) ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {tvPaused && <Play className="w-12 h-12 text-white/80 fill-current" />}
          </div>

          {/* Dual Bottom-Left (Title) & Bottom-Right (ParadiseTV Logo) Radial Vignettes */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 z-[25] pointer-events-none transition-opacity duration-700 ${
              tvTitleOverlayVisible || tvLogoOverlayVisible ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(ellipse 72% 64% at 0% 100%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.52) 38%, rgba(0,0,0,0.16) 60%, rgba(0,0,0,0) 84%), radial-gradient(ellipse 64% 58% at 100% 100%, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 38%, rgba(0,0,0,0.16) 60%, rgba(0,0,0,0) 84%)',
            }}
          />

          {/* Bottom-Left Lower-Third: Clean Title + Small Year/Meta */}
          <div
            data-testid="news-tv-lower-third"
            className={`absolute left-7 ${tvControlsOpen ? 'bottom-20' : 'bottom-6'} z-[25] pointer-events-none flex flex-col justify-end items-start max-w-[62%] transition-all duration-300`}
          >
            <div
              className={`transition-all duration-700 ease-out overflow-hidden ${
                tvTitleOverlayVisible && activeTvItem
                  ? 'opacity-100 translate-y-0 max-h-36'
                  : 'opacity-0 translate-y-2 max-h-0'
              }`}
            >
              {activeTvItem && (() => {
                const feedEntry = items.find((it) => it.id === activeTvItem.id);
                const rawYearMatch = feedEntry?.publishedAt?.match(/\b(19\d{2}|20\d{2})\b/)?.[1];
                const { title: parsedMediaTitle, year: parsedYear } = formatCleanMediaTitle(
                  cleanNewsTvTitle(activeTvItem.title),
                  rawYearMatch
                );
                const cleanTitle = cleanNewsTvTitle(parsedMediaTitle || activeTvItem.title);
                const displayMeta = mode === 'news' ? 'Today' : parsedYear || rawYearMatch || '';
                return (
                  <>
                    <h2 className="font-ud-bold text-white text-2xl sm:text-3xl leading-tight tracking-tight line-clamp-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                      {cleanTitle}
                    </h2>
                    {displayMeta && (
                      <div className="mt-0.5 text-xs font-ud-medium text-white/80 tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                        {displayMeta}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Bottom-Right Corner: ParadiseTV Logo PNG */}
          <div
            className={`absolute right-7 ${tvControlsOpen ? 'bottom-20' : 'bottom-6'} z-[25] pointer-events-none flex items-end justify-end transition-all duration-300`}
          >
            <img
              data-testid="paradise-tv-logo"
              src="/assets/paradise-tv-logo.png"
              alt="ParadiseTV"
              className={`object-contain select-none drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] transition-all duration-700 ease-out ${
                tvLogoOverlayVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
              }`}
              style={{ height: `${Math.max(66, Math.round(h * 0.135))}px` }}
            />
          </div>

          {/* Toggleable D-Pad Channel/Playback Bar (Down/Up reveals, Left/Right selects) */}
          {tvControlsOpen && (
            <div
              onClick={(ev) => ev.stopPropagation()}
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-white shadow-2xl"
            >
              {[
                { label: 'Prev', icon: <ChevronLeft className="w-4 h-4" />, onClick: () => stepTvVideo(-1) },
                {
                  label: tvPaused ? 'Play' : 'Pause',
                  icon: tvPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />,
                  onClick: toggleTvPlayPause,
                },
                { label: 'Next', icon: <ChevronRight className="w-4 h-4" />, onClick: () => stepTvVideo(1) },
                {
                  label: ['Fit', '16:9', '4:3', 'Fill'][tvAspectMode] || 'Fit',
                  icon: <Maximize2 className="w-3.5 h-3.5" />,
                  onClick: () => setTvAspectMode((m) => (m + 1) % 4),
                },
              ].map((btn, idx) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => {
                    revealTvControls();
                    setTvFocusedControl(idx);
                    btn.onClick();
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-ud-semibold cursor-pointer transition-all ${
                    tvFocusedControl === idx
                      ? 'bg-[#E60012] text-white scale-105'
                      : 'bg-white/10 text-gray-200 hover:bg-white/20'
                  }`}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Article Reader Embedded Video Fullscreen */}
      {!tvMode && playingVideoFullscreen && activeArticle && (
        <div
          data-testid="news-video-fullscreen"
          className="absolute inset-0 z-[70] bg-black flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-2.5 bg-[#08090D]/95 border-b border-white/10 text-white shrink-0">
            <span className="font-ud-bold text-sm truncate pr-4">{activeArticle.title}</span>
            <button
              type="button"
              data-testid="news-video-exit"
              onClick={() => setPlayingVideoFullscreen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#E60012] hover:bg-red-600 text-xs font-ud-bold cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit (B)</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black">
            {tvStreamState.loading ? (
              <div className="flex flex-col items-center gap-2 text-white/80">
                <RefreshCw className="w-7 h-7 animate-spin text-[#E60012]" />
                <span className="text-xs font-ud-semibold">Loading story video...</span>
              </div>
            ) : tvStreamState.url ? (
              <HlsVideoPlayer
                src={tvStreamState.url}
                kind={tvStreamState.kind}
                autoPlay
                muted={false}
                loop={false}
                nintendoLowerThird
                aspectMode={tvAspectMode}
                onCycleAspect={() => setTvAspectMode((m) => (m + 1) % 4)}
                onPrevVideo={() => switchArticleByDelta(-1)}
                onNextVideo={() => switchArticleByDelta(1)}
                poster={resolvedHeroImage}
                className="w-full h-full object-contain bg-black"
              />
            ) : (tvStreamState.embedUrl || youtubeEmbedVideo || otherEmbedVideo) ? (
              <iframe
                src={tvStreamState.embedUrl || youtubeEmbedVideo || otherEmbedVideo}
                title={activeArticle.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0 bg-black"
              />
            ) : (
              <img
                src={resolvedHeroImage}
                alt={activeArticle.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
