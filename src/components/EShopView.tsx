import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownAZ,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Download,
  Gamepad2,
  HardDrive,
  Keyboard,
  LayoutGrid,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pin,
  Play,
  Search,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AdaptivePalette,
  ApkpCategory,
  ApkpGameDetail,
  ApkpGameSummary,
  ApkpLibraryResponse,
  GameItem,
  UserProfile,
} from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { APKP_FALLBACK_CATALOG } from '../utils/apkportsParser';
import { ARCHIVE_FALLBACK_CATALOG, normalizeArchiveSearchTitle } from '../utils/archiveOrgParser';
import { NSWPEDIA_FALLBACK_CATALOG } from '../utils/nswpediaParser';
import { SWITCHSROM_FALLBACK_CATALOG } from '../utils/switchsromParser';
import { VIMM_FALLBACK_CATALOG } from '../utils/vimmParser';
import {
  ESHOP_ALPHABET_LETTERS,
  filterAndPaginateUnifiedCatalog,
  stepAlphabetLetter,
  unifyEshopCatalog,
} from '../utils/eshopHelpers';
import { UiKitAvatar } from './UiKitAvatar';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { BottomControllerGlyph } from './BottomControllerGlyph';
import { HlsVideoPlayer } from './HlsVideoPlayer';
import { SwitchKeyboardModal } from './SwitchKeyboardModal';
import { vibrateSectionOpen, vibrateSoftToggle } from '../utils/haptics';

type EShopSectionId =
  | 'highlights'
  | 'all'
  | 'forYou'
  | 'wishlist'
  | 'owned'
  | 'genres'
  | 'charts'
  | 'az';

interface EShopViewProps {
  metrics: Switch2LayoutMetrics;
  palette: AdaptivePalette;
  activeUser: UserProfile;
  wishlistIds: string[];
  installedSlugs: string[];
  installedNormalizedTitles?: string[];
  ownedGames?: GameItem[];
  fontScalePct?: number;
  onToggleWishlist: (id: string) => void;
  onInstallToHome: (game: ApkpGameSummary, detail?: ApkpGameDetail | null) => void;
  onEditOwnedGame?: (game: GameItem) => void;
  onOpenDownloadPage: (url: string) => void;
  onOpenUserSelect: () => void;
  onClose: () => void;
}

function normalizeShopTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const SYSTEM_NAME_MAP: Record<string, string> = {
  gba: 'Game Boy Advance',
  gbc: 'Game Boy Color',
  gb: 'Game Boy',
  ds: 'Nintendo DS',
  nds: 'Nintendo DS',
  '3ds': 'Nintendo 3DS',
  n64: 'Nintendo 64',
  snes: 'Super Nintendo',
  nes: 'NES',
  gc: 'GameCube',
  gamecube: 'GameCube',
  wii: 'Wii',
  wiiu: 'Wii U',
  switch: 'Nintendo Switch',
  ns: 'Nintendo Switch',
  ps1: 'PlayStation',
  psx: 'PlayStation',
  ps2: 'PlayStation 2',
  psp: 'PSP',
  pce: 'PC Engine',
  ngp: 'Neo Geo Pocket',
};

function formatEshopSystemName(game: ApkpGameSummary | ApkpGameDetail): string {
  const isSwitch =
    game.sourceSite === 'switchsrom' ||
    game.sourceSite === 'nswpedia' ||
    game.slug.startsWith('swr-') ||
    game.slug.startsWith('nsw-');
  if (isSwitch && !game.system) return 'Nintendo Switch';
  const rawSys = (game.system || '').trim();
  if (rawSys) {
    const key = rawSys.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (SYSTEM_NAME_MAP[key]) return SYSTEM_NAME_MAP[key];
    return rawSys;
  }
  return game.sourceSite === 'apkports' ? 'Android' : 'Nintendo Switch';
}

function getEshopGenreLabel(game: ApkpGameSummary | ApkpGameDetail): string {
  const cats = (game.categories || []).map((c) => c.trim()).filter(Boolean);
  return cats.slice(0, 2).join(' · ') || 'Action';
}

function splitEshopTitle(rawTitle: string): { primary: string; secondary?: string } {
  const clean = rawTitle.replace(/\s+/g, ' ').trim();
  if (!clean) return { primary: '' };
  const sepMatch = clean.match(/^(.{3,}?)\s*(?::|—|–|\s-\s)\s*(.+)$/);
  if (sepMatch && clean.length > 18) {
    return { primary: sepMatch[1].trim(), secondary: sepMatch[2].trim() };
  }
  if (clean.length <= 21) {
    return { primary: clean };
  }
  const words = clean.split(' ');
  if (words.length <= 2) {
    return { primary: clean };
  }
  const midChar = clean.length * 0.52;
  let acc = 0;
  let splitIdx = Math.ceil(words.length / 2);
  let bestDist = Infinity;
  for (let i = 1; i < words.length; i++) {
    acc += words[i - 1].length + 1;
    const dist = Math.abs(acc - midChar);
    if (dist < bestDist) {
      bestDist = dist;
      splitIdx = i;
    }
  }
  return {
    primary: words.slice(0, splitIdx).join(' '),
    secondary: words.slice(splitIdx).join(' '),
  };
}

function isDeviceCompatibleWithGame(game: ApkpGameSummary | ApkpGameDetail): boolean {
  const haystack = `${game.title} ${game.description || ''} ${'requirements' in game ? game.requirements || '' : ''}`.toLowerCase();
  const heavyPcSignals = [
    'rtx ',
    'gtx 1060',
    'gtx 1070',
    'gtx 1080',
    'gtx 16',
    '16 gb ram',
    '16gb ram',
    '32 gb ram',
    '32gb ram',
    'directx 12',
    'core i5',
    'core i7',
    'core i9',
    'ryzen 5',
    'ryzen 7',
    'unreal engine 5',
    'snapdragon 8 gen 2',
    'snapdragon 8 gen 3',
    'snapdragon 8 elite',
    '12gb ram',
    'cyberpunk 2077',
    'red dead redemption 2',
    'elden ring',
    'starfield',
    'hogwarts legacy',
    "baldur's gate 3",
    'alan wake 2',
    'black myth',
    'ps5',
    'xbox series',
  ];
  return !heavyPcSignals.some((sig) => haystack.includes(sig));
}

function getPreviewContainerLayout(
  game: ApkpGameSummary | ApkpGameDetail,
  naturalRatio: number | null
): { ratioClass: string; widthStyle?: string } {
  if (naturalRatio !== null && Number.isFinite(naturalRatio) && naturalRatio > 0) {
    if (naturalRatio >= 0.85 && naturalRatio <= 1.18) {
      return { ratioClass: 'aspect-square mx-auto', widthStyle: '82%' };
    }
    if (naturalRatio < 0.85) {
      return { ratioClass: 'aspect-[3/4] mx-auto', widthStyle: '72%' };
    }
    return { ratioClass: 'aspect-video w-full' };
  }
  const sys = `${game.system || ''} ${game.slug}`.toLowerCase();
  if (/(^|[^a-z])(gba|gbc|gb|ds|nds|snes|ps1|psx|ngp|pce)([^a-z]|$)/.test(sys)) {
    return { ratioClass: 'aspect-square mx-auto', widthStyle: '82%' };
  }
  if (
    game.sourceSite === 'switchsrom' ||
    game.sourceSite === 'nswpedia' ||
    /(switch|gamecube|wii|ps2|3ds|psp)/.test(sys)
  ) {
    return { ratioClass: 'aspect-[3/4] mx-auto', widthStyle: '72%' };
  }
  return { ratioClass: 'aspect-video w-full' };
}

const SIDEBAR_ITEMS: {
  id: EShopSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'highlights', label: 'Highlights', icon: Star },
  { id: 'all', label: 'All', icon: Layers },
  { id: 'forYou', label: 'For You', icon: Lightbulb },
  { id: 'wishlist', label: 'Wish List', icon: Star },
  { id: 'owned', label: 'Owned', icon: HardDrive },
  { id: 'genres', label: 'Genres', icon: Gamepad2 },
  { id: 'charts', label: 'Charts', icon: BarChart2 },
  { id: 'az', label: 'A > Z', icon: ArrowDownAZ },
];

