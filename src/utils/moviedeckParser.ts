import type { LaMovieMediaItem } from '../types/skyline';
import { compareMediaAlphaNumStart } from './lamovieParser';

export const MOVIEDECK_ORIGIN = 'https://watched.cx';
export const MOVIEDECK_TMDB_API_BASE = 'https://api.themoviedb.org/3';
export const MOVIEDECK_TMDB_API_KEY = '4803cc94c4172a32fc2851dda48d254f';
export const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w500';
export const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w780';
export const MOVIEDECK_TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/original';

export const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Acción',
  12: 'Aventura',
  16: 'Animación',
  35: 'Comedia',
  80: 'Crimen',
  99: 'Documental',
  18: 'Drama',
  10751: 'Familia',
  14: 'Fantasía',
  36: 'Historia',
  27: 'Terror',
  10402: 'Música',
  9648: 'Misterio',
  10749: 'Romance',
  878: 'Ciencia Ficción',
  10770: 'Película de TV',
  53: 'Suspense',
  10752: 'Bélica',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'Noticias',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

const GENRE_NAME_TO_TMDB_MOVIE_ID: Record<string, number> = {
  'acción': 28,
  action: 28,
  aventura: 12,
  adventure: 12,
  'animación': 16,
  anime: 16,
  comedia: 35,
  comedy: 35,
  crimen: 80,
  crime: 80,
  documental: 99,
  documentary: 99,
  drama: 18,
  familia: 10751,
  family: 10751,
  'fantasía': 14,
  fantasy: 14,
  historia: 36,
  history: 36,
  terror: 27,
  horror: 27,
  'música': 10402,
  music: 10402,
  misterio: 9648,
  mystery: 9648,
  romance: 10749,
  'ciencia ficción': 878,
  'sci-fi': 878,
  suspenso: 53,
  suspense: 53,
  thriller: 53,
  'bélica': 10752,
  war: 10752,
  western: 37,
};

const GENRE_NAME_TO_TMDB_TV_ID: Record<string, number> = {
  'acción': 10759,
  action: 10759,
  aventura: 10759,
  adventure: 10759,
  'animación': 16,
  anime: 16,
  comedia: 35,
  comedy: 35,
  crimen: 80,
  crime: 80,
  documental: 99,
  drama: 18,
  familia: 10751,
  'fantasía': 10765,
  'ciencia ficción': 10765,
  'sci-fi': 10765,
  kids: 10762,
  misterio: 9648,
  romance: 10749,
  suspenso: 9648,
  suspense: 9648,
  'bélica': 10768,
  western: 37,
};

export function resolveMovieDeckTmdbGenreId(
  genreStr: string | undefined,
  mediaType: 'movies' | 'tvshows'
): number | undefined {
  const clean = String(genreStr || '').trim().toLowerCase();
  if (!clean || clean === 'all' || clean === 'todo') return undefined;
  const map = mediaType === 'tvshows' ? GENRE_NAME_TO_TMDB_TV_ID : GENRE_NAME_TO_TMDB_MOVIE_ID;
  if (map[clean]) return map[clean];
  for (const [k, v] of Object.entries(map)) {
    if (clean.includes(k) || k.includes(clean)) return v;
  }
  return undefined;
}

export function buildMovieDeckEmbedCandidates(
  _tmdbId: number,
  _mediaType: 'movies' | 'tvshows',
  _season = 1,
  _episode = 1
): Array<{ url: string; server: string; quality: string; language: string }> {
  return [];
}

export function cleanMediaGenres(rawGenres: Array<string | null | undefined>, maxCount = 3): string[] {
  if (!Array.isArray(rawGenres)) return [];
  const out: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawGenres) {
    const cleanedRaw = String(raw || '')
      .replace(/&amp;/gi, '&')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\.?\/(?:genero|genre|tag|category|categoria|peliculas|series)(?:[-_/a-z0-9%]*)?/gi, ' ')
      .replace(/\.?\/[a-z0-9._/%-]+/gi, ' ')
      .replace(/\bgenero[-\s_]*(?:de[-\s_]*la[-\s_]*)?[a-z0-9-]*\b/gi, ' ');

    const pieces = cleanedRaw
      .split(/[,;|•]+|\s+\/\s+/)
      .map((part) =>
        part
          .replace(/^[^a-zA-Z0-9À-ÿ]+|[^a-zA-Z0-9À-ÿ]+$/g, '')
          .replace(/[.]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter(
        (part) =>
          part.length >= 2 &&
          !/^(?:genero|genre|http|www|html|php|slug|de la)$/i.test(part)
      );

    for (const piece of pieces) {
      const key = piece
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(piece);
      if (out.length >= maxCount) return out;
    }
  }
  return out;
}

