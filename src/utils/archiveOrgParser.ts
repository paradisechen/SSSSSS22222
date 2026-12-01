import type { ApkpGameSummary } from '../types/skyline';

export const ARCHIVE_GAMECUBE_URL = 'https://archive.org/download/ultimate-rom-collection/Game%20cube/';
export const ARCHIVE_PSP_URL = 'https://archive.org/download/ultimate-rom-collection/PSP/';

const ROM_EXT_RE = /\.(rvz|iso|cso|chd|gcz|wbfs|zip|7z)$/i;

export function cleanArchiveRomTitle(rawName: string): string {
  let decoded = rawName;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    decoded = rawName;
  }
  return decoded
    .replace(ROM_EXT_RE, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*\((?:USA|US|Europe|EU|Japan|JP|UK|AU|World|En|Fr|De|Es|It|Pt|Nl|Ko|Zh|Rev\s*[\dA-Z]+|v[\d.]+|Proto|Beta|Demo|Kiosk|Alt|Unl|T-[A-Za-z]+)[^)]*\)/gi, '')
    .replace(/\s*\((?:Disc\s*\d+)\)/gi, (m) => ` ${m.trim()}`)
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeArchiveSearchTitle(rawTitle: string): string {
  const cleaned = cleanArchiveRomTitle(rawTitle)
    .replace(/\s*\(Disc\s*\d+\)/gi, '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
  const articleMatch = cleaned.match(/^(.+?),\s*(The|A|An)(?:\s*([:\-–].*))?$/i);
  if (articleMatch) {
    const base = articleMatch[1].trim();
    const article = articleMatch[2].trim();
    const tail = articleMatch[3] ? ` ${articleMatch[3].trim()}` : '';
    return `${article} ${base}${tail}`.replace(/\s+/g, ' ').trim();
  }
  return cleaned;
}

export function normalizeArchiveLookupKey(rawTitle: string): string {
  const moved = normalizeArchiveSearchTitle(rawTitle);
  return moved
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

export function sanitizeLibretroName(name: string): string {
  return String(name || '')
    .replace(/[&*/:`<>?\\|"]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLibretroRawUrl(repoFolder: string, relPath: string): string {
  const encodedPath = relPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://raw.githubusercontent.com/libretro-thumbnails/${repoFolder}/master/${encodedPath}`;
}

export function buildLibretroBoxartCandidates(title: string, systemLabel: 'GameCube' | 'PSP'): string[] {
  const repoFolder =
    systemLabel === 'GameCube'
      ? 'Nintendo_-_GameCube'
      : 'Sony_-_PlayStation_Portable';
  const cleanTitle = cleanArchiveRomTitle(title)
    .replace(/\s*\(Disc\s*\d+\)/gi, '')
    .trim();
  if (!cleanTitle) return [];
  const frontArticleTitle = normalizeArchiveSearchTitle(cleanTitle);
  const libBase = sanitizeLibretroName(cleanTitle);
  const libFront = sanitizeLibretroName(frontArticleTitle);
  const baseVariants = Array.from(
    new Set([
      `${libBase} (USA)`,
      `${libFront} (USA)`,
      libBase,
      libFront,
      `${libBase} (USA) (En,Fr,Es)`,
      `${libBase} (Europe)`,
      `${libFront} (Europe)`,
      `${libBase} (Japan)`,
      `${libBase.replace(/ - /g, '_ ')} (USA)`,
      `${libFront.replace(/ - /g, '_ ')} (USA)`,
    ])
  );
  const urls: string[] = [];
  for (const v of baseVariants) {
    urls.push(buildLibretroRawUrl(repoFolder, `Named_Boxarts/${v}.png`));
  }
  urls.push(buildLibretroRawUrl(repoFolder, `Named_Snaps/${libBase} (USA).png`));
  return urls;
}

export function buildArchiveCoverProxyUrl(title: string, systemLabel: 'GameCube' | 'PSP', rawFileName?: string): string {
  return `/api/apkports/archive-cover?title=${encodeURIComponent(title)}&system=${encodeURIComponent(systemLabel)}${
    rawFileName ? `&raw=${encodeURIComponent(rawFileName)}` : ''
  }`;
}

function inferArchiveGenres(title: string, systemLabel: string): string[] {
  const t = title.toLowerCase();
  const genres = new Set<string>([systemLabel]);
  if (/(pokemon|tales|final fantasy|persona|baten|kingdom hearts|skies|jeanne|crisis core|paper mario|dragon)/i.test(t)) {
    genres.add('RPG');
  }
  if (/(kart|f-zero|ridge racer|wipeout|burnout|gran turismo|need for speed|auto modellista|kirby air ride)/i.test(t)) {
    genres.add('Racing');
  }
  if (/(mario|sonic|luigi|monkey ball|ape escape|daxter|locoroco|patapon|chibi-robo|billy hatcher|donkey)/i.test(t)) {
    genres.add('Platformer');
    genres.add('Action');
  }
  if (/(zelda|metroid|star fox|okami|tomb raider|metal gear|silent hill|resident evil|god of war|prince of persia)/i.test(t)) {
    genres.add('Adventure');
    genres.add('Action');
  }
  if (/(strike|007|time splitters|socom|syphon filter|killzone|medal of honor|gun)/i.test(t)) {
    genres.add('Shooter');
  }
  if (/(strikers|tennis|golf|baseball|fifa|nba|ssx|tony hawk|hot shots|wave race|1080)/i.test(t)) {
    genres.add('Sports');
  }
  if (genres.size === 1) {
    genres.add('Action');
    genres.add('Adventure');
  }
  return Array.from(genres);
}

export function makeArchiveCoverSvgString(title: string, systemLabel: string): string {
  const safeTitle = title.replace(/[<>&"']/g, '').slice(0, 32);
  const c1 = systemLabel === 'GameCube' ? '#4C1D95' : '#0F172A';
  const c2 = systemLabel === 'GameCube' ? '#7C3AED' : '#0284C7';
  const badge = systemLabel === 'GameCube' ? 'GAMECUBE · RVZ' : 'PSP · ISO';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="ag" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="640" height="360" fill="url(#ag)"/><circle cx="530" cy="80" r="110" fill="#ffffff" opacity="0.08"/><rect x="36" y="42" width="170" height="30" rx="8" fill="#000000" opacity="0.45"/><text x="48" y="63" fill="#ffffff" font-family="system-ui,sans-serif" font-size="15" font-weight="700">${badge}</text><text x="36" y="290" fill="#ffffff" font-family="system-ui,sans-serif" font-size="28" font-weight="700">${safeTitle}</text><text x="36" y="324" fill="#E2E8F0" font-family="system-ui,sans-serif" font-size="14">Internet Archive Ultimate ROM Collection</text></svg>`;
}

export function makeArchiveCoverSvg(title: string, systemLabel: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(makeArchiveCoverSvgString(title, systemLabel))}`;
}

export function parseArchiveOrgDirectoryHtml(
  html: string,
  baseUrl: string,
  systemLabel: 'GameCube' | 'PSP'
): ApkpGameSummary[] {
  if (!html || html.length < 100) return [];
  const results: ApkpGameSummary[] = [];
  const seen = new Set<string>();
  const linkRe = /<a[^>]+href=["']([^"']+\.(?:rvz|iso|cso|chd|gcz|zip|7z))["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) !== null) {
    const rawHref = (m[1] || '').trim();
    if (!rawHref || rawHref.startsWith('?') || rawHref.startsWith('/')) continue;
    const labelText = (m[2] || '').replace(/<[^>]+>/g, ' ').trim();
    const title = cleanArchiveRomTitle(labelText || rawHref);
    if (!title || title.length < 2) continue;

    const slugSafe = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const id = `archive-${systemLabel.toLowerCase()}-${slugSafe}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const downloadUrl = rawHref.startsWith('http') ? rawHref : `${baseUrl.replace(/\/$/, '')}/${rawHref}`;
    const coverProxy = buildArchiveCoverProxyUrl(title, systemLabel, rawHref);
    const libCandidates = buildLibretroBoxartCandidates(title, systemLabel);
    results.push({
      id,
      slug: id,
      title,
      description: `${title} (${systemLabel}) — Verified ROM hosted in the Internet Archive Ultimate ROM Collection.`,
      coverUrl: coverProxy,
      rawImageUrl: libCandidates[0] || coverProxy,
      version: systemLabel === 'GameCube' ? 'GC RVZ' : 'PSP ISO',
      portType: 'official',
      categories: inferArchiveGenres(title, systemLabel),
      franchises: ['Internet Archive', systemLabel],
      pageUrl: downloadUrl,
      downloadUrl,
      sourceSite: 'archive',
      system: systemLabel,
    });
  }
  return results;
}

export const ARCHIVE_FALLBACK_CATALOG: ApkpGameSummary[] = [
  {
    id: 'archive-gamecube-animal-crossing',
    slug: 'archive-gamecube-animal-crossing',
    title: 'Animal Crossing',
    description: 'Move into a lively woodland village, decorate your home, catch bugs and fish, and build friendships in real time across the seasons.',
    coverUrl: buildArchiveCoverProxyUrl('Animal Crossing', 'GameCube'),
    rawImageUrl: buildLibretroBoxartCandidates('Animal Crossing', 'GameCube')[0] || '',
    version: 'GC RVZ',
    portType: 'official',
    categories: ['GameCube', 'Simulation', 'Adventure'],
    franchises: ['Internet Archive', 'GameCube'],
    pageUrl: `${ARCHIVE_GAMECUBE_URL}Animal%20Crossing%20%28USA%29.rvz`,
    downloadUrl: `${ARCHIVE_GAMECUBE_URL}Animal%20Crossing%20%28USA%29.rvz`,
    sourceSite: 'archive',
    system: 'GameCube',
  },
  {
    id: 'archive-gamecube-luigi-s-mansion',
    slug: 'archive-gamecube-luigi-s-mansion',
    title: "Luigi's Mansion",
    description: "Armed with the Poltergust 3000 vacuum and Game Boy Horror, Luigi explores a haunted mansion to rescue Mario from King Boo.",
    coverUrl: buildArchiveCoverProxyUrl("Luigi's Mansion", 'GameCube'),
    rawImageUrl: buildLibretroBoxartCandidates("Luigi's Mansion", 'GameCube')[0] || '',
    version: 'GC RVZ',
    portType: 'official',
    categories: ['GameCube', 'Action', 'Adventure'],
    franchises: ['Internet Archive', 'GameCube'],
    pageUrl: ARCHIVE_GAMECUBE_URL,
    downloadUrl: ARCHIVE_GAMECUBE_URL,
    sourceSite: 'archive',
    system: 'GameCube',
  },
  {
    id: 'archive-gamecube-metroid-prime',
    slug: 'archive-gamecube-metroid-prime',
    title: 'Metroid Prime',
    description: 'Explore the alien ruins of Tallon IV from Samus Aran’s visor perspective, uncovering Space Pirate experiments and ancient Chozo lore.',
    coverUrl: buildArchiveCoverProxyUrl('Metroid Prime', 'GameCube'),
    rawImageUrl: buildLibretroBoxartCandidates('Metroid Prime', 'GameCube')[0] || '',
    version: 'GC RVZ',
    portType: 'official',
    categories: ['GameCube', 'Action', 'Adventure'],
    franchises: ['Internet Archive', 'GameCube'],
    pageUrl: ARCHIVE_GAMECUBE_URL,
    downloadUrl: ARCHIVE_GAMECUBE_URL,
    sourceSite: 'archive',
    system: 'GameCube',
  },
  {
    id: 'archive-psp-ape-escape-on-the-loose',
    slug: 'archive-psp-ape-escape-on-the-loose',
    title: 'Ape Escape: On the Loose',
    description: 'Chase Specter and his mischief-making Piposaru monkeys across historical eras using wacky gadgets in this handheld remake.',
    coverUrl: buildArchiveCoverProxyUrl('Ape Escape - On the Loose', 'PSP'),
    rawImageUrl: buildLibretroBoxartCandidates('Ape Escape - On the Loose', 'PSP')[0] || '',
    version: 'PSP ISO',
    portType: 'official',
    categories: ['PSP', 'Platformer', 'Action'],
    franchises: ['Internet Archive', 'PSP'],
    pageUrl: `${ARCHIVE_PSP_URL}Ape%20Escape%20-%20On%20the%20Loose%20%28USA%29.iso`,
    downloadUrl: `${ARCHIVE_PSP_URL}Ape%20Escape%20-%20On%20the%20Loose%20%28USA%29.iso`,
    sourceSite: 'archive',
    system: 'PSP',
  },
  {
    id: 'archive-psp-crisis-core-final-fantasy-vii',
    slug: 'archive-psp-crisis-core-final-fantasy-vii',
    title: 'Crisis Core: Final Fantasy VII',
    description: 'Follow SOLDIER 1st Class Zack Fair through an action-RPG prequel to Final Fantasy VII packed with real-time combat and cinematic story.',
    coverUrl: buildArchiveCoverProxyUrl('Crisis Core - Final Fantasy VII', 'PSP'),
    rawImageUrl: buildLibretroBoxartCandidates('Crisis Core - Final Fantasy VII', 'PSP')[0] || '',
    version: 'PSP ISO',
    portType: 'official',
    categories: ['PSP', 'RPG', 'Action'],
    franchises: ['Internet Archive', 'PSP'],
    pageUrl: ARCHIVE_PSP_URL,
    downloadUrl: ARCHIVE_PSP_URL,
    sourceSite: 'archive',
    system: 'PSP',
  },
];