const GENRE_FILTERS: ApkpCategory[] = [
  { name: 'Action', slug: 'action' },
  { name: 'RPG', slug: 'rpg' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Shooter', slug: 'shooter' },
  { name: 'Platformer', slug: 'platformer' },
  { name: 'Racing', slug: 'racing' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'GBA (Retro)', slug: 'gba' },
  { name: 'DS (Retro)', slug: 'ds' },
  { name: 'N64 (Retro)', slug: 'n64' },
  { name: 'SNES (Retro)', slug: 'snes' },
  { name: 'GameCube', slug: 'gamecube' },
  { name: 'PS2 (Retro)', slug: 'ps2' },
  { name: 'PSP (Retro)', slug: 'psp' },
  { name: 'Wii (Retro)', slug: 'wii' },
  { name: 'PS1 (Retro)', slug: 'ps1' },
];

const COMBINED_FALLBACK = unifyEshopCatalog([
  APKP_FALLBACK_CATALOG,
  SWITCHSROM_FALLBACK_CATALOG,
  ARCHIVE_FALLBACK_CATALOG,
  VIMM_FALLBACK_CATALOG,
  NSWPEDIA_FALLBACK_CATALOG,
]);

const ESHOP_NAV_STATE_KEY = 'skyline2_eshop_nav_state_v1';

interface SavedEShopNavState {
  section?: EShopSectionId;
  sidebarIdx?: number;
  selectedGenre?: string;
  activeLetter?: string;
  committedQuery?: string;
  page?: number;
  selectedCardIdx?: number;
  focusArea?: 'sidebar' | 'grid' | 'alphabet';
}

function loadEShopNavState(): SavedEShopNavState {
  try {
    const raw = sessionStorage.getItem(ESHOP_NAV_STATE_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as SavedEShopNavState) || {};
  } catch {
    return {};
  }
}

export function EShopView({
  metrics,
  palette,
  activeUser,
  wishlistIds,
  installedSlugs,
  installedNormalizedTitles = [],
  ownedGames = [],
  fontScalePct = 100,
  onToggleWishlist,
  onInstallToHome,
  onEditOwnedGame,
  onOpenDownloadPage,
  onOpenUserSelect,
  onClose,
}: EShopViewProps) {
  const initialNav = useRef<SavedEShopNavState>(loadEShopNavState()).current;
  const [section, setSection] = useState<EShopSectionId>(initialNav.section || 'highlights');
  const [activeLetter, setActiveLetter] = useState<string>(initialNav.activeLetter || 'All');
  const [focusArea, setFocusArea] = useState<'sidebar' | 'grid' | 'alphabet'>(
    initialNav.focusArea || 'grid'
  );
  const [sidebarIdx, setSidebarIdx] = useState(
    typeof initialNav.sidebarIdx === 'number' ? initialNav.sidebarIdx : 0
  );
  const [selectedGenre, setSelectedGenre] = useState(initialNav.selectedGenre || 'action');
  const [page, setPage] = useState(
    typeof initialNav.page === 'number' && initialNav.page >= 1 ? initialNav.page : 1
  );
  const [searchDraft, setSearchDraft] = useState(initialNav.committedQuery || '');
  const [committedQuery, setCommittedQuery] = useState(initialNav.committedQuery || '');
  const [searchKeyboardOpen, setSearchKeyboardOpen] = useState(false);

  const [games, setGames] = useState<ApkpGameSummary[]>(COMBINED_FALLBACK.slice(0, 6));
  const [totalCount, setTotalCount] = useState(COMBINED_FALLBACK.length);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(COMBINED_FALLBACK.length / 6)));
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [selectedCardIdx, setSelectedCardIdx] = useState(
    typeof initialNav.selectedCardIdx === 'number' && initialNav.selectedCardIdx >= 0
      ? initialNav.selectedCardIdx
      : 0
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(
        ESHOP_NAV_STATE_KEY,
        JSON.stringify({
          section,
          sidebarIdx,
          selectedGenre,
          activeLetter,
          committedQuery,
          page,
          selectedCardIdx,
          focusArea,
        })
      );
    } catch {
      // ignore session storage errors
    }
  }, [section, sidebarIdx, selectedGenre, activeLetter, committedQuery, page, selectedCardIdx, focusArea]);

  const [detailGame, setDetailGame] = useState<ApkpGameDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [wikiSummary, setWikiSummary] = useState<string>('');
  const [resolvedStream, setResolvedStream] = useState<{ url: string; kind: 'hls' | 'mp4' } | null>(null);
  const [resolvedYoutubeId, setResolvedYoutubeId] = useState<string>('');
  const [videoResolving, setVideoResolving] = useState(false);
  const [previewMode, setPreviewMode] = useState<'cover' | 'video' | 'shot'>('cover');
  const [previewVideoReady, setPreviewVideoReady] = useState(false);
  const [selectedShotIdx, setSelectedShotIdx] = useState(0);
  const [coverNaturalRatio, setCoverNaturalRatio] = useState<number | null>(null);
  const [previewMuted, setPreviewMuted] = useState(false);
  const [videoFullscreen, setVideoFullscreen] = useState(false);
  const [detailFocus, setDetailFocus] = useState<'back' | 'preview' | 'thumb' | 'download' | 'pin' | 'wishlist'>('thumb');
  const [detailThumbIdx, setDetailThumbIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<'none' | 'next' | 'prev'>('none');

  const detailReqIdRef = useRef(0);
  const libReqIdRef = useRef(0);
  const previewVolTimerRef = useRef<number | null>(null);
  const userPickedPreviewRef = useRef(false);
  const sectionNavMemoryRef = useRef<
    Record<string, { page: number; selectedCardIdx: number; activeLetter: string }>
  >({});
  const ytInlineIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytFullscreenIframeRef = useRef<HTMLIFrameElement | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const savedCatalogRef = useRef<Record<string, ApkpGameSummary>>({});

  const withShopCoverUrl = useCallback((rawCover: string | undefined, gameTitle: string) => {
    const cover = String(rawCover || '').trim();
    const t = encodeURIComponent(gameTitle || '');
    if (!cover || cover.startsWith('data:image/svg')) {
      return `/api/apkports/image?title=${t}`;
    }
    if (cover.startsWith('/api/apkports/image') && !cover.includes('&title=')) {
      return `${cover}${cover.includes('?') ? '&' : '?'}title=${t}`;
    }
    return cover;
  }, []);

  const installedNormalizedSet = new Set(installedNormalizedTitles.map((t) => normalizeShopTitle(t)));
  for (const og of ownedGames) {
    installedNormalizedSet.add(normalizeShopTitle(og.title));
  }
  const ownedByIdMap = new Map<string, GameItem>(ownedGames.map((og) => [og.id, og]));
  const isItemDownloaded = (slug?: string, title?: string) =>
    (Boolean(slug) && installedSlugs.includes(slug!)) ||
    (Boolean(title) && installedNormalizedSet.has(normalizeShopTitle(title!)));

  const fetchLibrary = useCallback(async () => {
    const reqId = ++libReqIdRef.current;
    const cleanQuery = committedQuery.trim();
    const effectiveLetter = cleanQuery ? 'All' : activeLetter;

    if (section === 'owned') {
      const ownedSummaries: ApkpGameSummary[] = ownedGames.map((g) => ({
        id: g.id,
        slug: g.apkportsSlug || g.id,
        title: g.title,
        coverUrl: g.coverUrl,
        rawImageUrl: g.coverUrl,
        description: g.summary,
        categories: [g.genre || 'Game'],
        franchises: g.developer ? [g.developer] : [],
        version: g.version || '1.0',
        portType: 'official',
        sourceSite: 'nswpedia',
        system: g.platform,
      }));
      const paged = filterAndPaginateUnifiedCatalog(ownedSummaries, {
        letter: effectiveLetter,
        q: cleanQuery,
        page,
        pageSize: 6,
      });
      setGames(paged.games);
      setTotalCount(paged.totalCount);
      setTotalPages(paged.totalPages);
      setHasMore(paged.page < paged.totalPages);
      setSelectedCardIdx((cur) => (cur >= Math.min(6, paged.games.length) ? 0 : cur));
      setLoading(false);
      return;
    }

    if (section === 'wishlist') {
      const baseItems = wishlistIds
        .map(
          (id) =>
            savedCatalogRef.current[id] ||
            COMBINED_FALLBACK.find((fb) => fb.id === id)
        )
        .filter((x): x is ApkpGameSummary => Boolean(x));
      const paged = filterAndPaginateUnifiedCatalog(baseItems, {
        letter: effectiveLetter,
        q: cleanQuery,
        page,
        pageSize: 6,
      });
      setGames(paged.games);
      setTotalCount(paged.totalCount);
      setTotalPages(paged.totalPages);
      setHasMore(paged.page < paged.totalPages);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const sp = new URLSearchParams();
      sp.set('page', String(page));
      sp.set('limit', '6');
      sp.set('letter', effectiveLetter);
      sp.set('section', section);
      if (cleanQuery) {
        // Searching ignores category/genre & letter filters to search ALL entries
        sp.set('q', cleanQuery);
        sp.set('sort', 'popular');
      } else if (section === 'genres') {
        sp.set('sort', 'popular');
        sp.set('category', selectedGenre);
      } else if (section === 'az') {
        sp.set('sort', 'title');
      } else if (section === 'all') {
        sp.set('sort', 'alpha');
      } else if (section === 'charts' || section === 'highlights') {
        sp.set('sort', 'popular');
      } else if (section === 'forYou') {
        sp.set('sort', 'popular');
        sp.set('category', 'action');
      } else {
        sp.set('sort', 'popular');
      }

      const res = await fetch(`/api/apkports/games?${sp.toString()}`);
      const json = (await res.json()) as ApkpLibraryResponse;
      if (reqId !== libReqIdRef.current) return;

      for (const g of json.games) {
        savedCatalogRef.current[g.id] = g;
      }

      setGames(json.games);
      setTotalCount(json.totalCount);
      setTotalPages(json.totalPages);
      setHasMore(Boolean(json.hasMore));
      setSelectedCardIdx((cur) => (cur >= Math.min(6, json.games.length) ? 0 : cur));
    } catch {
      if (reqId !== libReqIdRef.current) return;
      const paged = filterAndPaginateUnifiedCatalog(COMBINED_FALLBACK, {
        letter: effectiveLetter,
        category: cleanQuery ? '' : section === 'genres' ? selectedGenre : section === 'forYou' ? 'action' : '',
        section,
        q: cleanQuery,
        sort: section === 'az' ? 'title' : section === 'all' ? 'alpha' : 'popular',
        page,
        pageSize: 6,
      });
      setGames(paged.games);
      setTotalCount(paged.totalCount);
      setTotalPages(paged.totalPages);
      setHasMore(false);
    } finally {
      if (reqId === libReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeLetter, committedQuery, ownedGames, page, section, selectedGenre, wishlistIds]);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  const openDetail = useCallback(async (item: ApkpGameSummary) => {
    if (section === 'owned' && onEditOwnedGame) {
      const owned = ownedByIdMap.get(item.id) || ownedGames.find((g) => normalizeShopTitle(g.title) === normalizeShopTitle(item.title));
      if (owned) {
        onEditOwnedGame(owned);
        return;
      }
    }
    const reqId = ++detailReqIdRef.current;
    userPickedPreviewRef.current = false;
    setDetailLoading(true);
    setWikiSummary('');
    setVideoFullscreen(false);
    setPreviewMode('cover');
    setPreviewVideoReady(false);
    setSelectedShotIdx(0);
    setDetailFocus('thumb');
    setDetailThumbIdx(0);
    setFocusArea('grid');
    setCoverNaturalRatio(null);
    setPreviewMuted(false);
    setResolvedStream(null);
    setResolvedYoutubeId('');
    setVideoResolving(true);

    const isNsw = item.sourceSite === 'nswpedia' || item.slug.startsWith('nsw-');
    const isSwitchsrom = item.sourceSite === 'switchsrom' || item.slug.startsWith('swr-');
    const isVimm = item.sourceSite === 'vimm' || item.slug.startsWith('vimm-');
    const isArchive = item.sourceSite === 'archive' || item.slug.startsWith('archive-');
    const baseSource =
      item.pageUrl ||
      item.downloadUrl ||
      (isSwitchsrom
        ? 'https://app.switchsrom.com/roms/'
        : isArchive
          ? 'https://archive.org/download/ultimate-rom-collection/'
          : isVimm
            ? 'https://vimm.net/vault'
            : isNsw
              ? 'https://nswpedia.com/'
              : `https://www.apkports.com/game/${encodeURIComponent(item.slug)}`);

    setDetailGame({
      ...item,
      description:
        item.description ||
        `${item.title} — Loading complete Wikipedia description and release details...`,
      screenshots: [item.coverUrl],
      sourceUrl: baseSource,
      pageUrl: item.pageUrl || baseSource,
      downloadUrl: item.downloadUrl || baseSource,
    });

    const baseCleanTitle = normalizeArchiveSearchTitle(item.title)
      .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch\s*2?|PS2|GameCube|Wii|PC|DX|HD|USA|Europe|Japan)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanVideoQuery = baseCleanTitle || item.title;

    // 1. Resolve gameplay trailer independently so slow HTML scraping never blocks video preview
    fetch(`/api/video/resolve?q=${encodeURIComponent(`${cleanVideoQuery} gameplay trailer`)}&strict=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        async (
          vid: {
            ok?: boolean;
            kind?: 'hls' | 'mp4' | 'youtube';
            proxyUrl?: string;
            streamUrl?: string;
            videoId?: string;
            youtubeId?: string;
          } | null
        ) => {
          if (reqId !== detailReqIdRef.current) return;
          if (vid?.ok && (vid.proxyUrl || vid.streamUrl)) {
            setResolvedStream({
              url: vid.proxyUrl || vid.streamUrl!,
              kind: vid.kind === 'mp4' ? 'mp4' : 'hls',
            });
            setVideoResolving(false);
            if (!userPickedPreviewRef.current) {
              setPreviewMode('video');
              setDetailThumbIdx(1);
            }
            return;
          }
          if (vid?.youtubeId || vid?.videoId) {
            setResolvedYoutubeId(vid.youtubeId || vid.videoId || '');
            setVideoResolving(false);
            if (!userPickedPreviewRef.current) {
              setPreviewMode('video');
              setDetailThumbIdx(1);
            }
            return;
          }
          try {
            const ytRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanVideoQuery)}`);
            const ytData = ytRes.ok
              ? ((await ytRes.json()) as { found?: boolean; videoId?: string })
              : null;
            if (reqId !== detailReqIdRef.current) return;
            if (ytData?.found && ytData.videoId) {
              setResolvedYoutubeId(ytData.videoId);
              if (!userPickedPreviewRef.current) {
                setPreviewMode('video');
                setDetailThumbIdx(1);
              }
            }
          } catch {
            // no trailer fallback
          } finally {
            if (reqId === detailReqIdRef.current) setVideoResolving(false);
          }
        }
      )
      .catch(async () => {
        if (reqId !== detailReqIdRef.current) return;
        try {
          const ytRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanVideoQuery)}`);
          const ytData = ytRes.ok ? ((await ytRes.json()) as { videoId?: string }) : null;
          if (reqId === detailReqIdRef.current && ytData?.videoId) {
            setResolvedYoutubeId(ytData.videoId);
            if (!userPickedPreviewRef.current) {
              setPreviewMode('video');
              setDetailThumbIdx(1);
            }
          }
        } catch {
          // ignore
        } finally {
          if (reqId === detailReqIdRef.current) setVideoResolving(false);
        }
      });

    // 2. Fetch Wikipedia summary independently using normalized title
    fetch(`/api/wikipedia/summary?title=${encodeURIComponent(cleanVideoQuery)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((wiki) => {
        if (reqId === detailReqIdRef.current && wiki?.extract) {
          setWikiSummary(String(wiki.extract));
        }
      })
      .catch(() => {});

    // 3. Fetch store detail metadata & screenshots independently
    try {
      const detailRes = await fetch(`/api/apkports/game/${encodeURIComponent(item.slug)}`).then((r) =>
        r.ok ? r.json() : null
      );
      if (reqId === detailReqIdRef.current && detailRes) {
        const typedDetail = detailRes as ApkpGameDetail;
        setDetailGame(typedDetail);
        if (savedCatalogRef.current[item.id]) {
          savedCatalogRef.current[item.id] = {
            ...savedCatalogRef.current[item.id],
            coverUrl: typedDetail.coverUrl || savedCatalogRef.current[item.id].coverUrl,
            title: typedDetail.title || savedCatalogRef.current[item.id].title,
            description: typedDetail.description || savedCatalogRef.current[item.id].description,
          };
        }
      }
    } catch {
      // keep initial summary
    } finally {
      if (reqId === detailReqIdRef.current) setDetailLoading(false);
    }
  }, [onEditOwnedGame, ownedByIdMap, ownedGames, section]);

  useEffect(() => {
    if (previewMode !== 'video' || videoFullscreen || (!resolvedStream && !resolvedYoutubeId)) {
      setPreviewVideoReady(false);
    }
  }, [previewMode, videoFullscreen, resolvedStream, resolvedYoutubeId]);

  useEffect(() => {
    if (previewMode !== 'video' || !resolvedYoutubeId || videoFullscreen) return;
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
    }, 1200);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(fallbackTimer);
    };
  }, [previewMode, resolvedYoutubeId, videoFullscreen]);

  const rampYoutubeInlineVolume = useCallback((win: Window | null | undefined, mutedFlag: boolean) => {
    if (!win) return;
    if (previewVolTimerRef.current) {
      window.clearInterval(previewVolTimerRef.current);
      previewVolTimerRef.current = null;
    }
    if (mutedFlag) {
      win.postMessage(JSON.stringify({ event: 'command', func: 'mute', args: [] }), '*');
      return;
    }
    win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [0] }), '*');
    win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
    let vol = 0;
    previewVolTimerRef.current = window.setInterval(() => {
      vol = Math.min(65, vol + 6);
      win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [vol] }), '*');
      if (vol >= 65 && previewVolTimerRef.current) {
        window.clearInterval(previewVolTimerRef.current);
        previewVolTimerRef.current = null;
      }
    }, 80);
  }, []);

  useEffect(() => {
    if (!ytInlineIframeRef.current?.contentWindow || !resolvedYoutubeId || previewMode !== 'video') return;
    rampYoutubeInlineVolume(ytInlineIframeRef.current.contentWindow, previewMuted);
  }, [previewMuted, resolvedYoutubeId, previewMode, rampYoutubeInlineVolume]);

  useEffect(() => {
    return () => {
      if (previewVolTimerRef.current) window.clearInterval(previewVolTimerRef.current);
    };
  }, []);

  const activateSection = useCallback(
    (idx: number) => {
      const chosen = SIDEBAR_ITEMS[idx];
      if (!chosen) return;
      vibrateSoftToggle();
      const curKey = section === 'genres' ? `${section}:${selectedGenre}` : section;
      sectionNavMemoryRef.current[curKey] = { page, selectedCardIdx, activeLetter };

      setSidebarIdx(idx);
      setDetailGame(null);
      setVideoFullscreen(false);
      setSection(chosen.id);

      const nextKey = chosen.id === 'genres' ? `${chosen.id}:${selectedGenre}` : chosen.id;
      const saved = sectionNavMemoryRef.current[nextKey];
      setPage(saved ? saved.page : 1);
      setSelectedCardIdx(saved ? saved.selectedCardIdx : 0);
      setActiveLetter(saved ? saved.activeLetter : 'All');
    },
    [activeLetter, page, section, selectedCardIdx, selectedGenre]
  );

  // Full controller navigation: 2D grid + continuous left scroll to prev page + L1/R1 paging + complete detail page D-Pad nav
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchKeyboardOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          e.preventDefault();
          target.blur();
        }
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setSearchKeyboardOpen(true);
        return;
      }
      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (videoFullscreen) setVideoFullscreen(false);
        else if (detailGame) setDetailGame(null);
        else if (focusArea !== 'sidebar') setFocusArea('sidebar');
        else onClose();
        return;
      }

      if (detailGame) {
        const hasVideoOption = Boolean(resolvedStream || resolvedYoutubeId || videoResolving);
        const hasPlayableVideo = Boolean(resolvedStream || resolvedYoutubeId);
        const extraShots = (detailGame.screenshots || [])
          .filter((s) => s && s !== detailGame.coverUrl)
          .slice(0, 2);
        const thumbOptions: Array<{ type: 'cover' | 'video' | 'shot'; shotIdx?: number }> = [
          { type: 'cover' },
          ...(hasVideoOption ? [{ type: 'video' as const }] : []),
          ...extraShots.map((_, idx) => ({ type: 'shot' as const, shotIdx: idx })),
        ];

        const selectThumbByIdx = (idx: number) => {
          userPickedPreviewRef.current = true;
          const safe = Math.max(0, Math.min(thumbOptions.length - 1, idx));
          setDetailThumbIdx(safe);
          const opt = thumbOptions[safe];
          if (!opt) return;
          if (opt.type === 'cover') {
            setPreviewMode('cover');
          } else if (opt.type === 'video') {
            setPreviewMuted(false);
            setPreviewMode('video');
          } else {
            setSelectedShotIdx(opt.shotIdx ?? 0);
            setPreviewMode('shot');
          }
        };

        if (videoFullscreen) {
          if (lower === 'y') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            setVideoFullscreen(false);
          }
          return;
        }

        if (lower === 'y' && hasPlayableVideo) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setPreviewMode('video');
          setVideoFullscreen((v) => !v);
          return;
        }
        if (lower === 'x') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          onToggleWishlist(detailGame.id);
          return;
        }
        if (lower === 'm' && previewMode === 'video' && hasPlayableVideo) {
          e.preventDefault();
          e.stopPropagation();
          setPreviewMuted((m) => !m);
          return;
        }

        if (focusArea === 'sidebar') {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            activateSection((sidebarIdx + 1) % SIDEBAR_ITEMS.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            activateSection((sidebarIdx - 1 + SIDEBAR_ITEMS.length) % SIDEBAR_ITEMS.length);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            setFocusArea('grid');
            setDetailFocus('thumb');
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            activateSection(sidebarIdx);
            setFocusArea('sidebar');
          }
          return;
        }

        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocus === 'thumb') {
            if (detailThumbIdx > 0) {
              selectThumbByIdx(detailThumbIdx - 1);
            } else {
              setFocusArea('sidebar');
            }
          } else if (detailFocus === 'preview' || detailFocus === 'back') {
            setFocusArea('sidebar');
          } else if (detailFocus === 'wishlist') {
            setDetailFocus('pin');
          } else if (detailFocus === 'pin') {
            setDetailFocus('download');
          } else if (detailFocus === 'download') {
            setDetailFocus('thumb');
            selectThumbByIdx(thumbOptions.length - 1);
          }
          return;
        }

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocus === 'thumb') {
            if (detailThumbIdx + 1 < thumbOptions.length) {
              selectThumbByIdx(detailThumbIdx + 1);
            } else {
              setDetailFocus('download');
            }
          } else if (detailFocus === 'preview' || detailFocus === 'back') {
            setDetailFocus('download');
          } else if (detailFocus === 'download') {
            setDetailFocus('pin');
          } else if (detailFocus === 'pin') {
            setDetailFocus('wishlist');
          }
          return;
        }

        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocus === 'preview') setDetailFocus('back');
          else if (detailFocus === 'thumb') setDetailFocus('preview');
          else if (detailFocus === 'download' || detailFocus === 'pin' || detailFocus === 'wishlist') {
            setDetailFocus('preview');
          }
          return;
        }

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocus === 'back') setDetailFocus('preview');
          else if (detailFocus === 'preview') setDetailFocus('thumb');
          else if (detailFocus === 'thumb') setDetailFocus('download');
          return;
        }

        if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
          e.preventDefault();
          e.stopPropagation();
          if (detailFocus === 'back') {
            setDetailGame(null);
          } else if (detailFocus === 'preview') {
            if (hasPlayableVideo) {
              setPreviewMode('video');
              setVideoFullscreen(true);
            }
          } else if (detailFocus === 'thumb') {
            const curOpt = thumbOptions[detailThumbIdx];
            if (curOpt?.type === 'video' && previewMode === 'video' && hasPlayableVideo) {
              setVideoFullscreen(true);
            } else {
              selectThumbByIdx(detailThumbIdx);
            }
          } else if (detailFocus === 'download') {
            onInstallToHome(detailGame, detailGame);
            onOpenDownloadPage(
              detailGame.pageUrl || detailGame.downloadUrl || detailGame.sourceUrl
            );
          } else if (detailFocus === 'pin') {
            onInstallToHome(detailGame, detailGame);
          } else if (detailFocus === 'wishlist') {
            onToggleWishlist(detailGame.id);
          }
          return;
        }
        return;
      }

      // L1 / R1 (q/e, [/]) step page by page (holdable), only switching letter at boundaries
      if (lower === 'q' || e.key === '[') {
        e.preventDefault();
        e.stopPropagation();
        setSlideDir('prev');
        if (page > 1) {
          setPage((p) => Math.max(1, p - 1));
        } else {
          setActiveLetter((cur) => stepAlphabetLetter(cur, -1));
          setPage(1);
          setSelectedCardIdx(0);
        }
        return;
      }
      if (lower === 'e' || e.key === ']') {
        e.preventDefault();
        e.stopPropagation();
        setSlideDir('next');
        if (page < totalPages || hasMore) {
          setPage((p) => p + 1);
        } else {
          setActiveLetter((cur) => stepAlphabetLetter(cur, 1));
          setPage(1);
          setSelectedCardIdx(0);
        }
        return;
      }

      if (focusArea === 'sidebar') {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          const next = (sidebarIdx + 1) % SIDEBAR_ITEMS.length;
          activateSection(next);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          const prev = (sidebarIdx - 1 + SIDEBAR_ITEMS.length) % SIDEBAR_ITEMS.length;
          activateSection(prev);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          setFocusArea('grid');
          setSelectedCardIdx(0);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          activateSection(sidebarIdx);
          setFocusArea('sidebar');
        }
        return;
      }

      if (focusArea === 'alphabet') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          setActiveLetter((cur) => stepAlphabetLetter(cur, -1));
          setPage(1);
          setSelectedCardIdx(0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          setActiveLetter((cur) => stepAlphabetLetter(cur, 1));
          setPage(1);
          setSelectedCardIdx(0);
        } else if (e.key === 'ArrowUp' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          setFocusArea('grid');
        }
        return;
      }

      const visibleCount = Math.min(6, games.length);

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        if (visibleCount === 0) {
          setFocusArea('sidebar');
        } else if (selectedCardIdx % 3 === 0) {
          if (page > 1) {
            setSlideDir('prev');
            setPage((p) => Math.max(1, p - 1));
            setSelectedCardIdx(Math.min(5, selectedCardIdx + 2));
          } else {
            setFocusArea('sidebar');
          }
        } else {
          setSelectedCardIdx((p) => p - 1);
        }
      } else if (e.key === 'ArrowRight' && visibleCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        if (selectedCardIdx % 3 === 2 && (page < totalPages || hasMore)) {
          setSlideDir('next');
          setPage((p) => p + 1);
          setSelectedCardIdx(Math.max(0, selectedCardIdx - 2));
        } else if (selectedCardIdx + 1 < visibleCount) {
          setSelectedCardIdx((p) => p + 1);
        }
      } else if (e.key === 'ArrowDown' && visibleCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        if (selectedCardIdx + 3 < visibleCount) {
          setSelectedCardIdx((p) => p + 3);
        } else {
          setFocusArea('alphabet');
        }
      } else if (e.key === 'ArrowUp' && visibleCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedCardIdx((p) => (p - 3 >= 0 ? p - 3 : p));
      } else if (lower === 'x' && games[selectedCardIdx]) {
        e.preventDefault();
        e.stopPropagation();
        onToggleWishlist(games[selectedCardIdx].id);
      } else if (e.key === 'Enter' && games[selectedCardIdx]) {
        e.preventDefault();
        e.stopPropagation();
        openDetail(games[selectedCardIdx]);
      } else if (e.key === 'PageUp' && page > 1) {
        e.preventDefault();
        e.stopPropagation();
        setSlideDir('prev');
        setPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'PageDown' && (page < totalPages || hasMore)) {
        e.preventDefault();
        e.stopPropagation();
        setSlideDir('next');
        setPage((p) => p + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activateSection,
    detailFocus,
    detailGame,
    detailThumbIdx,
    focusArea,
    games,
    hasMore,
    onClose,
    onInstallToHome,
    onOpenDownloadPage,
    onToggleWishlist,
    openDetail,
    page,
    previewMode,
    resolvedStream,
    resolvedYoutubeId,
    selectedCardIdx,
    sidebarIdx,
    totalPages,
    searchKeyboardOpen,
    videoFullscreen,
    videoResolving,
  ]);

  const h = metrics.viewportHeight;
  const fontScale = fontScalePct / 100;
  const displayedGames = games.slice(0, 6);
  const selectedGame = displayedGames[selectedCardIdx] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="eShop"
      data-testid="eshop-view"
      className="animate-ns2-fade absolute inset-0 z-40 flex flex-col overflow-hidden select-none"
      style={{ backgroundColor: '#191A1D', color: '#F3F4F6' }}
    >
      <div className="flex-1 flex min-h-0">
        {/* Left Sidebar (No outer container border; Black bag logo on red header; Larger sidebar font) */}
        <aside
          className="flex flex-col shrink-0 h-full"
          style={{
            width: '25.5%',
            backgroundColor: '#232428',
          }}
        >
          {/* Nintendo Red Header with Black eShop Bag Logo */}
          <div
            className="flex items-center gap-2.5 px-4 shrink-0"
            style={{
              height: `${Math.max(48, Math.round(h * 0.105))}px`,
              backgroundColor: '#E60012',
              color: '#111111',
            }}
          >
            <svg
              width={Math.max(24, Math.round(h * 0.044))}
              height={Math.max(24, Math.round(h * 0.044))}
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M11.5 11V8.8a4.5 4.5 0 0 1 9 0V11"
                stroke="#111111"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M6.6 11.5h18.8l1.2 13.3a2.2 2.2 0 0 1-2.2 2.4H7.6a2.2 2.2 0 0 1-2.2-2.4l1.2-13.3Z"
                stroke="#111111"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M12.2 15.2a3.8 3.8 0 0 0 7.6 0"
                stroke="#111111"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <span
              className="font-ud-bold font-bold tracking-tight truncate"
              style={{ fontSize: `${Math.round(Math.max(17, h * 0.036) * fontScale)}px`, color: '#111111' }}
            >
              eShop
            </span>
          </div>

          <nav aria-label="eShop Categories" className="flex-1 overflow-y-auto py-2 no-scrollbar">
            {SIDEBAR_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              const isSidebarFocused = focusArea === 'sidebar' && sidebarIdx === idx;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    data-testid={`eshop-nav-${item.id}`}
                    onClick={() => {
                      activateSection(idx);
                      setFocusArea('sidebar');
                    }}
                    className="relative w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer transition-colors hover:bg-white/5 focus:outline-none"
                    style={{
                      color: isActive ? '#FFFFFF' : '#E5E7EB',
                      backgroundColor: isSidebarFocused
                        ? 'rgba(230,0,18,0.22)'
                        : 'transparent',
                      border: isSidebarFocused
                        ? '2.5px solid #E60012'
                        : isActive
                          ? '2.5px solid #E60012'
                          : '2.5px solid transparent',
                      fontSize: `${Math.round(Math.max(17, h * 0.032) * fontScale)}px`,
                    }}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1.5 top-2 bottom-2 w-[3.5px] rounded-full"
                        style={{ backgroundColor: '#E60012' }}
                      />
                    )}
                    <Icon className="w-5 h-5 shrink-0 ml-1.5 opacity-95" />
                    <span className={isActive ? 'font-ud-bold' : 'font-ud-semibold'}>
                      {item.label}
                    </span>
                    {item.id === 'wishlist' && wishlistIds.length > 0 && (
                      <span className="ml-auto text-xs px-1.5 py-0.5 rounded bg-white/15 font-mono-tabular text-white">
                        {wishlistIds.length}
                      </span>
                    )}
                    {item.id === 'owned' && ownedGames.length > 0 && (
                      <span className="ml-auto text-xs px-1.5 py-0.5 rounded bg-white/15 font-mono-tabular text-white">
                        {ownedGames.length}
                      </span>
                    )}
                  </button>

                  {item.id === 'genres' && section === 'genres' && (
                    <div className="pl-9 pr-3 py-1.5 space-y-1 bg-black/20">
                      {GENRE_FILTERS.map((g) => {
                        const activeG = selectedGenre === g.slug;
                        const sidebarHasFocus = focusArea === 'sidebar';
                        return (
                          <button
                            key={g.slug}
                            type="button"
                            onClick={() => {
                              vibrateSoftToggle();
                              setSelectedGenre(g.slug);
                              setPage(1);
                              setFocusArea('sidebar');
                            }}
                            className={`w-full text-left px-2.5 py-1 rounded text-sm cursor-pointer focus:outline-none transition-colors ${
                              activeG ? 'font-ud-bold text-white' : 'font-ud-regular text-gray-300 hover:text-white'
                            }`}
                            style={{
                              backgroundColor: activeG && sidebarHasFocus ? '#E60012' : 'transparent',
                              border: activeG ? '1.5px solid #E60012' : '1.5px solid transparent',
                            }}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Pane */}
        <div
          data-scroll-container="true"
          className="flex-1 flex flex-col min-w-0 h-full px-6 pt-3 pb-2 overflow-hidden"
        >
          {detailGame ? (
            (() => {
              const systemLabel = formatEshopSystemName(detailGame);
              const genreLabel = getEshopGenreLabel(detailGame);
              const titleParts = splitEshopTitle(detailGame.title);
              const isCompatible = isDeviceCompatibleWithGame(detailGame);
              const isWished = wishlistIds.includes(detailGame.id);
              const isPinned = isItemDownloaded(detailGame.slug, detailGame.title);
              const extraShots = (detailGame.screenshots || []).filter(
                (s) => s && s !== detailGame.coverUrl
              );
              const hasVideoThumb = Boolean(resolvedStream || resolvedYoutubeId || videoResolving);
              const hasPlayableVideo = Boolean(resolvedStream || resolvedYoutubeId);
              const coverLayout = getPreviewContainerLayout(detailGame, coverNaturalRatio);

              return (
                <div
                  data-scroll-container="true"
                  className="flex-1 flex flex-col min-h-0 overflow-y-auto no-scrollbar"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setVideoFullscreen(false);
                        setDetailGame(null);
                      }}
                      className="flex items-center gap-2 px-2.5 py-1 rounded-md text-sm font-ud-bold text-gray-200 hover:text-white cursor-pointer"
                      style={{
                        border:
                          focusArea !== 'sidebar' && detailFocus === 'back'
                            ? '2px solid #FFFFFF'
                            : '2px solid transparent',
                      }}
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>eShop</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-6 py-4">
                    <div className="col-span-5 space-y-3">
                      {/* 1st Preview: Cover in natural/platform aspect ratio; selecting Video thumbnail switches immediately to muted inline playback */}
                      <div
                        role={previewMode === 'video' && hasPlayableVideo ? 'button' : undefined}
                        tabIndex={previewMode === 'video' && hasPlayableVideo ? 0 : undefined}
                        onClick={() => {
                          setFocusArea('grid');
                          setDetailFocus('preview');
                          if (previewMode === 'video' && hasPlayableVideo) {
                            setVideoFullscreen(true);
                          }
                        }}
                        className={`relative rounded-md overflow-hidden bg-black transition-all duration-200 ${
                          previewMode === 'video'
                            ? 'aspect-video w-full cursor-pointer group'
                            : previewMode === 'shot'
                              ? 'aspect-video w-full'
                              : coverLayout.ratioClass
                        }`}
                        style={{
                          border:
                            focusArea !== 'sidebar' && detailFocus === 'preview'
                              ? '3px solid #FFFFFF'
                              : '2.5px solid #E60012',
                          boxShadow:
                            focusArea !== 'sidebar' && detailFocus === 'preview'
                              ? '0 0 0 2px #E60012'
                              : 'none',
                          width: previewMode === 'cover' ? coverLayout.widthStyle : undefined,
                          maxHeight: '260px',
                        }}
                      >
                        {previewMode === 'video' && resolvedStream && !videoFullscreen ? (
                          <>
                            <img
                              src={withShopCoverUrl(detailGame.coverUrl, detailGame.title)}
                              alt={detailGame.title}
                              referrerPolicy="no-referrer"
                              className={`relative z-0 w-full h-full object-cover transition-opacity duration-300 ${
                                previewVideoReady ? 'opacity-0' : 'opacity-100'
                              }`}
                            />
                            <div className="absolute inset-0 z-10 overflow-hidden bg-black/20">
                              <HlsVideoPlayer
                                src={resolvedStream.url}
                                kind={resolvedStream.kind}
                                muted={previewMuted}
                                volume={0.65}
                                fadeVolume
                                loop
                                autoPlay
                                fadeInOnReady
                                onReady={() => setPreviewVideoReady(true)}
                                onError={() => {
                                  setPreviewVideoReady(false);
                                  setResolvedStream(null);
                                  if (!resolvedYoutubeId) setPreviewMode('cover');
                                }}
                                wrapperClassName="w-full h-full"
                                className="w-full h-full object-cover pointer-events-none"
                              />
                            </div>
                            <div aria-hidden="true" className="absolute inset-0 z-[15]" />
                            <div className="absolute bottom-2 right-2 z-20 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setPreviewMuted((m) => !m);
                                }}
                                className="px-2 py-1 rounded bg-black/80 hover:bg-black text-white text-[11px] font-ud-bold flex items-center gap-1 cursor-pointer"
                                title={previewMuted ? 'Unmute Trailer' : 'Mute Trailer'}
                              >
                                {previewMuted ? (
                                  <VolumeX className="w-3.5 h-3.5" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                <span>{previewMuted ? 'Muted' : 'Audio'}</span>
                              </button>
                              <button
                                type="button"
                                data-testid="eshop-open-fullscreen-btn"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setVideoFullscreen(true);
                                }}
                                className="px-2.5 py-1 rounded bg-black/80 hover:bg-black text-white text-[11px] font-ud-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                                <span>Fullscreen (Y)</span>
                              </button>
                            </div>
                          </>
                        ) : previewMode === 'video' && resolvedYoutubeId && !videoFullscreen ? (
                          <>
                            <img
                              src={withShopCoverUrl(detailGame.coverUrl, detailGame.title)}
                              alt={detailGame.title}
                              referrerPolicy="no-referrer"
                              className={`relative z-0 w-full h-full object-cover transition-opacity duration-300 ${
                                previewVideoReady ? 'opacity-0' : 'opacity-100'
                              }`}
                            />
                            <div
                              className={`absolute inset-0 z-10 overflow-hidden transition-opacity duration-300 ${
                                previewVideoReady ? 'opacity-100' : 'opacity-0'
                              }`}
                            >
                              <iframe
                                ref={ytInlineIframeRef}
                                key={resolvedYoutubeId}
                                src={`https://www.youtube.com/embed/${resolvedYoutubeId}?autoplay=1&mute=1&controls=0&modestbranding=1&iv_load_policy=3&rel=0&playsinline=1&loop=1&playlist=${resolvedYoutubeId}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                                title={`${detailGame.title} Inline Preview`}
                                onLoad={() => {
                                  const win = ytInlineIframeRef.current?.contentWindow;
                                  win?.postMessage(JSON.stringify({ event: 'listening' }), '*');
                                  win?.postMessage(
                                    JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
                                    '*'
                                  );
                                  rampYoutubeInlineVolume(win, previewMuted);
                                  window.setTimeout(() => setPreviewVideoReady(true), 350);
                                }}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                className="w-full h-full border-0 scale-[1.12] pointer-events-none"
                              />
                            </div>
                            <div aria-hidden="true" className="absolute inset-0 z-[15]" />
                            <div className="absolute bottom-2 right-2 z-20 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setPreviewMuted((m) => !m);
                                }}
                                className="px-2 py-1 rounded bg-black/80 hover:bg-black text-white text-[11px] font-ud-bold flex items-center gap-1 cursor-pointer"
                              >
                                {previewMuted ? (
                                  <VolumeX className="w-3.5 h-3.5" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                <span>{previewMuted ? 'Muted' : 'Audio'}</span>
                              </button>
                              <button
                                type="button"
                                data-testid="eshop-open-fullscreen-btn"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setVideoFullscreen(true);
                                }}
                                className="px-2.5 py-1 rounded bg-black/80 hover:bg-black text-white text-[11px] font-ud-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                                <span>Fullscreen (Y)</span>
                              </button>
                            </div>
                          </>
                        ) : previewMode === 'shot' && extraShots[selectedShotIdx] ? (
                          <img
                            src={extraShots[selectedShotIdx]}
                            alt={detailGame.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover block"
                          />
                        ) : (
                          <img
                            src={withShopCoverUrl(detailGame.coverUrl, detailGame.title)}
                            alt={detailGame.title}
                            referrerPolicy="no-referrer"
                            onLoad={(e) => {
                              const nw = e.currentTarget.naturalWidth;
                              const nh = e.currentTarget.naturalHeight;
                              if (nw > 0 && nh > 0) {
                                setCoverNaturalRatio(nw / nh);
                              }
                            }}
                            className="w-full h-full object-cover block"
                          />
                        )}
                      </div>

                      {/* Thumbnail Selector Below Preview: 1st = Cover, 2nd = Unmuted Video Preview fade-in, then extra shots */}
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                        <button
                          type="button"
                          data-testid="eshop-thumb-cover"
                          onClick={() => {
                            userPickedPreviewRef.current = true;
                            setFocusArea('grid');
                            setDetailFocus('thumb');
                            setDetailThumbIdx(0);
                            setPreviewMode('cover');
                          }}
                          aria-label="Show game cover"
                          className={`relative shrink-0 h-14 rounded overflow-hidden bg-black/50 cursor-pointer focus:outline-none transition-transform active:scale-95 ${
                            coverNaturalRatio !== null && coverNaturalRatio >= 0.85 && coverNaturalRatio <= 1.18
                              ? 'w-14'
                              : 'w-20'
                          }`}
                          style={{
                            border:
                              focusArea !== 'sidebar' && detailFocus === 'thumb' && detailThumbIdx === 0
                                ? '2.5px solid #FFFFFF'
                                : previewMode === 'cover'
                                  ? '2.5px solid #E60012'
                                  : '1.5px solid rgba(255,255,255,0.18)',
                          }}
                        >
                          <img
                            src={withShopCoverUrl(detailGame.coverUrl, detailGame.title)}
                            alt="Cover"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover block"
                          />
                        </button>

                        {hasVideoThumb && (
                          <button
                            type="button"
                            data-testid="eshop-thumb-video"
                            onClick={() => {
                              userPickedPreviewRef.current = true;
                              setFocusArea('grid');
                              setDetailFocus('thumb');
                              setDetailThumbIdx(1);
                              setPreviewMuted(false);
                              setPreviewMode('video');
                            }}
                            aria-label="Play gameplay preview"
                            className="relative shrink-0 w-24 h-14 rounded overflow-hidden bg-black cursor-pointer focus:outline-none transition-transform active:scale-95"
                            style={{
                              border:
                                focusArea !== 'sidebar' && detailFocus === 'thumb' && detailThumbIdx === 1
                                  ? '2.5px solid #FFFFFF'
                                  : previewMode === 'video'
                                    ? '2.5px solid #E60012'
                                    : '1.5px solid rgba(255,255,255,0.18)',
                            }}
                          >
                            <img
                              src={withShopCoverUrl(detailGame.coverUrl, detailGame.title)}
                              alt="Video preview"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-70"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                              <span className="w-7 h-7 rounded-full bg-[#E60012]/90 flex items-center justify-center text-white">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </span>
                            </span>
                          </button>
                        )}

                        {extraShots.slice(0, 2).map((shot, idx) => {
                          const thumbIdx = (hasVideoThumb ? 2 : 1) + idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setFocusArea('grid');
                                setDetailFocus('thumb');
                                setDetailThumbIdx(thumbIdx);
                                setSelectedShotIdx(idx);
                                setPreviewMode('shot');
                              }}
                              aria-label={`Screenshot ${idx + 1}`}
                              className="relative shrink-0 w-24 h-14 rounded overflow-hidden bg-black/40 cursor-pointer focus:outline-none transition-transform active:scale-95"
                              style={{
                                border:
                                  focusArea !== 'sidebar' && detailFocus === 'thumb' && detailThumbIdx === thumbIdx
                                    ? '2.5px solid #FFFFFF'
                                    : previewMode === 'shot' && selectedShotIdx === idx
                                      ? '2.5px solid #E60012'
                                      : '1.5px solid rgba(255,255,255,0.18)',
                              }}
                            >
                              <img
                                src={shot}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const parent = e.currentTarget.parentElement;
                                  if (parent) parent.style.display = 'none';
                                }}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="col-span-7 flex flex-col justify-between min-h-0 space-y-3">
                      <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
                        {/* Top metadata: strictly System and Genre only */}
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <span
                            data-testid="eshop-detail-system"
                            className="px-2.5 py-0.5 rounded text-[11px] font-ud-bold uppercase bg-[#E60012] text-white"
                          >
                            {systemLabel}
                          </span>
                          <span
                            data-testid="eshop-detail-genre"
                            className="px-2.5 py-0.5 rounded text-[11px] font-ud-medium bg-white/10 text-gray-200"
                          >
                            {genreLabel}
                          </span>
                        </div>

                        {/* Title: Bold primary line; smart 2-line split when long (medium subtitle on 2nd line) */}
                        <h2 data-testid="eshop-detail-title" className="tracking-tight shrink-0 leading-tight">
                          <span
                            className="block font-ud-bold font-bold text-white"
                            style={{ fontSize: `${Math.round(Math.max(20, h * 0.044) * fontScale)}px` }}
                          >
                            {titleParts.primary}
                          </span>
                          {titleParts.secondary && (
                            <span
                              className="block font-ud-medium text-gray-200 mt-0.5"
                              style={{ fontSize: `${Math.round(Math.max(15, h * 0.031) * fontScale)}px` }}
                            >
                              {titleParts.secondary}
                            </span>
                          )}
                        </h2>

                        <div
                          data-testid="eshop-detail-wiki"
                          className="font-ud-regular text-gray-200 leading-relaxed max-h-[200px] overflow-y-auto pr-1"
                          style={{ fontSize: `${Math.round(Math.max(13, h * 0.023) * fontScale)}px` }}
                        >
                          {wikiSummary ||
                            (detailLoading
                              ? 'Loading Wikipedia summary...'
                              : detailGame.description)}
                        </div>

                        <div
                          data-testid="eshop-detail-compatibility"
                          className="p-2.5 rounded bg-white/5 text-xs text-gray-200 shrink-0 flex items-center gap-2"
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isCompatible ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                          />
                          <span>
                            {isCompatible
                              ? 'This Device is compatible with this game'
                              : 'This Device may not be compatible with this Game'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <button
                          type="button"
                          data-testid="eshop-download-page"
                          onClick={() => {
                            setFocusArea('grid');
                            setDetailFocus('download');
                            onInstallToHome(detailGame, detailGame);
                            onOpenDownloadPage(
                              detailGame.pageUrl || detailGame.downloadUrl || detailGame.sourceUrl
                            );
                          }}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-ud-bold text-white cursor-pointer hover:opacity-90"
                          style={{
                            backgroundColor: '#E60012',
                            border:
                              focusArea !== 'sidebar' && detailFocus === 'download'
                                ? '2.5px solid #FFFFFF'
                                : '2.5px solid transparent',
                          }}
                        >
                          <Download className="w-4 h-4" />
                          <span>Download</span>
                        </button>

                        {/* Pin icon & Wish List star icon side by side */}
                        <button
                          type="button"
                          data-testid="eshop-install-home"
                          onClick={() => {
                            setFocusArea('grid');
                            setDetailFocus('pin');
                            onInstallToHome(detailGame, detailGame);
                          }}
                          disabled={isPinned}
                          title={isPinned ? 'Pinned to Home' : 'Pin to Home'}
                          aria-label={isPinned ? 'Pinned to Home' : 'Pin to Home'}
                          className={`w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer transition-colors disabled:opacity-90 ${
                            isPinned
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 hover:bg-white/20 text-gray-100'
                          }`}
                          style={{
                            border:
                              focusArea !== 'sidebar' && detailFocus === 'pin'
                                ? '2.5px solid #FFFFFF'
                                : isPinned
                                  ? '1.5px solid rgba(52,211,153,0.45)'
                                  : '1.5px solid rgba(255,255,255,0.18)',
                          }}
                        >
                          <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          data-testid="eshop-wishlist-btn"
                          onClick={() => {
                            setFocusArea('grid');
                            setDetailFocus('wishlist');
                            onToggleWishlist(detailGame.id);
                          }}
                          title={isWished ? 'In Wish List' : 'Add to Wish List'}
                          aria-label={isWished ? 'In Wish List' : 'Add to Wish List'}
                          className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer transition-colors"
                          style={{
                            border:
                              focusArea !== 'sidebar' && detailFocus === 'wishlist'
                                ? '2.5px solid #FFFFFF'
                                : '1.5px solid rgba(255,255,255,0.25)',
                          }}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isWished ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <>
              <div className="flex items-center justify-between shrink-0 mb-2 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="font-ud-semibold text-gray-100 truncate"
                    style={{ fontSize: `${Math.round(Math.max(13, h * 0.025) * fontScale)}px` }}
                  >
                    {committedQuery.trim()
                      ? `All Results · "${committedQuery.trim()}"`
                      : SIDEBAR_ITEMS.find((s) => s.id === section)?.label}
                    {!committedQuery.trim() && section === 'genres'
                      ? ` · ${GENRE_FILTERS.find((g) => g.slug === selectedGenre)?.name}`
                      : ''}
                    {!committedQuery.trim() && activeLetter !== 'All' ? ` · Letter "${activeLetter}"` : ''}
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono-tabular text-gray-300 shrink-0">
                    {totalCount} Titles
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = searchDraft.trim();
                      setCommittedQuery(q);
                      if (q) setActiveLetter('All');
                      setPage(1);
                      setFocusArea('grid');
                      searchInputRef.current?.blur();
                    }}
                    className="flex items-center gap-1 bg-white/10 rounded-lg px-2.5 py-1 border border-white/10"
                  >
                    <Search className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchDraft}
                      onChange={(e) => {
                        setSearchDraft(e.target.value);
                        if (!e.target.value.trim() && committedQuery) {
                          setCommittedQuery('');
                          setPage(1);
                        }
                      }}
                      placeholder="Search All Titles..."
                      aria-label="Search All eShop Titles"
                      className="bg-transparent text-xs text-white placeholder-gray-400 focus:outline-none w-32"
                    />
                    {searchDraft && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchDraft('');
                          setCommittedQuery('');
                          setPage(1);
                        }}
                        aria-label="Clear search"
                        className="text-gray-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSearchKeyboardOpen(true)}
                      aria-label="On-screen search keyboard (F)"
                      className="text-gray-300 hover:text-white cursor-pointer pl-1"
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={onOpenUserSelect}
                    aria-label={`Active user ${activeUser.name}`}
                    className="rounded-full overflow-hidden shrink-0 cursor-pointer hover:scale-105 transition-transform"
                  >
                    <UiKitAvatar
                      characterId={activeUser.characterId}
                      size={Math.max(32, Math.round(h * 0.056))}
                      roundedClass="rounded-full"
                      alt={activeUser.name}
                    />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex items-center justify-center">
                {loading && games.length === 0 ? (
                  <div className="grid grid-cols-3 gap-3.5 w-full">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="rounded overflow-hidden bg-[#26282E]/80"
                        style={{ height: `${Math.round(h * 0.245)}px` }}
                      />
                    ))}
                  </div>
                ) : displayedGames.length === 0 ? (
                  <div className="text-center space-y-2 text-gray-400 text-sm">
                    <LayoutGrid className="w-8 h-8 mx-auto opacity-50" />
                    <div>
                      {section === 'wishlist'
                        ? 'Your Wish List is empty. Press (X) on any game to star it.'
                        : `No matching games found${activeLetter !== 'All' ? ` under "${activeLetter}"` : ''}.`}
                    </div>
                  </div>
                ) : (
                  <div
                    key={`${section}-${page}-${selectedGenre}-${activeLetter}`}
                    data-testid="eshop-grid"
                    className={`grid grid-cols-3 gap-3.5 w-full ${
                      slideDir === 'next'
                        ? 'animate-eshop-next'
                        : slideDir === 'prev'
                          ? 'animate-eshop-prev'
                          : ''
                    }`}
                  >
                    {displayedGames.map((item, idx) => {
                      const isFocused = focusArea === 'grid' && selectedCardIdx === idx;
                      const isWished = wishlistIds.includes(item.id);
                      const isInstalled = section === 'owned' || isItemDownloaded(item.slug, item.title);
                      const isNsw = item.sourceSite === 'nswpedia' || item.slug.startsWith('nsw-');
                      const isSwitchsrom = item.sourceSite === 'switchsrom' || item.slug.startsWith('swr-');
                      const isVimm = item.sourceSite === 'vimm' || item.slug.startsWith('vimm-');
                      const isArchive = item.sourceSite === 'archive' || item.slug.startsWith('archive-');
                      const sourceBadgeBg = isSwitchsrom
                        ? '#7C3AED'
                        : isArchive
                          ? '#D97706'
                          : isVimm
                            ? '#059669'
                            : isNsw
                              ? '#E60012'
                              : '#1C8AEB';
                      const sourceBadgeLabel = isSwitchsrom
                        ? 'SWITCHSROM'
                        : isArchive
                          ? `ARCHIVE · ${item.system || 'ROM'}`
                          : isVimm
                            ? `VIMM · ${item.system || 'ROM'}`
                            : isNsw
                              ? 'NS SWITCH'
                              : 'PORT';
                      const pillRightText = isSwitchsrom
                        ? 'NS'
                        : isArchive || isVimm
                          ? item.system || 'ROM'
                          : isNsw
                            ? 'NS'
                            : `v${item.version.replace(/^v/i, '')}`;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`eshop-card-${idx}`}
                          onMouseEnter={() => {
                            setFocusArea('grid');
                            setSelectedCardIdx(idx);
                          }}
                          onClick={() => openDetail(item)}
                          className="relative flex flex-col overflow-hidden text-left cursor-pointer focus:outline-none transition-transform duration-150"
                          style={{
                            borderRadius: '6px',
                            backgroundColor: '#26282E',
                          }}
                        >
                          {isFocused && (
                            <span
                              aria-hidden="true"
                              data-testid={`eshop-focus-ring-${idx}`}
                              className="pointer-events-none absolute inset-0 z-30"
                              style={{
                                borderRadius: '6px',
                                border: '4px solid #E60012',
                              }}
                            />
                          )}

                          <div className="relative w-full aspect-video overflow-hidden bg-black/50 z-10">
                            <img
                              src={withShopCoverUrl(item.coverUrl, item.title)}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover block"
                            />

                            {/* Source Site Badge */}
                            <span
                              className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-ud-bold uppercase rounded-xs flex items-center gap-1"
                              style={{
                                backgroundColor: sourceBadgeBg,
                                color: '#FFFFFF',
                              }}
                            >
                              {sourceBadgeLabel}
                            </span>

                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-ud-bold rounded-xs bg-black/80 text-gray-100">
                              {section === 'owned'
                                ? 'Edit Game'
                                : isInstalled
                                  ? 'Downloaded'
                                  : item.categories[0] || item.system || 'Game'}
                            </span>

                            {isWished && (
                              <span className="absolute top-1.5 left-1.5 rounded-full p-1 bg-black/70">
                                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                              </span>
                            )}
                          </div>

                          <div className="px-2.5 py-1.5 bg-[#202227] flex items-center justify-between gap-2 z-10">
                            <div className="text-xs font-ud-semibold text-gray-100 truncate">
                              {item.title}
                            </div>
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-ud-bold rounded-xs tabular-nums shrink-0"
                              style={{ backgroundColor: sourceBadgeBg, color: '#FFFFFF' }}
                            >
                              {pillRightText}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* A-Z Alphabet Bar BELOW Games (LB / RB switches letter across all combined sources) */}
              <div
                data-testid="eshop-alphabet-bar"
                className="shrink-0 mt-1.5 pt-1.5 pb-0.5 flex items-center gap-1.5"
                style={{
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                  outline: focusArea === 'alphabet' ? '2px solid #E60012' : 'none',
                  borderRadius: '8px',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveLetter((cur) => stepAlphabetLetter(cur, -1));
                    setPage(1);
                    setSelectedCardIdx(0);
                  }}
                  title="Previous Letter (LB)"
                  className="flex items-center gap-1 px-1.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-ud-bold text-gray-200 cursor-pointer shrink-0"
                >
                  <SwitchPdfIcon button="L1" size={16} fillColor="#FFFFFF" cutoutColor="#191A1D" />
                </button>

                <div className="flex-1 flex items-center justify-between gap-0.5 overflow-x-auto no-scrollbar">
                  {ESHOP_ALPHABET_LETTERS.map((ltr) => {
                    const isSel = activeLetter === ltr;
                    return (
                      <button
                        key={ltr}
                        type="button"
                        data-testid={`eshop-letter-${ltr}`}
                        onClick={() => {
                          setActiveLetter(ltr);
                          setPage(1);
                          setSelectedCardIdx(0);
                        }}
                        className="px-1.5 py-0.5 rounded text-[11px] font-ud-bold cursor-pointer focus:outline-none transition-colors shrink-0"
                        style={{
                          backgroundColor: isSel ? '#E60012' : 'transparent',
                          color: isSel ? '#FFFFFF' : '#9CA3AF',
                        }}
                      >
                        {ltr}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveLetter((cur) => stepAlphabetLetter(cur, 1));
                    setPage(1);
                    setSelectedCardIdx(0);
                  }}
                  title="Next Letter (RB)"
                  className="flex items-center gap-1 px-1.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-ud-bold text-gray-200 cursor-pointer shrink-0"
                >
                  <SwitchPdfIcon button="R1" size={16} fillColor="#FFFFFF" cutoutColor="#191A1D" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Controller Help Bar */}
      <footer
        className="flex items-center justify-between px-6 shrink-0"
        style={{
          height: `${Math.max(40, Math.round(h * 0.085))}px`,
          backgroundColor: '#191A1D',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div className="flex items-center gap-4">
          <BottomControllerGlyph size={metrics.helpIconSize} color="#E5E7EB" />
          {!detailGame && (
            <div className="flex items-center gap-2 text-xs text-gray-200 font-ud-semibold">
              <button
                type="button"
                data-testid="eshop-prev-page"
                disabled={page <= 1}
                onClick={() => {
                  setSlideDir('prev');
                  setPage((p) => Math.max(1, p - 1));
                }}
                aria-label="Previous page"
                className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span data-testid="eshop-page-indicator" className="font-mono-tabular text-gray-300 px-1">
                Page {page} / {totalPages}
                {hasMore && page >= totalPages ? '+' : ''}
              </span>
              <button
                type="button"
                data-testid="eshop-next-page"
                disabled={page >= totalPages && !hasMore}
                onClick={() => {
                  setSlideDir('next');
                  setPage((p) => p + 1);
                }}
                aria-label="Next page"
                className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-5 text-xs font-ud-semibold text-gray-100">
          {selectedGame && !detailGame && (
            <button
              type="button"
              onClick={() => onToggleWishlist(selectedGame.id)}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80"
            >
              <SwitchPdfIcon button="X" size={18} fillColor="#FFFFFF" cutoutColor="#191A1D" />
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span>Wish List</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (videoFullscreen) setVideoFullscreen(false);
              else if (detailGame) setDetailGame(null);
              else onClose();
            }}
            className="flex items-center gap-1.5 cursor-pointer hover:opacity-80"
          >
            <SwitchPdfIcon button="B" size={18} fillColor="#FFFFFF" cutoutColor="#191A1D" />
            <span>Back</span>
          </button>
          {selectedGame && !detailGame && (
            <button
              type="button"
              onClick={() => openDetail(selectedGame)}
              className="flex items-center gap-1.5 cursor-pointer hover:opacity-80"
            >
              <SwitchPdfIcon button="A" size={18} fillColor="#FFFFFF" cutoutColor="#191A1D" />
              <span>{section === 'owned' ? 'Edit' : 'Open'}</span>
            </button>
          )}
        </div>
      </footer>

      {/* Fullscreen Video Overlay — Fast zoom-in blended with frosted glass blur into edge-to-edge playback */}
      {videoFullscreen && detailGame && (resolvedStream || resolvedYoutubeId) && (
        <div
          data-testid="eshop-video-fullscreen"
          className="absolute inset-0 z-50 bg-black/80 backdrop-blur-xl animate-ns2-fade overflow-hidden"
        >
          <img
            src={detailGame.coverUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25 blur-2xl scale-110 pointer-events-none"
          />
          <div className="relative w-full h-full animate-eshop-video-zoom">
            {resolvedStream ? (
              <HlsVideoPlayer
                src={resolvedStream.url}
                kind={resolvedStream.kind}
                controls
                autoPlay
                muted={false}
                loop={false}
                poster={detailGame.coverUrl}
                className="w-full h-full object-cover bg-black"
              />
            ) : (
              <iframe
                ref={ytFullscreenIframeRef}
                key={`fs-${resolvedYoutubeId}`}
                src={`https://www.youtube.com/embed/${resolvedYoutubeId}?autoplay=1&mute=0&controls=1&modestbranding=1&iv_load_policy=3&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                title={`${detailGame.title} Fullscreen Trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0 bg-black"
              />
            )}
            <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between px-5 py-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent text-white">
              <span className="font-ud-bold text-sm drop-shadow">{detailGame.title}</span>
              <button
                type="button"
                onClick={() => setVideoFullscreen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-black/60 backdrop-blur-md hover:bg-black/80 border border-white/15 text-xs font-ud-semibold cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen (B)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* On-Screen Switch Keyboard Modal for Searching ALL eShop Titles */}
      {searchKeyboardOpen && (
        <SwitchKeyboardModal
          title="Search All eShop Games"
          initialValue={searchDraft}
          palette={palette}
          metrics={metrics}
          onConfirm={(val) => {
            const q = val.trim();
            setSearchDraft(q);
            setCommittedQuery(q);
            if (q) setActiveLetter('All');
            setSearchKeyboardOpen(false);
            setPage(1);
            setFocusArea('grid');
          }}
          onClose={() => setSearchKeyboardOpen(false)}
        />
      )}
    </div>
  );
}
