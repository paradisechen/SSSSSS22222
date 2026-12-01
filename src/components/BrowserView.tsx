import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FastForward,
  Film,
  Flame,
  Heart,
  Layers,
  LayoutGrid,
  Maximize,
  Minimize,
  Pause,
  Play,
  Plus,
  RectangleHorizontal,
  Rewind,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Star,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AdaptivePalette,
  CustomNetflixSource,
  FamelackCountrySummary,
  LaMovieMediaItem,
  LiveTvChannelItem,
  SubtitleTrackItem,
} from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { ESHOP_ALPHABET_LETTERS, stepAlphabetLetter } from '../utils/eshopHelpers';
import { filterAndRankMediaByQuery, cleanMediaGenres } from '../utils/moviedeckParser';
import { filterAndPaginateLaMovieCatalog, formatCleanMediaTitle, LAMOVIE_FALLBACK_ITEMS } from '../utils/lamovieParser';
import { formatProviderDisplayName } from '../utils/fanpelisParser';
import {
  ANIME_GENRE_FILTERS,
  isPopularLiveChannel,
  isPpvLiveChannel,
  LIVE_TV_GENRES,
  sortLiveTvChannels,
} from '../utils/watchedParser';
import { cache } from '../utils/cache';
import { vibrateAppLaunch, vibrateSoftBump, vibrateSoftToggle } from '../utils/haptics';
import { BottomControllerGlyph } from './BottomControllerGlyph';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { SwitchKeyboardModal } from './SwitchKeyboardModal';
import { HlsVideoPlayer } from './HlsVideoPlayer';
import { UiKitBrowserIcon } from './UiKitIcons';

interface BrowserViewProps {
  initialUrl?: string;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  downloadsLocation?: string;
  onFullscreenPlaybackChange?: (playing: boolean) => void;
  onClose: () => void;
}

type NetflixTab =
  | 'forMe'
  | 'all'
  | 'favorites'
  | 'history'
  | 'downloads'
  | 'movies'
  | 'series'
  | 'anime'
  | 'liveTv'
  | 'estrenos'
  | 'tendencias'
  | 'categories'
  | 'search';
type DetailFocusZone =
  | 'preview'
  | 'fullscreen'
  | 'favorite'
  | 'download'
  | 'seemore';
type AspectMode = 'bg-top-bottom' | 'black-bars' | 'cover-fill' | 'bg-sides' | 'painting-frame';
type AudioLangPref = 'es' | 'en';
type CcMode = 'off' | 'en' | 'es';

function countryCodeToFlag(code: string): string {
  const clean = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '🌍';
  return String.fromCodePoint(
    0x1f1e6 + (clean.charCodeAt(0) - 65),
    0x1f1e6 + (clean.charCodeAt(1) - 65)
  );
}

function splitMediaTitleLines(raw: string): { mainLine: string; subLine: string | null } {
  const clean = String(raw || '').trim();
  if (!clean) return { mainLine: '', subLine: null };
  const sepMatch = clean.match(/^(.+?)(?::\s+|[\s]+[-–—][\s]+)(.+)$/);
  if (sepMatch && sepMatch[1].trim().length >= 3 && sepMatch[2].trim().length >= 2) {
    return { mainLine: sepMatch[1].trim(), subLine: sepMatch[2].trim() };
  }
  return { mainLine: clean, subLine: null };
}

interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

function parseVttTimestamp(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    return (Number(parts[0]) || 0) * 3600 + (Number(parts[1]) || 0) * 60 + (Number(parts[2]) || 0);
  }
  if (parts.length === 2) {
    return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
  }
  return Number(parts[0]) || 0;
}

function parseVttCues(vttText: string): SubtitleCue[] {
  const normalized = String(vttText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  for (const blk of blocks) {
    const lines = blk.split('\n').map((l) => l.trimEnd()).filter(Boolean);
    if (lines.length === 0) continue;
    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx < 0) continue;
    const timingLine = lines[timingIdx];
    const [startRaw, endRawPart] = timingLine.split('-->');
    if (!startRaw || !endRawPart) continue;
    const endRaw = endRawPart.trim().split(/\s+/)[0] || '';
    const start = parseVttTimestamp(startRaw);
    const end = parseVttTimestamp(endRaw);
    const text = lines
      .slice(timingIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (text && Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      cues.push({ start, end, text });
    }
  }
  return cues;
}

const FAVORITES_STORAGE_KEY = 'skyline2_netflix_favorites_v2';
const HISTORY_STORAGE_KEY = 'skyline2_netflix_continue_v1';
const PROGRESS_STORAGE_KEY = 'skyline2_netflix_progress_v1';
const DOWNLOADS_STORAGE_KEY = 'skyline2_netflix_downloads_v1';
const CUSTOM_SOURCES_STORAGE_KEY = 'skyline2_netflix_custom_sources_v1';
const ASPECT_STORAGE_KEY = 'skyline2_netflix_aspect_v4';
const LIVE_ASPECT_STORAGE_KEY = 'skyline2_live_aspect_mode_v3';
const AUDIO_LANG_STORAGE_KEY = 'skyline2_netflix_audio_lang_v1';
const NAV_STORAGE_KEY = 'skyline2_netflix_nav_state_v1';
const LAST_LIVE_CHANNEL_STORAGE_KEY = 'skyline2_netflix_last_live_channel_v1';
const LIVE_RECENT_STORAGE_KEY = 'skyline2_netflix_live_recent_v1';
const LIVE_FAVORITES_STORAGE_KEY = 'skyline2_netflix_live_favorites_v1';
const HLS_QUALITY_CAP_KEY = 'skyline2_hls_max_height_v1';

function readStringArrayStorage(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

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

function detectBlackBarUniformCropScale(videoEl: HTMLVideoElement | null): number {
  if (!videoEl || videoEl.videoWidth < 160 || videoEl.videoHeight < 90 || videoEl.readyState < 2) {
    return 1;
  }
  try {
    const w = 64;
    const h = 36;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 1;
    ctx.drawImage(videoEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const isRowDark = (y: number) => {
      for (let x = 4; x < w - 4; x += 2) {
        const idx = (y * w + x) * 4;
        if (data[idx] > 20 || data[idx + 1] > 20 || data[idx + 2] > 20) return false;
      }
      return true;
    };
    const isColDark = (x: number) => {
      for (let y = 3; y < h - 3; y += 2) {
        const idx = (y * w + x) * 4;
        if (data[idx] > 20 || data[idx + 1] > 20 || data[idx + 2] > 20) return false;
      }
      return true;
    };
    let topBar = 0;
    while (topBar < Math.floor(h * 0.25) && isRowDark(topBar)) topBar += 1;
    let botBar = 0;
    while (botBar < Math.floor(h * 0.25) && isRowDark(h - 1 - botBar)) botBar += 1;
    let leftBar = 0;
    while (leftBar < Math.floor(w * 0.25) && isColDark(leftBar)) leftBar += 1;
    let rightBar = 0;
    while (rightBar < Math.floor(w * 0.25) && isColDark(w - 1 - rightBar)) rightBar += 1;

    const vSym = topBar >= 2 && botBar >= 2 && Math.abs(topBar - botBar) <= 2;
    const hSym = leftBar >= 3 && rightBar >= 3 && Math.abs(leftBar - rightBar) <= 2;
    const vFrac = vSym ? (topBar + botBar) / h : 0;
    const hFrac = hSym ? (leftBar + rightBar) / w : 0;
    const maxCrop = Math.max(vFrac, hFrac);
    if (maxCrop >= 0.08 && maxCrop <= 0.36) {
      return Number(Math.min(1.42, 1 / (1 - maxCrop) + 0.01).toFixed(3));
    }
  } catch {
    // Ignore CORS taint or canvas restrictions cleanly
  }
  return 1;
}

function getHlsLevelCapIndex(
  levels: Array<{ height?: number }>,
  savedMaxH: number
): number {
  if (!Array.isArray(levels) || levels.length === 0 || savedMaxH <= 0) return -1;
  for (let i = levels.length - 1; i >= 0; i--) {
    const h = Number(levels[i]?.height || 0);
    if (h > 0 && h <= savedMaxH) return i;
  }
  return -1;
}

function isSlowNetworkConnection(): boolean {
  const conn = (navigator as unknown as {
    connection?: { downlink?: number; effectiveType?: string; saveData?: boolean };
  }).connection;
  const downlink = Number(conn?.downlink || 0);
  const eff = String(conn?.effectiveType || '').toLowerCase();
  return (
    Boolean(conn?.saveData) ||
    eff === '2g' ||
    eff === 'slow-2g' ||
    eff === '3g' ||
    (downlink > 0 && downlink < 4)
  );
}

interface MediaPlaybackProgress {
  timeSec: number;
  durationSec?: number;
  season?: number;
  episodeId?: number;
  episodeLabel?: string;
  updatedAt: number;
}

function loadPlaybackProgressMap(): Record<string, MediaPlaybackProgress> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, MediaPlaybackProgress>;
  } catch {
    return {};
  }
}

interface SavedNetflixNavState {
  activeTab: NetflixTab;
  activeGenre: string;
  activeLetter: string;
  committedQuery: string;
  page: number;
  focusedIdx: number;
  carouselPairIdx: number;
  gridCols: 4 | 3 | 2;
  focusZone: 'search' | 'tabs' | 'genres' | 'grid' | 'alphabet';
}

function loadSavedNetflixNav(): SavedNetflixNavState | null {
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedNetflixNavState> & { activeTab?: string };
    if (!parsed || typeof parsed !== 'object') return null;
    const rawTab: string | undefined = parsed.activeTab;
    const safeTab: NetflixTab =
      rawTab && rawTab !== 'continue'
        ? (rawTab as NetflixTab)
        : 'forMe';
    return {
      activeTab: safeTab,
      activeGenre: typeof parsed.activeGenre === 'string' ? parsed.activeGenre : 'all',
      activeLetter: safeTab === 'favorites' ? 'All' : typeof parsed.activeLetter === 'string' ? parsed.activeLetter : 'All',
      committedQuery: typeof parsed.committedQuery === 'string' ? parsed.committedQuery : '',
      page: safeTab === 'favorites' ? 1 : Math.max(1, Number(parsed.page || 1) || 1),
      focusedIdx: safeTab === 'favorites' ? 0 : Math.max(0, Number(parsed.focusedIdx || 0) || 0),
      carouselPairIdx: safeTab === 'favorites' ? 0 : Math.max(0, Number(parsed.carouselPairIdx || 0) || 0),
      gridCols: parsed.gridCols === 4 || parsed.gridCols === 3 || parsed.gridCols === 2 ? parsed.gridCols : 3,
      focusZone:
        parsed.focusZone === 'search' || parsed.focusZone === 'tabs' || parsed.focusZone === 'genres' || parsed.focusZone === 'alphabet'
          ? parsed.focusZone
          : 'grid',
    };
  } catch {
    return null;
  }
}

function loadCustomSources(): CustomNetflixSource[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SOURCES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s) => s && typeof s.id === 'string' && typeof s.url === 'string' && Array.isArray(s.items)
    ) as CustomNetflixSource[];
  } catch {
    return [];
  }
}

interface DownloadedMediaItem extends LaMovieMediaItem {
  downloadedAt: string;
  savedPath: string;
  sizeLabel: string;
  streamUrl?: string;
}

const GENRE_FILTERS = [
  { id: 'all', label: 'Todo' },
  { id: 'sources', label: 'Sources' },
  { id: 'acción', label: 'Acción' },
  { id: 'aventura', label: 'Aventura' },
  { id: 'animación', label: 'Animación' },
  { id: 'comedia', label: 'Comedia' },
  { id: 'drama', label: 'Drama' },
  { id: 'terror', label: 'Terror' },
  { id: 'ciencia ficción', label: 'Sci-Fi' },
  { id: 'fantasía', label: 'Fantasía' },
  { id: 'romance', label: 'Romance' },
  { id: 'suspenso', label: 'Suspense' },
  { id: 'crimen', label: 'Crimen' },
  { id: 'documental', label: 'Documental' },
];

const MEDIA_SOURCE_OPTIONS = [
  { id: 'all', label: 'All Sources' },
  { id: 'uniquestream', label: 'UniqueStream' },
  { id: 'ramoflix', label: 'RamoFlix' },
  { id: 'dacify', label: 'Dacify' },
  { id: 'lamovie', label: 'LaMovie' },
  { id: 'fanpelis', label: 'Fanpelis' },
  { id: 'watched', label: 'Watched.cx' },
  { id: 'flicx', label: 'Fli.cx' },
  { id: 'bingebang', label: 'BingeBang' },
  { id: 'levidia', label: 'Levidia' },
  { id: 'tonitrus', label: 'Tonitrus' },
  { id: 'bingy', label: 'Bingy' },
  { id: 'streamingunity', label: 'StreamingUnity' },
];

const NETFLIX_TABS: { id: NetflixTab; label: string; iconOnly?: boolean }[] = [
  { id: 'forMe', label: 'For Me', iconOnly: true },
  { id: 'all', label: 'All', iconOnly: true },
  { id: 'movies', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
  { id: 'liveTv', label: 'Live TV' },
  { id: 'estrenos', label: 'Estrenos' },
  { id: 'tendencias', label: 'Tendencias' },
  { id: 'categories', label: 'Categorías' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'history', label: 'History' },
  { id: 'downloads', label: 'Downloads' },
];

interface EpisodeItem {
  _id: number;
  title: string;
  overview?: string;
}

interface EmbedSource {
  url: string;
  server?: string;
  quality?: string;
  language?: string;
}

function formatPlayerTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function loadSavedMediaList(key: string): LaMovieMediaItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string');
  } catch {
    return [];
  }
}

