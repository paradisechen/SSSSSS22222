import type { LaMovieMediaItem, LiveTvChannelItem } from '../types/skyline';
import {
  MOVIEDECK_TMDB_IMAGE_BASE,
  parseMovieDeckTmdbItems,
  TMDB_BACKDROP_BASE,
  type RawTmdbMediaItem,
} from './moviedeckParser';

export const LIVE_TV_GENRES = [
  { id: 'all', label: 'All Channels' },
  { id: 'ppv', label: 'PPV Events' },
  { id: 'sources', label: 'Sources' },
  { id: 'popular', label: 'Popular' },
  { id: 'countries', label: 'Countries' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'Live Sports', label: 'Live Sports' },
  { id: 'Sports', label: 'Sports' },
  { id: 'News', label: 'News' },
  { id: 'Movies', label: 'Movies' },
  { id: 'Kids & Cartoons', label: 'Cartoons & Kids' },
  { id: 'Entertainment', label: 'Entertainment' },
  { id: 'Music', label: 'Music' },
  { id: 'Documentary', label: 'Documentary' },
  { id: 'Networks', label: 'Networks' },
  { id: '24/7', label: '24/7 Channels' },
] as const;

const POPULAR_CHANNEL_RE =
  /\b(hbo|cinemax|showtime|starz|paramount|amc|tcm|tnt|tbs|fxm?|syfy|cinecanal|sony movies|hallmark|cnn|bbc\s*(news|world|one|two|america)?|sky\s*(news|sports)|fox\s*(news|sports|business)?|msnbc|cnbc|bloomberg|abc(\s*news)?|nbc(\s*news|sports)?|cbs(\s*news|sports)?|euronews|al\s*jazeera|france\s*24|telemundo|univision|wapa|teleonce|wkaq|espn\d*|nba|nfl|mlb|nhl|ufc|ppv|boxing|wwe|aew|formula\s*1|\bf1\b|fs1|fs2|bein|eurosport|dazn|tudn|tyc|golf|tennis|discovery|nat\s*geo|national\s*geographic|history|animal\s*planet|disney|cartoon\s*network|nickelodeon|nick\s*jr|comedy\s*central|mtv|bravo|hgtv|tlc|a&e|usa\s*network|cw|warner|space|boomerang|adult\s*swim)\b/i;

export function isPpvLiveChannel(
  ch: Pick<LiveTvChannelItem, 'title' | 'subtitle' | 'league' | 'genre' | 'isPpvEvent' | 'statusDetail'>
): boolean {
  if (ch.isPpvEvent) return true;
  if (String(ch.genre || '').toLowerCase() === 'ppv events') return true;
  const blob = `${ch.title || ''} ${ch.subtitle || ''} ${ch.league || ''} ${ch.statusDetail || ''}`;
  return /\b(ppv|pay[\s-]?per[\s-]?view|ufc\s*\d+|fight\s*night|main\s*event|wrestlemania|boxing\s*ppv)\b/i.test(blob);
}

export function isPopularLiveChannel(
  ch: Pick<LiveTvChannelItem, 'title' | 'subtitle' | 'league' | 'genre' | 'epgTitle' | 'isFeaturedHeadline' | 'isLiveSport' | 'isPpvEvent' | 'statusDetail'>
): boolean {
  if (isPpvLiveChannel(ch) || ch.isFeaturedHeadline || isNbaLiveChannel(ch)) return true;
  const blob = `${ch.title || ''} ${ch.subtitle || ''} ${ch.league || ''} ${ch.epgTitle || ''}`;
  if (POPULAR_CHANNEL_RE.test(blob)) return true;
  return Boolean(ch.isLiveSport && /\b(soccer|football|ufc|boxing|f1|nba|nfl|mlb|nhl|champions|premier)\b/i.test(blob));
}

export function isNbaLiveChannel(ch: Pick<LiveTvChannelItem, 'title' | 'subtitle' | 'league' | 'genre' | 'epgTitle'>): boolean {
  const blob = `${ch.title || ''} ${ch.subtitle || ''} ${ch.league || ''} ${ch.epgTitle || ''}`;
  return /\bnba\b/i.test(blob);
}

export function sortCountriesPuertoRicoFirst<T extends { code?: string; country?: string }>(countries: T[]): T[] {
  return [...countries].sort((a, b) => {
    const codeA = String(a?.code || '').toUpperCase();
    const codeB = String(b?.code || '').toUpperCase();
    const isPrA = codeA === 'PR' || /puerto\s*rico/i.test(String(a?.country || ''));
    const isPrB = codeB === 'PR' || /puerto\s*rico/i.test(String(b?.country || ''));
    if (isPrA !== isPrB) return isPrA ? -1 : 1;
    return String(a?.country || codeA).localeCompare(String(b?.country || codeB));
  });
}

