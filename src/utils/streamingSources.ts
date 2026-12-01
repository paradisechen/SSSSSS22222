import type { FamelackCountrySummary, LaMovieMediaItem, LiveTvChannelItem, SubtitleTrackItem } from '../types/skyline.ts';
import { cleanMediaGenres, MOVIEDECK_TMDB_API_BASE, MOVIEDECK_TMDB_API_KEY, parseMovieDeckTmdbItems, type RawTmdbMediaItem } from './moviedeckParser.ts';
import { isSafeExternalHttpUrl } from './browserHelper.ts';
import { normalizeWatchedChannelGenre, sortCountriesPuertoRicoFirst, sortLiveTvChannels } from './watchedParser.ts';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export const FLICX_ORIGIN = 'https://fli.cx';
export const BINGEBANG_ORIGIN = 'https://bingebang.sx';
export const LEVIDIA_ORIGIN = 'https://www.levidia.ch';
export const SPACEDOM_ORIGIN = 'https://spacedom.live';
export const VDRK_SUB_BASE = 'https://sub.vdrk.site/v2';

export interface RedirectChainResult {
  finalUrl: string;
  status: number;
  html: string;
  cookies: string;
}

function mergeCookieStrings(existing: string, incomingSetCookies: string[]): string {
  const jar = new Map<string, string>();
  for (const part of existing.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      jar.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
    }
  }
  for (const raw of incomingSetCookies) {
    const first = String(raw || '').split(';')[0].trim();
    const eq = first.indexOf('=');
    if (eq > 0) {
      jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function getResponseSetCookies(res: Response): string[] {
  const hdrs = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof hdrs.getSetCookie === 'function') {
    return hdrs.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? single.split(/,(?=\s*[A-Za-z0-9_.-]+=)/) : [];
}

function extractJsOrMetaRedirect(html: string, baseUrl: string): string | null {
  if (!html) return null;
  const metaMatch = html.match(
    /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["']?\s*\d*\s*;\s*url=([^"'\s>]+)/i
  );
  const jsMatch =
    html.match(/location\.(?:replace|assign)\(\s*["']([^"']+)["']\s*\)/i) ||
    html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)["']/i) ||
    html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  const raw = (metaMatch?.[1] || jsMatch?.[1] || '').trim();
  if (!raw || raw === 'about:blank' || raw.startsWith('javascript:')) return null;
  try {
    const abs = new URL(raw.startsWith('//') ? `https:${raw}` : raw, baseUrl).toString();
    return isSafeExternalHttpUrl(abs) ? abs : null;
  } catch {
    return null;
  }
}

export async function resolveRedirectChain(
  startUrl: string,
  opts?: {
    referer?: string;
    cookies?: string;
    maxHops?: number;
    timeoutMs?: number;
    extraHeaders?: Record<string, string>;
  }
): Promise<RedirectChainResult> {
  const maxHops = opts?.maxHops ?? 6;
  const timeoutMs = opts?.timeoutMs ?? 6000;
  let currentUrl = startUrl;
  let referer = opts?.referer || startUrl;
  let cookies = opts?.cookies || '';
  let lastStatus = 0;
  let lastHtml = '';

  for (let hop = 0; hop < maxHops; hop++) {
    if (!isSafeExternalHttpUrl(currentUrl)) break;
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Referer: referer,
        ...(cookies ? { Cookie: cookies } : {}),
        ...(opts?.extraHeaders || {}),
      },
    });
    lastStatus = res.status;
    cookies = mergeCookieStrings(cookies, getResponseSetCookies(res));

    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      try {
        const nextAbs = new URL(location.startsWith('//') ? `https:${location}` : location, currentUrl).toString();
        if (!isSafeExternalHttpUrl(nextAbs) || nextAbs === currentUrl) break;
        referer = currentUrl;
        currentUrl = nextAbs;
        continue;
      } catch {
        break;
      }
    }

    lastHtml = await res.text().catch(() => '');
    const chk = lastHtml.match(/_3chk\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*,\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/);
    if (chk) {
      cookies = mergeCookieStrings(cookies, [`${chk[1]}=${chk[2]}`]);
    }

    if (/\.(?:m3u8|mp4|webm|mkv)(\?|$)/i.test(currentUrl)) {
      break;
    }

    const htmlNext = extractJsOrMetaRedirect(lastHtml, currentUrl);
    if (htmlNext && htmlNext !== currentUrl && !/accounts\.|doubleclick|googlesyndication/i.test(htmlNext)) {
      referer = currentUrl;
      currentUrl = htmlNext;
      continue;
    }
    break;
  }

  return {
    finalUrl: currentUrl,
    status: lastStatus,
    html: lastHtml,
    cookies,
  };
}

function safeImageProxy(rawUrl: string): string {
  if (!rawUrl || !isSafeExternalHttpUrl(rawUrl)) return '';
  return `/api/feeds/image?url=${encodeURIComponent(rawUrl)}`;
}

// ============================================================================
// 1. Fli.cx Catalog, Search & Direct .m3u8 / Subtitle Track Extractor
// ============================================================================
interface FliCxSearchResult {
  id?: string;
  slug?: string;
  title?: string;
  year?: number;
  rating?: number;
  runtime?: number;
  genres?: string[];
  still?: string;
  poster?: string;
  type?: string;
  kind?: string;
}

export function normalizeFliCxItem(raw: FliCxSearchResult, fallbackType: 'movies' | 'tvshows' = 'movies'): LaMovieMediaItem | null {
  const slug = String(raw?.slug || '').trim();
  const title = String(raw?.title || '').trim();
  const imdbId = String(raw?.id || '').trim();
  if (!slug || !title) return null;

  const typeStr = String(raw?.kind || raw?.type || '').toLowerCase();
  const mediaType: 'movies' | 'tvshows' =
    typeStr === 'tv' || typeStr === 'series' || typeStr === 'show' || fallbackType === 'tvshows'
      ? 'tvshows'
      : 'movies';

  const rawPoster = imdbId
    ? `https://s.fli.cx/a/poster/medium/${encodeURIComponent(imdbId)}/img`
    : String(raw?.poster || raw?.still || '');
  const rawBackdrop =
    String(raw?.still || '').startsWith('http')
      ? String(raw.still)
      : imdbId
        ? `https://s.fli.cx/a/background/medium/${encodeURIComponent(imdbId)}/img`
        : rawPoster;

  const genres = cleanMediaGenres(Array.isArray(raw?.genres) ? raw.genres : [], 3);
  const numericPostId =
    Math.abs(
      slug.split('').reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) & 0x7fffffff), 7)
    ) || 10001;

  return {
    id: `flicx-${mediaType}-${slug}`,
    postId: numericPostId,
    slug,
    imdbId: /^tt\d+/i.test(imdbId) ? imdbId : undefined,
    mediaType,
    sourceProvider: 'flicx',
    sourceLabel: 'Fli.cx',
    sourceLabels: ['Fli.cx'],
    title,
    overview: `${title}${raw?.year ? ` (${raw.year})` : ''} streaming in English HD.`,
    posterUrl: safeImageProxy(rawPoster) || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
    backdropUrl: safeImageProxy(rawBackdrop) || safeImageProxy(rawPoster) || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
    rawPosterUrl: rawPoster,
    rawBackdropUrl: rawBackdrop,
    rating: raw?.rating ? Number(raw.rating).toFixed(1) : undefined,
    runtime: raw?.runtime ? `${Math.round(Number(raw.runtime))} min` : undefined,
    genres: genres.length > 0 ? genres : [mediaType === 'tvshows' ? 'Series' : 'Movies'],
    year: raw?.year ? String(raw.year) : undefined,
    pageUrl: `${FLICX_ORIGIN}/watch/${encodeURIComponent(slug)}`,
    channel: 'Fli.cx',
  };
}

