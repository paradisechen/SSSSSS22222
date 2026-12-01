// skylineOS 2 — InfoScreen.qml (Nintendo Online & News: Image-Rich Feeds, 4-Way Navigation, Reliable Exit & Non-Colliding Footer)
import QtQuick 2.12
import QtMultimedia 5.9
import QtGraphicalEffects 1.0

FocusScope {
    id: infoRoot
    anchors.fill: parent

    property string sectionMode: "nso" // "nso" = Nintendo Online, "news" = News
    property int catIndex: 0
    property string focusZone: "grid" // "tv" | "cats" | "grid" | "reader"
    property int selectedIndex: 0
    property int gridColumns: 2
    property bool isLoading: false
    property string fetchError: ""

    // Fullscreen Article Reader & News TV State
    property bool readerOpen: false
    property var activeArticle: ({})
    property string readerFullBody: ""
    property string readerFullImage: ""
    property string readerDisplayImage: "../assets/images/news_fallback.jpg"
    property int readerImgRetry: 0
    property bool readerFetching: false
    property real readerFontScale: 1.5
    property string readerVideoUrl: ""
    property bool videoFullscreen: false
    property bool tvMode: false
    property int tvIndex: 0
    property string activeVideoStreamUrl: ""
    property string activeVideoTitle: ""
    property string activeVideoSource: ""
    property bool videoLoading: false
    property var webVideoObj: null

    property bool isDarkPage: (settings.appearanceMode === "Dark") || (settings.appearanceMode === "Auto" && settings.darkMode === "Yes")
    property color pageBg: isDarkPage ? "#16181D" : "#EFEFEF"
    property color cardBg: isDarkPage ? "#23262F" : "#FFFFFF"
    property color pillBg: isDarkPage ? "#2B2F3A" : "#E5E7EB"
    property color textMain: isDarkPage ? "#F3F4F6" : "#181B20"
    property color textMuted: isDarkPage ? "#B0B7C3" : "#4B5563"
    property color dividerColor: isDarkPage ? "#323642" : "#D1D5DB"

    property string locationCountry: "Puerto Rico"
    property var newsPresets: ["Puerto Rico", "United States", "Mexico", "Spain", "Dominican Republic", "Japan", "United Kingdom"]

    function loadSavedLocationCountry() {
        if (typeof api !== "undefined" && api.memory && api.memory.has("NEWS_LOCATION_COUNTRY")) {
            var savedC = String(api.memory.get("NEWS_LOCATION_COUNTRY") || "").trim();
            if (savedC !== "") locationCountry = savedC;
        }
    }

    function buildLocationUrls(countryName) {
        var c = String(countryName || "Puerto Rico").trim() || "Puerto Rico";
        if (c.toLowerCase() === "puerto rico") {
            return [
                "https://www.metro.pr/arc/outboundfeeds/rss/?outputType=xml",
                "https://www.primerahora.com/arc/outboundfeeds/rss/?outputType=xml",
                "https://www.noticel.com/feed/",
                "https://www.elnuevodia.com/arc/outboundfeeds/rss/category/noticias/locales/?outputType=xml"
            ];
        }
        return [
            "https://www.bing.com/news/search?q=" + encodeURIComponent(c + " noticias locales") + "&format=rss",
            "https://news.google.com/rss/search?q=" + encodeURIComponent(c + " noticias") + "&hl=es-419&gl=US&ceid=US:es-419",
            "https://www.bing.com/news/search?q=" + encodeURIComponent(c + " news") + "&format=rss"
        ];
    }

    function buildNewsCategories() {
        return [
            { id: "latest", label: "Latest News", color: "#E60012", urls: [
                "https://feeds.bbci.co.uk/news/world/rss.xml",
                "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362"
            ]},
            { id: "location", label: locationCountry, color: "#0284C7", urls: buildLocationUrls(locationCountry) },
            { id: "politics", label: "Politics", color: "#DC2626", urls: [
                "https://feeds.bbci.co.uk/news/politics/rss.xml",
                "https://news.google.com/rss/headlines/section/topic/POLITICS?hl=en-US&gl=US&ceid=US:en"
            ]},
            { id: "economy", label: "Economy", color: "#059669", urls: [
                "https://feeds.bbci.co.uk/news/business/rss.xml",
                "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"
            ]},
            { id: "tech", label: "Tech", color: "#7C3AED", urls: [
                "https://www.theverge.com/rss/index.xml",
                "https://feeds.arstechnica.com/arstechnica/index"
            ]},
            { id: "entertainment", label: "Entertainment", color: "#DB2777", urls: [
                "https://variety.com/feed/",
                "https://ew.com/feed/",
                "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml"
            ]},
            { id: "sports", label: "Sports", color: "#EA580C", urls: [
                "https://feeds.bbci.co.uk/sport/rss.xml",
                "https://www.skysports.com/rss/12040",
                "https://www.cbssports.com/rss/headlines/",
                "https://sports.yahoo.com/rss/"
            ]},
            { id: "xcom", label: "X.com", color: "#1F2937", urls: [
                "https://news.google.com/rss/search?q=site:x.com+breaking+news&hl=en-US&gl=US&ceid=US:en",
                "https://news.google.com/rss/search?q=site:x.com+trending+tech&hl=en-US&gl=US&ceid=US:en"
            ]}
        ];
    }

    // Nintendo Online Categories (Photo-rich Nintendo outlets + Official Nintendo YouTube videos)
    property var nsoCategories: [
        { id: "nintendo", label: "Nintendo", color: "#E60012", urls: [
            "https://www.nintendolife.com/feeds/latest",
            "https://www.youtube.com/feeds/videos.xml?channel_id=UCGIY_O-8vW4rfX98KlMkvRg",
            "https://nintendoeverything.com/feed/"
        ]},
        { id: "action", label: "Action", color: "#EA580C", urls: [
            "https://www.gematsu.com/feed",
            "https://www.eurogamer.net/feed",
            "https://www.nintendolife.com/feeds/news"
        ]},
        { id: "rpg", label: "RPG", color: "#7C3AED", urls: [
            "https://www.nintendolife.com/feeds/latest",
            "https://www.gematsu.com/feed",
            "https://www.eurogamer.net/feed"
        ]},
        { id: "adventure", label: "Adventure", color: "#0D9488", urls: [
            "https://www.nintendolife.com/feeds/reviews",
            "https://www.eurogamer.net/feed",
            "https://www.gematsu.com/feed"
        ]},
        { id: "indie", label: "Indie", color: "#2563EB", urls: [
            "https://www.nintendolife.com/feeds/news",
            "https://www.rockpapershotgun.com/feed"
        ]},
        { id: "multiplayer", label: "Multiplayer", color: "#DB2777", urls: [
            "https://www.gamespot.com/feeds/news/",
            "https://nintendoeverything.com/feed/",
            "https://www.nintendolife.com/feeds/latest"
        ]}
    ]

    property var newsCategories: buildNewsCategories()
    property var activeCategories: sectionMode === "nso" ? nsoCategories : newsCategories
    property var nsoFallbackCovers: [
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg"
    ]
    property var newsFallbackCovers: [
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg",
        "../assets/images/news_fallback.jpg"
    ]
    property var nsoCuratedFallback: [
        { title: "Nintendo Switch 2 Hardware & Feature Showcase", desc: "Explore Joy-Con 2 magnetic rails, GameChat audio, and 120Hz HDR display.", link: "https://www.nintendo.com/us/gaming-systems/switch-2/", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Nintendo Online", date: "Featured", catColor: "#E60012" },
        { title: "Mario Kart World & Nintendo Classics Catalog", desc: "Race online with GameChat and play GameCube, N64, SNES, and GBA classics.", link: "https://www.nintendolife.com/feeds/latest", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Nintendo Online", date: "Latest", catColor: "#EA580C" },
        { title: "The Legend of Zelda: Tears of the Kingdom Edition", desc: "Upgraded resolution, instant loading, and expanded cloud saves for members.", link: "https://www.nintendolife.com/feeds/news", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Nintendo Online", date: "Highlight", catColor: "#0D9488" },
        { title: "Metroid Prime & First-Party Action Lineup", desc: "Upcoming action adventures, co-op raids, and indie showcases on eShop.", link: "https://www.gematsu.com/feed", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Nintendo Online", date: "Update", catColor: "#7C3AED" }
    ]
    property var newsCuratedFallback: [
        { title: "Global Economy, Trade & Breaking World Headlines", desc: "Live coverage of global trade policy, tariffs, financial markets, and international diplomacy.", link: "https://feeds.bbci.co.uk/news/world/rss.xml", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "World News", date: "Live", catColor: "#E60012" },
        { title: "Technology, Consumer Hardware & Science Briefing", desc: "Latest reporting on consumer electronics, semiconductor manufacturing, and scientific breakthroughs.", link: "https://www.theverge.com/rss/index.xml", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Tech News", date: "Latest", catColor: "#7C3AED" },
        { title: "Entertainment, Cinema & Culture Highlights", desc: "Major film premieres, box office trends, music releases, and festival coverage from global outlets.", link: "https://variety.com/feed/", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Entertainment", date: "Featured", catColor: "#DB2777" },
        { title: "Regional & Local Bulletins", desc: "Use Y to set your preferred country or region for tailored local RSS headlines.", link: "https://www.bing.com/news/search?q=world+news&format=rss", image: "../assets/images/news_fallback.jpg", fallbackImage: "../assets/images/news_fallback.jpg", hasRealImage: false, hasVideo: false, videoUrl: "", source: "Headlines", date: "Today", catColor: "#0284C7" }
    ]

    ListModel { id: feedModel }
    ListModel { id: readerBlocksModel }

    function infoHaptic(kind) {
        if (typeof triggerHaptic === "function") triggerHaptic(kind || "toggle");
        if (typeof markUserActivity === "function") markUserActivity();
    }

    function openSection(modeStr) {
        infoHaptic("section");
        loadSavedLocationCountry();
        newsCategories = buildNewsCategories();
        sectionMode = (modeStr === "news") ? "news" : "nso";
        readerOpen = false;
        videoFullscreen = false;
        tvMode = false;
        catIndex = 0;
        focusZone = "grid";
        selectedIndex = 0;
        loadCategory(0, false);
        infoRoot.forceActiveFocus();
        Qt.callLater(function() { infoRoot.forceActiveFocus(); });
    }

    function openLocationPicker() {
        if (sectionMode !== "news") return;
        openSwitchKeyboard(tr("Country / Location News"), infoRoot.locationCountry, false, 60, function(val) {
            var cleanC = String(val || "").trim();
            if (cleanC !== "") {
                infoRoot.locationCountry = cleanC;
                if (typeof api !== "undefined" && api.memory) {
                    api.memory.set("NEWS_LOCATION_COUNTRY", cleanC);
                }
                infoRoot.newsCategories = infoRoot.buildNewsCategories();
                infoRoot.loadCategory(1, true);
            }
            infoRoot.forceActiveFocus();
        }, function() {
            infoRoot.forceActiveFocus();
        });
    }

    function decodeEntities(str) {
        if (!str) return "";
        return String(str)
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, "\"")
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&nbsp;/g, " ")
            .replace(/&#(\d+);/g, function(_, n) { return String.fromCharCode(parseInt(n, 10)); });
    }

    function cleanHtml(html) {
        // CRITICAL: unwrap CDATA BEFORE stripping HTML tags so <![CDATA[Title]]> is preserved!
        var unwrapped = String(html || "")
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
        return decodeEntities(unwrapped
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " "))
            .replace(/\s+/g, " ")
            .replace(/\s+([.,!?;:)\]\u2019\u201d])/g, "$1")
            .replace(/([(\[\u2018\u201c])\s+/g, "$1")
            .trim();
    }

    function isVideoAssetUrl(url) {
        var u = String(url || "").toLowerCase();
        return /youtube\.com|youtu\.be|vimeo\.com|\.mp4|\.webm|\.m3u8|\.swf/.test(u);
    }

    function toQtImageUrl(rawUrl) {
        var u = decodeEntities(String(rawUrl || "").trim());
        if (u.indexOf("//") === 0) u = "https:" + u;
        if (u.indexOf("http://") !== 0 && u.indexOf("https://") !== 0) return "";
        if (u.indexOf("assets.nintendo.com/image/upload/") !== -1) {
            return u.replace(/\/f_auto\b/gi, "/f_jpg");
        }
        if (u.indexOf("i.ytimg.com/") !== -1 || u.indexOf("wsrv.nl") !== -1) {
            return u;
        }
        if (u.indexOf("auto=webp") !== -1) {
            u = u.replace(/([?&])auto=webp(&|$)/gi, "$1").replace(/[?&]$/, "");
            if (u.indexOf("format=") === -1) u += (u.indexOf("?") >= 0 ? "&" : "?") + "format=jpg";
        }
        if (u.indexOf("format=webp") !== -1) {
            u = u.replace(/format=webp/gi, "format=jpg");
        }
        // Android Qt 5.12 frequently rejects Cloudflare/CDN WebP-negotiated assets & TLS 1.3-only hosts.
        // Route article images cleanly through wsrv.nl baseline JPEG conversion just like NewsGridView.tsx.
        return "https://wsrv.nl/?url=" + encodeURIComponent(u) + "&output=jpg&w=960&q=88&n=-1";
    }

    function normalizeImageUrl(raw) {
        var u = decodeEntities(String(raw || "").trim());
        if (u.indexOf("//") === 0) u = "https:" + u;
        if (u.indexOf("http://") !== 0 && u.indexOf("https://") !== 0) return "";
        if (/spacer|1x1|pixel\.gif|doubleclick|blank\.png|favicon|\/site\/icon\/|site-icon|cropped-|apple-touch-icon|default-image|placeholder|wp-content\/themes|masthead|[-_]logo\b|\/logo[-_.\/]|-150x150|128x128\.png|gravatar|emoji|badge/i.test(u)) return "";
        if (isVideoAssetUrl(u)) return "";
        return toQtImageUrl(u);
    }

    function shortNsoCardDesc(txt, isNso) {
        var clean = String(txt || "").replace(/Read the full article on [^\s]+/gi, "").replace(/The post .* appeared first on .*/gi, "").replace(/\s+/g, " ").trim();
        if (!isNso) return clean;
        if (clean.length <= 72) return clean;
        var cut = clean.slice(0, 72);
        var sp = cut.lastIndexOf(" ");
        return (sp > 36 ? cut.slice(0, sp) : cut) + "...";
    }

    function extractYouTubeId(text) {
        if (!text) return "";
        var ytTag = String(text).match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/i);
        if (ytTag && ytTag[1]) return ytTag[1];
        var ytEmbed = String(text).match(/youtube\.com\/(?:embed\/|watch\?v=|shorts\/)([A-Za-z0-9_-]{11})/i)
                   || String(text).match(/youtu\.be\/([A-Za-z0-9_-]{11})/i);
        return (ytEmbed && ytEmbed[1]) ? ytEmbed[1] : "";
    }

    function extractXmlTag(block, tag) {
        var re = new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i");
        var m = block.match(re);
        return m ? m[1] : "";
    }

    function extractImage(block, rawHtml) {
        var patterns = [
            /<News:Image>([^<]+)<\/News:Image>/i,
            /<media:thumbnail[^>]+url=["']([^"']+)["']/i,
            /<enclosure[^>]+type=["']image\/[^"']+["'][^>]+url=["']([^"']+)["']/i,
            /<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\/[^"']+["']/i,
            /<itunes:image[^>]+href=["']([^"']+)["']/i,
            /<media:content[^>]+url=["']([^"']+)["']/i,
            /<enclosure[^>]+url=["']([^"']+)["']/i,
            /<img[^>]+data-lazy-src=["']([^"']+)["']/i,
            /<img[^>]+data-src=["']([^"']+)["']/i,
            /<img[^>]+src=["']([^"']+)["']/i
        ];
        var sources = [block || "", rawHtml || ""];
        for (var s = 0; s < sources.length; s++) {
            var src = sources[s];
            for (var p = 0; p < patterns.length; p++) {
                var re = new RegExp(patterns[p].source, "gi");
                var m;
                while ((m = re.exec(src)) !== null) {
                    if (m[1]) {
                        var norm = normalizeImageUrl(m[1]);
                        if (norm !== "") return norm;
                    }
                }
            }
        }
        var ytId = extractYouTubeId((block || "") + " " + (rawHtml || ""));
        if (ytId !== "") return "https://i.ytimg.com/vi/" + ytId + "/hqdefault.jpg";
        return "";
    }

    function parseFeedXml(xmlText, sourceLabel, catColor) {
        var out = [];
        var itemRe = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
        var match;
        var fallPool = (sectionMode === "nso") ? nsoFallbackCovers : newsFallbackCovers;
        while ((match = itemRe.exec(xmlText)) !== null && out.length < 18) {
            var blk = match[0];
            var title = cleanHtml(extractXmlTag(blk, "title"));
            if (!title) continue;
            var link = "";
            var lm = blk.match(/<link[^>]+href=["']([^"']+)["']/i);
            if (lm && lm[1]) link = decodeEntities(lm[1].trim());
            else link = decodeEntities(extractXmlTag(blk, "link")).replace(/<[^>]+>/g, "").trim();

            var rawContent = extractXmlTag(blk, "content:encoded") || extractXmlTag(blk, "media:description") || extractXmlTag(blk, "content") || extractXmlTag(blk, "description") || extractXmlTag(blk, "summary");
            var descText = cleanHtml(rawContent);
            if (/full coverage available|view full coverage/i.test(descText)) {
                descText = title;
            }
            var imgUrl = extractImage(blk, rawContent);
            var hasReal = (imgUrl !== "");
            var fallImg = fallPool[out.length % fallPool.length];
            var ytVidId = extractYouTubeId(blk + " " + rawContent);
            var mp4Match = (blk + " " + rawContent).match(/https?:\/\/[^\s"'<>]+\.(?:mp4|webm|m3u8)(?:\?[^\s"'<>]*)?/i);
            var vidUrl = ytVidId !== "" ? ("yt:" + ytVidId + "|" + title) : (mp4Match ? decodeEntities(mp4Match[0]) : "");
            var pubRaw = cleanHtml(extractXmlTag(blk, "pubDate") || extractXmlTag(blk, "published") || extractXmlTag(blk, "updated"));
            var dateStr = pubRaw ? pubRaw.slice(0, 16) : "Latest";

            out.push({
                title: title,
                desc: descText !== "" ? descText : title,
                link: link,
                image: hasReal ? imgUrl : fallImg,
                fallbackImage: fallImg,
                hasRealImage: hasReal,
                hasVideo: vidUrl !== "",
                videoUrl: vidUrl,
                source: sourceLabel,
                date: dateStr,
                catColor: catColor
            });
        }
        return out;
    }

    function parseRedditJson(jsonText, sourceLabel, catColor) {
        var out = [];
        try {
            var parsed = JSON.parse(jsonText);
            var children = (parsed && parsed.data && parsed.data.children) ? parsed.data.children : [];
            var fallPool = (sectionMode === "nso") ? nsoFallbackCovers : newsFallbackCovers;
            for (var i = 0; i < children.length && out.length < 18; i++) {
                var d = children[i] ? children[i].data : null;
                if (!d || !d.title) continue;
                var img = "";
                if (d.preview && d.preview.images && d.preview.images[0] && d.preview.images[0].source && d.preview.images[0].source.url) {
                    img = normalizeImageUrl(d.preview.images[0].source.url);
                }
                if (!img && d.thumbnail && String(d.thumbnail).indexOf("http") === 0) {
                    img = normalizeImageUrl(d.thumbnail);
                }
                if (img === "" && !d.is_video) continue;
                var body = d.selftext ? cleanHtml(d.selftext) : "";
                if (body === "" && !d.is_video) continue;
                var link = d.permalink ? ("https://www.reddit.com" + d.permalink) : (d.url || "https://www.reddit.com/r/PuertoRico/");
                var fallImg = fallPool[out.length % fallPool.length];
                out.push({
                    title: cleanHtml(d.title),
                    desc: body !== "" ? body : cleanHtml(d.title),
                    link: link,
                    image: img !== "" ? img : fallImg,
                    fallbackImage: fallImg,
                    hasRealImage: img !== "",
                    hasVideo: !!d.is_video,
                    videoUrl: d.is_video && d.url ? String(d.url) : "",
                    source: sourceLabel,
                    date: "Hot",
                    catColor: catColor
                });
            }
        } catch (e) {}
        return out;
    }

    function extractArticleHtmlPhoto(htmlTxt) {
        if (!htmlTxt) return "";
        var patterns = [
            /<meta[^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image:src|twitter:image)["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image:src|twitter:image)["']/i,
            /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
            /"image"\s*:\s*\[\s*"([^"]+)"/i,
            /"image"\s*:\s*"([^"]+)"/i,
            /<img[^>]+class=["'][^"']*(?:hero|featured|cover|wp-post|attachment-)[^"']*["'][^>]+(?:data-src|src)=["']([^"']+)["']/i,
            /<article[\s\S]{0,1800}?<img[^>]+(?:data-src|src)=["']([^"']+)["']/i
        ];
        for (var i = 0; i < patterns.length; i++) {
            var m = htmlTxt.match(patterns[i]);
            if (m && m[1]) {
                var norm = normalizeImageUrl(m[1]);
                if (norm !== "") return norm;
            }
        }
        return "";
    }

    function prefetchMissingImages(catId) {
        var maxHydrate = Math.min(16, feedModel.count);
        for (var i = 0; i < maxHydrate; i++) {
            var item = feedModel.get(i);
            if (!item || item.hasRealImage || !item.link || item.link.indexOf("http") !== 0) continue;
            (function(rowIdx, targetUrl, expectedCat) {
                xhrGetWithTimeout(targetUrl, "text/html,application/xhtml+xml", 4500, function(ok, st, htmlTxt) {
                    var curCatObj = infoRoot.activeCategories[infoRoot.catIndex];
                    if (!curCatObj || curCatObj.id !== expectedCat) return;
                    if (ok && htmlTxt && rowIdx < feedModel.count) {
                        var norm = infoRoot.extractArticleHtmlPhoto(htmlTxt);
                        if (norm !== "") {
                            feedModel.setProperty(rowIdx, "image", norm);
                            feedModel.setProperty(rowIdx, "hasRealImage", true);
                        }
                    }
                });
            })(i, item.link, catId);
        }
    }

    function readFeedCache(cacheKey) {
        if (typeof api === "undefined" || !api.memory || !api.memory.has(cacheKey)) return null;
        try {
            var obj = JSON.parse(String(api.memory.get(cacheKey)));
            if (obj && obj.ts && (Date.now() - obj.ts) < 600000 && Array.isArray(obj.items)) {
                return obj.items;
            }
        } catch (e) {}
        return null;
    }

    function writeFeedCache(cacheKey, itemsArr) {
        if (typeof api === "undefined" || !api.memory || !itemsArr || itemsArr.length === 0) return;
        try {
            api.memory.set(cacheKey, JSON.stringify({ ts: Date.now(), items: itemsArr }));
            if (sectionMode === "news" && (catIndex === 0 || !api.memory.has("SLEEP_TOP_NEWS_CACHE"))) {
                api.memory.set("SLEEP_TOP_NEWS_CACHE", JSON.stringify({ ts: Date.now(), items: itemsArr.slice(0, 3) }));
            }
        } catch (e) {}
    }

    function applyFallbackFeed(catObj) {
        var base = (sectionMode === "nso") ? nsoCuratedFallback : newsCuratedFallback;
        feedModel.clear();
        for (var i = 0; i < base.length; i++) {
            var it = base[i];
            feedModel.append({
                title: it.title,
                desc: it.desc,
                link: it.link,
                image: it.image,
                fallbackImage: it.fallbackImage || "../assets/images/news_fallback.jpg",
                hasRealImage: !!it.hasRealImage,
                hasVideo: !!it.hasVideo,
                videoUrl: it.videoUrl || "",
                source: catObj ? catObj.label : it.source,
                date: it.date,
                catColor: catObj ? catObj.color : it.catColor
            });
        }
        selectedIndex = 0;
    }

    function xhrGetWithTimeout(url, acceptHdr, timeoutMs, onDone) {
        var xhr = new XMLHttpRequest();
        var settled = false;
        var timer = Qt.createQmlObject('import QtQuick 2.12; Timer { interval: ' + (timeoutMs || 4200) + '; repeat: false; running: true }', infoRoot, "xhrTimeout_" + Math.floor(Math.random() * 100000));
        function finish(ok, status, text) {
            if (settled) return;
            settled = true;
            if (timer) { try { timer.stop(); timer.destroy(); } catch (e) {} }
            onDone(ok, status, text);
        }
        if (timer) {
            timer.triggered.connect(function() {
                if (!settled) {
                    try { xhr.abort(); } catch (e) {}
                    finish(false, 0, "");
                }
            });
        }
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== XMLHttpRequest.DONE || settled) return;
            finish(xhr.status >= 200 && xhr.status < 400 && !!xhr.responseText, xhr.status, xhr.responseText || "");
        };
        xhr.onerror = function() { finish(false, 0, ""); };
        xhr.open("GET", url);
        try { xhr.setRequestHeader("Accept", acceptHdr || "*/*"); } catch (eH) {}
        xhr.send();
    }

    function fetchFromUrls(urls, idx, catObj, feedCacheKey, accumulated) {
        var acc = accumulated || [];
        if (idx >= urls.length || acc.length >= 16) {
            isLoading = false;
            if (acc.length > 0) {
                writeFeedCache(feedCacheKey, acc);
                feedModel.clear();
                for (var j = 0; j < acc.length; j++) feedModel.append(acc[j]);
                selectedIndex = 0;
                prefetchMissingImages(catObj.id);
            } else if (feedModel.count === 0) {
                applyFallbackFeed(catObj);
            }
            fetchError = "";
            return;
        }
        var url = urls[idx];
        var expectedMode = sectionMode;
        var expectedCatIdx = catIndex;
        xhrGetWithTimeout(url, "application/json, application/rss+xml, application/atom+xml, application/xml, text/xml, */*", 4200, function(ok, status, responseText) {
            if (infoRoot.sectionMode !== expectedMode || infoRoot.catIndex !== expectedCatIdx) return;
            if (ok && responseText) {
                var txt = String(responseText).trim();
                var parsed = (url.indexOf(".json") !== -1 || txt.indexOf("{") === 0)
                    ? parseRedditJson(txt, catObj.label, catObj.color)
                    : parseFeedXml(txt, catObj.label, catObj.color);
                if (parsed.length > 0) {
                    var takeCap = (expectedMode === "nso" && idx === 0 && urls.length > 1) ? 8 : 16;
                    for (var p = 0; p < parsed.length && acc.length < 16 && p < takeCap; p++) {
                        acc.push(parsed[p]);
                    }
                    if (expectedMode === "nso" && idx === 0 && urls.length > 1) {
                        fetchFromUrls(urls, idx + 1, catObj, feedCacheKey, acc);
                        return;
                    }
                    writeFeedCache(feedCacheKey, acc);
                    feedModel.clear();
                    for (var k = 0; k < acc.length; k++) feedModel.append(acc[k]);
                    isLoading = false;
                    selectedIndex = 0;
                    prefetchMissingImages(catObj.id);
                    return;
                }
            }
            fetchFromUrls(urls, idx + 1, catObj, feedCacheKey, acc);
        });
    }

    function ensureCategoryVisible() {
        var item = catRepeater.itemAt(catIndex);
        if (!item) return;
        var x1 = item.x;
        var x2 = item.x + item.width;
        if (x1 < catFlick.contentX) catFlick.contentX = Math.max(0, x1 - vpx(12));
        else if (x2 > catFlick.contentX + catFlick.width) catFlick.contentX = Math.min(Math.max(0, catFlick.contentWidth - catFlick.width), x2 - catFlick.width + vpx(12));
    }

    function loadCategory(idx, forceRefresh) {
        var cats = activeCategories;
        if (idx < 0 || idx >= cats.length) return;
        infoHaptic("toggle");
        catIndex = idx;
        selectedIndex = 0;
        fetchError = "";
        ensureCategoryVisible();
        var catObj = cats[idx];
        var cacheKey = "FEED_CACHE::" + sectionMode + "::" + catObj.id + "::" + (catObj.id === "location" ? locationCountry.toLowerCase() : "global");
        if (!forceRefresh) {
            var cached = readFeedCache(cacheKey);
            if (cached && cached.length > 0) {
                feedModel.clear();
                for (var c = 0; c < cached.length; c++) feedModel.append(cached[c]);
                isLoading = false;
                return;
            }
        }
        isLoading = true;
        feedModel.clear();
        fetchFromUrls(catObj.urls, 0, catObj, cacheKey, []);
    }

    function fetchFullArticleStory(articleUrl) {
        if (!articleUrl || articleUrl.indexOf("http") !== 0) return;
        var artCacheKey = "ARTICLE_CACHE::" + articleUrl;
        if (typeof api !== "undefined" && api.memory && api.memory.has(artCacheKey)) {
            try {
                var cObj = JSON.parse(String(api.memory.get(artCacheKey)));
                if (cObj && cObj.ts && (Date.now() - cObj.ts) < 600000) {
                    if (cObj.img) {
                        readerFullImage = toQtImageUrl(cObj.img) || cObj.img;
                        if (readerImgRetry === 0) readerDisplayImage = readerFullImage;
                    }
                    if (cObj.video) {
                        readerVideoUrl = cObj.video;
                        activeArticle = {
                            title: activeArticle.title,
                            desc: activeArticle.desc,
                            link: activeArticle.link,
                            image: activeArticle.image,
                            hasVideo: true,
                            videoUrl: cObj.video,
                            source: activeArticle.source,
                            date: activeArticle.date,
                            catColor: activeArticle.catColor
                        };
                    }
                    if (Array.isArray(cObj.blocks) && cObj.blocks.length > 0) {
                        readerBlocksModel.clear();
                        for (var bi = 0; bi < cObj.blocks.length; bi++) readerBlocksModel.append(cObj.blocks[bi]);
                    }
                    readerFetching = false;
                    return;
                }
            } catch (e) {}
        }
        readerFetching = true;
        var target = articleUrl;
        var xhr = new XMLHttpRequest();
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== XMLHttpRequest.DONE) return;
            readerFetching = false;
            if (xhr.status >= 200 && xhr.status < 400 && xhr.responseText && activeArticle.link === target) {
                var html = xhr.responseText;
                var artPhoto = infoRoot.extractArticleHtmlPhoto(html);
                if (artPhoto !== "") {
                    readerFullImage = artPhoto;
                    readerImgRetry = 0;
                    readerDisplayImage = artPhoto;
                }
                var bodyNoScript = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
                var blockRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
                var blocks = [];
                var paras = [];
                var m;
                while ((m = blockRe.exec(bodyNoScript)) !== null && blocks.length < 28) {
                    var pt = cleanHtml(m[1]);
                    if (pt.length >= 42 && !/cookie|subscribe|sign in|privacy policy|advertisement/i.test(pt)) {
                        paras.push(pt);
                        blocks.push({ kind: "text", text: pt, imgUrl: "" });
                    }
                }
                if (blocks.length > 0) {
                    readerBlocksModel.clear();
                    for (var bi2 = 0; bi2 < blocks.length; bi2++) readerBlocksModel.append(blocks[bi2]);
                }
                if (paras.length >= 1) {
                    readerFullBody = paras.join("\n\n");
                }
                if (readerVideoUrl === "") {
                    var foundYt = extractYouTubeId(html);
                    var foundMp4 = html.match(/https?:\/\/[^\s"'<>]+\.(?:mp4|webm|m3u8)(?:\?[^\s"'<>]*)?/i);
                    if (foundYt !== "") {
                        readerVideoUrl = "https://www.youtube.com/embed/" + foundYt + "?autoplay=1&mute=0&vq=small&playsinline=1&rel=0";
                    } else if (foundMp4 && foundMp4[0]) {
                        readerVideoUrl = foundMp4[0];
                    }
                    if (readerVideoUrl !== "") {
                        activeArticle = {
                            title: activeArticle.title,
                            desc: activeArticle.desc,
                            link: activeArticle.link,
                            image: activeArticle.image,
                            hasVideo: true,
                            videoUrl: readerVideoUrl,
                            source: activeArticle.source,
                            date: activeArticle.date,
                            catColor: activeArticle.catColor
                        };
                    }
                }
                if (typeof api !== "undefined" && api.memory) {
                    try {
                        api.memory.set(artCacheKey, JSON.stringify({
                            ts: Date.now(),
                            img: readerFullImage,
                            video: readerVideoUrl,
                            blocks: blocks
                        }));
                    } catch (eCache) {}
                }
            }
        };
        xhr.open("GET", target);
        xhr.setRequestHeader("Accept", "text/html");
        xhr.send();
    }

    function openArticleAt(idx) {
        if (idx < 0 || idx >= feedModel.count) return;
        infoHaptic("bump");
        selectedIndex = idx;
        newsGrid.currentIndex = idx;
        var item = feedModel.get(idx);
        var resolvedImg = item.image ? (toQtImageUrl(item.image) || item.image) : (item.fallbackImage || "../assets/images/news_fallback.jpg");
        activeArticle = {
            title: item.title,
            desc: item.desc,
            link: item.link,
            image: resolvedImg,
            hasVideo: !!item.hasVideo || (!!item.videoUrl && item.videoUrl !== ""),
            videoUrl: item.videoUrl || "",
            source: item.source,
            date: item.date,
            catColor: item.catColor
        };
        readerImgRetry = 0;
        readerFullImage = resolvedImg;
        readerDisplayImage = resolvedImg;
        readerFullBody = item.desc || "";
        readerVideoUrl = item.videoUrl || "";
        readerBlocksModel.clear();
        if (readerFullBody !== "") readerBlocksModel.append({ kind: "text", text: readerFullBody, imgUrl: "" });
        readerOpen = true;
        videoFullscreen = false;
        focusZone = "reader";
        readerFlick.contentY = 0;
        fetchFullArticleStory(item.link);
        Qt.callLater(function() { readerOverlay.forceActiveFocus(); });
    }

    function nextArticle() {
        if (feedModel.count <= 1) return;
        openArticleAt((selectedIndex + 1) % feedModel.count);
    }

    function prevArticle() {
        if (feedModel.count <= 1) return;
        openArticleAt((selectedIndex - 1 + feedModel.count) % feedModel.count);
    }

    function cycleReaderTextSize() {
        if (readerFontScale < 1.15) readerFontScale = 1.25;
        else if (readerFontScale < 1.40) readerFontScale = 1.5;
        else if (readerFontScale < 1.65) readerFontScale = 1.75;
        else if (readerFontScale < 1.90) readerFontScale = 2.0;
        else readerFontScale = 1.0;
    }

    property int newsPlayerAspectMode: 0 // 0=Fit, 1=16:9, 2=4:3, 3=Fill
    property bool newsPlayerPaused: false
    property bool newsPlayerOsdVisible: false
    property int newsPlayerControlIdx: 2 // Article: 0=Prev, 1=RW, 2=PlayPause, 3=FF, 4=Next, 5=Aspect
    property int tvControlIdx: 1 // TV Pill: 0=Prev, 1=PlayPause, 2=Next, 3=Aspect
    property int scrubDir: 0
    property int scrubTicks: 0
    property bool tvVideoReady: false
    property bool tvTitleOverlayVisible: true
    property bool tvLogoOverlayVisible: true

    function cleanNewsTitle(rawTitle) {
        return String(rawTitle || "")
            .replace(/\[(live|breaking|watch|video)[^\]]*\]/gi, "")
            .replace(/\s+\|\s+[^|]+$/, "")
            .replace(/#[A-Za-z0-9_]+/g, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    function markTvVideoReady() {
        if (!videoFullscreen) return;
        tvWebReadyFallbackTimer.stop();
        if (!tvVideoReady) {
            tvVideoReady = true;
            tvTitleOverlayVisible = true;
            tvLogoOverlayVisible = true;
            tvTitleTimer.restart();
            tvLogoTimer.restart();
            tvLiveRepeatTimer.restart();
        }
    }

    Timer {
        id: tvTitleTimer
        interval: 5000
        repeat: false
        onTriggered: infoRoot.tvTitleOverlayVisible = false
    }

    Timer {
        id: tvLogoTimer
        interval: 10000
        repeat: false
        onTriggered: infoRoot.tvLogoOverlayVisible = false
    }

    Timer {
        id: tvLiveRepeatTimer
        interval: 900000
        repeat: true
        running: infoRoot.videoFullscreen && infoRoot.tvVideoReady
        onTriggered: {
            if (!infoRoot.videoFullscreen || !infoRoot.tvVideoReady) return;
            infoRoot.tvTitleOverlayVisible = true;
            infoRoot.tvLogoOverlayVisible = true;
            tvTitleTimer.restart();
            tvLogoTimer.restart();
        }
    }

    Timer {
        id: tvWebReadyFallbackTimer
        interval: 1400
        repeat: false
        onTriggered: infoRoot.markTvVideoReady()
    }

    function formatVideoMs(ms) {
        var secs = Math.max(0, Math.floor((ms || 0) / 1000));
        var m = Math.floor(secs / 60);
        var s = secs % 60;
        return m + ":" + (s < 10 ? "0" + s : s);
    }

    function bumpNewsPlayerOsd() {
        newsPlayerOsdVisible = true;
        newsOsdHideTimer.restart();
    }

    Timer {
        id: newsOsdHideTimer
        interval: 3000
        repeat: false
        onTriggered: {
            if (!infoRoot.newsPlayerPaused && infoRoot.scrubDir === 0) infoRoot.newsPlayerOsdVisible = false;
        }
    }

    Timer {
        id: newsCassetteScrubTimer
        interval: 65
        repeat: true
        running: infoRoot.scrubDir !== 0 && infoRoot.videoFullscreen && infoRoot.activeVideoStreamUrl !== ""
        onTriggered: {
            infoRoot.scrubTicks += 1;
            var cur = newsFullVideo.position || 0;
            var dur = newsFullVideo.duration || 0;
            var step = Math.min(8000, 1200 + infoRoot.scrubTicks * 350);
            var target = Math.max(0, cur + infoRoot.scrubDir * step);
            if (dur > 0) target = Math.min(dur - 200, target);
            newsFullVideo.seek(target);
            if (!infoRoot.newsPlayerPaused && newsFullVideo.playbackState !== MediaPlayer.PlayingState) {
                newsFullVideo.play();
            }
            infoRoot.bumpNewsPlayerOsd();
        }
    }

    function seekFluidlyTo(targetMs) {
        if (!newsFullVideo || newsFullVideo.duration <= 0) return;
        var clamped = Math.max(0, Math.min(newsFullVideo.duration - 200, Math.round(targetMs)));
        newsFullVideo.seek(clamped);
        if (!newsPlayerPaused && newsFullVideo.playbackState !== MediaPlayer.PlayingState) {
            newsFullVideo.play();
        }
        bumpNewsPlayerOsd();
    }

    function startNewsCassetteScrub(dir) {
        if (scrubDir !== dir) {
            scrubTicks = 0;
            scrubDir = dir;
        }
        if (!newsPlayerPaused && newsFullVideo.playbackState !== MediaPlayer.PlayingState && activeVideoStreamUrl !== "") {
            newsFullVideo.play();
        }
        bumpNewsPlayerOsd();
    }

    function stopNewsCassetteScrub() {
        scrubDir = 0;
        scrubTicks = 0;
        if (!newsPlayerPaused && activeVideoStreamUrl !== "" && newsFullVideo.playbackState !== MediaPlayer.PlayingState) {
            try { newsFullVideo.play(); } catch (e) {}
        }
    }

    function pickSubPlaylistFromMaster(m3u8Text, masterUrl, rttMs) {
        var lines = String(m3u8Text || "").split(/\r?\n/);
        var baseDir = String(masterUrl || "").replace(/\/[^\/?#]*(?:\?[^#]*)?(?:#.*)?$/, "/");
        var best380 = "";
        var best480 = "";
        var best720 = "";
        var firstUri = "";
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line || line.indexOf("#") === 0) continue;
            var abs = line.indexOf("http") === 0 ? line : (baseDir + line.replace(/^\//, ""));
            abs = abs.split("#")[0];
            if (!firstUri) firstUri = abs;
            var prev = i > 0 ? lines[i - 1] : "";
            var tagLine = prev + " " + abs;
            if (/NAME="380"|x380|640x360/i.test(tagLine)) best380 = abs;
            if (/NAME="480"|x480|854x480/i.test(tagLine)) best480 = abs;
            if (/NAME="720"|x720|1280x720|NAME="1080"|1920x1080/i.test(tagLine)) best720 = abs;
        }
        if (typeof rttMs === "number" && rttMs > 0) {
            if (rttMs <= 750) return String(masterUrl).split("#")[0] || best720 || best480 || best380 || firstUri;
            if (rttMs <= 1500) return best480 || String(masterUrl).split("#")[0] || best380 || firstUri;
            return best380 || best480 || firstUri || String(masterUrl).split("#")[0];
        }
        return String(masterUrl).split("#")[0] || best480 || best380 || firstUri;
    }

    function destroyWebVideoObj() {
        if (webVideoObj) {
            try { webVideoObj.destroy(); } catch (e) {}
            webVideoObj = null;
        }
    }

    function mountWebVideoFallback(embedUrl) {
        destroyWebVideoObj();
        activeVideoStreamUrl = "";
        newsFullVideo.stop();
        videoLoading = false;
        var target = String(embedUrl || "").replace("youtube-nocookie.com/embed/", "youtube.com/embed/");
        var candidates = [
            "import QtQuick 2.12; import QtWebView 1.1; WebView { anchors.fill: parent }",
            "import QtQuick 2.12; import QtWebView 1.0; WebView { anchors.fill: parent }",
            "import QtQuick 2.12; import QtWebView 1.15; WebView { anchors.fill: parent }",
            "import QtQuick 2.12; import QtWebEngine 1.8; WebEngineView { anchors.fill: parent }"
        ];
        for (var i = 0; i < candidates.length; i++) {
            try {
                var o = Qt.createQmlObject(candidates[i], newsVideoHost, "newsWeb_" + i);
                if (o) {
                    if (target.indexOf("youtube.com/embed/") >= 0 && typeof o.loadHtml === "function") {
                        var safeSrc = target.replace(/"/g, "&quot;");
                        o.loadHtml('<!doctype html><html><body style="margin:0;padding:0;background:#000;overflow:hidden;"><iframe style="position:fixed;inset:0;width:100vw;height:100vh;border:0;" src="' + safeSrc + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>', "https://www.youtube.com/");
                    } else {
                        o.url = target;
                    }
                    webVideoObj = o;
                    tvWebReadyFallbackTimer.restart();
                    return true;
                }
            } catch (e) {}
        }
        return false;
    }

    function mountNativeNewsVideo(streamUrl) {
        destroyWebVideoObj();
        if (!streamUrl || streamUrl === "") return;
        var cleanSrc = String(streamUrl).split("#")[0].replace(/"/g, "");
        activeVideoStreamUrl = cleanSrc;
        videoLoading = false;
        newsPlayerPaused = false;
        Qt.callLater(function() {
            try { newsFullVideo.play(); } catch (e) {}
        });
    }

    function toggleNewsVideoPlayPause() {
        if (activeVideoStreamUrl === "") return;
        if (newsPlayerPaused || newsFullVideo.playbackState !== MediaPlayer.PlayingState) {
            newsPlayerPaused = false;
            newsFullVideo.play();
        } else {
            newsPlayerPaused = true;
            newsFullVideo.pause();
        }
        bumpNewsPlayerOsd();
    }

    function extractStrongNewsKeywords(titleStr) {
        var stopStr = " about after amid been could first from have here into just more news over report says some than that their them then there these they this today under update video watch what when where which while will with would your como para pero sobre este esta esto entre tras desde hasta ";
        var raw = String(titleStr || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var w = raw[i];
            if (w.length < 3) continue;
            if (stopStr.indexOf(" " + w + " ") >= 0) continue;
            var dup = false;
            for (var j = 0; j < out.length; j++) { if (out[j] === w) { dup = true; break; } }
            if (!dup) out.push(w);
            if (out.length >= 8) break;
        }
        return out;
    }

    function scoreNewsTitleRelevance(candTitle, kwList) {
        var tl = String(candTitle || "").toLowerCase();
        if (!tl) return 0;
        var score = 0;
        for (var i = 0; i < kwList.length; i++) {
            if (tl.indexOf(kwList[i]) >= 0) score += (kwList[i].length >= 5 ? 2 : 1);
        }
        if (/#shorts/i.test(tl)) score -= 2;
        return score;
    }

    function resolveSteamNewsFallback(queryText, reqId) {
        if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
        infoRoot.videoLoading = false;
        infoRoot.markTvVideoReady();
    }

    property int videoReqCounter: 0

    function resolveDailymotionById(dmId, reqId) {
        if (!dmId) return;
        var dmStart = Date.now();
        xhrGetWithTimeout("https://www.dailymotion.com/player/metadata/video/" + encodeURIComponent(dmId), "application/json", 4200, function(ok, st, txt) {
            if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
            if (ok) {
                try {
                    var metaRtt = Date.now() - dmStart;
                    var meta = JSON.parse(txt);
                    var q = meta && meta.qualities ? meta.qualities : null;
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
                        xhrGetWithTimeout(masterHls, "*/*", 3800, function(okP, stP, txtP) {
                            if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
                            var manRtt = Date.now() - hlsStart;
                            if (okP && txtP && txtP.indexOf("#EXT-X-STREAM-INF") >= 0) {
                                infoRoot.mountNativeNewsVideo(infoRoot.pickSubPlaylistFromMaster(txtP, masterHls, Math.max(metaRtt, manRtt)));
                            } else {
                                infoRoot.mountNativeNewsVideo(masterHls);
                            }
                        });
                        return;
                    }
                    if (directFast !== "" && directFast.indexOf(".mp4") >= 0) {
                        infoRoot.mountNativeNewsVideo(directFast);
                        return;
                    }
                    var manifest = directFast || masterHls;
                    if (manifest !== "") {
                        xhrGetWithTimeout(manifest, "*/*", 3500, function(okP2, stP2, txtP2) {
                            if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
                            if (okP2 && txtP2 && txtP2.indexOf("#EXT-X-STREAM-INF") >= 0) {
                                infoRoot.mountNativeNewsVideo(infoRoot.pickSubPlaylistFromMaster(txtP2, manifest, metaRtt));
                            } else {
                                infoRoot.mountNativeNewsVideo(manifest);
                            }
                        });
                        return;
                    }
                } catch (em) {}
            }
            infoRoot.mountWebVideoFallback("https://www.dailymotion.com/embed/video/" + encodeURIComponent(dmId) + "?autoplay=1");
        });
    }

    function resolveYouTubeRelevantFallback(kw, qWords, reqId, fallbackYtId) {
        var curCat = infoRoot.activeCategories && infoRoot.activeCategories[infoRoot.catIndex] ? infoRoot.activeCategories[infoRoot.catIndex] : null;
        var isLocCat = infoRoot.sectionMode === "news" && curCat && curCat.id === "location";
        var locSuffix = isLocCat
            ? (" " + infoRoot.locationCountry + " noticias")
            : (infoRoot.sectionMode === "nso" ? " nintendo switch" : (" " + infoRoot.locationCountry + " news noticias"));
        var ytQ = qWords + locSuffix;
        xhrGetWithTimeout("https://www.youtube.com/results?search_query=" + encodeURIComponent(ytQ), "text/html", 4500, function(okY, stY, html) {
            if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
            if (okY && html) {
                var reRuns = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"[\s\S]{0,600}?"title"\s*:\s*\{"runs"\s*:\s*\[\{"text"\s*:\s*"([^"]+)"/g;
                var reSimple = /"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"[\s\S]{0,600}?"title"\s*:\s*\{"simpleText"\s*:\s*"([^"]+)"/g;
                var m;
                var bestId = "";
                var firstId = "";
                var bestScore = -1;
                var count = 0;
                while ((m = reRuns.exec(html)) !== null && count < 14) {
                    count++;
                    if (!firstId) firstId = m[1];
                    var sc = infoRoot.scoreNewsTitleRelevance(m[2], kw);
                    if (sc > bestScore) { bestScore = sc; bestId = m[1]; }
                }
                count = 0;
                while ((m = reSimple.exec(html)) !== null && count < 14) {
                    count++;
                    if (!firstId) firstId = m[1];
                    var sc2 = infoRoot.scoreNewsTitleRelevance(m[2], kw);
                    if (sc2 > bestScore) { bestScore = sc2; bestId = m[1]; }
                }
                var chosenId = (bestScore >= 1 && bestId !== "") ? bestId : (fallbackYtId || firstId || bestId);
                if (chosenId !== "") {
                    infoRoot.mountWebVideoFallback("https://www.youtube.com/embed/" + encodeURIComponent(chosenId) + "?autoplay=1&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0");
                    return;
                }
            }
            var finalYt = fallbackYtId || (infoRoot.sectionMode === "nso" ? "3pE23YTYEZM" : "");
            if (finalYt !== "") {
                infoRoot.mountWebVideoFallback("https://www.youtube.com/embed/" + encodeURIComponent(finalYt) + "?autoplay=1&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0");
                return;
            }
            infoRoot.videoLoading = false;
            infoRoot.markTvVideoReady();
        });
    }

    function resolveDailymotionNewsStream(queryText, reqId, fallbackYtId) {
        var kw = extractStrongNewsKeywords(queryText);
        var cleanQ = kw.slice(0, 6).join(" ");
        if (!cleanQ) cleanQ = String(queryText || "").replace(/[^A-Za-z0-9\s]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ");
        var curCat = activeCategories && activeCategories[catIndex] ? activeCategories[catIndex] : null;
        var isLoc = (sectionMode === "news" && curCat && curCat.id === "location");
        if (!cleanQ) cleanQ = infoRoot.sectionMode === "nso" ? "Nintendo Switch" : (infoRoot.locationCountry + " noticias");
        if (isLoc && cleanQ.toLowerCase().indexOf("noticias") < 0) cleanQ = cleanQ + " noticias";
        var minReq = kw.length >= 2 ? 1 : 0;

        xhrGetWithTimeout("https://api.dailymotion.com/videos?search=" + encodeURIComponent(cleanQ) + "&fields=id,title&limit=10&sort=relevance", "application/json", 4200, function(ok, st, txt) {
            if (!infoRoot.videoFullscreen || reqId !== infoRoot.videoReqCounter) return;
            if (ok && txt) {
                try {
                    var res = JSON.parse(txt);
                    var list = (res && res.list) ? res.list : [];
                    var bestDmId = "";
                    var bestScore = -1;
                    for (var i = 0; i < list.length; i++) {
                        if (!list[i] || !list[i].id) continue;
                        var sc = infoRoot.scoreNewsTitleRelevance(list[i].title || "", kw);
                        if (sc > bestScore) {
                            bestScore = sc;
                            bestDmId = String(list[i].id);
                        }
                    }
                    if (bestDmId !== "" && bestScore >= minReq) {
                        infoRoot.resolveDailymotionById(bestDmId, reqId);
                        return;
                    }
                } catch (e) {}
            }
            if (fallbackYtId && fallbackYtId !== "") {
                infoRoot.mountWebVideoFallback("https://www.youtube.com/embed/" + encodeURIComponent(fallbackYtId) + "?autoplay=1&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0");
                return;
            }
            infoRoot.resolveYouTubeRelevantFallback(kw, cleanQ, reqId, fallbackYtId || "");
        });
    }

    function mountFullscreenNewsVideoUrl(targetVideoUrl, titleText, sourceLabel) {
        videoReqCounter += 1;
        var reqId = videoReqCounter;
        destroyWebVideoObj();
        newsFullVideo.stop();
        activeVideoStreamUrl = "";
        videoLoading = true;
        activeVideoTitle = titleText || (activeArticle && activeArticle.title ? activeArticle.title : "News Broadcast");
        activeVideoSource = sourceLabel || (activeArticle && activeArticle.source ? activeArticle.source : "News TV");

        var cleanUrl = String(targetVideoUrl || "").trim();
        if (cleanUrl.indexOf("dm:") === 0) {
            resolveDailymotionById(cleanUrl.slice(3), reqId);
            return;
        }
        if (cleanUrl.indexOf("yt:") === 0) {
            var parts = cleanUrl.split("|");
            var ytId = parts[0].slice(3);
            var qPart = parts.slice(1).join("|");
            resolveDailymotionNewsStream(qPart || activeVideoTitle, reqId, ytId);
            return;
        }
        if (/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/i.test(cleanUrl)) {
            var mEmb = cleanUrl.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/i);
            mountWebVideoFallback("https://www.youtube.com/embed/" + encodeURIComponent(mEmb[1]) + "?autoplay=1&controls=0&modestbranding=1&iv_load_policy=3&playsinline=1&rel=0");
            return;
        }
        if (/\.(mp4|webm|m4v|m3u8)(\?|$)/i.test(cleanUrl)) {
            mountNativeNewsVideo(cleanUrl);
            return;
        }
        resolveDailymotionNewsStream(activeVideoTitle, reqId, "");
    }

    function openNewsVideoFullscreen() {
        infoHaptic("bump");
        var v = readerVideoUrl || (activeArticle ? activeArticle.videoUrl : "");
        if (!v || v === "") v = activeArticle ? activeArticle.title : "World News";
        tvMode = false;
        videoFullscreen = true;
        tvVideoReady = false;
        tvTitleOverlayVisible = true;
        tvLogoOverlayVisible = true;
        tvTitleTimer.stop();
        tvLogoTimer.stop();
        tvLiveRepeatTimer.stop();
        tvWebReadyFallbackTimer.stop();
        newsPlayerAspectMode = 0;
        newsPlayerPaused = false;
        newsPlayerOsdVisible = false;
        newsPlayerControlIdx = 2;
        tvControlIdx = 1;
        newsOsdHideTimer.stop();
        stopNewsCassetteScrub();
        mountFullscreenNewsVideoUrl(v, activeArticle ? activeArticle.title : "", activeArticle ? activeArticle.source : "");
        Qt.callLater(function() { newsVideoOverlay.forceActiveFocus(); });
    }

    function openNewsTvMode(startIdx) {
        if (feedModel.count === 0) return;
        infoHaptic("bump");
        var idx = (typeof startIdx === "number" && startIdx >= 0 && startIdx < feedModel.count) ? startIdx : selectedIndex;
        if (idx < 0 || idx >= feedModel.count) idx = 0;
        tvMode = true;
        tvIndex = idx;
        videoFullscreen = true;
        tvVideoReady = false;
        tvTitleOverlayVisible = true;
        tvLogoOverlayVisible = true;
        tvTitleTimer.stop();
        tvLogoTimer.stop();
        tvLiveRepeatTimer.stop();
        tvWebReadyFallbackTimer.stop();
        newsPlayerAspectMode = 0;
        newsPlayerPaused = false;
        newsPlayerOsdVisible = false;
        newsPlayerControlIdx = 2;
        tvControlIdx = 1;
        newsOsdHideTimer.stop();
        stopNewsCassetteScrub();
        var item = feedModel.get(idx);
        activeArticle = {
            title: item.title,
            desc: item.desc,
            link: item.link,
            image: item.image,
            hasVideo: true,
            videoUrl: item.videoUrl || "",
            source: item.source,
            date: item.date,
            catColor: item.catColor
        };
        readerFullImage = item.image || "";
        mountFullscreenNewsVideoUrl(item.videoUrl || item.title, item.title, item.source);
        Qt.callLater(function() { newsVideoOverlay.forceActiveFocus(); });
    }

    function stepTvVideo(delta) {
        if (feedModel.count === 0) return;
        var nextIdx = (tvIndex + delta + feedModel.count) % feedModel.count;
        openNewsTvMode(nextIdx);
    }

    function closeNewsVideoFullscreen() {
        videoFullscreen = false;
        tvMode = false;
        tvVideoReady = false;
        tvTitleTimer.stop();
        tvLogoTimer.stop();
        tvLiveRepeatTimer.stop();
        tvWebReadyFallbackTimer.stop();
        videoLoading = false;
        activeVideoStreamUrl = "";
        newsFullVideo.stop();
        destroyWebVideoObj();
        if (readerOpen) {
            readerOverlay.forceActiveFocus();
        } else {
            infoRoot.forceActiveFocus();
            Qt.callLater(function() { infoRoot.forceActiveFocus(); });
        }
    }

    function closeReader() {
        readerOpen = false;
        focusZone = "grid";
        infoRoot.forceActiveFocus();
        Qt.callLater(function() { infoRoot.forceActiveFocus(); });
    }

    function exitScreen() {
        showHomeScreen();
    }

    function openExternalArticle() {
        if (!activeArticle || !activeArticle.link) return;
        if (settings.browserMode === "chrome") Qt.openUrlExternally(activeArticle.link);
        else openInThemeBrowser(activeArticle.link);
    }

    function isBackEvent(event) {
        return api.keys.isCancel(event) || event.key === Qt.Key_Escape || event.key === Qt.Key_Backspace || event.key === Qt.Key_B;
    }

    onVisibleChanged: {
        if (visible) {
            if (feedModel.count === 0 && !isLoading) loadCategory(catIndex);
            infoRoot.forceActiveFocus();
            Qt.callLater(function() { infoRoot.forceActiveFocus(); });
        } else {
            if (videoFullscreen) closeNewsVideoFullscreen();
        }
    }

    Keys.onLeftPressed: {
        if (videoFullscreen || readerOpen) return;
        infoHaptic("toggle");
        if (focusZone === "cats") {
            if (catIndex === 0 && sectionMode === "news") {
                focusZone = "tv";
            } else {
                var prevCat = (catIndex - 1 + activeCategories.length) % activeCategories.length;
                loadCategory(prevCat);
            }
        } else if (focusZone === "tv") {
            focusZone = "cats";
            loadCategory(activeCategories.length - 1);
        } else if (feedModel.count > 0) {
            selectedIndex = (selectedIndex - 1 + feedModel.count) % feedModel.count;
            newsGrid.currentIndex = selectedIndex;
            newsGrid.positionViewAtIndex(selectedIndex, GridView.Contain);
        }
    }

    Keys.onRightPressed: {
        if (videoFullscreen || readerOpen) return;
        infoHaptic("toggle");
        if (focusZone === "tv") {
            focusZone = "cats";
            loadCategory(0);
        } else if (focusZone === "cats") {
            var nextCat = (catIndex + 1) % activeCategories.length;
            loadCategory(nextCat);
        } else if (feedModel.count > 0) {
            selectedIndex = (selectedIndex + 1) % feedModel.count;
            newsGrid.currentIndex = selectedIndex;
            newsGrid.positionViewAtIndex(selectedIndex, GridView.Contain);
        }
    }

    Keys.onUpPressed: {
        if (videoFullscreen || readerOpen) return;
        infoHaptic("toggle");
        if (focusZone === "grid") {
            if (selectedIndex < gridColumns) {
                focusZone = "cats";
                ensureCategoryVisible();
            } else {
                selectedIndex = Math.max(0, selectedIndex - gridColumns);
                newsGrid.currentIndex = selectedIndex;
                newsGrid.positionViewAtIndex(selectedIndex, GridView.Contain);
            }
        } else if (focusZone === "cats" && sectionMode === "news") {
            focusZone = "tv";
        }
    }

    Keys.onDownPressed: {
        if (videoFullscreen || readerOpen) return;
        infoHaptic("toggle");
        if (focusZone === "tv") {
            focusZone = "cats";
            ensureCategoryVisible();
        } else if (focusZone === "cats") {
            focusZone = "grid";
            selectedIndex = 0;
            newsGrid.currentIndex = 0;
            newsGrid.positionViewAtIndex(0, GridView.Contain);
        } else if (feedModel.count > 0) {
            selectedIndex = Math.min(feedModel.count - 1, selectedIndex + gridColumns);
            newsGrid.currentIndex = selectedIndex;
            newsGrid.positionViewAtIndex(selectedIndex, GridView.Contain);
        }
    }

    Keys.onBackPressed: {
        event.accepted = true;
        if (videoFullscreen) { closeNewsVideoFullscreen(); return; }
        readerOpen = false;
        focusZone = "grid";
        exitScreen();
    }

    Keys.onEscapePressed: {
        event.accepted = true;
        if (videoFullscreen) closeNewsVideoFullscreen();
        else if (readerOpen) closeReader();
        else exitScreen();
    }
    Keys.onReleased: {
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function")
            root.handleGlobalSleepCombo(event.key, false, event.isAutoRepeat);
        if (!event.isAutoRepeat) stopNewsCassetteScrub();
    }

    Keys.onPressed: {
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function" && root.handleGlobalSleepCombo(event.key, true, event.isAutoRepeat)) { event.accepted = true; return; }
        if (videoFullscreen) return;
        if (readerOpen) {
            if (isBackEvent(event) && !event.isAutoRepeat) {
                event.accepted = true;
                closeReader();
            }
            return;
        }
        if (api.keys.isAccept(event) && !event.isAutoRepeat) {
            event.accepted = true;
            if (focusZone === "tv") {
                openNewsTvMode(selectedIndex);
            } else if (focusZone === "cats") {
                focusZone = "grid";
                selectedIndex = 0;
                newsGrid.currentIndex = 0;
            } else {
                openArticleAt(selectedIndex);
            }
        } else if (event.key === Qt.Key_T && !event.isAutoRepeat) {
            event.accepted = true;
            openNewsTvMode(selectedIndex);
        } else if (isBackEvent(event) && !event.isAutoRepeat) {
            event.accepted = true;
            if (focusZone === "cats" || focusZone === "tv") {
                focusZone = "grid";
            } else {
                exitScreen();
            }
        } else if ((api.keys.isFilters(event) || event.key === Qt.Key_X) && !event.isAutoRepeat) {
            event.accepted = true;
            loadCategory(catIndex, true);
        } else if ((api.keys.isDetails(event) || event.key === Qt.Key_Y) && !event.isAutoRepeat) {
            if (sectionMode === "news") {
                event.accepted = true;
                openLocationPicker();
            }
        } else if (api.keys.isNextPage(event) && !event.isAutoRepeat) {
            event.accepted = true;
            loadCategory((catIndex + 1) % activeCategories.length, false);
        } else if (api.keys.isPrevPage(event) && !event.isAutoRepeat) {
            event.accepted = true;
            loadCategory((catIndex - 1 + activeCategories.length) % activeCategories.length, false);
        }
    }

    Rectangle { anchors.fill: parent; color: infoRoot.pageBg }

    // Top Header
    Item {
        id: infoHeader
        anchors { top: parent.top; left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
        height: Math.round(screenheight * 0.108)

        Row {
            anchors { left: parent.left; verticalCenter: parent.verticalCenter }
            spacing: vpx(14)
            Image {
                width: vpx(30); height: vpx(30)
                source: infoRoot.sectionMode === "nso" ? "../assets/images/navigation/ns2_online.svg" : "../assets/images/navigation/ns2_news.svg"
                fillMode: Image.PreserveAspectFit; smooth: true
                anchors.verticalCenter: parent.verticalCenter
            }
            Text {
                text: infoRoot.sectionMode === "nso" ? tr("Online") : tr("News")
                color: infoRoot.textMain
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.042 * fontScale)
                font.bold: true
                anchors.verticalCenter: parent.verticalCenter
            }
        }

        Row {
            anchors { right: parent.right; verticalCenter: parent.verticalCenter }
            spacing: vpx(12)

            // Lightweight TV Button right in News
            Rectangle {
                visible: infoRoot.sectionMode === "news"
                width: tvPillRow.implicitWidth + vpx(26); height: vpx(36); radius: vpx(18)
                color: infoRoot.focusZone === "tv" ? "#E60012" : "#111216"
                border.width: infoRoot.focusZone === "tv" ? vpx(3) : 1
                border.color: infoRoot.focusZone === "tv" ? "#FFFFFF" : "#38FFFFFF"
                anchors.verticalCenter: parent.verticalCenter
                Row {
                    id: tvPillRow
                    anchors.centerIn: parent
                    spacing: vpx(8)
                    Item {
                        width: vpx(18); height: vpx(15)
                        anchors.verticalCenter: parent.verticalCenter
                        Rectangle {
                            anchors { bottom: parent.bottom; horizontalCenter: parent.horizontalCenter }
                            width: vpx(8); height: vpx(2); color: "#FFFFFF"
                        }
                        Rectangle {
                            anchors { top: parent.top; left: parent.left; right: parent.right }
                            height: vpx(12); radius: vpx(2)
                            color: "transparent"; border.width: 2; border.color: "#FFFFFF"
                            Image {
                                anchors.centerIn: parent; width: vpx(7); height: vpx(7)
                                source: "../assets/images/icons/media_play.svg"
                                fillMode: Image.PreserveAspectFit; smooth: true
                            }
                        }
                    }
                    Text {
                        text: tr("TV")
                        color: "#FFFFFF"
                        font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                        anchors.verticalCenter: parent.verticalCenter
                    }
                }
                MouseArea { anchors.fill: parent; onClicked: infoRoot.openNewsTvMode(infoRoot.selectedIndex) }
            }

            Rectangle {
                visible: infoRoot.sectionMode === "news"
                width: locPillTxt.implicitWidth + vpx(24); height: vpx(34); radius: vpx(17)
                color: infoRoot.pillBg; border.width: 1; border.color: "#0284C7"
                anchors.verticalCenter: parent.verticalCenter
                Text {
                    id: locPillTxt
                    anchors.centerIn: parent
                    text: "Y · " + infoRoot.locationCountry
                    color: infoRoot.textMain
                    font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true
                }
                MouseArea { anchors.fill: parent; onClicked: infoRoot.openLocationPicker() }
            }
            Text {
                visible: infoRoot.isLoading
                text: tr("Updating live feed...")
                color: "#E60012"
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.022)
                font.bold: true
                anchors.verticalCenter: parent.verticalCenter
            }
            Text {
                text: "L / R · Category"
                color: infoRoot.textMuted
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.020)
                anchors.verticalCenter: parent.verticalCenter
            }
        }
        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: infoRoot.dividerColor }
    }

    // Horizontal Scrollable Category Bookmarks Bar (4-Way Controllable)
    Flickable {
        id: catFlick
        anchors { top: infoHeader.bottom; left: parent.left; right: parent.right; topMargin: vpx(10); leftMargin: screenmargin; rightMargin: screenmargin }
        height: vpx(46)
        clip: true
        contentWidth: catStrip.implicitWidth + vpx(16)
        contentHeight: height
        flickableDirection: Flickable.HorizontalFlick
        boundsBehavior: Flickable.StopAtBounds

        Row {
            id: catStrip
            height: parent.height
            spacing: vpx(10)

            Repeater {
                id: catRepeater
                model: infoRoot.activeCategories
                delegate: Rectangle {
                    property bool active: index === infoRoot.catIndex
                    property bool focusedCat: infoRoot.focusZone === "cats" && active
                    width: catTxt.implicitWidth + vpx(32); height: vpx(38); radius: vpx(19)
                    anchors.verticalCenter: parent.verticalCenter
                    color: active ? modelData.color : infoRoot.pillBg
                    border.width: focusedCat ? vpx(3.5) : (active ? 0 : 1)
                    border.color: focusedCat ? (infoRoot.isDarkPage ? "#FFFFFF" : "#111827") : infoRoot.dividerColor
                    scale: focusedCat ? 1.05 : 1.0
                    Behavior on scale { NumberAnimation { duration: 120 } }

                    Text {
                        id: catTxt
                        anchors.centerIn: parent
                        text: modelData.label
                        color: parent.active ? "#FFFFFF" : infoRoot.textMain
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.022)
                        font.bold: true
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: {
                            infoRoot.focusZone = "cats";
                            infoRoot.loadCategory(index);
                        }
                    }
                }
            }
        }
    }

    // News Cards Grid (2x2)
    GridView {
        id: newsGrid
        anchors {
            top: catFlick.bottom; bottom: infoFooter.top; left: parent.left; right: parent.right
            topMargin: vpx(10); bottomMargin: vpx(10); leftMargin: screenmargin; rightMargin: screenmargin
        }
        clip: true
        cellWidth: Math.floor(width / infoRoot.gridColumns)
        cellHeight: Math.round(height / 2)
        model: feedModel
        currentIndex: infoRoot.selectedIndex

        delegate: Item {
            width: newsGrid.cellWidth
            height: newsGrid.cellHeight
            property bool selected: infoRoot.focusZone === "grid" && index === infoRoot.selectedIndex

            Rectangle {
                anchors { fill: parent; margins: vpx(8) }
                radius: vpx(14)
                color: infoRoot.cardBg
                clip: true
                scale: selected ? 1.02 : 1.0
                Behavior on scale { NumberAnimation { duration: 140; easing.type: Easing.OutCubic } }

                // Top Image Area
                Item {
                    id: cardImgWrap
                    anchors { top: parent.top; left: parent.left; right: parent.right }
                    height: Math.round(parent.height * 0.48)

                    Rectangle {
                        anchors.fill: parent
                        gradient: Gradient {
                            GradientStop { position: 0.0; color: model.catColor || "#E60012" }
                            GradientStop { position: 1.0; color: "#111827" }
                        }
                        Image {
                            visible: cardImg.status !== Image.Ready
                            anchors.centerIn: parent
                            width: vpx(48); height: vpx(48)
                            source: infoRoot.sectionMode === "nso" ? "../assets/images/navigation/ns2_online.svg" : "../assets/images/navigation/ns2_news.svg"
                            fillMode: Image.PreserveAspectFit; opacity: 0.9
                        }
                    }

                    Image {
                        id: cardImg
                        property int retryStage: 0
                        property string boundUrl: model.image ? (infoRoot.toQtImageUrl(model.image) || model.image) : (model.fallbackImage || "../assets/images/news_fallback.jpg")
                        property string activeSrc: boundUrl
                        onBoundUrlChanged: {
                            retryStage = 0;
                            activeSrc = boundUrl;
                        }
                        anchors.fill: parent
                        source: activeSrc
                        fillMode: Image.PreserveAspectCrop
                        asynchronous: true
                        cache: true
                        visible: status === Image.Ready && String(activeSrc).indexOf("news_fallback.jpg") === -1
                        onStatusChanged: {
                            if (status === Image.Error) {
                                if (retryStage === 0 && model.image && String(model.image).indexOf("http") === 0 && String(model.image).indexOf("wsrv.nl") === -1) {
                                    retryStage = 1;
                                    activeSrc = "https://wsrv.nl/?url=" + encodeURIComponent(model.image) + "&output=jpg&w=800&n=-1";
                                } else if (retryStage <= 1 && model.fallbackImage && model.fallbackImage !== activeSrc) {
                                    retryStage = 2;
                                    activeSrc = model.fallbackImage;
                                } else if (retryStage <= 2) {
                                    retryStage = 3;
                                    activeSrc = "../assets/images/news_fallback.jpg";
                                }
                            }
                        }
                    }

                    Rectangle {
                        anchors { top: parent.top; left: parent.left; topMargin: vpx(8); leftMargin: vpx(8) }
                        width: srcBadge.implicitWidth + vpx(16); height: vpx(24); radius: vpx(6)
                        color: "#CC000000"
                        Text {
                            id: srcBadge
                            anchors.centerIn: parent
                            text: model.source + " · " + model.date
                            color: "#FFFFFF"
                            font.family: titleFont.name
                            font.pixelSize: vpx(12)
                            font.bold: true
                        }
                    }

                    Rectangle {
                        visible: !!model.hasVideo
                        anchors { top: parent.top; right: parent.right; topMargin: vpx(8); rightMargin: vpx(8) }
                        width: vpx(74); height: vpx(24); radius: vpx(6)
                        color: "#E60012"
                        Row {
                            anchors.centerIn: parent; spacing: vpx(5)
                            Image {
                                width: vpx(10); height: vpx(10); anchors.verticalCenter: parent.verticalCenter
                                source: "../assets/images/icons/media_play.svg"
                                fillMode: Image.PreserveAspectFit; smooth: true
                            }
                            Text {
                                text: "VIDEO"
                                color: "#FFFFFF"
                                font.family: titleFont.name
                                font.pixelSize: vpx(11)
                                font.bold: true
                                anchors.verticalCenter: parent.verticalCenter
                            }
                        }
                    }
                }

                // Bigger Readable Card Title & Short NSO / News Summary Preview
                Column {
                    anchors {
                        top: cardImgWrap.bottom; bottom: parent.bottom; left: parent.left; right: parent.right
                        margins: vpx(12); topMargin: vpx(8)
                    }
                    spacing: vpx(4)

                    Text {
                        width: parent.width
                        text: model.title
                        color: infoRoot.textMain
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.036)
                        font.bold: true
                        wrapMode: Text.WordWrap
                        maximumLineCount: 2
                        elide: Text.ElideRight
                        lineHeight: 1.14
                    }
                    Text {
                        width: parent.width
                        text: infoRoot.shortNsoCardDesc(model.desc, infoRoot.sectionMode === "nso")
                        color: infoRoot.textMuted
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.020 * (infoRoot.sectionMode === "nso" ? 1.0 : Math.min(1.25, infoRoot.readerFontScale)))
                        wrapMode: Text.WordWrap
                        maximumLineCount: infoRoot.sectionMode === "nso" ? 1 : 2
                        elide: Text.ElideRight
                        lineHeight: 1.22
                    }
                }

                // Selection border in front
                Rectangle {
                    anchors.fill: parent
                    radius: vpx(14)
                    color: "transparent"
                    border.width: selected ? vpx(4) : 1
                    border.color: selected ? "#E60012" : infoRoot.dividerColor
                    z: 20
                }

                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        infoRoot.focusZone = "grid";
                        infoRoot.selectedIndex = index;
                        infoRoot.openArticleAt(index);
                    }
                }
            }
        }
    }

    Text {
        visible: !infoRoot.isLoading && feedModel.count === 0 && infoRoot.fetchError !== ""
        anchors.centerIn: newsGrid
        text: infoRoot.fetchError
        color: infoRoot.textMuted
        font.family: titleFont.name
        font.pixelSize: Math.round(screenheight * 0.024)
    }

    // Sticky Bottom Footer (Clean side-by-side explicit widths so X Refresh never pushes B offscreen)
    Item {
        id: infoFooter
        anchors { bottom: parent.bottom; left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
        height: Math.round(screenheight * 0.095)
        Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: infoRoot.dividerColor }
        Image { anchors { left: parent.left; verticalCenter: parent.verticalCenter } width: vpx(36); height: vpx(26); source: "../assets/images/navigation/ns2_controller_glyph.svg"; fillMode: Image.PreserveAspectFit; smooth: true }

        Row {
            anchors { right: parent.right; verticalCenter: parent.verticalCenter }
            spacing: vpx(18)

            Item {
                width: vpx(124); height: vpx(38); anchors.verticalCenter: parent.verticalCenter
                Rectangle {
                    anchors.fill: parent; radius: vpx(19)
                    color: infoRoot.pillBg; border.width: 1; border.color: infoRoot.dividerColor
                }
                Row {
                    anchors.centerIn: parent; spacing: vpx(8)
                    Rectangle { width: vpx(24); height: vpx(24); radius: width / 2; color: infoRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                        Text { anchors.centerIn: parent; text: "X"; color: infoRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                    }
                    Text { text: tr("Refresh"); color: infoRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                }
                MouseArea { anchors.fill: parent; onClicked: { infoRoot.loadCategory(infoRoot.catIndex, true); } }
            }

            Item {
                width: vpx(90); height: vpx(38); anchors.verticalCenter: parent.verticalCenter
                Row {
                    anchors.centerIn: parent; spacing: vpx(8)
                    Rectangle { width: vpx(26); height: vpx(26); radius: width / 2; color: infoRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                        Text { anchors.centerIn: parent; text: "A"; color: infoRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                    }
                    Text { text: tr("Read"); color: infoRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                }
                MouseArea { anchors.fill: parent; onClicked: infoRoot.openArticleAt(infoRoot.selectedIndex) }
            }

            Item {
                width: vpx(90); height: vpx(38); anchors.verticalCenter: parent.verticalCenter
                Row {
                    anchors.centerIn: parent; spacing: vpx(8)
                    Rectangle { width: vpx(26); height: vpx(26); radius: width / 2; color: infoRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                        Text { anchors.centerIn: parent; text: "B"; color: infoRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                    }
                    Text { text: tr("Back"); color: infoRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                }
                MouseArea { anchors.fill: parent; onClicked: infoRoot.exitScreen() }
            }
        }
    }

    // FULLSCREEN ARTICLE READER OVERLAY
    FocusScope {
        id: readerOverlay
        anchors.fill: parent
        visible: infoRoot.readerOpen
        focus: infoRoot.readerOpen && !infoRoot.videoFullscreen
        z: 60

        Keys.onUpPressed: {
            readerFlick.contentY = Math.max(0, readerFlick.contentY - vpx(105));
        }
        Keys.onDownPressed: {
            var maxY = Math.max(0, readerFlick.contentHeight - readerFlick.height);
            readerFlick.contentY = Math.min(maxY, readerFlick.contentY + vpx(105));
        }
        Keys.onBackPressed: {
            event.accepted = true;
            if (infoRoot.videoFullscreen) infoRoot.closeNewsVideoFullscreen();
            infoRoot.readerOpen = false;
            infoRoot.focusZone = "grid";
            infoRoot.exitScreen();
        }
        Keys.onEscapePressed: {
            event.accepted = true;
            if (infoRoot.videoFullscreen) infoRoot.closeNewsVideoFullscreen();
            else infoRoot.closeReader();
        }
        Keys.onReleased: {
            if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function")
                root.handleGlobalSleepCombo(event.key, false, event.isAutoRepeat);
        }
        Keys.onPressed: {
            if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function" && root.handleGlobalSleepCombo(event.key, true, event.isAutoRepeat)) {
                event.accepted = true;
                return;
            }
            if (infoRoot.videoFullscreen) return;
            if (infoRoot.isBackEvent(event) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.closeReader();
            } else if (api.keys.isPrevPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.prevArticle();
            } else if (api.keys.isNextPage(event) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.nextArticle();
            } else if ((api.keys.isFilters(event) || api.keys.isDetails(event) || event.key === Qt.Key_X || event.key === Qt.Key_Y) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.cycleReaderTextSize();
            } else if (api.keys.isAccept(event) && !event.isAutoRepeat) {
                event.accepted = true;
                if (infoRoot.activeArticle.hasVideo || infoRoot.readerVideoUrl !== "") {
                    infoRoot.openNewsVideoFullscreen();
                } else {
                    infoRoot.openExternalArticle();
                }
            }
        }

        Rectangle { anchors.fill: parent; color: infoRoot.pageBg }

        // Unified Scrollable Reader: Top Hero Photo + Headline + Paragraphs + Inline Small Photos Move Together
        Flickable {
            id: readerFlick
            anchors {
                top: parent.top; bottom: readerFooter.top; left: parent.left; right: parent.right
            }
            contentWidth: width
            contentHeight: readerStoryWrap.implicitHeight + vpx(28)
            clip: true
            boundsBehavior: Flickable.StopAtBounds

            Behavior on contentY { NumberAnimation { duration: 110; easing.type: Easing.OutCubic } }

            Column {
                id: readerStoryWrap
                width: readerFlick.width
                spacing: vpx(18)

                // Top Hero Photo (48% height) matching NewsGridView.tsx
                Item {
                    id: readerPhotoBox
                    width: parent.width
                    height: Math.round(readerOverlay.height * 0.48)
                    clip: true

                    Rectangle {
                        anchors.fill: parent
                        gradient: Gradient {
                            GradientStop { position: 0.0; color: infoRoot.activeArticle.catColor || "#E60012" }
                            GradientStop { position: 1.0; color: "#111827" }
                        }
                        Image {
                            visible: !readerHeroImg.visible
                            anchors.centerIn: parent; width: vpx(72); height: vpx(72)
                            source: infoRoot.sectionMode === "nso" ? "../assets/images/navigation/ns2_online.svg" : "../assets/images/navigation/ns2_news.svg"
                            fillMode: Image.PreserveAspectFit
                        }
                    }

                    Image {
                        id: readerHeroImg
                        anchors.fill: parent
                        source: infoRoot.readerDisplayImage
                        fillMode: Image.PreserveAspectCrop
                        asynchronous: true
                        cache: true
                        visible: status === Image.Ready && String(infoRoot.readerDisplayImage).indexOf("news_fallback.jpg") === -1
                        transform: Scale {
                            id: heroKenBurnsScale
                            origin.x: readerHeroImg.width / 2
                            origin.y: readerHeroImg.height / 2
                            xScale: 1.0
                            yScale: 1.0
                        }
                        SequentialAnimation {
                            running: infoRoot.readerOpen && !infoRoot.videoFullscreen && readerHeroImg.visible
                            loops: Animation.Infinite
                            ParallelAnimation {
                                NumberAnimation { target: heroKenBurnsScale; property: "xScale"; from: 1.0; to: 1.07; duration: 7000; easing.type: Easing.InOutSine }
                                NumberAnimation { target: heroKenBurnsScale; property: "yScale"; from: 1.0; to: 1.07; duration: 7000; easing.type: Easing.InOutSine }
                            }
                            ParallelAnimation {
                                NumberAnimation { target: heroKenBurnsScale; property: "xScale"; from: 1.07; to: 1.0; duration: 7000; easing.type: Easing.InOutSine }
                                NumberAnimation { target: heroKenBurnsScale; property: "yScale"; from: 1.07; to: 1.0; duration: 7000; easing.type: Easing.InOutSine }
                            }
                        }
                        onStatusChanged: {
                            if (status === Image.Error) {
                                var curUrl = infoRoot.readerFullImage || infoRoot.activeArticle.image || "";
                                if (infoRoot.readerImgRetry === 0 && curUrl.indexOf("http") === 0 && curUrl.indexOf("wsrv.nl") === -1) {
                                    infoRoot.readerImgRetry = 1;
                                    infoRoot.readerDisplayImage = "https://wsrv.nl/?url=" + encodeURIComponent(curUrl) + "&output=jpg&w=1200&q=90&n=-1";
                                } else if (infoRoot.readerImgRetry <= 1) {
                                    infoRoot.readerImgRetry = 2;
                                    infoRoot.readerDisplayImage = "../assets/images/news_fallback.jpg";
                                }
                            }
                        }
                    }

                    Rectangle {
                        anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
                        height: Math.round(parent.height * 0.42)
                        gradient: Gradient {
                            GradientStop { position: 0.0; color: "#00000000" }
                            GradientStop { position: 1.0; color: "#C8000000" }
                        }
                    }

                    // Top-Left Source + Date Pills (matching NewsGridView.tsx)
                    Row {
                        anchors { top: parent.top; left: parent.left; topMargin: vpx(18); leftMargin: screenmargin }
                        spacing: vpx(10)
                        z: 10
                        Rectangle {
                            height: vpx(30); width: rBadgeTxt.implicitWidth + vpx(22); radius: vpx(15)
                            color: "#E60012"
                            Text { id: rBadgeTxt; anchors.centerIn: parent; text: infoRoot.activeArticle.source || "Nintendo"; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        }
                        Rectangle {
                            visible: !!(infoRoot.activeArticle.date && infoRoot.activeArticle.date !== "")
                            height: vpx(30); width: rDateTxt.implicitWidth + vpx(22); radius: vpx(15)
                            color: "#B3000000"
                            Text { id: rDateTxt; anchors.centerIn: parent; text: infoRoot.activeArticle.date || ""; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        }
                    }

                    // Bottom-Right Play Video Pill (matching NewsGridView.tsx, unobstructed hero center)
                    Rectangle {
                        visible: !!(infoRoot.activeArticle.hasVideo || (infoRoot.readerVideoUrl && infoRoot.readerVideoUrl !== ""))
                        anchors { bottom: parent.bottom; right: parent.right; bottomMargin: vpx(16); rightMargin: screenmargin }
                        width: playVidRow.implicitWidth + vpx(32); height: vpx(46); radius: height / 2
                        color: "#E60012"
                        border.width: 1; border.color: "#44FFFFFF"
                        z: 10
                        Row {
                            id: playVidRow
                            anchors.centerIn: parent; spacing: vpx(10)
                            Image {
                                width: vpx(15); height: vpx(16); anchors.verticalCenter: parent.verticalCenter
                                source: "../assets/images/icons/media_play.svg"
                                fillMode: Image.PreserveAspectFit; smooth: true
                            }
                            Text { text: tr("Play Video"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.023); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                        }
                        MouseArea { anchors.fill: parent; onClicked: infoRoot.openNewsVideoFullscreen() }
                    }
                }

                // Story Headline + Complete Paragraphs (Bold larger headline > readable paragraphs)
                Column {
                    id: readerStoryCol
                    width: parent.width - screenmargin * 2
                    anchors.horizontalCenter: parent.horizontalCenter
                    spacing: vpx(14)

                    Text {
                        width: parent.width
                        text: infoRoot.activeArticle.title || ""
                        color: infoRoot.textMain
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.048 * Math.min(1.25, infoRoot.readerFontScale))
                        font.bold: true
                        wrapMode: Text.WordWrap
                        lineHeight: 1.18
                    }

                    Text {
                        visible: infoRoot.readerFetching
                        text: tr("Loading complete story...")
                        color: "#E60012"
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.020)
                        font.bold: true
                    }

                    Rectangle { width: parent.width; height: 1; color: infoRoot.dividerColor }

                    Repeater {
                        model: readerBlocksModel
                        delegate: Text {
                            width: readerStoryCol.width
                            text: model.text || ""
                            color: infoRoot.isDarkPage ? "#E5E7EB" : "#23272F"
                            font.family: titleFont.name
                            font.pixelSize: Math.round(screenheight * 0.024 * infoRoot.readerFontScale * fontScale)
                            wrapMode: Text.WordWrap
                            lineHeight: 1.48
                        }
                    }
                }
            }
        }

        // Reader Bottom Controls
        Item {
            id: readerFooter
            anchors { bottom: parent.bottom; left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
            height: Math.round(screenheight * 0.105)
            Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: infoRoot.dividerColor }

            Row {
                anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                spacing: vpx(10)
                Image { width: vpx(36); height: vpx(26); source: "../assets/images/navigation/ns2_controller_glyph.svg"; fillMode: Image.PreserveAspectFit; smooth: true; anchors.verticalCenter: parent.verticalCenter }
                Text {
                    text: "LB / RB · Prev / Next Story"
                    color: infoRoot.textMuted
                    font.family: titleFont.name
                    font.pixelSize: Math.round(screenheight * 0.020)
                    anchors.verticalCenter: parent.verticalCenter
                }
            }

            Row {
                anchors { right: parent.right; verticalCenter: parent.verticalCenter }
                spacing: vpx(14)

                Item {
                    width: vpx(124); height: vpx(44); anchors.verticalCenter: parent.verticalCenter
                    Rectangle { anchors.fill: parent; radius: vpx(12); color: infoRoot.pillBg; border.width: 1; border.color: infoRoot.dividerColor }
                    Row {
                        anchors.centerIn: parent; spacing: vpx(8)
                        Rectangle { width: vpx(24); height: vpx(24); radius: width / 2; color: infoRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                            Text { anchors.centerIn: parent; text: "X"; color: infoRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
                        }
                        Text { text: tr("Text ") + Math.round(infoRoot.readerFontScale * 100) + "%"; color: infoRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022 * fontScale); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                    }
                    MouseArea { anchors.fill: parent; onClicked: infoRoot.cycleReaderTextSize() }
                }

                Rectangle {
                    width: vpx(148); height: vpx(46); radius: vpx(12)
                    color: "#E60012"
                    anchors.verticalCenter: parent.verticalCenter
                    Row {
                        anchors.centerIn: parent; spacing: vpx(10)
                        Rectangle { width: vpx(24); height: vpx(24); radius: width / 2; color: "#FFFFFF"; anchors.verticalCenter: parent.verticalCenter
                            Text { anchors.centerIn: parent; text: "A"; color: "#E60012"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        }
                        Text { text: tr("Open"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.025); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                    }
                    MouseArea { anchors.fill: parent; onClicked: infoRoot.openExternalArticle() }
                }

                Item {
                    width: vpx(90); height: vpx(44); anchors.verticalCenter: parent.verticalCenter
                    Row {
                        anchors.centerIn: parent; spacing: vpx(8)
                        Rectangle { width: vpx(26); height: vpx(26); radius: width / 2; color: infoRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                            Text { anchors.centerIn: parent; text: "B"; color: infoRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
                        }
                        Text { text: tr("Back"); color: infoRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022); font.bold: true; anchors.verticalCenter: parent.verticalCenter }
                    }
                    MouseArea { anchors.fill: parent; onClicked: infoRoot.closeReader() }
                }
            }
        }
    }

    // Fullscreen Video / Lightweight News TV Overlay (Direct Child of infoRoot so TV Works From Grid OR Reader)
    FocusScope {
        id: newsVideoOverlay
        visible: infoRoot.videoFullscreen
        focus: infoRoot.videoFullscreen
        anchors.fill: parent
        z: 180

        Keys.onReleased: {
            if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function")
                root.handleGlobalSleepCombo(event.key, false, event.isAutoRepeat);
            if (!event.isAutoRepeat) infoRoot.stopNewsCassetteScrub();
        }
        Keys.onPressed: {
            if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function" && root.handleGlobalSleepCombo(event.key, true, event.isAutoRepeat)) {
                event.accepted = true;
                return;
            }
            if (infoRoot.isBackEvent(event) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.stopNewsCassetteScrub();
                if (infoRoot.newsPlayerOsdVisible) {
                    infoRoot.newsPlayerOsdVisible = false;
                    newsOsdHideTimer.stop();
                } else {
                    infoRoot.closeNewsVideoFullscreen();
                }
            } else if ((api.keys.isAccept(event) || event.key === Qt.Key_Space || event.key === Qt.Key_P) && !event.isAutoRepeat) {
                event.accepted = true;
                if (infoRoot.tvMode) {
                    if (infoRoot.newsPlayerOsdVisible) {
                        infoRoot.bumpNewsPlayerOsd();
                        if (infoRoot.tvControlIdx === 0) infoRoot.stepTvVideo(-1);
                        else if (infoRoot.tvControlIdx === 1) infoRoot.toggleNewsVideoPlayPause();
                        else if (infoRoot.tvControlIdx === 2) infoRoot.stepTvVideo(1);
                        else if (infoRoot.tvControlIdx === 3) {
                            infoRoot.newsPlayerAspectMode = (infoRoot.newsPlayerAspectMode + 1) % 4;
                            infoRoot.infoHaptic("toggle");
                            infoRoot.bumpNewsPlayerOsd();
                        }
                    } else {
                        infoRoot.toggleNewsVideoPlayPause();
                    }
                } else {
                    if (!infoRoot.newsPlayerOsdVisible) {
                        infoRoot.newsPlayerControlIdx = 2;
                        infoRoot.bumpNewsPlayerOsd();
                    } else if (infoRoot.newsPlayerControlIdx === 0) {
                        infoRoot.stepTvVideo(-1);
                    } else if (infoRoot.newsPlayerControlIdx === 1) {
                        if (infoRoot.activeVideoStreamUrl !== "" && newsFullVideo.duration > 0) infoRoot.seekFluidlyTo((newsFullVideo.position || 0) - 8000);
                        else infoRoot.bumpNewsPlayerOsd();
                    } else if (infoRoot.newsPlayerControlIdx === 3) {
                        if (infoRoot.activeVideoStreamUrl !== "" && newsFullVideo.duration > 0) infoRoot.seekFluidlyTo((newsFullVideo.position || 0) + 8000);
                        else infoRoot.bumpNewsPlayerOsd();
                    } else if (infoRoot.newsPlayerControlIdx === 4) {
                        infoRoot.stepTvVideo(1);
                    } else if (infoRoot.newsPlayerControlIdx === 5) {
                        infoRoot.newsPlayerAspectMode = (infoRoot.newsPlayerAspectMode + 1) % 4;
                        infoRoot.infoHaptic("toggle");
                        infoRoot.bumpNewsPlayerOsd();
                    } else {
                        infoRoot.toggleNewsVideoPlayPause();
                    }
                }
            } else if (event.key === Qt.Key_Left && !event.isAutoRepeat) {
                event.accepted = true;
                if (infoRoot.tvMode) {
                    if (infoRoot.newsPlayerOsdVisible) {
                        infoRoot.tvControlIdx = (infoRoot.tvControlIdx + 3) % 4;
                        infoRoot.infoHaptic("toggle");
                        infoRoot.bumpNewsPlayerOsd();
                    } else {
                        infoRoot.stepTvVideo(-1);
                    }
                } else {
                    if (!infoRoot.newsPlayerOsdVisible) {
                        infoRoot.newsPlayerControlIdx = 2;
                        infoRoot.bumpNewsPlayerOsd();
                    } else {
                        infoRoot.newsPlayerControlIdx = Math.max(0, infoRoot.newsPlayerControlIdx - 1);
                        infoRoot.infoHaptic("toggle");
                        infoRoot.bumpNewsPlayerOsd();
                    }
                }
            } else if (event.key === Qt.Key_Right && !event.isAutoRepeat) {
                event.accepted = true;
                if (infoRoot.tvMode) {
                    if (infoRoot.newsPlayerOsdVisible) {
                        infoRoot.tvControlIdx = (infoRoot.tvControlIdx + 1) % 4;
                        infoRoot.infoHaptic("toggle");
                        infoRoot.bumpNewsPlayerOsd();
                    } else {
                        infoRoot.stepTvVideo(1);
                    }
                } else {
                    if (!infoRoot.newsPlayerOsdVisible) {
                        infoRoot.newsPlayerControlIdx = 2;
                        infoRoot.bumpNewsPlayerOsd();
                    } else {
                        infoRoot.newsPlayerControlIdx = Math.min(5, infoRoot.newsPlayerControlIdx + 1);
                        infoRoot.infoHaptic("toggle");
                        infoRoot.bumpNewsPlayerOsd();
                    }
                }
            } else if ((event.key === Qt.Key_Up || event.key === Qt.Key_Down) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.bumpNewsPlayerOsd();
            } else if ((api.keys.isPrevPage(event) || event.key === Qt.Key_BracketLeft) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.stepTvVideo(-1);
            } else if ((api.keys.isNextPage(event) || event.key === Qt.Key_BracketRight) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.stepTvVideo(1);
            } else if (event.key === Qt.Key_F9 || event.key === Qt.Key_MediaPrevious) {
                event.accepted = true;
                infoRoot.startNewsCassetteScrub(-1);
            } else if (event.key === Qt.Key_F10 || event.key === Qt.Key_MediaNext) {
                event.accepted = true;
                infoRoot.startNewsCassetteScrub(1);
            } else if ((api.keys.isDetails(event) || event.key === Qt.Key_Y) && !event.isAutoRepeat) {
                event.accepted = true;
                infoRoot.newsPlayerAspectMode = (infoRoot.newsPlayerAspectMode + 1) % 4;
                infoRoot.infoHaptic("toggle");
                infoRoot.bumpNewsPlayerOsd();
            }
        }

        Rectangle { anchors.fill: parent; color: "#000000" }

        // Ambient Clear-to-Frosted Ken Burns Artwork Surroundings (matching NewsGridView.tsx)
        Item {
            id: newsKenBurnsLayer
            anchors.fill: parent
            clip: true
            transformOrigin: Item.Center
            property real kbScale: 1.04
            property real kbX: 0
            property real kbY: 0
            scale: kbScale
            x: kbX
            y: kbY

            SequentialAnimation on kbScale {
                running: infoRoot.videoFullscreen
                loops: Animation.Infinite
                NumberAnimation { from: 1.02; to: 1.10; duration: 9000; easing.type: Easing.InOutSine }
                NumberAnimation { from: 1.10; to: 1.02; duration: 9000; easing.type: Easing.InOutSine }
            }
            SequentialAnimation on kbX {
                running: infoRoot.videoFullscreen
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -vpx(16); duration: 9000; easing.type: Easing.InOutSine }
                NumberAnimation { from: -vpx(16); to: 0; duration: 9000; easing.type: Easing.InOutSine }
            }
            SequentialAnimation on kbY {
                running: infoRoot.videoFullscreen
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -vpx(10); duration: 9000; easing.type: Easing.InOutSine }
                NumberAnimation { from: -vpx(10); to: 0; duration: 9000; easing.type: Easing.InOutSine }
            }

            Image {
                id: newsAmbientImg
                anchors.fill: parent
                source: infoRoot.readerDisplayImage || infoRoot.readerFullImage || infoRoot.activeArticle.image || "../assets/images/news_fallback.jpg"
                fillMode: Image.PreserveAspectCrop
                asynchronous: true
                visible: false
            }
            FastBlur {
                anchors.fill: parent
                source: newsAmbientImg
                radius: (infoRoot.videoLoading || !infoRoot.tvVideoReady) ? 38 : (infoRoot.newsPlayerAspectMode === 1 || infoRoot.newsPlayerAspectMode === 2 ? 22 : 10)
                transparentBorder: false
                opacity: (infoRoot.videoLoading || !infoRoot.tvVideoReady) ? 0.80 : (infoRoot.newsPlayerAspectMode === 1 || infoRoot.newsPlayerAspectMode === 2 ? 0.65 : 0.35)
                Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
            }
        }
        Rectangle {
            anchors.fill: parent
            color: "#090B10"
            opacity: (infoRoot.videoLoading || !infoRoot.tvVideoReady) ? 0.35 : 0.25
            Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
        }

        // Aspect Ratio Video Frame (0=Fit, 1=16:9, 2=4:3, 3=Fill)
        Item {
            id: newsVideoHost
            anchors.centerIn: parent
            width: infoRoot.newsPlayerAspectMode === 2 ? Math.min(parent.width, Math.round(parent.height * 4 / 3))
                 : infoRoot.newsPlayerAspectMode === 1 ? Math.min(parent.width, Math.round(parent.height * 16 / 9))
                 : parent.width
            height: infoRoot.newsPlayerAspectMode === 2 ? Math.min(parent.height, Math.round(parent.width * 3 / 4))
                  : infoRoot.newsPlayerAspectMode === 1 ? Math.min(parent.height, Math.round(parent.width * 9 / 16))
                  : parent.height
            clip: true
            Behavior on width { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }
            Behavior on height { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }

            Video {
                id: newsFullVideo
                anchors.fill: parent
                source: infoRoot.activeVideoStreamUrl
                fillMode: infoRoot.newsPlayerAspectMode === 3 ? VideoOutput.PreserveAspectCrop : VideoOutput.PreserveAspectFit
                autoPlay: true
                muted: false
                volume: 1.0
                visible: infoRoot.activeVideoStreamUrl !== ""
                opacity: infoRoot.tvVideoReady ? 1.0 : 0.0
                Behavior on opacity { NumberAnimation { duration: 450; easing.type: Easing.OutCubic } }
                onStatusChanged: {
                    if (status === MediaPlayer.Loaded || status === MediaPlayer.Buffered) {
                        infoRoot.markTvVideoReady();
                        if (!infoRoot.newsPlayerPaused && playbackState !== MediaPlayer.PlayingState) play();
                    } else if (status === MediaPlayer.InvalidMedia && infoRoot.videoFullscreen) {
                        infoRoot.videoLoading = false;
                        infoRoot.markTvVideoReady();
                    } else if (status === MediaPlayer.EndOfMedia && infoRoot.tvMode) {
                        infoRoot.stepTvVideo(1);
                    }
                }
                onPlaybackStateChanged: {
                    if (playbackState === MediaPlayer.PlayingState) {
                        infoRoot.markTvVideoReady();
                    }
                }
                onErrorChanged: {
                    if (error !== MediaPlayer.NoError && infoRoot.videoFullscreen && infoRoot.activeVideoStreamUrl !== "") {
                        infoRoot.videoLoading = false;
                        infoRoot.markTvVideoReady();
                    }
                }
            }
        }

        // Smooth Frosted Transition Scrim While Switching / Loading (Zero Loading Cards)
        Rectangle {
            anchors.fill: parent
            z: 11
            color: "#59000000"
            opacity: !infoRoot.tvVideoReady ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
        }

        // Subtle Centered Play Glyph Only When Paused
        Image {
            visible: infoRoot.tvVideoReady && infoRoot.newsPlayerPaused
            anchors.centerIn: parent
            z: 12
            width: vpx(46); height: vpx(46)
            source: "../assets/images/icons/media_play.svg"
            sourceSize.width: 64; sourceSize.height: 64
            opacity: 0.85
            layer.enabled: true
            layer.effect: ColorOverlay { color: "#FFFFFF" }
        }

        // Article Embedded Video Top Header Bar ONLY (TV Mode keeps clean edge-to-edge screen, no top bar)
        Rectangle {
            visible: !infoRoot.tvMode && infoRoot.activeVideoTitle !== ""
            opacity: (infoRoot.newsPlayerOsdVisible || infoRoot.newsPlayerPaused || infoRoot.scrubDir !== 0) ? 1.0 : 0.0
            Behavior on opacity { NumberAnimation { duration: 220 } }
            anchors { top: parent.top; left: parent.left; right: parent.right }
            height: vpx(48); z: 16
            color: "#F008090D"
            Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: "#1AFFFFFF" }
            Row {
                anchors { left: parent.left; right: parent.right; verticalCenter: parent.verticalCenter; leftMargin: vpx(20); rightMargin: vpx(20) }
                spacing: vpx(12)
                Text {
                    width: parent.width - vpx(110)
                    text: infoRoot.cleanNewsTitle(infoRoot.activeVideoTitle)
                    color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                    elide: Text.ElideRight
                    anchors.verticalCenter: parent.verticalCenter
                }
                Rectangle {
                    width: vpx(90); height: vpx(30); radius: vpx(6); color: "#E60012"
                    anchors.verticalCenter: parent.verticalCenter
                    Text { anchors.centerIn: parent; text: tr("Exit (B)"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                    MouseArea { anchors.fill: parent; onClicked: infoRoot.closeNewsVideoFullscreen() }
                }
            }
        }

        MouseArea {
            anchors.fill: parent
            z: 5
            onClicked: {
                if (infoRoot.tvMode && infoRoot.newsPlayerOsdVisible) {
                    infoRoot.toggleNewsVideoPlayPause();
                } else {
                    infoRoot.bumpNewsPlayerOsd();
                }
            }
        }

        /* SKL3_NEWS_TV_LOGO */
        // Dual Corner Radial Black-to-Transparent Vignette + 5s Left Title / 10s Right ParadiseTV Logo Lower-Third
        Item {
            anchors.fill: parent
            z: 14
            opacity: (infoRoot.videoFullscreen && (infoRoot.tvLogoOverlayVisible || infoRoot.videoLoading || !infoRoot.tvVideoReady)) ? 1.0 : 0.0
            visible: opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }

            Canvas {
                anchors.fill: parent
                onWidthChanged: requestPaint()
                onHeightChanged: requestPaint()
                onPaint: {
                    var ctx = getContext("2d");
                    ctx.clearRect(0, 0, width, height);
                    var rLeft = Math.max(width, height) * 0.72;
                    var gradL = ctx.createRadialGradient(0, height, 0, 0, height, rLeft);
                    gradL.addColorStop(0.0, "rgba(0, 0, 0, 0.90)");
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
                anchors {
                    left: parent.left; bottom: parent.bottom; leftMargin: vpx(32)
                    bottomMargin: (infoRoot.newsPlayerOsdVisible || infoRoot.newsPlayerPaused || infoRoot.scrubDir !== 0) ? (infoRoot.tvMode ? vpx(88) : vpx(164)) : vpx(28)
                }
                Behavior on anchors.bottomMargin { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
                width: parent.width * 0.64
                spacing: vpx(4)
                opacity: (infoRoot.tvTitleOverlayVisible || infoRoot.videoLoading || !infoRoot.tvVideoReady) ? 1.0 : 0.0
                visible: opacity > 0.01
                Behavior on opacity { NumberAnimation { duration: 650; easing.type: Easing.OutCubic } }
                Text {
                    text: "YOU'RE WATCHING"
                    color: "#CCFFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(16); font.bold: true; font.letterSpacing: 2.4
                }
                Text {
                    width: parent.width
                    text: infoRoot.cleanNewsTitle(infoRoot.activeVideoTitle)
                    color: "#FFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(38); font.bold: true; font.letterSpacing: -1.4
                    wrapMode: Text.WordWrap; maximumLineCount: 2; elide: Text.ElideRight; lineHeight: 1.08
                }
                Text {
                    visible: infoRoot.sectionMode === "news"
                    text: "Today"
                    color: "#CCFFFFFF"
                    font.family: titleFont.name; font.pixelSize: vpx(15); font.bold: true
                }
            }

            Image {
                source: "../assets/images/paradise-tv-logo.png"
                height: Math.max(vpx(68), Math.round(screenheight * 0.135))
                fillMode: Image.PreserveAspectFit
                smooth: true
                anchors {
                    right: parent.right
                    bottom: parent.bottom
                    rightMargin: vpx(32)
                    bottomMargin: (infoRoot.newsPlayerOsdVisible || infoRoot.newsPlayerPaused || infoRoot.scrubDir !== 0) ? (infoRoot.tvMode ? vpx(88) : vpx(164)) : vpx(28)
                }
                Behavior on anchors.bottomMargin { NumberAnimation { duration: 240; easing.type: Easing.OutCubic } }
            }
        }

        // Simple 4-Button Centered Pill Controls for News TV Mode (Prev, Play/Pause, Next, Fit/16:9/4:3/Fill)
        Rectangle {
            id: newsTvSimplePill
            visible: infoRoot.tvMode && opacity > 0.01
            z: 22
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: vpx(24) }
            width: tvPillButtonsRow.implicitWidth + vpx(28)
            height: vpx(46)
            radius: vpx(23)
            color: "#CC0B0C10"
            border.width: 1; border.color: "#28FFFFFF"
            opacity: (infoRoot.newsPlayerOsdVisible || infoRoot.newsPlayerPaused) ? 1.0 : 0.0
            Behavior on opacity { NumberAnimation { duration: 220; easing.type: Easing.OutCubic } }

            Row {
                id: tvPillButtonsRow
                anchors.centerIn: parent
                spacing: vpx(8)

                // 0: Prev
                Rectangle {
                    width: vpx(78); height: vpx(32); radius: vpx(16)
                    color: infoRoot.tvControlIdx === 0 ? "#E60012" : "#22FFFFFF"
                    Row {
                        anchors.centerIn: parent; spacing: vpx(5)
                        Image {
                            width: vpx(13); height: vpx(13); anchors.verticalCenter: parent.verticalCenter
                            source: "../assets/images/icons/media_prev.svg"; sourceSize.width: 28; sourceSize.height: 28
                            layer.enabled: true; layer.effect: ColorOverlay { color: "#FFFFFF" }
                        }
                        Text { anchors.verticalCenter: parent.verticalCenter; text: tr("Prev"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                    }
                    MouseArea { anchors.fill: parent; onClicked: { infoRoot.tvControlIdx = 0; infoRoot.stepTvVideo(-1); infoRoot.bumpNewsPlayerOsd(); } }
                }

                // 1: Play / Pause
                Rectangle {
                    width: vpx(88); height: vpx(32); radius: vpx(16)
                    color: infoRoot.tvControlIdx === 1 ? "#E60012" : "#22FFFFFF"
                    Row {
                        anchors.centerIn: parent; spacing: vpx(5)
                        Image {
                            width: vpx(13); height: vpx(13); anchors.verticalCenter: parent.verticalCenter
                            source: infoRoot.newsPlayerPaused ? "../assets/images/icons/media_play.svg" : "../assets/images/icons/media_pause.svg"
                            sourceSize.width: 28; sourceSize.height: 28
                            layer.enabled: true; layer.effect: ColorOverlay { color: "#FFFFFF" }
                        }
                        Text { anchors.verticalCenter: parent.verticalCenter; text: infoRoot.newsPlayerPaused ? tr("Play") : tr("Pause"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                    }
                    MouseArea { anchors.fill: parent; onClicked: { infoRoot.tvControlIdx = 1; infoRoot.toggleNewsVideoPlayPause(); infoRoot.bumpNewsPlayerOsd(); } }
                }

                // 2: Next
                Rectangle {
                    width: vpx(78); height: vpx(32); radius: vpx(16)
                    color: infoRoot.tvControlIdx === 2 ? "#E60012" : "#22FFFFFF"
                    Row {
                        anchors.centerIn: parent; spacing: vpx(5)
                        Text { anchors.verticalCenter: parent.verticalCenter; text: tr("Next"); color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true }
                        Image {
                            width: vpx(13); height: vpx(13); anchors.verticalCenter: parent.verticalCenter
                            source: "../assets/images/icons/media_next.svg"; sourceSize.width: 28; sourceSize.height: 28
                            layer.enabled: true; layer.effect: ColorOverlay { color: "#FFFFFF" }
                        }
                    }
                    MouseArea { anchors.fill: parent; onClicked: { infoRoot.tvControlIdx = 2; infoRoot.stepTvVideo(1); infoRoot.bumpNewsPlayerOsd(); } }
                }

                // 3: Aspect (Fit / 16:9 / 4:3 / Fill)
                Rectangle {
                    width: vpx(82); height: vpx(32); radius: vpx(16)
                    color: infoRoot.tvControlIdx === 3 ? "#E60012" : "#22FFFFFF"
                    Row {
                        anchors.centerIn: parent; spacing: vpx(5)
                        Rectangle {
                            anchors.verticalCenter: parent.verticalCenter
                            width: infoRoot.newsPlayerAspectMode === 2 ? vpx(13) : vpx(16)
                            height: infoRoot.newsPlayerAspectMode === 1 ? vpx(10) : vpx(12)
                            radius: vpx(2)
                            color: infoRoot.newsPlayerAspectMode === 3 ? "#66FFFFFF" : "transparent"
                            border.width: 1.5; border.color: "#FFFFFF"
                        }
                        Text {
                            anchors.verticalCenter: parent.verticalCenter
                            text: infoRoot.newsPlayerAspectMode === 1 ? "16:9" : (infoRoot.newsPlayerAspectMode === 2 ? "4:3" : (infoRoot.newsPlayerAspectMode === 3 ? tr("Fill") : tr("Fit")))
                            color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: vpx(12); font.bold: true
                        }
                    }
                    MouseArea {
                        anchors.fill: parent
                        onClicked: {
                            infoRoot.tvControlIdx = 3;
                            infoRoot.newsPlayerAspectMode = (infoRoot.newsPlayerAspectMode + 1) % 4;
                            infoRoot.infoHaptic("toggle");
                            infoRoot.bumpNewsPlayerOsd();
                        }
                    }
                }
            }
        }

        // Flat Dark Nintendo UserSelectOverlay-Style Lower-Third Media Player Controls (Article Fullscreen Video)
        Rectangle {
            id: newsPlayerLowerThird
            z: 20
            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
            height: vpx(148)
            color: "#EB22242A"
            border.width: 1
            border.color: "#3B3F4A"
            opacity: (!infoRoot.tvMode && (infoRoot.newsPlayerOsdVisible || infoRoot.newsPlayerPaused || infoRoot.scrubDir !== 0)) ? 1.0 : 0.0
            visible: !infoRoot.tvMode && opacity > 0.01
            Behavior on opacity { NumberAnimation { duration: 300; easing.type: Easing.OutCubic } }

            Column {
                anchors { fill: parent; leftMargin: vpx(28); rightMargin: vpx(28); topMargin: vpx(14); bottomMargin: vpx(14) }
                spacing: vpx(14)

                // Row 1: Fluid Click & Drag Scrubber + Start - End Time
                Row {
                    width: parent.width
                    height: vpx(26)
                    spacing: vpx(12)

                    Text {
                        width: vpx(58)
                        anchors.verticalCenter: parent.verticalCenter
                        text: infoRoot.formatVideoMs(newsFullVideo.position)
                        color: "#FFFFFF"
                        font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                    }
                    Rectangle {
                        id: newsScrubTrack
                        width: parent.width - vpx(140); height: vpx(10); radius: vpx(5)
                        anchors.verticalCenter: parent.verticalCenter
                        color: "#3CFFFFFF"
                        Rectangle {
                            height: parent.height; radius: vpx(5); color: "#E60012"
                            width: (newsFullVideo.duration > 0)
                                ? Math.max(vpx(10), Math.min(parent.width, parent.width * (newsFullVideo.position / newsFullVideo.duration)))
                                : 0
                        }
                        MouseArea {
                            anchors { fill: parent; topMargin: -vpx(14); bottomMargin: -vpx(14) }
                            onPressed: {
                                if (newsFullVideo.duration > 0) infoRoot.seekFluidlyTo((mouse.x / width) * newsFullVideo.duration);
                            }
                            onPositionChanged: {
                                if (pressed && newsFullVideo.duration > 0) {
                                    var r = Math.max(0, Math.min(1, mouse.x / width));
                                    infoRoot.seekFluidlyTo(r * newsFullVideo.duration);
                                }
                            }
                        }
                    }
                    Text {
                        width: vpx(58)
                        horizontalAlignment: Text.AlignRight
                        anchors.verticalCenter: parent.verticalCenter
                        text: infoRoot.formatVideoMs(newsFullVideo.duration)
                        color: "#A1A1AA"
                        font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true
                    }
                }

                // Row 2: Way Bigger Flat Nintendo Black Media Buttons (Vector SVG Icons + ColorOverlay)
                Item {
                    width: parent.width
                    height: vpx(72)

                    Row {
                        anchors.centerIn: parent
                        spacing: vpx(16)

                        // Prev News Video (L1)
                        Rectangle {
                            width: vpx(76); height: vpx(58); radius: vpx(12)
                            color: infoRoot.newsPlayerControlIdx === 0 ? "#383C46" : "#2C2F37"
                            border.width: infoRoot.newsPlayerControlIdx === 0 ? vpx(2.5) : 1
                            border.color: infoRoot.newsPlayerControlIdx === 0 ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(22); height: vpx(22)
                                source: "../assets/images/icons/media_prev.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#FFFFFF" }
                            }
                            MouseArea { anchors.fill: parent; onClicked: { infoRoot.newsPlayerControlIdx = 0; infoRoot.stepTvVideo(-1); } }
                        }

                        // Rewind (Fluid Hold)
                        Rectangle {
                            width: vpx(82); height: vpx(58); radius: vpx(12)
                            color: (infoRoot.scrubDir < 0 || infoRoot.newsPlayerControlIdx === 1) ? "#383C46" : "#2C2F37"
                            border.width: (infoRoot.scrubDir < 0 || infoRoot.newsPlayerControlIdx === 1) ? vpx(2.5) : 1
                            border.color: (infoRoot.scrubDir < 0 || infoRoot.newsPlayerControlIdx === 1) ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(24); height: vpx(24)
                                source: "../assets/images/icons/media_rw.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#FFFFFF" }
                            }
                            MouseArea {
                                anchors.fill: parent
                                onPressed: { infoRoot.newsPlayerControlIdx = 1; infoRoot.startNewsCassetteScrub(-1); }
                                onReleased: infoRoot.stopNewsCassetteScrub()
                                onCanceled: infoRoot.stopNewsCassetteScrub()
                            }
                        }

                        // Big Central Flat Play / Pause
                        Rectangle {
                            width: vpx(110); height: vpx(64); radius: vpx(14)
                            color: infoRoot.newsPlayerControlIdx === 2 ? "#383C46" : "#2C2F37"
                            border.width: infoRoot.newsPlayerControlIdx === 2 ? vpx(2.5) : 1
                            border.color: infoRoot.newsPlayerControlIdx === 2 ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(26); height: vpx(26)
                                source: (!infoRoot.newsPlayerPaused && newsFullVideo.playbackState === MediaPlayer.PlayingState)
                                    ? "../assets/images/icons/media_pause.svg"
                                    : "../assets/images/icons/media_play.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#FFFFFF" }
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: { infoRoot.newsPlayerControlIdx = 2; infoRoot.toggleNewsVideoPlayPause(); }
                            }
                        }

                        // Fast Forward (Fluid Hold)
                        Rectangle {
                            width: vpx(82); height: vpx(58); radius: vpx(12)
                            color: (infoRoot.scrubDir > 0 || infoRoot.newsPlayerControlIdx === 3) ? "#383C46" : "#2C2F37"
                            border.width: (infoRoot.scrubDir > 0 || infoRoot.newsPlayerControlIdx === 3) ? vpx(2.5) : 1
                            border.color: (infoRoot.scrubDir > 0 || infoRoot.newsPlayerControlIdx === 3) ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(24); height: vpx(24)
                                source: "../assets/images/icons/media_ff.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#FFFFFF" }
                            }
                            MouseArea {
                                anchors.fill: parent
                                onPressed: { infoRoot.newsPlayerControlIdx = 3; infoRoot.startNewsCassetteScrub(1); }
                                onReleased: infoRoot.stopNewsCassetteScrub()
                                onCanceled: infoRoot.stopNewsCassetteScrub()
                            }
                        }

                        // Next News Video (R1)
                        Rectangle {
                            width: vpx(76); height: vpx(58); radius: vpx(12)
                            color: infoRoot.newsPlayerControlIdx === 4 ? "#383C46" : "#2C2F37"
                            border.width: infoRoot.newsPlayerControlIdx === 4 ? vpx(2.5) : 1
                            border.color: infoRoot.newsPlayerControlIdx === 4 ? "#FFFFFF" : "#3B3F4A"
                            Image {
                                anchors.centerIn: parent; width: vpx(22); height: vpx(22)
                                source: "../assets/images/icons/media_next.svg"
                                sourceSize.width: 48; sourceSize.height: 48
                                layer.enabled: true
                                layer.effect: ColorOverlay { color: "#FFFFFF" }
                            }
                            MouseArea { anchors.fill: parent; onClicked: { infoRoot.newsPlayerControlIdx = 4; infoRoot.stepTvVideo(1); } }
                        }
                    }

                    // Single In-Place Aspect Ratio Icon (Zero Text)
                    Rectangle {
                        anchors { right: parent.right; verticalCenter: parent.verticalCenter }
                        width: vpx(68); height: vpx(58); radius: vpx(12)
                        color: infoRoot.newsPlayerControlIdx === 5 ? "#383C46" : "#2C2F37"
                        border.width: infoRoot.newsPlayerControlIdx === 5 ? vpx(2.5) : 1
                        border.color: infoRoot.newsPlayerControlIdx === 5 ? "#FFFFFF" : "#3B3F4A"
                        Rectangle {
                            anchors.centerIn: parent
                            width: infoRoot.newsPlayerAspectMode === 0 ? vpx(32)
                                 : infoRoot.newsPlayerAspectMode === 1 ? vpx(28)
                                 : infoRoot.newsPlayerAspectMode === 2 ? vpx(18)
                                 : vpx(22)
                            height: infoRoot.newsPlayerAspectMode === 0 ? vpx(20)
                                  : infoRoot.newsPlayerAspectMode === 1 ? vpx(16)
                                  : infoRoot.newsPlayerAspectMode === 2 ? vpx(18)
                                  : vpx(15)
                            radius: vpx(3)
                            color: infoRoot.newsPlayerAspectMode === 3 ? "#66FFFFFF" : "transparent"
                            border.width: 2; border.color: "#FFFFFF"
                        }
                        MouseArea {
                            anchors.fill: parent
                            onClicked: {
                                infoRoot.newsPlayerControlIdx = 5;
                                infoRoot.newsPlayerAspectMode = (infoRoot.newsPlayerAspectMode + 1) % 4;
                                infoRoot.infoHaptic("toggle");
                                infoRoot.bumpNewsPlayerOsd();
                            }
                        }
                    }
                }
            }
        }
    }
}