export function sortLiveTvChannels(
  channels: LiveTvChannelItem[],
  recentIds?: string[]
): LiveTvChannelItem[] {
  const recentOrder = new Map<string, number>();
  if (Array.isArray(recentIds)) {
    recentIds.forEach((id, idx) => {
      if (id && !recentOrder.has(id)) recentOrder.set(id, idx);
    });
  }
  return [...channels].sort((a, b) => {
    const recA = recentOrder.get(a.id) ?? recentOrder.get(a.channelKey);
    const recB = recentOrder.get(b.id) ?? recentOrder.get(b.channelKey);
    if (recA !== undefined && recB !== undefined) return recA - recB;
    if (recA !== undefined) return -1;
    if (recB !== undefined) return 1;
    const ppvA = isPpvLiveChannel(a);
    const ppvB = isPpvLiveChannel(b);
    if (ppvA !== ppvB) return ppvA ? -1 : 1;
    const nbaA = isNbaLiveChannel(a);
    const nbaB = isNbaLiveChannel(b);
    if (nbaA !== nbaB) return nbaA ? -1 : 1;
    if (Boolean(a.isFeaturedHeadline) !== Boolean(b.isFeaturedHeadline)) {
      return a.isFeaturedHeadline ? -1 : 1;
    }
    if (Boolean(a.isLiveSport) !== Boolean(b.isLiveSport)) {
      return a.isLiveSport ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

export const ANIME_GENRE_FILTERS = [
  { id: 'all', label: 'All Anime' },
  { id: 'Action', label: 'Action' },
  { id: 'Adventure', label: 'Adventure' },
  { id: 'Comedy', label: 'Comedy' },
  { id: 'Drama', label: 'Drama' },
  { id: 'Fantasy', label: 'Fantasy' },
  { id: 'Mystery', label: 'Mystery' },
  { id: 'Romance', label: 'Romance' },
  { id: 'Sci-Fi', label: 'Sci-Fi' },
  { id: 'Slice of Life', label: 'Slice of Life' },
  { id: 'Sports', label: 'Sports' },
  { id: 'Supernatural', label: 'Supernatural' },
  { id: 'Thriller', label: 'Thriller' },
] as const;

export function normalizeWatchedChannelGenre(broadcasts?: string[], sportGroup?: string): string {
  const sg = String(sportGroup || '').toLowerCase();
  if (sg && sg !== 'all' && sg !== 'tv') return 'Live Sports';
  const joined = (broadcasts || []).join(' ').toUpperCase();
  if (/\b(KIDS|CARTOON|DISNEY|NICKELODEON|NICK\s*JR|BOOMERANG|BABYTV|TOON|ANIMATION)\b/.test(joined)) {
    return 'Kids & Cartoons';
  }
  if (/\b(NEWS|CNN|BBC\s*(WORLD|NEWS)|MSNBC|CNBC|BLOOMBERG|FOX\s*NEWS|EURONEWS|AL\s*JAZEERA|FRANCE\s*24|NOTICIAS)\b/.test(joined)) {
    return 'News';
  }
  if (/\b(SPORT|ESPN|NBA|NFL|MLB|NHL|UFC|BOXING|F1|FORMULA\s*1|BEIN|DAZN|TUDN|TYC|EUROSPORT|TENNIS|GOLF|SOCCER|FUTBOL)\b/.test(joined)) {
    return 'Sports';
  }
  if (/\b(DOCUMENTARY|DOCU|NAT\s*GEO|NATIONAL\s*GEOGRAPHIC|DISCOVERY|HISTORY|SCIENCE|ANIMAL\s*PLANET|CURIOSITY)\b/.test(joined)) {
    return 'Documentary';
  }
  if (/\b(MUSIC|MTV|VH1|VEVO|CONCERT|RADIO|CMT|BET\s*SOUL|TRACE)\b/.test(joined)) {
    return 'Music';
  }
  if (/\b(MOVIE|MOVIES|CINE|CINEMA|FILM|HBO|CINEMAX|SHOWTIME|STARZ|TCM|PARAMOUNT|AMC|FXM|HALLMARK|LIFETIME)\b/.test(joined)) {
    return 'Movies';
  }
  if (joined.includes('24/7')) return '24/7';
  if (/\b(ABC|CBS|NBC|FOX|CW|PBS|WAPA|TELEMUNDO|UNIVISION)\b/.test(joined)) return 'Networks';
  return 'Entertainment';
}

export interface WatchedLeaseEntry {
  url: string;
  expiresAt?: string;
}

export interface WatchedRscScheduleSource {
  channelName?: string;
  streamUrl?: string;
  playbackId?: string | number;
  logo?: string;
  network?: string;
}

export interface WatchedRscScheduleEntry {
  id: string;
  sport?: string;
  sportGroup?: string;
  league?: string;
  title?: string;
  shortName?: string;
  status?: string;
  statusDetail?: string;
  venue?: string;
  displayOrder?: number;
  broadcasts?: string[];
  sources?: WatchedRscScheduleSource[];
  isLive?: boolean;
  epgKey?: string;
  home?: { name?: string; short?: string; logo?: string; score?: string; accent?: string };
  away?: { name?: string; short?: string; logo?: string; score?: string; accent?: string };
}

export interface WatchedRscFeaturedItem {
  event?: {
    id?: string;
    sport?: string;
    sportGroup?: string;
    league?: string;
    tagline?: string;
    venue?: string;
    status?: string;
    leagueLogo?: string;
    eventArtUrl?: string;
    venueImageUrl?: string;
    sides?: Array<{ name?: string; short?: string; imageUrl?: string; score?: string; accent?: string }>;
  };
  isLive?: boolean;
}

function extractBalancedJsonBlock(
  text: string,
  openPos: number,
  openChar: '[' | '{',
  closeChar: ']' | '}'
): string | null {
  if (!text || openPos < 0 || text[openPos] !== openChar) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openPos; i < text.length; i++) {
    const ch = text[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === '\\' && inStr) {
      esc = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      continue;
    }
    if (!inStr) {
      if (ch === openChar) depth++;
      else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          return text.slice(openPos, i + 1);
        }
      }
    }
  }
  return null;
}

export function extractJsonArrayAfterMarker<T = unknown>(rscText: string, marker: string): T | null {
  if (!rscText || !marker) return null;
  let searchFrom = 0;
  while (searchFrom < rscText.length) {
    const idx = rscText.indexOf(marker, searchFrom);
    if (idx < 0) return null;
    let p = idx + marker.length;
    while (p < rscText.length && /\s/.test(rscText[p])) p++;
    if (rscText[p] === '[') {
      const slice = extractBalancedJsonBlock(rscText, p, '[', ']');
      if (slice) {
        try {
          return JSON.parse(slice) as T;
        } catch {
          // try next match
        }
      }
    }
    searchFrom = idx + marker.length;
  }
  return null;
}

export function extractJsonObjectAfterMarker<T = Record<string, unknown>>(
  rscText: string,
  marker: string
): T | null {
  if (!rscText || !marker) return null;
  let searchFrom = 0;
  while (searchFrom < rscText.length) {
    const idx = rscText.indexOf(marker, searchFrom);
    if (idx < 0) return null;
    let p = idx + marker.length;
    while (p < rscText.length && /\s/.test(rscText[p])) p++;
    if (rscText[p] === '{') {
      const slice = extractBalancedJsonBlock(rscText, p, '{', '}');
      if (slice) {
        try {
          return JSON.parse(slice) as T;
        } catch {
          // try next match
        }
      }
    }
    searchFrom = idx + marker.length;
  }
  return null;
}

export function buildWatchedLiveCatalog(props: {
  featured?: WatchedRscFeaturedItem[];
  schedule?: WatchedRscScheduleEntry[];
  leases?: Record<string, WatchedLeaseEntry>;
  nowPlaying?: Record<string, { title?: string; subtitle?: string }>;
}): LiveTvChannelItem[] {
  const leases = props.leases || {};
  const featured = Array.isArray(props.featured) ? props.featured : [];
  const schedule = Array.isArray(props.schedule) ? props.schedule : [];
  const nowPlaying = props.nowPlaying && typeof props.nowPlaying === 'object' ? props.nowPlaying : {};

  const resolveLease = (sources?: WatchedRscScheduleSource[]): { url: string; playbackKey: string; logo?: string } | null => {
    if (!Array.isArray(sources)) return null;
    for (const s of sources) {
      const candidates = [
        s?.playbackId !== undefined ? String(s.playbackId) : '',
        typeof s?.streamUrl === 'string' ? s.streamUrl : '',
        typeof s?.streamUrl === 'string' && s.streamUrl.startsWith('live:') ? s.streamUrl.slice(5) : '',
      ].filter(Boolean);
      for (const k of candidates) {
        const l = leases[k];
        if (l?.url && /^https?:\/\//i.test(l.url)) {
          return { url: l.url, playbackKey: k, logo: s.logo };
        }
      }
    }
    return null;
  };

  const featuredIds = new Map<string, WatchedRscFeaturedItem>();
  for (const f of featured) {
    if (f?.event?.id) featuredIds.set(String(f.event.id), f);
  }

  const normalizeWatchedAsset = (raw?: string): string => {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (s.startsWith('/')) return `https://watched.cx${s}`;
    return s;
  };

  const sportHeadlineItems: LiveTvChannelItem[] = [];
  const tvChannelItems: LiveTvChannelItem[] = [];
  const seenIds = new Set<string>();

  for (const ev of schedule) {
    const sg = String(ev.sportGroup || ev.sport || '').toLowerCase();
    const isTvChannel = sg === 'all' || String(ev.id || '').startsWith('live-');
    const leased = resolveLease(ev.sources);
    if (!leased) continue;

    if (!isTvChannel) {
      // Only surface live/in-progress sports with an active stream lease
      if (!ev.isLive && String(ev.status || '').toLowerCase() !== 'in') continue;
      const feat = featuredIds.get(String(ev.id));
      const fEv = feat?.event;
      const awayLogo = normalizeWatchedAsset(ev.away?.logo || fEv?.sides?.[0]?.imageUrl);
      const homeLogo = normalizeWatchedAsset(ev.home?.logo || fEv?.sides?.[1]?.imageUrl);
      const art = normalizeWatchedAsset(fEv?.eventArtUrl || fEv?.venueImageUrl) || homeLogo || awayLogo || normalizeWatchedAsset(fEv?.leagueLogo);
      const awayScore = ev.away?.score ?? fEv?.sides?.[0]?.score;
      const homeScore = ev.home?.score ?? fEv?.sides?.[1]?.score;
      const scorePart = awayScore !== undefined && homeScore !== undefined ? `${awayScore} - ${homeScore}` : '';
      const leagueLabel = String(ev.league || ev.sportGroup || 'LIVE SPORTS').toUpperCase();
      const statusDetail = String(fEv?.tagline || ev.statusDetail || 'LIVE');
      const id = `sport-${ev.id}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      sportHeadlineItems.push({
        id,
        channelKey: leased.playbackKey,
        title: String(ev.title || ev.shortName || 'Live Sports'),
        subtitle: [leagueLabel, statusDetail, scorePart].filter(Boolean).join(' · '),
        genre: 'Live Sports',
        isLiveSport: true,
        isFeaturedHeadline: Boolean(feat),
        league: leagueLabel,
        statusDetail,
        logoUrl: homeLogo || awayLogo || art,
        backdropUrl: art,
        streamUrl: leased.url,
        proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(leased.url)}`,
        teamLogos: [awayLogo, homeLogo].filter(Boolean),
        accentColor: ev.home?.accent || ev.away?.accent || '#E50914',
      });
    } else {
      const rawTitle = String(ev.title || ev.home?.name || ev.shortName || 'Live Channel').trim();
      const logo = normalizeWatchedAsset(ev.home?.logo || leased.logo);
      const genre = normalizeWatchedAssetGenreSafe(ev.broadcasts, sg, rawTitle);
      const epg = ev.epgKey && nowPlaying[ev.epgKey] ? nowPlaying[ev.epgKey] : undefined;
      const id = `tv-${ev.id || leased.playbackKey}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      tvChannelItems.push({
        id,
        channelKey: leased.playbackKey,
        title: rawTitle,
        subtitle: epg?.title ? `${genre} · ${epg.title}` : `${genre} · LIVE`,
        genre,
        isLiveSport: false,
        epgTitle: epg?.title || undefined,
        logoUrl: logo,
        backdropUrl: logo,
        streamUrl: leased.url,
        proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(leased.url)}`,
        accentColor: '#E50914',
      });
    }
  }

  return sortLiveTvChannels([...sportHeadlineItems, ...tvChannelItems]);
}