export function cleanAnimeSearchTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/^anime-/i, '')
    .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, ' ')
    .replace(/:\s*(?:The\s+)?(?:Final\s+)?(?:Season|Part|Cour|Arc|Chapter)\b.*$/i, '')
    .replace(/\b(?:The\s+)?Final\s+Season\b.*$/i, '')
    .replace(/\b(?:Season|Part|Cour)\s*\d+\b.*$/i, '')
    .replace(/\b(?:2nd|3rd|4th|5th)\s*Season\b.*$/i, '')
    .replace(/:\s*(?:Entertainment District|Swordsmith Village|Hashira Training|Shibuya Incident|Culling Game|War of the Three Titans|Thousand-Year Blood War).*$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreFliCxCandidate(item: LaMovieMediaItem, query: string, mediaType?: 'movies' | 'tvshows'): number {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const q = norm(query);
  const t = norm(item.title);
  let score = 0;
  if (mediaType && item.mediaType === mediaType) score += 200;
  if (t === q) score += 1000;
  else if (t.startsWith(q)) score += 600;
  else if (t.includes(q)) score += 350;
  // Penalize audio books, documentaries, behind-the-scenes specials
  if (/audio edition|audiobook|full cast|creating|making of|behind the|inside |return to |reunion|special/i.test(item.title)) {
    score -= 700;
  }
  if (/^tt\d+/i.test(item.slug)) {
    score -= 120;
  }
  if (item.year && Number(item.year) >= 1990) score += 20;
  return score;
}

export async function searchFliCxCatalog(query: string): Promise<LaMovieMediaItem[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  try {
    const r = await fetch(`${FLICX_ORIGIN}/api/search?q=${encodeURIComponent(cleanQ)}`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${FLICX_ORIGIN}/discover` },
    });
    if (!r.ok) return [];
    const json = (await r.json()) as { results?: FliCxSearchResult[] };
    const out: LaMovieMediaItem[] = [];
    for (const raw of json.results || []) {
      const mapped = normalizeFliCxItem(raw);
      if (mapped) out.push(mapped);
    }
    out.sort((a, b) => scoreFliCxCandidate(b, cleanQ) - scoreFliCxCandidate(a, cleanQ));
    return out;
  } catch {
    return [];
  }
}

export async function fetchFliCxDiscoverCatalog(limit = 30): Promise<LaMovieMediaItem[]> {
  try {
    const r = await fetch(`${FLICX_ORIGIN}/discover`, {
      signal: AbortSignal.timeout(5500),
      headers: {
        RSC: '1',
        'User-Agent': DEFAULT_UA,
        Accept: 'text/x-component, text/html, */*',
      },
    });
    if (!r.ok) return [];
    const text = await r.text();
    const out: LaMovieMediaItem[] = [];
    const seen = new Set<string>();
    const slugRe = /\{"id":"(tt\d+|[^"]+)","slug":"([^"]+)","title":"([^"]+)"(?:,"year":(\d+))?/g;
    let m: RegExpExecArray | null;
    while ((m = slugRe.exec(text)) !== null) {
      const id = m[1];
      const slug = m[2];
      const title = m[3];
      const year = m[4] ? Number(m[4]) : undefined;
      if (seen.has(slug)) continue;
      seen.add(slug);
      const item = normalizeFliCxItem({ id, slug, title, year });
      if (item) out.push(item);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function resolveFliCxWatchBundle(
  slugOrTitle: string,
  mediaType: 'movies' | 'tvshows',
  season = 1,
  episode = 1
): Promise<{ streamUrl: string; subtitles: SubtitleTrackItem[]; slug: string }> {
  const rawInput = slugOrTitle.trim();
  if (!rawInput) return { streamUrl: '', subtitles: [], slug: '' };

  const candidateSlugs: string[] = [];
  if (/\s/.test(rawInput) || /^\d+$/.test(rawInput)) {
    const cleanQuery = cleanAnimeSearchTitle(rawInput.replace(/^\d+$/, '').trim() || rawInput);
    const matches = await searchFliCxCatalog(cleanQuery);
    const sorted = [...matches].sort(
      (a, b) => scoreFliCxCandidate(b, cleanQuery, mediaType) - scoreFliCxCandidate(a, cleanQuery, mediaType)
    );
    for (const cand of sorted.slice(0, 3)) {
      if (cand.slug && !candidateSlugs.includes(cand.slug)) {
        candidateSlugs.push(cand.slug);
      }
    }
  } else {
    candidateSlugs.push(rawInput);
  }

  for (const cleanSlug of candidateSlugs) {
    const pathsToTry =
      mediaType === 'tvshows'
        ? [
            `${FLICX_ORIGIN}/watch/${encodeURIComponent(cleanSlug)}/s${season}e${episode}`,
            `${FLICX_ORIGIN}/watch/${encodeURIComponent(cleanSlug)}?s=${season}&e=${episode}`,
            `${FLICX_ORIGIN}/watch/${encodeURIComponent(cleanSlug)}`,
          ]
        : [`${FLICX_ORIGIN}/watch/${encodeURIComponent(cleanSlug)}`];

    for (const watchUrl of pathsToTry) {
    try {
      const r = await fetch(watchUrl, {
        signal: AbortSignal.timeout(5500),
        redirect: 'follow',
        headers: {
          RSC: '1',
          'User-Agent': DEFAULT_UA,
          Referer: `${FLICX_ORIGIN}/discover`,
        },
      });
      if (!r.ok) continue;
      const text = await r.text();
      const srcMatch =
        text.match(/"sources":\[\{"src":"([^"]+\.m3u8[^"]*)"/) ||
        text.match(/(\/api\/s\/[^"'\s\\<>]+\.m3u8(?:\?[^"'\s\\<>]*)?)/);
      let streamUrl = '';
      if (srcMatch?.[1]) {
        const rawSrc = srcMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
        streamUrl = rawSrc.startsWith('http') ? rawSrc : new URL(rawSrc, FLICX_ORIGIN).toString();
      }
      const subtitles: SubtitleTrackItem[] = [];
      const tracksMatch = text.match(/"textTracks":(\[[^\]]*\])/);
      if (tracksMatch?.[1]) {
        try {
          const parsedTracks = JSON.parse(tracksMatch[1]) as Array<{ src?: string; label?: string; srclang?: string; lang?: string }>;
          for (const t of parsedTracks) {
            if (!t?.src) continue;
            const rawLang = String(t.srclang || t.lang || t.label || '').toLowerCase();
            const lang: 'en' | 'es' | null =
              rawLang.startsWith('en') || rawLang.includes('english')
                ? 'en'
                : rawLang.startsWith('es') || rawLang.includes('span') || rawLang.includes('espa')
                  ? 'es'
                  : null;
            if (!lang) continue;
            const absSub = t.src.startsWith('http') ? t.src : new URL(t.src, FLICX_ORIGIN).toString();
            subtitles.push({
              lang,
              label: t.label || (lang === 'es' ? 'Español' : 'English'),
              url: `/api/feeds/subtitle?url=${encodeURIComponent(absSub)}`,
            });
          }
        } catch {
          // ignore malformed track JSON
        }
      }
      if (streamUrl) {
        return { streamUrl, subtitles, slug: cleanSlug };
      }
    } catch {
      // try next path
    }
    }
  }
  return { streamUrl: '', subtitles: [], slug: candidateSlugs[0] || '' };
}

// ============================================================================
// 2. BingeBang.sx Open Discover API
// ============================================================================
export async function fetchBingeBangDiscover(
  mediaType: 'movies' | 'tvshows',
  page = 1,
  tmdbGenreId?: number
): Promise<LaMovieMediaItem[]> {
  try {
    const endpoint = mediaType === 'tvshows' ? 'tv' : 'movie';
    const genreQ = tmdbGenreId ? `&with_genres=${tmdbGenreId}` : '';
    const r = await fetch(`${BINGEBANG_ORIGIN}/api/discover/${endpoint}?page=${page}${genreQ}`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${BINGEBANG_ORIGIN}/explore` },
    });
    if (!r.ok) return [];
    const json = (await r.json()) as { results?: RawTmdbMediaItem[] };
    const mapped = parseMovieDeckTmdbItems(Array.isArray(json.results) ? json.results : [], mediaType);
    return mapped.map((item) => ({
      ...item,
      id: `bingebang-${item.mediaType}-${item.postId}`,
      sourceProvider: 'bingebang' as const,
      sourceLabel: 'BingeBang',
      sourceLabels: ['BingeBang'],
      pageUrl: `${BINGEBANG_ORIGIN}/${mediaType === 'tvshows' ? 'tv' : 'movie'}/${item.postId}`,
      channel: 'BingeBang',
    }));
  } catch {
    return [];
  }
}

