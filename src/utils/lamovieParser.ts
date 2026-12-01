import type { LaMovieMediaItem } from '../types/skyline';
import { cleanMediaGenres, scoreMediaSearchRelevance } from './moviedeckParser';

export const LAMOVIE_ORIGIN = 'https://lamovie.org';
export const LAMOVIE_API_BASE = 'https://lamovie.org/wp-api/v1';
export const LAMOVIE_IMAGE_BASE = 'https://lamovie.org/wp-content/uploads';

export const LAMOVIE_GENRE_MAP: Record<number, string> = {
  32: 'Acción',
  705: 'Action & Adventure',
  520: 'Animación',
  130: 'Aventura',
  3056: 'Bélica',
  131: 'Ciencia Ficción',
  18: 'Comedia',
  180: 'Crimen',
  164: 'Documental',
  17: 'Drama',
  398: 'Familia',
  229: 'Fantasía',
  165: 'Historia',
  703: 'Kids',
  97: 'Misterio',
  8: 'Música',
  6787: 'Película de TV',
  12485: 'Reality',
  115: 'Romance',
  704: 'Sci-Fi & Fantasy',
  19824: 'Soap',
  33: 'Suspense',
  9532: 'Talk',
  96: 'Terror',
  786: 'War & Politics',
  674: 'Western',
};

export interface RawLaMoviePost {
  _id?: number;
  title?: string;
  slug?: string;
  type?: string;
  overview?: string;
  rating?: string | number;
  runtime?: string | number;
  years?: number[];
  release_date?: string;
  genres?: number[];
  images?: {
    poster?: string;
    backdrop?: string;
    logo?: string;
  };
}

function buildLaMovieImgUrl(rel?: string): { raw: string; proxied: string } {
  const clean = String(rel || '').trim();
  if (!clean) return { raw: '', proxied: '' };
  const raw = clean.startsWith('http') ? clean : `${LAMOVIE_IMAGE_BASE}${clean.startsWith('/') ? '' : '/'}${clean}`;
  return {
    raw,
    proxied: `/api/feeds/image?url=${encodeURIComponent(raw)}`,
  };
}

export function parseLaMoviePosts(
  posts: RawLaMoviePost[],
  fallbackType: 'movies' | 'tvshows' = 'movies'
): LaMovieMediaItem[] {
  if (!Array.isArray(posts)) return [];
  const items: LaMovieMediaItem[] = [];
  for (const post of posts) {
    if (!post?._id || !post?.title || !post?.slug) continue;
    const mediaType: 'movies' | 'tvshows' = post.type === 'tvshows' || fallbackType === 'tvshows' ? 'tvshows' : 'movies';
    const poster = buildLaMovieImgUrl(post.images?.poster);
    const backdrop = buildLaMovieImgUrl(post.images?.backdrop || post.images?.poster);
    const logo = buildLaMovieImgUrl(post.images?.logo);
    const yearMatch = post.release_date?.match(/\b(19|20)\d{2}\b/) || post.title.match(/\b(19|20)\d{2}\b/);
    const genreLabels = cleanMediaGenres(
      Array.isArray(post.genres)
        ? post.genres.map((id) => LAMOVIE_GENRE_MAP[id]).filter((x): x is string => Boolean(x))
        : [],
      3
    );
    const permalinkPath = mediaType === 'tvshows' ? 'series' : 'peliculas';
    items.push({
      id: `lamovie-${mediaType}-${post._id}`,
      postId: Number(post._id),
      slug: post.slug,
      title: String(post.title).trim(),
      mediaType,
      sourceProvider: 'lamovie',
      overview: String(post.overview || '').trim() || `${post.title} disponible en streaming HD vía LaMovie.`,
      posterUrl: poster.proxied || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
      backdropUrl: backdrop.proxied || poster.proxied || '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
      rawPosterUrl: poster.raw,
      rawBackdropUrl: backdrop.raw,
      logoUrl: logo.proxied || undefined,
      rating: post.rating ? String(post.rating) : undefined,
      runtime: post.runtime ? `${Math.round(Number(post.runtime))} min` : undefined,
      genres: genreLabels.length > 0 ? genreLabels : [mediaType === 'tvshows' ? 'Series' : 'Películas'],
      year: yearMatch?.[0],
      pageUrl: `${LAMOVIE_ORIGIN}/${permalinkPath}/${post.slug}/`,
    });
  }
  return items;
}

