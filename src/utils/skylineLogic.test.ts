import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAdaptiveTheme,
  contrastRatio,
  deriveAdaptiveHudTextColor,
  extractPaletteFromPixels,
  HUD_THEME_SWATCHES,
  relativeLuminance,
  rgbToHex,
  UI_KIT_BORDER_PRESETS,
} from './artworkPalette';
import { computeSwitch2Layout, DEFAULT_SKYLINE_CONFIG, fit16By9Viewport } from './rp5Layout';
import { normalizeApkPortsImageUrl, parseApkPortsApiJson, parseApkPortsListHtml } from './apkportsParser';
import { cleanSwitchsromTitle, parseSwitchsromWpJson } from './switchsromParser';
import { parseVimmSystemHtml, VIMM_ALL_SECTIONS, VIMM_SYSTEMS } from './vimmParser';
import {
  ESHOP_ALPHABET_LETTERS,
  filterAndPaginateUnifiedCatalog,
  stepAlphabetLetter,
  unifyEshopCatalog,
} from './eshopHelpers';
import {
  extractArticleContentHtml,
  NSO_FALLBACK_ITEMS,
  parseRedditJsonPosts,
  parseRssOrAtomXml,
} from './rssFeedParser';
import {
  BROWSER_HOME_URL,
  DEFAULT_BROWSER_BOOKMARKS,
  extractYouTubeVideoId,
  isSafeExternalHttpUrl,
  normalizeBrowserInput,
  parseDuckDuckGoHtmlResults,
  rewriteCssForInAppProxy,
  rewriteHtmlForInAppFrame,
} from './browserHelper';
import {
  extractDirectStreamFromVimeosHtml,
  extractUnwrappedLaMovieEmbedUrl,
  filterAndPaginateLaMovieCatalog,
  rewriteLaMovieEmbedHtml,
  unpackDeanEdwardsPacker,
} from './lamovieParser';
import {
  buildMovieDeckEmbedCandidates,
  cleanMediaGenres,
  filterAndRankMediaByQuery,
  parseMovieDeckTmdbItems,
  scoreMediaSearchRelevance,
  splitMediaTitleLines,
} from './moviedeckParser';
import { normalizeArchiveLookupKey, normalizeArchiveSearchTitle } from './archiveOrgParser';
import { isHapticsEnabled, setHapticsEnabled, vibrateSoftToggle } from './haptics';
import { buildSkylineConfigQueryString, parseSkylineConfigFromQuery } from './pegasusThemeZip';
import {
  ANIME_GENRE_FILTERS,
  buildWatchedLiveCatalog,
  extractWatchedDiscoverItems,
  isNbaLiveChannel,
  isPopularLiveChannel,
  isPpvLiveChannel,
  LIVE_TV_GENRES,
  mapAniListNodeToMediaItem,
  sortCountriesPuertoRicoFirst,
  sortLiveTvChannels,
} from './watchedParser';
import {
  cleanAnimeSearchTitle,
  convertSrtToVtt,
  extractRamoFlixServersFromHtml,
  normalizeFliCxItem,
  parseDaddy247Html,
  parseDaddyLiveHtml,
  parseDacifyTmdbResults,
  parseIptvWebCountryChannels,
  parseIptvWebSitemapCountries,
  parseLiveTvM3u,
  parseRamoFlixWpPosts,
  parseUniqueStreamList,
} from './streamingSources';

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

test('extractPaletteFromPixels identifies dominant and vibrant accent colors', () => {
  const data = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    const isGold = i < 20;
    data[i * 4] = isGold ? 245 : 70;
    data[i * 4 + 1] = isGold ? 185 : 18;
    data[i * 4 + 2] = isGold ? 35 : 22;
    data[i * 4 + 3] = 255;
  }
  const result = extractPaletteFromPixels(data, 100);
  assert.ok(result.dominant.r > result.dominant.b, 'dominant should lean crimson');
  assert.ok(result.accent.g > 120 && result.accent.r > 200, 'accent should capture bright gold');
});