function normalizeWatchedAssetGenreSafe(broadcasts: string[] | undefined, sg: string, title: string): string {
  const base = normalizeWatchedChannelGenre(broadcasts, sg);
  if (base === 'Entertainment') {
    const t = title.toLowerCase();
    if (/(cartoon|disney|nick|nicktoons|teen nick|boomerang|pbs kids|discovery family)/.test(t)) {
      return 'Kids & Cartoons';
    }
    if (/(cnn|msnbc|fox news|cnbc|bbc|news|bloomberg|weather|c-span)/.test(t)) {
      return 'News';
    }
    if (/(espn|fs1|fs2|nfl|nba|nhl|mlb|golf|tennis|beIN|acc|sec|big ten|cbs sports|tudn|fox deportes)/.test(t)) {
      return 'Sports';
    }
  }
  return base;
}

export interface AniListMediaNode {
  id: number;
  title?: { english?: string | null; romaji?: string | null; native?: string | null };
  format?: string | null;
  episodes?: number | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  genres?: string[];
  description?: string | null;
  coverImage?: { extraLarge?: string | null; large?: string | null };
  bannerImage?: string | null;
}

export function mapAniListNodeToMediaItem(node: AniListMediaNode): LaMovieMediaItem {
  const rawTitle = String(node.title?.english || node.title?.romaji || node.title?.native || 'Anime').trim();
  const isMovie = String(node.format || '').toUpperCase() === 'MOVIE';
  const cleanDesc = String(node.description || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const poster = node.coverImage?.extraLarge || node.coverImage?.large || '';
  const backdrop = node.bannerImage || poster;
  const rating = node.averageScore ? (node.averageScore / 10).toFixed(1) : undefined;
  const genres = Array.from(new Set(['Anime', ...(Array.isArray(node.genres) ? node.genres : [])]));

  return {
    id: `anime-${node.id}`,
    postId: Number(node.id),
    anilistId: Number(node.id),
    slug: `anime-${node.id}`,
    mediaType: isMovie ? 'movies' : 'tvshows',
    isAnime: true,
    sourceProvider: 'watched',
    sourceLabel: 'Watched.cx Anime',
    sourceLabels: ['Watched.cx Anime'],
    title: rawTitle,
    overview: cleanDesc || `${rawTitle} streaming on ParadiseTV via Watched.cx Anime.`,
    posterUrl: poster,
    backdropUrl: backdrop,
    rawPosterUrl: poster,
    rawBackdropUrl: backdrop,
    rating,
    genres,
    year: node.seasonYear ? String(node.seasonYear) : undefined,
    pageUrl: `https://watched.cx/anime`,
    channel: 'Watched.cx Anime',
  };
}

export function extractWatchedAnimeRows(rscText: string): LaMovieMediaItem[] {
  if (!rscText) return [];
  const items: LaMovieMediaItem[] = [];
  const seenIds = new Set<number>();
  const pushNode = (node: AniListMediaNode) => {
    if (!node || typeof node.id !== 'number' || seenIds.has(node.id)) return;
    seenIds.add(node.id);
    items.push(mapAniListNodeToMediaItem(node));
  };

  const rows = extractJsonArrayAfterMarker<Array<{ key?: string; media?: AniListMediaNode[] }>>(
    rscText,
    '"rows":'
  );
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (Array.isArray(row?.media)) {
        for (const node of row.media) pushNode(node);
      }
    }
  }

  for (const marker of ['"trending":', '"season":', '"popular":', '"top":']) {
    const arr = extractJsonArrayAfterMarker<AniListMediaNode[]>(rscText, marker);
    if (Array.isArray(arr)) {
      for (const node of arr) pushNode(node);
    }
  }
  return items;
}