export const LAMOVIE_FALLBACK_ITEMS: LaMovieMediaItem[] = [
  {
    id: 'lamovie-movies-102971',
    postId: 102971,
    slug: 'la-familia-mitchell-vs-las-maquinas-2021',
    title: 'La familia Mitchell vs. las máquinas (2021)',
    mediaType: 'movies',
    overview:
      'El apocalipsis robot llegó y puso freno al viaje por carretera de los Mitchell, la familia más rara del mundo. Ahora depende de ellos salvar a la raza humana.',
    posterUrl: `/api/feeds/image?url=${encodeURIComponent(`${LAMOVIE_IMAGE_BASE}/thumbs/049d3d9696bc3de22323ffb9009edf55_hd.webp`)}`,
    backdropUrl: `/api/feeds/image?url=${encodeURIComponent(`${LAMOVIE_IMAGE_BASE}/backdrops/049d3d9696bc3de22323ffb9009edf55.webp`)}`,
    rawPosterUrl: `${LAMOVIE_IMAGE_BASE}/thumbs/049d3d9696bc3de22323ffb9009edf55_hd.webp`,
    rawBackdropUrl: `${LAMOVIE_IMAGE_BASE}/backdrops/049d3d9696bc3de22323ffb9009edf55.webp`,
    rating: '7.8',
    runtime: '110 min',
    genres: ['Animación', 'Aventura', 'Acción'],
    year: '2021',
    pageUrl: 'https://lamovie.org/peliculas/la-familia-mitchell-vs-las-maquinas-2021/',
  },
  {
    id: 'lamovie-tvshows-102631',
    postId: 102631,
    slug: 'csi-miami-2002',
    title: 'CSI: Miami (2002)',
    mediaType: 'tvshows',
    overview:
      'El equipo forense de Miami investiga casos complejos combinando ciencia avanzada y trabajo de campo en el sur de la Florida.',
    posterUrl: `/api/feeds/image?url=${encodeURIComponent(`${LAMOVIE_IMAGE_BASE}/thumbs/806beafe154032a5b818e97b4420ad98_hd.webp`)}`,
    backdropUrl: `/api/feeds/image?url=${encodeURIComponent(`${LAMOVIE_IMAGE_BASE}/backdrops/806beafe154032a5b818e97b4420ad98.webp`)}`,
    rawPosterUrl: `${LAMOVIE_IMAGE_BASE}/thumbs/806beafe154032a5b818e97b4420ad98_hd.webp`,
    rawBackdropUrl: `${LAMOVIE_IMAGE_BASE}/backdrops/806beafe154032a5b818e97b4420ad98.webp`,
    rating: '7.5',
    genres: ['Crimen', 'Drama', 'Misterio'],
    year: '2002',
    pageUrl: 'https://lamovie.org/series/csi-miami-2002/',
  },
];