export function splitMediaTitleLines(rawTitle: string): { mainLine: string; subLine: string } {
  const title = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!title) return { mainLine: '', subLine: '' };

  const colonIdx = title.search(/\s*[:—–]\s+|\s+-\s+/);
  if (colonIdx > 3 && colonIdx < title.length - 4) {
    const m = title.slice(colonIdx).match(/^(\s*[:—–-]\s+)(.+)$/);
    if (m) {
      return {
        mainLine: title.slice(0, colonIdx).trim(),
        subLine: m[2].trim(),
      };
    }
  }

  if (title.length > 20) {
    const connectorMatch = title.match(/^(.{6,28}?)\s+((?:and the|y el|y la|y los|y las|of the|del|de la|in the|en el|vs\.?)\s+.{5,})$/i);
    if (connectorMatch) {
      return {
        mainLine: connectorMatch[1].trim(),
        subLine: connectorMatch[2].trim(),
      };
    }

    const words = title.split(' ');
    if (words.length >= 4) {
      let bestSplit = Math.ceil(words.length / 2);
      let bestDiff = Infinity;
      const halfLen = title.length * 0.45;
      let acc = 0;
      for (let i = 1; i < words.length; i++) {
        acc += words[i - 1].length + 1;
        const diff = Math.abs(acc - halfLen);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSplit = i;
        }
      }
      return {
        mainLine: words.slice(0, bestSplit).join(' '),
        subLine: words.slice(bestSplit).join(' '),
      };
    }
  }

  return { mainLine: title, subLine: '' };
}

export interface RawTmdbMediaItem {
  id?: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  genres?: Array<{ id?: number; name?: string }>;
  runtime?: number;
  episode_run_time?: number[];
}

function buildTmdbImgUrl(rel?: string | null, isBackdrop = false): { raw: string; proxied: string } {
  const clean = String(rel || '').trim();
  if (!clean) return { raw: '', proxied: '' };
  const raw = /^https?:\/\//i.test(clean)
    ? clean
    : `${isBackdrop ? TMDB_BACKDROP_BASE : TMDB_POSTER_BASE}${clean.startsWith('/') ? '' : '/'}${clean}`;
  return {
    raw,
    proxied: `/api/feeds/image?url=${encodeURIComponent(raw)}`,
  };
}

