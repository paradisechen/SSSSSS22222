import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { LiveTvChannelItem } from './src/types/skyline.ts';
import {
  APKP_FALLBACK_CATALOG,
  parseApkPortsApiJson,
  parseApkPortsDetailHtml,
  parseApkPortsListHtml,
} from './src/utils/apkportsParser.ts';
import {
  NSWPEDIA_FALLBACK_CATALOG,
  parseNswpediaListHtml,
  parseNswpediaWpJson,
} from './src/utils/nswpediaParser.ts';
import {
  parseSwitchsromWpJson,
  SWITCHSROM_FALLBACK_CATALOG,
} from './src/utils/switchsromParser.ts';
import {
  getVimmSectionUrl,
  parseVimmSystemHtml,
  VIMM_ALL_SECTIONS,
  VIMM_FALLBACK_CATALOG,
  VIMM_SYSTEMS,
} from './src/utils/vimmParser.ts';
import {
  filterAndPaginateUnifiedCatalog,
  unifyEshopCatalog,
} from './src/utils/eshopHelpers.ts';
import {
  ARCHIVE_FALLBACK_CATALOG,
  ARCHIVE_GAMECUBE_URL,
  ARCHIVE_PSP_URL,
  buildLibretroBoxartCandidates,
  buildLibretroRawUrl,
  cleanArchiveRomTitle,
  makeArchiveCoverSvgString,
  normalizeArchiveLookupKey,
  normalizeArchiveSearchTitle,
  parseArchiveOrgDirectoryHtml,
} from './src/utils/archiveOrgParser.ts';
import {
  compareMediaAlphaNumStart,
  extractDirectStreamFromVimeosHtml,
  extractUnwrappedLaMovieEmbedUrl,
  filterAndPaginateLaMovieCatalog,
  LAMOVIE_API_BASE,
  LAMOVIE_FALLBACK_ITEMS,
  parseLaMoviePosts,
  rewriteLaMovieEmbedHtml,
} from './src/utils/lamovieParser.ts';
import {
  FANPELIS_API_BASE,
  mergeAndDedupeMediaCatalog,
  parseFanpelisPosts,
  resolveSourceGenreIds,
} from './src/utils/fanpelisParser.ts';
import {
  buildMovieDeckEmbedCandidates,
  cleanMediaGenres,
  filterAndRankMediaByQuery,
  MOVIEDECK_TMDB_API_BASE,
  MOVIEDECK_TMDB_API_KEY,
  parseMovieDeckTmdbItems,
  resolveMovieDeckTmdbGenreId,
  TMDB_BACKDROP_BASE,
} from './src/utils/moviedeckParser.ts';
import {
  ANIME_GENRE_FILTERS,
  buildWatchedLiveCatalog,
  extractJsonArrayAfterMarker,
  extractJsonObjectAfterMarker,
  extractWatchedAnimeRows,
  extractWatchedDiscoverItems,
  isPopularLiveChannel,
  isPpvLiveChannel,
  LIVE_TV_GENRES,
  mapAniListNodeToMediaItem,
  parseWatchedVodMetaFromHtmlOrRsc,
  pickBestTmdbLogoUrl,
  sortCountriesPuertoRicoFirst,
  sortLiveTvChannels,
  type AniListMediaNode,
  type WatchedLeaseEntry,
  type WatchedRscFeaturedItem,
  type WatchedRscScheduleEntry,
} from './src/utils/watchedParser.ts';
import {
  cleanAnimeSearchTitle,
  convertSrtToVtt,
  fetchBingeBangDiscover,
  fetchBingyCatalog,
  fetchDacifyCatalog,
  fetchDaddyLiveCatalog,
  fetchFamelackCountries,
  fetchFamelackCountryChannels,
  fetchFliCxDiscoverCatalog,
  fetchIptvWebCountries,
  fetchIptvWebCountryChannels,
  fetchLevidiaCatalog,
  fetchPublicLiveTvChannels,
  fetchRamoFlixCatalog,
  fetchSpacedomSafe,
  fetchStreamingUnityArchive,
  fetchStreamingUnityDetail,
  fetchTonitrusCatalog,
  fetchTonitrusDetail,
  fetchTonitrusPlaybackStreams,
  fetchUniqueStreamCatalog,
  fetchUniqueStreamSeasonEpisodes,
  fetchUniqueStreamSeriesDetail,
  fetchVdrkSubtitles,
  resolveDaddyLiveHls,
  resolveFliCxWatchBundle,
  resolveIptvWebChannelHls,
  resolveLevidiaDirectStream,
  resolveRamoFlixServers,
  resolveRedirectChain,
  resolveTmdbIdByTitle,
  resolveTmdbLocalizedTitles,
  resolveUniqueStreamHls,
  searchFliCxCatalog,
  searchUniqueStream,
} from './src/utils/streamingSources.ts';
import {
  extractArticleContentHtml,
  GENERAL_NEWS_FALLBACK_BY_CATEGORY,
  GENERAL_NEWS_FALLBACK_ITEMS,
  NEWS_FALLBACK_BY_CATEGORY,
  NSO_FALLBACK_ITEMS,
  parseRedditJsonPosts,
  parseRssOrAtomXml,
} from './src/utils/rssFeedParser.ts';
import type { ApkpGameSummary, GeneralNewsCategoryId, LaMovieMediaItem, NewsFeedItem, NsoCategoryId, SubtitleTrackItem } from './src/types/skyline.ts';
import {
  buildCalibratedPegasusThemeZip,
  buildSkylineConfigQueryString,
  parseSkylineConfigFromQuery,
} from './src/utils/pegasusThemeZip.ts';
import {
  buildInAppBridgeScript,
  escapeHtml,
  extractYouTubeVideoId,
  extractYouTubeVideosFromHtml,
  isSafeExternalHttpUrl,
  parseDuckDuckGoHtmlResults,
  rewriteCssForInAppProxy,
  rewriteHtmlForInAppFrame,
  type YouTubeVideoCard,
} from './src/utils/browserHelper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEAD_LIVE_URL_SET: Set<string> = (() => {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'src/data/deadLiveUrls.json'), 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((u): u is string => typeof u === 'string')) : new Set();
  } catch {
    return new Set();
  }
})();

const APKP_ORIGIN = 'https://www.apkports.com';
const NSWPEDIA_ORIGIN = 'https://nswpedia.com';
const SWITCHSROM_ORIGIN = 'https://app.switchsrom.com';
const VIMM_ORIGIN = 'https://vimm.net';
const ALLOWED_IMAGE_HOSTS = new Set([
  'www.apkports.com',
  'apkports.com',
  'nswpedia.com',
  'www.nswpedia.com',
  'app.switchsrom.com',
  'switchsrom.com',
  'vimm.net',
  'www.vimm.net',
  'archive.org',
  'ia800100.us.archive.org',
  'ia902300.us.archive.org',
  'lamovie.org',
  'www.lamovie.org',
  'la.movie',
  'fanpelis.to',
  'www.fanpelis.to',
  'img-place.com',
  'upload.wikimedia.org',
  'i.ytimg.com',
  's1.dmcdn.net',
  's2.dmcdn.net',
  'www.dailymotion.com',
  'assets.nintendo.com',
  'cdn.cloudflare.steamstatic.com',
  'img3.pixhost.to',
  'img2.pixhost.to',
  'img1.pixhost.to',
  'sxcu.net',
  'iili.io',
  'i.imgur.com',
  'apkvision.org',
  'image.tmdb.org',
  'media.themoviedb.org',
  'fli.cx',
  's.fli.cx',
  'bingebang.sx',
  'www.bingebang.sx',
  'levidia.ch',
  'www.levidia.ch',
  'spacedom.live',
  'images.pluto.tv',
  'thumbnails.libretro.com',
  'raw.githubusercontent.com',
  'shared.fastly.steamstatic.com',
  'steamcdn-a.akamaihd.net',
  'vimeos.net',
  'watched.cx',
  'www.watched.cx',
  'images.voltality.xyz',
  'm.voltality.xyz',
  'watched.voltality.xyz',
  's4.anilist.co',
  'a.espncdn.com',
  'media.uniquestream.net',
  'ramoflix.org',
  'www.ramoflix.org',
  'thedaddy.li',
  'iptv-web.app',
  'i.ibb.co',
  'xstreamcp-assets-msp.streamready.in',
  'cdn.streamingunity.day',
  'dacify.net',
]);

const FALLBACK_COVER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E2430"/><stop offset="100%" stop-color="#2B3242"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><rect x="260" y="130" width="120" height="100" rx="16" fill="none" stroke="#4FD1FF" stroke-width="6" opacity="0.65"/><circle cx="320" cy="180" r="14" fill="#4FD1FF" opacity="0.65"/></svg>`;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const listCache = new Map<string, CacheEntry<unknown>>();
const detailCache = new Map<string, CacheEntry<unknown>>();
const feedCache = new Map<string, CacheEntry<NewsFeedItem[]>>();
const articleCache = new Map<string, CacheEntry<unknown>>();