// ============================================================================
// 3. Levidia.ch Catalog & `_3chk` -> `go.php` -> `wootly.ch` Direct MP4 Unwrapper
// ============================================================================
export async function fetchLevidiaCatalog(
  mediaType: 'movies' | 'tvshows' = 'movies',
  page = 1
): Promise<LaMovieMediaItem[]> {
  const view = mediaType === 'tvshows' ? 'episodes' : 'movies';
  const url = `${LEVIDIA_ORIGIN}/levidia?v=${view}${page > 1 ? `&page=${page}` : ''}`;
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${LEVIDIA_ORIGIN}/levidia` },
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out: LaMovieMediaItem[] = [];
    const seen = new Set<string>();
    const re =
      /<a[^>]+href=["'](https?:\/\/www\.levidia\.ch\/(?:movie|tv-show)\.php\?watch=([^"']+))["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const pageUrl = m[1];
      const slug = m[2];
      const rawText = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!rawText || seen.has(slug)) continue;
      seen.add(slug);
      const yearMatch = rawText.match(/\(\s*((?:19|20)\d{2})\s*\)/);
      const cleanTitle = rawText.replace(/\(\s*(?:19|20)\d{2}\s*\)/g, '').trim();
      const postId =
        Math.abs(slug.split('').reduce((acc, ch) => ((acc * 33 + ch.charCodeAt(0)) & 0x7fffffff), 13)) || 50001;
      out.push({
        id: `levidia-${mediaType}-${slug}`,
        postId,
        slug,
        mediaType,
        sourceProvider: 'levidia',
        sourceLabel: 'Levidia',
        sourceLabels: ['Levidia'],
        title: cleanTitle,
        overview: `${cleanTitle} streaming in English HD via Levidia.`,
        posterUrl: '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
        backdropUrl: '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
        rawPosterUrl: '',
        rawBackdropUrl: '',
        genres: [mediaType === 'tvshows' ? 'Series' : 'Movies'],
        year: yearMatch?.[1],
        pageUrl,
        channel: 'Levidia',
      });
      if (out.length >= 24) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function resolveLevidiaDirectStream(levidiaPageUrl: string): Promise<string> {
  if (!isSafeExternalHttpUrl(levidiaPageUrl)) return '';
  try {
    const pageRes = await fetch(levidiaPageUrl, {
      signal: AbortSignal.timeout(5500),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${LEVIDIA_ORIGIN}/levidia` },
    });
    if (!pageRes.ok) return '';
    let cookies = mergeCookieStrings('', getResponseSetCookies(pageRes));
    const html = await pageRes.text();
    const chk = html.match(/_3chk\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*,\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/);
    if (chk) {
      cookies = mergeCookieStrings(cookies, [`${chk[1]}=${chk[2]}`]);
    }
    const goLinks = Array.from(
      html.matchAll(/href=["'](https?:\/\/www\.levidia\.ch\/go\.php\?url=[^"']+)["'][^>]*class=["'][^"']*xflv/gi)
    ).map((m) => m[1]);

    for (const goUrl of goLinks.slice(0, 3)) {
      const chain = await resolveRedirectChain(goUrl, {
        referer: levidiaPageUrl,
        cookies,
        maxHops: 4,
        timeoutMs: 5000,
      });
      if (/wootly\.ch/i.test(chain.finalUrl)) {
        const wHtml = chain.html;
        const iframeSrc =
          wHtml.match(/<iframe[^>]+src=["']([^"']*web\.wootly\.ch[^"']+)["']/i)?.[1] || chain.finalUrl;
        const embRes = await fetch(iframeSrc, {
          signal: AbortSignal.timeout(5000),
          headers: { 'User-Agent': DEFAULT_UA, Referer: chain.finalUrl },
        }).catch(() => null);
        if (!embRes || !embRes.ok) continue;
        const embCookies = mergeCookieStrings('', getResponseSetCookies(embRes));
        const embHtml = await embRes.text();
        const hid = embHtml.match(/name=["']([^"']+)["']\s+value=["']([^"']*)["']/i);
        if (!hid) continue;
        const postRes = await fetch(embRes.url || iframeSrc, {
          method: 'POST',
          signal: AbortSignal.timeout(5000),
          headers: {
            'User-Agent': DEFAULT_UA,
            Referer: embRes.url || iframeSrc,
            Origin: 'https://web.wootly.ch',
            'Content-Type': 'application/x-www-form-urlencoded',
            ...(embCookies ? { Cookie: embCookies } : {}),
          },
          body: `${encodeURIComponent(hid[1])}=${encodeURIComponent(hid[2])}`,
        }).catch(() => null);
        if (!postRes || !postRes.ok) continue;
        const postHtml = await postRes.text();
        const grabPath = postHtml.match(/["']((?:https?:\/\/[^"'\s]+)?\/?grabm\?[^"'\s]+)["']/i)?.[1];
        if (grabPath) {
          const grabAbs = grabPath.startsWith('http')
            ? grabPath
            : new URL(grabPath.startsWith('/') ? grabPath : `/${grabPath}`, postRes.url || iframeSrc).toString();
          if (isSafeExternalHttpUrl(grabAbs)) {
            const finalChain = await resolveRedirectChain(grabAbs, {
              referer: postRes.url || iframeSrc,
              cookies: embCookies,
              maxHops: 3,
              timeoutMs: 4500,
            }).catch(() => null);
            return finalChain?.finalUrl || grabAbs;
          }
        }
      }
    }
  } catch {
    // ignore Levidia resolution errors
  }
  return '';
}

// ============================================================================
// 4. Spacedom Safe Guarded Fetcher (handles Cloudflare cleanly without hanging)
// ============================================================================
export async function fetchSpacedomSafe(pathname: string): Promise<string> {
  try {
    const url = `${SPACEDOM_ORIGIN}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
    const r = await fetch(url, {
      signal: AbortSignal.timeout(2200),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/json,*/*',
      },
    });
    if (!r.ok) return '';
    const txt = await r.text();
    if (/Just a moment|cf_chl_|__cf_chl/i.test(txt)) return '';
    return txt;
  } catch {
    return '';
  }
}

// ============================================================================
// 5. Subtitles (sub.vdrk.site EN / ES) + SRT -> WebVTT Converter
// ============================================================================
export async function fetchVdrkSubtitles(
  tmdbId: number,
  mediaType: 'movies' | 'tvshows',
  season = 1,
  episode = 1
): Promise<SubtitleTrackItem[]> {
  if (!tmdbId || tmdbId <= 0) return [];
  const url =
    mediaType === 'tvshows'
      ? `${VDRK_SUB_BASE}/tv/${tmdbId}/${season}/${episode}`
      : `${VDRK_SUB_BASE}/movie/${tmdbId}`;
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
    });
    if (!r.ok) return [];
    const list = (await r.json()) as Array<{ label?: string; file?: string }>;
    if (!Array.isArray(list)) return [];
    const out: SubtitleTrackItem[] = [];
    let hasEn = false;
    let hasEs = false;
    for (const entry of list) {
      const fileUrl = String(entry?.file || '').trim();
      const labelRaw = String(entry?.label || '').trim();
      if (!fileUrl || !isSafeExternalHttpUrl(fileUrl)) continue;
      const low = labelRaw.toLowerCase();
      if (!hasEn && (low === 'english' || low.startsWith('english') || low === 'en')) {
        hasEn = true;
        out.push({
          lang: 'en',
          label: 'English',
          url: `/api/feeds/subtitle?url=${encodeURIComponent(fileUrl)}`,
        });
      } else if (
        !hasEs &&
        (low.includes('spanish') || low.includes('espa') || low.includes('latino') || low === 'es')
      ) {
        hasEs = true;
        out.push({
          lang: 'es',
          label: 'Español',
          url: `/api/feeds/subtitle?url=${encodeURIComponent(fileUrl)}`,
        });
      }
      if (hasEn && hasEs) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function convertSrtToVtt(rawText: string): string {
  const clean = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (/^WEBVTT/i.test(clean.trimStart())) {
    return clean;
  }
  const converted = clean.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${converted}`;
}

// ============================================================================
// 6. Public M3U Live TV Catalog (ensures ALL Live TV channels A-Z populate & play!)
// ============================================================================
export function parseLiveTvM3u(m3uText: string, maxItems = 5000): LiveTvChannelItem[] {
  if (!m3uText) return [];
  const lines = m3uText.split(/\r?\n/);
  const channels: LiveTvChannelItem[] = [];
  const seenTitles = new Set<string>();
  let pendingTitle = '';
  let pendingLogo = '';
  let pendingGroup = '';
  let pendingTvgId = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const logoMatch = line.match(/tvg-logo=["']([^"']+)["']/i);
      const grpMatch = line.match(/group-title=["']([^"']+)["']/i);
      const idMatch = line.match(/tvg-id=["']([^"']+)["']/i);
      const commaIdx = line.lastIndexOf(',');
      pendingLogo = logoMatch?.[1]?.trim() || '';
      pendingGroup = grpMatch?.[1]?.trim() || '';
      pendingTvgId = idMatch?.[1]?.trim() || '';
      pendingTitle = commaIdx >= 0 ? line.slice(commaIdx + 1).replace(/\s*\(\d+p\)\s*/gi, '').replace(/\s*\[Not 24\/7\]\s*/gi, '').trim() : '';
    } else if (!line.startsWith('#') && /^https?:\/\//i.test(line)) {
      if (!isSafeExternalHttpUrl(line)) continue;
      if (/\.mpd(\?|$)/i.test(line)) continue;
      const title = pendingTitle || `Live Channel ${channels.length + 1}`;
      const normKey = title.toLowerCase();
      if (seenTitles.has(normKey)) {
        pendingTitle = '';
        pendingLogo = '';
        pendingTvgId = '';
        continue;
      }
      seenTitles.add(normKey);
      const genre = normalizeWatchedChannelGenre([pendingGroup, title], '');
      const cleanLogo = pendingLogo && isSafeExternalHttpUrl(pendingLogo) ? pendingLogo : '';
      channels.push({
        id: `iptv-${channels.length}-${title.replace(/[^a-z0-9]/gi, '').slice(0, 12)}`,
        channelKey: `iptv_${channels.length}`,
        tvgId: pendingTvgId || undefined,
        title,
        subtitle: `${genre} · LIVE`,
        genre,
        isLiveSport: genre === 'Sports',
        logoUrl: cleanLogo,
        backdropUrl: cleanLogo,
        streamUrl: line,
        proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(line)}`,
        accentColor: '#E50914',
      });
      pendingTitle = '';
      pendingLogo = '';
      pendingTvgId = '';
      if (channels.length >= maxItems) break;
    }
  }
  return channels;
}

export async function fetchPublicLiveTvChannels(): Promise<LiveTvChannelItem[]> {
  const m3uUrls = [
    'https://iptv-org.github.io/iptv/countries/us.m3u',
    'https://iptv-org.github.io/iptv/languages/spa.m3u',
  ];
  const results = await Promise.all(
    m3uUrls.map((u) =>
      fetch(u, { signal: AbortSignal.timeout(3800), headers: { 'User-Agent': DEFAULT_UA } })
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => '')
    )
  );
  const merged: LiveTvChannelItem[] = [];
  const seen = new Set<string>();
  for (const txt of results) {
    for (const ch of parseLiveTvM3u(txt, 300)) {
      const k = ch.title.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(ch);
    }
  }
  return sortLiveTvChannels(merged);
}

export async function resolveTmdbIdByTitle(title: string, mediaType: 'movies' | 'tvshows'): Promise<number> {
  const clean = cleanAnimeSearchTitle(title);
  if (!clean) return 0;
  try {
    const ep = mediaType === 'tvshows' ? '/search/tv' : '/search/movie';
    const r = await fetch(
      `${MOVIEDECK_TMDB_API_BASE}${ep}?api_key=${MOVIEDECK_TMDB_API_KEY}&query=${encodeURIComponent(clean)}&include_adult=false`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!r.ok) return 0;
    const json = (await r.json()) as { results?: Array<{ id?: number }> };
    return Number(json?.results?.[0]?.id || 0);
  } catch {
    return 0;
  }
}

export async function resolveTmdbLocalizedTitles(
  title: string,
  mediaType: 'movies' | 'tvshows',
  knownTmdbId = 0
): Promise<{ tmdbId: number; enTitle: string; esTitle: string }> {
  const clean = cleanAnimeSearchTitle(title);
  let tmdbId = knownTmdbId;
  if (!tmdbId && clean) {
    tmdbId = await resolveTmdbIdByTitle(clean, mediaType);
  }
  if (!tmdbId) {
    return { tmdbId: 0, enTitle: clean, esTitle: clean };
  }
  try {
    const ep = mediaType === 'tvshows' ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
    const [enRes, esRes] = await Promise.all([
      fetch(`${MOVIEDECK_TMDB_API_BASE}${ep}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=en-US`, {
        signal: AbortSignal.timeout(3500),
      }).catch(() => null),
      fetch(`${MOVIEDECK_TMDB_API_BASE}${ep}?api_key=${MOVIEDECK_TMDB_API_KEY}&language=es-MX`, {
        signal: AbortSignal.timeout(3500),
      }).catch(() => null),
    ]);
    const enJson = enRes && enRes.ok ? ((await enRes.json()) as { title?: string; name?: string }) : null;
    const esJson = esRes && esRes.ok ? ((await esRes.json()) as { title?: string; name?: string }) : null;
    const enTitle = String(enJson?.title || enJson?.name || clean).trim();
    const esTitle = String(esJson?.title || esJson?.name || enTitle || clean).trim();
    return { tmdbId, enTitle, esTitle };
  } catch {
    return { tmdbId, enTitle: clean, esTitle: clean };
  }
}

// ============================================================================
// 7. Tonitrus, Bingy (Ad-Bypass via TMDB ID), StreamingUnity & Famelack TV
// ============================================================================
export const TONITRUS_ORIGIN = 'https://tonitrus.online';
export const BINGY_ORIGIN = 'https://bingy.pro';
export const STREAMINGUNITY_ORIGIN = 'https://streamingunity.day';
export const STREAMINGUNITY_CDN = 'https://cdn.streamingunity.day/images';
export const FAMELACK_DATA_BASE = 'https://data.famelack.com/tv';

function unescapeHtmlEntities(raw: string): string {
  return String(raw || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export async function fetchTonitrusCatalog(opts?: {
  page?: number;
  q?: string;
}): Promise<{ items: LaMovieMediaItem[]; totalCount: number; totalPages: number }> {
  const page = Math.max(1, opts?.page ?? 1);
  const q = String(opts?.q ?? '').trim();
  const qs = new URLSearchParams({ page: String(page) });
  if (q) qs.set('q', q);

  try {
    const res = await fetch(`${TONITRUS_ORIGIN}/api/movies?${qs.toString()}`, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
        Referer: `${TONITRUS_ORIGIN}/movies`,
      },
    });
    if (!res.ok) return { items: [], totalCount: 0, totalPages: 1 };
    const data = (await res.json()) as {
      movies?: Array<{
        id?: number | string;
        title?: string;
        description?: string;
        genre?: string;
        thumbnailUrl?: string;
        backdropUrl?: string;
        durationSeconds?: number;
        rating?: number | string;
        releaseYear?: number | string;
        tmdbId?: number;
      }>;
      total?: number;
      pageSize?: number;
    };
    const rawList = Array.isArray(data?.movies) ? data.movies : [];
    const items: LaMovieMediaItem[] = [];
    for (const m of rawList) {
      const rawIdStr = String(m?.id ?? '').trim();
      const idNum = /^\d+$/.test(rawIdStr) ? Number(rawIdStr) : 0;
      const tmdbId = Number(m?.tmdbId || 0);
      const title = String(m?.title || '').trim();
      if (!title || (!rawIdStr && !tmdbId)) continue;
      const slugVal = rawIdStr || String(tmdbId);
      const rawPoster = String(m?.thumbnailUrl || m?.backdropUrl || '').trim();
      const rawBack = String(m?.backdropUrl || m?.thumbnailUrl || '').trim();
      const safePoster = rawPoster && isSafeExternalHttpUrl(rawPoster) ? `/api/feeds/image?url=${encodeURIComponent(rawPoster)}` : '';
      const safeBack = rawBack && isSafeExternalHttpUrl(rawBack) ? `/api/feeds/image?url=${encodeURIComponent(rawBack)}` : safePoster;
      const mins = m?.durationSeconds ? Math.round(Number(m.durationSeconds) / 60) : 0;
      const genres = cleanMediaGenres([m?.genre], 3);

      items.push({
        id: `tonitrus-movies-${slugVal}`,
        postId: idNum || tmdbId,
        tmdbId: tmdbId || undefined,
        slug: slugVal,
        mediaType: 'movies',
        sourceProvider: 'tonitrus',
        sourceLabel: 'Tonitrus',
        sourceLabels: ['Tonitrus'],
        title,
        overview: String(m?.description || '').trim() || `${title} streaming in HD.`,
        posterUrl: safePoster || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
        backdropUrl: safeBack || safePoster || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
        rawPosterUrl: rawPoster,
        rawBackdropUrl: rawBack || rawPoster,
        rating: m?.rating ? String(m.rating) : undefined,
        runtime: mins > 0 ? `${mins} min` : undefined,
        genres: genres.length > 0 ? genres : ['Movies'],
        year: m?.releaseYear ? String(m.releaseYear) : undefined,
        pageUrl: `${TONITRUS_ORIGIN}/movies/${encodeURIComponent(slugVal)}`,
      });
    }
    const total = Number(data?.total || items.length);
    const pageSize = Math.max(1, Number(data?.pageSize || 24));
    const totalPages = Math.max(188, Math.ceil(total / pageSize));
    return { items, totalCount: total, totalPages };
  } catch {
    return { items: [], totalCount: 0, totalPages: 1 };
  }
}

export async function fetchTonitrusDetail(id: number | string): Promise<{
  tmdbId: number;
  overview: string;
  subtitles: SubtitleTrackItem[];
}> {
  try {
    const res = await fetch(`${TONITRUS_ORIGIN}/api/movies/${encodeURIComponent(String(id))}`, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
        Referer: `${TONITRUS_ORIGIN}/movies`,
      },
    });
    if (!res.ok) return { tmdbId: 0, overview: '', subtitles: [] };
    const data = (await res.json()) as {
      tmdbId?: number;
      description?: string;
      movie?: { tmdbId?: number; description?: string; subtitles?: Array<{ lang?: string; label?: string; url?: string }> };
      subtitles?: Array<{ lang?: string; label?: string; url?: string }>;
    };
    const mv = data?.movie || data;
    const rawSubs = Array.isArray(mv?.subtitles) ? mv.subtitles : [];
    const subtitles: SubtitleTrackItem[] = [];
    for (const s of rawSubs) {
      let u = String(s?.url || '').trim();
      if (!u) continue;
      if (u.startsWith('/')) u = new URL(u, TONITRUS_ORIGIN).toString();
      if (!isSafeExternalHttpUrl(u)) continue;
      const low = `${s?.lang || ''} ${s?.label || ''}`.toLowerCase();
      if (low.includes('es') || low.includes('spa')) {
        subtitles.push({ lang: 'es', label: 'Español', url: `/api/feeds/subtitle?url=${encodeURIComponent(u)}` });
      } else if (low.includes('en') || low.includes('eng')) {
        subtitles.push({ lang: 'en', label: 'English', url: `/api/feeds/subtitle?url=${encodeURIComponent(u)}` });
      }
    }
    return {
      tmdbId: Number(mv?.tmdbId || data?.tmdbId || 0),
      overview: String(mv?.description || data?.description || '').trim(),
      subtitles,
    };
  } catch {
    return { tmdbId: 0, overview: '', subtitles: [] };
  }
}

export async function fetchTonitrusPlaybackStreams(
  idOrUuid: number | string
): Promise<Array<{ url: string; server: string; quality: string; language: string }>> {
  const cleanId = String(idOrUuid || '').trim();
  if (!cleanId || cleanId === '0') return [];
  try {
    const pbRes = await fetch(`${TONITRUS_ORIGIN}/api/movies/${encodeURIComponent(cleanId)}/playback`, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
        Referer: `${TONITRUS_ORIGIN}/movies/${encodeURIComponent(cleanId)}`,
      },
    });
    if (!pbRes.ok) return [];
    const pbJson = (await pbRes.json()) as {
      sourceUnavailable?: boolean;
      sources?: Array<{ label?: string; url?: string; type?: string }>;
    };
    if (pbJson?.sourceUnavailable) return [];
    const sources = Array.isArray(pbJson?.sources) ? pbJson.sources : [];
    const out: Array<{ url: string; server: string; quality: string; language: string }> = [];

    for (const src of sources) {
      const rawUrl = String(src?.url || '').trim();
      if (!rawUrl) continue;
      const absUrl = rawUrl.startsWith('/') ? new URL(rawUrl, TONITRUS_ORIGIN).toString() : rawUrl;
      if (!isSafeExternalHttpUrl(absUrl)) continue;
      if (src?.type === 'direct' || /\/direct$/i.test(rawUrl)) {
        try {
          const dirRes = await fetch(absUrl, {
            signal: AbortSignal.timeout(5000),
            headers: {
              'User-Agent': DEFAULT_UA,
              Accept: 'application/json',
              Referer: `${TONITRUS_ORIGIN}/movies/${encodeURIComponent(cleanId)}`,
            },
          });
          if (dirRes.ok) {
            const dirJson = (await dirRes.json()) as { url?: string };
            const hlsRaw = String(dirJson?.url || '').trim();
            const hlsAbs = hlsRaw.startsWith('/') ? new URL(hlsRaw, TONITRUS_ORIGIN).toString() : hlsRaw;
            if (hlsAbs && isSafeExternalHttpUrl(hlsAbs)) {
              out.push({
                url: `/api/watched/hls?url=${encodeURIComponent(hlsAbs)}`,
                server: 'Tonitrus Direct',
                quality: 'HD',
                language: 'EN',
              });
            }
          }
        } catch {
          // ignore direct mirror error
        }
      } else if (src?.type === 'embed') {
        out.push({
          url: absUrl,
          server: String(src?.label || 'Tonitrus Embed'),
          quality: 'HD',
          language: 'EN',
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function fetchBingyCatalog(
  list: 'now_playing' | 'top_rated' | 'series',
  page = 1
): Promise<{ items: LaMovieMediaItem[]; totalPages: number }> {
  const safePage = Math.max(1, page);
  const path =
    list === 'series'
      ? `/series?page=${safePage}`
      : `/movies?list=${list}&page=${safePage}`;
  const urls = [`${BINGY_ORIGIN}${path}`, `http://bingy.pro${path}`];
  let html = '';
  for (const targetUrl of urls) {
    try {
      const res = await fetch(targetUrl, {
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent': DEFAULT_UA,
          Accept: 'text/html,application/xhtml+xml,*/*',
          Referer: `${BINGY_ORIGIN}/`,
        },
      });
      if (res.ok) {
        html = await res.text();
        if (html) break;
      }
    } catch {
      // try next protocol
    }
  }
  if (!html) return { items: [], totalPages: list === 'now_playing' ? 365 : 500 };

  const items: LaMovieMediaItem[] = [];
  const seenIds = new Set<string>();
  const cardRe = /<a[^>]+href=["']\/(movie|series)\/(\d+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = cardRe.exec(html)) !== null) {
    const kind = match[1].toLowerCase();
    const tmdbId = Number(match[2] || 0);
    const inner = match[3] || '';
    if (!tmdbId) continue;

    const key = `${kind}-${tmdbId}`;
    if (seenIds.has(key)) continue;
    seenIds.add(key);

    const imgMatch =
      inner.match(/<img[^>]+(?:data-src|src)=["']([^"']+)["']/i) ||
      inner.match(/src=["']([^"']+)["']/i);
    let rawPoster = imgMatch?.[1]?.trim() || '';
    if (rawPoster.startsWith('//')) rawPoster = `https:${rawPoster}`;
    else if (rawPoster.startsWith('/')) rawPoster = `${BINGY_ORIGIN}${rawPoster}`;
    const safePoster =
      rawPoster && isSafeExternalHttpUrl(rawPoster)
        ? `/api/feeds/image?url=${encodeURIComponent(rawPoster)}`
        : '';

    const titleMatch =
      inner.match(/class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|div|h\d|p)>/i) ||
      inner.match(/alt=["']([^"']+)["']/i);
    const rawTitle = unescapeHtmlEntities(String(titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim());
    if (!rawTitle) continue;

    const yearMatch = inner.match(/\b(19\d{2}|20\d{2})\b/);
    const ratingMatch = inner.match(/★\s*([\d.]+)|\b(\d\.\d)\b/);
    const mediaType: 'movies' | 'tvshows' = kind === 'series' ? 'tvshows' : 'movies';

    items.push({
      id: `bingy-${mediaType}-${tmdbId}`,
      postId: tmdbId,
      tmdbId,
      slug: String(tmdbId),
      mediaType,
      sourceProvider: 'bingy',
      sourceLabel: list === 'now_playing' ? 'Bingy Estrenos' : 'Bingy',
      sourceLabels: ['Bingy'],
      title: rawTitle,
      overview: `${rawTitle} streaming direct in HD.`,
      posterUrl: safePoster || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
      backdropUrl: safePoster || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
      rawPosterUrl: rawPoster,
      rawBackdropUrl: rawPoster,
      rating: ratingMatch?.[1] || ratingMatch?.[2] || undefined,
      genres: [mediaType === 'tvshows' ? 'Series' : list === 'now_playing' ? 'Estrenos' : 'Movies'],
      year: yearMatch?.[1],
      pageUrl: `${BINGY_ORIGIN}/${kind}/${tmdbId}`,
    });
  }

  return {
    items,
    totalPages: list === 'now_playing' ? 365 : 500,
  };
}

function parseInertiaPageJson(html: string): Record<string, unknown> | null {
  if (!html) return null;
  const m = html.match(/id=["']app["'][^>]*data-page=(["'])([\s\S]*?)\1/i) ||
    html.match(/data-page=(["'])(\{[\s\S]*?\})\1/i);
  if (!m?.[2]) return null;
  try {
    return JSON.parse(unescapeHtmlEntities(m[2])) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function fetchStreamingUnityArchive(opts?: {
  page?: number;
  type?: 'movie' | 'tv';
  q?: string;
}): Promise<{ items: LaMovieMediaItem[]; totalPages: number; totalCount: number }> {
  const page = Math.max(1, opts?.page ?? 1);
  const qs = new URLSearchParams({ page: String(page) });
  if (opts?.type) qs.set('type', opts.type);
  if (opts?.q?.trim()) qs.set('q', opts.q.trim());

  try {
    const res = await fetch(`${STREAMINGUNITY_ORIGIN}/en/archive?${qs.toString()}`, {
      signal: AbortSignal.timeout(6500),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,*/*',
        Referer: `${STREAMINGUNITY_ORIGIN}/en/archive`,
      },
    });
    if (!res.ok) return { items: [], totalPages: 1, totalCount: 0 };
    const html = await res.text();
    const inertia = parseInertiaPageJson(html);
    const props = (inertia?.props || {}) as {
      titles?: Array<{
        id?: number;
        slug?: string;
        name?: string;
        type?: string;
        score?: string | number;
        last_air_date?: string;
        release_date?: string;
        images?: Array<{ filename?: string; type?: string }>;
        genres?: Array<{ name?: string }>;
      }>;
      last_page?: number;
      total?: number;
    };
    const rawTitles = Array.isArray(props.titles) ? props.titles : [];
    const items: LaMovieMediaItem[] = [];
    for (const t of rawTitles) {
      const idNum = Number(t?.id || 0);
      const slug = String(t?.slug || '').trim();
      const title = String(t?.name || '').trim();
      if (!idNum || !title) continue;
      const mediaType: 'movies' | 'tvshows' = t?.type === 'tv' ? 'tvshows' : 'movies';
      const imgs = Array.isArray(t?.images) ? t.images : [];
      const posterFile =
        imgs.find((im) => im.type === 'poster')?.filename ||
        imgs.find((im) => im.type === 'cover')?.filename ||
        imgs[0]?.filename ||
        '';
      const backFile =
        imgs.find((im) => im.type === 'background' || im.type === 'cover_mobile')?.filename ||
        posterFile;
      const rawPoster = posterFile ? `${STREAMINGUNITY_CDN}/${posterFile}` : '';
      const rawBack = backFile ? `${STREAMINGUNITY_CDN}/${backFile}` : rawPoster;
      const safePoster = rawPoster ? `/api/feeds/image?url=${encodeURIComponent(rawPoster)}` : '';
      const safeBack = rawBack ? `/api/feeds/image?url=${encodeURIComponent(rawBack)}` : safePoster;
      const yearMatch = String(t?.release_date || t?.last_air_date || '').match(/\b(19|20)\d{2}\b/);
      const genres = cleanMediaGenres((t?.genres || []).map((g) => g?.name), 3);

      items.push({
        id: `streamingunity-${mediaType}-${idNum}`,
        postId: idNum,
        slug: slug ? `${idNum}-${slug}` : String(idNum),
        mediaType,
        sourceProvider: 'streamingunity',
        sourceLabel: 'StreamingUnity',
        sourceLabels: ['StreamingUnity'],
        title,
        overview: `${title} streaming in HD.`,
        posterUrl: safePoster || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
        backdropUrl: safeBack || safePoster || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
        rawPosterUrl: rawPoster,
        rawBackdropUrl: rawBack,
        rating: t?.score ? String(t.score) : undefined,
        genres: genres.length > 0 ? genres : [mediaType === 'tvshows' ? 'Series' : 'Movies'],
        year: yearMatch?.[0],
        pageUrl: `${STREAMINGUNITY_ORIGIN}/en/titles/${idNum}${slug ? `-${slug}` : ''}`,
      });
    }
    return {
      items,
      totalPages: Math.max(1, Number(props.last_page || 200)),
      totalCount: Number(props.total || items.length),
    };
  } catch {
    return { items: [], totalPages: 1, totalCount: 0 };
  }
}

export async function fetchStreamingUnityDetail(
  id: number | string,
  slug: string,
  seasonNum = 1
): Promise<{
  tmdbId: number;
  overview: string;
  actors: string[];
  seasons: number[];
  seasonDetails: Array<{ seasonNumber: number; name: string }>;
  episodes: Array<{ _id: number; episodeNumber?: number; title: string; overview?: string }>;
}> {
  const cleanSlug = slug.startsWith(`${id}-`) ? slug : `${id}${slug ? `-${slug}` : ''}`;
  const path =
    seasonNum > 1
      ? `${STREAMINGUNITY_ORIGIN}/en/titles/${cleanSlug}/season-${seasonNum}`
      : `${STREAMINGUNITY_ORIGIN}/en/titles/${cleanSlug}`;
  try {
    const res = await fetch(path, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,*/*',
        Referer: `${STREAMINGUNITY_ORIGIN}/en/archive`,
      },
    });
    if (!res.ok) {
      return { tmdbId: 0, overview: '', actors: [], seasons: [], seasonDetails: [], episodes: [] };
    }
    const inertia = parseInertiaPageJson(await res.text());
    const props = (inertia?.props || {}) as {
      title?: {
        tmdb_id?: number;
        plot?: string;
        main_actors?: Array<{ name?: string }>;
        seasons?: Array<{ number?: number; name?: string }>;
      };
      loadedSeason?: {
        number?: number;
        episodes?: Array<{ id?: number; number?: number; name?: string; plot?: string }>;
      };
    };
    const tObj = props.title || {};
    const actors = (tObj.main_actors || [])
      .map((a) => String(a?.name || '').trim())
      .filter(Boolean)
      .slice(0, 2);
    const seasonDetails = (tObj.seasons || [])
      .map((s) => ({
        seasonNumber: Number(s?.number || 0),
        name: String(s?.name || '').trim(),
      }))
      .filter((s) => s.seasonNumber >= 1)
      .sort((a, b) => a.seasonNumber - b.seasonNumber);
    const seasons = seasonDetails.map((s) => s.seasonNumber);
    const episodes = (props.loadedSeason?.episodes || []).map((ep, idx) => {
      const epN = Number(ep?.number || idx + 1);
      return {
        _id: seasonNum * 10000 + epN,
        episodeNumber: epN,
        title: String(ep?.name || `Episode ${epN}`).trim(),
        overview: ep?.plot ? String(ep.plot).trim() : undefined,
      };
    });
    return {
      tmdbId: Number(tObj.tmdb_id || 0),
      overview: String(tObj.plot || '').trim(),
      actors,
      seasons,
      seasonDetails,
      episodes,
    };
  } catch {
    return { tmdbId: 0, overview: '', actors: [], seasons: [], seasonDetails: [], episodes: [] };
  }
}

export async function fetchFamelackCountries(): Promise<FamelackCountrySummary[]> {
  try {
    const res = await fetch(`${FAMELACK_DATA_BASE}/countries_metadata.json`, {
      signal: AbortSignal.timeout(6500),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Record<
      string,
      { country?: string; capital?: string; timeZone?: string; hasChannels?: boolean; channelCount?: number }
    >;
    const out: FamelackCountrySummary[] = [];
    for (const [code, meta] of Object.entries(data || {})) {
      if (!meta?.hasChannels || !meta?.channelCount || meta.channelCount <= 0) continue;
      const country = String(meta.country || code).trim();
      if (!country) continue;
      out.push({
        code: code.toUpperCase(),
        country,
        capital: meta.capital ? String(meta.capital) : undefined,
        timeZone: meta.timeZone ? String(meta.timeZone) : undefined,
        channelCount: Number(meta.channelCount),
      });
    }
    return out.sort((a, b) => a.country.localeCompare(b.country));
  } catch {
    return [];
  }
}

export async function fetchFamelackCountryChannels(
  countryCode: string,
  countryName?: string
): Promise<LiveTvChannelItem[]> {
  const rawCode = String(countryCode || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  const cleanCode = rawCode === 'gb' ? 'uk' : rawCode;
  if (!cleanCode) return [];
  try {
    const res = await fetch(`${FAMELACK_DATA_BASE}/countries/${cleanCode}.json`, {
      signal: AbortSignal.timeout(7000),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const list = (await res.json()) as Array<{
      nanoid?: string;
      name?: string;
      iptv_urls?: string[];
      sources?: { streams?: string[]; youtube?: string[] };
      languages?: string[];
      country?: string;
      isGeoBlocked?: boolean;
    }>;
    if (!Array.isArray(list)) return [];

    const out: LiveTvChannelItem[] = [];
    const seen = new Set<string>();
    const labelCountry = countryName || cleanCode.toUpperCase();

    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      const title = String(entry?.name || '').trim();
      if (!title) continue;
      const streamCandidates = [
        ...(Array.isArray(entry?.sources?.streams) ? entry.sources!.streams : []),
        ...(Array.isArray(entry?.iptv_urls) ? entry.iptv_urls : []),
      ];
      const playableUrl = streamCandidates.find(
        (u) => typeof u === 'string' && isSafeExternalHttpUrl(u.trim()) && !/\.mpd(\?|$)/i.test(u)
      )?.trim();
      if (!playableUrl) continue;

      const dedupeKey = title.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const genre = normalizeWatchedChannelGenre([title, labelCountry], '');
      out.push({
        id: `famelack-${cleanCode}-${entry?.nanoid || i}`,
        channelKey: `famelack_${cleanCode}_${i}`,
        title,
        subtitle: `${labelCountry} · LIVE`,
        genre,
        isLiveSport: genre === 'Sports',
        countryCode: cleanCode.toUpperCase(),
        countryName: labelCountry,
        logoUrl: '',
        backdropUrl: '',
        streamUrl: playableUrl,
        proxyHlsUrl: `/api/watched/hls?url=${encodeURIComponent(playableUrl)}`,
        accentColor: '#10B981',
      });
    }
    return sortLiveTvChannels(out);
  } catch {
    return [];
  }
}

// ============================================================================
// 8. DaddyLive (thedaddy.li) — PPV Events + Sports Schedule + 24/7 Channels (no 18+)
// ============================================================================
export const DADDYLIVE_ORIGIN = 'https://thedaddy.li';
const ADULT_CHANNEL_RE = /\b(18\+|adult|xxx|porn|erotic|babes|playboy|brazzers|hustler|penthouse|vivid)\b/i;

function slugToDaddyChannelUrl(rawHref: string): { channelPath: string; channelId: string } {
  const clean = unescapeHtmlEntities(String(rawHref || '').trim());
  const idMatch = clean.match(/[?&]id=(\d+)|stream-(\d+)\.php/i);
  const channelId = idMatch?.[1] || idMatch?.[2] || '';
  if (/watchextra\.php/i.test(clean)) {
    return {
      channelPath: clean.startsWith('http') ? clean : `${DADDYLIVE_ORIGIN}${clean.startsWith('/') ? '' : '/'}${clean}`,
      channelId: channelId ? `extra-${channelId}` : '',
    };
  }
  if (channelId) {
    return {
      channelPath: `${DADDYLIVE_ORIGIN}/stream/stream-${channelId}.php`,
      channelId,
    };
  }
  const abs = clean.startsWith('http') ? clean : `${DADDYLIVE_ORIGIN}${clean.startsWith('/') ? '' : '/'}${clean}`;
  return { channelPath: abs, channelId: clean.replace(/[^a-z0-9_-]/gi, '').slice(-16) };
}

export function parseDaddyLiveHtml(html: string): LiveTvChannelItem[] {
  if (!html) return [];
  const items: LiveTvChannelItem[] = [];
  const seen = new Set<string>();

  // 1) Featured PPV upcoming cards on index.php
  const cardRe = /<a[^>]+class=["'][^"']*upcoming-card[^"']*["'][^>]+href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let cm: RegExpExecArray | null;
  let cardIdx = 0;
  while ((cm = cardRe.exec(html)) !== null) {
    cardIdx++;
    const href = cm[1] || '';
    const inner = cm[2] || '';
    const imgMatch = inner.match(/<img[^>]+src=["']([^"']+)["'][^>]*alt=["']([^"']*)["']/i) ||
      inner.match(/<img[^>]+alt=["']([^"']*)["'][^>]*src=["']([^"']+)["']/i);
    let poster = '';
    let altText = '';
    if (imgMatch) {
      if (/\.(?:png|jpe?g|webp)/i.test(imgMatch[1])) {
        poster = imgMatch[1];
        altText = imgMatch[2] || '';
      } else {
        altText = imgMatch[1] || '';
        poster = imgMatch[2] || '';
      }
    }
    const cleanTitle = unescapeHtmlEntities(altText.replace(/^Watch\s+/i, '').split('|')[0].replace(/™/g, '').trim());
    if (!cleanTitle || ADULT_CHANNEL_RE.test(cleanTitle)) continue;

    // Note: upcoming cards sometimes link to "/" when event links are further down in schedule; still try extracting numeric stream if linked
    const resolved = /[?&]id=|stream-\d+|watch(?:extra)?\.php/i.test(href) ? slugToDaddyChannelUrl(href) : null;
    if (!resolved || !resolved.channelId) continue;

    const id = `daddy-ppv-${resolved.channelId}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const safePoster = poster && isSafeExternalHttpUrl(poster) ? safeImageProxy(poster) : '';
    const proxyUrl = `/api/daddy/hls?id=${encodeURIComponent(resolved.channelId)}&url=${encodeURIComponent(resolved.channelPath)}`;
    items.push({
      id,
      channelKey: `daddy_${resolved.channelId}`,
      title: cleanTitle,
      subtitle: 'PPV Event · DaddyLive',
      genre: 'Live Sports',
      isLiveSport: true,
      isPpvEvent: true,
      isFeaturedHeadline: true,
      league: 'PPV EVENT',
      statusDetail: 'PPV LIVE',
      sourceProvider: 'daddylive',
      sourceLabel: 'DaddyLive PPV',
      logoUrl: safePoster,
      backdropUrl: safePoster,
      streamUrl: resolved.channelPath,
      proxyHlsUrl: proxyUrl,
      accentColor: '#F59E0B',
    });
  }

  // 2) Categorized Live Sports & PPV schedule events
  const catChunks = html.split(/<div\s+class=["']schedule__category["']>/i).slice(1);
  for (const chunk of catChunks) {
    const catNameMatch = chunk.match(/<div\s+class=["']card__meta["']>([^<]+)<\/div>/i);
    const categoryName = unescapeHtmlEntities(catNameMatch?.[1] || 'Sports').trim();
    if (ADULT_CHANNEL_RE.test(categoryName)) continue;

    const evChunks = chunk.split(/<div\s+class=["']schedule__event["']>/i).slice(1);
    for (const evHtml of evChunks) {
      const timeMatch = evHtml.match(/<span\s+class=["']schedule__time["'][^>]*>([^<]*)<\/span>/i);
      const titleMatch = evHtml.match(/<span\s+class=["']schedule__eventTitle["'][^>]*>([^<]+)<\/span>/i);
      const rawEvTitle = unescapeHtmlEntities(titleMatch?.[1] || '').trim();
      if (!rawEvTitle || ADULT_CHANNEL_RE.test(rawEvTitle)) continue;
      const evTime = unescapeHtmlEntities(timeMatch?.[1] || '').trim();

      const chBlockMatch = evHtml.match(/<div\s+class=["']schedule__channels["']>([\s\S]*?)<\/div>/i);
      const chHtml = chBlockMatch?.[1] || evHtml;
      const linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let lm: RegExpExecArray | null;
      while ((lm = linkRe.exec(chHtml)) !== null) {
        const href = lm[1] || '';
        const chLabel = unescapeHtmlEntities((lm[2] || '').replace(/<[^>]+>/g, '').trim());
        const resolved = slugToDaddyChannelUrl(href);
        if (!resolved.channelId || !isSafeExternalHttpUrl(resolved.channelPath)) continue;
        const isPpv =
          /\b(ppv|ufc|boxing|wwe|aew|fight\s*night|main\s*event|wrestlemania|pay\s*per\s*view)\b/i.test(
            `${categoryName} ${rawEvTitle}`
          );
        const dedupeId = `daddy-${isPpv ? 'ppv' : 'ev'}-${resolved.channelId}-${rawEvTitle.slice(0, 18).replace(/[^a-z0-9]/gi, '')}`;
        if (seen.has(dedupeId)) continue;
        seen.add(dedupeId);

        const displayTitle = chLabel ? `${rawEvTitle} (${chLabel})` : rawEvTitle;
        const proxyUrl = `/api/daddy/hls?id=${encodeURIComponent(resolved.channelId)}&url=${encodeURIComponent(resolved.channelPath)}`;
        items.push({
          id: dedupeId,
          channelKey: `daddy_${resolved.channelId}`,
          title: displayTitle,
          subtitle: [isPpv ? 'PPV EVENT' : categoryName, evTime || 'LIVE', 'DaddyLive'].filter(Boolean).join(' · '),
          genre: 'Live Sports',
          isLiveSport: true,
          isPpvEvent: isPpv,
          isFeaturedHeadline: isPpv || cardIdx > 0 && /nba|nfl|f1|soccer|champions/i.test(`${categoryName} ${rawEvTitle}`),
          eventTime: evTime || undefined,
          league: isPpv ? 'PPV EVENT' : categoryName.toUpperCase(),
          statusDetail: evTime || 'LIVE',
          sourceProvider: 'daddylive',
          sourceLabel: isPpv ? 'DaddyLive PPV' : 'DaddyLive',
          logoUrl: '',
          backdropUrl: '',
          streamUrl: resolved.channelPath,
          proxyHlsUrl: proxyUrl,
          accentColor: isPpv ? '#F59E0B' : '#EF4444',
        });
        break; // Keep primary working mirror per schedule event so list stays crisp & non-duplicative
      }
      if (items.length >= 260) break;
    }
    if (items.length >= 260) break;
  }
  return items;
}

export function parseDaddy247Html(html: string): LiveTvChannelItem[] {
  if (!html) return [];
  const items: LiveTvChannelItem[] = [];
  const seen = new Set<string>();
  const cardRe = /<a[^>]+href=["']([^"']*watch\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    const channelId = m[2];
    const inner = m[3] || '';
    const titleMatch = inner.match(/<div\s+class=["']card__title["']>([\s\S]*?)<\/div>/i);
    const title = unescapeHtmlEntities((titleMatch?.[1] || inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());
    if (!title || ADULT_CHANNEL_RE.test(title)) continue;
    const dedupeKey = `${channelId}-${title.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const isPpv = /\b(ppv|ufc|boxing|wwe|wrestling|fight)\b/i.test(title);
    const genre = normalizeWatchedChannelGenre([title, '24/7'], isPpv ? 'Live Sports' : '');
    const streamPage = `${DADDYLIVE_ORIGIN}/stream/stream-${channelId}.php`;
    items.push({
      id: `daddy-247-${channelId}`,
      channelKey: `daddy_247_${channelId}`,
      title,
      subtitle: `${isPpv ? 'PPV Event' : genre} · DaddyLive 24/7`,
      genre,
      isLiveSport: isPpv || genre === 'Sports' || genre === 'Live Sports',
      isPpvEvent: isPpv,
      sourceProvider: 'daddylive',
      sourceLabel: 'DaddyLive',
      logoUrl: '',
      backdropUrl: '',
      streamUrl: streamPage,
      proxyHlsUrl: `/api/daddy/hls?id=${encodeURIComponent(channelId)}&url=${encodeURIComponent(streamPage)}`,
      accentColor: isPpv ? '#F59E0B' : '#E50914',
    });
  }
  return items;
}

export async function fetchDaddyLiveCatalog(): Promise<LiveTvChannelItem[]> {
  try {
    const [indexRes, ch247Res] = await Promise.all([
      fetch(`${DADDYLIVE_ORIGIN}/index.php`, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': DEFAULT_UA, Referer: `${DADDYLIVE_ORIGIN}/` },
      }).catch(() => null),
      fetch(`${DADDYLIVE_ORIGIN}/24-7-channels.php`, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': DEFAULT_UA, Referer: `${DADDYLIVE_ORIGIN}/` },
      }).catch(() => null),
    ]);
    const indexHtml = indexRes && indexRes.ok ? await indexRes.text().catch(() => '') : '';
    const ch247Html = ch247Res && ch247Res.ok ? await ch247Res.text().catch(() => '') : '';
    const events = parseDaddyLiveHtml(indexHtml);
    const channels247 = parseDaddy247Html(ch247Html);
    return sortLiveTvChannels([...events, ...channels247]);
  } catch {
    return [];
  }
}

const daddyHlsCache = new Map<string, { url: string; referer: string; ts: number }>();

export async function resolveDaddyLiveHls(idOrUrl: string): Promise<{ url: string; referer: string }> {
  const raw = String(idOrUrl || '').trim();
  if (!raw) return { url: '', referer: 'https://dembed.st/' };
  const cached = daddyHlsCache.get(raw);
  if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
    return { url: cached.url, referer: cached.referer };
  }

  let pageUrl = raw;
  if (/^\d+$/.test(raw)) {
    pageUrl = `${DADDYLIVE_ORIGIN}/stream/stream-${raw}.php`;
  } else if (raw.startsWith('/')) {
    pageUrl = `${DADDYLIVE_ORIGIN}${raw}`;
  }
  if (!isSafeExternalHttpUrl(pageUrl)) return { url: '', referer: 'https://dembed.st/' };

  try {
    const pRes = await fetch(pageUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${DADDYLIVE_ORIGIN}/` },
    });
    if (!pRes.ok) return { url: '', referer: 'https://dembed.st/' };
    const pHtml = await pRes.text();

    // Direct .m3u8 check first
    const directM3u8 = pHtml.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i)?.[0];
    if (directM3u8 && isSafeExternalHttpUrl(directM3u8)) {
      daddyHlsCache.set(raw, { url: directM3u8, referer: pageUrl, ts: Date.now() });
      return { url: directM3u8, referer: pageUrl };
    }

    const embedCandidates: string[] = [];
    const iframeRe = /<iframe[^>]+src=["']([^"']+)["']/gi;
    let im: RegExpExecArray | null;
    while ((im = iframeRe.exec(pHtml)) !== null) {
      const cand = im[1].trim();
      if (cand && !/doubleclick|googlesyndication|adserver/i.test(cand)) {
        embedCandidates.push(cand.startsWith('//') ? `https:${cand}` : cand);
      }
    }
    const dembedMatch = pHtml.match(/https?:\/\/dembed\.[^"'\s<>\\]+/i)?.[0];
    if (dembedMatch && !embedCandidates.includes(dembedMatch)) {
      embedCandidates.unshift(dembedMatch);
    }

    for (const embUrl of embedCandidates.slice(0, 3)) {
      if (!isSafeExternalHttpUrl(embUrl)) continue;
      const eRes = await fetch(embUrl, {
        signal: AbortSignal.timeout(4000),
        headers: { 'User-Agent': DEFAULT_UA, Referer: pageUrl },
      }).catch(() => null);
      if (!eRes || !eRes.ok) continue;
      const eHtml = await eRes.text();
      const m3u8 = eHtml.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i)?.[0];
      if (m3u8 && isSafeExternalHttpUrl(m3u8)) {
        const refOrigin = `${new URL(embUrl).origin}/`;
        daddyHlsCache.set(raw, { url: m3u8, referer: refOrigin, ts: Date.now() });
        return { url: m3u8, referer: refOrigin };
      }
    }
  } catch {
    // ignore DaddyLive extraction failure
  }
  return { url: '', referer: 'https://dembed.st/' };
}

// ============================================================================
// 9. IPTV-Web (iptv-web.app) — All Countries from Sitemap (Puerto Rico FIRST)
// ============================================================================
export const IPTV_WEB_ORIGIN = 'https://iptv-web.app';

const regionNameFormatter =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function formatIptvWebCountryName(code: string): string {
  const upper = code.toUpperCase();
  if (upper === 'PR') return 'Puerto Rico';
  if (upper === 'UK' || upper === 'GB') return 'United Kingdom';
  try {
    return regionNameFormatter?.of(upper) || upper;
  } catch {
    return upper;
  }
}

export function parseIptvWebSitemapCountries(xml: string): FamelackCountrySummary[] {
  if (!xml) return [];
  const counts = new Map<string, number>();
  const re = /https?:\/\/iptv-web\.app\/([A-Z]{2})\/([^<\s"]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const code = m[1].toUpperCase();
    const rest = m[2] || '';
    if (rest) {
      counts.set(code, (counts.get(code) || 0) + 1);
    } else if (!counts.has(code)) {
      counts.set(code, 0);
    }
  }
  const list: FamelackCountrySummary[] = [];
  for (const [code, channelCount] of counts.entries()) {
    list.push({
      code,
      country: formatIptvWebCountryName(code),
      channelCount: Math.max(1, channelCount),
    });
  }
  return sortCountriesPuertoRicoFirst(list);
}

export function parseIptvWebCountryChannels(
  html: string,
  countryCode: string,
  countryName?: string
): LiveTvChannelItem[] {
  if (!html) return [];
  const code = String(countryCode || 'PR').trim().toUpperCase();
  const cName = countryName || formatIptvWebCountryName(code);
  const out: LiveTvChannelItem[] = [];
  const seen = new Set<string>();

  const cardRe = /<a[^>]+data-channel-card[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    const href = unescapeHtmlEntities(m[1] || '').trim();
    const inner = m[2] || '';
    if (!href) continue;

    const imgSrcMatch = inner.match(/<img[^>]+src=["']([^"']+)["']/i);
    const rawLogo = imgSrcMatch?.[1]?.trim() || '';
    const logoUrl = rawLogo && isSafeExternalHttpUrl(rawLogo) ? safeImageProxy(rawLogo) : '';

    // Extract visible label after logo tag or fall back to readable slug
    const textLabel = unescapeHtmlEntities(
      inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    );
    const slugPart = decodeURIComponent(href.replace(/\/+$/, '').split('/').pop() || '')
      .replace(/\.[a-z]{2,4}$/i, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .trim();
    const title = (textLabel && textLabel.length >= 2 ? textLabel : slugPart) || `${code} Channel ${out.length + 1}`;
    if (ADULT_CHANNEL_RE.test(title)) continue;

    const normKey = href.toLowerCase();
    if (seen.has(normKey)) continue;
    seen.add(normKey);

    const pageUrl = href.startsWith('http') ? href : `${IPTV_WEB_ORIGIN}${href.startsWith('/') ? '' : '/'}${href}`;
    const genre = normalizeWatchedChannelGenre([title, cName], '');
    const idSlug = href.replace(/[^a-z0-9]/gi, '').slice(0, 24);
    out.push({
      id: `iptvweb-${code}-${idSlug}`,
      channelKey: `iptvweb_${code}_${idSlug}`,
      title,
      subtitle: `${cName} · IPTV-Web`,
      genre,
      isLiveSport: genre === 'Sports',
      countryCode: code,
      countryName: cName,
      sourceProvider: 'iptvweb',
      sourceLabel: `IPTV-Web (${cName})`,
      logoUrl,
      backdropUrl: logoUrl,
      streamUrl: pageUrl,
      proxyHlsUrl: `/api/iptvweb/hls?path=${encodeURIComponent(href)}`,
      accentColor: code === 'PR' ? '#06B6D4' : '#3B82F6',
    });
  }
  return sortLiveTvChannels(out);
}

let cachedIptvWebCountries: { list: FamelackCountrySummary[]; ts: number } | null = null;

export async function fetchIptvWebCountries(): Promise<FamelackCountrySummary[]> {
  if (cachedIptvWebCountries && Date.now() - cachedIptvWebCountries.ts < 30 * 60 * 1000) {
    return cachedIptvWebCountries.list;
  }
  try {
    const r = await fetch(`${IPTV_WEB_ORIGIN}/sitemap-0.xml`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA },
    });
    if (!r.ok) return [];
    const list = parseIptvWebSitemapCountries(await r.text());
    if (list.length > 0) {
      cachedIptvWebCountries = { list, ts: Date.now() };
    }
    return list;
  } catch {
    return [];
  }
}

export async function fetchIptvWebCountryChannels(
  countryCode: string,
  countryName?: string
): Promise<LiveTvChannelItem[]> {
  const code = String(countryCode || 'PR').trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!code) return [];
  try {
    const r = await fetch(`${IPTV_WEB_ORIGIN}/${code}/`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${IPTV_WEB_ORIGIN}/` },
    });
    if (!r.ok) return [];
    return parseIptvWebCountryChannels(await r.text(), code, countryName);
  } catch {
    return [];
  }
}

const iptvWebHlsCache = new Map<string, { url: string; ts: number }>();

export async function resolveIptvWebChannelHls(pathOrUrl: string): Promise<string> {
  const raw = String(pathOrUrl || '').trim();
  if (!raw) return '';
  const pageUrl = raw.startsWith('http') ? raw : `${IPTV_WEB_ORIGIN}${raw.startsWith('/') ? '' : '/'}${raw}`;
  if (!isSafeExternalHttpUrl(pageUrl)) return '';
  const cached = iptvWebHlsCache.get(pageUrl);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.url;

  try {
    const r = await fetch(pageUrl, {
      signal: AbortSignal.timeout(4000),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${IPTV_WEB_ORIGIN}/` },
    });
    if (!r.ok) return '';
    const html = await r.text();
    const match = unescapeHtmlEntities(html).match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i)?.[0];
    if (match && isSafeExternalHttpUrl(match)) {
      iptvWebHlsCache.set(pageUrl, { url: match, ts: Date.now() });
      return match;
    }
  } catch {
    // ignore channel extraction error
  }
  return '';
}

// ============================================================================
// 10. UniqueStream Anime (anime.uniquestream.net)
// ============================================================================
export const UNIQUESTREAM_ORIGIN = 'https://anime.uniquestream.net';

interface UniqueStreamRawEntry {
  content_id?: string;
  title?: string;
  image?: string;
  type?: string;
  description?: string | null;
  score?: number | null;
  year?: number | null;
  genres?: string[];
  studio?: string;
}

export function parseUniqueStreamList(rawList: UniqueStreamRawEntry[]): LaMovieMediaItem[] {
  if (!Array.isArray(rawList)) return [];
  const items: LaMovieMediaItem[] = [];
  const seen = new Set<string>();
  for (const raw of rawList) {
    const cid = String(raw?.content_id || '').trim();
    const title = String(raw?.title || '').trim();
    if (!cid || !title || seen.has(cid)) continue;
    seen.add(cid);
    const isMovie = String(raw?.type || '').toLowerCase() === 'movie';
    const mediaType: 'movies' | 'tvshows' = isMovie ? 'movies' : 'tvshows';
    const rawPoster = String(raw?.image || '').trim();
    const safePoster = rawPoster && isSafeExternalHttpUrl(rawPoster) ? safeImageProxy(rawPoster) : '';
    const numericId =
      Math.abs(cid.split('').reduce((acc, ch) => ((acc * 37 + ch.charCodeAt(0)) & 0x7fffffff), 17)) || 90001;
    const rawGenres = Array.isArray(raw?.genres) ? raw.genres : [];
    const genres = Array.from(new Set(['Anime', ...cleanMediaGenres(rawGenres, 3)]));

    items.push({
      id: `uniquestream-${mediaType}-${cid}`,
      postId: numericId,
      slug: cid,
      mediaType,
      isAnime: true,
      sourceProvider: 'uniquestream',
      sourceLabel: 'UniqueStream Anime',
      sourceLabels: ['UniqueStream Anime'],
      title,
      overview: String(raw?.description || '').trim() || `${title} streaming on ParadiseTV via UniqueStream Anime.`,
      posterUrl: safePoster || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
      backdropUrl: safePoster || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
      rawPosterUrl: rawPoster,
      rawBackdropUrl: rawPoster,
      rating: raw?.score ? (Number(raw.score) > 10 ? (Number(raw.score) / 10).toFixed(1) : Number(raw.score).toFixed(1)) : undefined,
      genres,
      year: raw?.year ? String(raw.year) : undefined,
      pageUrl: `${UNIQUESTREAM_ORIGIN}/${isMovie ? 'movie' : 'series'}/${encodeURIComponent(cid)}`,
      channel: 'UniqueStream Anime',
    });
  }
  return items;
}

export async function fetchUniqueStreamCatalog(
  feed: 'popular' | 'trending' | 'movies' | 'new' = 'popular'
): Promise<LaMovieMediaItem[]> {
  try {
    const r = await fetch(`${UNIQUESTREAM_ORIGIN}/api/v1/videos/${feed}`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json', Referer: `${UNIQUESTREAM_ORIGIN}/` },
    });
    if (!r.ok) return [];
    const data = (await r.json()) as UniqueStreamRawEntry[];
    return parseUniqueStreamList(data);
  } catch {
    return [];
  }
}

export async function searchUniqueStream(query: string): Promise<LaMovieMediaItem[]> {
  const clean = query.trim();
  if (!clean) return [];
  try {
    const r = await fetch(`${UNIQUESTREAM_ORIGIN}/api/v1/search?q=${encodeURIComponent(clean)}`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json', Referer: `${UNIQUESTREAM_ORIGIN}/` },
    });
    if (!r.ok) return [];
    const json = (await r.json()) as { series?: UniqueStreamRawEntry[]; movies?: UniqueStreamRawEntry[] };
    return parseUniqueStreamList([...(json.series || []), ...(json.movies || [])]);
  } catch {
    return [];
  }
}

export async function fetchUniqueStreamSeriesDetail(contentId: string): Promise<{
  overview: string;
  backdropUrl?: string;
  posterUrl?: string;
  seasonDetails: Array<{ seasonNumber: number; name: string; contentId: string }>;
  episodes: Array<{ _id: number; contentId: string; episodeNumber: number; title: string; stillPath?: string }>;
}> {
  const cleanId = String(contentId || '').trim();
  if (!cleanId) return { overview: '', seasonDetails: [], episodes: [] };
  try {
    const r = await fetch(`${UNIQUESTREAM_ORIGIN}/api/v1/series/${encodeURIComponent(cleanId)}`, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
    });
    if (!r.ok) return { overview: '', seasonDetails: [], episodes: [] };
    const data = (await r.json()) as {
      description?: string;
      images?: Array<{ url?: string; type?: string }>;
      seasons?: Array<{ content_id?: string; title?: string; season_number?: number; season_seq_number?: number }>;
    };
    const seasonDetails = (Array.isArray(data.seasons) ? data.seasons : [])
      .map((s, idx) => ({
        seasonNumber: Number(s?.season_seq_number || s?.season_number || idx + 1),
        name: String(s?.title || `Season ${idx + 1}`).trim(),
        contentId: String(s?.content_id || '').trim(),
      }))
      .filter((s) => Boolean(s.contentId));

    const firstSeason = seasonDetails[0];
    const episodes = firstSeason
      ? await fetchUniqueStreamSeasonEpisodes(firstSeason.contentId, firstSeason.seasonNumber)
      : [];

    const imgs = Array.isArray(data.images) ? data.images : [];
    const backImg = imgs.find((im) => /backdrop|landscape|wide|banner/i.test(String(im?.type || '')))?.url || imgs[0]?.url;
    return {
      overview: String(data.description || '').trim(),
      backdropUrl: backImg ? safeImageProxy(backImg) : undefined,
      posterUrl: imgs[0]?.url ? safeImageProxy(imgs[0].url) : undefined,
      seasonDetails,
      episodes,
    };
  } catch {
    return { overview: '', seasonDetails: [], episodes: [] };
  }
}

export async function fetchUniqueStreamSeasonEpisodes(
  seasonContentId: string,
  seasonNum = 1
): Promise<Array<{ _id: number; contentId: string; episodeNumber: number; title: string; stillPath?: string }>> {
  const cleanId = String(seasonContentId || '').trim();
  if (!cleanId) return [];
  try {
    const r = await fetch(
      `${UNIQUESTREAM_ORIGIN}/api/v1/season/${encodeURIComponent(cleanId)}/episodes?page=1&limit=100&order_by=asc`,
      {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
      }
    );
    if (!r.ok) return [];
    const list = (await r.json()) as Array<{
      content_id?: string;
      title?: string;
      episode_number?: number;
      episode?: string;
      image?: string;
    }>;
    if (!Array.isArray(list)) return [];
    return list
      .filter((ep) => Boolean(ep?.content_id))
      .map((ep, idx) => {
        const epNum = Number(ep.episode_number || ep.episode || idx + 1);
        const cid = String(ep.content_id || '');
        const eid =
          Math.abs(cid.split('').reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) & 0x7fffffff), seasonNum * 100)) ||
          seasonNum * 1000 + epNum;
        return {
          _id: eid,
          contentId: cid,
          episodeNumber: epNum,
          title: String(ep.title || `Episode ${epNum}`).trim(),
          stillPath: ep.image ? safeImageProxy(ep.image) : undefined,
        };
      });
  } catch {
    return [];
  }
}

export async function resolveUniqueStreamHls(
  contentId: string,
  isMovie = false
): Promise<{ streamUrl: string; subtitles: SubtitleTrackItem[] }> {
  const cleanId = String(contentId || '').trim();
  if (!cleanId) return { streamUrl: '', subtitles: [] };
  const kind = isMovie ? 'movie' : 'episode';
  for (const locale of ['ja-JP', 'en-US']) {
    try {
      const r = await fetch(`${UNIQUESTREAM_ORIGIN}/api/v1/${kind}/${encodeURIComponent(cleanId)}/media/hls/${locale}`, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json', Referer: `${UNIQUESTREAM_ORIGIN}/` },
      });
      if (!r.ok) continue;
      const data = (await r.json()) as {
        hls?: {
          playlist?: string;
          subtitles?: Array<{ language?: string; url?: string }>;
        };
      };
      const rawPlaylist = String(data?.hls?.playlist || '').trim();
      if (!rawPlaylist || !isSafeExternalHttpUrl(rawPlaylist)) continue;
      const subtitles: SubtitleTrackItem[] = [];
      let hasEn = false;
      let hasEs = false;
      for (const s of data?.hls?.subtitles || []) {
        const u = String(s?.url || '').trim();
        const langStr = String(s?.language || '').toLowerCase();
        if (!u || !isSafeExternalHttpUrl(u)) continue;
        if (!hasEn && langStr.startsWith('en')) {
          hasEn = true;
          subtitles.push({ lang: 'en', label: 'English', url: `/api/feeds/subtitle?url=${encodeURIComponent(u)}` });
        } else if (!hasEs && langStr.startsWith('es')) {
          hasEs = true;
          subtitles.push({ lang: 'es', label: 'Español', url: `/api/feeds/subtitle?url=${encodeURIComponent(u)}` });
        }
      }
      return { streamUrl: `/api/watched/hls?url=${encodeURIComponent(rawPlaylist)}`, subtitles };
    } catch {
      // try next locale
    }
  }
  return { streamUrl: '', subtitles: [] };
}

// ============================================================================
// 11. RamoFlix (ramoflix.org) — Movies & Series WordPress + Servers Extractor
// ============================================================================
export const RAMOFLIX_ORIGIN = 'https://ramoflix.org';

interface RamoFlixWpPost {
  id?: number;
  slug?: string;
  link?: string;
  date?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  categories?: number[];
  _embedded?: {
    'wp:featuredmedia'?: Array<{ source_url?: string }>;
    'wp:term'?: Array<Array<{ id?: number; name?: string; slug?: string }>>;
  };
}

export function parseRamoFlixWpPosts(posts: RamoFlixWpPost[]): LaMovieMediaItem[] {
  if (!Array.isArray(posts)) return [];
  const items: LaMovieMediaItem[] = [];
  for (const post of posts) {
    const idNum = Number(post?.id || 0);
    const slug = String(post?.slug || '').trim();
    const rawTitle = unescapeHtmlEntities(String(post?.title?.rendered || '').replace(/<[^>]+>/g, '').trim());
    if (!idNum || !rawTitle) continue;

    const termList = (post?._embedded?.['wp:term'] || []).flat();
    const catNames = termList.map((t) => String(t?.name || '').trim()).filter(Boolean);
    const isSeries = termList.some((t) => /tv-series|series|season/i.test(String(t?.slug || t?.name || '')));
    const mediaType: 'movies' | 'tvshows' = isSeries ? 'tvshows' : 'movies';

    const mediaSrc = post?._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
    const rawPoster = mediaSrc || `https://ramoflix.org/wp-content/uploads/2026/11/${idNum}-poster.jpg`;
    const safePoster = rawPoster && isSafeExternalHttpUrl(rawPoster) ? safeImageProxy(rawPoster) : '';
    const overview = unescapeHtmlEntities(
      String(post?.excerpt?.rendered || post?.content?.rendered || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    );
    const genres = cleanMediaGenres(catNames.filter((c) => !/^movies$|^tv series$/i.test(c)), 3);
    const yearMatch = String(post?.date || rawTitle).match(/\b(19|20)\d{2}\b/);

    items.push({
      id: `ramoflix-${mediaType}-${idNum}`,
      postId: idNum,
      slug: slug || String(idNum),
      mediaType,
      sourceProvider: 'ramoflix',
      sourceLabel: 'RamoFlix',
      sourceLabels: ['RamoFlix'],
      title: rawTitle,
      overview: overview || `${rawTitle} streaming in HD via RamoFlix.`,
      posterUrl: safePoster || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
      backdropUrl: safePoster || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
      rawPosterUrl: rawPoster,
      rawBackdropUrl: rawPoster,
      genres: genres.length > 0 ? genres : [mediaType === 'tvshows' ? 'Series' : 'Movies'],
      year: yearMatch?.[0],
      pageUrl: String(post?.link || `${RAMOFLIX_ORIGIN}/${encodeURIComponent(slug)}/`),
      channel: 'RamoFlix',
    });
  }
  return items;
}

export function extractRamoFlixServersFromHtml(html: string): {
  tmdbId: number;
  imdbId?: string;
  youtubeId?: string;
  backdropUrl?: string;
  streams: Array<{ url: string; server: string; quality: string; language: string }>;
} {
  const m = String(html || '').match(/var\s+Servers\s*=\s*(\{[\s\S]*?\})\s*;/i);
  if (!m?.[1]) return { tmdbId: 0, streams: [] };
  try {
    const obj = JSON.parse(m[1]) as Record<string, string | number | undefined>;
    const tmdbId = Number(obj.id || 0);
    const imdbId = typeof obj.imdb_id === 'string' && /^tt\d+/i.test(obj.imdb_id) ? obj.imdb_id : undefined;
    const youtubeId = typeof obj.youtube_id === 'string' && obj.youtube_id ? obj.youtube_id : undefined;
    let backdropUrl: string | undefined;
    if (typeof obj.image === 'string' && obj.image.trim()) {
      const cleanImg = obj.image.startsWith('//') ? `https:${obj.image}` : obj.image;
      if (isSafeExternalHttpUrl(cleanImg)) backdropUrl = safeImageProxy(cleanImg);
    }

    const streams: Array<{ url: string; server: string; quality: string; language: string }> = [];
    const serverKeys: Array<[string, string]> = [
      ['vidlink', 'RamoFlix VidLink'],
      ['superembed', 'RamoFlix SuperEmbed'],
      ['vidsrc', 'RamoFlix VidSrc'],
      ['vidsrc2', 'RamoFlix VidSrc 2'],
      ['embedru', 'RamoFlix EmbedRU'],
      ['movieclub', 'RamoFlix MovieClub'],
      ['premium', 'RamoFlix Premium'],
    ];
    for (const [k, label] of serverKeys) {
      const rawUrl = String(obj[k] || '').trim();
      if (!rawUrl || !isSafeExternalHttpUrl(rawUrl)) continue;
      streams.push({
        url: rawUrl,
        server: label,
        quality: 'HD',
        language: 'EN',
      });
    }
    return { tmdbId, imdbId, youtubeId, backdropUrl, streams };
  } catch {
    return { tmdbId: 0, streams: [] };
  }
}

export async function fetchRamoFlixCatalog(opts?: {
  page?: number;
  search?: string;
  mediaType?: 'movies' | 'tvshows';
}): Promise<{ items: LaMovieMediaItem[]; totalPages: number }> {
  const page = Math.max(1, opts?.page ?? 1);
  const qs = new URLSearchParams({
    per_page: '24',
    page: String(page),
    _embed: '1',
  });
  if (opts?.search?.trim()) {
    qs.set('search', opts.search.trim());
  } else if (opts?.mediaType === 'movies') {
    qs.set('categories', '1132');
  }
  try {
    const res = await fetch(`${RAMOFLIX_ORIGIN}/wp-json/wp/v2/posts?${qs.toString()}`, {
      signal: AbortSignal.timeout(5500),
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json', Referer: `${RAMOFLIX_ORIGIN}/` },
    });
    if (!res.ok) return { items: [], totalPages: 1 };
    const totalPages = Math.max(1, Number(res.headers.get('X-WP-TotalPages') || 1));
    const json = (await res.json()) as RamoFlixWpPost[];
    return { items: parseRamoFlixWpPosts(json), totalPages };
  } catch {
    return { items: [], totalPages: 1 };
  }
}

export async function resolveRamoFlixServers(
  pageUrl: string
): Promise<ReturnType<typeof extractRamoFlixServersFromHtml>> {
  if (!pageUrl || !isSafeExternalHttpUrl(pageUrl)) return { tmdbId: 0, streams: [] };
  try {
    const res = await fetch(pageUrl, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': DEFAULT_UA, Referer: `${RAMOFLIX_ORIGIN}/` },
    });
    if (!res.ok) return { tmdbId: 0, streams: [] };
    return extractRamoFlixServersFromHtml(await res.text());
  } catch {
    return { tmdbId: 0, streams: [] };
  }
}

// ============================================================================
// 12. Dacify (dacify.net) — Popup-Free Direct API Catalog & Stream Integration
// ============================================================================
export const DACIFY_ORIGIN = 'https://dacify.net';

export function parseDacifyTmdbResults(
  rawResults: RawTmdbMediaItem[],
  fallbackType: 'movies' | 'tvshows' = 'movies'
): LaMovieMediaItem[] {
  const parsed = parseMovieDeckTmdbItems(rawResults, fallbackType);
  return parsed.map((item) => ({
    ...item,
    id: `dacify-${item.mediaType}-${item.tmdbId || item.postId}`,
    sourceProvider: 'dacify' as const,
    sourceLabel: 'Dacify',
    sourceLabels: ['Dacify'],
    pageUrl: `${DACIFY_ORIGIN}/${item.mediaType === 'tvshows' ? 'tv' : 'movie'}.html?id=${item.tmdbId || item.postId}`,
    channel: 'Dacify',
  }));
}

export async function fetchDacifyCatalog(opts?: {
  page?: number;
  mediaType?: 'movies' | 'tvshows' | 'all';
  q?: string;
  genreId?: number;
}): Promise<{ items: LaMovieMediaItem[]; totalPages: number; totalCount: number }> {
  const page = Math.max(1, opts?.page ?? 1);
  const q = String(opts?.q ?? '').trim();
  let tmdbPath = 'movie/now_playing';
  let fallbackType: 'movies' | 'tvshows' = opts?.mediaType === 'tvshows' ? 'tvshows' : 'movies';

  if (q) {
    tmdbPath = `search/multi?query=${encodeURIComponent(q)}&include_adult=false&page=${page}`;
  } else if (opts?.genreId) {
    tmdbPath = `${fallbackType === 'tvshows' ? 'discover/tv' : 'discover/movie'}?with_genres=${opts.genreId}&sort_by=popularity.desc&page=${page}`;
  } else if (opts?.mediaType === 'tvshows') {
    tmdbPath = `tv/popular?page=${page}`;
  } else if (opts?.mediaType === 'all') {
    tmdbPath = `trending/all/week?page=${page}`;
  } else {
    tmdbPath = `movie/now_playing?page=${page}`;
  }

  try {
    const res = await fetch(`${DACIFY_ORIGIN}/api/tmdb.php?path=${encodeURIComponent(tmdbPath)}`, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
        Referer: `${DACIFY_ORIGIN}/movies.html`,
      },
    });
    if (!res.ok) return { items: [], totalPages: 1, totalCount: 0 };
    const json = (await res.json()) as {
      results?: RawTmdbMediaItem[];
      total_pages?: number;
      total_results?: number;
    };
    const rawList = Array.isArray(json?.results) ? json.results : [];
    const items = parseDacifyTmdbResults(rawList, fallbackType);
    return {
      items,
      totalPages: Math.max(1, Math.min(500, Number(json?.total_pages || 1))),
      totalCount: Number(json?.total_results || items.length),
    };
  } catch {
    return { items: [], totalPages: 1, totalCount: 0 };
  }
}