export function pickBestTmdbLogoUrl(
  logos: Array<{ file_path?: string; iso_639_1?: string | null; vote_average?: number }> | undefined
): string {
  if (!Array.isArray(logos) || logos.length === 0) return '';
  const pngOrSvg = logos.filter((l) => Boolean(l?.file_path));
  if (pngOrSvg.length === 0) return '';
  const enLogos = pngOrSvg.filter((l) => l.iso_639_1 === 'en');
  const esLogos = pngOrSvg.filter((l) => l.iso_639_1 === 'es');
  const neutralLogos = pngOrSvg.filter((l) => !l.iso_639_1);
  const pool =
    enLogos.length > 0
      ? enLogos
      : esLogos.length > 0
        ? esLogos
        : neutralLogos.length > 0
          ? neutralLogos
          : pngOrSvg;
  const best = pool[0];
  if (!best?.file_path) return '';
  const cleanPath = best.file_path.replace(/\.svg$/i, '.png');
  return `${MOVIEDECK_TMDB_IMAGE_BASE}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
}

export interface WatchedDiscoverRawItem extends RawTmdbMediaItem {
  logo?: string | null;
  logo_path?: string | null;
}

export function extractWatchedDiscoverItems(
  rscText: string,
  fallbackType: 'movies' | 'tvshows'
): LaMovieMediaItem[] {
  if (!rscText) return [];
  const rawItems: WatchedDiscoverRawItem[] = [];
  const seenRawIds = new Set<number>();

  // Match all `"results":[...]` arrays inside both RSC component trees (`c:["$","$L24",null,{"initialPage":{"results":[...]}}]`)
  // and Next.js Server Action responses (`1:{"page":2,"results":[...]}`)
  let searchFrom = 0;
  const marker = '"results":';
  while (searchFrom < rscText.length) {
    const idx = rscText.indexOf(marker, searchFrom);
    if (idx < 0) break;
    let p = idx + marker.length;
    while (p < rscText.length && /\s/.test(rscText[p])) p++;
    if (rscText[p] === '[') {
      const slice = extractBalancedJsonBlock(rscText, p, '[', ']');
      if (slice) {
        try {
          const parsedArr = JSON.parse(slice) as WatchedDiscoverRawItem[];
          if (Array.isArray(parsedArr)) {
            for (const raw of parsedArr) {
              const idNum = Number(raw?.id || 0);
              if (!idNum || seenRawIds.has(idNum)) continue;
              seenRawIds.add(idNum);
              rawItems.push(raw);
            }
          }
        } catch {
          // Ignore malformed results fragment
        }
      }
    }
    searchFrom = idx + marker.length;
  }

  if (rawItems.length === 0) return [];
  const baseMapped = parseMovieDeckTmdbItems(rawItems, fallbackType);
  const logoById = new Map<number, string>();
  for (const raw of rawItems) {
    const idNum = Number(raw?.id || 0);
    const rawLogo = String(raw?.logo || raw?.logo_path || '').trim();
    if (idNum && rawLogo) {
      const normalized = /^https?:\/\//i.test(rawLogo)
        ? rawLogo
        : `${MOVIEDECK_TMDB_IMAGE_BASE}${rawLogo.startsWith('/') ? rawLogo : `/${rawLogo}`}`;
      logoById.set(idNum, normalized.replace(/\.svg$/i, '.png'));
    }
  }

  const vodPathType = fallbackType === 'tvshows' ? 'tv' : 'movie';
  return baseMapped.map((item) => ({
    ...item,
    id: `watched-${item.mediaType}-${item.postId}`,
    sourceProvider: 'watched',
    sourceLabel: 'Watched.cx',
    sourceLabels: ['Watched.cx'],
    logoUrl: logoById.get(item.postId) || item.logoUrl,
    pageUrl: `https://watched.cx/browse/${vodPathType}/${item.postId}`,
    channel: 'Watched.cx',
  }));
}