export function normalizeSearchCompact(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function normalizeSearchSpaced(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreMediaSearchRelevance(
  item: Pick<LaMovieMediaItem, 'title' | 'overview' | 'genres'>,
  rawQuery: string
): number {
  const qCompact = normalizeSearchCompact(rawQuery);
  const qSpaced = normalizeSearchSpaced(rawQuery);
  if (!qCompact && !qSpaced) return 1;

  const qTokens = qSpaced.split(' ').filter((w) => w.length >= 1);
  const tCompact = normalizeSearchCompact(item.title);
  const tSpaced = normalizeSearchSpaced(item.title);
  const tWords = tSpaced ? tSpaced.split(' ') : [];

  let score = 0;

  if (qCompact && tCompact === qCompact) {
    score = 1200;
  } else if ((qCompact && tCompact.startsWith(qCompact)) || (qSpaced && tSpaced.startsWith(qSpaced))) {
    score = 850;
  } else if (
    qSpaced &&
    new RegExp(`(?:^|\\s)${qSpaced.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`).test(tSpaced)
  ) {
    score = 720;
  } else if (qSpaced && tSpaced.includes(qSpaced)) {
    score = 540;
  } else if (qCompact && tCompact.includes(qCompact)) {
    score = 460;
  } else if (
    qTokens.length > 0 &&
    qTokens.every((tok) => tWords.some((tw) => tw.startsWith(tok)) || tCompact.includes(tok))
  ) {
    score = 340;
  } else if (qTokens.length > 1) {
    const matched = qTokens.filter((tok) => tWords.some((tw) => tw.includes(tok)) || tCompact.includes(tok)).length;
    if (matched >= Math.ceil(qTokens.length * 0.6)) {
      score = 150 + matched * 20;
    }
  }

  if (score === 0) {
    const oCompact = normalizeSearchCompact(item.overview || '');
    const oSpaced = normalizeSearchSpaced(item.overview || '');
    const gSpaced = normalizeSearchSpaced((item.genres || []).join(' '));
    if (qCompact && oCompact.includes(qCompact)) {
      score = 45;
    } else if (qTokens.length > 0 && qTokens.every((tok) => oSpaced.includes(tok) || gSpaced.includes(tok))) {
      score = 25;
    }
  }

  if (score > 0 && qCompact && tCompact.length > qCompact.length) {
    score += Math.max(0, 30 - Math.min(30, tCompact.length - qCompact.length));
  }

  return score;
}

export function filterAndRankMediaByQuery(
  items: LaMovieMediaItem[],
  query: string
): LaMovieMediaItem[] {
  const cleanQ = String(query || '').trim();
  if (!cleanQ) return items;

  const scored: Array<{ item: LaMovieMediaItem; score: number }> = [];
  for (const item of items) {
    const s = scoreMediaSearchRelevance(item, cleanQ);
    if (s > 0) {
      scored.push({ item, score: s });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return compareMediaAlphaNumStart(a.item.title, b.item.title);
  });

  return scored.map((entry) => entry.item);
}

export function parseMovieDeckTmdbItems(
  posts: RawTmdbMediaItem[],
  fallbackType: 'movies' | 'tvshows' = 'movies'
): LaMovieMediaItem[] {
  if (!Array.isArray(posts)) return [];
  const out: LaMovieMediaItem[] = [];
  for (const post of posts) {
    if (post?.media_type === 'person') continue;
    const rawId = Number(post?.id || 0);
    const title = String(post?.title || post?.name || post?.original_title || post?.original_name || '').trim();
    if (!title || !rawId) continue;

    const mediaType: 'movies' | 'tvshows' =
      post.media_type === 'tv' || (!post.title && Boolean(post.name)) || fallbackType === 'tvshows'
        ? 'tvshows'
        : 'movies';

    const poster = buildTmdbImgUrl(post.poster_path, false);
    const backdrop = buildTmdbImgUrl(post.backdrop_path || post.poster_path, true);
    const yearMatch =
      String(post.release_date || post.first_air_date || '').match(/\b(19|20)\d{2}\b/) ||
      title.match(/\b(19|20)\d{2}\b/);

    const mappedGenres: string[] = Array.isArray(post.genres) && post.genres.length > 0
      ? post.genres.map((g) => String(g?.name || '').trim())
      : Array.isArray(post.genre_ids)
        ? post.genre_ids.map((id) => TMDB_GENRE_MAP[id] || '')
        : [];
    const genres = cleanMediaGenres(mappedGenres, 3);

    const runtimeVal =
      Number(post.runtime || 0) ||
      (Array.isArray(post.episode_run_time) && post.episode_run_time.length > 0
        ? Number(post.episode_run_time[0] || 0)
        : 0);

    out.push({
      id: `watched-${mediaType}-${rawId}`,
      postId: rawId,
      slug: String(rawId),
      mediaType,
      sourceProvider: 'watched',
      sourceLabel: 'Watched.cx',
      sourceLabels: ['Watched.cx'],
      title,
      overview:
        String(post.overview || '').trim() ||
        `${title} streaming in HD.`,
      posterUrl: poster.proxied || '/src/assets/images/cover_crimson_odyssey_1795374633248.jpg',
      backdropUrl:
        backdrop.proxied ||
        poster.proxied ||
        '/src/assets/images/cover_azure_horizon_1795374632225.jpg',
      rawPosterUrl: poster.raw,
      rawBackdropUrl: backdrop.raw,
      rating:
        post.vote_average !== undefined && post.vote_average !== null && Number(post.vote_average) > 0
          ? Number(post.vote_average).toFixed(1)
          : undefined,
      runtime: runtimeVal > 0 ? `${Math.round(runtimeVal)} min` : undefined,
      genres: genres.length > 0 ? genres : [mediaType === 'tvshows' ? 'Series' : 'Movies'],
      year: yearMatch?.[0],
      pageUrl: `${MOVIEDECK_ORIGIN}/browse/${mediaType === 'tvshows' ? 'tv' : 'movie'}/${rawId}`,
    });
  }
  return out;
}