function loadDownloadsList(): DownloadedMediaItem[] {
  try {
    const raw = localStorage.getItem(DOWNLOADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string');
  } catch {
    return [];
  }
}

export function BrowserView({
  palette,
  metrics,
  downloadsLocation = '/storage/emulated/0/Download/ParadiseTV',
  onFullscreenPlaybackChange,
  onClose,
}: BrowserViewProps) {
  const initialNav = useMemo(() => loadSavedNetflixNav(), []);
  const [activeTab, setActiveTab] = useState<NetflixTab>(() => initialNav?.activeTab ?? 'forMe');
  const [activeGenre, setActiveGenre] = useState<string>(() => initialNav?.activeGenre ?? 'all');
  const [activeLetter, setActiveLetter] = useState<string>(() => initialNav?.activeLetter ?? 'All');
  const [searchDraft, setSearchDraft] = useState<string>(() => initialNav?.committedQuery ?? '');
  const [committedQuery, setCommittedQuery] = useState<string>(() => initialNav?.committedQuery ?? '');
  const [searchKeyboardOpen, setSearchKeyboardOpen] = useState<boolean>(false);
  const [items, setItems] = useState<LaMovieMediaItem[]>(LAMOVIE_FALLBACK_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [page, setPage] = useState<number>(() => initialNav?.page ?? 1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(LAMOVIE_FALLBACK_ITEMS.length);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [focusZone, setFocusZone] = useState<'search' | 'tabs' | 'genres' | 'grid' | 'alphabet'>(() => initialNav?.focusZone ?? 'grid');
  const [focusedIdx, setFocusedIdx] = useState<number>(() => initialNav?.focusedIdx ?? 0);
  const [gridCols, setGridCols] = useState<4 | 3 | 2>(() => initialNav?.gridCols ?? 3);
  const pageSize = gridCols === 4 ? 16 : gridCols === 3 ? 9 : 2;
  const [carouselPairIdx, setCarouselPairIdx] = useState<number>(() => initialNav?.carouselPairIdx ?? 0);
  const [headerHovered, setHeaderHovered] = useState<boolean>(false);
  const [headerControlIdx, setHeaderControlIdx] = useState<0 | 1 | 2 | 3>(0);

  const [favorites, setFavorites] = useState<LaMovieMediaItem[]>(() =>
    loadSavedMediaList(FAVORITES_STORAGE_KEY)
  );
  const [recentHistory, setRecentHistory] = useState<LaMovieMediaItem[]>(() =>
    loadSavedMediaList(HISTORY_STORAGE_KEY)
  );
  const [progressMap, setProgressMap] = useState<Record<string, MediaPlaybackProgress>>(() =>
    loadPlaybackProgressMap()
  );
  const [downloads, setDownloads] = useState<DownloadedMediaItem[]>(() => loadDownloadsList());
  const [customSources, setCustomSources] = useState<CustomNetflixSource[]>(() => loadCustomSources());
  const [customSourceKeyboardOpen, setCustomSourceKeyboardOpen] = useState<boolean>(false);
  const [customSourceParsing, setCustomSourceParsing] = useState<boolean>(false);
  const [customSourceNotice, setCustomSourceNotice] = useState<string | null>(null);
  const [deleteSourceConfirm, setDeleteSourceConfirm] = useState<{
    source: CustomNetflixSource;
    choice: 'yes' | 'no';
  } | null>(null);
  const [selectedItem, setSelectedItem] = useState<LaMovieMediaItem | null>(null);
  const [detailLogoUrl, setDetailLogoUrl] = useState<string>('');
  const [detailActors, setDetailActors] = useState<string[]>([]);
  const [detailSeasonDetails, setDetailSeasonDetails] = useState<Array<{ seasonNumber: number; name: string }>>([]);
  const [detailUpNextMovie, setDetailUpNextMovie] = useState<LaMovieMediaItem['upNextMovie'] | null>(null);
  const [activeAnimeGenre, setActiveAnimeGenre] = useState<string>('all');
  const [activeMediaSource, setActiveMediaSource] = useState<string>('all');
  const [activeLiveGenre, setActiveLiveGenre] = useState<string>('all');
  const [liveChannelsAll, setLiveChannelsAll] = useState<LiveTvChannelItem[]>([]);
  const [liveChannelsLoading, setLiveChannelsLoading] = useState<boolean>(false);
  const liveFetchAttemptedRef = useRef<boolean>(false);
  const [famelackCountries, setFamelackCountries] = useState<FamelackCountrySummary[]>([]);
  const [countriesLoading, setCountriesLoading] = useState<boolean>(false);
  const [selectedLiveCountry, setSelectedLiveCountry] = useState<FamelackCountrySummary | null>(null);
  const [countryChannels, setCountryChannels] = useState<LiveTvChannelItem[]>([]);
  const [countryChannelsLoading, setCountryChannelsLoading] = useState<boolean>(false);
  const [recentLiveIds, setRecentLiveIds] = useState<string[]>(() =>
    readStringArrayStorage(LIVE_RECENT_STORAGE_KEY)
  );
  const [liveFavoriteIds, setLiveFavoriteIds] = useState<string[]>(() =>
    readStringArrayStorage(LIVE_FAVORITES_STORAGE_KEY)
  );
  const [liveEpgMap, setLiveEpgMap] = useState<
    Record<string, { programTitle: string; programDescription: string; timeRange: string; posterUrl: string }>
  >({});
  const [brokenLiveLogoIds, setBrokenLiveLogoIds] = useState<Record<string, boolean>>({});
  const [liveTvNeedsAuth, setLiveTvNeedsAuth] = useState<boolean>(false);
  const [watchedAuthEmail, setWatchedAuthEmail] = useState<string>('');
  const [watchedAuthPassword, setWatchedAuthPassword] = useState<string>('');
  const [watchedAuthBusy, setWatchedAuthBusy] = useState<boolean>(false);
  const [watchedAuthError, setWatchedAuthError] = useState<string | null>(null);
  const [liveTvFullscreenOpen, setLiveTvFullscreenOpen] = useState<boolean>(false);
  const [activeLiveChannel, setActiveLiveChannel] = useState<LiveTvChannelItem | null>(null);
  const [liveChannelReady, setLiveChannelReady] = useState<boolean>(false);
  const [liveZapTransition, setLiveZapTransition] = useState<boolean>(false);
  const [liveBannerVisible, setLiveBannerVisible] = useState<boolean>(true);
  const [liveControlsVisible, setLiveControlsVisible] = useState<boolean>(false);
  const [liveControlIdx, setLiveControlIdx] = useState<0 | 1 | 2 | 3>(1);
  const [previewStream, setPreviewStream] = useState<{
    url: string;
    kind: 'hls' | 'mp4' | 'youtube';
    youtubeId?: string;
  } | null>(null);
  const [previewVideoReady, setPreviewVideoReady] = useState<boolean>(false);
  const [previewMuted, setPreviewMuted] = useState<boolean>(false);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(true);
  const [descExpanded, setDescExpanded] = useState<boolean>(false);
  const [seriesSelectionConfirmed, setSeriesSelectionConfirmed] = useState<boolean>(true);
  const [resumePromptState, setResumePromptState] = useState<{
    item: LaMovieMediaItem;
    timeSec: number;
    season?: number;
    episodeId?: number;
    episodeLabel?: string;
    choice: 'yes' | 'no';
  } | null>(null);
  const [playEmbedUrl, setPlayEmbedUrl] = useState<string>('');
  const [seasons, setSeasons] = useState<number[]>([1]);
  const [currentSeason, setCurrentSeason] = useState<number>(1);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [activeEpisodeId, setActiveEpisodeId] = useState<number | null>(null);
  const [embeds, setEmbeds] = useState<EmbedSource[]>([]);
  const [selectedEmbedIdx, setSelectedEmbedIdx] = useState<number>(0);
  const [audioLang, setAudioLang] = useState<AudioLangPref>(() => {
    try {
      const saved = localStorage.getItem(AUDIO_LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'es') return saved;
    } catch {
      // ignore storage errors
    }
    return 'es';
  });
  const [ccMode, setCcMode] = useState<CcMode>('off');
  const [subtitles, setSubtitles] = useState<SubtitleTrackItem[]>([]);
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailFocusZone, setDetailFocusZone] = useState<DetailFocusZone>('fullscreen');
  const [fullscreenPlayerOpen, setFullscreenPlayerOpen] = useState<boolean>(false);
  const [fsPlaying, setFsPlaying] = useState<boolean>(true);
  const [fsCurrentTime, setFsCurrentTime] = useState<number>(0);
  const [fsDuration, setFsDuration] = useState<number>(0);
  const [fsAspectMode, setFsAspectMode] = useState<AspectMode>(() => {
    try {
      const saved = localStorage.getItem(ASPECT_STORAGE_KEY);
      if (
        saved === 'cover-fill' ||
        saved === 'bg-top-bottom' ||
        saved === 'black-bars' ||
        saved === 'bg-sides' ||
        saved === 'painting-frame'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'cover-fill';
  });
  const [liveAspectMode, setLiveAspectMode] = useState<AspectMode>(() => {
    try {
      const saved = localStorage.getItem(LIVE_ASPECT_STORAGE_KEY);
      if (
        saved === 'cover-fill' ||
        saved === 'bg-top-bottom' ||
        saved === 'black-bars' ||
        saved === 'bg-sides' ||
        saved === 'painting-frame'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'cover-fill';
  });
  const [fsCoverCropScale, setFsCoverCropScale] = useState<number>(1);
  const [liveCoverCropScale, setLiveCoverCropScale] = useState<number>(1);
  const [fsControlsVisible, setFsControlsVisible] = useState<boolean>(false);
  const [fsFocusedControl, setFsFocusedControl] = useState<'prevEp' | 'rw' | 'playPause' | 'ff' | 'nextEp' | 'cc' | 'aspect'>('playPause');
  const [fsVideoReady, setFsVideoReady] = useState<boolean>(false);
  const [fsBlackMerge, setFsBlackMerge] = useState<boolean>(false);
  const [liveBlackMerge, setLiveBlackMerge] = useState<boolean>(false);
  const [fsBackdropStage, setFsBackdropStage] = useState<'clear' | 'frosted' | 'playing'>('clear');
  const [fsTitleOverlayVisible, setFsTitleOverlayVisible] = useState<boolean>(false);
  const [fsLogoOverlayVisible, setFsLogoOverlayVisible] = useState<boolean>(false);
  const [fsOverlayFrostedIn, setFsOverlayFrostedIn] = useState<boolean>(false);
  const [frostedTransition, setFrostedTransition] = useState<boolean>(false);
  const [resolvedStream, setResolvedStream] = useState<{
    loading: boolean;
    kind: 'hls' | 'mp4' | 'iframe';
    url: string;
    fallbackEmbedUrl: string;
  } | null>(null);
  const [seasonMenuOpen, setSeasonMenuOpen] = useState<boolean>(false);
  const [seasonOptionIdx, setSeasonOptionIdx] = useState<number>(0);
  const [episodeMenuOpen, setEpisodeMenuOpen] = useState<boolean>(false);
  const [episodeOptionIdx, setEpisodeOptionIdx] = useState<number>(0);
  const [seriesPickerStep, setSeriesPickerStep] = useState<'closed' | 'season' | 'episode'>('closed');
  const [seriesPickerMounted, setSeriesPickerMounted] = useState<boolean>(false);
  const [seriesPickerOpenAnim, setSeriesPickerOpenAnim] = useState<boolean>(false);
  const [scrubDirection, setScrubDirection] = useState<-1 | 0 | 1>(0);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const hlsVideoRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveBannerTimerRef = useRef<number | null>(null);
  const liveOsdTimerRef = useRef<number | null>(null);
  const liveZapTimerRef = useRef<number | null>(null);
  const liveSkipTimerRef = useRef<number | null>(null);
  const liveZapPoolRef = useRef<LiveTvChannelItem[]>([]);
  const liveZapCursorRef = useRef<number>(0);
  const liveSkipCountRef = useRef<number>(0);
  const brokenLiveIdsRef = useRef<Set<string>>(new Set());
  const lastZapDirectionRef = useRef<-1 | 1>(1);
  const liveZapModeRef = useRef<'sequential' | 'random'>('sequential');
  const liveProbeCacheRef = useRef<Map<string, { ok: boolean; ts: number }>>(new Map());
  const preverifiedNextIdRef = useRef<string>('');
  const previewYtIframeRef = useRef<HTMLIFrameElement | null>(null);
  const fsIframeRef = useRef<HTMLIFrameElement | null>(null);
  const fsOsdTimerRef = useRef<number | null>(null);
  const fsTitleTimerRef = useRef<number | null>(null);
  const fsLogoTimerRef = useRef<number | null>(null);
  const frostedTimerRef = useRef<number | null>(null);
  const fsMergeTimerRef = useRef<number | null>(null);
  const liveMergeTimerRef = useRef<number | null>(null);
  const iframeReadyTimerRef = useRef<number | null>(null);
  const scrubTimerRef = useRef<number | null>(null);
  const previewVolumeTimerRef = useRef<number | null>(null);
  const lastProgressSaveMsRef = useRef<number>(0);
  const lastFsTimeSecRef = useRef<number>(-1);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const upNextAdvancedIdRef = useRef<string>('');
  const reqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);
  const seasonReqIdRef = useRef(0);
  const episodeReqIdRef = useRef(0);
  const seriesPickerStepRef = useRef<'closed' | 'season' | 'episode'>('closed');
  seriesPickerStepRef.current = seriesPickerStep;
  const pendingFocusIdxRef = useRef<number | null>(null);
  const navMemoryRef = useRef<
    Record<string, { page: number; letter: string; focusedIdx: number; carouselPairIdx: number }>
  >({});

  const failedEmbedUrlsRef = useRef<Set<string>>(new Set());
  const consecutiveTitleSkipCountRef = useRef<number>(0);
  const hlsProgressTimestampRef = useRef<number>(0);
  const liveProgressTimestampRef = useRef<number>(0);
  const countriesFetchInFlightRef = useRef<boolean>(false);
  const epSwitchingRef = useRef<boolean>(false);
  const liveSessionSeqRef = useRef<number>(0);
  const liveAutoSkipDoneSeqRef = useRef<number>(-1);
  const fsTitleDismissedKeyRef = useRef<string>('');

  useEffect(() => {
    onFullscreenPlaybackChange?.(fullscreenPlayerOpen || liveTvFullscreenOpen);
    return () => {
      onFullscreenPlaybackChange?.(false);
    };
  }, [fullscreenPlayerOpen, liveTvFullscreenOpen, onFullscreenPlaybackChange]);

  const switchSectionWithMemory = useCallback(
    (nextTab: NetflixTab, nextGenre = activeGenre, nextFocus: 'tabs' | 'genres' | 'grid' = 'grid') => {
      vibrateSoftToggle();
      const curKey = `${activeTab}::${activeTab === 'categories' ? activeGenre : ''}`;
      navMemoryRef.current[curKey] = {
        page,
        letter: activeLetter,
        focusedIdx,
        carouselPairIdx,
      };
      const targetKey = `${nextTab}::${nextTab === 'categories' ? nextGenre : ''}`;
      const restored = nextTab === 'favorites' ? undefined : navMemoryRef.current[targetKey];
      setActiveTab(nextTab);
      if (nextTab !== 'search') {
        setCommittedQuery('');
        setSearchDraft('');
      }
      if (nextTab === 'categories') setActiveGenre(nextGenre);
      if (nextTab === 'favorites') {
        // Favorites always begins on Page 1
        setPage(1);
        setActiveLetter('All');
        pendingFocusIdxRef.current = 0;
        setFocusedIdx(0);
        setCarouselPairIdx(0);
      } else if (restored) {
        setPage(restored.page);
        setActiveLetter(restored.letter);
        pendingFocusIdxRef.current = restored.focusedIdx;
        setFocusedIdx(restored.focusedIdx);
        setCarouselPairIdx(restored.carouselPairIdx);
      } else {
        setPage(1);
        setActiveLetter('All');
        pendingFocusIdxRef.current = 0;
        setFocusedIdx(0);
        setCarouselPairIdx(0);
      }
      setSelectedItem(null);
      setFullscreenPlayerOpen(false);
      setFocusZone(nextFocus);
    },
    [activeGenre, activeLetter, activeTab, carouselPairIdx, focusedIdx, page]
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(
        NAV_STORAGE_KEY,
        JSON.stringify({
          activeTab,
          activeGenre,
          activeLetter,
          committedQuery,
          page,
          focusedIdx,
          carouselPairIdx,
          gridCols,
          focusZone,
        } satisfies SavedNetflixNavState)
      );
    } catch {
      // ignore storage errors
    }
  }, [activeGenre, activeLetter, activeTab, carouselPairIdx, committedQuery, focusZone, focusedIdx, gridCols, page]);

  useEffect(() => {
    try {
      localStorage.setItem(ASPECT_STORAGE_KEY, fsAspectMode);
    } catch {
      // ignore storage errors
    }
  }, [fsAspectMode]);

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_ASPECT_STORAGE_KEY, liveAspectMode);
    } catch {
      // ignore storage errors
    }
  }, [liveAspectMode]);

  useEffect(() => {
    if (!fullscreenPlayerOpen || fsAspectMode !== 'cover-fill') {
      setFsCoverCropScale(1);
      return;
    }
    const sc = detectBlackBarUniformCropScale(hlsVideoRef.current);
    if (sc > 1) setFsCoverCropScale(sc);
  }, [fsAspectMode, fullscreenPlayerOpen]);

  useEffect(() => {
    if (!liveTvFullscreenOpen || liveAspectMode !== 'cover-fill') {
      setLiveCoverCropScale(1);
      return;
    }
    const sc = detectBlackBarUniformCropScale(liveVideoRef.current);
    if (sc > 1) setLiveCoverCropScale(sc);
  }, [liveAspectMode, liveTvFullscreenOpen]);

  useEffect(() => {
    return () => {
      if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
      if (fsTitleTimerRef.current) window.clearTimeout(fsTitleTimerRef.current);
      if (fsLogoTimerRef.current) window.clearTimeout(fsLogoTimerRef.current);
      if (frostedTimerRef.current) window.clearTimeout(frostedTimerRef.current);
      if (fsMergeTimerRef.current) window.clearTimeout(fsMergeTimerRef.current);
      if (liveMergeTimerRef.current) window.clearTimeout(liveMergeTimerRef.current);
      if (iframeReadyTimerRef.current) window.clearTimeout(iframeReadyTimerRef.current);
      if (liveBannerTimerRef.current) window.clearTimeout(liveBannerTimerRef.current);
      if (liveOsdTimerRef.current) window.clearTimeout(liveOsdTimerRef.current);
      if (liveZapTimerRef.current) window.clearTimeout(liveZapTimerRef.current);
      if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
      if (previewVolumeTimerRef.current) window.clearInterval(previewVolumeTimerRef.current);
    };
  }, []);

  const showFsOverlayImmediate = useCallback(() => {
    setFsTitleOverlayVisible(true);
    setFsLogoOverlayVisible(true);
    setFsOverlayFrostedIn(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFsOverlayFrostedIn(true);
      });
    });
    if (fsTitleTimerRef.current) window.clearTimeout(fsTitleTimerRef.current);
    if (fsLogoTimerRef.current) window.clearTimeout(fsLogoTimerRef.current);
  }, []);

  const triggerFsTitleOverlay = useCallback(() => {
    setFsTitleOverlayVisible(true);
    setFsLogoOverlayVisible(true);
    setFsOverlayFrostedIn(true);
    if (fsTitleTimerRef.current) window.clearTimeout(fsTitleTimerRef.current);
    if (fsLogoTimerRef.current) window.clearTimeout(fsLogoTimerRef.current);
    fsTitleTimerRef.current = window.setTimeout(() => {
      setFsTitleOverlayVisible(false);
    }, 5000);
    // ParadiseTV watermark logo remains visible in corner throughout playback
  }, []);

  // Re-reveal title/series/year + ParadiseTV logo every 15 minutes during playback so it feels live
  useEffect(() => {
    if (!fullscreenPlayerOpen || !fsPlaying) return;
    const liveInterval = window.setInterval(() => {
      triggerFsTitleOverlay();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(liveInterval);
  }, [fullscreenPlayerOpen, fsPlaying, triggerFsTitleOverlay]);

  const beginClearToFrostedBackdrop = useCallback(() => {
    if (fsMergeTimerRef.current) window.clearTimeout(fsMergeTimerRef.current);
    if (iframeReadyTimerRef.current) window.clearTimeout(iframeReadyTimerRef.current);
    setFsVideoReady(false);
    setFsBlackMerge(false);
    setFsBackdropStage('clear');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFsBackdropStage((cur) => (cur === 'playing' ? 'playing' : 'frosted'));
      });
    });
  }, []);

  const revealFullscreenVideo = useCallback(() => {
    if (fsVideoReady) return;
    setFsBlackMerge(true);
    if (fsMergeTimerRef.current) window.clearTimeout(fsMergeTimerRef.current);
    fsMergeTimerRef.current = window.setTimeout(() => {
      setFsVideoReady(true);
      setFsBackdropStage('playing');
    }, 280);
  }, [fsVideoReady]);

  const revealLiveChannel = useCallback(() => {
    if (liveChannelReady) return;
    setLiveBlackMerge(true);
    if (liveMergeTimerRef.current) window.clearTimeout(liveMergeTimerRef.current);
    liveMergeTimerRef.current = window.setTimeout(() => {
      setLiveChannelReady(true);
    }, 170);
  }, [liveChannelReady]);

  const triggerFrostedTransition = useCallback((durationMs = 700) => {
    setFrostedTransition(true);
    if (frostedTimerRef.current) window.clearTimeout(frostedTimerRef.current);
    frostedTimerRef.current = window.setTimeout(() => {
      setFrostedTransition(false);
    }, durationMs);
  }, []);

  const cycleGridZoom = useCallback(() => {
    vibrateSoftToggle();
    setGridCols((prev) => (prev === 4 ? 3 : prev === 3 ? 2 : 4));
    setCarouselPairIdx(0);
    setPage(1);
    setFocusedIdx(0);
  }, []);

  const cycleAspectMode = useCallback(() => {
    vibrateSoftToggle();
    setFsCoverCropScale(1);
    setFsAspectMode((prev) =>
      prev === 'cover-fill'
        ? 'bg-top-bottom'
        : prev === 'bg-top-bottom'
          ? 'black-bars'
          : prev === 'black-bars'
            ? 'bg-sides'
            : prev === 'bg-sides'
              ? 'painting-frame'
              : 'cover-fill'
    );
  }, []);

  const cycleLiveAspectMode = useCallback(() => {
    vibrateSoftToggle();
    setLiveCoverCropScale(1);
    setLiveAspectMode((prev) =>
      prev === 'cover-fill'
        ? 'bg-top-bottom'
        : prev === 'bg-top-bottom'
          ? 'black-bars'
          : prev === 'black-bars'
            ? 'bg-sides'
            : prev === 'bg-sides'
              ? 'painting-frame'
              : 'cover-fill'
    );
  }, []);

  const cycleCcMode = useCallback(() => {
    vibrateSoftToggle();
    setCcMode((prev) => (prev === 'off' ? 'en' : prev === 'en' ? 'es' : 'off'));
  }, []);

  const selectAudioLanguage = useCallback(
    (lang: AudioLangPref) => {
      vibrateSoftToggle();
      setAudioLang(lang);
      try {
        localStorage.setItem(AUDIO_LANG_STORAGE_KEY, lang);
      } catch {
        // ignore storage errors
      }
      const hls = hlsInstanceRef.current;
      if (hls && Array.isArray(hls.audioTracks) && hls.audioTracks.length > 1) {
        const idx = hls.audioTracks.findIndex((tr) => {
          const l = `${tr.lang || ''} ${tr.name || ''}`.toLowerCase();
          return lang === 'es' ? /\b(es|spa|lat|cast)/i.test(l) : /\b(en|eng|orig)/i.test(l);
        });
        if (idx >= 0) hls.audioTrack = idx;
      }
      if (embeds.length > 1) {
        const matchIdx = embeds.findIndex((e) => {
          const meta = `${e.language || ''} ${e.server || ''}`.toLowerCase();
          return lang === 'es'
            ? /es|lat|spa|cast|lamovie|fanpelis/i.test(meta)
            : /en|eng|sub|flicx|levidia|watched/i.test(meta);
        });
        if (matchIdx >= 0 && embeds[matchIdx]?.url && embeds[matchIdx].url !== playEmbedUrl) {
          setSelectedEmbedIdx(matchIdx);
          setPlayEmbedUrl(embeds[matchIdx].url);
          if (fullscreenPlayerOpen) {
            setFsVideoReady(false);
          }
        }
      }
    },
    [embeds, fullscreenPlayerOpen, playEmbedUrl]
  );

  const bumpFsOsd = useCallback(() => {
    setFsControlsVisible(true);
    if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
    fsOsdTimerRef.current = window.setTimeout(() => {
      setFsControlsVisible(false);
    }, 3000);
  }, []);

  const fetchCatalog = useCallback(
    async (
      tab: NetflixTab,
      genre: string,
      letter: string,
      q: string,
      pageNum: number,
      curPageSize: number,
      sourceFilter = 'all'
    ) => {
      const reqId = ++reqIdRef.current;
      if (tab === 'favorites') {
        const pagedFavs = filterAndPaginateLaMovieCatalog(favorites, {
          letter,
          q,
          page: pageNum,
          pageSize: curPageSize,
        });
        setItems(pagedFavs.items);
        setTotalPages(pagedFavs.totalPages);
        setTotalCount(pagedFavs.totalCount);
        setHasMore(pagedFavs.page < pagedFavs.totalPages);
        setLoading(false);
        setFocusedIdx((cur) => Math.min(cur, Math.max(0, pagedFavs.items.length - 1)));
        return;
      }

      if (tab === 'history') {
        const pagedHist = filterAndPaginateLaMovieCatalog(recentHistory, {
          letter,
          q,
          page: pageNum,
          pageSize: curPageSize,
        });
        setItems(pagedHist.items);
        setTotalPages(pagedHist.totalPages);
        setTotalCount(pagedHist.totalCount);
        setHasMore(pagedHist.page < pagedHist.totalPages);
        setLoading(false);
        setFocusedIdx((cur) => Math.min(cur, Math.max(0, pagedHist.items.length - 1)));
        return;
      }

      if (tab === 'downloads') {
        const pagedDl = filterAndPaginateLaMovieCatalog(downloads, {
          letter,
          q,
          page: pageNum,
          pageSize: curPageSize,
        });
        setItems(pagedDl.items);
        setTotalPages(pagedDl.totalPages);
        setTotalCount(pagedDl.totalCount);
        setHasMore(pagedDl.page < pagedDl.totalPages);
        setLoading(false);
        setFocusedIdx((cur) => Math.min(cur, Math.max(0, pagedDl.items.length - 1)));
        return;
      }

      if (tab === 'liveTv') {
        setLoading(false);
        setFocusedIdx(0);
        return;
      }

      if (tab === 'anime') {
        const animeGenre = genre && genre !== 'all' ? genre : activeAnimeGenre;
        const aniCacheKey = `netflix_anime_v2_${animeGenre}_${letter}_${q.toLowerCase()}_p${pageNum}_ps${curPageSize}`;
        const cachedAnime = cache.get<{
          items: LaMovieMediaItem[];
          totalPages: number;
          totalCount: number;
          hasMore: boolean;
        }>(aniCacheKey);
        if (cachedAnime && cachedAnime.items.length > 0) {
          setItems(cachedAnime.items);
          setTotalPages(cachedAnime.totalPages);
          setTotalCount(cachedAnime.totalCount);
          setHasMore(cachedAnime.hasMore);
          setLoading(false);
          setFocusedIdx((cur) => Math.min(cur, Math.max(0, cachedAnime.items.length - 1)));
          return;
        }
        setLoading(true);
        try {
          const spA = new URLSearchParams();
          spA.set('page', String(pageNum));
          spA.set('limit', String(curPageSize));
          if (animeGenre && animeGenre !== 'all') spA.set('genre', animeGenre);
          if (q.trim()) spA.set('q', q.trim());
          const aJson = await fetch(`/api/watched/anime?${spA.toString()}`).then((r) => r.json());
          if (reqId !== reqIdRef.current) return;
          let aniItems = Array.isArray(aJson.items) ? (aJson.items as LaMovieMediaItem[]) : [];
          if (letter && letter !== 'All') {
            aniItems = filterAndPaginateLaMovieCatalog(aniItems, { letter, page: 1, pageSize: curPageSize }).items;
          }
          const tpA = Math.max(1, Number(aJson.totalPages || 1));
          const tcA = Number(aJson.totalCount ?? aniItems.length);
          const hmA = Boolean(aJson.hasMore);
          if (aniItems.length > 0) {
            cache.set(aniCacheKey, { items: aniItems, totalPages: tpA, totalCount: tcA, hasMore: hmA }, 10 * 60 * 1000);
          }
          setItems(aniItems);
          setTotalPages(tpA);
          setTotalCount(tcA);
          setHasMore(hmA);
        } catch {
          if (reqId === reqIdRef.current) setItems([]);
        } finally {
          if (reqId === reqIdRef.current) setLoading(false);
        }
        return;
      }

      const customItemsAll = customSources.flatMap((src) => src.items || []);
      const customSig = customSources.map((s) => s.id).join(',');
      const effectiveSource = genre === 'sources' || sourceFilter !== 'all' ? sourceFilter : 'all';
      const effectiveGenre = genre === 'sources' ? 'all' : genre;
      const catCacheKey = `netflix_cat_v3_${tab}_${effectiveGenre}_${effectiveSource}_${letter}_${q.toLowerCase()}_p${pageNum}_ps${curPageSize}_cs${customSig}`;
      const cachedPage = cache.get<{
        items: LaMovieMediaItem[];
        totalPages: number;
        totalCount: number;
        hasMore: boolean;
      }>(catCacheKey);
      if (cachedPage && cachedPage.items.length > 0) {
        setItems(cachedPage.items);
        setTotalPages(cachedPage.totalPages);
        setTotalCount(cachedPage.totalCount);
        setHasMore(cachedPage.hasMore);
        setLoading(false);
        setFocusedIdx((cur) => Math.min(cur, Math.max(0, cachedPage.items.length - 1)));
        return;
      }

      setLoading(true);
      try {
        if (tab === 'search' && q.trim()) {
          const spSearch = new URLSearchParams();
          spSearch.set('section', 'search');
          spSearch.set('q', q.trim());
          spSearch.set('limit', String(curPageSize));
          spSearch.set('page', String(pageNum));
          if (effectiveGenre && effectiveGenre !== 'all') spSearch.set('genre', effectiveGenre);
          if (effectiveSource && effectiveSource !== 'all') spSearch.set('source', effectiveSource);
          const lmRes = await fetch(`/api/lamovie/catalog?${spSearch.toString()}`)
            .then((r) => r.json())
            .catch(() => ({ items: [] }));
          if (reqId !== reqIdRef.current) return;
          const lmItems = Array.isArray(lmRes.items) ? (lmRes.items as LaMovieMediaItem[]) : [];
          const customMatched = pageNum === 1 ? filterAndRankMediaByQuery(customItemsAll, q.trim()) : [];
          const merged = [...customMatched, ...lmItems];
          const ranked = filterAndRankMediaByQuery(merged, q.trim());
          setItems(ranked.length > 0 ? ranked : merged);
          setTotalPages(Math.max(1, Number(lmRes.totalPages || 1)));
          setTotalCount(Number(lmRes.totalCount ?? lmItems.length) + customMatched.length);
          setHasMore(Boolean(lmRes.hasMore));
        } else {
          // Combined LaMovie + Fanpelis + UniqueStream + RamoFlix + Watched + Tonitrus + Bingy + StreamingUnity + Custom catalog
          const lmSection = tab === 'categories' || tab === 'forMe' || tab === 'all' ? 'all' : tab;
          const spLm = new URLSearchParams();
          spLm.set('section', lmSection);
          spLm.set('page', String(pageNum));
          spLm.set('limit', String(curPageSize));
          spLm.set('letter', letter);
          if (effectiveGenre && effectiveGenre !== 'all') spLm.set('genre', effectiveGenre);
          if (effectiveSource && effectiveSource !== 'all') spLm.set('source', effectiveSource);
          if (q.trim()) spLm.set('q', q.trim());

          const lmJson = await fetch(`/api/lamovie/catalog?${spLm.toString()}`)
            .then((r) => r.json())
            .catch(() => ({ items: [], totalPages: 1, totalCount: 0, hasMore: false }));
          if (reqId !== reqIdRef.current) return;

          let nextItems = Array.isArray(lmJson.items) ? (lmJson.items as LaMovieMediaItem[]) : [];
          if (pageNum === 1 && customItemsAll.length > 0 && (tab === 'all' || tab === 'forMe' || tab === 'movies' || tab === 'series')) {
            const tabScopedCustom =
              tab === 'movies'
                ? customItemsAll.filter((it) => it.mediaType === 'movies')
                : tab === 'series'
                  ? customItemsAll.filter((it) => it.mediaType === 'tvshows')
                  : customItemsAll;
            const filteredCustom = filterAndPaginateLaMovieCatalog(tabScopedCustom, {
              letter,
              genre,
              q,
              page: 1,
              pageSize: curPageSize,
            }).items;
            if (filteredCustom.length > 0) {
              const seenIds = new Set(filteredCustom.map((x) => x.id));
              nextItems = [...filteredCustom, ...nextItems.filter((x) => !seenIds.has(x.id))].slice(0, curPageSize);
            }
          }
          if (tab === 'forMe' && (favorites.length > 0 || recentHistory.length > 0) && nextItems.length > 1) {
            const prefWeights = new Map<string, number>();
            for (const sItem of [...favorites, ...recentHistory]) {
              for (const g of sItem.genres || []) {
                const gk = String(g || '').trim().toLowerCase();
                if (gk.length >= 3 && gk !== 'películas' && gk !== 'series') {
                  prefWeights.set(gk, (prefWeights.get(gk) || 0) + 1);
                }
              }
            }
            if (prefWeights.size > 0) {
              nextItems = [...nextItems]
                .map((it, idx) => {
                  let score = 0;
                  for (const g of it.genres || []) {
                    const gk = String(g || '').trim().toLowerCase();
                    if (prefWeights.has(gk)) score += prefWeights.get(gk) || 0;
                  }
                  return { it, score, idx };
                })
                .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
                .map((x) => x.it);
            }
          }
          const tp = Math.max(1, Number(lmJson.totalPages || 1));
          const tc = Number(lmJson.totalCount ?? nextItems.length);
          const hm = Boolean(lmJson.hasMore);

          if (nextItems.length > 0 && tab !== 'forMe') {
            cache.set(catCacheKey, { items: nextItems, totalPages: tp, totalCount: tc || nextItems.length, hasMore: hm }, 10 * 60 * 1000);
            // Silently prefetch adjacent pages (page + 1, page + 2) so Next/Prev flips are instantaneous
            const prefetchOffsets = [1, 2];
            for (const off of prefetchOffsets) {
              const nextPg = pageNum + off;
              if (nextPg > tp || nextPg > 500) break;
              const nextCacheKey = `netflix_cat_v3_${tab}_${effectiveGenre}_${effectiveSource}_${letter}_${q.toLowerCase()}_p${nextPg}_ps${curPageSize}_cs${customSig}`;
              if (cache.get(nextCacheKey)) continue;
              const spNext = new URLSearchParams(spLm);
              spNext.set('page', String(nextPg));
              void fetch(`/api/lamovie/catalog?${spNext.toString()}`)
                .then((r) => (r.ok ? r.json() : null))
                .then((nj: { items?: LaMovieMediaItem[]; totalPages?: number; totalCount?: number; hasMore?: boolean } | null) => {
                  if (!nj || !Array.isArray(nj.items) || nj.items.length === 0) return;
                  cache.set(
                    nextCacheKey,
                    {
                      items: nj.items,
                      totalPages: Math.max(1, Number(nj.totalPages || tp)),
                      totalCount: Number(nj.totalCount ?? tc),
                      hasMore: Boolean(nj.hasMore),
                    },
                    10 * 60 * 1000
                  );
                })
                .catch(() => {});
            }
          }
          setItems(nextItems);
          setTotalPages(tp);
          setTotalCount(tc || nextItems.length);
          setHasMore(hm);
        }
      } catch {
        if (reqId === reqIdRef.current) {
          const fb = filterAndPaginateLaMovieCatalog([...customItemsAll, ...LAMOVIE_FALLBACK_ITEMS], {
            letter,
            genre,
            page: pageNum,
            pageSize: curPageSize,
          });
          setItems(fb.items);
          setTotalPages(fb.totalPages);
          setTotalCount(fb.totalCount);
          setHasMore(false);
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setItems((curItems) => {
            const desired = pendingFocusIdxRef.current;
            pendingFocusIdxRef.current = null;
            if (desired !== null && curItems.length > 0) {
              setFocusedIdx(Math.min(curItems.length - 1, Math.max(0, desired)));
            } else {
              setFocusedIdx((curIdx) => Math.min(curIdx, Math.max(0, curItems.length - 1)));
            }
            setCarouselPairIdx((curPair) =>
              curItems.length > 0 ? Math.min(curPair, Math.max(0, curItems.length - 1)) : 0
            );
            return curItems;
          });
        }
      }
    },
    [activeAnimeGenre, customSources, downloads, favorites, recentHistory]
  );

  useEffect(() => {
    fetchCatalog(activeTab, activeGenre, activeLetter, committedQuery, page, pageSize, activeMediaSource);
  }, [activeTab, activeAnimeGenre, activeGenre, activeLetter, activeMediaSource, committedQuery, page, pageSize, fetchCatalog]);

  const fetchLiveChannels = useCallback(async (forceRefresh = false): Promise<LiveTvChannelItem[]> => {
    liveFetchAttemptedRef.current = true;
    setLiveChannelsLoading(true);
    try {
      const res = await fetch(`/api/watched/live${forceRefresh ? '?refresh=1' : ''}`);
      const json = (await res.json()) as {
        items?: LiveTvChannelItem[];
        needsAuth?: boolean;
      };
      const chs = Array.isArray(json.items) ? json.items : [];
      setLiveChannelsAll(chs);
      setLiveTvNeedsAuth(Boolean(json.needsAuth));
      return chs;
    } catch {
      return [];
    } finally {
      setLiveChannelsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'search' && committedQuery.trim() && liveChannelsAll.length === 0 && !liveFetchAttemptedRef.current) {
      void fetchLiveChannels(false);
    }
    if (activeTab !== 'liveTv') {
      if (activeTab !== 'search') liveFetchAttemptedRef.current = false;
      return;
    }
    if (liveChannelsAll.length === 0 && !liveFetchAttemptedRef.current) {
      void fetchLiveChannels(false);
    }
  }, [activeTab, committedQuery, fetchLiveChannels, liveChannelsAll.length]);

  const fetchLiveCountriesList = useCallback(async () => {
    if (countriesFetchInFlightRef.current) return;
    countriesFetchInFlightRef.current = true;
    setCountriesLoading(true);
    try {
      const r = await fetch('/api/watched/famelack/countries');
      const d = (r.ok ? await r.json() : { countries: [] }) as { countries?: FamelackCountrySummary[] };
      if (Array.isArray(d.countries) && d.countries.length > 0) {
        setFamelackCountries(d.countries);
      }
    } catch {
      // ignore transient errors; retry button remains available
    } finally {
      countriesFetchInFlightRef.current = false;
      setCountriesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'liveTv') return;
    if (famelackCountries.length > 0) return;
    void fetchLiveCountriesList();
  }, [activeLiveGenre, activeTab, famelackCountries.length, fetchLiveCountriesList]);

  const openLiveCountry = useCallback(async (country: FamelackCountrySummary) => {
    vibrateSoftToggle();
    setSelectedLiveCountry(country);
    setCountryChannels([]);
    setCountryChannelsLoading(true);
    setPage(1);
    setFocusedIdx(0);
    setCarouselPairIdx(0);
    setFocusZone('grid');
    try {
      const res = await fetch(
        `/api/watched/famelack/channels?code=${encodeURIComponent(country.code)}&country=${encodeURIComponent(country.country)}`
      );
      const data = (await res.json()) as { items?: LiveTvChannelItem[] };
      setCountryChannels(Array.isArray(data.items) ? data.items : []);
    } catch {
      setCountryChannels([]);
    } finally {
      setCountryChannelsLoading(false);
    }
  }, []);

  const liveFavSet = useMemo(() => new Set(liveFavoriteIds), [liveFavoriteIds]);

  const toggleLiveFavorite = useCallback((ch: LiveTvChannelItem) => {
    vibrateSoftToggle();
    setLiveFavoriteIds((prev) => {
      const exists = prev.includes(ch.id);
      const next = exists ? prev.filter((id) => id !== ch.id) : [ch.id, ...prev];
      try {
        localStorage.setItem(LIVE_FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const filteredCountries = useMemo(() => {
    let list = famelackCountries;
    if (committedQuery.trim()) {
      const ql = committedQuery.trim().toLowerCase();
      list = list.filter((c) => c.country.toLowerCase().includes(ql) || c.code.toLowerCase().includes(ql));
    }
    if (activeLetter && activeLetter !== 'All') {
      list = list.filter((c) => {
        const ch = (c.country || '').trim().charAt(0).toUpperCase();
        if (activeLetter === '#') return !/^[A-Z]$/.test(ch);
        return ch === activeLetter;
      });
    }
    return list;
  }, [activeLetter, committedQuery, famelackCountries]);

  const isSelectingLiveCountry = activeTab === 'liveTv' && activeLiveGenre === 'countries' && !selectedLiveCountry;

  const filteredLiveChannels = useMemo(() => {
    let list =
      activeLiveGenre === 'countries' && selectedLiveCountry ? countryChannels : liveChannelsAll;
    if (activeLiveGenre && activeLiveGenre !== 'all' && activeLiveGenre !== 'countries' && activeLiveGenre !== 'sources') {
      const gl = activeLiveGenre.toLowerCase();
      if (gl === 'favorites') {
        list = list.filter((c) => liveFavSet.has(c.id));
      } else if (gl === 'popular') {
        list = list.filter((c) => isPopularLiveChannel(c));
      } else if (gl === 'ppv') {
        list = list.filter((c) => Boolean(c.isPpvEvent) || isPpvLiveChannel(c));
      } else {
        list = list.filter((c) => c.genre.toLowerCase() === gl);
      }
    }
    if (committedQuery.trim()) {
      const ql = committedQuery.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(ql) ||
          (c.subtitle || '').toLowerCase().includes(ql) ||
          (c.genre || '').toLowerCase().includes(ql) ||
          (c.countryName || '').toLowerCase().includes(ql) ||
          (c.sourceLabel || '').toLowerCase().includes(ql)
      );
    }
    if (activeLetter && activeLetter !== 'All') {
      list = list.filter((c) => {
        const ch = (c.title || '').trim().charAt(0).toUpperCase();
        if (activeLetter === '#') return !/^[A-Z]$/.test(ch);
        return ch === activeLetter;
      });
    }
    return sortLiveTvChannels(list, recentLiveIds);
  }, [activeLetter, activeLiveGenre, committedQuery, countryChannels, liveChannelsAll, liveFavSet, recentLiveIds, selectedLiveCountry]);

  const liveChannelsGroupedBySource = useMemo(() => {
    if (activeLiveGenre !== 'sources') return [];
    const groups = new Map<string, LiveTvChannelItem[]>();
    for (const ch of filteredLiveChannels) {
      const label =
        ch.sourceLabel ||
        (ch.sourceProvider === 'daddylive'
          ? 'DaddyLive'
          : ch.sourceProvider === 'iptvweb'
            ? 'IPTV-Web'
            : ch.sourceProvider === 'famelack'
              ? 'Famelack'
              : ch.sourceProvider === 'watched'
                ? 'Watched.cx'
                : 'Public IPTV');
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label)!.push(ch);
    }
    return Array.from(groups.entries()).map(([label, channels]) => ({ label, channels }));
  }, [activeLiveGenre, filteredLiveChannels]);

  const matchedLiveSearchItems = useMemo(() => {
    const q = committedQuery.trim().toLowerCase();
    if (!q || liveChannelsAll.length === 0) return { mediaItems: [] as LaMovieMediaItem[], channelMap: new Map<string, LiveTvChannelItem>() };
    const matches = liveChannelsAll
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          (c.genre || '').toLowerCase().includes(q) ||
          (c.countryName || '').toLowerCase().includes(q) ||
          (c.epgTitle || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
    const channelMap = new Map<string, LiveTvChannelItem>();
    const mediaItems: LaMovieMediaItem[] = matches.map((ch) => {
      const sid = `live-search-${ch.id}`;
      channelMap.set(sid, ch);
      return {
        id: sid,
        postId: 0,
        slug: ch.id,
        title: ch.title,
        mediaType: 'movies',
        posterUrl: ch.logoUrl || ch.epgPosterUrl || ch.backdropUrl || '',
        backdropUrl: ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl || '',
        rawPosterUrl: ch.logoUrl || ch.epgPosterUrl || ch.backdropUrl || '',
        rawBackdropUrl: ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl || '',
        overview: ch.epgTitle || ch.subtitle || 'Live TV Channel',
        genres: [ch.genre || 'Live TV'],
        pageUrl: ch.streamUrl,
        trailerUrl: ch.proxyHlsUrl || ch.streamUrl,
        sourceProvider: 'watched',
        sourceLabel: ch.countryName ? `Live · ${ch.countryName}` : 'Live TV',
        channel: '__live_channel__',
      };
    });
    return { mediaItems, channelMap };
  }, [committedQuery, liveChannelsAll]);

  const displayedMediaItems = useMemo(() => {
    if (activeTab === 'search' && committedQuery.trim() && page === 1 && matchedLiveSearchItems.mediaItems.length > 0) {
      return [...items, ...matchedLiveSearchItems.mediaItems].slice(0, Math.max(pageSize, items.length + matchedLiveSearchItems.mediaItems.length));
    }
    return items;
  }, [activeTab, committedQuery, items, matchedLiveSearchItems.mediaItems, page, pageSize]);

  const liveTotalPages = useMemo(
    () =>
      isSelectingLiveCountry
        ? Math.max(1, Math.ceil(filteredCountries.length / pageSize))
        : Math.max(1, Math.ceil(filteredLiveChannels.length / pageSize)),
    [filteredCountries.length, filteredLiveChannels.length, isSelectingLiveCountry, pageSize]
  );

  const pagedCountries = useMemo(
    () => filteredCountries.slice((page - 1) * pageSize, page * pageSize),
    [filteredCountries, page, pageSize]
  );

  const pagedLiveChannels = useMemo(
    () => filteredLiveChannels.slice((page - 1) * pageSize, page * pageSize),
    [filteredLiveChannels, page, pageSize]
  );

  const showLiveChannelBanner = useCallback(() => {
    setLiveBannerVisible(true);
    if (liveBannerTimerRef.current) window.clearTimeout(liveBannerTimerRef.current);
    liveBannerTimerRef.current = window.setTimeout(() => {
      setLiveBannerVisible(false);
    }, 3800);
  }, []);

  const bumpLiveOsd = useCallback(() => {
    setLiveBannerVisible(true);
    setLiveControlsVisible(true);
    if (liveBannerTimerRef.current) window.clearTimeout(liveBannerTimerRef.current);
    if (liveOsdTimerRef.current) window.clearTimeout(liveOsdTimerRef.current);
    liveOsdTimerRef.current = window.setTimeout(() => {
      setLiveControlsVisible(false);
      setLiveBannerVisible(false);
    }, 4500);
  }, []);

  const fetchChannelLiveEpg = useCallback((ch: LiveTvChannelItem) => {
    const qUrl = `/api/watched/epg?title=${encodeURIComponent(ch.title)}${
      ch.epgTitle ? `&epgTitle=${encodeURIComponent(ch.epgTitle)}` : ''
    }`;
    fetch(qUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            ok?: boolean;
            programTitle?: string;
            programDescription?: string;
            timeRange?: string;
            posterUrl?: string;
          } | null
        ) => {
          if (!d || (!d.programTitle && !d.posterUrl)) return;
          setLiveEpgMap((prev) => ({
            ...prev,
            [ch.id]: {
              programTitle: d.programTitle || ch.epgTitle || '',
              programDescription: d.programDescription || ch.epgDescription || '',
              timeRange: d.timeRange || ch.epgTimeRange || '',
              posterUrl: d.posterUrl || ch.epgPosterUrl || '',
            },
          }));
        }
      )
      .catch(() => {});
  }, []);

  const buildRandomizedLivePool = useCallback(
    (anchorChannel: LiveTvChannelItem, sourceList: LiveTvChannelItem[]): LiveTvChannelItem[] => {
      const seen = new Set<string>([anchorChannel.id]);
      const rest: LiveTvChannelItem[] = [];
      for (const item of sourceList) {
        if (!item || !item.id || seen.has(item.id) || brokenLiveIdsRef.current.has(item.id)) continue;
        seen.add(item.id);
        rest.push(item);
      }
      if (rest.length <= 2 && liveChannelsAll.length > 2) {
        for (const item of liveChannelsAll) {
          if (!item || !item.id || seen.has(item.id) || brokenLiveIdsRef.current.has(item.id)) continue;
          seen.add(item.id);
          rest.push(item);
        }
      }
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      return [anchorChannel, ...rest];
    },
    [liveChannelsAll]
  );

  const openLiveChannelFullscreen = useCallback(
    (
      ch: LiveTvChannelItem,
      fastZap = false,
      customPool?: LiveTvChannelItem[],
      modeOverride?: 'sequential' | 'random'
    ) => {
      liveSessionSeqRef.current += 1;
      if (liveMergeTimerRef.current) window.clearTimeout(liveMergeTimerRef.current);
      if (fastZap) vibrateSoftToggle();
      else {
        vibrateAppLaunch();
        liveSkipCountRef.current = 0;
        const nextMode: 'sequential' | 'random' = modeOverride ?? 'sequential';
        liveZapModeRef.current = nextMode;
        const baseCandidate =
          customPool && customPool.length > 0
            ? customPool
            : activeLiveGenre === 'countries' && selectedLiveCountry && countryChannels.length > 0
              ? countryChannels
              : filteredLiveChannels.length > 0
                ? filteredLiveChannels
                : liveChannelsAll;

        if (nextMode === 'random') {
          if (customPool && customPool.length > 2) {
            const deduped: LiveTvChannelItem[] = [];
            const seen = new Set<string>();
            for (const item of customPool) {
              if (!item || !item.id || seen.has(item.id)) continue;
              if (item.id !== ch.id && brokenLiveIdsRef.current.has(item.id)) continue;
              seen.add(item.id);
              deduped.push(item);
            }
            liveZapPoolRef.current = deduped.length > 0 ? deduped : [ch];
            const foundIdx = liveZapPoolRef.current.findIndex((c) => c.id === ch.id);
            liveZapCursorRef.current = foundIdx >= 0 ? foundIdx : 0;
          } else {
            liveZapPoolRef.current = buildRandomizedLivePool(ch, baseCandidate);
            liveZapCursorRef.current = 0;
          }
        } else {
          // Sequential channel list matching exact current Live TV / Country sequence (no shuffle)
          const seqDeduped: LiveTvChannelItem[] = [];
          const seen = new Set<string>();
          for (const item of baseCandidate) {
            if (!item || !item.id || seen.has(item.id)) continue;
            if (item.id !== ch.id && brokenLiveIdsRef.current.has(item.id)) continue;
            seen.add(item.id);
            seqDeduped.push(item);
          }
          if (!seen.has(ch.id)) seqDeduped.unshift(ch);
          liveZapPoolRef.current = seqDeduped.length > 0 ? seqDeduped : [ch];
          const foundIdx = liveZapPoolRef.current.findIndex((c) => c.id === ch.id);
          liveZapCursorRef.current = foundIdx >= 0 ? foundIdx : 0;
        }
        setLiveControlsVisible(false);
        setLiveControlIdx(1);
      }
      preverifiedNextIdRef.current = '';
      setPreviewPlaying(false);
      setFullscreenPlayerOpen(false);
      setLiveChannelReady(false);
      setLiveBlackMerge(false);
      if (fastZap) {
        setLiveZapTransition(true);
        if (liveZapTimerRef.current) window.clearTimeout(liveZapTimerRef.current);
        liveZapTimerRef.current = window.setTimeout(() => {
          setLiveZapTransition(false);
        }, 280);
      } else {
        setLiveZapTransition(false);
      }
      setActiveLiveChannel(ch);
      setLiveTvFullscreenOpen(true);
      showLiveChannelBanner();
      fetchChannelLiveEpg(ch);
      setRecentLiveIds((prev) => {
        const next = [ch.id, ...prev.filter((id) => id !== ch.id)].slice(0, 40);
        try {
          localStorage.setItem(LIVE_RECENT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      try {
        localStorage.setItem(LAST_LIVE_CHANNEL_STORAGE_KEY, ch.id);
      } catch {
        // ignore storage errors
      }
    },
    [
      activeLiveGenre,
      buildRandomizedLivePool,
      countryChannels,
      fetchChannelLiveEpg,
      filteredLiveChannels,
      liveChannelsAll,
      selectedLiveCountry,
      showLiveChannelBanner,
    ]
  );

  const enterLiveTvMode = useCallback(async () => {
    vibrateAppLaunch();
    let list = liveChannelsAll;
    if (list.length === 0) {
      list = await fetchLiveChannels(false);
    }
    if (list.length === 0) {
      switchSectionWithMemory('liveTv', 'all', 'grid');
      return;
    }
    const candidateList = list.filter((c) => !brokenLiveIdsRef.current.has(c.id));
    const poolBase = candidateList.length > 0 ? candidateList : list;
    const shuffled = [...poolBase];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    lastZapDirectionRef.current = 1;
    openLiveChannelFullscreen(shuffled[0], false, shuffled, 'random');
  }, [fetchLiveChannels, liveChannelsAll, openLiveChannelFullscreen, switchSectionWithMemory]);

  const stepLiveChannel = useCallback(
    (delta: -1 | 1, isAutoSkip = false) => {
      if (!activeLiveChannel) return;
      const dir: -1 | 1 = isAutoSkip ? lastZapDirectionRef.current : delta;
      if (!isAutoSkip) {
        lastZapDirectionRef.current = delta;
        liveSkipCountRef.current = 0;
      } else {
        brokenLiveIdsRef.current.add(activeLiveChannel.id);
        liveProbeCacheRef.current.set(activeLiveChannel.id, { ok: false, ts: Date.now() });
        liveSkipCountRef.current += 1;
        if (liveSkipCountRef.current >= 10) {
          return;
        }
      }

      const seqSource =
        activeLiveGenre === 'countries' && selectedLiveCountry && countryChannels.length > 0
          ? countryChannels
          : filteredLiveChannels.length > 0
            ? filteredLiveChannels
            : liveChannelsAll;

      let pool = seqSource.filter(
        (c) => !brokenLiveIdsRef.current.has(c.id) && (!isAutoSkip || c.id !== activeLiveChannel.id)
      );
      if (pool.length === 0) {
        pool = seqSource;
      }
      if (liveZapModeRef.current === 'random') {
        pool = buildRandomizedLivePool(activeLiveChannel, seqSource).filter(
          (c) => !isAutoSkip || c.id !== activeLiveChannel.id
        );
      }
      liveZapPoolRef.current = pool.length > 0 ? pool : liveChannelsAll;
      if (pool.length === 0) return;
      if (pool.length === 1 && pool[0].id === activeLiveChannel.id) return;

      // Instant hop to pre-verified next channel if stepping in the pre-verified direction
      if (!isAutoSkip && dir === 1 && preverifiedNextIdRef.current) {
        const preIdx = pool.findIndex(
          (c) => c.id === preverifiedNextIdRef.current && !brokenLiveIdsRef.current.has(c.id)
        );
        if (preIdx >= 0 && pool[preIdx].id !== activeLiveChannel.id) {
          liveZapCursorRef.current = preIdx;
          openLiveChannelFullscreen(pool[preIdx], true);
          return;
        }
      }

      const curIdx = pool.findIndex((c) => c.id === activeLiveChannel.id);
      const base = curIdx >= 0 ? curIdx : Math.min(Math.max(0, liveZapCursorRef.current), pool.length - 1);
      for (let stepTry = 1; stepTry <= pool.length; stepTry++) {
        const nextIdx = (base + dir * stepTry + pool.length * 4) % pool.length;
        const cand = pool[nextIdx];
        if (!cand || cand.id === activeLiveChannel.id) continue;
        const cachedProbe = liveProbeCacheRef.current.get(cand.id);
        if (cachedProbe && !cachedProbe.ok && Date.now() - cachedProbe.ts < 240_000 && stepTry < pool.length) {
          continue;
        }
        liveZapCursorRef.current = nextIdx;
        openLiveChannelFullscreen(cand, true);
        return;
      }
    },
    [
      activeLiveChannel,
      activeLiveGenre,
      buildRandomizedLivePool,
      countryChannels,
      filteredLiveChannels,
      liveChannelsAll,
      openLiveChannelFullscreen,
      selectedLiveCountry,
    ]
  );

  const submitWatchedAuth = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!watchedAuthEmail.trim() || !watchedAuthPassword) return;
      setWatchedAuthBusy(true);
      setWatchedAuthError(null);
      try {
        const res = await fetch('/api/watched/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: watchedAuthEmail.trim(),
            password: watchedAuthPassword,
          }),
        });
        const j = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !j.ok) {
          setWatchedAuthError(j.error || 'Sign-in failed');
          return;
        }
        vibrateSoftBump();
        setWatchedAuthPassword('');
        await fetchLiveChannels(true);
      } catch {
        setWatchedAuthError('Could not sign in right now');
      } finally {
        setWatchedAuthBusy(false);
      }
    },
    [fetchLiveChannels, watchedAuthEmail, watchedAuthPassword]
  );

  const persistFavorites = useCallback((next: LaMovieMediaItem[]) => {
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota issues
    }
  }, []);

  const persistDownloads = useCallback((next: DownloadedMediaItem[]) => {
    setDownloads(next);
    try {
      localStorage.setItem(DOWNLOADS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota issues
    }
  }, []);

  const isDownloadedItem = useCallback(
    (item: LaMovieMediaItem) => downloads.some((d) => d.id === item.id),
    [downloads]
  );

  const toggleDownloadItem = useCallback(
    (item: LaMovieMediaItem) => {
      vibrateSoftToggle();
      const exists = downloads.some((d) => d.id === item.id);
      if (exists) {
        persistDownloads(downloads.filter((d) => d.id !== item.id));
        return;
      }
      const cleanFolder = downloadsLocation.replace(/\/+$/, '');
      const cleanName = (item.slug || item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 48);
      const entry: DownloadedMediaItem = {
        ...item,
        downloadedAt: new Date().toISOString(),
        savedPath: `${cleanFolder}/${cleanName}.mp4`,
        sizeLabel: item.mediaType === 'tvshows' ? '2.4 GB' : '1.6 GB',
        streamUrl: previewStream?.url || resolvedStream?.url || undefined,
      };
      persistDownloads([entry, ...downloads]);
    },
    [downloads, downloadsLocation, persistDownloads, previewStream?.url, resolvedStream?.url]
  );

  const recordRecentHistory = useCallback((item: LaMovieMediaItem) => {
    setRecentHistory((prev) => {
      const next = [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 24);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota issues
      }
      return next;
    });
  }, []);

  const getProgressStorageKey = useCallback(
    (item: LaMovieMediaItem | null | undefined, season = currentSeason, epId = activeEpisodeId): string => {
      if (!item) return '';
      if (item.mediaType === 'tvshows' && epId) {
        return `${item.id}::S${season}::E${epId}`;
      }
      return item.id;
    },
    [activeEpisodeId, currentSeason]
  );

  const buildProgressEntry = useCallback(
    (itemKey: string, timeSec: number, durationSec?: number, prevMap?: Record<string, MediaPlaybackProgress>) => {
      const ep = episodes.find((e) => e._id === activeEpisodeId);
      const epIdx = episodes.findIndex((e) => e._id === activeEpisodeId);
      return {
        timeSec: Math.floor(timeSec),
        durationSec:
          durationSec && Number.isFinite(durationSec)
            ? Math.floor(durationSec)
            : prevMap?.[itemKey]?.durationSec,
        season: selectedItem?.mediaType === 'tvshows' ? currentSeason : undefined,
        episodeId: selectedItem?.mediaType === 'tvshows' && activeEpisodeId ? activeEpisodeId : undefined,
        episodeLabel: ep ? `S${currentSeason} · E${Math.max(1, epIdx + 1)}` : undefined,
        updatedAt: Date.now(),
      } satisfies MediaPlaybackProgress;
    },
    [activeEpisodeId, currentSeason, episodes, selectedItem?.mediaType]
  );

  const savePlaybackProgressSilent = useCallback(
    (itemKey: string, timeSec: number, durationSec?: number) => {
      if (!itemKey || !Number.isFinite(timeSec) || timeSec < 15) return;
      try {
        const cur = loadPlaybackProgressMap();
        if (durationSec && Number.isFinite(durationSec) && durationSec > 20 && durationSec - timeSec <= 20) {
          delete cur[itemKey];
        } else {
          cur[itemKey] = buildProgressEntry(itemKey, timeSec, durationSec, cur);
        }
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(cur));
      } catch {
        // ignore quota errors
      }
    },
    [buildProgressEntry]
  );

  const savePlaybackProgress = useCallback(
    (itemKey: string, timeSec: number, durationSec?: number) => {
      if (!itemKey || !Number.isFinite(timeSec) || timeSec < 15) return;
      setProgressMap((prev) => {
        const next: Record<string, MediaPlaybackProgress> = { ...prev };
        if (durationSec && Number.isFinite(durationSec) && durationSec > 20 && durationSec - timeSec <= 20) {
          delete next[itemKey];
        } else {
          next[itemKey] = buildProgressEntry(itemKey, timeSec, durationSec, prev);
        }
        try {
          localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    [buildProgressEntry]
  );

  const isFavoriteItem = useCallback(
    (item: LaMovieMediaItem) => favorites.some((f) => f.id === item.id),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (item: LaMovieMediaItem) => {
      vibrateSoftToggle();
      const exists = favorites.some((f) => f.id === item.id);
      const next = exists ? favorites.filter((f) => f.id !== item.id) : [item, ...favorites];
      persistFavorites(next);
    },
    [favorites, persistFavorites]
  );

  const persistCustomSources = useCallback((next: CustomNetflixSource[]) => {
    setCustomSources(next);
    try {
      localStorage.setItem(CUSTOM_SOURCES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const showCustomNotice = useCallback((msg: string) => {
    setCustomSourceNotice(msg);
    window.setTimeout(() => {
      setCustomSourceNotice((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  const addCustomSourceUrl = useCallback(
    async (rawUrl: string) => {
      const cleaned = rawUrl.trim();
      if (!cleaned) return;
      setCustomSourceParsing(true);
      try {
        const res = await fetch('/api/netflix/parse-source', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: cleaned }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; source?: CustomNetflixSource };
        if (!res.ok || !data.ok || !data.source) {
          showCustomNotice(data.error || 'Could not parse source URL');
          return;
        }
        vibrateSoftBump();
        const nextSources = [data.source, ...customSources.filter((s) => s.url !== data.source!.url)];
        persistCustomSources(nextSources);
        setPage(1);
        setActiveTab('all');
        setSelectedItem(null);
        showCustomNotice(`Added ${data.source.name} (${data.source.items.length})`);
      } catch {
        showCustomNotice('Failed to reach backend source parser');
      } finally {
        setCustomSourceParsing(false);
      }
    },
    [customSources, persistCustomSources, showCustomNotice]
  );

  const confirmDeleteCustomSource = useCallback(
    (source: CustomNetflixSource) => {
      vibrateSoftBump();
      const targetIdSet = new Set(source.items.map((x) => x.id));
      const nextSources = customSources.filter((s) => s.id !== source.id);
      persistCustomSources(nextSources);
      persistFavorites(favorites.filter((f) => f.customSourceId !== source.id && !targetIdSet.has(f.id)));
      setRecentHistory((prev) => {
        const next = prev.filter((r) => r.customSourceId !== source.id && !targetIdSet.has(r.id));
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (selectedItem && (selectedItem.customSourceId === source.id || targetIdSet.has(selectedItem.id))) {
        setFullscreenPlayerOpen(false);
        setSelectedItem(null);
      }
      setDeleteSourceConfirm(null);
      setPage(1);
      showCustomNotice(`Deleted source "${source.name}"`);
    },
    [customSources, favorites, persistCustomSources, persistFavorites, selectedItem, showCustomNotice]
  );

  const enterFullscreen = useCallback(() => {
    vibrateAppLaunch();
    failedEmbedUrlsRef.current.clear();
    setPreviewPlaying(false);
    setFsPlaying(true);
    setFsControlsVisible(false);
    if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
    beginClearToFrostedBackdrop();
    showFsOverlayImmediate();
    if (selectedItem) recordRecentHistory(selectedItem);
    setFullscreenPlayerOpen(true);
  }, [beginClearToFrostedBackdrop, recordRecentHistory, selectedItem, showFsOverlayImmediate]);

  const togglePreviewPlayback = useCallback(() => {
    vibrateSoftToggle();
    setPreviewPlaying((p) => !p);
  }, []);

  const startYoutubeFadeIn = useCallback((win: Window | null | undefined, mutedFlag: boolean) => {
    if (!win) return;
    if (previewVolumeTimerRef.current) {
      window.clearInterval(previewVolumeTimerRef.current);
      previewVolumeTimerRef.current = null;
    }
    if (mutedFlag) {
      win.postMessage(JSON.stringify({ event: 'command', func: 'mute', args: [] }), '*');
      return;
    }
    win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [0] }), '*');
    win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
    let vol = 0;
    previewVolumeTimerRef.current = window.setInterval(() => {
      vol = Math.min(55, vol + 5);
      win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [vol] }), '*');
      if (vol >= 55 && previewVolumeTimerRef.current) {
        window.clearInterval(previewVolumeTimerRef.current);
        previewVolumeTimerRef.current = null;
      }
    }, 85);
  }, []);

  useEffect(() => {
    if (previewStream?.kind !== 'youtube' || !previewYtIframeRef.current?.contentWindow) return;
    const win = previewYtIframeRef.current.contentWindow;
    win.postMessage(
      JSON.stringify({ event: 'command', func: previewPlaying ? 'playVideo' : 'pauseVideo', args: [] }),
      '*'
    );
    if (previewPlaying) {
      startYoutubeFadeIn(win, previewMuted);
    } else if (previewVolumeTimerRef.current) {
      window.clearInterval(previewVolumeTimerRef.current);
      previewVolumeTimerRef.current = null;
    }
  }, [previewMuted, previewPlaying, previewStream, startYoutubeFadeIn]);

  useEffect(() => {
    if (!previewStream || !previewPlaying || fullscreenPlayerOpen) {
      setPreviewVideoReady(false);
    }
  }, [previewStream, previewPlaying, fullscreenPlayerOpen]);

  useEffect(() => {
    if (previewStream?.kind !== 'youtube' || !previewPlaying || fullscreenPlayerOpen) return;
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string' || !ev.data.includes('infoDelivery')) return;
      try {
        const payload = JSON.parse(ev.data) as {
          event?: string;
          info?: { playerState?: number };
        };
        if (
          payload.event === 'infoDelivery' &&
          (payload.info?.playerState === 1 || payload.info?.playerState === 3)
        ) {
          setPreviewVideoReady(true);
        }
      } catch {
        // ignore non-json postMessage events
      }
    };
    window.addEventListener('message', onMessage);
    const fallbackTimer = window.setTimeout(() => {
      setPreviewVideoReady(true);
    }, 1100);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(fallbackTimer);
    };
  }, [previewStream?.kind, previewStream?.youtubeId, previewPlaying, fullscreenPlayerOpen]);

  const openPreview = useCallback(async (item: LaMovieMediaItem, opts?: { keepFullscreen?: boolean }) => {
    if (item.channel === '__live_channel__') {
      const matchedCh = matchedLiveSearchItems.channelMap.get(item.id);
      if (matchedCh) {
        openLiveChannelFullscreen(matchedCh, false, Array.from(matchedLiveSearchItems.channelMap.values()));
        return;
      }
    }
    const reqId = ++detailReqIdRef.current;
    vibrateSoftToggle();
    failedEmbedUrlsRef.current.clear();
    upNextAdvancedIdRef.current = '';
    triggerFrostedTransition(520);
    setSelectedItem(item);
    setDetailLogoUrl(item.logoUrl || '');
    setDetailActors(item.actors || []);
    setDetailSeasonDetails(item.seasonDetails || []);
    setDetailUpNextMovie(item.upNextMovie || null);
    if (!opts?.keepFullscreen) {
      setFullscreenPlayerOpen(false);
    }
    setResolvedStream(null);
    setPreviewStream(null);
    setPreviewVideoReady(false);
    setPreviewMuted(false);
    setPreviewPlaying(!opts?.keepFullscreen);
    setDescExpanded(false);
    setResumePromptState(null);
    pendingSeekTimeRef.current = null;
    setSeriesSelectionConfirmed(false);
    setSeriesPickerStep('closed');
    setDetailFocusZone('fullscreen');
    setSeasonMenuOpen(false);
    setEpisodeMenuOpen(false);
    setSeasons([1]);
    setCurrentSeason(1);
    setEpisodes([]);
    setActiveEpisodeId(null);
    setEmbeds([]);
    setSelectedEmbedIdx(0);

    setPlayEmbedUrl('');
    setDetailLoading(true);

    // Custom added direct/M3U/YouTube URL items play immediately without detail scraping
    if (item.sourceProvider === 'custom' && item.postId === 0) {
      const targetUrl = item.trailerUrl || item.pageUrl;
      const ytMatch = targetUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
      if (ytMatch?.[1]) {
        setPreviewStream({ url: '', kind: 'youtube', youtubeId: ytMatch[1] });
        setPlayEmbedUrl(`https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&enablejsapi=1`);
      } else {
        setPlayEmbedUrl(targetUrl);
      }
      setEmbeds([{ url: targetUrl, server: 'Custom Source', quality: 'HD' }]);
      setDetailLoading(false);
      return;
    }

    type VidResolvePayload = {
      ok?: boolean;
      kind?: 'hls' | 'mp4' | 'youtube';
      proxyUrl?: string;
      streamUrl?: string;
      youtubeId?: string;
      videoId?: string;
    };
    const cleanTitleMeta = formatCleanMediaTitle(item.title, item.year);
    const cleanQueryBase = cleanTitleMeta.title || item.title;
    const trailerQuery = `${cleanQueryBase}${cleanTitleMeta.year ? ` ${cleanTitleMeta.year}` : ''} official trailer`;
    const trailerCacheKey = `netflix_prev_vid_v2_${cleanQueryBase.toLowerCase()}`;
    const cachedVid = cache.get<{ url: string; kind: 'hls' | 'mp4' | 'youtube'; youtubeId?: string }>(trailerCacheKey);

    let trailerAssigned = false;

    if (cachedVid) {
      trailerAssigned = true;
      setPreviewStream(cachedVid);
    } else {
      // Launch trailer resolution independently so preview starts cleanly
      fetch(`/api/video/resolve?q=${encodeURIComponent(trailerQuery)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(async (vidData: VidResolvePayload | null) => {
          if (reqId !== detailReqIdRef.current) return;
          if (vidData?.ok && (vidData.proxyUrl || vidData.streamUrl)) {
            const st = {
              url: vidData.proxyUrl || vidData.streamUrl!,
              kind: (vidData.kind === 'mp4' ? 'mp4' : 'hls') as 'hls' | 'mp4',
            };
            trailerAssigned = true;
            cache.set(trailerCacheKey, st, 20 * 60 * 1000);
            setPreviewStream(st);
            return;
          }
          if (vidData?.youtubeId || vidData?.videoId) {
            const st = {
              url: '',
              kind: 'youtube' as const,
              youtubeId: vidData.youtubeId || vidData.videoId,
            };
            trailerAssigned = true;
            cache.set(trailerCacheKey, st, 20 * 60 * 1000);
            setPreviewStream(st);
            return;
          }
          try {
            const ytRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(trailerQuery)}`);
            const ytData = ytRes.ok ? ((await ytRes.json()) as { videoId?: string }) : null;
            if (reqId === detailReqIdRef.current && ytData?.videoId) {
              const st = { url: '', kind: 'youtube' as const, youtubeId: ytData.videoId };
              trailerAssigned = true;
              cache.set(trailerCacheKey, st, 20 * 60 * 1000);
              setPreviewStream(st);
            }
          } catch {
            // keep movie cover fallback
          }
        })
        .catch(() => {});
    }

    const resolveProviderKey = (src?: string, isAni?: boolean, itemId?: string) => {
      if (src === 'uniquestream' || (itemId && itemId.startsWith('uniquestream-'))) return 'uniquestream';
      if (src === 'ramoflix' || (itemId && itemId.startsWith('ramoflix-'))) return 'ramoflix';
      if (src === 'dacify' || (itemId && itemId.startsWith('dacify-'))) return 'dacify';
      if (isAni || (itemId && itemId.startsWith('anime-'))) return 'anime';
      if (
        src === 'flicx' ||
        src === 'bingebang' ||
        src === 'levidia' ||
        src === 'spacedom' ||
        src === 'watched' ||
        src === 'fanpelis' ||
        src === 'lamovie' ||
        src === 'tonitrus' ||
        src === 'bingy' ||
        src === 'streamingunity' ||
        src === 'uniquestream' ||
        src === 'ramoflix' ||
        src === 'dacify'
      ) {
        return src;
      }
      if (itemId) {
        if (itemId.startsWith('uniquestream-')) return 'uniquestream';
        if (itemId.startsWith('ramoflix-')) return 'ramoflix';
        if (itemId.startsWith('dacify-')) return 'dacify';
        if (itemId.startsWith('tonitrus-')) return 'tonitrus';
        if (itemId.startsWith('bingy-')) return 'bingy';
        if (itemId.startsWith('streamingunity-')) return 'streamingunity';
        if (itemId.startsWith('watched-')) return 'watched';
        if (itemId.startsWith('flicx-')) return 'flicx';
        if (itemId.startsWith('bingebang-')) return 'bingebang';
        if (itemId.startsWith('levidia-')) return 'levidia';
        if (itemId.startsWith('fanpelis-')) return 'fanpelis';
      }
      return 'lamovie';
    };
    const providerParam = resolveProviderKey(item.sourceProvider, item.isAnime, item.id);
    const altParams = item.altSource
      ? `&altProvider=${encodeURIComponent(item.altSource.provider)}&altId=${item.altSource.postId}&altSlug=${encodeURIComponent(item.altSource.slug)}`
      : '';
    const imdbParam = item.imdbId ? `&imdbId=${encodeURIComponent(item.imdbId)}` : '';
    const detailCacheKey = `netflix_detail_v6_${item.id}_${audioLang}`;
    const cachedDetail = cache.get<{
      overview?: string;
      trailer?: string;
      logoUrl?: string;
      actors?: string[];
      seasonDetails?: Array<{ seasonNumber: number; name: string }>;
      upNextMovie?: LaMovieMediaItem['upNextMovie'];
      embeds?: EmbedSource[];
      subtitles?: SubtitleTrackItem[];
      episodes?: EpisodeItem[];
      seasons?: number[];
      currentSeason?: number;
      embedUrl?: string;
    }>(detailCacheKey);

    const detailEndpoint = `/api/lamovie/detail?id=${encodeURIComponent(String(item.postId))}&slug=${encodeURIComponent(item.slug)}&type=${item.mediaType}&provider=${providerParam}&season=1&audio=${audioLang}&title=${encodeURIComponent(item.title)}${imdbParam}${altParams}`;

    const detData = cachedDetail
      ? cachedDetail
      : await fetch(detailEndpoint)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
    if (reqId !== detailReqIdRef.current) return;

    if (detData) {
      cache.set(detailCacheKey, detData, 10 * 60 * 1000);
    }
    if (detData?.logoUrl) {
      setDetailLogoUrl(String(detData.logoUrl));
    }
    if (Array.isArray(detData?.actors) && detData.actors.length > 0) {
      setDetailActors(detData.actors.slice(0, 2));
    }
    if (Array.isArray(detData?.seasonDetails) && detData.seasonDetails.length > 0) {
      setDetailSeasonDetails(detData.seasonDetails);
    }
    if (detData?.upNextMovie) {
      setDetailUpNextMovie(detData.upNextMovie);
    }
    setSubtitles(Array.isArray(detData?.subtitles) ? detData.subtitles : []);

    setSelectedItem((cur) => {
      if (!cur || cur.id !== item.id) return cur;
      return {
        ...cur,
        overview: detData?.overview || cur.overview,
        trailerUrl: detData?.trailer || cur.trailerUrl,
        logoUrl: detData?.logoUrl || cur.logoUrl,
        actors: Array.isArray(detData?.actors) ? detData.actors : cur.actors,
        seasonDetails: Array.isArray(detData?.seasonDetails) ? detData.seasonDetails : cur.seasonDetails,
        upNextMovie: detData?.upNextMovie || cur.upNextMovie,
      };
    });

    if (!trailerAssigned && detData?.trailer) {
      const tm = String(detData.trailer).match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
      if (tm?.[1]) {
        const st = { url: '', kind: 'youtube' as const, youtubeId: tm[1] };
        trailerAssigned = true;
        cache.set(trailerCacheKey, st, 20 * 60 * 1000);
        setPreviewStream(st);
      }
    }

    if (Array.isArray(detData?.seasons) && detData.seasons.length > 0) {
      const sortedSeasons = [...detData.seasons].sort((a: number, b: number) => a - b);
      setSeasons(sortedSeasons);
      setCurrentSeason(detData.currentSeason || sortedSeasons[0] || 1);
    }

    if (detData?.episodes && detData.episodes.length > 0) {
      setEpisodes(detData.episodes);
      setActiveEpisodeId(detData.episodes[0]._id);
    }

    const firstEmbed = detData?.embeds?.[0]?.url || detData?.embedUrl || '';
    if (detData?.embeds && detData.embeds.length > 0) {
      setEmbeds(detData.embeds);
      setPlayEmbedUrl(detData.embeds[0].url);
    } else if (detData?.embedUrl) {
      setPlayEmbedUrl(detData.embedUrl);
    } else {
      setPlayEmbedUrl(item.pageUrl);
    }

    if (!trailerAssigned && firstEmbed && /^https?:\/\//i.test(firstEmbed)) {
      fetch(`/api/lamovie/stream?url=${encodeURIComponent(firstEmbed)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((st: { ok?: boolean; kind?: 'hls' | 'mp4'; proxyHlsUrl?: string; streamUrl?: string } | null) => {
          if (reqId !== detailReqIdRef.current) return;
          if (st?.ok && (st.proxyHlsUrl || st.streamUrl)) {
            setPreviewStream((cur) => cur || { url: st.proxyHlsUrl || st.streamUrl!, kind: st.kind || 'hls' });
          }
        })
        .catch(() => {});
    }

    setDetailLoading(false);
  }, [audioLang, matchedLiveSearchItems.channelMap, openLiveChannelFullscreen, triggerFrostedTransition]);

  useEffect(() => {
    if (seriesPickerStep !== 'closed') {
      setSeriesPickerMounted(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setSeriesPickerOpenAnim(true);
        });
      });
      return () => cancelAnimationFrame(raf);
    }
    setSeriesPickerOpenAnim(false);
    const t = window.setTimeout(() => {
      setSeriesPickerMounted(false);
    }, 260);
    return () => window.clearTimeout(t);
  }, [seriesPickerStep]);

  const changeSeason = useCallback(
    async (seasonNum: number, openEpisodeAfter = false): Promise<EpisodeItem[]> => {
      if (!selectedItem || selectedItem.mediaType !== 'tvshows') return [];
      const reqId = ++seasonReqIdRef.current;
      vibrateSoftToggle();
      setCurrentSeason(seasonNum);
      setDetailLoading(true);
      if (openEpisodeAfter) {
        setSeriesPickerStep('episode');
        setEpisodeMenuOpen(true);
        setSeasonMenuOpen(false);
      }
      const sp = selectedItem.sourceProvider;
      const providerParam =
        sp === 'uniquestream' || selectedItem.id.startsWith('uniquestream-')
          ? 'uniquestream'
          : sp === 'ramoflix' || selectedItem.id.startsWith('ramoflix-')
            ? 'ramoflix'
            : sp === 'dacify' || selectedItem.id.startsWith('dacify-')
              ? 'dacify'
              : selectedItem.isAnime || selectedItem.id.startsWith('anime-')
                ? 'anime'
                : sp === 'flicx' ||
                    sp === 'bingebang' ||
                    sp === 'levidia' ||
                    sp === 'spacedom' ||
                    sp === 'watched' ||
                    sp === 'fanpelis' ||
                    sp === 'lamovie' ||
                    sp === 'tonitrus' ||
                    sp === 'bingy' ||
                    sp === 'streamingunity'
                  ? sp
                  : selectedItem.id.startsWith('tonitrus-')
                    ? 'tonitrus'
                    : selectedItem.id.startsWith('bingy-')
                      ? 'bingy'
                      : selectedItem.id.startsWith('streamingunity-')
                        ? 'streamingunity'
                        : selectedItem.id.startsWith('watched-')
                          ? 'watched'
                          : selectedItem.id.startsWith('flicx-')
                            ? 'flicx'
                            : selectedItem.id.startsWith('bingebang-')
                              ? 'bingebang'
                              : selectedItem.id.startsWith('levidia-')
                                ? 'levidia'
                                : selectedItem.id.startsWith('fanpelis-')
                                  ? 'fanpelis'
                                  : 'lamovie';
      const altParams = selectedItem.altSource
        ? `&altProvider=${encodeURIComponent(selectedItem.altSource.provider)}&altId=${selectedItem.altSource.postId}&altSlug=${encodeURIComponent(selectedItem.altSource.slug)}`
        : '';
      let loadedEpisodes: EpisodeItem[] = [];
      try {
        const res = await fetch(
          `/api/lamovie/detail?id=${encodeURIComponent(String(selectedItem.postId))}&slug=${encodeURIComponent(selectedItem.slug)}&type=tvshows&provider=${providerParam}&season=${seasonNum}&episodeId=0&audio=${audioLang}&title=${encodeURIComponent(selectedItem.title)}${altParams}`
        );
        if (reqId !== seasonReqIdRef.current) return [];
        if (res.ok) {
          const data = (await res.json()) as {
            logoUrl?: string;
            episodes?: EpisodeItem[];
            seasons?: number[];
            seasonDetails?: Array<{ seasonNumber: number; name: string }>;
            currentSeason?: number;
            embeds?: EmbedSource[];
            subtitles?: SubtitleTrackItem[];
            embedUrl?: string;
          };
          if (reqId !== seasonReqIdRef.current) return [];
          if (data.logoUrl) setDetailLogoUrl(data.logoUrl);
          if (Array.isArray(data.subtitles)) setSubtitles(data.subtitles);
          if (Array.isArray(data.seasons) && data.seasons.length > 0) {
            setSeasons([...data.seasons].sort((a, b) => a - b));
          }
          if (Array.isArray(data.seasonDetails) && data.seasonDetails.length > 0) {
            setDetailSeasonDetails(data.seasonDetails);
          }
          if (Array.isArray(data.episodes)) {
            loadedEpisodes = data.episodes;
            setEpisodes(data.episodes);
            if (data.episodes[0]) setActiveEpisodeId(data.episodes[0]._id);
          }
          if (data.embeds && data.embeds.length > 0) {
            setEmbeds(data.embeds);
            setSelectedEmbedIdx(0);
            setPlayEmbedUrl(data.embeds[0].url);
          } else if (data.embedUrl) {
            setPlayEmbedUrl(data.embedUrl);
          }
        }
      } catch {
        // Keep current season list
      } finally {
        if (reqId === seasonReqIdRef.current) {
          setDetailLoading(false);
        }
      }
      if (reqId !== seasonReqIdRef.current) return loadedEpisodes;
      if (openEpisodeAfter && seriesPickerStepRef.current !== 'closed') {
        if (loadedEpisodes.length > 0) {
          setEpisodeOptionIdx(0);
          setSeriesPickerStep('episode');
          setEpisodeMenuOpen(true);
          setSeasonMenuOpen(false);
        } else {
          setSeriesPickerStep('closed');
          setEpisodeMenuOpen(false);
          setSeasonMenuOpen(false);
          setSeriesSelectionConfirmed(true);
          setDetailFocusZone('fullscreen');
          enterFullscreen();
        }
      }
      return loadedEpisodes;
    },
    [audioLang, enterFullscreen, selectedItem]
  );

  const loadEpisodePlayer = useCallback(
    async (epId: number, andLaunchFullscreen = false, skipResumeCheck = false) => {
      const epReqId = ++episodeReqIdRef.current;
      seasonReqIdRef.current += 1;
      vibrateSoftToggle();
      failedEmbedUrlsRef.current.clear();
      upNextAdvancedIdRef.current = '';
      if (andLaunchFullscreen && !skipResumeCheck && selectedItem?.mediaType === 'tvshows') {
        const epKey = `${selectedItem.id}::S${currentSeason}::E${epId}`;
        const savedEp = progressMap[epKey];
        if (savedEp && savedEp.timeSec >= 15) {
          setResumePromptState({
            item: selectedItem,
            timeSec: savedEp.timeSec,
            season: currentSeason,
            episodeId: epId,
            episodeLabel: savedEp.episodeLabel,
            choice: 'yes',
          });
          return;
        }
      }
      if (!skipResumeCheck) {
        pendingSeekTimeRef.current = null;
      }
      epSwitchingRef.current = true;
      setActiveEpisodeId(epId);
      setSeriesSelectionConfirmed(true);
      setSeriesPickerStep('closed');
      setSeasonMenuOpen(false);
      setEpisodeMenuOpen(false);
      if (andLaunchFullscreen) {
        beginClearToFrostedBackdrop();
        showFsOverlayImmediate();
        triggerFrostedTransition(850);
        if (selectedItem) recordRecentHistory(selectedItem);
        setPreviewPlaying(false);
        setFsPlaying(true);
        setFsControlsVisible(false);
        setPlayEmbedUrl('');
        setResolvedStream({ loading: true, kind: 'hls', url: '', fallbackEmbedUrl: '' });
        setFullscreenPlayerOpen(true);
      } else {
        triggerFrostedTransition(750);
        setDetailFocusZone('fullscreen');
      }
      setDetailLoading(true);
      const sp = selectedItem?.sourceProvider;
      const sid = selectedItem?.id || '';
      const providerParam =
        sp === 'uniquestream' || sid.startsWith('uniquestream-')
          ? 'uniquestream'
          : sp === 'ramoflix' || sid.startsWith('ramoflix-')
            ? 'ramoflix'
            : sp === 'dacify' || sid.startsWith('dacify-')
              ? 'dacify'
              : selectedItem?.isAnime || sid.startsWith('anime-')
                ? 'anime'
                : sp === 'flicx' ||
                    sp === 'bingebang' ||
                    sp === 'levidia' ||
                    sp === 'spacedom' ||
                    sp === 'watched' ||
                    sp === 'fanpelis' ||
                    sp === 'lamovie' ||
                    sp === 'tonitrus' ||
                    sp === 'bingy' ||
                    sp === 'streamingunity'
                  ? sp
                  : sid.startsWith('tonitrus-')
                    ? 'tonitrus'
                    : sid.startsWith('bingy-')
                      ? 'bingy'
                      : sid.startsWith('streamingunity-')
                        ? 'streamingunity'
                        : sid.startsWith('watched-')
                          ? 'watched'
                          : sid.startsWith('flicx-')
                            ? 'flicx'
                            : sid.startsWith('bingebang-')
                              ? 'bingebang'
                              : sid.startsWith('levidia-')
                                ? 'levidia'
                                : sid.startsWith('fanpelis-')
                                  ? 'fanpelis'
                                  : 'lamovie';
      const hasTmdbAlt =
        selectedItem?.altSource?.provider === 'watched' ||
        selectedItem?.altSource?.provider === 'bingebang' ||
        selectedItem?.altSource?.provider === 'dacify';
      const epIdx = episodes.findIndex((e) => e._id === epId);
      const epNum = epIdx >= 0 ? epIdx + 1 : epId >= 10000 ? epId % 10000 : 1;
      const altParams = selectedItem?.altSource
        ? `&altProvider=${encodeURIComponent(selectedItem.altSource.provider)}&altId=${selectedItem.altSource.postId}&altSlug=${encodeURIComponent(selectedItem.altSource.slug)}`
        : '';
      const detailQuery =
        providerParam === 'anime' ||
        providerParam === 'uniquestream' ||
        providerParam === 'ramoflix' ||
        providerParam === 'dacify' ||
        providerParam === 'watched' ||
        providerParam === 'bingebang' ||
        providerParam === 'bingy' ||
        providerParam === 'streamingunity' ||
        providerParam === 'flicx' ||
        hasTmdbAlt
          ? `/api/lamovie/detail?id=${encodeURIComponent(String(selectedItem?.postId || epId))}&slug=${encodeURIComponent(selectedItem?.slug || '')}&type=tvshows&provider=${providerParam}&season=${currentSeason}&episodeId=${epId}&episodeNum=${epNum}&audio=${audioLang}&title=${encodeURIComponent(selectedItem?.title || '')}${altParams}`
          : `/api/lamovie/detail?id=${epId}&type=movies&provider=${providerParam}&season=${currentSeason}&episodeNum=${epNum}&audio=${audioLang}&title=${encodeURIComponent(selectedItem?.title || '')}${altParams}`;
      try {
        const res = await fetch(detailQuery);
        if (epReqId !== episodeReqIdRef.current) return;
        if (res.ok) {
          const data = (await res.json()) as {
            embeds?: EmbedSource[];
            subtitles?: SubtitleTrackItem[];
            embedUrl?: string;
            logoUrl?: string;
          };
          if (epReqId !== episodeReqIdRef.current) return;
          if (data.logoUrl) setDetailLogoUrl(data.logoUrl);
          if (Array.isArray(data.subtitles)) setSubtitles(data.subtitles);
          if (data.embeds && data.embeds.length > 0) {
            setEmbeds(data.embeds);
            setSelectedEmbedIdx(0);
            setPlayEmbedUrl(data.embeds[0].url);
          } else if (data.embedUrl) {
            setPlayEmbedUrl(data.embedUrl);
          } else if (selectedItem?.pageUrl) {
            setPlayEmbedUrl(selectedItem.pageUrl);
          }
        }
      } catch {
        // keep existing
      } finally {
        if (epReqId === episodeReqIdRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [audioLang, beginClearToFrostedBackdrop, currentSeason, episodes, progressMap, recordRecentHistory, selectedItem, showFsOverlayImmediate, triggerFrostedTransition]
  );

  const handleWatchActivation = useCallback(() => {
    if (!selectedItem) return;
    if (selectedItem.mediaType === 'tvshows') {
      const sortedSeasons = [...seasons].sort((a, b) => a - b);
      setSeasons(sortedSeasons);
      setSeasonOptionIdx(Math.max(0, sortedSeasons.indexOf(currentSeason)));
      setSeriesPickerStep('season');
      setSeasonMenuOpen(true);
      setEpisodeMenuOpen(false);
      return;
    }
    const saved = progressMap[selectedItem.id];
    if (saved && saved.timeSec >= 15) {
      setResumePromptState({
        item: selectedItem,
        timeSec: saved.timeSec,
        season: saved.season,
        episodeId: saved.episodeId,
        episodeLabel: saved.episodeLabel,
        choice: 'yes',
      });
      return;
    }
    pendingSeekTimeRef.current = null;
    enterFullscreen();
  }, [currentSeason, enterFullscreen, progressMap, seasons, selectedItem]);

  const confirmResumePrompt = useCallback(
    (choice: 'yes' | 'no') => {
      if (!resumePromptState) return;
      const target = resumePromptState;
      setResumePromptState(null);
      pendingSeekTimeRef.current = choice === 'yes' ? target.timeSec : 0;
      if (target.item.mediaType === 'tvshows' && target.episodeId) {
        void loadEpisodePlayer(target.episodeId, true, true);
        return;
      }
      enterFullscreen();
    },
    [enterFullscreen, loadEpisodePlayer, resumePromptState]
  );

  // Show title/logo immediately over frosted blur on start/episode switch, then auto-hide cleanly (never stuck)
  useEffect(() => {
    const titleKey = `${selectedItem?.id || ''}::${activeEpisodeId || 0}`;
    if (!fullscreenPlayerOpen) {
      fsTitleDismissedKeyRef.current = '';
      setFsTitleOverlayVisible(false);
      setFsLogoOverlayVisible(false);
      if (fsTitleTimerRef.current) window.clearTimeout(fsTitleTimerRef.current);
      if (fsLogoTimerRef.current) window.clearTimeout(fsLogoTimerRef.current);
      return;
    }
    if (fsVideoReady) {
      if (fsTitleDismissedKeyRef.current === titleKey) {
        setFsTitleOverlayVisible(false);
        return;
      }
      fsTitleDismissedKeyRef.current = titleKey;
      triggerFsTitleOverlay();
      return;
    }
    fsTitleDismissedKeyRef.current = '';
    showFsOverlayImmediate();
    const safetyRevealTimer = window.setTimeout(() => {
      fsTitleDismissedKeyRef.current = titleKey;
      setFsVideoReady(true);
      setFsBackdropStage('playing');
      setFsTitleOverlayVisible(false);
    }, 4200);
    return () => window.clearTimeout(safetyRevealTimer);
  }, [fullscreenPlayerOpen, fsVideoReady, selectedItem?.id, activeEpisodeId, showFsOverlayImmediate, triggerFsTitleOverlay]);

  const stepEpisode = useCallback(
    (delta: -1 | 1) => {
      if (selectedItem && selectedItem.mediaType === 'tvshows' && episodes.length > 1) {
        const curIdx = episodes.findIndex((ep) => ep._id === activeEpisodeId);
        const safeIdx = curIdx >= 0 ? curIdx : 0;
        const nextIdx = safeIdx + delta;
        if (nextIdx >= 0 && nextIdx < episodes.length) {
          void loadEpisodePlayer(episodes[nextIdx]._id, fullscreenPlayerOpen, true);
          return true;
        }
      }
      if (fullscreenPlayerOpen && delta === 1 && detailUpNextMovie && selectedItem?.id !== detailUpNextMovie.id) {
        const sequelItem: LaMovieMediaItem = {
          id: detailUpNextMovie.id,
          postId: detailUpNextMovie.postId,
          slug: detailUpNextMovie.slug,
          title: detailUpNextMovie.title,
          year: detailUpNextMovie.year,
          mediaType: 'movies',
          posterUrl: selectedItem?.posterUrl || '',
          backdropUrl: selectedItem?.backdropUrl || '',
          rawPosterUrl: selectedItem?.rawPosterUrl || selectedItem?.posterUrl || '',
          rawBackdropUrl: selectedItem?.rawBackdropUrl || selectedItem?.backdropUrl || '',
          overview: '',
          genres: selectedItem?.genres || [],
          pageUrl: '',
          sourceProvider: detailUpNextMovie.sourceProvider,
        };
        beginClearToFrostedBackdrop();
        showFsOverlayImmediate();
        triggerFrostedTransition(850);
        setFsPlaying(true);
        void openPreview(sequelItem, { keepFullscreen: true });
        return true;
      }
      if (fullscreenPlayerOpen && selectedItem && items.length > 1) {
        const curItemIdx = items.findIndex((x) => x.id === selectedItem.id);
        const safeIdx = curItemIdx >= 0 ? curItemIdx : 0;
        const nextItem = items[(safeIdx + delta + items.length) % items.length];
        if (nextItem) {
          beginClearToFrostedBackdrop();
          showFsOverlayImmediate();
          triggerFrostedTransition(850);
          setFsPlaying(true);
          void openPreview(nextItem, { keepFullscreen: true });
          return true;
        }
      }
      return false;
    },
    [
      activeEpisodeId,
      beginClearToFrostedBackdrop,
      detailUpNextMovie,
      episodes,
      fullscreenPlayerOpen,
      items,
      loadEpisodePlayer,
      openPreview,
      selectedItem,
      showFsOverlayImmediate,
      triggerFrostedTransition,
    ]
  );

  const toggleFsPlayPause = useCallback(() => {
    const v = hlsVideoRef.current;
    if (v && (resolvedStream?.kind === 'hls' || resolvedStream?.kind === 'mp4')) {
      if (v.paused) {
        try {
          hlsInstanceRef.current?.startLoad();
        } catch {
          // ignore if already loading
        }
        v.play()
          .then(() => setFsPlaying(true))
          .catch(() => setFsPlaying(false));
      } else {
        v.pause();
        setFsPlaying(false);
      }
      return;
    }
    setFsPlaying((wasPlaying) => {
      const nextPlaying = !wasPlaying;
      if (fsIframeRef.current?.contentWindow) {
        fsIframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: nextPlaying ? 'playVideo' : 'pauseVideo',
            args: [],
          }),
          '*'
        );
      }
      return nextPlaying;
    });
  }, [resolvedStream?.kind]);

  const stopCassetteScrub = useCallback(() => {
    setScrubDirection(0);
    if (scrubTimerRef.current) {
      window.clearInterval(scrubTimerRef.current);
      scrubTimerRef.current = null;
    }
  }, []);

  const startCassetteScrub = useCallback(
    (dir: -1 | 1) => {
      if (scrubTimerRef.current) window.clearInterval(scrubTimerRef.current);
      setScrubDirection(dir);
      bumpFsOsd();
      const stepSeek = () => {
        const v = hlsVideoRef.current;
        if (!v) return;
        const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 99999;
        const nextT = Math.max(0, Math.min(dur, v.currentTime + dir * 2.5));
        v.currentTime = nextT;
        setFsCurrentTime(nextT);
      };
      stepSeek();
      scrubTimerRef.current = window.setInterval(stepSeek, 65);
    },
    [bumpFsOsd]
  );

  useEffect(() => {
    return () => {
      if (scrubTimerRef.current) window.clearInterval(scrubTimerRef.current);
    };
  }, []);

  const submitSearch = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const q = searchDraft.trim();
      if (!q) return;
      setCommittedQuery(q);
      setActiveLetter('All');
      setActiveTab('search');
      setSelectedItem(null);
      setFullscreenPlayerOpen(false);
      setPage(1);
      setFocusedIdx(0);
      setCarouselPairIdx(0);
      setFocusZone('grid');
      searchInputRef.current?.blur();
    },
    [searchDraft]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (searchKeyboardOpen || customSourceKeyboardOpen) return;

      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          e.preventDefault();
          target.blur();
        }
        return;
      }

      const lower = e.key.toLowerCase();
      const isSelectKey =
        e.key === 'Enter' ||
        lower === 'a' ||
        lower === 'y' ||
        e.key === 'Select' ||
        e.code === 'GamepadSquare';
      const isSearchKey =
        lower === 't' || lower === 'x' || lower === 'z' || e.code === 'GamepadTriangle';

      if (liveTvFullscreenOpen) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (liveControlsVisible) {
            vibrateSoftToggle();
            setLiveControlIdx((c) => ((c + 3) % 4) as 0 | 1 | 2 | 3);
            bumpLiveOsd();
          } else {
            stepLiveChannel(-1);
          }
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (liveControlsVisible) {
            vibrateSoftToggle();
            setLiveControlIdx((c) => ((c + 1) % 4) as 0 | 1 | 2 | 3);
            bumpLiveOsd();
          } else {
            stepLiveChannel(1);
          }
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          vibrateSoftToggle();
          if (liveControlsVisible) {
            setLiveControlsVisible(false);
            showLiveChannelBanner();
          } else {
            bumpLiveOsd();
          }
          return;
        }
        if (lower === 'q' || e.key === '[' || e.key === 'PageUp') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          stepLiveChannel(-1);
          return;
        }
        if (lower === 'e' || e.key === ']' || e.key === 'PageDown') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          stepLiveChannel(1);
          return;
        }
        if (isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          vibrateSoftToggle();
          if (!liveControlsVisible) {
            bumpLiveOsd();
          } else {
            if (liveControlIdx === 0) {
              stepLiveChannel(-1);
              bumpLiveOsd();
            } else if (liveControlIdx === 1) {
              stepLiveChannel(1);
              bumpLiveOsd();
            } else if (liveControlIdx === 2 && activeLiveChannel) {
              toggleLiveFavorite(activeLiveChannel);
              bumpLiveOsd();
            } else if (liveControlIdx === 3) {
              cycleLiveAspectMode();
            }
          }
          return;
        }
        if (lower === 'f') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (activeLiveChannel) toggleLiveFavorite(activeLiveChannel);
          showLiveChannelBanner();
          return;
        }
        if (lower === 'v' || lower === 'c' || isSearchKey) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          cycleLiveAspectMode();
          return;
        }
        if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          vibrateSoftBump();
          if (liveControlsVisible) {
            setLiveControlsVisible(false);
          } else {
            setLiveTvFullscreenOpen(false);
          }
          return;
        }
        return;
      }

      if (deleteSourceConfirm) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          vibrateSoftToggle();
          setDeleteSourceConfirm((cur) =>
            cur ? { ...cur, choice: cur.choice === 'yes' ? 'no' : 'yes' } : null
          );
        } else if (isSelectKey) {
          if (deleteSourceConfirm.choice === 'yes') {
            confirmDeleteCustomSource(deleteSourceConfirm.source);
          } else {
            vibrateSoftToggle();
            setDeleteSourceConfirm(null);
          }
        } else if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
          vibrateSoftToggle();
          setDeleteSourceConfirm(null);
        }
        return;
      }

      if (resumePromptState) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          vibrateSoftToggle();
          setResumePromptState((cur) =>
            cur ? { ...cur, choice: cur.choice === 'yes' ? 'no' : 'yes' } : null
          );
        } else if (isSelectKey) {
          confirmResumePrompt(resumePromptState.choice);
        } else if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
          vibrateSoftToggle();
          setResumePromptState(null);
        }
        return;
      }

      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        vibrateSoftBump();
        if (fullscreenPlayerOpen) {
          if (fsControlsVisible) {
            setFsControlsVisible(false);
            if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
          } else {
            if (selectedItem && hlsVideoRef.current) {
              savePlaybackProgress(
                getProgressStorageKey(selectedItem, currentSeason, activeEpisodeId),
                hlsVideoRef.current.currentTime,
                hlsVideoRef.current.duration
              );
            }
            setFullscreenPlayerOpen(false);
          }
        } else if (seriesPickerStep === 'episode') {
          setSeriesPickerStep('season');
          setEpisodeMenuOpen(false);
          setSeasonMenuOpen(true);
        } else if (seriesPickerStep === 'season' || seasonMenuOpen || episodeMenuOpen) {
          setSeriesPickerStep('closed');
          setSeasonMenuOpen(false);
          setEpisodeMenuOpen(false);
        } else if (selectedItem) {
          setSelectedItem(null);
          setPreviewPlaying(false);
        } else if (activeTab === 'liveTv' && activeLiveGenre === 'countries' && selectedLiveCountry) {
          setSelectedLiveCountry(null);
          setCountryChannels([]);
          setPage(1);
          setFocusedIdx(0);
          setFocusZone('grid');
        } else {
          onClose();
        }
        return;
      }

      if (isSearchKey && !fullscreenPlayerOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        vibrateSoftToggle();
        setSearchKeyboardOpen(true);
        return;
      }

      if (selectedItem) {
        if (fullscreenPlayerOpen) {
          const v = hlsVideoRef.current;
          const seekPlayerDelta = (deltaSec: number) => {
            if (v) {
              const nextT = Math.max(0, Math.min(v.duration || 99999, v.currentTime + deltaSec));
              v.currentTime = nextT;
              setFsCurrentTime(nextT);
            } else if (fsIframeRef.current?.contentWindow) {
              const nextT = Math.max(0, fsCurrentTime + deltaSec);
              setFsCurrentTime(nextT);
              fsIframeRef.current.contentWindow.postMessage(
                JSON.stringify({ event: 'command', func: 'seekTo', args: [nextT, true] }),
                '*'
              );
            }
          };
          const canStepPrevNext =
            (selectedItem.mediaType === 'tvshows' && episodes.length > 1) || items.length > 1;
          const fsOrder: Array<'prevEp' | 'rw' | 'playPause' | 'ff' | 'nextEp' | 'cc' | 'aspect'> = [
            ...(canStepPrevNext ? (['prevEp'] as const) : []),
            'rw',
            'playPause',
            'ff',
            ...(canStepPrevNext ? (['nextEp'] as const) : []),
            'cc',
            'aspect',
          ];

          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            vibrateSoftToggle();
            if (!fsControlsVisible) {
              bumpFsOsd();
            } else {
              bumpFsOsd();
              setFsFocusedControl((cur) => {
                const idx = fsOrder.indexOf(cur);
                const safe = idx >= 0 ? idx : Math.max(0, fsOrder.indexOf('playPause'));
                return fsOrder[(safe - 1 + fsOrder.length) % fsOrder.length];
              });
            }
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            vibrateSoftToggle();
            if (!fsControlsVisible) {
              bumpFsOsd();
            } else {
              bumpFsOsd();
              setFsFocusedControl((cur) => {
                const idx = fsOrder.indexOf(cur);
                const safe = idx >= 0 ? idx : Math.max(0, fsOrder.indexOf('playPause'));
                return fsOrder[(safe + 1) % fsOrder.length];
              });
            }
            return;
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            vibrateSoftToggle();
            bumpFsOsd();
            return;
          }
          if (lower === ' ' || isSelectKey || lower === 'p') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            vibrateSoftToggle();
            if (!fsControlsVisible && lower !== 'p' && lower !== ' ') {
              bumpFsOsd();
              return;
            }
            const act = lower === 'p' || lower === ' ' ? 'playPause' : fsFocusedControl;
            if (act !== 'aspect') bumpFsOsd();
            if (act === 'prevEp') {
              void stepEpisode(-1);
            } else if (act === 'nextEp') {
              void stepEpisode(1);
            } else if (act === 'rw') {
              seekPlayerDelta(-10);
            } else if (act === 'ff') {
              seekPlayerDelta(10);
            } else if (act === 'cc') {
              cycleCcMode();
            } else if (act === 'aspect') {
              cycleAspectMode();
            } else {
              toggleFsPlayPause();
            }
            return;
          }
          if (lower === 'v') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            cycleAspectMode();
            return;
          }
          bumpFsOsd();
          if (lower === 'c') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            cycleCcMode();
            return;
          }
          if (e.key === '[' || lower === 'q' || e.key === 'PageUp') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (!stepEpisode(-1) && v) {
              v.currentTime = Math.max(0, v.currentTime - 30);
            }
            return;
          }
          if (e.key === ']' || lower === 'e' || e.key === 'PageDown') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (!stepEpisode(1) && v) {
              v.currentTime = Math.min(v.duration || 99999, v.currentTime + 30);
            }
            return;
          }
          if (e.key === ',' || e.key === '<') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (!e.repeat) startCassetteScrub(-1);
            return;
          }
          if (e.key === '.' || e.key === '>') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (!e.repeat) startCassetteScrub(1);
            return;
          }
          if (lower === 'f') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (selectedItem) toggleFavorite(selectedItem);
            bumpFsOsd();
            return;
          }
          return;
        }

        // Unified Series Picker (Season -> Episode in one overlay window)
        if ((seriesPickerStep === 'season' || (seasonMenuOpen && seriesPickerStep === 'closed')) && seasons.length > 0) {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setSeasonOptionIdx((i) => (i + 1) % seasons.length);
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setSeasonOptionIdx((i) => (i - 1 + seasons.length) % seasons.length);
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setSeasonOptionIdx((i) => Math.min(seasons.length - 1, i + 3));
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setSeasonOptionIdx((i) => Math.max(0, i - 3));
            return;
          }
          if (isSelectKey) {
            e.preventDefault();
            e.stopPropagation();
            const chosen = seasons[seasonOptionIdx] ?? seasons[0];
            if (chosen !== undefined) void changeSeason(chosen, true);
            else {
              setSeriesPickerStep('closed');
              setSeasonMenuOpen(false);
              setDetailFocusZone('fullscreen');
            }
            return;
          }
          return;
        }

        if ((seriesPickerStep === 'episode' || (episodeMenuOpen && seriesPickerStep === 'closed')) && episodes.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setEpisodeOptionIdx((i) => (i + 1) % episodes.length);
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setEpisodeOptionIdx((i) => (i - 1 + episodes.length) % episodes.length);
            return;
          }
          if (isSelectKey) {
            e.preventDefault();
            e.stopPropagation();
            const chosen = episodes[episodeOptionIdx] ?? episodes[0];
            setSeriesPickerStep('closed');
            setEpisodeMenuOpen(false);
            setSeriesSelectionConfirmed(true);
            if (chosen) void loadEpisodePlayer(chosen._id, true);
            return;
          }
          return;
        }

        if (lower === 'f') {
          e.preventDefault();
          e.stopPropagation();
          toggleFavorite(selectedItem);
          return;
        }
        if (lower === 'p') {
          e.preventDefault();
          e.stopPropagation();
          togglePreviewPlayback();
          return;
        }

        const hasSeeMore = !detailLoading && (selectedItem.overview || '').trim().length > 90;
        const leftActionOrder: DetailFocusZone[] = ['fullscreen', 'favorite', 'download'];

        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (detailFocusZone === 'seemore') {
            setDetailFocusZone('preview');
          } else if (leftActionOrder.includes(detailFocusZone)) {
            setDetailFocusZone(hasSeeMore ? 'seemore' : 'preview');
          }
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (detailFocusZone === 'preview') {
            setDetailFocusZone(hasSeeMore ? 'seemore' : 'fullscreen');
          } else if (detailFocusZone === 'seemore') {
            setDetailFocusZone('fullscreen');
          }
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          const idx = leftActionOrder.indexOf(detailFocusZone);
          if (idx > 0) setDetailFocusZone(leftActionOrder[idx - 1]);
          else if (idx === 0) setDetailFocusZone('preview');
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (detailFocusZone === 'preview' || detailFocusZone === 'seemore') {
            setDetailFocusZone('fullscreen');
            return;
          }
          const idx = leftActionOrder.indexOf(detailFocusZone);
          if (idx >= 0 && idx < leftActionOrder.length - 1) {
            setDetailFocusZone(leftActionOrder[idx + 1]);
          }
          return;
        }
        if (isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocusZone === 'preview') {
            togglePreviewPlayback();
          } else if (detailFocusZone === 'favorite') {
            toggleFavorite(selectedItem);
          } else if (detailFocusZone === 'download') {
            toggleDownloadItem(selectedItem);
          } else if (detailFocusZone === 'seemore') {
            vibrateSoftToggle();
            setDescExpanded((v) => !v);
          } else {
            handleWatchActivation();
          }
          return;
        }
        return;
      }

      if (lower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        const activeGridIdx = gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx;
        if (activeTab === 'liveTv' && !isSelectingLiveCountry) {
          const ch = pagedLiveChannels[activeGridIdx];
          if (ch) toggleLiveFavorite(ch);
        } else if (!isSelectingLiveCountry) {
          const targetCard = displayedMediaItems[activeGridIdx];
          if (targetCard) toggleFavorite(targetCard);
        }
        return;
      }

      if (lower === 'q' || e.key === '[') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setActiveLetter((cur) => stepAlphabetLetter(cur, -1));
        setPage(1);
        setFocusedIdx(0);
        return;
      }
      if (lower === 'e' || e.key === ']') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setActiveLetter((cur) => stepAlphabetLetter(cur, 1));
        setPage(1);
        setFocusedIdx(0);
        return;
      }

      const isLiveTab = activeTab === 'liveTv';
      const activeListCount = isLiveTab
        ? isSelectingLiveCountry
          ? pagedCountries.length
          : pagedLiveChannels.length
        : displayedMediaItems.length;
      const activeTotalPages = isLiveTab ? liveTotalPages : totalPages;
      const activeHasMore = isLiveTab ? false : hasMore;

      if (e.key === 'PageUp' && page > 1) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setPage((p) => Math.max(1, p - 1));
        return;
      }
      if (e.key === 'PageDown' && (page < activeTotalPages || activeHasMore)) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setPage((p) => p + 1);
        return;
      }

      const cols = gridCols;
      if (focusZone === 'search') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (headerControlIdx > 0) {
            setHeaderControlIdx((c) => Math.max(0, c - 1) as 0 | 1 | 2 | 3);
          } else {
            setFocusZone('tabs');
          }
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setHeaderControlIdx((c) => ((c + 1) % 4) as 0 | 1 | 2 | 3);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone('tabs');
        } else if (isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (headerControlIdx === 1) cycleGridZoom();
          else if (headerControlIdx === 2) void enterLiveTvMode();
          else if (headerControlIdx === 3) setCustomSourceKeyboardOpen(true);
          else setSearchKeyboardOpen(true);
        }
        return;
      }

      const hasGenreRibbon = activeTab === 'categories' || activeTab === 'anime' || activeTab === 'liveTv';

      if (focusZone === 'tabs') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          const idx = NETFLIX_TABS.findIndex((t) => t.id === activeTab);
          if (idx === NETFLIX_TABS.length - 1) {
            vibrateSoftToggle();
            setHeaderControlIdx(0);
            setFocusZone('search');
          } else {
            const next = NETFLIX_TABS[Math.max(0, idx) + 1];
            switchSectionWithMemory(next.id, activeGenre, 'tabs');
          }
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          const idx = NETFLIX_TABS.findIndex((t) => t.id === activeTab);
          const prev = NETFLIX_TABS[(Math.max(0, idx) - 1 + NETFLIX_TABS.length) % NETFLIX_TABS.length];
          switchSectionWithMemory(prev.id, activeGenre, 'tabs');
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setHeaderControlIdx(0);
          setFocusZone('search');
        } else if (e.key === 'ArrowDown' || isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone(hasGenreRibbon ? 'genres' : 'grid');
        }
        return;
      }

      if (focusZone === 'genres') {
        if (activeTab === 'anime') {
          const gIdx = ANIME_GENRE_FILTERS.findIndex((g) => g.id === activeAnimeGenre);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setCommittedQuery('');
            setSearchDraft('');
            setActiveAnimeGenre(ANIME_GENRE_FILTERS[(Math.max(0, gIdx) + 1) % ANIME_GENRE_FILTERS.length].id);
            setPage(1);
            setFocusedIdx(0);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setCommittedQuery('');
            setSearchDraft('');
            setActiveAnimeGenre(
              ANIME_GENRE_FILTERS[(Math.max(0, gIdx) - 1 + ANIME_GENRE_FILTERS.length) % ANIME_GENRE_FILTERS.length].id
            );
            setPage(1);
            setFocusedIdx(0);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setFocusZone('tabs');
          } else if (e.key === 'ArrowDown' || isSelectKey) {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setFocusZone('grid');
          }
          return;
        }
        if (activeTab === 'liveTv') {
          const gIdx = LIVE_TV_GENRES.findIndex((g) => g.id === activeLiveGenre);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setCommittedQuery('');
            setSearchDraft('');
            setActiveLiveGenre(LIVE_TV_GENRES[(Math.max(0, gIdx) + 1) % LIVE_TV_GENRES.length].id);
            setSelectedLiveCountry(null);
            setPage(1);
            setFocusedIdx(0);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setCommittedQuery('');
            setSearchDraft('');
            setActiveLiveGenre(
              LIVE_TV_GENRES[(Math.max(0, gIdx) - 1 + LIVE_TV_GENRES.length) % LIVE_TV_GENRES.length].id
            );
            setSelectedLiveCountry(null);
            setPage(1);
            setFocusedIdx(0);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setFocusZone('tabs');
          } else if (e.key === 'ArrowDown' || isSelectKey) {
            e.preventDefault();
            e.stopPropagation();
            vibrateSoftToggle();
            setFocusZone('grid');
          }
          return;
        }
        const gIdx = GENRE_FILTERS.findIndex((g) => g.id === activeGenre);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          switchSectionWithMemory('categories', GENRE_FILTERS[(Math.max(0, gIdx) + 1) % GENRE_FILTERS.length].id, 'genres');
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          switchSectionWithMemory(
            'categories',
            GENRE_FILTERS[(Math.max(0, gIdx) - 1 + GENRE_FILTERS.length) % GENRE_FILTERS.length].id,
            'genres'
          );
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone('tabs');
        } else if (e.key === 'ArrowDown' || isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone('grid');
        }
        return;
      }

      if (focusZone === 'alphabet') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setActiveLetter((cur) => stepAlphabetLetter(cur, -1));
          setPage(1);
          setFocusedIdx(0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setActiveLetter((cur) => stepAlphabetLetter(cur, 1));
          setPage(1);
          setFocusedIdx(0);
        } else if (e.key === 'ArrowUp' || isSelectKey) {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          setFocusZone('grid');
        }
        return;
      }

      if (gridCols === 2 && activeListCount > 0) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (focusedIdx === 0 && activeListCount > carouselPairIdx + 1) {
            setFocusedIdx(1);
          } else if (carouselPairIdx + 2 < activeListCount) {
            setCarouselPairIdx((c) => c + 2);
            setFocusedIdx(0);
          } else if (page < activeTotalPages || activeHasMore) {
            setPage((p) => p + 1);
            setCarouselPairIdx(0);
            setFocusedIdx(0);
          }
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (focusedIdx === 1) {
            setFocusedIdx(0);
          } else if (carouselPairIdx >= 2) {
            setCarouselPairIdx((c) => Math.max(0, c - 2));
            setFocusedIdx(1);
          } else if (page > 1) {
            setPage((p) => Math.max(1, p - 1));
            setCarouselPairIdx(0);
            setFocusedIdx(0);
          }
          return;
        }
      }

      if (e.key === 'ArrowRight' && activeListCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx % cols === cols - 1 && (page < activeTotalPages || activeHasMore)) {
          const row = Math.floor(focusedIdx / cols);
          pendingFocusIdxRef.current = row * cols;
          setPage((p) => p + 1);
        } else {
          setFocusedIdx((p) => (p + 1 < activeListCount ? p + 1 : 0));
        }
      } else if (e.key === 'ArrowLeft' && activeListCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx % cols === 0 && page > 1) {
          const row = Math.floor(focusedIdx / cols);
          pendingFocusIdxRef.current = row * cols + (cols - 1);
          setPage((p) => Math.max(1, p - 1));
        } else {
          setFocusedIdx((p) => (p - 1 >= 0 ? p - 1 : activeListCount - 1));
        }
      } else if (e.key === 'ArrowDown' && activeListCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx + cols < activeListCount) {
          setFocusedIdx((p) => p + cols);
        } else {
          setFocusZone('alphabet');
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        if (focusedIdx - cols >= 0) {
          setFocusedIdx((p) => p - cols);
        } else {
          setFocusZone(hasGenreRibbon ? 'genres' : 'tabs');
        }
      } else if (isSelectKey) {
        const pickedIdx = gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx;
        if (isLiveTab) {
          if (isSelectingLiveCountry) {
            const ctry = pagedCountries[pickedIdx];
            if (ctry) {
              e.preventDefault();
              e.stopPropagation();
              void openLiveCountry(ctry);
            }
          } else {
            const ch = pagedLiveChannels[pickedIdx];
            if (ch) {
              e.preventDefault();
              e.stopPropagation();
              openLiveChannelFullscreen(ch, false);
            }
          }
        } else if (displayedMediaItems[pickedIdx]) {
          e.preventDefault();
          e.stopPropagation();
          openPreview(displayedMediaItems[pickedIdx]);
        }
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === ',' || ev.key === '<' || ev.key === '.' || ev.key === '>') {
        stopCassetteScrub();
      }
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
      stopCassetteScrub();
    };
  }, [
    activeAnimeGenre,
    activeEpisodeId,
    activeGenre,
    activeLiveChannel,
    activeLiveGenre,
    activeTab,
    bumpFsOsd,
    carouselPairIdx,
    changeSeason,
    confirmDeleteCustomSource,
    confirmResumePrompt,
    currentSeason,
    customSourceKeyboardOpen,
    cycleAspectMode,
    cycleCcMode,
    cycleGridZoom,
    cycleLiveAspectMode,
    deleteSourceConfirm,
    detailFocusZone,
    detailLoading,
    displayedMediaItems,
    embeds,
    enterFullscreen,
    enterLiveTvMode,
    episodeMenuOpen,
    episodeOptionIdx,
    episodes,
    focusZone,
    focusedIdx,
    fsControlsVisible,
    fsCurrentTime,
    fsFocusedControl,
    fullscreenPlayerOpen,
    getProgressStorageKey,
    gridCols,
    handleWatchActivation,
    hasMore,
    headerControlIdx,
    isSelectingLiveCountry,
    items,
    liveControlIdx,
    liveControlsVisible,
    liveTotalPages,
    liveTvFullscreenOpen,
    bumpLiveOsd,
    loadEpisodePlayer,
    onClose,
    openLiveChannelFullscreen,
    openLiveCountry,
    openPreview,
    page,
    pagedCountries,
    pagedLiveChannels,
    resumePromptState,
    savePlaybackProgress,
    searchKeyboardOpen,
    seasonMenuOpen,
    seasonOptionIdx,
    seasons,
    selectedEmbedIdx,
    selectedItem,
    selectedLiveCountry,
    seriesPickerStep,
    startCassetteScrub,
    stepEpisode,
    stepLiveChannel,
    stopCassetteScrub,
    switchSectionWithMemory,
    toggleDownloadItem,
    toggleFavorite,
    toggleLiveFavorite,
    toggleFsPlayPause,
    togglePreviewPlayback,
    totalPages,
  ]);

  useEffect(() => {
    const onFrameMessage = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === 'object' && ev.data.type === 'skyline-browser-escape') {
        setFullscreenPlayerOpen(false);
      }
    };
    window.addEventListener('message', onFrameMessage);
    return () => window.removeEventListener('message', onFrameMessage);
  }, []);

  const h = metrics.viewportHeight;
  const padX = Math.max(24, Math.round(metrics.screenMargin * 0.9));
  const bg = '#141414';
  const cardBg = '#1F1F24';
  const netflixRed = '#E50914';

  const activeFullscreenUrl = useMemo(() => {
    if (!playEmbedUrl) return '';
    if (
      playEmbedUrl.startsWith('/api/video/hls') ||
      playEmbedUrl.startsWith('/api/lamovie/hls') ||
      playEmbedUrl.startsWith('/api/watched/hls')
    ) {
      return playEmbedUrl;
    }
    if (/^https?:\/\//i.test(playEmbedUrl)) {
      if (/(bysedikamoum\.com|mega\.nz\/embed|youtube\.com\/embed|voe\.sx|doodstream\.com|zarato\.top)/i.test(playEmbedUrl)) {
        return playEmbedUrl;
      }
      return `/api/lamovie/embed?url=${encodeURIComponent(playEmbedUrl)}`;
    }
    return playEmbedUrl;
  }, [playEmbedUrl]);

  const tryFailoverToAlternateServer = useCallback(() => {
    if (embeds.length < 2) return false;
    failedEmbedUrlsRef.current.add(playEmbedUrl);
    const nextIdx = embeds.findIndex(
      (emb, idx) => idx !== selectedEmbedIdx && emb.url && !failedEmbedUrlsRef.current.has(emb.url)
    );
    if (nextIdx >= 0 && embeds[nextIdx]) {
      setSelectedEmbedIdx(nextIdx);
      setPlayEmbedUrl(embeds[nextIdx].url);
      setFsVideoReady(false);
      return true;
    }
    return false;
  }, [embeds, playEmbedUrl, selectedEmbedIdx]);

  const advanceAfterPlaybackFailure = useCallback(() => {
    if (tryFailoverToAlternateServer()) return;
    const maxSkips = Math.min(12, Math.max(2, items.length));
    if (consecutiveTitleSkipCountRef.current < maxSkips) {
      consecutiveTitleSkipCountRef.current += 1;
      if (stepEpisode(1)) return;
    }
    setFsVideoReady(true);
    setFsBackdropStage('playing');
  }, [items.length, stepEpisode, tryFailoverToAlternateServer]);

  useEffect(() => {
    if (!fullscreenPlayerOpen || fsVideoReady || !resolvedStream || resolvedStream.loading) {
      return;
    }
    if (resolvedStream.kind === 'iframe') {
      const timer = window.setTimeout(() => {
        revealFullscreenVideo();
      }, 1800);
      return () => window.clearTimeout(timer);
    }
    hlsProgressTimestampRef.current = Date.now();
    let timerId = 0;
    const scheduleLoadCheck = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!hlsVideoRef.current || hlsVideoRef.current.readyState >= 2 || hlsVideoRef.current.currentTime > 0) {
          revealFullscreenVideo();
          return;
        }
        const msSinceHlsActivity = Date.now() - hlsProgressTimestampRef.current;
        if (msSinceHlsActivity < 7000) {
          scheduleLoadCheck(6000);
          return;
        }
        advanceAfterPlaybackFailure();
      }, delayMs);
    };
    scheduleLoadCheck(11000);
    return () => window.clearTimeout(timerId);
  }, [advanceAfterPlaybackFailure, fullscreenPlayerOpen, fsVideoReady, resolvedStream, revealFullscreenVideo]);

  useEffect(() => {
    if (!fullscreenPlayerOpen) return;
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string } | string | null;
      if (data && typeof data === 'object' && data.type === 'skyline-embed-error') {
        if (iframeReadyTimerRef.current) window.clearTimeout(iframeReadyTimerRef.current);
        advanceAfterPlaybackFailure();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [advanceAfterPlaybackFailure, fullscreenPlayerOpen]);

  // Fast Direct HLS/MP4 Stream Resolution for Watched.cx, Fli.cx, Levidia & LaMovie
  useEffect(() => {
    if (!fullscreenPlayerOpen || !playEmbedUrl) {
      setResolvedStream(null);
      return;
    }
    let decodedPlayUrl = playEmbedUrl;
    try {
      decodedPlayUrl = decodeURIComponent(playEmbedUrl);
    } catch {
      decodedPlayUrl = playEmbedUrl;
    }
    if (
      playEmbedUrl.startsWith('/api/video/hls') ||
      playEmbedUrl.startsWith('/api/lamovie/hls') ||
      playEmbedUrl.startsWith('/api/watched/hls') ||
      playEmbedUrl.startsWith('/api/daddy/hls') ||
      playEmbedUrl.startsWith('/api/iptvweb/hls') ||
      /\.(mp4|m3u8|webm)(\?|$)/i.test(decodedPlayUrl)
    ) {
      const isExplicitMp4 =
        playEmbedUrl.includes('kind=mp4') ||
        /voltality\.xyz/i.test(decodedPlayUrl) ||
        (/\.(mp4|webm|m4v)(\?|$)/i.test(decodedPlayUrl) && !decodedPlayUrl.includes('.m3u8'));
      const isExplicitM3u8 =
        !playEmbedUrl.includes('kind=mp4') &&
        (/\.m3u8(\?|$)/i.test(decodedPlayUrl) ||
          playEmbedUrl.startsWith('/api/video/hls') ||
          playEmbedUrl.startsWith('/api/lamovie/hls') ||
          playEmbedUrl.startsWith('/api/daddy/hls') ||
          playEmbedUrl.startsWith('/api/iptvweb/hls'));

      if (isExplicitMp4 || isExplicitM3u8) {
        setResolvedStream({
          loading: false,
          kind: isExplicitMp4 ? 'mp4' : 'hls',
          url: playEmbedUrl,
          fallbackEmbedUrl: playEmbedUrl,
        });
        return;
      }

      // Sniff proxy Content-Type so extensionless Watched/Anime MP4 links never hit hls.js
      let cancelled = false;
      setResolvedStream({ loading: true, kind: 'hls', url: '', fallbackEmbedUrl: playEmbedUrl });
      fetch(playEmbedUrl, { headers: { Range: 'bytes=0-1' } })
        .then((r) => {
          if (cancelled) return;
          const ct = (r.headers.get('content-type') || '').toLowerCase();
          const detectedKind =
            ct.includes('video/mp4') || ct.includes('video/webm') || ct.includes('octet-stream')
              ? 'mp4'
              : 'hls';
          setResolvedStream({
            loading: false,
            kind: detectedKind,
            url: playEmbedUrl,
            fallbackEmbedUrl: playEmbedUrl,
          });
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedStream({
              loading: false,
              kind: 'hls',
              url: playEmbedUrl,
              fallbackEmbedUrl: playEmbedUrl,
            });
          }
        });
      return () => {
        cancelled = true;
      };
    }
    let cancelled = false;
    if (playEmbedUrl.startsWith('/api/video/resolve')) {
      setResolvedStream({ loading: true, kind: 'hls', url: '', fallbackEmbedUrl: activeFullscreenUrl });
      fetch(playEmbedUrl)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { ok?: boolean; kind?: 'hls' | 'mp4'; proxyUrl?: string; streamUrl?: string } | null) => {
          if (cancelled) return;
          if (d?.ok && (d.proxyUrl || d.streamUrl)) {
            setResolvedStream({
              loading: false,
              kind: d.kind || 'hls',
              url: d.proxyUrl || d.streamUrl!,
              fallbackEmbedUrl: activeFullscreenUrl,
            });
          } else {
            setResolvedStream({ loading: false, kind: 'iframe', url: activeFullscreenUrl, fallbackEmbedUrl: activeFullscreenUrl });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedStream({ loading: false, kind: 'iframe', url: activeFullscreenUrl, fallbackEmbedUrl: activeFullscreenUrl });
          }
        });
      return () => {
        cancelled = true;
      };
    }

    setResolvedStream({
      loading: true,
      kind: 'iframe',
      url: '',
      fallbackEmbedUrl: activeFullscreenUrl,
    });
    const sp = selectedItem?.sourceProvider;
    const provHint =
      sp === 'fanpelis' ||
      sp === 'watched' ||
      sp === 'flicx' ||
      sp === 'levidia' ||
      sp === 'bingebang' ||
      sp === 'uniquestream' ||
      sp === 'ramoflix'
        ? `&provider=${sp}`
        : '';
    fetch(`/api/lamovie/stream?url=${encodeURIComponent(playEmbedUrl)}${provHint}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            kind?: 'hls' | 'mp4';
            streamUrl?: string;
            proxyHlsUrl?: string;
            embedProxyUrl?: string;
          } | null
        ) => {
          if (cancelled) return;
          if (data?.ok && data.kind === 'hls' && data.proxyHlsUrl) {
            setResolvedStream({
              loading: false,
              kind: 'hls',
              url: data.proxyHlsUrl,
              fallbackEmbedUrl: data.embedProxyUrl || activeFullscreenUrl,
            });
          } else if (data?.ok && data.kind === 'mp4' && data.streamUrl) {
            setResolvedStream({
              loading: false,
              kind: 'mp4',
              url: data.streamUrl,
              fallbackEmbedUrl: data.embedProxyUrl || activeFullscreenUrl,
            });
          } else {
            setResolvedStream({
              loading: false,
              kind: 'iframe',
              url: data?.embedProxyUrl || activeFullscreenUrl,
              fallbackEmbedUrl: activeFullscreenUrl,
            });
          }
        }
      )
      .catch(() => {
        if (!cancelled) {
          setResolvedStream({
            loading: false,
            kind: 'iframe',
            url: activeFullscreenUrl,
            fallbackEmbedUrl: activeFullscreenUrl,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeFullscreenUrl, fullscreenPlayerOpen, playEmbedUrl, selectedItem?.id, selectedItem?.sourceProvider]);

  // Fetch & parse WebVTT cues when CC is toggled to English or Spanish
  useEffect(() => {
    if (!fullscreenPlayerOpen || ccMode === 'off') {
      setSubtitleCues([]);
      return;
    }
    const targetTrack =
      subtitles.find((t) => t.lang === ccMode) ||
      subtitles.find((t) => (t.label || '').toLowerCase().includes(ccMode === 'es' ? 'span' : 'eng')) ||
      subtitles[0];
    if (!targetTrack?.url) {
      setSubtitleCues([]);
      return;
    }
    let cancelled = false;
    const fetchUrl = targetTrack.url.startsWith('/api/')
      ? targetTrack.url
      : `/api/feeds/subtitle?url=${encodeURIComponent(targetTrack.url)}`;
    fetch(fetchUrl)
      .then((r) => (r.ok ? r.text() : ''))
      .then((txt) => {
        if (!cancelled) setSubtitleCues(parseVttCues(txt));
      })
      .catch(() => {
        if (!cancelled) setSubtitleCues([]);
      });
    return () => {
      cancelled = true;
    };
  }, [ccMode, fullscreenPlayerOpen, subtitles]);

  const activeSubtitleText = useMemo(() => {
    if (ccMode === 'off' || subtitleCues.length === 0) return '';
    const found = subtitleCues.find((c) => fsCurrentTime >= c.start && fsCurrentTime <= c.end);
    return found ? found.text : '';
  }, [ccMode, fsCurrentTime, subtitleCues]);

  // Attach hls.js: starts at low quality for instant buffering, ramps up cleanly to highest HD without ABR stutters
  useEffect(() => {
    const videoEl = hlsVideoRef.current;
    if (!fullscreenPlayerOpen || !resolvedStream || !videoEl) return;
    if (resolvedStream.kind !== 'hls' && resolvedStream.kind !== 'mp4') return;

    lastFsTimeSecRef.current = -1;
    setFsCurrentTime(0);
    setFsDuration(0);
    setFsPlaying(true);
    setFsControlsVisible(false);

    if (resolvedStream.kind === 'mp4') {
      videoEl.src = resolvedStream.url;
      videoEl.play().catch(() => {});
      return () => {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      };
    }

    if (Hls.isSupported()) {
      const isSlowNet = isSlowNetworkConnection();
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: 0,
        manifestLoadingTimeOut: 4500,
        levelLoadingTimeOut: 4500,
        fragLoadingTimeOut: 5500,
        abrEwmaDefaultEstimate: isSlowNet ? 1_800_000 : 5_500_000,
        abrBandWidthFactor: 0.9,
        abrBandWidthUpFactor: 0.72,
        abrEwmaFastVoD: 3.0,
        abrEwmaSlowVoD: 9.0,
        abrEwmaFastLive: 3.0,
        abrEwmaSlowLive: 9.0,
        capLevelToPlayerSize: false,
        maxBufferLength: 40,
        maxMaxBufferLength: 85,
        maxBufferHole: 0.5,
        nudgeMaxRetry: 5,
      });
      const stallTimes: number[] = [];
      let lastStallAt = Date.now();
      const vodRecoveryTimer = window.setInterval(() => {
        if (hls.autoLevelCapping >= 0 && Array.isArray(hls.levels) && hls.levels.length > 1) {
          if (Date.now() - lastStallAt >= 25_000) {
            const topIdx = hls.levels.length - 1;
            const nextCap = hls.autoLevelCapping + 1;
            if (nextCap >= topIdx) {
              hls.autoLevelCapping = -1;
              const maxH = Number(hls.levels[topIdx]?.height || 0);
              if (maxH >= 480) saveHlsMaxHeight(maxH);
            } else {
              hls.autoLevelCapping = nextCap;
              const nextH = Number(hls.levels[nextCap]?.height || 0);
              if (nextH >= 360) saveHlsMaxHeight(nextH);
            }
            lastStallAt = Date.now();
          }
        }
      }, 8_000);

      hlsInstanceRef.current = hls;
      hlsProgressTimestampRef.current = Date.now();
      hls.loadSource(resolvedStream.url);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        hlsProgressTimestampRef.current = Date.now();
        if (Array.isArray(data.levels) && data.levels.length > 0) {
          const savedMaxH = readSavedHlsMaxHeight();
          hls.autoLevelCapping = getHlsLevelCapIndex(data.levels, savedMaxH);
          hls.startLevel = 0;
        }
        if (Array.isArray(hls.audioTracks) && hls.audioTracks.length > 1) {
          const idx = hls.audioTracks.findIndex((tr) => {
            const l = `${tr.lang || ''} ${tr.name || ''}`.toLowerCase();
            return audioLang === 'es' ? /\b(es|spa|lat|cast)/i.test(l) : /\b(en|eng|orig)/i.test(l);
          });
          if (idx >= 0) hls.audioTrack = idx;
        }
        videoEl.play().catch(() => {});
      });
      hls.on(Hls.Events.FRAG_LOADING, () => {
        hlsProgressTimestampRef.current = Date.now();
      });
      hls.on(Hls.Events.FRAG_LOADED, () => {
        hlsProgressTimestampRef.current = Date.now();
      });
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        hlsProgressTimestampRef.current = Date.now();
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
          window.clearInterval(vodRecoveryTimer);
          hls.destroy();
          if (hlsInstanceRef.current === hls) hlsInstanceRef.current = null;
          advanceAfterPlaybackFailure();
        }
      });
      return () => {
        window.clearInterval(vodRecoveryTimer);
        if (hlsInstanceRef.current === hls) hlsInstanceRef.current = null;
        hls.destroy();
      };
    } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = resolvedStream.url;
      videoEl.play().catch(() => {});
    }
  }, [advanceAfterPlaybackFailure, audioLang, fullscreenPlayerOpen, resolvedStream?.kind, resolvedStream?.url]);

  // Attach hls.js to Fullscreen Live TV / Live Sports player (Low-Start -> Fast HD ABR + Fast Auto-Skip Dead Channels + Stall-Free Quality Recovery)
  useEffect(() => {
    const videoEl = liveVideoRef.current;
    if (!liveTvFullscreenOpen || !activeLiveChannel || !videoEl) return;
    const sessionSeq = liveSessionSeqRef.current;
    const safeAutoSkip = () => {
      if (sessionSeq !== liveSessionSeqRef.current) return;
      if (liveAutoSkipDoneSeqRef.current === sessionSeq) return;
      liveAutoSkipDoneSeqRef.current = sessionSeq;
      stepLiveChannel(lastZapDirectionRef.current, true);
    };
    const target = activeLiveChannel.proxyHlsUrl || activeLiveChannel.streamUrl;
    if (!target) {
      safeAutoSkip();
      return;
    }

    liveProgressTimestampRef.current = Date.now();
    if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
    const scheduleLiveGuard = (delayMs: number) => {
      liveSkipTimerRef.current = window.setTimeout(() => {
        if (sessionSeq !== liveSessionSeqRef.current) return;
        if (!liveVideoRef.current || liveVideoRef.current.readyState >= 2 || liveVideoRef.current.currentTime > 0) {
          revealLiveChannel();
          return;
        }
        if (Date.now() - liveProgressTimestampRef.current < 3200) {
          scheduleLiveGuard(3200);
          return;
        }
        safeAutoSkip();
      }, delayMs);
    };
    scheduleLiveGuard(4200);

    if (Hls.isSupported()) {
      const isSlowNet = isSlowNetworkConnection();
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: 0,
        manifestLoadingTimeOut: 4000,
        levelLoadingTimeOut: 4000,
        fragLoadingTimeOut: 4500,
        abrEwmaDefaultEstimate: isSlowNet ? 1_800_000 : 5_500_000,
        abrBandWidthFactor: 0.9,
        abrBandWidthUpFactor: 0.72,
        abrEwmaFastVoD: 3.0,
        abrEwmaSlowVoD: 9.0,
        abrEwmaFastLive: 3.0,
        abrEwmaSlowLive: 9.0,
        capLevelToPlayerSize: false,
        maxBufferLength: 24,
        maxMaxBufferLength: 48,
        maxBufferHole: 0.5,
        nudgeMaxRetry: 4,
      });
      const stallTimes: number[] = [];
      let lastStallAt = Date.now();
      const recoveryTimer = window.setInterval(() => {
        if (sessionSeq !== liveSessionSeqRef.current) return;
        if (hls.autoLevelCapping >= 0 && Array.isArray(hls.levels) && hls.levels.length > 1) {
          if (Date.now() - lastStallAt >= 25_000) {
            const topIdx = hls.levels.length - 1;
            const nextCap = hls.autoLevelCapping + 1;
            if (nextCap >= topIdx) {
              hls.autoLevelCapping = -1;
              const maxH = Number(hls.levels[topIdx]?.height || 0);
              if (maxH >= 480) saveHlsMaxHeight(maxH);
            } else {
              hls.autoLevelCapping = nextCap;
              const nextH = Number(hls.levels[nextCap]?.height || 0);
              if (nextH >= 360) saveHlsMaxHeight(nextH);
            }
            lastStallAt = Date.now();
          }
        }
      }, 8_000);

      hls.loadSource(target);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        liveProgressTimestampRef.current = Date.now();
        if (Array.isArray(data.levels) && data.levels.length > 0) {
          const savedMaxH = readSavedHlsMaxHeight();
          hls.autoLevelCapping = getHlsLevelCapIndex(data.levels, savedMaxH);
          hls.startLevel = 0;
        }
        videoEl.play().catch(() => {});
      });
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        liveProgressTimestampRef.current = Date.now();
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal && data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
          const now = Date.now();
          lastStallAt = now;
          stallTimes.push(now);
          while (stallTimes.length > 0 && now - stallTimes[0] > 12_000) {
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
          hls.destroy();
          safeAutoSkip();
        }
      });
      return () => {
        if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
        window.clearInterval(recoveryTimer);
        videoEl.pause();
        videoEl.removeAttribute('src');
        hls.destroy();
      };
    } else {
      videoEl.src = target;
      videoEl.play().catch(() => {});
      return () => {
        if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
        videoEl.pause();
        videoEl.removeAttribute('src');
      };
    }
  }, [liveTvFullscreenOpen, activeLiveChannel?.id, activeLiveChannel?.proxyHlsUrl, activeLiveChannel?.streamUrl, revealLiveChannel, stepLiveChannel]);

  // Lightweight upcoming-channel signal pre-verification (starts early and marks bad streams without restarting on ready)
  useEffect(() => {
    if (!liveTvFullscreenOpen || !activeLiveChannel) return;
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      const pool = liveZapPoolRef.current.filter((c) => !brokenLiveIdsRef.current.has(c.id));
      if (pool.length <= 1) return;
      const curIdx = pool.findIndex((c) => c.id === activeLiveChannel.id);
      const base = curIdx >= 0 ? curIdx : Math.min(Math.max(0, liveZapCursorRef.current), pool.length - 1);
      const now = Date.now();
      let hops = 0;
      for (let stepTry = 1; stepTry <= pool.length && hops < 5; stepTry++) {
        if (cancelled) return;
        const cand = pool[(base + stepTry) % pool.length];
        if (!cand || cand.id === activeLiveChannel.id) continue;
        const cached = liveProbeCacheRef.current.get(cand.id);
        if (cached && now - cached.ts < 240_000) {
          if (cached.ok) {
            preverifiedNextIdRef.current = cand.id;
            return;
          }
          brokenLiveIdsRef.current.add(cand.id);
          continue;
        }
        const probeTarget = cand.proxyHlsUrl || cand.streamUrl;
        if (!probeTarget) continue;
        hops += 1;
        try {
          const res = await fetch(`/api/watched/probe?url=${encodeURIComponent(probeTarget)}`, {
            signal: ctrl.signal,
          });
          const data = (await res.json()) as { ok?: boolean };
          if (cancelled) return;
          const ok = Boolean(data?.ok);
          liveProbeCacheRef.current.set(cand.id, { ok, ts: Date.now() });
          if (ok) {
            preverifiedNextIdRef.current = cand.id;
            return;
          }
          brokenLiveIdsRef.current.add(cand.id);
        } catch {
          return;
        }
      }
    }, 700);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [liveTvFullscreenOpen, activeLiveChannel?.id]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Netflix Streaming Hub"
      data-testid="browser-view"
      className="animate-ns2-fade absolute inset-0 z-50 flex flex-col overflow-hidden select-none text-white"
      style={{ backgroundColor: bg }}
    >
      {/* Top Netflix Navigation + Search Bar + Slow-Reveal Genres Ribbon */}
      <div
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
        className="shrink-0 relative z-20"
      >
        <header
          className="shrink-0 flex items-center justify-between gap-3 border-b border-white/10"
          style={{
            paddingLeft: `${padX}px`,
            paddingRight: `${padX}px`,
            height: `${Math.max(54, Math.round(h * 0.11))}px`,
            background: 'linear-gradient(180deg, rgba(12,12,15,0.98) 0%, rgba(20,20,24,0.95) 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="netflix-brand-title"
              onClick={() => {
                setSearchDraft('');
                setCommittedQuery('');
                switchSectionWithMemory('forMe', 'all', 'grid');
              }}
              title="Netflix Home"
              aria-label="Netflix Home"
              className="shrink-0 flex items-center justify-center cursor-pointer focus:outline-none hover:opacity-90 transition-opacity"
            >
              <UiKitBrowserIcon size={Math.max(26, Math.round(h * 0.056))} />
            </button>

            <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
              {NETFLIX_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`netflix-tab-${tab.id}`}
                    onClick={() => switchSectionWithMemory(tab.id, activeGenre, 'grid')}
                    title={tab.label}
                    aria-label={tab.label}
                    className={`${
                      tab.iconOnly ? 'px-2 py-1.5' : 'px-2.5 py-1'
                    } rounded-md text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none transition-colors flex items-center gap-1.5 shrink-0`}
                    style={{
                      backgroundColor: active && focusZone === 'tabs' ? netflixRed : 'rgba(255,255,255,0.08)',
                      color: '#FFFFFF',
                      border: active
                        ? focusZone === 'tabs'
                          ? '2px solid #FFFFFF'
                          : `2px solid ${netflixRed}`
                        : '2px solid transparent',
                    }}
                  >
                    {tab.id === 'forMe' && <Sparkles className="w-3.5 h-3.5" />}
                    {tab.id === 'all' && <Layers className="w-3.5 h-3.5" />}
                    {tab.id === 'favorites' && <Star className="w-3.5 h-3.5 fill-current" />}
                    {tab.id === 'history' && <Clock className="w-3.5 h-3.5" />}
                    {tab.id === 'downloads' && <Download className="w-3.5 h-3.5" />}
                    {tab.id === 'movies' && <Film className="w-3.5 h-3.5" />}
                    {tab.id === 'series' && <Tv className="w-3.5 h-3.5" />}
                    {tab.id === 'anime' && <Sparkles className="w-3.5 h-3.5 text-rose-400" />}
                    {tab.id === 'liveTv' && <Tv className="w-3.5 h-3.5 text-emerald-400" />}
                    {tab.id === 'estrenos' && <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
                    {tab.id === 'tendencias' && <Flame className="w-3.5 h-3.5 text-orange-400" />}
                    {tab.id === 'categories' && <Sparkles className="w-3.5 h-3.5" />}
                    {!tab.iconOnly && <span>{tab.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <form onSubmit={submitSearch} className="flex items-center gap-1.5 shrink-0">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-white/60 absolute left-2.5 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid="netflix-search-input"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  onFocus={() => {
                    setFocusZone('search');
                    setHeaderControlIdx(0);
                  }}
                  onClick={() => {
                    setFocusZone('search');
                    setHeaderControlIdx(0);
                  }}
                  placeholder="Search"
                  className={`pl-8 pr-2.5 py-1.5 rounded-md text-xs bg-white/10 text-white placeholder-white/55 focus:outline-none select-text transition-all ${
                    focusZone === 'search' && headerControlIdx === 0
                      ? 'border-2 border-white ring-2 ring-white/40'
                      : 'border border-white/15 focus:border-[#E50914]'
                  }`}
                  style={{
                    width: '124px',
                    outline: 'none',
                  }}
                />
              </div>
              <button
                type="button"
                data-testid="netflix-grid-mode-btn"
                onClick={() => {
                  setFocusZone('search');
                  setHeaderControlIdx(1);
                  cycleGridZoom();
                }}
                title={`Grid ${gridCols}x${gridCols === 2 ? '1' : gridCols}`}
                aria-label="Toggle Grid View"
                className={`p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer focus:outline-none flex items-center justify-center shrink-0 transition-all ${
                  focusZone === 'search' && headerControlIdx === 1
                    ? 'border-2 border-white ring-2 ring-white/40'
                    : 'border border-transparent'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="netflix-tv-mode-btn"
                onClick={() => {
                  setFocusZone('search');
                  setHeaderControlIdx(2);
                  void enterLiveTvMode();
                }}
                title="TV Mode"
                aria-label="Live TV Mode"
                className={`p-1.5 rounded-md bg-emerald-600/85 hover:bg-emerald-500 text-white cursor-pointer focus:outline-none flex items-center justify-center shrink-0 transition-all ${
                  focusZone === 'search' && headerControlIdx === 2
                    ? 'border-2 border-white ring-2 ring-white/40'
                    : 'border border-transparent'
                }`}
              >
                <Tv className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="netflix-add-source-btn"
                onClick={() => {
                  vibrateSoftToggle();
                  setFocusZone('search');
                  setHeaderControlIdx(3);
                  setCustomSourceKeyboardOpen(true);
                }}
                disabled={customSourceParsing}
                title="Add Source"
                aria-label="Add Source"
                className={`p-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white cursor-pointer focus:outline-none flex items-center justify-center shrink-0 disabled:opacity-50 transition-all ${
                  focusZone === 'search' && headerControlIdx === 3
                    ? 'border-2 border-white ring-2 ring-white/40'
                    : 'border border-transparent'
                }`}
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </div>
        </header>

        {/* Custom Sources Management Bar (Left Red Delete Button per Source) */}
        {!selectedItem && customSources.length > 0 && (
          <div
            data-testid="netflix-custom-sources-bar"
            className="shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 border-b border-white/10 bg-[#17171C]"
            style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}
          >
            <span className="text-[11px] font-ud-bold uppercase tracking-wider text-white/55 shrink-0">
              Sources:
            </span>
            {customSources.map((src) => (
              <div
                key={src.id}
                data-testid={`custom-source-chip-${src.id}`}
                className="inline-flex items-center rounded-md overflow-hidden border border-white/15 bg-white/8 shrink-0"
              >
                <button
                  type="button"
                  data-testid={`delete-custom-source-${src.id}`}
                  onClick={() => {
                    vibrateSoftBump();
                    setDeleteSourceConfirm({ source: src, choice: 'no' });
                  }}
                  title={`Delete source ${src.name}`}
                  aria-label={`Delete source ${src.name}`}
                  className="px-2 py-1 bg-[#E50914] hover:bg-[#ff1b27] text-white cursor-pointer flex items-center justify-center focus:outline-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 py-1 text-xs font-ud-semibold text-white/90 whitespace-nowrap max-w-[200px] truncate">
                  {src.name} ({src.items.length})
                </span>
              </div>
            ))}
          </div>
        )}

        {customSourceNotice && (
          <div
            role="status"
            data-testid="netflix-custom-source-toast"
            className="absolute top-16 right-6 z-50 px-4 py-2 rounded-lg text-xs font-ud-bold text-white bg-black/90 border border-white/20 shadow-xl"
          >
            {customSourceNotice}
          </div>
        )}

        {/* Categories / Anime / Live TV Genre Filter Ribbon (Hidden by default; slow reveal over header/search hover or focus) */}
        {(() => {
          const showGenresRibbon =
            !selectedItem &&
            (activeTab === 'liveTv' ||
              (activeTab === 'categories' && activeGenre === 'sources') ||
              headerHovered ||
              focusZone === 'search' ||
              focusZone === 'tabs' ||
              focusZone === 'genres' ||
              isSelectingLiveCountry);
          return (
            <>
              {activeTab === 'categories' && !selectedItem && (
                <>
                  <div
                    data-testid="netflix-genre-bar"
                    className={`shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar border-white/10 transition-all duration-700 ease-in-out overflow-hidden ${
                      showGenresRibbon ? 'max-h-14 py-2 opacity-100 border-b' : 'max-h-0 py-0 opacity-0 border-b-0 pointer-events-none'
                    }`}
                    style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px`, backgroundColor: '#19191E' }}
                  >
                    {GENRE_FILTERS.map((g) => {
                      const active = activeGenre === g.id;
                      return (
                        <button
                          key={g.id}
                          ref={(el) => {
                            if (el && active && focusZone === 'genres') {
                              el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                            }
                          }}
                          type="button"
                          data-testid={`netflix-genre-${g.id}`}
                          onClick={() => switchSectionWithMemory('categories', g.id, 'genres')}
                          className="px-3 py-1 rounded text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none shrink-0"
                          style={{
                            backgroundColor: active && focusZone === 'genres' ? netflixRed : 'rgba(255,255,255,0.08)',
                            color: '#FFFFFF',
                            border: active
                              ? focusZone === 'genres'
                                ? '2px solid #FFFFFF'
                                : `2px solid ${netflixRed}`
                              : '2px solid transparent',
                          }}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>

                  {activeGenre === 'sources' && (
                    <div
                      data-testid="netflix-media-sources-bar"
                      className="shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/10 py-2 bg-[#141419]"
                      style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}
                    >
                      {MEDIA_SOURCE_OPTIONS.map((srcOpt) => {
                        const isSel = activeMediaSource === srcOpt.id;
                        return (
                          <button
                            key={srcOpt.id}
                            type="button"
                            data-testid={`netflix-media-source-${srcOpt.id}`}
                            onClick={() => {
                              vibrateSoftToggle();
                              setActiveMediaSource(srcOpt.id);
                              setPage(1);
                              setFocusedIdx(0);
                              setCarouselPairIdx(0);
                              setFocusZone('grid');
                            }}
                            className="px-3 py-1 rounded text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none shrink-0 transition-colors"
                            style={{
                              backgroundColor: isSel ? netflixRed : 'rgba(255,255,255,0.08)',
                              color: '#FFFFFF',
                              border: isSel ? '1.5px solid #FFFFFF' : '1.5px solid transparent',
                            }}
                          >
                            {srcOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'movies' && !selectedItem && (
                <div
                  data-testid="netflix-media-sources-bar"
                  className="shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/10 py-1.5 bg-[#141419]"
                  style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}
                >
                  <span className="text-[11px] font-ud-bold uppercase tracking-wider text-white/55 shrink-0">
                    Sources:
                  </span>
                  {MEDIA_SOURCE_OPTIONS.map((srcOpt) => {
                    const isSel = activeMediaSource === srcOpt.id;
                    return (
                      <button
                        key={srcOpt.id}
                        type="button"
                        data-testid={`netflix-media-source-${srcOpt.id}`}
                        onClick={() => {
                          vibrateSoftToggle();
                          setActiveMediaSource(srcOpt.id);
                          setPage(1);
                          setFocusedIdx(0);
                          setCarouselPairIdx(0);
                          setFocusZone('grid');
                        }}
                        className="px-3 py-1 rounded text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none shrink-0 transition-colors"
                        style={{
                          backgroundColor: isSel ? netflixRed : 'rgba(255,255,255,0.08)',
                          color: '#FFFFFF',
                          border: isSel ? '1.5px solid #FFFFFF' : '1.5px solid transparent',
                        }}
                      >
                        {srcOpt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'anime' && !selectedItem && (
                <div
                  data-testid="netflix-anime-genre-bar"
                  className={`shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar border-white/10 transition-all duration-700 ease-in-out overflow-hidden ${
                    showGenresRibbon ? 'max-h-14 py-2 opacity-100 border-b' : 'max-h-0 py-0 opacity-0 border-b-0 pointer-events-none'
                  }`}
                  style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px`, backgroundColor: '#19191E' }}
                >
                  {ANIME_GENRE_FILTERS.map((g) => {
                    const active = activeAnimeGenre === g.id;
                    return (
                      <button
                        key={g.id}
                        ref={(el) => {
                          if (el && active && focusZone === 'genres') {
                            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                          }
                        }}
                        type="button"
                        data-testid={`netflix-anime-genre-${g.id}`}
                        onClick={() => {
                          vibrateSoftToggle();
                          setCommittedQuery('');
                          setSearchDraft('');
                          setActiveAnimeGenre(g.id);
                          setPage(1);
                          setFocusedIdx(0);
                          setFocusZone('grid');
                        }}
                        className="px-3 py-1 rounded text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none shrink-0"
                        style={{
                          backgroundColor: active && focusZone === 'genres' ? netflixRed : 'rgba(255,255,255,0.08)',
                          color: '#FFFFFF',
                          border: active
                            ? focusZone === 'genres'
                              ? '2px solid #FFFFFF'
                              : `2px solid ${netflixRed}`
                            : '2px solid transparent',
                        }}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'liveTv' && !selectedItem && (
                <div
                  data-testid="netflix-live-genre-bar"
                  className={`shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar border-white/10 transition-all duration-700 ease-in-out overflow-hidden ${
                    showGenresRibbon ? 'max-h-14 py-2 opacity-100 border-b' : 'max-h-0 py-0 opacity-0 border-b-0 pointer-events-none'
                  }`}
                  style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px`, backgroundColor: '#19191E' }}
                >
                  {LIVE_TV_GENRES.map((g) => {
                    const active = activeLiveGenre === g.id;
                    return (
                      <button
                        key={g.id}
                        ref={(el) => {
                          if (el && active && focusZone === 'genres') {
                            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                          }
                        }}
                        type="button"
                        data-testid={`netflix-live-genre-${g.id}`}
                        onClick={() => {
                          vibrateSoftToggle();
                          setCommittedQuery('');
                          setSearchDraft('');
                          setActiveLiveGenre(g.id);
                          setSelectedLiveCountry(null);
                          setPage(1);
                          setFocusedIdx(0);
                          setFocusZone('grid');
                        }}
                        className="px-3 py-1 rounded text-xs font-ud-semibold whitespace-nowrap cursor-pointer focus:outline-none shrink-0"
                        style={{
                          backgroundColor: active && focusZone === 'genres' ? '#10B981' : 'rgba(255,255,255,0.08)',
                          color: '#FFFFFF',
                          border: active
                            ? focusZone === 'genres'
                              ? '2px solid #FFFFFF'
                              : '2px solid #10B981'
                            : '2px solid transparent',
                        }}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* Main Content: No-Scroll At-a-Glance Media Grid OR 21:9 Edge-to-Edge Widescreen Info Page */}
      <div
        className={`flex-1 min-h-0 relative ${selectedItem ? 'overflow-y-auto no-scrollbar' : 'overflow-hidden'}`}
        style={{
          paddingLeft: selectedItem ? '0px' : `${padX}px`,
          paddingRight: selectedItem ? '0px' : `${padX}px`,
          paddingTop: selectedItem ? '0px' : '12px',
          paddingBottom: selectedItem ? '12px' : '12px',
        }}
      >
        {selectedItem ? (
          <div data-testid="netflix-preview-page" className="flex flex-col h-full">
            {/* Top Half: Edge-to-Edge 21:9 Ultrawide Preview / Artwork Banner */}
            <div
              role="button"
              tabIndex={0}
              data-testid="netflix-preview-window"
              onClick={() => {
                setDetailFocusZone('preview');
                togglePreviewPlayback();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailFocusZone('preview');
                  togglePreviewPlayback();
                }
              }}
              className="relative w-full aspect-[21/9] max-h-[48%] shrink-0 overflow-hidden bg-black cursor-pointer group focus:outline-none transition-all"
              style={{
                boxShadow:
                  detailFocusZone === 'preview' ? 'inset 0 0 0 3px #FFFFFF' : 'none',
              }}
            >
              <img
                src={selectedItem.backdropUrl || selectedItem.posterUrl}
                alt={selectedItem.title}
                referrerPolicy="no-referrer"
                className={`relative z-0 w-full h-full object-cover transition-opacity duration-500 ${
                  previewStream && previewPlaying && !fullscreenPlayerOpen && previewVideoReady
                    ? 'opacity-0'
                    : 'opacity-100'
                }`}
              />
              {previewStream && previewPlaying && !fullscreenPlayerOpen && (
                <div
                  className={`absolute inset-0 z-10 overflow-hidden transition-opacity duration-500 ${
                    previewVideoReady ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  {previewStream.kind === 'youtube' && previewStream.youtubeId ? (
                    <iframe
                      ref={previewYtIframeRef}
                      key={`prev-${previewStream.youtubeId}`}
                      src={`https://www.youtube.com/embed/${previewStream.youtubeId}?autoplay=1&mute=1&controls=0&modestbranding=1&iv_load_policy=3&rel=0&playsinline=1&loop=1&playlist=${previewStream.youtubeId}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                      title={`${selectedItem.title} Preview`}
                      onLoad={() => {
                        const win = previewYtIframeRef.current?.contentWindow;
                        win?.postMessage(JSON.stringify({ event: 'listening' }), '*');
                        win?.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
                        startYoutubeFadeIn(win, previewMuted);
                        window.setTimeout(() => setPreviewVideoReady(true), 380);
                      }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      className="w-full h-full border-0 scale-[1.18] pointer-events-none"
                    />
                  ) : (
                    <HlsVideoPlayer
                      src={previewStream.url}
                      kind={previewStream.kind === 'mp4' ? 'mp4' : 'hls'}
                      muted={previewMuted}
                      volume={0.55}
                      fadeVolume
                      fadeInOnReady
                      loop
                      autoPlay
                      onReady={() => setPreviewVideoReady(true)}
                      onError={() => {
                        setPreviewVideoReady(false);
                        setPreviewStream(null);
                      }}
                      wrapperClassName="w-full h-full"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  )}
                </div>
              )}
              <div
                className="absolute inset-0 z-20 flex items-end justify-end p-3 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0) 58%, rgba(20,20,20,0.92) 100%)',
                }}
              >
                {previewStream ? (
                  <div className="flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setPreviewMuted((m) => !m);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-ud-bold text-white bg-black/75 hover:bg-black cursor-pointer"
                    >
                      {previewMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{previewMuted ? 'Muted' : 'Audio'}</span>
                    </button>
                    <span
                      data-testid="netflix-preview-toggle"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-ud-bold text-white"
                      style={{ backgroundColor: previewPlaying ? netflixRed : 'rgba(255,255,255,0.22)' }}
                    >
                      {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      <span>{previewPlaying ? 'Pause' : 'Play'}</span>
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Bottom Half: Big Bold Movie Title + Genres Side-by-Side, Metadata, Description, 1 Single Line Buttons */}
            <div
              className="flex-1 min-h-0 flex flex-col justify-between gap-2.5 pt-3"
              style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-4 flex-wrap">
                  <h2
                    className="font-ud-bold font-bold leading-tight text-white [overflow-wrap:normal] [word-break:normal] hyphens-none"
                    style={{ fontSize: `${Math.max(24, Math.round(h * 0.048))}px` }}
                  >
                    {formatCleanMediaTitle(selectedItem.title, selectedItem.year).title}
                  </h2>
                  {(() => {
                    const cleanGenres = cleanMediaGenres(selectedItem.genres, 3);
                    if (cleanGenres.length === 0) return null;
                    return (
                      <div
                        data-testid="netflix-detail-genres"
                        className="text-xs sm:text-sm font-ud-semibold text-white/80 whitespace-nowrap truncate shrink-0"
                      >
                        {cleanGenres.join(' / ')}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className="px-2.5 py-0.5 rounded text-[11px] font-ud-bold uppercase"
                    style={{ backgroundColor: netflixRed }}
                  >
                    {`${selectedItem.mediaType === 'tvshows' ? 'Series' : 'Movie'} · ${
                      selectedItem.sourceLabel ||
                      formatProviderDisplayName(selectedItem.sourceProvider, selectedItem.channel)
                    }`}
                  </span>
                  {selectedItem.year && (
                    <span className="text-xs text-white/75 font-ud-semibold">{selectedItem.year}</span>
                  )}
                  {detailActors.length > 0 && (
                    <span className="text-xs text-white/85 font-ud-medium">
                      {detailActors.slice(0, 2).join(', ')}
                    </span>
                  )}
                  {selectedItem.rating && (
                    <span className="text-xs font-ud-bold text-amber-400">★ {selectedItem.rating}</span>
                  )}
                  {selectedItem.runtime && (
                    <span className="text-xs text-white/75">{selectedItem.runtime}</span>
                  )}
                  {progressMap[selectedItem.id]?.timeSec >= 15 && (
                    <span
                      data-testid="netflix-detail-left-at"
                      className="inline-flex items-center gap-1 text-xs font-ud-bold text-emerald-400"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Left at {formatPlayerTime(progressMap[selectedItem.id].timeSec)}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <p className={`text-sm text-white/85 leading-relaxed ${descExpanded ? '' : 'line-clamp-2'}`}>
                    {detailLoading ? 'Loading streams & synopsis...' : selectedItem.overview}
                  </p>
                  {!detailLoading && (selectedItem.overview || '').trim().length > 90 && (
                    <button
                      type="button"
                      data-testid="netflix-see-more-btn"
                      onClick={() => {
                        vibrateSoftToggle();
                        setDetailFocusZone('seemore');
                        setDescExpanded((v) => !v);
                      }}
                      className="self-start px-2.5 py-0.5 rounded text-xs font-ud-bold text-white/90 hover:text-white bg-white/10 hover:bg-white/20 cursor-pointer focus:outline-none transition-colors shrink-0"
                      style={{
                        border:
                          detailFocusZone === 'seemore'
                            ? '2px solid #FFFFFF'
                            : '1px solid rgba(255,255,255,0.18)',
                      }}
                    >
                      {descExpanded ? 'See less' : 'See more'}
                    </button>
                  )}
                </div>
              </div>

              {/* Single-Line Action Bar (Watch + Icon-Only Favorite & Download + Inline Audio Lang) */}
              <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  data-testid="netflix-watch-fullscreen"
                  onClick={handleWatchActivation}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-ud-bold text-white cursor-pointer focus:outline-none hover:opacity-90 transition-all duration-200 shrink-0"
                  style={{
                    backgroundColor: netflixRed,
                    border: detailFocusZone === 'fullscreen' ? '2px solid #FFFFFF' : '2px solid transparent',
                  }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch</span>
                </button>

                <button
                  type="button"
                  data-testid="netflix-toggle-favorite"
                  onClick={() => toggleFavorite(selectedItem)}
                  title={isFavoriteItem(selectedItem) ? 'Favorited' : 'Favorite'}
                  aria-label={isFavoriteItem(selectedItem) ? 'Favorited' : 'Favorite'}
                  className="inline-flex items-center justify-center p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer focus:outline-none transition-all duration-200 shrink-0"
                  style={{
                    border: detailFocusZone === 'favorite' ? '2px solid #FFFFFF' : '2px solid transparent',
                  }}
                >
                  <Star
                    className={`w-4 h-4 ${isFavoriteItem(selectedItem) ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                </button>

                <button
                  type="button"
                  data-testid="netflix-download-btn"
                  onClick={() => toggleDownloadItem(selectedItem)}
                  title={isDownloadedItem(selectedItem) ? 'Downloaded' : 'Download'}
                  aria-label={isDownloadedItem(selectedItem) ? 'Downloaded' : 'Download'}
                  className="inline-flex items-center justify-center p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer focus:outline-none transition-all duration-200 shrink-0"
                  style={{
                    border: detailFocusZone === 'download' ? '2px solid #FFFFFF' : '2px solid transparent',
                    backgroundColor: isDownloadedItem(selectedItem) ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.1)',
                  }}
                >
                  {isDownloadedItem(selectedItem) ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </button>

                <div data-testid="netflix-audio-lang-selector" className="flex items-center gap-1.5 ml-auto shrink-0">
                  <button
                    type="button"
                    data-testid="netflix-audio-es"
                    onClick={() => selectAudioLanguage('es')}
                    className="px-2.5 py-2 rounded-lg text-xs font-ud-bold cursor-pointer focus:outline-none transition-colors"
                    style={{
                      backgroundColor: audioLang === 'es' ? netflixRed : 'rgba(255,255,255,0.1)',
                      border: audioLang === 'es' ? '1.5px solid #FFFFFF' : '1.5px solid transparent',
                      color: '#FFFFFF',
                    }}
                  >
                    ES
                  </button>
                  <button
                    type="button"
                    data-testid="netflix-audio-en"
                    onClick={() => selectAudioLanguage('en')}
                    className="px-2.5 py-2 rounded-lg text-xs font-ud-bold cursor-pointer focus:outline-none transition-colors"
                    style={{
                      backgroundColor: audioLang === 'en' ? netflixRed : 'rgba(255,255,255,0.1)',
                      border: audioLang === 'en' ? '1.5px solid #FFFFFF' : '1.5px solid transparent',
                      color: '#FFFFFF',
                    }}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'liveTv' ? (
          isSelectingLiveCountry ? (
            countriesLoading ? (
              <div className={`h-full grid gap-2 ${gridCols === 3 ? 'grid-cols-3 grid-rows-3' : 'grid-cols-4 grid-rows-4'}`}>
                {Array.from({ length: pageSize }).map((_, i) => (
                  <div key={i} className="h-full min-h-0 rounded-lg bg-white/10 animate-pulse" />
                ))}
              </div>
            ) : pagedCountries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-2.5 text-white/65">
                <Tv className="w-9 h-9 text-emerald-400" />
                <p className="text-sm font-ud-semibold">No countries available right now.</p>
                <button
                  type="button"
                  onClick={() => void fetchLiveCountriesList()}
                  className="px-4 py-1.5 rounded-lg text-xs font-ud-bold text-white bg-emerald-600 hover:bg-emerald-500 cursor-pointer"
                >
                  Retry Countries
                </button>
              </div>
            ) : (
              <div
                data-testid="netflix-live-countries-grid"
                className={`h-full grid transition-all duration-200 ${
                  gridCols === 2
                    ? 'grid-cols-2 grid-rows-1 gap-5'
                    : gridCols === 3
                      ? 'grid-cols-3 grid-rows-3 gap-2.5'
                      : 'grid-cols-4 grid-rows-4 gap-2'
                }`}
              >
                {pagedCountries.slice(0, pageSize).map((ctry, idx) => {
                  const isFocused = focusZone === 'grid' && focusedIdx === idx;
                  return (
                    <button
                      key={ctry.code}
                      type="button"
                      data-testid={`live-country-card-${idx}`}
                      onMouseEnter={() => {
                        setFocusZone('grid');
                        setFocusedIdx(idx);
                      }}
                      onClick={() => void openLiveCountry(ctry)}
                      className="relative flex flex-col items-center justify-center gap-2 h-full min-h-0 overflow-hidden rounded-lg text-center cursor-pointer focus:outline-none transition-transform duration-150 p-3 bg-gradient-to-br from-[#19202D] to-[#0E121A]"
                      style={{
                        border: isFocused ? '3px solid #10B981' : '3px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <span className="text-4xl leading-none select-none">{countryCodeToFlag(ctry.code)}</span>
                      <span className="text-sm font-ud-bold text-white line-clamp-1">{ctry.country}</span>
                      <span className="text-[11px] font-ud-semibold text-emerald-400">
                        {ctry.channelCount} channels
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : liveChannelsLoading || countryChannelsLoading ? (
            <div className={`h-full grid gap-2 ${gridCols === 3 ? 'grid-cols-3 grid-rows-3' : 'grid-cols-4 grid-rows-4'}`}>
              {Array.from({ length: pageSize }).map((_, i) => (
                <div key={i} className="h-full min-h-0 rounded-lg bg-white/10 animate-pulse" />
              ))}
            </div>
          ) : pagedLiveChannels.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-white/80">
              <Tv className="w-10 h-10 text-emerald-400" />
              {liveTvNeedsAuth ? (
                <form
                  onSubmit={submitWatchedAuth}
                  className="w-full max-w-sm rounded-xl bg-[#1A1C23] border border-white/15 p-5 flex flex-col gap-3 shadow-2xl"
                >
                  <div className="text-sm font-ud-bold text-white text-center">
                    Sign in to Watched.cx for Live TV &amp; Sports
                  </div>
                  <input
                    type="email"
                    value={watchedAuthEmail}
                    onChange={(e) => setWatchedAuthEmail(e.target.value)}
                    placeholder="Email address"
                    required
                    className="px-3 py-2 rounded-lg bg-black/50 border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="password"
                    value={watchedAuthPassword}
                    onChange={(e) => setWatchedAuthPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="px-3 py-2 rounded-lg bg-black/50 border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  {watchedAuthError && (
                    <div className="text-xs text-red-400 text-center">{watchedAuthError}</div>
                  )}
                  <button
                    type="submit"
                    disabled={watchedAuthBusy}
                    className="py-2 rounded-lg text-xs font-ud-bold text-white bg-emerald-600 hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                  >
                    {watchedAuthBusy ? 'Connecting...' : 'Sign In & Load Channels'}
                  </button>
                </form>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <p className="text-sm font-ud-semibold text-white/65">
                    {liveChannelsAll.length === 0
                      ? 'Could not load live channels right now.'
                      : 'No live channels matched this filter.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchLiveChannels(true)}
                    className="px-4 py-1.5 rounded-lg text-xs font-ud-bold text-white bg-emerald-600 hover:bg-emerald-500 cursor-pointer"
                  >
                    Retry Live Channels
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col gap-2 min-h-0">
              {activeLiveGenre === 'countries' && selectedLiveCountry && (
                <div className="shrink-0 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => {
                      vibrateSoftBump();
                      setSelectedLiveCountry(null);
                      setCountryChannels([]);
                      setPage(1);
                      setFocusedIdx(0);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-ud-bold text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{countryCodeToFlag(selectedLiveCountry.code)} {selectedLiveCountry.country}</span>
                  </button>
                  <span className="text-xs text-white/60 font-ud-semibold">
                    {filteredLiveChannels.length} channels · B Back
                  </span>
                </div>
              )}
              {activeLiveGenre === 'sources' ? (
                <div
                  data-testid="netflix-live-sources-grouped"
                  className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-5 pr-1"
                >
                  {liveChannelsGroupedBySource.map((grp) => (
                    <section key={grp.label} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                        <h3 className="text-sm font-ud-bold text-white tracking-wide uppercase">
                          {grp.label}
                        </h3>
                        <span className="text-[11px] font-ud-semibold text-emerald-400">
                          {grp.channels.length} channels
                        </span>
                      </div>
                      <div
                        className={`grid gap-2.5 ${
                          gridCols === 2
                            ? 'grid-cols-2'
                            : gridCols === 3
                              ? 'grid-cols-3'
                              : 'grid-cols-4'
                        }`}
                      >
                        {grp.channels.map((ch, cIdx) => {
                          const isLiveFav = liveFavSet.has(ch.id);
                          const epgInfo = liveEpgMap[ch.id];
                          const bgArtwork = epgInfo?.posterUrl || ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl;
                          const hasLogoImg = Boolean(ch.logoUrl && !brokenLiveLogoIds[ch.id]);
                          const programLabel = epgInfo?.programTitle || ch.epgTitle || ch.eventTime || ch.subtitle;
                          const badgeText = ch.isPpvEvent ? 'PPV EVENT' : ch.isLiveSport ? 'LIVE SPORTS' : ch.genre;
                          const badgeBg = ch.isPpvEvent ? '#D97706' : ch.isLiveSport ? '#E50914' : '#059669';
                          return (
                            <button
                              key={`${grp.label}-${ch.id}-${cIdx}`}
                              type="button"
                              onClick={() => openLiveChannelFullscreen(ch, false, grp.channels)}
                              className="relative flex flex-col h-36 overflow-hidden rounded-lg text-left cursor-pointer focus:outline-none transition-transform duration-150 hover:border-emerald-400"
                              style={{
                                backgroundColor: cardBg,
                                border: '2px solid rgba(255,255,255,0.1)',
                              }}
                            >
                              <div className="relative w-full flex-1 min-h-0 bg-gradient-to-br from-[#131722] to-[#090B10] flex items-center justify-center overflow-hidden p-2.5">
                                {bgArtwork ? (
                                  <img
                                    src={bgArtwork}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="absolute inset-0 w-full h-full object-cover blur-[2px] scale-105 opacity-45"
                                  />
                                ) : null}
                                {hasLogoImg ? (
                                  <img
                                    src={ch.logoUrl}
                                    alt={ch.title}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setBrokenLiveLogoIds((prev) => ({ ...prev, [ch.id]: true }))
                                    }
                                    className="relative z-10 max-h-[68%] max-w-[76%] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                                  />
                                ) : (
                                  <span className="relative z-10 px-2 text-center text-xs font-ud-bold text-white line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                                    {ch.title}
                                  </span>
                                )}
                                <span
                                  className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 rounded text-[9px] font-ud-bold text-white uppercase"
                                  style={{ backgroundColor: badgeBg }}
                                >
                                  {badgeText}
                                </span>
                                <span
                                  role="button"
                                  aria-label={isLiveFav ? 'Unfavorite channel' : 'Favorite channel'}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    toggleLiveFavorite(ch);
                                  }}
                                  className={`absolute top-1.5 right-1.5 z-20 p-1 rounded-full transition ${
                                    isLiveFav
                                      ? 'bg-black/75 text-[#E50914]'
                                      : 'bg-black/50 text-white/55 hover:text-white'
                                  }`}
                                >
                                  <Heart className={`w-3 h-3 ${isLiveFav ? 'fill-current' : ''}`} />
                                </span>
                              </div>
                              <div className="px-2 py-1.5 flex flex-col gap-0.5 shrink-0">
                                <div className="text-xs font-ud-bold text-white line-clamp-1">{ch.title}</div>
                                <div className="text-[10px] text-white/70 truncate">
                                  {programLabel || ch.countryName || grp.label}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div
                  data-testid="netflix-live-grid"
                  className={`flex-1 min-h-0 grid transition-all duration-200 ${
                    gridCols === 2
                      ? 'grid-cols-2 grid-rows-1 gap-5'
                      : gridCols === 3
                        ? 'grid-cols-3 grid-rows-3 gap-2.5'
                        : 'grid-cols-4 grid-rows-4 gap-2'
                  }`}
                >
                  {pagedLiveChannels.slice(0, pageSize).map((ch, idx) => {
                    const isFocused = focusZone === 'grid' && focusedIdx === idx;
                    const isLiveFav = liveFavSet.has(ch.id);
                    const epgInfo = liveEpgMap[ch.id];
                    const bgArtwork = epgInfo?.posterUrl || ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl;
                    const hasLogoImg = Boolean(ch.logoUrl && !brokenLiveLogoIds[ch.id]);
                    const programLabel = epgInfo?.programTitle || ch.epgTitle || ch.eventTime || ch.subtitle;
                    const badgeText = ch.isPpvEvent ? 'PPV EVENT' : ch.isLiveSport ? 'LIVE SPORTS' : ch.genre;
                    const badgeBg = ch.isPpvEvent ? '#D97706' : ch.isLiveSport ? '#E50914' : '#059669';
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        data-testid={`live-channel-card-${idx}`}
                        onMouseEnter={() => {
                          setFocusZone('grid');
                          setFocusedIdx(idx);
                        }}
                        onClick={() => openLiveChannelFullscreen(ch, false)}
                        className="relative flex flex-col h-full min-h-0 overflow-hidden rounded-lg text-left cursor-pointer focus:outline-none transition-transform duration-150"
                        style={{
                          backgroundColor: cardBg,
                          border: isFocused ? '3px solid #10B981' : '3px solid rgba(255,255,255,0.08)',
                        }}
                      >
                        <div className="relative w-full flex-1 min-h-0 bg-gradient-to-br from-[#131722] to-[#090B10] flex items-center justify-center overflow-hidden p-3">
                          {bgArtwork ? (
                            <img
                              src={bgArtwork}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 w-full h-full object-cover blur-[2px] scale-105 opacity-45"
                            />
                          ) : null}
                          {hasLogoImg ? (
                            <img
                              src={ch.logoUrl}
                              alt={ch.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenLiveLogoIds((prev) => ({ ...prev, [ch.id]: true }))
                              }
                              className="relative z-10 max-h-[68%] max-w-[76%] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                            />
                          ) : (
                            <span className="relative z-10 px-2 text-center text-sm font-ud-bold text-white line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                              {ch.title}
                            </span>
                          )}
                          <span
                            className="absolute top-1.5 left-1.5 z-20 px-2 py-0.5 rounded text-[10px] font-ud-bold text-white uppercase"
                            style={{ backgroundColor: badgeBg }}
                          >
                            {badgeText}
                          </span>
                          <span
                            role="button"
                            aria-label={isLiveFav ? 'Unfavorite channel' : 'Favorite channel'}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleLiveFavorite(ch);
                            }}
                            className={`absolute top-1.5 right-1.5 z-20 p-1 rounded-full transition ${
                              isLiveFav
                                ? 'bg-black/75 text-[#E50914]'
                                : 'bg-black/50 text-white/55 hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isLiveFav ? 'fill-current' : ''}`} />
                          </span>
                        </div>
                        <div className={`${gridCols === 4 ? 'px-2 py-1' : 'p-2'} flex flex-col gap-0.5 shrink-0`}>
                          {!hasLogoImg && (
                            <div className="text-xs font-ud-bold text-white line-clamp-1">{ch.title}</div>
                          )}
                          <div className="text-[11px] text-white/75 truncate">
                            {programLabel || ch.title}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )
        ) : loading ? (
          <div className={`h-full grid gap-2 ${gridCols === 3 ? 'grid-cols-3 grid-rows-3' : 'grid-cols-4 grid-rows-4'}`}>
            {Array.from({ length: pageSize }).map((_, i) => (
              <div
                key={i}
                className="h-full min-h-0 rounded-lg bg-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : displayedMediaItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-white/65">
            {activeTab === 'downloads' ? <Download className="w-9 h-9" /> : <Film className="w-9 h-9" />}
            <p className="text-sm font-ud-semibold text-center max-w-md">
              {activeTab === 'favorites'
                ? `No favorites matched${activeLetter !== 'All' ? ` under "${activeLetter}"` : ''}.`
                : activeTab === 'downloads'
                  ? `No offline downloads yet. Open any movie or series and choose Download to save it to ${downloadsLocation}.`
                  : `No titles found${activeLetter !== 'All' ? ` under "${activeLetter}"` : ''}. Try another letter or category.`}
            </p>
          </div>
        ) : gridCols === 2 ? (
          /* 2-Card Side-by-Side Carousel Zoom Mode with Zero Vertical Scroll */
          <div className="h-full flex flex-col justify-center overflow-hidden">
            <div className="flex items-center justify-between gap-3 h-full max-h-full">
              <button
                type="button"
                onClick={() => {
                  if (carouselPairIdx >= 2) {
                    setCarouselPairIdx((c) => Math.max(0, c - 2));
                    setFocusedIdx(0);
                  } else if (page > 1) {
                    setPage((p) => Math.max(1, p - 1));
                  }
                }}
                disabled={carouselPairIdx === 0 && page <= 1}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer shrink-0"
                aria-label="Previous 2 titles"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                data-testid="netflix-media-grid"
                className="flex-1 grid grid-cols-2 gap-5 transition-all duration-300 ease-out h-full py-2"
              >
                {displayedMediaItems.slice(carouselPairIdx, carouselPairIdx + 2).map((item, idx) => {
                  const isFocused = focusZone === 'grid' && focusedIdx === idx;
                  const isFav = isFavoriteItem(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`netflix-card-${idx}`}
                      onMouseEnter={() => {
                        setFocusZone('grid');
                        setFocusedIdx(idx);
                      }}
                      onClick={() => openPreview(item)}
                      className="relative flex flex-col h-full min-h-0 overflow-hidden rounded-xl text-left cursor-pointer focus:outline-none transition-all duration-300"
                      style={{
                        backgroundColor: cardBg,
                        transform: isFocused ? 'scale(1.015)' : 'scale(0.99)',
                        border: isFocused ? `3px solid ${netflixRed}` : '3px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <div className="relative w-full flex-1 min-h-0 bg-black overflow-hidden">
                        <img
                          src={item.backdropUrl || item.posterUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span
                          className="absolute top-2 left-2 px-2.5 py-0.5 rounded text-xs font-ud-bold text-white uppercase"
                          style={{
                            backgroundColor:
                              item.channel === '__live_channel__'
                                ? '#059669'
                                : item.sourceProvider === 'uniquestream'
                                  ? '#DB2777'
                                  : item.sourceProvider === 'ramoflix'
                                    ? '#2563EB'
                                    : item.sourceProvider === 'dacify'
                                      ? '#0891B2'
                                      : item.sourceProvider === 'flicx'
                                        ? '#10B981'
                                        : item.sourceProvider === 'watched'
                                          ? '#14B8A6'
                                          : item.sourceProvider === 'bingebang'
                                            ? '#6366F1'
                                            : item.sourceProvider === 'levidia'
                                              ? '#F97316'
                                              : item.sourceProvider === 'custom'
                                                ? '#F59E0B'
                                                : item.sourceProvider === 'fanpelis'
                                                  ? '#0EA5E9'
                                                  : item.sourceProvider === 'combined'
                                                    ? '#8B5CF6'
                                                    : 'rgba(229,9,20,0.9)',
                          }}
                        >
                          {item.channel === '__live_channel__'
                            ? 'Live TV'
                            : item.mediaType === 'tvshows'
                              ? 'Series'
                              : 'Movie'}
                        </span>
                        {progressMap[item.id]?.timeSec >= 15 && (
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-[11px] font-ud-bold bg-black/80 text-emerald-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Left at {formatPlayerTime(progressMap[item.id].timeSec)}</span>
                          </span>
                        )}
                        {isFav && (
                          <span className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 text-amber-400">
                            <Star className="w-3.5 h-3.5 fill-current" />
                          </span>
                        )}
                      </div>
                      <div className="p-3.5 flex flex-col gap-1 shrink-0">
                        <div className="text-base font-ud-bold text-white line-clamp-1">
                          {formatCleanMediaTitle(item.title, item.year).title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  vibrateSoftToggle();
                  if (carouselPairIdx + 2 < displayedMediaItems.length) {
                    setCarouselPairIdx((c) => c + 2);
                    setFocusedIdx(0);
                  } else if (page < totalPages || hasMore) {
                    setPage((p) => p + 1);
                  }
                }}
                disabled={carouselPairIdx + 2 >= displayedMediaItems.length && page >= totalPages && !hasMore}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer shrink-0"
                aria-label="Next 2 titles"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="netflix-media-grid"
            className={`h-full grid transition-all duration-200 ${
              gridCols === 3 ? 'grid-cols-3 grid-rows-3 gap-2.5' : 'grid-cols-4 grid-rows-4 gap-2'
            }`}
          >
            {displayedMediaItems.slice(0, pageSize).map((item, idx) => {
              const isFocused = focusZone === 'grid' && focusedIdx === idx;
              const isFav = isFavoriteItem(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`netflix-card-${idx}`}
                  onMouseEnter={() => {
                    setFocusZone('grid');
                    setFocusedIdx(idx);
                  }}
                  onClick={() => openPreview(item)}
                  className="relative flex flex-col h-full min-h-0 overflow-hidden rounded-lg text-left cursor-pointer focus:outline-none transition-transform duration-150"
                  style={{
                    backgroundColor: cardBg,
                    border: isFocused ? `3px solid ${netflixRed}` : '3px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <div className="relative w-full flex-1 min-h-0 bg-black overflow-hidden">
                    <img
                      src={item.backdropUrl || item.posterUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span
                      className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded text-[10px] font-ud-bold text-white uppercase"
                      style={{
                        backgroundColor:
                          item.channel === '__live_channel__'
                            ? '#059669'
                            : item.sourceProvider === 'uniquestream'
                              ? '#DB2777'
                              : item.sourceProvider === 'ramoflix'
                                ? '#2563EB'
                                : item.sourceProvider === 'dacify'
                                  ? '#0891B2'
                                  : item.sourceProvider === 'flicx'
                                    ? '#10B981'
                                    : item.sourceProvider === 'watched'
                                      ? '#14B8A6'
                                      : item.sourceProvider === 'bingebang'
                                        ? '#6366F1'
                                        : item.sourceProvider === 'levidia'
                                          ? '#F97316'
                                          : item.sourceProvider === 'custom'
                                            ? '#F59E0B'
                                            : item.sourceProvider === 'fanpelis'
                                              ? '#0EA5E9'
                                              : item.sourceProvider === 'combined'
                                                ? '#8B5CF6'
                                                : 'rgba(229,9,20,0.9)',
                      }}
                    >
                      {item.channel === '__live_channel__'
                        ? 'Live TV'
                        : item.mediaType === 'tvshows'
                          ? 'Series'
                          : 'Movie'}
                    </span>
                    {progressMap[item.id]?.timeSec >= 15 && (
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-ud-bold bg-black/80 text-emerald-400 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        <span>Left at {formatPlayerTime(progressMap[item.id].timeSec)}</span>
                      </span>
                    )}
                    {isFav && (
                      <span className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-amber-400">
                        <Star className="w-3 h-3 fill-current" />
                      </span>
                    )}
                  </div>
                  <div className={`${gridCols === 4 ? 'px-2 py-1' : 'p-2'} flex flex-col gap-0.5 shrink-0`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-ud-bold text-white line-clamp-1">
                        {formatCleanMediaTitle(item.title, item.year).title}
                      </span>
                      {activeTab === 'downloads' && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            toggleDownloadItem(item);
                          }}
                          title="Remove offline download"
                          className="p-1 rounded bg-white/10 hover:bg-red-500/80 text-white/80 hover:text-white cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* A-Z Alphabet Filter Bar BELOW Grid Centered + Compact Page x/x Indicator */}
      {!selectedItem && (
        <div
          data-testid="netflix-alphabet-bar"
          className="shrink-0 py-1.5 flex items-center gap-2 border-t border-white/10"
          style={{
            paddingLeft: `${padX}px`,
            paddingRight: `${padX}px`,
            backgroundColor: '#151519',
            outline: focusZone === 'alphabet' ? `2px solid ${netflixRed}` : 'none',
          }}
        >
          <button
            type="button"
            data-testid="netflix-prev-page"
            disabled={page <= 1}
            onClick={() => {
              vibrateSoftToggle();
              setPage((p) => Math.max(1, p - 1));
            }}
            title="Previous Page"
            aria-label="Previous page"
            className="flex items-center justify-center w-7 h-7 rounded bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white cursor-pointer shrink-0 focus:outline-none"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 flex items-center justify-center gap-1 overflow-x-auto no-scrollbar">
            {ESHOP_ALPHABET_LETTERS.map((ltr) => {
              const isSel = activeLetter === ltr;
              return (
                <button
                  key={ltr}
                  type="button"
                  data-testid={`netflix-letter-${ltr}`}
                  onClick={() => {
                    vibrateSoftToggle();
                    setActiveLetter(ltr);
                    setPage(1);
                    setFocusedIdx(0);
                  }}
                  className="px-1.5 py-0.5 rounded text-[11px] font-ud-bold cursor-pointer focus:outline-none transition-colors shrink-0"
                  style={{
                    backgroundColor: isSel ? netflixRed : 'transparent',
                    color: isSel ? '#FFFFFF' : '#9CA3AF',
                  }}
                >
                  {ltr}
                </button>
              );
            })}
          </div>

          <span
            data-testid="netflix-page-indicator"
            className="text-xs font-mono-tabular text-white/80 px-1.5 shrink-0"
          >
            {page}/{activeTab === 'liveTv' ? liveTotalPages : totalPages}
          </span>

          <button
            type="button"
            data-testid="netflix-next-page"
            disabled={activeTab === 'liveTv' ? page >= liveTotalPages : page >= totalPages && !hasMore}
            onClick={() => {
              vibrateSoftToggle();
              setPage((p) => p + 1);
            }}
            title="Next Page"
            aria-label="Next page"
            className="flex items-center justify-center w-7 h-7 rounded bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white cursor-pointer shrink-0 focus:outline-none"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom Controller Help */}
      <footer
        className="shrink-0 border-t border-white/10"
        style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px`, backgroundColor: '#101013' }}
      >
        <div
          className="flex items-center justify-between"
          style={{ height: `${Math.max(40, Math.round(h * 0.082))}px` }}
        >
          <div className="flex items-center gap-3">
            <BottomControllerGlyph size={metrics.helpIconSize} color="#FFFFFF" />
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                vibrateSoftToggle();
                setSearchKeyboardOpen(true);
              }}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 focus:outline-none"
            >
              <SwitchPdfIcon
                button="X"
                size={Math.max(18, Math.round(metrics.helpIconSize * 0.62))}
                fillColor="#FFFFFF"
                cutoutColor="#101013"
              />
              <span className="text-xs font-ud-semibold">Search</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedItem) toggleFavorite(selectedItem);
                else if (activeTab === 'liveTv' && !isSelectingLiveCountry) {
                  const activeIdx = gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx;
                  if (pagedLiveChannels[activeIdx]) toggleLiveFavorite(pagedLiveChannels[activeIdx]);
                } else if (!isSelectingLiveCountry) {
                  const activeIdx = gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx;
                  if (displayedMediaItems[activeIdx]) toggleFavorite(displayedMediaItems[activeIdx]);
                }
              }}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 focus:outline-none"
            >
              <span className="text-xs font-ud-semibold text-white/85">[F] Favorite</span>
            </button>

            <button
              type="button"
              data-testid="browser-back-button"
              onClick={() => {
                vibrateSoftBump();
                if (fullscreenPlayerOpen) {
                  if (selectedItem && hlsVideoRef.current) {
                    savePlaybackProgress(
                      getProgressStorageKey(selectedItem, currentSeason, activeEpisodeId),
                      hlsVideoRef.current.currentTime,
                      hlsVideoRef.current.duration
                    );
                  }
                  setFullscreenPlayerOpen(false);
                } else if (selectedItem) {
                  setSelectedItem(null);
                  setPreviewPlaying(false);
                } else if (activeTab === 'liveTv' && activeLiveGenre === 'countries' && selectedLiveCountry) {
                  setSelectedLiveCountry(null);
                  setCountryChannels([]);
                  setPage(1);
                  setFocusedIdx(0);
                } else onClose();
              }}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 focus:outline-none"
            >
              <SwitchPdfIcon
                button="B"
                size={Math.max(18, Math.round(metrics.helpIconSize * 0.62))}
                fillColor="#FFFFFF"
                cutoutColor="#101013"
              />
              <span className="text-xs font-ud-semibold">Back</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedItem) {
                  if (detailFocusZone === 'preview') togglePreviewPlayback();
                  else handleWatchActivation();
                } else if (isSelectingLiveCountry) {
                  const ctry = pagedCountries[gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx];
                  if (ctry) void openLiveCountry(ctry);
                } else if (activeTab === 'liveTv') {
                  const ch = pagedLiveChannels[gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx];
                  if (ch) openLiveChannelFullscreen(ch, false);
                } else if (displayedMediaItems[gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx]) {
                  openPreview(displayedMediaItems[gridCols === 2 ? carouselPairIdx + focusedIdx : focusedIdx]);
                }
              }}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 focus:outline-none"
            >
              <SwitchPdfIcon
                button="A"
                size={Math.max(18, Math.round(metrics.helpIconSize * 0.62))}
                fillColor="#FFFFFF"
                cutoutColor="#101013"
              />
              <span className="text-xs font-ud-semibold">
                {selectedItem
                  ? detailFocusZone === 'preview'
                    ? previewPlaying
                      ? 'Pause Preview'
                      : 'Play Preview'
                    : 'Watch'
                  : 'Preview'}
              </span>
            </button>
          </div>
        </div>
      </footer>

      {/* Unified Series Picker Overlay (Seasons Sorted Numerically -> Smooth Open/Close & Episode Selection Goes Straight to Playback) */}
      {selectedItem && seriesPickerMounted && (seasons.length > 0 || episodes.length > 0) && (
        <div
          data-testid="netflix-series-picker-overlay"
          className={`absolute inset-0 z-40 bg-black/55 backdrop-blur-md flex items-end justify-center transition-opacity duration-[260ms] ${
            seriesPickerOpenAnim ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => {
            setSeriesPickerStep('closed');
            setSeasonMenuOpen(false);
            setEpisodeMenuOpen(false);
          }}
        >
          <div
            className={`w-full max-h-[68%] bg-[#22242A]/95 border-t border-[#3B3F4A] flex flex-col transition-all duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              seriesPickerOpenAnim
                ? 'translate-y-0 opacity-100 scale-100'
                : 'translate-y-8 opacity-0 scale-[0.98]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-8 py-4 border-b border-[#3B3F4A] flex items-center justify-between">
              <h3 className="text-xl font-ud-bold text-[#F3F4F6]">
                {seriesPickerStep === 'episode' || episodeMenuOpen
                  ? `Season ${currentSeason} · Select Episode`
                  : 'Select Season'}
              </h3>
              <span className="text-xs font-ud-semibold text-[#9CA3AF]">
                {seriesPickerStep === 'episode' || episodeMenuOpen
                  ? 'A Play · B Seasons'
                  : 'A Select · B Cancel'}
              </span>
            </div>
            {seriesPickerStep === 'episode' || (episodeMenuOpen && seriesPickerStep !== 'season') ? (
              <div className="px-8 py-4 overflow-y-auto flex flex-col gap-2 transition-opacity duration-300">
                {episodes.length === 0 ? (
                  <div className="py-8 text-center text-sm text-white/70">Loading episodes...</div>
                ) : (
                  episodes.map((ep, idx) => {
                    const activeEp = activeEpisodeId === ep._id;
                    return (
                      <button
                        key={ep._id}
                        ref={(el) => {
                          if (el && episodeOptionIdx === idx) {
                            el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                          }
                        }}
                        type="button"
                        onClick={() => {
                          vibrateAppLaunch();
                          setSeriesPickerStep('closed');
                          setEpisodeMenuOpen(false);
                          setSeriesSelectionConfirmed(true);
                          void loadEpisodePlayer(ep._id, true);
                        }}
                        className="w-full px-4 py-3 rounded-lg text-left text-sm font-ud-semibold flex items-center justify-between gap-3 cursor-pointer transition-all duration-150 shrink-0"
                        style={{
                          backgroundColor: activeEp ? netflixRed : '#2C2F37',
                          border: episodeOptionIdx === idx ? '2.5px solid #FFFFFF' : '1.5px solid #3B3F4A',
                          color: '#F3F4F6',
                        }}
                      >
                        <span className="truncate">{idx + 1}. {ep.title}</span>
                        {activeEp && <Play className="w-4 h-4 fill-current shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="px-8 py-4 overflow-y-auto grid grid-cols-3 gap-3 transition-opacity duration-300">
                {[...seasons].sort((a, b) => a - b).map((sNum, idx) => {
                  const sDetail = detailSeasonDetails.find((sd) => sd.seasonNumber === sNum);
                  const sName = sDetail?.name && !/^season\s*\d+$/i.test(sDetail.name.trim()) ? ` - ${sDetail.name.trim()}` : '';
                  return (
                    <button
                      key={sNum}
                      ref={(el) => {
                        if (el && seasonOptionIdx === idx) {
                          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                        }
                      }}
                      type="button"
                      onClick={() => {
                        vibrateSoftToggle();
                        void changeSeason(sNum, true);
                      }}
                      className="px-4 py-3.5 rounded-lg text-left text-sm font-ud-bold flex items-center justify-between gap-2 cursor-pointer transition-all duration-150"
                      style={{
                        backgroundColor: currentSeason === sNum ? netflixRed : '#2C2F37',
                        border: seasonOptionIdx === idx ? '2.5px solid #FFFFFF' : '1.5px solid #3B3F4A',
                        color: '#F3F4F6',
                      }}
                    >
                      <span className="truncate">Season {sNum}{sName}</span>
                      {currentSeason === sNum && <span className="text-[11px] uppercase shrink-0">Active</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Centered Black Nintendo UserSelectOverlay-Style "Continue where you left?" Card */}
      {resumePromptState && (
        <div
          data-testid="netflix-resume-overlay"
          className="absolute inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-6 animate-ns2-fade"
          onClick={() => setResumePromptState(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0B0C10] border-2 border-[#3B3F4A] px-8 py-7 flex flex-col items-center text-center gap-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-ud-bold text-white tracking-tight">
              Continue where you left?
            </h3>
            <div className="flex flex-col items-center gap-1">
              <div className="text-3xl font-mono-tabular font-ud-bold text-white tracking-wider">
                {formatPlayerTime(resumePromptState.timeSec)}
              </div>
              {resumePromptState.episodeLabel && (
                <div className="text-xs font-ud-semibold text-white/65">
                  {resumePromptState.episodeLabel}
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-4 w-full pt-2">
              <button
                type="button"
                data-testid="netflix-resume-yes"
                onClick={() => confirmResumePrompt('yes')}
                onMouseEnter={() =>
                  setResumePromptState((cur) => (cur ? { ...cur, choice: 'yes' } : null))
                }
                className="min-w-[120px] px-6 py-2.5 rounded-lg text-sm font-ud-bold text-white cursor-pointer focus:outline-none transition-transform active:scale-95"
                style={{
                  backgroundColor: '#00A859',
                  border:
                    resumePromptState.choice === 'yes'
                      ? '3px solid #FFFFFF'
                      : '2px solid transparent',
                }}
              >
                Yes
              </button>
              <button
                type="button"
                data-testid="netflix-resume-no"
                onClick={() => confirmResumePrompt('no')}
                onMouseEnter={() =>
                  setResumePromptState((cur) => (cur ? { ...cur, choice: 'no' } : null))
                }
                className="min-w-[120px] px-6 py-2.5 rounded-lg text-sm font-ud-bold text-white cursor-pointer focus:outline-none transition-transform active:scale-95"
                style={{
                  backgroundColor: '#E60012',
                  border:
                    resumePromptState.choice === 'no'
                      ? '3px solid #FFFFFF'
                      : '2px solid transparent',
                }}
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Yes / No Confirmation Window Card to Delete Custom Source */}
      {deleteSourceConfirm && (
        <div
          data-testid="netflix-delete-source-overlay"
          className="absolute inset-0 z-50 bg-black/72 backdrop-blur-md flex items-center justify-center p-6 animate-ns2-fade"
          onClick={() => setDeleteSourceConfirm(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#101218] border-2 border-[#3B3F4A] px-8 py-7 flex flex-col items-center text-center gap-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-full bg-[#E50914]/20 border border-[#E50914]/60 flex items-center justify-center text-[#E50914]">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-ud-bold text-white tracking-tight">
              Delete Custom Source?
            </h3>
            <div className="flex flex-col items-center gap-1 max-w-full">
              <div className="text-sm font-ud-bold text-white/95 truncate max-w-full">
                {deleteSourceConfirm.source.name}
              </div>
              <div className="text-xs text-white/55 truncate max-w-full">
                {deleteSourceConfirm.source.url}
              </div>
              <div className="text-xs text-white/70 mt-1">
                This will remove its streams and catalog entries from Netflix immediately.
              </div>
            </div>
            <div className="flex items-center justify-center gap-4 w-full pt-2">
              <button
                type="button"
                data-testid="netflix-delete-source-yes"
                onClick={() => confirmDeleteCustomSource(deleteSourceConfirm.source)}
                onMouseEnter={() =>
                  setDeleteSourceConfirm((cur) => (cur ? { ...cur, choice: 'yes' } : null))
                }
                className="min-w-[120px] px-6 py-2.5 rounded-lg text-sm font-ud-bold text-white cursor-pointer focus:outline-none transition-transform active:scale-95"
                style={{
                  backgroundColor: '#E50914',
                  border:
                    deleteSourceConfirm.choice === 'yes'
                      ? '3px solid #FFFFFF'
                      : '2px solid transparent',
                }}
              >
                Yes
              </button>
              <button
                type="button"
                data-testid="netflix-delete-source-no"
                onClick={() => setDeleteSourceConfirm(null)}
                onMouseEnter={() =>
                  setDeleteSourceConfirm((cur) => (cur ? { ...cur, choice: 'no' } : null))
                }
                className="min-w-[120px] px-6 py-2.5 rounded-lg text-sm font-ud-bold text-white cursor-pointer focus:outline-none transition-transform active:scale-95"
                style={{
                  backgroundColor: '#2C2F37',
                  border:
                    deleteSourceConfirm.choice === 'no'
                      ? '3px solid #FFFFFF'
                      : '2px solid transparent',
                }}
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* On-Screen Switch Keyboard Modal for Search */}
      {searchKeyboardOpen && (
        <SwitchKeyboardModal
          title="Search"
          initialValue={searchDraft}
          palette={palette}
          metrics={metrics}
          onConfirm={(val) => {
            const q = val.trim();
            setSearchDraft(q);
            setSearchKeyboardOpen(false);
            if (q) {
              setCommittedQuery(q);
              setActiveLetter('All');
              setActiveTab('search');
              setSelectedItem(null);
              setFullscreenPlayerOpen(false);
              setPage(1);
              setFocusZone('grid');
            }
          }}
          onClose={() => setSearchKeyboardOpen(false)}
        />
      )}

      {/* On-Screen Switch Keyboard Modal for Pasting / Adding Source URL */}
      {customSourceKeyboardOpen && (
        <SwitchKeyboardModal
          title="Add Source URL (Paste Link / M3U / Fli.cx / Watched)"
          initialValue=""
          placeholder="https://fli.cx/... or https://watched.cx/... or .m3u8"
          isUrlMode
          palette={palette}
          metrics={metrics}
          onConfirm={(val) => {
            setCustomSourceKeyboardOpen(false);
            void addCustomSourceUrl(val);
          }}
          onClose={() => setCustomSourceKeyboardOpen(false)}
        />
      )}

      {/* Flat Nintendo Switch Dark-Transparent Fullscreen Media Player + 4 Aspect Ratio Modes */}
      {fullscreenPlayerOpen && selectedItem && (
        <div
          data-testid="streaming-fullscreen-player"
          onClick={() => {
            if (fsControlsVisible) {
              setFsControlsVisible(false);
              if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
            } else {
              bumpFsOsd();
            }
          }}
          className="absolute inset-0 z-50 bg-black flex items-center justify-center overflow-hidden"
        >
          {/* Ambient Lightened Low-Blur Backdrop with Ken Burns Effect During Loading */}
          {(selectedItem.backdropUrl || selectedItem.posterUrl) && (
            <div
              className={`absolute inset-0 z-0 pointer-events-none overflow-hidden transition-opacity duration-500 ${
                fsVideoReady && fsAspectMode === 'black-bars' ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <img
                src={selectedItem.backdropUrl || selectedItem.posterUrl}
                alt=""
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover scale-105 transition-all duration-700 ${
                  !fsVideoReady || frostedTransition ? 'animate-news-ken-burns' : ''
                } ${
                  fsVideoReady || fsBackdropStage === 'playing'
                    ? fsAspectMode === 'painting-frame'
                      ? 'blur-[2px] opacity-85'
                      : fsAspectMode === 'bg-top-bottom' || fsAspectMode === 'bg-sides'
                        ? 'blur-[3px] opacity-80'
                        : 'blur-[2px] opacity-25'
                    : fsBackdropStage === 'frosted'
                      ? 'blur-[3px] opacity-82'
                      : 'blur-0 opacity-90'
                }`}
              />
              <div
                className="absolute inset-0 transition-opacity duration-700"
                style={{
                  background:
                    fsAspectMode === 'painting-frame'
                      ? 'radial-gradient(circle at center, rgba(10,12,18,0.04) 40%, rgba(6,8,14,0.3) 100%)'
                      : 'radial-gradient(circle at center, rgba(10,12,18,0.06) 38%, rgba(6,8,14,0.38) 100%)',
                }}
              />
            </div>
          )}

          {/* Fade-to-Black Merge Scrim: smoothly blends frosted Ken Burns backdrop to black before video reveals */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 z-[5] bg-black pointer-events-none transition-opacity duration-300 ${
              fsVideoReady
                ? fsAspectMode === 'black-bars' || fsAspectMode === 'cover-fill'
                  ? 'opacity-100'
                  : 'opacity-25'
                : fsBlackMerge
                  ? 'opacity-100'
                  : 'opacity-0'
            }`}
          />

          {/* Video Viewport across 5 Aspect Ratio Modes (Hidden cleanly until ready — never shows ghost square) */}
          <div className="relative z-10 w-full h-full flex items-center justify-center">
            {resolvedStream?.loading || (detailLoading && !activeFullscreenUrl) ? null : resolvedStream &&
              (resolvedStream.kind === 'hls' || resolvedStream.kind === 'mp4') ? (
              <div
                data-testid={`player-aspect-frame-${fsAspectMode}`}
                className={`relative flex items-center justify-center overflow-hidden transition-opacity duration-500 ${
                  fsVideoReady ? 'opacity-100' : 'opacity-0 pointer-events-none bg-transparent shadow-none'
                } ${
                  !fsVideoReady
                    ? fsAspectMode === 'bg-top-bottom'
                      ? 'w-full h-[78%]'
                      : fsAspectMode === 'black-bars' || fsAspectMode === 'cover-fill'
                        ? 'w-full h-full'
                        : fsAspectMode === 'bg-sides'
                          ? 'h-full w-[76%]'
                          : 'w-[86%] h-[78%]'
                    : fsAspectMode === 'bg-top-bottom'
                      ? 'w-full h-[78%] bg-transparent'
                      : fsAspectMode === 'black-bars'
                        ? 'w-full h-full bg-black'
                        : fsAspectMode === 'cover-fill'
                          ? 'w-full h-full bg-black'
                          : fsAspectMode === 'bg-sides'
                            ? 'h-full w-[76%] bg-transparent'
                            : 'w-[86%] h-[78%] bg-black/30 shadow-[0_24px_60px_rgba(0,0,0,0.85)]'
                }`}
              >
                <video
                  ref={hlsVideoRef}
                  data-testid="streaming-hls-video"
                  autoPlay
                  playsInline
                  onTimeUpdate={() => {
                    if (!hlsVideoRef.current) return;
                    const t = hlsVideoRef.current.currentTime;
                    const dur = hlsVideoRef.current.duration;
                    if (!fsVideoReady && (t > 0 || hlsVideoRef.current.readyState >= 2)) {
                      revealFullscreenVideo();
                    }
                    const wholeSec = Math.floor(t);
                    if (fsControlsVisible || scrubDirection !== 0 || wholeSec !== lastFsTimeSecRef.current) {
                      lastFsTimeSecRef.current = wholeSec;
                      setFsCurrentTime(t);
                    }
                    const now = Date.now();
                    if (selectedItem && now - lastProgressSaveMsRef.current >= 15000 && t >= 15) {
                      lastProgressSaveMsRef.current = now;
                      savePlaybackProgressSilent(
                        getProgressStorageKey(selectedItem, currentSeason, activeEpisodeId),
                        t,
                        dur
                      );
                    }
                    if (
                      Number.isFinite(dur) &&
                      dur > 20 &&
                      dur - t <= 0.6 &&
                      upNextAdvancedIdRef.current !== `${selectedItem?.id}-${activeEpisodeId || 0}`
                    ) {
                      upNextAdvancedIdRef.current = `${selectedItem?.id}-${activeEpisodeId || 0}`;
                      void stepEpisode(1);
                    }
                  }}
                  onLoadedMetadata={() => {
                    const v = hlsVideoRef.current;
                    if (v && pendingSeekTimeRef.current !== null && pendingSeekTimeRef.current > 0) {
                      const seekTarget = pendingSeekTimeRef.current;
                      pendingSeekTimeRef.current = null;
                      v.currentTime = seekTarget;
                      setFsCurrentTime(seekTarget);
                    }
                  }}
                  onDurationChange={() => {
                    if (hlsVideoRef.current && Number.isFinite(hlsVideoRef.current.duration)) {
                      setFsDuration(hlsVideoRef.current.duration);
                    }
                  }}
                  onPlay={() => {
                    setFsPlaying(true);
                  }}
                  onPlaying={() => {
                    epSwitchingRef.current = false;
                    consecutiveTitleSkipCountRef.current = 0;
                    setFsPlaying(true);
                    revealFullscreenVideo();
                    if (fsAspectMode === 'cover-fill') {
                      const detectedScale = detectBlackBarUniformCropScale(hlsVideoRef.current);
                      if (detectedScale > 1) setFsCoverCropScale(detectedScale);
                    }
                  }}
                  onCanPlay={() => {
                    epSwitchingRef.current = false;
                    const v = hlsVideoRef.current;
                    if (v && pendingSeekTimeRef.current !== null && pendingSeekTimeRef.current > 0) {
                      const seekTarget = pendingSeekTimeRef.current;
                      pendingSeekTimeRef.current = null;
                      v.currentTime = seekTarget;
                      setFsCurrentTime(seekTarget);
                    }
                    revealFullscreenVideo();
                  }}
                  onPause={() => {
                    setFsPlaying(false);
                    if (!epSwitchingRef.current && fsVideoReady && selectedItem && hlsVideoRef.current && hlsVideoRef.current.currentTime >= 15) {
                      savePlaybackProgress(
                        getProgressStorageKey(selectedItem, currentSeason, activeEpisodeId),
                        hlsVideoRef.current.currentTime,
                        hlsVideoRef.current.duration
                      );
                    }
                  }}
                  onError={() => {
                    epSwitchingRef.current = false;
                    advanceAfterPlaybackFailure();
                  }}
                  onEnded={() => {
                    if (upNextAdvancedIdRef.current !== `${selectedItem?.id}-${activeEpisodeId || 0}`) {
                      upNextAdvancedIdRef.current = `${selectedItem?.id}-${activeEpisodeId || 0}`;
                      void stepEpisode(1);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    const v = hlsVideoRef.current;
                    if (!v) return;
                    if (v.paused) {
                      try {
                        hlsInstanceRef.current?.startLoad();
                      } catch {
                        // ignore
                      }
                      v.play().then(() => setFsPlaying(true)).catch(() => setFsPlaying(false));
                    } else {
                      v.pause();
                      setFsPlaying(false);
                    }
                  }}
                  style={
                    fsAspectMode === 'cover-fill' && fsCoverCropScale > 1
                      ? { transform: `scale(${fsCoverCropScale})`, transformOrigin: 'center center' }
                      : undefined
                  }
                  className={`w-full h-full bg-transparent transition-transform duration-300 ${
                    fsAspectMode === 'cover-fill' || fsAspectMode === 'bg-sides'
                      ? 'object-cover'
                      : 'object-contain'
                  }`}
                />
              </div>
            ) : (resolvedStream?.url || activeFullscreenUrl) ? (
              <div
                data-testid={`player-aspect-frame-${fsAspectMode}`}
                className={`relative flex items-center justify-center overflow-hidden transition-opacity duration-500 ${
                  fsVideoReady ? 'opacity-100' : 'opacity-0 pointer-events-none bg-transparent shadow-none'
                } ${
                  !fsVideoReady
                    ? fsAspectMode === 'bg-top-bottom'
                      ? 'w-full h-[78%]'
                      : fsAspectMode === 'black-bars' || fsAspectMode === 'cover-fill'
                        ? 'w-full h-full'
                        : fsAspectMode === 'bg-sides'
                          ? 'h-full w-[76%]'
                          : 'w-[86%] h-[78%]'
                    : fsAspectMode === 'bg-top-bottom'
                      ? 'w-full h-[78%] bg-transparent'
                      : fsAspectMode === 'black-bars'
                        ? 'w-full h-full bg-black'
                        : fsAspectMode === 'cover-fill'
                          ? 'w-full h-full bg-black'
                          : fsAspectMode === 'bg-sides'
                            ? 'h-full w-[76%] bg-transparent'
                            : 'w-[86%] h-[78%] bg-black/30 shadow-[0_24px_60px_rgba(0,0,0,0.85)]'
                }`}
              >
                <iframe
                  ref={fsIframeRef}
                  src={resolvedStream?.url || activeFullscreenUrl}
                  title={`${selectedItem.title} Fullscreen Player`}
                  onError={() => {
                    advanceAfterPlaybackFailure();
                  }}
                  onLoad={() => {
                    consecutiveTitleSkipCountRef.current = 0;
                    if (iframeReadyTimerRef.current) window.clearTimeout(iframeReadyTimerRef.current);
                    iframeReadyTimerRef.current = window.setTimeout(() => {
                      revealFullscreenVideo();
                    }, 220);
                    fsIframeRef.current?.contentWindow?.postMessage(
                      JSON.stringify({ event: 'listening' }),
                      '*'
                    );
                  }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="w-full h-full border-0 bg-transparent"
                />
              </div>
            ) : null}
          </div>

          {/* Painting-Frame Mode Corner Artwork Logo / Title in Bottom-Left Border */}
          {fsAspectMode === 'painting-frame' && fsVideoReady && (
            <div
              aria-hidden="true"
              data-testid="painting-frame-border-logo"
              className={`absolute left-5 sm:left-8 z-[24] pointer-events-none transition-all duration-300 ${
                fsControlsVisible || scrubDirection !== 0 ? 'bottom-36' : 'bottom-3 sm:bottom-3.5'
              }`}
            >
              {detailLogoUrl || selectedItem.logoUrl ? (
                <img
                  src={detailLogoUrl || selectedItem.logoUrl}
                  alt={selectedItem.title}
                  referrerPolicy="no-referrer"
                  className="max-h-9 sm:max-h-11 w-auto max-w-[240px] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
                />
              ) : (
                <span className="font-ud-bold text-white/95 text-sm sm:text-base tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                  {formatCleanMediaTitle(selectedItem.title, selectedItem.year).title}
                </span>
              )}
            </div>
          )}

          {/* Active Subtitle Cue Rendering */}
          {ccMode !== 'off' && activeSubtitleText && (
            <div
              data-testid="streaming-subtitle-overlay"
              className={`absolute inset-x-10 z-[27] pointer-events-none flex justify-center transition-all duration-200 ${
                fsControlsVisible || scrubDirection !== 0 ? 'bottom-36' : 'bottom-10'
              }`}
            >
              <div className="px-4 py-1.5 rounded-md bg-black/75 text-white text-center text-base sm:text-xl font-ud-semibold leading-snug whitespace-pre-line drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                {activeSubtitleText}
              </div>
            </div>
          )}

          {/* Smooth Lightened Frosted Glass Scrim While Resolving / Switching */}
          <div
            className={`absolute inset-0 z-20 pointer-events-none backdrop-blur-[3px] bg-black/15 transition-opacity duration-700 ${
              frostedTransition ||
              ((resolvedStream?.loading ||
                (detailLoading && !activeFullscreenUrl) ||
                Boolean(resolvedStream?.url || activeFullscreenUrl)) &&
                !fsVideoReady &&
                fsBackdropStage === 'frosted')
                ? 'opacity-100'
                : 'opacity-0'
            }`}
          />

          {/* Corner Vignettes + Bottom-Left "You're watching" / "Up Next" Overlay + Smaller ParadiseTV Logo */}
          {(() => {
            const cleanMeta = formatCleanMediaTitle(selectedItem.title, selectedItem.year);
            const titleLines = splitMediaTitleLines(cleanMeta.title);
            const isSeries = selectedItem.mediaType === 'tvshows' && episodes.length > 0;
            const epIdx = isSeries ? episodes.findIndex((ep) => ep._id === activeEpisodeId) : -1;
            const safeEpIdx = epIdx >= 0 ? epIdx : 0;
            const activeEp = isSeries ? episodes[safeEpIdx] : null;
            const nextEp = isSeries && safeEpIdx + 1 < episodes.length ? episodes[safeEpIdx + 1] : null;
            const nextGridItem =
              !isSeries && items.length > 1
                ? items[(Math.max(0, items.findIndex((x) => x.id === selectedItem.id)) + 1) % items.length]
                : null;
            const upNextTitle = nextEp
              ? `E${safeEpIdx + 2}${nextEp.title ? ` — ${nextEp.title}` : ''}`
              : detailUpNextMovie?.title || nextGridItem?.title || '';
            const upNextLogoUrl = nextEp
              ? ''
              : detailUpNextMovie?.logoUrl || nextGridItem?.logoUrl || '';
            const remainingSec = fsDuration - fsCurrentTime;
            const showUpNext =
              fsVideoReady &&
              fsDuration > 25 &&
              remainingSec <= 20 &&
              remainingSec >= 5 &&
              Boolean(upNextTitle);

            const epLabel = activeEp
              ? `S${currentSeason} · E${safeEpIdx + 1}${activeEp.title ? ` — ${activeEp.title}` : ''}`
              : null;
            const actorsLine = detailActors.slice(0, 2).join(', ');
            const infoVisible = (fsTitleOverlayVisible || !fsVideoReady) && fsOverlayFrostedIn;
            const logoVisible = fsLogoOverlayVisible || fullscreenPlayerOpen;
            const resolvedLogo = detailLogoUrl || selectedItem.logoUrl;
            const titleLen = cleanMeta.title.length;
            const titleSizeClass =
              titleLen > 34
                ? 'text-xl sm:text-3xl'
                : titleLen > 22
                  ? 'text-2xl sm:text-4xl'
                  : 'text-3xl sm:text-5xl';

            return (
              <div
                aria-hidden="true"
                className="absolute inset-0 z-[25] pointer-events-none opacity-100"
              >
                <div
                  className={`absolute inset-0 transition-opacity duration-700 ${
                    infoVisible || showUpNext ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{
                    background:
                      'radial-gradient(ellipse 75% 65% at 0% 100%, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.52) 42%, rgba(0,0,0,0.14) 68%, rgba(0,0,0,0) 90%)',
                  }}
                />
                <div
                  className={`absolute inset-0 transition-opacity duration-700 ${
                    infoVisible ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{
                    background:
                      'radial-gradient(ellipse 68% 58% at 100% 100%, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.5) 42%, rgba(0,0,0,0.14) 68%, rgba(0,0,0,0) 90%)',
                  }}
                />

                {/* Bottom-Left Title / Larger Official Artwork Logo & Year + Actors Overlay */}
                <div
                  data-testid="paradise-tv-lower-third"
                  className={`absolute left-8 sm:left-10 max-w-[66%] flex flex-col items-start text-left transition-all duration-700 ease-out ${
                    fsControlsVisible || scrubDirection !== 0 ? 'bottom-36' : 'bottom-7'
                  } ${
                    infoVisible && !showUpNext
                      ? 'opacity-100 blur-0 translate-y-0 scale-100'
                      : 'opacity-0 blur-md translate-y-2 scale-[0.98]'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-ud-bold uppercase tracking-[0.22em] text-white/80 mb-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                    You&rsquo;re watching
                  </div>
                  {resolvedLogo ? (
                    <img
                      src={resolvedLogo}
                      alt={cleanMeta.title}
                      referrerPolicy="no-referrer"
                      data-testid="watched-title-logo"
                      className="max-h-28 sm:max-h-36 w-auto max-w-[440px] object-contain mb-1.5 drop-shadow-[0_3px_16px_rgba(0,0,0,0.92)]"
                    />
                  ) : (
                    <>
                      <h2
                        className={`font-ud-bold font-bold text-white ${titleSizeClass} leading-[1.06] tracking-[-0.03em] drop-shadow-[0_3px_16px_rgba(0,0,0,0.92)] [overflow-wrap:normal] [word-break:normal] hyphens-none`}
                      >
                        {titleLines.mainLine}
                      </h2>
                      {titleLines.subLine && (
                        <div className="mt-0.5 font-ud-semibold text-white/90 text-lg sm:text-2xl leading-snug tracking-[-0.01em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] [overflow-wrap:normal] [word-break:normal] hyphens-none">
                          {titleLines.subLine}
                        </div>
                      )}
                    </>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs sm:text-sm font-ud-medium text-white/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                    {cleanMeta.year && <span>{cleanMeta.year}</span>}
                    {cleanMeta.year && actorsLine && <span className="text-white/45">•</span>}
                    {actorsLine && <span className="text-white/90">{actorsLine}</span>}
                    {(cleanMeta.year || actorsLine) && epLabel && <span className="text-white/45">•</span>}
                    {epLabel && (
                      <span data-testid="fullscreen-episode-label" className="text-white/85">
                        {epLabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom-Left "Up Next: [Movie logo/name]" Overlay (20s before end, ~15s duration) */}
                {showUpNext && (
                  <div
                    data-testid="paradise-tv-up-next"
                    className={`absolute left-8 sm:left-10 max-w-[66%] flex flex-col items-start text-left transition-all duration-700 ease-out ${
                      fsControlsVisible || scrubDirection !== 0 ? 'bottom-36' : 'bottom-7'
                    } opacity-100 blur-0 translate-y-0 scale-100`}
                  >
                    <div className="text-xs sm:text-sm font-ud-bold uppercase tracking-[0.22em] text-white/85 mb-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                      Up Next:
                    </div>
                    {upNextLogoUrl ? (
                      <img
                        src={upNextLogoUrl}
                        alt={upNextTitle}
                        referrerPolicy="no-referrer"
                        data-testid="up-next-logo"
                        className="max-h-20 sm:max-h-24 w-auto max-w-[360px] object-contain mb-1 drop-shadow-[0_3px_16px_rgba(0,0,0,0.92)]"
                      />
                    ) : (
                      <h2 className="font-ud-bold font-bold text-white text-2xl sm:text-4xl leading-[1.06] tracking-[-0.02em] drop-shadow-[0_3px_16px_rgba(0,0,0,0.92)] [overflow-wrap:normal] [word-break:normal] hyphens-none">
                        {upNextTitle}
                      </h2>
                    )}
                    <div className="mt-1 text-xs sm:text-sm font-ud-medium text-white/75">
                      Starting in {Math.max(1, Math.ceil(remainingSec))}s
                    </div>
                  </div>
                )}

                {/* Bottom-Right Smaller ParadiseTV Logo */}
                <div
                  className={`absolute right-8 sm:right-10 transition-all duration-700 ease-out ${
                    fsControlsVisible || scrubDirection !== 0 ? 'bottom-36' : 'bottom-7'
                  } ${
                    logoVisible
                      ? 'opacity-100 blur-0 translate-y-0 scale-100'
                      : 'opacity-0 blur-md translate-y-2 scale-[0.98]'
                  }`}
                >
                  <img
                    src="/assets/paradise-tv-logo.png"
                    alt="ParadiseTV"
                    data-testid="paradise-tv-logo"
                    className="h-10 sm:h-12 w-auto object-contain select-none drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)]"
                  />
                </div>
              </div>
            );
          })()}

          {/* Flat Dark UserSelectOverlay-Style Media Controls Overlay */}
          {fullscreenPlayerOpen && (
            <div
              className={`absolute inset-x-0 bottom-0 z-30 transition-opacity duration-300 ease-out ${
                fsControlsVisible || scrubDirection !== 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full bg-[#22242A]/95 border-t border-[#3B3F4A] px-8 py-4 flex flex-col gap-3">
                {/* Row 1: Scrubber + Start - End Time (native HLS/MP4 streams) */}
                {(resolvedStream?.kind === 'hls' || resolvedStream?.kind === 'mp4') && (
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono-tabular text-white w-12 text-right shrink-0">
                      {formatPlayerTime(fsCurrentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={fsDuration || 100}
                      value={fsCurrentTime}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (hlsVideoRef.current) hlsVideoRef.current.currentTime = val;
                        setFsCurrentTime(val);
                        bumpFsOsd();
                      }}
                      className="flex-1 h-2 bg-white/25 rounded-full appearance-none cursor-pointer accent-white"
                    />
                    <span className="text-xs font-mono-tabular text-white/75 w-12 shrink-0">
                      {formatPlayerTime(fsDuration)}
                    </span>
                  </div>
                )}

                {/* Row 2: Big Flat Nintendo Black Buttons with Clear D-Pad Focus Ring */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {((selectedItem.mediaType === 'tvshows' && episodes.length > 1) || items.length > 1) && (
                      <button
                        type="button"
                        data-testid="streaming-prev-btn"
                        onClick={() => {
                          setFsFocusedControl('prevEp');
                          void stepEpisode(-1);
                          bumpFsOsd();
                        }}
                        className={`h-11 px-3.5 rounded-lg bg-[#111216] flex items-center justify-center text-white cursor-pointer focus:outline-none transition ${
                          fsFocusedControl === 'prevEp'
                            ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                            : 'border border-white/25 hover:border-white'
                        }`}
                        aria-label="Previous"
                      >
                        <SkipBack className="w-5 h-5" />
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="streaming-rw-btn"
                      onPointerDown={() => {
                        setFsFocusedControl('rw');
                        if (hlsVideoRef.current) {
                          startCassetteScrub(-1);
                        } else if (fsIframeRef.current?.contentWindow) {
                          const nextT = Math.max(0, fsCurrentTime - 10);
                          setFsCurrentTime(nextT);
                          fsIframeRef.current.contentWindow.postMessage(
                            JSON.stringify({ event: 'command', func: 'seekTo', args: [nextT, true] }),
                            '*'
                          );
                        }
                        bumpFsOsd();
                      }}
                      onPointerUp={stopCassetteScrub}
                      onPointerLeave={stopCassetteScrub}
                      onPointerCancel={stopCassetteScrub}
                      className={`h-11 px-4 rounded-lg flex items-center justify-center text-white cursor-pointer focus:outline-none transition ${
                        fsFocusedControl === 'rw' && scrubDirection !== -1 ? 'ring-2 ring-white/70' : ''
                      }`}
                      style={{
                        backgroundColor: scrubDirection === -1 ? netflixRed : '#111216',
                        border:
                          scrubDirection === -1 || fsFocusedControl === 'rw'
                            ? '2px solid #FFFFFF'
                            : '1.5px solid rgba(255,255,255,0.25)',
                      }}
                      aria-label="Cassette Rewind (L2)"
                    >
                      <Rewind className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      data-testid="streaming-play-pause-btn"
                      onClick={() => {
                        setFsFocusedControl('playPause');
                        toggleFsPlayPause();
                        bumpFsOsd();
                      }}
                      className={`h-11 w-16 rounded-lg bg-[#111216] flex items-center justify-center text-white cursor-pointer focus:outline-none hover:bg-black transition ${
                        fsFocusedControl === 'playPause'
                          ? 'border-2 border-white ring-2 ring-white/75'
                          : 'border border-white/40'
                      }`}
                      aria-label={fsPlaying ? 'Pause' : 'Play'}
                    >
                      {fsPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                    </button>

                    <button
                      type="button"
                      data-testid="streaming-ff-btn"
                      onPointerDown={() => {
                        setFsFocusedControl('ff');
                        if (hlsVideoRef.current) {
                          startCassetteScrub(1);
                        } else if (fsIframeRef.current?.contentWindow) {
                          const nextT = Math.max(0, fsCurrentTime + 10);
                          setFsCurrentTime(nextT);
                          fsIframeRef.current.contentWindow.postMessage(
                            JSON.stringify({ event: 'command', func: 'seekTo', args: [nextT, true] }),
                            '*'
                          );
                        }
                        bumpFsOsd();
                      }}
                      onPointerUp={stopCassetteScrub}
                      onPointerLeave={stopCassetteScrub}
                      onPointerCancel={stopCassetteScrub}
                      className={`h-11 px-4 rounded-lg flex items-center justify-center text-white cursor-pointer focus:outline-none transition ${
                        fsFocusedControl === 'ff' && scrubDirection !== 1 ? 'ring-2 ring-white/70' : ''
                      }`}
                      style={{
                        backgroundColor: scrubDirection === 1 ? netflixRed : '#111216',
                        border:
                          scrubDirection === 1 || fsFocusedControl === 'ff'
                            ? '2px solid #FFFFFF'
                            : '1.5px solid rgba(255,255,255,0.25)',
                      }}
                      aria-label="Cassette Fast Forward (R2)"
                    >
                      <FastForward className="w-5 h-5" />
                    </button>

                    {((selectedItem.mediaType === 'tvshows' && episodes.length > 1) || items.length > 1) && (
                      <button
                        type="button"
                        data-testid="streaming-next-btn"
                        onClick={() => {
                          setFsFocusedControl('nextEp');
                          void stepEpisode(1);
                          bumpFsOsd();
                        }}
                        className={`h-11 px-3.5 rounded-lg bg-[#111216] flex items-center justify-center text-white cursor-pointer focus:outline-none transition ${
                          fsFocusedControl === 'nextEp'
                            ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                            : 'border border-white/25 hover:border-white'
                        }`}
                        aria-label="Next"
                      >
                        <SkipForward className="w-5 h-5" />
                      </button>
                    )}

                    <span className="text-xs font-ud-semibold text-white/85 truncate max-w-[220px] ml-1">
                      {formatCleanMediaTitle(selectedItem.title, selectedItem.year).title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Audio Language 2-Button Toggle */}
                    <div className="flex items-center rounded-lg overflow-hidden border border-white/25 bg-[#111216]">
                      <button
                        type="button"
                        data-testid="osd-audio-es"
                        onClick={() => {
                          selectAudioLanguage('es');
                          bumpFsOsd();
                        }}
                        className="h-11 px-2.5 text-xs font-ud-bold cursor-pointer focus:outline-none"
                        style={{
                          backgroundColor: audioLang === 'es' ? netflixRed : 'transparent',
                          color: '#FFFFFF',
                        }}
                      >
                        ES
                      </button>
                      <button
                        type="button"
                        data-testid="osd-audio-en"
                        onClick={() => {
                          selectAudioLanguage('en');
                          bumpFsOsd();
                        }}
                        className="h-11 px-2.5 text-xs font-ud-bold cursor-pointer focus:outline-none"
                        style={{
                          backgroundColor: audioLang === 'en' ? netflixRed : 'transparent',
                          color: '#FFFFFF',
                        }}
                      >
                        EN
                      </button>
                    </div>

                    {/* CC Subtitles Button: Off -> EN -> ES -> Off */}
                    <button
                      type="button"
                      data-testid="streaming-cc-toggle"
                      onClick={() => {
                        setFsFocusedControl('cc');
                        cycleCcMode();
                        bumpFsOsd();
                      }}
                      className={`h-11 px-3 rounded-lg flex items-center justify-center text-xs font-ud-bold text-white cursor-pointer focus:outline-none shrink-0 transition ${
                        fsFocusedControl === 'cc'
                          ? 'border-2 border-white ring-2 ring-white/70'
                          : 'border border-white/25 hover:border-white'
                      }`}
                      style={{
                        backgroundColor: ccMode !== 'off' ? netflixRed : '#111216',
                      }}
                      aria-label="Toggle Subtitles (CC)"
                      title={
                        ccMode === 'off'
                          ? 'CC: Off'
                          : ccMode === 'en'
                            ? 'CC: English'
                            : 'CC: Español'
                      }
                    >
                      {ccMode === 'off' ? 'CC' : ccMode === 'en' ? 'CC · EN' : 'CC · ES'}
                    </button>

                    {/* Single In-Place Cycling Aspect Ratio Icon (No Text) */}
                    <button
                      type="button"
                      data-testid="streaming-aspect-toggle"
                      onClick={() => {
                        setFsFocusedControl('aspect');
                        cycleAspectMode();
                      }}
                      className={`h-11 w-11 rounded-lg bg-[#111216] flex items-center justify-center text-white cursor-pointer focus:outline-none shrink-0 transition ${
                        fsFocusedControl === 'aspect'
                          ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                          : 'border border-white/25 hover:border-white'
                      }`}
                      aria-label="Cycle Aspect Ratio"
                      title={fsAspectMode}
                    >
                      {fsAspectMode === 'black-bars' ? (
                        <Film className="w-5 h-5" />
                      ) : fsAspectMode === 'painting-frame' ? (
                        <Minimize className="w-5 h-5" />
                      ) : fsAspectMode === 'bg-top-bottom' ? (
                        <RectangleHorizontal className="w-5 h-5" />
                      ) : fsAspectMode === 'bg-sides' ? (
                        <Square className="w-5 h-5" />
                      ) : (
                        <Maximize className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Live TV / Live Sports TV Mode with Seamless Left/Right Channel Zapping & EPG Artwork */}
      {liveTvFullscreenOpen && activeLiveChannel && (() => {
        const activeEpg = liveEpgMap[activeLiveChannel.id];
        const epgPoster =
          activeEpg?.posterUrl ||
          activeLiveChannel.epgPosterUrl ||
          activeLiveChannel.backdropUrl ||
          activeLiveChannel.logoUrl;
        const epgProgram = activeEpg?.programTitle || activeLiveChannel.epgTitle || activeLiveChannel.subtitle;
        const epgTime = activeEpg?.timeRange || activeLiveChannel.epgTimeRange || '';
        const epgDesc = activeEpg?.programDescription || activeLiveChannel.epgDescription || '';
        const hasLogoImg = Boolean(activeLiveChannel.logoUrl && !brokenLiveLogoIds[activeLiveChannel.id]);
        const isLiveFav = liveFavSet.has(activeLiveChannel.id);

        return (
          <div
            data-testid="live-tv-fullscreen-player"
            onClick={() => bumpLiveOsd()}
            className="absolute inset-0 z-50 bg-black flex items-center justify-center overflow-hidden"
          >
            {epgPoster ? (
              <div
                className={`absolute inset-0 z-0 pointer-events-none overflow-hidden transition-opacity duration-500 ${
                  liveChannelReady && liveAspectMode === 'black-bars' ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <img
                  src={epgPoster}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover scale-105 ${
                    !liveChannelReady || liveZapTransition ? 'animate-news-ken-burns' : ''
                  } blur-[3px] ${liveAspectMode === 'painting-frame' ? 'opacity-85' : 'opacity-70'}`}
                />
                <div className="absolute inset-0 bg-black/25" />
              </div>
            ) : (
              <div
                className={`absolute inset-0 z-0 pointer-events-none transition-opacity duration-500 ${
                  liveAspectMode === 'black-bars'
                    ? 'bg-black'
                    : 'bg-gradient-to-br from-[#131926] via-[#0D111A] to-[#080B12]'
                }`}
              />
            )}

            {/* Fade-to-Black Merge Scrim before revealing Live channel */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 z-[5] bg-black pointer-events-none transition-opacity duration-200 ${
                liveChannelReady
                  ? liveAspectMode === 'black-bars' || liveAspectMode === 'cover-fill'
                    ? 'opacity-100'
                    : 'opacity-25'
                  : liveBlackMerge
                    ? 'opacity-100'
                    : 'opacity-0'
              }`}
            />

            <div
              data-testid={`live-aspect-frame-${liveAspectMode}`}
              className={`relative z-10 flex items-center justify-center overflow-hidden transition-opacity duration-300 ${
                liveChannelReady ? 'opacity-100' : 'opacity-0 pointer-events-none bg-transparent shadow-none'
              } ${
                !liveChannelReady
                  ? liveAspectMode === 'bg-top-bottom'
                    ? 'w-full h-[78%]'
                    : liveAspectMode === 'black-bars' || liveAspectMode === 'cover-fill'
                      ? 'w-full h-full'
                      : liveAspectMode === 'bg-sides'
                        ? 'h-full w-[76%]'
                        : 'w-[86%] h-[78%]'
                  : liveAspectMode === 'bg-top-bottom'
                    ? 'w-full h-[78%] bg-transparent'
                    : liveAspectMode === 'black-bars'
                      ? 'w-full h-full bg-black'
                      : liveAspectMode === 'cover-fill'
                        ? 'w-full h-full bg-black'
                        : liveAspectMode === 'bg-sides'
                          ? 'h-full w-[76%] bg-transparent'
                          : 'w-[86%] h-[78%] bg-black/30 shadow-[0_24px_60px_rgba(0,0,0,0.85)]'
              }`}
            >
              <video
                ref={liveVideoRef}
                data-testid="live-tv-hls-video"
                autoPlay
                playsInline
                onTimeUpdate={() => {
                  liveProgressTimestampRef.current = Date.now();
                  if (!liveChannelReady && liveVideoRef.current && (liveVideoRef.current.currentTime > 0 || liveVideoRef.current.readyState >= 2)) {
                    if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
                    revealLiveChannel();
                  }
                }}
                onLoadedData={() => {
                  if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
                  revealLiveChannel();
                }}
                onPlaying={() => {
                  if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
                  revealLiveChannel();
                  if (liveAspectMode === 'cover-fill') {
                    const detected = detectBlackBarUniformCropScale(liveVideoRef.current);
                    if (detected > 1) setLiveCoverCropScale(detected);
                  }
                }}
                onCanPlay={() => {
                  if (liveSkipTimerRef.current) window.clearTimeout(liveSkipTimerRef.current);
                  revealLiveChannel();
                }}
                onError={() => {
                  const curSeq = liveSessionSeqRef.current;
                  if (liveAutoSkipDoneSeqRef.current === curSeq) return;
                  liveAutoSkipDoneSeqRef.current = curSeq;
                  stepLiveChannel(lastZapDirectionRef.current, true);
                }}
                style={
                  liveAspectMode === 'cover-fill' && liveCoverCropScale > 1
                    ? { transform: `scale(${liveCoverCropScale})`, transformOrigin: 'center center' }
                    : undefined
                }
                className={`w-full h-full bg-transparent transition-transform duration-300 ${
                  liveAspectMode === 'cover-fill' || liveAspectMode === 'bg-sides'
                    ? 'object-cover'
                    : 'object-contain'
                }`}
              />
            </div>

            {/* Painting-Frame Mode Corner Channel Logo in Bottom-Left Border */}
            {liveAspectMode === 'painting-frame' && liveChannelReady && (
              <div
                aria-hidden="true"
                className="absolute left-5 sm:left-8 bottom-3 sm:bottom-3.5 z-[24] pointer-events-none"
              >
                {hasLogoImg ? (
                  <img
                    src={activeLiveChannel.logoUrl}
                    alt={activeLiveChannel.title}
                    referrerPolicy="no-referrer"
                    className="max-h-9 sm:max-h-11 w-auto max-w-[200px] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
                  />
                ) : (
                  <span className="font-ud-bold text-white/95 text-sm sm:text-base tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                    {activeLiveChannel.title}
                  </span>
                )}
              </div>
            )}

            {/* Channel / Show Standby Backdrop When Stream Is Buffering (Never Black) */}
            {(!liveChannelReady || liveZapTransition) && (
              <div className="absolute inset-0 z-20 pointer-events-none backdrop-blur-[3px] bg-black/20 flex flex-col items-center justify-center gap-4 px-8 text-center transition-opacity duration-300">
                {hasLogoImg && (
                  <img
                    src={activeLiveChannel.logoUrl}
                    alt={activeLiveChannel.title}
                    referrerPolicy="no-referrer"
                    className="h-20 sm:h-24 w-auto max-w-[260px] object-contain drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]"
                  />
                )}
                {epgProgram && (
                  <div className="text-lg sm:text-2xl font-ud-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] max-w-xl">
                    {epgProgram}
                  </div>
                )}
              </div>
            )}

            {/* Live TV Channel Info on Top-Left + Smaller ParadiseTV Watermark on Bottom-Right */}
            <div aria-hidden="true" className="absolute inset-0 z-[25] pointer-events-none">
              <div
                className={`absolute inset-0 transition-opacity duration-300 ${
                  liveBannerVisible || !liveChannelReady || liveZapTransition ? 'opacity-100' : 'opacity-0'
                }`}
                style={{
                  background:
                    'radial-gradient(ellipse 75% 55% at 0% 0%, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.42) 45%, rgba(0,0,0,0) 85%)',
                }}
              />
              <div
                data-testid="live-tv-channel-banner"
                className={`absolute left-8 sm:left-10 top-7 max-w-[72%] flex flex-col items-start text-left transition-all duration-300 ${
                  liveBannerVisible || !liveChannelReady || liveZapTransition
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 -translate-y-2'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="px-2 py-0.5 rounded text-[11px] font-ud-bold uppercase tracking-wider text-white"
                    style={{ backgroundColor: activeLiveChannel.isLiveSport ? '#E50914' : '#059669' }}
                  >
                    {activeLiveChannel.isLiveSport ? 'LIVE SPORTS' : 'LIVE TV'}
                  </span>
                  {epgTime && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-ud-bold bg-black/65 text-emerald-300">
                      {epgTime}
                    </span>
                  )}
                  <span
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-ud-bold ${
                      isLiveFav ? 'bg-[#E50914]/90 text-white' : 'bg-black/55 text-white/80'
                    }`}
                  >
                    <Heart className={`w-3 h-3 ${isLiveFav ? 'fill-current' : ''}`} />
                    <span>{isLiveFav ? 'Favorited (F)' : 'F Favorite'}</span>
                  </span>
                  <span className="text-xs font-ud-semibold text-white/75 uppercase tracking-wider">
                    Left / Right Switch · Up/Down Controls · Rect/Y Select · B Back
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  {hasLogoImg ? (
                    <img
                      src={activeLiveChannel.logoUrl}
                      alt={activeLiveChannel.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenLiveLogoIds((prev) => ({ ...prev, [activeLiveChannel.id]: true }))
                      }
                      className="h-14 sm:h-16 w-auto max-w-[190px] object-contain drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]"
                    />
                  ) : (
                    <h2 className="font-ud-bold text-white text-2xl sm:text-4xl leading-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                      {activeLiveChannel.title}
                    </h2>
                  )}
                  <div className="min-w-0">
                    {epgProgram && (
                      <div className="font-ud-bold text-white text-base sm:text-xl leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] truncate max-w-[460px]">
                        {epgProgram}
                      </div>
                    )}
                    {epgDesc && (
                      <div className="text-xs text-white/75 line-clamp-1 max-w-[460px] drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                        {epgDesc}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`absolute right-8 sm:right-10 transition-all duration-300 ${
                  liveControlsVisible ? 'bottom-28' : 'bottom-7'
                } opacity-100`}
              >
                <img
                  src="/assets/paradise-tv-logo.png"
                  alt="ParadiseTV"
                  data-testid="live-tv-paradise-logo"
                  className="h-10 sm:h-12 w-auto object-contain select-none drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)]"
                />
              </div>
            </div>

            {/* Interactive Live TV Controller OSD Bar (Up/Down or Select/Rectangle opens) */}
            <div
              data-testid="live-tv-controls-osd"
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 bottom-0 z-30 transition-all duration-300 ease-out ${
                liveControlsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
              }`}
            >
              <div className="w-full bg-[#22242A]/95 border-t border-[#3B3F4A] px-8 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="live-osd-prev"
                    onClick={() => {
                      setLiveControlIdx(0);
                      stepLiveChannel(-1);
                      bumpLiveOsd();
                    }}
                    className={`h-11 px-4 rounded-lg bg-[#111216] flex items-center gap-2 text-xs font-ud-bold text-white cursor-pointer focus:outline-none transition ${
                      liveControlIdx === 0
                        ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                        : 'border border-white/25 hover:border-white'
                    }`}
                  >
                    <SkipBack className="w-4 h-4" />
                    <span>Prev Channel</span>
                  </button>

                  <button
                    type="button"
                    data-testid="live-osd-next"
                    onClick={() => {
                      setLiveControlIdx(1);
                      stepLiveChannel(1);
                      bumpLiveOsd();
                    }}
                    className={`h-11 px-4 rounded-lg bg-[#111216] flex items-center gap-2 text-xs font-ud-bold text-white cursor-pointer focus:outline-none transition ${
                      liveControlIdx === 1
                        ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                        : 'border border-white/25 hover:border-white'
                    }`}
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Next Channel</span>
                  </button>

                  <button
                    type="button"
                    data-testid="live-osd-fav"
                    onClick={() => {
                      setLiveControlIdx(2);
                      if (activeLiveChannel) toggleLiveFavorite(activeLiveChannel);
                      bumpLiveOsd();
                    }}
                    className={`h-11 px-4 rounded-lg flex items-center gap-2 text-xs font-ud-bold text-white cursor-pointer focus:outline-none transition ${
                      liveControlIdx === 2
                        ? 'border-2 border-white ring-2 ring-white/70'
                        : 'border border-white/25 hover:border-white'
                    }`}
                    style={{ backgroundColor: isLiveFav ? '#E50914' : '#111216' }}
                  >
                    <Heart className={`w-4 h-4 ${isLiveFav ? 'fill-current' : ''}`} />
                    <span>{isLiveFav ? 'Favorited' : 'Favorite'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="live-osd-aspect"
                    onClick={() => {
                      setLiveControlIdx(3);
                      cycleLiveAspectMode();
                    }}
                    className={`h-11 px-3.5 rounded-lg bg-[#111216] flex items-center gap-2 text-xs font-ud-bold text-white cursor-pointer focus:outline-none transition ${
                      liveControlIdx === 3
                        ? 'border-2 border-white ring-2 ring-white/70 bg-black'
                        : 'border border-white/25 hover:border-white'
                    }`}
                    title={liveAspectMode}
                  >
                    {liveAspectMode === 'black-bars' ? (
                      <Film className="w-4 h-4" />
                    ) : liveAspectMode === 'painting-frame' ? (
                      <Minimize className="w-4 h-4" />
                    ) : liveAspectMode === 'bg-top-bottom' ? (
                      <RectangleHorizontal className="w-4 h-4" />
                    ) : liveAspectMode === 'bg-sides' ? (
                      <Square className="w-4 h-4" />
                    ) : (
                      <Maximize className="w-4 h-4" />
                    )}
                    <span>View</span>
                  </button>
                </div>

                <div className="text-xs font-ud-semibold text-white/70 hidden sm:block truncate max-w-[240px]">
                  {activeLiveChannel.title}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