export function parseWatchedVodMetaFromHtmlOrRsc(
  text: string,
  fallbackId: number,
  mediaType: 'movies' | 'tvshows'
): { logoUrl?: string; overview?: string; backdropUrl?: string } {
  const absLogoMatch = text.match(/"logoUrl":"(https:\/\/[^"]+)"/);
  const relLogoMatch = text.match(/(?:"|\\")logo(?:"|\\"):\s*(?:"|\\")(\/[^"\\]+\.(?:png|svg|jpg|jpeg|webp))(?:"|\\")/i);
  const bdMatch = text.match(/(?:"|\\")backdrop_path(?:"|\\"):\s*(?:"|\\")(\/[^"\\]+\.(?:jpg|jpeg|png|webp))(?:"|\\")/i);
  const ovMatch = text.match(/(?:"|\\")overview(?:"|\\"):\s*(?:"|\\")([^"\\]{15,600})(?:"|\\")/);

  let logoUrl = absLogoMatch?.[1];
  if (!logoUrl && relLogoMatch?.[1]) {
    logoUrl = `${MOVIEDECK_TMDB_IMAGE_BASE}${relLogoMatch[1].replace(/\.svg$/i, '.png')}`;
  }

  let overview: string | undefined;
  if (ovMatch?.[1]) {
    overview = ovMatch[1].replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
  } else if (!fallbackId && mediaType) {
    overview = undefined;
  }

  return {
    logoUrl,
    backdropUrl: bdMatch?.[1] ? `${TMDB_BACKDROP_BASE}${bdMatch[1]}` : undefined,
    overview,
  };
}