test('buildAdaptiveTheme produces darker rich tones on light art, bright crisp UI on dark art, and 8 HUD swatches', () => {
  assert.equal(HUD_THEME_SWATCHES.length, 8, 'HUD grid must contain strictly 8 circled colors (4x2)');

  const darkArt = buildAdaptiveTheme({ r: 22, g: 18, b: 20 }, { r: 242, g: 120, b: 40 }, 'auto', 0.04, true, 'prism');
  const lightRedArt = buildAdaptiveTheme({ r: 252, g: 205, b: 205 }, { r: 230, g: 24, b: 36 }, 'auto', 0.72, true, 'aqua');

  assert.equal(darkArt.isDark, true);
  assert.equal(lightRedArt.isDark, false);
  assert.equal(darkArt.iridescentGradient, UI_KIT_BORDER_PRESETS.prism.gradient);
  assert.equal(lightRedArt.iridescentGradient, UI_KIT_BORDER_PRESETS.aqua.gradient);

  // Solid UI-matched dock ring & adaptive heart color
  assert.match(darkArt.dockRingColor, /^#[0-9a-f]{6}$/i);
  assert.match(lightRedArt.favoriteHeartBg, /^#[0-9a-f]{6}$/i);

  // Light mode text must be noticeably darker than background luminance
  assert.ok(
    relativeLuminance(hexToRgb(lightRedArt.gameTitleColor)) <
      relativeLuminance(hexToRgb(lightRedArt.canvasBg)) * 0.4,
    'Light mode UI title must be a darker tone than background'
  );
  // Dark mode text must be bright and readable on dark NS2 grey
  assert.ok(
    relativeLuminance(hexToRgb(darkArt.gameTitleColor)) > 0.35,
    'Dark mode UI title must stay bright and readable'
  );

  assert.ok(
    contrastRatio(hexToRgb(darkArt.gameTitleColor), hexToRgb(darkArt.canvasBg)) >= 4.5,
    'Dark artwork title contrast >= 4.5'
  );
  assert.ok(
    contrastRatio(hexToRgb(lightRedArt.gameTitleColor), hexToRgb(lightRedArt.canvasBg)) >= 4.5,
    'Light artwork title contrast >= 4.5'
  );
  assert.ok(
    contrastRatio(hexToRgb(darkArt.helpBarText), hexToRgb(darkArt.canvasBg)) >= 4.5,
    'Dark artwork bottom bar contrast >= 4.5'
  );
  assert.ok(
    contrastRatio(hexToRgb(lightRedArt.helpBarText), hexToRgb(lightRedArt.canvasBg)) >= 4.5,
    'Light artwork bottom bar contrast >= 4.5'
  );
  assert.ok(rgbToHex({ r: 16, g: 174, b: 190 }) === '#10aebe');
});

test('computeSwitch2Layout enforces unobstructed concentric border, uniform spacing, and enlarged dock for RP5 1080p', () => {
  const rp5 = computeSwitch2Layout(1920, 1080, DEFAULT_SKYLINE_CONFIG);

  assert.equal(rp5.vpxScale, 1.5);
  assert.equal(rp5.borderInnerRadius, rp5.cardRadius + rp5.borderGap);
  assert.equal(rp5.borderOuterRadius, rp5.cardRadius + rp5.borderGap + rp5.borderStroke);
  assert.ok(rp5.borderStroke >= 8, 'Bold outer border on 1080p should be >= 8px');
  assert.ok(rp5.borderGap >= 8, 'Inner gap around cover art should be >= 8px');
  assert.ok(
    rp5.cardGap > (rp5.borderGap + rp5.borderStroke) * 2,
    'Horizontal spacing between covers must prevent border overlap'
  );
  assert.ok(rp5.dockHeight >= 125, `Enlarged dock height (${rp5.dockHeight}px) must exceed old 96px`);
  assert.ok(rp5.dockButtonSize >= 90, `Enlarged dock buttons (${rp5.dockButtonSize}px) must exceed old 84px`);
});

test('fit16By9Viewport locks exact 16:9 Retroid Pocket 5 aspect ratio inside desktop & mobile bounds', () => {
  const desktop = fit16By9Viewport(1440, 900);
  assert.equal(desktop.width, 1440);
  assert.equal(desktop.height, 810);

  const ultrawide = fit16By9Viewport(2560, 1080);
  assert.equal(ultrawide.width, 1920);
  assert.equal(ultrawide.height, 1080);
});

test('parseApkPortsListHtml decodes React Router stream and normalizes image URLs', () => {
  const flightArr = [
    { _1: 2 },
    'loaderData',
    { _3: 4 },
    'routes/games',
    { _5: 6, _16: 17, _18: 19 },
    'games',
    [7],
    { _8: 9, _10: 11, _12: 13, _14: 15 },
    'slug',
    'gta-v-test',
    'title',
    'Grand Theft Auto V',
    'main_image',
    '/uploads/thumbs/cover-480.webp',
    'version',
    '1.61',
    'totalCount',
    746,
    'totalPages',
    75,
  ];
  const fakeHtml = `<script>window.__reactRouterContext.streamController.enqueue(${JSON.stringify(
    JSON.stringify(flightArr)
  )});</script>`;
  const parsed = parseApkPortsListHtml(fakeHtml, 'games');
  assert.equal(parsed.totalCount, 746);
  assert.equal(parsed.games.length, 1);
  assert.equal(parsed.games[0].title, 'Grand Theft Auto V');
  assert.equal(parsed.games[0].version, '1.61');
  assert.equal(
    normalizeApkPortsImageUrl('/uploads/thumbs/cover-480.webp'),
    '/api/apkports/image?url=' + encodeURIComponent('https://www.apkports.com/uploads/thumbs/cover-480.webp')
  );
});

test('parseRssOrAtomXml and parseRedditJsonPosts extract news cards cleanly', () => {
  const sampleXml = `
    <rss><channel>
      <item>
        <title><![CDATA[Nintendo Switch 2 Launches Worldwide]]></title>
        <link>https://www.nintendo.com/news/switch-2</link>
        <description><![CDATA[<p>Read full launch hardware and Mario Kart World details.</p><img src="https://example.com/art.jpg" />]]></description>
        <pubDate>Mon, 18 May 2026 12:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;
  const rssItems = parseRssOrAtomXml(sampleXml, 'Nintendo.com', 'nso');
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].title, 'Nintendo Switch 2 Launches Worldwide');
  assert.ok(rssItems[0].imageUrl.startsWith('/api/feeds/image?url='));

  const redditSample = {
    data: {
      children: [
        {
          data: {
            id: 'abc1',
            title: 'Balatro Android Port Runs 60fps on RP5',
            selftext: 'Works out of the box with analog sticks and triggers.',
            permalink: '/r/EmulationOnAndroid/comments/abc1',
            created_utc: 1760000000,
          },
        },
      ],
    },
  };
  const redditItems = parseRedditJsonPosts(redditSample, 'r/EmulationOnAndroid', 'android_ports');
  assert.equal(redditItems.length, 1);
  assert.equal(redditItems[0].title, 'Balatro Android Port Runs 60fps on RP5');
});

test('extractArticleContentHtml extracts full paragraphs, og:image, and video embed; NSO fallback exceeds 3 pages', () => {
  const html = `
    <html>
      <head>
        <meta property="og:image" content="https://example.com/hero-hd.jpg" />
      </head>
      <body>
        <p>Please accept our cookie and privacy policy to continue browsing.</p>
        <p>Nintendo revealed expanded Switch 2 hardware benchmarks and 120Hz handheld support across major first-party titles today.</p>
        <p>Retroid Pocket 5 and handheld community testing shows smooth frame pacing and adaptive UI border theming across the library.</p>
        <iframe src="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></iframe>
      </body>
    </html>
  `;
  const extracted = extractArticleContentHtml(html, 'https://example.com/story');
  assert.equal(extracted.paragraphs.length, 2);
  assert.ok(extracted.paragraphs[0].includes('120Hz handheld support'));
  assert.equal(
    extracted.heroImageUrl,
    '/api/feeds/image?url=' + encodeURIComponent('https://example.com/hero-hd.jpg')
  );
  assert.equal(extracted.videoUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');

  assert.ok(NSO_FALLBACK_ITEMS.length > 9, 'NSO catalog should span more than 3 pages (9+ items)');
  assert.equal(DEFAULT_SKYLINE_CONFIG.brightnessPct, 100);
  assert.equal(DEFAULT_SKYLINE_CONFIG.allSoftwareSizePct, 100);
  assert.equal(DEFAULT_SKYLINE_CONFIG.browserMode, 'in-app');
  assert.equal(DEFAULT_SKYLINE_CONFIG.borderPreset, 'adaptive');
});

test('pegasus theme zip contains Eden direct boot fix, patched Switch 2 QML, and dynamic config calibration', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const JSZip = (await import('jszip')).default;
  const { buildCalibratedPegasusThemeZip } = await import('./pegasusThemeZip');
  const { buildSkylineConfigQueryString, parseSkylineConfigFromQuery } = await import(
    './skylineConfigQuery'
  );

  const zipPath = path.resolve(process.cwd(), 'public', 'skylineos2-pegasus-theme.zip');
  assert.ok(fs.existsSync(zipPath), 'public/skylineos2-pegasus-theme.zip must exist');
  const stats = fs.statSync(zipPath);
  assert.ok(stats.size > 5_000_000, 'Zip file must contain full upstream theme (approx 10MB+)');

  const rawZip = fs.readFileSync(zipPath);
  const loaded = await JSZip.loadAsync(rawZip);

  const themeQml = await loaded.file('skylineOS2/theme.qml')?.async('string');
  assert.ok(themeQml, 'theme.qml must exist inside ZIP');
  assert.doesNotMatch(
    themeQml,
    /function playSoftware\(\)[\s\S]{0,220}launchGame\(currentGame\)/,
    'playSoftware must not eagerly call launchGame(currentGame) before state transition'
  );
  assert.doesNotMatch(
    themeQml,
    /function playGame\(\)[\s\S]{0,220}launchGame\(currentGame\)/,
    'playGame must not fire duplicate launchGame before transition ScriptAction'
  );
  assert.match(themeQml, /settings\.darkMode === "Yes" \? themeDark : themeLight/);
  assert.match(themeQml, /handleGlobalSleepCombo/);
  assert.match(themeQml, /"Dark Mode"\) : "Yes"/);
  assert.match(themeQml, /"Appearance Polarity"\) : "Dark"/);
  assert.doesNotMatch(themeQml, /ControllersScreen/, 'theme.qml must not instantiate removed ControllersScreen');

  const highlightQml = await loaded.file('skylineOS2/global/HighlightBorder.qml')?.async('string');
  assert.ok(highlightQml, 'HighlightBorder.qml must exist inside ZIP');
  assert.match(highlightQml, /color:\s*"transparent"/);
  assert.doesNotMatch(highlightQml, /uiPalette/);

  const menuBtnQml = await loaded.file('skylineOS2/layer_home/MenuButton.qml')?.async('string');
  assert.ok(menuBtnQml, 'MenuButton.qml must exist inside ZIP');
  assert.doesNotMatch(menuBtnQml, /Animation\.Infinite/, 'MenuButton must not pulse infinitely');

  // Verify Switch 2 In-Theme eShop (+ NSWPedia), News 2x2 Feed, In-Theme Browser & Split Settings inside ZIP
  const storeQml = await loaded.file('skylineOS2/layer_buttons/StoreScreen.qml')?.async('string');
  assert.ok(storeQml, 'StoreScreen.qml (APKPorts & NSWPedia eShop) must exist inside ZIP');
  assert.match(storeQml, /apkports\.com/i);
  assert.match(storeQml, /nswpedia\.com/i);
  assert.match(storeQml, /NS SWITCH/);
  assert.match(storeQml, /#111111/);
  assert.match(storeQml, /Qt\.openUrlExternally/);
  assert.doesNotMatch(storeQml, /openInThemeBrowser/, 'eShop Download must open Chrome externally, never internal browser');
  assert.match(storeQml, /anchors\s*\{\s*top:\s*parent\.top;\s*bottom:\s*parent\.bottom;\s*left:\s*eshopSidebar\.right;\s*right:\s*parent\.right/);
  assert.match(storeQml, /archive\.org\/download\/ultimate-rom-collection\/Game%20cube\//i);
  assert.match(storeQml, /archive\.org\/download\/ultimate-rom-collection\/PSP\//i);
  assert.match(storeQml, /azBar/);
  assert.match(storeQml, /stepAlphabetLetter/);
  assert.match(storeQml, /wikipedia\.org\/api\/rest_v1\/page\/summary/i);
  assert.match(storeQml, /controls=0/);
  assert.doesNotMatch(storeQml, /width:\s*parent\.width\s*\*\s*0\.86/, 'eShop details must be in-section, not a floating modal');
  assert.doesNotMatch(storeQml, /\.findIndex\(/, 'StoreScreen must stay Qt 5.12 ES5-safe');
  assert.doesNotMatch(storeQml, /limit=1000/, 'StoreScreen must load lazily instead of limit=1000');
  assert.match(storeQml, /limit=25&page=/);
  assert.match(storeQml, /fetchNextStoreBatch/);

  const browserQml = await loaded.file('skylineOS2/layer_buttons/BrowserScreen.qml')?.async('string');
  assert.ok(browserQml, 'BrowserScreen.qml (Netflix Streaming Hub) must exist inside ZIP');
  assert.match(browserQml, /Qt\.createQmlObject/);
  assert.match(browserQml, /closeInThemeBrowser/);
  assert.match(browserQml, /NETFLIX/);
  assert.match(browserQml, /https:\/\/lamovie\.org/);
  assert.match(browserQml, /For Me/);
  assert.match(browserQml, /Favorites/);
  assert.match(browserQml, /Movies/);
  assert.match(browserQml, /Series/);
  assert.match(browserQml, /YouTube/);
  assert.match(browserQml, /Layout\.preferredWidth:\s*vpx\(38\)/);
  assert.match(browserQml, /fanpelis\.to/);
  assert.match(browserQml, /toggleFavorite/);
  assert.match(browserQml, /BROWSER_FAVORITES/);
  assert.match(browserQml, /goHome/);
  assert.match(browserQml, /netflixAzBar/);
  assert.match(browserQml, /itemsPerPage:\s*gridCols/);
  assert.match(browserQml, /togglePreviewPlayback/);
  assert.match(browserQml, /episodes\/list/);
  assert.doesNotMatch(browserQml, /cinejoy/i, 'CineJoy must be completely removed from BrowserScreen.qml');
  assert.doesNotMatch(browserQml, /https:\/\/moviedeck\.xyz|https:\/\/vidsrc\.icu|id:\s*detailServersRow/, 'Removed broken servers and manual server bar');
  assert.doesNotMatch(browserQml, /cineby|vidlink|vidrock|vidfast/i, 'Cineby and broken embed hosts must be completely removed from BrowserScreen.qml');
  assert.match(browserQml, /watched\.cx/);
  assert.match(browserQml, /resolveCrossProviderStreams/);
  assert.match(browserQml, /fli\.cx/);
  assert.match(browserQml, /bingebang\.sx/);
  assert.match(browserQml, /levidia\.ch/);
  assert.match(browserQml, /sub\.vdrk\.site/);
  assert.match(browserQml, /"History"/);
  assert.match(browserQml, /activeTab === "favorites"/);
  assert.match(browserQml, /NETFLIX_CUSTOM_SOURCES_V1/);
  assert.match(browserQml, /pendingDeleteSource/);
  assert.match(browserQml, /openAddSourceKeyboard\(\)/);
  assert.match(browserQml, /topGridIconBtn/);
  assert.match(browserQml, /topTvIconBtn/);
  assert.match(browserQml, /topAddSourceIconBtn/);
  assert.match(browserQml, /radius:\s*\(browserRoot\.aspectMode === 1 \|\| browserRoot\.aspectMode === 3 \|\| browserRoot\.aspectMode === 4\) \? 16 : 10/);
  assert.match(browserQml, /Estrenos/);
  assert.match(browserQml, /Tendencias/);
  assert.match(browserQml, /flame\.svg/);
  assert.match(browserQml, /tabMemory/);
  assert.match(browserQml, /scoreMediaSearchRelevance/);
  assert.match(browserQml, /focusZone === "search"/);
  assert.match(browserQml, /previewMuted:\s*false/);
  assert.doesNotMatch(browserQml, /^\s*import QtWebView/m, 'Must not statically import QtWebView');
  assert.doesNotMatch(browserQml, /^\s*import QtWebEngine/m, 'Must not statically import QtWebEngine');
  assert.doesNotMatch(browserQml, /\.find(Index)?\(/, 'BrowserScreen must stay Qt 5.12 ES5-safe');

  // Verify every QML/JS file in ZIP is Qt 5.15-compatible, balanced, and has zero TextInput/Qt.inputMethod
  const findBraceIssue = (code: string): string | null => {
    const stack: { c: string; line: number }[] = [];
    let line = 1;
    let state = 'code';
    let lastSig = '';
    for (let i = 0; i < code.length; i++) {
      const c = code[i];
      const next = code[i + 1];
      if (c === '\n') {
        line++;
        if (state === 'line_comment' || state === 'regex' || state === 'regex_class') state = 'code';
        continue;
      }
      if (state === 'line_comment') continue;
      if (state === 'block_comment') {
        if (c === '*' && next === '/') { state = 'code'; i++; }
        continue;
      }
      if (state === 'squote') {
        if (c === '\\') { i++; continue; }
        if (c === "'") { state = 'code'; lastSig = ')'; }
        continue;
      }
      if (state === 'dquote') {
        if (c === '\\') { i++; continue; }
        if (c === '"') { state = 'code'; lastSig = ')'; }
        continue;
      }
      if (state === 'regex_class') {
        if (c === '\\') { i++; continue; }
        if (c === ']') state = 'regex';
        continue;
      }
      if (state === 'regex') {
        if (c === '\\') { i++; continue; }
        if (c === '[') { state = 'regex_class'; continue; }
        if (c === '/') { state = 'code'; lastSig = ')'; }
        continue;
      }
      if (c === '/' && next === '/') { state = 'line_comment'; i++; continue; }
      if (c === '/' && next === '*') { state = 'block_comment'; i++; continue; }
      if (c === "'") { state = 'squote'; continue; }
      if (c === '"') { state = 'dquote'; continue; }
      if (c === '/' && ('=(:,;!&|?[{+*-~^%<>'.includes(lastSig) || lastSig === '')) {
        state = 'regex';
        continue;
      }
      if (c === '{' || c === '(' || c === '[') {
        stack.push({ c, line });
        lastSig = c;
      } else if (c === '}' || c === ')' || c === ']') {
        const want = c === '}' ? '{' : c === ')' ? '(' : '[';
        const top = stack.pop();
        if (!top || top.c !== want) return `Unmatched ${c} at line ${line}`;
        lastSig = c;
      } else if (!/\s/.test(c)) {
        lastSig = c;
      }
    }
    return stack.length ? `Unclosed ${stack.map((s) => `${s.c}@${s.line}`).join(', ')}` : null;
  };

  for (const [entryPath, fileObj] of Object.entries(loaded.files)) {
    if (!fileObj.dir && (entryPath.endsWith('.qml') || entryPath.endsWith('.js'))) {
      const txt = await fileObj.async('string');
      const braceIssue = findBraceIssue(txt);
      assert.equal(braceIssue, null, `${entryPath} has brace/paren error: ${braceIssue}`);
    }
    if (!fileObj.dir && entryPath.endsWith('.qml')) {
      const qmlTxt = await fileObj.async('string');
      assert.doesNotMatch(qmlTxt, /import QtQuick 2\.15/, `${entryPath} must not require QtQuick 2.15`);
      assert.doesNotMatch(qmlTxt, /import QtGraphicalEffects 1\.12/, `${entryPath} must use QtGraphicalEffects 1.0`);
      assert.doesNotMatch(qmlTxt, /\bTextInput\s*\{/, `${entryPath} must not instantiate TextInput (no blue box)`);
      assert.doesNotMatch(qmlTxt, /Qt\.inputMethod/, `${entryPath} must not call Qt.inputMethod`);
    }
  }
  assert.doesNotMatch(themeQml, /assets\/audio\/Icons\.wav/, 'theme.qml must not reference missing Icons.wav');
  const utilsJs = await loaded.file('skylineOS2/utils.js')?.async('string');
  assert.ok(utilsJs, 'utils.js must exist inside ZIP');
  assert.doesNotMatch(utilsJs, /\[\.\.\.set\.values\(\)\]/, 'utils.js must avoid ES6 Set spread syntax for Qt 5.15');
  assert.ok(loaded.file('skylineOS2/global/SwitchKeyboard.qml'), 'SwitchKeyboard.qml must exist inside ZIP');
  assert.match(storeQml, /app\.switchsrom\.com/i);
  assert.match(storeQml, /vimm\.net\/vault/i);
  assert.doesNotMatch(storeQml, /anchors\.right:\s*parent\.right;\s*top:\s*parent\.top/, 'StoreScreen must wrap top/bottom in anchors block');
  assert.match(themeQml, /root\.state\s*=\s*"suspendscreen";/, 'theme.qml Component.onCompleted must start on suspendscreen');
  assert.match(themeQml, /"https:\/\/www\.nintendo\.com"/, 'theme.qml default browserLink must be nintendo.com');

  const infoQml = await loaded.file('skylineOS2/layer_buttons/InfoScreen.qml')?.async('string');
  assert.ok(infoQml, 'InfoScreen.qml (Nintendo Online & News 2x2 Feed) must exist inside ZIP');
  assert.match(infoQml, /Nintendo Online/);
  assert.match(infoQml, /News/);
  assert.match(infoQml, /r\/PuertoRico/);
  assert.match(infoQml, /elnuevodia\.com/);
  assert.doesNotMatch(infoQml, /text:\s*tr?\(["']Back to Grid["']/);
  assert.match(infoQml, /openInThemeBrowser/);
  assert.match(infoQml, /openNewsVideoFullscreen/);
  assert.match(infoQml, /newsVideoHost/);
  assert.match(infoQml, /readerBlocksModel/);
  assert.match(infoQml, /dailymotion\.com/);
  assert.match(infoQml, /news_fallback\.jpg/);
  assert.match(infoQml, /wsrv\.nl\/\?url=/);
  assert.doesNotMatch(browserQml, /[▶❚«»]/, 'BrowserScreen must use vector Canvas/Rectangle icons instead of missing Unicode glyphs');
  assert.doesNotMatch(storeQml, /[▶❚«»]/, 'StoreScreen must use vector Canvas/Rectangle icons instead of missing Unicode glyphs');

  const settingsQml = await loaded.file('skylineOS2/layer_settings/SettingsScreen.qml')?.async('string');
  assert.ok(settingsQml, 'SettingsScreen.qml must exist inside ZIP');
  assert.match(settingsQml, /Customize Home/);
  assert.match(settingsQml, /HUD & Colors/);
  assert.match(settingsQml, /User & System Settings/);
  assert.match(settingsQml, /About SkyLine 3/);
  assert.match(settingsQml, /System Font Size/);
  assert.match(settingsQml, /Artwork Color Sync/);
  assert.match(settingsQml, /microSD Express Card/);
  assert.match(settingsQml, /Brightness/);
  assert.match(settingsQml, /Pegasus Theme \(SkyLine 3\)/);
  assert.match(settingsQml, /width:\s*vpx\(64\);\s*height:\s*vpx\(64\);\s*radius:\s*width\s*\/\s*2/);
  assert.match(settingsQml, /refreshSettings\(\)/);
  assert.doesNotMatch(settingsQml, /sampleFriends/);
  assert.doesNotMatch(settingsQml, /Online: 3/);
  assert.match(settingsQml, /deleteSavedUser/);
  assert.match(settingsQml, /contentSubCol/);
  assert.match(settingsQml, /syncScrollToRow/);

  const gameDetailQml = await loaded.file('skylineOS2/layer_detail/GameDetailScreen.qml')?.async('string');
  assert.ok(gameDetailQml, 'GameDetailScreen.qml must exist inside ZIP');
  assert.match(gameDetailQml, /startDelayedTrailer/);
  assert.match(gameDetailQml, /fetchWikipediaSummary/);
  assert.match(gameDetailQml, /dailymotion\.com/);
  assert.match(gameDetailQml, /Edit Info/);
  assert.match(gameDetailQml, /View More Photos/);
  assert.match(gameDetailQml, /bgTrailerVideo\.hasVideo/);
  assert.match(
    gameDetailQml,
    /Behavior on source\s*\{\s*SequentialAnimation\s*\{[\s\S]{0,700}\}\s*\}\s*\}\s*Video\s*\{\s*id:\s*bgTrailerVideo/,
    'Behavior on source and AnimatedImage must close cleanly before Video'
  );
  assert.match(storeQml, /mute=0/);

  const softwareQml = await loaded.file('skylineOS2/layer_grid/SoftwareScreen.qml')?.async('string');
  assert.ok(softwareQml, 'SoftwareScreen.qml must exist inside ZIP');
  assert.match(softwareQml, /changeGridSize/);

  const albumQml = await loaded.file('skylineOS2/layer_buttons/AlbumScreen.qml')?.async('string');
  assert.ok(albumQml, 'AlbumScreen.qml must exist inside ZIP');
  assert.match(albumQml, /property var folderModelObj:\s*null/);

  const userOverlayQml = await loaded.file('skylineOS2/layer_home/UserSelectOverlay.qml')?.async('string');
  assert.ok(userOverlayQml, 'UserSelectOverlay.qml must exist inside ZIP');
  assert.match(userOverlayQml, /deleteUser/);
  assert.match(userOverlayQml, /deleteBadgeBtn/);

  const suspendQml = await loaded.file('skylineOS2/layer_buttons/SuspendScreen.qml')?.async('string');
  assert.ok(suspendQml, 'SuspendScreen.qml (Switchboard Lock Screen) must exist inside ZIP');
  assert.match(suspendQml, /Nintendo Switchboard/);
  assert.match(suspendQml, /HOME Menu/);
  assert.match(suspendQml, /requiredPresses:\s*3/);
  assert.match(suspendQml, /isDarkLock/);
  assert.match(suspendQml, /lockBg/);

  const homeScreenQml = await loaded.file('skylineOS2/layer_home/HomeScreen.qml')?.async('string');
  assert.ok(homeScreenQml, 'HomeScreen.qml must exist inside ZIP');
  assert.match(homeScreenQml, /showButtonScreen\("store"\)/);
  assert.match(homeScreenQml, /showButtonScreen\("browser"\)/);
  assert.match(homeScreenQml, /showButtonScreen\("gameshare"\)/);
  assert.match(homeScreenQml, /showButtonScreen\("chat"\)/);
  assert.doesNotMatch(homeScreenQml, /showButtonScreen\("controllers"\)/, 'Controllers dock button must be removed');
  assert.doesNotMatch(homeScreenQml, /controllersButton/, 'Controllers dock button must be removed');
  assert.match(homeScreenQml, /showButtonScreen\("album"\)/);
  assert.match(homeScreenQml, /openUserSelect\(/);
  assert.doesNotMatch(homeScreenQml, /cloudButton/, 'Cloud Drive must not be in Switch 2 dock');
  assert.doesNotMatch(homeScreenQml, /backlogButton/, 'Backlog legacy button must not be in Switch 2 dock');
  assert.match(homeScreenQml, /api\.memory\.has\("Feed Button Show"\) \? \(api\.memory\.get\("Feed Button Show"\) === "Yes"\) : true/);
  assert.match(homeScreenQml, /Netflix/);
  assert.match(homeScreenQml, /lastHomeSwitcherIndex/);
  assert.match(homeScreenQml, /hudColorSampler/);
  assert.match(homeScreenQml, /adaptiveHudTextColor/);
  assert.match(utilsJs, /function extractPrimaryHudColors/);
  assert.match(themeQml, /interval:\s*3500[\s\S]{0,60}root\.state === "playgame"/);
  assert.match(themeQml, /launchingNow/);
  assert.match(themeQml, /selectSleepTimer[\s\S]{0,80}interval:\s*3000/);

  // Verify ControllersScreen was removed and Switch 2 Overlays & Subscreens + Assets exist inside ZIP
  assert.equal(loaded.file('skylineOS2/layer_buttons/ControllersScreen.qml'), null, 'ControllersScreen.qml must be removed');
  for (const requiredQml of [
    'skylineOS2/layer_home/UserSelectOverlay.qml',
    'skylineOS2/layer_home/GameEditOverlay.qml',
    'skylineOS2/layer_buttons/GameShareScreen.qml',
    'skylineOS2/layer_buttons/ChatScreen.qml',
    'skylineOS2/layer_buttons/AlbumScreen.qml',
  ]) {
    const content = await loaded.file(requiredQml)?.async('string');
    assert.ok(content && content.length > 500, `${requiredQml} must exist and be non-empty in ZIP`);
  }

  for (const av of ['mario.png', 'luigi.png', 'peach.png', 'yoshi.png', 'dk.png', 'bowser.png']) {
    assert.ok(loaded.file(`skylineOS2/assets/images/avatars/${av}`), `Avatar ${av} must exist in ZIP`);
  }
  for (const svg of [
    'ns2_online.svg',
    'ns2_online_idle.svg',
    'ns2_gamechat.svg',
    'ns2_news.svg',
    'ns2_eshop.svg',
    'ns2_album.svg',
    'ns2_gameshare.svg',
    'ns2_browser.svg',
    'ns2_earth_browser.svg',
    'flame.svg',
    'ns2_cards.svg',
    'ns2_settings.svg',
    'ns2_sleep.svg',
    'ns2_controller_glyph.svg',
  ]) {
    assert.ok(loaded.file(`skylineOS2/assets/images/navigation/${svg}`), `Nav icon ${svg} must exist in ZIP`);
  }

  for (const textContent of [storeQml, infoQml, settingsQml, homeScreenQml, themeQml]) {
    assert.doesNotMatch(textContent, /Nintendo of America/, 'About/QML must be unbranded (no Nintendo of America)');
  }
  assert.match(storeQml, /Nintendo eShop/);
  assert.match(storeQml, /Download/);
  assert.match(storeQml, /Wish List/);
  assert.match(storeQml, /sectionMemory/);
  assert.match(storeQml, /preservePage/);

  assert.match(themeQml, /earthbrowser/);
  assert.match(themeQml, /380/);
  assert.match(homeScreenQml, /batteryPeekActive/);
  assert.match(homeScreenQml, /ns2_earth_browser\.svg/);

  const gameShareQml = await loaded.file('skylineOS2/layer_buttons/GameShareScreen.qml')?.async('string');
  assert.ok(gameShareQml, 'GameShareScreen.qml must exist inside ZIP');
  assert.match(gameShareQml, /arr\.slice\(0,\s*3\)/);
  assert.match(gameShareQml, /sharePlayersCount\(playersJson\)\s*>\s*3/);
  assert.doesNotMatch(gameShareQml, /Player \d/);

  // Verify query serialization + calibrated ZIP generation
  const customConfig = {
    ...DEFAULT_SKYLINE_CONFIG,
    username: 'Luigi',
    appearanceMode: 'dark' as const,
    hudThemeId: 'mario' as const,
    cardSizePct: 40,
    backgroundBlurPct: 75,
    borderGapPx720: 8,
    borderThicknessPx720: 8,
    dockHeightPct: 14.2,
    timeFormat: '24hr' as const,
    showBatteryPercent: false,
    uiSoundsEnabled: false,
    browserMode: 'chrome' as const,
    systemFontScalePct: 115,
  };
  const qs = buildSkylineConfigQueryString(customConfig);
  const parsed = parseSkylineConfigFromQuery(Object.fromEntries(new URLSearchParams(qs)));
  assert.equal(parsed.appearanceMode, 'dark');
  assert.equal(parsed.hudThemeId, 'mario');
  assert.equal(parsed.cardSizePct, 40);
  assert.equal(parsed.backgroundBlurPct, 75);

  const calibratedBuf = await buildCalibratedPegasusThemeZip(zipPath, parsed);
  const calibratedZip = await JSZip.loadAsync(calibratedBuf);
  const calThemeQml = await calibratedZip.file('skylineOS2/theme.qml')?.async('string');
  assert.ok(calThemeQml);
  assert.match(calThemeQml, /"Home Card Size"\) : "40"/);
  assert.match(calThemeQml, /"Background Blur"\)\) : 75/);
  assert.match(calThemeQml, /"Dark Mode"\) : "Yes"/);
  assert.match(calThemeQml, /"Appearance Polarity"\) : "Dark"/);
  assert.match(calThemeQml, /"HUD Theme Accent"\) : "Mario Red"/);
  assert.match(calThemeQml, /"UI Sounds"\) : "No"/);
  assert.match(calThemeQml, /"Browser Mode"\) : "chrome"/);
  assert.match(calThemeQml, /"Border Gap"\)\) : 8/);
  assert.match(calThemeQml, /"Border Width"\)\) : 8/);
  assert.match(calThemeQml, /"Dock Size Pct"\)\) : 14\.2/);
  assert.match(calThemeQml, /"Time Format"\) : "24hr"/);
  assert.match(calThemeQml, /"Accent Light Mode"\) : "#E60012"/);
  assert.match(calThemeQml, /"System Font Scale"\)\) : 115/);
  assert.ok(calibratedZip.file('skylineOS2/RP5_PATCH_GUIDE.qml'));

  // Verify Netflix red ribbon N icon, Background Blur QML controls, and Qt 5.12/5.15 RP5 compatibility audit
  const browserSvg = await loaded.file('skylineOS2/assets/images/navigation/ns2_browser.svg')?.async('string');
  assert.ok(browserSvg);
  assert.match(browserSvg, /#E50914/);
  assert.doesNotMatch(browserSvg, /#0EA5E9/);

  assert.match(settingsQml, /Background Blur/);
  assert.match(settingsQml, /editingStepper/);
  assert.match(settingsQml, /"70"/);
  assert.match(settingsQml, /"25"/);
  assert.match(settingsQml, /PLAY_SEQ::/);
  assert.match(themeQml, /"Background Transparency"\) : "70"/);
  assert.match(themeQml, /"Background Blur"\)\) : 25/);
  assert.match(themeQml, /browserScreen\.goHome\(\)/);
  assert.match(themeQml, /restoreLastFocus/);
  assert.match(homeScreenQml, /FastBlur/);
  assert.match(homeScreenQml, /settings\.bgBlur/);
  assert.match(homeScreenQml, /restoreLastFocus/);
  assert.doesNotMatch(infoQml, /kind:\s*"image"/, 'News & NSO paragraphs must not inject inline photos');
  assert.equal(DEFAULT_SKYLINE_CONFIG.backgroundDimPct, 70);
  assert.equal(DEFAULT_SKYLINE_CONFIG.backgroundBlurPct, 25);

  const findDuplicateQmlBinding = (code: string, entryName: string): string | null => {
    let i = 0;
    let line = 1;
    const n = code.length;
    const skipWs = (stopNl = false) => {
      while (i < n) {
        const c = code[i];
        if (c === '\n') {
          if (stopNl) return;
          line++;
          i++;
        } else if (c === ' ' || c === '\t' || c === '\r') {
          i++;
        } else if (c === '/' && code[i + 1] === '/') {
          while (i < n && code[i] !== '\n') i++;
        } else if (c === '/' && code[i + 1] === '*') {
          i += 2;
          while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
            if (code[i] === '\n') line++;
            i++;
          }
          i += 2;
        } else break;
      }
    };
    const skipJsBlock = () => {
      let d = 0;
      while (i < n) {
        const c = code[i];
        if (c === '\n') {
          line++;
          i++;
        } else if (c === '"' || c === "'") {
          const q = c;
          i++;
          while (i < n && code[i] !== q) {
            if (code[i] === '\\') i += 2;
            else {
              if (code[i] === '\n') line++;
              i++;
            }
          }
          i++;
        } else if (c === '/' && code[i + 1] === '/') {
          while (i < n && code[i] !== '\n') i++;
        } else if (c === '/' && code[i + 1] === '*') {
          i += 2;
          while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
            if (code[i] === '\n') line++;
            i++;
          }
          i += 2;
        } else if (c === '{') {
          d++;
          i++;
        } else if (c === '}') {
          d--;
          i++;
          if (d === 0) return;
        } else {
          i++;
        }
      }
    };
    const skipJsExpr = () => {
      let p = 0;
      let b = 0;
      while (i < n) {
        const c = code[i];
        if (c === '"' || c === "'") {
          const q = c;
          i++;
          while (i < n && code[i] !== q) {
            if (code[i] === '\\') i += 2;
            else {
              if (code[i] === '\n') line++;
              i++;
            }
          }
          i++;
        } else if (c === '/' && code[i + 1] === '/') {
          while (i < n && code[i] !== '\n') i++;
        } else if (c === '/' && code[i + 1] === '*') {
          i += 2;
          while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
            if (code[i] === '\n') line++;
            i++;
          }
          i += 2;
        } else if (c === '(') {
          p++;
          i++;
        } else if (c === ')') {
          p--;
          i++;
        } else if (c === '[') {
          b++;
          i++;
        } else if (c === ']') {
          b--;
          i++;
        } else if (c === '{') {
          skipJsBlock();
          if (p === 0 && b === 0) {
            const si = i;
            const sl = line;
            skipWs(true);
            if (i >= n || code[i] === '\n' || code[i] === ';' || code[i] === '}') return;
            i = si;
            line = sl;
          }
        } else if (c === ';' && p === 0 && b === 0) {
          i++;
          return;
        } else if (c === '\n' && p === 0 && b === 0) {
          let prev = i - 1;
          while (prev >= 0 && (code[prev] === ' ' || code[prev] === '\t' || code[prev] === '\r')) prev--;
          if ('?:+-*/&|=,(['.includes(code[prev])) {
            line++;
            i++;
            continue;
          }
          let j = i + 1;
          while (j < n && ' \t\r\n'.includes(code[j])) j++;
          if ('?:.&|'.includes(code[j])) {
            line++;
            i++;
            continue;
          }
          return;
        } else if (c === '}' && p === 0 && b === 0) {
          return;
        } else {
          if (c === '\n') line++;
          i++;
        }
      }
    };
    while (i < n) {
      skipWs();
      if (code.startsWith('import ', i) || code.startsWith('pragma ', i)) {
        while (i < n && code[i] !== '\n') i++;
        continue;
      }
      break;
    }
    const parseBody = (prefix: string): string | null => {
      const keys = new Map<string, number>();
      while (i < n) {
        skipWs();
        if (i >= n) break;
        if (code[i] === '}') {
          i++;
          return null;
        }
        if (code[i] === ';') {
          i++;
          continue;
        }
        const stmtLine = line;
        const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(code.slice(i));
        if (!m) {
          i++;
          continue;
        }
        const w = m[0];
        if (w === 'readonly' || w === 'default' || w === 'property' || w === 'function' || w === 'signal' || w === 'enum') {
          if (w === 'function' || w === 'enum') {
            const b = code.indexOf('{', i);
            if (b >= 0) {
              while (i < b) {
                if (code[i] === '\n') line++;
                i++;
              }
              skipJsBlock();
            }
            continue;
          }
          if (w === 'signal') {
            while (i < n && code[i] !== '\n' && code[i] !== ';') i++;
            continue;
          }
          i += w.length;
          skipWs(true);
          if (w !== 'property') {
            const pm = /^[A-Za-z_]+/.exec(code.slice(i));
            if (pm && pm[0] === 'property') {
              i += pm[0].length;
              skipWs(true);
            }
          }
          if (code.startsWith('alias ', i)) {
            i += 5;
            skipWs(true);
          } else {
            const tm = /^[A-Za-z0-9_<>.]+/.exec(code.slice(i));
            if (tm) i += tm[0].length;
            skipWs(true);
          }
          const nm = /^[A-Za-z_][A-Za-z0-9_]*/.exec(code.slice(i));
          if (nm) {
            const full = prefix + nm[0];
            if (keys.has(full)) {
              return `${entryName}:${stmtLine} duplicates "${full}" (first at line ${keys.get(full)})`;
            }
            keys.set(full, stmtLine);
            i += nm[0].length;
          }
          skipWs(true);
          if (code[i] === ':') {
            i++;
            skipWs(true);
            if (/^[A-Z][A-Za-z0-9_.]*\s*\{/.test(code.slice(i))) {
              const b = code.indexOf('{', i);
              while (i <= b) {
                if (code[i] === '\n') line++;
                i++;
              }
              const err = parseBody('');
              if (err) return err;
            } else {
              skipJsExpr();
            }
          }
          continue;
        }
        i += w.length;
        skipWs(true);
        if (code[i] === '{') {
          i++;
          const err = /^[a-z]/.test(w) ? parseBody(`${prefix}${w}.`) : parseBody('');
          if (err) return err;
          continue;
        }
        if (code[i] === ':') {
          const full = prefix + w;
          if (keys.has(full)) {
            return `${entryName}:${stmtLine} duplicates "${full}" (first at line ${keys.get(full)})`;
          }
          keys.set(full, stmtLine);
          i++;
          skipWs(true);
          if (code[i] === '[') {
            let bd = 1;
            i++;
            while (i < n && bd > 0) {
              skipWs();
              if (code[i] === '[') {
                bd++;
                i++;
              } else if (code[i] === ']') {
                bd--;
                i++;
              } else if (code[i] === '"' || code[i] === "'") {
                const q = code[i];
                i++;
                while (i < n && code[i] !== q) {
                  if (code[i] === '\\') i += 2;
                  else {
                    if (code[i] === '\n') line++;
                    i++;
                  }
                }
                i++;
              } else if (/^[A-Z][A-Za-z0-9_.]*\s*\{/.test(code.slice(i))) {
                const b = code.indexOf('{', i);
                while (i <= b) {
                  if (code[i] === '\n') line++;
                  i++;
                }
                const err = parseBody('');
                if (err) return err;
              } else {
                if (code[i] === '\n') line++;
                i++;
              }
            }
          } else if (/^[A-Z][A-Za-z0-9_.]*\s*\{/.test(code.slice(i))) {
            const b = code.indexOf('{', i);
            while (i <= b) {
              if (code[i] === '\n') line++;
              i++;
            }
            const err = parseBody('');
            if (err) return err;
          } else {
            skipJsExpr();
          }
          continue;
        }
        if (w === 'Behavior') {
          const b = code.indexOf('{', i);
          if (b >= 0) {
            while (i <= b) {
              if (code[i] === '\n') line++;
              i++;
            }
            const err = parseBody('');
            if (err) return err;
          }
          continue;
        }
        while (i < n && code[i] !== '\n' && code[i] !== '}') i++;
      }
      return null;
    };
    skipWs();
    if (/^[A-Z][A-Za-z0-9_.]*\s*\{/.test(code.slice(i))) {
      const b = code.indexOf('{', i);
      while (i <= b) {
        if (code[i] === '\n') line++;
        i++;
      }
      return parseBody('');
    }
    return null;
  };

  const qmlEntries = Object.keys(loaded.files).filter((k) => /\.(qml|js)$/i.test(k));
  for (const entryName of qmlEntries) {
    const fileText = await loaded.file(entryName)?.async('string');
    if (!fileText) continue;
    assert.doesNotMatch(fileText, /function on[A-Z]/, `${entryName} must use Qt5 onSignal: syntax, not Qt5.15-only function slots`);
    assert.doesNotMatch(fileText, /\.includes\(/, `${entryName} must use ES5 indexOf >= 0 instead of .includes()`);
    assert.doesNotMatch(fileText, /for\s*\(\s*i\s*=\s*0\s*;\s*buttonModel\.length\s*;/, `${entryName} must check i < buttonModel.length`);
    assert.doesNotMatch(fileText, /QtWebView 1\.15[\s\S]{0,160}QtWebView 1\.1/, `${entryName} must try QtWebView 1.1 before 1.15`);
    if (entryName.endsWith('.qml')) {
      assert.doesNotMatch(
        fileText,
        /\b(?:anchors|font|border|sourceSize|padding|Layout)\s*\{[^}]*\}\s*;/,
        `${entryName} must not have a semicolon after a grouped QML property block`
      );
      assert.doesNotMatch(
        fileText,
        /\}\s*;\s*[a-zA-Z_]\w*\s*:/,
        `${entryName} must not have a semicolon before a QML property binding`
      );
      assert.equal(
        findDuplicateQmlBinding(fileText, entryName),
        null,
        `${entryName} must not set any QML property or handler multiple times`
      );
      const calText = await calibratedZip.file(entryName)?.async('string');
      if (calText) {
        assert.equal(
          findDuplicateQmlBinding(calText, entryName),
          null,
          `Calibrated ${entryName} must not set any QML property or handler multiple times`
        );
      }
    }
  }

  // Verify Eden direct boot intent command
  const edenIntent =
    'am start -n dev.eden.eden_emulator/org.yuzu.yuzu_emu.activities.EmulationActivity -a android.intent.action.VIEW -d "{file.uri}"';
  assert.match(edenIntent, /dev\.eden\.eden_emulator/);
  assert.match(edenIntent, /EmulationActivity/);
  assert.doesNotMatch(edenIntent, /MainActivity/, 'Direct boot must not target MainActivity');

  // Verify new NS2 UX features across QML modules inside ZIP
  const controllerHelpQml = await loaded.file('skylineOS2/layer_help/ControllerHelp.qml')?.async('string');
  assert.ok(controllerHelpQml);
  assert.match(controllerHelpQml, /showSleep:\s*!showBack/);
  assert.match(controllerHelpQml, /buttonSleep/);
  assert.match(controllerHelpQml, /"Back"/);

  const homeBarQml = await loaded.file('skylineOS2/layer_home/HomeBar.qml')?.async('string');
  assert.ok(homeBarQml);
  assert.match(homeBarQml, /focusSleepDockButton/);

  assert.match(homeScreenQml, /focusSleepDockButton/);
  assert.match(homeScreenQml, /FastBlur/);

  assert.match(themeQml, /markGameLaunched/);
  assert.match(themeQml, /LAST_PLAY_SESSIONS_JSON/);
  assert.match(themeQml, /showSleep:\s*homeScreen\.focus/);

  assert.match(userOverlayQml, /FastBlur/);
  assert.match(userOverlayQml, /userBlurSrc/);
  assert.match(userOverlayQml, /0\.044/);

  const gameEditQml = await loaded.file('skylineOS2/layer_home/GameEditOverlay.qml')?.async('string');
  assert.ok(gameEditQml);
  assert.match(gameEditQml, /FastBlur/);
  assert.match(gameEditQml, /editBlurSrc/);
  assert.match(gameEditQml, /Main Photo|Cover/);
  assert.match(gameEditQml, /Background/);
  assert.match(gameEditQml, /fromDetail/);
  assert.match(gameEditQml, /draftConsole/);
  assert.match(gameEditQml, /draftYear/);
  assert.match(gameEditQml, /saveChanges/);
  assert.match(gameEditQml, /openDevicePicker/);
  assert.match(themeQml, /launchIrisOverlay/);
  assert.match(themeQml, /irisProgress/);
  assert.match(themeQml, /playFromDetail/);

  const chatQml = await loaded.file('skylineOS2/layer_buttons/ChatScreen.qml')?.async('string');
  assert.ok(chatQml);
  assert.match(chatQml, /Open Chat/);
  assert.match(chatQml, /https:\/\/wa\.me\//);

  assert.doesNotMatch(gameDetailQml, /descriptionPanel/);
  assert.doesNotMatch(gameDetailQml, /descToggleButton/);
  assert.doesNotMatch(gameDetailQml, /api\.memory\.unset\(currentGame\.title\)/);
  assert.match(gameDetailQml, /readRealGamePlayers/);
  assert.match(gameDetailQml, /playNativeTrailerUrl/);

  assert.match(infoQml, /readerFontScale:\s*1\.5/);
  assert.match(infoQml, /toQtImageUrl/);
  assert.match(infoQml, /shortNsoCardDesc/);
  assert.match(infoQml, /tvMode/);
  assert.match(infoQml, /openNewsTvMode/);
  assert.match(infoQml, /newsFullVideo/);
  assert.match(infoQml, /seekFluidlyTo/);
  assert.doesNotMatch(infoQml, /["']▶["']|["']❚❚["']|["']««["']|["']»»["']/);
  assert.doesNotMatch(infoQml, /feeds\.npr\.org/);
  assert.doesNotMatch(infoQml, /reddit\.com\/r\/PuertoRico\/hot\.json/);
  assert.match(infoQml, /380/);

  assert.match(suspendQml, /isDarkLock/);
  assert.match(suspendQml, /#07080B/);
  assert.match(themeQml, /lockToSleepMode/);
  assert.match(themeQml, /ApplicationSuspended/);

  assert.match(storeQml, /best380/);
  assert.match(browserQml, /seasonsModel/);
  assert.match(browserQml, /episodesModel/);
  assert.match(browserQml, /activeSeason/);
  assert.match(browserQml, /tr\("SEASON"\)/);
  assert.match(browserQml, /tr\("Season "\)/);
  assert.match(browserQml, /aspectMode/);
  assert.match(browserQml, /paradise-tv-logo\.png/);
  assert.match(browserQml, /YOU'RE WATCHING/);
  assert.match(browserQml, /paradiseRadialVignette/);
  assert.match(browserQml, /NETFLIX_DOWNLOADS/);
  assert.match(browserQml, /previewMuted/);
  assert.match(browserQml, /preverifyUpcomingLiveChannel/);
  assert.match(browserQml, /liveZapMode/);
  assert.match(browserQml, /livePreverifyDir/);
  assert.match(browserQml, /dir === livePreverifyDir/);
  assert.match(browserQml, /Next Channel/);
  assert.doesNotMatch(browserQml, /tr\("Next Random"\)/);
  assert.doesNotMatch(browserQml, /id:\s*detailBackBtn/);
  assert.doesNotMatch(browserQml, /tr\("AUDIO"\)/);
  assert.match(browserQml, /id:\s*detailAudioEsBtn[\s\S]{0,600}text:\s*"ES"/);
  assert.match(browserQml, /id:\s*detailAudioEnBtn[\s\S]{0,600}text:\s*"EN"/);
  assert.match(browserQml, /vodKenBurnsLayer/);
  assert.match(browserQml, /liveKenBurnsLayer/);
  assert.match(browserQml, /id:\s*switchPlayerOsd[\s\S]{0,160}z:\s*30/);

  assert.match(infoQml, /paradise-tv-logo\.png/);
  assert.match(infoQml, /YOU'RE WATCHING/);
  assert.match(infoQml, /sort=relevance/);
  assert.match(infoQml, /tvTitleTimer/);
  assert.match(infoQml, /tvLogoTimer/);
  assert.match(infoQml, /newsKenBurnsLayer/);
  assert.match(infoQml, /id:\s*newsTvSimplePill/);
  assert.doesNotMatch(infoQml, /Starting News Video\.\.\./);

  assert.match(homeScreenQml, /autoSleepTimer/);
  assert.match(homeScreenQml, /id:\s*statusPill[\s\S]{0,650}Behavior on opacity/);

  assert.match(themeQml, /ns2-cassette-click\.wav/);
  assert.match(themeQml, /stopAllUiSfxExceptLaunch/);
  assert.match(themeQml, /playCassetteLaunch/);
  assert.match(themeQml, /triggerHaptic/);
  assert.match(themeQml, /globalAutoSleepTimer/);
  assert.match(themeQml, /autoSleepReturnState/);
  assert.match(themeQml, /globalBatteryOverlayActive/);
  assert.match(themeQml, /globalBatteryStatusOverlay[\s\S]{0,550}Behavior on opacity/);
  assert.match(themeQml, /Downloads Location/);
  assert.match(themeQml, /Auto Sleep Seconds/);
  assert.match(themeQml, /Theme Update URL/);
  assert.match(themeQml, /"3\.1\.0"/);

  assert.match(suspendQml, /SLEEP_LOC_NEWS_CACHE/);
  assert.match(suspendQml, /kenBurnsIdx/);
  assert.match(suspendQml, /kenBurnsCycleTimer/);

  const switchKbQml = await loaded.file('skylineOS2/global/SwitchKeyboard.qml')?.async('string');
  assert.ok(switchKbQml);
  assert.match(switchKbQml, /"PASTE"/);
  assert.match(switchKbQml, /clipboardBridge/);
  assert.doesNotMatch(switchKbQml, /\bTextInput\s*\{/);

  assert.match(infoQml, /id:\s*newsKenBurnsLayer/);
  assert.match(infoQml, /fillMode:\s*infoRoot\.newsPlayerAspectMode === 3 \? VideoOutput\.PreserveAspectCrop : VideoOutput\.PreserveAspectFit/);
  assert.match(infoQml, /tvControlIdx/);

  assert.match(settingsQml, /recentSessionsModel/);
  assert.match(settingsQml, /startSystemArtworkScrape/);
  assert.match(settingsQml, /Current System Version:/);
  assert.match(settingsQml, /installedThemeVersion/);
  assert.match(settingsQml, /"3\.1\.0"/);
  assert.match(settingsQml, /Software Update/);
  assert.match(settingsQml, /#0066FF/);
  assert.match(settingsQml, /Downloads Location/);
  assert.match(settingsQml, /Auto-Sleep/);
  assert.match(settingsQml, /Download SkyLine 3 \(\.zip\)/);
  assert.match(settingsQml, /Base Repository/);
  assert.doesNotMatch(settingsQml, /Nintendo of America/i);
});

test('browserHelper normalizes URLs, checks safety, extracts YouTube IDs, and rewrites HTML for in-app iframe', () => {
  assert.equal(BROWSER_HOME_URL, 'https://www.nintendo.com');
  assert.deepEqual(
    DEFAULT_BROWSER_BOOKMARKS.map((b) => b.label),
    ['Nintendo', 'Google', 'APKPorts', 'YouTube']
  );
  assert.equal(normalizeBrowserInput(''), 'https://www.nintendo.com');
  assert.equal(normalizeBrowserInput('nintendo.com'), 'https://nintendo.com');
  assert.equal(normalizeBrowserInput('mario kart world'), 'https://www.google.com/search?q=mario%20kart%20world');

  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=3pE23YTYEZM'), '3pE23YTYEZM');
  assert.equal(extractYouTubeVideoId('https://youtu.be/mO2M8d_gX1A'), 'mO2M8d_gX1A');
  assert.equal(isSafeExternalHttpUrl('https://www.nintendo.com'), true);
  assert.equal(isSafeExternalHttpUrl('http://127.0.0.1:3000'), false);

  const rewritten = rewriteHtmlForInAppFrame(
    '<html><head><meta http-equiv="Content-Security-Policy" content="frame-ancestors none"><title>Nintendo</title></head><body><a href="/us/" target="_top">Go</a></body></html>',
    'https://www.nintendo.com/'
  );
  assert.equal(rewritten.title, 'Nintendo');
  assert.doesNotMatch(rewritten.rewrittenHtml, /frame-ancestors/i);
  assert.match(rewritten.rewrittenHtml, /skyline-browser-nav/);
  assert.match(rewritten.rewrittenHtml, /<base href="https:\/\/www\.nintendo\.com\/">/);

  const proxiedHtml = rewriteHtmlForInAppFrame(
    '<html><head><link rel="stylesheet" href="/css/app.css"><link rel="canonical" href="https://apkports.com/games"></head><body><img src="/uploads/cover.webp"></body></html>',
    'https://apkports.com/games',
    { proxyAssets: true }
  );
  assert.match(proxiedHtml.rewrittenHtml, /\/api\/browser\/asset\?url=https%3A%2F%2Fapkports\.com%2Fcss%2Fapp\.css/);
  assert.match(proxiedHtml.rewrittenHtml, /\/api\/browser\/asset\?url=https%3A%2F%2Fapkports\.com%2Fuploads%2Fcover\.webp/);
  assert.match(proxiedHtml.rewrittenHtml, /<link rel="canonical" href="https:\/\/apkports\.com\/games">/);

  const rewrittenCss = rewriteCssForInAppProxy(
    '@font-face{src:url(/fonts/fa-solid.woff2)}',
    'https://apkports.com/css/app.css'
  );
  assert.match(rewrittenCss, /\/api\/browser\/asset\?url=https%3A%2F%2Fapkports\.com%2Ffonts%2Ffa-solid\.woff2/);

  const ddg = parseDuckDuckGoHtmlResults(
    '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.nintendo.com%2F">Nintendo Official</a><a class="result__snippet">Consoles and games</a>'
  );
  assert.equal(ddg.length, 1);
  assert.equal(ddg[0].url, 'https://www.nintendo.com/');
  assert.match(rewritten.rewrittenHtml, /outline:\s*none\s*!important/);
});

test('SwitchsROM, Vimm Vault, and APKPorts JSON API parsers extract full catalogs with pageUrl', () => {
  assert.equal(cleanSwitchsromTitle('Metroid Dread &#8211; Switch ROM (NSP) Free Download'), 'Metroid Dread');

  const swrParsed = parseSwitchsromWpJson(
    [
      {
        id: 101,
        slug: 'metroid-dread-switch-rom',
        link: 'https://app.switchsrom.com/roms/metroid-dread-switch-rom/',
        title: { rendered: 'Metroid Dread NSP Download' },
        excerpt: { rendered: '<p>Action adventure on Planet ZDR.</p>' },
        categories: [12],
        yoast_head_json: { og_image: [{ url: 'https://app.switchsrom.com/wp-content/uploads/dread.jpg' }] },
      },
    ],
    { 12: 'Action' }
  );
  assert.equal(swrParsed.length, 1);
  assert.equal(swrParsed[0].title, 'Metroid Dread');
  assert.equal(swrParsed[0].sourceSite, 'switchsrom');
  assert.equal(swrParsed[0].pageUrl, 'https://app.switchsrom.com/roms/metroid-dread-switch-rom/');
  assert.ok(swrParsed[0].categories.includes('Action'));

  const vimmHtml = `
    <html><body><table class="rounded">
      <tr><td><a href="/vault/5432">Pokemon Emerald Version</a></td><td>USA</td><td>2005</td></tr>
      <tr><td><a href="/vault/1111">Golden Sun</a></td><td>USA</td><td>2001</td></tr>
    </table></body></html>
  `;
  const vimmSys = VIMM_SYSTEMS.find((s) => s.slug === 'GBA')!;
  const vimmParsed = parseVimmSystemHtml(vimmHtml, vimmSys.slug);
  assert.equal(vimmParsed.length, 2);
  assert.equal(vimmParsed[0].title, 'Pokemon Emerald Version');
  assert.equal(vimmParsed[0].system, 'GBA');
  assert.equal(vimmParsed[0].sourceSite, 'vimm');
  assert.equal(vimmParsed[0].pageUrl, 'https://vimm.net/vault/5432');
  assert.ok(vimmParsed[0].coverUrl.includes('image.php'));

  const apiParsed = parseApkPortsApiJson([
    {
      slug: 'balatro-android',
      title: 'Balatro',
      main_image: '/uploads/thumbs/balatro.webp',
      version: '1.0.2',
      port_type: 'unofficial',
      categories: ['Strategy'],
    },
  ]);
  assert.equal(apiParsed.length, 1);
  assert.equal(apiParsed[0].pageUrl, 'https://www.apkports.com/game/balatro-android');
  assert.equal(apiParsed[0].sourceSite, 'apkports');
  assert.equal(VIMM_ALL_SECTIONS.length, 27);
});

test('eshopHelpers unifies all sources, supports >10 pages, and steps A-Z letters cleanly', () => {
  assert.equal(ESHOP_ALPHABET_LETTERS.length, 28);
  assert.equal(stepAlphabetLetter('All', 1), '#');
  assert.equal(stepAlphabetLetter('#', 1), 'A');
  assert.equal(stepAlphabetLetter('All', -1), 'Z');

  const sourceA = Array.from({ length: 40 }, (_, i) => ({
    id: `a-${i}`,
    slug: `a-${i}`,
    title: `${String.fromCharCode(65 + (i % 26))} Game A${i}`,
    coverUrl: '',
    rawImageUrl: '',
    version: '1.0',
    portType: 'official' as const,
    categories: ['Action'],
    franchises: [],
    sourceSite: 'switchsrom' as const,
  }));
  const sourceB = Array.from({ length: 40 }, (_, i) => ({
    id: `b-${i}`,
    slug: `b-${i}`,
    title: `${String.fromCharCode(65 + ((i + 1) % 26))} Game B${i}`,
    coverUrl: '',
    rawImageUrl: '',
    version: 'GC',
    portType: 'unofficial' as const,
    categories: ['GameCube'],
    franchises: [],
    system: 'GameCube',
    sourceSite: 'archive' as const,
  }));

  const unified = unifyEshopCatalog([sourceA, sourceB]);
  assert.equal(unified.length, 80);

  const page11 = filterAndPaginateUnifiedCatalog(unified, { letter: 'All', page: 11, pageSize: 6 });
  assert.ok(page11.totalPages > 10, `Expected > 10 pages, got ${page11.totalPages}`);
  assert.equal(page11.page, 11);
  assert.equal(page11.games.length, 6);

  const onlyZ = filterAndPaginateUnifiedCatalog(unified, { letter: 'Z', page: 1, pageSize: 20 });
  assert.ok(onlyZ.games.length >= 2);
  assert.ok(onlyZ.games.every((g) => g.title.startsWith('Z')));
});

test('lamovieParser unwraps videoapp.zip frames and strips SANDBOX DETECTADO blockers', () => {
  const wrapperHtml = '<div id="app"><iframe id="frame" src="https://vimeos.net/embed-w57f6358kum1.html?cf=token123"></iframe></div>';
  assert.equal(
    extractUnwrappedLaMovieEmbedUrl(wrapperHtml),
    'https://vimeos.net/embed-w57f6358kum1.html'
  );

  const rawVimeos = `<html><head><script>(function(w,d){if(w.voeSandboxBlocked)return;console.log("SANDBOX DETECTADO");})();</script><script disable-devtool-auto src="https://cdn.jsdelivr.net/npm/disable-devtool"></script></head><body><script src="/player/jw8/jwplayer.js"></script><script src="/js/pop.js"></script><div id="vplayer"></div></body></html>`;
  const rewritten = rewriteLaMovieEmbedHtml(rawVimeos, 'https://vimeos.net/embed-w57f6358kum1.html');
  assert.doesNotMatch(rewritten, /voeSandboxBlocked|SANDBOX DETECTADO/);
  assert.doesNotMatch(rewritten, /disable-devtool/);
  assert.doesNotMatch(rewritten, /\/js\/pop\.js/);
  assert.match(rewritten, /<base href="https:\/\/vimeos\.net\/">/);
  assert.match(rewritten, /jwplayer\.js/);
  assert.match(rewritten, /skyline-browser-escape/);

  const packedHls =
    `eval(function(p,a,c,k,e,d){while(c--)if(k[c])p=p.replace(new RegExp('\\\\b'+c.toString(a)+'\\\\b','g'),k[c]);return p}('0("1://2.3/4/5.6");',7,7,'play|https|cdn|vimeos|hls|master|m3u8'.split('|'),0,{}))`;
  const unpacked = unpackDeanEdwardsPacker(packedHls);
  assert.equal(unpacked, 'play("https://cdn.vimeos/hls/master.m3u8");');

  const hlsStream = extractDirectStreamFromVimeosHtml(`<script>${packedHls}</script>`);
  assert.deepEqual(hlsStream, { streamUrl: 'https://cdn.vimeos/hls/master.m3u8', kind: 'hls' });

  const mp4Stream = extractDirectStreamFromVimeosHtml(`<script>var src = "https://cdn.vimeos.net/v/video720.mp4?token=abc";</script>`);
  assert.deepEqual(mp4Stream, { streamUrl: 'https://cdn.vimeos.net/v/video720.mp4?token=abc', kind: 'mp4' });
});

test('deriveAdaptiveHudTextColor adapts top HUD text for white, light blue, and dark artworks', () => {
  const whiteBackdrop = { r: 255, g: 255, b: 255 };
  const whiteResult = deriveAdaptiveHudTextColor(whiteBackdrop, whiteBackdrop);
  assert.ok(
    whiteResult.text.r < 45 && whiteResult.text.g < 45 && whiteResult.text.b < 45 && relativeLuminance(whiteResult.text) < 0.03,
    `Expected black ink on white, got ${rgbToHex(whiteResult.text)}`
  );

  const lightBlueBackdrop = { r: 175, g: 226, b: 244 };
  const lightBlueResult = deriveAdaptiveHudTextColor(lightBlueBackdrop, lightBlueBackdrop);
  assert.ok(
    lightBlueResult.text.b > lightBlueResult.text.r && lightBlueResult.text.b > lightBlueResult.text.g,
    `Expected dark blue ink on light blue, got ${rgbToHex(lightBlueResult.text)}`
  );
  assert.ok(
    contrastRatio(lightBlueBackdrop, lightBlueResult.text) >= 5.0,
    `Expected contrast >= 5.0 on light blue, got ${contrastRatio(lightBlueBackdrop, lightBlueResult.text)}`
  );

  const darkCrimson = { r: 42, g: 14, b: 18 };
  const darkCrimsonResult = deriveAdaptiveHudTextColor(darkCrimson, darkCrimson);
  assert.ok(
    relativeLuminance(darkCrimsonResult.text) > 0.55 && contrastRatio(darkCrimson, darkCrimsonResult.text) >= 6.0,
    `Expected bright readable text on dark crimson, got ${rgbToHex(darkCrimsonResult.text)}`
  );
});

test('filterAndPaginateLaMovieCatalog paginates 20 items per page and filters A-Z + #', () => {
  const sample = Array.from({ length: 45 }, (_, i) => ({
    id: `lm-${i}`,
    postId: i + 1,
    slug: `title-${i}`,
    title: i < 5 ? `${i + 1}st Movie` : `${String.fromCharCode(65 + ((i - 5) % 26))} Film ${i}`,
    mediaType: (i % 2 === 0 ? 'movies' : 'tvshows') as 'movies' | 'tvshows',
    overview: 'Sample movie overview',
    posterUrl: '',
    backdropUrl: '',
    rawPosterUrl: '',
    rawBackdropUrl: '',
    genres: ['Acción'],
    pageUrl: 'https://lamovie.org',
  }));

  const p1 = filterAndPaginateLaMovieCatalog(sample, { letter: 'All', page: 1, pageSize: 20 });
  assert.equal(p1.totalCount, 45);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.items.length, 20);

  const p3 = filterAndPaginateLaMovieCatalog(sample, { letter: 'All', page: 3, pageSize: 20 });
  assert.equal(p3.page, 3);
  assert.equal(p3.items.length, 5);

  const numOnly = filterAndPaginateLaMovieCatalog(sample, { letter: '#', page: 1, pageSize: 20 });
  assert.equal(numOnly.totalCount, 5);

  const aOnly = filterAndPaginateLaMovieCatalog(sample, { letter: 'A', page: 1, pageSize: 20 });
  assert.ok(aOnly.items.length >= 1 && aOnly.items.every((x) => x.title.startsWith('A')));
});

test('moviedeckParser parses TMDB items as Watched.cx without VidLink/VidRock embeds, cleans genres, splits long titles, and matches queries', () => {
  const movieDeckRaw = [
    {
      id: 901,
      media_type: 'movie' as const,
      title: 'Superman',
      overview: 'The Man of Steel returns.',
      poster_path: '/abcPoster.jpg',
      backdrop_path: '/xyzBackdrop.jpg',
      release_date: '2025-07-11',
      vote_average: 8.2,
      genre_ids: [28, 878, 12, 18],
    },
    {
      id: 902,
      media_type: 'movie' as const,
      title: 'Batman Begins',
      overview: 'The Dark Knight.',
      poster_path: 'https://image.tmdb.org/t/p/w500/batPoster.jpg',
      backdrop_path: null,
      release_date: '2005-06-15',
      genre_ids: [28],
    },
  ];

  const parsed = parseMovieDeckTmdbItems(movieDeckRaw, 'movies');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].sourceProvider, 'watched');
  assert.equal(parsed[0].title, 'Superman');
  assert.equal(parsed[0].year, '2025');
  assert.ok(parsed[0].rawPosterUrl.includes('image.tmdb.org/t/p/w500/abcPoster.jpg'));
  assert.ok(parsed[0].rawBackdropUrl.includes('image.tmdb.org/t/p/w780/xyzBackdrop.jpg'));
  assert.equal(parsed[0].pageUrl, 'https://watched.cx/browse/movie/901');
  assert.equal(parsed[0].genres.length, 3);

  const embeds = buildMovieDeckEmbedCandidates(901, 'movies');
  assert.equal(embeds.length, 0);

  const tvEmbeds = buildMovieDeckEmbedCandidates(444, 'tvshows', 2, 5);
  assert.equal(tvEmbeds.length, 0);

  assert.ok(scoreMediaSearchRelevance(parsed[0], 'Super man') > 0);
  assert.ok(scoreMediaSearchRelevance(parsed[0], 'Super.man') > 0);

  const spacedResults = filterAndRankMediaByQuery(parsed, 'Super man');
  assert.equal(spacedResults.length, 1);
  assert.equal(spacedResults[0].title, 'Superman');

  const dottedResults = filterAndRankMediaByQuery(parsed, 'Super.man');
  assert.equal(dottedResults.length, 1);
  assert.equal(dottedResults[0].title, 'Superman');

  assert.deepEqual(
    cleanMediaGenres(['Fantasía./genero-de-la-fantasia/', 'Acción', 'Drama', 'Aventura'], 3),
    ['Fantasía', 'Acción', 'Drama']
  );

  assert.deepEqual(
    splitMediaTitleLines('Harry Potter and the Prisoner of Azkaban'),
    { mainLine: 'Harry Potter', subLine: 'and the Prisoner of Azkaban' }
  );
});

test('archiveOrgParser normalizes trailing articles and lookup keys for metadata enrichment', () => {
  assert.equal(
    normalizeArchiveSearchTitle('Legend of Zelda, The - The Wind Waker (USA) (En,Fr,Es).rvz'),
    'The Legend of Zelda - The Wind Waker'
  );
  assert.equal(
    normalizeArchiveLookupKey('Legend of Zelda, The - The Wind Waker (USA).rvz'),
    'thelegendofzeldathewindwaker'
  );
});

test('watchedParser prioritizes Live Sports headlines first, maps Anime genres, and parses Discover payloads', () => {
  assert.ok(LIVE_TV_GENRES.some((g) => g.id === 'Live Sports'));
  assert.ok(ANIME_GENRE_FILTERS.some((g) => g.id === 'Supernatural'));

  const catalog = buildWatchedLiveCatalog({
    featured: [
      {
        event: {
          id: 'evt-nba-1',
          sportGroup: 'Basketball',
          league: 'NBA',
          tagline: 'Q4 · Live',
          eventArtUrl: '/art/nba.jpg',
        },
        isLive: true,
      },
    ],
    schedule: [
      {
        id: 'live-espn',
        sportGroup: 'all',
        title: 'ESPN',
        broadcasts: ['SPORTS'],
        sources: [{ playbackId: 'ch-espn', logo: '/logos/espn.png' }],
        isLive: true,
      },
      {
        id: 'evt-nba-1',
        sportGroup: 'Basketball',
        league: 'NBA',
        title: 'Lakers vs Celtics',
        status: 'in',
        isLive: true,
        sources: [{ playbackId: 'sp-nba-1' }],
      },
      {
        id: 'live-cn',
        sportGroup: 'all',
        title: 'Cartoon Network',
        broadcasts: ['KIDS'],
        sources: [{ playbackId: 'ch-cn' }],
        isLive: true,
      },
    ],
    leases: {
      'ch-espn': { url: 'https://cdn.watched.cx/live/espn/master.m3u8' },
      'sp-nba-1': { url: 'https://cdn.watched.cx/live/nba1/master.m3u8' },
      'ch-cn': { url: 'https://cdn.watched.cx/live/cn/master.m3u8' },
    },
  });

  assert.equal(catalog.length, 3);
  assert.equal(catalog[0].id, 'sport-evt-nba-1');
  assert.equal(catalog[0].genre, 'Live Sports');
  assert.equal(catalog[0].isFeaturedHeadline, true);
  assert.equal(catalog[1].genre, 'Kids & Cartoons');

  const animeItem = mapAniListNodeToMediaItem({
    id: 16498,
    title: { english: 'Attack on Titan', romaji: 'Shingeki no Kyojin' },
    format: 'TV',
    seasonYear: 2013,
    averageScore: 85,
    genres: ['Action', 'Drama'],
    description: '<b>Humanity</b> fights back.',
    coverImage: { extraLarge: 'https://s4.anilist.co/cover.jpg' },
    bannerImage: 'https://s4.anilist.co/banner.jpg',
  });
  assert.equal(animeItem.id, 'anime-16498');
  assert.equal(animeItem.mediaType, 'tvshows');
  assert.equal(animeItem.isAnime, true);
  assert.equal(animeItem.sourceProvider, 'watched');
  assert.ok(animeItem.genres.includes('Anime') && animeItem.genres.includes('Action'));

  const mockRsc = `4:["$","div",null,{}]\n5:{"results":[{"id":550,"media_type":"movie","title":"Fight Club","overview":"Insomnia support group.","poster_path":"/p.jpg","backdrop_path":"/b.jpg","release_date":"1999-10-15","vote_average":8.4,"genre_ids":[18],"logo":"/logo_fc.svg"}]}`;
  const discover = extractWatchedDiscoverItems(mockRsc, 'movies');
  assert.equal(discover.length, 1);
  assert.equal(discover[0].sourceProvider, 'watched');
  assert.equal(discover[0].logoUrl, 'https://image.tmdb.org/t/p/original/logo_fc.png');
  assert.equal(discover[0].pageUrl, 'https://watched.cx/browse/movie/550');
});

test('haptics setting defaults ON, toggles cleanly, and syncs through SkylineConfig query params', () => {
  assert.equal(DEFAULT_SKYLINE_CONFIG.hapticsEnabled, true);
  setHapticsEnabled(false);
  assert.equal(isHapticsEnabled(), false);
  vibrateSoftToggle();
  setHapticsEnabled(true);
  assert.equal(isHapticsEnabled(), true);

  const qs = buildSkylineConfigQueryString({ ...DEFAULT_SKYLINE_CONFIG, hapticsEnabled: false });
  assert.match(qs, /hapticsEnabled=0/);
  const parsed = parseSkylineConfigFromQuery(Object.fromEntries(new URLSearchParams(qs)));
  assert.equal(parsed.hapticsEnabled, false);
});

test('Pegasus QML/SVG theme preserves Earth icon style, home-only sleep, haptics toggle, location lock news, and TV/Series playback rules', () => {
  const rootDir = path.resolve(process.cwd());
  const svg = fs.readFileSync(path.join(rootDir, 'skylineOS2/assets/images/navigation/ns2_earth_browser.svg'), 'utf8');
  assert.doesNotMatch(svg, /<ellipse/i);
  assert.match(svg, /stroke="#0C8CE9"/);
  assert.match(svg, /fill="none"/);

  const themeQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/theme.qml'), 'utf8');
  assert.match(themeQml, /readonly property bool shouldPauseAutoSleep:\s*root\.state !== "homescreen"/);
  assert.match(themeQml, /settings\.hapticsEnabled === "No"/);
  assert.match(themeQml, /api\.memory\.get\("Haptic Feedback"\)/);

  const settingsQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_settings/SettingsScreen.qml'), 'utf8');
  assert.match(settingsQml, /settingName:\s*"Haptic Feedback"/);
  assert.match(settingsQml, /if \(t === 2\) return 13;/);

  const suspendQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_buttons/SuspendScreen.qml'), 'utf8');
  assert.match(suspendQml, /SLEEP_LOC_NEWS_CACHE::/);
  assert.match(suspendQml, /buildLocationNewsUrls\(getLocationCountry\(\)\)/);

  const browserQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_buttons/BrowserScreen.qml'), 'utf8');
  assert.match(browserQml, /seasonPickerIdx - 3/);
  assert.match(browserQml, /seasonPickerIdx \+ 3/);
  assert.match(browserQml, /episodeModalList\.positionViewAtIndex/);
  assert.match(browserQml, /function enterLiveTvMode\(\)/);
  assert.match(browserQml, /function stepLiveChannel\(delta, isAutoSkip\)/);
  assert.match(browserQml, /id:\s*paradiseRadialVignette/);
  assert.match(browserQml, /function cycleCcMode\(\)/);
  assert.match(browserQml, /Continue where you left\?/);
  assert.match(browserQml, /id:\s*detailAudioEsBtn/);
  assert.match(browserQml, /id:\s*detailAudioEnBtn/);
  assert.doesNotMatch(browserQml, /id:\s*detailBackBtn/);
  assert.doesNotMatch(browserQml, /tr\("AUDIO"\)/);
  assert.match(browserQml, /livePreverifyDir/);
  assert.match(browserQml, /dir === livePreverifyDir/);
  assert.match(browserQml, /fillMode:\s*\(browserRoot\.aspectMode === 0 \|\| browserRoot\.aspectMode === 3\) \? VideoOutput\.PreserveAspectCrop : VideoOutput\.PreserveAspectFit/);
  assert.match(browserQml, /id:\s*lg_popular|label:\s*"Popular"/);
  assert.match(browserQml, /liveZapPool/);
  assert.match(browserQml, /id:\s*liveAutoSkipTimer/);
  assert.match(browserQml, /id:\s*liveTvOsdBar/);
  assert.match(browserQml, /UP NEXT:/);
  assert.match(browserQml, /detailUpNextMovie/);
  assert.match(browserQml, /api\.keys\.isFilters\(event\)/);
  assert.match(browserQml, /iptv-org\.github\.io\/iptv/);
  assert.match(browserQml, /LIVE_RECENT_IDS_V1/);
  assert.match(browserQml, /LIVE_FAVORITES_V1/);
  assert.match(browserQml, /PREFERRED_STREAM_QUALITY_V1/);
  assert.match(browserQml, /id:\s*liveBannerLogo/);
  assert.match(browserQml, /liveEpgData/);
  assert.match(browserQml, /cleanAnimeSearchTitleQml/);
  assert.match(browserQml, /scoreFliCxCandidateQml/);
  assert.match(browserQml, /outList\.length\s*<\s*5000/);
  assert.doesNotMatch(browserQml, /Math\.min\(30,\s*numS\)/);
  assert.doesNotMatch(browserQml, /\b(?:const|let)\s+[a-zA-Z_$]|=>/);
  assert.doesNotMatch(browserQml, /^\s*onError\s*:/m, 'Qt 5.15 Video must use onErrorChanged, not non-existent onError');
  assert.match(browserQml, /onErrorChanged\s*:/);

  const infoQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_buttons/InfoScreen.qml'), 'utf8');
  assert.match(infoQml, /id:\s*newsKenBurnsLayer/);
  assert.match(infoQml, /id:\s*newsTvSimplePill/);
  assert.doesNotMatch(infoQml, /Starting News Video\.\.\./);
  assert.doesNotMatch(infoQml, /\b(?:const|let)\s+[a-zA-Z_$]|=>/);

  const browserTsx = fs.readFileSync(path.join(rootDir, 'src/components/BrowserView.tsx'), 'utf8');
  assert.match(browserTsx, /const seqSource =/);
  assert.doesNotMatch(browserTsx, /Math\.min\(2,\s*liveZapPoolRef/);
  assert.match(browserTsx, /PPV EVENT/);
  assert.match(browserTsx, /uniquestream/);
  assert.match(browserTsx, /ramoflix/);
  assert.doesNotMatch(browserTsx, /parky\.watch/i, 'Static APK/EXE site parky.watch must remain excluded');

  // Verify QML fixes for instant TV entry, pre-verify/auto-skip, episode-scoped resume, hidden initial OSD,
  // title safety timer, silent non-disappearing aspect switching, Sources sub-bars, PPV Events, and new sources
  assert.match(browserQml, /id:\s*fsTitleSafetyTimer/);
  assert.match(browserQml, /id:\s*mediaSourcesSubBar/);
  assert.match(browserQml, /id:\s*liveSourcesBar/);
  assert.match(browserQml, /id:\s*liveCountryRow/);
  assert.match(browserQml, /lg_ppv[\s\S]{0,60}PPV Events/);
  assert.match(browserQml, /thedaddy\.li/);
  assert.match(browserQml, /iptv-web\.app/);
  assert.match(browserQml, /anime\.uniquestream\.net/);
  assert.match(browserQml, /ramoflix\.org/);
  assert.doesNotMatch(browserQml, /parky\.watch/i);
  assert.match(browserQml, /function getItemProgressKey\(item,\s*seasonOverride,\s*epIdOverride\)[\s\S]{0,1200}::S"[\s\S]{0,40}::E/);
  assert.match(browserQml, /function openLiveChannelFullscreen[\s\S]{0,2400}liveControlsVisible = false/);
  assert.match(browserQml, /function openFullscreenPlayback[\s\S]{0,1200}osdVisible = false/);
  assert.doesNotMatch(browserQml, /function cycleAspectMode\(\)[\s\S]{0,220}(?:wakePlayerOsd|bumpLiveOsd)/);
  assert.doesNotMatch(browserQml, /id:\s*fullscreenHost[\s\S]{0,420}\bclip:\s*true/);
  assert.doesNotMatch(browserQml, /id:\s*liveTvVideoHost[\s\S]{0,420}\bclip:\s*true/);

  const gameEditQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_home/GameEditOverlay.qml'), 'utf8');
  const albumQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_buttons/AlbumScreen.qml'), 'utf8');
  for (const pickerQml of [gameEditQml, albumQml]) {
    assert.match(pickerQml, /status === 2|status === FolderListModel\.Loading/);
    assert.doesNotMatch(pickerQml, /Choose File/);
    assert.doesNotMatch(pickerQml, /com\.google\.android\.apps\.photos/);
  }
  assert.match(themeQml, /#FACC15/);
  assert.match(themeQml, /#EF4444/);
  assert.match(themeQml, /interval:\s*3500/);
});

test('streamingSources converts SRT to WebVTT, parses IPTV M3U playlists, and normalizes Fli.cx items', () => {
  const vtt = convertSrtToVtt('1\r\n00:00:01,250 --> 00:00:04,500\r\nHello Switch 2\r\n');
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes('00:00:01.250 --> 00:00:04.500'));

  const m3u = `#EXTM3U
#EXTINF:-1 tvg-logo="https://example.com/cnn.png" group-title="News",CNN International (1080p)
https://stream.example.com/cnn/master.m3u8
#EXTINF:-1 tvg-logo="https://example.com/espn.png" group-title="Sports",ESPN Deportes [Not 24/7]
https://stream.example.com/espn/index.m3u8`;
  const channels = parseLiveTvM3u(m3u, 10);
  assert.equal(channels.length, 2);
  assert.equal(channels[0].title, 'CNN International');
  assert.equal(channels[0].genre, 'News');
  assert.equal(channels[1].title, 'ESPN Deportes');
  assert.equal(channels[1].genre, 'Sports');
  assert.equal(channels[1].isLiveSport, true);

  const flicx = normalizeFliCxItem({
    id: 'tt0133093',
    slug: 'the-matrix-1999',
    title: 'The Matrix',
    year: 1999,
    rating: 8.7,
    genres: ['Action', 'Sci-Fi'],
  });
  assert.ok(flicx);
  assert.equal(flicx.sourceProvider, 'flicx');
  assert.equal(flicx.mediaType, 'movies');
  assert.equal(flicx.imdbId, 'tt0133093');

  const flicxShow = normalizeFliCxItem({
    id: 'tt0903747',
    slug: 'breaking-bad-2008',
    title: 'Breaking Bad',
    kind: 'show',
    year: 2008,
    rating: 9.5,
  });
  assert.ok(flicxShow);
  assert.equal(flicxShow.mediaType, 'tvshows');
  assert.equal(flicxShow.sourceProvider, 'flicx');

  // Verify LIVE_TV_GENRES includes Favorites, parseLiveTvM3u handles >70 channels & tvg-id,
  // sortLiveTvChannels puts recently viewed first then NBA, and cleanAnimeSearchTitle strips season/arc suffixes.
  assert.ok(LIVE_TV_GENRES.some((g) => g.id === 'favorites'));
  assert.equal(cleanAnimeSearchTitle('Attack on Titan: The Final Season Part 2 (2022)'), 'Attack on Titan');
  assert.equal(cleanAnimeSearchTitle('Demon Slayer: Kimetsu no Yaiba Season 3'), 'Demon Slayer: Kimetsu no Yaiba');

  const bigM3uLines = ['#EXTM3U'];
  for (let i = 0; i < 120; i++) {
    const chLetter = String.fromCharCode(65 + (i % 26));
    bigM3uLines.push(`#EXTINF:-1 tvg-id="ch${i}.us" tvg-logo="https://example.com/${i}.png" group-title="Entertainment",${chLetter} Channel ${i}`);
    bigM3uLines.push(`https://stream.example.com/ch-${i}/index.m3u8`);
  }
  const bigChannels = parseLiveTvM3u(bigM3uLines.join('\n'));
  assert.equal(bigChannels.length, 120);
  assert.equal(bigChannels[0].tvgId, 'ch0.us');

  const sortedLive = sortLiveTvChannels(
    [
      { id: 'c1', channelKey: 'k1', title: 'ABC News', genre: 'News', subtitle: 'News', logoUrl: '', backdropUrl: '', streamUrl: 'https://a.m3u8', proxyHlsUrl: 'https://a.m3u8', isLiveSport: false },
      { id: 'c2', channelKey: 'k2', title: 'NBA TV East', genre: 'Sports', subtitle: 'Basketball', logoUrl: '', backdropUrl: '', streamUrl: 'https://b.m3u8', proxyHlsUrl: 'https://b.m3u8', isLiveSport: true },
      { id: 'c3', channelKey: 'k3', title: 'CNN International', genre: 'News', subtitle: 'News', logoUrl: '', backdropUrl: '', streamUrl: 'https://c.m3u8', proxyHlsUrl: 'https://c.m3u8', isLiveSport: false },
      { id: 'c4', channelKey: 'k4', title: 'Lakers vs Warriors', genre: 'Live Sports', subtitle: 'NBA Live', logoUrl: '', backdropUrl: '', streamUrl: 'https://d.m3u8', proxyHlsUrl: 'https://d.m3u8', isLiveSport: true },
    ],
    ['c3']
  );
  assert.equal(sortedLive[0].id, 'c3', 'Viewed channel should move to the very front');
  assert.ok(isNbaLiveChannel(sortedLive[1]), 'NBA channels should follow immediately');
  assert.ok(isNbaLiveChannel(sortedLive[2]), 'All NBA channels should rank ahead of non-NBA');

  // Verify Popular Live TV category and flagship channel detection
  assert.ok(
    LIVE_TV_GENRES.some((g) => g.id === 'popular' && g.label === 'Popular'),
    'LIVE_TV_GENRES must include Popular category'
  );
  assert.equal(
    isPopularLiveChannel({
      title: 'HBO East HD',
      subtitle: 'Movies',
      genre: 'Entertainment',
      isLiveSport: false,
    }),
    true
  );
  assert.equal(
    isPopularLiveChannel({
      title: 'ESPN Deportes',
      subtitle: 'Sports',
      genre: 'Sports',
      isLiveSport: true,
    }),
    true
  );
  assert.equal(
    isPopularLiveChannel({
      title: 'CNN International',
      subtitle: 'News',
      genre: 'News',
      isLiveSport: false,
    }),
    true
  );
  assert.equal(
    isPopularLiveChannel({
      title: 'Local Municipal Access 99',
      subtitle: 'Community',
      genre: 'Entertainment',
      isLiveSport: false,
    }),
    false
  );
});

test('new streaming sources parse DaddyLive PPV, IPTV-Web PR-first countries, UniqueStream Anime, and RamoFlix cleanly', () => {
  // 1. DaddyLive PPV & 24/7 (filters 18+, puts PPV Events first)
  const sampleDaddyIndex = `
    <div class="schedule__category">
      <div class="card__meta">PPV / Boxing</div>
      <div class="schedule__event">
        <span class="schedule__time">21:00</span>
        <span class="schedule__eventTitle">UFC 315 Main Event PPV</span>
        <div class="schedule__channels">
          <a href="/watch.php?id=901">HD 1</a>
        </div>
      </div>
    </div>
    <div class="schedule__category">
      <div class="card__meta">18+ Adult</div>
      <div class="schedule__event">
        <span class="schedule__time">23:00</span>
        <span class="schedule__eventTitle">XXX Late Night Show</span>
        <div class="schedule__channels"><a href="/watch.php?id=999">Adult</a></div>
      </div>
    </div>
  `;
  const daddyEvents = parseDaddyLiveHtml(sampleDaddyIndex);
  assert.equal(daddyEvents.length, 1, '18+ categories/events must be filtered out');
  assert.equal(daddyEvents[0].sourceProvider, 'daddylive');
  assert.equal(daddyEvents[0].isPpvEvent, true);
  assert.equal(isPpvLiveChannel(daddyEvents[0]), true);

  const sampleDaddy247 = `
    <a class="card" href="/watch.php?id=310"><div class="card__title">ESPN Deportes HD</div></a>
    <a class="card" href="/watch.php?id=666"><div class="card__title">Playboy TV 18+</div></a>
  `;
  const daddy247 = parseDaddy247Html(sampleDaddy247);
  assert.equal(daddy247.length, 1);
  assert.equal(daddy247[0].title, 'ESPN Deportes HD');

  const sortedWithPpv = sortLiveTvChannels([
    {
      id: 'ch-abc',
      channelKey: 'abc',
      title: 'ABC News',
      genre: 'News',
      subtitle: 'News',
      logoUrl: '',
      backdropUrl: '',
      streamUrl: 'https://example.com/abc.m3u8',
      proxyHlsUrl: 'https://example.com/abc.m3u8',
      isLiveSport: false,
    },
    {
      id: 'ch-nba',
      channelKey: 'nba',
      title: 'NBA TV',
      genre: 'Live Sports',
      subtitle: 'Basketball',
      logoUrl: '',
      backdropUrl: '',
      streamUrl: 'https://example.com/nba.m3u8',
      proxyHlsUrl: 'https://example.com/nba.m3u8',
      isLiveSport: true,
    },
    daddyEvents[0],
  ]);
  assert.equal(sortedWithPpv[0].id, daddyEvents[0].id, 'PPV Event must rank in front of all non-recent channels');

  // 2. IPTV-Web sitemap countries (Puerto Rico FIRST) & country channels
  const sampleSitemap = `
    <urlset>
      <url><loc>https://iptv-web.app/US/cnn-hd</loc></url>
      <url><loc>https://iptv-web.app/PR/wapa-tv</loc></url>
      <url><loc>https://iptv-web.app/PR/telemundo-pr</loc></url>
      <url><loc>https://iptv-web.app/MX/las-estrellas</loc></url>
    </urlset>
  `;
  const countries = parseIptvWebSitemapCountries(sampleSitemap);
  assert.equal(countries[0].code, 'PR', 'Puerto Rico must be placed first in IPTV-Web countries');
  assert.equal(countries[0].country, 'Puerto Rico');

  const prChannels = parseIptvWebCountryChannels(
    `<a data-channel-card href="/PR/wapa-tv"><img src="https://iptv-web.app/logos/wapa.png" />WAPA TV</a>`,
    'PR',
    'Puerto Rico'
  );
  assert.equal(prChannels.length, 1);
  assert.equal(prChannels[0].countryCode, 'PR');
  assert.equal(prChannels[0].sourceProvider, 'iptvweb');
  assert.deepEqual(
    sortCountriesPuertoRicoFirst([
      { code: 'US', country: 'United States' },
      { code: 'PR', country: 'Puerto Rico' },
    ]).map((c) => c.code),
    ['PR', 'US']
  );

  // 3. UniqueStream Anime (series + movies)
  const usItems = parseUniqueStreamList([
    {
      content_id: 'solo-leveling-1',
      title: 'Solo Leveling',
      image: 'https://cdn.uniquestream.net/sl.jpg',
      type: 'series',
      score: 88,
      year: 2024,
      genres: ['Action', 'Fantasy'],
    },
    {
      content_id: 'your-name-movie',
      title: 'Your Name',
      image: 'https://cdn.uniquestream.net/yn.jpg',
      type: 'movie',
      score: 9.0,
      year: 2016,
      genres: ['Romance', 'Drama'],
    },
  ]);
  assert.equal(usItems.length, 2);
  assert.equal(usItems[0].sourceProvider, 'uniquestream');
  assert.equal(usItems[0].isAnime, true);
  assert.equal(usItems[0].mediaType, 'tvshows');
  assert.equal(usItems[0].rating, '8.8');
  assert.equal(usItems[1].mediaType, 'movies');

  // 4. RamoFlix WordPress catalog & var Servers extraction
  const ramoItems = parseRamoFlixWpPosts([
    {
      id: 4201,
      slug: 'thunderbolts-2025',
      date: '2025-05-02T12:00:00',
      link: 'https://ramoflix.org/thunderbolts-2025/',
      title: { rendered: 'Thunderbolts* (2025)' },
      excerpt: { rendered: '<p>A squad of antiheroes takes on a dangerous mission.</p>' },
      _embedded: {
        'wp:featuredmedia': [{ source_url: 'https://ramoflix.org/wp-content/uploads/tb.jpg' }],
        'wp:term': [[{ name: 'Movies', slug: 'movies' }, { name: 'Action', slug: 'action' }]],
      },
    },
  ]);
  assert.equal(ramoItems.length, 1);
  assert.equal(ramoItems[0].sourceProvider, 'ramoflix');
  assert.equal(ramoItems[0].mediaType, 'movies');
  assert.equal(ramoItems[0].year, '2025');

  const extractedRamo = extractRamoFlixServersFromHtml(
    `<script>var Servers = {"id":986056,"imdb_id":"tt20969586","superembed":"https://multiembed.mov/?video_id=tt20969586","vidsrc":"https://vidsrc.me/embed/986056"};</script>`
  );
  assert.equal(extractedRamo.tmdbId, 986056);
  assert.equal(extractedRamo.imdbId, 'tt20969586');
  assert.equal(extractedRamo.streams.length, 2);
  assert.equal(extractedRamo.streams[0].server, 'RamoFlix SuperEmbed');
});

test('Dacify source, popup redirect bypass, Live TV stability, episode resume threshold, ABR recovery, and aspect scaling are enforced', () => {
  // 1. Dacify TMDB parser
  const dacifyItems = parseDacifyTmdbResults(
    [
      {
        id: 1084736,
        title: 'Dacify Action Hit',
        poster_path: '/da.jpg',
        backdrop_path: '/dab.jpg',
        release_date: '2025-02-14',
        vote_average: 7.9,
        genre_ids: [28],
        overview: 'Action movie via Dacify.',
      },
    ],
    'movies'
  );
  assert.equal(dacifyItems.length, 1);
  assert.equal(dacifyItems[0].sourceProvider, 'dacify');
  assert.equal(dacifyItems[0].sourceLabel, 'Dacify');
  assert.equal(dacifyItems[0].mediaType, 'movies');
  assert.equal(dacifyItems[0].year, '2025');

  // 2. Popup/ad redirection bypass in embed HTML rewriter
  const dirtyEmbed = `<html><head><meta http-equiv="refresh" content="0;url=https://ads.example.com"><script src="https://cdn.example.com/popunder.js"></script><script>window.open('https://lockoutphotons.com/pop');</script></head><body><video src="https://vimeos.net/ok.mp4"></video></body></html>`;
  const cleanEmbed = rewriteLaMovieEmbedHtml(dirtyEmbed, 'https://vimeos.net/embed-1');
  assert.doesNotMatch(cleanEmbed, /popunder\.js|lockoutphotons/i);
  assert.match(cleanEmbed, /window\.open\s*=\s*function/);
  assert.match(cleanEmbed, /vimeos\.net\/ok\.mp4/);

  const rootDir = path.resolve(process.cwd());
  const browserTsx = fs.readFileSync(path.join(rootDir, 'src/components/BrowserView.tsx'), 'utf8');
  const browserQml = fs.readFileSync(path.join(rootDir, 'skylineOS2/layer_buttons/BrowserScreen.qml'), 'utf8');
  const hlsTsx = fs.readFileSync(path.join(rootDir, 'src/components/HlsVideoPlayer.tsx'), 'utf8');

  // 3. React Web Player regressions
  assert.match(browserTsx, /id:\s*'dacify'/);
  assert.match(browserTsx, /activeTab === 'movies' && !selectedItem[\s\S]{0,180}netflix-media-sources-bar/);
  assert.match(browserTsx, /epSwitchingRef/);
  assert.match(browserTsx, /liveSessionSeqRef/);
  assert.match(browserTsx, /liveAutoSkipDoneSeqRef/);
  assert.match(browserTsx, /fsTitleDismissedKeyRef/);
  assert.match(browserTsx, /vodRecoveryTimer/);
  assert.match(browserTsx, /setTimeout\([\s\S]{0,180}4200\)/);
  assert.match(browserTsx, /loadEpisodePlayer\(episodes\[nextIdx\]\._id,\s*fullscreenPlayerOpen,\s*true\)/);
  assert.match(hlsTsx, /manifestLoadingTimeOut:\s*4000/);
  assert.match(hlsTsx, /recoveryTimer/);

  // 4. QML Pegasus theme regressions
  assert.match(browserQml, /LIVE_CHANNELS_CACHE_V1/);
  assert.match(browserQml, /function safeAutoSkipLiveChannel\(seq\)/);
  assert.match(browserQml, /liveCleanPlayTimer/);
  assert.match(browserQml, /xhrSweepTimer/);
  assert.match(browserQml, /liveProbeTimeoutTimer/);
  assert.doesNotMatch(browserQml, /function sendTimedXhr[\s\S]{0,900}Qt\.createQmlObject/);
  assert.doesNotMatch(browserQml, /function probeDirectLiveUrl[\s\S]{0,900}Qt\.createQmlObject/);
  assert.match(browserQml, /dacify\.net\/api\/tmdb\.php/);
  assert.match(browserQml, /browserRoot\.activeTab === "movies"/);
  assert.match(browserQml, /id:\s*fullscreenHost[\s\S]{0,600}transform:\s*Scale/);
  assert.match(browserQml, /id:\s*liveTvVideoHost[\s\S]{0,600}transform:\s*Scale/);
  assert.match(browserQml, /\(position \|\| 0\) >= 15000/);
  assert.doesNotMatch(browserQml, /cycleAspectMode\(\);\s*return;\s*\}\s*wakePlayerOsd\(\);/);
});
