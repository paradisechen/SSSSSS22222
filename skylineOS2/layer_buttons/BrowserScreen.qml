// skylineOS 2 — BrowserScreen.qml (Netflix Streaming Hub: LaMovie 630+ pages + Fanpelis.to merged, Separate YouTube/Dailymotion HLS, 2-Line Season/Episode, Grid Zoom 4x4/3x3/2x1, Flat Switch OSD Player)
import QtQuick 2.12
import QtQuick.Layouts 1.3
import QtMultimedia 5.9
import QtGraphicalEffects 1.0

FocusScope {
    id: browserRoot
    anchors.fill: parent

    property string homeUrl: "https://lamovie.org"
    property string currentUrl: homeUrl
    property string pageTitle: "Netflix"
    property string searchQuery: ""
    property string inputUrl: searchQuery !== "" ? searchQuery : currentUrl
    property bool isLoading: false
    property bool editingUrl: false
    property string activeTab: "forme" // "forme" | "favorites" | "downloads" | "movies" | "series" | "estrenos" | "tendencias" | "genre" | "search" | "external"
    property string selectedGenre: ""
    property bool categoriesExpanded: false
    property int tabFocusIdx: 0
    property int genreFocusIdx: 0
    property int gridIndex: 0
    property int gridCols: 4 // 4 = 4x4, 3 = 3x3, 2 = 2x1 carousel
    property int headerControlIdx: 0 // 0=Search, 1=Grid, 2=TV Mode, 3=Add Source
    property string focusZone: "grid" // "search" | "tabs" | "genres" | "grid" | "detail" | "seasonPicker" | "episodePicker" | "fullscreenVideo"

    // A-Z Alphabet + Dynamic Pagination & Full LaMovie + Fanpelis + Watched.cx + BingeBang + Fli.cx + Levidia Catalog
    property var alphabetLetters: ["All", "#", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"]
    property string activeLetter: "All"
    property int itemsPerPage: gridCols === 4 ? 16 : (gridCols === 3 ? 9 : 2)
    property int currentPage: 0
    property int pendingGridIdx: -1
    property var tabMemory: ({})
    property int moviesApiPage: 1
    property int seriesApiPage: 1
    property int fanMoviesApiPage: 1
    property int fanSeriesApiPage: 1
    property int tmdbMoviesPage: 1
    property int tmdbSeriesPage: 1
    property int tmdbEstrenosPage: 1
    property int tmdbTendenciasPage: 1
    property int lamovieMaxPages: 700
    property int fanpelisMaxPages: 500
    property int tmdbMaxMoviePages: 500
    property int tmdbMaxSeriesPages: 500
    property bool hasMoreMovies: true
    property bool hasMoreSeries: true
    property bool hasMoreFanMovies: true
    property bool hasMoreFanSeries: true
    property bool hasMoreTmdbMovies: true
    property bool hasMoreTmdbSeries: true
    property bool hasMoreTmdbEstrenos: true
    property bool hasMoreTmdbTendencias: true
    property bool feedBusy: false

    // Detail + Preview Pause/Play + Audio (es default / en) + CC Subtitles (off/en/es) + Resume Prompt + Fullscreen Switch Player
    property bool detailOpen: false
    property var detailItem: ({})
    property string detailSynopsis: ""
    property string detailPreviewUrl: ""
    property string detailPreviewDirectUrl: ""
    property string detailPlayUrl: ""
    property string detailBackdrop: ""
    property bool previewPaused: false
    property bool previewMuted: false
    property bool streamsLoading: false
    property bool fullscreenPending: false
    property bool fullscreenVideo: false
    property bool fsVideoReady: false
    property bool fsTitleOverlayVisible: true
    property bool fsLogoOverlayVisible: true
    property string fullscreenStatusText: ""
    property string activeFullscreenStream: ""
    property int detailBtnIdx: 1 // 0=Preview, 1=Watch, 2=Favorite, 3=Download, 4=ES, 5=EN, 6=Season, 7=Episode
    property int aspectMode: 0 // 0=Screen Fill (default, PreserveAspectCrop), 1=Top/Bottom Frosted Bars, 2=Original Black Bars, 3=Side Frosted Bars, 4=Painting Frame
    property string audioPrefLang: "es" // "es" (default) | "en"
    property string ccMode: "off" // "off" | "en" | "es"
    property var subtitleTracks: []
    property var activeSubtitleCues: []
    property string activeSubtitleText: ""
    property bool resumePromptOpen: false
    property int resumePromptIdx: 1 // 0=No (Start Over), 1=Yes (Resume)
    property int pendingResumeMs: 0
    property int seekOnReadyMs: 0
    property real lastProgressSavedAt: 0
    property bool osdVisible: false
    property int fsControlIdx: 2 // 0=PrevEp, 1=Rewind, 2=PlayPause, 3=FastForward, 4=NextEp, 5=CC, 6=Aspect
    property int seasonPickerIdx: 0
    property int episodePickerIdx: 0
    property real gridAnimOffset: 0
    property int scrubDirection: 0 // -1=rewind, 0=idle, 1=fast-forward
    property string detailLogoUrl: ""
    property var detailUpNextMovie: null
    property int currentFsPosMs: 0
    property int currentFsDurMs: 0
    property string selectedAnimeGenre: ""
    property string selectedLiveGenre: "all"
    property string selectedMediaSource: "all"
    property string selectedLiveSourceFilter: "all"
    property string selectedIptvCountry: "PR"
    property int iptvCountryScrollIdx: 0
    property var iptvWebCountries: []
    property int ramoMoviesPage: 1
    property bool hasMoreRamo: true
    property int dacifyMoviesPage: 1
    property bool hasMoreDacify: true
    property bool hasMoreUniqueStream: true
    property var animeItems: []
    property int animeApiPage: 1
    property bool hasMoreAnime: true
    property var liveChannelsAll: []
    property bool liveChannelsBusy: false
    property bool liveTvNeedsAuth: false
    property bool liveTvFullscreen: false
    property bool liveZapTransition: false
    property bool liveBannerVisible: true
    property bool liveChannelReady: false
    property int liveChannelIdx: 0
    property var activeLiveChannel: ({})
    property string activeLiveStream: ""
    property var liveRecentIds: []
    property var liveFavoriteIds: []
    property var liveEpgData: ({})
    property var liveTvmazeIndexCache: null
    property real liveTvmazeIndexTs: 0
    property var liveResolvedUrlCache: ({})
    property int preferredStreamBw: 0
    property int liveStallCount: 0
    property double liveStallWindowStart: 0
    property var liveZapPool: []
    property int liveZapIndex: 0
    property string liveZapMode: "sequential" // "sequential" | "random"
    property string preverifiedLiveChannelId: ""
    property int livePreverifyDir: 1
    property var liveProbeCache: ({})
    property var liveBrokenIds: ({})
    property int liveSkipRetries: 0
    property int liveLastZapDir: 1
    property int liveSessionSeq: 0
    property int liveAutoSkipUsedSeq: -1
    property var xhrTimeoutQueue: []
    property int liveProbeSeq: 0
    property var activeProbeState: null
    property bool liveControlsVisible: false
    property int liveControlIdx: 1 // 0=Prev, 1=NextChannel, 2=Favorite, 3=ViewAspect

    property var inlineWebView: null
    property var fullWebView: null
    property var nativeWebView: null

    property var savedFavorites: []
    property var savedDownloads: []
    property var continueWatching: []
    property var customSources: []
    property var pendingDeleteSource: null
    property int deleteConfirmIdx: 0
    property var allStreamItems: []
    ListModel { id: filteredStreamModel }
    ListModel { id: pageStreamModel }
    ListModel { id: liveChannelModel }
    ListModel { id: seasonsModel }
    ListModel { id: episodesModel }
    ListModel { id: playerSourcesModel }
    ListModel { id: customSourcesModel }
    property int activeSeason: 1
    property int selectedEpisodeIdx: 0
    property int selectedPlayerIdx: 0
    property bool seasonDropdownOpen: false
    property bool episodeDropdownOpen: false

    // Live LaMovie genre ID mapping
    property var lamovieGenreMap: ({
        "32": "Acción",
        "705": "Action & Adventure",
        "520": "Animación",
        "130": "Aventura",
        "3056": "Bélica",
        "131": "Ciencia Ficción",
        "18": "Comedia",
        "180": "Crimen",
        "164": "Documental",
        "17": "Drama",
        "398": "Familia",
        "229": "Fantasía",
        "165": "Historia",
        "703": "Kids",
        "97": "Misterio",
        "8": "Música",
        "6787": "Película de TV",
        "12485": "Reality",
        "115": "Romance",
        "704": "Sci-Fi & Fantasy",
        "19824": "Soap",
        "33": "Suspense",
        "9532": "Talk",
        "96": "Terror",
        "786": "War & Politics",
        "674": "Western"
    })

    // Live Fanpelis.to genre ID mapping
    property var fanpelisGenreMap: ({
        "52": "Acción",
        "49": "Action & Adventure",
        "47": "Animación",
        "51": "Aventura",
        "224": "Bélica",
        "53": "Ciencia Ficción",
        "104": "Comedia",
        "607": "Crimen",
        "4899": "Documental",
        "50": "Drama",
        "80": "Familia",
        "203": "Fantasía",
        "489": "Historia",
        "46": "Kids",
        "127": "Misterio",
        "365": "Música",
        "105": "Romance",
        "48": "Sci-Fi & Fantasy",
        "318": "Suspense",
        "1263": "Terror",
        "376": "War & Politics",
        "249": "Western"
    })

    property var estrenosItems: []
    property var tendenciasItems: []

    property var topNavItems: [
        { id: "forme",      label: "For Me",      kind: "tab",        icon: "" },
        { id: "movies",     label: "Movies",      kind: "tab",        icon: "" },
        { id: "series",     label: "Series",      kind: "tab",        icon: "" },
        { id: "anime",      label: "Anime",       kind: "tab",        icon: "" },
        { id: "livetv",     label: "Live TV",     kind: "tab",        icon: "" },
        { id: "estrenos",   label: "Estrenos",    kind: "tab",        icon: "" },
        { id: "tendencias", label: "Tendencias",  kind: "tab",        icon: "../assets/images/navigation/flame.svg" },
        { id: "categories", label: "Categorías",  kind: "categories", icon: "" },
        { id: "favorites",  label: "★ Favorites", kind: "tab",        icon: "" },
        { id: "history",    label: "History",     kind: "tab",        icon: "" },
        { id: "downloads",  label: "↓ Downloads", kind: "tab",        icon: "" }
    ]

    property var mediaSourceOptions: [
        { id: "all",          label: "All Sources" },
        { id: "uniquestream", label: "UniqueStream Anime" },
        { id: "ramoflix",     label: "RamoFlix" },
        { id: "dacify",       label: "Dacify" },
        { id: "lamovie",      label: "LaMovie" },
        { id: "fanpelis",     label: "Fanpelis" },
        { id: "watched",      label: "Watched.cx" },
        { id: "flicx",        label: "Fli.cx" },
        { id: "bingebang",    label: "BingeBang" },
        { id: "levidia",      label: "Levidia" }
    ]

    property var animeGenreNavItems: [
        { id: "ag_all",          label: "All Anime",    genre: "" },
        { id: "ag_sources",      label: "Sources",      genre: "sources" },
        { id: "ag_action",       label: "Action",       genre: "Action" },
        { id: "ag_adventure",    label: "Adventure",    genre: "Adventure" },
        { id: "ag_comedy",       label: "Comedy",       genre: "Comedy" },
        { id: "ag_drama",        label: "Drama",        genre: "Drama" },
        { id: "ag_fantasy",      label: "Fantasy",      genre: "Fantasy" },
        { id: "ag_mystery",      label: "Mystery",      genre: "Mystery" },
        { id: "ag_romance",      label: "Romance",      genre: "Romance" },
        { id: "ag_scifi",        label: "Sci-Fi",       genre: "Sci-Fi" },
        { id: "ag_sliceoflife",  label: "Slice of Life",genre: "Slice of Life" },
        { id: "ag_sports",       label: "Sports",       genre: "Sports" },
        { id: "ag_supernatural", label: "Supernatural", genre: "Supernatural" },
        { id: "ag_thriller",     label: "Thriller",     genre: "Thriller" }
    ]

    property var liveTvGenreNavItems: [
        { id: "lg_ppv",           label: "PPV Events",      genre: "ppv" },
        { id: "lg_all",           label: "All Channels",    genre: "all" },
        { id: "lg_sources",       label: "Sources",         genre: "sources" },
        { id: "lg_popular",       label: "Popular",         genre: "popular" },
        { id: "lg_fav",           label: "Favorites",       genre: "favorites" },
        { id: "lg_live_sports",   label: "Live Sports",     genre: "Live Sports" },
        { id: "lg_sports",        label: "Sports",          genre: "Sports" },
        { id: "lg_news",          label: "News",            genre: "News" },
        { id: "lg_kids",          label: "Cartoons & Kids", genre: "Kids & Cartoons" },
        { id: "lg_entertainment", label: "Entertainment",   genre: "Entertainment" },
        { id: "lg_networks",      label: "Networks",        genre: "Networks" },
        { id: "lg_247",           label: "24/7 Channels",   genre: "24/7" }
    ]

    property var genreNavItems: [
        { id: "g_sources",   label: "Sources",            genre: "sources",                   lmIds: "",         fpIds: "" },
        { id: "g_action",    label: "Acción",             genre: "acción|action",               lmIds: "32,705",   fpIds: "52,49" },
        { id: "g_actadv",    label: "Action & Adventure", genre: "action & adventure|aventura", lmIds: "705",      fpIds: "49" },
        { id: "g_anime",     label: "Animación",          genre: "animación|anime",             lmIds: "520",      fpIds: "47" },
        { id: "g_adventure", label: "Aventura",           genre: "aventura|adventure",          lmIds: "130",      fpIds: "51" },
        { id: "g_war",       label: "Bélica",             genre: "bélica|war|guerra",           lmIds: "3056,786", fpIds: "224,376" },
        { id: "g_scifi",     label: "Ciencia Ficción",    genre: "ciencia ficción|sci-fi",      lmIds: "131,704",  fpIds: "53,48" },
        { id: "g_comedy",    label: "Comedia",            genre: "comedia|comedy",              lmIds: "18",       fpIds: "104" },
        { id: "g_crime",     label: "Crimen",             genre: "crimen|crime",                lmIds: "180",      fpIds: "607" },
        { id: "g_doc",       label: "Documental",         genre: "documental|documentary",      lmIds: "164",      fpIds: "4899" },
        { id: "g_drama",     label: "Drama",              genre: "drama",                       lmIds: "17",       fpIds: "50" },
        { id: "g_family",    label: "Familia",            genre: "familia|family|kids",         lmIds: "398,703",  fpIds: "80,46" },
        { id: "g_fantasy",   label: "Fantasía",           genre: "fantasía|fantasy",            lmIds: "229,704",  fpIds: "203,48" },
        { id: "g_history",   label: "Historia",           genre: "historia|history",            lmIds: "165",      fpIds: "489" },
        { id: "g_mystery",   label: "Misterio",           genre: "misterio|mystery",            lmIds: "97",       fpIds: "127" },
        { id: "g_romance",   label: "Romance",            genre: "romance",                     lmIds: "115",      fpIds: "105" },
        { id: "g_suspense",  label: "Suspense",           genre: "suspense|suspenso|thriller",  lmIds: "33",       fpIds: "318" },
        { id: "g_horror",    label: "Terror",             genre: "terror|horror",               lmIds: "96",       fpIds: "1263" },
        { id: "g_western",   label: "Western",            genre: "western",                     lmIds: "674",      fpIds: "249" }
    ]

    property var fallbackCatalog: [
        { id: "102990", slug: "lm-movie-102990", apiSlug: "goldeneye-el-regreso-del-agente", mediaType: "movie", source: "LaMovie", sourceProvider: "lamovie", altId: "", altSlug: "", altProvider: "", feedTag: "", title: "007: GoldenEye", year: "1995", rating: "7.2", genre: "Acción / Aventura", thumb: "https://lamovie.org/wp-content/uploads/2026/11/t7529053159d5e2df0e0c6b3b34fd1e6f.jpg", backdrop: "https://lamovie.org/wp-content/uploads/2026/11/b7529053159d5e2df0e0c6b3b34fd1e6f.jpg", overview: "Bond intenta interceptar el arma espacial GoldenEye antes de que caiga en manos enemigas.", trailerId: "", dmId: "", pageUrl: "https://lamovie.org/peliculas/goldeneye-el-regreso-del-agente/" },
        { id: "14552", slug: "lm-series-14552", apiSlug: "csi-miami-2002", mediaType: "series", source: "LaMovie", sourceProvider: "lamovie", altId: "", altSlug: "", altProvider: "", feedTag: "", title: "CSI: Miami", year: "2002", rating: "7.5", genre: "Crimen / Drama", thumb: "https://lamovie.org/wp-content/uploads/thumbs/806beafe154032a5b818e97b4420ad98_hd.webp", backdrop: "https://lamovie.org/wp-content/uploads/backdrops/806beafe154032a5b818e97b4420ad98.webp", overview: "El equipo forense de Miami investiga casos complejos combinando ciencia avanzada y trabajo de campo.", trailerId: "", dmId: "", pageUrl: "https://lamovie.org/series/csi-miami-2002/" }
    ]

    function decodeEntities(str) {
        return String(str || "")
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
            .replace(/&#(\d+);/g, function(_, dec) { return String.fromCharCode(parseInt(dec, 10)); })
            .replace(/&#x([0-9a-fA-F]+);/g, function(_, hex) { return String.fromCharCode(parseInt(hex, 16)); })
            .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ");
    }

    function normalizeMediaTitleKey(title) {
        return String(title || "")
            .toLowerCase()
            .replace(/[áàäâã]/g, "a")
            .replace(/[éèëê]/g, "e")
            .replace(/[íìïî]/g, "i")
            .replace(/[óòöôõ]/g, "o")
            .replace(/[úùüû]/g, "u")
            .replace(/ñ/g, "n")
            .replace(/\(.*?\)/g, " ")
            .replace(/[^a-z0-9]/g, "");
    }

    function normalizeSearchCompact(text) {
        return String(text || "")
            .toLowerCase()
            .replace(/[áàäâã]/g, "a")
            .replace(/[éèëê]/g, "e")
            .replace(/[íìïî]/g, "i")
            .replace(/[óòöôõ]/g, "o")
            .replace(/[úùüû]/g, "u")
            .replace(/ñ/g, "n")
            .replace(/[^a-z0-9]/g, "");
    }

    function normalizeSearchSpaced(text) {
        return String(text || "")
            .toLowerCase()
            .replace(/[áàäâã]/g, "a")
            .replace(/[éèëê]/g, "e")
            .replace(/[íìïî]/g, "i")
            .replace(/[óòöôõ]/g, "o")
            .replace(/[úùüû]/g, "u")
            .replace(/ñ/g, "n")
            .replace(/[^a-z0-9]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function scoreMediaSearchRelevance(item, rawQuery) {
        var qCompact = normalizeSearchCompact(rawQuery);
        var qSpaced = normalizeSearchSpaced(rawQuery);
        if (!qCompact && !qSpaced) return 1;

        var rawToks = qSpaced.split(" ");
        var qTokens = [];
        var i;
        for (i = 0; i < rawToks.length; i++) {
            if (rawToks[i] && rawToks[i].length >= 1) qTokens.push(rawToks[i]);
        }
        var tCompact = normalizeSearchCompact(item.title || "");
        var tSpaced = normalizeSearchSpaced(item.title || "");
        var tWords = tSpaced !== "" ? tSpaced.split(" ") : [];

        var score = 0;
        if (qCompact !== "" && tCompact === qCompact) {
            score = 1200;
        } else if ((qCompact !== "" && tCompact.indexOf(qCompact) === 0) || (qSpaced !== "" && tSpaced.indexOf(qSpaced) === 0)) {
            score = 850;
        } else if (qSpaced !== "" && (" " + tSpaced + " ").indexOf(" " + qSpaced + " ") >= 0) {
            score = 720;
        } else if (qSpaced !== "" && tSpaced.indexOf(qSpaced) >= 0) {
            score = 540;
        } else if (qCompact !== "" && tCompact.indexOf(qCompact) >= 0) {
            score = 460;
        } else if (qTokens.length > 0) {
            var allMatched = true;
            var partialCnt = 0;
            for (i = 0; i < qTokens.length; i++) {
                var tok = qTokens[i];
                var tokHit = (tCompact.indexOf(tok) >= 0);
                var startHit = false;
                for (var w = 0; w < tWords.length; w++) {
                    if (tWords[w].indexOf(tok) === 0) { startHit = true; break; }
                    if (tWords[w].indexOf(tok) >= 0) tokHit = true;
                }
                if (startHit || tCompact.indexOf(tok) >= 0) partialCnt++;
                else if (!tokHit) allMatched = false;
                if (!startHit && tCompact.indexOf(tok) < 0) allMatched = false;
            }
            if (allMatched) {
                score = 340;
            } else if (qTokens.length > 1 && partialCnt >= Math.ceil(qTokens.length * 0.6)) {
                score = 150 + partialCnt * 20;
            }
        }

        if (score === 0) {
            var oCompact = normalizeSearchCompact(item.overview || "");
            var oSpaced = normalizeSearchSpaced(item.overview || "");
            var gSpaced = normalizeSearchSpaced(item.genre || "");
            if (qCompact !== "" && oCompact.indexOf(qCompact) >= 0) {
                score = 45;
            } else if (qTokens.length > 0) {
                var ovOk = true;
                for (i = 0; i < qTokens.length; i++) {
                    if (oSpaced.indexOf(qTokens[i]) < 0 && gSpaced.indexOf(qTokens[i]) < 0) { ovOk = false; break; }
                }
                if (ovOk) score = 25;
            }
        }

        if (score > 0 && qCompact !== "" && tCompact.length > qCompact.length) {
            score += Math.max(0, 30 - Math.min(30, tCompact.length - qCompact.length));
        }
        return score;
    }

    function getTabMemoryKey() {
        return String(activeTab || "forme") + "::" + String(selectedGenre || "");
    }

    function saveTabMemory() {
        var k = getTabMemoryKey();
        var nextMem = {};
        for (var p in tabMemory) {
            if (Object.prototype.hasOwnProperty.call(tabMemory, p)) nextMem[p] = tabMemory[p];
        }
        nextMem[k] = {
            page: currentPage,
            letter: activeLetter,
            idx: gridIndex
        };
        tabMemory = nextMem;
    }

    function restoreTabMemory(targetTab, targetGenre) {
        var k = String(targetTab || "forme") + "::" + String(targetGenre || "");
        var m = tabMemory[k];
        if (m) {
            activeLetter = m.letter || "All";
            currentPage = Math.max(0, parseInt(m.page, 10) || 0);
            pendingGridIdx = Math.max(0, parseInt(m.idx, 10) || 0);
        } else {
            activeLetter = "All";
            currentPage = 0;
            pendingGridIdx = 0;
        }
    }

    function formatMsTime(ms) {
        var totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        var h = Math.floor(totalSec / 3600);
        var m = Math.floor((totalSec % 3600) / 60);
        var s = totalSec % 60;
        var msStr = (m < 10 && h > 0 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
        return h > 0 ? (h + ":" + msStr) : msStr;
    }

    function showFullscreenIntroOverlays() {
        fsTitleOverlayVisible = true;
        fsLogoOverlayVisible = true;
        fsTitleTimer.restart();
        fsTitleSafetyTimer.restart();
        fsLogoTimer.restart();
    }

    function markFsVideoReady() {
        if (!fullscreenVideo) return;
        if (!fsVideoReady) {
            fsVideoReady = true;
            fsTitleTimer.restart();
            fsLogoTimer.restart();
            fsTitleSafetyTimer.restart();
        }
    }

    Timer {
        id: fsTitleTimer
        interval: 4000
        repeat: false
        onTriggered: {
            if (browserRoot.fullscreenVideo) {
                browserRoot.fsTitleOverlayVisible = false;
            }
        }
    }

    Timer {
        id: fsTitleSafetyTimer
        interval: 4200
        repeat: false
        onTriggered: {
            if (browserRoot.fullscreenVideo) {
                browserRoot.fsVideoReady = true;
                browserRoot.fsTitleOverlayVisible = false;
            }
        }
    }

    Timer {
        id: fsLogoTimer
        interval: 9500
        repeat: false
        onTriggered: {
            if (browserRoot.fullscreenVideo) {
                browserRoot.fsLogoOverlayVisible = false;
            }
        }
    }

    Timer {
        id: fsWebReadyFallbackTimer
        interval: 1200
        repeat: false
        onTriggered: {
            if (browserRoot.fullscreenVideo) browserRoot.markFsVideoReady();
        }
    }

    Timer {
        id: fsLiveRepeatTimer
        interval: 900000
        repeat: true
        running: browserRoot.fullscreenVideo && browserRoot.fsVideoReady && fullscreenVideoPlayer.playbackState === MediaPlayer.PlayingState
        onTriggered: {
            if (browserRoot.fullscreenVideo) {
                browserRoot.showFullscreenIntroOverlays();
            }
        }
    }

    function wakePlayerOsd() {
        osdVisible = true;
        osdHideTimer.restart();
        if (fullscreenVideo) {
            fsTitleOverlayVisible = true;
            fsLogoOverlayVisible = true;
            fsTitleTimer.restart();
            fsTitleSafetyTimer.restart();
            fsLogoTimer.restart();
        }
    }

    function getVisibleFsControls() {
        return episodesModel.count > 1 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 5, 6];
    }

    function moveFsControlFocus(dir) {
        var list = getVisibleFsControls();
        if (!osdVisible) {
            fsControlIdx = 2;
            wakePlayerOsd();
            return;
        }
        var pos = list.indexOf(fsControlIdx);
        if (pos < 0) pos = list.indexOf(2);
        var nextPos = (pos + dir + list.length) % list.length;
        fsControlIdx = list[nextPos];
        wakePlayerOsd();
    }

    function activateFsFocusedControl() {
        if (fsControlIdx === 0) playEpisodeOffset(-1);
        else if (fsControlIdx === 1) seekFullscreenRelative(-10000);
        else if (fsControlIdx === 2) toggleFullscreenPlayPause();
        else if (fsControlIdx === 3) seekFullscreenRelative(10000);
        else if (fsControlIdx === 4) playEpisodeOffset(1);
        else if (fsControlIdx === 5) cycleCcMode();
        else if (fsControlIdx === 6) cycleAspectMode();
    }

    function loadSavedAudioAndAspectPrefs() {
        if (typeof api !== "undefined" && api.memory) {
            if (api.memory.has("NETFLIX_AUDIO_PREF")) {
                var ap = String(api.memory.get("NETFLIX_AUDIO_PREF"));
                audioPrefLang = (ap === "en") ? "en" : "es";
            }
            if (api.memory.has("NETFLIX_ASPECT_MODE_V3")) {
                var am = parseInt(api.memory.get("NETFLIX_ASPECT_MODE_V3"), 10);
                if (!isNaN(am) && am >= 0 && am <= 4) aspectMode = am;
            }
            if (api.memory.has("LIVE_RECENT_IDS_V1")) {
                try {
                    var lr = JSON.parse(String(api.memory.get("LIVE_RECENT_IDS_V1")));
                    if (Array.isArray(lr)) liveRecentIds = lr;
                } catch (eLr) {}
            }
            if (api.memory.has("LIVE_FAVORITES_V1")) {
                try {
                    var lf = JSON.parse(String(api.memory.get("LIVE_FAVORITES_V1")));
                    if (Array.isArray(lf)) liveFavoriteIds = lf;
                } catch (eLf) {}
            }
            if (api.memory.has("PREFERRED_STREAM_QUALITY_V1")) {
                var pbw = parseInt(String(api.memory.get("PREFERRED_STREAM_QUALITY_V1")), 10);
                if (!isNaN(pbw) && pbw > 0) preferredStreamBw = pbw;
            }
            if (liveChannelsAll.length === 0 && api.memory.has("LIVE_CHANNELS_CACHE_V1")) {
                try {
                    var lcc = JSON.parse(String(api.memory.get("LIVE_CHANNELS_CACHE_V1")));
                    if (lcc && Array.isArray(lcc.items) && lcc.items.length > 0) {
                        liveChannelsAll = sortLiveTvChannelsQml(lcc.items);
                        liveTvNeedsAuth = false;
                    }
                } catch (eLcc) {}
            }
        }
    }

    function setAudioPrefLang(lang) {
        var next = (lang === "en") ? "en" : "es";
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        audioPrefLang = next;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_AUDIO_PREF", next); } catch (eA) {}
        }
        if (detailOpen && detailItem && detailItem.id) {
            detailPlayUrl = "";
            loadPlayerSourcesByPostId(detailItem.id, detailItem.title || "", false, detailItem.sourceProvider || "lamovie");
        }
    }

    function parseVttTimestampToMs(rawTs) {
        var clean = String(rawTs || "").trim().replace(",", ".");
        var parts = clean.split(":");
        if (parts.length < 2 || parts.length > 3) return NaN;
        var h = 0;
        var m = 0;
        var s = 0;
        if (parts.length === 3) {
            h = parseInt(parts[0], 10);
            m = parseInt(parts[1], 10);
            s = parseFloat(parts[2]);
        } else {
            m = parseInt(parts[0], 10);
            s = parseFloat(parts[1]);
        }
        if (isNaN(h) || isNaN(m) || isNaN(s)) return NaN;
        return Math.round((h * 3600 + m * 60 + s) * 1000);
    }

    function parseVttAndSrtCues(rawText) {
        var out = [];
        var normalized = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        var blocks = normalized.split(/\n{2,}/);
        for (var b = 0; b < blocks.length; b++) {
            var lines = blocks[b].split("\n");
            var timeIdx = -1;
            for (var li = 0; li < lines.length; li++) {
                if (lines[li].indexOf("-->") >= 0) { timeIdx = li; break; }
            }
            if (timeIdx < 0) continue;
            var timeParts = lines[timeIdx].split("-->");
            if (timeParts.length < 2) continue;
            var startMs = parseVttTimestampToMs(timeParts[0]);
            var endToken = String(timeParts[1]).trim().split(/\s+/)[0] || "";
            var endMs = parseVttTimestampToMs(endToken);
            if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) continue;
            var txtLines = [];
            for (var ti = timeIdx + 1; ti < lines.length; ti++) {
                var cleanedLine = decodeEntities(String(lines[ti] || "").replace(/<[^>]+>/g, "")).trim();
                if (cleanedLine !== "") txtLines.push(cleanedLine);
            }
            var cueText = txtLines.join("\n").trim();
            if (cueText !== "") out.push({ startMs: startMs, endMs: endMs, text: cueText });
        }
        return out;
    }

    function updateSubtitleCueForPosition(posMs) {
        if (ccMode === "off" || !Array.isArray(activeSubtitleCues) || activeSubtitleCues.length === 0) {
            if (activeSubtitleText !== "") activeSubtitleText = "";
            return;
        }
        var found = "";
        for (var i = 0; i < activeSubtitleCues.length; i++) {
            var c = activeSubtitleCues[i];
            if (c && posMs >= c.startMs && posMs <= c.endMs) {
                found = c.text;
                break;
            }
        }
        if (activeSubtitleText !== found) activeSubtitleText = found;
    }

    function loadActiveCcTrack(langCode) {
        activeSubtitleCues = [];
        activeSubtitleText = "";
        if (langCode === "off") return;
        var pickedUrl = "";
        var i;
        for (i = 0; i < subtitleTracks.length; i++) {
            var trk = subtitleTracks[i];
            if (trk && trk.lang === langCode && trk.url) {
                pickedUrl = String(trk.url);
                break;
            }
        }
        if (pickedUrl === "") return;
        var xhrSub = new XMLHttpRequest();
        xhrSub.onreadystatechange = function() {
            if (xhrSub.readyState !== XMLHttpRequest.DONE) return;
            if (xhrSub.status >= 200 && xhrSub.status < 400 && xhrSub.responseText) {
                if (browserRoot.ccMode === langCode) {
                    browserRoot.activeSubtitleCues = parseVttAndSrtCues(xhrSub.responseText);
                    browserRoot.updateSubtitleCueForPosition(fullscreenVideoPlayer.position || 0);
                }
            }
        };
        xhrSub.open("GET", pickedUrl);
        xhrSub.send();
    }

    function cycleCcMode() {
        var next = (ccMode === "off") ? "en" : (ccMode === "en" ? "es" : "off");
        ccMode = next;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (next === "off") {
            activeSubtitleCues = [];
            activeSubtitleText = "";
        } else {
            loadActiveCcTrack(next);
        }
        wakePlayerOsd();
    }

    function fetchSubtitlesForCurrentDetail(tmdbOrNumericId, isSer, seasonN, epN) {
        var cleanId = String(tmdbOrNumericId || "").trim();
        if (!/^\d+$/.test(cleanId)) return;
        var url = isSer
            ? ("https://sub.vdrk.site/v2/tv/" + cleanId + "/" + Math.max(1, seasonN || 1) + "/" + Math.max(1, epN || 1))
            : ("https://sub.vdrk.site/v2/movie/" + cleanId);
        var expectedT = detailItem ? detailItem.title : "";
        var xhrVdrk = new XMLHttpRequest();
        xhrVdrk.onreadystatechange = function() {
            if (xhrVdrk.readyState !== XMLHttpRequest.DONE || !detailOpen || (detailItem && detailItem.title !== expectedT)) return;
            if (xhrVdrk.status >= 200 && xhrVdrk.status < 400 && xhrVdrk.responseText) {
                try {
                    var arr = JSON.parse(xhrVdrk.responseText);
                    if (!Array.isArray(arr)) return;
                    var nextTracks = subtitleTracks.slice(0);
                    var hasEn = false;
                    var hasEs = false;
                    var k;
                    for (k = 0; k < nextTracks.length; k++) {
                        if (nextTracks[k].lang === "en") hasEn = true;
                        if (nextTracks[k].lang === "es") hasEs = true;
                    }
                    for (k = 0; k < arr.length; k++) {
                        var subObj = arr[k];
                        if (!subObj || !subObj.file) continue;
                        var lbl = String(subObj.label || subObj.lang || "").toLowerCase();
                        if (!hasEn && (lbl.indexOf("english") >= 0 || lbl === "en" || lbl === "eng")) {
                            hasEn = true;
                            nextTracks.push({ lang: "en", label: "English", url: String(subObj.file) });
                        } else if (!hasEs && (lbl.indexOf("spanish") >= 0 || lbl.indexOf("español") >= 0 || lbl.indexOf("latino") >= 0 || lbl === "es" || lbl === "spa")) {
                            hasEs = true;
                            nextTracks.push({ lang: "es", label: "Español", url: String(subObj.file) });
                        }
                    }
                    subtitleTracks = nextTracks;
                    if (ccMode !== "off" && activeSubtitleCues.length === 0) {
                        loadActiveCcTrack(ccMode);
                    }
                } catch (eV) {}
            }
        };
        xhrVdrk.open("GET", url);
        xhrVdrk.send();
    }

    function readProgressMap() {
        var raw = (typeof api !== "undefined" && api.memory && api.memory.has("NETFLIX_PROGRESS_V1")) ? String(api.memory.get("NETFLIX_PROGRESS_V1")) : "{}";
        try {
            var p = JSON.parse(raw);
            if (p && typeof p === "object") return p;
        } catch (e) {}
        return {};
    }

    function getItemProgressKey(item, seasonOverride, epIdOverride) {
        if (!item) return "";
        var base = String(item.slug || item.pageUrl || item.title || "");
        if (base === "") return "";
        if (item.mediaType === "series") {
            var sNum = seasonOverride !== undefined ? seasonOverride : Math.max(1, parseInt(activeSeason || 1, 10) || 1);
            var epKey = epIdOverride !== undefined ? String(epIdOverride) : "";
            if (epKey === "" && episodesModel && episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count) {
                var epObj = episodesModel.get(selectedEpisodeIdx);
                var cid = (epObj && (epObj.contentId || epObj.eid || epObj.epNum)) || (selectedEpisodeIdx + 1);
                var iid = String(item.id || "");
                var aid = String(item.apiSlug || "");
                epKey = (!cid || String(cid) === iid || (aid !== "" && String(cid) === aid)) ? ("ep" + String((epObj && epObj.epNum) || (selectedEpisodeIdx + 1))) : String(cid);
            }
            if (epKey === "") epKey = "ep" + String(selectedEpisodeIdx + 1);
            return base + "::S" + String(sNum) + "::E" + epKey;
        }
        return base;
    }

    function getSavedResumePositionMs(item) {
        var key = getItemProgressKey(item);
        if (key === "") return 0;
        var map = readProgressMap();
        var rec = map[key];
        if (rec && typeof rec.posMs === "number" && rec.posMs >= 15000) {
            return Math.floor(rec.posMs);
        }
        return 0;
    }

    function saveItemPlaybackProgress(item, posMs, durMs) {
        if (!item || !item.title || typeof api === "undefined" || !api.memory) return;
        var key = getItemProgressKey(item);
        if (key === "") return;
        var map = readProgressMap();
        if (durMs > 0 && posMs > durMs - 15000) {
            delete map[key];
        } else if (posMs >= 15000) {
            map[key] = { posMs: Math.floor(posMs), durMs: Math.floor(durMs || 0), updatedAt: Date.now() };
        }
        try { api.memory.set("NETFLIX_PROGRESS_V1", JSON.stringify(map)); } catch (eP) {}
    }

    Timer {
        id: osdHideTimer
        interval: 3500
        repeat: false
        onTriggered: {
            if (browserRoot.fullscreenVideo && browserRoot.scrubDirection === 0) {
                var isExplicitlyPaused = (browserRoot.activeFullscreenStream !== "" && fullscreenVideoPlayer.playbackState === MediaPlayer.PausedState);
                if (!isExplicitlyPaused && (fullscreenVideoPlayer.playbackState === MediaPlayer.PlayingState || browserRoot.fullWebView !== null || browserRoot.fsVideoReady)) {
                    browserRoot.osdVisible = false;
                }
            }
        }
    }

    function triggerGridSoftSlide(dirSign) {
        gridAnimOffset = dirSign * vpx(46);
        gridSlideBackAnim.restart();
    }

    NumberAnimation {
        id: gridSlideBackAnim
        target: browserRoot
        property: "gridAnimOffset"
        to: 0
        duration: 210
        easing.type: Easing.OutCubic
    }

    function cycleGridZoom() {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (gridCols === 4) gridCols = 3;
        else if (gridCols === 3) gridCols = 2;
        else gridCols = 4;
        currentPage = 0;
        gridIndex = 0;
        triggerGridSoftSlide(1);
        rebuildPageSlice();
    }

    function cycleAspectMode() {
        aspectMode = (aspectMode + 1) % 5;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_ASPECT_MODE_V3", String(aspectMode)); } catch (eM) {}
        }
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (typeof markUserActivity === "function") markUserActivity();
    }

    Timer {
        id: xhrSweepTimer
        interval: 250
        repeat: true
        running: browserRoot.xhrTimeoutQueue.length > 0
        onTriggered: {
            var now = Date.now();
            var nextQ = [];
            var expired = [];
            var q = browserRoot.xhrTimeoutQueue;
            var i;
            for (i = 0; i < q.length; i++) {
                var entry = q[i];
                if (!entry || entry.done) continue;
                if (now >= entry.deadline) {
                    entry.done = true;
                    expired.push(entry);
                } else {
                    nextQ.push(entry);
                }
            }
            browserRoot.xhrTimeoutQueue = nextQ;
            for (i = 0; i < expired.length; i++) {
                try { expired[i].fire(); } catch (eXhrExp) {}
            }
        }
    }

    function sendTimedXhr(method, url, headersObj, bodyStr, timeoutMs, onDone) {
        var xhr = new XMLHttpRequest();
        var settled = false;
        var entry = {
            deadline: Date.now() + Math.max(400, parseInt(timeoutMs || 4000, 10) || 4000),
            done: false,
            fire: function() {
                if (settled) return;
                settled = true;
                try { xhr.abort(); } catch (eAb) {}
                if (typeof onDone === "function") onDone(0, "", null);
            }
        };
        var qCopy = xhrTimeoutQueue.slice(0);
        qCopy.push(entry);
        xhrTimeoutQueue = qCopy;
        var cleanup = function() {
            entry.done = true;
        };
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== XMLHttpRequest.DONE || settled) return;
            settled = true;
            cleanup();
            if (typeof onDone === "function") onDone(xhr.status || 0, xhr.responseText || "", xhr);
        };
        xhr.onerror = function() {
            if (settled) return;
            settled = true;
            cleanup();
            if (typeof onDone === "function") onDone(0, "", xhr);
        };
        try {
            xhr.open(method || "GET", url);
            if (headersObj) {
                for (var hk in headersObj) {
                    if (Object.prototype.hasOwnProperty.call(headersObj, hk)) {
                        try { xhr.setRequestHeader(hk, String(headersObj[hk])); } catch (eH) {}
                    }
                }
            }
            xhr.send(bodyStr || null);
        } catch (eSnd) {
            if (!settled) {
                settled = true;
                cleanup();
                if (typeof onDone === "function") onDone(0, "", null);
            }
        }
        return xhr;
    }

    Timer {
        id: liveBannerTimer
        interval: 3600
        repeat: false
        onTriggered: browserRoot.liveBannerVisible = false
    }

    Timer {
        id: liveOsdHideTimer
        interval: 4500
        repeat: false
        onTriggered: {
            if (browserRoot.liveTvFullscreen) browserRoot.liveControlsVisible = false;
        }
    }

    Timer {
        id: liveAutoSkipTimer
        interval: 4200
        repeat: false
        onTriggered: {
            if (browserRoot.liveTvFullscreen && !browserRoot.liveChannelReady) {
                browserRoot.safeAutoSkipLiveChannel(browserRoot.liveSessionSeq);
            }
        }
    }

    Timer {
        id: liveCleanPlayTimer
        interval: 25000
        repeat: false
        running: browserRoot.liveTvFullscreen && browserRoot.liveChannelReady && browserRoot.preferredStreamBw > 0
        onTriggered: {
            if (!browserRoot.liveTvFullscreen || !browserRoot.liveChannelReady) return;
            if (browserRoot.preferredStreamBw > 0 && browserRoot.preferredStreamBw < 1800000) {
                browserRoot.preferredStreamBw = 1800000;
            } else {
                browserRoot.preferredStreamBw = 0;
            }
            if (typeof api !== "undefined" && api.memory) {
                try { api.memory.set("PREFERRED_STREAM_QUALITY_V1", String(browserRoot.preferredStreamBw)); } catch (eUp) {}
            }
        }
    }

    Timer {
        id: liveEntryTimeoutTimer
        interval: 2200
        repeat: false
        property var pendingDoneFn: null
        onTriggered: {
            if (typeof pendingDoneFn === "function") {
                var fn = pendingDoneFn;
                pendingDoneFn = null;
                fn();
            }
        }
    }

    Timer {
        id: liveZapTimer
        interval: 240
        repeat: false
        onTriggered: browserRoot.liveZapTransition = false
    }

    Timer {
        id: livePreverifyTimer
        interval: 650
        repeat: false
        onTriggered: browserRoot.preverifyUpcomingLiveChannel(0)
    }

    Timer {
        id: liveProbeTimeoutTimer
        interval: 2400
        repeat: false
        onTriggered: {
            var st = browserRoot.activeProbeState;
            if (!st || st.seq !== browserRoot.liveProbeSeq || st.settled) return;
            st.settled = true;
            try { if (st.xhr) st.xhr.abort(); } catch (eAbP) {}
            browserRoot.liveProbeCache[st.cid] = { ok: false, ts: Date.now() };
            browserRoot.liveBrokenIds[st.cid] = true;
            browserRoot.preverifyUpcomingLiveChannel(st.hops + 1);
        }
    }

    function probeDirectLiveUrl(cand, cid, dir, hops) {
        var targetUrl = String((cand && (cand.streamUrl || cand.proxyHlsUrl)) || "").trim();
        if (targetUrl === "") {
            liveBrokenIds[cid] = true;
            preverifyUpcomingLiveChannel(hops + 1);
            return;
        }
        if (activeProbeState && activeProbeState.xhr && !activeProbeState.settled) {
            activeProbeState.settled = true;
            try { activeProbeState.xhr.abort(); } catch (ePrevAb) {}
        }
        liveProbeSeq += 1;
        var mySeq = liveProbeSeq;
        var isM3u = /\.m3u8(\?|$)/i.test(targetUrl);
        var xhrP = new XMLHttpRequest();
        var stObj = { seq: mySeq, settled: false, cid: cid, hops: hops, xhr: xhrP };
        activeProbeState = stObj;
        liveProbeTimeoutTimer.restart();
        var stopProbeTimer = function() {
            stObj.settled = true;
            liveProbeTimeoutTimer.stop();
        };
        xhrP.onreadystatechange = function() {
            if (stObj.settled || mySeq !== browserRoot.liveProbeSeq) return;
            if (xhrP.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
                var stH = xhrP.status || 0;
                var ctH = String(xhrP.getResponseHeader("Content-Type") || "").toLowerCase();
                if (stH >= 400 || ctH.indexOf("text/html") >= 0) {
                    stopProbeTimer();
                    try { xhrP.abort(); } catch (eA1) {}
                    liveProbeCache[cid] = { ok: false, ts: Date.now() };
                    liveBrokenIds[cid] = true;
                    preverifyUpcomingLiveChannel(hops + 1);
                    return;
                }
                if (!isM3u && stH >= 200 && stH < 400) {
                    stopProbeTimer();
                    try { xhrP.abort(); } catch (eA2) {}
                    liveProbeCache[cid] = { ok: true, resolvedUrl: targetUrl, ts: Date.now() };
                    liveResolvedUrlCache[cid] = targetUrl;
                    preverifiedLiveChannelId = cid;
                    livePreverifyDir = dir;
                    return;
                }
            } else if (xhrP.readyState === XMLHttpRequest.LOADING || xhrP.readyState === XMLHttpRequest.DONE) {
                var st = xhrP.status || 0;
                var txt = String(xhrP.responseText || "");
                if (isM3u && txt.length > 0) {
                    stopProbeTimer();
                    try { xhrP.abort(); } catch (eA3) {}
                    var okM3u = (st >= 200 && st < 400) && (txt.indexOf("#EXTM3U") >= 0 || txt.indexOf("#EXT-X-") >= 0);
                    liveProbeCache[cid] = { ok: okM3u, resolvedUrl: okM3u ? targetUrl : "", ts: Date.now() };
                    if (okM3u) {
                        liveResolvedUrlCache[cid] = targetUrl;
                        preverifiedLiveChannelId = cid;
                        livePreverifyDir = dir;
                    } else {
                        liveBrokenIds[cid] = true;
                        preverifyUpcomingLiveChannel(hops + 1);
                    }
                } else if (xhrP.readyState === XMLHttpRequest.DONE) {
                    stopProbeTimer();
                    var okDone = st >= 200 && st < 400;
                    liveProbeCache[cid] = { ok: okDone, resolvedUrl: okDone ? targetUrl : "", ts: Date.now() };
                    if (okDone) {
                        liveResolvedUrlCache[cid] = targetUrl;
                        preverifiedLiveChannelId = cid;
                        livePreverifyDir = dir;
                    } else {
                        liveBrokenIds[cid] = true;
                        preverifyUpcomingLiveChannel(hops + 1);
                    }
                }
            }
        };
        xhrP.onerror = function() {
            if (stObj.settled || mySeq !== browserRoot.liveProbeSeq) return;
            stopProbeTimer();
            liveProbeCache[cid] = { ok: false, ts: Date.now() };
            liveBrokenIds[cid] = true;
            preverifyUpcomingLiveChannel(hops + 1);
        };
        xhrP.open(isM3u ? "GET" : "HEAD", targetUrl);
        if (isM3u) {
            try { xhrP.setRequestHeader("Range", "bytes=0-2047"); } catch (eRg) {}
        }
        xhrP.send();
    }

    function preverifyUpcomingLiveChannel(hopOffset) {
        if (!liveTvFullscreen || !activeLiveChannel || !Array.isArray(liveZapPool) || liveZapPool.length <= 1) return;
        var hops = hopOffset || 0;
        if (hops >= 5) return;
        var dir = liveLastZapDir < 0 ? -1 : 1;
        var pool = liveZapPool;
        var now = Date.now();
        for (var stepTry = hops + 1; stepTry <= pool.length; stepTry++) {
            var candIdx = (liveZapIndex + (dir * stepTry) + pool.length * 4) % pool.length;
            var cand = pool[candIdx];
            if (!cand || !cand.id || String(cand.id) === String(activeLiveChannel.id)) continue;
            var cid = String(cand.id);
            if (liveBrokenIds[cid]) continue;
            var cached = liveProbeCache[cid];
            if (cached && (now - cached.ts) < 240000) {
                if (cached.ok) {
                    preverifiedLiveChannelId = cid;
                    livePreverifyDir = dir;
                    return;
                }
                liveBrokenIds[cid] = true;
                continue;
            }
            var rawTarget = String(cand.streamUrl || cand.proxyHlsUrl || "").trim();
            if (rawTarget === "") continue;
            if ((cand.sourceProvider === "daddylive" || cand.sourceProvider === "iptvweb") && !/\.m3u8(\?|$)/i.test(rawTarget) && !liveResolvedUrlCache[cid]) {
                resolveLiveStreamUrlForChannel(cand, function(resolvedHls) {
                    if (!browserRoot.liveTvFullscreen) return;
                    if (resolvedHls && resolvedHls !== "") {
                        liveResolvedUrlCache[cid] = resolvedHls;
                        probeDirectLiveUrl({ streamUrl: resolvedHls, proxyHlsUrl: resolvedHls }, cid, dir, hops);
                    } else {
                        liveProbeCache[cid] = { ok: false, ts: Date.now() };
                        liveBrokenIds[cid] = true;
                        preverifyUpcomingLiveChannel(hops + 1);
                    }
                });
                return;
            }
            probeDirectLiveUrl({ streamUrl: liveResolvedUrlCache[cid] || rawTarget, proxyHlsUrl: rawTarget }, cid, dir, hops);
            return;
        }
    }

    function showLiveChannelBanner() {
        liveBannerVisible = true;
        liveBannerTimer.restart();
    }

    function bumpLiveOsd() {
        liveBannerVisible = true;
        liveControlsVisible = true;
        liveBannerTimer.restart();
        liveOsdHideTimer.restart();
    }

    function isNbaLiveChannelQml(titleStr, subStr) {
        var combined = (String(titleStr || "") + " " + String(subStr || "")).toLowerCase();
        if (/\bnba\b/.test(combined) || combined.indexOf("basketball") >= 0) return true;
        var nbaTeams = [
            "lakers", "celtics", "warriors", "knicks", "bulls", "heat", "bucks", "nuggets",
            "suns", "mavericks", "thunder", "clippers", "sixers", "76ers", "spurs", "rockets",
            "cavaliers", "timberwolves", "pacers", "magic", "grizzlies", "pelicans", "kings",
            "hawks", "nets", "raptors", "hornets", "pistons", "wizards", "blazers", "jazz"
        ];
        for (var t = 0; t < nbaTeams.length; t++) {
            if (combined.indexOf(nbaTeams[t]) >= 0) return true;
        }
        return false;
    }

    function isLiveChannelFavorite(cid) {
        var key = String(cid || "");
        if (key === "") return false;
        for (var i = 0; i < liveFavoriteIds.length; i++) {
            if (String(liveFavoriteIds[i]) === key) return true;
        }
        return false;
    }

    function toggleLiveChannelFavorite(ch) {
        if (!ch || !ch.id) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        var key = String(ch.id);
        var next = [];
        var existed = false;
        for (var i = 0; i < liveFavoriteIds.length; i++) {
            if (String(liveFavoriteIds[i]) === key) { existed = true; }
            else { next.push(String(liveFavoriteIds[i])); }
        }
        if (!existed) next.unshift(key);
        liveFavoriteIds = next;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("LIVE_FAVORITES_V1", JSON.stringify(next)); } catch (eFavL) {}
        }
        if (liveTvFullscreen) showLiveChannelBanner();
        if (activeTab === "livetv") rebuildFilteredStream();
    }

    function recordLiveRecentChannel(cid) {
        var key = String(cid || "");
        if (key === "") return;
        var next = [key];
        for (var i = 0; i < liveRecentIds.length && next.length < 40; i++) {
            if (String(liveRecentIds[i]) !== key) next.push(String(liveRecentIds[i]));
        }
        liveRecentIds = next;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("LIVE_RECENT_IDS_V1", JSON.stringify(next)); } catch (eRecL) {}
        }
    }

    function isPpvLiveChannelQml(ch) {
        if (!ch) return false;
        if (ch.isPpvEvent) return true;
        var blob = (String(ch.title || "") + " " + String(ch.subtitle || "") + " " + String(ch.genre || "")).toLowerCase();
        return /\b(ppv|ufc|boxing|wwe|aew|fight\s*night|main\s*event|wrestlemania|pay\s*per\s*view)\b/i.test(blob);
    }

    function sortLiveTvChannelsQml(list) {
        if (!Array.isArray(list) || list.length === 0) return [];
        var recentRank = {};
        for (var r = 0; r < liveRecentIds.length; r++) {
            recentRank[String(liveRecentIds[r])] = r;
        }
        var copy = list.slice(0);
        copy.sort(function(a, b) {
            var ra = (a && a.id && recentRank[String(a.id)] !== undefined) ? recentRank[String(a.id)] : 999999;
            var rb = (b && b.id && recentRank[String(b.id)] !== undefined) ? recentRank[String(b.id)] : 999999;
            if (ra !== rb) return ra - rb;
            var ppvA = isPpvLiveChannelQml(a);
            var ppvB = isPpvLiveChannelQml(b);
            if (ppvA !== ppvB) return ppvA ? -1 : 1;
            var nbaA = isNbaLiveChannelQml(a.title, a.subtitle);
            var nbaB = isNbaLiveChannelQml(b.title, b.subtitle);
            if (nbaA !== nbaB) return nbaA ? -1 : 1;
            var fa = Boolean(a && a.isFeaturedHeadline);
            var fb = Boolean(b && b.isFeaturedHeadline);
            if (fa !== fb) return fa ? -1 : 1;
            var sa = Boolean(a && a.isLiveSport);
            var sb = Boolean(b && b.isLiveSport);
            if (sa !== sb) return sa ? -1 : 1;
            var ta = String((a && a.title) || "").toLowerCase();
            var tb = String((b && b.title) || "").toLowerCase();
            return ta < tb ? -1 : (ta > tb ? 1 : 0);
        });
        return copy;
    }

    function fetchLiveChannelEpgQml(ch) {
        if (!ch || !ch.title) return;
        var expectedId = String(ch.id || "");
        liveEpgData = {
            title: String(ch.epgTitle || ""),
            timeRange: String(ch.epgTimeRange || ch.eventTime || ""),
            description: String(ch.epgDescription || ch.subtitle || ""),
            posterUrl: String(ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl || "")
        };
        var enrichArtFallback = function(progTitle, timeR, descStr, curPoster) {
            if (!activeLiveChannel || String(activeLiveChannel.id || "") !== expectedId) return;
            var cleanProg = String(progTitle || ch.title || "").replace(/\b(HD|FHD|4K|US|UK|EAST|WEST|LIVE|TV)\b/gi, "").trim();
            liveEpgData = {
                title: String(progTitle || ""),
                timeRange: String(timeR || ""),
                description: String(descStr || ""),
                posterUrl: String(curPoster || ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl || "")
            };
            if (curPoster && curPoster !== "") return;
            if (cleanProg.length < 2) return;
            sendTimedXhr("GET", "https://api.themoviedb.org/3/search/multi?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US&query=" + encodeURIComponent(cleanProg), null, null, 2500, function(stT, txtT) {
                if (!activeLiveChannel || String(activeLiveChannel.id || "") !== expectedId) return;
                if (stT >= 200 && stT < 400 && txtT) {
                    try {
                        var tj = JSON.parse(txtT);
                        var resArr = (tj && Array.isArray(tj.results)) ? tj.results : [];
                        for (var ti = 0; ti < resArr.length; ti++) {
                            var trItem = resArr[ti];
                            if (trItem && (trItem.backdrop_path || trItem.poster_path)) {
                                var artPath = trItem.backdrop_path ? ("https://image.tmdb.org/t/p/w780" + trItem.backdrop_path) : ("https://image.tmdb.org/t/p/w500" + trItem.poster_path);
                                liveEpgData = {
                                    title: String(liveEpgData.title || ""),
                                    timeRange: String(liveEpgData.timeRange || ""),
                                    description: String(liveEpgData.description || ""),
                                    posterUrl: artPath
                                };
                                break;
                            }
                        }
                    } catch (eTm) {}
                }
            });
        };
        var applyTvmazeEntries = function(entries) {
            if (!activeLiveChannel || String(activeLiveChannel.id || "") !== expectedId) return false;
            if (!Array.isArray(entries)) return false;
            var normCh = String(ch.title || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").replace(/\b(hd|fhd|uhd|4k|sd|us|uk|live|east|west|channel|tv|network)\b/g, "").replace(/[^a-z0-9]/g, "");
            if (normCh === "") return false;
            var nowMs = Date.now();
            var best = null;
            for (var ei = 0; ei < entries.length; ei++) {
                var e = entries[ei];
                if (!e || !e.show) continue;
                var netName = String((e.show.network && e.show.network.name) || (e.show.webChannel && e.show.webChannel.name) || "").toLowerCase().replace(/[^a-z0-9]/g, "");
                if (netName === "") continue;
                if (netName === normCh || netName.indexOf(normCh) >= 0 || normCh.indexOf(netName) >= 0) {
                    var st = e.airstamp ? Date.parse(e.airstamp) : 0;
                    var en = st + ((parseInt(e.runtime || 60, 10) || 60) * 60000);
                    if (st > 0 && nowMs >= st && nowMs <= en) { best = e; break; }
                    if (!best) best = e;
                }
            }
            if (best && best.show) {
                var pTitle = String(best.show.name || "");
                if (best.name && best.name !== pTitle) pTitle = pTitle + " · " + best.name;
                var pImg = (best.image && (best.image.original || best.image.medium)) || (best.show.image && (best.show.image.original || best.show.image.medium)) || "";
                var pDesc = String(best.summary || best.show.summary || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
                enrichArtFallback(pTitle, String(best.airtime || ""), pDesc, pImg);
                return true;
            }
            return false;
        };
        var runTvmazeEpg = function() {
            if (Array.isArray(liveTvmazeIndexCache) && (Date.now() - liveTvmazeIndexTs) < 600000) {
                if (!applyTvmazeEntries(liveTvmazeIndexCache)) {
                    enrichArtFallback(ch.epgTitle || "", ch.epgTimeRange || "", ch.epgDescription || "", ch.epgPosterUrl || "");
                }
                return;
            }
            sendTimedXhr("GET", "https://api.tvmaze.com/schedule?country=US", null, null, 2500, function(stTv, txtTv) {
                if (!activeLiveChannel || String(activeLiveChannel.id || "") !== expectedId) return;
                if (stTv >= 200 && stTv < 400 && txtTv) {
                    try {
                        var entries = JSON.parse(txtTv);
                        if (Array.isArray(entries)) {
                            liveTvmazeIndexCache = entries;
                            liveTvmazeIndexTs = Date.now();
                            if (applyTvmazeEntries(entries)) return;
                        }
                    } catch (eTv) {}
                }
                enrichArtFallback(ch.epgTitle || "", ch.epgTimeRange || "", ch.epgDescription || "", ch.epgPosterUrl || "");
            });
        };
        sendTimedXhr("GET", "http://127.0.0.1:3000/api/watched/epg?title=" + encodeURIComponent(String(ch.title || "")) + "&epgTitle=" + encodeURIComponent(String(ch.epgTitle || "")), null, null, 700, function(stL, txtL) {
            if (!activeLiveChannel || String(activeLiveChannel.id || "") !== expectedId) return;
            if (stL >= 200 && stL < 400 && txtL) {
                try {
                    var ej = JSON.parse(txtL);
                    var ejProg = String((ej && (ej.programTitle || ej.epgTitle)) || "");
                    var ejDesc = String((ej && (ej.programDescription || ej.description || ej.epgDescription)) || "");
                    var ejPoster = String((ej && ej.posterUrl) || "");
                    if (ej && (ejProg !== "" || ejPoster !== "" || ejDesc !== "")) {
                        liveEpgData = {
                            title: String(ejProg || ch.epgTitle || ""),
                            timeRange: String((ej && ej.timeRange) || ch.epgTimeRange || ""),
                            description: String(ejDesc || ch.epgDescription || ""),
                            posterUrl: String(ejPoster || ch.epgPosterUrl || ch.backdropUrl || ch.logoUrl || "")
                        };
                        return;
                    }
                } catch (eLe) {}
            }
            runTvmazeEpg();
        });
    }

    function recordLiveBufferStallAndMaybeStepDown() {
        var now = Date.now();
        if (liveStallWindowStart === 0 || (now - liveStallWindowStart) > 10000) {
            liveStallWindowStart = now;
            liveStallCount = 1;
            return;
        }
        liveStallCount += 1;
        if (liveStallCount >= 2) {
            liveStallCount = 0;
            liveStallWindowStart = now;
            var nextCap = preferredStreamBw > 1800000 ? 1800000 : (preferredStreamBw > 900000 ? 900000 : 1200000);
            preferredStreamBw = nextCap;
            if (typeof api !== "undefined" && api.memory) {
                try { api.memory.set("PREFERRED_STREAM_QUALITY_V1", String(nextCap)); } catch (eQ) {}
            }
        }
    }

    function isPopularLiveChannelQml(ch) {
        if (!ch) return false;
        if (ch.isFeaturedHeadline || isNbaLiveChannelQml(ch.title, ch.subtitle)) return true;
        var combined = (String(ch.title || "") + " " + String(ch.subtitle || "") + " " + String(ch.genre || "")).toLowerCase();
        return /\b(hbo|cinemax|showtime|starz|paramount|amc|tcm|tnt|tbs|fx|syfy|cnn|bbc|sky|fox|msnbc|cnbc|bloomberg|abc|nbc|cbs|euronews|al jazeera|france 24|telemundo|univision|espn|nba|nfl|mlb|nhl|ufc|formula 1|f1|fs1|fs2|bein|eurosport|dazn|tudn|discovery|nat geo|history|disney|cartoon network|nickelodeon|comedy central|mtv|bravo|hgtv|tlc|usa network|warner|adult swim)\b/i.test(combined);
    }

    function shuffleArrayQml(arr) {
        var copy = Array.isArray(arr) ? arr.slice(0) : [];
        for (var i = copy.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    }

    function buildRandomizedLivePoolQml(anchorCh, srcList) {
        var base = (Array.isArray(srcList) && srcList.length > 0) ? srcList : liveChannelsAll;
        var healthy = [];
        var i;
        for (i = 0; i < base.length; i++) {
            var c = base[i];
            if (!c || !c.id) continue;
            if (liveBrokenIds[String(c.id)]) continue;
            healthy.push(c);
        }
        if (healthy.length === 0) healthy = base.slice(0);
        var rest = [];
        for (i = 0; i < healthy.length; i++) {
            if (!anchorCh || String(healthy[i].id) !== String(anchorCh.id)) {
                rest.push(healthy[i]);
            }
        }
        if (rest.length <= 2 && liveChannelsAll.length > 2 && base !== liveChannelsAll) {
            base = liveChannelsAll;
            healthy = [];
            for (i = 0; i < base.length; i++) {
                var ch2 = base[i];
                if (!ch2 || !ch2.id) continue;
                if (liveBrokenIds[String(ch2.id)]) continue;
                healthy.push(ch2);
            }
            if (healthy.length === 0) healthy = base.slice(0);
            rest = [];
            for (i = 0; i < healthy.length; i++) {
                if (!anchorCh || String(healthy[i].id) !== String(anchorCh.id)) {
                    rest.push(healthy[i]);
                }
            }
        }
        var shuffled = shuffleArrayQml(rest);
        return anchorCh ? [anchorCh].concat(shuffled) : shuffled;
    }

    function buildSequentialLivePoolQml(srcList) {
        var base = (Array.isArray(srcList) && srcList.length > 0) ? srcList : liveChannelsAll;
        var out = [];
        var seen = {};
        for (var i = 0; i < base.length; i++) {
            var c = base[i];
            if (!c || !c.id) continue;
            var cid = String(c.id);
            if (seen[cid]) continue;
            seen[cid] = true;
            out.push(c);
        }
        return out;
    }

    function resolveLiveStreamUrlForChannel(ch, onResolved) {
        if (!ch) { if (onResolved) onResolved(""); return; }
        var cid = String(ch.id || "");
        var rawUrl = String(ch.streamUrl || ch.proxyHlsUrl || "").trim();
        if (cid !== "" && liveResolvedUrlCache[cid]) {
            if (onResolved) onResolved(String(liveResolvedUrlCache[cid]));
            return;
        }
        if (rawUrl !== "" && /\.(?:m3u8|mp4|webm|ts)(\?|$)/i.test(rawUrl)) {
            if (onResolved) onResolved(rawUrl);
            return;
        }
        if (ch.sourceProvider === "daddylive" && rawUrl !== "") {
            sendTimedXhr("GET", rawUrl, { "Referer": "https://thedaddy.li/" }, null, 3500, function(stD, htmlD) {
                if (stD >= 200 && stD < 400 && htmlD) {
                    var mDirect = htmlD.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i);
                    if (mDirect && mDirect[0]) {
                        if (cid !== "") liveResolvedUrlCache[cid] = mDirect[0];
                        if (onResolved) onResolved(mDirect[0]);
                        return;
                    }
                    var embM = htmlD.match(/<iframe[^>]+src=["']([^"']+)["']/i) || htmlD.match(/(https?:\/\/dembed\.[^"'\s<>\\]+)/i);
                    if (embM && embM[1]) {
                        var embUrl = embM[1].indexOf("//") === 0 ? ("https:" + embM[1]) : embM[1];
                        sendTimedXhr("GET", embUrl, { "Referer": rawUrl }, null, 3500, function(stE, htmlE) {
                            var m2 = (stE >= 200 && stE < 400 && htmlE) ? htmlE.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i) : null;
                            if (m2 && m2[0]) {
                                if (cid !== "") liveResolvedUrlCache[cid] = m2[0];
                                if (onResolved) onResolved(m2[0]);
                            } else if (onResolved) onResolved("");
                        });
                        return;
                    }
                }
                if (onResolved) onResolved("");
            });
            return;
        }
        if (ch.sourceProvider === "iptvweb" && rawUrl !== "") {
            sendTimedXhr("GET", rawUrl, { "Referer": "https://iptv-web.app/" }, null, 3500, function(stI, htmlI) {
                if (stI >= 200 && stI < 400 && htmlI) {
                    var cleanHtml = decodeEntities(htmlI);
                    var mI = cleanHtml.match(/https?:\/\/[^"'\s<>\\]+\.m3u8(?:\?[^"'\s<>\\]*)?/i);
                    if (mI && mI[0]) {
                        if (cid !== "") liveResolvedUrlCache[cid] = mI[0];
                        if (onResolved) onResolved(mI[0]);
                        return;
                    }
                }
                if (onResolved) onResolved("");
            });
            return;
        }
        if (onResolved) onResolved(rawUrl);
    }

    function safeAutoSkipLiveChannel(seq) {
        if (!liveTvFullscreen) return;
        if (seq !== liveSessionSeq || liveAutoSkipUsedSeq === seq) return;
        liveAutoSkipUsedSeq = seq;
        stepLiveChannel(liveLastZapDir, true);
    }

    function openLiveChannelFullscreen(ch, fastZap, customPool, modeOverride) {
        if (!ch || !ch.title) return;
        if (typeof triggerHaptic === "function") triggerHaptic(fastZap ? "toggle" : "launch");
        destroyPreviewPlayer();
        destroyFullscreenPlayer();
        liveControlsVisible = false;
        liveOsdHideTimer.stop();
        try { liveTvPlayer.stop(); } catch (eStopL0) {}
        liveSessionSeq += 1;
        var sessionSeqNow = liveSessionSeq;
        fullscreenVideo = false;
        liveChannelReady = false;
        liveStallCount = 0;
        liveStallWindowStart = 0;
        preverifiedLiveChannelId = "";
        livePreverifyDir = 1;
        livePreverifyTimer.stop();
        if (!fastZap) {
            liveZapMode = (modeOverride === "random") ? "random" : "sequential";
            liveSkipRetries = 0;
            liveControlIdx = 1;
            if (liveZapMode === "random") {
                liveZapPool = (Array.isArray(customPool) && customPool.length > 0) ? customPool : buildRandomizedLivePoolQml(ch, liveChannelsAll);
            } else {
                var seqBase = (Array.isArray(customPool) && customPool.length > 0) ? customPool : getFilteredLiveChannels();
                if (!seqBase || seqBase.length <= 1) seqBase = liveChannelsAll;
                liveZapPool = buildSequentialLivePoolQml(seqBase);
            }
        } else if (!Array.isArray(liveZapPool) || liveZapPool.length <= 1) {
            var fbPool = getFilteredLiveChannels();
            if (!fbPool || fbPool.length <= 1) fbPool = liveChannelsAll;
            liveZapPool = (liveZapMode === "random")
                ? buildRandomizedLivePoolQml(ch, liveChannelsAll)
                : buildSequentialLivePoolQml(fbPool);
        }
        var foundIdx = -1;
        for (var pi = 0; pi < liveZapPool.length; pi++) {
            if (liveZapPool[pi] && String(liveZapPool[pi].id) === String(ch.id)) { foundIdx = pi; break; }
        }
        if (foundIdx < 0) {
            if (liveZapMode === "random") {
                liveZapPool = buildRandomizedLivePoolQml(ch, liveChannelsAll);
                foundIdx = 0;
            } else {
                liveZapPool = [ch].concat(liveZapPool);
                foundIdx = 0;
            }
        }
        liveZapIndex = foundIdx;
        if (fastZap) {
            liveZapTransition = true;
            liveZapTimer.restart();
        } else {
            liveZapTransition = false;
        }
        activeLiveChannel = ch;
        var expectedLiveId = String(ch.id || "");
        var initialUrl = liveResolvedUrlCache[expectedLiveId] || String(ch.streamUrl || ch.proxyHlsUrl || "");
        var needsResolve = (ch.sourceProvider === "daddylive" || ch.sourceProvider === "iptvweb") && !/\.m3u8(\?|$)/i.test(initialUrl);
        activeLiveStream = needsResolve ? "" : initialUrl;
        liveControlsVisible = false;
        liveOsdHideTimer.stop();
        liveTvFullscreen = true;
        focusZone = "liveTvPlayer";
        Qt.callLater(function() { try { browserRoot.forceActiveFocus(); } catch (eF0) {} });
        recordLiveRecentChannel(ch.id);
        fetchLiveChannelEpgQml(ch);
        showLiveChannelBanner();
        liveAutoSkipTimer.restart();
        livePreverifyTimer.restart();
        if (typeof api !== "undefined" && api.memory && ch.id) {
            try { api.memory.set("LAST_LIVE_CHANNEL_ID", String(ch.id)); } catch (eLc) {}
        }
        if (needsResolve) {
            resolveLiveStreamUrlForChannel(ch, function(resolvedHls) {
                if (sessionSeqNow !== browserRoot.liveSessionSeq || !browserRoot.liveTvFullscreen || !browserRoot.activeLiveChannel || String(browserRoot.activeLiveChannel.id || "") !== expectedLiveId) return;
                if (resolvedHls && resolvedHls !== "") {
                    browserRoot.activeLiveStream = resolvedHls;
                    try { liveTvPlayer.play(); } catch (eLp2) {}
                } else {
                    browserRoot.safeAutoSkipLiveChannel(sessionSeqNow);
                }
            });
        } else {
            try { liveTvPlayer.play(); } catch (eLp) {}
        }
        if (activeTab === "livetv") Qt.callLater(rebuildFilteredStream);
    }

    function closeLiveTvFullscreen() {
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        liveSessionSeq += 1;
        liveTvFullscreen = false;
        liveZapTransition = false;
        liveChannelReady = false;
        liveControlsVisible = false;
        preverifiedLiveChannelId = "";
        livePreverifyDir = 1;
        activeLiveStream = "";
        liveZapPool = [];
        livePreverifyTimer.stop();
        liveProbeTimeoutTimer.stop();
        liveBannerTimer.stop();
        liveOsdHideTimer.stop();
        liveAutoSkipTimer.stop();
        liveZapTimer.stop();
        try { liveTvPlayer.stop(); } catch (eLs) {}
        focusZone = "grid";
    }

    function getFilteredLiveChannels() {
        var out = [];
        var g = String(selectedLiveGenre || "all").toLowerCase();
        var srcFilter = String(selectedLiveSourceFilter || "all").toLowerCase();
        for (var i = 0; i < liveChannelsAll.length; i++) {
            var ch = liveChannelsAll[i];
            if (!ch) continue;
            if (g === "ppv") {
                if (!isPpvLiveChannelQml(ch)) continue;
            } else if (g === "sources") {
                if (srcFilter !== "all" && String(ch.sourceProvider || "").toLowerCase() !== srcFilter) continue;
                if (srcFilter === "iptvweb" && selectedIptvCountry !== "" && String(ch.countryCode || "").toUpperCase() !== String(selectedIptvCountry).toUpperCase()) continue;
            } else if (g === "favorites") {
                if (!isLiveChannelFavorite(ch.id)) continue;
            } else if (g === "popular") {
                if (!isPopularLiveChannelQml(ch)) continue;
            } else if (g !== "" && g !== "all" && String(ch.genre || "").toLowerCase() !== g) {
                continue;
            }
            if (!matchesLetter(ch.title || "", activeLetter)) continue;
            out.push(ch);
        }
        var sortedOut = sortLiveTvChannelsQml(out);
        if (g === "sources" && srcFilter === "all") {
            var provRank = { "daddylive": 0, "iptvweb": 1, "watched": 2, "iptvorg": 3 };
            sortedOut.sort(function(a, b) {
                var pa = provRank[String((a && a.sourceProvider) || "watched")] !== undefined ? provRank[String((a && a.sourceProvider) || "watched")] : 4;
                var pb = provRank[String((b && b.sourceProvider) || "watched")] !== undefined ? provRank[String((b && b.sourceProvider) || "watched")] : 4;
                if (pa !== pb) return pa - pb;
                var ppvA = isPpvLiveChannelQml(a);
                var ppvB = isPpvLiveChannelQml(b);
                if (ppvA !== ppvB) return ppvA ? -1 : 1;
                var ta = String((a && a.title) || "").toLowerCase();
                var tb = String((b && b.title) || "").toLowerCase();
                return ta < tb ? -1 : (ta > tb ? 1 : 0);
            });
        }
        return sortedOut;
    }

    function stepLiveChannel(delta, isAutoSkip) {
        var dir = isAutoSkip ? (liveLastZapDir < 0 ? -1 : 1) : (delta < 0 ? -1 : 1);
        if (!isAutoSkip) {
            liveLastZapDir = dir;
            liveSkipRetries = 0;
        } else if (activeLiveChannel && activeLiveChannel.id) {
            liveBrokenIds[String(activeLiveChannel.id)] = true;
            liveProbeCache[String(activeLiveChannel.id)] = { ok: false, ts: Date.now() };
            liveSkipRetries += 1;
            if (liveSkipRetries >= 10) return;
        }
        var activeIdStr = activeLiveChannel && activeLiveChannel.id ? String(activeLiveChannel.id) : "";
        var seqSource = getFilteredLiveChannels();
        if (!seqSource || seqSource.length === 0) seqSource = liveChannelsAll;
        if (seqSource.length <= 2 && liveChannelsAll.length > 2) seqSource = liveChannelsAll;
        if (seqSource.length === 0) return;

        var pool = [];
        if (liveZapMode === "random") {
            pool = buildRandomizedLivePoolQml(activeLiveChannel, seqSource);
        } else {
            var rawSeq = buildSequentialLivePoolQml(seqSource);
            for (var si = 0; si < rawSeq.length; si++) {
                var sc = rawSeq[si];
                if (!sc || !sc.id) continue;
                var scId = String(sc.id);
                if (liveBrokenIds[scId] && scId !== activeIdStr) continue;
                pool.push(sc);
            }
            if (pool.length <= 1 && liveChannelsAll.length > 1) {
                pool = buildSequentialLivePoolQml(liveChannelsAll);
            }
        }
        if (pool.length === 0) pool = buildSequentialLivePoolQml(liveChannelsAll);
        liveZapPool = pool;
        if (pool.length === 0) return;
        if (pool.length === 1 && String(pool[0].id || "") === activeIdStr) return;

        if (!isAutoSkip && dir === livePreverifyDir && preverifiedLiveChannelId !== "" && !liveBrokenIds[preverifiedLiveChannelId]) {
            for (var pv = 0; pv < pool.length; pv++) {
                if (pool[pv] && String(pool[pv].id) === preverifiedLiveChannelId && String(pool[pv].id) !== activeIdStr) {
                    liveZapIndex = pv;
                    openLiveChannelFullscreen(pool[pv], true, pool, liveZapMode);
                    return;
                }
            }
        }
        var curIdx = -1;
        for (var ci = 0; ci < pool.length; ci++) {
            if (pool[ci] && String(pool[ci].id) === activeIdStr) { curIdx = ci; break; }
        }
        var base = curIdx >= 0 ? curIdx : Math.min(Math.max(0, liveZapIndex), pool.length - 1);
        for (var stepTry = 1; stepTry <= pool.length; stepTry++) {
            var nextIdx = (base + (dir * stepTry) + pool.length * 4) % pool.length;
            var cand = pool[nextIdx];
            if (!cand || !cand.id) continue;
            var candId = String(cand.id);
            if (pool.length > 1 && candId === activeIdStr) continue;
            if (!liveBrokenIds[candId] || stepTry === pool.length) {
                liveZapIndex = nextIdx;
                openLiveChannelFullscreen(cand, true, pool, liveZapMode);
                return;
            }
        }
    }

    function enterLiveTvMode() {
        if (typeof triggerHaptic === "function") triggerHaptic("launch");
        liveZapMode = "random";
        if (liveChannelsAll.length === 0) {
            fetchWatchedLiveChannels(function(chs) {
                if (chs && chs.length > 0) {
                    var randPool = shuffleArrayQml(chs);
                    var picked = randPool[0];
                    openLiveChannelFullscreen(picked, false, randPool, "random");
                } else {
                    activeTab = "livetv";
                    categoriesExpanded = false;
                    focusZone = "grid";
                    rebuildFilteredStream();
                }
            });
            return;
        }
        var randPoolNow = buildRandomizedLivePoolQml(null, liveChannelsAll);
        var target = randPoolNow.length > 0 ? randPoolNow[0] : liveChannelsAll[0];
        openLiveChannelFullscreen(target, false, randPoolNow, "random");
    }

    function fetchAniListAnimeFeed(pageNum, genreName, queryStr, onDone) {
        var vars = { page: Math.max(1, pageNum || 1), perPage: 24 };
        var gql = "query ($page: Int, $perPage: Int" + (genreName ? ", $genre: String" : "") + (queryStr ? ", $search: String" : "") + ") { Page(page: $page, perPage: $perPage) { pageInfo { hasNextPage } media(type: ANIME, sort: POPULARITY_DESC" + (genreName ? ", genre: $genre" : "") + (queryStr ? ", search: $search" : "") + ") { id title { english romaji native } format episodes seasonYear averageScore genres description coverImage { extraLarge large } bannerImage } } }";
        if (genreName) vars.genre = genreName;
        if (queryStr) vars.search = queryStr;
        var xhrA = new XMLHttpRequest();
        xhrA.onreadystatechange = function() {
            if (xhrA.readyState !== XMLHttpRequest.DONE) return;
            var added = [];
            if (xhrA.status >= 200 && xhrA.status < 400 && xhrA.responseText) {
                try {
                    var aj = JSON.parse(xhrA.responseText);
                    var pg = aj && aj.data && aj.data.Page ? aj.data.Page : null;
                    if (pg && pg.pageInfo) hasMoreAnime = Boolean(pg.pageInfo.hasNextPage);
                    var arr = pg && Array.isArray(pg.media) ? pg.media : [];
                    for (var i = 0; i < arr.length; i++) {
                        var n = arr[i];
                        if (!n || !n.id) continue;
                        var t = decodeEntities((n.title && (n.title.english || n.title.romaji || n.title.native)) || "Anime");
                        var poster = (n.coverImage && (n.coverImage.extraLarge || n.coverImage.large)) || "";
                        var back = n.bannerImage || poster;
                        var gs = ["Anime"];
                        if (Array.isArray(n.genres)) {
                            for (var gi = 0; gi < Math.min(2, n.genres.length); gi++) gs.push(String(n.genres[gi]));
                        }
                        var isMov = String(n.format || "").toUpperCase() === "MOVIE";
                        added.push({
                            id: String(n.id),
                            slug: "anime-" + String(n.id),
                            apiSlug: String(n.id),
                            mediaType: isMov ? "movie" : "series",
                            source: "Watched.cx Anime",
                            sourceProvider: "watched",
                            altId: "",
                            altSlug: "",
                            altProvider: "",
                            feedTag: "anime",
                            title: t,
                            year: n.seasonYear ? String(n.seasonYear) : "",
                            rating: n.averageScore ? (Number(n.averageScore) / 10).toFixed(1) : "",
                            genre: gs.join(" / "),
                            thumb: poster || back,
                            backdrop: back || poster,
                            overview: decodeEntities(String(n.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || (t + " streaming via Watched.cx Anime.")),
                            trailerId: "",
                            dmId: "",
                            pageUrl: "https://watched.cx/anime"
                        });
                    }
                    if (added.length > 0) {
                        var nextAni = animeItems.slice(0);
                        var seenAni = {};
                        var k;
                        for (k = 0; k < nextAni.length; k++) {
                            if (nextAni[k] && nextAni[k].slug) seenAni[nextAni[k].slug] = true;
                        }
                        for (k = 0; k < added.length; k++) {
                            if (added[k] && !seenAni[added[k].slug]) {
                                seenAni[added[k].slug] = true;
                                nextAni.push(added[k]);
                            }
                        }
                        animeItems = nextAni;
                        mergeStreamItems(added);
                    }
                } catch (eA) {}
            }
            if (typeof onDone === "function") onDone(added.length);
        };
        xhrA.onerror = function() { if (typeof onDone === "function") onDone(0); };
        xhrA.open("POST", "https://graphql.anilist.co");
        xhrA.setRequestHeader("Content-Type", "application/json");
        xhrA.setRequestHeader("Accept", "application/json");
        xhrA.send(JSON.stringify({ query: gql, variables: vars }));
    }

    function extractBalancedJsonBlock(text, openPos, openChar, closeChar) {
        if (!text || openPos < 0 || text.charAt(openPos) !== openChar) return "";
        var depth = 0;
        var inStr = false;
        var esc = false;
        for (var i = openPos; i < text.length; i++) {
            var ch = text.charAt(i);
            if (esc) { esc = false; continue; }
            if (ch === "\\" && inStr) { esc = true; continue; }
            if (ch === "\"") { inStr = !inStr; continue; }
            if (!inStr) {
                if (ch === openChar) depth++;
                else if (ch === closeChar) {
                    depth--;
                    if (depth === 0) return text.slice(openPos, i + 1);
                }
            }
        }
        return "";
    }

    function extractJsonAfterMarker(rscText, marker, openChar, closeChar) {
        if (!rscText || !marker) return null;
        var searchFrom = 0;
        while (searchFrom < rscText.length) {
            var idx = rscText.indexOf(marker, searchFrom);
            if (idx < 0) return null;
            var p = idx + marker.length;
            while (p < rscText.length && (rscText.charAt(p) === " " || rscText.charAt(p) === "\t" || rscText.charAt(p) === "\n" || rscText.charAt(p) === "\r")) p++;
            if (rscText.charAt(p) === openChar) {
                var slice = extractBalancedJsonBlock(rscText, p, openChar, closeChar);
                if (slice !== "") {
                    try { return JSON.parse(slice); } catch (eJ2) {}
                }
            }
            searchFrom = idx + marker.length;
        }
        return null;
    }

    function parseM3uPlaylistText(body, outList, seenUrls) {
        if (!body || body.indexOf("#EXTINF") < 0) return;
        var lines = String(body).split(/\r?\n/);
        var curTitle = "";
        var curLogo = "";
        var curGroup = "";
        var curTvgId = "";
        var addedHere = 0;
        for (var i = 0; i < lines.length && outList.length < 5000 && addedHere < 250; i++) {
            var ln = String(lines[i] || "").trim();
            if (ln.indexOf("#EXTINF:") === 0) {
                var commaPos = ln.lastIndexOf(",");
                curTitle = commaPos >= 0 ? ln.slice(commaPos + 1).trim() : "";
                var logoM = ln.match(/tvg-logo=["']([^"']+)["']/i);
                curLogo = logoM && logoM[1] ? logoM[1].trim() : "";
                var idM = ln.match(/tvg-id=["']([^"']+)["']/i);
                curTvgId = idM && idM[1] ? idM[1].trim() : "";
                var grpM = ln.match(/group-title=["']([^"']+)["']/i);
                curGroup = grpM && grpM[1] ? grpM[1].trim() : "";
            } else if (ln !== "" && ln.indexOf("#") !== 0 && (ln.indexOf("http://") === 0 || ln.indexOf("https://") === 0)) {
                if (!seenUrls[ln]) {
                    seenUrls[ln] = true;
                    addedHere += 1;
                    var cleanT = decodeEntities(curTitle || ("Live Channel #" + (outList.length + 1)))
                        .replace(/\(\s*\d+p\s*\)/gi, "")
                        .replace(/\[\s*Not 24\/7\s*\]/gi, "")
                        .replace(/\[\s*Geo-blocked\s*\]/gi, "")
                        .replace(/\s+/g, " ")
                        .trim();
                    var tl = (cleanT + " " + curGroup).toLowerCase();
                    var gName = "Entertainment";
                    if (isNbaLiveChannelQml(cleanT, curGroup) || tl.indexOf("sport") >= 0 || tl.indexOf("espn") >= 0 || tl.indexOf("fox sports") >= 0 || tl.indexOf("nfl") >= 0 || tl.indexOf("nba") >= 0 || tl.indexOf("deport") >= 0 || tl.indexOf("futbol") >= 0 || tl.indexOf("fútbol") >= 0 || tl.indexOf("tudn") >= 0) gName = "Sports";
                    else if (tl.indexOf("news") >= 0 || tl.indexOf("cnn") >= 0 || tl.indexOf("bbc") >= 0 || tl.indexOf("notic") >= 0 || tl.indexOf("telemundo") >= 0 || tl.indexOf("univision") >= 0) gName = "News";
                    else if (tl.indexOf("kid") >= 0 || tl.indexOf("cartoon") >= 0 || tl.indexOf("disney") >= 0 || tl.indexOf("nick") >= 0 || tl.indexOf("infant") >= 0) gName = "Kids & Cartoons";
                    outList.push({
                        id: "m3u-" + outList.length,
                        tvgId: curTvgId,
                        title: cleanT,
                        subtitle: decodeEntities(curGroup || gName) + " · LIVE TV",
                        genre: gName,
                        isLiveSport: gName === "Sports",
                        logoUrl: curLogo,
                        backdropUrl: curLogo,
                        epgTitle: "",
                        epgTimeRange: "",
                        epgDescription: "",
                        epgPosterUrl: "",
                        streamUrl: ln,
                        proxyHlsUrl: ln
                    });
                }
                curTitle = ""; curLogo = ""; curGroup = ""; curTvgId = "";
            }
        }
    }

    function isAdultChannelTitleQml(titleStr) {
        return /\b(18\+|xxx|adult|porn|erotic|playboy|brazzers|penthouse|hustler|vivid|naughty|hentai|nsfw|onlyfans)\b/i.test(String(titleStr || ""));
    }

    function parseDaddyLiveHtmlQml(html) {
        if (!html) return [];
        var items = [];
        var seen = {};
        var catChunks = String(html).split(/<div\s+class=["']schedule__category["']>/i);
        for (var cIdx = 1; cIdx < catChunks.length && items.length < 180; cIdx++) {
            var chunk = catChunks[cIdx];
            var catM = chunk.match(/<div\s+class=["']card__meta["']>([^<]+)<\/div>/i);
            var catName = decodeEntities((catM && catM[1]) ? catM[1] : "Sports").trim();
            if (isAdultChannelTitleQml(catName)) continue;
            var evChunks = chunk.split(/<div\s+class=["']schedule__event["']>/i);
            for (var eIdx = 1; eIdx < evChunks.length && items.length < 180; eIdx++) {
                var evHtml = evChunks[eIdx];
                var timeM = evHtml.match(/<span\s+class=["']schedule__time["'][^>]*>([^<]*)<\/span>/i);
                var titleM = evHtml.match(/<span\s+class=["']schedule__eventTitle["'][^>]*>([^<]+)<\/span>/i);
                var rawEvTitle = decodeEntities((titleM && titleM[1]) ? titleM[1] : "").trim();
                if (!rawEvTitle || isAdultChannelTitleQml(rawEvTitle)) continue;
                var evTime = decodeEntities((timeM && timeM[1]) ? timeM[1] : "").trim();
                var linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
                var lm;
                while ((lm = linkRe.exec(evHtml)) !== null) {
                    var href = lm[1] || "";
                    var numM = href.match(/[?&]id=(\d+)/i) || href.match(/stream-(\d+)/i);
                    if (!numM || !numM[1]) continue;
                    var chId = numM[1];
                    var absStreamPage = "https://thedaddy.li/stream/stream-" + chId + ".php";
                    var chLbl = decodeEntities(String(lm[2] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
                    var isPpv = /\b(ppv|ufc|boxing|wwe|aew|fight\s*night|main\s*event|wrestlemania|pay\s*per\s*view)\b/i.test(catName + " " + rawEvTitle);
                    var dedupeKey = "daddy-" + (isPpv ? "ppv-" : "ev-") + chId + "-" + rawEvTitle.slice(0, 14).replace(/[^a-z0-9]/gi, "");
                    if (seen[dedupeKey]) break;
                    seen[dedupeKey] = true;
                    items.push({
                        id: dedupeKey,
                        title: chLbl ? (rawEvTitle + " (" + chLbl + ")") : rawEvTitle,
                        subtitle: (isPpv ? "PPV EVENT" : catName) + (evTime ? (" · " + evTime) : "") + " · DaddyLive",
                        genre: "Live Sports",
                        isLiveSport: true,
                        isPpvEvent: isPpv,
                        isFeaturedHeadline: isPpv,
                        eventTime: evTime,
                        sourceProvider: "daddylive",
                        sourceLabel: isPpv ? "DaddyLive PPV" : "DaddyLive",
                        logoUrl: "",
                        backdropUrl: "",
                        streamUrl: absStreamPage,
                        proxyHlsUrl: absStreamPage
                    });
                    break;
                }
            }
        }
        return items;
    }

    function parseDaddy247HtmlQml(html) {
        if (!html) return [];
        var items = [];
        var seen = {};
        var cardRe = /<a[^>]+href=["']([^"']*watch\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        while ((m = cardRe.exec(String(html))) !== null && items.length < 220) {
            var chId = m[2];
            var inner = m[3] || "";
            var tM = inner.match(/<div\s+class=["']card__title["']>([\s\S]*?)<\/div>/i);
            var title = decodeEntities((tM && tM[1]) ? tM[1] : inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
            if (!title || isAdultChannelTitleQml(title)) continue;
            var key = chId + "-" + title.toLowerCase();
            if (seen[key]) continue;
            seen[key] = true;
            var isPpv = /\b(ppv|ufc|boxing|wwe|aew|fight)\b/i.test(title);
            var tl = title.toLowerCase();
            var gName = "Entertainment";
            if (isPpv || isNbaLiveChannelQml(title, "") || tl.indexOf("sport") >= 0 || tl.indexOf("espn") >= 0 || tl.indexOf("nfl") >= 0) gName = "Sports";
            else if (tl.indexOf("news") >= 0 || tl.indexOf("cnn") >= 0 || tl.indexOf("bbc") >= 0 || tl.indexOf("fox news") >= 0) gName = "News";
            else if (tl.indexOf("cartoon") >= 0 || tl.indexOf("disney") >= 0 || tl.indexOf("nick") >= 0) gName = "Kids & Cartoons";
            var streamPage = "https://thedaddy.li/stream/stream-" + chId + ".php";
            items.push({
                id: "daddy-247-" + chId,
                title: title,
                subtitle: (isPpv ? "PPV Event" : gName) + " · DaddyLive 24/7",
                genre: gName,
                isLiveSport: isPpv || gName === "Sports",
                isPpvEvent: isPpv,
                sourceProvider: "daddylive",
                sourceLabel: "DaddyLive",
                logoUrl: "",
                backdropUrl: "",
                streamUrl: streamPage,
                proxyHlsUrl: streamPage
            });
        }
        return items;
    }

    function parseIptvWebSitemapCountriesQml(xmlText) {
        if (!xmlText) return [];
        var counts = {};
        var re = /https?:\/\/iptv-web\.app\/([A-Z]{2})\/([^<\s"]*)/g;
        var m;
        while ((m = re.exec(String(xmlText))) !== null) {
            var code = String(m[1] || "").toUpperCase();
            if (code === "") continue;
            counts[code] = (counts[code] || 0) + (m[2] ? 1 : 0);
        }
        var out = [];
        var specialNames = {
            "PR": "Puerto Rico", "US": "United States", "DO": "Dominican Republic", "MX": "Mexico",
            "ES": "Spain", "AR": "Argentina", "CO": "Colombia", "CL": "Chile", "PE": "Peru",
            "VE": "Venezuela", "EC": "Ecuador", "GT": "Guatemala", "CU": "Cuba", "CR": "Costa Rica",
            "PA": "Panama", "UY": "Uruguay", "GB": "United Kingdom", "UK": "United Kingdom",
            "CA": "Canada", "BR": "Brazil", "FR": "France", "DE": "Germany", "IT": "Italy",
            "PT": "Portugal", "JP": "Japan", "KR": "South Korea", "IN": "India", "AU": "Australia"
        };
        for (var k in counts) {
            if (!Object.prototype.hasOwnProperty.call(counts, k)) continue;
            out.push({ code: k, country: specialNames[k] || k, channelCount: Math.max(1, counts[k]) });
        }
        out.sort(function(a, b) {
            if (a.code === "PR" && b.code !== "PR") return -1;
            if (b.code === "PR" && a.code !== "PR") return 1;
            if (a.code === "US" && b.code !== "US") return -1;
            if (b.code === "US" && a.code !== "US") return 1;
            return a.country < b.country ? -1 : (a.country > b.country ? 1 : 0);
        });
        return out;
    }

    function parseIptvWebCountryChannelsQml(html, countryCode, countryName) {
        if (!html) return [];
        var code = String(countryCode || "PR").toUpperCase();
        var cName = countryName || (code === "PR" ? "Puerto Rico" : code);
        var out = [];
        var seen = {};
        var cardRe = /<a[^>]+data-channel-card[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        while ((m = cardRe.exec(String(html))) !== null) {
            var href = decodeEntities(m[1] || "").trim();
            var inner = m[2] || "";
            if (!href || seen[href]) continue;
            seen[href] = true;
            var imgM = inner.match(/<img[^>]+src=["']([^"']+)["']/i);
            var rawLogo = (imgM && imgM[1]) ? imgM[1].trim() : "";
            var txtLbl = decodeEntities(inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
            var slugPart = decodeURIComponent(href.replace(/\/+$/, "").split("/").pop() || "").replace(/\.[a-z]{2,4}$/i, "").replace(/[-_]+/g, " ").trim();
            var title = (txtLbl.length >= 2 ? txtLbl : slugPart) || (code + " Channel " + (out.length + 1));
            if (isAdultChannelTitleQml(title)) continue;
            var absPage = href.indexOf("http") === 0 ? href : ("https://iptv-web.app" + (href.indexOf("/") === 0 ? "" : "/") + href);
            var tl = (title + " " + cName).toLowerCase();
            var gName = "Entertainment";
            if (isNbaLiveChannelQml(title, "") || tl.indexOf("sport") >= 0 || tl.indexOf("espn") >= 0 || tl.indexOf("deport") >= 0) gName = "Sports";
            else if (tl.indexOf("news") >= 0 || tl.indexOf("notic") >= 0 || tl.indexOf("telemundo") >= 0 || tl.indexOf("univision") >= 0 || tl.indexOf("wapa") >= 0) gName = "News";
            else if (tl.indexOf("kid") >= 0 || tl.indexOf("cartoon") >= 0 || tl.indexOf("disney") >= 0) gName = "Kids & Cartoons";
            var idClean = href.replace(/[^a-z0-9]/gi, "").slice(0, 24);
            out.push({
                id: "iptvweb-" + code + "-" + idClean,
                title: title,
                subtitle: cName + " · IPTV-Web",
                genre: gName,
                isLiveSport: gName === "Sports",
                countryCode: code,
                countryName: cName,
                sourceProvider: "iptvweb",
                sourceLabel: "IPTV-Web (" + cName + ")",
                logoUrl: rawLogo,
                backdropUrl: rawLogo,
                streamUrl: absPage,
                proxyHlsUrl: absPage
            });
        }
        return out;
    }

    function mergeLiveChannelsBatch(incomingList) {
        if (!Array.isArray(incomingList) || incomingList.length === 0) return;
        var combined = liveChannelsAll.slice(0);
        var seenIds = {};
        var seenTitles = {};
        var i;
        for (i = 0; i < combined.length; i++) {
            var ex = combined[i];
            if (!ex) continue;
            if (ex.id) seenIds[String(ex.id)] = true;
            if (ex.title) seenTitles[String(ex.title).toLowerCase() + "::" + String(ex.sourceProvider || "")] = true;
        }
        for (i = 0; i < incomingList.length; i++) {
            var cand = incomingList[i];
            if (!cand || !cand.title || isAdultChannelTitleQml(cand.title)) continue;
            var cid = String(cand.id || "");
            var tk = String(cand.title).toLowerCase() + "::" + String(cand.sourceProvider || "");
            if ((cid !== "" && seenIds[cid]) || seenTitles[tk]) continue;
            if (cid !== "") seenIds[cid] = true;
            seenTitles[tk] = true;
            combined.push(cand);
        }
        liveChannelsAll = sortLiveTvChannelsQml(combined);
        liveTvNeedsAuth = false;
        if (typeof api !== "undefined" && api.memory && liveChannelsAll.length > 0) {
            try { api.memory.set("LIVE_CHANNELS_CACHE_V1", JSON.stringify({ ts: Date.now(), items: liveChannelsAll.slice(0, 220) })); } catch (eLcSave) {}
        }
        if (activeTab === "livetv") rebuildFilteredStream();
    }

    function selectIptvWebCountryQml(countryCode) {
        var code = String(countryCode || "PR").toUpperCase();
        selectedIptvCountry = code;
        selectedLiveSourceFilter = "iptvweb";
        currentPage = 0;
        pendingGridIdx = 0;
        rebuildFilteredStream();
        var cLabel = code;
        for (var ci = 0; ci < iptvWebCountries.length; ci++) {
            if (iptvWebCountries[ci] && iptvWebCountries[ci].code === code) {
                cLabel = iptvWebCountries[ci].country || code;
                break;
            }
        }
        sendTimedXhr("GET", "https://iptv-web.app/" + encodeURIComponent(code) + "/", { "Referer": "https://iptv-web.app/" }, null, 4000, function(st, html) {
            if (st >= 200 && st < 400 && html) {
                var parsedC = parseIptvWebCountryChannelsQml(html, code, cLabel);
                if (parsedC.length > 0) mergeLiveChannelsBatch(parsedC);
            }
        });
    }

    function fetchWatchedLiveChannels(onDone) {
        if (liveChannelsBusy) return;
        liveChannelsBusy = true;
        var notified = false;
        var notifyOnce = function(itemsNow) {
            if (notified) return;
            notified = true;
            if (typeof onDone === "function") onDone(itemsNow);
        };
        var finishAll = function() {
            liveEntryTimeoutTimer.stop();
            liveEntryTimeoutTimer.pendingDoneFn = null;
            liveChannelsBusy = false;
            if (liveChannelsAll.length === 0) liveTvNeedsAuth = true;
            notifyOnce(liveChannelsAll);
        };
        var parseSchedulePayload = function(txt) {
            try {
                var j = JSON.parse(txt);
                if (j && Array.isArray(j.items)) return j.items;
            } catch (eJ) {}
            return [];
        };

        var runRemoteParallel = function() {
            var pending = 5;
            liveEntryTimeoutTimer.pendingDoneFn = function() {
                if (!notified && liveChannelsAll.length > 0) {
                    notifyOnce(liveChannelsAll);
                } else {
                    finishAll();
                }
            };
            liveEntryTimeoutTimer.restart();
            var markDone = function(newBatch) {
                if (Array.isArray(newBatch) && newBatch.length > 0) {
                    mergeLiveChannelsBatch(newBatch);
                    if (!notified && liveChannelsAll.length >= 1) {
                        liveEntryTimeoutTimer.stop();
                        liveEntryTimeoutTimer.pendingDoneFn = null;
                        notifyOnce(liveChannelsAll);
                    }
                }
                pending--;
                if (pending <= 0) finishAll();
            };

            // 1) DaddyLive PPV + Live Sports Schedule + 24/7 Channels
            sendTimedXhr("GET", "https://thedaddy.li/index.php", { "Referer": "https://thedaddy.li/" }, null, 4000, function(stD1, htmlD1) {
                var listD1 = (stD1 >= 200 && stD1 < 400 && htmlD1) ? parseDaddyLiveHtmlQml(htmlD1) : [];
                markDone(listD1);
            });
            sendTimedXhr("GET", "https://thedaddy.li/24-7-channels.php", { "Referer": "https://thedaddy.li/" }, null, 4000, function(stD2, htmlD2) {
                var listD2 = (stD2 >= 200 && stD2 < 400 && htmlD2) ? parseDaddy247HtmlQml(htmlD2) : [];
                markDone(listD2);
            });

            // 2) IPTV-Web Sitemap (Puerto Rico PR first) + initial PR / selected country channels
            sendTimedXhr("GET", "https://iptv-web.app/sitemap-0.xml", null, null, 3500, function(stSm, xmlSm) {
                if (stSm >= 200 && stSm < 400 && xmlSm) {
                    var countries = parseIptvWebSitemapCountriesQml(xmlSm);
                    if (countries.length > 0) iptvWebCountries = countries;
                }
            });
            var initCode = String(selectedIptvCountry || "PR").toUpperCase();
            sendTimedXhr("GET", "https://iptv-web.app/" + initCode + "/", { "Referer": "https://iptv-web.app/" }, null, 4000, function(stIw, htmlIw) {
                var listIw = (stIw >= 200 && stIw < 400 && htmlIw) ? parseIptvWebCountryChannelsQml(htmlIw, initCode, initCode === "PR" ? "Puerto Rico" : initCode) : [];
                markDone(listIw);
            });

            // 3) Watched.cx Live RSC
            sendTimedXhr("GET", "https://watched.cx/live", { "RSC": "1" }, null, 3800, function(stW, bodyW) {
                var seedCombined = [];
                if (stW >= 200 && stW < 400 && bodyW && bodyW.indexOf("\"leases\"") >= 0) {
                    try {
                        var sched = extractJsonAfterMarker(bodyW, "\"schedule\":", "[", "]") || [];
                        var leases = extractJsonAfterMarker(bodyW, "\"leases\":", "{", "}") || {};
                        var featArr = extractJsonAfterMarker(bodyW, "\"featured\":", "[", "]") || [];
                        var featIds = {};
                        for (var fi = 0; fi < featArr.length; fi++) {
                            if (featArr[fi] && featArr[fi].event && featArr[fi].event.id) featIds[String(featArr[fi].event.id)] = featArr[fi].event;
                        }
                        for (var i = 0; i < sched.length; i++) {
                            var ev = sched[i];
                            if (!ev || !Array.isArray(ev.sources)) continue;
                            var streamUrl = "";
                            var logoHint = "";
                            for (var si = 0; si < ev.sources.length; si++) {
                                var srcObj = ev.sources[si];
                                var pk = srcObj && (srcObj.playbackId !== undefined ? String(srcObj.playbackId) : String(srcObj.streamUrl || ""));
                                if (pk && leases[pk] && leases[pk].url) { streamUrl = String(leases[pk].url); logoHint = String(srcObj.logo || ""); break; }
                            }
                            if (streamUrl === "") continue;
                            var sg = String(ev.sportGroup || ev.sport || "").toLowerCase();
                            var isTv = (sg === "all" || String(ev.id || "").indexOf("live-") === 0);
                            if (!isTv) {
                                if (!ev.isLive && String(ev.status || "").toLowerCase() !== "in") continue;
                                var featEv = featIds[String(ev.id || "")];
                                var spArt = (featEv && featEv.eventArtUrl) ? String(featEv.eventArtUrl) : "";
                                var spLogo = String((ev.home && ev.home.logo) || (ev.away && ev.away.logo) || spArt || "");
                                if (spLogo.indexOf("/") === 0) spLogo = "https://watched.cx" + spLogo;
                                seedCombined.push({
                                    id: "sport-" + String(ev.id),
                                    title: decodeEntities(ev.title || ev.shortName || "Live Sports"),
                                    subtitle: String(ev.league || ev.sportGroup || "LIVE SPORTS").toUpperCase() + (ev.statusDetail ? (" · " + ev.statusDetail) : ""),
                                    genre: "Live Sports",
                                    isLiveSport: true,
                                    isFeaturedHeadline: Boolean(featEv),
                                    sourceProvider: "watched",
                                    sourceLabel: "Watched.cx Live",
                                    logoUrl: spLogo,
                                    backdropUrl: spArt.indexOf("/") === 0 ? ("https://watched.cx" + spArt) : (spArt || spLogo),
                                    streamUrl: streamUrl,
                                    proxyHlsUrl: streamUrl
                                });
                            } else {
                                var titleStr = decodeEntities(ev.title || (ev.home && ev.home.name) || ev.shortName || "Live Channel");
                                var tl = titleStr.toLowerCase();
                                var gName = "Entertainment";
                                if (tl.indexOf("cartoon") >= 0 || tl.indexOf("disney") >= 0 || tl.indexOf("nick") >= 0) gName = "Kids & Cartoons";
                                else if (tl.indexOf("news") >= 0 || tl.indexOf("cnn") >= 0 || tl.indexOf("msnbc") >= 0 || tl.indexOf("bbc") >= 0) gName = "News";
                                else if (tl.indexOf("espn") >= 0 || tl.indexOf("sport") >= 0 || tl.indexOf("nfl") >= 0 || tl.indexOf("nba") >= 0 || tl.indexOf("fs1") >= 0) gName = "Sports";
                                var chLogo = String((ev.home && ev.home.logo) || logoHint || "");
                                if (chLogo.indexOf("/") === 0) chLogo = "https://watched.cx" + chLogo;
                                seedCombined.push({
                                    id: "tv-" + String(ev.id),
                                    title: titleStr,
                                    subtitle: gName + " · Watched.cx Live",
                                    genre: gName,
                                    isLiveSport: false,
                                    sourceProvider: "watched",
                                    sourceLabel: "Watched.cx Live",
                                    logoUrl: chLogo,
                                    backdropUrl: chLogo,
                                    streamUrl: streamUrl,
                                    proxyHlsUrl: streamUrl
                                });
                            }
                        }
                    } catch (eW) {}
                }
                markDone(seedCombined);
            });

            // 4) Public IPTV-org US / PR fallback M3U
            sendTimedXhr("GET", "https://iptv-org.github.io/iptv/countries/us.m3u", null, null, 3800, function(stM, txtM) {
                var m3uItems = [];
                var seenUrls = {};
                if (stM >= 200 && stM < 400 && txtM) {
                    parseM3uPlaylistText(txtM, m3uItems, seenUrls);
                    for (var mi = 0; mi < m3uItems.length; mi++) {
                        m3uItems[mi].sourceProvider = "iptvorg";
                        m3uItems[mi].sourceLabel = "Public IPTV";
                    }
                }
                markDone(m3uItems);
            });
        };

        // Fast 700ms localhost backend check so Android devices never wait 2 minutes when no local server is running
        sendTimedXhr("GET", "http://127.0.0.1:3000/api/watched/live", null, null, 700, function(stL, txtL) {
            if (stL >= 200 && stL < 400 && txtL) {
                var parsedLocal = parseSchedulePayload(txtL);
                if (parsedLocal.length > 0) {
                    liveChannelsAll = sortLiveTvChannelsQml(parsedLocal);
                    liveChannelsBusy = false;
                    liveTvNeedsAuth = false;
                    if (activeTab === "livetv") rebuildFilteredStream();
                    notifyOnce(liveChannelsAll);
                    return;
                }
            }
            runRemoteParallel();
        });
    }

    function seekFullscreenRelative(deltaMs) {
        if (!fullscreenVideo) return;
        wakePlayerOsd();
        try {
            if (fullscreenVideoPlayer && fullscreenVideoPlayer.seekable && fullscreenVideoPlayer.duration > 0) {
                var nextPos = Math.max(0, Math.min(fullscreenVideoPlayer.duration - 500, fullscreenVideoPlayer.position + deltaMs));
                fullscreenVideoPlayer.seek(nextPos);
            }
        } catch (e) {}
    }

    function toggleFullscreenPlayPause() {
        if (!fullscreenVideo) return;
        wakePlayerOsd();
        try {
            if (fullscreenVideoPlayer.playbackState === MediaPlayer.PlayingState) {
                fullscreenVideoPlayer.pause();
            } else {
                fullscreenVideoPlayer.play();
            }
        } catch (e) {}
    }

    function startCassetteScrub(dir) {
        if (!fullscreenVideo) return;
        scrubDirection = dir;
        wakePlayerOsd();
        if (dir !== 0 && !cassetteScrubTimer.running) cassetteScrubTimer.start();
        else if (dir === 0) cassetteScrubTimer.stop();
    }

    function stopCassetteScrub() {
        scrubDirection = 0;
        cassetteScrubTimer.stop();
    }

    Timer {
        id: cassetteScrubTimer
        interval: 65
        repeat: true
        onTriggered: {
            if (!browserRoot.fullscreenVideo || browserRoot.scrubDirection === 0) {
                stop();
                return;
            }
            browserRoot.wakePlayerOsd();
            try {
                if (fullscreenVideoPlayer && fullscreenVideoPlayer.seekable && fullscreenVideoPlayer.duration > 0) {
                    var step = browserRoot.scrubDirection * 2400;
                    var nextP = Math.max(0, Math.min(fullscreenVideoPlayer.duration - 400, fullscreenVideoPlayer.position + step));
                    fullscreenVideoPlayer.seek(nextP);
                }
            } catch (e) {}
        }
    }

    function playEpisodeOffset(delta) {
        if (!episodesModel || episodesModel.count === 0) return;
        var nextIdx = selectedEpisodeIdx + delta;
        if (nextIdx < 0 || nextIdx >= episodesModel.count) return;
        var ep = episodesModel.get(nextIdx);
        if (!ep || !ep.eid) return;
        try {
            if (fullscreenVideoPlayer && detailItem && detailItem.title) {
                saveItemPlaybackProgress(detailItem, fullscreenVideoPlayer.position || 0, fullscreenVideoPlayer.duration || 0);
            }
        } catch (eSvEp) {}
        selectedEpisodeIdx = nextIdx;
        resumePromptOpen = false;
        pendingResumeMs = 0;
        currentFsPosMs = 0;
        currentFsDurMs = 0;
        seekOnReadyMs = 0;
        lastProgressSavedAt = 0;
        detailPlayUrl = "";
        streamsLoading = true;
        fullscreenPending = true;
        fullscreenStatusText = tr("Loading episode ") + (nextIdx + 1) + "...";
        stopCassetteScrub();
        osdVisible = false;
        osdHideTimer.stop();
        showFullscreenIntroOverlays();
        loadPlayerSourcesByPostId(ep.eid, detailItem.title, true, detailItem.sourceProvider || "lamovie");
    }

    function loadSavedFavorites() {
        var raw = (typeof api !== "undefined" && api.memory && api.memory.has("BROWSER_FAVORITES")) ? String(api.memory.get("BROWSER_FAVORITES")) : "[]";
        var arr = [];
        try {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) arr = parsed;
        } catch (e) { arr = []; }
        savedFavorites = arr;
    }

    function loadSavedDownloads() {
        var raw = (typeof api !== "undefined" && api.memory && api.memory.has("NETFLIX_DOWNLOADS")) ? String(api.memory.get("NETFLIX_DOWNLOADS")) : "[]";
        var arr = [];
        try {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) arr = parsed;
        } catch (e) { arr = []; }
        savedDownloads = arr;
    }

    function isDownloadedItem(slugOrUrl) {
        for (var i = 0; i < savedDownloads.length; i++) {
            var it = savedDownloads[i];
            if (it && (it.slug === slugOrUrl || it.url === slugOrUrl)) return true;
        }
        return false;
    }

    function toggleDownloadItem() {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        var target = detailOpen ? detailItem : (pageStreamModel.count > 0 && gridIndex < pageStreamModel.count ? pageStreamModel.get(gridIndex) : null);
        if (!target) return;
        var key = String(target.slug || target.pageUrl || target.title || "");
        if (key === "") return;
        var dlDir = (typeof settings !== "undefined" && settings.downloadsLocation) ? String(settings.downloadsLocation) : "/storage/emulated/0/Download/ParadiseTV";
        var next = [];
        var found = false;
        for (var i = 0; i < savedDownloads.length; i++) {
            var d = savedDownloads[i];
            if (!d) continue;
            if (d.slug === key || d.url === key) { found = true; }
            else { next.push(d); }
        }
        if (!found) {
            next.unshift({
                id: String(target.id || ""),
                slug: String(target.slug || key),
                apiSlug: String(target.apiSlug || ""),
                url: String(target.pageUrl || key),
                label: String(target.title || key),
                title: String(target.title || key),
                mediaType: String(target.mediaType || "movie"),
                source: String(target.source || "LaMovie"),
                sourceProvider: String(target.sourceProvider || "lamovie"),
                altId: String(target.altId || ""),
                altSlug: String(target.altSlug || ""),
                altProvider: String(target.altProvider || ""),
                year: String(target.year || ""),
                rating: String(target.rating || ""),
                genre: String(target.genre || ""),
                thumb: String(target.thumb || ""),
                backdrop: String(target.backdrop || target.thumb || ""),
                overview: String(target.overview || ""),
                trailerId: String(target.trailerId || ""),
                dmId: String(target.dmId || ""),
                pageUrl: String(target.pageUrl || key),
                savedDir: dlDir,
                savedAt: Date.now()
            });
        }
        savedDownloads = next;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_DOWNLOADS", JSON.stringify(next)); } catch (eD) {}
        }
        if (activeTab === "downloads") rebuildFilteredStream();
    }

    function loadContinueWatching() {
        var raw = (typeof api !== "undefined" && api.memory && api.memory.has("NETFLIX_HISTORY")) ? String(api.memory.get("NETFLIX_HISTORY")) : "[]";
        var arr = [];
        try {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) arr = parsed;
        } catch (e) { arr = []; }
        continueWatching = arr;
    }

    function recordContinueWatching(item) {
        if (!item || !item.title) return;
        var key = String(item.slug || item.pageUrl || item.title);
        var next = [{
            id: String(item.id || ""),
            slug: key,
            apiSlug: String(item.apiSlug || ""),
            mediaType: String(item.mediaType || "movie"),
            source: String(item.source || "LaMovie"),
            sourceProvider: String(item.sourceProvider || "lamovie"),
            altId: String(item.altId || ""),
            altSlug: String(item.altSlug || ""),
            altProvider: String(item.altProvider || ""),
            title: String(item.title || ""),
            year: String(item.year || ""),
            rating: String(item.rating || ""),
            genre: String(item.genre || ""),
            thumb: String(item.thumb || item.backdrop || ""),
            backdrop: String(item.backdrop || item.thumb || ""),
            overview: String(item.overview || ""),
            trailerId: String(item.trailerId || ""),
            dmId: String(item.dmId || ""),
            pageUrl: String(item.pageUrl || "https://lamovie.org")
        }];
        for (var i = 0; i < continueWatching.length && next.length < 24; i++) {
            var cur = continueWatching[i];
            if (cur && cur.slug !== key) next.push(cur);
        }
        continueWatching = next;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_HISTORY", JSON.stringify(next)); } catch (e) {}
        }
    }

    function isFavoriteItem(slugOrUrl) {
        for (var i = 0; i < savedFavorites.length; i++) {
            var it = savedFavorites[i];
            if (it && (it.slug === slugOrUrl || it.url === slugOrUrl)) return true;
        }
        return false;
    }

    function toggleFavorite() {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        var target = detailOpen ? detailItem : (pageStreamModel.count > 0 && gridIndex < pageStreamModel.count ? pageStreamModel.get(gridIndex) : null);
        if (!target) return;
        var key = String(target.slug || target.pageUrl || target.title || "");
        if (key === "") return;
        var next = [];
        var found = false;
        for (var i = 0; i < savedFavorites.length; i++) {
            var f = savedFavorites[i];
            if (!f) continue;
            if (f.slug === key || f.url === key) { found = true; }
            else { next.push(f); }
        }
        if (!found) {
            next.unshift({
                id: String(target.id || ""),
                slug: String(target.slug || key),
                apiSlug: String(target.apiSlug || ""),
                url: String(target.pageUrl || key),
                label: String(target.title || key),
                title: String(target.title || key),
                mediaType: String(target.mediaType || "movie"),
                source: String(target.source || "LaMovie"),
                sourceProvider: String(target.sourceProvider || "lamovie"),
                altId: String(target.altId || ""),
                altSlug: String(target.altSlug || ""),
                altProvider: String(target.altProvider || ""),
                year: String(target.year || ""),
                rating: String(target.rating || ""),
                genre: String(target.genre || ""),
                thumb: String(target.thumb || ""),
                backdrop: String(target.backdrop || target.thumb || ""),
                overview: String(target.overview || ""),
                trailerId: String(target.trailerId || ""),
                dmId: String(target.dmId || ""),
                pageUrl: String(target.pageUrl || key)
            });
        }
        savedFavorites = next;
        if (typeof api !== "undefined" && api.memory) {
            api.memory.set("BROWSER_FAVORITES", JSON.stringify(next));
        }
        if (activeTab === "favorites") rebuildFilteredStream();
    }

    function normalizeMediaImage(rawPath, siteOrigin) {
        var p = String(rawPath || "").trim();
        if (p === "") return "";
        if (p.indexOf("http://") === 0 || p.indexOf("https://") === 0) return p;
        if (p.indexOf("//") === 0) return "https:" + p;
        if (siteOrigin === "fanpelis") {
            return "https://fanpelis.to/wp-content/uploads" + (p.indexOf("/") === 0 ? p : "/" + p);
        }
        return "https://lamovie.org/wp-content/uploads" + (p.indexOf("/") === 0 ? p : "/" + p);
    }

    function parseProviderList(jsonText, mediaType, providerName) {
        var out = [];
        var isFp = (providerName === "fanpelis");
        var totalPagesOut = 0;
        try {
            var parsed = JSON.parse(jsonText);
            if (parsed && parsed.data && parsed.data.pagination) {
                var pg = parsed.data.pagination;
                totalPagesOut = parseInt(pg.last_page || pg.totalPages || pg.total_pages || 0, 10) || 0;
            }
            var posts = (parsed && parsed.data && Array.isArray(parsed.data.posts)) ? parsed.data.posts
                      : (parsed && Array.isArray(parsed.posts) ? parsed.posts
                      : (Array.isArray(parsed) ? parsed : []));
            for (var i = 0; i < posts.length; i++) {
                var p = posts[i];
                if (!p) continue;
                var pid = String(p._id || p.id || p.slug || i);
                var title = decodeEntities(p.title || p.name || "");
                if (title === "") continue;
                var rawType = String(p.type || p.post_type || "").toLowerCase();
                var resolvedType = (rawType === "tvshows" || rawType === "series" || mediaType === "series") ? "series" : "movie";
                var imgs = p.images || {};
                var poster = normalizeMediaImage(imgs.poster || p.poster || p.image || "", providerName);
                var back = normalizeMediaImage(imgs.backdrop || p.backdrop || imgs.poster || p.poster || "", providerName);
                var yr = p.release_date ? String(p.release_date).slice(0, 4) : (p.year ? String(p.year) : "");
                var rate = p.rating ? String(p.rating) : (p.vote_average ? Number(p.vote_average).toFixed(1) : "");
                var gmap = isFp ? fanpelisGenreMap : lamovieGenreMap;
                var genreStr = resolvedType === "series" ? "Series" : "Películas";
                if (Array.isArray(p.genres) && p.genres.length > 0) {
                    var gnames = [];
                    for (var g = 0; g < Math.min(3, p.genres.length); g++) {
                        var gv = p.genres[g];
                        var gName = "";
                        if (typeof gv === "number" || typeof gv === "string") {
                            gName = gmap[String(gv)] || lamovieGenreMap[String(gv)] || (typeof gv === "string" && isNaN(Number(gv)) ? gv : "");
                        } else if (gv && gv.name) {
                            gName = String(gv.name);
                        }
                        if (gName !== "") gnames.push(gName);
                    }
                    if (gnames.length > 0) genreStr = gnames.join(" / ");
                }
                var slugVal = String(p.slug || pid);
                var prefix = isFp ? "fp-" : "lm-";
                var originBase = isFp ? "https://fanpelis.to/" : "https://lamovie.org/";
                out.push({
                    id: pid,
                    slug: prefix + resolvedType + "-" + pid,
                    apiSlug: slugVal,
                    mediaType: resolvedType,
                    source: isFp ? "Fanpelis" : "LaMovie",
                    sourceProvider: isFp ? "fanpelis" : "lamovie",
                    altId: "",
                    altSlug: "",
                    altProvider: "",
                    feedTag: "",
                    title: title,
                    year: yr,
                    rating: rate,
                    genre: genreStr,
                    thumb: poster || back,
                    backdrop: back || poster,
                    overview: decodeEntities(p.overview || p.description || (title + " disponible en streaming HD.")),
                    trailerId: String(p.trailer || p.youtube_id || ""),
                    dmId: "",
                    pageUrl: originBase + (resolvedType === "series" ? "series/" : "peliculas/") + slugVal + "/"
                });
            }
        } catch (e) {}
        return { items: out, totalPages: totalPagesOut };
    }

    function buildMovieDeckImage(rel, isBackdrop) {
        var clean = String(rel || "").trim();
        if (clean === "") return "";
        if (clean.indexOf("http://") === 0 || clean.indexOf("https://") === 0) return clean;
        if (clean.indexOf("//") === 0) return "https:" + clean;
        return (isBackdrop ? "https://image.tmdb.org/t/p/w780" : "https://image.tmdb.org/t/p/w500") + (clean.indexOf("/") === 0 ? clean : "/" + clean);
    }

    function parseTmdbList(jsonText, fallbackType, feedTagName, sourceOverride) {
        var out = [];
        var totalPagesOut = 0;
        var isBinge = (sourceOverride === "bingebang");
        var srcName = isBinge ? "BingeBang" : "Watched.cx";
        var provName = isBinge ? "bingebang" : "watched";
        var slugPref = isBinge ? "bb-" : "wt-";
        var originBase = isBinge ? "https://bingebang.sx/" : "https://watched.cx/browse/";
        var tmdbGenreNames = {
            "28": "Acción", "12": "Aventura", "16": "Animación", "35": "Comedia", "80": "Crimen",
            "99": "Documental", "18": "Drama", "10751": "Familia", "14": "Fantasía", "36": "Historia",
            "27": "Terror", "10402": "Música", "9648": "Misterio", "10749": "Romance", "878": "Ciencia Ficción",
            "53": "Suspense", "10752": "Bélica", "37": "Western", "10759": "Action & Adventure",
            "10762": "Kids", "10765": "Sci-Fi & Fantasy"
        };
        try {
            var parsed = JSON.parse(jsonText);
            var posts = (parsed && Array.isArray(parsed.results)) ? parsed.results : (Array.isArray(parsed) ? parsed : []);
            totalPagesOut = parseInt(parsed && parsed.total_pages ? parsed.total_pages : 0, 10) || 0;
            for (var i = 0; i < posts.length; i++) {
                var p = posts[i];
                if (!p || p.media_type === "person") continue;
                var pid = String(p.id || "");
                var title = decodeEntities(p.title || p.name || p.original_title || p.original_name || "");
                if (title === "" || pid === "") continue;
                var isSer = (p.media_type === "tv") || (!p.title && Boolean(p.name)) || (fallbackType === "series");
                var resolvedType = isSer ? "series" : "movie";
                var poster = buildMovieDeckImage(p.poster_path || "", false);
                var back = buildMovieDeckImage(p.backdrop_path || p.poster_path || "", true);
                var relStr = String(p.release_date || p.first_air_date || "");
                var ym = relStr.match(/(19|20)\d{2}/) || title.match(/(19|20)\d{2}/);
                var yr = ym ? ym[0] : "";
                var rate = (p.vote_average !== undefined && p.vote_average !== null && Number(p.vote_average) > 0) ? Number(p.vote_average).toFixed(1) : "";
                var genreStr = (feedTagName === "anime") ? "Anime" : (isSer ? "Series" : "Películas");
                if (Array.isArray(p.genre_ids) && p.genre_ids.length > 0) {
                    var gn = feedTagName === "anime" ? ["Anime"] : [];
                    for (var g = 0; g < Math.min(3, p.genre_ids.length); g++) {
                        var gLbl = tmdbGenreNames[String(p.genre_ids[g])];
                        if (gLbl && gn.indexOf(gLbl) < 0) gn.push(gLbl);
                    }
                    if (gn.length > 0) genreStr = gn.join(" / ");
                }
                var absPage = originBase + (isSer ? "tv/" : "movie/") + pid;
                out.push({
                    id: pid,
                    slug: slugPref + resolvedType + "-" + pid,
                    apiSlug: pid,
                    mediaType: resolvedType,
                    source: srcName,
                    sourceProvider: provName,
                    altId: "",
                    altSlug: "",
                    altProvider: "",
                    feedTag: String(feedTagName || ""),
                    title: title,
                    year: yr,
                    rating: rate,
                    genre: genreStr,
                    thumb: poster || back,
                    backdrop: back || poster,
                    overview: decodeEntities(p.overview || (title + " available on " + srcName + ".")),
                    trailerId: "",
                    dmId: "",
                    pageUrl: absPage
                });
            }
        } catch (e) {}
        return { items: out, totalPages: totalPagesOut };
    }

    function appendSectionPool(added, targetPropName) {
        if (!added || added.length === 0) return;
        var cur = targetPropName === "estrenos" ? estrenosItems.slice(0) : tendenciasItems.slice(0);
        var seen = {};
        var i;
        for (i = 0; i < cur.length; i++) {
            if (cur[i] && cur[i].slug) seen[cur[i].slug] = true;
        }
        for (i = 0; i < added.length; i++) {
            if (added[i] && added[i].slug && !seen[added[i].slug]) {
                seen[added[i].slug] = true;
                cur.push(added[i]);
            }
        }
        if (targetPropName === "estrenos") estrenosItems = cur;
        else tendenciasItems = cur;
    }

    function mergeStreamItems(added) {
        if (!added || added.length === 0) return;
        var merged = [];
        var bySlug = {};
        var byTitleKey = {};
        var i;
        for (i = 0; i < allStreamItems.length; i++) {
            var existing = allStreamItems[i];
            if (!existing || existing.mediaType === "youtube") continue;
            merged.push(existing);
        }
        for (i = 0; i < merged.length; i++) {
            var cur = merged[i];
            bySlug[cur.slug] = i;
            var tk = cur.mediaType + "::" + normalizeMediaTitleKey(cur.title) + "::" + String(cur.year || "");
            byTitleKey[tk] = i;
            var tkNoYr = cur.mediaType + "::" + normalizeMediaTitleKey(cur.title);
            if (byTitleKey[tkNoYr] === undefined) byTitleKey[tkNoYr] = i;
        }
        for (var j = 0; j < added.length; j++) {
            var item = added[j];
            if (!item || !item.slug || item.mediaType === "youtube") continue;
            if (bySlug[item.slug] !== undefined) {
                var sIdx = bySlug[item.slug];
                if ((!merged[sIdx].thumb || merged[sIdx].thumb === "") && item.thumb) merged[sIdx].thumb = item.thumb;
                if ((!merged[sIdx].backdrop || merged[sIdx].backdrop === "") && item.backdrop) merged[sIdx].backdrop = item.backdrop;
                if (item.feedTag && String(merged[sIdx].feedTag || "").indexOf(item.feedTag) < 0) {
                    merged[sIdx].feedTag = String(merged[sIdx].feedTag || "") + " " + item.feedTag;
                }
                continue;
            }
            var exactKey = item.mediaType + "::" + normalizeMediaTitleKey(item.title) + "::" + String(item.year || "");
            var fallbackKey = item.mediaType + "::" + normalizeMediaTitleKey(item.title);
            var dedupIdx = byTitleKey[exactKey];
            if (dedupIdx === undefined && item.year === "") dedupIdx = byTitleKey[fallbackKey];
            if (dedupIdx !== undefined) {
                var target = merged[dedupIdx];
                if (target.sourceProvider !== item.sourceProvider) {
                    if (target.altId === "") {
                        target.altId = item.id;
                        target.altSlug = item.apiSlug || item.slug;
                        target.altProvider = item.sourceProvider;
                    }
                    if (String(target.source || "").indexOf(item.source || "") < 0) {
                        target.source = String(target.source || "LaMovie") + " · " + String(item.source || "");
                    }
                }
                if (item.feedTag && String(target.feedTag || "").indexOf(item.feedTag) < 0) {
                    target.feedTag = String(target.feedTag || "") + " " + item.feedTag;
                }
                if ((!target.thumb || target.thumb === "") && item.thumb) target.thumb = item.thumb;
                if ((!target.backdrop || target.backdrop === "") && item.backdrop) target.backdrop = item.backdrop;
                if ((!target.overview || target.overview.indexOf("disponible en streaming") >= 0) && item.overview) target.overview = item.overview;
                if (target.trailerId === "" && item.trailerId) target.trailerId = item.trailerId;
            } else {
                var newIdx = merged.length;
                bySlug[item.slug] = newIdx;
                var nk = item.mediaType + "::" + normalizeMediaTitleKey(item.title) + "::" + String(item.year || "");
                byTitleKey[nk] = newIdx;
                var nk2 = item.mediaType + "::" + normalizeMediaTitleKey(item.title);
                if (byTitleKey[nk2] === undefined) byTitleKey[nk2] = newIdx;
                merged.push(item);
            }
        }
        allStreamItems = merged;
        if (typeof api !== "undefined" && api.memory && merged.length > 4) {
            try {
                api.memory.set("STREAM_CACHE_V6", JSON.stringify({ ts: Date.now(), items: merged.slice(0, 320) }));
            } catch (eC) {}
        }
        rebuildFilteredStream();
    }

    function getActiveGenreIds(provider) {
        if (activeTab !== "genre") return "";
        for (var i = 0; i < genreNavItems.length; i++) {
            var it = genreNavItems[i];
            if (it && it.genre === selectedGenre) {
                return provider === "fanpelis" ? (it.fpIds || "") : (it.lmIds || "");
            }
        }
        return "";
    }

    function fetchLaMovieFeed(endpoint, mediaType, onDone) {
        sendTimedXhr("GET", "https://lamovie.org/wp-api/v1/" + endpoint, { "Accept": "application/json" }, null, 4500, function(st, txt) {
            var addedCount = 0;
            if (st >= 200 && st < 400 && txt) {
                var parsed = parseProviderList(txt, mediaType, "lamovie");
                if (parsed.totalPages > 0) lamovieMaxPages = parsed.totalPages;
                addedCount = parsed.items.length;
                if (addedCount > 0) mergeStreamItems(parsed.items);
            }
            if (typeof onDone === "function") onDone(addedCount);
        });
    }

    function fetchFanpelisFeed(endpoint, mediaType, onDone) {
        sendTimedXhr("GET", "https://fanpelis.to/api/rest/" + endpoint, { "Accept": "application/json" }, null, 4500, function(stF, txtF) {
            var addedCount = 0;
            if (stF >= 200 && stF < 400 && txtF) {
                var parsed = parseProviderList(txtF, mediaType, "fanpelis");
                if (parsed.totalPages > 0) fanpelisMaxPages = parsed.totalPages;
                addedCount = parsed.items.length;
                if (addedCount > 0) mergeStreamItems(parsed.items);
            }
            if (typeof onDone === "function") onDone(addedCount);
        });
    }

    function fetchTmdbFeed(endpoint, mediaType, feedTagName, onDone, sourceOverride) {
        var sep = endpoint.indexOf("?") >= 0 ? "&" : "?";
        var url = "https://api.themoviedb.org/3/" + endpoint + sep + "api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US";
        sendTimedXhr("GET", url, { "Accept": "application/json" }, null, 4500, function(stC, txtC) {
            var addedCount = 0;
            if (stC >= 200 && stC < 400 && txtC) {
                var parsedC = parseTmdbList(txtC, mediaType, feedTagName, sourceOverride || "watched");
                if (parsedC.totalPages > 0) {
                    if (endpoint.indexOf("discover/movie") === 0) tmdbMaxMoviePages = Math.min(500, Math.max(tmdbMaxMoviePages, parsedC.totalPages));
                    else if (endpoint.indexOf("discover/tv") === 0) tmdbMaxSeriesPages = Math.min(500, Math.max(tmdbMaxSeriesPages, parsedC.totalPages));
                }
                addedCount = parsedC.items.length;
                if (addedCount > 0) {
                    if (feedTagName === "estrenos" || feedTagName === "tendencias") {
                        appendSectionPool(parsedC.items, feedTagName);
                    } else if (feedTagName === "anime") {
                        var curA = animeItems.slice(0);
                        var seenA = {};
                        for (var ai1 = 0; ai1 < curA.length; ai1++) {
                            if (curA[ai1] && curA[ai1].slug) seenA[curA[ai1].slug] = true;
                        }
                        for (var ai2 = 0; ai2 < parsedC.items.length; ai2++) {
                            if (parsedC.items[ai2] && !seenA[parsedC.items[ai2].slug]) {
                                seenA[parsedC.items[ai2].slug] = true;
                                curA.push(parsedC.items[ai2]);
                            }
                        }
                        animeItems = curA;
                    }
                    mergeStreamItems(parsedC.items);
                }
            }
            if (typeof onDone === "function") onDone(addedCount);
        });
    }

    function fetchBingeBangFeed(kind, pageNum, onDone) {
        var mediaType = kind === "tv" ? "series" : "movie";
        var urlB = "https://bingebang.sx/api/discover/" + (kind === "tv" ? "tv" : "movie") + "?page=" + Math.max(1, pageNum || 1);
        sendTimedXhr("GET", urlB, { "Accept": "application/json" }, null, 4500, function(stB, txtB) {
            var addedCount = 0;
            if (stB >= 200 && stB < 400 && txtB) {
                var parsedB = parseTmdbList(txtB, mediaType, "", "bingebang");
                addedCount = parsedB.items.length;
                if (addedCount > 0) mergeStreamItems(parsedB.items);
            }
            if (typeof onDone === "function") onDone(addedCount);
        });
    }

    function parseFliCxSearchList(jsonText) {
        var out = [];
        try {
            var pj = JSON.parse(jsonText);
            var list = Array.isArray(pj && pj.items) ? pj.items : (Array.isArray(pj && pj.results) ? pj.results : (Array.isArray(pj) ? pj : []));
            for (var i = 0; i < list.length; i++) {
                var m = list[i];
                if (!m || !m.slug || !m.title) continue;
                var slugVal = String(m.slug);
                var imdbKey = String(m.id || "");
                var kindStr = String(m.kind || m.type || "").toLowerCase();
                var mType = (kindStr === "show" || kindStr === "tv" || kindStr === "series") ? "series" : "movie";
                var poster = String(m.poster || m.image || "");
                if (poster === "" && imdbKey !== "") poster = "https://s.fli.cx/a/poster/medium/" + encodeURIComponent(imdbKey) + "/img";
                else if (poster.indexOf("/") === 0) poster = "https://fli.cx" + poster;
                var stillImg = String(m.still || "");
                if (stillImg.indexOf("/") === 0) stillImg = "https://fli.cx" + stillImg;
                var backdrop = stillImg !== "" ? stillImg : (imdbKey !== "" ? ("https://s.fli.cx/a/background/medium/" + encodeURIComponent(imdbKey) + "/img") : poster);
                var titleClean = decodeEntities(String(m.title || ""));
                var ym = String(m.year || slugVal || "").match(/(19|20)\d{2}/);
                out.push({
                    id: String(m.id || slugVal),
                    slug: "fx-" + slugVal,
                    apiSlug: slugVal,
                    mediaType: mType,
                    source: "Fli.cx",
                    sourceProvider: "flicx",
                    altId: "",
                    altSlug: "",
                    altProvider: "",
                    feedTag: "",
                    title: titleClean,
                    year: ym ? ym[0] : "",
                    rating: m.rating ? String(m.rating) : "",
                    genre: (mType === "series" ? "Series" : "Películas") + " · Fli.cx",
                    thumb: poster || backdrop,
                    backdrop: backdrop || poster,
                    overview: decodeEntities(String(m.overview || m.description || (titleClean + " available on Fli.cx HD."))),
                    trailerId: "",
                    dmId: "",
                    pageUrl: "https://fli.cx/watch/" + slugVal
                });
            }
        } catch (eFx) {}
        return out;
    }

    function fetchFliCxCatalog(queryStr, onDone) {
        var q = String(queryStr || "a").trim() || "a";
        sendTimedXhr("GET", "https://fli.cx/api/search?q=" + encodeURIComponent(q), { "Accept": "application/json" }, null, 4500, function(stFx, txtFx) {
            var added = [];
            if (stFx >= 200 && stFx < 400 && txtFx) {
                added = parseFliCxSearchList(txtFx);
                if (added.length > 0) mergeStreamItems(added);
            }
            if (typeof onDone === "function") onDone(added.length);
        });
    }

    function fetchLevidiaCatalog(onDone) {
        sendTimedXhr("GET", "https://www.levidia.ch/levidia?v=movies", null, null, 4500, function(stLv, html) {
            var added = [];
            if (stLv >= 200 && stLv < 400 && html) {
                var aRe = /<a[^>]+href=["'](https?:\/\/www\.levidia\.ch\/(?:movie|tv-show)\.php\?watch=([^"']+))["'][^>]*>([\s\S]*?)<\/a>/gi;
                var seenLv = {};
                var m;
                while ((m = aRe.exec(html)) !== null && added.length < 30) {
                    var absUrl = m[1].trim();
                    var slugKey = m[2].trim();
                    var rawText = decodeEntities(String(m[3] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
                    if (rawText === "" || seenLv[slugKey]) continue;
                    seenLv[slugKey] = true;
                    var ymLv = rawText.match(/\(\s*((?:19|20)\d{2})\s*\)/);
                    var cleanTitle = rawText.replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "").trim();
                    if (cleanTitle === "") continue;
                    var isTvLv = absUrl.indexOf("tv-show.php") >= 0;
                    added.push({
                        id: slugKey,
                        slug: "lv-" + slugKey,
                        apiSlug: slugKey,
                        mediaType: isTvLv ? "series" : "movie",
                        source: "Levidia",
                        sourceProvider: "levidia",
                        altId: "",
                        altSlug: "",
                        altProvider: "",
                        feedTag: "",
                        title: cleanTitle,
                        year: ymLv ? ymLv[1] : "",
                        rating: "",
                        genre: (isTvLv ? "Series" : "Películas") + " · Levidia",
                        thumb: "",
                        backdrop: "",
                        overview: cleanTitle + " streaming via Levidia.",
                        trailerId: "",
                        dmId: "",
                        pageUrl: absUrl
                    });
                }
                if (added.length > 0) mergeStreamItems(added);
            }
            if (typeof onDone === "function") onDone(added.length);
        });
    }

    function fetchWatchedRscDiscover(routeSegment, mediaType, onDone) {
        sendTimedXhr("GET", "https://watched.cx/" + routeSegment, { "RSC": "1" }, null, 4500, function(stWt, body) {
            var addedCount = 0;
            if (stWt >= 200 && stWt < 400 && body) {
                var resultsArr = extractJsonAfterMarker(body, "\"results\":", "[", "]");
                if (Array.isArray(resultsArr) && resultsArr.length > 0) {
                    var parsedW = parseTmdbList(JSON.stringify(resultsArr), mediaType, "", "watched");
                    addedCount = parsedW.items.length;
                    if (addedCount > 0) mergeStreamItems(parsedW.items);
                }
            }
            if (typeof onDone === "function") onDone(addedCount);
        });
    }

    function parseUniqueStreamListQml(rawArr) {
        if (!Array.isArray(rawArr)) return [];
        var out = [];
        var seen = {};
        for (var i = 0; i < rawArr.length; i++) {
            var raw = rawArr[i];
            if (!raw) continue;
            var cid = String(raw.content_id || "").trim();
            var title = decodeEntities(String(raw.title || "").trim());
            if (cid === "" || title === "" || seen[cid]) continue;
            seen[cid] = true;
            var isMov = String(raw.type || "").toLowerCase() === "movie";
            var mType = isMov ? "movie" : "series";
            var poster = String(raw.image || "").trim();
            var gs = ["Anime"];
            if (Array.isArray(raw.genres)) {
                for (var g = 0; g < Math.min(3, raw.genres.length); g++) {
                    var gn = String(raw.genres[g] || "").trim();
                    if (gn !== "" && gs.indexOf(gn) < 0) gs.push(gn);
                }
            }
            var rateStr = "";
            if (raw.score !== undefined && raw.score !== null && Number(raw.score) > 0) {
                var scN = Number(raw.score);
                rateStr = scN > 10 ? (scN / 10).toFixed(1) : scN.toFixed(1);
            }
            out.push({
                id: cid,
                slug: "us-" + mType + "-" + cid,
                apiSlug: cid,
                mediaType: mType,
                source: "UniqueStream Anime",
                sourceProvider: "uniquestream",
                altId: "",
                altSlug: "",
                altProvider: "",
                feedTag: "anime",
                title: title,
                year: raw.year ? String(raw.year) : "",
                rating: rateStr,
                genre: gs.join(" / "),
                thumb: poster,
                backdrop: poster,
                overview: decodeEntities(String(raw.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) || (title + " streaming on UniqueStream Anime."),
                trailerId: "",
                dmId: "",
                pageUrl: "https://anime.uniquestream.net/" + (isMov ? "movie/" : "series/") + encodeURIComponent(cid)
            });
        }
        return out;
    }

    function mergeAnimePoolAndCatalog(added) {
        if (!Array.isArray(added) || added.length === 0) return;
        var nextAni = animeItems.slice(0);
        var seenAni = {};
        var i;
        for (i = 0; i < nextAni.length; i++) {
            if (nextAni[i] && nextAni[i].slug) seenAni[nextAni[i].slug] = true;
        }
        for (i = 0; i < added.length; i++) {
            if (added[i] && added[i].slug && !seenAni[added[i].slug]) {
                seenAni[added[i].slug] = true;
                nextAni.push(added[i]);
            }
        }
        animeItems = nextAni;
        mergeStreamItems(added);
    }

    function fetchUniqueStreamFeed(feedName, queryStr, onDone) {
        var q = String(queryStr || "").trim();
        var url = q !== ""
            ? ("https://anime.uniquestream.net/api/v1/search?q=" + encodeURIComponent(q))
            : ("https://anime.uniquestream.net/api/v1/videos/" + encodeURIComponent(feedName || "popular"));
        sendTimedXhr("GET", url, { "Accept": "application/json", "Referer": "https://anime.uniquestream.net/" }, null, 4500, function(stUs, txtUs) {
            var added = [];
            if (stUs >= 200 && stUs < 400 && txtUs) {
                try {
                    var pj = JSON.parse(txtUs);
                    var rawList = Array.isArray(pj) ? pj : [].concat(Array.isArray(pj && pj.series) ? pj.series : [], Array.isArray(pj && pj.movies) ? pj.movies : []);
                    added = parseUniqueStreamListQml(rawList);
                    if (added.length > 0) mergeAnimePoolAndCatalog(added);
                } catch (eUs) {}
            }
            if (typeof onDone === "function") onDone(added.length);
        });
    }

    function loadUniqueStreamSeriesEpisodes(contentId, seasonNum, expectedTitle) {
        var cleanId = String(contentId || "").trim();
        if (cleanId === "") {
            seasonsModel.append({ seasonNum: 1 });
            episodesModel.append({ eid: cleanId, epNum: 1, title: "Episode 1" });
            streamsLoading = false;
            return;
        }
        sendTimedXhr("GET", "https://anime.uniquestream.net/api/v1/series/" + encodeURIComponent(cleanId), { "Accept": "application/json" }, null, 4500, function(stS, txtS) {
            if (!detailOpen || detailItem.title !== expectedTitle) return;
            var sArr = [];
            if (stS >= 200 && stS < 400 && txtS) {
                try {
                    var dj = JSON.parse(txtS);
                    var rawSeasons = (dj && Array.isArray(dj.seasons)) ? dj.seasons : [];
                    for (var i = 0; i < rawSeasons.length; i++) {
                        var rs = rawSeasons[i];
                        if (rs && rs.content_id) {
                            var sNumVal = parseInt(rs.season_seq_number || rs.season_number || (i + 1), 10) || (i + 1);
                            sArr.push({ seasonNum: sNumVal, contentId: String(rs.content_id) });
                        }
                    }
                    if (dj && dj.description && (!detailSynopsis || detailSynopsis.indexOf("UniqueStream") >= 0)) {
                        detailSynopsis = decodeEntities(String(dj.description));
                    }
                } catch (eS) {}
            }
            seasonsModel.clear();
            var pickedSeasonCid = cleanId;
            for (var si = 0; si < sArr.length; si++) {
                seasonsModel.append({ seasonNum: sArr[si].seasonNum });
                if (sArr[si].seasonNum === seasonNum) pickedSeasonCid = sArr[si].contentId;
            }
            if (seasonsModel.count === 0) {
                seasonsModel.append({ seasonNum: 1 });
            } else if (pickedSeasonCid === cleanId && sArr.length > 0) {
                pickedSeasonCid = sArr[0].contentId;
            }
            sendTimedXhr("GET", "https://anime.uniquestream.net/api/v1/season/" + encodeURIComponent(pickedSeasonCid) + "/episodes?page=1&limit=100&order_by=asc", { "Accept": "application/json" }, null, 4500, function(stEp, txtEp) {
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                var firstEpId = "";
                if (stEp >= 200 && stEp < 400 && txtEp) {
                    try {
                        var eps = JSON.parse(txtEp);
                        if (Array.isArray(eps)) {
                            for (var ei = 0; ei < eps.length; ei++) {
                                var epObj = eps[ei];
                                if (!epObj || !epObj.content_id) continue;
                                var cidEp = String(epObj.content_id);
                                var epN = parseInt(epObj.episode_number || epObj.episode || (ei + 1), 10) || (ei + 1);
                                episodesModel.append({ eid: cidEp, epNum: epN, title: decodeEntities(epObj.title || ("Episode " + epN)) });
                                if (firstEpId === "") firstEpId = cidEp;
                            }
                        }
                    } catch (eEp) {}
                }
                if (episodesModel.count === 0) {
                    episodesModel.append({ eid: cleanId, epNum: 1, title: "Episode 1" });
                    firstEpId = cleanId;
                }
                selectedEpisodeIdx = 0;
                loadPlayerSourcesByPostId(firstEpId, expectedTitle, false, "uniquestream");
            });
        });
    }

    function resolveUniqueStreamHlsQml(contentId, isMovie, expectedTitle, andAutoLaunch) {
        var cleanId = String(contentId || "").trim();
        if (cleanId === "") {
            streamsLoading = false;
            return;
        }
        var kind = isMovie ? "movie" : "episode";
        var locales = ["ja-JP", "en-US"];
        var tryLocIdx = function(li) {
            if (li >= locales.length) {
                var epNumFallback = (episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count && episodesModel.get(selectedEpisodeIdx).epNum)
                    ? episodesModel.get(selectedEpisodeIdx).epNum : (selectedEpisodeIdx + 1);
                resolveCrossProviderStreams(expectedTitle, !isMovie, activeSeason, epNumFallback, andAutoLaunch, detailItem ? (detailItem.pageUrl || "") : "");
                return;
            }
            var loc = locales[li];
            var hlsUrl = "https://anime.uniquestream.net/api/v1/" + kind + "/" + encodeURIComponent(cleanId) + "/media/hls/" + loc;
            sendTimedXhr("GET", hlsUrl, { "Accept": "application/json", "Referer": "https://anime.uniquestream.net/" }, null, 4500, function(stH, txtH) {
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                var resolved = "";
                if (stH >= 200 && stH < 400 && txtH) {
                    try {
                        var hj = JSON.parse(txtH);
                        var rawPlaylist = String((hj && hj.hls && hj.hls.playlist) || "").trim();
                        if (rawPlaylist !== "" && rawPlaylist.indexOf("http") === 0) {
                            resolved = rawPlaylist;
                            appendUniqueSource("UniqueStream HD (" + loc + ")", rawPlaylist);
                            if (detailPlayUrl === "") detailPlayUrl = rawPlaylist;
                            var rawSubs = (hj && hj.hls && Array.isArray(hj.hls.subtitles)) ? hj.hls.subtitles : [];
                            var nextTracks = subtitleTracks.slice(0);
                            var hasEn = false;
                            var hasEs = false;
                            for (var ti = 0; ti < nextTracks.length; ti++) {
                                if (nextTracks[ti].lang === "en") hasEn = true;
                                if (nextTracks[ti].lang === "es") hasEs = true;
                            }
                            for (var si = 0; si < rawSubs.length; si++) {
                                var sub = rawSubs[si];
                                var sUrl = String((sub && sub.url) || "").trim();
                                var sLang = String((sub && sub.language) || "").toLowerCase();
                                if (sUrl === "") continue;
                                if (!hasEn && sLang.indexOf("en") === 0) {
                                    hasEn = true;
                                    nextTracks.push({ lang: "en", label: "English", url: sUrl });
                                } else if (!hasEs && sLang.indexOf("es") === 0) {
                                    hasEs = true;
                                    nextTracks.push({ lang: "es", label: "Español", url: sUrl });
                                }
                            }
                            subtitleTracks = nextTracks;
                        }
                    } catch (eHls) {}
                }
                if (resolved !== "") {
                    streamsLoading = false;
                    if ((andAutoLaunch || fullscreenPending) && fullscreenVideo) {
                        fullscreenPending = false;
                        mountFullscreenTarget(detailPlayUrl !== "" ? detailPlayUrl : resolved);
                    }
                } else {
                    tryLocIdx(li + 1);
                }
            });
        };
        tryLocIdx(0);
    }

    function parseRamoFlixWpPostsQml(posts) {
        if (!Array.isArray(posts)) return [];
        var out = [];
        for (var i = 0; i < posts.length; i++) {
            var p = posts[i];
            if (!p || !p.id) continue;
            var idStr = String(p.id);
            var slug = String(p.slug || idStr);
            var title = decodeEntities(String((p.title && p.title.rendered) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
            if (title === "") continue;
            var termGroups = (p._embedded && Array.isArray(p._embedded["wp:term"])) ? p._embedded["wp:term"] : [];
            var catNames = [];
            var isSer = false;
            for (var tg = 0; tg < termGroups.length; tg++) {
                var arr = termGroups[tg];
                if (!Array.isArray(arr)) continue;
                for (var ti = 0; ti < arr.length; ti++) {
                    var term = arr[ti];
                    if (!term) continue;
                    var tn = decodeEntities(String(term.name || "").trim());
                    var ts = String(term.slug || "").toLowerCase();
                    if (/tv-series|series|season/i.test(ts + " " + tn)) isSer = true;
                    if (tn !== "" && !/^(movies|tv series)$/i.test(tn) && catNames.length < 3) catNames.push(tn);
                }
            }
            var mType = isSer ? "series" : "movie";
            var featMedia = (p._embedded && Array.isArray(p._embedded["wp:featuredmedia"])) ? p._embedded["wp:featuredmedia"] : [];
            var poster = (featMedia.length > 0 && featMedia[0] && featMedia[0].source_url) ? String(featMedia[0].source_url) : ("https://ramoflix.org/wp-content/uploads/2026/11/" + idStr + "-poster.jpg");
            var ov = decodeEntities(String((p.excerpt && p.excerpt.rendered) || (p.content && p.content.rendered) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
            var ym = String(p.date || title).match(/(19|20)\d{2}/);
            out.push({
                id: idStr,
                slug: "rf-" + mType + "-" + idStr,
                apiSlug: slug,
                mediaType: mType,
                source: "RamoFlix",
                sourceProvider: "ramoflix",
                altId: "",
                altSlug: "",
                altProvider: "",
                feedTag: "",
                title: title,
                year: ym ? ym[0] : "",
                rating: "",
                genre: catNames.length > 0 ? catNames.join(" / ") : (isSer ? "Series" : "Movies"),
                thumb: poster,
                backdrop: poster,
                overview: ov || (title + " streaming in HD via RamoFlix."),
                trailerId: "",
                dmId: "",
                pageUrl: String(p.link || ("https://ramoflix.org/" + encodeURIComponent(slug) + "/"))
            });
        }
        return out;
    }

    function fetchRamoFlixFeed(pageNum, queryStr, onDone) {
        var pg = Math.max(1, parseInt(pageNum || 1, 10) || 1);
        var q = String(queryStr || "").trim();
        var url = "https://ramoflix.org/wp-json/wp/v2/posts?per_page=24&page=" + pg + "&_embed=1"
            + (q !== "" ? ("&search=" + encodeURIComponent(q)) : "&categories=1132");
        sendTimedXhr("GET", url, { "Accept": "application/json", "Referer": "https://ramoflix.org/" }, null, 4500, function(stRf, txtRf) {
            var added = [];
            if (stRf >= 200 && stRf < 400 && txtRf) {
                try {
                    var posts = JSON.parse(txtRf);
                    added = parseRamoFlixWpPostsQml(posts);
                    if (added.length > 0) mergeStreamItems(added);
                    if (q === "" && added.length < 12) hasMoreRamo = false;
                } catch (eRf) {}
            }
            if (typeof onDone === "function") onDone(added.length);
        });
    }

    function resolveRamoFlixPlayersQml(pageUrl, expectedTitle, andAutoLaunch) {
        if (!pageUrl || pageUrl === "") {
            resolveCrossProviderStreams(expectedTitle, detailItem && detailItem.mediaType === "series", activeSeason, 1, andAutoLaunch, "");
            return;
        }
        sendTimedXhr("GET", pageUrl, { "Referer": "https://ramoflix.org/" }, null, 4500, function(stRp, html) {
            if (!detailOpen || detailItem.title !== expectedTitle) return;
            var addedCount = 0;
            if (stRp >= 200 && stRp < 400 && html) {
                var m = html.match(/var\s+Servers\s*=\s*(\{[\s\S]*?\})\s*;/i);
                if (m && m[1]) {
                    try {
                        var obj = JSON.parse(m[1]);
                        if (obj && obj.id && /^\d+$/.test(String(obj.id))) {
                            fetchSubtitlesForCurrentDetail(String(obj.id), detailItem && detailItem.mediaType === "series", activeSeason, 1);
                        }
                        if (obj && obj.image && (!detailBackdrop || detailBackdrop === "")) {
                            detailBackdrop = String(obj.image).indexOf("//") === 0 ? ("https:" + obj.image) : String(obj.image);
                        }
                        var srvKeys = [
                            { k: "superembed", lbl: "RamoFlix SuperEmbed" },
                            { k: "vidsrc", lbl: "RamoFlix VidSrc" },
                            { k: "vidsrc2", lbl: "RamoFlix VidSrc 2" },
                            { k: "embedru", lbl: "RamoFlix EmbedRU" },
                            { k: "movieclub", lbl: "RamoFlix MovieClub" },
                            { k: "premium", lbl: "RamoFlix Premium" }
                        ];
                        for (var si = 0; si < srvKeys.length; si++) {
                            var u = String(obj[srvKeys[si].k] || "").trim();
                            if (u !== "" && u.indexOf("http") === 0) {
                                appendUniqueSource(srvKeys[si].lbl, u);
                                if (detailPlayUrl === "") detailPlayUrl = u;
                                addedCount++;
                            }
                        }
                    } catch (eRp) {}
                }
            }
            if (addedCount > 0) {
                streamsLoading = false;
                if ((andAutoLaunch || fullscreenPending) && fullscreenVideo) {
                    fullscreenPending = false;
                    mountFullscreenTarget(detailPlayUrl !== "" ? detailPlayUrl : pageUrl);
                }
            } else {
                var epN = (episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count && episodesModel.get(selectedEpisodeIdx).epNum)
                    ? episodesModel.get(selectedEpisodeIdx).epNum : (selectedEpisodeIdx + 1);
                resolveCrossProviderStreams(expectedTitle, detailItem && detailItem.mediaType === "series", activeSeason, epN, andAutoLaunch, pageUrl);
            }
        });
    }

    function parseDacifyListQml(jsonText, mediaType) {
        var out = [];
        try {
            var parsed = JSON.parse(jsonText);
            var list = (parsed && Array.isArray(parsed.results)) ? parsed.results : (Array.isArray(parsed) ? parsed : []);
            var fallbackSer = (mediaType === "series");
            for (var i = 0; i < list.length; i++) {
                var p = list[i];
                if (!p || p.media_type === "person") continue;
                var pid = String(p.id || "");
                var title = decodeEntities(p.title || p.name || p.original_title || p.original_name || "");
                if (pid === "" || title === "") continue;
                var isSer = (p.media_type === "tv") || (!p.title && Boolean(p.name)) || fallbackSer;
                var rType = isSer ? "series" : "movie";
                var poster = buildMovieDeckImage(p.poster_path || "", false);
                var back = buildMovieDeckImage(p.backdrop_path || p.poster_path || "", true);
                var rel = String(p.release_date || p.first_air_date || "");
                var ym = rel.match(/(19|20)\d{2}/) || title.match(/(19|20)\d{2}/);
                var rate = (p.vote_average !== undefined && p.vote_average !== null && Number(p.vote_average) > 0) ? Number(p.vote_average).toFixed(1) : "";
                out.push({
                    id: pid,
                    slug: "dc-" + rType + "-" + pid,
                    apiSlug: pid,
                    mediaType: rType,
                    source: "Dacify",
                    sourceProvider: "dacify",
                    altId: "",
                    altSlug: "",
                    altProvider: "",
                    feedTag: "",
                    title: title,
                    year: ym ? ym[0] : "",
                    rating: rate,
                    genre: (rType === "series" ? "Series" : "Movies") + " · Dacify",
                    thumb: poster || back,
                    backdrop: back || poster,
                    overview: decodeEntities(p.overview || (title + " streaming in HD via Dacify.")),
                    trailerId: "",
                    dmId: "",
                    pageUrl: "https://dacify.net/" + (isSer ? "tv.html?id=" : "movie.html?id=") + encodeURIComponent(pid)
                });
            }
        } catch (eDc) {}
        return out;
    }

    function fetchDacifyFeed(pageNum, mediaType, queryStr, onDone) {
        var pg = Math.max(1, parseInt(pageNum || 1, 10) || 1);
        var q = String(queryStr || "").trim();
        var tmdbKind = (mediaType === "series") ? "tv" : "movie";
        var subPath = q !== ""
            ? ("search/movie?query=" + encodeURIComponent(q) + "&page=" + pg)
            : ("discover/" + tmdbKind + "?sort_by=popularity.desc&page=" + pg);
        var url = "https://dacify.net/api/tmdb.php?path=" + encodeURIComponent(subPath);
        sendTimedXhr("GET", url, { "Accept": "application/json", "Referer": "https://dacify.net/movies.html" }, null, 4500, function(stDc, txtDc) {
            var added = [];
            if (stDc >= 200 && stDc < 400 && txtDc) {
                added = parseDacifyListQml(txtDc, mediaType);
                if (added.length > 0) mergeStreamItems(added);
                if (q === "" && added.length < 10) hasMoreDacify = false;
            }
            if (typeof onDone === "function") onDone(added.length);
        });
    }

    function loadMoreStreamingFeeds() {
        if (feedBusy) return;
        var wantLmMovies = (activeTab === "movies" || activeTab === "forme" || activeTab === "genre") && hasMoreMovies;
        var wantLmSeries = (activeTab === "series" || activeTab === "forme" || activeTab === "genre") && hasMoreSeries;
        var wantFpMovies = (activeTab === "movies" || activeTab === "forme" || activeTab === "genre") && hasMoreFanMovies;
        var wantFpSeries = (activeTab === "series" || activeTab === "forme" || activeTab === "genre") && hasMoreFanSeries;
        var wantTdMovies = (activeTab === "movies" || activeTab === "forme" || activeTab === "genre") && hasMoreTmdbMovies;
        var wantTdSeries = (activeTab === "series" || activeTab === "forme" || activeTab === "genre") && hasMoreTmdbSeries;
        var wantRamo = (activeTab === "movies" || activeTab === "forme" || activeTab === "genre") && hasMoreRamo;
        var wantDacify = (activeTab === "movies" || activeTab === "forme" || activeTab === "genre") && hasMoreDacify;
        var wantAni = (activeTab === "anime") && hasMoreAnime;
        var wantTdEstrenos = (activeTab === "estrenos") && hasMoreTmdbEstrenos;
        var wantTdTendencias = (activeTab === "tendencias") && hasMoreTmdbTendencias;
        if (!wantLmMovies && !wantLmSeries && !wantFpMovies && !wantFpSeries && !wantTdMovies && !wantTdSeries && !wantRamo && !wantDacify && !wantAni && !wantTdEstrenos && !wantTdTendencias) return;

        feedBusy = true;
        var lmG = getActiveGenreIds("lamovie");
        var fpG = getActiveGenreIds("fanpelis");
        var lmGSuf = lmG !== "" ? ("&genres=" + encodeURIComponent(lmG)) : "";
        var fpGSuf = fpG !== "" ? ("&genres=" + encodeURIComponent(fpG)) : "";

        var pending = (wantLmMovies ? 1 : 0) + (wantLmSeries ? 1 : 0) + (wantFpMovies ? 1 : 0) + (wantFpSeries ? 1 : 0)
                    + (wantTdMovies ? 2 : 0) + (wantTdSeries ? 2 : 0) + (wantRamo ? 1 : 0) + (wantDacify ? 1 : 0) + (wantAni ? 2 : 0) + (wantTdEstrenos ? 1 : 0) + (wantTdTendencias ? 1 : 0);
        if (wantAni) {
            animeApiPage += 1;
            fetchAniListAnimeFeed(animeApiPage, (selectedAnimeGenre === "sources" ? "" : selectedAnimeGenre), "", function() {
                pending--;
                if (pending <= 0) { feedBusy = false; isLoading = false; }
            });
            fetchTmdbFeed("discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc&vote_count.gte=30&page=" + animeApiPage, "series", "anime", function() {
                pending--;
                if (pending <= 0) { feedBusy = false; isLoading = false; }
            }, "watched");
        }
        var finishOne = function() {
            pending--;
            if (pending <= 0) { feedBusy = false; isLoading = false; }
        };
        if (wantLmMovies) {
            moviesApiPage += 1;
            fetchLaMovieFeed("listing/movies?page=" + moviesApiPage + "&postsPerPage=24&postType=movies&orderBy=latest&order=desc" + lmGSuf, "movie", function(cnt) {
                if (cnt === 0 || moviesApiPage >= lamovieMaxPages) hasMoreMovies = false;
                finishOne();
            });
        }
        if (wantLmSeries) {
            seriesApiPage += 1;
            fetchLaMovieFeed("listing/tvshows?page=" + seriesApiPage + "&postsPerPage=24&postType=tvshows&orderBy=latest&order=desc" + lmGSuf, "series", function(cnt) {
                if (cnt === 0 || seriesApiPage >= lamovieMaxPages) hasMoreSeries = false;
                finishOne();
            });
        }
        if (wantFpMovies) {
            fanMoviesApiPage += 1;
            fetchFanpelisFeed("listing?page=" + fanMoviesApiPage + "&posts_per_page=24&post_type=movies&order_by=latest&order=desc" + fpGSuf, "movie", function(cnt) {
                if (cnt === 0 || fanMoviesApiPage >= fanpelisMaxPages) hasMoreFanMovies = false;
                finishOne();
            });
        }
        if (wantFpSeries) {
            fanSeriesApiPage += 1;
            fetchFanpelisFeed("listing?page=" + fanSeriesApiPage + "&posts_per_page=24&post_type=tvshows&order_by=latest&order=desc" + fpGSuf, "series", function(cnt) {
                if (cnt === 0 || fanSeriesApiPage >= fanpelisMaxPages) hasMoreFanSeries = false;
                finishOne();
            });
        }
        if (wantTdMovies) {
            tmdbMoviesPage += 1;
            fetchTmdbFeed("discover/movie?sort_by=popularity.desc&vote_count.gte=100&page=" + tmdbMoviesPage, "movie", "", function(cnt) {
                if (cnt === 0 || tmdbMoviesPage >= tmdbMaxMoviePages) hasMoreTmdbMovies = false;
                finishOne();
            }, "watched");
            fetchBingeBangFeed("movie", tmdbMoviesPage, function() {
                finishOne();
            });
        }
        if (wantTdSeries) {
            tmdbSeriesPage += 1;
            fetchTmdbFeed("discover/tv?sort_by=popularity.desc&vote_count.gte=50&page=" + tmdbSeriesPage, "series", "", function(cnt) {
                if (cnt === 0 || tmdbSeriesPage >= tmdbMaxSeriesPages) hasMoreTmdbSeries = false;
                finishOne();
            }, "watched");
            fetchBingeBangFeed("tv", tmdbSeriesPage, function() {
                finishOne();
            });
        }
        if (wantRamo) {
            ramoMoviesPage += 1;
            fetchRamoFlixFeed(ramoMoviesPage, "", function() {
                finishOne();
            });
        }
        if (wantDacify) {
            dacifyMoviesPage += 1;
            fetchDacifyFeed(dacifyMoviesPage, "movie", "", function() {
                finishOne();
            });
        }
        if (wantTdEstrenos) {
            tmdbEstrenosPage += 1;
            fetchTmdbFeed("movie/now_playing?page=" + tmdbEstrenosPage, "movie", "estrenos", function(cnt) {
                if (cnt === 0) hasMoreTmdbEstrenos = false;
                finishOne();
            }, "watched");
        }
        if (wantTdTendencias) {
            tmdbTendenciasPage += 1;
            fetchTmdbFeed("trending/all/week?page=" + tmdbTendenciasPage, "movie", "tendencias", function(cnt) {
                if (cnt === 0) hasMoreTmdbTendencias = false;
                finishOne();
            }, "watched");
        }
    }

    function fetchMultiSourceSearch(q) {
        if (!q || q === "") return;
        isLoading = true;
        var spaced = normalizeSearchSpaced(q);
        var compact = normalizeSearchCompact(q);
        var variants = [q];
        if (spaced !== "" && spaced !== q.toLowerCase()) variants.push(spaced);
        if (compact !== "" && compact !== q.toLowerCase() && compact !== spaced) variants.push(compact);

        var searchPages = 3;
        var pending = (searchPages * 2) + (variants.length * 4) + 3;
        var markDone = function() {
            pending--;
            if (pending <= 0) isLoading = false;
        };
        var sendSearchRequest = function(url, providerName) {
            sendTimedXhr("GET", url, { "Accept": "application/json" }, null, 4500, function(stQ, txtQ) {
                if (stQ >= 200 && stQ < 400 && txtQ) {
                    if (providerName === "watched") {
                        var parsedWt = parseTmdbList(txtQ, "movie", "", "watched");
                        if (parsedWt.items.length > 0) mergeStreamItems(parsedWt.items);
                    } else if (providerName === "flicx") {
                        var parsedFx = parseFliCxSearchList(txtQ);
                        if (parsedFx.length > 0) mergeStreamItems(parsedFx);
                    } else {
                        var parsedQ = parseProviderList(txtQ, "movie", providerName);
                        if (parsedQ.items.length > 0) mergeStreamItems(parsedQ.items);
                    }
                }
                markDone();
            });
        };
        fetchUniqueStreamFeed("", q, function() { markDone(); });
        fetchRamoFlixFeed(1, q, function() { markDone(); });
        fetchDacifyFeed(1, "movie", q, function() { markDone(); });
        for (var p = 1; p <= searchPages; p++) {
            sendSearchRequest("https://lamovie.org/wp-api/v1/search?q=" + encodeURIComponent(q) + "&postType=any&postsPerPage=48&page=" + p, "lamovie");
            sendSearchRequest("https://fanpelis.to/api/rest/search?q=" + encodeURIComponent(q) + "&post_type=any&posts_per_page=48&page=" + p, "fanpelis");
        }
        for (var vi = 0; vi < variants.length; vi++) {
            var vq = variants[vi];
            sendSearchRequest("https://api.themoviedb.org/3/search/multi?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US&query=" + encodeURIComponent(vq), "watched");
            sendSearchRequest("https://fli.cx/api/search?q=" + encodeURIComponent(vq), "flicx");
            sendSearchRequest("https://lamovie.org/wp-api/v1/search?q=" + encodeURIComponent(vq) + "&postType=any&postsPerPage=32&page=1", "lamovie");
            sendSearchRequest("https://fanpelis.to/api/rest/search?q=" + encodeURIComponent(vq) + "&post_type=any&posts_per_page=32&page=1", "fanpelis");
        }
    }

    function matchesLetter(title, letter) {
        if (!letter || letter === "All") return true;
        var clean = String(title || "").trim();
        if (clean === "") return letter === "#";
        var first = clean.charAt(0).toUpperCase();
        if (letter === "#") return !/^[A-Z]$/.test(first);
        return first === String(letter).toUpperCase();
    }

    function stepAlphabetLetter(dir) {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        var idx = alphabetLetters.indexOf(activeLetter);
        if (idx < 0) idx = 0;
        var nextIdx = (idx + dir + alphabetLetters.length) % alphabetLetters.length;
        activeLetter = alphabetLetters[nextIdx];
        currentPage = 0;
        pendingGridIdx = 0;
        rebuildFilteredStream();
        if (filteredStreamModel.count < 8 && hasAnyMoreFeeds()) loadMoreStreamingFeeds();
    }

    function selectAlphabetLetter(letter) {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        activeLetter = letter;
        currentPage = 0;
        pendingGridIdx = 0;
        rebuildFilteredStream();
        if (filteredStreamModel.count < 8 && hasAnyMoreFeeds()) loadMoreStreamingFeeds();
    }

    function hasAnyMoreFeeds() {
        if (activeTab === "favorites" || activeTab === "history" || activeTab === "downloads" || activeTab === "search" || activeTab === "livetv") return false;
        if (activeTab === "anime") return hasMoreAnime || hasMoreUniqueStream;
        if (activeTab === "estrenos") return hasMoreTmdbEstrenos;
        if (activeTab === "tendencias") return hasMoreTmdbTendencias;
        return hasMoreMovies || hasMoreSeries || hasMoreFanMovies || hasMoreFanSeries || hasMoreTmdbMovies || hasMoreTmdbSeries || hasMoreRamo || hasMoreDacify;
    }

    function totalPages() {
        return Math.max(1, Math.ceil(filteredStreamModel.count / itemsPerPage));
    }

    function rebuildPageSlice() {
        pageStreamModel.clear();
        var tp = totalPages();
        if (currentPage >= tp) currentPage = tp - 1;
        if (currentPage < 0) currentPage = 0;
        var start = currentPage * itemsPerPage;
        var end = Math.min(filteredStreamModel.count, start + itemsPerPage);
        for (var i = start; i < end; i++) {
            pageStreamModel.append(filteredStreamModel.get(i));
        }
        if (pendingGridIdx >= 0) {
            if (pageStreamModel.count > 0) {
                gridIndex = Math.min(pageStreamModel.count - 1, Math.max(0, pendingGridIdx));
            } else {
                gridIndex = 0;
            }
            pendingGridIdx = -1;
        } else if (gridIndex >= pageStreamModel.count) {
            gridIndex = Math.max(0, pageStreamModel.count - 1);
        }
    }

    function nextPage() {
        var tp = totalPages();
        if (currentPage + 1 < tp) {
            if (typeof triggerHaptic === "function") triggerHaptic("toggle");
            triggerGridSoftSlide(1);
            currentPage += 1;
            if (pendingGridIdx < 0) pendingGridIdx = 0;
            rebuildPageSlice();
            if (currentPage + 2 >= tp && hasAnyMoreFeeds()) {
                loadMoreStreamingFeeds();
            }
        } else if (hasAnyMoreFeeds()) {
            loadMoreStreamingFeeds();
        }
    }

    function prevPage() {
        if (currentPage > 0) {
            if (typeof triggerHaptic === "function") triggerHaptic("toggle");
            triggerGridSoftSlide(-1);
            currentPage -= 1;
            if (pendingGridIdx < 0) pendingGridIdx = 0;
            rebuildPageSlice();
        }
    }

    function rebuildFilteredStream() {
        filteredStreamModel.clear();
        var src = [];
        var i;
        if (activeTab === "favorites") {
            for (i = 0; i < savedFavorites.length; i++) {
                var fav = savedFavorites[i];
                if (!fav) continue;
                if (!matchesLetter(fav.title || fav.label || "", activeLetter)) continue;
                src.push({
                    id: fav.id || fav.slug || String(i),
                    slug: fav.slug || fav.url || String(i),
                    apiSlug: fav.apiSlug || fav.slug || "",
                    mediaType: fav.mediaType || "movie",
                    source: fav.source || "Favorite",
                    sourceProvider: fav.sourceProvider || "lamovie",
                    altId: fav.altId || "",
                    altSlug: fav.altSlug || "",
                    altProvider: fav.altProvider || "",
                    feedTag: String(fav.feedTag || ""),
                    title: fav.title || fav.label || "Favorite",
                    year: fav.year || "",
                    rating: fav.rating || "",
                    genre: fav.genre || "Favorite",
                    thumb: fav.thumb || fav.backdrop || "",
                    backdrop: fav.backdrop || fav.thumb || "",
                    overview: fav.overview || "",
                    trailerId: fav.trailerId || "",
                    dmId: fav.dmId || "",
                    pageUrl: fav.pageUrl || fav.url || "https://lamovie.org"
                });
            }
        } else if (activeTab === "history") {
            for (i = 0; i < continueWatching.length; i++) {
                var hw = continueWatching[i];
                if (!hw) continue;
                if (!matchesLetter(hw.title || hw.label || "", activeLetter)) continue;
                src.push({
                    id: hw.id || hw.slug || String(i),
                    slug: hw.slug || hw.pageUrl || String(i),
                    apiSlug: hw.apiSlug || hw.slug || "",
                    mediaType: hw.mediaType || "movie",
                    source: hw.source || "History",
                    sourceProvider: hw.sourceProvider || "lamovie",
                    customSourceId: String(hw.customSourceId || ""),
                    altId: hw.altId || "",
                    altSlug: hw.altSlug || "",
                    altProvider: hw.altProvider || "",
                    feedTag: String(hw.feedTag || ""),
                    title: hw.title || hw.label || "Watched",
                    year: hw.year || "",
                    rating: hw.rating || "",
                    genre: hw.genre || "History",
                    thumb: hw.thumb || hw.backdrop || "",
                    backdrop: hw.backdrop || hw.thumb || "",
                    overview: hw.overview || "",
                    trailerId: hw.trailerId || "",
                    dmId: hw.dmId || "",
                    pageUrl: hw.pageUrl || "https://watched.cx"
                });
            }
        } else if (activeTab === "downloads") {
            for (i = 0; i < savedDownloads.length; i++) {
                var dl = savedDownloads[i];
                if (!dl) continue;
                if (!matchesLetter(dl.title || dl.label || "", activeLetter)) continue;
                src.push(dl);
            }
        } else if (activeTab === "livetv") {
            var filteredLive = getFilteredLiveChannels();
            for (i = 0; i < filteredLive.length; i++) {
                var lc = filteredLive[i];
                if (!lc) continue;
                src.push({
                    id: lc.id || String(i),
                    slug: lc.id || String(i),
                    apiSlug: lc.id || "",
                    mediaType: "livetv",
                    source: lc.sourceLabel || (lc.isPpvEvent ? "DaddyLive PPV" : (lc.isLiveSport ? "LIVE SPORTS" : "Watched.cx Live")),
                    sourceProvider: lc.sourceProvider || "watched",
                    altId: "",
                    altSlug: "",
                    altProvider: "",
                    feedTag: "livetv",
                    title: lc.title || "Live Channel",
                    year: lc.isPpvEvent ? "PPV" : (lc.isLiveSport ? "LIVE" : ""),
                    rating: "",
                    genre: lc.genre || "Live TV",
                    thumb: lc.logoUrl || lc.backdropUrl || "",
                    backdrop: lc.epgPosterUrl || lc.backdropUrl || lc.logoUrl || "",
                    overview: lc.epgTitle || lc.subtitle || lc.genre || "",
                    trailerId: "",
                    dmId: "",
                    pageUrl: lc.streamUrl || lc.proxyHlsUrl || "",
                    streamUrl: lc.streamUrl || lc.proxyHlsUrl || "",
                    isLiveSport: Boolean(lc.isLiveSport),
                    isPpvEvent: Boolean(lc.isPpvEvent),
                    countryCode: String(lc.countryCode || "")
                });
            }
        } else if (activeTab === "anime") {
            var aniList = animeItems.slice(0);
            var agLow = String(selectedAnimeGenre || "").toLowerCase();
            var srcPickA = String(selectedMediaSource || "all").toLowerCase();
            for (i = 0; i < aniList.length; i++) {
                var ai = aniList[i];
                if (!ai) continue;
                if (!matchesLetter(ai.title, activeLetter)) continue;
                if (agLow === "sources") {
                    if (srcPickA !== "all" && String(ai.sourceProvider || "").toLowerCase() !== srcPickA && String(ai.altProvider || "").toLowerCase() !== srcPickA) continue;
                } else if (agLow !== "" && String(ai.genre || "").toLowerCase().indexOf(agLow) < 0) {
                    continue;
                }
                src.push(ai);
            }
        } else if (activeTab === "estrenos" || activeTab === "tendencias") {
            var pool = activeTab === "estrenos" ? estrenosItems : tendenciasItems;
            if (pool.length === 0) {
                var baseAll = allStreamItems.length > 0 ? allStreamItems : fallbackCatalog;
                for (i = 0; i < baseAll.length; i++) {
                    if (baseAll[i] && String(baseAll[i].feedTag || "").indexOf(activeTab) >= 0) {
                        pool.push(baseAll[i]);
                    }
                }
            }
            for (i = 0; i < pool.length; i++) {
                var pe = pool[i];
                if (!pe || pe.mediaType === "youtube") continue;
                if (!matchesLetter(pe.title, activeLetter)) continue;
                src.push(pe);
            }
        } else {
            var base = allStreamItems.length > 0 ? allStreamItems : fallbackCatalog;
            var qClean = String(searchQuery || "").trim();
            var isGenreSources = (activeTab === "genre" && String(selectedGenre || "").toLowerCase() === "sources");
            var isMovieSourceFilter = (activeTab === "movies");
            var srcPickG = String(selectedMediaSource || "all").toLowerCase();
            var genreTerms = isGenreSources ? [] : String(selectedGenre || "").trim().toLowerCase().split("|");
            var scoredList = [];
            for (i = 0; i < base.length; i++) {
                var it = base[i];
                if (!it || it.mediaType === "youtube") continue;
                if (activeTab === "movies" && it.mediaType !== "movie") continue;
                if (activeTab === "series" && it.mediaType !== "series") continue;
                if (!matchesLetter(it.title, activeLetter)) continue;
                if (isGenreSources || (isMovieSourceFilter && srcPickG !== "all")) {
                    if (srcPickG !== "all" && String(it.sourceProvider || "").toLowerCase() !== srcPickG && String(it.altProvider || "").toLowerCase() !== srcPickG) continue;
                }
                if (!isGenreSources && activeTab === "genre" && genreTerms.length > 0 && genreTerms[0] !== "") {
                    var blob = (String(it.genre || "") + " " + String(it.title || "") + " " + String(it.overview || "")).toLowerCase();
                    var gMatched = false;
                    for (var gt = 0; gt < genreTerms.length; gt++) {
                        if (genreTerms[gt] !== "" && blob.indexOf(genreTerms[gt]) >= 0) { gMatched = true; break; }
                    }
                    if (!gMatched) continue;
                }
                if (qClean !== "") {
                    var sc = scoreMediaSearchRelevance(it, qClean);
                    if (sc <= 0) continue;
                    scoredList.push({ item: it, score: sc });
                } else {
                    src.push(it);
                }
            }
            if (qClean !== "") {
                scoredList.sort(function(a, b) {
                    if (b.score !== a.score) return b.score - a.score;
                    var ta = String(a.item.title || "").toLowerCase();
                    var tb = String(b.item.title || "").toLowerCase();
                    return ta < tb ? -1 : (ta > tb ? 1 : 0);
                });
                for (i = 0; i < scoredList.length; i++) src.push(scoredList[i].item);
            } else if (activeTab === "forme" && activeLetter === "All" && (savedFavorites.length > 0 || continueWatching.length > 0)) {
                var prefMap = {};
                var seedLists = [savedFavorites, continueWatching];
                for (var sl = 0; sl < seedLists.length; sl++) {
                    for (var si = 0; si < seedLists[sl].length; si++) {
                        var seedItem = seedLists[sl][si];
                        if (!seedItem || !seedItem.genre) continue;
                        var gParts = String(seedItem.genre).toLowerCase().split(/[\/,|]/);
                        for (var gp = 0; gp < gParts.length; gp++) {
                            var gk = gParts[gp].trim();
                            if (gk.length >= 3 && gk !== "películas" && gk !== "series") {
                                prefMap[gk] = (prefMap[gk] || 0) + 1;
                            }
                        }
                    }
                }
                var withPref = [];
                for (i = 0; i < src.length; i++) {
                    var curIt = src[i];
                    var aff = 0;
                    var cg = String(curIt.genre || "").toLowerCase();
                    for (var pk in prefMap) {
                        if (Object.prototype.hasOwnProperty.call(prefMap, pk) && cg.indexOf(pk) >= 0) {
                            aff += prefMap[pk];
                        }
                    }
                    withPref.push({ item: curIt, aff: aff, idx: i });
                }
                withPref.sort(function(a, b) {
                    if (b.aff !== a.aff) return b.aff - a.aff;
                    return a.idx - b.idx;
                });
                src = [];
                for (i = 0; i < withPref.length; i++) src.push(withPref[i].item);
            }
        }
        if (activeLetter !== "All" && String(searchQuery || "").trim() === "") {
            src.sort(function(a, b) {
                var ta = String(a.title || "").toLowerCase();
                var tb = String(b.title || "").toLowerCase();
                return ta < tb ? -1 : (ta > tb ? 1 : 0);
            });
        }
        for (i = 0; i < src.length; i++) {
            filteredStreamModel.append(src[i]);
        }
        rebuildPageSlice();
    }

    function destroyPreviewPlayer() {
        detailPreviewDirectUrl = "";
        try { previewVideoPlayer.stop(); } catch (e0) {}
        if (inlineWebView) {
            try { inlineWebView.destroy(); } catch (e) {}
            inlineWebView = null;
        }
    }

    function destroyFullscreenPlayer() {
        activeFullscreenStream = "";
        fsVideoReady = false;
        fsTitleTimer.stop();
        fsTitleSafetyTimer.stop();
        fsLogoTimer.stop();
        fsWebReadyFallbackTimer.stop();
        try { fullscreenVideoPlayer.stop(); } catch (e0) {}
        if (fullWebView) {
            try { fullWebView.destroy(); } catch (e2) {}
            fullWebView = null;
        }
    }

    function mountNativeVideo(streamUrl) {
        if (!streamUrl) return false;
        destroyFullscreenPlayer();
        activeFullscreenStream = String(streamUrl).trim();
        fullscreenStatusText = "";
        osdVisible = false;
        osdHideTimer.stop();
        showFullscreenIntroOverlays();
        Qt.callLater(function() { try { browserRoot.forceActiveFocus(); } catch (eFv) {} });
        try { fullscreenVideoPlayer.play(); } catch (e) {}
        return true;
    }

    function mountWebInto(hostItem, targetUrl, disableInput, assignProp, optionalHtml, optionalBaseUrl) {
        if ((!targetUrl && !optionalHtml) || !hostItem) return;
        var lockInput = disableInput || assignProp === "full" || assignProp === "inline";
        var extra = lockInput ? "; enabled: false; focus: false" : "; focus: false";
        var candidates = [
            "import QtQuick 2.12; import QtWebView 1.1; WebView { x: 0; y: 0; width: parent.width; height: parent.height" + extra + " }",
            "import QtQuick 2.12; import QtWebView 1.0; WebView { x: 0; y: 0; width: parent.width; height: parent.height" + extra + " }",
            "import QtQuick 2.12; import QtWebView 1.15; WebView { x: 0; y: 0; width: parent.width; height: parent.height" + extra + " }",
            "import QtQuick 2.12; import QtWebEngine 1.8; WebEngineView { x: 0; y: 0; width: parent.width; height: parent.height" + extra + " }"
        ];
        for (var i = 0; i < candidates.length; i++) {
            try {
                var o = Qt.createQmlObject(candidates[i], hostItem, "netflixWeb_" + assignProp + "_" + i);
                if (o) {
                    if (optionalHtml && typeof o.loadHtml === "function") {
                        o.loadHtml(optionalHtml, optionalBaseUrl || targetUrl || "https://lamovie.org/");
                    } else {
                        o.url = String(targetUrl);
                    }
                    if (assignProp === "inline") inlineWebView = o;
                    else if (assignProp === "full") {
                        fullWebView = o;
                        fsWebReadyFallbackTimer.restart();
                        osdVisible = false;
                        osdHideTimer.stop();
                        showFullscreenIntroOverlays();
                    }
                    else if (assignProp === "external") nativeWebView = o;
                    fullscreenStatusText = "";
                    Qt.callLater(function() { try { browserRoot.forceActiveFocus(); } catch (eF1) {} });
                    return;
                }
            } catch (e) {}
        }
    }

    function startPreviewPlayback(streamOrEmbedUrl) {
        destroyPreviewPlayer();
        if (!streamOrEmbedUrl || previewPaused || fullscreenVideo) return;
        var clean = String(streamOrEmbedUrl).trim();
        if (/\.(m3u8|mp4|webm)(\?|$)/i.test(clean)) {
            detailPreviewDirectUrl = clean;
            try { previewVideoPlayer.play(); } catch (e) {}
        } else {
            mountWebInto(previewVideoHost, clean, true, "inline", "", "");
        }
    }

    function togglePreviewPlayback() {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        previewPaused = !previewPaused;
        if (previewPaused) {
            destroyPreviewPlayer();
        } else {
            if (detailPreviewUrl !== "") startPreviewPlayback(detailPreviewUrl);
        }
    }

    function pickSubPlaylistFromMaster(m3u8Text, masterUrl, rttMs) {
        var lines = String(m3u8Text || "").split(/\r?\n/);
        var baseDir = String(masterUrl || "").replace(/\/[^\/?#]*(?:\?[^#]*)?(?:#.*)?$/, "/");
        var variants = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line || line.indexOf("#") === 0) continue;
            var abs = line.indexOf("http") === 0 ? line : (baseDir + line.replace(/^\//, ""));
            abs = abs.split("#")[0];
            var prev = i > 0 ? lines[i - 1] : "";
            var bwMatch = prev.match(/BANDWIDTH=(\d+)/i);
            var bw = bwMatch ? parseInt(bwMatch[1], 10) : (variants.length + 1) * 500000;
            variants.push({ url: abs, bw: bw });
        }
        variants.sort(function(a, b) { return a.bw - b.bw; });
        var cleanMaster = String(masterUrl || "").split("#")[0];
        if (variants.length === 0) return cleanMaster;
        // Start at saved preferred HD quality if throttled earlier, or highest HD quality by default
        if (preferredStreamBw > 0) {
            var chosen = variants[0];
            for (var v = 0; v < variants.length; v++) {
                if (variants[v].bw <= preferredStreamBw) chosen = variants[v];
            }
            return chosen.url;
        }
        if (typeof rttMs === "number" && rttMs > 2200 && variants.length > 1) {
            var stepDown = variants[variants.length - 2];
            preferredStreamBw = stepDown.bw;
            if (typeof api !== "undefined" && api.memory) {
                try { api.memory.set("PREFERRED_STREAM_QUALITY_V1", String(stepDown.bw)); } catch (eBw) {}
            }
            return stepDown.url;
        }
        return variants[variants.length - 1].url || cleanMaster;
    }

    function applyResolvedDailymotionStream(streamUrl, expectedTitle, forFullscreen) {
        if (!detailOpen || detailItem.title !== expectedTitle || !streamUrl) return;
        var cleanUrl = String(streamUrl).split("#")[0];
        detailPreviewUrl = cleanUrl;
        if (detailPlayUrl === "" || forFullscreen) detailPlayUrl = cleanUrl;
        if (fullscreenVideo && (forFullscreen || fullscreenPending)) {
            fullscreenPending = false;
            mountNativeVideo(cleanUrl);
        } else if (!previewPaused && !fullscreenVideo) {
            startPreviewPlayback(cleanUrl);
        }
    }

    function resolveDailymotionHlsForId(dmId, expectedTitle, forFullscreen) {
        if (!dmId) return;
        var dmStart = Date.now();
        var xhrM = new XMLHttpRequest();
        xhrM.onreadystatechange = function() {
            if (xhrM.readyState !== XMLHttpRequest.DONE) return;
            if (!detailOpen || detailItem.title !== expectedTitle) return;
            if (xhrM.status >= 200 && xhrM.status < 400 && xhrM.responseText) {
                try {
                    var metaRtt = Date.now() - dmStart;
                    var mj = JSON.parse(xhrM.responseText);
                    var q = mj && mj.qualities ? mj.qualities : null;
                    var directFast = "";
                    var masterHls = "";
                    if (q && Array.isArray(q["380"]) && q["380"].length > 0 && q["380"][0].url) {
                        directFast = String(q["380"][0].url).split("#")[0];
                    } else if (q && Array.isArray(q["480"]) && q["480"].length > 0 && q["480"][0].url) {
                        directFast = String(q["480"][0].url).split("#")[0];
                    }
                    if (q && Array.isArray(q.auto) && q.auto.length > 0 && q.auto[0].url) {
                        masterHls = String(q.auto[0].url).split("#")[0];
                    }
                    if (masterHls !== "" && metaRtt <= 1200) {
                        var hlsStart = Date.now();
                        var xhrP = new XMLHttpRequest();
                        xhrP.onreadystatechange = function() {
                            if (xhrP.readyState !== XMLHttpRequest.DONE) return;
                            if (!detailOpen || detailItem.title !== expectedTitle) return;
                            var manRtt = Date.now() - hlsStart;
                            if (xhrP.status >= 200 && xhrP.status < 400 && xhrP.responseText && xhrP.responseText.indexOf("#EXT-X-STREAM-INF") >= 0) {
                                var subUrl = pickSubPlaylistFromMaster(xhrP.responseText, masterHls, Math.max(metaRtt, manRtt));
                                applyResolvedDailymotionStream(subUrl, expectedTitle, forFullscreen);
                            } else {
                                applyResolvedDailymotionStream(masterHls, expectedTitle, forFullscreen);
                            }
                        };
                        xhrP.onerror = function() {
                            applyResolvedDailymotionStream(directFast || masterHls, expectedTitle, forFullscreen);
                        };
                        xhrP.open("GET", masterHls);
                        xhrP.send();
                        return;
                    }
                    if (directFast !== "") {
                        applyResolvedDailymotionStream(directFast, expectedTitle, forFullscreen);
                        return;
                    }
                    if (masterHls !== "") {
                        applyResolvedDailymotionStream(masterHls, expectedTitle, forFullscreen);
                        return;
                    }
                } catch (e) {}
            }
            if (forFullscreen && fullscreenVideo) {
                mountWebInto(fullscreenHost, "https://www.dailymotion.com/embed/video/" + dmId + "?autoplay=1", false, "full", "", "");
            }
        };
        xhrM.open("GET", "https://www.dailymotion.com/player/metadata/video/" + encodeURIComponent(dmId));
        xhrM.send();
    }

    function resolvePreviewTrailerForTitle(itemTitle, dmIdHint, isYouTubeItem) {
        if (dmIdHint && dmIdHint !== "") {
            resolveDailymotionHlsForId(dmIdHint, itemTitle, isYouTubeItem);
            return;
        }
        var expected = itemTitle;
        var clean = String(itemTitle || "").replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ").trim();
        var fallbackSearch = function() {
            var xhrT = new XMLHttpRequest();
            xhrT.onreadystatechange = function() {
                if (xhrT.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expected) return;
                if (xhrT.status >= 200 && xhrT.status < 400 && xhrT.responseText) {
                    try {
                        var pj = JSON.parse(xhrT.responseText);
                        /* SKL3_YT_TRAILER_FALLBACK */
                        var list = (pj && Array.isArray(pj.list)) ? pj.list : [];
                        if (list.length > 0 && list[0] && list[0].id) {
                            resolveDailymotionHlsForId(String(list[0].id), expected, isYouTubeItem);
                        } else {
                            var xhrYt = new XMLHttpRequest();
                            xhrYt.onreadystatechange = function() {
                                if (xhrYt.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expected) return;
                                var mYt = String(xhrYt.responseText || "").match(/"videoId":"([A-Za-z0-9_-]{11})"/);
                                if (mYt && mYt[1]) {
                                    var ytEmb = "https://www.youtube.com/embed/" + mYt[1] + "?autoplay=1&mute=" + (browserRoot.previewMuted ? "1" : "0") + "&controls=0&modestbranding=1&rel=0&playsinline=1&loop=1&playlist=" + mYt[1];
                                    detailPreviewUrl = ytEmb;
                                    startPreviewPlayback(ytEmb);
                                }
                            };
                            xhrYt.open("GET", "https://www.youtube.com/results?search_query=" + encodeURIComponent(clean + " official trailer"));
                            xhrYt.send();
                        }
                    } catch (e) {}
                }
            };
            xhrT.open("GET", "https://api.dailymotion.com/videos?search=" + encodeURIComponent(clean + " official trailer") + "&fields=id,title&limit=4&sort=relevance");
            xhrT.send();
        };

        if (detailItem && (detailItem.sourceProvider === "watched" || detailItem.sourceProvider === "bingebang" || detailItem.sourceProvider === "dacify") && /^\d+$/.test(String(detailItem.id || ""))) {
            var mdKind = detailItem.mediaType === "series" ? "tv" : "movie";
            var xhrV = new XMLHttpRequest();
            xhrV.onreadystatechange = function() {
                if (xhrV.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expected) return;
                if (xhrV.status >= 200 && xhrV.status < 400 && xhrV.responseText) {
                    try {
                        var vj = JSON.parse(xhrV.responseText);
                        var vids = (vj && Array.isArray(vj.results)) ? vj.results : [];
                        var bestKey = "";
                        for (var vi = 0; vi < vids.length; vi++) {
                            var vd = vids[vi];
                            if (vd && vd.site === "YouTube" && vd.key) {
                                if (vd.type === "Trailer") { bestKey = String(vd.key); break; }
                                if (bestKey === "") bestKey = String(vd.key);
                            }
                        }
                        if (bestKey !== "") {
                            var ytMd = "https://www.youtube.com/embed/" + bestKey + "?autoplay=1&mute=" + (browserRoot.previewMuted ? "1" : "0") + "&controls=0&modestbranding=1&rel=0&playsinline=1&loop=1&playlist=" + bestKey;
                            detailPreviewUrl = ytMd;
                            startPreviewPlayback(ytMd);
                            return;
                        }
                    } catch (eV) {}
                }
                fallbackSearch();
            };
            xhrV.onerror = function() { fallbackSearch(); };
            xhrV.open("GET", "https://api.themoviedb.org/3/" + mdKind + "/" + encodeURIComponent(String(detailItem.id)) + "/videos?api_key=4803cc94c4172a32fc2851dda48d254f");
            xhrV.send();
            return;
        }
        fallbackSearch();
    }

    function scoreEmbedByAudioPref(labelStr, urlStr, prefLang) {
        var txt = (String(labelStr || "") + " " + String(urlStr || "")).toLowerCase();
        var s = 0;
        if (urlStr.indexOf(".m3u8") >= 0) s += 50;
        if (urlStr.indexOf("vimeos.net") >= 0) s += 30;
        if (prefLang === "es") {
            if (txt.indexOf("latino") >= 0 || txt.indexOf("español") >= 0 || txt.indexOf("espanol") >= 0 || txt.indexOf("castellano") >= 0 || txt.indexOf("(es)") >= 0) s += 120;
            else if (txt.indexOf("subtitulado") >= 0 || txt.indexOf("sub") >= 0) s += 70;
            else if (txt.indexOf("english") >= 0 || txt.indexOf("inglés") >= 0 || txt.indexOf("ingles") >= 0) s -= 20;
        } else {
            if (txt.indexOf("english") >= 0 || txt.indexOf("inglés") >= 0 || txt.indexOf("ingles") >= 0 || txt.indexOf("flicx") >= 0 || txt.indexOf("watched") >= 0) s += 120;
            else if (txt.indexOf("subtitulado") >= 0) s += 60;
            else if (txt.indexOf("latino") >= 0 || txt.indexOf("español") >= 0) s -= 20;
        }
        return s;
    }

    function appendPlayerEmbedsFromJson(jsonText, providerLabel) {
        var collected = [];
        try {
            var res = JSON.parse(jsonText);
            var embeds = (res && res.data && Array.isArray(res.data.embeds)) ? res.data.embeds
                       : (res && Array.isArray(res.embeds) ? res.embeds
                       : (res && res.data && Array.isArray(res.data.sources) ? res.data.sources : []));
            var i;
            for (i = 0; i < embeds.length; i++) {
                var emb = embeds[i];
                var srcUrl = String(emb.url || emb.src || "").trim();
                if (srcUrl.indexOf("//") === 0) srcUrl = "https:" + srcUrl;
                if (srcUrl === "" || srcUrl.indexOf("vidsrc.icu") >= 0 || srcUrl.indexOf("moviedeck.xyz") >= 0) continue;
                var dup = false;
                for (var k = 0; k < playerSourcesModel.count; k++) {
                    if (playerSourcesModel.get(k).url === srcUrl) { dup = true; break; }
                }
                if (dup) continue;
                var srvName = String(emb.service_name || emb.server || emb.lang || emb.language || emb.audio || ("Server " + (collected.length + 1)));
                var lbl = providerLabel !== "" ? (srvName + " (" + providerLabel + ")") : srvName;
                collected.push({ label: lbl, url: srcUrl, score: scoreEmbedByAudioPref(lbl, srcUrl, audioPrefLang) });
            }
            collected.sort(function(a, b) { return b.score - a.score; });
            for (i = 0; i < collected.length; i++) {
                playerSourcesModel.append({ label: collected[i].label, url: collected[i].url });
            }
        } catch (e) {}
        return playerSourcesModel.count > 0 ? playerSourcesModel.get(0).url : "";
    }

    function appendUniqueSource(lbl, srcUrl) {
        if (!srcUrl || srcUrl === "") return;
        for (var k = 0; k < playerSourcesModel.count; k++) {
            if (playerSourcesModel.get(k).url === srcUrl) return;
        }
        playerSourcesModel.append({ label: lbl, url: srcUrl });
    }

    function resolveFliCxWatchBundle(slugVal, expectedTitle, andAutoLaunch, seasonN, epNum, onDone) {
        var isSerFx = (detailItem && detailItem.mediaType === "series");
        var cleanSlug = String(slugVal || "").trim();
        if (cleanSlug === "") {
            if (onDone) { onDone(); return; }
            streamsLoading = false;
            return;
        }
        var watchUrls = isSerFx
            ? [
                "https://fli.cx/watch/" + encodeURIComponent(cleanSlug) + "/s" + Math.max(1, seasonN || 1) + "e" + Math.max(1, epNum || 1),
                "https://fli.cx/watch/" + encodeURIComponent(cleanSlug)
              ]
            : ["https://fli.cx/watch/" + encodeURIComponent(cleanSlug)];

        var tryWatchIdx = function(wIdx) {
            if (wIdx >= watchUrls.length) {
                if (onDone) { onDone(); return; }
                streamsLoading = false;
                return;
            }
            var watchUrl = watchUrls[wIdx];
            var xhrFxW = new XMLHttpRequest();
            xhrFxW.onreadystatechange = function() {
                if (xhrFxW.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) {
                    if (onDone) onDone();
                    return;
                }
                var pickedStream = "";
                if (xhrFxW.status >= 200 && xhrFxW.status < 400 && xhrFxW.responseText) {
                    var body = xhrFxW.responseText;
                    var hlsM = body.match(/"sources"\s*:\s*\[\s*\{\s*"src"\s*:\s*"([^"]+\.m3u8[^"]*)"/i)
                            || body.match(/(\/api\/s\/[^"'\s\\<>]+\.m3u8(?:\?[^"'\s\\<>]*)?)/i)
                            || body.match(/(https?:\/\/[^"'\s\\<>]+\.m3u8(?:\?[^"'\s\\<>]*)?)/i);
                    if (hlsM && hlsM[1]) {
                        var rawSrc = hlsM[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/");
                        if (rawSrc.indexOf("//") === 0) rawSrc = "https:" + rawSrc;
                        else if (rawSrc.indexOf("/") === 0) rawSrc = "https://fli.cx" + rawSrc;
                        pickedStream = rawSrc;
                        appendUniqueSource("Fli.cx HD (EN)", pickedStream);
                        if (detailPlayUrl === "" || audioPrefLang === "en") detailPlayUrl = pickedStream;
                    }
                    var tmdbM = body.match(/"tmdbId"\s*:\s*(\d+)/i);
                    if (tmdbM && tmdbM[1]) fetchSubtitlesForCurrentDetail(tmdbM[1], isSerFx, seasonN || 1, epNum || 1);
                    var trkRe = /"src"\s*:\s*"([^"]+\.(?:vtt|srt)[^"]*)"[^}]*"label"\s*:\s*"([^"]+)"/gi;
                    var tm;
                    var nextTracks = subtitleTracks.slice(0);
                    while ((tm = trkRe.exec(body)) !== null) {
                        var tUrl = tm[1].replace(/\\\//g, "/");
                        if (tUrl.indexOf("/") === 0) tUrl = "https://fli.cx" + tUrl;
                        var tLbl = String(tm[2] || "").toLowerCase();
                        if (tLbl.indexOf("english") >= 0 || tLbl === "en") nextTracks.push({ lang: "en", label: "English", url: tUrl });
                        else if (tLbl.indexOf("spanish") >= 0 || tLbl.indexOf("español") >= 0 || tLbl === "es") nextTracks.push({ lang: "es", label: "Español", url: tUrl });
                    }
                    subtitleTracks = nextTracks;
                }
                if (pickedStream === "" && wIdx + 1 < watchUrls.length) {
                    tryWatchIdx(wIdx + 1);
                    return;
                }
                if (onDone) { onDone(); return; }
                streamsLoading = false;
                if (detailPlayUrl === "" && playerSourcesModel.count > 0) {
                    detailPlayUrl = playerSourcesModel.get(0).url;
                }
                if ((andAutoLaunch || fullscreenPending) && fullscreenVideo && detailPlayUrl !== "") {
                    fullscreenPending = false;
                    mountFullscreenTarget(detailPlayUrl);
                }
            };
            xhrFxW.onerror = function() {
                if (wIdx + 1 < watchUrls.length) {
                    tryWatchIdx(wIdx + 1);
                    return;
                }
                if (onDone) { onDone(); return; }
                streamsLoading = false;
                if ((andAutoLaunch || fullscreenPending) && fullscreenVideo && detailPlayUrl !== "") {
                    fullscreenPending = false;
                    mountFullscreenTarget(detailPlayUrl);
                }
            };
            xhrFxW.open("GET", watchUrl);
            xhrFxW.setRequestHeader("RSC", "1");
            xhrFxW.send();
        };
        tryWatchIdx(0);
    }

    function cleanAnimeSearchTitleQml(rawTitle) {
        return String(rawTitle || "")
            .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, " ")
            .replace(/\s*[:\-–]\s*(?:The\s+)?(?:Final\s+)?(?:Season|Part|Cour|Arc|Chapter|The Movie)\b[\s\S]*$/i, "")
            .replace(/\b(?:The\s+)?Final\s+Season\b[\s\S]*$/i, "")
            .replace(/\b(?:Season|Part|Cour)\s*\d+\b[\s\S]*$/i, "")
            .replace(/\s+(?:II|III|IV|V)$/i, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    function scoreFliCxCandidateQml(itemTitle, queryTitle, wantSeries, itemMediaType) {
        var normItem = String(itemTitle || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
        var normQuery = String(queryTitle || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
        var sc = 0;
        if (normItem === normQuery) sc += 300;
        else if (normItem.indexOf(normQuery) === 0) sc += 160;
        else if (normItem.indexOf(normQuery) >= 0) sc += 90;
        if ((wantSeries && itemMediaType === "series") || (!wantSeries && itemMediaType === "movie")) sc += 80;
        var junkTerms = ["audio edition", "creating the world", "creating ", "making of", "behind the", "inside the", "documentary", "featurette", "recap", "cast reunion"];
        for (var ji = 0; ji < junkTerms.length; ji++) {
            if (normItem.indexOf(junkTerms[ji]) >= 0 && normQuery.indexOf(junkTerms[ji]) < 0) sc -= 400;
        }
        return sc;
    }

    function resolveCrossProviderStreams(expectedTitle, isSer, seasonN, epNum, andAutoLaunch, fallbackUrl) {
        var isAni = Boolean(detailItem && (String(detailItem.feedTag || "").indexOf("anime") >= 0 || String(detailItem.slug || "").indexOf("anime-") === 0));
        var baseClean = String(expectedTitle || "").replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "").replace(/\s+/g, " ").trim();
        var cleanQ = isAni ? cleanAnimeSearchTitleQml(baseClean) : baseClean;
        if (cleanQ === "") cleanQ = baseClean;
        if (cleanQ === "") {
            if (fallbackUrl) appendUniqueSource("Web Source", fallbackUrl);
            if (detailPlayUrl === "" && playerSourcesModel.count > 0) detailPlayUrl = playerSourcesModel.get(0).url;
            streamsLoading = false;
            return;
        }
        var pendingX = 3;
        var finishX = function() {
            pendingX--;
            if (pendingX <= 0) {
                if (playerSourcesModel.count === 0 && fallbackUrl) {
                    appendUniqueSource("Web Source", fallbackUrl);
                }
                streamsLoading = false;
                if (detailPlayUrl === "" && playerSourcesModel.count > 0) {
                    detailPlayUrl = playerSourcesModel.get(0).url;
                }
                if ((andAutoLaunch || fullscreenPending) && fullscreenVideo && detailPlayUrl !== "") {
                    fullscreenPending = false;
                    mountFullscreenTarget(detailPlayUrl);
                }
            }
        };

        // 1. Fli.cx search -> score and try top 3 matching candidates until direct .m3u8 resolves
        var xhrFxS = new XMLHttpRequest();
        xhrFxS.onreadystatechange = function() {
            if (xhrFxS.readyState !== XMLHttpRequest.DONE) return;
            if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); return; }
            var candidates = [];
            if (xhrFxS.status >= 200 && xhrFxS.status < 400 && xhrFxS.responseText) {
                var fxList = parseFliCxSearchList(xhrFxS.responseText);
                for (var fi = 0; fi < fxList.length; fi++) {
                    var cand = fxList[fi];
                    var sc = scoreFliCxCandidateQml(cand.title, cleanQ, isSer, cand.mediaType);
                    if (sc > -100) candidates.push({ slug: cand.apiSlug, score: sc });
                }
                candidates.sort(function(a, b) { return b.score - a.score; });
            }
            var tryCandIdx = function(ci) {
                if (ci >= Math.min(3, candidates.length)) { finishX(); return; }
                var beforeCount = playerSourcesModel.count;
                resolveFliCxWatchBundle(candidates[ci].slug, expectedTitle, andAutoLaunch, seasonN, epNum, function() {
                    if (playerSourcesModel.count > beforeCount) finishX();
                    else tryCandIdx(ci + 1);
                });
            };
            if (candidates.length > 0) { tryCandIdx(0); return; }
            finishX();
        };
        xhrFxS.onerror = function() { finishX(); };
        xhrFxS.open("GET", "https://fli.cx/api/search?q=" + encodeURIComponent(cleanQ));
        xhrFxS.setRequestHeader("Accept", "application/json");
        xhrFxS.send();

        // Helper: search LaMovie & Fanpelis across English + Spanish localized titles
        var searchLaMovieAndFanpelis = function(queryTerms) {
            var qArr = (Array.isArray(queryTerms) && queryTerms.length > 0) ? queryTerms : [cleanQ];
            var searchLmIdx = function(qi) {
                if (qi >= qArr.length) { finishX(); return; }
                var xhrLmS = new XMLHttpRequest();
                xhrLmS.onreadystatechange = function() {
                    if (xhrLmS.readyState !== XMLHttpRequest.DONE) return;
                    if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); return; }
                    if (xhrLmS.status >= 200 && xhrLmS.status < 400 && xhrLmS.responseText) {
                        try {
                            var lmJ = JSON.parse(xhrLmS.responseText);
                            var lmPosts = (lmJ && lmJ.data && Array.isArray(lmJ.data.posts)) ? lmJ.data.posts : [];
                            var bestLm = lmPosts.length > 0 ? lmPosts[0] : null;
                            if (bestLm && bestLm._id) {
                                var xhrLmP = new XMLHttpRequest();
                                xhrLmP.onreadystatechange = function() {
                                    if (xhrLmP.readyState !== XMLHttpRequest.DONE) return;
                                    if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); return; }
                                    if (xhrLmP.status >= 200 && xhrLmP.status < 400 && xhrLmP.responseText) {
                                        var prefLm = appendPlayerEmbedsFromJson(xhrLmP.responseText, "LaMovie");
                                        if (prefLm !== "" && (detailPlayUrl === "" || audioPrefLang === "es")) detailPlayUrl = prefLm;
                                    }
                                    finishX();
                                };
                                xhrLmP.onerror = function() { finishX(); };
                                xhrLmP.open("GET", "https://lamovie.org/wp-api/v1/player?postId=" + encodeURIComponent(String(bestLm._id)) + "&demo=0");
                                xhrLmP.setRequestHeader("Accept", "application/json");
                                xhrLmP.send();
                                return;
                            }
                        } catch (eLm) {}
                    }
                    searchLmIdx(qi + 1);
                };
                xhrLmS.onerror = function() { searchLmIdx(qi + 1); };
                xhrLmS.open("GET", "https://lamovie.org/wp-api/v1/search?q=" + encodeURIComponent(qArr[qi]) + "&postType=" + (isSer ? "tvshows" : "movies") + "&postsPerPage=4&page=1");
                xhrLmS.setRequestHeader("Accept", "application/json");
                xhrLmS.send();
            };

            var searchFpIdx = function(qi) {
                if (qi >= qArr.length) { finishX(); return; }
                var xhrFpS = new XMLHttpRequest();
                xhrFpS.onreadystatechange = function() {
                    if (xhrFpS.readyState !== XMLHttpRequest.DONE) return;
                    if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); return; }
                    if (xhrFpS.status >= 200 && xhrFpS.status < 400 && xhrFpS.responseText) {
                        try {
                            var fpJ = JSON.parse(xhrFpS.responseText);
                            var fpPosts = (fpJ && fpJ.data && Array.isArray(fpJ.data.posts)) ? fpJ.data.posts : [];
                            var bestFp = fpPosts.length > 0 ? fpPosts[0] : null;
                            if (bestFp && bestFp._id) {
                                var xhrFpP = new XMLHttpRequest();
                                xhrFpP.onreadystatechange = function() {
                                    if (xhrFpP.readyState !== XMLHttpRequest.DONE) return;
                                    if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); return; }
                                    if (xhrFpP.status >= 200 && xhrFpP.status < 400 && xhrFpP.responseText) {
                                        var prefFp = appendPlayerEmbedsFromJson(xhrFpP.responseText, "Fanpelis");
                                        if (detailPlayUrl === "" && prefFp !== "") detailPlayUrl = prefFp;
                                    }
                                    finishX();
                                };
                                xhrFpP.onerror = function() { finishX(); };
                                xhrFpP.open("GET", "https://fanpelis.to/api/rest/player?post_id=" + encodeURIComponent(String(bestFp._id)) + "&_any=1");
                                xhrFpP.setRequestHeader("Accept", "application/json");
                                xhrFpP.send();
                                return;
                            }
                        } catch (eFp) {}
                    }
                    searchFpIdx(qi + 1);
                };
                xhrFpS.onerror = function() { searchFpIdx(qi + 1); };
                xhrFpS.open("GET", "https://fanpelis.to/api/rest/search?q=" + encodeURIComponent(qArr[qi]) + "&post_type=" + (isSer ? "tvshows" : "movies") + "&posts_per_page=4&page=1");
                xhrFpS.setRequestHeader("Accept", "application/json");
                xhrFpS.send();
            };

            searchLmIdx(0);
            searchFpIdx(0);
        };

        var curIdStr = String((detailItem && detailItem.id) || "");
        if (/^\d+$/.test(curIdStr)) {
            var xhrEs = new XMLHttpRequest();
            xhrEs.onreadystatechange = function() {
                if (xhrEs.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) { finishX(); finishX(); return; }
                var terms = [cleanQ];
                if (xhrEs.status >= 200 && xhrEs.status < 400 && xhrEs.responseText) {
                    try {
                        var ej = JSON.parse(xhrEs.responseText);
                        var esTitle = String((ej && (ej.title || ej.name)) || "").trim();
                        if (esTitle !== "" && esTitle.toLowerCase() !== cleanQ.toLowerCase()) terms.push(esTitle);
                    } catch (eEs) {}
                }
                searchLaMovieAndFanpelis(terms);
            };
            xhrEs.onerror = function() { searchLaMovieAndFanpelis([cleanQ]); };
            xhrEs.open("GET", "https://api.themoviedb.org/3/" + (isSer ? "tv/" : "movie/") + encodeURIComponent(curIdStr) + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=es-MX");
            xhrEs.send();
        } else {
            searchLaMovieAndFanpelis([cleanQ]);
        }
    }

    function tryNextFullscreenSource() {
        if (!fullscreenVideo || playerSourcesModel.count <= 1) return false;
        var nextIdx = selectedPlayerIdx + 1;
        if (nextIdx >= playerSourcesModel.count) return false;
        selectedPlayerIdx = nextIdx;
        var nextSrc = playerSourcesModel.get(nextIdx);
        if (nextSrc && nextSrc.url) {
            detailPlayUrl = nextSrc.url;
            fullscreenStatusText = tr("Switching server...");
            mountFullscreenTarget(nextSrc.url);
            return true;
        }
        return false;
    }

    function loadPlayerSourcesByPostId(targetId, expectedTitle, andAutoLaunch, providerOverride) {
        var prov = providerOverride || (detailItem && detailItem.sourceProvider ? detailItem.sourceProvider : "lamovie");
        var isFp = (prov === "fanpelis");
        var isMd = (prov === "watched" || prov === "bingebang" || prov === "dacify");
        var isFx = (prov === "flicx");
        var isLv = (prov === "levidia");
        var isUs = (prov === "uniquestream");
        var isRf = (prov === "ramoflix");
        var isCustom = (prov === "custom");

        playerSourcesModel.clear();
        selectedPlayerIdx = 0;

        if (isCustom && detailItem && detailItem.pageUrl) {
            playerSourcesModel.append({ label: detailItem.source || "Custom URL", url: detailItem.pageUrl });
            detailPlayUrl = detailItem.pageUrl;
            streamsLoading = false;
            if ((andAutoLaunch || fullscreenPending) && fullscreenVideo) {
                fullscreenPending = false;
                mountFullscreenTarget(detailPlayUrl);
            }
            return;
        }

        if (isUs && detailItem) {
            resolveUniqueStreamHlsQml(targetId || detailItem.apiSlug || detailItem.id, detailItem.mediaType === "movie", expectedTitle, andAutoLaunch);
            return;
        }

        if (isRf && detailItem) {
            resolveRamoFlixPlayersQml(detailItem.pageUrl || "", expectedTitle, andAutoLaunch);
            return;
        }

        if (isFx && detailItem) {
            var epNumFx = (episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count && episodesModel.get(selectedEpisodeIdx).epNum)
                ? episodesModel.get(selectedEpisodeIdx).epNum : (selectedEpisodeIdx + 1);
            resolveFliCxWatchBundle(detailItem.apiSlug || targetId, expectedTitle, andAutoLaunch, activeSeason, epNumFx, null);
            return;
        }

        if (isLv && detailItem) {
            var epNumLv = (episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count && episodesModel.get(selectedEpisodeIdx).epNum)
                ? episodesModel.get(selectedEpisodeIdx).epNum : (selectedEpisodeIdx + 1);
            resolveCrossProviderStreams(expectedTitle, detailItem.mediaType === "series", activeSeason, epNumLv, andAutoLaunch, detailItem.pageUrl || "");
            return;
        }

        if (isMd) {
            var isSerMd = (detailItem && detailItem.mediaType === "series");
            var epNumMd = (episodesModel.count > 0 && selectedEpisodeIdx >= 0 && selectedEpisodeIdx < episodesModel.count && episodesModel.get(selectedEpisodeIdx).epNum)
                ? episodesModel.get(selectedEpisodeIdx).epNum : (selectedEpisodeIdx + 1);
            fetchSubtitlesForCurrentDetail(detailItem && detailItem.id ? detailItem.id : targetId, isSerMd, activeSeason, epNumMd);
            resolveCrossProviderStreams(expectedTitle, isSerMd, activeSeason, epNumMd, andAutoLaunch, "");
            return;
        }

        if (/^\d+$/.test(String(targetId || ""))) {
            fetchSubtitlesForCurrentDetail(targetId, detailItem && detailItem.mediaType === "series", activeSeason, (selectedEpisodeIdx + 1));
        }

        var baseUrl = isFp
            ? ("https://fanpelis.to/api/rest/player?post_id=" + encodeURIComponent(targetId) + "&_any=1")
            : ("https://lamovie.org/wp-api/v1/player?postId=" + encodeURIComponent(targetId) + "&demo=0");

        var pending = 1;
        var hasAlt = (detailItem && detailItem.altId && detailItem.altId !== "" && detailItem.altProvider && detailItem.altProvider !== "" && detailItem.mediaType === "movie");
        if (hasAlt) pending = 2;

        var finishLoad = function() {
            pending--;
            if (pending > 0) return;
            streamsLoading = false;
            if (detailPlayUrl === "" && playerSourcesModel.count > 0) {
                detailPlayUrl = playerSourcesModel.get(0).url;
            } else if (detailPlayUrl === "" && detailItem && detailItem.pageUrl) {
                detailPlayUrl = detailItem.pageUrl;
            }
            if ((andAutoLaunch || fullscreenPending) && fullscreenVideo) {
                fullscreenPending = false;
                mountFullscreenTarget(detailPlayUrl !== "" ? detailPlayUrl : detailItem.pageUrl);
            }
        };

        var xhrP = new XMLHttpRequest();
        xhrP.onreadystatechange = function() {
            if (xhrP.readyState !== XMLHttpRequest.DONE) return;
            if (!detailOpen || detailItem.title !== expectedTitle) return;
            if (xhrP.status >= 200 && xhrP.status < 400 && xhrP.responseText) {
                var provLbl = isFp ? "Fanpelis" : "LaMovie";
                var pref = appendPlayerEmbedsFromJson(xhrP.responseText, provLbl);
                if (pref !== "") detailPlayUrl = pref;
            }
            finishLoad();
        };
        xhrP.onerror = function() { finishLoad(); };
        xhrP.open("GET", baseUrl);
        xhrP.setRequestHeader("Accept", "application/json");
        xhrP.send();

        if (hasAlt) {
            var altIsFp = (detailItem.altProvider === "fanpelis");
            var altIsMd = (detailItem.altProvider === "watched" || detailItem.altProvider === "bingebang");
            if (altIsMd) {
                fetchSubtitlesForCurrentDetail(detailItem.altId, false, 1, 1);
                finishLoad();
                return;
            }
            var altUrl = altIsFp
                ? ("https://fanpelis.to/api/rest/player?post_id=" + encodeURIComponent(detailItem.altId) + "&_any=1")
                : ("https://lamovie.org/wp-api/v1/player?postId=" + encodeURIComponent(detailItem.altId) + "&demo=0");
            var xhrA = new XMLHttpRequest();
            xhrA.onreadystatechange = function() {
                if (xhrA.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                if (xhrA.status >= 200 && xhrA.status < 400 && xhrA.responseText) {
                    var altLbl = altIsFp ? "Fanpelis" : "LaMovie";
                    var prefA = appendPlayerEmbedsFromJson(xhrA.responseText, altLbl);
                    if (detailPlayUrl === "" && prefA !== "") detailPlayUrl = prefA;
                }
                finishLoad();
            };
            xhrA.onerror = function() { finishLoad(); };
            xhrA.open("GET", altUrl);
            xhrA.setRequestHeader("Accept", "application/json");
            xhrA.send();
        }
    }

    function loadSeasonEpisodes(postId, seasonNum, expectedTitle) {
        if (!postId) return;
        activeSeason = Math.max(1, parseInt(seasonNum, 10) || 1);
        streamsLoading = true;
        episodesModel.clear();
        selectedEpisodeIdx = 0;

        var isFp = (detailItem && detailItem.sourceProvider === "fanpelis");
        var isMd = (detailItem && (detailItem.sourceProvider === "watched" || detailItem.sourceProvider === "bingebang" || detailItem.sourceProvider === "dacify"));
        var isUs = (detailItem && detailItem.sourceProvider === "uniquestream");

        if (isUs) {
            loadUniqueStreamSeriesEpisodes(postId, activeSeason, expectedTitle);
            return;
        }

        if (isMd) {
            var xhrShow = new XMLHttpRequest();
            xhrShow.onreadystatechange = function() {
                if (xhrShow.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                if (xhrShow.status >= 200 && xhrShow.status < 400 && xhrShow.responseText) {
                    try {
                        var sj = JSON.parse(xhrShow.responseText);
                        var rawSeasons = (sj && Array.isArray(sj.seasons)) ? sj.seasons : [];
                        var parsedNums = [];
                        var seenS = {};
                        for (var rs = 0; rs < rawSeasons.length; rs++) {
                            var snVal = parseInt(rawSeasons[rs] && rawSeasons[rs].season_number, 10);
                            if (!isNaN(snVal) && snVal >= 1 && !seenS[snVal]) {
                                seenS[snVal] = true;
                                parsedNums.push(snVal);
                            }
                        }
                        if (parsedNums.length === 0) {
                            var numS = parseInt((sj && sj.number_of_seasons) ? sj.number_of_seasons : 1, 10) || 1;
                            for (var ss = 1; ss <= numS; ss++) parsedNums.push(ss);
                        }
                        parsedNums.sort(function(a, b) { return a - b; });
                        seasonsModel.clear();
                        for (var si0 = 0; si0 < parsedNums.length; si0++) {
                            seasonsModel.append({ seasonNum: parsedNums[si0] });
                        }
                    } catch (eS) {}
                }
                if (seasonsModel.count === 0) seasonsModel.append({ seasonNum: 1 });
            };
            xhrShow.open("GET", "https://api.themoviedb.org/3/tv/" + encodeURIComponent(postId) + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US");
            xhrShow.send();

            var xhrSeason = new XMLHttpRequest();
            xhrSeason.onreadystatechange = function() {
                if (xhrSeason.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                if (xhrSeason.status >= 200 && xhrSeason.status < 400 && xhrSeason.responseText) {
                    try {
                        var seJson = JSON.parse(xhrSeason.responseText);
                        var eps = (seJson && Array.isArray(seJson.episodes)) ? seJson.episodes : [];
                        for (var ei = 0; ei < eps.length; ei++) {
                            var epObj = eps[ei];
                            if (!epObj) continue;
                            var epN = parseInt(epObj.episode_number || (ei + 1), 10) || (ei + 1);
                            episodesModel.append({ eid: String(postId), epNum: epN, title: decodeEntities(epObj.name || ("Episode " + epN)) });
                        }
                    } catch (eSe) {}
                }
                if (episodesModel.count === 0) episodesModel.append({ eid: String(postId), epNum: 1, title: "Episode 1" });
                selectedEpisodeIdx = 0;
                loadPlayerSourcesByPostId(postId, expectedTitle, false, (detailItem && detailItem.sourceProvider ? detailItem.sourceProvider : "watched"));
            };
            xhrSeason.onerror = function() {
                if (seasonsModel.count === 0) seasonsModel.append({ seasonNum: 1 });
                episodesModel.append({ eid: String(postId), epNum: 1, title: "Episode 1" });
                loadPlayerSourcesByPostId(postId, expectedTitle, false, (detailItem && detailItem.sourceProvider ? detailItem.sourceProvider : "watched"));
            };
            xhrSeason.open("GET", "https://api.themoviedb.org/3/tv/" + encodeURIComponent(postId) + "/season/" + activeSeason + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US");
            xhrSeason.send();
            return;
        }

        var epUrl = isFp
            ? ("https://fanpelis.to/api/rest/episodes?post_id=" + encodeURIComponent(postId))
            : ("https://lamovie.org/wp-api/v1/single/episodes/list?_id=" + encodeURIComponent(postId) + "&season=" + activeSeason + "&page=1&postsPerPage=80");

        var xhrEp = new XMLHttpRequest();
        xhrEp.onreadystatechange = function() {
            if (xhrEp.readyState !== XMLHttpRequest.DONE) return;
            if (!detailOpen || detailItem.title !== expectedTitle) return;
            var firstEpId = "";
            if (xhrEp.status >= 200 && xhrEp.status < 400 && xhrEp.responseText) {
                try {
                    var epJson = JSON.parse(xhrEp.responseText);
                    if (isFp) {
                        var rawPosts = (epJson && epJson.data && Array.isArray(epJson.data.posts)) ? epJson.data.posts
                                     : (epJson && epJson.data && Array.isArray(epJson.data.episodes) ? epJson.data.episodes
                                     : (Array.isArray(epJson && epJson.data) ? epJson.data : []));
                        var seasonMap = {};
                        var sList = [];
                        for (var k = 0; k < rawPosts.length; k++) {
                            var rp = rawPosts[k];
                            if (!rp) continue;
                            var sn = parseInt(rp.season || rp.season_number || 1, 10) || 1;
                            if (!seasonMap[sn]) { seasonMap[sn] = true; sList.push(sn); }
                            if (sn === activeSeason) {
                                var rpid = String(rp._id || rp.id || "");
                                if (rpid !== "") {
                                    episodesModel.append({ eid: rpid, epNum: episodesModel.count + 1, title: decodeEntities(rp.title || rp.name || ("Episode " + (episodesModel.count + 1))) });
                                    if (firstEpId === "") firstEpId = rpid;
                                }
                            }
                        }
                        if (sList.length > 0) {
                            sList.sort(function(a, b) { return a - b; });
                            seasonsModel.clear();
                            for (var si2 = 0; si2 < sList.length; si2++) seasonsModel.append({ seasonNum: sList[si2] });
                        }
                    } else {
                        if (epJson && epJson.data && Array.isArray(epJson.data.seasons) && epJson.data.seasons.length > 0) {
                            var sArr = epJson.data.seasons;
                            var lmSeasons = [];
                            var lmSeen = {};
                            for (var si = 0; si < sArr.length; si++) {
                                var rawSEntry = sArr[si];
                                var sNum = (rawSEntry && typeof rawSEntry === "object")
                                    ? parseInt(rawSEntry.season || rawSEntry.season_number || rawSEntry.number || rawSEntry.id, 10)
                                    : parseInt(rawSEntry, 10);
                                if (!isNaN(sNum) && sNum >= 1 && !lmSeen[sNum]) {
                                    lmSeen[sNum] = true;
                                    lmSeasons.push(sNum);
                                }
                            }
                            if (lmSeasons.length > 0) {
                                lmSeasons.sort(function(a, b) { return a - b; });
                                seasonsModel.clear();
                                for (var lsi = 0; lsi < lmSeasons.length; lsi++) seasonsModel.append({ seasonNum: lmSeasons[lsi] });
                            }
                        }
                        var epPosts = (epJson && epJson.data && Array.isArray(epJson.data.posts)) ? epJson.data.posts : [];
                        for (var i = 0; i < epPosts.length; i++) {
                            var ep = epPosts[i];
                            if (!ep || (!ep._id && !ep.id)) continue;
                            var epIdStr = String(ep._id || ep.id);
                            episodesModel.append({ eid: epIdStr, epNum: i + 1, title: decodeEntities(ep.title || ("Episode " + (i + 1))) });
                            if (firstEpId === "") firstEpId = epIdStr;
                        }
                    }
                } catch (e) {}
            }
            if (seasonsModel.count === 0) seasonsModel.append({ seasonNum: 1 });
            selectedEpisodeIdx = 0;
            loadPlayerSourcesByPostId(firstEpId !== "" ? firstEpId : postId, expectedTitle, false, isFp ? "fanpelis" : "lamovie");
        };
        xhrEp.onerror = function() {
            if (seasonsModel.count === 0) seasonsModel.append({ seasonNum: 1 });
            streamsLoading = false;
        };
        xhrEp.open("GET", epUrl);
        xhrEp.setRequestHeader("Accept", "application/json");
        xhrEp.send();
    }

    function fetchProviderPlayers(postId, mediaType, expectedTitle, providerName) {
        playerSourcesModel.clear();
        seasonsModel.clear();
        episodesModel.clear();
        activeSeason = 1;
        if (!postId) { streamsLoading = false; return; }
        streamsLoading = true;
        var isAniSlug = (providerName !== "uniquestream") && Boolean(detailItem && (String(detailItem.feedTag || "").indexOf("anime") >= 0 || String(detailItem.slug || "").indexOf("anime-") === 0));
        if (providerName === "bingebang" || isAniSlug) {
            var cleanLookup = isAniSlug ? cleanAnimeSearchTitleQml(expectedTitle) : String(expectedTitle || "").replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "").trim();
            var tmdbSearchKind = (mediaType === "series") ? "tv" : "movie";
            var xhrRealId = new XMLHttpRequest();
            xhrRealId.onreadystatechange = function() {
                if (xhrRealId.readyState !== XMLHttpRequest.DONE) return;
                if (!detailOpen || detailItem.title !== expectedTitle) return;
                var resolvedId = String(postId);
                if (xhrRealId.status >= 200 && xhrRealId.status < 400 && xhrRealId.responseText) {
                    try {
                        var rj = JSON.parse(xhrRealId.responseText);
                        var rList = (rj && Array.isArray(rj.results)) ? rj.results : [];
                        if (rList.length > 0 && rList[0] && rList[0].id) {
                            resolvedId = String(rList[0].id);
                            detailItem.id = resolvedId;
                            if (rList[0].backdrop_path && (!detailBackdrop || detailBackdrop === "")) {
                                detailBackdrop = "https://image.tmdb.org/t/p/w780" + rList[0].backdrop_path;
                            }
                            fetchDetailTitleLogo(detailItem);
                        }
                    } catch (eR) {}
                }
                if (mediaType === "series") loadSeasonEpisodes(resolvedId, 1, expectedTitle);
                else loadPlayerSourcesByPostId(resolvedId, expectedTitle, false, providerName);
            };
            xhrRealId.onerror = function() {
                if (mediaType === "series") loadSeasonEpisodes(postId, 1, expectedTitle);
                else loadPlayerSourcesByPostId(postId, expectedTitle, false, providerName);
            };
            xhrRealId.open("GET", "https://api.themoviedb.org/3/search/" + tmdbSearchKind + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US&query=" + encodeURIComponent(cleanLookup || expectedTitle));
            xhrRealId.send();
            return;
        }
        if (mediaType === "series") {
            loadSeasonEpisodes(postId, 1, expectedTitle);
        } else {
            loadPlayerSourcesByPostId(postId, expectedTitle, false, providerName);
        }
    }

    function fetchDetailTitleLogo(item) {
        detailLogoUrl = "";
        if (!item || !/^\d+$/.test(String(item.id || ""))) return;
        var kind = item.mediaType === "series" ? "tv" : "movie";
        var expectedT = item.title;
        var xhrL = new XMLHttpRequest();
        xhrL.onreadystatechange = function() {
            if (xhrL.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expectedT) return;
            if (xhrL.status >= 200 && xhrL.status < 400 && xhrL.responseText) {
                try {
                    var lj = JSON.parse(xhrL.responseText);
                    var logos = (lj && Array.isArray(lj.logos)) ? lj.logos : [];
                    var chosen = "";
                    for (var i = 0; i < logos.length; i++) {
                        if (logos[i] && logos[i].file_path && logos[i].iso_639_1 === "en") {
                            chosen = String(logos[i].file_path);
                            break;
                        }
                    }
                    if (chosen === "" && logos.length > 0 && logos[0] && logos[0].file_path) {
                        chosen = String(logos[0].file_path);
                    }
                    if (chosen !== "") {
                        detailLogoUrl = "https://image.tmdb.org/t/p/w500" + chosen.replace(/\.svg$/i, ".png");
                    }
                } catch (eL) {}
            }
        };
        xhrL.open("GET", "https://api.themoviedb.org/3/" + kind + "/" + encodeURIComponent(String(item.id)) + "/images?api_key=4803cc94c4172a32fc2851dda48d254f");
        xhrL.send();
    }

    function fetchUpNextLogoQml(nextId, kindStr, expectedT, nextTitle, nextPoster, labelKind) {
        var xhrUL = new XMLHttpRequest();
        xhrUL.onreadystatechange = function() {
            if (xhrUL.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expectedT) return;
            var pickedLogo = "";
            if (xhrUL.status >= 200 && xhrUL.status < 400 && xhrUL.responseText) {
                try {
                    var lj = JSON.parse(xhrUL.responseText);
                    var logos = (lj && Array.isArray(lj.logos)) ? lj.logos : [];
                    for (var i = 0; i < logos.length; i++) {
                        if (logos[i] && logos[i].file_path && logos[i].iso_639_1 === "en") {
                            pickedLogo = String(logos[i].file_path);
                            break;
                        }
                    }
                    if (pickedLogo === "" && logos.length > 0 && logos[0] && logos[0].file_path) {
                        pickedLogo = String(logos[0].file_path);
                    }
                    if (pickedLogo !== "") pickedLogo = "https://image.tmdb.org/t/p/w500" + pickedLogo.replace(/\.svg$/i, ".png");
                } catch (eUL) {}
            }
            detailUpNextMovie = {
                id: String(nextId),
                title: nextTitle,
                posterUrl: nextPoster,
                logoUrl: pickedLogo,
                kind: labelKind
            };
        };
        xhrUL.onerror = function() {
            if (detailOpen && detailItem.title === expectedT) {
                detailUpNextMovie = { id: String(nextId), title: nextTitle, posterUrl: nextPoster, logoUrl: "", kind: labelKind };
            }
        };
        xhrUL.open("GET", "https://api.themoviedb.org/3/" + kindStr + "/" + encodeURIComponent(String(nextId)) + "/images?api_key=4803cc94c4172a32fc2851dda48d254f");
        xhrUL.send();
    }

    function fetchUpNextForDetail(item) {
        detailUpNextMovie = null;
        if (!item || !item.title) return;
        var expectedT = item.title;
        var isSer = item.mediaType === "series";
        var tmdbKind = isSer ? "tv" : "movie";
        var resolveByTmdbId = function(tmdbId) {
            var xhrD = new XMLHttpRequest();
            xhrD.onreadystatechange = function() {
                if (xhrD.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expectedT) return;
                if (xhrD.status >= 200 && xhrD.status < 400 && xhrD.responseText) {
                    try {
                        var dj = JSON.parse(xhrD.responseText);
                        var pickRecommendationFallback = function() {
                            var recs = (dj && dj.recommendations && Array.isArray(dj.recommendations.results)) ? dj.recommendations.results : [];
                            for (var ri = 0; ri < recs.length; ri++) {
                                var r = recs[ri];
                                if (r && String(r.id) !== String(tmdbId) && (r.title || r.name)) {
                                    var rTitle = String(r.title || r.name);
                                    var rImg = r.backdrop_path ? ("https://image.tmdb.org/t/p/w780" + r.backdrop_path) : (r.poster_path ? ("https://image.tmdb.org/t/p/w500" + r.poster_path) : "");
                                    detailUpNextMovie = { id: String(r.id), title: rTitle, posterUrl: rImg, logoUrl: "", kind: "Recommended" };
                                    fetchUpNextLogoQml(String(r.id), tmdbKind, expectedT, rTitle, rImg, "Recommended");
                                    return true;
                                }
                            }
                            return false;
                        };
                        if (!isSer && dj && dj.belongs_to_collection && dj.belongs_to_collection.id) {
                            var xhrCol = new XMLHttpRequest();
                            xhrCol.onreadystatechange = function() {
                                if (xhrCol.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expectedT) return;
                                var foundSeq = false;
                                if (xhrCol.status >= 200 && xhrCol.status < 400 && xhrCol.responseText) {
                                    try {
                                        var cj = JSON.parse(xhrCol.responseText);
                                        var parts = (cj && Array.isArray(cj.parts)) ? cj.parts.slice(0) : [];
                                        parts.sort(function(a, b) {
                                            var da = String((a && a.release_date) || "9999");
                                            var db = String((b && b.release_date) || "9999");
                                            return da < db ? -1 : (da > db ? 1 : 0);
                                        });
                                        var curPos = -1;
                                        var pi;
                                        for (pi = 0; pi < parts.length; pi++) {
                                            if (parts[pi] && String(parts[pi].id) === String(tmdbId)) { curPos = pi; break; }
                                        }
                                        var seq = (curPos >= 0 && curPos + 1 < parts.length) ? parts[curPos + 1] : null;
                                        if (!seq) {
                                            for (pi = 0; pi < parts.length; pi++) {
                                                if (parts[pi] && String(parts[pi].id) !== String(tmdbId)) { seq = parts[pi]; break; }
                                            }
                                        }
                                        if (seq && seq.id && (seq.title || seq.name)) {
                                            foundSeq = true;
                                            var sTitle = String(seq.title || seq.name);
                                            var sImg = seq.backdrop_path ? ("https://image.tmdb.org/t/p/w780" + seq.backdrop_path) : (seq.poster_path ? ("https://image.tmdb.org/t/p/w500" + seq.poster_path) : "");
                                            detailUpNextMovie = { id: String(seq.id), title: sTitle, posterUrl: sImg, logoUrl: "", kind: "Sequel" };
                                            fetchUpNextLogoQml(String(seq.id), "movie", expectedT, sTitle, sImg, "Sequel");
                                        }
                                    } catch (eCol) {}
                                }
                                if (!foundSeq) pickRecommendationFallback();
                            };
                            xhrCol.open("GET", "https://api.themoviedb.org/3/collection/" + encodeURIComponent(String(dj.belongs_to_collection.id)) + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US");
                            xhrCol.send();
                            return;
                        }
                        if (!pickRecommendationFallback() && allStreamItems.length > 1) {
                            for (var ai = 0; ai < allStreamItems.length; ai++) {
                                var cand = allStreamItems[ai];
                                if (cand && cand.title && cand.title !== expectedT) {
                                    detailUpNextMovie = { id: String(cand.id || ""), title: cand.title, posterUrl: cand.backdrop || cand.thumb || "", logoUrl: "", kind: "Up Next" };
                                    break;
                                }
                            }
                        }
                    } catch (eD) {}
                }
            };
            xhrD.open("GET", "https://api.themoviedb.org/3/" + tmdbKind + "/" + encodeURIComponent(String(tmdbId)) + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US&append_to_response=recommendations");
            xhrD.send();
        };

        var directId = /^\d+$/.test(String(item.id || "")) ? String(item.id) : (/^\d+$/.test(String(item.altId || "")) ? String(item.altId) : "");
        if (directId !== "" && (item.sourceProvider === "watched" || item.altProvider === "watched")) {
            resolveByTmdbId(directId);
            return;
        }
        var cleanQ = String(item.title || "").replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "").trim();
        var xhrS = new XMLHttpRequest();
        xhrS.onreadystatechange = function() {
            if (xhrS.readyState !== XMLHttpRequest.DONE || !detailOpen || detailItem.title !== expectedT) return;
            if (xhrS.status >= 200 && xhrS.status < 400 && xhrS.responseText) {
                try {
                    var sj = JSON.parse(xhrS.responseText);
                    var res = (sj && Array.isArray(sj.results)) ? sj.results : [];
                    if (res.length > 0 && res[0] && res[0].id) {
                        resolveByTmdbId(String(res[0].id));
                        return;
                    }
                } catch (eS) {}
            }
            for (var ai2 = 0; ai2 < allStreamItems.length; ai2++) {
                var cand2 = allStreamItems[ai2];
                if (cand2 && cand2.title && cand2.title !== expectedT) {
                    detailUpNextMovie = { id: String(cand2.id || ""), title: cand2.title, posterUrl: cand2.backdrop || cand2.thumb || "", logoUrl: "", kind: "Up Next" };
                    break;
                }
            }
        };
        xhrS.open("GET", "https://api.themoviedb.org/3/search/" + tmdbKind + "?api_key=4803cc94c4172a32fc2851dda48d254f&language=en-US&query=" + encodeURIComponent(cleanQ || expectedT));
        xhrS.send();
    }

    function openItemDetail(idx) {
        if (idx < 0 || idx >= pageStreamModel.count) return;
        var item = pageStreamModel.get(idx);
        if (item.mediaType === "livetv") {
            openLiveChannelFullscreen(item, false, getFilteredLiveChannels(), "sequential");
            return;
        }
        if (typeof triggerHaptic === "function") triggerHaptic("launch");
        detailItem = {
            id: item.id, slug: item.slug, apiSlug: item.apiSlug || "", mediaType: item.mediaType,
            source: item.source, sourceProvider: item.sourceProvider || "lamovie",
            altId: item.altId || "", altSlug: item.altSlug || "", altProvider: item.altProvider || "",
            feedTag: item.feedTag || "",
            title: item.title, year: item.year, rating: item.rating, genre: item.genre,
            thumb: item.thumb, backdrop: item.backdrop, overview: item.overview,
            trailerId: item.trailerId, dmId: item.dmId || "", pageUrl: item.pageUrl
        };
        detailSynopsis = item.overview || "";
        detailBackdrop = item.backdrop || item.thumb || "";
        detailPreviewUrl = "";
        detailPreviewDirectUrl = "";
        detailPlayUrl = "";
        detailUpNextMovie = null;
        currentFsPosMs = 0;
        currentFsDurMs = 0;
        previewPaused = false;
        previewMuted = false;
        streamsLoading = true;
        fullscreenPending = false;
        subtitleTracks = [];
        activeSubtitleCues = [];
        activeSubtitleText = "";
        ccMode = "off";
        resumePromptOpen = false;
        pendingResumeMs = 0;
        seekOnReadyMs = 0;
        detailBtnIdx = 1;
        activeSeason = 1;
        selectedEpisodeIdx = 0;
        selectedPlayerIdx = 0;
        seasonDropdownOpen = false;
        episodeDropdownOpen = false;
        seasonPickerIdx = 0;
        episodePickerIdx = 0;
        seasonsModel.clear();
        episodesModel.clear();
        playerSourcesModel.clear();
        detailOpen = true;
        fullscreenVideo = false;
        focusZone = "detail";
        fetchDetailTitleLogo(item);
        fetchUpNextForDetail(item);
        resolvePreviewTrailerForTitle(item.title, item.dmId || "", false);
        fetchProviderPlayers(item.id, item.mediaType, item.title, item.sourceProvider || "lamovie");
        Qt.callLater(syncDetailSelector);
    }

    // ES5 Dean Edwards p,a,c,k,e,d unpacker to extract .m3u8 / .mp4 streams natively on Android Pegasus
    function unpackPacker(packedCode) {
        var match = packedCode.match(/eval\(\s*function\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)\s*\{[\s\S]*?\}\(\s*(['"])([\s\S]*?)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])([\s\S]*?)\5\.split\(\s*(['"])\|\7\s*\)/i);
        if (!match) return "";
        var p = match[2].replace(/\\'/g, "'").replace(/\\"/g, "\"").replace(/\\\\/g, "\\");
        var a = parseInt(match[3], 10) || 36;
        var c = parseInt(match[4], 10) || 0;
        var k = match[6].split("|");
        var encodeBase = function(num) {
            var prefix = num < a ? "" : encodeBase(Math.floor(num / a));
            var rem = num % a;
            var ch = rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
            return prefix + ch;
        };
        var dict = {};
        while (c--) {
            var key = encodeBase(c);
            dict[key] = k[c] || key;
        }
        return p.replace(/\b\w+\b/g, function(word) {
            return dict[word] !== undefined ? dict[word] : word;
        });
    }

    function extractDirectStream(html) {
        var cands = [String(html || "")];
        var packedRe = /eval\(\s*function\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)[\s\S]*?\.split\([^)]+\)[^)]*\)\s*\)/gi;
        var pm;
        while ((pm = packedRe.exec(cands[0])) !== null) {
            var unp = unpackPacker(pm[0]);
            if (unp !== "") cands.push(unp);
        }
        var i;
        for (i = 0; i < cands.length; i++) {
            var t = cands[i];
            var hm = t.match(/(?:file|src|url|hls)\s*[:=]\s*["'](https?:\/\/[^"'\s]+\.m3u8(?:\?[^"'\s]*)?)["']/i)
                  || t.match(/["'](https?:\/\/[^"'\s<>]+\/master\.m3u8(?:\?[^"'\s<>]*)?)["']/i)
                  || t.match(/["'](https?:\/\/[^"'\s<>]+\.m3u8(?:\?[^"'\s<>]*)?)["']/i);
            if (hm && hm[1]) return { url: hm[1].replace(/\\\//g, "/"), kind: "hls" };
        }
        for (i = 0; i < cands.length; i++) {
            var t2 = cands[i];
            var mm = t2.match(/(?:file|src|url)\s*[:=]\s*["'](https?:\/\/[^"'\s]+\.mp4(?:\?[^"'\s]*)?)["']/i)
                  || t2.match(/["'](https?:\/\/[^"'\s<>]+\.mp4(?:\?[^"'\s<>]*)?)["']/i);
            if (mm && mm[1]) return { url: mm[1].replace(/\\\//g, "/"), kind: "mp4" };
        }
        return null;
    }

    function cleanSandboxHtml(html, baseUrl) {
        var cleaned = String(html || "")
            .replace(/<script\b[^>]*>[\s\S]*?(?:voeSandboxBlocked|SANDBOX DETECTADO)[\s\S]*?<\/script>/gi, "")
            .replace(/<script\b[^>]*disable-devtool[^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<script\b[^>]*src=["'][^"']*(?:\/js\/pop\.js|lockoutphotons|popunder|acscdn|doubleclick|googlesyndication|adserver)[^"']*["'][^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<script\b[^>]*>[\s\S]*?(?:lockoutphotons|popunder|window\.open\s*\()[\s\S]*?<\/script>/gi, "")
            .replace(/<meta[^>]+http-equiv=["']?(?:Content-Security-Policy|refresh)["']?[^>]*>/gi, "");
        var headInject = '<base href="' + String(baseUrl || "https://vimeos.net/") + '"><script>try{window.open=function(){return null;};}catch(e){}</script><style>html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;background:#000!important;overflow:hidden!important;}#vplayer,video{width:100%!important;height:100%!important;}</style>';
        if (/<head[^>]*>/i.test(cleaned)) cleaned = cleaned.replace(/<head([^>]*)>/i, "<head$1>" + headInject);
        else cleaned = "<!doctype html><html><head>" + headInject + "</head><body>" + cleaned + "</body></html>";
        return cleaned;
    }

    function fetchAndMountStreamHtml(targetUrl, refererUrl, redirectDepth) {
        var depth = parseInt(redirectDepth || 0, 10) || 0;
        fullscreenStatusText = tr("Connecting to stream server...");
        var xhrE = new XMLHttpRequest();
        xhrE.onreadystatechange = function() {
            if (xhrE.readyState !== XMLHttpRequest.DONE) return;
            if (!fullscreenVideo) return;
            if (xhrE.status >= 200 && xhrE.status < 400 && xhrE.responseText) {
                var html = xhrE.responseText;
                var direct = extractDirectStream(html);
                if (direct && direct.url && mountNativeVideo(direct.url)) {
                    return;
                }
                if (depth < 4) {
                    var redirM = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'\s>]+)["']/i)
                              || html.match(/window\.location(?:\.href)?\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/i)
                              || html.match(/location\.replace\(\s*["']((?:https?:)?\/\/[^"']+)["']\s*\)/i)
                              || html.match(/<iframe[^>]+id=["']frame["'][^>]+src=["']([^"']+)["']/i)
                              || html.match(/<iframe[^>]+src=["']((?:https?:)?\/\/vimeos\.net\/embed-[^"']+)["']/i)
                              || html.match(/<iframe[^>]+src=["']((?:https?:)?\/\/[^"']+)["']/i);
                    if (redirM && redirM[1]) {
                        var unwrapped = redirM[1].trim();
                        if (unwrapped.indexOf("//") === 0) unwrapped = "https:" + unwrapped;
                        if (unwrapped.indexOf("vimeos.net/embed-") >= 0) unwrapped = unwrapped.split("?")[0];
                        if (unwrapped !== targetUrl && unwrapped.indexOf("http") === 0) {
                            fetchAndMountStreamHtml(unwrapped, targetUrl, depth + 1);
                            return;
                        }
                    }
                }
                var baseOrigin = "https://vimeos.net/";
                var om = targetUrl.match(/^(https?:\/\/[^\/]+)/i);
                if (om && om[1]) baseOrigin = om[1] + "/";
                mountWebInto(fullscreenHost, targetUrl, false, "full", cleanSandboxHtml(html, baseOrigin), baseOrigin);
                return;
            }
            mountWebInto(fullscreenHost, targetUrl, false, "full", "", "");
        };
        xhrE.onerror = function() {
            if (!tryNextFullscreenSource()) mountWebInto(fullscreenHost, targetUrl, false, "full", "", "");
        };
        xhrE.open("GET", targetUrl);
        if (refererUrl) {
            try { xhrE.setRequestHeader("Referer", refererUrl); } catch (eR) {}
        }
        xhrE.setRequestHeader("Accept", "text/html,application/xhtml+xml,*/*");
        xhrE.send();
    }

    function mountFullscreenTarget(playTarget) {
        if (!playTarget || playTarget === "") return;
        destroyFullscreenPlayer();
        var clean = String(playTarget).trim();
        if (/\.(mp4|m3u8|webm)(\?|$)/i.test(clean)) {
            if (mountNativeVideo(clean)) return;
        }
        if (clean.indexOf("dailymotion.com/video/") >= 0) {
            var dmM = clean.match(/dailymotion\.com\/video\/([A-Za-z0-9]+)/i);
            if (dmM && dmM[1]) {
                resolveDailymotionHlsForId(dmM[1], detailItem ? detailItem.title : "", true);
                return;
            }
        }
        if (clean.indexOf("videoapp.zip") >= 0 || clean.indexOf("vimeos.net") >= 0 || clean.indexOf("bysedikamoum.com") >= 0 || clean.indexOf("voe.sx") >= 0 || clean.indexOf("filemoon") >= 0 || clean.indexOf("doo.lat") >= 0 || clean.indexOf("levidia.ch") >= 0 || clean.indexOf("wootly.ch") >= 0 || clean.indexOf("fli.cx") >= 0) {
            var ref = (detailItem && (detailItem.sourceProvider === "watched" || detailItem.sourceProvider === "bingebang")) ? "https://watched.cx/" : ((detailItem && detailItem.sourceProvider === "fanpelis") ? "https://fanpelis.to/" : ((detailItem && detailItem.sourceProvider === "levidia") ? "https://www.levidia.ch/" : "https://lamovie.org/"));
            fetchAndMountStreamHtml(clean, ref, 0);
            return;
        }
        fullscreenStatusText = "";
        mountWebInto(fullscreenHost, clean, false, "full", "", "");
    }

    function openFullscreenPlayback(skipResumePrompt) {
        if (!skipResumePrompt) {
            var savedMs = getSavedResumePositionMs(detailItem);
            if (savedMs >= 15000) {
                pendingResumeMs = savedMs;
                resumePromptIdx = 1;
                resumePromptOpen = true;
                if (typeof triggerHaptic === "function") triggerHaptic("bump");
                return;
            }
            seekOnReadyMs = 0;
        }
        resumePromptOpen = false;
        previewPaused = true;
        if (typeof triggerHaptic === "function") triggerHaptic("launch");
        destroyPreviewPlayer();
        destroyFullscreenPlayer();
        fullscreenVideo = true;
        fsVideoReady = false;
        fsTitleOverlayVisible = true;
        fsLogoOverlayVisible = true;
        currentFsPosMs = 0;
        currentFsDurMs = 0;
        fsControlIdx = 2;
        osdVisible = false;
        osdHideTimer.stop();
        showFullscreenIntroOverlays();
        fullscreenStatusText = tr("Loading stream...");
        focusZone = "fullscreenVideo";
        Qt.callLater(function() { try { browserRoot.forceActiveFocus(); } catch (eFa) {} });
        if (detailItem && detailItem.title) recordContinueWatching(detailItem);

        if (detailPlayUrl !== "") {
            fullscreenPending = false;
            mountFullscreenTarget(detailPlayUrl);
        } else if (streamsLoading) {
            fullscreenPending = true;
        } else {
            var fallbackTarget = (detailItem && detailItem.pageUrl) ? detailItem.pageUrl : detailPreviewUrl;
            fullscreenPending = false;
            if (fallbackTarget !== "") mountFullscreenTarget(fallbackTarget);
            else if (detailItem && detailItem.dmId) resolveDailymotionHlsForId(detailItem.dmId, detailItem.title, true);
        }
    }

    function closeFullscreenPlayback() {
        try {
            if (fullscreenVideoPlayer && detailItem && detailItem.title) {
                saveItemPlaybackProgress(detailItem, fullscreenVideoPlayer.position || 0, fullscreenVideoPlayer.duration || 0);
            }
        } catch (eSv) {}
        fullscreenVideo = false;
        fullscreenPending = false;
        fsVideoReady = false;
        osdVisible = false;
        seekOnReadyMs = 0;
        currentFsPosMs = 0;
        currentFsDurMs = 0;
        activeSubtitleText = "";
        fullscreenStatusText = "";
        fsTitleTimer.stop();
        fsTitleSafetyTimer.stop();
        fsLogoTimer.stop();
        fsWebReadyFallbackTimer.stop();
        stopCassetteScrub();
        osdHideTimer.stop();
        focusZone = "detail";
        detailBtnIdx = 1;
        destroyFullscreenPlayer();
        if (detailPreviewUrl !== "" && !previewPaused) startPreviewPlayback(detailPreviewUrl);
        Qt.callLater(syncDetailSelector);
    }

    function loadCustomSources() {
        var raw = (typeof api !== "undefined" && api.memory && api.memory.has("NETFLIX_CUSTOM_SOURCES_V1")) ? String(api.memory.get("NETFLIX_CUSTOM_SOURCES_V1")) : "[]";
        var arr = [];
        try {
            var p = JSON.parse(raw);
            if (Array.isArray(p)) arr = p;
        } catch (e) { arr = []; }
        customSources = arr;
        customSourcesModel.clear();
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id) {
                customSourcesModel.append({
                    srcId: String(arr[i].id),
                    label: String(arr[i].label || "Source"),
                    url: String(arr[i].url || ""),
                    itemCount: (arr[i].items && arr[i].items.length) ? arr[i].items.length : 0
                });
            }
        }
    }

    function saveCustomSources(arr) {
        customSources = arr;
        customSourcesModel.clear();
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id) {
                customSourcesModel.append({
                    srcId: String(arr[i].id),
                    label: String(arr[i].label || "Source"),
                    url: String(arr[i].url || ""),
                    itemCount: (arr[i].items && arr[i].items.length) ? arr[i].items.length : 0
                });
            }
        }
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_CUSTOM_SOURCES_V1", JSON.stringify(arr)); } catch (eS) {}
        }
    }

    function syncCustomSourceItemsIntoCatalog() {
        var nonCustom = [];
        var i;
        for (i = 0; i < allStreamItems.length; i++) {
            var it = allStreamItems[i];
            if (it && it.sourceProvider !== "custom") nonCustom.push(it);
        }
        var extra = [];
        for (var s = 0; s < customSources.length; s++) {
            var cs = customSources[s];
            if (!cs || !Array.isArray(cs.items)) continue;
            for (var k = 0; k < cs.items.length; k++) {
                if (cs.items[k]) extra.push(cs.items[k]);
            }
        }
        allStreamItems = extra.concat(nonCustom);
        rebuildFilteredStream();
    }

    function parseAndAddCustomUrl(rawUrl) {
        var cleanUrl = String(rawUrl || "").trim();
        if (cleanUrl === "") return;
        if (cleanUrl.indexOf("http://") !== 0 && cleanUrl.indexOf("https://") !== 0) {
            cleanUrl = "https://" + cleanUrl;
        }
        var srcId = "csrc_" + String(Date.now());
        var hostLabel = cleanUrl.replace(/^https?:\/\//i, "").split("/")[0] || "Custom Source";
        var finishWithItems = function(parsedItems, niceLabel) {
            var entry = {
                id: srcId,
                label: niceLabel || hostLabel,
                url: cleanUrl,
                addedAt: Date.now(),
                items: parsedItems
            };
            var next = [entry].concat(customSources || []);
            saveCustomSources(next);
            syncCustomSourceItemsIntoCatalog();
            if (typeof triggerHaptic === "function") triggerHaptic("bump");
        };

        if (/\.(mp4|m3u8|webm)(\?|$)/i.test(cleanUrl)) {
            var baseName = cleanUrl.split("?")[0].split("/").pop() || hostLabel;
            finishWithItems([{
                id: srcId + "_0", slug: srcId + "_0", apiSlug: srcId + "_0",
                mediaType: "movie", source: hostLabel, sourceProvider: "custom",
                customSourceId: srcId, altId: "", altSlug: "", altProvider: "", feedTag: "",
                title: decodeEntities(baseName.replace(/\.[a-z0-9]+$/i, "") || hostLabel),
                year: "", rating: "", genre: "Custom Stream", thumb: "", backdrop: "",
                overview: "Added from " + cleanUrl, trailerId: "", dmId: "", pageUrl: cleanUrl
            }], hostLabel);
            return;
        }

        var xhrSrc = new XMLHttpRequest();
        xhrSrc.onreadystatechange = function() {
            if (xhrSrc.readyState !== XMLHttpRequest.DONE) return;
            var body = String(xhrSrc.responseText || "");
            var items = [];
            if (body.indexOf("#EXTM3U") >= 0 || body.indexOf("#EXTINF") >= 0) {
                var lines = body.split(/\r?\n/);
                var lastTitle = "";
                var lastLogo = "";
                var lastGroup = "Custom Stream";
                for (var li = 0; li < lines.length && items.length < 40; li++) {
                    var ln = String(lines[li] || "").trim();
                    if (ln.indexOf("#EXTINF:") === 0) {
                        var commaPos = ln.lastIndexOf(",");
                        lastTitle = commaPos >= 0 ? ln.slice(commaPos + 1).trim() : "";
                        var lm = ln.match(/tvg-logo=["']([^"']+)["']/i);
                        lastLogo = lm && lm[1] ? lm[1] : "";
                        var gm = ln.match(/group-title=["']([^"']+)["']/i);
                        lastGroup = gm && gm[1] ? gm[1] : "Custom Stream";
                    } else if (ln !== "" && ln.indexOf("#") !== 0 && (ln.indexOf("http://") === 0 || ln.indexOf("https://") === 0)) {
                        var uid = srcId + "_" + items.length;
                        items.push({
                            id: uid, slug: uid, apiSlug: uid,
                            mediaType: "movie", source: hostLabel, sourceProvider: "custom",
                            customSourceId: srcId, altId: "", altSlug: "", altProvider: "", feedTag: "",
                            title: decodeEntities(lastTitle || (hostLabel + " #" + (items.length + 1))),
                            year: "", rating: "", genre: decodeEntities(lastGroup),
                            thumb: lastLogo, backdrop: lastLogo,
                            overview: "Custom M3U source from " + hostLabel, trailerId: "", dmId: "", pageUrl: ln
                        });
                        lastTitle = ""; lastLogo = "";
                    }
                }
            }
            if (items.length === 0) {
                var titleM = body.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                var imgM = body.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
                var streamM = body.match(/(https?:\/\/[^"'\s<>]+\.(?:m3u8|mp4)(?:\?[^"'\s<>]*)?)/i);
                var pageT = titleM && titleM[1] ? decodeEntities(titleM[1]).replace(/\s+/g, " ").trim() : hostLabel;
                var pageImg = imgM && imgM[1] ? imgM[1].trim() : "";
                var playTarget = streamM && streamM[1] ? streamM[1].trim() : cleanUrl;
                items.push({
                    id: srcId + "_0", slug: srcId + "_0", apiSlug: srcId + "_0",
                    mediaType: "movie", source: hostLabel, sourceProvider: "custom",
                    customSourceId: srcId, altId: "", altSlug: "", altProvider: "", feedTag: "",
                    title: pageT || hostLabel, year: "", rating: "", genre: "Custom Source",
                    thumb: pageImg, backdrop: pageImg,
                    overview: "Custom source added via Netflix URL import: " + cleanUrl,
                    trailerId: "", dmId: "", pageUrl: playTarget
                });
            }
            finishWithItems(items, hostLabel);
        };
        xhrSrc.onerror = function() {
            finishWithItems([{
                id: srcId + "_0", slug: srcId + "_0", apiSlug: srcId + "_0",
                mediaType: "movie", source: hostLabel, sourceProvider: "custom",
                customSourceId: srcId, altId: "", altSlug: "", altProvider: "", feedTag: "",
                title: hostLabel, year: "", rating: "", genre: "Custom Source",
                thumb: "", backdrop: "", overview: "Added from " + cleanUrl,
                trailerId: "", dmId: "", pageUrl: cleanUrl
            }], hostLabel);
        };
        xhrSrc.open("GET", cleanUrl);
        xhrSrc.send();
    }

    function openAddSourceKeyboard() {
        browserRoot.editingUrl = true;
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        openSwitchKeyboard(tr("Paste or Enter Source URL"), "", true, 300, function(val) {
            browserRoot.editingUrl = false;
            var u = String(val || "").trim();
            if (u !== "") parseAndAddCustomUrl(u);
            browserRoot.forceActiveFocus();
        }, function() {
            browserRoot.editingUrl = false;
            browserRoot.forceActiveFocus();
        });
    }

    function requestDeleteCustomSource(srcObj) {
        if (!srcObj || !srcObj.srcId) return;
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        pendingDeleteSource = { id: srcObj.srcId, label: srcObj.label || "Source", url: srcObj.url || "" };
        deleteConfirmIdx = 1;
    }

    function confirmDeleteCustomSource() {
        if (!pendingDeleteSource || !pendingDeleteSource.id) {
            pendingDeleteSource = null;
            return;
        }
        var delId = String(pendingDeleteSource.id);
        var nextSources = [];
        var i;
        for (i = 0; i < customSources.length; i++) {
            if (customSources[i] && String(customSources[i].id) !== delId) nextSources.push(customSources[i]);
        }
        saveCustomSources(nextSources);

        var nextFav = [];
        for (i = 0; i < savedFavorites.length; i++) {
            if (savedFavorites[i] && String(savedFavorites[i].customSourceId || "") !== delId) nextFav.push(savedFavorites[i]);
        }
        savedFavorites = nextFav;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("BROWSER_FAVORITES", JSON.stringify(nextFav)); } catch (eF) {}
        }

        var nextHist = [];
        for (i = 0; i < continueWatching.length; i++) {
            if (continueWatching[i] && String(continueWatching[i].customSourceId || "") !== delId) nextHist.push(continueWatching[i]);
        }
        continueWatching = nextHist;
        if (typeof api !== "undefined" && api.memory) {
            try { api.memory.set("NETFLIX_HISTORY", JSON.stringify(nextHist)); } catch (eH) {}
        }

        pendingDeleteSource = null;
        if (typeof turnOffSfx !== "undefined") turnOffSfx.play();
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        syncCustomSourceItemsIntoCatalog();
    }

    function openSearchKeyboard() {
        browserRoot.editingUrl = true;
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        openSwitchKeyboard(tr("Search Movies & Series"), browserRoot.searchQuery, false, 120, function(val) {
            browserRoot.editingUrl = false;
            var q = String(val || "").trim();
            browserRoot.searchQuery = q;
            browserRoot.currentPage = 0;
            browserRoot.gridIndex = 0;
            browserRoot.pendingGridIdx = 0;
            if (q !== "") {
                browserRoot.activeLetter = "All";
                browserRoot.selectedGenre = "";
                browserRoot.categoriesExpanded = false;
                browserRoot.activeTab = "search";
                browserRoot.detailOpen = false;
                browserRoot.fullscreenVideo = false;
                browserRoot.focusZone = "grid";
                fetchMultiSourceSearch(q);
            }
            rebuildFilteredStream();
            browserRoot.forceActiveFocus();
        }, function() {
            browserRoot.editingUrl = false;
            browserRoot.forceActiveFocus();
        });
    }

    function selectMediaSourceQml(srcId) {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        selectedMediaSource = String(srcId || "all").toLowerCase();
        currentPage = 0;
        pendingGridIdx = 0;
        rebuildFilteredStream();
        if (selectedMediaSource === "uniquestream") {
            fetchUniqueStreamFeed("popular", "", function() { rebuildFilteredStream(); });
            fetchUniqueStreamFeed("movies", "", function() { rebuildFilteredStream(); });
        } else if (selectedMediaSource === "ramoflix") {
            fetchRamoFlixFeed(1, "", function() { rebuildFilteredStream(); });
        } else if (selectedMediaSource === "dacify") {
            fetchDacifyFeed(1, "movie", "", function() { rebuildFilteredStream(); });
        } else if (selectedMediaSource === "flicx") {
            fetchFliCxCatalog("the", function() { rebuildFilteredStream(); });
        } else if (selectedMediaSource === "levidia") {
            fetchLevidiaCatalog(function() { rebuildFilteredStream(); });
        }
    }

    function selectLiveSourceFilterQml(srcKey) {
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        selectedLiveSourceFilter = String(srcKey || "all").toLowerCase();
        currentPage = 0;
        pendingGridIdx = 0;
        rebuildFilteredStream();
        if (selectedLiveSourceFilter === "iptvweb") {
            selectIptvWebCountryQml(selectedIptvCountry || "PR");
        }
    }

    function activateTopTab(idx) {
        if (idx < 0 || idx >= topNavItems.length) return;
        var entry = topNavItems[idx];
        tabFocusIdx = idx;
        detailOpen = false;
        fullscreenVideo = false;
        destroyPreviewPlayer();
        destroyFullscreenPlayer();
        if (typeof triggerHaptic === "function") triggerHaptic("section");
        if (entry.kind === "categories") {
            categoriesExpanded = !categoriesExpanded;
            if (categoriesExpanded) {
                focusZone = "genres";
                if (genreFocusIdx < 0 || genreFocusIdx >= genreNavItems.length) genreFocusIdx = 0;
                if (typeof genreTabsList !== "undefined") genreTabsList.positionViewAtIndex(genreFocusIdx, ListView.Contain);
            }
            return;
        }
        saveTabMemory();
        categoriesExpanded = false;
        activeTab = entry.id;
        selectedGenre = "";
        searchQuery = "";
        if (entry.id === "favorites") {
            activeLetter = "All";
            currentPage = 0;
            gridIndex = 0;
            pendingGridIdx = 0;
        } else {
            restoreTabMemory(entry.id, "");
        }
        focusZone = "grid";
        rebuildFilteredStream();
        if (entry.id === "estrenos" && estrenosItems.length === 0) {
            fetchTmdbFeed("movie/now_playing?page=1", "movie", "estrenos", null, "watched");
        } else if (entry.id === "tendencias" && tendenciasItems.length === 0) {
            fetchTmdbFeed("trending/all/week?page=1", "movie", "tendencias", null, "watched");
        } else if (entry.id === "anime") {
            if (animeItems.length === 0) {
                fetchAniListAnimeFeed(1, (selectedAnimeGenre === "sources" ? "" : selectedAnimeGenre), "", function() { rebuildFilteredStream(); });
                fetchUniqueStreamFeed("popular", "", function() { rebuildFilteredStream(); });
            }
        } else if (entry.id === "livetv" && liveChannelsAll.length === 0) {
            fetchWatchedLiveChannels(null);
        }
    }

    function activateAnimeGenreItem(idx) {
        if (idx < 0 || idx >= animeGenreNavItems.length) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        genreFocusIdx = idx;
        selectedAnimeGenre = animeGenreNavItems[idx].genre || "";
        currentPage = 0;
        pendingGridIdx = 0;
        focusZone = "grid";
        rebuildFilteredStream();
        if (selectedAnimeGenre === "sources") {
            fetchUniqueStreamFeed("popular", "", function() { rebuildFilteredStream(); });
            fetchUniqueStreamFeed("movies", "", function() { rebuildFilteredStream(); });
        } else {
            fetchAniListAnimeFeed(1, selectedAnimeGenre, "", function() { rebuildFilteredStream(); });
        }
    }

    function activateLiveGenreItem(idx) {
        if (idx < 0 || idx >= liveTvGenreNavItems.length) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        genreFocusIdx = idx;
        selectedLiveGenre = liveTvGenreNavItems[idx].genre || "all";
        currentPage = 0;
        pendingGridIdx = 0;
        focusZone = "grid";
        rebuildFilteredStream();
        if (selectedLiveGenre === "sources" && iptvWebCountries.length === 0) {
            sendTimedXhr("GET", "https://iptv-web.app/sitemap-0.xml", null, null, 3500, function(stSm, xmlSm) {
                if (stSm >= 200 && stSm < 400 && xmlSm) {
                    var cs = parseIptvWebSitemapCountriesQml(xmlSm);
                    if (cs.length > 0) iptvWebCountries = cs;
                }
            });
            selectIptvWebCountryQml(selectedIptvCountry || "PR");
        }
    }

    function activateGenreItem(idx) {
        if (activeTab === "anime") { activateAnimeGenreItem(idx); return; }
        if (activeTab === "livetv") { activateLiveGenreItem(idx); return; }
        if (idx < 0 || idx >= genreNavItems.length) return;
        if (typeof triggerHaptic === "function") triggerHaptic("section");
        var gEntry = genreNavItems[idx];
        genreFocusIdx = idx;
        detailOpen = false;
        fullscreenVideo = false;
        destroyPreviewPlayer();
        destroyFullscreenPlayer();
        saveTabMemory();
        categoriesExpanded = true;
        activeTab = "genre";
        selectedGenre = gEntry.genre;
        searchQuery = "";
        restoreTabMemory("genre", gEntry.genre);
        focusZone = "grid";
        rebuildFilteredStream();
        if (gEntry.genre === "sources") {
            fetchRamoFlixFeed(1, "", null);
            fetchDacifyFeed(1, "movie", "", null);
            fetchUniqueStreamFeed("popular", "", null);
            return;
        }
        hasMoreMovies = true; hasMoreSeries = true; hasMoreFanMovies = true; hasMoreFanSeries = true;
        var lmG = gEntry.lmIds || "";
        var fpG = gEntry.fpIds || "";
        if (lmG !== "") {
            fetchLaMovieFeed("listing/movies?page=1&postsPerPage=24&postType=movies&orderBy=latest&order=desc&genres=" + encodeURIComponent(lmG), "movie", null);
            fetchLaMovieFeed("listing/tvshows?page=1&postsPerPage=24&postType=tvshows&orderBy=latest&order=desc&genres=" + encodeURIComponent(lmG), "series", null);
        }
        if (fpG !== "") {
            fetchFanpelisFeed("listing?page=1&posts_per_page=24&post_type=movies&order_by=latest&order=desc&genres=" + encodeURIComponent(fpG), "movie", null);
            fetchFanpelisFeed("listing?page=1&posts_per_page=24&post_type=tvshows&order_by=latest&order=desc&genres=" + encodeURIComponent(fpG), "series", null);
        }
    }

    function openSeasonPickerModal() {
        if (seasonsModel.count === 0) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        episodeDropdownOpen = false;
        seasonDropdownOpen = true;
        var curIdx = 0;
        for (var i = 0; i < seasonsModel.count; i++) {
            if (seasonsModel.get(i).seasonNum === activeSeason) { curIdx = i; break; }
        }
        seasonPickerIdx = curIdx;
        focusZone = "seasonPicker";
    }

    function openEpisodePickerModal() {
        if (episodesModel.count === 0) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        seasonDropdownOpen = false;
        episodeDropdownOpen = true;
        episodePickerIdx = Math.max(0, Math.min(episodesModel.count - 1, selectedEpisodeIdx));
        focusZone = "episodePicker";
        Qt.callLater(function() {
            if (typeof episodeModalList !== "undefined") {
                episodeModalList.positionViewAtIndex(episodePickerIdx, ListView.Contain);
            }
        });
    }

    function pickSeasonFromModal(idx) {
        if (idx < 0 || idx >= seasonsModel.count) return;
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        var sNum = seasonsModel.get(idx).seasonNum;
        seasonDropdownOpen = false;
        episodeDropdownOpen = false;
        detailPlayUrl = "";
        loadSeasonEpisodes(detailItem.id, sNum, detailItem.title);
        detailBtnIdx = 1; // Move selector smoothly to Watch button
        focusZone = "detail";
        Qt.callLater(syncDetailSelector);
    }

    function pickEpisodeFromModal(idx) {
        if (idx < 0 || idx >= episodesModel.count) return;
        if (typeof triggerHaptic === "function") triggerHaptic("launch");
        var ep = episodesModel.get(idx);
        try {
            if (fullscreenVideoPlayer && detailItem && detailItem.title && fullscreenVideo) {
                saveItemPlaybackProgress(detailItem, fullscreenVideoPlayer.position || 0, fullscreenVideoPlayer.duration || 0);
            }
        } catch (eSvM) {}
        episodeDropdownOpen = false;
        seasonDropdownOpen = false;
        selectedEpisodeIdx = idx;
        resumePromptOpen = false;
        pendingResumeMs = 0;
        currentFsPosMs = 0;
        currentFsDurMs = 0;
        seekOnReadyMs = 0;
        lastProgressSavedAt = 0;
        detailPlayUrl = "";
        streamsLoading = true;
        fullscreenPending = true;
        loadPlayerSourcesByPostId(ep.eid, detailItem.title, true, detailItem.sourceProvider || "lamovie");
        openFullscreenPlayback(false);
    }

    function syncDetailSelector() {
        if (!detailOpen || typeof detailPage === "undefined" || !detailFluidSelector) return;
        var target = null;
        if (detailBtnIdx === 0 && typeof detailPreviewBox !== "undefined") target = detailPreviewBox;
        else if (detailBtnIdx === 1 && typeof detailWatchBtn !== "undefined") target = detailWatchBtn;
        else if (detailBtnIdx === 2 && typeof detailFavBtn !== "undefined") target = detailFavBtn;
        else if (detailBtnIdx === 3 && typeof detailDlBtn !== "undefined") target = detailDlBtn;
        else if (detailBtnIdx === 4 && typeof detailAudioEsBtn !== "undefined") target = detailAudioEsBtn;
        else if (detailBtnIdx === 5 && typeof detailAudioEnBtn !== "undefined") target = detailAudioEnBtn;
        else if (detailBtnIdx === 6 && typeof detailSeasonBtn !== "undefined" && seasonsModel.count > 0 && detailItem.mediaType === "series") target = detailSeasonBtn;
        else if (detailBtnIdx === 7 && typeof detailEpisodeBtn !== "undefined" && episodesModel.count > 0) target = detailEpisodeBtn;
        if (!target || !target.visible || target.width <= 0 || target.height <= 0) {
            detailFluidSelector.visible = false;
            return;
        }
        var pt = target.mapToItem(detailPage, 0, 0);
        detailFluidSelector.visible = true;
        detailFluidSelector.x = pt.x - vpx(3);
        detailFluidSelector.y = pt.y - vpx(3);
        detailFluidSelector.width = target.width + vpx(6);
        detailFluidSelector.height = target.height + vpx(6);
        detailFluidSelector.radius = (detailBtnIdx === 0 ? vpx(16) : vpx(12));
    }

    onDetailBtnIdxChanged: Qt.callLater(syncDetailSelector)
    onDetailOpenChanged: Qt.callLater(syncDetailSelector)
    onWidthChanged: Qt.callLater(syncDetailSelector)

    function stepDetailHorizontal(dir) {
        if (dir < 0) {
            if (detailBtnIdx >= 1 && detailBtnIdx <= 5) {
                detailBtnIdx = detailBtnIdx - 1;
            } else if (detailBtnIdx >= 6) {
                detailBtnIdx = 1;
            } else {
                detailBtnIdx = 5;
            }
        } else {
            if (detailBtnIdx === 0) {
                detailBtnIdx = 1;
            } else if (detailBtnIdx >= 1 && detailBtnIdx < 5) {
                detailBtnIdx += 1;
            } else if (detailBtnIdx === 5) {
                if (seasonsModel.count > 0 && detailItem.mediaType === "series") detailBtnIdx = 6;
                else if (episodesModel.count > 0) detailBtnIdx = 7;
                else detailBtnIdx = 0;
            }
        }
    }

    function stepDetailVertical(dir) {
        if (dir < 0) {
            if (detailBtnIdx >= 1 && detailBtnIdx <= 5) detailBtnIdx = 0;
            else if (detailBtnIdx === 7) detailBtnIdx = (seasonsModel.count > 0 && detailItem.mediaType === "series") ? 6 : 1;
            else if (detailBtnIdx === 6) detailBtnIdx = 1;
            else detailBtnIdx = 1;
        } else {
            if (detailBtnIdx === 0) {
                detailBtnIdx = 1;
            } else if (detailBtnIdx >= 1 && detailBtnIdx <= 5) {
                if (seasonsModel.count > 0 && detailItem.mediaType === "series") detailBtnIdx = 6;
                else if (episodesModel.count > 0) detailBtnIdx = 7;
            } else if (detailBtnIdx === 6) {
                detailBtnIdx = episodesModel.count > 0 ? 7 : 1;
            } else if (detailBtnIdx === 7) {
                detailBtnIdx = 1;
            }
        }
    }

    function goHome() {
        detailOpen = false;
        fullscreenVideo = false;
        destroyPreviewPlayer();
        destroyFullscreenPlayer();
        searchQuery = "";
        activeTab = "forme";
        activeLetter = "All";
        selectedGenre = "";
        categoriesExpanded = false;
        tabFocusIdx = 0;
        currentPage = 0;
        focusZone = "grid";
        rebuildFilteredStream();
    }

    function navigate(rawTarget) {
        var t = String(rawTarget || "").trim();
        if (t === "" || t === "https://lamovie.org" || t === "netflix://") {
            goHome();
            return;
        }
        currentUrl = t;
        activeTab = "external";
        detailOpen = false;
        fullscreenVideo = false;
        destroyPreviewPlayer();
        if (nativeWebView) {
            try { nativeWebView.destroy(); } catch (e) {}
            nativeWebView = null;
        }
        mountWebInto(externalWebHost, t, false, "external", "", "");
    }

    function goBack() {
        if (typeof triggerHaptic === "function") triggerHaptic("bump");
        if (resumePromptOpen) {
            resumePromptOpen = false;
        } else if (liveTvFullscreen) {
            closeLiveTvFullscreen();
        } else if (fullscreenVideo) {
            if (osdVisible) {
                osdVisible = false;
                osdHideTimer.stop();
            } else {
                closeFullscreenPlayback();
            }
        } else if (seasonDropdownOpen || episodeDropdownOpen) {
            seasonDropdownOpen = false;
            episodeDropdownOpen = false;
            focusZone = "detail";
        } else if (detailOpen) {
            detailOpen = false;
            previewPaused = false;
            destroyPreviewPlayer();
            focusZone = "grid";
        } else if (activeTab === "external") {
            goHome();
        } else {
            closeInThemeBrowser();
        }
    }

    function loadAllStreamingFeeds(forceRefresh) {
        if (!forceRefresh && typeof api !== "undefined" && api.memory && api.memory.has("STREAM_CACHE_V6")) {
            try {
                var cObj = JSON.parse(String(api.memory.get("STREAM_CACHE_V6")));
                if (cObj && cObj.ts && (Date.now() - cObj.ts) < 900000 && Array.isArray(cObj.items) && cObj.items.length > 8) {
                    var cleanItems = [];
                    var estTmp = [];
                    var tenTmp = [];
                    for (var ci = 0; ci < cObj.items.length; ci++) {
                        var cit = cObj.items[ci];
                        if (!cit || cit.mediaType === "youtube") continue;
                        cleanItems.push(cit);
                        if (String(cit.feedTag || "").indexOf("estrenos") >= 0) estTmp.push(cit);
                        if (String(cit.feedTag || "").indexOf("tendencias") >= 0) tenTmp.push(cit);
                    }
                    allStreamItems = cleanItems;
                    if (estTmp.length > 0) estrenosItems = estTmp;
                    if (tenTmp.length > 0) tendenciasItems = tenTmp;
                    isLoading = false;
                    rebuildFilteredStream();
                    return;
                }
            } catch (eC) {}
        }
        isLoading = true;
        moviesApiPage = 2;
        seriesApiPage = 2;
        fanMoviesApiPage = 2;
        fanSeriesApiPage = 2;
        tmdbMoviesPage = 2;
        tmdbSeriesPage = 2;
        tmdbEstrenosPage = 1;
        tmdbTendenciasPage = 1;
        ramoMoviesPage = 1;
        dacifyMoviesPage = 1;
        hasMoreMovies = true;
        hasMoreSeries = true;
        hasMoreFanMovies = true;
        hasMoreFanSeries = true;
        hasMoreTmdbMovies = true;
        hasMoreTmdbSeries = true;
        hasMoreTmdbEstrenos = true;
        hasMoreTmdbTendencias = true;
        hasMoreRamo = true;
        hasMoreDacify = true;
        hasMoreUniqueStream = true;

        var pending = 24;
        var markDone = function() {
            pending--;
            if (pending <= 0) isLoading = false;
        };

        for (var mp = 1; mp <= 2; mp++) {
            fetchLaMovieFeed("listing/movies?page=" + mp + "&postsPerPage=24&postType=movies&orderBy=latest&order=desc", "movie", function(cnt) {
                if (cnt === 0) hasMoreMovies = false;
                markDone();
            });
            fetchFanpelisFeed("listing?page=" + mp + "&posts_per_page=24&post_type=movies&order_by=latest&order=desc", "movie", function(cnt2) {
                if (cnt2 === 0) hasMoreFanMovies = false;
                markDone();
            });
            fetchTmdbFeed("discover/movie?sort_by=popularity.desc&vote_count.gte=100&page=" + mp, "movie", "", function(cntC1) {
                if (cntC1 === 0) hasMoreTmdbMovies = false;
                markDone();
            }, "watched");
            fetchBingeBangFeed("movie", mp, function() {
                markDone();
            });
        }
        for (var sp = 1; sp <= 2; sp++) {
            fetchLaMovieFeed("listing/tvshows?page=" + sp + "&postsPerPage=24&postType=tvshows&orderBy=latest&order=desc", "series", function(cnt3) {
                if (cnt3 === 0) hasMoreSeries = false;
                markDone();
            });
            fetchFanpelisFeed("listing?page=" + sp + "&posts_per_page=24&post_type=tvshows&order_by=latest&order=desc", "series", function(cnt4) {
                if (cnt4 === 0) hasMoreFanSeries = false;
                markDone();
            });
            fetchTmdbFeed("discover/tv?sort_by=popularity.desc&vote_count.gte=50&page=" + sp, "series", "", function(cntC2) {
                if (cntC2 === 0) hasMoreTmdbSeries = false;
                markDone();
            }, "watched");
            fetchBingeBangFeed("tv", sp, function() {
                markDone();
            });
        }
        fetchWatchedRscDiscover("movies", "movie", function() { markDone(); });
        fetchWatchedRscDiscover("shows", "series", function() { markDone(); });
        fetchTmdbFeed("movie/now_playing?page=1", "movie", "estrenos", function(cntE) {
            if (cntE === 0) hasMoreTmdbEstrenos = false;
            markDone();
        }, "watched");
        fetchTmdbFeed("trending/all/week?page=1", "movie", "tendencias", function(cntT) {
            if (cntT === 0) hasMoreTmdbTendencias = false;
            markDone();
        }, "watched");
        fetchRamoFlixFeed(1, "", function() { markDone(); });
        fetchDacifyFeed(1, "movie", "", function() { markDone(); });
        fetchUniqueStreamFeed("popular", "", function() { markDone(); });
        fetchUniqueStreamFeed("movies", "", function() { markDone(); });
        fetchFliCxCatalog("the", null);
        fetchLevidiaCatalog(null);
    }

    Component.onCompleted: {
        loadSavedAudioAndAspectPrefs();
        loadSavedFavorites();
        loadSavedDownloads();
        loadContinueWatching();
        loadCustomSources();
        allStreamItems = fallbackCatalog.slice(0);
        syncCustomSourceItemsIntoCatalog();
    }

    onVisibleChanged: {
        if (visible) {
            loadSavedAudioAndAspectPrefs();
            loadSavedFavorites();
            loadSavedDownloads();
            loadContinueWatching();
            loadCustomSources();
            syncCustomSourceItemsIntoCatalog();
            if (allStreamItems.length <= fallbackCatalog.length) loadAllStreamingFeeds(false);
            browserRoot.forceActiveFocus();
        } else {
            destroyPreviewPlayer();
            destroyFullscreenPlayer();
        }
    }

    Keys.onLeftPressed: {
        if (editingUrl) return;
        if (typeof markUserActivity === "function") markUserActivity();
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (resumePromptOpen) {
            resumePromptIdx = resumePromptIdx === 0 ? 1 : 0;
            return;
        }
        if (pendingDeleteSource !== null) {
            deleteConfirmIdx = deleteConfirmIdx === 0 ? 1 : 0;
            return;
        }
        if (liveTvFullscreen) {
            if (liveControlsVisible) {
                liveControlIdx = (liveControlIdx - 1 + 4) % 4;
                bumpLiveOsd();
            } else {
                stepLiveChannel(-1, false);
            }
            return;
        }
        if (fullscreenVideo) {
            moveFsControlFocus(-1);
            return;
        }
        if (seasonDropdownOpen) {
            if (seasonsModel.count > 0) seasonPickerIdx = (seasonPickerIdx - 1 + seasonsModel.count) % seasonsModel.count;
            return;
        }
        if (episodeDropdownOpen) {
            if (episodesModel.count > 0) episodePickerIdx = Math.max(0, episodePickerIdx - 1);
            return;
        }
        if (detailOpen) {
            stepDetailHorizontal(-1);
            return;
        }
        if (focusZone === "search") {
            headerControlIdx = (headerControlIdx - 1 + 4) % 4;
        } else if (focusZone === "tabs") {
            tabFocusIdx = (tabFocusIdx - 1 + topNavItems.length) % topNavItems.length;
        } else if (focusZone === "genres") {
            var gLenL = (activeTab === "anime") ? animeGenreNavItems.length : ((activeTab === "livetv") ? liveTvGenreNavItems.length : genreNavItems.length);
            genreFocusIdx = (genreFocusIdx - 1 + gLenL) % gLenL;
        } else if (focusZone === "grid") {
            if (gridIndex % gridCols === 0) {
                if (currentPage > 0) {
                    var rowL = Math.floor(gridIndex / gridCols);
                    pendingGridIdx = rowL * gridCols + (gridCols - 1);
                    prevPage();
                }
            } else {
                gridIndex = Math.max(0, gridIndex - 1);
            }
        }
    }
    Keys.onRightPressed: {
        if (editingUrl) return;
        if (typeof markUserActivity === "function") markUserActivity();
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (resumePromptOpen) {
            resumePromptIdx = resumePromptIdx === 0 ? 1 : 0;
            return;
        }
        if (pendingDeleteSource !== null) {
            deleteConfirmIdx = deleteConfirmIdx === 0 ? 1 : 0;
            return;
        }
        if (liveTvFullscreen) {
            if (liveControlsVisible) {
                liveControlIdx = (liveControlIdx + 1) % 4;
                bumpLiveOsd();
            } else {
                stepLiveChannel(1, false);
            }
            return;
        }
        if (fullscreenVideo) {
            moveFsControlFocus(1);
            return;
        }
        if (seasonDropdownOpen) {
            if (seasonsModel.count > 0) seasonPickerIdx = (seasonPickerIdx + 1) % seasonsModel.count;
            return;
        }
        if (episodeDropdownOpen) {
            if (episodesModel.count > 0) episodePickerIdx = Math.min(episodesModel.count - 1, episodePickerIdx + 1);
            return;
        }
        if (detailOpen) {
            stepDetailHorizontal(1);
            return;
        }
        if (focusZone === "search") {
            headerControlIdx = (headerControlIdx + 1) % 4;
        } else if (focusZone === "tabs") {
            tabFocusIdx = (tabFocusIdx + 1) % topNavItems.length;
        } else if (focusZone === "genres") {
            var gLenR = (activeTab === "anime") ? animeGenreNavItems.length : ((activeTab === "livetv") ? liveTvGenreNavItems.length : genreNavItems.length);
            genreFocusIdx = (genreFocusIdx + 1) % gLenR;
        } else if (focusZone === "grid" && pageStreamModel.count > 0) {
            var isRowEnd = (gridIndex % gridCols === gridCols - 1) || (gridIndex === pageStreamModel.count - 1);
            if (isRowEnd && (currentPage + 1 < totalPages() || hasAnyMoreFeeds())) {
                var rowR = Math.floor(gridIndex / gridCols);
                pendingGridIdx = rowR * gridCols;
                nextPage();
            } else {
                gridIndex = Math.min(pageStreamModel.count - 1, gridIndex + 1);
            }
        }
    }
    Keys.onUpPressed: {
        if (editingUrl || resumePromptOpen) return;
        if (typeof markUserActivity === "function") markUserActivity();
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (liveTvFullscreen) {
            if (liveControlsVisible) {
                liveControlsVisible = false;
                showLiveChannelBanner();
            } else {
                bumpLiveOsd();
            }
            return;
        }
        if (fullscreenVideo) { wakePlayerOsd(); return; }
        if (seasonDropdownOpen) {
            if (seasonsModel.count > 0) seasonPickerIdx = Math.max(0, seasonPickerIdx - 3);
            return;
        }
        if (episodeDropdownOpen) {
            if (episodesModel.count > 0) episodePickerIdx = Math.max(0, episodePickerIdx - 1);
            return;
        }
        if (detailOpen) {
            stepDetailVertical(-1);
            return;
        }
        if (focusZone === "tabs") {
            headerControlIdx = 0;
            focusZone = "search";
        } else if (focusZone === "genres") {
            focusZone = "tabs";
        } else if (focusZone === "grid") {
            if (gridIndex < gridCols) {
                focusZone = (categoriesExpanded || activeTab === "genre" || activeTab === "anime" || activeTab === "livetv") ? "genres" : "tabs";
            } else {
                gridIndex = Math.max(0, gridIndex - gridCols);
            }
        }
    }
    Keys.onDownPressed: {
        if (editingUrl || resumePromptOpen) return;
        if (typeof markUserActivity === "function") markUserActivity();
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (liveTvFullscreen) {
            if (liveControlsVisible) {
                liveControlsVisible = false;
                showLiveChannelBanner();
            } else {
                bumpLiveOsd();
            }
            return;
        }
        if (fullscreenVideo) { wakePlayerOsd(); return; }
        if (seasonDropdownOpen) {
            if (seasonsModel.count > 0) seasonPickerIdx = Math.min(seasonsModel.count - 1, seasonPickerIdx + 3);
            return;
        }
        if (episodeDropdownOpen) {
            if (episodesModel.count > 0) episodePickerIdx = Math.min(episodesModel.count - 1, episodePickerIdx + 1);
            return;
        }
        if (detailOpen) {
            stepDetailVertical(1);
            return;
        }
        if (focusZone === "search") {
            focusZone = "tabs";
        } else if (focusZone === "tabs") {
            if (categoriesExpanded || activeTab === "genre" || activeTab === "anime" || activeTab === "livetv") {
                focusZone = "genres";
                if (typeof genreTabsList !== "undefined") genreTabsList.positionViewAtIndex(genreFocusIdx, ListView.Contain);
            } else focusZone = "grid";
        } else if (focusZone === "genres") {
            focusZone = "grid";
        } else if (pageStreamModel.count > 0) {
            gridIndex = Math.min(pageStreamModel.count - 1, gridIndex + gridCols);
        }
    }
    Keys.onBackPressed: {
        event.accepted = true;
        goBack();
    }
    Keys.onEscapePressed: {
        event.accepted = true;
        goBack();
    }
    Keys.onReleased: {
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function")
            root.handleGlobalSleepCombo(event.key, false, event.isAutoRepeat);
        if (fullscreenVideo && !event.isAutoRepeat) {
            if (event.key === Qt.Key_MediaRewind || event.key === Qt.Key_Comma || event.key === Qt.Key_PageUp
             || event.key === Qt.Key_MediaFastForward || event.key === Qt.Key_Period || event.key === Qt.Key_PageDown) {
                stopCassetteScrub();
            }
        }
    }
    Keys.onPressed: {
        if (typeof markUserActivity === "function") markUserActivity();
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function" && root.handleGlobalSleepCombo(event.key, true, event.isAutoRepeat)) { event.accepted = true; return; }
        var isB = api.keys.isCancel(event) || event.key === Qt.Key_Escape || event.key === Qt.Key_B || event.key === Qt.Key_Backspace;
        // PS Rectangle / Retroid Y acts as Select everywhere; PS Triangle / X acts as Search
        var isSelectKey = api.keys.isAccept(event) || api.keys.isFilters(event) || event.key === Qt.Key_Y;
        var isSearchKey = api.keys.isDetails(event) || event.key === Qt.Key_X || event.key === Qt.Key_F3 || event.key === Qt.Key_S;
        if (resumePromptOpen) {
            event.accepted = true;
            if (isB && !event.isAutoRepeat) {
                resumePromptOpen = false;
            } else if (isSelectKey && !event.isAutoRepeat) {
                seekOnReadyMs = (resumePromptIdx === 1) ? pendingResumeMs : 0;
                resumePromptOpen = false;
                openFullscreenPlayback(true);
            }
            return;
        }
        if (pendingDeleteSource !== null) {
            event.accepted = true;
            if (isB && !event.isAutoRepeat) {
                pendingDeleteSource = null;
            } else if (isSelectKey && !event.isAutoRepeat) {
                if (deleteConfirmIdx === 1) confirmDeleteCustomSource();
                else pendingDeleteSource = null;
            }
            return;
        }
        if (liveTvFullscreen) {
            if (isB && !event.isAutoRepeat) {
                event.accepted = true;
                if (liveControlsVisible) {
                    liveControlsVisible = false;
                    liveOsdHideTimer.stop();
                } else {
                    closeLiveTvFullscreen();
                }
                return;
            }
            if (isSelectKey && !event.isAutoRepeat) {
                event.accepted = true;
                if (!liveControlsVisible) {
                    bumpLiveOsd();
                } else {
                    if (liveControlIdx === 0) { stepLiveChannel(-1, false); bumpLiveOsd(); }
                    else if (liveControlIdx === 1) { stepLiveChannel(1, false); bumpLiveOsd(); }
                    else if (liveControlIdx === 2) { toggleLiveChannelFavorite(activeLiveChannel); bumpLiveOsd(); }
                    else if (liveControlIdx === 3) { cycleAspectMode(); }
                }
                return;
            }
            if (api.keys.isPrevPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                stepLiveChannel(-1, false);
                return;
            }
            if (api.keys.isNextPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                stepLiveChannel(1, false);
                return;
            }
            if (event.key === Qt.Key_F && !event.isAutoRepeat) {
                event.accepted = true;
                toggleLiveChannelFavorite(activeLiveChannel);
                return;
            }
            if ((event.key === Qt.Key_V || event.key === Qt.Key_C || isSearchKey) && !event.isAutoRepeat) {
                event.accepted = true;
                cycleAspectMode();
                return;
            }
            return;
        }
        if (fullscreenVideo) {
            if (isB && !event.isAutoRepeat) {
                event.accepted = true;
                if (osdVisible) {
                    osdVisible = false;
                    osdHideTimer.stop();
                } else {
                    closeFullscreenPlayback();
                }
                return;
            }
            if ((event.key === Qt.Key_Space || event.key === Qt.Key_P) && !event.isAutoRepeat) {
                event.accepted = true;
                fsControlIdx = 2;
                toggleFullscreenPlayPause();
                return;
            }
            if (event.key === Qt.Key_C && !event.isAutoRepeat) {
                event.accepted = true;
                fsControlIdx = 5;
                cycleCcMode();
                return;
            }
            if (isSelectKey && !event.isAutoRepeat) {
                event.accepted = true;
                if (!osdVisible) {
                    fsControlIdx = 2;
                    wakePlayerOsd();
                } else {
                    activateFsFocusedControl();
                }
                return;
            }
            if (api.keys.isPrevPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                if (episodesModel.count > 1) playEpisodeOffset(-1);
                else seekFullscreenRelative(-30000);
                return;
            }
            if (api.keys.isNextPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                if (episodesModel.count > 1) playEpisodeOffset(1);
                else seekFullscreenRelative(30000);
                return;
            }
            if (event.key === Qt.Key_MediaRewind || event.key === Qt.Key_Comma || event.key === Qt.Key_PageUp) {
                event.accepted = true;
                startCassetteScrub(-1);
                return;
            }
            if (event.key === Qt.Key_MediaFastForward || event.key === Qt.Key_Period || event.key === Qt.Key_PageDown) {
                event.accepted = true;
                startCassetteScrub(1);
                return;
            }
            if (event.key === Qt.Key_F && !event.isAutoRepeat) {
                event.accepted = true;
                toggleFavorite();
                return;
            }
            if ((isSearchKey || event.key === Qt.Key_V) && !event.isAutoRepeat) {
                event.accepted = true;
                fsControlIdx = 6;
                cycleAspectMode();
                return;
            }
            return;
        }
        if (seasonDropdownOpen) {
            if (isB && !event.isAutoRepeat) {
                event.accepted = true;
                seasonDropdownOpen = false;
                focusZone = "detail";
            } else if (isSelectKey && !event.isAutoRepeat) {
                event.accepted = true;
                pickSeasonFromModal(seasonPickerIdx);
            }
            return;
        }
        if (episodeDropdownOpen) {
            if (isB && !event.isAutoRepeat) {
                event.accepted = true;
                episodeDropdownOpen = false;
                focusZone = "detail";
            } else if (isSelectKey && !event.isAutoRepeat) {
                event.accepted = true;
                pickEpisodeFromModal(episodePickerIdx);
            }
            return;
        }
        if (detailOpen) {
            if (isB && !event.isAutoRepeat) {
                event.accepted = true;
                goBack();
            } else if (isSelectKey && !event.isAutoRepeat) {
                event.accepted = true;
                if (detailBtnIdx === 0) togglePreviewPlayback();
                else if (detailBtnIdx === 2) toggleFavorite();
                else if (detailBtnIdx === 3) toggleDownloadItem();
                else if (detailBtnIdx === 4) setAudioPrefLang("es");
                else if (detailBtnIdx === 5) setAudioPrefLang("en");
                else if (detailBtnIdx === 6) openSeasonPickerModal();
                else if (detailBtnIdx === 7) openEpisodePickerModal();
                else openFullscreenPlayback(false);
            } else if (event.key === Qt.Key_F && !event.isAutoRepeat) {
                event.accepted = true;
                toggleFavorite();
            } else if (event.key === Qt.Key_M && !event.isAutoRepeat) {
                event.accepted = true;
                previewMuted = !previewMuted;
            }
            return;
        }
        if (isB && !event.isAutoRepeat) {
            event.accepted = true;
            goBack();
        } else if (isSelectKey && !event.isAutoRepeat) {
            event.accepted = true;
            if (focusZone === "search") {
                if (headerControlIdx === 1) cycleGridZoom();
                else if (headerControlIdx === 2) enterLiveTvMode();
                else if (headerControlIdx === 3) openAddSourceKeyboard();
                else openSearchKeyboard();
            } else if (focusZone === "tabs") {
                activateTopTab(tabFocusIdx);
            } else if (focusZone === "genres") {
                activateGenreItem(genreFocusIdx);
            } else {
                openItemDetail(gridIndex);
            }
        } else if (isSearchKey && !event.isAutoRepeat) {
            event.accepted = true;
            openSearchKeyboard();
        } else if (event.key === Qt.Key_F && !event.isAutoRepeat) {
            event.accepted = true;
            if (activeTab === "livetv" && focusZone === "grid" && pageStreamModel.count > 0 && gridIndex >= 0 && gridIndex < pageStreamModel.count) {
                toggleLiveChannelFavorite(pageStreamModel.get(gridIndex));
            } else {
                toggleFavorite();
            }
        } else if (api.keys.isNextPage(event)) {
            event.accepted = true;
            nextPage();
        } else if (api.keys.isPrevPage(event)) {
            event.accepted = true;
            prevPage();
        }
    }

    Rectangle { anchors.fill: parent; color: "#0B0B0F" }

    // Top Netflix Header Bar (Zero TextInput -> Zero Blue Box!)
    Rectangle {
        id: browserTopBar
        anchors { top: parent.top; left: parent.left; right: parent.right }
        height: vpx(58)
        color: "#111116"
        z: 30

        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: "#27272A" }

        RowLayout {
            anchors { fill: parent; leftMargin: vpx(16); rightMargin: vpx(16) }
            spacing: vpx(10)

            Rectangle {
                Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(38)
                width: vpx(38); height: vpx(38); radius: vpx(10); color: "#1C1C22"
                Text { anchors.centerIn: parent; text: "<"; color: "#FFFFFF"; font.family: titleFont.name; font.bold: true; font.pixelSize: vpx(18) }
                MouseArea { anchors.fill: parent; onClicked: browserRoot.goBack() }
            }

            Text {
                text: "NETFLIX"
                color: "#E50914"
                font.family: titleFont.name
                font.pixelSize: vpx(25)
                font.bold: true
                font.letterSpacing: 1.5
            }

            Rectangle {
                id: topSearchBox
                Layout.fillWidth: true; Layout.preferredHeight: vpx(38); radius: vpx(10)
                color: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 0) ? "#24242D" : "#18181D"
                border.color: (browserRoot.editingUrl || (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 0)) ? "#FFFFFF" : "#3F3F46"
                border.width: (browserRoot.editingUrl || (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 0)) ? vpx(2) : vpx(1)

                Text {
                    anchors { fill: parent; leftMargin: vpx(14); rightMargin: vpx(14) }
                    verticalAlignment: Text.AlignVCenter
                    text: browserRoot.searchQuery !== "" ? ("Search: " + browserRoot.searchQuery) : tr("Search")
                    color: browserRoot.searchQuery !== "" ? "#FFFFFF" : "#A1A1AA"
                    font.family: titleFont.name; font.pixelSize: vpx(14); elide: Text.ElideRight
                }
                MouseArea { anchors.fill: parent; onClicked: { browserRoot.focusZone = "search"; browserRoot.headerControlIdx = 0; browserRoot.openSearchKeyboard(); } }
            }

            // Icon-Only Grid Layout Button (ONLY way to cycle Grid 4x4 / 3x3 / 2x1)
            Rectangle {
                id: topGridIconBtn
                Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(38)
                width: vpx(38); height: vpx(38); radius: vpx(10)
                color: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 1) ? "#2E2E3A" : "#1C1C22"
                border.width: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 1) ? vpx(2) : 1
                border.color: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 1) ? "#FFFFFF" : "#3F3F46"

                Grid {
                    anchors.centerIn: parent
                    columns: 2; spacing: vpx(3)
                    Rectangle { width: vpx(6); height: vpx(6); radius: vpx(1); color: "#FFFFFF" }
                    Rectangle { width: vpx(6); height: vpx(6); radius: vpx(1); color: "#FFFFFF" }
                    Rectangle { width: vpx(6); height: vpx(6); radius: vpx(1); color: "#FFFFFF" }
                    Rectangle { width: vpx(6); height: vpx(6); radius: vpx(1); color: "#FFFFFF" }
                }
                MouseArea { anchors.fill: parent; onClicked: { browserRoot.focusZone = "search"; browserRoot.headerControlIdx = 1; browserRoot.cycleGridZoom(); } }
            }

            // Icon-Only TV Mode Button (Randomized Fullscreen Channel Zapping)
            Rectangle {
                id: topTvIconBtn
                Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(38)
                width: vpx(38); height: vpx(38); radius: vpx(10); color: "#059669"
                border.width: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 2) ? vpx(2) : 0
                border.color: "#FFFFFF"

                Item {
                    anchors.centerIn: parent
                    width: vpx(18); height: vpx(16)
                    Rectangle {
                        anchors { top: parent.top; horizontalCenter: parent.horizontalCenter }
                        width: vpx(18); height: vpx(12); radius: vpx(2)
                        color: "transparent"; border.width: vpx(2); border.color: "#FFFFFF"
                    }
                    Rectangle {
                        anchors { bottom: parent.bottom; horizontalCenter: parent.horizontalCenter }
                        width: vpx(10); height: vpx(2); radius: vpx(1); color: "#FFFFFF"
                    }
                }
                MouseArea { anchors.fill: parent; onClicked: { browserRoot.focusZone = "search"; browserRoot.headerControlIdx = 2; browserRoot.enterLiveTvMode(); } }
            }

            // Icon-Only Add Source (+) Button
            Rectangle {
                id: topAddSourceIconBtn
                Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(38)
                width: vpx(38); height: vpx(38); radius: vpx(10)
                color: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 3) ? "#2E2E3A" : "#1C1C22"
                border.width: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 3) ? vpx(2) : 1
                border.color: (browserRoot.focusZone === "search" && browserRoot.headerControlIdx === 3) ? "#FFFFFF" : "#3F3F46"
                Text { anchors.centerIn: parent; text: "+"; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(20); font.bold: true }
                MouseArea { anchors.fill: parent; onClicked: { browserRoot.focusZone = "search"; browserRoot.headerControlIdx = 3; browserRoot.openAddSourceKeyboard(); } }
            }

            Rectangle {
                visible: browserRoot.searchQuery !== ""
                Layout.preferredWidth: vpx(66); Layout.preferredHeight: vpx(38); radius: vpx(10); color: "#27272A"
                Text { anchors.centerIn: parent; text: tr("Clear"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                MouseArea { anchors.fill: parent; onClicked: { browserRoot.searchQuery = ""; browserRoot.currentPage = 0; browserRoot.goHome(); } }
            }
        }
    }

    // Horizontal Top Navigation Bar (Replaces Sidebar -> Full-Width Content)
    Rectangle {
        id: netflixTopTabsBar
        visible: browserRoot.activeTab !== "external" && !browserRoot.detailOpen
        anchors { top: browserTopBar.bottom; left: parent.left; right: parent.right }
        height: visible ? vpx(48) : 0
        color: "#121217"
        z: 28

        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: "#27272A" }

        ListView {
            id: topTabsList
            anchors { fill: parent; leftMargin: vpx(16); rightMargin: vpx(16); topMargin: vpx(6); bottomMargin: vpx(6) }
            orientation: ListView.Horizontal
            spacing: vpx(8)
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            currentIndex: browserRoot.tabFocusIdx
            onCurrentIndexChanged: positionViewAtIndex(currentIndex, ListView.Contain)
            model: browserRoot.topNavItems
            delegate: Rectangle {
                height: topTabsList.height
                width: topTabRow.implicitWidth + vpx(26)
                radius: vpx(8)
                property bool isActive: (modelData.kind === "categories" && (browserRoot.categoriesExpanded || browserRoot.activeTab === "genre"))
                                     || (modelData.kind === "tab" && browserRoot.activeTab === modelData.id)
                property bool isKb: browserRoot.focusZone === "tabs" && index === browserRoot.tabFocusIdx
                color: isActive ? "#E50914" : (isKb ? "#27272E" : "#1B1B22")
                border.width: isKb ? vpx(2) : (isActive ? 0 : 1)
                border.color: isKb ? "#FFFFFF" : "#2E2E38"

                Row {
                    id: topTabRow
                    anchors.centerIn: parent
                    spacing: vpx(5)
                    Image {
                        visible: Boolean(modelData.icon && modelData.icon !== "")
                        anchors.verticalCenter: parent.verticalCenter
                        width: visible ? vpx(14) : 0
                        height: visible ? vpx(14) : 0
                        source: modelData.icon || ""
                        sourceSize.width: 28; sourceSize.height: 28
                        fillMode: Image.PreserveAspectFit
                    }
                    Text {
                        id: topTabTxt
                        anchors.verticalCenter: parent.verticalCenter
                        text: modelData.label
                        color: "#FFFFFF"
                        font.family: titleFont.name
                        font.pixelSize: vpx(14)
                        font.bold: isActive || isKb
                    }
                }
                MouseArea {
                    anchors.fill: parent
                    onClicked: { browserRoot.focusZone = "tabs"; browserRoot.activateTopTab(index); }
                }
            }
        }
    }

    // Collapsible Horizontal Genres Strip (Categorías, Anime Genres, Live TV Genres)
    Rectangle {
        id: netflixGenreStrip
        visible: browserRoot.activeTab !== "external" && !browserRoot.detailOpen && (browserRoot.categoriesExpanded || browserRoot.activeTab === "genre" || browserRoot.activeTab === "anime" || browserRoot.activeTab === "livetv")
        anchors { top: netflixTopTabsBar.bottom; left: parent.left; right: parent.right }
        height: visible ? vpx(42) : 0
        color: "#18181F"
        z: 27

        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: "#27272A" }

        ListView {
            id: genreTabsList
            anchors { fill: parent; leftMargin: vpx(16); rightMargin: vpx(16); topMargin: vpx(5); bottomMargin: vpx(5) }
            orientation: ListView.Horizontal
            spacing: vpx(7)
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            currentIndex: browserRoot.genreFocusIdx
            onCurrentIndexChanged: positionViewAtIndex(currentIndex, ListView.Contain)
            model: browserRoot.activeTab === "anime"
                   ? browserRoot.animeGenreNavItems
                   : (browserRoot.activeTab === "livetv" ? browserRoot.liveTvGenreNavItems : browserRoot.genreNavItems)
            delegate: Rectangle {
                height: genreTabsList.height
                width: gTabTxt.implicitWidth + vpx(22)
                radius: vpx(6)
                property bool isActive: browserRoot.activeTab === "anime"
                                     ? (browserRoot.selectedAnimeGenre === modelData.genre)
                                     : (browserRoot.activeTab === "livetv"
                                        ? (browserRoot.selectedLiveGenre === modelData.genre)
                                        : (browserRoot.activeTab === "genre" && browserRoot.selectedGenre === modelData.genre))
                property bool isKb: browserRoot.focusZone === "genres" && index === browserRoot.genreFocusIdx
                color: isActive ? (browserRoot.activeTab === "livetv" ? "#059669" : "#E50914") : (isKb ? "#2C2C36" : "#22222A")
                border.width: isKb ? vpx(2) : (isActive ? 0 : 1)
                border.color: isKb ? "#FFFFFF" : "#34343F"

                Text {
                    id: gTabTxt
                    anchors.centerIn: parent
                    text: modelData.label
                    color: "#FFFFFF"
                    font.family: titleFont.name
                    font.pixelSize: vpx(13)
                    font.bold: isActive || isKb
                }
                MouseArea {
                    anchors.fill: parent
                    onClicked: { browserRoot.focusZone = "genres"; browserRoot.activateGenreItem(index); }
                }
            }
        }
    }

    // Full-Width Content Body (Grid / External / Detail)
    Item {
        id: browserContentBody
        anchors {
            top: browserRoot.detailOpen ? browserTopBar.bottom : (netflixGenreStrip.visible ? netflixGenreStrip.bottom : (netflixTopTabsBar.visible ? netflixTopTabsBar.bottom : browserTopBar.bottom))
            bottom: parent.bottom
            left: parent.left
            right: parent.right
        }

        Item {
            visible: browserRoot.activeTab === "external"
            anchors.fill: parent
            Item { id: externalWebHost; anchors { top: parent.top; bottom: extBar.top; left: parent.left; right: parent.right } }
            Rectangle {
                id: extBar
                anchors { bottom: parent.bottom; left: parent.left; right: parent.right }
                height: vpx(46)
                color: "#14141A"
                Row {
                    anchors.centerIn: parent; spacing: vpx(16)
                    Text { text: browserRoot.currentUrl; color: "#D4D4D8"; font.pixelSize: vpx(13); elide: Text.ElideRight; width: vpx(420) }
                    Rectangle {
                        width: vpx(130); height: vpx(32); radius: vpx(6); color: "#2563EB"
                        Text { anchors.centerIn: parent; text: tr("Open Chrome"); color: "#FFFFFF"; font.pixelSize: vpx(13); font.bold: true }
                        MouseArea { anchors.fill: parent; onClicked: Qt.openUrlExternally(browserRoot.currentUrl) }
                    }
                    Rectangle {
                        width: vpx(130); height: vpx(32); radius: vpx(6); color: "#E50914"
                        Text { anchors.centerIn: parent; text: tr("Back to Netflix"); color: "#FFFFFF"; font.pixelSize: vpx(13); font.bold: true }
                        MouseArea { anchors.fill: parent; onClicked: browserRoot.goHome() }
                    }
                }
            }
        }

        // Streaming Cards Grid (4x4 / 3x3 / 2x1 Carousel) + Bottom A-Z Bar & Prev/Next Pagination
        Item {
            visible: browserRoot.activeTab !== "external" && !browserRoot.detailOpen
            anchors { fill: parent; margins: vpx(14) }

            Rectangle {
                id: customSourcesBar
                visible: customSourcesModel.count > 0
                anchors { top: parent.top; left: parent.left; right: parent.right }
                height: visible ? vpx(38) : 0
                color: "transparent"

                ListView {
                    anchors.fill: parent
                    orientation: ListView.Horizontal
                    spacing: vpx(8)
                    clip: true
                    model: customSourcesModel
                    delegate: Rectangle {
                        height: vpx(32)
                        width: delLeftBtn.width + srcNameTxt.implicitWidth + vpx(26)
                        radius: vpx(8)
                        color: "#1B1B24"
                        border.width: 1
                        border.color: "#333344"

                        Rectangle {
                            id: delLeftBtn
                            anchors { left: parent.left; top: parent.top; bottom: parent.bottom; margins: vpx(3) }
                            width: vpx(26)
                            radius: vpx(6)
                            color: "#E50914"
                            Text {
                                anchors.centerIn: parent
                                text: "×"
                                color: "#FFFFFF"
                                font.pixelSize: vpx(15)
                                font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: browserRoot.requestDeleteCustomSource({ srcId: model.srcId, label: model.label, url: model.url })
                            }
                        }

                        Text {
                            id: srcNameTxt
                            anchors { left: delLeftBtn.right; leftMargin: vpx(8); verticalCenter: parent.verticalCenter }
                            text: model.label + " (" + model.itemCount + ")"
                            color: "#E4E4E7"
                            font.family: titleFont.name
                            font.pixelSize: vpx(12)
                            font.bold: true
                        }
                    }
                }
            }

            // Movies / Series / Anime Source Filter Sub-Bar (Visible on Movies tab, or when "Sources" is selected in Categories or Anime)
            Rectangle {
                id: mediaSourcesSubBar
                visible: !browserRoot.detailOpen && (browserRoot.activeTab === "movies" || (browserRoot.activeTab === "genre" && browserRoot.selectedGenre === "sources") || (browserRoot.activeTab === "anime" && browserRoot.selectedAnimeGenre === "sources"))
                anchors {
                    top: customSourcesBar.visible ? customSourcesBar.bottom : parent.top
                    topMargin: customSourcesBar.visible ? vpx(6) : 0
                    left: parent.left
                    right: parent.right
                }
                height: visible ? vpx(38) : 0
                color: "transparent"

                ListView {
                    anchors.fill: parent
                    orientation: ListView.Horizontal
                    spacing: vpx(7)
                    clip: true
                    boundsBehavior: Flickable.StopAtBounds
                    model: browserRoot.mediaSourceOptions
                    delegate: Rectangle {
                        property bool isSel: browserRoot.selectedMediaSource === modelData.id
                        height: vpx(32)
                        width: mSrcTxt.implicitWidth + vpx(22)
                        radius: vpx(7)
                        color: isSel ? "#E50914" : "#1C1C24"
                        border.width: isSel ? 0 : 1
                        border.color: "#34343F"
                        Text {
                            id: mSrcTxt
                            anchors.centerIn: parent
                            text: modelData.label
                            color: "#FFFFFF"
                            font.family: titleFont.name
                            font.pixelSize: vpx(12)
                            font.bold: true
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: browserRoot.selectMediaSourceQml(modelData.id)
                        }
                    }
                }
            }

            // Live TV Sources Filter Sub-Bar + All Countries Strip (Puerto Rico FIRST)
            Rectangle {
                id: liveSourcesBar
                visible: !browserRoot.detailOpen && browserRoot.activeTab === "livetv" && browserRoot.selectedLiveGenre === "sources"
                anchors {
                    top: customSourcesBar.visible ? customSourcesBar.bottom : parent.top
                    topMargin: customSourcesBar.visible ? vpx(6) : 0
                    left: parent.left
                    right: parent.right
                }
                height: visible ? (liveCountryRow.visible ? vpx(78) : vpx(38)) : 0
                color: "transparent"

                Column {
                    anchors.fill: parent
                    spacing: vpx(6)

                    ListView {
                        width: parent.width
                        height: vpx(34)
                        orientation: ListView.Horizontal
                        spacing: vpx(7)
                        clip: true
                        boundsBehavior: Flickable.StopAtBounds
                        model: [
                            { id: "all",       label: "All Sources" },
                            { id: "daddylive", label: "DaddyLive PPV & Live" },
                            { id: "iptvweb",   label: "IPTV-Web" },
                            { id: "watched",   label: "Watched.cx Live" },
                            { id: "iptvorg",   label: "Public IPTV" }
                        ]
                        delegate: Rectangle {
                            property bool isSel: browserRoot.selectedLiveSourceFilter === modelData.id
                            height: vpx(32)
                            width: lSrcTxt.implicitWidth + vpx(22)
                            radius: vpx(7)
                            color: isSel ? "#059669" : "#1C1C24"
                            border.width: isSel ? 0 : 1
                            border.color: "#34343F"
                            Text {
                                id: lSrcTxt
                                anchors.centerIn: parent
                                text: modelData.label
                                color: "#FFFFFF"
                                font.family: titleFont.name
                                font.pixelSize: vpx(12)
                                font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: browserRoot.selectLiveSourceFilterQml(modelData.id)
                            }
                        }
                    }

                    ListView {
                        id: liveCountryRow
                        visible: browserRoot.selectedLiveSourceFilter === "all" || browserRoot.selectedLiveSourceFilter === "iptvweb"
                        width: parent.width
                        height: visible ? vpx(34) : 0
                        orientation: ListView.Horizontal
                        spacing: vpx(6)
                        clip: true
                        boundsBehavior: Flickable.StopAtBounds
                        model: (browserRoot.iptvWebCountries && browserRoot.iptvWebCountries.length > 0)
                               ? browserRoot.iptvWebCountries
                               : [
                                   { code: "PR", country: "Puerto Rico" },
                                   { code: "US", country: "United States" },
                                   { code: "DO", country: "Dominican Republic" },
                                   { code: "MX", country: "Mexico" },
                                   { code: "ES", country: "Spain" },
                                   { code: "AR", country: "Argentina" },
                                   { code: "CO", country: "Colombia" },
                                   { code: "GB", country: "United Kingdom" }
                                 ]
                        delegate: Rectangle {
                            property bool isCountrySel: String(browserRoot.selectedIptvCountry || "PR").toUpperCase() === String(modelData.code || "").toUpperCase()
                            height: vpx(30)
                            width: cPillTxt.implicitWidth + vpx(20)
                            radius: vpx(6)
                            color: isCountrySel ? "#06B6D4" : "#1B1B24"
                            border.width: isCountrySel ? 0 : 1
                            border.color: "#2E2E3A"
                            Text {
                                id: cPillTxt
                                anchors.centerIn: parent
                                text: String(modelData.country || modelData.code || "")
                                color: "#FFFFFF"
                                font.family: titleFont.name
                                font.pixelSize: vpx(11)
                                font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: browserRoot.selectIptvWebCountryQml(modelData.code)
                            }
                        }
                    }
                }
            }

            Text {
                visible: pageStreamModel.count === 0
                anchors.centerIn: streamGridWrap
                text: browserRoot.activeTab === "favorites"
                      ? tr("No Favorites matched. Press F inside any movie or series.")
                      : (browserRoot.isLoading ? tr("Loading streaming catalog...") : tr("No titles matched. Press Next Page or pick another letter."))
                color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(17)
            }

            Item {
                id: streamGridWrap
                anchors {
                    top: liveSourcesBar.visible ? liveSourcesBar.bottom : (mediaSourcesSubBar.visible ? mediaSourcesSubBar.bottom : (customSourcesBar.visible ? customSourcesBar.bottom : parent.top))
                    topMargin: (liveSourcesBar.visible || mediaSourcesSubBar.visible || customSourcesBar.visible) ? vpx(6) : 0
                    left: parent.left; right: parent.right; bottom: netflixAzBar.top; bottomMargin: vpx(8)
                }
                clip: true

                GridView {
                    id: streamGrid
                    x: browserRoot.gridAnimOffset
                    y: 0
                    width: parent.width
                    height: parent.height
                    clip: true
                    cellWidth: Math.floor(width / browserRoot.gridCols)
                    cellHeight: browserRoot.gridCols === 2 ? Math.floor(height - vpx(8)) : (browserRoot.gridCols === 3 ? Math.floor(height / 3) : Math.floor(height / 4))
                    model: pageStreamModel
                    currentIndex: browserRoot.gridIndex

                    delegate: Item {
                        width: streamGrid.cellWidth; height: streamGrid.cellHeight
                        property bool selected: browserRoot.focusZone === "grid" && index === browserRoot.gridIndex
                        property bool isFav: model.mediaType === "livetv" ? browserRoot.isLiveChannelFavorite(model.id) : browserRoot.isFavoriteItem(model.slug)

                        Rectangle {
                            anchors { fill: parent; margins: browserRoot.gridCols === 2 ? vpx(10) : vpx(6) }
                            radius: vpx(12); color: "#18181F"; clip: true
                            scale: selected && browserRoot.gridCols === 2 ? 1.015 : 1.0
                            Behavior on scale { NumberAnimation { duration: 150; easing.type: Easing.OutCubic } }

                            Item {
                                id: mediaThumbWrap
                                anchors { top: parent.top; left: parent.left; right: parent.right }
                                height: browserRoot.gridCols === 2 ? Math.round(parent.height * 0.72) : Math.round(parent.height * 0.62); clip: true
                                Image { id: cardBackdropImg; anchors.fill: parent; source: model.backdrop || model.thumb; fillMode: Image.PreserveAspectCrop; asynchronous: true; cache: true }
                                Rectangle {
                                    visible: model.mediaType === "livetv"
                                    anchors.fill: parent
                                    color: "#7A090B12"
                                }
                                Image {
                                    id: liveCardLogoImg
                                    visible: model.mediaType === "livetv" && String(model.thumb || "") !== ""
                                    anchors.centerIn: parent
                                    width: parent.width * 0.68
                                    height: parent.height * 0.54
                                    source: model.mediaType === "livetv" ? (model.thumb || "") : ""
                                    fillMode: Image.PreserveAspectFit
                                    smooth: true
                                    asynchronous: true
                                    cache: true
                                }
                                Rectangle {
                                    anchors { top: parent.top; left: parent.left; margins: vpx(6) }
                                    height: vpx(20); width: srcTxt.implicitWidth + vpx(12); radius: vpx(5)
                                    color: model.mediaType === "livetv" ? (model.isPpvEvent ? "#D97706" : (model.isLiveSport ? "#E50914" : "#059669")) : (model.mediaType === "series" ? "#7C3AED" : "#E50914")
                                    Text { id: srcTxt; anchors.centerIn: parent; text: model.mediaType === "livetv" ? (model.isPpvEvent ? "PPV EVENT" : (model.isLiveSport ? "LIVE SPORTS" : "LIVE TV")) : (model.mediaType === "series" ? "SERIES" : "MOVIE"); color: "#FFFFFF"; font.pixelSize: vpx(10); font.bold: true }
                                }
                                Rectangle {
                                    visible: isFav
                                    anchors { top: parent.top; right: parent.right; margins: vpx(6) }
                                    width: vpx(24); height: vpx(24); radius: vpx(12); color: "#E50914"
                                    Text { anchors.centerIn: parent; text: model.mediaType === "livetv" ? "♥" : "★"; color: model.mediaType === "livetv" ? "#FFFFFF" : "#FDE047"; font.pixelSize: vpx(13) }
                                }
                            }

                            Column {
                                anchors { top: mediaThumbWrap.bottom; bottom: parent.bottom; left: parent.left; right: parent.right; margins: vpx(8) }
                                spacing: vpx(3)
                                Text {
                                    visible: model.mediaType !== "livetv" || liveCardLogoImg.status !== Image.Ready
                                    width: parent.width; text: model.title; color: "#FFFFFF"
                                    font.family: titleFont.name
                                    font.pixelSize: browserRoot.gridCols === 2 ? vpx(18) : (browserRoot.gridCols === 3 ? vpx(15) : vpx(14))
                                    font.bold: true; elide: Text.ElideRight
                                }
                                Text {
                                    visible: model.mediaType === "livetv" && liveCardLogoImg.status === Image.Ready
                                    width: parent.width
                                    text: (model.overview && model.overview !== "" && model.overview !== model.genre) ? model.overview : model.title
                                    color: "#FFFFFF"
                                    font.family: titleFont.name
                                    font.pixelSize: browserRoot.gridCols === 2 ? vpx(16) : (browserRoot.gridCols === 3 ? vpx(14) : vpx(13))
                                    font.bold: true; elide: Text.ElideRight
                                }
                                Text {
                                    width: parent.width
                                    text: (model.source || "LaMovie") + " · " + (model.genre || "")
                                    color: model.sourceProvider === "uniquestream" ? "#EC4899" : (model.sourceProvider === "ramoflix" ? "#F97316" : (model.sourceProvider === "dacify" ? "#06B6D4" : (model.sourceProvider === "watched" ? "#14B8A6" : (model.sourceProvider === "flicx" ? "#10B981" : (model.sourceProvider === "bingebang" ? "#8B5CF6" : (model.sourceProvider === "levidia" ? "#F59E0B" : (model.sourceProvider === "fanpelis" ? "#38BDF8" : "#E50914")))))))
                                    font.family: titleFont.name; font.pixelSize: browserRoot.gridCols === 2 ? vpx(13) : vpx(11); font.bold: true; elide: Text.ElideRight
                                }
                            }

                            Rectangle {
                                anchors.fill: parent; radius: vpx(12); color: "transparent"
                                border.width: selected ? vpx(4) : 1
                                border.color: selected ? "#E50914" : "#27272A"
                                z: 20
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: { browserRoot.focusZone = "grid"; browserRoot.gridIndex = index; browserRoot.openItemDetail(index); }
                            }
                        }
                    }
                }
            }

            Rectangle {
                id: netflixAzBar
                anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
                height: vpx(40)
                radius: vpx(8)
                color: "#15151C"
                border.width: 1
                border.color: "#27272A"

                RowLayout {
                    anchors { fill: parent; leftMargin: vpx(8); rightMargin: vpx(8) }
                    spacing: vpx(8)

                    Rectangle {
                        Layout.preferredWidth: vpx(28); Layout.preferredHeight: vpx(28)
                        radius: vpx(6)
                        color: browserRoot.currentPage > 0 ? "#27272A" : "#18181D"
                        Text {
                            anchors.centerIn: parent; text: "<"
                            color: browserRoot.currentPage > 0 ? "#FFFFFF" : "#71717A"
                            font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                        }
                        MouseArea { anchors.fill: parent; enabled: browserRoot.currentPage > 0; onClicked: browserRoot.prevPage() }
                    }

                    Flickable {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        contentWidth: netflixAzRow.implicitWidth
                        clip: true

                        Row {
                            id: netflixAzRow
                            height: parent.height
                            spacing: vpx(4)
                            Repeater {
                                model: browserRoot.alphabetLetters
                                delegate: Rectangle {
                                    property bool cur: browserRoot.activeLetter === modelData
                                    width: modelData === "All" ? vpx(36) : vpx(26)
                                    height: vpx(26)
                                    radius: vpx(6)
                                    anchors.verticalCenter: parent.verticalCenter
                                    color: cur ? "#E50914" : "transparent"
                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData
                                        color: cur ? "#FFFFFF" : "#D4D4D8"
                                        font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                                    }
                                    MouseArea { anchors.fill: parent; onClicked: browserRoot.selectAlphabetLetter(modelData) }
                                }
                            }
                        }
                    }

                    Text {
                        text: "Page " + (browserRoot.currentPage + 1) + "/" + browserRoot.totalPages() + (browserRoot.hasAnyMoreFeeds() ? "+" : "")
                        color: "#D4D4D8"
                        font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                    }

                    Rectangle {
                        property bool canNext: (browserRoot.currentPage + 1 < browserRoot.totalPages()) || browserRoot.hasAnyMoreFeeds()
                        Layout.preferredWidth: vpx(28); Layout.preferredHeight: vpx(28)
                        radius: vpx(6)
                        color: canNext ? "#E50914" : "#18181D"
                        Text {
                            anchors.centerIn: parent; text: ">"
                            color: canNext ? "#FFFFFF" : "#71717A"
                            font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                        }
                        MouseArea { anchors.fill: parent; enabled: parent.canNext; onClicked: browserRoot.nextPage() }
                    }
                }
            }
        }

        // Full-Width Nintendo-Style Detail Page (Matches Preview 1:1 + Fluid Selector + Dark Pickers)
        Rectangle {
            id: detailPage
            visible: browserRoot.activeTab !== "external" && browserRoot.detailOpen
            anchors.fill: parent; color: "#0B0B0F"; z: 35

            RowLayout {
                anchors { fill: parent; margins: vpx(24) }
                spacing: vpx(24)

                // Left: 16:9 Bounded Preview + Single Clean Row of Action Buttons
                ColumnLayout {
                    Layout.preferredWidth: Math.round(parent.width * 0.48)
                    Layout.fillHeight: true
                    spacing: vpx(14)

                    Rectangle {
                        id: detailPreviewBox
                        Layout.fillWidth: true
                        Layout.preferredHeight: Math.min(parent.height - vpx(62), Math.round(Math.round(detailPage.width * 0.48) * 9 / 16))
                        radius: vpx(14); color: "#050507"; clip: true
                        border.width: 2; border.color: "#E50914"

                        Image { anchors.fill: parent; source: browserRoot.detailBackdrop; fillMode: Image.PreserveAspectCrop }
                        Video {
                            id: previewVideoPlayer
                            anchors.fill: parent
                            source: (!browserRoot.previewPaused && !browserRoot.fullscreenVideo) ? browserRoot.detailPreviewDirectUrl : ""
                            fillMode: VideoOutput.PreserveAspectCrop
                            autoPlay: true
                            muted: browserRoot.previewMuted
                            volume: browserRoot.previewMuted ? 0.0 : 0.5
                            visible: browserRoot.detailPreviewDirectUrl !== "" && !browserRoot.previewPaused && !browserRoot.fullscreenVideo && previewVideoPlayer.hasVideo
                        }
                        Item { id: previewVideoHost; anchors.fill: parent; visible: browserRoot.detailPreviewDirectUrl === "" && !browserRoot.previewPaused && !browserRoot.fullscreenVideo; enabled: false }
                        Rectangle {
                            anchors { top: parent.top; right: parent.right; margins: vpx(10) }
                            width: muteBadgeTxt.implicitWidth + vpx(20); height: vpx(26); radius: vpx(13)
                            color: "#CC0B0B0F"; border.width: 1; border.color: "#44FFFFFF"
                            z: 5
                            Text {
                                id: muteBadgeTxt
                                anchors.centerIn: parent
                                text: browserRoot.previewMuted ? tr("Muted") : tr("Audio On")
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(11); font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: {
                                    browserRoot.previewMuted = !browserRoot.previewMuted;
                                }
                            }
                        }
                        MouseArea { anchors.fill: parent; onClicked: { browserRoot.detailBtnIdx = 0; browserRoot.togglePreviewPlayback(); } }
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: vpx(7)

                        Rectangle {
                            id: detailWatchBtn
                            Layout.fillWidth: true; Layout.preferredHeight: vpx(44); radius: vpx(10); color: "#E50914"
                            Row {
                                anchors.centerIn: parent; spacing: vpx(6)
                                Image {
                                    width: vpx(14); height: vpx(14); anchors.verticalCenter: parent.verticalCenter
                                    source: "../assets/images/icons/media_play.svg"
                                    sourceSize.width: 32; sourceSize.height: 32
                                    layer.enabled: true
                                    layer.effect: ColorOverlay { color: "#FFFFFF" }
                                }
                                Text { anchors.verticalCenter: parent.verticalCenter; text: tr("Watch"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.detailBtnIdx = 1; browserRoot.openFullscreenPlayback(); } }
                        }

                        Rectangle {
                            id: detailFavBtn
                            Layout.preferredWidth: vpx(44); Layout.preferredHeight: vpx(44); radius: vpx(10)
                            color: browserRoot.isFavoriteItem(browserRoot.detailItem.slug) ? "#D97706" : "#1C1C24"
                            border.width: 1; border.color: "#3F3F46"
                            Text {
                                anchors.centerIn: parent
                                text: browserRoot.isFavoriteItem(browserRoot.detailItem.slug) ? "★" : "☆"
                                color: browserRoot.isFavoriteItem(browserRoot.detailItem.slug) ? "#FDE68A" : "#FFFFFF"
                                font.family: titleFont.name; font.pixelSize: vpx(17); font.bold: true
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.detailBtnIdx = 2; browserRoot.toggleFavorite(); } }
                        }

                        Rectangle {
                            id: detailDlBtn
                            Layout.preferredWidth: vpx(44); Layout.preferredHeight: vpx(44); radius: vpx(10)
                            color: browserRoot.isDownloadedItem(browserRoot.detailItem.slug) ? "#059669" : "#1C1C24"
                            border.width: 1; border.color: "#3F3F46"
                            Text {
                                anchors.centerIn: parent
                                text: browserRoot.isDownloadedItem(browserRoot.detailItem.slug) ? "✓" : "↓"
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(16); font.bold: true
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.detailBtnIdx = 3; browserRoot.toggleDownloadItem(); } }
                        }

                        Rectangle {
                            id: detailAudioEsBtn
                            Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(44); radius: vpx(10)
                            color: browserRoot.audioPrefLang === "es" ? "#E50914" : "#1C1C24"
                            border.width: 1; border.color: browserRoot.audioPrefLang === "es" ? "#FFFFFF" : "#34343E"
                            Text {
                                anchors.centerIn: parent; text: "ES"
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: { browserRoot.detailBtnIdx = 4; browserRoot.setAudioPrefLang("es"); }
                            }
                        }

                        Rectangle {
                            id: detailAudioEnBtn
                            Layout.preferredWidth: vpx(38); Layout.preferredHeight: vpx(44); radius: vpx(10)
                            color: browserRoot.audioPrefLang === "en" ? "#E50914" : "#1C1C24"
                            border.width: 1; border.color: browserRoot.audioPrefLang === "en" ? "#FFFFFF" : "#34343E"
                            Text {
                                anchors.centerIn: parent; text: "EN"
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: { browserRoot.detailBtnIdx = 5; browserRoot.setAudioPrefLang("en"); }
                            }
                        }
                    }

                    Item { Layout.fillHeight: true }
                }

                // Right: Metadata, Synopsis, & Strict 2-Line Season / Episode Triggers
                ColumnLayout {
                    Layout.fillWidth: true; Layout.fillHeight: true; spacing: vpx(10)

                    Row {
                        spacing: vpx(8)
                        Rectangle {
                            height: vpx(22); width: badgeTypeTxt.implicitWidth + vpx(14); radius: vpx(4); color: "#E50914"
                            Text {
                                id: badgeTypeTxt
                                anchors.centerIn: parent
                                text: (browserRoot.detailItem.mediaType === "series" ? "SERIES" : "MOVIE") + " · " + (browserRoot.detailItem.source || "LaMovie")
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(11); font.bold: true
                            }
                        }
                        Text {
                            visible: Boolean(browserRoot.detailItem.year)
                            anchors.verticalCenter: parent.verticalCenter
                            text: browserRoot.detailItem.year || ""
                            color: "#D4D4D8"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                        }
                        Text {
                            visible: Boolean(browserRoot.detailItem.rating)
                            anchors.verticalCenter: parent.verticalCenter
                            text: "★ " + (browserRoot.detailItem.rating || "")
                            color: "#FBBF24"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                        }
                    }

                    Text {
                        Layout.fillWidth: true; text: browserRoot.detailItem.title || ""; color: "#FFFFFF"
                        font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.038); font.bold: true; wrapMode: Text.WordWrap; maximumLineCount: 2; elide: Text.ElideRight
                    }

                    Text {
                        Layout.fillWidth: true
                        text: browserRoot.detailItem.genre || ""
                        color: browserRoot.detailItem.sourceProvider === "fanpelis" ? "#38BDF8" : "#F87171"
                        font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true; elide: Text.ElideRight
                    }

                    Flickable {
                        Layout.fillWidth: true; Layout.fillHeight: true; contentWidth: width; contentHeight: detailSynopsisCol.implicitHeight + vpx(8); clip: true
                        Column {
                            id: detailSynopsisCol
                            width: parent.width
                            spacing: vpx(8)
                            Text {
                                width: parent.width; text: browserRoot.detailSynopsis; color: "#D4D4D8"
                                font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022); wrapMode: Text.WordWrap; lineHeight: 1.38
                            }
                        }
                    }

                    // Strict 2-Line Nintendo-Style Selectors (Line 1: Season, Line 2: Episode -> opens Spacious Dark Modal)
                    Rectangle {
                        id: detailSeasonBtn
                        visible: seasonsModel.count > 0 && browserRoot.detailItem.mediaType === "series"
                        onVisibleChanged: Qt.callLater(browserRoot.syncDetailSelector)
                        Layout.fillWidth: true; Layout.preferredHeight: vpx(44); radius: vpx(8)
                        color: "#14151B"; border.width: 1; border.color: "#3A3D46"
                        RowLayout {
                            anchors { fill: parent; leftMargin: vpx(14); rightMargin: vpx(14) }
                            Text {
                                text: tr("SEASON")
                                color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true; font.letterSpacing: 1.0
                            }
                            Item { Layout.fillWidth: true }
                            Text {
                                text: tr("Season ") + browserRoot.activeSeason
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                            }
                            Image {
                                width: vpx(14); height: vpx(14)
                                source: "../assets/images/icons/chevron_down.svg"
                                sourceSize.width: 32; sourceSize.height: 32
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#9CA3AF" }
                            }
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: { browserRoot.detailBtnIdx = 6; browserRoot.openSeasonPickerModal(); }
                        }
                    }

                    Rectangle {
                        id: detailEpisodeBtn
                        visible: episodesModel.count > 0
                        onVisibleChanged: Qt.callLater(browserRoot.syncDetailSelector)
                        Layout.fillWidth: true; Layout.preferredHeight: vpx(44); radius: vpx(8)
                        color: "#14151B"; border.width: 1; border.color: "#3A3D46"
                        RowLayout {
                            anchors { fill: parent; leftMargin: vpx(14); rightMargin: vpx(14) }
                            spacing: vpx(10)
                            Text {
                                text: tr("EPISODE")
                                color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true; font.letterSpacing: 1.0
                            }
                            Text {
                                Layout.fillWidth: true
                                horizontalAlignment: Text.AlignRight
                                text: (episodesModel.count > 0 && browserRoot.selectedEpisodeIdx < episodesModel.count)
                                      ? ((browserRoot.selectedEpisodeIdx + 1) + ". " + episodesModel.get(browserRoot.selectedEpisodeIdx).title)
                                      : tr("Select Episode")
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true; elide: Text.ElideRight
                            }
                            Image {
                                width: vpx(14); height: vpx(14)
                                source: "../assets/images/icons/chevron_down.svg"
                                sourceSize.width: 32; sourceSize.height: 32
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#9CA3AF" }
                            }
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: { browserRoot.detailBtnIdx = 7; browserRoot.openEpisodePickerModal(); }
                        }
                    }
                }
            }

            // Fluid Animated Selector Frame Gliding Across Controls on Detail Screen
            Rectangle {
                id: detailFluidSelector
                visible: false
                color: "transparent"
                border.width: vpx(3)
                border.color: "#FFFFFF"
                radius: vpx(12)
                z: 45
                Behavior on x { NumberAnimation { duration: 170; easing.type: Easing.OutCubic } }
                Behavior on y { NumberAnimation { duration: 170; easing.type: Easing.OutCubic } }
                Behavior on width { NumberAnimation { duration: 170; easing.type: Easing.OutCubic } }
                Behavior on height { NumberAnimation { duration: 170; easing.type: Easing.OutCubic } }
                Behavior on radius { NumberAnimation { duration: 170; easing.type: Easing.OutCubic } }
            }
        }
    }

    // Spacious Dark UserSelectOverlay-Style Season Picker Modal
    Rectangle {
        visible: browserRoot.detailOpen && browserRoot.seasonDropdownOpen && seasonsModel.count > 0
        anchors.fill: parent
        color: "#88000000"
        z: 90

        MouseArea {
            anchors.fill: parent
            onClicked: { browserRoot.seasonDropdownOpen = false; browserRoot.focusZone = "detail"; }
        }

        Rectangle {
            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
            height: Math.min(Math.round(parent.height * 0.56), Math.max(vpx(220), Math.ceil(seasonsModel.count / 3) * vpx(66) + vpx(90)))
            color: "#22242A"
            z: 91

            MouseArea { anchors.fill: parent }
            Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: "#3B3F4A" }

            RowLayout {
                id: seasonModalHeader
                anchors { top: parent.top; left: parent.left; right: parent.right; leftMargin: vpx(32); rightMargin: vpx(32) }
                height: vpx(58)
                Text {
                    text: tr("Select Season")
                    color: "#F3F4F6"; font.family: titleFont.name; font.pixelSize: vpx(22); font.bold: true
                }
                Item { Layout.fillWidth: true }
                Text {
                    text: tr("A Select  ·  B Cancel")
                    color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                }
            }
            Rectangle { anchors.top: seasonModalHeader.bottom; width: parent.width; height: 1; color: "#3B3F4A" }

            GridView {
                id: seasonModalGrid
                anchors { top: seasonModalHeader.bottom; topMargin: vpx(14); bottom: parent.bottom; bottomMargin: vpx(14); left: parent.left; leftMargin: vpx(32); right: parent.right; rightMargin: vpx(32) }
                clip: true
                cellWidth: Math.floor(width / 3)
                cellHeight: vpx(62)
                model: seasonsModel
                currentIndex: browserRoot.seasonPickerIdx
                onCurrentIndexChanged: positionViewAtIndex(currentIndex, GridView.Contain)
                delegate: Item {
                    width: seasonModalGrid.cellWidth; height: seasonModalGrid.cellHeight
                    property bool isKb: index === browserRoot.seasonPickerIdx
                    property bool isAct: browserRoot.activeSeason === model.seasonNum
                    Rectangle {
                        anchors { fill: parent; margins: vpx(6) }
                        radius: vpx(8)
                        color: isAct ? "#E50914" : "#2C2F37"
                        border.width: isKb ? vpx(3) : 1
                        border.color: isKb ? "#FFFFFF" : "#3B3F4A"
                        RowLayout {
                            anchors { fill: parent; leftMargin: vpx(16); rightMargin: vpx(16) }
                            Text {
                                Layout.fillWidth: true
                                text: tr("Season ") + model.seasonNum
                                color: "#F3F4F6"; font.family: titleFont.name; font.pixelSize: vpx(16); font.bold: true
                            }
                            Text {
                                visible: isAct
                                text: tr("ACTIVE")
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(11); font.bold: true
                            }
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: browserRoot.pickSeasonFromModal(index)
                        }
                    }
                }
            }
        }
    }

    // Spacious Dark UserSelectOverlay-Style Episode Picker Modal
    Rectangle {
        visible: browserRoot.detailOpen && browserRoot.episodeDropdownOpen && episodesModel.count > 0
        anchors.fill: parent
        color: "#88000000"
        z: 90

        MouseArea {
            anchors.fill: parent
            onClicked: { browserRoot.episodeDropdownOpen = false; browserRoot.focusZone = "detail"; }
        }

        Rectangle {
            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
            height: Math.min(Math.round(parent.height * 0.68), Math.max(vpx(240), episodesModel.count * vpx(56) + vpx(90)))
            color: "#22242A"
            z: 91

            MouseArea { anchors.fill: parent }
            Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: "#3B3F4A" }

            RowLayout {
                id: episodeModalHeader
                anchors { top: parent.top; left: parent.left; right: parent.right; leftMargin: vpx(32); rightMargin: vpx(32) }
                height: vpx(58)
                Text {
                    text: tr("Season ") + browserRoot.activeSeason + " · " + tr("Episodes")
                    color: "#F3F4F6"; font.family: titleFont.name; font.pixelSize: vpx(22); font.bold: true
                }
                Item { Layout.fillWidth: true }
                Text {
                    text: tr("A Select  ·  B Cancel")
                    color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                }
            }
            Rectangle { anchors.top: episodeModalHeader.bottom; width: parent.width; height: 1; color: "#3B3F4A" }

            ListView {
                id: episodeModalList
                anchors { top: episodeModalHeader.bottom; topMargin: vpx(12); bottom: parent.bottom; bottomMargin: vpx(14); left: parent.left; leftMargin: vpx(32); right: parent.right; rightMargin: vpx(32) }
                clip: true
                spacing: vpx(8)
                highlightMoveDuration: 150
                boundsBehavior: Flickable.StopAtBounds
                model: episodesModel
                currentIndex: browserRoot.episodePickerIdx
                Component.onCompleted: positionViewAtIndex(currentIndex, ListView.Contain)
                onCurrentIndexChanged: positionViewAtIndex(currentIndex, ListView.Contain)
                delegate: Rectangle {
                    width: episodeModalList.width; height: vpx(50); radius: vpx(8)
                    property bool isKb: index === browserRoot.episodePickerIdx
                    property bool isAct: browserRoot.selectedEpisodeIdx === index
                    color: isAct ? "#E50914" : "#2C2F37"
                    border.width: isKb ? vpx(3) : 1
                    border.color: isKb ? "#FFFFFF" : "#3B3F4A"

                    RowLayout {
                        anchors { fill: parent; leftMargin: vpx(16); rightMargin: vpx(16) }
                        Text {
                            Layout.fillWidth: true
                            text: (index + 1) + ". " + model.title
                            color: "#F3F4F6"; font.family: titleFont.name; font.pixelSize: vpx(15); font.bold: isKb || isAct; elide: Text.ElideRight
                        }
                        Image {
                            visible: isAct
                            width: vpx(14); height: vpx(14)
                            source: "../assets/images/icons/media_play.svg"
                            sourceSize.width: 32; sourceSize.height: 32
                            layer.enabled: true
                            layer.effect: ColorOverlay { color: "#FFFFFF" }
                        }
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: browserRoot.pickEpisodeFromModal(index)
                    }
                }
            }
        }
    }

    // Fullscreen Streaming Overlay (Ambient Artwork Under ALL Videos + Frosted Transition + ParadiseTV Lower-Third + Flat Nintendo Black Switch Controls)
    Rectangle {
        visible: browserRoot.fullscreenVideo
        anchors.fill: parent
        color: browserRoot.aspectMode === 2 ? "#000000" : "#090A0F"
        z: 120

        // Ambient movie artwork backdrop with Ken Burns pan/zoom while loading & in ambient border modes (1, 3, 4)
        Item {
            id: vodBackdropWrap
            anchors.fill: parent
            clip: true
            opacity: (!browserRoot.fsVideoReady || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.OutCubic } }

            Item {
                id: vodKenBurnsLayer
                anchors.fill: parent
                transformOrigin: Item.Center
                property real kbScale: 1.0
                property real kbX: 0
                property real kbY: 0
                scale: kbScale
                x: kbX
                y: kbY

                SequentialAnimation on kbScale {
                    running: browserRoot.fullscreenVideo && vodBackdropWrap.visible && (!browserRoot.fsVideoReady || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 1.0; to: 1.09; duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: 1.09; to: 1.0; duration: 9000; easing.type: Easing.InOutSine }
                }
                SequentialAnimation on kbX {
                    running: browserRoot.fullscreenVideo && vodBackdropWrap.visible && (!browserRoot.fsVideoReady || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 0; to: -vpx(18); duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: -vpx(18); to: 0; duration: 9000; easing.type: Easing.InOutSine }
                }
                SequentialAnimation on kbY {
                    running: browserRoot.fullscreenVideo && vodBackdropWrap.visible && (!browserRoot.fsVideoReady || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 0; to: -vpx(12); duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: -vpx(12); to: 0; duration: 9000; easing.type: Easing.InOutSine }
                }

                Image {
                    id: ambientBackArt
                    anchors.fill: parent
                    source: browserRoot.detailBackdrop || browserRoot.detailItem.thumb || ""
                    fillMode: Image.PreserveAspectCrop
                    smooth: true
                    opacity: browserRoot.fsVideoReady ? 0.85 : 0.92
                    visible: source !== ""
                }
                FastBlur {
                    anchors.fill: parent
                    source: ambientBackArt
                    visible: ambientBackArt.source !== ""
                    radius: (browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 16 : 10
                    transparentBorder: false
                }
            }
        }
        // Fade-to-Black merge scrim bridging frosted Ken Burns art cleanly into crisp video
        Rectangle {
            anchors.fill: parent
            z: 2
            color: "#000000"
            opacity: browserRoot.fsVideoReady ? ((browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 0.25 : 1.0) : 0.34
            Behavior on opacity { NumberAnimation { duration: 480; easing.type: Easing.OutCubic } }
        }

        // Aspect Ratio Video Frame (GPU Scale preserves Android SurfaceTexture cleanly on ratio switch):
        // 0=Screen Filled (default, PreserveAspectCrop 16:9 edge-to-edge), 1=Top/Bottom Ambient Bars, 2=Original Black Bars, 3=Side Ambient Bars, 4=Painting Frame
        Item {
            id: fullscreenHost
            anchors.fill: parent
            z: 6

            Video {
                id: fullscreenVideoPlayer
                anchors.fill: parent
                z: 2
                source: browserRoot.activeFullscreenStream
                fillMode: (browserRoot.aspectMode === 0 || browserRoot.aspectMode === 3) ? VideoOutput.PreserveAspectCrop : VideoOutput.PreserveAspectFit
                autoPlay: true
                muted: false
                volume: 1.0
                visible: browserRoot.activeFullscreenStream !== ""
                transform: Scale {
                    origin.x: fullscreenHost.width / 2
                    origin.y: fullscreenHost.height / 2
                    xScale: browserRoot.aspectMode === 1 ? 0.72 : (browserRoot.aspectMode === 3 ? 0.76 : (browserRoot.aspectMode === 4 ? 0.86 : 1.0))
                    yScale: browserRoot.aspectMode === 1 ? 0.72 : (browserRoot.aspectMode === 4 ? 0.78 : 1.0)
                }
                onStatusChanged: {
                    if (status === MediaPlayer.Loaded || status === MediaPlayer.Buffered) {
                        browserRoot.markFsVideoReady();
                        if (browserRoot.seekOnReadyMs > 0 && seekable) {
                            var targetSeek = browserRoot.seekOnReadyMs;
                            browserRoot.seekOnReadyMs = 0;
                            try { seek(targetSeek); } catch (eSk1) {}
                        }
                    } else if (status === MediaPlayer.EndOfMedia) {
                        if (episodesModel.count > 1 && browserRoot.selectedEpisodeIdx + 1 < episodesModel.count) {
                            browserRoot.playEpisodeOffset(1);
                        } else {
                            browserRoot.wakePlayerOsd();
                        }
                    } else if (status === MediaPlayer.InvalidMedia) {
                        if (!browserRoot.tryNextFullscreenSource() && browserRoot.fullscreenVideo && browserRoot.detailItem && browserRoot.detailItem.dmId) {
                            var dmFallback = "https://www.dailymotion.com/embed/video/" + browserRoot.detailItem.dmId + "?autoplay=1";
                            browserRoot.activeFullscreenStream = "";
                            browserRoot.mountWebInto(fullscreenHost, dmFallback, false, "full", "", "");
                        }
                    }
                }
                onErrorChanged: {
                    if (error !== MediaPlayer.NoError && browserRoot.fullscreenVideo && browserRoot.activeFullscreenStream !== "") {
                        Qt.callLater(function() {
                            if (browserRoot.fullscreenVideo && !browserRoot.tryNextFullscreenSource() && browserRoot.detailItem && browserRoot.detailItem.dmId) {
                                var dmFallback = "https://www.dailymotion.com/embed/video/" + browserRoot.detailItem.dmId + "?autoplay=1";
                                browserRoot.activeFullscreenStream = "";
                                browserRoot.mountWebInto(fullscreenHost, dmFallback, false, "full", "", "");
                            }
                        });
                    }
                }
                onPlaybackStateChanged: {
                    if (playbackState === MediaPlayer.PlayingState) {
                        browserRoot.markFsVideoReady();
                        if (browserRoot.seekOnReadyMs > 0 && seekable) {
                            var targetSeek2 = browserRoot.seekOnReadyMs;
                            browserRoot.seekOnReadyMs = 0;
                            try { seek(targetSeek2); } catch (eSk2) {}
                        }
                    }
                }
                onPositionChanged: {
                    if ((position || 0) > 0 && !browserRoot.fsVideoReady) {
                        browserRoot.markFsVideoReady();
                    }
                    browserRoot.currentFsPosMs = position || 0;
                    browserRoot.currentFsDurMs = duration || 0;
                    browserRoot.updateSubtitleCueForPosition(position || 0);
                    var nowMs = Date.now();
                    if (Math.abs(nowMs - browserRoot.lastProgressSavedAt) >= 8000 && (position || 0) >= 15000 && browserRoot.detailItem && browserRoot.detailItem.title) {
                        browserRoot.lastProgressSavedAt = nowMs;
                        browserRoot.saveItemPlaybackProgress(browserRoot.detailItem, position || 0, duration || 0);
                    }
                }
            }
        }

        // Aspect Ratio Frame & Hairlines Overlay (Only visible once video surface is ready)
        Item {
            visible: browserRoot.fullscreenVideo && browserRoot.fsVideoReady && (browserRoot.aspectMode === 1 || browserRoot.aspectMode === 4)
            anchors.centerIn: parent
            z: 8
            readonly property int h16BarMode: Math.max(2, Math.round(Math.min(parent.height * 0.72, parent.width * 9 / 16)))
            width: Math.max(2, browserRoot.aspectMode === 1 ? Math.min(parent.width, Math.round(h16BarMode * 16 / 9)) : Math.round(parent.width * 0.86))
            height: Math.max(2, browserRoot.aspectMode === 1 ? h16BarMode : Math.round(parent.height * 0.78))
            Rectangle {
                visible: browserRoot.aspectMode === 4
                anchors.fill: parent
                color: "transparent"
                border.width: vpx(2)
                border.color: "#44FFFFFF"
            }
            Rectangle {
                visible: browserRoot.aspectMode === 1
                anchors { top: parent.top; left: parent.left; right: parent.right }
                height: 1; color: "#33FFFFFF"
            }
            Rectangle {
                visible: browserRoot.aspectMode === 1
                anchors { bottom: parent.bottom; left: parent.left; right: parent.right }
                height: 1; color: "#33FFFFFF"
            }
        }

        // Painting Frame Bottom-Left Corner Logo Overlay (aspectMode === 4)
        Item {
            visible: browserRoot.fullscreenVideo && browserRoot.aspectMode === 4 && browserRoot.fsVideoReady
            anchors { left: parent.left; bottom: parent.bottom; leftMargin: vpx(44); bottomMargin: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? vpx(154) : vpx(26) }
            width: vpx(280); height: vpx(58)
            z: 19
            Image {
                visible: browserRoot.detailLogoUrl !== ""
                source: browserRoot.detailLogoUrl
                anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                width: vpx(240); height: vpx(52)
                fillMode: Image.PreserveAspectFit; horizontalAlignment: Image.AlignLeft; smooth: true
            }
            Text {
                visible: browserRoot.detailLogoUrl === ""
                anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                width: vpx(270)
                text: String((browserRoot.detailItem && browserRoot.detailItem.title) || "").replace(/\s*\([^)]*\)/g, "").trim()
                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(22); font.bold: true; elide: Text.ElideRight
            }
        }

        // Smooth Frosted Scrim While Loading / Switching Streams or Episodes
        Rectangle {
            anchors.fill: parent
            z: 15
            color: "#4D000000"
            opacity: !browserRoot.fsVideoReady ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
        }

        Text {
            visible: !browserRoot.fsVideoReady && (browserRoot.fullscreenPending || browserRoot.fullscreenStatusText !== "")
            anchors.centerIn: parent
            z: 16
            text: browserRoot.fullscreenStatusText !== "" ? browserRoot.fullscreenStatusText : tr("Loading stream...")
            color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(20); font.bold: true
        }

        MouseArea {
            anchors.fill: parent
            z: 17
            onClicked: {
                if (browserRoot.osdVisible) {
                    browserRoot.osdVisible = false;
                    osdHideTimer.stop();
                } else {
                    browserRoot.wakePlayerOsd();
                }
            }
        }

        /* SKL3_PARADISE_TV_OVERLAY */
        // Corner Black-to-Transparent Radial Vignettes (fade with title) + "YOU'RE WATCHING" Lower-Third + "UP NEXT:" 20s Before End + Corner Logo
        Item {
            id: paradiseTvIntroOverlay
            anchors.fill: parent
            z: 18
            readonly property int remainingMs: (browserRoot.currentFsDurMs > 0) ? Math.max(0, browserRoot.currentFsDurMs - browserRoot.currentFsPosMs) : 0
            readonly property bool showUpNext: browserRoot.fsVideoReady && browserRoot.currentFsDurMs > 25000 && remainingMs <= 20000 && remainingMs >= 5000 && ((episodesModel.count > 1 && browserRoot.selectedEpisodeIdx + 1 < episodesModel.count) || browserRoot.detailUpNextMovie !== null)
            opacity: browserRoot.fullscreenVideo ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 400; easing.type: Easing.OutCubic } }

            Canvas {
                id: paradiseRadialVignette
                anchors.fill: parent
                opacity: (browserRoot.fsTitleOverlayVisible || !browserRoot.fsVideoReady || paradiseTvIntroOverlay.showUpNext) ? 1.0 : 0.0
                visible: opacity > 0.01
                Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
                onWidthChanged: requestPaint()
                onHeightChanged: requestPaint()
                onPaint: {
                    var ctx = getContext("2d");
                    ctx.clearRect(0, 0, width, height);
                    var rLeft = Math.max(width, height) * 0.72;
                    var gradL = ctx.createRadialGradient(0, height, 0, 0, height, rLeft);
                    gradL.addColorStop(0.0, "rgba(0, 0, 0, 0.88)");
                    gradL.addColorStop(0.42, "rgba(0, 0, 0, 0.48)");
                    gradL.addColorStop(0.68, "rgba(0, 0, 0, 0.14)");
                    gradL.addColorStop(0.90, "rgba(0, 0, 0, 0.0)");
                    ctx.fillStyle = gradL;
                    ctx.fillRect(0, 0, width, height);

                    var rRight = Math.max(width, height) * 0.48;
                    var gradR = ctx.createRadialGradient(width, height, 0, width, height, rRight);
                    gradR.addColorStop(0.0, "rgba(0, 0, 0, 0.86)");
                    gradR.addColorStop(0.45, "rgba(0, 0, 0, 0.42)");
                    gradR.addColorStop(0.75, "rgba(0, 0, 0, 0.12)");
                    gradR.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
                    ctx.fillStyle = gradR;
                    ctx.fillRect(0, 0, width, height);
                }
            }

            Column {
                id: paradiseTitleMetaCol
                anchors {
                    left: parent.left
                    bottom: parent.bottom
                    leftMargin: vpx(40)
                    bottomMargin: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? vpx(164) : vpx(32)
                }
                Behavior on anchors.bottomMargin { NumberAnimation { duration: 280; easing.type: Easing.OutCubic } }
                width: parent.width * 0.64
                spacing: vpx(6)
                opacity: (!paradiseTvIntroOverlay.showUpNext && (browserRoot.fsTitleOverlayVisible || !browserRoot.fsVideoReady)) ? 1.0 : 0.0
                visible: opacity > 0.01
                Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }

                Text {
                    text: "YOU'RE WATCHING"
                    color: "#D9FFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(20); font.bold: true; font.letterSpacing: 3.0
                }
                Image {
                    visible: browserRoot.detailLogoUrl !== ""
                    source: browserRoot.detailLogoUrl
                    height: vpx(84)
                    width: vpx(340)
                    fillMode: Image.PreserveAspectFit
                    horizontalAlignment: Image.AlignLeft
                    smooth: true
                }
                Text {
                    visible: browserRoot.detailLogoUrl === ""
                    width: parent.width
                    text: String((browserRoot.detailItem && browserRoot.detailItem.title) || "").replace(/\s*\([^)]*\)/g, "").replace(/\s*\[[^\]]*\]/g, "").trim()
                    color: "#FFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(56); font.bold: true; font.letterSpacing: -2.2
                    lineHeight: 0.98; elide: Text.ElideRight; maximumLineCount: 2; wrapMode: Text.WordWrap
                }
                Text {
                    property string cleanYear: (browserRoot.detailItem && browserRoot.detailItem.year) ? String(browserRoot.detailItem.year) : ""
                    property string epStr: (browserRoot.detailItem && browserRoot.detailItem.mediaType === "series" && episodesModel.count > 0 && browserRoot.selectedEpisodeIdx >= 0 && browserRoot.selectedEpisodeIdx < episodesModel.count)
                        ? ("S" + browserRoot.activeSeason + " · E" + (browserRoot.selectedEpisodeIdx + 1) + (episodesModel.get(browserRoot.selectedEpisodeIdx).title ? (" — " + episodesModel.get(browserRoot.selectedEpisodeIdx).title) : ""))
                        : ""
                    text: cleanYear !== "" && epStr !== "" ? (cleanYear + "  •  " + epStr) : (cleanYear || epStr)
                    visible: text !== ""
                    color: "#F0FFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(21); font.bold: true
                    elide: Text.ElideRight
                    width: parent.width
                }
            }

            // UP NEXT: Sequel / Recommended Movie Logo or Title 20s-to-5s Before Ending (~15s window)
            Column {
                id: paradiseUpNextCol
                anchors {
                    left: parent.left
                    bottom: parent.bottom
                    leftMargin: vpx(40)
                    bottomMargin: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? vpx(164) : vpx(32)
                }
                Behavior on anchors.bottomMargin { NumberAnimation { duration: 280; easing.type: Easing.OutCubic } }
                width: parent.width * 0.64
                spacing: vpx(6)
                opacity: paradiseTvIntroOverlay.showUpNext ? 1.0 : 0.0
                visible: opacity > 0.01
                Behavior on opacity { NumberAnimation { duration: 550; easing.type: Easing.OutCubic } }

                Text {
                    text: "UP NEXT:"
                    color: "#FCD34D"
                    font.family: titleFont.name; font.pixelSize: vpx(20); font.bold: true; font.letterSpacing: 3.0
                }
                Image {
                    visible: browserRoot.detailUpNextMovie && browserRoot.detailUpNextMovie.logoUrl && browserRoot.detailUpNextMovie.logoUrl !== ""
                    source: (browserRoot.detailUpNextMovie && browserRoot.detailUpNextMovie.logoUrl) ? browserRoot.detailUpNextMovie.logoUrl : ""
                    height: vpx(78)
                    width: vpx(330)
                    fillMode: Image.PreserveAspectFit
                    horizontalAlignment: Image.AlignLeft
                    smooth: true
                }
                Text {
                    visible: !(browserRoot.detailUpNextMovie && browserRoot.detailUpNextMovie.logoUrl && browserRoot.detailUpNextMovie.logoUrl !== "")
                    width: parent.width
                    text: (episodesModel.count > 1 && browserRoot.selectedEpisodeIdx + 1 < episodesModel.count)
                          ? ("S" + browserRoot.activeSeason + " · E" + (browserRoot.selectedEpisodeIdx + 2) + " — " + episodesModel.get(browserRoot.selectedEpisodeIdx + 1).title)
                          : ((browserRoot.detailUpNextMovie && browserRoot.detailUpNextMovie.title) ? browserRoot.detailUpNextMovie.title : "")
                    color: "#FFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(46); font.bold: true; font.letterSpacing: -1.4
                    lineHeight: 0.98; elide: Text.ElideRight; maximumLineCount: 2; wrapMode: Text.WordWrap
                }
            }

            Image {
                source: "../assets/images/paradise-tv-logo.png"
                height: vpx(108)
                fillMode: Image.PreserveAspectFit
                smooth: true
                anchors {
                    right: parent.right
                    bottom: parent.bottom
                    rightMargin: vpx(40)
                    bottomMargin: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? vpx(164) : vpx(32)
                }
                Behavior on anchors.bottomMargin { NumberAnimation { duration: 280; easing.type: Easing.OutCubic } }
            }
        }

        // Flat Dark UserSelectOverlay-Style Bottom Media Controls (Visible on Open / Tap / Any Key, 3.5s Auto-Hide)
        Rectangle {
            id: switchPlayerOsd
            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
            height: vpx(132)
            color: "#EB22242A"
            z: 30
            opacity: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }

            Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: "#3B3F4A" }

            Column {
                anchors { fill: parent; leftMargin: vpx(32); rightMargin: vpx(32); topMargin: vpx(14); bottomMargin: vpx(14) }
                spacing: vpx(14)

                // Time Scrubber Above with Start - End Timestamps
                RowLayout {
                    width: parent.width
                    spacing: vpx(14)
                    Text {
                        text: browserRoot.formatMsTime(fullscreenVideoPlayer.position)
                        color: "#F3F4F6"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                    }
                    Rectangle {
                        Layout.fillWidth: true
                        height: vpx(10)
                        radius: vpx(5)
                        color: "#3B3F4A"
                        property real prog: fullscreenVideoPlayer.duration > 0 ? Math.min(1, Math.max(0, fullscreenVideoPlayer.position / fullscreenVideoPlayer.duration)) : 0
                        Rectangle {
                            width: Math.max(vpx(10), parent.width * parent.prog)
                            height: parent.height
                            radius: vpx(5)
                            color: "#FFFFFF"
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: {
                                if (fullscreenVideoPlayer.duration > 0 && fullscreenVideoPlayer.seekable) {
                                    var ratio = Math.min(1, Math.max(0, mouse.x / width));
                                    fullscreenVideoPlayer.seek(ratio * fullscreenVideoPlayer.duration);
                                    browserRoot.wakePlayerOsd();
                                }
                            }
                        }
                    }
                    Text {
                        text: browserRoot.formatMsTime(fullscreenVideoPlayer.duration)
                        color: "#9CA3AF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                    }
                }

                // Big Flat Dark Media Control Buttons (D-Pad Focusable via fsControlIdx, Direct Crisp SVG Icons)
                Item {
                    width: parent.width
                    height: vpx(54)

                    Text {
                        anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                        width: Math.max(vpx(100), (parent.width - fsControlRow.width) * 0.5 - vpx(18))
                        text: String((browserRoot.detailItem && browserRoot.detailItem.title) || "").replace(/\s*\([^)]*\)/g, "").trim()
                        color: "#E5E7EB"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                        elide: Text.ElideRight
                    }

                    Row {
                        id: fsControlRow
                        anchors.centerIn: parent
                        spacing: vpx(12)

                        // 0: Prev Episode
                        Rectangle {
                            visible: episodesModel.count > 1
                            width: vpx(54); height: vpx(48); radius: vpx(10)
                            color: browserRoot.fsControlIdx === 0 ? "#1C1E24" : "#2C2F37"
                            border.width: browserRoot.fsControlIdx === 0 ? vpx(3) : 1
                            border.color: browserRoot.fsControlIdx === 0 ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(22); height: vpx(22)
                                source: "../assets/images/icons/media_prev.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                opacity: browserRoot.selectedEpisodeIdx > 0 ? 1.0 : 0.4
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.fsControlIdx = 0; browserRoot.playEpisodeOffset(-1); browserRoot.wakePlayerOsd(); } }
                        }

                        // 1: Rewind
                        Rectangle {
                            width: vpx(60); height: vpx(48); radius: vpx(10)
                            color: browserRoot.scrubDirection < 0 ? "#E50914" : (browserRoot.fsControlIdx === 1 ? "#1C1E24" : "#2C2F37")
                            border.width: (browserRoot.scrubDirection < 0 || browserRoot.fsControlIdx === 1) ? vpx(3) : 1
                            border.color: (browserRoot.scrubDirection < 0 || browserRoot.fsControlIdx === 1) ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(24); height: vpx(24)
                                source: "../assets/images/icons/media_rw.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                            }
                            MouseArea {
                                anchors.fill: parent
                                onPressed: { browserRoot.fsControlIdx = 1; browserRoot.startCassetteScrub(-1); }
                                onReleased: browserRoot.stopCassetteScrub()
                                onCanceled: browserRoot.stopCassetteScrub()
                            }
                        }

                        // 2: Play / Pause
                        Rectangle {
                            width: vpx(78); height: vpx(52); radius: vpx(12)
                            color: browserRoot.fsControlIdx === 2 ? "#1C1E24" : "#2C2F37"
                            border.width: browserRoot.fsControlIdx === 2 ? vpx(3) : 1
                            border.color: browserRoot.fsControlIdx === 2 ? "#FFFFFF" : "#4B5563"
                            property bool isPlaying: fullscreenVideoPlayer.playbackState === MediaPlayer.PlayingState
                            Image {
                                anchors.centerIn: parent; width: vpx(24); height: vpx(24)
                                source: parent.isPlaying ? "../assets/images/icons/media_pause.svg" : "../assets/images/icons/media_play.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.fsControlIdx = 2; browserRoot.toggleFullscreenPlayPause(); } }
                        }

                        // 3: Fast-Forward
                        Rectangle {
                            width: vpx(60); height: vpx(48); radius: vpx(10)
                            color: browserRoot.scrubDirection > 0 ? "#E50914" : (browserRoot.fsControlIdx === 3 ? "#1C1E24" : "#2C2F37")
                            border.width: (browserRoot.scrubDirection > 0 || browserRoot.fsControlIdx === 3) ? vpx(3) : 1
                            border.color: (browserRoot.scrubDirection > 0 || browserRoot.fsControlIdx === 3) ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(24); height: vpx(24)
                                source: "../assets/images/icons/media_ff.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                            }
                            MouseArea {
                                anchors.fill: parent
                                onPressed: { browserRoot.fsControlIdx = 3; browserRoot.startCassetteScrub(1); }
                                onReleased: browserRoot.stopCassetteScrub()
                                onCanceled: browserRoot.stopCassetteScrub()
                            }
                        }

                        // 4: Next Episode
                        Rectangle {
                            visible: episodesModel.count > 1
                            width: vpx(54); height: vpx(48); radius: vpx(10)
                            color: browserRoot.fsControlIdx === 4 ? "#1C1E24" : "#2C2F37"
                            border.width: browserRoot.fsControlIdx === 4 ? vpx(3) : 1
                            border.color: browserRoot.fsControlIdx === 4 ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(22); height: vpx(22)
                                source: "../assets/images/icons/media_next.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                opacity: (browserRoot.selectedEpisodeIdx + 1 < episodesModel.count) ? 1.0 : 0.4
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.fsControlIdx = 4; browserRoot.playEpisodeOffset(1); browserRoot.wakePlayerOsd(); } }
                        }

                        // 5: CC Subtitles Cycle (Off -> English -> Español -> Off)
                        Rectangle {
                            width: vpx(72); height: vpx(48); radius: vpx(10)
                            color: browserRoot.ccMode !== "off" ? "#059669" : (browserRoot.fsControlIdx === 5 ? "#1C1E24" : "#2C2F37")
                            border.width: browserRoot.fsControlIdx === 5 ? vpx(3) : 1
                            border.color: browserRoot.fsControlIdx === 5 ? "#FFFFFF" : (browserRoot.ccMode !== "off" ? "#34D399" : "#3B3F4A")
                            Text {
                                anchors.centerIn: parent
                                text: browserRoot.ccMode === "en" ? "CC EN" : (browserRoot.ccMode === "es" ? "CC ES" : "CC OFF")
                                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.fsControlIdx = 5; browserRoot.cycleCcMode(); browserRoot.wakePlayerOsd(); } }
                        }

                        // 6: Aspect Ratio Toggle Icon (0=Screen Fill, 1=Top/Bottom Ambient, 2=Original Black, 3=Side Ambient, 4=Painting Frame)
                        Rectangle {
                            width: vpx(54); height: vpx(48); radius: vpx(10)
                            color: browserRoot.fsControlIdx === 6 ? "#1C1E24" : "#2C2F37"
                            border.width: browserRoot.fsControlIdx === 6 ? vpx(3) : 1
                            border.color: browserRoot.fsControlIdx === 6 ? "#FFFFFF" : "#3B3F4A"
                            Rectangle {
                                anchors.centerIn: parent
                                width: browserRoot.aspectMode === 3 ? vpx(18) : (browserRoot.aspectMode === 0 ? vpx(28) : vpx(24))
                                height: browserRoot.aspectMode === 3 ? vpx(18) : (browserRoot.aspectMode === 1 ? vpx(13) : (browserRoot.aspectMode === 0 ? vpx(19) : vpx(15)))
                                radius: vpx(3)
                                color: browserRoot.aspectMode === 0 ? "#55FFFFFF" : "transparent"
                                border.width: vpx(2)
                                border.color: "#FFFFFF"
                                Rectangle {
                                    visible: browserRoot.aspectMode === 1
                                    anchors { top: parent.top; left: parent.left; right: parent.right }
                                    height: vpx(3); color: "#AAFFFFFF"
                                }
                                Rectangle {
                                    visible: browserRoot.aspectMode === 1
                                    anchors { bottom: parent.bottom; left: parent.left; right: parent.right }
                                    height: vpx(3); color: "#AAFFFFFF"
                                }
                                Rectangle {
                                    visible: browserRoot.aspectMode === 4
                                    anchors.centerIn: parent
                                    width: vpx(10); height: vpx(6); radius: vpx(1)
                                    color: "#FFFFFF"
                                }
                            }
                            MouseArea { anchors.fill: parent; onClicked: { browserRoot.fsControlIdx = 6; browserRoot.cycleAspectMode(); } }
                        }
                    }

                    // Right: Audio ES / EN Pill matching React preview
                    Rectangle {
                        anchors { right: parent.right; verticalCenter: parent.verticalCenter }
                        width: vpx(96); height: vpx(44); radius: vpx(10)
                        color: "#111216"; border.width: 1; border.color: "#3B3F4A"
                        Row {
                            anchors.fill: parent
                            Rectangle {
                                width: parent.width * 0.5; height: parent.height; radius: vpx(9)
                                color: browserRoot.audioPrefLang === "es" ? "#E50914" : "transparent"
                                Text { anchors.centerIn: parent; text: "ES"; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                                MouseArea { anchors.fill: parent; onClicked: { browserRoot.setAudioPrefLang("es"); browserRoot.wakePlayerOsd(); } }
                            }
                            Rectangle {
                                width: parent.width * 0.5; height: parent.height; radius: vpx(9)
                                color: browserRoot.audioPrefLang === "en" ? "#E50914" : "transparent"
                                Text { anchors.centerIn: parent; text: "EN"; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                                MouseArea { anchors.fill: parent; onClicked: { browserRoot.setAudioPrefLang("en"); browserRoot.wakePlayerOsd(); } }
                            }
                        }
                    }
                }
            }
        }

        // Bottom-Center Subtitle Caption Box
        Rectangle {
            visible: browserRoot.fullscreenVideo && browserRoot.ccMode !== "off" && browserRoot.activeSubtitleText !== ""
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: (browserRoot.osdVisible || browserRoot.scrubDirection !== 0) ? vpx(156) : vpx(34)
            Behavior on anchors.bottomMargin { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
            z: 19
            width: Math.min(parent.width * 0.78, ccCaptionMetric.implicitWidth + vpx(32))
            height: ccCaptionText.implicitHeight + vpx(16)
            radius: vpx(8)
            color: "#CC090A10"
            Text {
                id: ccCaptionMetric
                visible: false
                text: browserRoot.activeSubtitleText
                font.family: titleFont.name
                font.pixelSize: vpx(20)
                font.bold: true
            }
            Text {
                id: ccCaptionText
                anchors.centerIn: parent
                width: Math.min(browserRoot.width * 0.72, ccCaptionMetric.implicitWidth)
                text: browserRoot.activeSubtitleText
                color: "#FFFFFF"
                font.family: titleFont.name
                font.pixelSize: vpx(20)
                font.bold: true
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WordWrap
            }
        }
    }

    // Resume Playback Prompt Overlay Card ("Continue where you left?")
    Rectangle {
        visible: browserRoot.resumePromptOpen
        anchors.fill: parent
        color: "#AA000000"
        z: 145

        MouseArea {
            anchors.fill: parent
            onClicked: browserRoot.resumePromptOpen = false
        }

        Rectangle {
            width: Math.min(parent.width * 0.84, vpx(460))
            height: vpx(230)
            radius: vpx(18)
            color: "#1B1E26"
            border.width: 2
            border.color: "#E50914"
            anchors.centerIn: parent

            MouseArea { anchors.fill: parent }

            Column {
                anchors { fill: parent; margins: vpx(24) }
                spacing: vpx(14)

                Text {
                    width: parent.width
                    text: tr("Continue where you left?")
                    color: "#FFFFFF"
                    font.family: titleFont.name
                    font.pixelSize: vpx(22)
                    font.bold: true
                    horizontalAlignment: Text.AlignHCenter
                }

                Text {
                    width: parent.width
                    text: (browserRoot.detailItem && browserRoot.detailItem.title ? browserRoot.detailItem.title : "") + "\n" + tr("Saved position: ") + browserRoot.formatMsTime(browserRoot.pendingResumeMs)
                    color: "#D1D5DB"
                    font.family: titleFont.name
                    font.pixelSize: vpx(14)
                    wrapMode: Text.WordWrap
                    horizontalAlignment: Text.AlignHCenter
                }

                Row {
                    anchors.horizontalCenter: parent.horizontalCenter
                    spacing: vpx(18)

                    Rectangle {
                        width: vpx(150); height: vpx(44); radius: vpx(10)
                        color: browserRoot.resumePromptIdx === 0 ? "#374151" : "#262B36"
                        border.width: browserRoot.resumePromptIdx === 0 ? vpx(3) : 1
                        border.color: browserRoot.resumePromptIdx === 0 ? "#FFFFFF" : "#4B5563"
                        Text { anchors.centerIn: parent; text: tr("No (Start Over)"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: {
                                browserRoot.seekOnReadyMs = 0;
                                browserRoot.resumePromptOpen = false;
                                browserRoot.openFullscreenPlayback(true);
                            }
                        }
                    }

                    Rectangle {
                        width: vpx(150); height: vpx(44); radius: vpx(10)
                        color: "#E50914"
                        border.width: browserRoot.resumePromptIdx === 1 ? vpx(3) : 0
                        border.color: "#FFFFFF"
                        Text { anchors.centerIn: parent; text: tr("Yes, Continue"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: {
                                browserRoot.seekOnReadyMs = browserRoot.pendingResumeMs;
                                browserRoot.resumePromptOpen = false;
                                browserRoot.openFullscreenPlayback(true);
                            }
                        }
                    }
                }
            }
        }
    }

    // Delete Custom Source Confirmation Overlay Window Card (Yes / No)
    Rectangle {
        visible: browserRoot.pendingDeleteSource !== null
        anchors.fill: parent
        color: "#AA000000"
        z: 140

        MouseArea {
            anchors.fill: parent
            onClicked: browserRoot.pendingDeleteSource = null
        }

        Rectangle {
            width: Math.min(parent.width * 0.84, vpx(460))
            height: vpx(230)
            radius: vpx(18)
            color: "#1B1E26"
            border.width: 2
            border.color: "#E50914"
            anchors.centerIn: parent

            MouseArea { anchors.fill: parent }

            Column {
                anchors { fill: parent; margins: vpx(24) }
                spacing: vpx(14)

                Text {
                    width: parent.width
                    text: tr("Delete Source?")
                    color: "#FFFFFF"
                    font.family: titleFont.name
                    font.pixelSize: vpx(22)
                    font.bold: true
                    horizontalAlignment: Text.AlignHCenter
                }

                Text {
                    width: parent.width
                    text: (browserRoot.pendingDeleteSource ? browserRoot.pendingDeleteSource.label : "") + "\n" + tr("This source and its items will be removed from Netflix immediately.")
                    color: "#D1D5DB"
                    font.family: titleFont.name
                    font.pixelSize: vpx(14)
                    wrapMode: Text.WordWrap
                    horizontalAlignment: Text.AlignHCenter
                }

                Row {
                    anchors.horizontalCenter: parent.horizontalCenter
                    spacing: vpx(18)

                    Rectangle {
                        width: vpx(140); height: vpx(44); radius: vpx(10)
                        color: browserRoot.deleteConfirmIdx === 0 ? "#374151" : "#262B36"
                        border.width: browserRoot.deleteConfirmIdx === 0 ? vpx(3) : 1
                        border.color: browserRoot.deleteConfirmIdx === 0 ? "#FFFFFF" : "#4B5563"
                        Text { anchors.centerIn: parent; text: tr("No"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(15); font.bold: true }
                        MouseArea { anchors.fill: parent; onClicked: browserRoot.pendingDeleteSource = null }
                    }

                    Rectangle {
                        width: vpx(140); height: vpx(44); radius: vpx(10)
                        color: "#E50914"
                        border.width: browserRoot.deleteConfirmIdx === 1 ? vpx(3) : 0
                        border.color: "#FFFFFF"
                        Text { anchors.centerIn: parent; text: tr("Yes, Delete"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(15); font.bold: true }
                        MouseArea { anchors.fill: parent; onClicked: browserRoot.confirmDeleteCustomSource() }
                    }
                }
            }
        }
    }

    // Fullscreen Live TV / Live Sports TV Mode with Randomized Channel Zapping, Auto Dead Skip, Top-Left Info & Interactive Controller OSD
    Rectangle {
        visible: browserRoot.liveTvFullscreen
        anchors.fill: parent
        color: browserRoot.aspectMode === 2 ? "#000000" : "#090A0F"
        z: 125

        // Ambient Live TV EPG artwork backdrop with Ken Burns motion while loading/zapping & in ambient border modes
        Item {
            id: liveBackdropWrap
            anchors.fill: parent
            clip: true
            opacity: (!browserRoot.liveChannelReady || browserRoot.liveZapTransition || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 480; easing.type: Easing.OutCubic } }

            Item {
                id: liveKenBurnsLayer
                anchors.fill: parent
                transformOrigin: Item.Center
                property real kbScale: 1.0
                property real kbX: 0
                property real kbY: 0
                scale: kbScale
                x: kbX
                y: kbY

                SequentialAnimation on kbScale {
                    running: browserRoot.liveTvFullscreen && liveBackdropWrap.visible && (!browserRoot.liveChannelReady || browserRoot.liveZapTransition || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 1.0; to: 1.09; duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: 1.09; to: 1.0; duration: 9000; easing.type: Easing.InOutSine }
                }
                SequentialAnimation on kbX {
                    running: browserRoot.liveTvFullscreen && liveBackdropWrap.visible && (!browserRoot.liveChannelReady || browserRoot.liveZapTransition || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 0; to: -vpx(16); duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: -vpx(16); to: 0; duration: 9000; easing.type: Easing.InOutSine }
                }
                SequentialAnimation on kbY {
                    running: browserRoot.liveTvFullscreen && liveBackdropWrap.visible && (!browserRoot.liveChannelReady || browserRoot.liveZapTransition || browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4)
                    loops: Animation.Infinite
                    NumberAnimation { from: 0; to: -vpx(10); duration: 9000; easing.type: Easing.InOutSine }
                    NumberAnimation { from: -vpx(10); to: 0; duration: 9000; easing.type: Easing.InOutSine }
                }

                Image {
                    id: liveAmbientArt
                    anchors.fill: parent
                    source: (browserRoot.liveEpgData && browserRoot.liveEpgData.posterUrl)
                            || (browserRoot.activeLiveChannel && (browserRoot.activeLiveChannel.epgPosterUrl || browserRoot.activeLiveChannel.backdropUrl || browserRoot.activeLiveChannel.logoUrl))
                            || ""
                    fillMode: Image.PreserveAspectCrop
                    smooth: true
                    opacity: browserRoot.liveChannelReady ? 0.85 : 0.9
                    visible: source !== ""
                }
                FastBlur {
                    anchors.fill: parent
                    source: liveAmbientArt
                    visible: liveAmbientArt.source !== ""
                    radius: (browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 16 : 10
                    transparentBorder: false
                }
            }
        }
        // Fade-to-Black merge scrim before Live stream reveals
        Rectangle {
            anchors.fill: parent
            z: 2
            color: "#000000"
            opacity: browserRoot.liveChannelReady ? ((browserRoot.aspectMode === 1 || browserRoot.aspectMode === 3 || browserRoot.aspectMode === 4) ? 0.25 : 1.0) : 0.32
            Behavior on opacity { NumberAnimation { duration: 380; easing.type: Easing.OutCubic } }
        }

        Item {
            id: liveTvVideoHost
            anchors.fill: parent
            z: 6

            Video {
                id: liveTvPlayer
                anchors.fill: parent
                z: 2
                source: browserRoot.activeLiveStream
                fillMode: (browserRoot.aspectMode === 0 || browserRoot.aspectMode === 3) ? VideoOutput.PreserveAspectCrop : VideoOutput.PreserveAspectFit
                autoPlay: true
                muted: false
                volume: 1.0
                visible: browserRoot.activeLiveStream !== ""
                transform: Scale {
                    origin.x: liveTvVideoHost.width / 2
                    origin.y: liveTvVideoHost.height / 2
                    xScale: browserRoot.aspectMode === 1 ? 0.72 : (browserRoot.aspectMode === 3 ? 0.76 : (browserRoot.aspectMode === 4 ? 0.86 : 1.0))
                    yScale: browserRoot.aspectMode === 1 ? 0.72 : (browserRoot.aspectMode === 4 ? 0.78 : 1.0)
                }
                onStatusChanged: {
                    if (status === MediaPlayer.Loaded || status === MediaPlayer.Buffered) {
                        browserRoot.liveChannelReady = true;
                        browserRoot.liveSkipRetries = 0;
                        liveAutoSkipTimer.stop();
                        livePreverifyTimer.restart();
                    } else if (status === MediaPlayer.Stalled) {
                        browserRoot.recordLiveBufferStallAndMaybeStepDown();
                    } else if (status === MediaPlayer.InvalidMedia || status === MediaPlayer.UnknownStatus) {
                        if (status === MediaPlayer.InvalidMedia && browserRoot.liveTvFullscreen) {
                            var seqInv = browserRoot.liveSessionSeq;
                            Qt.callLater(function() {
                                browserRoot.safeAutoSkipLiveChannel(seqInv);
                            });
                        }
                    }
                }
                onErrorChanged: {
                    if (error !== MediaPlayer.NoError && browserRoot.liveTvFullscreen && browserRoot.activeLiveStream !== "") {
                        var seqErr = browserRoot.liveSessionSeq;
                        Qt.callLater(function() {
                            browserRoot.safeAutoSkipLiveChannel(seqErr);
                        });
                    }
                }
                onPlaybackStateChanged: {
                    if (playbackState === MediaPlayer.PlayingState) {
                        browserRoot.liveChannelReady = true;
                        browserRoot.liveSkipRetries = 0;
                        liveAutoSkipTimer.stop();
                        livePreverifyTimer.restart();
                    }
                }
                onPositionChanged: {
                    if ((position || 0) > 0 && !browserRoot.liveChannelReady) {
                        browserRoot.liveChannelReady = true;
                        browserRoot.liveSkipRetries = 0;
                        liveAutoSkipTimer.stop();
                        livePreverifyTimer.restart();
                    }
                }
            }
        }

        // Live TV Aspect Ratio Frame & Hairlines Overlay (Only visible once Live channel renders)
        Item {
            visible: browserRoot.liveTvFullscreen && browserRoot.liveChannelReady && (browserRoot.aspectMode === 1 || browserRoot.aspectMode === 4)
            anchors.centerIn: parent
            z: 8
            readonly property int h16Live: Math.max(2, Math.round(Math.min(parent.height * 0.72, parent.width * 9 / 16)))
            width: Math.max(2, browserRoot.aspectMode === 1 ? Math.min(parent.width, Math.round(h16Live * 16 / 9)) : Math.round(parent.width * 0.86))
            height: Math.max(2, browserRoot.aspectMode === 1 ? h16Live : Math.round(parent.height * 0.78))
            Rectangle {
                visible: browserRoot.aspectMode === 4
                anchors.fill: parent
                color: "transparent"
                border.width: vpx(2)
                border.color: "#44FFFFFF"
            }
            Rectangle {
                visible: browserRoot.aspectMode === 1
                anchors { top: parent.top; left: parent.left; right: parent.right }
                height: 1; color: "#33FFFFFF"
            }
            Rectangle {
                visible: browserRoot.aspectMode === 1
                anchors { bottom: parent.bottom; left: parent.left; right: parent.right }
                height: 1; color: "#33FFFFFF"
            }
        }

        // Painting Frame Bottom-Left Channel Logo Overlay (aspectMode === 4)
        Item {
            visible: browserRoot.liveTvFullscreen && browserRoot.aspectMode === 4 && browserRoot.liveChannelReady
            anchors { left: parent.left; bottom: parent.bottom; leftMargin: vpx(36); bottomMargin: browserRoot.liveControlsVisible ? vpx(100) : vpx(18) }
            Behavior on anchors.bottomMargin { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }
            width: vpx(260); height: vpx(44); z: 19
            Image {
                id: livePaintLogo
                visible: source !== "" && status === Image.Ready
                source: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.logoUrl) || ""
                anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                width: vpx(200); height: vpx(40)
                fillMode: Image.PreserveAspectFit; horizontalAlignment: Image.AlignLeft; smooth: true
            }
            Text {
                visible: livePaintLogo.status !== Image.Ready
                anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                width: vpx(250)
                text: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.title) || ""
                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(18); font.bold: true; elide: Text.ElideRight
            }
        }

        // Fast Frosted Glass Channel Zapping Scrim + Standby Logo/Program Backdrop
        Rectangle {
            anchors.fill: parent
            z: 10
            color: "#380A0D14"
            opacity: (!browserRoot.liveChannelReady || browserRoot.liveZapTransition) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }

            Column {
                anchors.centerIn: parent
                width: Math.min(parent.width * 0.7, vpx(540))
                spacing: vpx(12)
                Image {
                    id: liveStandbyLogo
                    anchors.horizontalCenter: parent.horizontalCenter
                    source: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.logoUrl) || ""
                    width: vpx(240); height: vpx(84)
                    fillMode: Image.PreserveAspectFit; smooth: true
                    visible: source !== "" && status === Image.Ready
                }
                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignHCenter
                    visible: (browserRoot.liveEpgData && browserRoot.liveEpgData.title && browserRoot.liveEpgData.title !== "") || false
                    text: (browserRoot.liveEpgData && browserRoot.liveEpgData.title) || ""
                    color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(22); font.bold: true; elide: Text.ElideRight
                }
            }
        }

        MouseArea {
            anchors.fill: parent
            z: 12
            onClicked: {
                if (browserRoot.liveControlsVisible) browserRoot.liveControlsVisible = false;
                else browserRoot.bumpLiveOsd();
            }
        }

        // Live TV Channel Info Banner — TOP LEFT (movies/series stay bottom-left)
        Column {
            anchors { left: parent.left; top: parent.top; leftMargin: vpx(40); topMargin: vpx(26) }
            width: parent.width * 0.64
            spacing: vpx(6)
            z: 20
            opacity: (browserRoot.liveBannerVisible || !browserRoot.liveChannelReady || browserRoot.liveZapTransition) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }

            Row {
                spacing: vpx(10)
                Rectangle {
                    height: vpx(22); width: liveTypeTxt.implicitWidth + vpx(16); radius: vpx(5)
                    color: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.isPpvEvent) ? "#D97706" : ((browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.isLiveSport) ? "#E50914" : "#059669")
                    Text {
                        id: liveTypeTxt; anchors.centerIn: parent
                        text: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.isPpvEvent) ? "PPV EVENT" : ((browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.isLiveSport) ? "LIVE SPORTS" : "LIVE TV")
                        color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(11); font.bold: true
                    }
                }
                Rectangle {
                    property bool favActive: browserRoot.activeLiveChannel ? browserRoot.isLiveChannelFavorite(browserRoot.activeLiveChannel.id) : false
                    height: vpx(22); width: liveFavPillTxt.implicitWidth + vpx(14); radius: vpx(5)
                    color: favActive ? "#E50914" : "#33FFFFFF"
                    Text {
                        id: liveFavPillTxt; anchors.centerIn: parent
                        text: parent.favActive ? "♥ Favorited" : "♥ Favorite"
                        color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(11); font.bold: true
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: browserRoot.toggleLiveChannelFavorite(browserRoot.activeLiveChannel)
                    }
                }
                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    text: tr("Left / Right Channel  ·  Up/Down Controls  ·  B Back")
                    color: "#D1D5DB"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                }
            }

            Image {
                id: liveBannerLogo
                source: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.logoUrl) || ""
                height: vpx(54)
                width: vpx(240)
                fillMode: Image.PreserveAspectFit
                horizontalAlignment: Image.AlignLeft
                smooth: true
                visible: source !== "" && status === Image.Ready
            }

            Text {
                width: parent.width
                visible: liveBannerLogo.status !== Image.Ready
                text: (browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.title) || ""
                color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(36); font.bold: true
                elide: Text.ElideRight; maximumLineCount: 2; wrapMode: Text.WordWrap
            }
            Text {
                width: parent.width
                visible: (browserRoot.liveEpgData && browserRoot.liveEpgData.title && browserRoot.liveEpgData.title !== "") || false
                text: "Now Playing: " + ((browserRoot.liveEpgData && browserRoot.liveEpgData.title) || "") + ((browserRoot.liveEpgData && browserRoot.liveEpgData.timeRange) ? (" (" + browserRoot.liveEpgData.timeRange + ")") : "")
                color: "#F9FAFB"; font.family: titleFont.name; font.pixelSize: vpx(17); font.bold: true
                elide: Text.ElideRight
            }
            Text {
                width: parent.width
                text: (browserRoot.liveEpgData && browserRoot.liveEpgData.description && browserRoot.liveEpgData.description !== "")
                      ? browserRoot.liveEpgData.description
                      : ((browserRoot.activeLiveChannel && browserRoot.activeLiveChannel.subtitle) || "")
                color: "#E5E7EB"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                elide: Text.ElideRight; maximumLineCount: 2; wrapMode: Text.WordWrap
            }
        }

        // Interactive Live TV Bottom Controller OSD Bar (Toggle with Up/Down or A/Rectangle)
        Rectangle {
            id: liveTvOsdBar
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: vpx(26) }
            height: vpx(58)
            width: liveOsdRow.implicitWidth + vpx(30)
            radius: vpx(14)
            color: "#EB181920"
            border.width: 1
            border.color: "#44FFFFFF"
            z: 30
            opacity: browserRoot.liveControlsVisible ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }

            Row {
                id: liveOsdRow
                anchors.centerIn: parent
                spacing: vpx(10)

                Rectangle {
                    width: vpx(110); height: vpx(40); radius: vpx(9)
                    color: browserRoot.liveControlIdx === 0 ? "#E50914" : "#272A34"
                    border.width: browserRoot.liveControlIdx === 0 ? vpx(2) : 1
                    border.color: browserRoot.liveControlIdx === 0 ? "#FFFFFF" : "#3F4352"
                    Text { anchors.centerIn: parent; text: "< " + tr("Prev"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                    MouseArea { anchors.fill: parent; onClicked: { browserRoot.liveControlIdx = 0; browserRoot.stepLiveChannel(-1, false); browserRoot.bumpLiveOsd(); } }
                }
                Rectangle {
                    width: vpx(142); height: vpx(40); radius: vpx(9)
                    color: browserRoot.liveControlIdx === 1 ? "#059669" : "#272A34"
                    border.width: browserRoot.liveControlIdx === 1 ? vpx(2) : 1
                    border.color: browserRoot.liveControlIdx === 1 ? "#FFFFFF" : "#3F4352"
                    Text { anchors.centerIn: parent; text: tr("Next Channel") + " >"; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                    MouseArea { anchors.fill: parent; onClicked: { browserRoot.liveControlIdx = 1; browserRoot.stepLiveChannel(1, false); browserRoot.bumpLiveOsd(); } }
                }
                Rectangle {
                    property bool isFavL: browserRoot.activeLiveChannel ? browserRoot.isLiveChannelFavorite(browserRoot.activeLiveChannel.id) : false
                    width: vpx(116); height: vpx(40); radius: vpx(9)
                    color: isFavL ? "#D97706" : (browserRoot.liveControlIdx === 2 ? "#E50914" : "#272A34")
                    border.width: browserRoot.liveControlIdx === 2 ? vpx(2) : 1
                    border.color: browserRoot.liveControlIdx === 2 ? "#FFFFFF" : "#3F4352"
                    Text { anchors.centerIn: parent; text: parent.isFavL ? "♥ " + tr("Saved") : "♥ " + tr("Favorite"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                    MouseArea { anchors.fill: parent; onClicked: { browserRoot.liveControlIdx = 2; browserRoot.toggleLiveChannelFavorite(browserRoot.activeLiveChannel); browserRoot.bumpLiveOsd(); } }
                }
                Rectangle {
                    width: vpx(108); height: vpx(40); radius: vpx(9)
                    color: browserRoot.liveControlIdx === 3 ? "#E50914" : "#272A34"
                    border.width: browserRoot.liveControlIdx === 3 ? vpx(2) : 1
                    border.color: browserRoot.liveControlIdx === 3 ? "#FFFFFF" : "#3F4352"
                    Row {
                        anchors.centerIn: parent; spacing: vpx(7)
                        Rectangle {
                            anchors.verticalCenter: parent.verticalCenter
                            width: browserRoot.aspectMode === 3 ? vpx(15) : (browserRoot.aspectMode === 0 ? vpx(20) : vpx(18))
                            height: browserRoot.aspectMode === 3 ? vpx(15) : (browserRoot.aspectMode === 1 ? vpx(11) : (browserRoot.aspectMode === 0 ? vpx(14) : vpx(13)))
                            radius: vpx(2)
                            color: browserRoot.aspectMode === 0 ? "#55FFFFFF" : "transparent"
                            border.width: vpx(2); border.color: "#FFFFFF"
                            Rectangle {
                                visible: browserRoot.aspectMode === 4
                                anchors.centerIn: parent; width: vpx(8); height: vpx(5); color: "#FFFFFF"
                            }
                        }
                        Text { anchors.verticalCenter: parent.verticalCenter; text: tr("View"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                    }
                    MouseArea { anchors.fill: parent; onClicked: { browserRoot.liveControlIdx = 3; browserRoot.cycleAspectMode(); } }
                }
            }
        }

        Image {
            source: "../assets/images/paradise-tv-logo.png"
            height: vpx(108)
            fillMode: Image.PreserveAspectFit
            smooth: true
            z: 20
            anchors {
                right: parent.right; bottom: parent.bottom; rightMargin: vpx(40)
                bottomMargin: browserRoot.liveControlsVisible ? vpx(100) : vpx(32)
            }
            Behavior on anchors.bottomMargin { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }
        }
    }
}