export function extractUnwrappedLaMovieEmbedUrl(html: string): string | null {
  const frameMatch =
    html.match(/<iframe[^>]+id=["']frame["'][^>]+src=["']([^"']+)["']/i) ||
    html.match(/<iframe[^>]+src=["']((?:https?:)?\/\/vimeos\.net\/embed-[^"']+)["']/i) ||
    html.match(/<iframe[^>]+src=["']((?:https?:)?\/\/[^"']+)["']/i) ||
    html.match(/\bvar\s+url\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/i) ||
    html.match(/location\.(?:replace|assign)\(\s*["']((?:https?:)?\/\/[^"']+)["']\s*\)/i) ||
    html.match(/window\.location(?:\.href)?\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/i);
  let raw = frameMatch?.[1]?.trim();
  if (!raw) return null;
  if (raw.startsWith('//')) raw = `https:${raw}`;
  if (!/^https?:\/\//i.test(raw)) return null;
  if (/vimeos\.net\/embed-/i.test(raw)) {
    return raw.split('?')[0];
  }
  return raw;
}

export function rewriteLaMovieEmbedHtml(html: string, sourceUrl: string): string {
  let origin = 'https://vimeos.net';
  try {
    origin = new URL(sourceUrl).origin;
  } catch {
    origin = 'https://vimeos.net';
  }

  let cleaned = html
    // Remove anti-sandbox blocker scripts ("SANDBOX DETECTADO")
    .replace(/<script\b[^>]*>[\s\S]*?(?:voeSandboxBlocked|SANDBOX DETECTADO)[\s\S]*?<\/script>/gi, '')
    // Remove devtools-blocking scripts & popunder/ad-redirect scripts (including Dacify lockoutphotons/pop.js)
    .replace(/<script\b[^>]*disable-devtool[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*src=["'][^"']*(?:\/js\/pop\.js|popunder|lockoutphotons|acscdn|doubleclick|googlesyndication|adserver)[^"']*["'][^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?(?:lockoutphotons|window\.open\s*\(|popunder)[\s\S]*?<\/script>/gi, '')
    // Strip meta CSP frame-ancestors & meta refresh ad redirects
    .replace(/<meta[^>]+http-equiv=["']?(?:Content-Security-Policy|refresh)["']?[^>]*>/gi, '');

  const headInject =
    `<base href="${origin}/">` +
    `<style>html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;background:#000!important;overflow:hidden!important;}body>div:first-of-type,#vplayer{width:100%!important;height:100%!important;}</style>` +
    `<script>(function(){try{window.open=function(){return null;};Object.defineProperty(window,'open',{value:function(){return null;},configurable:true});}catch(_){}})();window.addEventListener('keydown',function(e){if(e.key==='Escape'||e.key==='BrowserBack'){try{window.parent.postMessage({type:'skyline-browser-escape'},'*');}catch(_){}}},true);</script>`;

  if (/<head[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head([^>]*)>/i, `<head$1>${headInject}`);
  } else {
    cleaned = `<!doctype html><html><head>${headInject}</head><body>${cleaned}</body></html>`;
  }
  return cleaned;
}

export function unpackDeanEdwardsPacker(packedCode: string): string {
  // Matches eval(function(p,a,c,k,e,d)...}('payload', radix, count, 'words'.split('|')...))
  const match = packedCode.match(
    /eval\(\s*function\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)\s*\{[\s\S]*?\}\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*(['"])\|\7\s*\)/i
  );
  if (!match) return '';
  let p = match[2]
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
  const a = Number(match[3]) || 36;
  let c = Number(match[4]) || 0;
  const k = match[6].split('|');

  const encodeBase = (num: number): string => {
    const prefix = num < a ? '' : encodeBase(Math.floor(num / a));
    const rem = num % a;
    const ch = rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
    return prefix + ch;
  };

  const dict: Record<string, string> = {};
  while (c--) {
    const key = encodeBase(c);
    dict[key] = k[c] || key;
  }
  return p.replace(/\b\w+\b/g, (word) => dict[word] ?? word);
}

export function extractDirectStreamFromVimeosHtml(
  html: string
): { streamUrl: string; kind: 'hls' | 'mp4' } | null {
  const candidates: string[] = [html];
  const packedRe = /eval\(\s*function\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)[\s\S]*?\.split\([^)]+\)[^)]*\)\s*\)/gi;
  let pm: RegExpExecArray | null;
  while ((pm = packedRe.exec(html)) !== null) {
    const unpacked = unpackDeanEdwardsPacker(pm[0]);
    if (unpacked) candidates.push(unpacked);
  }

  for (const text of candidates) {
    const hlsMatch =
      text.match(/(?:file|src|url|hls)\s*[:=]\s*["'](https?:\/\/[^"'\s]+\.m3u8(?:\?[^"'\s]*)?)["']/i) ||
      text.match(/["'](https?:\/\/[^"'\s<>]+\/master\.m3u8(?:\?[^"'\s<>]*)?)["']/i) ||
      text.match(/["'](https?:\/\/[^"'\s<>]+\.m3u8(?:\?[^"'\s<>]*)?)["']/i);
    if (hlsMatch?.[1]) {
      return { streamUrl: hlsMatch[1].replace(/\\\//g, '/'), kind: 'hls' };
    }
  }

  for (const text of candidates) {
    const mp4Match =
      text.match(/(?:file|src|url)\s*[:=]\s*["'](https?:\/\/[^"'\s]+\.mp4(?:\?[^"'\s]*)?)["']/i) ||
      text.match(/["'](https?:\/\/[^"'\s<>]+\.mp4(?:\?[^"'\s<>]*)?)["']/i);
    if (mp4Match?.[1]) {
      return { streamUrl: mp4Match[1].replace(/\\\//g, '/'), kind: 'mp4' };
    }
  }

  return null;
}

export function compareMediaAlphaNumStart(aTitle: string, bTitle: string): number {
  const stripLead = (s: string) =>
    String(s || '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^[^a-zA-Z0-9]+/, '');
  const aClean = stripLead(aTitle);
  const bClean = stripLead(bTitle);
  const bucket = (s: string) => {
    const ch = s.charAt(0);
    if (!ch) return 2;
    if (/[0-9]/.test(ch)) return 0;
    if (/[a-zA-Z]/.test(ch)) return 1;
    return 2;
  };
  const ba = bucket(aClean);
  const bb = bucket(bClean);
  if (ba !== bb) return ba - bb;
  return aClean.localeCompare(bClean, 'en', { numeric: true, sensitivity: 'base' });
}

export function formatCleanMediaTitle(
  rawTitle: string,
  explicitYear?: string
): { title: string; year: string } {
  let text = String(rawTitle || '').trim();
  const explicit = String(explicitYear || '').match(/\b(19\d{2}|20\d{2})\b/)?.[1] || '';

  // Extract year from parenthetical/bracketed or trailing year token before stripping
  const yearMatch =
    text.match(/\(\s*((?:19|20)\d{2})\s*\)/) ||
    text.match(/\[\s*((?:19|20)\d{2})\s*\]/) ||
    text.match(/\s+((?:19|20)\d{2})(?:\s|$|[-–|(\[])/);
  const extractedYear = explicit || yearMatch?.[1] || '';

  // Remove bracketed/parenthetical rip, encoder, quality, language, edition, or standalone year tags
  text = text
    .replace(
      /\([^)]*(?:\b(?:rip(?:ped)?|by|hd|full\s*hd|4k|uhd|1080p|720p|480p|2160p|bluray|blu-ray|bdrip|brrip|web-?dl|webrip|cam|hdcam|ts|hdts|telesync|dvd|dvdrip|latino|español|espanol|castellano|sub|subtitulada|dual|audio|english|x264|x265|hevc|extended|unrated|remaster(?:ed)?|director'?s?\s*cut|theatrical)\b|(?:19|20)\d{2})[^)]*\)/gi,
      ' '
    )
    .replace(
      /\([^)]*\b(?:rip(?:ped)?|by|hd|4k|1080p|720p|480p|bluray|bdrip|web|cam|ts|dvd|latino|español|castellano|sub|dual|x264|x265|hevc)\b[^)]*$/gi,
      ' '
    )
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\[[^\]]*$/g, ' ')
    .replace(
      /\b(?:rip(?:ped)?\s*by\b.*|1080p|720p|480p|2160p|4k|uhd|hdr10?|hdrip|bdrip|brrip|bluray|blu-ray|web-?dl|webrip|dvdrip|hdcam|camrip|telesync|x264|x265|h\.?264|h\.?265|hevc|aac|ac3|latino|castellano|subtitulada|dual\s+audio)\b.*$/gi,
      ' '
    )
    // Strip trailing release year (preserving leading years like "1917" or "2001: A Space Odyssey")
    .replace(/\s+(?:19|20)\d{2}\s*$/g, ' ')
    .replace(/\s*:\s*/g, ': ')
    .replace(/\s+[-–|/:]+\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    title: text || String(rawTitle || '').trim(),
    year: extractedYear,
  };
}

export function filterAndPaginateLaMovieCatalog(
  items: LaMovieMediaItem[],
  options: {
    letter?: string;
    genre?: string;
    q?: string;
    section?: string;
    sort?: string;
    page?: number;
    pageSize?: number;
  }
): {
  items: LaMovieMediaItem[];
  totalCount: number;
  totalPages: number;
  page: number;
} {
  const rawLetter = String(options.letter || 'All').trim();
  const q = String(options.q || '').trim().toLowerCase();
  const letter = q
    ? 'All'
    : rawLetter === '#'
      ? '#'
      : /^[a-z]$/i.test(rawLetter)
        ? rawLetter.toUpperCase()
        : 'All';
  const genre = q ? 'all' : String(options.genre || '').trim().toLowerCase();
  const pageSize = Math.max(1, Math.min(100, Number(options.pageSize ?? 20) || 20));

  let filtered = items.filter((item) => {
    if (letter !== 'All') {
      const first = String(item.title || '').trim().charAt(0).toUpperCase();
      if (!first) return false;
      if (letter === '#') {
        if (/[A-Z]/.test(first)) return false;
      } else if (first !== letter) {
        return false;
      }
    }
    if (genre && genre !== 'all') {
      const hasGenre = item.genres.some((g) => g.toLowerCase().includes(genre));
      if (!hasGenre) return false;
    }
    if (q) {
      if (scoreMediaSearchRelevance(item, q) <= 0) return false;
    }
    return true;
  });

  if (q) {
    filtered = [...filtered].sort((a, b) => {
      const diff = scoreMediaSearchRelevance(b, q) - scoreMediaSearchRelevance(a, q);
      if (diff !== 0) return diff;
      return compareMediaAlphaNumStart(a.title, b.title);
    });
  } else if (letter !== 'All' || options.sort === 'alpha' || options.section === 'all') {
    filtered = [...filtered].sort((a, b) => compareMediaAlphaNumStart(a.title, b.title));
  }

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const requestedPage = Math.max(1, Number(options.page ?? 1) || 1);
  const safePage = Math.min(requestedPage, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    totalCount,
    totalPages,
    page: safePage,
  };
}