const NSO_RSS_SOURCES: { name: string; url: string; colors: [string, string] }[] = [
  { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/latest', colors: ['#E60012', '#991B1B'] },
  { name: 'Nintendo YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCGIY_O-8vW4rfX98KlMkvRg', colors: ['#B91C1C', '#111827'] },
  { name: 'Nintendo Everything', url: 'https://nintendoeverything.com/feed/', colors: ['#E60012', '#1E293B'] },
  { name: 'IGN Games', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCKy1dAqELo0zrOtPkf0eTMw', colors: ['#DC2626', '#111827'] },
  { name: 'Eurogamer', url: 'https://www.eurogamer.net/feed', colors: ['#0284C7', '#1E3A8A'] },
];

const NSO_RSS_BY_CATEGORY: Record<NsoCategoryId, { name: string; url: string; colors: [string, string] }[]> = {
  nintendo: NSO_RSS_SOURCES,
  action: [
    { name: 'IGN YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCKy1dAqELo0zrOtPkf0eTMw', colors: ['#DC2626', '#111827'] },
    { name: 'Eurogamer', url: 'https://www.eurogamer.net/feed', colors: ['#DC2626', '#7C3AED'] },
    { name: 'Gematsu', url: 'https://www.gematsu.com/feed', colors: ['#0284C7', '#1E3A8A'] },
    { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/news', colors: ['#E60012', '#991B1B'] },
  ],
  rpg: [
    { name: 'Gematsu', url: 'https://www.gematsu.com/feed', colors: ['#4338CA', '#7C3AED'] },
    { name: 'Nintendo YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCGIY_O-8vW4rfX98KlMkvRg', colors: ['#B91C1C', '#111827'] },
    { name: 'Eurogamer', url: 'https://www.eurogamer.net/feed', colors: ['#047857', '#0284C7'] },
    { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/latest', colors: ['#7C3AED', '#2563EB'] },
  ],
  adventure: [
    { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/reviews', colors: ['#0284C7', '#0F766E'] },
    { name: 'Eurogamer', url: 'https://www.eurogamer.net/feed', colors: ['#7C3AED', '#0EA5E9'] },
    { name: 'Gematsu', url: 'https://www.gematsu.com/feed', colors: ['#0D9488', '#1E3A8A'] },
  ],
  indie: [
    { name: 'Nintendo YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCGIY_O-8vW4rfX98KlMkvRg', colors: ['#2563EB', '#0EA5E9'] },
    { name: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed', colors: ['#7C3AED', '#2563EB'] },
    { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/news', colors: ['#059669', '#0EA5E9'] },
  ],
  multiplayer: [
    { name: 'GameSpot', url: 'https://www.gamespot.com/feeds/news/', colors: ['#DC2626', '#1E293B'] },
    { name: 'IGN YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCKy1dAqELo0zrOtPkf0eTMw', colors: ['#DB2777', '#7C3AED'] },
    { name: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/latest', colors: ['#E60012', '#0EA5E9'] },
  ],
};

const GENERAL_NEWS_RSS_BY_CATEGORY: Record<
  GeneralNewsCategoryId,
  { name: string; url: string; kind?: 'rss' | 'reddit'; colors: [string, string] }[]
> = {
  latest: [
    { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', colors: ['#E60012', '#1E293B'] },
    { name: 'CNBC World', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362', colors: ['#0F172A', '#2563EB'] },
  ],
  location: [
    { name: 'Metro PR', url: 'https://www.metro.pr/arc/outboundfeeds/rss/?outputType=xml', colors: ['#7C3AED', '#1E293B'] },
    { name: 'Primera Hora PR', url: 'https://www.primerahora.com/arc/outboundfeeds/rss/?outputType=xml', colors: ['#DC2626', '#0284C7'] },
    { name: 'NotiCel PR', url: 'https://www.noticel.com/feed/', colors: ['#059669', '#0F766E'] },
    { name: 'El Nuevo Día PR', url: 'https://www.elnuevodia.com/arc/outboundfeeds/rss/category/noticias/locales/?outputType=xml', colors: ['#0284C7', '#1E3A8A'] },
  ],
  politics: [
    { name: 'BBC Politics', url: 'https://feeds.bbci.co.uk/news/politics/rss.xml', colors: ['#991B1B', '#0F172A'] },
    { name: 'US & World Politics', url: 'https://news.google.com/rss/headlines/section/topic/POLITICS?hl=en-US&gl=US&ceid=US:en', colors: ['#B91C1C', '#1E3A8A'] },
  ],
  economy: [
    { name: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', colors: ['#047857', '#0F172A'] },
    { name: 'CNBC Economy', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258', colors: ['#0F766E', '#1E293B'] },
  ],
  tech: [
    { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', colors: ['#7C3AED', '#2563EB'] },
    { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', colors: ['#EA580C', '#1E293B'] },
  ],
  entertainment: [
    { name: 'Variety', url: 'https://variety.com/feed/', colors: ['#DB2777', '#1E293B'] },
    { name: 'Entertainment Weekly', url: 'https://ew.com/feed/', colors: ['#7C3AED', '#991B1B'] },
    { name: 'BBC Entertainment', url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', colors: ['#BE185D', '#111827'] },
  ],
  sports: [
    { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', colors: ['#CA8A04', '#1E293B'] },
    { name: 'Sky Sports', url: 'https://www.skysports.com/rss/12040', colors: ['#0284C7', '#991B1B'] },
    { name: 'CBS Sports', url: 'https://www.cbssports.com/rss/headlines/', colors: ['#1D4ED8', '#111827'] },
    { name: 'Yahoo Sports', url: 'https://sports.yahoo.com/rss/', colors: ['#7C3AED', '#1E293B'] },
  ],
  xcom: [
    { name: 'X.com News Headlines', url: 'https://news.google.com/rss/search?q=site:x.com+breaking+news&hl=en-US&gl=US&ceid=US:en', colors: ['#111827', '#3B82F6'] },
    { name: 'X.com Tech & Trends', url: 'https://news.google.com/rss/search?q=site:x.com+trending+tech&hl=en-US&gl=US&ceid=US:en', colors: ['#1F2937', '#0EA5E9'] },
  ],
};

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.use(express.json({ limit: '2mb' }));

  // Live Full Store Catalog API (APKPorts + NSWPedia + SwitchsROM + Vimm's Vault Retro ROMs)
  const STORE_DEFAULT_CATEGORIES = [
    { name: 'Action', slug: 'action' },
    { name: 'RPG', slug: 'rpg' },
    { name: 'Adventure', slug: 'adventure' },
    { name: 'Shooter', slug: 'shooter' },
    { name: 'Platformer', slug: 'platformer' },
    { name: 'Racing', slug: 'racing' },
    { name: 'Simulation', slug: 'simulation' },
    { name: 'Sports', slug: 'sports' },
    ...VIMM_SYSTEMS.map((s) => ({ name: s.label, slug: s.slug })),
  ];

  interface PagedSourceState {
    items: ApkpGameSummary[];
    nextPage: number;
    exhausted: boolean;
    catMap: Record<number, string>;
    expiresAt: number;
    reportedTotal: number;
  }

  const SOURCE_CACHE_TTL_MS = 10 * 60 * 1000;
  const incrementalSources: {
    apkports: PagedSourceState;
    nswpedia: PagedSourceState;
    switchsrom: PagedSourceState;
    archive: { items: ApkpGameSummary[]; loaded: boolean; expiresAt: number };
    vimmQueueCursor: number;
  } = {
    apkports: { items: [], nextPage: 1, exhausted: false, catMap: {}, expiresAt: 0, reportedTotal: 0 },
    nswpedia: { items: [], nextPage: 1, exhausted: false, catMap: {}, expiresAt: 0, reportedTotal: 0 },
    switchsrom: { items: [], nextPage: 1, exhausted: false, catMap: {}, expiresAt: 0, reportedTotal: 0 },
    archive: { items: [], loaded: false, expiresAt: 0 },
    vimmQueueCursor: 0,
  };

  const resetIfExpired = (st: PagedSourceState) => {
    if (st.expiresAt > 0 && st.expiresAt <= Date.now()) {
      st.items = [];
      st.nextPage = 1;
      st.exhausted = false;
      st.catMap = {};
      st.expiresAt = 0;
      st.reportedTotal = 0;
    }
  };

  const appendUniqueGames = (target: ApkpGameSummary[], incoming: ApkpGameSummary[]): number => {
    let added = 0;
    const seen = new Set(target.map((g) => g.slug));
    for (const item of incoming) {
      if (!seen.has(item.slug)) {
        seen.add(item.slug);
        target.push(item);
        added++;
      }
    }
    return added;
  };

  const loadNextApkPortsBatch = async (): Promise<ApkpGameSummary[]> => {
    const st = incrementalSources.apkports;
    resetIfExpired(st);
    if (!st.exhausted) {
      const targetPage = st.nextPage;
      let batchItems: ApkpGameSummary[] = [];
      try {
        const r = await fetch(`${APKP_ORIGIN}/api/games?limit=25&page=${targetPage}`, {
          signal: AbortSignal.timeout(4500),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
            Accept: 'application/json',
          },
        });
        if (r.ok) {
          const jsonBody = (await r.json()) as Record<string, unknown>;
          const hdrTotal = Number(r.headers.get('x-total-count') || 0);
          const bodyTotal = Number(
            jsonBody?.totalCount ??
              jsonBody?.total ??
              (jsonBody?.pagination as Record<string, unknown> | undefined)?.total ??
              0
          );
          const bodyTotalPages = Number(
            jsonBody?.totalPages ??
              (jsonBody?.pagination as Record<string, unknown> | undefined)?.totalPages ??
              0
          );
          if (bodyTotal > st.reportedTotal) st.reportedTotal = bodyTotal;
          else if (hdrTotal > st.reportedTotal) st.reportedTotal = hdrTotal;
          else if (bodyTotalPages > 1 && bodyTotalPages * 25 > st.reportedTotal) {
            st.reportedTotal = bodyTotalPages * 25;
          }
          batchItems = parseApkPortsApiJson(jsonBody, 'games');
        }
      } catch {
        // SSR fallback below
      }
      if (batchItems.length === 0 && targetPage === 1) {
        try {
          const htmlRes = await fetch(`${APKP_ORIGIN}/games?page=1&sort=popular`, {
            signal: AbortSignal.timeout(3000),
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (htmlRes.ok) {
            const parsedHtml = parseApkPortsListHtml(await htmlRes.text(), 'games');
            if (parsedHtml.totalCount > st.reportedTotal) st.reportedTotal = parsedHtml.totalCount;
            batchItems = parsedHtml.games;
          }
        } catch {
          // fallback below
        }
      }
      if (batchItems.length > 0) {
        const added = appendUniqueGames(st.items, batchItems);
        st.nextPage = targetPage + 1;
        st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
        if (batchItems.length < 15 || added === 0 || st.nextPage > 160) st.exhausted = true;
      } else {
        st.exhausted = true;
      }
    }
    if (st.items.length === 0) {
      appendUniqueGames(st.items, APKP_FALLBACK_CATALOG);
      st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
    }
    return st.items;
  };

  const loadNextNswpediaBatch = async (): Promise<ApkpGameSummary[]> => {
    const st = incrementalSources.nswpedia;
    resetIfExpired(st);
    if (!st.exhausted) {
      const targetPage = st.nextPage;
      let batchItems: ApkpGameSummary[] = [];
      try {
        if (Object.keys(st.catMap).length === 0) {
          const catsRes = await fetch(`${NSWPEDIA_ORIGIN}/wp-json/wp/v2/categories?per_page=100`, {
            signal: AbortSignal.timeout(3000),
            headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          }).catch(() => null);
          if (catsRes && catsRes.ok) {
            const catsJson = (await catsRes.json()) as { id?: number; name?: string }[];
            if (Array.isArray(catsJson)) {
              for (const c of catsJson) {
                if (c?.id && c?.name) st.catMap[Number(c.id)] = String(c.name);
              }
            }
          }
        }
        const postsRes = await fetch(`${NSWPEDIA_ORIGIN}/wp-json/wp/v2/posts?per_page=20&page=${targetPage}`, {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        });
        if (postsRes.ok) {
          const wpTotal = Number(postsRes.headers.get('x-wp-total') || 0);
          if (wpTotal > st.reportedTotal) st.reportedTotal = wpTotal;
          batchItems = parseNswpediaWpJson(await postsRes.json(), st.catMap);
        }
      } catch {
        // HTML fallback on page 1
      }
      if (batchItems.length === 0 && targetPage === 1) {
        try {
          const r = await fetch(`${NSWPEDIA_ORIGIN}/nintendo-switch-roms/`, {
            signal: AbortSignal.timeout(3000),
            headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
          });
          if (r.ok) batchItems = parseNswpediaListHtml(await r.text());
        } catch {
          // fallback below
        }
      }
      if (batchItems.length > 0) {
        const added = appendUniqueGames(st.items, batchItems);
        st.nextPage = targetPage + 1;
        st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
        if (batchItems.length < 10 || added === 0 || st.nextPage > 200) st.exhausted = true;
      } else {
        st.exhausted = true;
      }
    }
    if (st.items.length === 0) {
      appendUniqueGames(st.items, NSWPEDIA_FALLBACK_CATALOG);
      st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
    }
    listCache.set('raw:nswpedia', { expiresAt: Date.now() + SOURCE_CACHE_TTL_MS, data: st.items });
    return st.items;
  };

  const loadNextSwitchsRomBatch = async (): Promise<ApkpGameSummary[]> => {
    const st = incrementalSources.switchsrom;
    resetIfExpired(st);
    if (!st.exhausted) {
      const targetPage = st.nextPage;
      let batchItems: ApkpGameSummary[] = [];
      try {
        if (Object.keys(st.catMap).length === 0) {
          const catsRes = await fetch(`${SWITCHSROM_ORIGIN}/wp-json/wp/v2/categories?per_page=100`, {
            signal: AbortSignal.timeout(3000),
            headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          }).catch(() => null);
          if (catsRes && catsRes.ok) {
            const catsJson = (await catsRes.json()) as { id?: number; name?: string }[];
            if (Array.isArray(catsJson)) {
              for (const c of catsJson) {
                if (c?.id && c?.name) st.catMap[Number(c.id)] = String(c.name);
              }
            }
          }
        }
        const postsRes = await fetch(`${SWITCHSROM_ORIGIN}/wp-json/wp/v2/posts?per_page=20&page=${targetPage}`, {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        });
        if (postsRes.ok) {
          const wpTotal = Number(postsRes.headers.get('x-wp-total') || 0);
          if (wpTotal > st.reportedTotal) st.reportedTotal = wpTotal;
          batchItems = parseSwitchsromWpJson(await postsRes.json(), st.catMap);
        }
      } catch {
        // fallback below
      }
      if (batchItems.length > 0) {
        const added = appendUniqueGames(st.items, batchItems);
        st.nextPage = targetPage + 1;
        st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
        if (batchItems.length < 10 || added === 0 || st.nextPage > 200) st.exhausted = true;
      } else {
        st.exhausted = true;
      }
    }
    if (st.items.length === 0) {
      appendUniqueGames(st.items, SWITCHSROM_FALLBACK_CATALOG);
      st.expiresAt = Date.now() + SOURCE_CACHE_TTL_MS;
    }
    listCache.set('raw:switchsrom', { expiresAt: Date.now() + SOURCE_CACHE_TTL_MS, data: st.items });
    return st.items;
  };

  const loadArchiveOrgBatch = async (forceLoad: boolean): Promise<ApkpGameSummary[]> => {
    const st = incrementalSources.archive;
    if (st.expiresAt > 0 && st.expiresAt <= Date.now()) {
      st.items = [];
      st.loaded = false;
      st.expiresAt = 0;
    }
    if (!st.loaded && forceLoad) {
      st.loaded = true;
      const targets: Array<{ url: string; label: 'GameCube' | 'PSP' }> = [
        { url: ARCHIVE_GAMECUBE_URL, label: 'GameCube' },
        { url: ARCHIVE_PSP_URL, label: 'PSP' },
      ];
      const perTarget = await Promise.all(
        targets.map(async (t) => {
          try {
            const r = await fetch(t.url, {
              signal: AbortSignal.timeout(5000),
              headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
            });
            if (r.ok) return parseArchiveOrgDirectoryHtml(await r.text(), t.url, t.label);
          } catch {
            // ignore
          }
          return [];
        })
      );
      appendUniqueGames(st.items, [...perTarget[0], ...perTarget[1]]);
      if (st.items.length === 0) appendUniqueGames(st.items, ARCHIVE_FALLBACK_CATALOG);
      st.expiresAt = Date.now() + 30 * 60 * 1000;
      listCache.set('raw:archive:gc_psp', { expiresAt: st.expiresAt, data: st.items });
    }
    return st.items.length > 0 ? st.items : ARCHIVE_FALLBACK_CATALOG;
  };

  const fetchSourceCatalog = async (
    key: string,
    ttlMs: number,
    loader: () => Promise<ApkpGameSummary[]>
  ): Promise<ApkpGameSummary[]> => {
    const cached = listCache.get(key) as CacheEntry<ApkpGameSummary[]> | undefined;
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    const data = await loader();
    if (data.length > 0) {
      listCache.set(key, { expiresAt: Date.now() + ttlMs, data });
    }
    return data;
  };

  const VIMM_BATCH_SYSTEMS = ['GBA', 'DS', 'N64', 'SNES', 'GameCube', 'PS2', 'PSP', 'Wii'];

  const loadVimmBatch = async (
    category: string,
    letter: string,
    batchIdx: number
  ): Promise<{ items: ApkpGameSummary[]; hasMoreVimm: boolean }> => {
    const requestedSys = VIMM_SYSTEMS.find(
      (s) => s.slug.toLowerCase() === category.toLowerCase() || s.label.toLowerCase() === category.toLowerCase()
    );
    const targetSystems = requestedSys ? [requestedSys.slug] : VIMM_BATCH_SYSTEMS;

    let pairsToFetch: Array<{ sysSlug: string; sec: string }> = [];
    let hasMoreVimm = false;

    if (requestedSys) {
      if (letter !== 'All') {
        pairsToFetch = [{ sysSlug: requestedSys.slug, sec: letter }];
      } else {
        // Load 2 sections per batch instead of all 27 at once
        const sliceEnd = Math.min(VIMM_ALL_SECTIONS.length, (batchIdx + 1) * 2);
        pairsToFetch = VIMM_ALL_SECTIONS.slice(0, sliceEnd).map((sec) => ({
          sysSlug: requestedSys.slug,
          sec,
        }));
        hasMoreVimm = sliceEnd < VIMM_ALL_SECTIONS.length;
      }
    } else if (letter !== 'All') {
      const sysEnd = Math.min(targetSystems.length, (batchIdx + 1) * 2);
      pairsToFetch = targetSystems.slice(0, sysEnd).map((sysSlug) => ({ sysSlug, sec: letter }));
      hasMoreVimm = sysEnd < targetSystems.length;
    } else {
      // Lightweight startup: batch 0 loads just GBA + DS top lists (2 tiny requests); later batches add systems/sections
      const allPairs: Array<{ sysSlug: string; sec: string }> = [];
      for (const sec of ['', 'A', 'M', 'S', 'P']) {
        for (const sysSlug of targetSystems) {
          allPairs.push({ sysSlug, sec });
        }
      }
      const pairLimit = Math.min(allPairs.length, 2 + batchIdx * 2);
      pairsToFetch = allPairs.slice(0, pairLimit);
      hasMoreVimm = pairLimit < allPairs.length;
    }

    const fetched = await Promise.all(
      pairsToFetch.map(({ sysSlug, sec }) =>
        fetchSourceCatalog(`raw:vimm:${sysSlug}:${sec || 'top'}`, 15 * 60 * 1000, async () => {
          const targetUrl = sec
            ? getVimmSectionUrl(sysSlug, sec)
            : `${VIMM_ORIGIN}/vault/${encodeURIComponent(sysSlug)}`;
          try {
            const r = await fetch(targetUrl, {
              signal: AbortSignal.timeout(4000),
              headers: {
                'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
                Accept: 'text/html,application/xhtml+xml',
              },
            });
            if (r.ok) return parseVimmSystemHtml(await r.text(), sysSlug);
          } catch {
            // ignore
          }
          return [];
        })
      )
    );

    const combined: ApkpGameSummary[] = [];
    const seen = new Set<string>();
    for (const arr of fetched) {
      for (const item of arr) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }
    }
    for (const fb of VIMM_FALLBACK_CATALOG) {
      if (!seen.has(fb.id)) {
        seen.add(fb.id);
        combined.push(fb);
      }
    }
    return { items: combined, hasMoreVimm };
  };

  app.get('/api/apkports/games', async (req, res) => {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(400, Math.max(6, Number(req.query.limit ?? 60) || 60));
    const sort = String(req.query.sort ?? 'popular');
    const rawCategory = String(req.query.category ?? '').trim();
    const portType = String(req.query.portType ?? '');
    const q = String(req.query.q ?? '').trim();
    const section = String(req.query.section ?? 'games');
    const rawLetter = String(req.query.letter ?? 'All').trim();
    // Search searches ALL entries ignoring letter & category filters
    const category = q ? '' : rawCategory;
    const letter = q
      ? 'All'
      : rawLetter === '#'
        ? '#'
        : /^[a-z]$/i.test(rawLetter)
          ? rawLetter.toUpperCase()
          : 'All';

    const cacheKey = `unified|${section}|${letter}|${page}|${pageSize}|${sort}|${category}|${portType}|${q}`;
    const cached = listCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ...(cached.data as object), source: 'cache' });
      return;
    }

    try {
      const catLower = category.toLowerCase();
      const needsArchiveNow = Boolean(q) || catLower === 'gamecube' || catLower === 'psp' || page > 1;
      const neededCount = page * pageSize;

      let searchExtraItems: ApkpGameSummary[] = [];
      if (q) {
        const [apkpSearch, nswSearch, swrSearch] = await Promise.all([
          fetch(`${APKP_ORIGIN}/api/games?search=${encodeURIComponent(q)}&limit=40`, {
            signal: AbortSignal.timeout(4000),
            headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => (j ? parseApkPortsApiJson(j, 'games') : []))
            .catch(() => []),
          fetch(`${NSWPEDIA_ORIGIN}/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=25`, {
            signal: AbortSignal.timeout(4000),
            headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => (j ? parseNswpediaWpJson(j, incrementalSources.nswpedia.catMap) : []))
            .catch(() => []),
          fetch(`${SWITCHSROM_ORIGIN}/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=25`, {
            signal: AbortSignal.timeout(4000),
            headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => (j ? parseSwitchsromWpJson(j, incrementalSources.switchsrom.catMap) : []))
            .catch(() => []),
        ]);
        searchExtraItems = [...apkpSearch, ...nswSearch, ...swrSearch];
      }

      // Batch 0: Lightweight initial load
      let batchStep = 0;
      let apkpRaw = incrementalSources.apkports.items.length > 0
        ? incrementalSources.apkports.items
        : await loadNextApkPortsBatch();
      let nswRaw = section !== 'fan-games'
        ? (incrementalSources.nswpedia.items.length > 0 ? incrementalSources.nswpedia.items : await loadNextNswpediaBatch())
        : [];
      let sromRaw = section !== 'fan-games'
        ? (incrementalSources.switchsrom.items.length > 0 ? incrementalSources.switchsrom.items : await loadNextSwitchsRomBatch())
        : [];
      let vimmState = section !== 'fan-games'
        ? await loadVimmBatch(category, letter, batchStep)
        : { items: [], hasMoreVimm: false };
      let archiveRaw = section !== 'fan-games' ? await loadArchiveOrgBatch(needsArchiveNow) : [];

      let alphaExtraItems: ApkpGameSummary[] = [];
      if (section === 'all' && !q && letter === 'All') {
        const alphaCacheKey = 'raw:alpha:all:pool';
        const alphaCached = listCache.get(alphaCacheKey) as CacheEntry<ApkpGameSummary[]> | undefined;
        if (alphaCached && alphaCached.expiresAt > Date.now()) {
          alphaExtraItems = alphaCached.data;
        } else {
          const [nswAlpha, swrAlpha, vimmNum] = await Promise.all([
            fetch(`${NSWPEDIA_ORIGIN}/wp-json/wp/v2/posts?per_page=40&page=1&orderby=title&order=asc`, {
              signal: AbortSignal.timeout(4500),
              headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((j) => (j ? parseNswpediaWpJson(j, incrementalSources.nswpedia.catMap) : []))
              .catch(() => []),
            fetch(`${SWITCHSROM_ORIGIN}/wp-json/wp/v2/posts?per_page=40&page=1&orderby=title&order=asc`, {
              signal: AbortSignal.timeout(4500),
              headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((j) => (j ? parseSwitchsromWpJson(j, incrementalSources.switchsrom.catMap) : []))
              .catch(() => []),
            loadVimmBatch(category, '#', 0).then((v) => v.items).catch(() => []),
          ]);
          alphaExtraItems = unifyEshopCatalog([swrAlpha, nswAlpha, vimmNum]);
          if (alphaExtraItems.length > 0) {
            listCache.set(alphaCacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: alphaExtraItems });
          }
        }
      }

      let mergedAll = unifyEshopCatalog([searchExtraItems, alphaExtraItems, apkpRaw, sromRaw, archiveRaw, vimmState.items, nswRaw]);
      let paged = filterAndPaginateUnifiedCatalog(mergedAll, {
        letter,
        category,
        q,
        portType,
        section,
        sort: section === 'all' && !q ? 'alpha' : sort,
        page,
        pageSize,
      });

      // Lazily pull next source batches when requested page/filter exceeds currently cached count
      let extraBatches = 0;
      while (
        extraBatches < 6 &&
        paged.totalCount < neededCount + pageSize &&
        (!incrementalSources.apkports.exhausted ||
          (section !== 'fan-games' &&
            (!incrementalSources.nswpedia.exhausted ||
              !incrementalSources.switchsrom.exhausted ||
              !incrementalSources.archive.loaded ||
              vimmState.hasMoreVimm)))
      ) {
        extraBatches++;
        batchStep++;
        const [nextApkp, nextNsw, nextSwr, nextVimm, nextArch] = await Promise.all([
          !incrementalSources.apkports.exhausted ? loadNextApkPortsBatch() : Promise.resolve(apkpRaw),
          section !== 'fan-games' && !incrementalSources.nswpedia.exhausted
            ? loadNextNswpediaBatch()
            : Promise.resolve(nswRaw),
          section !== 'fan-games' && !incrementalSources.switchsrom.exhausted
            ? loadNextSwitchsRomBatch()
            : Promise.resolve(sromRaw),
          section !== 'fan-games' && vimmState.hasMoreVimm
            ? loadVimmBatch(category, letter, batchStep)
            : Promise.resolve(vimmState),
          section !== 'fan-games' && !incrementalSources.archive.loaded
            ? loadArchiveOrgBatch(true)
            : Promise.resolve(archiveRaw),
        ]);
        apkpRaw = nextApkp;
        nswRaw = nextNsw;
        sromRaw = nextSwr;
        vimmState = nextVimm;
        archiveRaw = nextArch;

        mergedAll = unifyEshopCatalog([searchExtraItems, alphaExtraItems, apkpRaw, sromRaw, archiveRaw, vimmState.items, nswRaw]);
        paged = filterAndPaginateUnifiedCatalog(mergedAll, {
          letter,
          category,
          q,
          portType,
          section,
          sort: section === 'all' && !q ? 'alpha' : sort,
          page,
          pageSize,
        });
      }

      const isUnfilteredAll =
        !q && !category && !portType && section !== 'fan-games' && letter === 'All';
      const upstreamReportedTotal = isUnfilteredAll
        ? Math.max(apkpRaw.length, incrementalSources.apkports.reportedTotal) +
          Math.max(nswRaw.length, incrementalSources.nswpedia.reportedTotal) +
          Math.max(sromRaw.length, incrementalSources.switchsrom.reportedTotal) +
          vimmState.items.length +
          archiveRaw.length
        : paged.totalCount;

      const fullTotalCount = Math.max(paged.totalCount, upstreamReportedTotal);
      const fullTotalPages = Math.max(paged.totalPages, Math.ceil(fullTotalCount / pageSize));

      const hasMore =
        paged.page < fullTotalPages ||
        !incrementalSources.apkports.exhausted ||
        (section !== 'fan-games' &&
          (!incrementalSources.nswpedia.exhausted ||
            !incrementalSources.switchsrom.exhausted ||
            vimmState.hasMoreVimm ||
            !incrementalSources.archive.loaded));

      const payload = {
        games: paged.games,
        totalCount: fullTotalCount,
        totalPages: fullTotalPages,
        page: paged.page,
        hasMore,
        categories: STORE_DEFAULT_CATEGORIES,
      };

      listCache.set(cacheKey, {
        expiresAt: Date.now() + 3 * 60 * 1000,
        data: payload,
      });

      res.json({ ...payload, source: paged.games.length > 0 ? 'live' : 'fallback' });
    } catch {
      const fallbackMerged = unifyEshopCatalog([
        APKP_FALLBACK_CATALOG,
        SWITCHSROM_FALLBACK_CATALOG,
        ARCHIVE_FALLBACK_CATALOG,
        VIMM_FALLBACK_CATALOG,
        NSWPEDIA_FALLBACK_CATALOG,
      ]);
      const paged = filterAndPaginateUnifiedCatalog(fallbackMerged, {
        letter,
        category,
        q,
        portType,
        section,
        sort,
        page,
        pageSize,
      });
      res.json({
        games: paged.games,
        totalCount: paged.totalCount,
        totalPages: paged.totalPages,
        page: paged.page,
        hasMore: false,
        categories: STORE_DEFAULT_CATEGORIES,
        source: 'fallback',
      });
    }
  });

  // Wikipedia Game Description Resolver (for Full-Page eShop Detail)
  app.get('/api/wikipedia/summary', async (req, res) => {
    const rawTitle = String(req.query.title ?? '').trim();
    if (!rawTitle) {
      res.status(400).json({ error: 'Missing title' });
      return;
    }
    const cleanTitle = rawTitle
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*\[[^\]]*\]/g, '')
      .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch|Download|Free|USA|Europe|Japan|Disc\s*\d+)\b/gi, '')
      .replace(/\s*[-–:|]\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const cacheKey = `wiki:${cleanTitle.toLowerCase()}`;
    const cached = detailCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const fetchWikiSummary = async (titleSlug: string) => {
        const r = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titleSlug.replace(/\s+/g, '_'))}`,
          {
            signal: AbortSignal.timeout(3500),
            headers: { 'User-Agent': 'SkyLineOS2/1.0 (Handheld Pegasus Launcher)', Accept: 'application/json' },
          }
        );
        if (!r.ok) return null;
        return (await r.json()) as {
          type?: string;
          title?: string;
          extract?: string;
          description?: string;
          thumbnail?: { source?: string };
          content_urls?: { desktop?: { page?: string } };
        };
      };

      let wiki = await fetchWikiSummary(cleanTitle).catch(() => null);
      if (!wiki || !wiki.extract || wiki.type === 'disambiguation') {
        let resolvedTitle = cleanTitle;
        const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
          cleanTitle
        )}&limit=5&namespace=0&format=json`;
        const srRes = await fetch(searchUrl, {
          signal: AbortSignal.timeout(3000),
          headers: { 'User-Agent': 'SkyLineOS2/1.0 (Handheld Pegasus Launcher)' },
        }).catch(() => null);
        if (srRes && srRes.ok) {
          const srJson = (await srRes.json()) as [string, string[]];
          const titles = Array.isArray(srJson?.[1]) ? srJson[1] : [];
          const exact = titles.find((t) => t.toLowerCase() === cleanTitle.toLowerCase());
          const videoGameMatch = titles.find((t) => /\(video game\)/i.test(t));
          if (exact || videoGameMatch || titles[0]) {
            resolvedTitle = exact || videoGameMatch || titles[0];
          }
        }
        wiki = await fetchWikiSummary(resolvedTitle);
      }
      if (!wiki) throw new Error('Wiki summary unavailable');
      const payload = {
        title: wiki.title || cleanTitle,
        extract: wiki.extract || '',
        description: wiki.description || '',
        thumbnail: wiki.thumbnail?.source || '',
        pageUrl: wiki.content_urls?.desktop?.page || '',
      };
      if (payload.extract) {
        detailCache.set(cacheKey, { expiresAt: Date.now() + 60 * 60 * 1000, data: payload });
      }
      res.json(payload);
    } catch {
      res.json({ title: cleanTitle, extract: '', description: '', thumbnail: '', pageUrl: '' });
    }
  });

  // Fast YouTube Trailer Resolver (Verifies playable oEmbed + playableInEmbed; returns candidates)
  app.get('/api/youtube/search', async (req, res) => {
    const rawQ = String(req.query.q ?? '').trim();
    const strict = String(req.query.strict ?? '') === '1';
    if (!rawQ) {
      res.status(400).json({ error: 'Missing query' });
      return;
    }
    const cleanYtQ = rawQ
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*\[[^\]]*\]/g, '')
      .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch\s*2?|PS2|GameCube|Wii|PC|DX|HD|Download|Free|USA|Europe|Japan|Remastered|Definitive|Collection|Edition)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || rawQ;
    const ytKey = `yt:v2:${strict ? 'strict:' : ''}${cleanYtQ.toLowerCase()}`;
    const cached = detailCache.get(ytKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    const verifyPlayableEmbed = async (videoId: string): Promise<boolean> => {
      try {
        const [oeRes, watchRes] = await Promise.all([
          fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
            { signal: AbortSignal.timeout(2500) }
          ).catch(() => null),
          fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
            signal: AbortSignal.timeout(2500),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }).catch(() => null),
        ]);
        if (!oeRes || !oeRes.ok) return false;
        if (watchRes && watchRes.ok) {
          const watchHtml = await watchRes.text();
          if (/"playableInEmbed"\s*:\s*false/i.test(watchHtml)) return false;
          if (/"status"\s*:\s*"UNPLAYABLE"/i.test(watchHtml)) return false;
        }
        return true;
      } catch {
        return false;
      }
    };
    const searchCandidatesForQuery = async (queryText: string, useStrict: boolean) => {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${queryText} official gameplay trailer`)}`;
      const ytRes = await fetch(searchUrl, {
        signal: AbortSignal.timeout(3500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!ytRes.ok) return [];
      const html = await ytRes.text();
      const videos = extractYouTubeVideosFromHtml(html);
      if (videos.length === 0) return [];
      const words = queryText
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      const pool = videos.slice(0, 8).filter((v) => {
        if (!useStrict || words.length === 0) return true;
        const tLower = v.title.toLowerCase();
        const overlap = words.filter((w) => tLower.includes(w)).length;
        const threshold = words.length <= 1 ? 1 : Math.max(1, Math.ceil(words.length * 0.5));
        return overlap >= threshold;
      });
      const checks = await Promise.all(
        pool.slice(0, 5).map(async (v) => ((await verifyPlayableEmbed(v.videoId)) ? v : null))
      );
      return checks.filter((v): v is YouTubeVideoCard => Boolean(v));
    };
    try {
      let verified = await searchCandidatesForQuery(cleanYtQ, strict);
      const baseColon = cleanYtQ.split(':')[0].trim();
      if (verified.length === 0 && baseColon && baseColon !== cleanYtQ && baseColon.length >= 3) {
        verified = await searchCandidatesForQuery(baseColon, strict);
      }

      if (verified.length === 0) {
        const missPayload = { found: false, videoId: '', videoIds: [] as string[], title: cleanYtQ, embedUrl: '' };
        detailCache.set(ytKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: missPayload });
        res.json(missPayload);
        return;
      }

      const chosen = verified[0];
      const videoIds = verified.map((v) => v.videoId);
      const payload = {
        found: true,
        videoId: chosen.videoId,
        videoIds,
        title: chosen.title,
        embedUrl: `https://www.youtube.com/embed/${chosen.videoId}?autoplay=1&mute=1&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&vq=small&enablejsapi=1`,
        embedUrlUnmuted: `https://www.youtube.com/embed/${chosen.videoId}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&vq=small&enablejsapi=1`,
      };
      detailCache.set(ytKey, { expiresAt: Date.now() + 30 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      res.json({
        found: false,
        videoId: '',
        videoIds: [],
        title: cleanYtQ,
        embedUrl: '',
      });
    }
  });

  // Direct Playable Video Stream Resolver (Dailymotion HLS + Steam Store MP4/HLS — zero YouTube bot-gate)
  app.get('/api/video/resolve', async (req, res) => {
    const rawQ = String(req.query.q ?? '').trim();
    const rawDmId = String(req.query.dmId ?? '').trim().replace(/^dm:/i, '');
    const strict = String(req.query.strict ?? '') === '1';
    if (!rawQ && !rawDmId) {
      res.status(400).json({ ok: false, error: 'Missing query' });
      return;
    }

    const cleanQ = rawQ
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*\[[^\]]*\]/g, '')
      .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch\s*2?|PS2|GameCube|Wii|PC|DX|HD|Download|Free|USA|Europe|Japan|Remastered|Definitive|Collection|Edition)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || rawQ;
    const baseColon = cleanQ.split(':')[0].trim();
    const cacheKey = rawDmId
      ? `vidres:v3:dm:${rawDmId}`
      : `vidres:v3:${strict ? 'strict:' : ''}${cleanQ.toLowerCase()}`;
    const cached = detailCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    const stopWords = new Set(['the', 'and', 'of', 'in', 'edition', 'deluxe', 'remastered', 'collection', 'definitive', 'trailer', 'gameplay', 'official']);
    const extractKeywords = (text: string) =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w));
    const words = extractKeywords(cleanQ);
    const baseWords = baseColon && baseColon !== cleanQ ? extractKeywords(baseColon) : [];

    const isRelevantTitle = (candidateTitle: string): boolean => {
      if (!strict || words.length === 0) return true;
      const lower = candidateTitle.toLowerCase();
      const overlap = words.filter((w) => lower.includes(w)).length;
      const needed = words.length <= 2 ? 1 : Math.max(2, Math.ceil(words.length * 0.4));
      if (overlap >= needed) return true;
      if (baseWords.length > 0) {
        const baseOverlap = baseWords.filter((w) => lower.includes(w)).length;
        const baseNeeded = baseWords.length <= 2 ? 1 : Math.max(2, Math.ceil(baseWords.length * 0.5));
        if (baseOverlap >= baseNeeded) return true;
      }
      return false;
    };

    const unwrapDailymotionFastUrl = async (
      qualities?: Record<string, Array<{ url?: string; type?: string }>>
    ): Promise<string> => {
      const directTier =
        qualities?.['380']?.[0]?.url ||
        qualities?.['480']?.[0]?.url ||
        qualities?.['240']?.[0]?.url;
      // Prefer adaptive master playlist first so Hls.js automatically steps quality up on fast Wi-Fi and down when buffering
      const masterRaw = qualities?.auto?.[0]?.url || directTier || '';
      const cleanMaster = masterRaw.split('#')[0];
      if (!cleanMaster || !isSafeExternalHttpUrl(cleanMaster)) return '';
      if (!/\.m3u8(\?|$)/i.test(cleanMaster) && directTier) {
        return directTier.split('#')[0];
      }
      try {
        const mRes = await fetch(cleanMaster, {
          signal: AbortSignal.timeout(2500),
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
            Referer: 'https://www.dailymotion.com/',
          },
        });
        if (!mRes.ok) return directTier?.split('#')[0] || cleanMaster;
        const resolvedMasterUrl = (mRes.url || cleanMaster).split('#')[0];
        const m3u8Text = await mRes.text();
        // Return adaptive master playlist directly when variant ladder exists so client ABR adjusts dynamically
        if (/#EXT-X-STREAM-INF/i.test(m3u8Text)) {
          return resolvedMasterUrl;
        }
        return resolvedMasterUrl;
      } catch {
        return directTier?.split('#')[0] || cleanMaster;
      }
    };

    try {
      if (rawDmId) {
        const metaRes = await fetch(
          `https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(rawDmId)}`,
          { signal: AbortSignal.timeout(3000) }
        ).catch(() => null);
        if (metaRes && metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            title?: string;
            posters?: Record<string, string>;
            qualities?: Record<string, Array<{ url?: string; type?: string }>>;
          };
          const m3u8Url = await unwrapDailymotionFastUrl(metaJson?.qualities);
          if (m3u8Url && isSafeExternalHttpUrl(m3u8Url)) {
            const payload = {
              ok: true,
              kind: 'hls' as const,
              source: 'dailymotion' as const,
              videoId: rawDmId,
              title: metaJson?.title || cleanQ || rawDmId,
              thumbnail: metaJson?.posters?.['480'] || metaJson?.posters?.['720'] || '',
              streamUrl: m3u8Url,
              proxyUrl: `/api/video/hls?url=${encodeURIComponent(m3u8Url)}`,
            };
            detailCache.set(cacheKey, { expiresAt: Date.now() + 20 * 60 * 1000, data: payload });
            res.json(payload);
            return;
          }
        }
      }

      // 1. Dailymotion Search -> Parallel metadata unwrap for instant ~1.5s preview startup
      const cleanDmBase = cleanQ.replace(/\b(?:trailer|gameplay|official)\b/gi, '').replace(/\s+/g, ' ').trim() || cleanQ;
      const dmQueries = /\btrailer\b/i.test(cleanQ)
        ? [cleanQ, cleanDmBase].filter((q, idx, arr) => q && arr.indexOf(q) === idx)
        : [
            `${cleanDmBase} trailer`,
            cleanDmBase,
            ...(baseColon && baseColon !== cleanDmBase && baseColon.length >= 3 ? [`${baseColon} trailer`] : []),
          ];

      for (const dmQ of dmQueries.slice(0, 2)) {
        const dmSearchUrl = `https://api.dailymotion.com/videos?search=${encodeURIComponent(
          dmQ
        )}&fields=id,title,thumbnail_url,duration&limit=6&sort=relevance`;
        const dmRes = await fetch(dmSearchUrl, { signal: AbortSignal.timeout(2500) }).catch(() => null);
        if (!dmRes || !dmRes.ok) continue;
        const dmJson = (await dmRes.json()) as {
          list?: Array<{ id?: string; title?: string; thumbnail_url?: string; duration?: number }>;
        };
        const candidates = (dmJson.list || [])
          .filter((v) => v?.id && v?.title && isRelevantTitle(v.title))
          .slice(0, 3);
        if (candidates.length > 0) {
          const settled = await Promise.allSettled(
            candidates.map(async (cand) => {
              const metaRes = await fetch(
                `https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(cand.id!)}`,
                { signal: AbortSignal.timeout(2400) }
              );
              if (!metaRes.ok) return null;
              const metaJson = (await metaRes.json()) as {
                qualities?: Record<string, Array<{ url?: string; type?: string }>>;
              };
              const m3u8Url = await unwrapDailymotionFastUrl(metaJson?.qualities);
              if (!m3u8Url || !isSafeExternalHttpUrl(m3u8Url)) return null;
              return {
                ok: true,
                kind: 'hls' as const,
                source: 'dailymotion' as const,
                videoId: cand.id!,
                title: cand.title || cleanQ,
                thumbnail: cand.thumbnail_url || '',
                streamUrl: m3u8Url,
                proxyUrl: `/api/video/hls?url=${encodeURIComponent(m3u8Url)}`,
              };
            })
          );
          const hit = settled.find(
            (r): r is PromiseFulfilledResult<NonNullable<typeof r extends PromiseFulfilledResult<infer T> ? T : never>> =>
              r.status === 'fulfilled' && Boolean(r.value)
          )?.value;
          if (hit) {
            detailCache.set(cacheKey, { expiresAt: Date.now() + 20 * 60 * 1000, data: hit });
            res.json(hit);
            return;
          }
        }
      }

      // 2. Steam Store Official Game Trailer Fallback (direct 480p MP4 / HLS)
      const steamQuery = cleanDmBase;
      const steamQueries =
        baseColon && baseColon !== steamQuery && baseColon.length >= 3
          ? [steamQuery, baseColon]
          : [steamQuery];
      for (const sq of steamQueries.slice(0, 2)) {
        const stSearch = await fetch(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(sq)}&l=english&cc=US`,
          { signal: AbortSignal.timeout(2200) }
        ).catch(() => null);
        if (!stSearch || !stSearch.ok) continue;
        const stJson = (await stSearch.json()) as { items?: Array<{ id?: number; name?: string }> };
        const stItem = (stJson.items || []).find((it) => it?.id && it?.name && isRelevantTitle(it.name));
        if (!stItem?.id) continue;
        const stDet = await fetch(
          `https://store.steampowered.com/api/appdetails?appids=${stItem.id}`,
          { signal: AbortSignal.timeout(2200) }
        ).catch(() => null);
        if (!stDet || !stDet.ok) continue;
        const stDetJson = (await stDet.json()) as Record<
          string,
          {
            data?: {
              movies?: Array<{
                name?: string;
                thumbnail?: string;
                mp4?: Record<string, string>;
                hls_h264?: string;
              }>;
            };
          }
        >;
        const movie = stDetJson?.[String(stItem.id)]?.data?.movies?.[0];
        const mp4Url = movie?.mp4?.['480'] || movie?.mp4?.max;
        const hlsUrl = movie?.hls_h264;
        if (mp4Url && isSafeExternalHttpUrl(mp4Url)) {
          const payload = {
            ok: true,
            kind: 'mp4' as const,
            source: 'steam' as const,
            videoId: String(stItem.id),
            title: movie?.name || stItem.name || cleanQ,
            thumbnail: movie?.thumbnail || '',
            streamUrl: mp4Url,
            proxyUrl: `/api/video/hls?url=${encodeURIComponent(mp4Url)}`,
          };
          detailCache.set(cacheKey, { expiresAt: Date.now() + 20 * 60 * 1000, data: payload });
          res.json(payload);
          return;
        }
        if (hlsUrl && isSafeExternalHttpUrl(hlsUrl)) {
          const payload = {
            ok: true,
            kind: 'hls' as const,
            source: 'steam' as const,
            videoId: String(stItem.id),
            title: movie?.name || stItem.name || cleanQ,
            thumbnail: movie?.thumbnail || '',
            streamUrl: hlsUrl,
            proxyUrl: `/api/video/hls?url=${encodeURIComponent(hlsUrl)}`,
          };
          detailCache.set(cacheKey, { expiresAt: Date.now() + 20 * 60 * 1000, data: payload });
          res.json(payload);
          return;
        }
      }

      // 3. Fast YouTube trailer videoId lookup so movies & retro/console games always get an instant muted preview
      let youtubeId = '';
      try {
        const ytRes = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${cleanDmBase} trailer`)}`,
          {
            signal: AbortSignal.timeout(2500),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }
        ).catch(() => null);
        if (ytRes && ytRes.ok) {
          const ytCards = extractYouTubeVideosFromHtml(await ytRes.text());
          const picked = ytCards.find((v) => isRelevantTitle(v.title)) || (!strict ? ytCards[0] : undefined);
          if (picked?.videoId) youtubeId = picked.videoId;
        }
      } catch {
        // ignore youtube miss
      }

      const miss = {
        ok: Boolean(youtubeId),
        kind: youtubeId ? ('youtube' as const) : null,
        source: youtubeId ? ('youtube' as const) : null,
        videoId: youtubeId,
        youtubeId,
        streamUrl: '',
        proxyUrl: '',
      };
      detailCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: miss });
      res.json(miss);
    } catch {
      res.json({ ok: false, kind: null, source: null, streamUrl: '', proxyUrl: '' });
    }
  });

  // Bulk System Artwork & Trailer Scraper (Settings -> Scrape Artwork by System)
  app.post('/api/artwork/scrape-batch', async (req, res) => {
    const rawGames = Array.isArray(req.body?.games) ? req.body.games : [];
    const games = rawGames
      .slice(0, 35)
      .map((g: { id?: unknown; title?: unknown; platform?: unknown }) => ({
        id: String(g?.id ?? '').trim(),
        title: String(g?.title ?? '').trim(),
        platform: String(g?.platform ?? '').trim(),
      }))
      .filter((g: { id: string; title: string }) => g.id && g.title);

    if (games.length === 0) {
      res.json({ results: [] });
      return;
    }

    const cleanGameQuery = (title: string) =>
      title
        .replace(/\s*\([^)]*\)/g, '')
        .replace(/\s*\[[^\]]*\]/g, '')
        .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch|Download|Free|USA|Europe|Japan|Disc\s*\d+)\b/gi, '')
        .replace(/\s*[-–:|]\s*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const scrapeSingleGame = async (g: { id: string; title: string; platform: string }) => {
      const cleaned = cleanGameQuery(g.title);
      let coverUrl = '';
      let backgroundUrl = '';
      let summary = '';
      let youtubeVideoId = '';

      try {
        const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
          `${cleaned} video game`
        )}&limit=1&namespace=0&format=json`;
        const srRes = await fetch(searchUrl, {
          signal: AbortSignal.timeout(3000),
          headers: { 'User-Agent': 'SkyLineOS3/1.0 (Handheld Pegasus Launcher)' },
        }).catch(() => null);
        let wikiTitle = cleaned;
        if (srRes && srRes.ok) {
          const srJson = (await srRes.json()) as [string, string[]];
          if (Array.isArray(srJson?.[1]) && srJson[1][0]) wikiTitle = srJson[1][0];
        }
        const sumRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle.replace(/\s+/g, '_'))}`,
          {
            signal: AbortSignal.timeout(3500),
            headers: { 'User-Agent': 'SkyLineOS3/1.0', Accept: 'application/json' },
          }
        ).catch(() => null);
        if (sumRes && sumRes.ok) {
          const wiki = (await sumRes.json()) as {
            extract?: string;
            originalimage?: { source?: string };
            thumbnail?: { source?: string };
          };
          summary = wiki.extract || '';
          const rawThumb = wiki.thumbnail?.source || '';
          const hiRes =
            wiki.originalimage?.source ||
            (rawThumb ? rawThumb.replace(/\/\d+px-/, '/800px-') : '');
          if (hiRes) {
            coverUrl = `/api/feeds/image?url=${encodeURIComponent(hiRes)}`;
            backgroundUrl = coverUrl;
          }
        }
      } catch {
        // ignore wiki error
      }

      try {
        const ytRes = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${cleaned} gameplay trailer`)}`,
          {
            signal: AbortSignal.timeout(3000),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }
        ).catch(() => null);
        if (ytRes && ytRes.ok) {
          const videos = extractYouTubeVideosFromHtml(await ytRes.text());
          const words = cleaned
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3);
          const match = videos.slice(0, 5).find((v) => {
            const tl = v.title.toLowerCase();
            const overlap = words.filter((w) => tl.includes(w)).length;
            return overlap >= (words.length <= 1 ? 1 : Math.ceil(words.length * 0.5));
          });
          if (match?.videoId) {
            youtubeVideoId = match.videoId;
          }
        }
      } catch {
        // ignore yt error
      }

      return { id: g.id, coverUrl, backgroundUrl, youtubeVideoId, summary };
    };

    const results: Array<{
      id: string;
      coverUrl: string;
      backgroundUrl: string;
      youtubeVideoId: string;
      summary: string;
    }> = [];
    for (let i = 0; i < games.length; i += 4) {
      const chunk = games.slice(i, i + 4);
      const settled = await Promise.all(chunk.map(scrapeSingleGame));
      results.push(...settled);
    }

    res.json({ results });
  });

  // Dedicated Videos / YouTube Feed & Search API (Dailymotion playable HLS + YouTube fallback, strictly separate from Movies/Series)
  app.get('/api/youtube/feed', async (req, res) => {
    const q = String(req.query.q ?? '').trim() || 'Nintendo Switch 2 gameplay trailers';
    const key = `ytfeed:v2:${q.toLowerCase()}`;
    const cached = listCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    try {
      const dmUrl = `https://api.dailymotion.com/videos?search=${encodeURIComponent(
        q
      )}&fields=id,title,thumbnail_720_url,thumbnail_url,duration,owner.screenname&limit=24&sort=relevance`;
      const [dmRes, ytRes] = await Promise.all([
        fetch(dmUrl, { signal: AbortSignal.timeout(4000) }).catch(() => null),
        fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
          signal: AbortSignal.timeout(3500),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        }).catch(() => null),
      ]);

      const dmItems: Array<{
        id: string;
        postId: number;
        slug: string;
        title: string;
        mediaType: 'youtube';
        sourceProvider: 'youtube';
        overview: string;
        posterUrl: string;
        backdropUrl: string;
        rawPosterUrl: string;
        rawBackdropUrl: string;
        genres: string[];
        runtime?: string;
        embedUrl: string;
        previewEmbedUrl: string;
        pageUrl: string;
        channel: string;
      }> = [];

      if (dmRes && dmRes.ok) {
        const dmJson = (await dmRes.json()) as {
          list?: Array<{
            id?: string;
            title?: string;
            thumbnail_720_url?: string;
            thumbnail_url?: string;
            duration?: number;
            'owner.screenname'?: string;
          }>;
        };
        const dmList = Array.isArray(dmJson.list) ? dmJson.list : [];
        dmList.forEach((v, idx) => {
          if (!v?.id || !v?.title) return;
          const thumb = v.thumbnail_720_url || v.thumbnail_url || '';
          const mins = v.duration ? `${Math.max(1, Math.round(v.duration / 60))} min` : undefined;
          const ch = v['owner.screenname'] || 'Dailymotion';
          dmItems.push({
            id: `dm-${v.id}-${idx}`,
            postId: idx + 1,
            slug: `dm:${v.id}`,
            title: v.title,
            mediaType: 'youtube',
            sourceProvider: 'youtube',
            overview: `${ch} · Playable HD Video Stream`,
            posterUrl: thumb ? `/api/feeds/image?url=${encodeURIComponent(thumb)}` : '',
            backdropUrl: thumb ? `/api/feeds/image?url=${encodeURIComponent(thumb)}` : '',
            rawPosterUrl: thumb,
            rawBackdropUrl: thumb,
            genres: ['Videos', ch],
            runtime: mins,
            embedUrl: `/api/video/resolve?dmId=${encodeURIComponent(v.id)}&q=${encodeURIComponent(v.title)}`,
            previewEmbedUrl: `/api/video/resolve?dmId=${encodeURIComponent(v.id)}&q=${encodeURIComponent(v.title)}`,
            pageUrl: `https://www.dailymotion.com/video/${v.id}`,
            channel: ch,
          });
        });
      }

      if (dmItems.length > 0) {
        const payload = { items: dmItems, source: 'live' as const };
        listCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, data: payload });
        res.json(payload);
        return;
      }

      if (ytRes && ytRes.ok) {
        const cards = extractYouTubeVideosFromHtml(await ytRes.text());
        if (cards.length > 0) {
          const items = cards.map((v, idx) => ({
            id: `yt-${v.videoId}-${idx}`,
            postId: idx + 1,
            slug: v.videoId,
            title: v.title,
            mediaType: 'youtube' as const,
            sourceProvider: 'youtube' as const,
            overview: `${v.channel} · Video Stream`,
            posterUrl: v.thumbnail,
            backdropUrl: v.thumbnail,
            rawPosterUrl: v.thumbnail,
            rawBackdropUrl: v.thumbnail,
            genres: ['Videos', v.channel],
            embedUrl: `/api/video/resolve?q=${encodeURIComponent(v.title)}`,
            previewEmbedUrl: `/api/video/resolve?q=${encodeURIComponent(v.title)}`,
            pageUrl: v.url,
            channel: v.channel,
          }));
          const payload = { items, source: 'live' as const };
          listCache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, data: payload });
          res.json(payload);
          return;
        }
      }
      throw new Error('No video results');
    } catch {
      const fallback = [
        {
          id: 'yt-fb-1',
          postId: 1,
          slug: '3pE23YTYEZM',
          title: 'Nintendo Switch 2 — Official Reveal Trailer',
          mediaType: 'youtube' as const,
          sourceProvider: 'youtube' as const,
          overview: 'Nintendo Official Channel · Hardware & First-Party Lineup',
          posterUrl: 'https://i.ytimg.com/vi/3pE23YTYEZM/hqdefault.jpg',
          backdropUrl: 'https://i.ytimg.com/vi/3pE23YTYEZM/hqdefault.jpg',
          rawPosterUrl: 'https://i.ytimg.com/vi/3pE23YTYEZM/hqdefault.jpg',
          rawBackdropUrl: 'https://i.ytimg.com/vi/3pE23YTYEZM/hqdefault.jpg',
          genres: ['Videos', 'Nintendo'],
          embedUrl: '/api/video/resolve?q=Nintendo%20Switch%202%20Reveal%20Trailer',
          previewEmbedUrl: '/api/video/resolve?q=Nintendo%20Switch%202%20Reveal%20Trailer',
          pageUrl: 'https://www.youtube.com/watch?v=3pE23YTYEZM',
          channel: 'Nintendo',
        },
        {
          id: 'yt-fb-2',
          postId: 2,
          slug: 'uHGShqcAHlQ',
          title: 'The Legend of Zelda: Tears of the Kingdom — Official Trailer',
          mediaType: 'youtube' as const,
          sourceProvider: 'youtube' as const,
          overview: 'Nintendo · Adventure Gameplay Showcase',
          posterUrl: 'https://i.ytimg.com/vi/uHGShqcAHlQ/hqdefault.jpg',
          backdropUrl: 'https://i.ytimg.com/vi/uHGShqcAHlQ/hqdefault.jpg',
          rawPosterUrl: 'https://i.ytimg.com/vi/uHGShqcAHlQ/hqdefault.jpg',
          rawBackdropUrl: 'https://i.ytimg.com/vi/uHGShqcAHlQ/hqdefault.jpg',
          genres: ['Videos', 'Nintendo'],
          embedUrl: '/api/video/resolve?q=Zelda%20Tears%20of%20the%20Kingdom%20Trailer',
          previewEmbedUrl: '/api/video/resolve?q=Zelda%20Tears%20of%20the%20Kingdom%20Trailer',
          pageUrl: 'https://www.youtube.com/watch?v=uHGShqcAHlQ',
          channel: 'Nintendo',
        },
      ];
      res.json({ items: fallback, source: 'fallback' });
    }
  });

  // Watched.cx Server-Side Session, Direct VOD, Logo Artwork, Anime & Live TV / Live Sports Integration
  const WATCHED_ORIGIN = 'https://watched.cx';
  const WATCHED_SIGNIN_ACTION = '4090b107065f1f58c9c1d493873ed4afc77cf46916';
  let watchedCookieHeader = '';
  let watchedCookieExpiresAt = 0;
  let watchedLoginInFlight: Promise<string> | null = null;
  let watchedAnimeMapCache: { expiresAt: number; map: Record<string, [number, number, number?, number?]> } | null = null;

  const isAllowedWatchedMediaHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    return (
      h === 'watched.cx' ||
      h.endsWith('.watched.cx') ||
      h === 'voltality.xyz' ||
      h.endsWith('.voltality.xyz')
    );
  };

  const loginWatchedWithCredentials = async (email: string, password: string): Promise<string> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) return '';
    const res = await fetch(`${WATCHED_ORIGIN}/signin`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
        Accept: 'text/x-component',
        'Content-Type': 'text/plain;charset=UTF-8',
        'Next-Action': WATCHED_SIGNIN_ACTION,
        Origin: WATCHED_ORIGIN,
        Referer: `${WATCHED_ORIGIN}/signin`,
      },
      body: JSON.stringify([{ email: cleanEmail, password, next: '/live' }]),
    });
    const rawSetCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : (res.headers.get('set-cookie') || '').split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
    const cookiePairs = rawSetCookies
      .map((c) => c.split(';')[0].trim())
      .filter((c) => c.includes('='));
    if (cookiePairs.length > 0) {
      watchedCookieHeader = cookiePairs.join('; ');
      watchedCookieExpiresAt = Date.now() + 25 * 60 * 1000;
      return watchedCookieHeader;
    }
    return '';
  };

  const getWatchedCookies = async (forceRefresh = false): Promise<string> => {
    if (!forceRefresh && watchedCookieHeader && watchedCookieExpiresAt > Date.now()) {
      return watchedCookieHeader;
    }
    const envEmail = String(process.env.WATCHED_EMAIL || '').trim();
    const envPassword = String(process.env.WATCHED_PASSWORD || '').trim();
    if (!envEmail || !envPassword) {
      return watchedCookieHeader || '';
    }
    if (!watchedLoginInFlight) {
      watchedLoginInFlight = loginWatchedWithCredentials(envEmail, envPassword)
        .catch(() => '')
        .finally(() => {
          watchedLoginInFlight = null;
        });
    }
    return watchedLoginInFlight;
  };

  const fetchWatchedAnimeMap = async (): Promise<Record<string, [number, number, number?, number?]>> => {
    if (watchedAnimeMapCache && watchedAnimeMapCache.expiresAt > Date.now()) {
      return watchedAnimeMapCache.map;
    }
    try {
      const r = await fetch(`${WATCHED_ORIGIN}/anime-map.json`, {
        signal: AbortSignal.timeout(7000),
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (r.ok) {
        const json = (await r.json()) as { map?: Record<string, [number, number, number?, number?]> };
        if (json?.map && typeof json.map === 'object') {
          watchedAnimeMapCache = { expiresAt: Date.now() + 12 * 60 * 60 * 1000, map: json.map };
          return json.map;
        }
      }
    } catch {
      // ignore timeout
    }
    return watchedAnimeMapCache?.map || {};
  };

  const fetchTmdbLogoUrl = async (tmdbId: number, mediaType: 'movies' | 'tvshows'): Promise<string> => {
    if (!tmdbId) return '';
    const cacheKey = `tmdb:logo:v2:${mediaType}:${tmdbId}`;
    const cached = detailCache.get(cacheKey) as CacheEntry<string> | undefined;
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    try {
      const ep = mediaType === 'tvshows' ? 'tv' : 'movie';
      const r = await fetch(
        `${MOVIEDECK_TMDB_API_BASE}/${ep}/${tmdbId}/images?api_key=${MOVIEDECK_TMDB_API_KEY}&include_image_language=en,es,null`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (r.ok) {
        const j = (await r.json()) as { logos?: Array<{ file_path?: string; iso_639_1?: string | null }> };
        const best = pickBestTmdbLogoUrl(j.logos);
        detailCache.set(cacheKey, { expiresAt: Date.now() + 6 * 60 * 60 * 1000, data: best });
        return best;
      }
    } catch {
      // ignore logo fetch failure
    }
    return '';
  };

  const fetchWatchedVodStreams = async (
    tmdbId: number,
    mediaType: 'movies' | 'tvshows',
    season = 1,
    episode = 1
  ): Promise<{ embeds: Array<{ url: string; server?: string; quality?: string; language?: string }>; logoUrl?: string }> => {
    if (!tmdbId) return { embeds: [] };
    const vodCacheKey = `watched:vod:v2:${tmdbId}:${mediaType}:${season}:${episode}`;
    const vodCached = detailCache.get(vodCacheKey) as
      | CacheEntry<{ embeds: Array<{ url: string; server?: string; quality?: string; language?: string }>; logoUrl?: string }>
      | undefined;
    if (vodCached && vodCached.expiresAt > Date.now()) {
      return vodCached.data;
    }
    let cookies = await getWatchedCookies();
    const vodType = mediaType === 'tvshows' ? 'tv' : 'movie';
    const browseUrl = `${WATCHED_ORIGIN}/browse/${vodType}/${tmdbId}`;
    const embeds: Array<{ url: string; server?: string; quality?: string; language?: string }> = [];
    let logoUrl = '';

    if (cookies) {
      let retriedAuth = false;
      for (const srv of ['jycdn']) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const r = await fetch(`${WATCHED_ORIGIN}/api/vod/server`, {
              method: 'POST',
              signal: AbortSignal.timeout(5500),
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
                Referer: browseUrl,
                Origin: WATCHED_ORIGIN,
                Cookie: cookies,
              },
              body: JSON.stringify(
                vodType === 'tv'
                  ? { tmdbId, mediaType: 'tv', season, episode, server: srv }
                  : { tmdbId, mediaType: 'movie', server: srv }
              ),
            });
            if (r.status === 429) break;
            if ((r.status === 401 || r.status === 403) && !retriedAuth) {
              retriedAuth = true;
              const refreshed = await getWatchedCookies(true);
              if (refreshed) {
                cookies = refreshed;
                continue;
              }
              break;
            }
            if (!r.ok) break;
            const j = (await r.json()) as {
              url?: string;
              stream?: {
                url?: string;
                sources?: Array<{ url?: string; quality?: string; label?: string }>;
                type?: string;
              };
            };
            const streamType = String(j?.stream?.type || '').toLowerCase();
            const srcs = Array.isArray(j?.stream?.sources) ? [...j.stream!.sources] : [];
            const fallbackSingleUrl = j?.stream?.url || j?.url;
            if (srcs.length === 0 && typeof fallbackSingleUrl === 'string' && fallbackSingleUrl) {
              srcs.push({ url: fallbackSingleUrl, quality: 'HD', label: 'Direct' });
            }
            for (const s of srcs) {
              if (!s?.url || !isSafeExternalHttpUrl(s.url)) continue;
              const isExplicitHls = /\.m3u8(\?|$)/i.test(s.url) || streamType === 'hls';
              const isLikelyMp4 =
                !isExplicitHls &&
                (streamType === 'mp4' ||
                  /\.(mp4|m4v|webm)(\?|$)/i.test(s.url) ||
                  /voltality\.xyz/i.test(s.url));
              const proxyUrl = isLikelyMp4
                ? `/api/watched/hls?kind=mp4&url=${encodeURIComponent(s.url)}`
                : `/api/watched/hls?url=${encodeURIComponent(s.url)}`;
              embeds.push({
                url: proxyUrl,
                server: `Watched ${srv.toUpperCase()}`,
                quality: s.quality || s.label || 'HD',
                language: 'Direct',
              });
            }
            break;
          } catch {
            break;
          }
        }
        if (embeds.length > 0) break;
      }
    }

    try {
      const pageRes = await fetch(browseUrl, {
        signal: AbortSignal.timeout(3500),
        headers: {
          RSC: '1',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          ...(cookies ? { Cookie: cookies } : {}),
        },
      }).catch(() => null);
      if (pageRes && pageRes.ok) {
        const meta = parseWatchedVodMetaFromHtmlOrRsc(await pageRes.text(), tmdbId, mediaType);
        if (meta.logoUrl) logoUrl = meta.logoUrl;
      }
    } catch {
      // fallback to TMDB images
    }

    if (!logoUrl) {
      logoUrl = await fetchTmdbLogoUrl(tmdbId, mediaType);
    }

    const outVod = { embeds, logoUrl };
    if (embeds.length > 0) {
      detailCache.set(vodCacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: outVod });
    }
    return outVod;
  };

  const WATCHED_MOVIES_ACTION = '60ef5dd8ba72273e8c1b086d5d2a9a0fdea240bfd9';
  const WATCHED_SHOWS_ACTION = '605ba4e9a7897e310208b21a82796da7e6205c9d10';

  const buildWatchedRouterStateTree = (routeSegment: 'movies' | 'shows') =>
    encodeURIComponent(
      JSON.stringify([
        '',
        {
          children: [
            '(app)',
            {
              children: [
                routeSegment,
                { children: ['__PAGE__', {}, null, null] },
                null,
                null,
              ],
            },
            null,
            null,
          ],
        },
        null,
        null,
        true,
      ])
    );

  const fetchWatchedDiscoverCatalog = async (
    mediaType: 'movies' | 'tvshows',
    targetPg: number,
    tmdbGenreId?: number
  ): Promise<LaMovieMediaItem[]> => {
    const cacheKey = `watched:discover:v2:${mediaType}:${targetPg}:${tmdbGenreId || 'all'}`;
    const cached = listCache.get(cacheKey) as CacheEntry<LaMovieMediaItem[]> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const cookies = await getWatchedCookies();
    const isTv = mediaType === 'tvshows';
    const routeSegment = isTv ? 'shows' : 'movies';
    const endpoint = `${WATCHED_ORIGIN}/${routeSegment}`;
    const actionId = isTv ? WATCHED_SHOWS_ACTION : WATCHED_MOVIES_ACTION;
    const filterObj: Record<string, unknown> = { sortBy: 'popularity.desc' };
    if (tmdbGenreId) filterObj.withGenres = tmdbGenreId;

    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36';

    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(9000),
        headers: {
          'User-Agent': ua,
          Accept: 'text/x-component',
          'Content-Type': 'text/plain;charset=UTF-8',
          'Next-Action': actionId,
          'Next-Router-State-Tree': buildWatchedRouterStateTree(routeSegment),
          RSC: '1',
          Origin: WATCHED_ORIGIN,
          Referer: endpoint,
          ...(cookies ? { Cookie: cookies } : {}),
        },
        body: JSON.stringify([filterObj, targetPg]),
      });
      if (r.ok) {
        const text = await r.text();
        const items = extractWatchedDiscoverItems(text, mediaType);
        if (items.length > 0) {
          listCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: items });
          return items;
        }
      }
    } catch {
      // Try GET RSC initialPage fallback for page 1 below
    }

    if (targetPg === 1 && !tmdbGenreId) {
      try {
        const rGet = await fetch(endpoint, {
          signal: AbortSignal.timeout(9000),
          headers: {
            'User-Agent': ua,
            Accept: 'text/x-component, text/html, */*',
            RSC: '1',
            Referer: endpoint,
            ...(cookies ? { Cookie: cookies } : {}),
          },
        });
        if (rGet.ok) {
          const textGet = await rGet.text();
          const itemsGet = extractWatchedDiscoverItems(textGet, mediaType);
          if (itemsGet.length > 0) {
            listCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: itemsGet });
            return itemsGet;
          }
        }
      } catch {
        // Ignore fallback error
      }
    }

    return [];
  };

  const fetchWatchedTmdbAnimeCatalog = async (targetPg: number): Promise<LaMovieMediaItem[]> => {
    const cacheKey = `watched:tmdb:anime:v1:${targetPg}`;
    const cached = listCache.get(cacheKey) as CacheEntry<LaMovieMediaItem[]> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const sp = new URLSearchParams();
    sp.set('api_key', MOVIEDECK_TMDB_API_KEY);
    sp.set('language', 'en-US');
    sp.set('sort_by', 'popularity.desc');
    sp.set('page', String(targetPg));
    sp.set('with_genres', '16');
    sp.set('with_original_language', 'ja');
    sp.set('vote_count.gte', '30');

    try {
      const r = await fetch(`${MOVIEDECK_TMDB_API_BASE}/discover/tv?${sp.toString()}`, {
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Referer: `${WATCHED_ORIGIN}/`,
          Accept: 'application/json',
        },
      });
      if (!r.ok) return [];
      const json = (await r.json()) as { results?: unknown[] };
      const raw = Array.isArray(json.results) ? json.results : [];
      const mapped = parseMovieDeckTmdbItems(raw as never[], 'tvshows').map((it) => ({
        ...it,
        isAnime: true,
        sourceProvider: 'watched' as const,
        sourceLabel: 'Watched.cx',
        sourceLabels: ['Watched.cx'],
        genres: Array.from(new Set(['Anime', ...it.genres])).slice(0, 3),
        channel: 'Watched.cx',
      }));
      if (mapped.length > 0) {
        listCache.set(cacheKey, { expiresAt: Date.now() + 12 * 60 * 1000, data: mapped });
      }
      return mapped;
    } catch {
      return [];
    }
  };

  const fetchWatchedAnimeCatalog = async (opts: {
    page: number;
    pageSize: number;
    genre: string;
    q: string;
  }) => {
    const cleanGenre = opts.genre && opts.genre.toLowerCase() !== 'all' ? opts.genre.trim() : '';
    const cleanQ = opts.q.trim();
    const cacheKey = `watched:anime:v4:${opts.page}:${opts.pageSize}:${cleanGenre.toLowerCase()}:${cleanQ.toLowerCase()}`;
    const cached = listCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as {
        items: LaMovieMediaItem[];
        totalCount: number;
        totalPages: number;
        page: number;
        hasMore: boolean;
        genres: typeof ANIME_GENRE_FILTERS;
        source: 'live' | 'fallback';
      };
    }

    const rscPromise =
      opts.page === 1 && !cleanGenre && !cleanQ
        ? fetch(`${WATCHED_ORIGIN}/anime`, {
            signal: AbortSignal.timeout(4500),
            headers: {
              RSC: '1',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
            },
          })
            .then((r) => (r.ok ? r.text() : ''))
            .catch(() => '')
        : Promise.resolve('');

    const tmdbAnimePromise = !cleanQ
      ? fetchWatchedTmdbAnimeCatalog(opts.page).catch(() => [])
      : Promise.resolve([] as LaMovieMediaItem[]);

    const uniqueStreamPromise = cleanQ
      ? searchUniqueStream(cleanQ).catch(() => [] as LaMovieMediaItem[])
      : opts.page === 1
        ? Promise.all([
            fetchUniqueStreamCatalog('popular').catch(() => []),
            fetchUniqueStreamCatalog('trending').catch(() => []),
            fetchUniqueStreamCatalog('movies').catch(() => []),
          ]).then(([pop, tr, mov]) => {
            const seen = new Set<string>();
            const merged: LaMovieMediaItem[] = [];
            for (const x of [...pop, ...tr, ...mov]) {
              if (!seen.has(x.id)) {
                seen.add(x.id);
                merged.push(x);
              }
            }
            return merged;
          })
        : Promise.resolve([] as LaMovieMediaItem[]);

    const gqlQuery = `
      query ($page: Int, $perPage: Int, $genre: String, $search: String) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { total currentPage lastPage hasNextPage }
          media(type: ANIME, isAdult: false, sort: POPULARITY_DESC, genre: $genre, search: $search) {
            id
            title { english romaji native }
            format
            episodes
            seasonYear
            averageScore
            genres
            description(asHtml: false)
            coverImage { extraLarge large }
            bannerImage
          }
        }
      }
    `;

    const [gqlRes, rscText, tmdbAnimeRaw, uniqueItemsRaw] = await Promise.all([
      fetch('https://graphql.anilist.co', {
        method: 'POST',
        signal: AbortSignal.timeout(4500),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: gqlQuery,
          variables: {
            page: opts.page,
            perPage: opts.pageSize,
            genre: cleanGenre || undefined,
            search: cleanQ || undefined,
          },
        }),
      }).catch(() => null),
      rscPromise,
      tmdbAnimePromise,
      uniqueStreamPromise,
    ]);

    const rscItems = rscText ? extractWatchedAnimeRows(rscText) : [];
    const tmdbAnime = cleanGenre
      ? tmdbAnimeRaw.filter((it) =>
          it.genres.some((g) => g.toLowerCase().includes(cleanGenre.toLowerCase()))
        )
      : tmdbAnimeRaw;
    const uniqueItems = cleanGenre
      ? uniqueItemsRaw.filter((it) =>
          it.genres.some((g) => g.toLowerCase().includes(cleanGenre.toLowerCase()))
        )
      : uniqueItemsRaw;

    let gqlItems: LaMovieMediaItem[] = [];
    let totalCount = rscItems.length + uniqueItems.length;
    let totalPages = 1;
    let hasMore = false;

    if (gqlRes && gqlRes.ok) {
      const json = (await gqlRes.json()) as {
        data?: {
          Page?: {
            pageInfo?: { total?: number; currentPage?: number; lastPage?: number; hasNextPage?: boolean };
            media?: AniListMediaNode[];
          };
        };
      };
      const pageData = json?.data?.Page;
      const media = Array.isArray(pageData?.media) ? pageData!.media! : [];
      gqlItems = media.map(mapAniListNodeToMediaItem);
      totalCount = Number(pageData?.pageInfo?.total || gqlItems.length);
      totalPages = Math.max(1, Number(pageData?.pageInfo?.lastPage || 1));
      hasMore = Boolean(pageData?.pageInfo?.hasNextPage);
    }

    const watchedPool =
      opts.page === 1 && !cleanGenre && !cleanQ
        ? [...uniqueItems, ...rscItems, ...gqlItems]
        : [...uniqueItems, ...gqlItems];
    const combined =
      tmdbAnime.length > 0
        ? mergeAndDedupeMediaCatalog(watchedPool, tmdbAnime)
        : mergeAndDedupeMediaCatalog(watchedPool, []);

    const outItems = combined.slice(0, opts.pageSize);
    const payload = {
      items: outItems,
      totalCount: Math.max(totalCount, outItems.length),
      totalPages,
      page: opts.page,
      hasMore: hasMore || tmdbAnime.length > 0,
      genres: ANIME_GENRE_FILTERS,
      source: outItems.length > 0 ? ('live' as const) : ('fallback' as const),
    };
    if (outItems.length > 0) {
      listCache.set(cacheKey, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
    }
    return payload;
  };

  app.get('/api/watched/auth', async (_req, res) => {
    const cookies = await getWatchedCookies();
    res.json({
      authenticated: Boolean(cookies),
      hasEnvCredentials: Boolean(process.env.WATCHED_EMAIL && process.env.WATCHED_PASSWORD),
    });
  });

  app.post('/api/watched/auth', async (req, res) => {
    const body = (req.body || {}) as { email?: unknown; password?: unknown };
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    if (!email || !password) {
      res.status(400).json({ ok: false, error: 'Email and password are required.' });
      return;
    }
    try {
      const cookies = await loginWatchedWithCredentials(email, password);
      if (!cookies) {
        res.status(401).json({ ok: false, error: 'Invalid credentials or sign-in rejected.' });
        return;
      }
      // Clear cached live payload so new session cookies take effect immediately
      for (const k of Array.from(listCache.keys())) {
        if (k.startsWith('watched:live:')) listCache.delete(k);
      }
      res.json({ ok: true, authenticated: true });
    } catch {
      res.status(502).json({ ok: false, error: 'Could not reach watched.cx sign-in.' });
    }
  });

  app.get('/api/watched/anime', async (req, res) => {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.max(1, Math.min(48, Number(req.query.limit ?? req.query.pageSize ?? 16) || 16));
    const genre = String(req.query.genre ?? 'all').trim();
    const q = String(req.query.q ?? '').trim();
    try {
      const payload = await fetchWatchedAnimeCatalog({ page, pageSize, genre, q });
      res.json(payload);
    } catch {
      res.json({ items: [], totalCount: 0, totalPages: 1, page, hasMore: false, genres: ANIME_GENRE_FILTERS, source: 'fallback' });
    }
  });

  // Subtitle VTT / SRT -> WebVTT Proxy Endpoint for CC Subtitles (Off -> English -> Spanish -> Off)
  app.get('/api/feeds/subtitle', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).end();
      return;
    }
    try {
      const upstream = await fetch(rawUrl, {
        signal: AbortSignal.timeout(7000),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Referer: rawUrl.includes('fli.cx') ? 'https://fli.cx/' : 'https://sub.vdrk.site/',
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const txt = await upstream.text();
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(convertSrtToVtt(txt));
    } catch {
      res.status(502).end();
    }
  });

  interface LiveEpgProgram {
    programTitle: string;
    programDescription: string;
    timeRange: string;
    posterUrl: string;
  }

  const normalizeEpgChannelKey = (raw: string): string =>
    raw
      .toLowerCase()
      .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      .replace(/\b(hd|fhd|uhd|4k|sd|us|usa|uk|ca|mx|es|latam|east|west|pacific|network|channel|tv|live|stream)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const stripHtmlTags = (raw: string): string =>
    raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const fetchTvmazeScheduleIndex = async (): Promise<Map<string, LiveEpgProgram>> => {
    const cacheKey = 'epg:tvmaze:us:v1';
    const cached = listCache.get(cacheKey) as CacheEntry<Array<[string, LiveEpgProgram]>> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return new Map(cached.data);
    }

    const out = new Map<string, LiveEpgProgram>();
    const todayIso = new Date().toISOString().slice(0, 10);
    const urls = [
      `https://api.tvmaze.com/schedule?country=US&date=${todayIso}`,
      `https://api.tvmaze.com/schedule/web?country=US&date=${todayIso}`,
    ];
    const responses = await Promise.all(
      urls.map((u) =>
        fetch(u, {
          signal: AbortSignal.timeout(6000),
          headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        })
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => [])
      )
    );

    const nowMs = Date.now();
    interface TvMazeEntry {
      name?: string;
      airstamp?: string;
      airtime?: string;
      runtime?: number;
      summary?: string;
      show?: {
        name?: string;
        summary?: string;
        image?: { original?: string; medium?: string };
        network?: { name?: string };
        webChannel?: { name?: string };
      };
      _embedded?: {
        show?: {
          name?: string;
          summary?: string;
          image?: { original?: string; medium?: string };
          network?: { name?: string };
          webChannel?: { name?: string };
        };
      };
    }

    const allEntries: Array<{ entry: TvMazeEntry; diffMs: number }> = [];
    for (const arr of responses) {
      if (!Array.isArray(arr)) continue;
      for (const item of arr as TvMazeEntry[]) {
        const showObj = item?.show || item?._embedded?.show;
        const netName = showObj?.network?.name || showObj?.webChannel?.name || '';
        if (!netName || !showObj?.name) continue;
        const startMs = item.airstamp ? Date.parse(item.airstamp) : NaN;
        const durMs = Math.max(20, Number(item.runtime || 30)) * 60_000;
        let diffMs = 6 * 3600_000;
        if (Number.isFinite(startMs)) {
          if (nowMs >= startMs && nowMs <= startMs + durMs) {
            diffMs = 0; // Currently airing!
          } else {
            diffMs = Math.abs(startMs - nowMs) + (startMs > nowMs ? 300_000 : 1_200_000);
          }
        }
        allEntries.push({ entry: item, diffMs });
      }
    }

    allEntries.sort((a, b) => a.diffMs - b.diffMs);
    for (const { entry } of allEntries) {
      const showObj = entry.show || entry._embedded?.show;
      if (!showObj?.name) continue;
      const netRaw = showObj.network?.name || showObj.webChannel?.name || '';
      const netKey = normalizeEpgChannelKey(netRaw);
      const compactKey = netKey.replace(/\s+/g, '');
      if (!netKey || out.has(netKey)) continue;

      const posterUrl = showObj.image?.original || showObj.image?.medium || '';
      const epTitle = entry.name && entry.name !== showObj.name ? ` — ${entry.name}` : '';
      const program: LiveEpgProgram = {
        programTitle: `${showObj.name}${epTitle}`,
        programDescription: stripHtmlTags(entry.summary || showObj.summary || '').slice(0, 220),
        timeRange: entry.airtime ? `${entry.airtime}${entry.runtime ? ` (${entry.runtime}m)` : ''}` : 'LIVE NOW',
        posterUrl,
      };
      out.set(netKey, program);
      if (compactKey && !out.has(compactKey)) out.set(compactKey, program);
    }

    if (out.size > 0) {
      listCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        data: Array.from(out.entries()),
      });
    }
    return out;
  };

  const matchTvmazeProgramForChannel = (
    channelTitle: string,
    index: Map<string, LiveEpgProgram>
  ): LiveEpgProgram | null => {
    const clean = normalizeEpgChannelKey(channelTitle);
    const compact = clean.replace(/\s+/g, '');
    if (!clean) return null;
    if (index.has(clean)) return index.get(clean)!;
    if (index.has(compact)) return index.get(compact)!;
    for (const [k, v] of index.entries()) {
      if (k.length >= 3 && (clean.includes(k) || compact.includes(k.replace(/\s+/g, '')))) {
        return v;
      }
    }
    return null;
  };

  const lookupTmdbProgramArtwork = async (programTitle: string): Promise<{ posterUrl: string; overview: string }> => {
    const cleanQ = programTitle
      .replace(/\s*[-—:]\s*.*$/, '')
      .replace(/\[[^\]]*\]|\([^)]*\)/g, '')
      .trim();
    if (!cleanQ || cleanQ.length < 2) return { posterUrl: '', overview: '' };
    const cacheKey = `epg:tmdb:v1:${cleanQ.toLowerCase()}`;
    const cached = detailCache.get(cacheKey) as CacheEntry<{ posterUrl: string; overview: string }> | undefined;
    if (cached && cached.expiresAt > Date.now()) return cached.data;

    try {
      const r = await fetch(
        `${MOVIEDECK_TMDB_API_BASE}/search/multi?api_key=${MOVIEDECK_TMDB_API_KEY}&query=${encodeURIComponent(cleanQ)}&include_adult=false`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (r.ok) {
        const j = (await r.json()) as {
          results?: Array<{ backdrop_path?: string | null; poster_path?: string | null; overview?: string }>;
        };
        const hit = (j.results || []).find((x) => x.backdrop_path || x.poster_path);
        const out = {
          posterUrl: hit?.backdrop_path
            ? `${TMDB_BACKDROP_BASE}${hit.backdrop_path}`
            : hit?.poster_path
              ? `https://image.tmdb.org/t/p/w780${hit.poster_path}`
              : '',
          overview: String(hit?.overview || '').slice(0, 220),
        };
        detailCache.set(cacheKey, { expiresAt: Date.now() + 6 * 60 * 60 * 1000, data: out });
        return out;
      }
    } catch {
      // ignore timeout
    }
    return { posterUrl: '', overview: '' };
  };

  app.get('/api/watched/epg', async (req, res) => {
    const channelTitle = String(req.query.title ?? '').trim();
    const epgHint = String(req.query.epgTitle ?? '').trim();
    if (!channelTitle && !epgHint) {
      res.status(400).json({ ok: false, error: 'Missing channel title' });
      return;
    }

    try {
      const epgIndex = await fetchTvmazeScheduleIndex().catch(() => new Map<string, LiveEpgProgram>());
      const tvmazeMatch = channelTitle ? matchTvmazeProgramForChannel(channelTitle, epgIndex) : null;
      const resolvedTitle = epgHint || tvmazeMatch?.programTitle || '';
      let posterUrl = tvmazeMatch?.posterUrl || '';
      let programDescription = tvmazeMatch?.programDescription || '';
      const timeRange = tvmazeMatch?.timeRange || (resolvedTitle ? 'LIVE NOW' : '');

      if ((!posterUrl || epgHint) && resolvedTitle && !/\b(?:vs|at)\b/i.test(resolvedTitle)) {
        const tmdbArt = await lookupTmdbProgramArtwork(resolvedTitle);
        if (tmdbArt.posterUrl) posterUrl = tmdbArt.posterUrl;
        if (!programDescription && tmdbArt.overview) programDescription = tmdbArt.overview;
      }

      res.json({
        ok: true,
        channelTitle,
        programTitle: resolvedTitle,
        programDescription,
        timeRange,
        posterUrl,
      });
    } catch {
      res.json({
        ok: false,
        channelTitle,
        programTitle: epgHint,
        programDescription: '',
        timeRange: '',
        posterUrl: '',
      });
    }
  });

  app.get('/api/watched/famelack/countries', async (_req, res) => {
    const cacheKey = 'famelack:countries:v2';
    const cached = listCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    const [iptvCountries, famelackCountries] = await Promise.all([
      fetchIptvWebCountries().catch(() => []),
      fetchFamelackCountries().catch(() => []),
    ]);
    const mergedMap = new Map<string, { code: string; country: string; capital?: string; timeZone?: string; channelCount: number }>();
    for (const c of iptvCountries) {
      mergedMap.set(c.code.toUpperCase(), c);
    }
    for (const fc of famelackCountries) {
      const k = fc.code.toUpperCase();
      const existing = mergedMap.get(k);
      if (existing) {
        mergedMap.set(k, { ...fc, channelCount: existing.channelCount + fc.channelCount });
      } else {
        mergedMap.set(k, fc);
      }
    }
    const countries = sortCountriesPuertoRicoFirst(Array.from(mergedMap.values()));
    const payload = { countries, totalCount: countries.length };
    if (countries.length > 0) {
      listCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: payload });
    }
    res.json(payload);
  });

  app.get('/api/watched/famelack/channels', async (req, res) => {
    const code = String(req.query.code ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const countryName = String(req.query.country ?? '').trim();
    if (!code) {
      res.status(400).json({ items: [], totalCount: 0, error: 'Missing country code' });
      return;
    }
    const cacheKey = `famelack:channels:v2:${code}`;
    const cached = listCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }
    const [iptvWebChs, rawChannels, epgIndex] = await Promise.all([
      fetchIptvWebCountryChannels(code, countryName).catch(() => []),
      fetchFamelackCountryChannels(code, countryName).catch(() => []),
      fetchTvmazeScheduleIndex().catch(() => new Map<string, LiveEpgProgram>()),
    ]);
    const combinedRaw: LiveTvChannelItem[] = [];
    const seenTitle = new Set<string>();
    for (const ch of [...iptvWebChs, ...rawChannels]) {
      const k = ch.title.toLowerCase();
      if (seenTitle.has(k) || DEAD_LIVE_URL_SET.has(ch.streamUrl)) continue;
      seenTitle.add(k);
      combinedRaw.push({
        ...ch,
        sourceProvider: ch.sourceProvider || 'famelack',
        sourceLabel: ch.sourceLabel || (ch.countryName ? `Famelack (${ch.countryName})` : 'Famelack IPTV'),
      });
    }
    const items = combinedRaw.map((ch) => {
      const matchedEpg = matchTvmazeProgramForChannel(ch.title, epgIndex);
      if (!matchedEpg) return ch;
      return {
        ...ch,
        epgTitle: ch.epgTitle || matchedEpg.programTitle,
        epgDescription: matchedEpg.programDescription,
        epgTimeRange: matchedEpg.timeRange,
        epgPosterUrl: matchedEpg.posterUrl || ch.backdropUrl || ch.logoUrl,
      };
    });
    const payload = { items, totalCount: items.length, countryCode: code };
    if (items.length > 0) {
      listCache.set(cacheKey, { expiresAt: Date.now() + 2 * 60 * 1000, data: payload });
    }
    res.json(payload);
  });

  let liveCatalogRefreshPromise: Promise<ReturnType<typeof buildWatchedLiveCatalog>> | null = null;
  const LIVE_CATALOG_CACHE_KEY = 'watched:live:catalog:v8';
  const LIVE_CATALOG_STALE_KEY = 'watched:live:stale:v8';

  const buildMergedLiveCatalog = async (fastOnly = false): Promise<{ items: ReturnType<typeof buildWatchedLiveCatalog>; needsAuth: boolean }> => {
    let cookies = await getWatchedCookies();
    const fetchLiveRsc = async (cookieStr: string) =>
      fetch(`${WATCHED_ORIGIN}/live`, {
        signal: AbortSignal.timeout(fastOnly ? 2600 : 4200),
        headers: {
          RSC: '1',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Accept: 'text/x-component, text/html, */*',
          ...(cookieStr ? { Cookie: cookieStr } : {}),
        },
      });

    const famelackCountriesToWarm = [
      { code: 'pr', name: 'Puerto Rico' },
      { code: 'us', name: 'United States' },
      { code: 'uk', name: 'United Kingdom' },
      { code: 'es', name: 'Spain' },
      { code: 'mx', name: 'Mexico' },
    ];

    const withSoftCap = <T>(p: Promise<T>, fallback: T, ms: number): Promise<T> =>
      Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

    const [daddyChannels, iptvPrChannels, rscRes, publicIptv, famelackGroups, epgIndex] = await Promise.all([
      withSoftCap(fetchDaddyLiveCatalog(), [] as LiveTvChannelItem[], fastOnly ? 2600 : 4500),
      withSoftCap(fetchIptvWebCountryChannels('PR', 'Puerto Rico'), [] as LiveTvChannelItem[], fastOnly ? 2600 : 4500),
      withSoftCap(fetchLiveRsc(cookies), null, fastOnly ? 2600 : 4200),
      fastOnly ? Promise.resolve([] as LiveTvChannelItem[]) : fetchPublicLiveTvChannels().catch(() => []),
      fastOnly
        ? Promise.resolve([] as LiveTvChannelItem[][])
        : Promise.all(
            famelackCountriesToWarm.map((c) => fetchFamelackCountryChannels(c.code, c.name).catch(() => []))
          ),
      fastOnly
        ? Promise.resolve(new Map<string, LiveEpgProgram>())
        : fetchTvmazeScheduleIndex().catch(() => new Map<string, LiveEpgProgram>()),
    ]);

    let r = rscRes;
    let rscText = r && r.ok ? await r.text() : '';
    if (!fastOnly && !rscText.includes('"leases":') && process.env.WATCHED_EMAIL && process.env.WATCHED_PASSWORD) {
      cookies = await getWatchedCookies(true);
      r = await fetchLiveRsc(cookies).catch(() => null);
      rscText = r && r.ok ? await r.text() : '';
    }

    const featured = extractJsonArrayAfterMarker<WatchedRscFeaturedItem[]>(rscText, '"featured":') || [];
    const schedule = extractJsonArrayAfterMarker<WatchedRscScheduleEntry[]>(rscText, '"schedule":') || [];
    const leases = (extractJsonObjectAfterMarker<Record<string, WatchedLeaseEntry>>(rscText, '"leases":') || {}) as Record<
      string,
      WatchedLeaseEntry
    >;
    const nowPlaying = (extractJsonObjectAfterMarker<Record<string, { title?: string; subtitle?: string }>>(
      rscText,
      '"nowPlaying":'
    ) || {}) as Record<string, { title?: string; subtitle?: string }>;

    const watchedItems = buildWatchedLiveCatalog({ featured, schedule, leases, nowPlaying }).map((ch) => ({
      ...ch,
      sourceProvider: ch.sourceProvider || 'watched',
      sourceLabel: ch.sourceLabel || 'Watched.cx Live',
    }));
    const famelackMerged = famelackGroups.flat().map((ch) => ({
      ...ch,
      sourceProvider: ch.sourceProvider || 'famelack',
      sourceLabel: ch.sourceLabel || 'Famelack IPTV',
    }));
    const publicLabeled = publicIptv.map((ch) => ({
      ...ch,
      sourceProvider: ch.sourceProvider || 'iptvorg',
      sourceLabel: ch.sourceLabel || 'IPTV-Org US & ES',
    }));

    const seenTitles = new Set<string>();
    const dedupedAll: LiveTvChannelItem[] = [];
    for (const ch of [...daddyChannels, ...iptvPrChannels, ...watchedItems, ...famelackMerged, ...publicLabeled]) {
      if (DEAD_LIVE_URL_SET.has(ch.streamUrl)) continue;
      const k = `${ch.sourceProvider || 'tv'}:${ch.title.toLowerCase()}`;
      if (seenTitles.has(k)) continue;
      seenTitles.add(k);
      dedupedAll.push(ch);
    }
    const mergedItems = dedupedAll.map((ch) => {
      const matchedEpg = epgIndex.size > 0 ? matchTvmazeProgramForChannel(ch.title, epgIndex) : null;
      if (!matchedEpg) return ch;
      return {
        ...ch,
        epgTitle: ch.epgTitle || matchedEpg.programTitle,
        epgDescription: matchedEpg.programDescription,
        epgTimeRange: matchedEpg.timeRange,
        epgPosterUrl: matchedEpg.posterUrl || ch.backdropUrl || ch.logoUrl,
      };
    });

    const sorted = sortLiveTvChannels(mergedItems);
    if (sorted.length > 0) {
      listCache.set(LIVE_CATALOG_CACHE_KEY, { expiresAt: Date.now() + 90 * 1000, data: sorted });
      listCache.set(LIVE_CATALOG_STALE_KEY, { expiresAt: Date.now() + 20 * 60 * 1000, data: sorted });
    }
    return { items: sorted, needsAuth: sorted.length === 0 && !cookies };
  };

  const triggerLiveCatalogBackgroundRefresh = () => {
    if (liveCatalogRefreshPromise) return liveCatalogRefreshPromise;
    liveCatalogRefreshPromise = buildMergedLiveCatalog(false)
      .then((resData) => resData.items)
      .catch(() => [] as ReturnType<typeof buildWatchedLiveCatalog>)
      .finally(() => {
        liveCatalogRefreshPromise = null;
      });
    return liveCatalogRefreshPromise;
  };

  app.get('/api/watched/live', async (req, res) => {
    const genre = String(req.query.genre ?? 'all').trim();
    const sourceFilter = String(req.query.source ?? '').trim().toLowerCase();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const forceRefresh = req.query.refresh === '1';

    let allItems: ReturnType<typeof buildWatchedLiveCatalog> = [];
    let needsAuth = false;

    const fresh = !forceRefresh
      ? (listCache.get(LIVE_CATALOG_CACHE_KEY) as CacheEntry<typeof allItems> | undefined)
      : undefined;
    const stale = !forceRefresh
      ? (listCache.get(LIVE_CATALOG_STALE_KEY) as CacheEntry<typeof allItems> | undefined)
      : undefined;

    if (fresh && fresh.expiresAt > Date.now() && fresh.data.length > 0) {
      allItems = fresh.data;
    } else if (stale && stale.expiresAt > Date.now() && stale.data.length > 0) {
      // Stale-while-revalidate: instant response (<5ms), refresh full pool silently in background
      allItems = stale.data;
      void triggerLiveCatalogBackgroundRefresh();
    } else {
      // Cold cache: fetch fast first-batch immediately (~1-2.6s max), warm heavy M3U/EPG/Famelack asynchronously
      const fastRes = await buildMergedLiveCatalog(true);
      allItems = fastRes.items;
      needsAuth = fastRes.needsAuth;
      if (!forceRefresh) {
        void triggerLiveCatalogBackgroundRefresh();
      } else if (allItems.length === 0) {
        const fullItems = await triggerLiveCatalogBackgroundRefresh();
        allItems = fullItems;
      }
    }

    let filtered = allItems;
    if (sourceFilter && sourceFilter !== 'all') {
      filtered = filtered.filter((ch) => String(ch.sourceProvider || '').toLowerCase() === sourceFilter);
    }
    if (
      genre &&
      genre.toLowerCase() !== 'all' &&
      genre.toLowerCase() !== 'favorites' &&
      genre.toLowerCase() !== 'countries' &&
      genre.toLowerCase() !== 'sources'
    ) {
      const gLow = genre.toLowerCase();
      if (gLow === 'ppv') {
        filtered = filtered.filter((ch) => isPpvLiveChannel(ch));
      } else if (gLow === 'popular') {
        filtered = filtered.filter((ch) => isPopularLiveChannel(ch));
      } else {
        filtered = filtered.filter((ch) => ch.genre.toLowerCase() === gLow);
      }
    }
    if (q) {
      filtered = filtered.filter(
        (ch) =>
          ch.title.toLowerCase().includes(q) ||
          (ch.subtitle || '').toLowerCase().includes(q) ||
          (ch.countryName || '').toLowerCase().includes(q) ||
          (ch.sourceLabel || '').toLowerCase().includes(q) ||
          (ch.epgTitle || '').toLowerCase().includes(q) ||
          ch.genre.toLowerCase().includes(q) ||
          (ch.league || '').toLowerCase().includes(q)
      );
    }

    res.json({
      items: filtered,
      totalCount: filtered.length,
      genres: LIVE_TV_GENRES,
      needsAuth,
      source: allItems.length > 0 ? 'live' : needsAuth ? 'auth-required' : 'empty',
    });
  });

  // On-demand HLS proxy resolvers for DaddyLive (thedaddy.li) & IPTV-Web (iptv-web.app)
  const streamResolvedHlsPlaylist = async (
    targetUrl: string,
    referer: string,
    req: express.Request,
    res: express.Response
  ) => {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      ...(referer ? { Referer: referer, Origin: referer.replace(/\/$/, '') } : {}),
    };
    if (typeof req.headers.range === 'string') headers.Range = req.headers.range;
    const upstream = await fetch(targetUrl, {
      signal: AbortSignal.timeout(7000),
      redirect: 'follow',
      headers,
    });
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).end();
      return;
    }
    const finalUrl = upstream.url || targetUrl;
    if (!isSafeExternalHttpUrl(finalUrl)) {
      res.status(403).end();
      return;
    }
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (ct.includes('mpegurl') || ct.includes('m3u8') || /\.m3u8(\?|$)/i.test(finalUrl)) {
      const playlist = await upstream.text();
      const refParam = referer ? `&ref=${encodeURIComponent(referer)}` : '';
      const rewritten = playlist
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
              try {
                const abs = new URL(uri, finalUrl).toString();
                return `URI="/api/watched/hls?url=${encodeURIComponent(abs)}${refParam}"`;
              } catch {
                return _m;
              }
            });
          }
          try {
            const abs = new URL(trimmed, finalUrl).toString();
            return `/api/watched/hls?url=${encodeURIComponent(abs)}${refParam}`;
          } catch {
            return line;
          }
        })
        .join('\n');
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', ct || 'video/mp2t');
    res.send(buf);
  };

  app.get('/api/daddy/hls', async (req, res) => {
    const idOrUrl = String(req.query.url || req.query.id || '').trim();
    if (!idOrUrl) {
      res.status(400).end();
      return;
    }
    try {
      const resolved = await resolveDaddyLiveHls(idOrUrl);
      if (!resolved.url || !isSafeExternalHttpUrl(resolved.url)) {
        res.status(502).end();
        return;
      }
      await streamResolvedHlsPlaylist(resolved.url, resolved.referer, req, res);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/iptvweb/hls', async (req, res) => {
    const pathOrUrl = String(req.query.path || req.query.url || '').trim();
    if (!pathOrUrl) {
      res.status(400).end();
      return;
    }
    try {
      const resolvedUrl = await resolveIptvWebChannelHls(pathOrUrl);
      if (!resolvedUrl || !isSafeExternalHttpUrl(resolvedUrl)) {
        res.status(502).end();
        return;
      }
      await streamResolvedHlsPlaylist(resolvedUrl, 'https://iptv-web.app/', req, res);
    } catch {
      res.status(502).end();
    }
  });

  // Ultra-lightweight Live TV stream liveness probe (HEAD / tiny manifest-only check — zero video segment download)
  app.get('/api/watched/probe', async (req, res) => {
    let rawUrl = String(req.query.url ?? '').trim();
    let forcedReferer = '';
    const t0 = Date.now();
    try {
      // Unwrap lazy DaddyLive & IPTV-Web URLs before probing
      if (rawUrl.startsWith('/api/daddy/hls') || /thedaddy\.li\//i.test(rawUrl)) {
        const uObj = rawUrl.startsWith('/') ? new URL(rawUrl, 'http://localhost') : null;
        const key = uObj ? (uObj.searchParams.get('url') || uObj.searchParams.get('id') || '') : rawUrl;
        const resolved = await resolveDaddyLiveHls(key);
        if (!resolved.url) {
          res.setHeader('Cache-Control', 'no-store');
          res.json({ ok: false, status: 502, latencyMs: Date.now() - t0 });
          return;
        }
        rawUrl = resolved.url;
        forcedReferer = resolved.referer;
      } else if (rawUrl.startsWith('/api/iptvweb/hls') || /iptv-web\.app\//i.test(rawUrl)) {
        const uObj = rawUrl.startsWith('/') ? new URL(rawUrl, 'http://localhost') : null;
        const key = uObj ? (uObj.searchParams.get('path') || uObj.searchParams.get('url') || '') : rawUrl;
        const resolved = await resolveIptvWebChannelHls(key);
        if (!resolved) {
          res.setHeader('Cache-Control', 'no-store');
          res.json({ ok: false, status: 502, latencyMs: Date.now() - t0 });
          return;
        }
        rawUrl = resolved;
        forcedReferer = 'https://iptv-web.app/';
      } else if (rawUrl.startsWith('/api/watched/hls')) {
        const uObj = new URL(rawUrl, 'http://localhost');
        rawUrl = uObj.searchParams.get('url') || rawUrl;
        forcedReferer = uObj.searchParams.get('ref') || '';
      }
    } catch {
      // fall through
    }
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).json({ ok: false, status: 400 });
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      };
      if (forcedReferer && isSafeExternalHttpUrl(forcedReferer)) {
        upstreamHeaders.Referer = forcedReferer;
      } else if (isAllowedWatchedMediaHost(parsed.hostname)) {
        upstreamHeaders.Referer = `${WATCHED_ORIGIN}/`;
        upstreamHeaders.Origin = WATCHED_ORIGIN;
      } else if (parsed.hostname.includes('fli.cx')) {
        upstreamHeaders.Referer = 'https://fli.cx/';
        upstreamHeaders.Origin = 'https://fli.cx';
      } else if (parsed.hostname.includes('tonitrus') || parsed.hostname.includes('vercetti')) {
        upstreamHeaders.Referer = 'https://tonitrus.online/';
        upstreamHeaders.Origin = 'https://tonitrus.online';
      } else if (parsed.hostname.includes('wootly')) {
        upstreamHeaders.Referer = 'https://web.wootly.ch/';
      } else if (parsed.hostname.includes('uniquestream') || parsed.hostname.includes('mediacache')) {
        upstreamHeaders.Referer = 'https://anime.uniquestream.net/';
        upstreamHeaders.Origin = 'https://anime.uniquestream.net';
      }

      const checkStreamUrl = async (target: string, method: 'HEAD' | 'GET'): Promise<{ ok: boolean; status: number }> => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3000);
        try {
          const headers = method === 'GET' ? { ...upstreamHeaders, Range: 'bytes=0-1023' } : upstreamHeaders;
          const up = await fetch(target, { method, redirect: 'follow', signal: ctrl.signal, headers });
          const finalUrl = up.url || target;
          if (!isSafeExternalHttpUrl(finalUrl)) {
            ctrl.abort();
            return { ok: false, status: 403 };
          }
          if (!up.ok && up.status !== 206) {
            ctrl.abort();
            return { ok: false, status: up.status };
          }
          const ct = (up.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) {
            ctrl.abort();
            return { ok: false, status: 415 };
          }
          if (method === 'GET' && up.body) {
            const reader = up.body.getReader();
            const firstChunk = await reader.read();
            ctrl.abort();
            const sample = new TextDecoder().decode(firstChunk.value || new Uint8Array()).trimStart();
            if (ct.includes('mpegurl') || ct.includes('m3u8') || /\.m3u8(\?|$)/i.test(finalUrl)) {
              const validM3u = sample.includes('#EXTM3U') || sample.includes('#EXT-X-');
              return { ok: validM3u, status: validM3u ? up.status : 422 };
            }
            if (/^<!doctype|^<html/i.test(sample)) {
              return { ok: false, status: 415 };
            }
          } else {
            ctrl.abort();
          }
          return { ok: true, status: up.status };
        } finally {
          clearTimeout(timer);
        }
      };

      const isPlaylistUrl = /\.m3u8(\?|$)/i.test(parsed.pathname + parsed.search);
      let result = await checkStreamUrl(parsed.toString(), isPlaylistUrl ? 'GET' : 'HEAD');
      if (!result.ok && !isPlaylistUrl && (result.status === 405 || result.status === 403 || result.status === 501)) {
        result = await checkStreamUrl(parsed.toString(), 'GET');
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: result.ok, status: result.status, latencyMs: Date.now() - t0 });
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: false, status: 504, latencyMs: Date.now() - t0 });
    }
  });

  // Validated HLS & MP4 Stream Reverse Proxy for Watched.cx Live TV, Fli.cx, Wootly, DaddyLive, UniqueStream & Public IPTV Streams
  app.get('/api/watched/hls', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    const customRef = String(req.query.ref ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).end();
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      };
      if (customRef && isSafeExternalHttpUrl(customRef)) {
        upstreamHeaders.Referer = customRef;
      } else if (isAllowedWatchedMediaHost(parsed.hostname)) {
        upstreamHeaders.Referer = `${WATCHED_ORIGIN}/`;
        upstreamHeaders.Origin = WATCHED_ORIGIN;
      } else if (parsed.hostname.includes('fli.cx')) {
        upstreamHeaders.Referer = 'https://fli.cx/';
        upstreamHeaders.Origin = 'https://fli.cx';
      } else if (parsed.hostname.includes('tonitrus') || parsed.hostname.includes('vercetti')) {
        upstreamHeaders.Referer = 'https://tonitrus.online/';
        upstreamHeaders.Origin = 'https://tonitrus.online';
      } else if (parsed.hostname.includes('wootly')) {
        upstreamHeaders.Referer = 'https://web.wootly.ch/';
      } else if (parsed.hostname.includes('uniquestream') || parsed.hostname.includes('mediacache')) {
        upstreamHeaders.Referer = 'https://anime.uniquestream.net/';
        upstreamHeaders.Origin = 'https://anime.uniquestream.net';
      }
      if (typeof req.headers.range === 'string') {
        upstreamHeaders.Range = req.headers.range;
      }
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(9000),
        redirect: 'follow',
        headers: upstreamHeaders,
      });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }
      const finalUrl = upstream.url || parsed.toString();
      try {
        if (!isSafeExternalHttpUrl(finalUrl)) {
          res.status(403).end();
          return;
        }
      } catch {
        res.status(403).end();
        return;
      }
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      res.setHeader('Access-Control-Allow-Origin', '*');

      if (ct.includes('mpegurl') || ct.includes('m3u8') || /\.m3u8(\?|$)/i.test(finalUrl)) {
        const playlist = await upstream.text();
        const refParam = customRef && isSafeExternalHttpUrl(customRef) ? `&ref=${encodeURIComponent(customRef)}` : '';
        const rewritten = playlist
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
                try {
                  const abs = new URL(uri, finalUrl).toString();
                  return `URI="/api/watched/hls?url=${encodeURIComponent(abs)}${refParam}"`;
                } catch {
                  return _m;
                }
              });
            }
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              return `/api/watched/hls?url=${encodeURIComponent(abs)}${refParam}`;
            } catch {
              return line;
            }
          })
          .join('\n');
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', ct || (/\.mp4/i.test(finalUrl) ? 'video/mp4' : 'video/mp2t'));
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const ar = upstream.headers.get('accept-ranges');
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);
      if (ar) res.setHeader('Accept-Ranges', ar);
      if (upstream.body) {
        const { Readable } = await import('stream');
        const nodeStream = Readable.fromWeb(upstream.body as never);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        res.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.pipe(res);
      } else {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      }
    } catch {
      res.status(502).end();
    }
  });

  // Unified LaMovie + Fanpelis.to + MovieDeck + Watched.cx Catalog API with Cross-Source Deduplication
  app.get('/api/lamovie/catalog', async (req, res) => {
    const rawSection = String(req.query.section ?? 'all'); // all | forMe | movies | series | anime | estrenos | tendencias | categories | search
    const section =
      rawSection === 'movies' ||
      rawSection === 'series' ||
      rawSection === 'anime' ||
      rawSection === 'estrenos' ||
      rawSection === 'tendencias' ||
      rawSection === 'search'
        ? rawSection
        : 'all';
    const q = String(req.query.q ?? '').trim();
    const genreFilter = String(req.query.genre ?? '').trim().toLowerCase();
    const sourceFilter = String(req.query.source ?? 'all').trim().toLowerCase();
    const rawLetter = String(req.query.letter ?? 'All').trim();
    const letter = q
      ? 'All'
      : rawLetter === '#'
        ? '#'
        : /^[a-z]$/i.test(rawLetter)
          ? rawLetter.toUpperCase()
          : 'All';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.max(1, Math.min(48, Number(req.query.limit ?? req.query.pageSize ?? 9) || 9));

    const key = `catalog:md:v8:${section}:${sourceFilter}:${letter}:${page}:${pageSize}:${genreFilter}:${q.toLowerCase()}`;
    const cached = listCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    const lmHeaders = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
      Referer: 'https://lamovie.org/',
      Accept: 'application/json',
    };
    const fpHeaders = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
      Referer: 'https://fanpelis.to/',
      Accept: 'application/json',
    };

    const fetchLaMovieJson = async (endpoint: string) => {
      const r = await fetch(`${LAMOVIE_API_BASE}${endpoint}`, {
        signal: AbortSignal.timeout(5500),
        headers: lmHeaders,
      });
      if (!r.ok) throw new Error(`LaMovie HTTP ${r.status}`);
      return r.json() as Promise<{
        data?: { posts?: unknown[]; pagination?: { last_page?: number; total?: number } };
      }>;
    };

    const fetchFanpelisJson = async (endpoint: string) => {
      const r = await fetch(`${FANPELIS_API_BASE}${endpoint}`, {
        signal: AbortSignal.timeout(5500),
        headers: fpHeaders,
      });
      if (!r.ok) throw new Error(`Fanpelis HTTP ${r.status}`);
      return r.json() as Promise<{
        data?: { posts?: unknown[]; pagination?: { last_page?: number; total?: number } };
      }>;
    };

    const fetchMovieDeckTmdbJson = async (endpoint: string) => {
      const sep = endpoint.includes('?') ? '&' : '?';
      const url = `${MOVIEDECK_TMDB_API_BASE}${endpoint}${sep}api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`;
      const r = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
          Referer: `${WATCHED_ORIGIN}/`,
          Accept: 'application/json',
        },
      });
      if (!r.ok) throw new Error(`TMDB HTTP ${r.status}`);
      return r.json() as Promise<{
        results?: unknown[];
        total_results?: number;
        total_pages?: number;
      }>;
    };

    const extractMovieDeckPosts = (
      tmdbJson: { results?: unknown[]; total_results?: number; total_pages?: number } | null,
      fallbackType: 'movies' | 'tvshows' = 'movies'
    ) => {
      if (!tmdbJson) return { items: [] as LaMovieMediaItem[], total: 0, totalPages: 1 };
      const rawArr = Array.isArray(tmdbJson.results) ? tmdbJson.results : [];
      const items = parseMovieDeckTmdbItems(rawArr as never[], fallbackType);
      const total = Number(tmdbJson.total_results ?? items.length);
      const totalPages = Math.max(1, Math.min(500, Number(tmdbJson.total_pages ?? 1)));
      return { items, total, totalPages };
    };

    try {
      // Dedicated per-source selection when the user filters by a specific provider in Topics/Sources
      if (sourceFilter && sourceFilter !== 'all') {
        let itemsOut: LaMovieMediaItem[] = [];
        let totalPagesOut = 1;
        let totalCountOut = 0;

        if (sourceFilter === 'uniquestream') {
          const rawUs = q
            ? await searchUniqueStream(q).catch(() => [])
            : await fetchUniqueStreamCatalog(section === 'movies' ? 'movies' : 'popular').catch(() => []);
          const filteredUs = rawUs.filter((it) =>
            section === 'movies' ? it.mediaType === 'movies' : section === 'series' ? it.mediaType === 'tvshows' : true
          );
          const pagedUs = filterAndPaginateLaMovieCatalog(filteredUs, { letter, genre: genreFilter, page, pageSize });
          itemsOut = pagedUs.items;
          totalPagesOut = pagedUs.totalPages;
          totalCountOut = pagedUs.totalCount;
        } else if (sourceFilter === 'ramoflix') {
          const rf = await fetchRamoFlixCatalog({
            page,
            search: q || undefined,
            mediaType: section === 'series' ? 'tvshows' : section === 'movies' ? 'movies' : undefined,
          }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1 }));
          itemsOut = rf.items.slice(0, pageSize);
          totalPagesOut = rf.totalPages;
          totalCountOut = rf.totalPages * Math.max(itemsOut.length, pageSize);
        } else if (sourceFilter === 'tonitrus') {
          const ton = await fetchTonitrusCatalog({ page, q: q || undefined }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1, totalCount: 0 }));
          itemsOut = ton.items.slice(0, pageSize);
          totalPagesOut = ton.totalPages;
          totalCountOut = ton.totalCount;
        } else if (sourceFilter === 'bingy') {
          const b = await fetchBingyCatalog(section === 'series' ? 'series' : 'now_playing', page).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1 }));
          itemsOut = b.items.slice(0, pageSize);
          totalPagesOut = b.totalPages;
          totalCountOut = b.totalPages * 20;
        } else if (sourceFilter === 'streamingunity') {
          const su = await fetchStreamingUnityArchive({
            page,
            type: section === 'series' ? 'tv' : section === 'movies' ? 'movie' : undefined,
            q: q || undefined,
          }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1, totalCount: 0 }));
          itemsOut = su.items.slice(0, pageSize);
          totalPagesOut = su.totalPages;
          totalCountOut = su.totalCount;
        } else if (sourceFilter === 'flicx') {
          const fli = q ? await searchFliCxCatalog(q).catch(() => []) : await fetchFliCxDiscoverCatalog(30).catch(() => []);
          const filtered = fli.filter((it) =>
            section === 'movies' ? it.mediaType === 'movies' : section === 'series' ? it.mediaType === 'tvshows' : true
          );
          const paged = filterAndPaginateLaMovieCatalog(filtered, { letter, genre: genreFilter, page, pageSize });
          itemsOut = paged.items;
          totalPagesOut = paged.totalPages;
          totalCountOut = paged.totalCount;
        } else if (sourceFilter === 'bingebang') {
          const mt = section === 'series' ? 'tvshows' : 'movies';
          const bb = await fetchBingeBangDiscover(mt, page).catch(() => []);
          itemsOut = bb.slice(0, pageSize);
          totalPagesOut = 200;
          totalCountOut = 4000;
        } else if (sourceFilter === 'levidia') {
          const mt = section === 'series' ? 'tvshows' : 'movies';
          const lv = await fetchLevidiaCatalog(mt, page).catch(() => []);
          itemsOut = lv.slice(0, pageSize);
          totalPagesOut = 50;
          totalCountOut = 1000;
        } else if (sourceFilter === 'lamovie') {
          const lmEp = q
            ? `/search?q=${encodeURIComponent(q)}&postType=${section === 'series' ? 'tvshows' : section === 'movies' ? 'movies' : 'any'}&postsPerPage=${pageSize}&page=${page}`
            : `/listing/${section === 'series' ? 'tvshows' : 'movies'}?page=${page}&postsPerPage=${pageSize}&postType=${section === 'series' ? 'tvshows' : 'movies'}&orderBy=latest&order=desc`;
          const lmRes = await fetchLaMovieJson(lmEp).catch(() => null);
          itemsOut = parseLaMoviePosts((lmRes?.data?.posts || []) as never[], section === 'series' ? 'tvshows' : 'movies');
          totalPagesOut = Math.max(1, Number(lmRes?.data?.pagination?.last_page || 1));
          totalCountOut = Number(lmRes?.data?.pagination?.total || itemsOut.length);
        } else if (sourceFilter === 'fanpelis') {
          const fpEp = q
            ? `/search?q=${encodeURIComponent(q)}&post_type=${section === 'series' ? 'tvshows' : section === 'movies' ? 'movies' : 'any'}&posts_per_page=${pageSize}&page=${page}`
            : `/listing?page=${page}&posts_per_page=${pageSize}&post_type=${section === 'series' ? 'tvshows' : 'movies'}&order_by=latest&order=desc`;
          const fpRes = await fetchFanpelisJson(fpEp).catch(() => null);
          itemsOut = parseFanpelisPosts((fpRes?.data?.posts || []) as never[], section === 'series' ? 'tvshows' : 'movies');
          totalPagesOut = Math.max(1, Number(fpRes?.data?.pagination?.last_page || 1));
          totalCountOut = Number(fpRes?.data?.pagination?.total || itemsOut.length);
        } else if (sourceFilter === 'dacify') {
          const dac = await fetchDacifyCatalog({
            page,
            mediaType: section === 'series' ? 'tvshows' : section === 'movies' ? 'movies' : 'all',
            q: q || undefined,
          }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1, totalCount: 0 }));
          itemsOut = dac.items.slice(0, pageSize);
          totalPagesOut = dac.totalPages;
          totalCountOut = dac.totalCount;
        } else {
          // watched
          const mt = section === 'series' ? 'tvshows' : 'movies';
          const wt = q
            ? extractMovieDeckPosts(await fetchMovieDeckTmdbJson(`/search/${mt === 'tvshows' ? 'tv' : 'movie'}?query=${encodeURIComponent(q)}&page=${page}`).catch(() => null), mt).items
            : await fetchWatchedDiscoverCatalog(mt, page).catch(() => []);
          itemsOut = wt.slice(0, pageSize);
          totalPagesOut = 200;
          totalCountOut = 4000;
        }

        const sourcePayload = {
          items: itemsOut,
          totalCount: totalCountOut,
          totalPages: totalPagesOut,
          page,
          hasMore: page < totalPagesOut,
          source: 'live' as const,
        };
        listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: sourcePayload });
        res.json(sourcePayload);
        return;
      }

      if (section === 'anime') {
        const animePayload = await fetchWatchedAnimeCatalog({
          page,
          pageSize,
          genre: genreFilter || 'all',
          q,
        });
        const finalItems =
          letter === 'All'
            ? animePayload.items
            : filterAndPaginateLaMovieCatalog(animePayload.items, { letter, page: 1, pageSize }).items;
        res.json({
          ...animePayload,
          items: finalItems,
        });
        return;
      }

      if ((section === 'search' || q.length > 0) && q) {
        const spacedQ = q.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
        const compactQ = spacedQ.replace(/\s+/g, '');
        const queryVariants = Array.from(new Set([q, spacedQ, compactQ].filter((x) => x.length >= 2)));
        const fullSearchKey = `lmfpmd:searchfull:v5:${q.toLowerCase()}`;
        let allMerged: LaMovieMediaItem[] | null = null;
        const cachedFull = listCache.get(fullSearchKey) as
          | { expiresAt: number; data: { items: LaMovieMediaItem[]; total: number } }
          | undefined;
        if (cachedFull && cachedFull.expiresAt > Date.now()) {
          allMerged = cachedFull.data.items;
        } else {
          const upPer = 48;
          const variantTasks = queryVariants.slice(0, 3).map(async (vq, idx) => {
            const pages = idx === 0 ? [1, 2, 3] : [1];
            const [lmPages, fpPages, mdMulti, fliResults, tonRes, suRes, usRes, rfRes, dacRes] = await Promise.all([
              Promise.all(
                pages.map((pg) =>
                  fetchLaMovieJson(`/search?q=${encodeURIComponent(vq)}&postType=any&postsPerPage=${upPer}&page=${pg}`).catch(() => null)
                )
              ),
              Promise.all(
                pages.map((pg) =>
                  fetchFanpelisJson(`/search?q=${encodeURIComponent(vq)}&post_type=any&posts_per_page=${upPer}&page=${pg}`).catch(() => null)
                )
              ),
              Promise.all(
                (idx === 0 ? [1, 2] : [1]).map((pg) =>
                  fetchMovieDeckTmdbJson(`/search/multi?query=${encodeURIComponent(vq)}&include_adult=false&page=${pg}`).catch(() => null)
                )
              ),
              idx === 0 ? searchFliCxCatalog(vq).catch(() => []) : Promise.resolve([]),
              idx === 0 ? fetchTonitrusCatalog({ page: 1, q: vq }).catch(() => ({ items: [] as LaMovieMediaItem[] })) : Promise.resolve({ items: [] as LaMovieMediaItem[] }),
              idx === 0 ? fetchStreamingUnityArchive({ page: 1, q: vq }).catch(() => ({ items: [] as LaMovieMediaItem[] })) : Promise.resolve({ items: [] as LaMovieMediaItem[] }),
              idx === 0 ? searchUniqueStream(vq).catch(() => [] as LaMovieMediaItem[]) : Promise.resolve([] as LaMovieMediaItem[]),
              idx === 0 ? fetchRamoFlixCatalog({ page: 1, search: vq }).catch(() => ({ items: [] as LaMovieMediaItem[] })) : Promise.resolve({ items: [] as LaMovieMediaItem[] }),
              idx === 0 ? fetchDacifyCatalog({ page: 1, q: vq }).catch(() => ({ items: [] as LaMovieMediaItem[] })) : Promise.resolve({ items: [] as LaMovieMediaItem[] }),
            ]);
            const lmList = lmPages.flatMap((resItem) =>
              parseLaMoviePosts((resItem?.data?.posts || []) as never[], 'movies')
            );
            const fpList = fpPages.flatMap((resItem) =>
              parseFanpelisPosts((resItem?.data?.posts || []) as never[], 'movies')
            );
            const mdList = mdMulti.flatMap((resItem) =>
              extractMovieDeckPosts(resItem, 'movies').items
            );
            const extraEng = mergeAndDedupeMediaCatalog(
              mergeAndDedupeMediaCatalog(mdList, [...fliResults, ...usRes, ...(rfRes.items || []), ...(dacRes.items || [])]),
              mergeAndDedupeMediaCatalog(tonRes.items || [], suRes.items || [])
            );
            return { lmList, fpList, mdList: extraEng };
          });

          const settledVariants = await Promise.all(variantTasks);
          const lmAll = settledVariants.flatMap((v) => v.lmList);
          const fpAll = settledVariants.flatMap((v) => v.fpList);
          const mdAll = settledVariants.flatMap((v) => v.mdList);

          const mergedPool = mergeAndDedupeMediaCatalog(
            mergeAndDedupeMediaCatalog(mdAll, lmAll),
            fpAll
          );
          const ranked = filterAndRankMediaByQuery(mergedPool, q);
          allMerged = ranked.length > 0 ? ranked : mergedPool;
          listCache.set(fullSearchKey, {
            expiresAt: Date.now() + 8 * 60 * 1000,
            data: { items: allMerged, total: allMerged.length },
          });
        }
        // Preserve active section & genre filters while searching!
        let filteredPool = allMerged;
        if (section === 'movies') {
          filteredPool = filteredPool.filter((it) => it.mediaType === 'movies');
        } else if (section === 'series') {
          filteredPool = filteredPool.filter((it) => it.mediaType === 'tvshows');
        }
        if (genreFilter && genreFilter !== 'all' && genreFilter !== 'todo') {
          const gNorm = genreFilter.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const genreFiltered = filteredPool.filter((it) =>
            (it.genres || []).some((g) => {
              const gn = String(g || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              return gn.includes(gNorm) || gNorm.includes(gn);
            })
          );
          if (genreFiltered.length > 0) filteredPool = genreFiltered;
        }
        const offset = (page - 1) * pageSize;
        const pageSlice = filteredPool.slice(offset, offset + pageSize);
        const computedTotalPages = Math.max(1, Math.ceil(filteredPool.length / pageSize));
        const payload = {
          items: pageSlice,
          totalCount: filteredPool.length,
          totalPages: computedTotalPages,
          page,
          hasMore: page < computedTotalPages,
          source: 'live' as const,
        };
        listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
        res.json(payload);
        return;
      }

      if (section === 'estrenos') {
        const [mdNowMov, mdOnAirTv, bingyNow, rfNew, lmEst, fpEst] = await Promise.all([
          fetchMovieDeckTmdbJson(`/movie/now_playing?page=${page}`).catch(() => null),
          fetchMovieDeckTmdbJson(`/tv/on_the_air?page=${page}`).catch(() => null),
          fetchBingyCatalog('now_playing', page).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 365 })),
          fetchRamoFlixCatalog({ page, mediaType: 'movies' }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1 })),
          fetchLaMovieJson(`/listing/movies?page=${page}&postsPerPage=8&postType=movies&orderBy=latest&order=desc`).catch(() => null),
          fetchFanpelisJson(`/listing?page=${page}&posts_per_page=8&post_type=movies&order_by=latest&order=desc`).catch(() => null),
        ]);
        const mdMov = extractMovieDeckPosts(mdNowMov, 'movies');
        const mdTv = extractMovieDeckPosts(mdOnAirTv, 'tvshows');
        const lmItems = parseLaMoviePosts((lmEst?.data?.posts || []) as never[], 'movies');
        const fpItems = parseFanpelisPosts((fpEst?.data?.posts || []) as never[], 'movies');
        const itemsOut = mergeAndDedupeMediaCatalog(
          mergeAndDedupeMediaCatalog([...bingyNow.items, ...rfNew.items], mergeAndDedupeMediaCatalog(mdMov.items, mdTv.items)),
          mergeAndDedupeMediaCatalog(lmItems, fpItems)
        ).slice(0, pageSize);
        const totalCount = Math.max(mdMov.total + mdTv.total, bingyNow.totalPages * 20, itemsOut.length);
        const totalPages = Math.max(1, bingyNow.totalPages, mdMov.totalPages, mdTv.totalPages, Math.ceil(totalCount / Math.max(1, pageSize)));
        const payload = {
          items: itemsOut.length > 0 ? itemsOut : LAMOVIE_FALLBACK_ITEMS,
          totalCount,
          totalPages,
          page,
          hasMore: page < totalPages,
          source: itemsOut.length > 0 ? ('live' as const) : ('fallback' as const),
        };
        listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
        res.json(payload);
        return;
      }

      if (section === 'tendencias') {
        const [mdTrendAll, bingyTop, lmPop, fpPop] = await Promise.all([
          fetchMovieDeckTmdbJson(`/trending/all/week?page=${page}`).catch(() => null),
          fetchBingyCatalog('top_rated', page).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 500 })),
          fetchLaMovieJson(`/listing/movies?page=${page}&postsPerPage=6&postType=movies&orderBy=popular&order=desc`).catch(() => null),
          fetchFanpelisJson(`/listing?page=${page}&posts_per_page=6&post_type=movies&order_by=latest&order=desc`).catch(() => null),
        ]);
        const mdTrend = extractMovieDeckPosts(mdTrendAll, 'movies');
        const lmItems = parseLaMoviePosts((lmPop?.data?.posts || []) as never[], 'movies');
        const fpItems = parseFanpelisPosts((fpPop?.data?.posts || []) as never[], 'movies');
        const itemsOut = mergeAndDedupeMediaCatalog(
          mergeAndDedupeMediaCatalog(bingyTop.items, mdTrend.items),
          mergeAndDedupeMediaCatalog(lmItems, fpItems)
        ).slice(0, pageSize);
        const totalCount = Math.max(mdTrend.total, bingyTop.totalPages * 20, itemsOut.length);
        const totalPages = Math.max(1, bingyTop.totalPages, mdTrend.totalPages, Math.ceil(totalCount / Math.max(1, pageSize)));
        const payload = {
          items: itemsOut.length > 0 ? itemsOut : LAMOVIE_FALLBACK_ITEMS,
          totalCount,
          totalPages,
          page,
          hasMore: page < totalPages,
          source: itemsOut.length > 0 ? ('live' as const) : ('fallback' as const),
        };
        listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
        res.json(payload);
        return;
      }

      const genreIds = resolveSourceGenreIds(genreFilter);
      const lmGenreQ = genreIds.lamovieId ? `&genres=${genreIds.lamovieId}` : '';
      const fpGenreQ = genreIds.fanpelisId ? `&genres=${genreIds.fanpelisId}` : '';
      const mdMovieGenreId = resolveMovieDeckTmdbGenreId(genreFilter, 'movies');
      const mdTvGenreId = resolveMovieDeckTmdbGenreId(genreFilter, 'tvshows');
      const mdMovGenreQ = mdMovieGenreId ? `&with_genres=${mdMovieGenreId}` : '';
      const mdTvGenreQ = mdTvGenreId ? `&with_genres=${mdTvGenreId}` : '';

      const fetchCombinedPage = async (targetPg: number, customPerSource?: number) => {
        const perSource =
          customPerSource ??
          (section === 'all'
            ? Math.max(2, Math.ceil(pageSize / 4))
            : Math.max(4, Math.ceil(pageSize / 2)));
        if (section === 'movies') {
          const [lmRes, fpRes, mdRes, wtItems, bbItems, fliItems, levItems, tonRes, suRes, rfRes, dacRes] = await Promise.all([
            fetchLaMovieJson(
              `/listing/movies?page=${targetPg}&postsPerPage=${perSource}&postType=movies&orderBy=latest&order=desc${lmGenreQ}`
            ).catch(() => null),
            fetchFanpelisJson(
              `/listing?page=${targetPg}&posts_per_page=${perSource}&post_type=movies&order_by=latest&order=desc${fpGenreQ}`
            ).catch(() => null),
            fetchMovieDeckTmdbJson(
              `/discover/movie?sort_by=popularity.desc&page=${targetPg}${mdMovGenreQ}`
            ).catch(() => null),
            fetchWatchedDiscoverCatalog('movies', targetPg, mdMovieGenreId).catch(() => []),
            fetchBingeBangDiscover('movies', targetPg, mdMovieGenreId).catch(() => []),
            targetPg <= 2 && !mdMovieGenreId ? fetchFliCxDiscoverCatalog(24).catch(() => []) : Promise.resolve([]),
            targetPg <= 2 && !mdMovieGenreId ? fetchLevidiaCatalog('movies', targetPg).catch(() => []) : Promise.resolve([]),
            !mdMovieGenreId ? fetchTonitrusCatalog({ page: targetPg }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 188, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 188, totalCount: 0 }),
            !mdMovieGenreId ? fetchStreamingUnityArchive({ page: targetPg, type: 'movie' }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 }),
            !mdMovieGenreId && targetPg <= 4 ? fetchRamoFlixCatalog({ page: targetPg, mediaType: 'movies' }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 1 }),
            targetPg <= 4 ? fetchDacifyCatalog({ page: targetPg, mediaType: 'movies', genreId: mdMovieGenreId }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 1, totalCount: 0 }),
          ]);
          const lmPosts = parseLaMoviePosts((lmRes?.data?.posts || []) as never[], 'movies');
          const fpPosts = parseFanpelisPosts((fpRes?.data?.posts || []) as never[], 'movies');
          const mdParsed = extractMovieDeckPosts(mdRes, 'movies');
          const lmLast = Number(lmRes?.data?.pagination?.last_page || 0);
          const fpLast = Number(fpRes?.data?.pagination?.last_page || 0);
          const lmTotal = Number(lmRes?.data?.pagination?.total || lmPosts.length);
          const fpTotal = Number(fpRes?.data?.pagination?.total || fpPosts.length);
          const extraEng = mergeAndDedupeMediaCatalog(
            mergeAndDedupeMediaCatalog(fliItems.filter((x) => x.mediaType === 'movies'), [...bbItems, ...rfRes.items, ...dacRes.items]),
            mergeAndDedupeMediaCatalog(levItems, mergeAndDedupeMediaCatalog(tonRes.items, suRes.items))
          );
          const watchedPlusEng = mergeAndDedupeMediaCatalog(wtItems, extraEng);
          const mdPlusWatched = mergeAndDedupeMediaCatalog(watchedPlusEng, mdParsed.items);
          return {
            items: mergeAndDedupeMediaCatalog(
              mdPlusWatched,
              mergeAndDedupeMediaCatalog(lmPosts, fpPosts)
            ),
            lastPage: Math.max(1, lmLast, fpLast, mdParsed.totalPages, tonRes.totalPages, suRes.totalPages, rfRes.totalPages, dacRes.totalPages),
            total: lmTotal + fpTotal + Math.max(mdParsed.total, wtItems.length + bbItems.length + tonRes.totalCount + suRes.totalCount),
          };
        }

        if (section === 'series') {
          const [lmRes, fpRes, mdRes, wtItems, bbItems, bingySer, suSer] = await Promise.all([
            fetchLaMovieJson(
              `/listing/tvshows?page=${targetPg}&postsPerPage=${perSource}&postType=tvshows&orderBy=latest&order=desc${lmGenreQ}`
            ).catch(() => null),
            fetchFanpelisJson(
              `/listing?page=${targetPg}&posts_per_page=${perSource}&post_type=tvshows&order_by=latest&order=desc${fpGenreQ}`
            ).catch(() => null),
            fetchMovieDeckTmdbJson(
              `/discover/tv?sort_by=popularity.desc&page=${targetPg}${mdTvGenreQ}`
            ).catch(() => null),
            fetchWatchedDiscoverCatalog('tvshows', targetPg, mdTvGenreId).catch(() => []),
            fetchBingeBangDiscover('tvshows', targetPg, mdTvGenreId).catch(() => []),
            !mdTvGenreId ? fetchBingyCatalog('series', targetPg).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 500 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 500 }),
            !mdTvGenreId ? fetchStreamingUnityArchive({ page: targetPg, type: 'tv' }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 }),
          ]);
          const lmPosts = parseLaMoviePosts((lmRes?.data?.posts || []) as never[], 'tvshows');
          const fpPosts = parseFanpelisPosts((fpRes?.data?.posts || []) as never[], 'tvshows');
          const mdParsed = extractMovieDeckPosts(mdRes, 'tvshows');
          const lmLast = Number(lmRes?.data?.pagination?.last_page || 0);
          const fpLast = Number(fpRes?.data?.pagination?.last_page || 0);
          const lmTotal = Number(lmRes?.data?.pagination?.total || lmPosts.length);
          const fpTotal = Number(fpRes?.data?.pagination?.total || fpPosts.length);
          const watchedPlusBinge = mergeAndDedupeMediaCatalog(
            mergeAndDedupeMediaCatalog(wtItems, bbItems),
            mergeAndDedupeMediaCatalog(bingySer.items, suSer.items)
          );
          const mdPlusWatched = mergeAndDedupeMediaCatalog(watchedPlusBinge, mdParsed.items);
          return {
            items: mergeAndDedupeMediaCatalog(
              mdPlusWatched,
              mergeAndDedupeMediaCatalog(lmPosts, fpPosts)
            ),
            lastPage: Math.max(1, lmLast, fpLast, mdParsed.totalPages, bingySer.totalPages, suSer.totalPages),
            total: lmTotal + fpTotal + Math.max(mdParsed.total, wtItems.length + bbItems.length + bingySer.totalPages * 20),
          };
        }

        // 'all' / 'forMe' mixes Movies + Series from Watched, RamoFlix, Tonitrus, Bingy, StreamingUnity, BingeBang, Fli.cx, LaMovie, Fanpelis
        const [lmMov, lmSer, fpMov, fpSer, mdMov, mdSer, wtMov, wtSer, bbMov, bbSer, fliDisc, tonAll, suAll, bingyAll, rfAll] = await Promise.all([
          fetchLaMovieJson(
            `/listing/movies?page=${targetPg}&postsPerPage=${perSource}&postType=movies&orderBy=latest&order=desc${lmGenreQ}`
          ).catch(() => null),
          fetchLaMovieJson(
            `/listing/tvshows?page=${targetPg}&postsPerPage=${perSource}&postType=tvshows&orderBy=latest&order=desc${lmGenreQ}`
          ).catch(() => null),
          fetchFanpelisJson(
            `/listing?page=${targetPg}&posts_per_page=${perSource}&post_type=movies&order_by=latest&order=desc${fpGenreQ}`
          ).catch(() => null),
          fetchFanpelisJson(
            `/listing?page=${targetPg}&posts_per_page=${perSource}&post_type=tvshows&order_by=latest&order=desc${fpGenreQ}`
          ).catch(() => null),
          fetchMovieDeckTmdbJson(
            `/discover/movie?sort_by=popularity.desc&page=${targetPg}${mdMovGenreQ}`
          ).catch(() => null),
          fetchMovieDeckTmdbJson(
            `/discover/tv?sort_by=popularity.desc&page=${targetPg}${mdTvGenreQ}`
          ).catch(() => null),
          fetchWatchedDiscoverCatalog('movies', targetPg, mdMovieGenreId).catch(() => []),
          fetchWatchedDiscoverCatalog('tvshows', targetPg, mdTvGenreId).catch(() => []),
          fetchBingeBangDiscover('movies', targetPg, mdMovieGenreId).catch(() => []),
          fetchBingeBangDiscover('tvshows', targetPg, mdTvGenreId).catch(() => []),
          targetPg === 1 ? fetchFliCxDiscoverCatalog(24).catch(() => []) : Promise.resolve([]),
          !mdMovieGenreId && targetPg <= 3 ? fetchTonitrusCatalog({ page: targetPg }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 188, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 188, totalCount: 0 }),
          !mdMovieGenreId && targetPg <= 3 ? fetchStreamingUnityArchive({ page: targetPg }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 200, totalCount: 0 }),
          !mdMovieGenreId && targetPg <= 2 ? fetchBingyCatalog('now_playing', targetPg).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 365 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 365 }),
          !mdMovieGenreId && targetPg <= 3 ? fetchRamoFlixCatalog({ page: targetPg, mediaType: 'movies' }).catch(() => ({ items: [] as LaMovieMediaItem[], totalPages: 1 })) : Promise.resolve({ items: [] as LaMovieMediaItem[], totalPages: 1 }),
        ]);
        const lmCombined = [
          ...parseLaMoviePosts((lmMov?.data?.posts || []) as never[], 'movies'),
          ...parseLaMoviePosts((lmSer?.data?.posts || []) as never[], 'tvshows'),
        ];
        const fpCombined = [
          ...parseFanpelisPosts((fpMov?.data?.posts || []) as never[], 'movies'),
          ...parseFanpelisPosts((fpSer?.data?.posts || []) as never[], 'tvshows'),
        ];
        const mdMovParsed = extractMovieDeckPosts(mdMov, 'movies');
        const mdSerParsed = extractMovieDeckPosts(mdSer, 'tvshows');
        const wtPlusEng = mergeAndDedupeMediaCatalog(
          [...wtMov, ...wtSer, ...fliDisc, ...tonAll.items, ...suAll.items, ...bingyAll.items, ...rfAll.items],
          [...bbMov, ...bbSer]
        );
        const mdCombined = mergeAndDedupeMediaCatalog(
          wtPlusEng,
          [...mdMovParsed.items, ...mdSerParsed.items]
        );
        const lmLast = Math.max(
          Number(lmMov?.data?.pagination?.last_page || 0),
          Number(lmSer?.data?.pagination?.last_page || 0)
        );
        const fpLast = Math.max(
          Number(fpMov?.data?.pagination?.last_page || 0),
          Number(fpSer?.data?.pagination?.last_page || 0)
        );
        const mdLast = Math.max(mdMovParsed.totalPages, mdSerParsed.totalPages, tonAll.totalPages, suAll.totalPages, bingyAll.totalPages, rfAll.totalPages);
        const total =
          Number(lmMov?.data?.pagination?.total || 0) +
          Number(lmSer?.data?.pagination?.total || 0) +
          Number(fpMov?.data?.pagination?.total || 0) +
          Number(fpSer?.data?.pagination?.total || 0) +
          mdMovParsed.total +
          mdSerParsed.total;
        return {
          items: mergeAndDedupeMediaCatalog(
            mdCombined,
            mergeAndDedupeMediaCatalog(lmCombined, fpCombined)
          ),
          lastPage: Math.max(1, lmLast, fpLast, mdLast),
          total: total || lmCombined.length + fpCombined.length + mdCombined.length,
        };
      };

      const buildPagedPayload = (
        batch: { items: LaMovieMediaItem[]; lastPage: number; total: number },
        targetPg: number,
        sortAlpha: boolean
      ) => {
        const pool = sortAlpha
          ? [...batch.items].sort((a, b) => compareMediaAlphaNumStart(a.title, b.title))
          : batch.items;
        const itemsOut = pool.slice(0, pageSize);
        const trueTotal = Math.max(batch.total || 0, itemsOut.length);
        const trueTotalPages = Math.max(batch.lastPage, Math.ceil(trueTotal / pageSize));
        return {
          items: itemsOut.length > 0 ? itemsOut : LAMOVIE_FALLBACK_ITEMS,
          totalCount: trueTotal,
          totalPages: trueTotalPages,
          page: targetPg,
          hasMore: targetPg < trueTotalPages,
          source: itemsOut.length > 0 ? ('live' as const) : ('fallback' as const),
        };
      };

      const schedulePageAheadWarmup = (curPg: number, maxPg: number, sortAlpha: boolean) => {
        const nextPages = [curPg + 1, curPg + 2].filter((np) => np <= maxPg && np <= 500);
        for (const np of nextPages) {
          const npKey = `catalog:md:v8:${section}:${sourceFilter}:${letter}:${np}:${pageSize}:${genreFilter}:${q.toLowerCase()}`;
          const existing = listCache.get(npKey);
          if (existing && existing.expiresAt > Date.now()) continue;
          void fetchCombinedPage(np)
            .then((nb) => {
              const npPayload = buildPagedPayload(nb, np, sortAlpha);
              listCache.set(npKey, { expiresAt: Date.now() + 8 * 60 * 1000, data: npPayload });
            })
            .catch(() => {});
        }
      };

      if (letter === 'All') {
        const sortAlpha = rawSection === 'all' && !genreFilter && !q;
        const batch = await fetchCombinedPage(page, Math.max(8, Math.ceil(pageSize * 1.5)));
        if (batch.items.length < pageSize && page < batch.lastPage) {
          const nextBatch = await fetchCombinedPage(page + 1).catch(() => null);
          if (nextBatch && nextBatch.items.length > 0) {
            const seen = new Set(batch.items.map((x) => x.id));
            batch.items = [...batch.items, ...nextBatch.items.filter((x) => !seen.has(x.id))];
          }
        }
        const payload = buildPagedPayload(batch, page, sortAlpha);
        listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
        schedulePageAheadWarmup(page, payload.totalPages, sortAlpha);
        res.json(payload);
        return;
      }

      // A-Z Letter filter: lightweight scan across top live pages + background warm
      const scanPages = [1, 2, 3, 4];
      const batches = await Promise.all(scanPages.map((pg) => fetchCombinedPage(pg, 24).catch(() => null)));
      const rawAll = batches.flatMap((b) => (b ? b.items : []));
      const engProviders = new Set(['watched', 'flicx', 'bingebang', 'levidia', 'tonitrus', 'bingy', 'streamingunity']);
      const dedupedPool = mergeAndDedupeMediaCatalog(
        rawAll.filter((x) => x.sourceProvider && engProviders.has(x.sourceProvider)),
        mergeAndDedupeMediaCatalog(
          rawAll.filter(
            (x) =>
              x.sourceProvider !== 'fanpelis' &&
              (!x.sourceProvider || !engProviders.has(x.sourceProvider))
          ),
          rawAll.filter((x) => x.sourceProvider === 'fanpelis')
        )
      );
      const paged = filterAndPaginateLaMovieCatalog(dedupedPool, {
        letter,
        genre: genreFilter,
        page,
        pageSize,
      });
      const payload = {
        items: paged.items,
        totalCount: paged.totalCount,
        totalPages: paged.totalPages,
        page: paged.page,
        hasMore: paged.page < paged.totalPages,
        source: 'live' as const,
      };
      listCache.set(key, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      const fb = LAMOVIE_FALLBACK_ITEMS.filter((item) => {
        if (section === 'movies') return item.mediaType === 'movies';
        if (section === 'series') return item.mediaType === 'tvshows';
        if (q) return item.title.toLowerCase().includes(q.toLowerCase());
        return true;
      });
      const paged = filterAndPaginateLaMovieCatalog(fb.length > 0 ? fb : LAMOVIE_FALLBACK_ITEMS, {
        letter,
        genre: genreFilter,
        q,
        page,
        pageSize,
      });
      res.json({
        items: paged.items,
        totalCount: paged.totalCount,
        totalPages: paged.totalPages,
        page: paged.page,
        hasMore: false,
        source: 'fallback',
      });
    }
  });

  app.get('/api/lamovie/detail', async (req, res) => {
    const postId = Number(req.query.id ?? 0);
    const slug = String(req.query.slug ?? '').trim();
    const provider = String(req.query.provider ?? 'lamovie').trim().toLowerCase();
    const altProvider = String(req.query.altProvider ?? '').trim().toLowerCase();
    const altId = Number(req.query.altId ?? 0) || 0;
    const altSlug = String(req.query.altSlug ?? '').trim();
    const mediaType = String(req.query.type ?? 'movies') === 'tvshows' ? 'tvshows' : 'movies';
    const season = Math.max(1, Number(req.query.season ?? 1) || 1);
    const requestedEpisodeId = Number(req.query.episodeId ?? 0) || 0;
    const requestedEpisodeNum =
      Math.max(0, Number(req.query.episodeNum ?? 0) || 0) ||
      (requestedEpisodeId >= 10000 ? Math.max(1, requestedEpisodeId % 10000) : 1);
    if (!postId && !slug) {
      res.status(400).json({ error: 'Missing id or slug' });
      return;
    }

    const lmHeaders = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
      Referer: 'https://lamovie.org/',
      Accept: 'application/json',
    };
    const fpHeaders = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
      Referer: 'https://fanpelis.to/',
      Accept: 'application/json',
    };

    interface DetailBundle {
      id: number;
      overview: string;
      trailer: string;
      logoUrl?: string;
      actors?: string[];
      seasonDetails?: Array<{ seasonNumber: number; name: string }>;
      upNextMovie?: LaMovieMediaItem['upNextMovie'];
      seasons: number[];
      episodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }>;
      embeds: Array<{ url: string; server?: string; quality?: string; language?: string }>;
    }

    const fetchLaMovieBundle = async (
      targetId: number,
      targetSlug: string,
      fetchEpisodes: boolean
    ): Promise<DetailBundle> => {
      let resolvedId = targetId;
      let singleData: Record<string, unknown> = {};
      if (targetSlug) {
        const sRes = await fetch(
          `${LAMOVIE_API_BASE}/single/${mediaType}?slug=${encodeURIComponent(targetSlug)}&postType=${mediaType}`,
          { signal: AbortSignal.timeout(4500), headers: lmHeaders }
        ).catch(() => null);
        if (sRes && sRes.ok) {
          const sJson = (await sRes.json()) as { data?: Record<string, unknown> };
          if (sJson?.data) {
            singleData = sJson.data;
            if (!resolvedId && typeof sJson.data._id === 'number') resolvedId = sJson.data._id;
          }
        }
      }

      let episodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }> = [];
      let seasons: number[] = [];
      let playerTargetId = requestedEpisodeId || resolvedId;

      const parseSeasonNum = (s: unknown): number => {
        if (typeof s === 'number') return s;
        if (s && typeof s === 'object') {
          const obj = s as { season_number?: unknown; season?: unknown; number?: unknown; name?: unknown };
          const candidate = obj.season_number ?? obj.season ?? obj.number ?? obj.name ?? '';
          const n = Number(String(candidate).replace(/[^\d]/g, ''));
          return Number.isFinite(n) ? n : 0;
        }
        const n = Number(String(s ?? '').replace(/[^\d]/g, ''));
        return Number.isFinite(n) ? n : 0;
      };

      if (fetchEpisodes && mediaType === 'tvshows' && resolvedId) {
        const epRes = await fetch(
          `${LAMOVIE_API_BASE}/single/episodes/list?_id=${resolvedId}&season=${season}&page=1&postsPerPage=100`,
          { signal: AbortSignal.timeout(4500), headers: lmHeaders }
        ).catch(() => null);
        if (epRes && epRes.ok) {
          const epJson = (await epRes.json()) as {
            data?: {
              posts?: Array<{ _id: number; episode_number?: number; title: string; overview?: string }>;
              seasons?: Array<number | string | Record<string, unknown>>;
            };
          };
          episodes = (epJson?.data?.posts || []).map((ep, idx) => ({
            ...ep,
            episodeNumber: Number(ep.episode_number || idx + 1),
          }));
          const rawSeasons = [
            ...(Array.isArray(epJson?.data?.seasons) ? epJson.data.seasons : []),
            ...(Array.isArray(singleData?.seasons) ? (singleData.seasons as unknown[]) : []),
          ];
          if (rawSeasons.length === 0 && typeof singleData?.number_of_seasons === 'number') {
            for (let i = 1; i <= Number(singleData.number_of_seasons); i++) rawSeasons.push(i);
          }
          seasons = Array.from(
            new Set(rawSeasons.map(parseSeasonNum).filter((n) => Number.isFinite(n) && n >= 1))
          ).sort((a, b) => a - b);
          if (seasons.length <= 1 && (singleData?.title || targetSlug)) {
            const lookupTitle = String(singleData?.title || targetSlug.replace(/-/g, ' ')).trim();
            const tmdbMatch = await resolveTmdbIdByTitle(lookupTitle, 'tvshows').catch(() => 0);
            if (tmdbMatch) {
              const tRes = await fetch(
                `${MOVIEDECK_TMDB_API_BASE}/tv/${tmdbMatch}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
                { signal: AbortSignal.timeout(3500) }
              ).catch(() => null);
              if (tRes && tRes.ok) {
                const tj = (await tRes.json()) as { seasons?: Array<{ season_number?: number }>; number_of_seasons?: number };
                const tmdbSeasons = (tj.seasons || [])
                  .map((x) => Number(x?.season_number || 0))
                  .filter((n) => n >= 1);
                if (tmdbSeasons.length > seasons.length) {
                  seasons = Array.from(new Set([...seasons, ...tmdbSeasons])).sort((a, b) => a - b);
                } else if (Number(tj.number_of_seasons || 0) > seasons.length) {
                  for (let i = 1; i <= Number(tj.number_of_seasons); i++) {
                    if (!seasons.includes(i)) seasons.push(i);
                  }
                  seasons.sort((a, b) => a - b);
                }
              }
            }
          }
          if (seasons.length === 0 && (episodes.length > 0 || season > 1)) seasons = [season];
          if (!requestedEpisodeId && episodes[0]?._id) playerTargetId = episodes[0]._id;
        }
      }

      let embeds: Array<{ url: string; server?: string; quality?: string; language?: string }> = [];
      if (playerTargetId) {
        const pRes = await fetch(`${LAMOVIE_API_BASE}/player?postId=${playerTargetId}&demo=0`, {
          signal: AbortSignal.timeout(4500),
          headers: lmHeaders,
        }).catch(() => null);
        if (pRes && pRes.ok) {
          const pJson = (await pRes.json()) as {
            data?: { embeds?: Array<{ url: string; server?: string; quality?: string; language?: string }> };
          };
          embeds = (pJson?.data?.embeds || [])
            .filter((e) => Boolean(e?.url))
            .map((e) => ({ ...e, server: e.server || 'LaMovie' }));
        }
      }

      const lmRawLogo = String(
        (singleData?.images as { logo?: string } | undefined)?.logo || ''
      ).trim();
      const lmLogoUrl = lmRawLogo
        ? `/api/feeds/image?url=${encodeURIComponent(
            lmRawLogo.startsWith('http')
              ? lmRawLogo
              : `https://lamovie.org/wp-content/uploads${lmRawLogo.startsWith('/') ? '' : '/'}${lmRawLogo}`
          )}`
        : '';

      return {
        id: resolvedId,
        overview: String(singleData.overview || ''),
        trailer: String(singleData.trailer || ''),
        logoUrl: lmLogoUrl,
        seasons,
        episodes,
        embeds,
      };
    };

    const fetchFanpelisBundle = async (
      targetId: number,
      targetSlug: string,
      fetchEpisodes: boolean
    ): Promise<DetailBundle> => {
      let resolvedId = targetId;
      let singleData: Record<string, unknown> = {};
      if (resolvedId) {
        const sRes = await fetch(`${FANPELIS_API_BASE}/single?post_id=${resolvedId}`, {
          signal: AbortSignal.timeout(4500),
          headers: fpHeaders,
        }).catch(() => null);
        if (sRes && sRes.ok) {
          const sJson = (await sRes.json()) as { data?: Record<string, unknown> };
          if (sJson?.data) singleData = sJson.data;
        }
      } else if (targetSlug) {
        const sr = await fetch(
          `${FANPELIS_API_BASE}/search?q=${encodeURIComponent(targetSlug.replace(/-/g, ' '))}&post_type=any&posts_per_page=10`,
          { signal: AbortSignal.timeout(4500), headers: fpHeaders }
        ).catch(() => null);
        if (sr && sr.ok) {
          const srJson = (await sr.json()) as { data?: { posts?: Array<{ _id?: number; slug?: string; overview?: string }> } };
          const hit = (srJson?.data?.posts || []).find((p) => p.slug === targetSlug) || srJson?.data?.posts?.[0];
          if (hit?._id) {
            resolvedId = Number(hit._id);
            singleData = hit as Record<string, unknown>;
          }
        }
      }

      let episodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }> = [];
      let seasons: number[] = [];
      let playerTargetId = requestedEpisodeId || resolvedId;

      if (fetchEpisodes && mediaType === 'tvshows' && resolvedId) {
        const epRes = await fetch(`${FANPELIS_API_BASE}/episodes?post_id=${resolvedId}`, {
          signal: AbortSignal.timeout(4500),
          headers: fpHeaders,
        }).catch(() => null);
        if (epRes && epRes.ok) {
          const epJson = (await epRes.json()) as {
            data?: Array<{
              _id?: number;
              title?: string;
              season_number?: string | number;
              episode_number?: string | number;
              overview?: string;
            }>;
          };
          const allEps = Array.isArray(epJson?.data) ? epJson.data : [];
          seasons = Array.from(
            new Set(allEps.map((e) => Number(e.season_number)).filter((n) => Number.isFinite(n) && n >= 1))
          ).sort((a, b) => a - b);
          const targetSeason = seasons.includes(season) ? season : seasons[0] || season;
          episodes = allEps
            .filter((e) => Number(e.season_number || 1) === targetSeason)
            .sort((a, b) => Number(a.episode_number || 0) - Number(b.episode_number || 0))
            .map((e, idx) => ({
              _id: Number(e._id),
              episodeNumber: Number(e.episode_number || idx + 1),
              title: String(e.title || `Episodio ${e.episode_number || idx + 1}`),
              overview: e.overview ? String(e.overview) : undefined,
            }));
          if (!requestedEpisodeId && episodes[0]?._id) {
            playerTargetId = episodes[0]._id;
          }
        }
      }

      let embeds: Array<{ url: string; server?: string; quality?: string; language?: string }> = [];
      if (playerTargetId) {
        const pRes = await fetch(`${FANPELIS_API_BASE}/player?post_id=${playerTargetId}&_any=1`, {
          signal: AbortSignal.timeout(4500),
          headers: fpHeaders,
        }).catch(() => null);
        if (pRes && pRes.ok) {
          const pJson = (await pRes.json()) as {
            data?: {
              embeds?: Array<{ url?: string; server?: string; quality?: string; lang?: string; language?: string }>;
            };
          };
          embeds = (pJson?.data?.embeds || [])
            .filter((e) => Boolean(e?.url))
            .map((e) => ({
              url: String(e.url),
              server: e.server || 'Fanpelis',
              quality: e.quality,
              language: e.language || e.lang,
            }));
        }
      }

      const fpRawLogo = String(
        (singleData?.images as { logo?: string } | undefined)?.logo || ''
      ).trim();
      const fpLogoUrl = fpRawLogo
        ? `/api/feeds/image?url=${encodeURIComponent(
            fpRawLogo.startsWith('http')
              ? fpRawLogo
              : `https://fanpelis.to/wp-content/uploads${fpRawLogo.startsWith('/') ? '' : '/'}${fpRawLogo}`
          )}`
        : '';

      return {
        id: resolvedId,
        overview: String(singleData.overview || ''),
        trailer: String(singleData.trailer || ''),
        logoUrl: fpLogoUrl,
        seasons,
        episodes,
        embeds,
      };
    };

    const crossMatchLaMovieAndFanpelis = async (
      queries: string[],
      targetMediaType: 'movies' | 'tvshows',
      fetchEp = false
    ) => {
      const uniqueQs = Array.from(new Set(queries.map((q) => q.trim()).filter(Boolean))).slice(0, 2);
      const outEmbeds: Array<{ url: string; server?: string; quality?: string; language?: string }> = [];
      let foundOverview = '';
      let foundSeasons: number[] = [];
      let foundEpisodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }> = [];
      if (uniqueQs.length === 0) {
        return { embeds: outEmbeds, overview: foundOverview, seasons: foundSeasons, episodes: foundEpisodes };
      }

      await Promise.all(
        uniqueQs.map(async (qStr) => {
          const [lmSearch, fpSearch] = await Promise.all([
            fetch(
              `${LAMOVIE_API_BASE}/search?q=${encodeURIComponent(qStr)}&postType=${targetMediaType}&postsPerPage=3&page=1`,
              { signal: AbortSignal.timeout(3800), headers: lmHeaders }
            ).catch(() => null),
            fetch(
              `${FANPELIS_API_BASE}/search?q=${encodeURIComponent(qStr)}&post_type=${targetMediaType}&posts_per_page=3&page=1`,
              { signal: AbortSignal.timeout(3800), headers: fpHeaders }
            ).catch(() => null),
          ]);
          if (lmSearch && lmSearch.ok) {
            const lmJson = (await lmSearch.json()) as { data?: { posts?: Array<{ _id?: number; slug?: string }> } };
            const bestPost = lmJson?.data?.posts?.[0];
            if (bestPost?._id && bestPost?.slug) {
              const matchedLm = await fetchLaMovieBundle(Number(bestPost._id), bestPost.slug, fetchEp).catch(() => null);
              if (matchedLm) {
                if (matchedLm.embeds?.length) outEmbeds.push(...matchedLm.embeds);
                if (!foundOverview && matchedLm.overview) foundOverview = matchedLm.overview;
                if (foundSeasons.length === 0 && matchedLm.seasons.length > 0) foundSeasons = matchedLm.seasons;
                if (foundEpisodes.length === 0 && matchedLm.episodes.length > 0) foundEpisodes = matchedLm.episodes;
              }
            }
          }
          if (fpSearch && fpSearch.ok) {
            const fpJson = (await fpSearch.json()) as { data?: { posts?: Array<{ _id?: number; slug?: string }> } };
            const bestFp = fpJson?.data?.posts?.[0];
            if (bestFp?._id && bestFp?.slug) {
              const matchedFp = await fetchFanpelisBundle(Number(bestFp._id), bestFp.slug, fetchEp).catch(() => null);
              if (matchedFp) {
                if (matchedFp.embeds?.length) outEmbeds.push(...matchedFp.embeds);
                if (!foundOverview && matchedFp.overview) foundOverview = matchedFp.overview;
                if (foundSeasons.length === 0 && matchedFp.seasons.length > 0) foundSeasons = matchedFp.seasons;
                if (foundEpisodes.length === 0 && matchedFp.episodes.length > 0) foundEpisodes = matchedFp.episodes;
              }
            }
          }
        })
      );
      return { embeds: outEmbeds, overview: foundOverview, seasons: foundSeasons, episodes: foundEpisodes };
    };

    const titlesFuzzyMatch = (hintTitle: string, candidateTitle: string): boolean => {
      const norm = (s: string) =>
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3);
      const a = norm(hintTitle);
      const b = new Set(norm(candidateTitle));
      if (a.length === 0 || b.size === 0) return true;
      return a.some((w) => b.has(w));
    };

    const fetchMovieDeckBundle = async (
      targetId: number,
      targetSlug: string,
      fetchEpisodes: boolean,
      hintTitle = '',
      verifyTmdbMatch = false
    ): Promise<DetailBundle> => {
      let tmdbId = targetId || Number(targetSlug) || 0;
      const endpointType = mediaType === 'tvshows' ? 'tv' : 'movie';
      let localizedHint: { tmdbId: number; enTitle: string; esTitle: string } | null = null;

      // BingeBang uses internal IDs (e.g. 68733 instead of TMDB 1726); verify or resolve by title
      if ((verifyTmdbMatch || !tmdbId) && hintTitle) {
        let shouldResolveByTitle = !tmdbId;
        if (tmdbId && verifyTmdbMatch) {
          const checkRes = await fetch(
            `${MOVIEDECK_TMDB_API_BASE}/${endpointType}/${tmdbId}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
            { signal: AbortSignal.timeout(3500) }
          ).catch(() => null);
          if (!checkRes || !checkRes.ok) {
            shouldResolveByTitle = true;
          } else {
            const cj = (await checkRes.json()) as { title?: string; name?: string; original_title?: string; original_name?: string };
            const tmdbName = `${cj.title || ''} ${cj.name || ''} ${cj.original_title || ''} ${cj.original_name || ''}`.trim();
            if (!titlesFuzzyMatch(hintTitle, tmdbName)) {
              shouldResolveByTitle = true;
            }
          }
        }
        if (shouldResolveByTitle) {
          localizedHint = await resolveTmdbLocalizedTitles(hintTitle, mediaType).catch(() => ({
            tmdbId: 0,
            enTitle: hintTitle,
            esTitle: hintTitle,
          }));
          if (localizedHint.tmdbId > 0) {
            tmdbId = localizedHint.tmdbId;
          }
        }
      }

      if (!tmdbId) {
        return { id: 0, overview: '', trailer: '', seasons: [], episodes: [], embeds: [] };
      }
      const endpoint = mediaType === 'tvshows' ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
      const detailRes = await fetch(
        `${MOVIEDECK_TMDB_API_BASE}${endpoint}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US&append_to_response=videos,credits,recommendations`,
        { signal: AbortSignal.timeout(5500) }
      ).catch(() => null);
      if (!detailRes || !detailRes.ok) {
        const crossFallback = hintTitle
          ? await crossMatchLaMovieAndFanpelis([hintTitle], mediaType, fetchEpisodes).catch(() => ({
              embeds: [],
              overview: '',
              seasons: [],
              episodes: [],
            }))
          : { embeds: [], overview: '', seasons: [], episodes: [] };
        return {
          id: tmdbId,
          overview: crossFallback.overview,
          trailer: '',
          seasons: crossFallback.seasons,
          episodes: crossFallback.episodes,
          embeds: [
            ...buildMovieDeckEmbedCandidates(tmdbId, mediaType, season, requestedEpisodeNum),
            ...crossFallback.embeds,
          ],
        };
      }
      const d = (await detailRes.json()) as {
        id?: number;
        title?: string;
        name?: string;
        overview?: string;
        number_of_seasons?: number;
        seasons?: Array<{ season_number?: number; name?: string }>;
        credits?: { cast?: Array<{ name?: string }> };
        belongs_to_collection?: { id?: number; name?: string } | null;
        recommendations?: { results?: Array<{ id?: number; title?: string; release_date?: string }> };
        videos?: { results?: Array<{ site?: string; key?: string; type?: string }> };
      };
      const titleForCrossMatch = String(d.title || d.name || hintTitle || '').trim();
      const actors = Array.isArray(d.credits?.cast)
        ? d.credits!.cast.map((c) => String(c?.name || '').trim()).filter(Boolean).slice(0, 2)
        : [];
      const seasonDetails = Array.isArray(d.seasons)
        ? d.seasons
            .filter((s) => Number(s?.season_number || 0) >= 1)
            .map((s) => ({
              seasonNumber: Number(s!.season_number!),
              name: String(s?.name || '').trim(),
            }))
            .sort((a, b) => a.seasonNumber - b.seasonNumber)
        : [];
      const resolveMovieLogo = async (targetMovieId: number): Promise<string | undefined> => {
        try {
          const imgRes = await fetch(
            `${MOVIEDECK_TMDB_API_BASE}/movie/${targetMovieId}/images?api_key=${MOVIEDECK_TMDB_API_KEY}`,
            { signal: AbortSignal.timeout(2500) }
          ).catch(() => null);
          if (!imgRes || !imgRes.ok) return undefined;
          const imgJson = (await imgRes.json()) as {
            logos?: Array<{ file_path?: string; iso_639_1?: string | null }>;
          };
          const logos = Array.isArray(imgJson.logos) ? imgJson.logos : [];
          const pickedLogo =
            logos.find((l) => l?.file_path && l.iso_639_1 === 'en') ||
            logos.find((l) => Boolean(l?.file_path));
          return pickedLogo?.file_path
            ? `https://image.tmdb.org/t/p/w500${pickedLogo.file_path.replace(/\.svg$/i, '.png')}`
            : undefined;
        } catch {
          return undefined;
        }
      };
      let upNextMovie: LaMovieMediaItem['upNextMovie'] | undefined;
      if (mediaType === 'movies' && d.belongs_to_collection?.id) {
        try {
          const colRes = await fetch(
            `${MOVIEDECK_TMDB_API_BASE}/collection/${d.belongs_to_collection.id}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
            { signal: AbortSignal.timeout(3500) }
          ).catch(() => null);
          if (colRes && colRes.ok) {
            const colJson = (await colRes.json()) as {
              parts?: Array<{ id?: number; title?: string; release_date?: string }>;
            };
            const parts = [...(colJson.parts || [])]
              .filter((p) => p?.id && p?.title)
              .sort((a, b) => String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')));
            const curPartIdx = parts.findIndex((p) => Number(p.id) === tmdbId);
            const nextPart = curPartIdx >= 0 && curPartIdx + 1 < parts.length ? parts[curPartIdx + 1] : undefined;
            if (nextPart?.id && nextPart.title) {
              const nextIdNum = Number(nextPart.id);
              upNextMovie = {
                id: `watched-movies-${nextIdNum}`,
                postId: nextIdNum,
                slug: String(nextIdNum),
                title: nextPart.title,
                year: String(nextPart.release_date || '').match(/\b(19|20)\d{2}\b/)?.[0],
                logoUrl: await resolveMovieLogo(nextIdNum),
                sourceProvider: 'watched',
              };
            }
          }
        } catch {
          // ignore collection lookup errors
        }
      }
      if (mediaType === 'movies' && !upNextMovie && Array.isArray(d.recommendations?.results)) {
        const rec = d.recommendations!.results.find(
          (r) => r?.id && r?.title && Number(r.id) !== tmdbId
        );
        if (rec?.id && rec.title) {
          const recIdNum = Number(rec.id);
          upNextMovie = {
            id: `watched-movies-${recIdNum}`,
            postId: recIdNum,
            slug: String(recIdNum),
            title: rec.title,
            year: String(rec.release_date || '').match(/\b(19|20)\d{2}\b/)?.[0],
            logoUrl: await resolveMovieLogo(recIdNum),
            sourceProvider: 'watched',
          };
        }
      }

      let trailer = '';
      const ytList = (d.videos?.results || []).filter(
        (v) => String(v?.site || '').toLowerCase() === 'youtube' && Boolean(v?.key)
      );
      const preferredYt =
        ytList.find((v) => String(v.type || '').toLowerCase() === 'trailer') || ytList[0];
      if (preferredYt?.key) {
        trailer = `https://www.youtube.com/watch?v=${preferredYt.key}`;
      }

      let seasons: number[] = [];
      let episodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }> = [];
      let resolvedSeason = season;
      if (mediaType === 'tvshows') {
        seasons = (d.seasons || [])
          .map((s) => Number(s?.season_number || 0))
          .filter((n) => n >= 1)
          .sort((a, b) => a - b);
        if (seasons.length === 0 && Number(d.number_of_seasons || 0) >= 1) {
          for (let i = 1; i <= Number(d.number_of_seasons); i++) seasons.push(i);
        }
        resolvedSeason = seasons.includes(season) ? season : seasons[0] || season;
        if (fetchEpisodes) {
          const sRes = await fetch(
            `${MOVIEDECK_TMDB_API_BASE}/tv/${tmdbId}/season/${resolvedSeason}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
            { signal: AbortSignal.timeout(5500) }
          ).catch(() => null);
          if (sRes && sRes.ok) {
            const sJson = (await sRes.json()) as {
              episodes?: Array<{ id?: number; episode_number?: number; name?: string; overview?: string }>;
            };
            episodes = (sJson.episodes || []).map((ep, idx) => {
              const epN = Number(ep?.episode_number || idx + 1);
              return {
                _id: resolvedSeason * 10000 + epN,
                episodeNumber: epN,
                title: String(ep?.name || `Episode ${epN}`),
                overview: ep?.overview ? String(ep.overview) : undefined,
              };
            });
          }
        }
      }

      const locTitles = localizedHint || (titleForCrossMatch ? await resolveTmdbLocalizedTitles(titleForCrossMatch, mediaType, tmdbId).catch(() => ({ tmdbId, enTitle: titleForCrossMatch, esTitle: titleForCrossMatch })) : { tmdbId, enTitle: '', esTitle: '' });

      const [mdEmbeds, watchedRes, crossRes] = await Promise.all([
        Promise.resolve(
          buildMovieDeckEmbedCandidates(tmdbId, mediaType, resolvedSeason, requestedEpisodeNum)
        ),
        fetchWatchedVodStreams(tmdbId, mediaType, resolvedSeason, requestedEpisodeNum).catch(() => ({
          embeds: [] as Array<{ url: string; server?: string; quality?: string; language?: string }>,
          logoUrl: '',
        })),
        crossMatchLaMovieAndFanpelis(
          [locTitles.enTitle || titleForCrossMatch, locTitles.esTitle],
          mediaType,
          false
        ).catch(() => ({ embeds: [], overview: '', seasons: [], episodes: [] })),
      ]);

      return {
        id: tmdbId,
        overview: String(d.overview || crossRes.overview || ''),
        trailer,
        logoUrl: watchedRes.logoUrl || '',
        actors,
        seasonDetails,
        upNextMovie,
        seasons,
        episodes,
        embeds: [...watchedRes.embeds, ...mdEmbeds, ...crossRes.embeds],
      };
    };

    const fetchAnimeDetailBundle = async (
      rawAnimeId: number,
      animeTitleHint: string,
      fetchEpisodes: boolean,
      isExplicitAniListSlug = false
    ): Promise<DetailBundle> => {
      const animeMap = await fetchWatchedAnimeMap();
      const mapped = animeMap[String(rawAnimeId)];
      let resolvedTmdbId = mapped && typeof mapped[1] === 'number' ? Number(mapped[1]) : 0;
      const mappedSeason = mapped && typeof mapped[2] === 'number' && mapped[2] >= 1 ? Number(mapped[2]) : season;
      let resolvedMediaType: 'movies' | 'tvshows' =
        mapped && mapped[0] === 1 ? 'movies' : mediaType;

      let cleanHint = cleanAnimeSearchTitle(
        animeTitleHint.replace(/^anime-/i, '').replace(/[-_]+/g, ' ')
      );
      if (!resolvedTmdbId && (!cleanHint || /^\d+$/.test(cleanHint) || isExplicitAniListSlug)) {
        const aniRes = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          signal: AbortSignal.timeout(4500),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: 'query ($id: Int) { Media(id: $id, type: ANIME) { format title { english romaji } } }',
            variables: { id: rawAnimeId },
          }),
        }).catch(() => null);
        if (aniRes && aniRes.ok) {
          const aniJson = (await aniRes.json()) as {
            data?: { Media?: { format?: string; title?: { english?: string; romaji?: string } } };
          };
          const aniName = String(
            aniJson?.data?.Media?.title?.english || aniJson?.data?.Media?.title?.romaji || ''
          ).trim();
          if (aniName) {
            cleanHint = cleanAnimeSearchTitle(aniName);
          }
          if (String(aniJson?.data?.Media?.format || '').toUpperCase() === 'MOVIE') {
            resolvedMediaType = 'movies';
          }
        }
      }

      // If item came from Watched TMDB Anime catalog (numeric ID that's already TMDB ID, not AniList ID)
      if (!resolvedTmdbId && !isExplicitAniListSlug && rawAnimeId > 0) {
        const ep = resolvedMediaType === 'movies' ? 'movie' : 'tv';
        const directCheck = await fetch(
          `${MOVIEDECK_TMDB_API_BASE}/${ep}/${rawAnimeId}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
          { signal: AbortSignal.timeout(3500) }
        ).catch(() => null);
        if (directCheck && directCheck.ok) {
          const dj = (await directCheck.json()) as { title?: string; name?: string };
          const dTitle = String(dj.title || dj.name || '').trim();
          if (!cleanHint || /^\d+$/.test(cleanHint) || titlesFuzzyMatch(cleanHint, dTitle)) {
            resolvedTmdbId = rawAnimeId;
            if (!cleanHint || /^\d+$/.test(cleanHint)) cleanHint = dTitle;
          }
        }
      }

      if (!resolvedTmdbId && cleanHint) {
        const srRes = await fetch(
          `${MOVIEDECK_TMDB_API_BASE}/search/multi?api_key=${MOVIEDECK_TMDB_API_KEY}&query=${encodeURIComponent(cleanHint)}&include_adult=false`,
          { signal: AbortSignal.timeout(4500) }
        ).catch(() => null);
        if (srRes && srRes.ok) {
          const srJson = (await srRes.json()) as {
            results?: Array<{ id?: number; media_type?: string }>;
          };
          const hit = (srJson.results || []).find(
            (r) => r?.id && (r.media_type === 'tv' || r.media_type === 'movie')
          );
          if (hit?.id) {
            resolvedTmdbId = Number(hit.id);
            resolvedMediaType = hit.media_type === 'movie' ? 'movies' : 'tvshows';
          }
        }
      }

      if (!resolvedTmdbId) {
        const crossOnly = cleanHint
          ? await crossMatchLaMovieAndFanpelis([cleanHint], resolvedMediaType, fetchEpisodes).catch(() => ({
              embeds: [],
              overview: '',
              seasons: [1],
              episodes: [],
            }))
          : { embeds: [], overview: '', seasons: [1], episodes: [] };
        return {
          id: rawAnimeId,
          overview: crossOnly.overview,
          trailer: '',
          seasons: crossOnly.seasons.length > 0 ? crossOnly.seasons : [1],
          episodes: crossOnly.episodes,
          embeds: crossOnly.embeds,
        };
      }

      const endpoint = resolvedMediaType === 'tvshows' ? `/tv/${resolvedTmdbId}` : `/movie/${resolvedTmdbId}`;
      const detailRes = await fetch(
        `${MOVIEDECK_TMDB_API_BASE}${endpoint}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US&append_to_response=videos`,
        { signal: AbortSignal.timeout(5500) }
      ).catch(() => null);

      let overview = '';
      let trailer = '';
      let canonicalTitle = cleanHint;
      let seasonsOut: number[] = [];
      let episodesOut: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }> = [];
      const targetSeason = season > 1 ? season : mappedSeason;

      if (detailRes && detailRes.ok) {
        const d = (await detailRes.json()) as {
          title?: string;
          name?: string;
          overview?: string;
          number_of_seasons?: number;
          seasons?: Array<{ season_number?: number }>;
          videos?: { results?: Array<{ site?: string; key?: string; type?: string }> };
        };
        if (d.title || d.name) canonicalTitle = String(d.title || d.name || cleanHint).trim();
        overview = String(d.overview || '');
        const ytList = (d.videos?.results || []).filter(
          (v) => String(v?.site || '').toLowerCase() === 'youtube' && Boolean(v?.key)
        );
        const preferredYt = ytList.find((v) => String(v.type || '').toLowerCase() === 'trailer') || ytList[0];
        if (preferredYt?.key) trailer = `https://www.youtube.com/watch?v=${preferredYt.key}`;

        if (resolvedMediaType === 'tvshows') {
          seasonsOut = (d.seasons || [])
            .map((s) => Number(s?.season_number || 0))
            .filter((n) => n >= 1)
            .sort((a, b) => a - b);
          if (seasonsOut.length === 0 && Number(d.number_of_seasons || 0) >= 1) {
            for (let i = 1; i <= Number(d.number_of_seasons); i++) seasonsOut.push(i);
          }
          const finalSeason = seasonsOut.includes(targetSeason) ? targetSeason : seasonsOut[0] || targetSeason;
          if (fetchEpisodes) {
            const sRes = await fetch(
              `${MOVIEDECK_TMDB_API_BASE}/tv/${resolvedTmdbId}/season/${finalSeason}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
              { signal: AbortSignal.timeout(5500) }
            ).catch(() => null);
            if (sRes && sRes.ok) {
              const sJson = (await sRes.json()) as {
                episodes?: Array<{ episode_number?: number; name?: string; overview?: string }>;
              };
              episodesOut = (sJson.episodes || []).map((ep, idx) => {
                const epN = Number(ep?.episode_number || idx + 1);
                return {
                  _id: finalSeason * 10000 + epN,
                  episodeNumber: epN,
                  title: String(ep?.name || `Episode ${epN}`),
                  overview: ep?.overview ? String(ep.overview) : undefined,
                };
              });
            }
          }
        }
      }

      const locAnimeTitles = await resolveTmdbLocalizedTitles(
        canonicalTitle || cleanHint,
        resolvedMediaType,
        resolvedTmdbId
      ).catch(() => ({ tmdbId: resolvedTmdbId, enTitle: canonicalTitle || cleanHint, esTitle: cleanHint }));

      const [watchedRes, mdEmbeds, crossRes] = await Promise.all([
        fetchWatchedVodStreams(resolvedTmdbId, resolvedMediaType, targetSeason, requestedEpisodeNum).catch(() => ({
          embeds: [] as Array<{ url: string; server?: string; quality?: string; language?: string }>,
          logoUrl: '',
        })),
        Promise.resolve(buildMovieDeckEmbedCandidates(resolvedTmdbId, resolvedMediaType, targetSeason, requestedEpisodeNum)),
        crossMatchLaMovieAndFanpelis(
          [cleanHint, locAnimeTitles.enTitle, locAnimeTitles.esTitle],
          resolvedMediaType,
          episodesOut.length === 0 && fetchEpisodes
        ).catch(() => ({ embeds: [], overview: '', seasons: [], episodes: [] })),
      ]);

      return {
        id: resolvedTmdbId,
        overview: overview || crossRes.overview,
        trailer,
        logoUrl: watchedRes.logoUrl || '',
        seasons: seasonsOut.length > 0 ? seasonsOut : crossRes.seasons,
        episodes: episodesOut.length > 0 ? episodesOut : crossRes.episodes,
        embeds: [...watchedRes.embeds, ...mdEmbeds, ...crossRes.embeds],
      };
    };

    try {
      const titleHint = String(req.query.title ?? '').trim();
      const audioLang: 'es' | 'en' = String(req.query.audio ?? 'es').trim().toLowerCase() === 'en' ? 'en' : 'es';

      const fetchFliCxDetailBundle = async (targetSlug: string): Promise<DetailBundle> => {
        const derivedTitle = titleHint || targetSlug.replace(/-\d{4}$/, '').replace(/-/g, ' ').trim();
        const fliRes = await resolveFliCxWatchBundle(targetSlug || derivedTitle, mediaType, season, requestedEpisodeNum).catch(() => ({
          streamUrl: '',
          subtitles: [] as SubtitleTrackItem[],
          slug: targetSlug,
        }));
        const tmdbMatchId = derivedTitle ? await resolveTmdbIdByTitle(derivedTitle, mediaType).catch(() => 0) : 0;
        const tmdbExtra = tmdbMatchId
          ? await fetchMovieDeckBundle(tmdbMatchId, String(tmdbMatchId), true, derivedTitle, false).catch(() => null)
          : null;
        const fliEmbeds = fliRes.streamUrl
          ? [
              {
                url: `/api/watched/hls?url=${encodeURIComponent(fliRes.streamUrl)}`,
                server: 'Fli.cx HD',
                quality: 'HD',
                language: 'EN',
              },
            ]
          : [];
        return {
          id: tmdbMatchId || postId,
          overview: tmdbExtra?.overview || '',
          trailer: tmdbExtra?.trailer || '',
          logoUrl: tmdbExtra?.logoUrl || '',
          seasons: tmdbExtra?.seasons || [1],
          episodes: tmdbExtra?.episodes || [],
          embeds: [...fliEmbeds, ...(tmdbExtra?.embeds || [])],
        };
      };

      const fetchLevidiaDetailBundle = async (targetSlug: string): Promise<DetailBundle> => {
        const derivedTitle = titleHint || targetSlug.replace(/-\d{4}$/, '').replace(/-/g, ' ').trim();
        const levUrl = `https://www.levidia.ch/${mediaType === 'tvshows' ? 'tv-show' : 'movie'}.php?watch=${encodeURIComponent(targetSlug)}`;
        const [directMp4, tmdbMatchId] = await Promise.all([
          resolveLevidiaDirectStream(levUrl).catch(() => ''),
          derivedTitle ? resolveTmdbIdByTitle(derivedTitle, mediaType).catch(() => 0) : Promise.resolve(0),
        ]);
        const tmdbExtra = tmdbMatchId
          ? await fetchMovieDeckBundle(tmdbMatchId, String(tmdbMatchId), true, derivedTitle, false).catch(() => null)
          : null;
        const levEmbeds = directMp4
          ? [
              {
                url: `/api/watched/hls?url=${encodeURIComponent(directMp4)}`,
                server: 'Levidia Direct',
                quality: 'HD',
                language: 'EN',
              },
            ]
          : [];
        return {
          id: tmdbMatchId || postId,
          overview: tmdbExtra?.overview || '',
          trailer: tmdbExtra?.trailer || '',
          logoUrl: tmdbExtra?.logoUrl || '',
          seasons: tmdbExtra?.seasons || [1],
          episodes: tmdbExtra?.episodes || [],
          embeds: [...levEmbeds, ...(tmdbExtra?.embeds || [])],
        };
      };

      let tonDetailSubtitles: SubtitleTrackItem[] = [];
      const fetchTonitrusDetailBundle = async (targetId: number, targetSlug = ''): Promise<DetailBundle> => {
        const lookupKey = targetSlug && targetSlug !== '0' ? targetSlug : targetId;
        const [ton, tonPlaybackEmbeds] = await Promise.all([
          fetchTonitrusDetail(lookupKey).catch(() => ({ tmdbId: 0, overview: '', subtitles: [] as SubtitleTrackItem[] })),
          fetchTonitrusPlaybackStreams(lookupKey).catch(() => []),
        ]);
        if (ton.subtitles.length > 0) tonDetailSubtitles = ton.subtitles;
        const tmdbId = ton.tmdbId || (titleHint ? await resolveTmdbIdByTitle(titleHint, 'movies').catch(() => 0) : 0);
        const tmdbExtra = tmdbId
          ? await fetchMovieDeckBundle(tmdbId, String(tmdbId), false, titleHint, false).catch(() => null)
          : null;
        return {
          id: tmdbId || targetId,
          overview: ton.overview || tmdbExtra?.overview || '',
          trailer: tmdbExtra?.trailer || '',
          logoUrl: tmdbExtra?.logoUrl || '',
          actors: tmdbExtra?.actors || [],
          upNextMovie: tmdbExtra?.upNextMovie,
          seasons: [],
          episodes: [],
          embeds: [...tonPlaybackEmbeds, ...(tmdbExtra?.embeds || [])],
        };
      };

      const fetchBingyDetailBundle = async (targetId: number): Promise<DetailBundle> => {
        // Bingy IDs are TMDB IDs directly; resolving via TMDB + Watched/Fli.cx/LaMovie completely bypasses Bingy's ad redirect!
        return fetchMovieDeckBundle(targetId, String(targetId), true, titleHint, false);
      };

      const fetchStreamingUnityDetailBundle = async (targetId: number, targetSlug: string): Promise<DetailBundle> => {
        const su = await fetchStreamingUnityDetail(targetId, targetSlug, season).catch(() => ({
          tmdbId: 0,
          overview: '',
          actors: [],
          seasons: [],
          seasonDetails: [],
          episodes: [],
        }));
        const tmdbId = su.tmdbId || (titleHint ? await resolveTmdbIdByTitle(titleHint, mediaType).catch(() => 0) : 0);
        const tmdbExtra = tmdbId
          ? await fetchMovieDeckBundle(tmdbId, String(tmdbId), su.episodes.length === 0, titleHint, false).catch(() => null)
          : null;
        const suIframeUrl = targetId
          ? `https://streamingunity.day/en/iframe/${targetId}${
              mediaType === 'tvshows' && requestedEpisodeNum ? `?episode_id=${requestedEpisodeNum}` : ''
            }`
          : '';
        const suEmbedFallback = suIframeUrl
          ? [{ url: suIframeUrl, server: 'StreamingUnity', quality: 'HD', language: 'EN' }]
          : [];
        return {
          id: tmdbId || targetId,
          overview: su.overview || tmdbExtra?.overview || '',
          trailer: tmdbExtra?.trailer || '',
          logoUrl: tmdbExtra?.logoUrl || '',
          actors: su.actors.length > 0 ? su.actors : tmdbExtra?.actors || [],
          seasonDetails: su.seasonDetails.length > 0 ? su.seasonDetails : tmdbExtra?.seasonDetails,
          upNextMovie: tmdbExtra?.upNextMovie,
          seasons: su.seasons.length > 0 ? su.seasons : tmdbExtra?.seasons || [1],
          episodes: su.episodes.length > 0 ? su.episodes : tmdbExtra?.episodes || [],
          embeds: [...(tmdbExtra?.embeds || []), ...suEmbedFallback],
        };
      };

      let uniqueStreamSubtitles: SubtitleTrackItem[] = [];
      const fetchUniqueStreamDetailBundle = async (targetSlug: string): Promise<DetailBundle> => {
        const cleanCid = String(targetSlug || '').trim();
        if (!cleanCid) return { id: postId, overview: '', trailer: '', seasons: [1], episodes: [], embeds: [] };
        if (mediaType === 'movies') {
          const [hlsRes, tmdbId] = await Promise.all([
            resolveUniqueStreamHls(cleanCid, true).catch(() => ({ streamUrl: '', subtitles: [] as SubtitleTrackItem[] })),
            titleHint ? resolveTmdbIdByTitle(titleHint, 'movies').catch(() => 0) : Promise.resolve(0),
          ]);
          if (hlsRes.subtitles.length > 0) uniqueStreamSubtitles = hlsRes.subtitles;
          const tmdbExtra = tmdbId
            ? await fetchMovieDeckBundle(tmdbId, String(tmdbId), false, titleHint, false).catch(() => null)
            : null;
          const usEmbeds = hlsRes.streamUrl
            ? [{ url: hlsRes.streamUrl, server: 'UniqueStream Anime', quality: 'HD', language: 'JP/EN' }]
            : [];
          return {
            id: tmdbId || postId,
            overview: tmdbExtra?.overview || '',
            trailer: tmdbExtra?.trailer || '',
            logoUrl: tmdbExtra?.logoUrl || '',
            actors: tmdbExtra?.actors || [],
            upNextMovie: tmdbExtra?.upNextMovie,
            seasons: [],
            episodes: [],
            embeds: [...usEmbeds, ...(tmdbExtra?.embeds || [])],
          };
        }

        const detail = await fetchUniqueStreamSeriesDetail(cleanCid).catch(() => ({
          overview: '',
          seasonDetails: [] as Array<{ seasonNumber: number; name: string; contentId: string }>,
          episodes: [] as Array<{ _id: number; contentId: string; episodeNumber: number; title: string }>,
        }));
        const pickedSeason =
          detail.seasonDetails.find((s) => s.seasonNumber === season) || detail.seasonDetails[0];
        const seasonEps =
          pickedSeason && pickedSeason.seasonNumber !== detail.seasonDetails[0]?.seasonNumber
            ? await fetchUniqueStreamSeasonEpisodes(pickedSeason.contentId, pickedSeason.seasonNumber).catch(() => [])
            : detail.episodes;
        const finalEps = seasonEps.length > 0 ? seasonEps : detail.episodes;
        const pickedEp =
          finalEps.find((e) => e._id === requestedEpisodeId || e.episodeNumber === requestedEpisodeNum) ||
          finalEps[0];
        const [hlsRes, tmdbId] = await Promise.all([
          pickedEp?.contentId
            ? resolveUniqueStreamHls(pickedEp.contentId, false).catch(() => ({ streamUrl: '', subtitles: [] as SubtitleTrackItem[] }))
            : Promise.resolve({ streamUrl: '', subtitles: [] as SubtitleTrackItem[] }),
          titleHint ? resolveTmdbIdByTitle(titleHint, 'tvshows').catch(() => 0) : Promise.resolve(0),
        ]);
        if (hlsRes.subtitles.length > 0) uniqueStreamSubtitles = hlsRes.subtitles;
        const usEmbeds = hlsRes.streamUrl
          ? [{ url: hlsRes.streamUrl, server: 'UniqueStream Anime', quality: 'HD', language: 'JP/EN' }]
          : [];
        return {
          id: tmdbId || postId,
          overview: detail.overview || '',
          trailer: '',
          logoUrl: '',
          seasons: detail.seasonDetails.map((s) => s.seasonNumber),
          seasonDetails: detail.seasonDetails.map((s) => ({ seasonNumber: s.seasonNumber, name: s.name })),
          episodes: finalEps.map((ep) => ({
            _id: ep._id,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
          })),
          embeds: usEmbeds,
        };
      };

      const fetchRamoFlixDetailBundle = async (targetId: number, targetSlug: string): Promise<DetailBundle> => {
        const pageUrl = targetSlug
          ? `https://ramoflix.org/${encodeURIComponent(targetSlug.replace(/^\/+|\/+$/g, ''))}/`
          : `https://ramoflix.org/?p=${targetId}`;
        const [rf, resolvedTitleTmdb] = await Promise.all([
          resolveRamoFlixServers(pageUrl).catch(() => ({ tmdbId: 0, youtubeId: undefined as string | undefined, streams: [] as Array<{ url: string; server: string; quality: string; language: string }> })),
          titleHint ? resolveTmdbIdByTitle(titleHint, mediaType).catch(() => 0) : Promise.resolve(0),
        ]);
        const tmdbId = rf.tmdbId || resolvedTitleTmdb || 0;
        const tmdbExtra = tmdbId
          ? await fetchMovieDeckBundle(tmdbId, String(tmdbId), mediaType === 'tvshows', titleHint, false).catch(() => null)
          : null;
        return {
          id: tmdbId || targetId,
          overview: tmdbExtra?.overview || '',
          trailer: rf.youtubeId ? `https://www.youtube.com/watch?v=${rf.youtubeId}` : tmdbExtra?.trailer || '',
          logoUrl: tmdbExtra?.logoUrl || '',
          actors: tmdbExtra?.actors || [],
          seasonDetails: tmdbExtra?.seasonDetails,
          upNextMovie: tmdbExtra?.upNextMovie,
          seasons: tmdbExtra?.seasons || [1],
          episodes: tmdbExtra?.episodes || [],
          embeds: [...rf.streams, ...(tmdbExtra?.embeds || [])],
        };
      };

      const fetchDacifyDetailBundle = async (targetId: number): Promise<DetailBundle> => {
        // Dacify uses TMDB IDs directly; resolve via MovieDeck/Watched/Fli.cx cleanly without opening Dacify ad-redirect HTML!
        return fetchMovieDeckBundle(targetId, String(targetId), true, titleHint, false);
      };

      const effectiveProvider =
        provider === 'combined' ||
        (provider === 'lamovie' && slug && /^\d+$/.test(slug) && Number(slug) === postId)
          ? 'watched'
          : provider;

      const isExplicitAniSlug = slug.startsWith('anime-');
      const primaryPromise =
        effectiveProvider === 'uniquestream'
          ? fetchUniqueStreamDetailBundle(slug)
          : effectiveProvider === 'ramoflix'
            ? fetchRamoFlixDetailBundle(postId, slug)
            : effectiveProvider === 'dacify'
              ? fetchDacifyDetailBundle(postId)
              : effectiveProvider === 'anime' || isExplicitAniSlug
                ? fetchAnimeDetailBundle(
                    postId || Number(slug.replace(/^anime-/i, '')) || 0,
                    titleHint || slug,
                    true,
                    isExplicitAniSlug
                  )
                : effectiveProvider === 'tonitrus'
                  ? fetchTonitrusDetailBundle(postId, slug)
                  : effectiveProvider === 'bingy'
                    ? fetchBingyDetailBundle(postId)
                    : effectiveProvider === 'streamingunity'
                      ? fetchStreamingUnityDetailBundle(postId, slug)
                      : effectiveProvider === 'flicx'
                        ? fetchFliCxDetailBundle(slug)
                        : effectiveProvider === 'levidia'
                          ? fetchLevidiaDetailBundle(slug)
                          : effectiveProvider === 'fanpelis'
                            ? fetchFanpelisBundle(postId, slug, true)
                            : effectiveProvider === 'watched' || effectiveProvider === 'bingebang'
                              ? fetchMovieDeckBundle(postId, slug, true, titleHint, effectiveProvider === 'bingebang')
                              : fetchLaMovieBundle(postId, slug, true);

      const altPromiseRaw =
        (altId || altSlug) &&
        (altProvider === 'fanpelis' ||
          altProvider === 'lamovie' ||
          altProvider === 'watched' ||
          altProvider === 'bingebang' ||
          altProvider === 'bingy' ||
          altProvider === 'dacify' ||
          altProvider === 'tonitrus' ||
          altProvider === 'streamingunity' ||
          altProvider === 'flicx' ||
          altProvider === 'levidia' ||
          altProvider === 'uniquestream' ||
          altProvider === 'ramoflix')
          ? altProvider === 'fanpelis'
            ? fetchFanpelisBundle(altId, altSlug, false)
            : altProvider === 'watched' || altProvider === 'bingebang' || altProvider === 'bingy' || altProvider === 'dacify'
              ? fetchMovieDeckBundle(altId, altSlug, false, titleHint, altProvider === 'bingebang')
              : altProvider === 'tonitrus'
                ? fetchTonitrusDetailBundle(altId, altSlug)
                : altProvider === 'streamingunity'
                  ? fetchStreamingUnityDetailBundle(altId, altSlug)
                  : altProvider === 'flicx'
                    ? fetchFliCxDetailBundle(altSlug || titleHint)
                    : altProvider === 'levidia'
                      ? fetchLevidiaDetailBundle(altSlug || titleHint)
                      : altProvider === 'uniquestream'
                        ? fetchUniqueStreamDetailBundle(altSlug)
                        : altProvider === 'ramoflix'
                          ? fetchRamoFlixDetailBundle(altId, altSlug)
                          : fetchLaMovieBundle(altId, altSlug, false)
          : Promise.resolve(null);

      // Cap slow secondary mirror lookups so movies & series playback starts fast without stalling on dead mirrors
      const altPromise = Promise.race([
        altPromiseRaw.catch(() => null),
        new Promise<null>((r) => setTimeout(() => r(null), 2600)),
      ]);

      // Parallel Fli.cx English stream enrichment + direct VDRK/TMDB lookups in a single bounded concurrency pass
      const fliQueryTitle = cleanAnimeSearchTitle(
        titleHint || slug.replace(/^anime-/i, '').replace(/-\d{4}.*$/, '').replace(/-/g, ' ')
      );
      const fliCrossPromise =
        effectiveProvider !== 'flicx' && effectiveProvider !== 'uniquestream' && fliQueryTitle
          ? Promise.race([
              resolveFliCxWatchBundle(fliQueryTitle, mediaType, season, requestedEpisodeNum).catch(() => ({
                streamUrl: '',
                subtitles: [] as SubtitleTrackItem[],
                slug: '',
              })),
              new Promise<{ streamUrl: string; subtitles: SubtitleTrackItem[]; slug: string }>((r) =>
                setTimeout(() => r({ streamUrl: '', subtitles: [], slug: '' }), 2200)
              ),
            ])
          : Promise.resolve({ streamUrl: '', subtitles: [] as SubtitleTrackItem[], slug: '' });

      const knownTmdbQuick =
        (effectiveProvider === 'watched' || effectiveProvider === 'bingy' || effectiveProvider === 'dacify') && postId > 0
          ? postId
          : altProvider === 'watched' && altId > 0
            ? altId
            : 0;
      const quickVdrkPromise = knownTmdbQuick
        ? fetchVdrkSubtitles(knownTmdbQuick, mediaType, season, requestedEpisodeNum).catch(() => [] as SubtitleTrackItem[])
        : Promise.resolve([] as SubtitleTrackItem[]);

      const [primary, alt, fliCross, quickVdrk] = await Promise.all([
        primaryPromise,
        altPromise,
        fliCrossPromise,
        quickVdrkPromise,
      ]);

      const resolvedTmdbForSubs =
        effectiveProvider === 'watched' ||
        effectiveProvider === 'bingebang' ||
        effectiveProvider === 'bingy' ||
        effectiveProvider === 'dacify' ||
        effectiveProvider === 'tonitrus' ||
        effectiveProvider === 'streamingunity' ||
        effectiveProvider === 'ramoflix' ||
        effectiveProvider === 'uniquestream' ||
        effectiveProvider === 'anime'
          ? primary.id || postId
          : (altProvider === 'watched' || altProvider === 'bingebang' || altProvider === 'bingy' || altProvider === 'dacify' ? alt?.id || altId : 0) ||
            (titleHint ? await resolveTmdbIdByTitle(titleHint, mediaType).catch(() => 0) : 0);

      let resolvedActors = primary.actors || alt?.actors || [];
      let resolvedSeasonDetails = primary.seasonDetails || alt?.seasonDetails || [];
      let resolvedUpNextMovie = primary.upNextMovie || alt?.upNextMovie;

      const needTmdbEnrich =
        Boolean(resolvedTmdbForSubs) &&
        (resolvedActors.length === 0 ||
          (mediaType === 'tvshows' && resolvedSeasonDetails.length === 0) ||
          (mediaType === 'movies' && !resolvedUpNextMovie));
      const needLogoFetch = Boolean(resolvedTmdbForSubs) && !(primary.logoUrl || alt?.logoUrl);

      const [enrichedBlock, extraVdrkSubs, fetchedLogo] = await Promise.all([
        needTmdbEnrich
          ? (async () => {
              try {
                const epType = mediaType === 'tvshows' ? 'tv' : 'movie';
                const tRes = await fetch(
                  `${MOVIEDECK_TMDB_API_BASE}/${epType}/${resolvedTmdbForSubs}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US&append_to_response=credits,recommendations`,
                  { signal: AbortSignal.timeout(2500) }
                ).catch(() => null);
                if (!tRes || !tRes.ok) return null;
                const tj = (await tRes.json()) as {
                  credits?: { cast?: Array<{ name?: string }> };
                  seasons?: Array<{ season_number?: number; name?: string }>;
                  belongs_to_collection?: { id?: number } | null;
                  recommendations?: { results?: Array<{ id?: number; title?: string; release_date?: string }> };
                };
                if (resolvedActors.length === 0 && Array.isArray(tj.credits?.cast)) {
                  resolvedActors = tj.credits!.cast.map((c) => String(c?.name || '').trim()).filter(Boolean).slice(0, 2);
                }
                if (mediaType === 'tvshows' && resolvedSeasonDetails.length === 0 && Array.isArray(tj.seasons)) {
                  resolvedSeasonDetails = tj.seasons
                    .filter((s) => Number(s?.season_number || 0) >= 1)
                    .map((s) => ({ seasonNumber: Number(s!.season_number!), name: String(s?.name || '').trim() }))
                    .sort((a, b) => a.seasonNumber - b.seasonNumber);
                }
                if (mediaType === 'movies' && !resolvedUpNextMovie && tj.belongs_to_collection?.id) {
                  const cRes = await fetch(
                    `${MOVIEDECK_TMDB_API_BASE}/collection/${tj.belongs_to_collection.id}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
                    { signal: AbortSignal.timeout(2200) }
                  ).catch(() => null);
                  if (cRes && cRes.ok) {
                    const cj = (await cRes.json()) as { parts?: Array<{ id?: number; title?: string; release_date?: string }> };
                    const parts = [...(cj.parts || [])]
                      .filter((p) => p?.id && p?.title)
                      .sort((a, b) => String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')));
                    const ci = parts.findIndex((p) => Number(p.id) === resolvedTmdbForSubs);
                    const np = ci >= 0 && ci + 1 < parts.length ? parts[ci + 1] : undefined;
                    if (np?.id && np.title) {
                      const npId = Number(np.id);
                      resolvedUpNextMovie = {
                        id: `watched-movies-${npId}`,
                        postId: npId,
                        slug: String(npId),
                        title: np.title,
                        year: String(np.release_date || '').match(/\b(19|20)\d{2}\b/)?.[0],
                        logoUrl: await fetchTmdbLogoUrl(npId, 'movies').catch(() => undefined),
                        sourceProvider: 'watched',
                      };
                    }
                  }
                }
                if (mediaType === 'movies' && !resolvedUpNextMovie && Array.isArray(tj.recommendations?.results)) {
                  const rec = tj.recommendations!.results.find(
                    (r) => r?.id && r?.title && Number(r.id) !== resolvedTmdbForSubs
                  );
                  if (rec?.id && rec.title) {
                    const recId = Number(rec.id);
                    resolvedUpNextMovie = {
                      id: `watched-movies-${recId}`,
                      postId: recId,
                      slug: String(recId),
                      title: rec.title,
                      year: String(rec.release_date || '').match(/\b(19|20)\d{2}\b/)?.[0],
                      logoUrl: await fetchTmdbLogoUrl(recId, 'movies').catch(() => undefined),
                      sourceProvider: 'watched',
                    };
                  }
                }
                return true;
              } catch {
                return null;
              }
            })()
          : Promise.resolve(null),
        !knownTmdbQuick && resolvedTmdbForSubs
          ? fetchVdrkSubtitles(resolvedTmdbForSubs, mediaType, season, requestedEpisodeNum).catch(() => [] as SubtitleTrackItem[])
          : Promise.resolve([] as SubtitleTrackItem[]),
        needLogoFetch ? fetchTmdbLogoUrl(resolvedTmdbForSubs, mediaType).catch(() => '') : Promise.resolve(''),
      ]);
      void enrichedBlock;
      const vdrkSubs = quickVdrk.length > 0 ? quickVdrk : extraVdrkSubs;

      // Fallback if primary episodes empty & alt has seasons/episodes
      let seasonsOut = primary.seasons;
      let episodesOut = primary.episodes;
      if (
        mediaType === 'tvshows' &&
        episodesOut.length === 0 &&
        (altId || altSlug) &&
        (altProvider === 'fanpelis' ||
          altProvider === 'lamovie' ||
          altProvider === 'watched' ||
          altProvider === 'bingebang' ||
          altProvider === 'bingy' ||
          altProvider === 'streamingunity')
      ) {
        const altWithEps =
          altProvider === 'fanpelis'
            ? await fetchFanpelisBundle(altId, altSlug, true)
            : altProvider === 'watched' || altProvider === 'bingebang' || altProvider === 'bingy'
              ? await fetchMovieDeckBundle(altId, altSlug, true, titleHint, altProvider === 'bingebang')
              : altProvider === 'streamingunity'
                ? await fetchStreamingUnityDetailBundle(altId, altSlug)
                : await fetchLaMovieBundle(altId, altSlug, true);
        if (altWithEps.episodes.length > 0) {
          episodesOut = altWithEps.episodes;
          seasonsOut = altWithEps.seasons;
        }
      }

      const fliExtraEmbed = fliCross.streamUrl
        ? [
            {
              url: `/api/watched/hls?url=${encodeURIComponent(fliCross.streamUrl)}`,
              server: 'Fli.cx HD',
              quality: 'HD',
              language: 'EN',
            },
          ]
        : [];

      const seenUrls = new Set<string>();
      const combinedEmbeds = [...primary.embeds, ...fliExtraEmbed, ...(alt?.embeds || [])].filter((e) => {
        if (!e?.url || /vidsrc\.icu|moviedeck\.xyz|vidlink\.pro|vidrock\.net|vidfast\.pro|cineby\.io/i.test(e.url)) return false;
        const clean = e.url.split('?')[0];
        if (seenUrls.has(clean)) return false;
        seenUrls.add(clean);
        return true;
      });

      const isSpanishEmbed = (e: { url: string; server?: string; language?: string }) =>
        /latino|espa|castellano|\bes\b/i.test(`${e.language || ''} ${e.server || ''}`) ||
        /vimeos\.net|streamwish|vidhide|filelions|lamovie|fanpelis/i.test(e.url);

      const rankEmbed = (e: { url: string; server?: string; language?: string }) => {
        const u = e.url;
        const isEs = isSpanishEmbed(e);
        const langPenalty = audioLang === 'es' ? (isEs ? 0 : 10) : isEs ? 10 : 0;
        let base = 5;
        if (/\/api\/watched\/hls|voltality\.xyz|fli\.cx|mediacache\.cc/i.test(u)) base = 0;
        else if (/vimeos\.net/i.test(u)) base = 1;
        else if (/streamwish|vidhide|filelions/i.test(u)) base = 3;
        return langPenalty + base;
      };
      combinedEmbeds.sort((a, b) => rankEmbed(a) - rankEmbed(b));

      const subsMap = new Map<'en' | 'es', SubtitleTrackItem>();
      for (const s of [...uniqueStreamSubtitles, ...tonDetailSubtitles, ...fliCross.subtitles, ...vdrkSubs]) {
        if (!subsMap.has(s.lang)) subsMap.set(s.lang, s);
      }

      const resolvedLogoUrl = primary.logoUrl || alt?.logoUrl || fetchedLogo || '';

      res.json({
        id: primary.id || postId,
        slug,
        mediaType,
        overview: primary.overview || alt?.overview || '',
        trailer: primary.trailer || alt?.trailer || '',
        logoUrl: resolvedLogoUrl,
        actors: resolvedActors,
        seasonDetails: resolvedSeasonDetails,
        upNextMovie: resolvedUpNextMovie,
        embeds: combinedEmbeds,
        subtitles: Array.from(subsMap.values()),
        seasons: seasonsOut.length > 0 ? seasonsOut : [1],
        currentSeason: season,
        episodes: episodesOut,
        embedUrl: combinedEmbeds[0]?.url || '',
      });
    } catch {
      res.json({ id: postId, slug, mediaType, actors: [], seasonDetails: [], embeds: [], subtitles: [], seasons: [1], currentSeason: season, episodes: [], embedUrl: '' });
    }
  });

  // Fast direct HLS (.m3u8) / MP4 stream extractor following redirects across Watched, Fli.cx, Levidia/Wootly, LaMovie & Fanpelis
  app.get('/api/lamovie/stream', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid URL' });
      return;
    }

    try {
      let target = rawUrl;
      if (/vimeos\.net\/embed-.*\.html\?/i.test(target)) {
        target = target.split('?')[0];
      }

      if (/levidia\.ch/i.test(target)) {
        const directMp4 = await resolveLevidiaDirectStream(target);
        if (directMp4 && isSafeExternalHttpUrl(directMp4)) {
          res.json({
            ok: true,
            kind: 'mp4',
            streamUrl: directMp4,
            proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(directMp4)}`,
            embedProxyUrl: directMp4,
          });
          return;
        }
      }

      if (/fli\.cx\/watch\//i.test(target)) {
        const slugPart = decodeURIComponent(target.split('/watch/')[1]?.split(/[?#]/)[0] || '');
        const fli = await resolveFliCxWatchBundle(slugPart, 'movies');
        if (fli.streamUrl && isSafeExternalHttpUrl(fli.streamUrl)) {
          res.json({
            ok: true,
            kind: 'hls',
            streamUrl: fli.streamUrl,
            proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(fli.streamUrl)}`,
            embedProxyUrl: rawUrl,
          });
          return;
        }
      }

      const isDirectEmbedHost = /(bysedikamoum\.com|mega\.nz\/embed|youtube\.com\/embed|voe\.sx|doodstream\.com)/i.test(target);
      const initialReferer = /fanpelis/i.test(String(req.query.provider ?? ''))
        ? 'https://fanpelis.to/'
        : /watched|bingebang/i.test(String(req.query.provider ?? '') + target)
          ? 'https://watched.cx/'
          : 'https://lamovie.org/';

      const chain = await resolveRedirectChain(target, {
        referer: initialReferer,
        maxHops: 5,
        timeoutMs: 6000,
      });

      if (/\.(?:m3u8)(\?|$)/i.test(chain.finalUrl)) {
        res.json({
          ok: true,
          kind: 'hls',
          streamUrl: chain.finalUrl,
          proxyHlsUrl: `/api/lamovie/hls?url=${encodeURIComponent(chain.finalUrl)}`,
          embedProxyUrl: isDirectEmbedHost ? rawUrl : `/api/lamovie/embed?url=${encodeURIComponent(rawUrl)}`,
        });
        return;
      }

      if (/\.(?:mp4|webm)(\?|$)/i.test(chain.finalUrl)) {
        res.json({
          ok: true,
          kind: 'mp4',
          streamUrl: chain.finalUrl,
          proxyHlsUrl: `/api/lamovie/hls?url=${encodeURIComponent(chain.finalUrl)}`,
          embedProxyUrl: isDirectEmbedHost ? rawUrl : `/api/lamovie/embed?url=${encodeURIComponent(rawUrl)}`,
        });
        return;
      }

      let finalHtml = chain.html;
      let hopUrl = chain.finalUrl;
      for (let hop = 0; hop < 2; hop++) {
        const unwrapped = extractUnwrappedLaMovieEmbedUrl(finalHtml);
        if (!unwrapped || !isSafeExternalHttpUrl(unwrapped) || unwrapped === hopUrl) break;
        const inner = await resolveRedirectChain(unwrapped, { referer: hopUrl, cookies: chain.cookies, maxHops: 3 });
        hopUrl = inner.finalUrl;
        finalHtml = inner.html;
      }

      const extracted = extractDirectStreamFromVimeosHtml(finalHtml);
      if (extracted && isSafeExternalHttpUrl(extracted.streamUrl)) {
        res.json({
          ok: true,
          kind: extracted.kind,
          streamUrl: extracted.streamUrl,
          proxyHlsUrl: `/api/lamovie/hls?url=${encodeURIComponent(extracted.streamUrl)}`,
          embedProxyUrl: isDirectEmbedHost ? rawUrl : `/api/lamovie/embed?url=${encodeURIComponent(rawUrl)}`,
        });
        return;
      }
      res.json({
        ok: false,
        embedProxyUrl: isDirectEmbedHost ? rawUrl : `/api/lamovie/embed?url=${encodeURIComponent(rawUrl)}`,
      });
    } catch {
      const isDirectEmbedHost = /(bysedikamoum\.com|mega\.nz\/embed|youtube\.com\/embed|voe\.sx|doodstream\.com)/i.test(rawUrl);
      res.json({
        ok: false,
        embedProxyUrl: isDirectEmbedHost ? rawUrl : `/api/lamovie/embed?url=${encodeURIComponent(rawUrl)}`,
      });
    }
  });

  // Unified Reverse Proxy for .m3u8 playlists, TS/fMP4 video chunks & MP4 streams (Dailymotion, vimeos.net, Steam, Fli.cx)
  const handleHlsOrVideoProxy = async (req: express.Request, res: express.Response, routePath: '/api/lamovie/hls' | '/api/video/hls') => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).end();
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      };
      if (host.includes('vimeos')) {
        headers.Referer = 'https://vimeos.net/';
        headers.Origin = 'https://vimeos.net';
      } else if (host.includes('fli.cx')) {
        headers.Referer = 'https://fli.cx/';
        headers.Origin = 'https://fli.cx';
      } else if (host.includes('dailymotion') || host.includes('dmcdn')) {
        headers.Referer = 'https://www.dailymotion.com/';
        headers.Origin = 'https://www.dailymotion.com';
      } else if (host.includes('steamstatic')) {
        headers.Referer = 'https://store.steampowered.com/';
      }
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(12000),
        redirect: 'follow',
        headers,
      });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }
      const finalUrl = upstream.url || parsed.toString();
      if (!isSafeExternalHttpUrl(finalUrl)) {
        res.status(403).end();
        return;
      }
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (
        ct.includes('mpegurl') ||
        ct.includes('m3u8') ||
        /\.m3u8(\?|$)/i.test(finalUrl)
      ) {
        const playlist = await upstream.text();
        const rewritten = playlist
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
                try {
                  const abs = new URL(uri, finalUrl).toString();
                  return `URI="${routePath}?url=${encodeURIComponent(abs)}"`;
                } catch {
                  return _m;
                }
              });
            }
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              return `${routePath}?url=${encodeURIComponent(abs)}`;
            } catch {
              return line;
            }
          })
          .join('\n');
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }
      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', ct || (/\.mp4/i.test(finalUrl) ? 'video/mp4' : 'video/mp2t'));
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const ar = upstream.headers.get('accept-ranges');
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);
      if (ar) res.setHeader('Accept-Ranges', ar);
      if (upstream.body) {
        const { Readable } = await import('stream');
        const nodeStream = Readable.fromWeb(upstream.body as never);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        res.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.pipe(res);
      } else {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      }
    } catch {
      res.status(502).end();
    }
  };

  app.get('/api/lamovie/hls', (req, res) => {
    void handleHlsOrVideoProxy(req, res, '/api/lamovie/hls');
  });

  app.get('/api/video/hls', (req, res) => {
    void handleHlsOrVideoProxy(req, res, '/api/video/hls');
  });

  // Clean in-app player endpoint for LaMovie / Fanpelis embeds
  app.get('/api/lamovie/embed', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).send('Invalid embed URL');
      return;
    }

    try {
      let target = rawUrl;
      if (/vimeos\.net\/embed-.*\.html\?/i.test(target)) {
        target = target.split('?')[0];
      }
      const ref = /fanpelis/i.test(target) ? 'https://fanpelis.to/' : 'https://lamovie.org/';
      const chain = await resolveRedirectChain(target, {
        referer: ref,
        maxHops: 5,
        timeoutMs: 8000,
      });
      let finalUrl = chain.finalUrl;
      let html = chain.html;
      for (let hop = 0; hop < 2; hop++) {
        const unwrapped = extractUnwrappedLaMovieEmbedUrl(html);
        if (!unwrapped || !isSafeExternalHttpUrl(unwrapped) || unwrapped === finalUrl) break;
        const inner = await resolveRedirectChain(unwrapped, { referer: finalUrl, cookies: chain.cookies, maxHops: 3 });
        finalUrl = inner.finalUrl;
        html = inner.html;
      }

      const looksDeadHtml =
        !html ||
        (html.trim().length < 220 && !/<(?:video|iframe)\b/i.test(html)) ||
        (/\b(?:404\s+not\s+found|file\s+was\s+deleted|video\s+not\s+found|page\s+isn'?t\s+working|this\s+page\s+couldn'?t\s+load)\b/i.test(
          html
        ) &&
          !/(?:jwplayer|plyr|clappr|hls\.js|<video\b)/i.test(html));
      if (looksDeadHtml) {
        throw new Error('Embed page unavailable');
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewriteLaMovieEmbedHtml(html, finalUrl));
    } catch {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).send(
        `<!doctype html><html><body style="margin:0;background:#000;overflow:hidden;"><script>try{window.parent.postMessage({type:'skyline-embed-error',url:${JSON.stringify(
          rawUrl
        )}},'*')}catch(e){}</script></body></html>`
      );
    }
  });

  // Backend custom URL parser for Netflix user-added sources (M3U playlists, direct video links, Watched/Fli.cx/BingeBang/Levidia, or web pages)
  app.post('/api/netflix/parse-source', async (req, res) => {
    const rawInput = String((req.body as { url?: unknown } | undefined)?.url ?? '').trim();
    const candidateUrl = /^https?:\/\//i.test(rawInput) ? rawInput : `https://${rawInput}`;
    if (!rawInput || !isSafeExternalHttpUrl(candidateUrl)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid external http(s) URL.' });
      return;
    }

    try {
      const parsedUrl = new URL(candidateUrl);
      const sourceId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const hostLabel = parsedUrl.hostname.replace(/^www\./i, '');
      const defaultCover = '/src/assets/images/cover_azure_horizon_1795374632225.jpg';

      // 1. Direct Watched.cx, BingeBang, Fli.cx, & Levidia URL support
      const mdMatch = parsedUrl.pathname.match(/^\/(?:browse\/)?(movie|tv)\/(\d+)/i);
      const isBingeBangHost = /bingebang\.sx$/i.test(parsedUrl.hostname);
      const isWatchedHost = /watched\.cx$/i.test(parsedUrl.hostname);
      if ((isBingeBangHost || isWatchedHost) && mdMatch) {
        const mdType = mdMatch[1].toLowerCase() === 'tv' ? 'tvshows' : 'movies';
        const mdId = Number(mdMatch[2]);
        const tmdbRes = await fetch(
          `${MOVIEDECK_TMDB_API_BASE}/${mdType === 'tvshows' ? 'tv' : 'movie'}/${mdId}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`,
          { signal: AbortSignal.timeout(5500) }
        ).catch(() => null);
        if (tmdbRes && tmdbRes.ok) {
          const itemJson = (await tmdbRes.json()) as Record<string, unknown>;
          const mapped = parseMovieDeckTmdbItems([{ ...itemJson, media_type: mdType === 'tvshows' ? 'tv' : 'movie' }], mdType);
          if (mapped.length > 0) {
            const items = mapped.map((it) => ({
              ...it,
              sourceProvider: isBingeBangHost ? ('bingebang' as const) : ('watched' as const),
              sourceLabel: isBingeBangHost ? 'BingeBang' : 'Watched.cx',
              sourceLabels: [isBingeBangHost ? 'BingeBang' : 'Watched.cx'],
              customSourceId: sourceId,
              channel: isBingeBangHost ? 'BingeBang' : 'Watched.cx',
            }));
            res.json({
              ok: true,
              source: {
                id: sourceId,
                url: parsedUrl.toString(),
                name: items[0].title || hostLabel,
                addedAt: Date.now(),
                items,
              },
            });
            return;
          }
        }
      }

      // 1b. LaMovie.org / Fanpelis.to URL support
      if (/(?:^|\.)lamovie\.org$/i.test(parsedUrl.hostname) || /(?:^|\.)fanpelis\.to$/i.test(parsedUrl.hostname)) {
        const isFp = /fanpelis\.to$/i.test(parsedUrl.hostname);
        const pLow = parsedUrl.pathname.toLowerCase();
        const isSeries = pLow.includes('/series') || pLow.includes('/tvshow');
        const pType: 'movies' | 'tvshows' = isSeries ? 'tvshows' : 'movies';
        const apiUrl = isFp
          ? `${FANPELIS_API_BASE}/listing?page=1&posts_per_page=24&post_type=${pType}&order_by=latest&order=desc`
          : `${LAMOVIE_API_BASE}/listing/${pType}?page=1&postsPerPage=24&postType=${pType}&orderBy=latest&order=desc`;
        const lmResp = await fetch(apiUrl, {
          signal: AbortSignal.timeout(6000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
            Referer: isFp ? 'https://fanpelis.to/' : 'https://lamovie.org/',
            Accept: 'application/json',
          },
        }).catch(() => null);
        if (lmResp && lmResp.ok) {
          const lmJson = (await lmResp.json()) as { data?: { posts?: unknown[] } };
          const parsedList = isFp
            ? parseFanpelisPosts((lmJson?.data?.posts || []) as never[], pType)
            : parseLaMoviePosts((lmJson?.data?.posts || []) as never[], pType);
          if (parsedList.length > 0) {
            res.json({
              ok: true,
              source: {
                id: sourceId,
                url: parsedUrl.toString(),
                name: isFp ? 'Fanpelis' : 'LaMovie',
                addedAt: Date.now(),
                items: parsedList.map((it) => ({ ...it, customSourceId: sourceId })),
              },
            });
            return;
          }
        }
      }

      // 1c. Watched.cx Catalog URLs (/movies, /shows, /anime)
      if (/watched\.cx$/i.test(parsedUrl.hostname)) {
        const pLow = parsedUrl.pathname.toLowerCase();
        if (pLow.startsWith('/anime')) {
          const animeData = await fetchWatchedAnimeCatalog({ page: 1, pageSize: 36, genre: 'all', q: '' });
          if (animeData.items.length > 0) {
            res.json({
              ok: true,
              source: {
                id: sourceId,
                url: parsedUrl.toString(),
                name: 'Watched.cx Anime',
                addedAt: Date.now(),
                items: animeData.items.map((it) => ({ ...it, customSourceId: sourceId })),
              },
            });
            return;
          }
        } else if (pLow.startsWith('/shows') || pLow.startsWith('/movies')) {
          const mType = pLow.startsWith('/shows') ? 'tvshows' : 'movies';
          const pages = await Promise.all([1, 2].map((pg) => fetchWatchedDiscoverCatalog(mType, pg).catch(() => [])));
          const merged = pages.flat();
          if (merged.length > 0) {
            res.json({
              ok: true,
              source: {
                id: sourceId,
                url: parsedUrl.toString(),
                name: mType === 'tvshows' ? 'Watched.cx Shows' : 'Watched.cx Movies',
                addedAt: Date.now(),
                items: merged.map((it) => ({ ...it, customSourceId: sourceId })),
              },
            });
            return;
          }
        }
      }

      // 1d. Fli.cx, BingeBang Explore, Levidia, & Spacedom URLs
      if (/fli\.cx$/i.test(parsedUrl.hostname)) {
        const fSlugM = parsedUrl.pathname.match(/^\/watch\/([^/?#]+)/i);
        if (fSlugM?.[1]) {
          const fliBundle = await resolveFliCxWatchBundle(fSlugM[1], 'movies');
          if (fliBundle && fliBundle.streamUrl) {
            const fliItem: LaMovieMediaItem = {
              id: `flicx-${fSlugM[1]}`,
              postId: 0,
              slug: fSlugM[1],
              mediaType: 'movies',
              sourceProvider: 'flicx',
              customSourceId: sourceId,
              title: fSlugM[1].replace(/[-_]+/g, ' '),
              overview: 'Direct multi-bitrate stream via Fli.cx.',
              posterUrl: defaultCover,
              backdropUrl: defaultCover,
              rawPosterUrl: '',
              rawBackdropUrl: '',
              genres: ['Movies', 'English'],
              embedUrl: fliBundle.streamUrl,
              pageUrl: parsedUrl.toString(),
              channel: 'Fli.cx',
              sourceLabel: 'Fli.cx',
              sourceLabels: ['Fli.cx'],
            };
            res.json({
              ok: true,
              source: { id: sourceId, url: parsedUrl.toString(), name: fliItem.title, addedAt: Date.now(), items: [fliItem] },
            });
            return;
          }
        }
        const fList = await fetchFliCxDiscoverCatalog(24);
        if (fList.length > 0) {
          res.json({
            ok: true,
            source: {
              id: sourceId,
              url: parsedUrl.toString(),
              name: 'Fli.cx Discover',
              addedAt: Date.now(),
              items: fList.map((it) => ({ ...it, customSourceId: sourceId })),
            },
          });
          return;
        }
      }

      if (isBingeBangHost) {
        const bbKind: 'movies' | 'tvshows' = parsedUrl.pathname.toLowerCase().includes('tv') ? 'tvshows' : 'movies';
        const bbList = await fetchBingeBangDiscover(bbKind, 1);
        if (bbList.length > 0) {
          res.json({
            ok: true,
            source: {
              id: sourceId,
              url: parsedUrl.toString(),
              name: bbKind === 'tvshows' ? 'BingeBang Series' : 'BingeBang Movies',
              addedAt: Date.now(),
              items: bbList.map((it) => ({ ...it, customSourceId: sourceId })),
            },
          });
          return;
        }
      }

      if (/levidia\.ch$/i.test(parsedUrl.hostname)) {
        const levKind: 'movies' | 'tvshows' = parsedUrl.search.includes('episodes') ? 'tvshows' : 'movies';
        const levList = await fetchLevidiaCatalog(levKind, 1);
        if (levList.length > 0) {
          res.json({
            ok: true,
            source: {
              id: sourceId,
              url: parsedUrl.toString(),
              name: levKind === 'tvshows' ? 'Levidia Series' : 'Levidia Movies',
              addedAt: Date.now(),
              items: levList.map((it) => ({ ...it, customSourceId: sourceId })),
            },
          });
          return;
        }
      }

      if (/dacify\.net$/i.test(parsedUrl.hostname)) {
        const dacKind: 'movies' | 'tvshows' = /tv|series/i.test(parsedUrl.pathname) ? 'tvshows' : 'movies';
        const dacRes = await fetchDacifyCatalog({ page: 1, mediaType: dacKind });
        if (dacRes.items.length > 0) {
          res.json({
            ok: true,
            source: {
              id: sourceId,
              url: parsedUrl.toString(),
              name: dacKind === 'tvshows' ? 'Dacify Series' : 'Dacify Movies',
              addedAt: Date.now(),
              items: dacRes.items.map((it) => ({ ...it, customSourceId: sourceId })),
            },
          });
          return;
        }
      }

      // 2. Direct video file / HLS stream link
      if (/\.(mp4|m3u8|webm|mkv)(\?|$)/i.test(parsedUrl.pathname + parsedUrl.search)) {
        const cleanTitle = decodeURIComponent(parsedUrl.pathname.split('/').pop() || hostLabel)
          .replace(/\.(mp4|m3u8|webm|mkv)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim() || hostLabel;
        const item: LaMovieMediaItem = {
          id: `${sourceId}-0`,
          postId: Date.now(),
          slug: sourceId,
          mediaType: 'movies',
          sourceProvider: 'custom',
          customSourceId: sourceId,
          title: cleanTitle,
          overview: `Added custom stream from ${hostLabel}.`,
          posterUrl: defaultCover,
          backdropUrl: defaultCover,
          rawPosterUrl: '',
          rawBackdropUrl: '',
          genres: ['Custom Stream'],
          embedUrl: parsedUrl.toString(),
          pageUrl: parsedUrl.toString(),
          channel: hostLabel,
        };
        res.json({
          ok: true,
          source: { id: sourceId, url: parsedUrl.toString(), name: cleanTitle, addedAt: Date.now(), items: [item] },
        });
        return;
      }

      // 3. YouTube watch / channel URL
      const ytId = extractYouTubeVideoId(parsedUrl.toString());
      if (ytId) {
        const thumb = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
        const item: LaMovieMediaItem = {
          id: `${sourceId}-yt-${ytId}`,
          postId: Date.now(),
          slug: ytId,
          mediaType: 'movies',
          sourceProvider: 'custom',
          customSourceId: sourceId,
          title: `YouTube Video (${ytId})`,
          overview: `Custom YouTube stream from ${parsedUrl.toString()}`,
          posterUrl: thumb,
          backdropUrl: thumb,
          rawPosterUrl: thumb,
          rawBackdropUrl: thumb,
          genres: ['Custom Stream', 'YouTube'],
          embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`,
          pageUrl: parsedUrl.toString(),
          channel: 'YouTube',
        };
        res.json({
          ok: true,
          source: { id: sourceId, url: parsedUrl.toString(), name: item.title, addedAt: Date.now(), items: [item] },
        });
        return;
      }

      // 4. Fetch remote URL for M3U playlists, JSON feeds, or HTML page metadata/embeds
      const upstream = await fetch(parsedUrl.toString(), {
        signal: AbortSignal.timeout(7000),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/x-mpegURL,audio/mpegurl,application/json,*/*;q=0.8',
        },
      });
      if (!upstream.ok) {
        throw new Error(`Source responded with HTTP ${upstream.status}`);
      }
      const bodyText = await upstream.text();
      const finalUrl = upstream.url || parsedUrl.toString();

      // 4a. M3U Playlist (#EXTM3U / #EXTINF)
      if (/^#EXTM3U/i.test(bodyText.trimStart()) || bodyText.includes('#EXTINF:')) {
        const lines = bodyText.split(/\r?\n/);
        const items: LaMovieMediaItem[] = [];
        let pendingTitle = '';
        let pendingLogo = '';
        let pendingGroup = 'Custom Playlist';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line.startsWith('#EXTINF:')) {
            const logoMatch = line.match(/tvg-logo=["']([^"']+)["']/i);
            const grpMatch = line.match(/group-title=["']([^"']+)["']/i);
            const commaIdx = line.lastIndexOf(',');
            pendingLogo = logoMatch?.[1]?.trim() || '';
            pendingGroup = grpMatch?.[1]?.trim() || 'Custom Playlist';
            pendingTitle = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
          } else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
            if (!isSafeExternalHttpUrl(line)) continue;
            const idx = items.length;
            const title = pendingTitle || `${hostLabel} Channel ${idx + 1}`;
            const proxiedLogo =
              pendingLogo && isSafeExternalHttpUrl(pendingLogo)
                ? `/api/feeds/image?url=${encodeURIComponent(pendingLogo)}`
                : defaultCover;
            items.push({
              id: `${sourceId}-m3u-${idx}`,
              postId: Date.now() + idx,
              slug: `${sourceId}-${idx}`,
              mediaType: 'movies',
              sourceProvider: 'custom',
              customSourceId: sourceId,
              title,
              overview: `${pendingGroup} · Added from ${hostLabel}`,
              posterUrl: proxiedLogo,
              backdropUrl: proxiedLogo,
              rawPosterUrl: pendingLogo || '',
              rawBackdropUrl: pendingLogo || '',
              genres: cleanMediaGenres([pendingGroup, 'Custom Source'], 3),
              embedUrl: line,
              pageUrl: finalUrl,
              channel: hostLabel,
            });
            pendingTitle = '';
            pendingLogo = '';
            if (items.length >= 40) break;
          }
        }
        if (items.length > 0) {
          res.json({
            ok: true,
            source: { id: sourceId, url: finalUrl, name: `${hostLabel} (${items.length})`, addedAt: Date.now(), items },
          });
          return;
        }
      }

      // 4b. HTML Page metadata + stream/iframe extraction
      const readMeta = (prop: string) => {
        const m =
          bodyText.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i')) ||
          bodyText.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
        return m?.[1]?.trim() || '';
      };
      const titleTag = bodyText.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
      const pageTitle = readMeta('og:title') || readMeta('twitter:title') || titleTag || hostLabel;
      const pageDesc = readMeta('og:description') || readMeta('description') || `Stream added from ${hostLabel}.`;
      const rawImg = readMeta('og:image') || readMeta('twitter:image');
      let resolvedImg = '';
      if (rawImg) {
        try {
          const abs = new URL(rawImg, finalUrl).toString();
          if (isSafeExternalHttpUrl(abs)) resolvedImg = abs;
        } catch {
          resolvedImg = '';
        }
      }
      const proxiedImg = resolvedImg ? `/api/feeds/image?url=${encodeURIComponent(resolvedImg)}` : defaultCover;

      const directExtracted = extractDirectStreamFromVimeosHtml(bodyText);
      const unwrappedFrame = extractUnwrappedLaMovieEmbedUrl(bodyText);
      let resolvedStream =
        directExtracted?.streamUrl ||
        (unwrappedFrame && isSafeExternalHttpUrl(unwrappedFrame) ? unwrappedFrame : '') ||
        finalUrl;
      if (resolvedStream && !isSafeExternalHttpUrl(resolvedStream)) {
        resolvedStream = finalUrl;
      }

      const item: LaMovieMediaItem = {
        id: `${sourceId}-web-0`,
        postId: Date.now(),
        slug: sourceId,
        mediaType: 'movies',
        sourceProvider: 'custom',
        customSourceId: sourceId,
        title: pageTitle.slice(0, 120),
        overview: pageDesc.slice(0, 320),
        posterUrl: proxiedImg,
        backdropUrl: proxiedImg,
        rawPosterUrl: resolvedImg,
        rawBackdropUrl: resolvedImg,
        genres: ['Custom Source', hostLabel],
        embedUrl: resolvedStream,
        pageUrl: finalUrl,
        channel: hostLabel,
      };
      res.json({
        ok: true,
        source: {
          id: sourceId,
          url: finalUrl,
          name: pageTitle.slice(0, 60) || hostLabel,
          addedAt: Date.now(),
          items: [item],
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse custom URL source';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  interface LibretroTreeIndex {
    repoFolder: string;
    byKey: Map<string, { boxart?: string; titleShot?: string; snap?: string }>;
    entries: Array<{ key: string; kind: 'boxart' | 'titleShot' | 'snap'; path: string; isUsa: boolean }>;
  }
  const libretroTreeInflight = new Map<string, Promise<LibretroTreeIndex | null>>();

  const getLibretroTreeIndex = async (
    systemLabel: 'GameCube' | 'PSP'
  ): Promise<LibretroTreeIndex | null> => {
    const repoFolder =
      systemLabel === 'GameCube' ? 'Nintendo_-_GameCube' : 'Sony_-_PlayStation_Portable';
    const cacheKey = `libretro:tree:v1:${repoFolder}`;
    const cached = detailCache.get(cacheKey) as CacheEntry<LibretroTreeIndex> | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const existing = libretroTreeInflight.get(repoFolder);
    if (existing) return existing;

    const p = (async (): Promise<LibretroTreeIndex | null> => {
      try {
        const res = await fetch(
          `https://api.github.com/repos/libretro-thumbnails/${repoFolder}/git/trees/master?recursive=1`,
          {
            signal: AbortSignal.timeout(8500),
            headers: {
              'User-Agent': 'SkyLineOS2/3.1 (Archive Cover Indexer)',
              Accept: 'application/vnd.github+json',
            },
          }
        );
        if (!res.ok) return null;
        const json = (await res.json()) as {
          tree?: Array<{ path?: string; type?: string }>;
        };
        const tree = Array.isArray(json.tree) ? json.tree : [];
        const byKey = new Map<string, { boxart?: string; titleShot?: string; snap?: string }>();
        const entries: Array<{
          key: string;
          kind: 'boxart' | 'titleShot' | 'snap';
          path: string;
          isUsa: boolean;
        }> = [];

        for (const node of tree) {
          if (node.type !== 'blob' || !node.path || !node.path.endsWith('.png')) continue;
          let kind: 'boxart' | 'titleShot' | 'snap' | null = null;
          let fileTitle = '';
          if (node.path.startsWith('Named_Boxarts/')) {
            kind = 'boxart';
            fileTitle = node.path.slice('Named_Boxarts/'.length, -4);
          } else if (node.path.startsWith('Named_Titles/')) {
            kind = 'titleShot';
            fileTitle = node.path.slice('Named_Titles/'.length, -4);
          } else if (node.path.startsWith('Named_Snaps/')) {
            kind = 'snap';
            fileTitle = node.path.slice('Named_Snaps/'.length, -4);
          }
          if (!kind || !fileTitle) continue;
          const isUsa = /\(USA\)/i.test(fileTitle);
          const key = normalizeArchiveLookupKey(fileTitle.replace(/_/g, ' '));
          if (!key) continue;
          entries.push({ key, kind, path: node.path, isUsa });
          const slot = byKey.get(key) || {};
          if (!slot[kind] || isUsa) {
            slot[kind] = node.path;
          }
          byKey.set(key, slot);
        }

        const indexData: LibretroTreeIndex = { repoFolder, byKey, entries };
        detailCache.set(cacheKey, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, data: indexData });
        return indexData;
      } catch {
        return null;
      } finally {
        libretroTreeInflight.delete(repoFolder);
      }
    })();

    libretroTreeInflight.set(repoFolder, p);
    return p;
  };

  const resolveLibretroUrlsForTitle = async (
    rawTitle: string,
    systemLabel: 'GameCube' | 'PSP'
  ): Promise<{ boxart?: string; titleShot?: string; snap?: string }> => {
    const idx = await getLibretroTreeIndex(systemLabel);
    if (!idx) return {};
    const searchTitle = normalizeArchiveSearchTitle(rawTitle);
    const keyCandidates = Array.from(
      new Set([
        normalizeArchiveLookupKey(rawTitle),
        normalizeArchiveLookupKey(searchTitle),
        normalizeArchiveLookupKey(searchTitle.replace(/[:\-–]/g, ' ')),
        normalizeArchiveLookupKey(searchTitle.split(/\s*[:\-–]\s*/)[0] || ''),
      ].filter((k) => k.length >= 3))
    );

    for (const k of keyCandidates) {
      const hit = idx.byKey.get(k);
      if (hit) {
        return {
          boxart: hit.boxart ? buildLibretroRawUrl(idx.repoFolder, hit.boxart) : undefined,
          titleShot: hit.titleShot ? buildLibretroRawUrl(idx.repoFolder, hit.titleShot) : undefined,
          snap: hit.snap ? buildLibretroRawUrl(idx.repoFolder, hit.snap) : undefined,
        };
      }
    }

    // Prefix / substring fuzzy match against indexed keys (prefer shortest key + USA region)
    const primaryKey = keyCandidates[0];
    if (primaryKey && primaryKey.length >= 4) {
      const matched: Record<'boxart' | 'titleShot' | 'snap', { score: number; path: string } | null> = {
        boxart: null,
        titleShot: null,
        snap: null,
      };
      for (const e of idx.entries) {
        if (!e.key.includes(primaryKey) && !primaryKey.includes(e.key)) continue;
        const lenDiff = Math.abs(e.key.length - primaryKey.length);
        const starts = e.key.startsWith(primaryKey) || primaryKey.startsWith(e.key) ? 0 : 100;
        const score = starts + lenDiff - (e.isUsa ? 10 : 0);
        const cur = matched[e.kind];
        if (!cur || score < cur.score) {
          matched[e.kind] = { score, path: e.path };
        }
      }
      if (matched.boxart || matched.titleShot || matched.snap) {
        return {
          boxart: matched.boxart ? buildLibretroRawUrl(idx.repoFolder, matched.boxart.path) : undefined,
          titleShot: matched.titleShot ? buildLibretroRawUrl(idx.repoFolder, matched.titleShot.path) : undefined,
          snap: matched.snap ? buildLibretroRawUrl(idx.repoFolder, matched.snap.path) : undefined,
        };
      }
    }
    return {};
  };

  const resolveWikipediaGameInfo = async (
    rawTitle: string,
    systemLabel: 'GameCube' | 'PSP'
  ): Promise<{ title: string; extract: string; imageUrl: string; pageUrl: string } | null> => {
    const searchTitle = normalizeArchiveSearchTitle(rawTitle);
    if (!searchTitle) return null;
    const cacheKey = `archwiki:${systemLabel}:${searchTitle.toLowerCase()}`;
    const cached = detailCache.get(cacheKey) as
      | CacheEntry<{ title: string; extract: string; imageUrl: string; pageUrl: string }>
      | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const fetchWikiSummary = async (slugTitle: string) => {
      const r = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slugTitle.replace(/\s+/g, '_'))}`,
        {
          signal: AbortSignal.timeout(3500),
          headers: { 'User-Agent': 'SkyLineOS2/3.1 (eShop Metadata Resolver)', Accept: 'application/json' },
        }
      ).catch(() => null);
      if (!r || !r.ok) return null;
      return (await r.json()) as {
        type?: string;
        title?: string;
        extract?: string;
        description?: string;
        originalimage?: { source?: string };
        thumbnail?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };
    };

    let wiki = await fetchWikiSummary(searchTitle);
    if (!wiki || !wiki.extract || wiki.type === 'disambiguation' || (!wiki.thumbnail?.source && !wiki.originalimage?.source)) {
      const queries = [`${searchTitle} (video game)`, searchTitle, `${searchTitle} ${systemLabel}`];
      for (const qTerm of queries) {
        const srRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(qTerm)}&limit=5&namespace=0&format=json`,
          {
            signal: AbortSignal.timeout(3500),
            headers: { 'User-Agent': 'SkyLineOS2/3.1 (eShop Metadata Resolver)' },
          }
        ).catch(() => null);
        if (!srRes || !srRes.ok) continue;
        const srJson = (await srRes.json()) as [string, string[]];
        const titles = Array.isArray(srJson?.[1]) ? srJson[1] : [];
        const picked =
          titles.find((t) => /\(video game\)/i.test(t)) ||
          titles.find((t) => t.toLowerCase() === searchTitle.toLowerCase()) ||
          titles[0];
        if (picked) {
          const candWiki = await fetchWikiSummary(picked);
          if (candWiki && candWiki.type !== 'disambiguation' && (candWiki.extract || candWiki.thumbnail?.source)) {
            wiki = candWiki;
            break;
          }
        }
      }
    }

    if (!wiki) return null;
    const result = {
      title: wiki.title || searchTitle,
      extract: String(wiki.extract || '').trim(),
      imageUrl: String(wiki.originalimage?.source || wiki.thumbnail?.source || '').trim(),
      pageUrl: String(wiki.content_urls?.desktop?.page || '').trim(),
    };
    if (result.extract || result.imageUrl) {
      detailCache.set(cacheKey, { expiresAt: Date.now() + 60 * 60 * 1000, data: result });
    }
    return result;
  };

  const resolveSteamStoreImage = async (rawTitle: string): Promise<string> => {
    const searchTitle = normalizeArchiveSearchTitle(rawTitle);
    if (!searchTitle) return '';
    try {
      const r = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(searchTitle)}&l=english&cc=US`,
        { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'Mozilla/5.0' } }
      );
      if (!r.ok) return '';
      const json = (await r.json()) as {
        items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
      };
      const hit = json.items?.[0];
      if (!hit) return '';
      if (hit.id) {
        return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${hit.id}/header.jpg`;
      }
      return hit.tiny_image || '';
    } catch {
      return '';
    }
  };

  // Resolve real boxart for Internet Archive ROMs via GitHub Libretro Thumbnails -> Wikipedia OpenSearch -> Steam -> SVG Fallback
  app.get('/api/apkports/archive-cover', async (req, res) => {
    const rawTitle = String(req.query.title ?? '').trim();
    const sysRaw = String(req.query.system ?? 'GameCube').trim();
    const systemLabel: 'GameCube' | 'PSP' = /psp/i.test(sysRaw) ? 'PSP' : 'GameCube';
    const title = cleanArchiveRomTitle(rawTitle) || rawTitle || 'Retro Game';

    const cacheKey = `archcover:v2:${systemLabel}:${title.toLowerCase()}`;
    const cached = detailCache.get(cacheKey) as
      | CacheEntry<{ buf: Buffer; contentType: string }>
      | undefined;
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.data.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.data.buf);
      return;
    }

    const tryFetchImage = async (url: string): Promise<boolean> => {
      if (!url || !isSafeExternalHttpUrl(url)) return false;
      try {
        const up = await fetch(url, {
          signal: AbortSignal.timeout(4000),
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        if (!up.ok) return false;
        const ct = up.headers.get('content-type') || 'image/png';
        if (!ct.startsWith('image/')) return false;
        const buf = Buffer.from(await up.arrayBuffer());
        if (buf.length <= 512) return false;
        detailCache.set(cacheKey, {
          expiresAt: Date.now() + 60 * 60 * 1000,
          data: { buf, contentType: ct },
        });
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buf);
        return true;
      } catch {
        return false;
      }
    };

    // 1. Cached GitHub Libretro Thumbnails Index (fuzzy + exact match)
    const treeMatch = await resolveLibretroUrlsForTitle(title, systemLabel);
    for (const url of [treeMatch.boxart, treeMatch.titleShot, treeMatch.snap]) {
      if (url && (await tryFetchImage(url))) return;
    }

    // 2. Direct candidate permutations on raw.githubusercontent.com
    const candidates = buildLibretroBoxartCandidates(title, systemLabel);
    for (const candUrl of candidates.slice(0, 5)) {
      if (await tryFetchImage(candUrl)) return;
    }

    // 3. Wikipedia REST + OpenSearch Summary Thumbnail
    const wiki = await resolveWikipediaGameInfo(title, systemLabel).catch(() => null);
    if (wiki?.imageUrl && (await tryFetchImage(wiki.imageUrl))) return;

    // 4. Steam Multiplatform Header Fallback
    const steamImg = await resolveSteamStoreImage(title);
    if (steamImg && (await tryFetchImage(steamImg))) return;

    const svgBuf = Buffer.from(makeArchiveCoverSvgString(title, systemLabel), 'utf8');
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(svgBuf);
  });

  // Live APKPorts.com / NSWPedia / SwitchsROM / Archive.org / Vimm's Vault Game Detail endpoint
  app.get('/api/apkports/game/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').trim();
    if (!slug) {
      res.status(400).json({ error: 'Missing slug' });
      return;
    }

    if (slug.startsWith('archive-')) {
      const archCached = (listCache.get('raw:archive:gc_psp') as CacheEntry<ApkpGameSummary[]> | undefined)?.data ?? [];
      const archMatch = [...archCached, ...ARCHIVE_FALLBACK_CATALOG].find((g) => g.slug === slug);
      if (archMatch) {
        const sysLabel: 'GameCube' | 'PSP' = /psp/i.test(archMatch.system || '') ? 'PSP' : 'GameCube';
        const cleanTitle = normalizeArchiveSearchTitle(archMatch.title) || archMatch.title;
        const [wiki, treeMatch] = await Promise.all([
          resolveWikipediaGameInfo(cleanTitle, sysLabel).catch(() => null),
          resolveLibretroUrlsForTitle(archMatch.title, sysLabel).catch(
            () => ({} as { boxart?: string; titleShot?: string; snap?: string })
          ),
        ]);

        const wikiExtract = wiki?.extract && wiki.extract.length > 30 ? wiki.extract : '';
        const wikiThumb = wiki?.imageUrl || '';
        const proxiedBoxart = treeMatch.boxart ? `/api/apkports/image?url=${encodeURIComponent(treeMatch.boxart)}` : '';
        const proxiedSnap = treeMatch.snap ? `/api/apkports/image?url=${encodeURIComponent(treeMatch.snap)}` : '';
        const proxiedTitle = treeMatch.titleShot ? `/api/apkports/image?url=${encodeURIComponent(treeMatch.titleShot)}` : '';
        const proxiedWiki = wikiThumb ? `/api/feeds/image?url=${encodeURIComponent(wikiThumb)}` : '';
        const bestCover = proxiedBoxart || proxiedWiki || archMatch.coverUrl;
        const shots = Array.from(
          new Set([bestCover, proxiedSnap, proxiedTitle, proxiedWiki, archMatch.coverUrl].filter(Boolean))
        );

        res.json({
          ...archMatch,
          title: normalizeArchiveSearchTitle(archMatch.title) || archMatch.title,
          coverUrl: bestCover,
          description: wikiExtract || archMatch.description,
          requirements: `${sysLabel} Verified Dump (${archMatch.version}) · Internet Archive`,
          developer: `${sysLabel} Collection`,
          releaseDate: 'Classic Archive',
          screenshots: shots,
          sourceUrl: archMatch.pageUrl || ARCHIVE_GAMECUBE_URL,
          pageUrl: archMatch.pageUrl || ARCHIVE_GAMECUBE_URL,
          downloadUrl: archMatch.downloadUrl || archMatch.pageUrl || ARCHIVE_GAMECUBE_URL,
        });
        return;
      }
    }

    const nswCached = (listCache.get('raw:nswpedia') as CacheEntry<ApkpGameSummary[]> | undefined)?.data ?? [];
    const nswMatch = [...nswCached, ...NSWPEDIA_FALLBACK_CATALOG].find((g) => g.slug === slug);
    if (nswMatch) {
      const targetPage = nswMatch.pageUrl || nswMatch.downloadUrl || `${NSWPEDIA_ORIGIN}/`;
      res.json({
        ...nswMatch,
        requirements: 'Nintendo Switch (NSP/XCI) · Eden Emulator Direct Boot Supported',
        developer: 'Nintendo Switch Library',
        releaseDate: '2026',
        screenshots: [nswMatch.coverUrl],
        sourceUrl: targetPage,
        pageUrl: targetPage,
        downloadUrl: targetPage,
      });
      return;
    }

    const sromCached = (listCache.get('raw:switchsrom') as CacheEntry<ApkpGameSummary[]> | undefined)?.data ?? [];
    const sromMatch = [...sromCached, ...SWITCHSROM_FALLBACK_CATALOG].find((g) => g.slug === slug);
    if (sromMatch || slug.startsWith('srom-') || slug.startsWith('swr-')) {
      const m = sromMatch ?? SWITCHSROM_FALLBACK_CATALOG[0];
      const targetPage = m.pageUrl || m.downloadUrl || `${SWITCHSROM_ORIGIN}/roms/`;
      res.json({
        ...m,
        requirements: 'Nintendo Switch (NSP/XCI) · SwitchsROM Library',
        developer: 'SwitchsROM Release',
        releaseDate: '2026',
        screenshots: [m.coverUrl],
        sourceUrl: targetPage,
        pageUrl: targetPage,
        downloadUrl: targetPage,
      });
      return;
    }

    if (slug.startsWith('vimm-')) {
      let vimmMatch: ApkpGameSummary | undefined;
      for (const [k, v] of listCache.entries()) {
        if (k.startsWith('raw:vimm:') && Array.isArray(v.data)) {
          const hit = (v.data as ApkpGameSummary[]).find((g) => g.slug === slug);
          if (hit) { vimmMatch = hit; break; }
        }
      }
      if (!vimmMatch) vimmMatch = VIMM_FALLBACK_CATALOG.find((g) => g.slug === slug);
      const idMatch = slug.match(/(\d+)$/);
      const vPage = vimmMatch?.pageUrl || (idMatch ? `${VIMM_ORIGIN}/vault/${idMatch[1]}` : `${VIMM_ORIGIN}/vault`);
      const vImg = idMatch
        ? `/api/apkports/image?url=${encodeURIComponent(`${VIMM_ORIGIN}/image.php?type=box&id=${idMatch[1]}`)}`
        : vimmMatch?.coverUrl || '';
      res.json({
        ...(vimmMatch ?? {
          id: slug,
          slug,
          title: slug.replace(/^vimm-[^-]+-/, 'Vault #'),
          coverUrl: vImg,
          rawImageUrl: vImg,
          version: 'Emulator ROM',
          portType: 'official' as const,
          categories: ['Retro ROM'],
          franchises: ["Vimm's Vault"],
          sourceSite: 'vimm' as const,
        }),
        requirements: 'RetroArch / Standalone Emulator · Vimm’s Lair Verified Dump',
        developer: "Vimm's Lair Vault",
        releaseDate: 'Classic Vault',
        screenshots: vImg ? [vImg] : [],
        sourceUrl: vPage,
        pageUrl: vPage,
        downloadUrl: vPage,
      });
      return;
    }

    const cached = detailCache.get(slug);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const upstream = await fetch(`${APKP_ORIGIN}/game/${encodeURIComponent(slug)}`, {
        signal: AbortSignal.timeout(2500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!upstream.ok) {
        throw new Error(`Status ${upstream.status}`);
      }
      const html = await upstream.text();
      const detail = parseApkPortsDetailHtml(html, slug);
      if (!detail) {
        throw new Error('Could not parse detail');
      }
      detailCache.set(slug, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        data: detail,
      });
      res.json(detail);
    } catch {
      const apkpCached = (listCache.get('raw:apkports') as CacheEntry<ApkpGameSummary[]> | undefined)?.data ?? [];
      const fb = [...apkpCached, ...APKP_FALLBACK_CATALOG].find((g) => g.slug === slug) ?? APKP_FALLBACK_CATALOG[0];
      const pageUrl = `${APKP_ORIGIN}/game/${encodeURIComponent(slug)}`;
      res.json({
        ...fb,
        description:
          fb.description ||
          `${fb.title} — Complete Android handheld release available via APKPorts.com with full controller support.`,
        requirements: 'Android 10+ · Gamepad / RP5 Controls Supported',
        developer: fb.franchises[0] || 'APKPorts Community',
        releaseDate: '2026',
        screenshots: [fb.coverUrl],
        sourceUrl: pageUrl,
        pageUrl,
        downloadUrl: pageUrl,
        videoUrl: fb.videoUrl,
      });
    }
  });

  // Allowlisted Image Proxy for APKPorts, NSWPedia, SwitchsROM, Archive & Vimm thumbnails with artwork fallback
  app.get('/api/apkports/image', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    const fallbackTitle = String(req.query.title ?? '').trim();

    const trySendFallbackArtwork = async (): Promise<boolean> => {
      if (!fallbackTitle) return false;
      const cleanTitle = fallbackTitle
        .replace(/\s*\([^)]*\)/g, '')
        .replace(/\s*\[[^\]]*\]/g, '')
        .replace(/\b(?:NSP|XCI|ROM|ISO|RVZ|APK|Switch|Download|Free|USA|Europe|Japan|Disc\s*\d+)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanTitle) return false;
      try {
        const wikiRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTitle.replace(/\s+/g, '_'))}`,
          {
            signal: AbortSignal.timeout(2500),
            headers: { 'User-Agent': 'SkyLineOS2/1.0 (Handheld Launcher)', Accept: 'application/json' },
          }
        ).catch(() => null);
        if (wikiRes && wikiRes.ok) {
          const wJson = (await wikiRes.json()) as {
            originalimage?: { source?: string };
            thumbnail?: { source?: string };
          };
          const artUrl = wJson?.originalimage?.source || wJson?.thumbnail?.source || '';
          if (artUrl && /^https?:\/\//i.test(artUrl)) {
            const imgRes = await fetch(artUrl, {
              signal: AbortSignal.timeout(3000),
              headers: { 'User-Agent': 'SkyLineOS2/1.0 (Handheld Launcher)' },
            }).catch(() => null);
            if (imgRes && imgRes.ok) {
              const ct = imgRes.headers.get('content-type') || 'image/jpeg';
              const buf = Buffer.from(await imgRes.arrayBuffer());
              res.setHeader('Content-Type', ct);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.send(buf);
              return true;
            }
          }
        }
        const steamRes = await fetch(
          `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(cleanTitle)}&l=english&cc=US`,
          { signal: AbortSignal.timeout(2500), headers: { 'User-Agent': 'Mozilla/5.0' } }
        ).catch(() => null);
        if (steamRes && steamRes.ok) {
          const sJson = (await steamRes.json()) as { items?: Array<{ tiny_image?: string; id?: number }> };
          const topId = sJson?.items?.[0]?.id;
          const artUrl = topId
            ? `https://cdn.akamai.steamstatic.com/steam/apps/${topId}/header.jpg`
            : sJson?.items?.[0]?.tiny_image || '';
          if (artUrl) {
            const imgRes = await fetch(artUrl, { signal: AbortSignal.timeout(2800) }).catch(() => null);
            if (imgRes && imgRes.ok) {
              const ct = imgRes.headers.get('content-type') || 'image/jpeg';
              const buf = Buffer.from(await imgRes.arrayBuffer());
              res.setHeader('Content-Type', ct);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.send(buf);
              return true;
            }
          }
        }
      } catch {
        // ignore fallback fetch errors
      }
      return false;
    };

    const sendDefaultSvg = () => {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(FALLBACK_COVER_SVG);
    };

    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      parsedUrl = null;
    }

    if (
      !parsedUrl ||
      !['https:', 'http:'].includes(parsedUrl.protocol) ||
      (!ALLOWED_IMAGE_HOSTS.has(parsedUrl.hostname) && !isSafeExternalHttpUrl(rawUrl))
    ) {
      if (await trySendFallbackArtwork()) return;
      sendDefaultSvg();
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        signal: AbortSignal.timeout(4000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36',
          Referer: `${parsedUrl.origin}/`,
        },
      });
      if (!upstream.ok) {
        if (await trySendFallbackArtwork()) return;
        sendDefaultSvg();
        return;
      }
      const contentType = (upstream.headers.get('content-type') || 'image/webp').toLowerCase();
      if (!contentType.startsWith('image/')) {
        if (await trySendFallbackArtwork()) return;
        sendDefaultSvg();
        return;
      }
      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength < 600) {
        if (await trySendFallbackArtwork()) return;
        sendDefaultSvg();
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arrayBuf));
    } catch {
      if (await trySendFallbackArtwork()) return;
      sendDefaultSvg();
    }
  });

  // Live RSS Feed Endpoints for Nintendo Online & General News Sections
  app.get('/api/feeds/nso', async (req, res) => {
    const rawCat = String(req.query.category || 'nintendo') as NsoCategoryId;
    const category: NsoCategoryId = rawCat in NEWS_FALLBACK_BY_CATEGORY ? rawCat : 'nintendo';
    const refresh = req.query.refresh === '1';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const chunkSize = 12;

    const cacheKey = `nso:${category}`;
    const cached = !refresh ? feedCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      const start = (page - 1) * chunkSize;
      const slice = cached.data.slice(start, start + chunkSize);
      res.json({
        items: slice.length > 0 ? slice : cached.data.slice(0, chunkSize),
        source: 'cache',
        page,
        hasMore: cached.data.length > start + chunkSize,
      });
      return;
    }
    try {
      const sources =
        category === 'nintendo'
          ? NSO_RSS_SOURCES
          : NSO_RSS_BY_CATEGORY[category] || NSO_RSS_SOURCES;
      const results = await Promise.allSettled(
        sources.map(async (src) => {
          const r = await fetch(src.url, {
            signal: AbortSignal.timeout(2600),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              Accept: 'application/rss+xml, application/xml, text/xml',
            },
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const xml = await r.text();
          return parseRssOrAtomXml(xml, src.name, category, src.colors).slice(0, 14);
        })
      );
      const merged: NewsFeedItem[] = [];
      for (const r of results) {
        if (r.status === 'fulfilled') merged.push(...r.value);
      }
      if (merged.length === 0) throw new Error('No live NSO items');
      // Interleave sources so Nintendo Life / YouTube / Nintendo Everything appear evenly,
      // and enrich any items missing an authentic photo with og:image / YouTube video lookup.
      const looksLikeSiteLogo = (url?: string) =>
        !url ||
        /(site-icon|cropped-|apple-touch-icon|default-image|placeholder|wp-content\/themes|-150x150|masthead|nintendolife\.com\/img|logo|favicon)/i.test(
          url
        );

      const enrichAndFilterNewsItems = async (rawItems: NewsFeedItem[]) => {
        const candidates = rawItems.slice(0, 36);
        await Promise.allSettled(
          candidates.map(async (item) => {
            const hasLogoOrNoImage = looksLikeSiteLogo(item.imageUrl);
            if (hasLogoOrNoImage) item.imageUrl = '';
            const needsMedia = !item.imageUrl || !item.videoUrl;
            const needsFullText = (item.content || '').length < 150;
            if ((needsMedia || needsFullText) && item.url.startsWith('http')) {
              try {
                const pageRes = await fetch(item.url, {
                  signal: AbortSignal.timeout(2500),
                  headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0',
                    Accept: 'text/html,application/xhtml+xml',
                  },
                });
                if (pageRes.ok) {
                  const html = await pageRes.text();
                  const ext = extractArticleContentHtml(html, item.url);
                  if (!item.imageUrl && ext.heroImageUrl && !looksLikeSiteLogo(ext.heroImageUrl)) {
                    item.imageUrl = ext.heroImageUrl;
                  }
                  if (!item.videoUrl && ext.videoUrl) item.videoUrl = ext.videoUrl;
                  if (ext.paragraphs.length > 0) {
                    const joined = ext.paragraphs.join('\n\n');
                    if (joined.length > (item.content || '').length) {
                      item.content = joined;
                      item.summary =
                        ext.paragraphs[0].length > 180
                          ? `${ext.paragraphs[0].slice(0, 177).trim()}...`
                          : ext.paragraphs[0];
                    }
                  }
                }
              } catch {
                // ignore timeout
              }
            }
          })
        );
        return candidates.filter((item) => {
          const hasMedia = Boolean((item.imageUrl && item.imageUrl.trim()) || (item.videoUrl && item.videoUrl.trim()));
          const body = (item.content || item.summary || '').trim();
          const hasCompleteText = body.length >= 24 && !/full coverage available at/i.test(body);
          return hasMedia && hasCompleteText;
        });
      };

      const sortedMerged = [...merged].sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
      const fullList = await enrichAndFilterNewsItems(sortedMerged);
      if (fullList.length === 0) throw new Error('No complete media news items');
      feedCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: fullList });
      const start = (page - 1) * chunkSize;
      const items = fullList.slice(start, start + chunkSize);
      res.json({
        items,
        source: 'live',
        page,
        hasMore: fullList.length > start + chunkSize,
      });
    } catch {
      const catBase = NEWS_FALLBACK_BY_CATEGORY[category];
      const allFallback = [...catBase, ...NSO_FALLBACK_ITEMS.filter((x) => x.category !== category)];
      const start = (page - 1) * chunkSize;
      const items = allFallback.slice(start, start + chunkSize);
      res.json({
        items: items.length > 0 ? items : catBase,
        source: 'fallback',
        page,
        hasMore: allFallback.length > start + chunkSize,
      });
    }
  });

  app.get('/api/feeds/news', async (req, res) => {
    const rawCat = String(req.query.category || 'latest') as GeneralNewsCategoryId;
    const category: GeneralNewsCategoryId =
      rawCat in GENERAL_NEWS_FALLBACK_BY_CATEGORY ? rawCat : 'latest';
    const country = String(req.query.country ?? 'Puerto Rico').trim() || 'Puerto Rico';
    const refresh = req.query.refresh === '1';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const chunkSize = 12;

    const cacheKey = `news:${category}:${category === 'location' ? country.toLowerCase() : 'global'}`;
    const cached = !refresh ? feedCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      const start = (page - 1) * chunkSize;
      const slice = cached.data.slice(start, start + chunkSize);
      res.json({
        items: slice.length > 0 ? slice : cached.data.slice(0, chunkSize),
        source: 'cache',
        page,
        hasMore: cached.data.length > start + chunkSize,
      });
      return;
    }

    try {
      const merged: NewsFeedItem[] = [];
      let sources = GENERAL_NEWS_RSS_BY_CATEGORY[category] || [];
      if (category === 'location' && country.toLowerCase() !== 'puerto rico') {
        const countryLower = country.toLowerCase();
        const isSpanish = /(spain|espana|españa|mexico|méxico|colombia|argentina|chile|peru|perú|dominican|dominicana|cuba)/i.test(countryLower);
        const lang = isSpanish
          ? 'es-419&gl=US&ceid=US:es-419'
          : 'en-US&gl=US&ceid=US:en';
        const qTerm = isSpanish ? `${country} noticias locales` : `${country} local news`;
        sources = [
          {
            name: `${country} Noticias`,
            url: `https://www.bing.com/news/search?q=${encodeURIComponent(qTerm)}&format=rss`,
            colors: ['#0284C7', '#1E3A8A'],
          },
          {
            name: `${country} Headlines`,
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(qTerm)}&hl=${lang}`,
            colors: ['#059669', '#0F766E'],
          },
        ];
      }
      const results = await Promise.allSettled(
        sources.map(async (src) => {
          const r = await fetch(src.url, {
            signal: AbortSignal.timeout(3000),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              Accept:
                src.kind === 'reddit'
                  ? 'application/json'
                  : 'application/rss+xml, application/xml, text/xml',
            },
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          if (src.kind === 'reddit') {
            const json = await r.json();
            return parseRedditJsonPosts(json, src.name, category).slice(0, 14);
          }
          const xml = await r.text();
          return parseRssOrAtomXml(xml, src.name, category, src.colors).slice(0, 14);
        })
      );
      for (const r of results) {
        if (r.status === 'fulfilled') merged.push(...r.value);
      }

      if (merged.length === 0) throw new Error('Empty news feed');
      const looksLikeNewsLogo = (url?: string) =>
        !url ||
        /(site-icon|cropped-|apple-touch-icon|default-image|placeholder|wp-content\/themes|-150x150|masthead|logo|favicon)/i.test(
          url
        );
      const sortedMerged = [...merged].sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
      const candidates = sortedMerged.slice(0, 36);
      await Promise.allSettled(
        candidates.map(async (item) => {
          if (looksLikeNewsLogo(item.imageUrl)) item.imageUrl = '';
          const needsMedia = !item.imageUrl || !item.videoUrl;
          const needsFullText = (item.content || '').length < 150;
          if ((needsMedia || needsFullText) && item.url.startsWith('http')) {
            try {
              const pageRes = await fetch(item.url, {
                signal: AbortSignal.timeout(2500),
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0',
                  Accept: 'text/html,application/xhtml+xml',
                },
              });
              if (pageRes.ok) {
                const html = await pageRes.text();
                const ext = extractArticleContentHtml(html, item.url);
                if (!item.imageUrl && ext.heroImageUrl && !looksLikeNewsLogo(ext.heroImageUrl)) {
                  item.imageUrl = ext.heroImageUrl;
                }
                if (!item.videoUrl && ext.videoUrl) item.videoUrl = ext.videoUrl;
                if (ext.paragraphs.length > 0) {
                  const joined = ext.paragraphs.join('\n\n');
                  if (joined.length > (item.content || '').length) {
                    item.content = joined;
                    item.summary =
                      ext.paragraphs[0].length > 180
                        ? `${ext.paragraphs[0].slice(0, 177).trim()}...`
                        : ext.paragraphs[0];
                  }
                }
              }
            } catch {
              // ignore timeout
            }
          }
        })
      );

      const fullList = candidates.filter((item) => {
        const hasMedia = Boolean((item.imageUrl && item.imageUrl.trim()) || (item.videoUrl && item.videoUrl.trim()));
        const body = (item.content || item.summary || '').trim();
        const hasCompleteText = body.length >= 24 && !/full coverage available at/i.test(body);
        return hasMedia && hasCompleteText;
      });
      if (fullList.length === 0) throw new Error('No complete media news items');
      feedCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: fullList });
      const start = (page - 1) * chunkSize;
      res.json({
        items: fullList.slice(start, start + chunkSize),
        source: 'live',
        page,
        hasMore: fullList.length > start + chunkSize,
      });
    } catch {
      const catBase = GENERAL_NEWS_FALLBACK_BY_CATEGORY[category];
      const allFallback = [
        ...catBase,
        ...GENERAL_NEWS_FALLBACK_ITEMS.filter((x) => x.category !== category),
      ];
      const start = (page - 1) * chunkSize;
      const items = allFallback.slice(start, start + chunkSize);
      res.json({
        items: items.length > 0 ? items : catBase,
        source: 'fallback',
        page,
        hasMore: allFallback.length > start + chunkSize,
      });
    }
  });

  // Full Article + Inline Images + Authentic Embedded Video Extractor for NSO / News Reader
  app.get('/api/feeds/article', async (req, res) => {
    let rawUrl = String(req.query.url ?? '').trim();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
      // Unwrap Bing News / Google News click redirectors when real url is in query params
      if (parsedUrl.hostname.includes('bing.com') && parsedUrl.searchParams.get('url')) {
        rawUrl = parsedUrl.searchParams.get('url')!;
        parsedUrl = new URL(rawUrl);
      } else if (parsedUrl.hostname.includes('news.google.com') && parsedUrl.searchParams.get('url')) {
        rawUrl = parsedUrl.searchParams.get('url')!;
        parsedUrl = new URL(rawUrl);
      }
    } catch {
      res.status(400).json({ error: 'Invalid URL' });
      return;
    }
    if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
      res.status(400).json({ error: 'Unsupported protocol' });
      return;
    }

    const cacheKey = `article:v2:${parsedUrl.toString()}`;
    const cached = articleCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        signal: AbortSignal.timeout(4500),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
        },
      });
      if (!upstream.ok) {
        throw new Error(`HTTP ${upstream.status}`);
      }
      const finalUrl = upstream.url || parsedUrl.toString();
      const html = await upstream.text();
      const extracted = extractArticleContentHtml(html, finalUrl);
      const payload = {
        url: finalUrl,
        paragraphs: extracted.paragraphs,
        blocks: extracted.blocks,
        heroImageUrl: extracted.heroImageUrl,
        videoUrl: extracted.videoUrl, // Only genuine video embedded in the source article
      };
      articleCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      res.json({
        url: parsedUrl.toString(),
        paragraphs: [],
        blocks: [],
      });
    }
  });

  app.get('/api/feeds/image', async (req, res) => {
    const rawUrl = String(req.query.url ?? '');
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(FALLBACK_COVER_SVG);
      return;
    }
    if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(FALLBACK_COVER_SVG);
      return;
    }
    try {
      const upstream = await fetch(parsedUrl.toString(), {
        signal: AbortSignal.timeout(4500),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Referer: `${parsedUrl.origin}/`,
        },
      });
      if (!upstream.ok) {
        res.setHeader('Content-Type', 'image/svg+xml');
        res.send(FALLBACK_COVER_SVG);
        return;
      }
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      const looksLikeImgExt = /\.(jpe?g|png|webp|gif|avif|svg)(\?|$)/i.test(parsedUrl.pathname);
      if (!ct.startsWith('image/') && !looksLikeImgExt) {
        res.setHeader('Content-Type', 'image/svg+xml');
        res.send(FALLBACK_COVER_SVG);
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct.startsWith('image/') ? ct : 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(FALLBACK_COVER_SVG);
    }
  });

  // Strict category-matched YouTube TV feed:
  // - mode='nso' -> ONLY official Nintendo YouTube channel (UCGIY_O-8vW4rfX98KlMkvRg)
  // - mode='news' -> Strict topic/country news video highlights on YouTube
  app.get('/api/feeds/tv-videos', async (req, res) => {
    const mode = String(req.query.mode ?? 'news').trim().toLowerCase();
    const category = String(req.query.category ?? 'latest').trim().toLowerCase();
    const country = String(req.query.country ?? 'Puerto Rico').trim() || 'Puerto Rico';

    const cacheKey = `tv-videos:v1:${mode}:${category}:${category === 'location' ? country.toLowerCase() : 'global'}`;
    const cached = detailCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    const toEmbed = (videoId: string) =>
      `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1`;

    if (mode === 'nso') {
      try {
        const ytFeedUrl = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCGIY_O-8vW4rfX98KlMkvRg';
        const r = await fetch(ytFeedUrl, {
          signal: AbortSignal.timeout(3500),
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0' },
        });
        if (r.ok) {
          const xml = await r.text();
          const parsed = parseRssOrAtomXml(xml, 'Nintendo Official', category || 'nintendo', ['#E60012', '#111827']);
          const videos = parsed
            .map((item) => {
              const vid = extractYouTubeVideoId(item.videoUrl || item.url);
              if (!vid) return null;
              return {
                id: `yt-nintendo-${vid}`,
                title: item.title,
                source: 'Nintendo YouTube',
                imageUrl: `https://i.ytimg.com/vi/${vid}/hq720.jpg`,
                url: item.url,
                videoUrl: `https://www.youtube.com/watch?v=${vid}`,
                embedUrl: toEmbed(vid),
                category: item.category,
                publishedAt: item.publishedAt,
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
            .slice(0, 14);
          if (videos.length > 0) {
            const payload = { videos, source: 'nintendo-official-youtube' };
            detailCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: payload });
            res.json(payload);
            return;
          }
        }
      } catch {
        // fallback below
      }
      // Second live fallback: YouTube search for official Nintendo trailers/Direct
      try {
        const nsoSearchRes = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`Nintendo Switch 2 ${category === 'nintendo' ? 'Official Trailer Direct' : `${category} trailer`}`)}`,
          {
            signal: AbortSignal.timeout(3500),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }
        ).catch(() => null);
        if (nsoSearchRes && nsoSearchRes.ok) {
          const cards = extractYouTubeVideosFromHtml(await nsoSearchRes.text()).slice(0, 12);
          if (cards.length > 0) {
            const payload = {
              videos: cards.map((c) => ({
                id: `yt-nintendo-${c.videoId}`,
                title: c.title,
                source: c.channel || 'Nintendo YouTube',
                imageUrl: `https://i.ytimg.com/vi/${c.videoId}/hq720.jpg`,
                url: c.url,
                videoUrl: c.url,
                embedUrl: toEmbed(c.videoId),
                category: category || 'nintendo',
                publishedAt: c.publishedTimeText || 'Nintendo',
              })),
              source: 'nintendo-youtube-search',
            };
            detailCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: payload });
            res.json(payload);
            return;
          }
        }
      } catch {
        // ignore search error
      }
      // Verified playable official Nintendo fallback videos + Dailymotion direct stream fallback
      const officialFallbackIds = [
        { id: '3pE23YTYEZM', title: 'Nintendo Switch 2 Official First-Look Trailer' },
        { id: 'uHGShqcAHlQ', title: 'The Legend of Zelda Official Showcase Trailer' },
        { id: 'zw47_q9wbBE', title: 'Nintendo Direct Game Highlights' },
      ];
      res.json({
        videos: officialFallbackIds.map((v) => ({
          id: `yt-nintendo-${v.id}`,
          title: v.title,
          source: 'Nintendo YouTube',
          imageUrl: `https://i.ytimg.com/vi/${v.id}/hq720.jpg`,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          videoUrl: `https://www.youtube.com/watch?v=${v.id}`,
          embedUrl: toEmbed(v.id),
          category: 'nintendo',
          publishedAt: 'Official',
        })),
        source: 'nintendo-official-fallback',
      });
      return;
    }

    // News TV Mode: fetch location-aware / TODAY's news videos with Dailymotion direct HLS fallback
    const todayStr = new Date().toISOString().slice(0, 10);
    const cacheKeyTv = `tv-videos:v3:${mode}:${category}:${category === 'location' ? country.toLowerCase() : 'global'}:${todayStr}`;
    const cachedToday = detailCache.get(cacheKeyTv);
    if (cachedToday && cachedToday.expiresAt > Date.now()) {
      res.json(cachedToday.data);
      return;
    }

    const isSpanishCountry = /puerto rico|mexico|méxico|spain|españa|espana|colombia|argentina|dominican|chile|peru|perú|cuba/i.test(country);
    const queryMap: Record<string, string> = {
      latest: 'BBC World News breaking news highlights today',
      location: isSpanishCountry
        ? `${country} noticias locales noticentro telemundo reportaje hoy`
        : `${country} local news broadcast report today`,
      politics: 'world politics news report today Reuters BBC',
      economy: 'global economy financial markets news report today',
      tech: 'The Verge MKBHD technology news review today',
      entertainment: 'entertainment movie trailers hollywood news highlights today',
      sports: 'ESPN BBC Sport top sports highlights today',
      xcom: 'breaking viral news trending world highlights today',
    };
    const searchQuery = queryMap[category] || queryMap.latest;

    const isFromTodayText = (txt?: string): boolean => {
      const low = String(txt || '').toLowerCase();
      if (!low) return true;
      if (/(year|month|week)s?\s+ago|hace\s+\d+\s+(año|mes|semana)/i.test(low)) return false;
      if (/\b(hour|minute|second|min|hr)s?\s+ago|streamed\s+\d+\s+hour|today|just now|hace\s+\d+\s+(hora|minuto)|hoy/i.test(low)) {
        return true;
      }
      if (/1\s+day\s+ago/i.test(low)) return false;
      return true;
    };

    try {
      // Try Today filter, Upload Date sort, and unfiltered relevance search
      const searchParams = ['EgIIAg%253D%253D', 'CAI%253D', ''];
      for (const spFilter of searchParams) {
        const spSuffix = spFilter ? `&sp=${spFilter}` : '';
        const ytSearchRes = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}${spSuffix}`,
          {
            signal: AbortSignal.timeout(4000),
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
              'Accept-Language': category === 'location' && isSpanishCountry
                ? 'es-419,es;q=0.9,en;q=0.8'
                : 'en-US,en;q=0.9',
            },
          }
        ).catch(() => null);
        if (!ytSearchRes || !ytSearchRes.ok) continue;
        const html = await ytSearchRes.text();
        const cards = extractYouTubeVideosFromHtml(html);
        const todayCards = cards.filter((c) => isFromTodayText(c.publishedTimeText));
        const pool = todayCards.length >= 2 ? todayCards : cards;
        const strictTopicWords = category === 'location'
          ? country.toLowerCase().split(/\s+/).filter((w) => w.length >= 3)
          : [];
        const filteredCards = strictTopicWords.length > 0
          ? pool.filter((c) => {
              const t = c.title.toLowerCase();
              return strictTopicWords.some((w) => t.includes(w)) || /wapa|telemundo|noticentro|elnuevodia|primerahora|noticias/i.test(t);
            })
          : pool;
        const chosen = (filteredCards.length >= 2 ? filteredCards : pool).slice(0, 12);
        if (chosen.length > 0) {
          const payload = {
            videos: chosen.map((c) => ({
              id: `yt-news-${category}-${c.videoId}`,
              title: c.title,
              source: category === 'location' ? `${country} Noticias` : `${category.toUpperCase()} News TV`,
              imageUrl: `https://i.ytimg.com/vi/${c.videoId}/hq720.jpg`,
              url: `https://www.youtube.com/watch?v=${c.videoId}`,
              videoUrl: `https://www.youtube.com/watch?v=${c.videoId}`,
              embedUrl: toEmbed(c.videoId),
              category,
              publishedAt: c.publishedTimeText || 'Today',
            })),
            source: spFilter.startsWith('EgIIAg') ? 'youtube-news-today' : 'youtube-news-category',
          };
          detailCache.set(cacheKeyTv, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
          res.json(payload);
          return;
        }
      }

      // Direct native-stream fallback via Dailymotion API (guarantees News TV loads even if YouTube HTML changes/throttles)
      const dmQuery = category === 'location'
        ? (isSpanishCountry ? `${country} noticias` : `${country} news`)
        : `${category === 'latest' ? 'world' : category} news`;
      const dmRes = await fetch(
        `https://api.dailymotion.com/videos?search=${encodeURIComponent(dmQuery)}&fields=id,title,thumbnail_720_url,thumbnail_url&limit=12&sort=relevance`,
        { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'Mozilla/5.0' } }
      ).catch(() => null);
      if (dmRes && dmRes.ok) {
        const dmJson = (await dmRes.json()) as {
          list?: Array<{ id?: string; title?: string; thumbnail_720_url?: string; thumbnail_url?: string }>;
        };
        const dmList = (dmJson?.list || []).filter((x) => Boolean(x?.id && x?.title));
        if (dmList.length > 0) {
          const payload = {
            videos: dmList.map((d) => ({
              id: `dm-news-${category}-${d.id}`,
              title: String(d.title),
              source: category === 'location' ? `${country} Noticias` : `${category.toUpperCase()} News TV`,
              imageUrl: String(d.thumbnail_720_url || d.thumbnail_url || ''),
              url: `https://www.dailymotion.com/video/${d.id}`,
              videoUrl: `dm:${d.id}`,
              embedUrl: `https://www.dailymotion.com/embed/video/${d.id}?autoplay=1&controls=0`,
              category,
              publishedAt: 'Today',
            })),
            source: 'dailymotion-news-tv',
          };
          detailCache.set(cacheKeyTv, { expiresAt: Date.now() + 8 * 60 * 1000, data: payload });
          res.json(payload);
          return;
        }
      }
    } catch {
      // fall through
    }

    res.json({ videos: [], source: 'empty' });
  });

  // Resolve lightweight playable MP4/HLS stream or category-matched embed for News/NSO TV Mode
  app.get('/api/feeds/tv-stream', async (req, res) => {
    const title = String(req.query.title ?? '').trim();
    const rawVideo = String(req.query.videoUrl ?? '').trim();
    const mode = String(req.query.mode ?? 'news').trim().toLowerCase();
    const category = String(req.query.category ?? 'latest').trim().toLowerCase();
    const country = String(req.query.country ?? 'Puerto Rico').trim() || 'Puerto Rico';

    if (/\.(mp4|webm|m4v|m3u8)(\?|$)/i.test(rawVideo)) {
      res.json({
        streamUrl: rawVideo,
        kind: /\.m3u8/i.test(rawVideo) ? 'hls' : 'mp4',
        embedUrl: '',
      });
      return;
    }

    const directYtId = extractYouTubeVideoId(rawVideo);
    if (directYtId) {
      res.json({
        streamUrl: '',
        kind: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${directYtId}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1`,
      });
      return;
    }

    const resolveDmId = async (dmId: string): Promise<{ streamUrl: string; kind: 'hls' | 'mp4'; embedUrl: string } | null> => {
      try {
        const metaRes = await fetch(`https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(dmId)}`, {
          signal: AbortSignal.timeout(3500),
          headers: { 'User-Agent': 'Mozilla/5.0' },
        });
        if (!metaRes.ok) return null;
        const meta = (await metaRes.json()) as {
          qualities?: Record<string, Array<{ url?: string; type?: string }>>;
        };
        const q = meta?.qualities;
        const qAuto = q?.auto?.[0]?.url?.split('#')[0];
        const q380 = q?.['380']?.[0]?.url?.split('#')[0];
        const q480 = q?.['480']?.[0]?.url?.split('#')[0];
        const direct = qAuto || q380 || q480 || '';
        if (direct) {
          const isHls = direct.includes('.m3u8');
          const finalUrl = isHls ? `/api/video/hls?url=${encodeURIComponent(direct)}` : direct;
          return {
            streamUrl: finalUrl,
            kind: isHls ? 'hls' : 'mp4',
            embedUrl: `https://www.dailymotion.com/embed/video/${dmId}?autoplay=1&controls=0`,
          };
        }
      } catch {
        // ignore
      }
      return null;
    };

    try {
      const dmDirect = rawVideo.match(/dm:([A-Za-z0-9]+)/i) || rawVideo.match(/dailymotion\.com\/(?:video|embed\/video)\/([A-Za-z0-9]+)/i);
      if (dmDirect?.[1]) {
        const r = await resolveDmId(dmDirect[1]);
        if (r) {
          res.json(r);
          return;
        }
      }

      const stopWords = new Set([
        'about', 'after', 'amid', 'been', 'could', 'first', 'from', 'have', 'here', 'into',
        'just', 'more', 'news', 'over', 'report', 'says', 'some', 'than', 'that', 'their',
        'them', 'then', 'there', 'these', 'they', 'this', 'today', 'under', 'update', 'video',
        'watch', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your',
        'como', 'para', 'pero', 'sobre', 'este', 'esta', 'esto', 'entre', 'tras', 'desde', 'hasta',
      ]);
      const rawTokens = title
        .toLowerCase()
        .replace(/[^a-z0-9à-ÿ\s]/gi, ' ')
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 3 && !stopWords.has(w));
      const headlineTokens = Array.from(new Set(rawTokens)).slice(0, 8);
      const topicPrefix =
        mode === 'nso'
          ? 'Nintendo Switch'
          : category === 'location'
            ? `${country} noticias`
            : 'news';
      const cleanedTitle = headlineTokens.slice(0, 6).join(' ');
      const cleanQ = `${cleanedTitle} ${topicPrefix}`.trim() || topicPrefix;

      const scoreCandidateTitle = (candTitle: string): number => {
        if (!candTitle) return 0;
        const tl = candTitle.toLowerCase();
        // Skip unrelated non-Latin scripts when article headline is Latin text
        if (/^[a-z0-9]/i.test(cleanedTitle) && /[\u0900-\u0D7F\u0600-\u06FF\u4E00-\u9FFF]/.test(candTitle)) {
          return -10;
        }
        let score = 0;
        for (const tok of headlineTokens) {
          if (new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(tl)) {
            score += tok.length >= 5 ? 3 : 2;
          } else if (tl.includes(tok)) {
            score += 1;
          }
        }
        if (/#shorts/i.test(candTitle)) score -= 3;
        return score;
      };
      const minRequiredScore =
        headlineTokens.length >= 3
          ? 2
          : headlineTokens.length >= 1
            ? 1
            : 0;

      // Prefer strictly headline-relevant YouTube match first for authentic news/Nintendo highlights
      const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQ)}`, {
        signal: AbortSignal.timeout(3500),
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0' },
      }).catch(() => null);
      let topFallbackYt: YouTubeVideoCard | null = null;
      if (ytRes && ytRes.ok) {
        const cards = extractYouTubeVideosFromHtml(await ytRes.text()).slice(0, 12);
        topFallbackYt = cards.find((c) => !/#shorts/i.test(c.title || '')) || cards[0] || null;
        let bestCard: (typeof cards)[number] | null = null;
        let bestScore = -1;
        for (const c of cards) {
          const s = scoreCandidateTitle(c.title || '');
          if (s > bestScore) {
            bestScore = s;
            bestCard = c;
          }
        }
        if (bestCard?.videoId && bestScore >= minRequiredScore) {
          res.json({
            streamUrl: '',
            kind: 'youtube',
            embedUrl: `https://www.youtube.com/embed/${bestCard.videoId}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1`,
          });
          return;
        }
      }

      const dmQ = cleanedTitle || cleanQ;
      const searchRes = await fetch(
        `https://api.dailymotion.com/videos?search=${encodeURIComponent(dmQ)}&fields=id,title&limit=10&sort=relevance`,
        { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'Mozilla/5.0' } }
      ).catch(() => null);
      if (searchRes && searchRes.ok) {
        const sj = (await searchRes.json()) as { list?: Array<{ id?: string; title?: string }> };
        const list = sj?.list || [];
        let bestDm: { id?: string; title?: string } | null = null;
        let bestDmScore = -1;
        for (const item of list) {
          const s = scoreCandidateTitle(item.title || '');
          if (s > bestDmScore) {
            bestDmScore = s;
            bestDm = item;
          }
        }
        const chosenDm = (bestDm?.id && bestDmScore >= minRequiredScore ? bestDm : list[0]) || null;
        if (chosenDm?.id) {
          const r = await resolveDmId(chosenDm.id);
          if (r) {
            res.json(r);
            return;
          }
        }
      }

      if (topFallbackYt?.videoId) {
        res.json({
          streamUrl: '',
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${topFallbackYt.videoId}?autoplay=1&mute=0&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0&enablejsapi=1`,
        });
        return;
      }
    } catch {
      // fall through
    }

    res.json({
      streamUrl: '',
      kind: 'none',
      embedUrl: '',
    });
  });

  // Proxy stylesheets, fonts, and images for sites with Cross-Origin-Resource-Policy: same-site/same-origin
  app.get('/api/browser/asset', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).send('Invalid asset URL');
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(6000),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36',
          Referer: `${parsed.origin}/`,
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const finalAssetUrl = upstream.url || parsed.toString();
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', ct);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      if (ct.toLowerCase().includes('text/css')) {
        const cssText = await upstream.text();
        res.send(rewriteCssForInAppProxy(cssText, finalAssetUrl));
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // In-App Switch 2 Browser Proxy & Portal Handler (bypasses X-Frame-Options / CSP frame-ancestors)
  app.get('/api/browser/view', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim() || 'https://www.nintendo.com';
    if (!isSafeExternalHttpUrl(rawUrl)) {
      res.status(400).send('Invalid or unsupported URL');
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).send('Malformed URL');
      return;
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const renderPortalShell = (title: string, currentUrl: string, bodyHtml: string, dark = false) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${buildInAppBridgeScript(currentUrl)}
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: ${dark ? '#0f1014' : '#ffffff'}; color: ${dark ? '#f3f4f6' : '#1f2329'}; }
  a { color: inherit; text-decoration: none; }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;

    // 1. Google Search & Homepage
    if (host === 'google.com' || host.startsWith('google.')) {
      const query = parsed.searchParams.get('q')?.trim() || '';
      if (!query) {
        res.send(
          renderPortalShell(
            'Google',
            rawUrl,
            `<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:32px;background:#fff;">
              <div style="font-size:52px;font-weight:700;letter-spacing:-2px;margin-bottom:24px;">
                <span style="color:#4285F4">G</span><span style="color:#EA4335">o</span><span style="color:#FBBC05">o</span><span style="color:#4285F4">g</span><span style="color:#34A853">l</span><span style="color:#EA4335">e</span>
              </div>
              <form action="https://www.google.com/search" method="get" style="width:100%;max-width:560px;display:flex;gap:10px;">
                <input name="q" type="text" placeholder="Search Google or enter keywords..." style="flex:1;padding:12px 18px;border-radius:999px;border:1px solid #dfe1e5;font-size:15px;outline:none;box-shadow:0 1px 6px rgba(32,33,36,.12);" />
                <button type="submit" style="padding:12px 22px;border-radius:999px;border:0;background:#4285F4;color:#fff;font-weight:600;cursor:pointer;">Search</button>
              </form>
              <div style="margin-top:24px;display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">
                <a href="https://www.google.com/search?q=Retroid+Pocket+5+Pegasus" style="padding:8px 14px;border-radius:999px;background:#f8f9fa;border:1px solid #dadce0;font-size:13px;">Retroid Pocket 5</a>
                <a href="https://www.google.com/search?q=Nintendo+Switch+2+games" style="padding:8px 14px;border-radius:999px;background:#f8f9fa;border:1px solid #dadce0;font-size:13px;">Switch 2 Games</a>
                <a href="https://www.google.com/search?q=APKPorts+Android" style="padding:8px 14px;border-radius:999px;background:#f8f9fa;border:1px solid #dadce0;font-size:13px;">APKPorts Android</a>
                <a href="https://www.nintendo.com" style="padding:8px 14px;border-radius:999px;background:#f8f9fa;border:1px solid #dadce0;font-size:13px;">Nintendo.com</a>
              </div>
            </div>`
          )
        );
        return;
      }

      let results = [] as { title: string; url: string; snippet: string }[];
      try {
        const ddg = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
          signal: AbortSignal.timeout(4000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36',
          },
        });
        if (ddg.ok) {
          results = parseDuckDuckGoHtmlResults(await ddg.text());
        }
      } catch {
        /* fallback below */
      }
      if (results.length === 0) {
        results = [
          { title: `${query} — Nintendo Official Site`, url: 'https://www.nintendo.com', snippet: 'Explore official console, games, and news.' },
          { title: `${query} — APKPorts Android Ports`, url: `https://www.apkports.com/games?q=${encodeURIComponent(query)}`, snippet: 'Search Android game ports and fan games for handheld devices.' },
          { title: `${query} — YouTube Video Search`, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, snippet: 'Watch gameplay videos, trailers, and handheld setup guides.' },
        ];
      }

      const cardsHtml = results
        .map(
          (r) => `<div style="padding:14px 0;border-bottom:1px solid #eceff1;">
            <div style="font-size:12px;color:#5f6368;margin-bottom:4px;word-break:break-all;">${escapeHtml(r.url)}</div>
            <a href="${escapeHtml(r.url)}" style="font-size:17px;font-weight:600;color:#1a0dab;display:block;margin-bottom:4px;">${escapeHtml(r.title)}</a>
            <div style="font-size:13px;color:#4d5156;line-height:1.45;">${escapeHtml(r.snippet)}</div>
          </div>`
        )
        .join('');

      res.send(
        renderPortalShell(
          `${query} - Google Search`,
          rawUrl,
          `<div style="max-width:780px;margin:0 auto;padding:20px 24px;">
            <form action="https://www.google.com/search" method="get" style="display:flex;gap:10px;align-items:center;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #e5e7eb;">
              <span style="font-size:22px;font-weight:700;letter-spacing:-1px;"><span style="color:#4285F4">G</span><span style="color:#EA4335">o</span><span style="color:#FBBC05">o</span><span style="color:#4285F4">g</span><span style="color:#34A853">l</span><span style="color:#EA4335">e</span></span>
              <input name="q" value="${escapeHtml(query)}" style="flex:1;padding:9px 14px;border-radius:999px;border:1px solid #dfe1e5;font-size:14px;" />
              <button type="submit" style="padding:9px 18px;border-radius:999px;border:0;background:#4285F4;color:#fff;font-weight:600;cursor:pointer;">Search</button>
            </form>
            ${cardsHtml}
          </div>`
        )
      );
      return;
    }

    // 2. YouTube (Watch Embed + Home/Search Feed)
    if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
      const videoId = extractYouTubeVideoId(rawUrl);
      if (videoId) {
        res.send(
          renderPortalShell(
            'YouTube Video Player',
            rawUrl,
            `<div style="display:flex;flex-direction:column;height:100vh;background:#0f1014;">
              <div style="padding:10px 16px;display:flex;align-items:center;justify-content:space-between;background:#18191f;border-bottom:1px solid #2b2d36;">
                <a href="https://www.youtube.com" style="color:#ff0033;font-weight:700;font-size:16px;">▶ YouTube</a>
                <a href="https://www.youtube.com" style="padding:6px 12px;border-radius:999px;background:#272932;color:#f3f4f6;font-size:12px;">Back to Videos</a>
              </div>
              <iframe src="https://www.youtube.com/embed/${escapeHtml(videoId)}?autoplay=1&rel=0&enablejsapi=1" style="flex:1;width:100%;border:0;" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
            </div>`,
            true
          )
        );
        return;
      }

      const ytQuery = parsed.searchParams.get('search_query')?.trim() || '';
      let videos: YouTubeVideoCard[] = [];
      try {
        const target = ytQuery
          ? `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`
          : 'https://www.youtube.com/results?search_query=nintendo+switch+2+gameplay';
        const ytRes = await fetch(target, {
          signal: AbortSignal.timeout(4000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (ytRes.ok) {
          videos = extractYouTubeVideosFromHtml(await ytRes.text());
        }
      } catch {
        /* fallback below */
      }
      if (videos.length === 0) {
        videos = [
          { videoId: '3pE23YTYEZM', title: 'Nintendo Switch 2 — First-Look Reveal Trailer', channel: 'Nintendo', thumbnail: 'https://i.ytimg.com/vi/3pE23YTYEZM/hqdefault.jpg', url: 'https://www.youtube.com/watch?v=3pE23YTYEZM' },
          { videoId: 'uHGShqcAHlQ', title: 'The Legend of Zelda: Tears of the Kingdom — Official Trailer', channel: 'Nintendo', thumbnail: 'https://i.ytimg.com/vi/uHGShqcAHlQ/hqdefault.jpg', url: 'https://www.youtube.com/watch?v=uHGShqcAHlQ' },
        ];
      }

      const gridHtml = videos
        .map(
          (v) => `<a href="${escapeHtml(v.url)}" style="display:block;background:#1b1d24;border:1px solid #2b2e38;border-radius:12px;overflow:hidden;">
            <img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(v.title)}" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#111;" />
            <div style="padding:10px 12px;">
              <div style="font-size:13px;font-weight:600;color:#f3f4f6;line-height:1.35;margin-bottom:4px;">${escapeHtml(v.title)}</div>
              <div style="font-size:11px;color:#9ca3af;">${escapeHtml(v.channel)}</div>
            </div>
          </a>`
        )
        .join('');

      res.send(
        renderPortalShell(
          ytQuery ? `${ytQuery} - YouTube` : 'YouTube',
          rawUrl,
          `<div style="padding:18px 22px;max-width:1100px;margin:0 auto;">
            <form action="https://www.youtube.com/results" method="get" style="display:flex;gap:10px;align-items:center;margin-bottom:18px;">
              <span style="color:#ff0033;font-weight:800;font-size:20px;white-space:nowrap;">▶ YouTube</span>
              <input name="search_query" value="${escapeHtml(ytQuery)}" placeholder="Search YouTube videos..." style="flex:1;padding:10px 14px;border-radius:999px;border:1px solid #353844;background:#181920;color:#fff;font-size:14px;" />
              <button type="submit" style="padding:10px 18px;border-radius:999px;border:0;background:#ff0033;color:#fff;font-weight:600;cursor:pointer;">Search</button>
            </form>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;">
              ${gridHtml}
            </div>
          </div>`,
          true
        )
      );
      return;
    }

    // 3. Live Reverse Proxy for Nintendo.com, APKPorts.com, News Articles & General Web Pages
    try {
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(6000),
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Retroid Pocket 5) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      const finalUrl = upstream.url || parsed.toString();
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!upstream.ok && upstream.status >= 400) {
        throw new Error(`HTTP ${upstream.status}`);
      }
      if (ct.includes('text/html') || ct.includes('application/xhtml+xml') || ct === '') {
        const html = await upstream.text();
        if (!html || html.trim().length < 60) {
          throw new Error('Empty HTML');
        }
        const { rewrittenHtml } = rewriteHtmlForInAppFrame(html, finalUrl, {
          proxyAssets: true,
        });
        res.send(rewrittenHtml);
      } else {
        const textBody = await upstream.text();
        res.send(
          renderPortalShell(
            finalUrl,
            finalUrl,
            `<pre style="padding:20px;white-space:pre-wrap;font-size:13px;">${escapeHtml(textBody.slice(0, 50000))}</pre>`
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach site';
      res.send(
        renderPortalShell(
          parsed.hostname,
          rawUrl,
          `<div style="max-width:640px;margin:48px auto;padding:28px;border:1px solid #e5e7eb;border-radius:16px;text-align:center;">
            <h2 style="margin:0 0 8px;">${escapeHtml(parsed.hostname)}</h2>
            <p style="color:#6b7280;margin:0 0 18px;">Live embed blocked or timed out (${escapeHtml(msg)}).</p>
            <a href="${escapeHtml(rawUrl)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#0ea5e9;color:#fff;font-weight:600;">Retry Load</a>
          </div>`
        )
      );
    }
  });

  // Theme version metadata endpoint for Pegasus on-device Software Update checker
  app.get('/api/theme/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      version: '3.1.0',
      updatedAt: new Date().toISOString(),
      downloadPath: '/api/download/pegasus-theme.zip',
    });
  });

  // Direct download for calibrated Pegasus Theme ZIP (always overlays live /skylineOS2 + injects server update URL)
  const sendThemeZip = async (req: express.Request, res: express.Response) => {
    const zipPath = path.resolve(__dirname, 'public', 'skylineos2-pegasus-theme.zip');
    try {
      const configParams = { ...(req.query ?? {}) };
      delete configParams._t;
      delete configParams._update;
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const config = parseSkylineConfigFromQuery(configParams as Record<string, unknown>);
      const fwdProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const fwdHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
        .split(',')[0]
        .trim();
      const serverOrigin = fwdHost ? `${fwdProto}://${fwdHost}` : '';
      const cfgQs = buildSkylineConfigQueryString(config);
      const themeUpdateUrl = serverOrigin
        ? `${serverOrigin}/api/download/pegasus-theme.zip${cfgQs ? `?${cfgQs}` : ''}`
        : '';
      const buffer = await buildCalibratedPegasusThemeZip(zipPath, config, { themeUpdateUrl });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="skylineos2-pegasus-theme.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch {
      if (fs.existsSync(zipPath)) {
        res.download(zipPath, 'skylineos2-pegasus-theme.zip');
      } else {
        res.status(404).send('Theme ZIP not found on server');
      }
    }
  };

  // Direct download for legacy TAR.GZ
  const sendThemeTar = (_req: express.Request, res: express.Response) => {
    const tarPath = path.resolve(__dirname, 'public', 'skylineos2-project.tar.gz');
    if (fs.existsSync(tarPath)) {
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', 'attachment; filename="skylineos2-project.tar.gz"');
      res.setHeader('Cache-Control', 'public, max-age=300');
      fs.createReadStream(tarPath).pipe(res);
    } else {
      res.status(404).send('Theme TAR.GZ not found on server');
    }
  };

  const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;

  // Read photos directly from a user-configured Photos Directory when accessible on local filesystem
  app.get('/api/album/photos', async (req, res) => {
    const rawDir = String(req.query.dir ?? '').trim();
    if (!rawDir || !path.isAbsolute(rawDir) || rawDir.includes('\0')) {
      res.json({ exists: false, dir: rawDir, photos: [] });
      return;
    }
    try {
      const resolvedDir = path.resolve(rawDir);
      const stat = await fs.promises.stat(resolvedDir);
      if (!stat.isDirectory()) {
        res.json({ exists: false, dir: resolvedDir, photos: [] });
        return;
      }
      const entries = await fs.promises.readdir(resolvedDir, { withFileTypes: true });
      const photos = entries
        .filter((e) => e.isFile() && IMAGE_EXT_RE.test(e.name))
        .slice(0, 60)
        .map((e, idx) => ({
          id: `dir-photo-${idx}-${e.name}`,
          name: e.name,
          url: `/api/album/file?dir=${encodeURIComponent(resolvedDir)}&name=${encodeURIComponent(e.name)}`,
          addedAt: resolvedDir,
        }));
      res.json({ exists: true, dir: resolvedDir, photos });
    } catch {
      res.json({ exists: false, dir: rawDir, photos: [] });
    }
  });

  app.get('/api/album/file', async (req, res) => {
    const rawDir = String(req.query.dir ?? '').trim();
    const rawName = path.basename(String(req.query.name ?? '').trim());
    if (!rawDir || !path.isAbsolute(rawDir) || !rawName || !IMAGE_EXT_RE.test(rawName)) {
      res.status(400).end();
      return;
    }
    try {
      const resolvedDir = path.resolve(rawDir);
      const fullPath = path.resolve(resolvedDir, rawName);
      if (path.dirname(fullPath) !== resolvedDir) {
        res.status(403).end();
        return;
      }
      const stat = await fs.promises.stat(fullPath);
      if (!stat.isFile()) {
        res.status(404).end();
        return;
      }
      res.sendFile(fullPath);
    } catch {
      res.status(404).end();
    }
  });

  app.get('/api/download/pegasus-theme.zip', sendThemeZip);
  app.get('/skylineos2-pegasus-theme.zip', sendThemeZip);
  app.get('/api/download/skylineos2-project.tar.gz', sendThemeTar);
  app.get('/skylineos2-project.tar.gz', sendThemeTar);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
const BaseElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
export class ErrorOverlay extends BaseElement {}
`);
      });
    }
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          ...(hmrDisabled ? { ws: false, hmr: false } : {}),
        },
        appType: 'spa',
      })
    );
    vitePromise.catch((err) => {
      console.error('Vite dev middleware failed to initialize:', err);
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkylineOS 2 server running on http://0.0.0.0:${PORT}`);
  });
  server.on('error', (err) => {
    console.error('Server listen error:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SkylineOS 2 server:', err);
  process.exit(1);
});
