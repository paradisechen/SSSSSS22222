// skylineOS 2 — SuspendScreen.qml (Nintendo Switchboard Lock Screen)
import QtQuick 2.12
import QtGraphicalEffects 1.0
import "qrc:/qmlutils" as PegasusUtils
import "../utils.js" as Utils
import "../layer_home"

Item {
    id: suspendRoot
    width: parent.width
    height: parent.height

    property int pressCount: 0
    property int requiredPresses: 3
    property bool unlocking: false
    property int kenBurnsIdx: 0
    property string timeString: Qt.formatTime(new Date(), settings.timeFormat === "12hr" ? "h:mm AP" : "hh:mm")
    property bool isDarkLock: (settings.appearanceMode === "Dark") || (settings.appearanceMode === "Auto" && settings.darkMode === "Yes")
    property color lockBg: isDarkLock ? "#B807080B" : "#C4EBEBEB"
    property color lockInk: isDarkLock ? "#FFFFFF" : "#1E1E1E"
    property color lockDotColor: isDarkLock ? "#FFFFFF" : "#111111"
    property color lockABadgeBg: isDarkLock ? "#FFFFFF" : "#1E1E1E"
    property color lockABadgeInk: isDarkLock ? "#07080B" : "#FFFFFF"

    focus: true

    property bool liveNewsLoaded: false
    property bool isFetchingNews: false
    property int fetchGeneration: 0
    property real lastNewsFetchMs: 0

    function toSafeNewsImg(url) {
        if (!url) return "";
        var s = String(url).trim();
        if (s.indexOf("//") === 0) s = "https:" + s;
        if (s.indexOf("http://") === 0) s = "https://" + s.slice(7);
        if (s.indexOf("https://") !== 0) return s;
        if (s.indexOf("wsrv.nl") >= 0) return s;
        return "https://wsrv.nl/?url=" + encodeURIComponent(s) + "&output=jpg&w=800&q=85&n=-1";
    }

    function getLocationCountry() {
        if (typeof api !== "undefined" && api.memory && api.memory.has("NEWS_LOCATION_COUNTRY")) {
            var savedC = String(api.memory.get("NEWS_LOCATION_COUNTRY") || "").trim();
            if (savedC !== "") return savedC;
        }
        return "Puerto Rico";
    }

    function buildLocationNewsUrls(countryName) {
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
            "https://www.bing.com/news/search?q=" + encodeURIComponent(c + " local news") + "&format=rss",
            "https://news.google.com/rss/search?q=" + encodeURIComponent(c + " news") + "&hl=en-US&gl=US&ceid=US:en",
            "https://www.bing.com/news/search?q=" + encodeURIComponent(c + " noticias locales") + "&format=rss"
        ];
    }

    property var fallbackTopNews: [
        {
            title: "Local & Regional Headlines",
            image: "../assets/images/news_fallback.jpg",
            rawImage: "../assets/images/news_fallback.jpg",
            accent: "#0284C7"
        },
        {
            title: "Community & Weather Updates",
            image: "../assets/images/news_fallback.jpg",
            rawImage: "../assets/images/news_fallback.jpg",
            accent: "#E60012"
        },
        {
            title: "Local Economy & Culture Briefings",
            image: "../assets/images/news_fallback.jpg",
            rawImage: "../assets/images/news_fallback.jpg",
            accent: "#059669"
        }
    ]

    ListModel { id: topNewsModel }

    Timer {
        id: newsRetryTimer
        interval: 10000
        repeat: true
        running: suspendRoot.visible && !suspendRoot.liveNewsLoaded
        onTriggered: {
            if (!suspendRoot.isFetchingNews) suspendRoot.loadTopNews();
        }
    }

    function applyParsedNews(itemsArr, markLive) {
        if (!itemsArr || itemsArr.length === 0) return false;
        topNewsModel.clear();
        for (var j = 0; j < 3; j++) {
            var srcItem = itemsArr[j] || fallbackTopNews[j];
            var img = srcItem.image ? toSafeNewsImg(srcItem.image) : fallbackTopNews[j].image;
            var rawImg = srcItem.rawImage || srcItem.image || fallbackTopNews[j].image;
            topNewsModel.append({
                title: String(srcItem.title || fallbackTopNews[j].title),
                image: img || fallbackTopNews[j].image,
                rawImage: rawImg || fallbackTopNews[j].image,
                accent: srcItem.accent || srcItem.catColor || fallbackTopNews[j].accent
            });
        }
        if (markLive) {
            liveNewsLoaded = true;
            lastNewsFetchMs = Date.now();
        }
        return true;
    }

    function tryLoadCachedSharedNews() {
        if (typeof api === "undefined" || !api.memory) return false;
        var locKey = getLocationCountry().toLowerCase();
        var keys = ["SLEEP_LOC_NEWS_CACHE::" + locKey, "FEED_CACHE::news::location::" + locKey];
        for (var k = 0; k < keys.length; k++) {
            if (!api.memory.has(keys[k])) continue;
            try {
                var parsed = JSON.parse(String(api.memory.get(keys[k])));
                if (parsed && Array.isArray(parsed.items) && parsed.items.length >= 2) {
                    applyParsedNews(parsed.items.slice(0, 3), false);
                    var freshEnough = parsed.ts && (Date.now() - parsed.ts) < 300000;
                    if (freshEnough) {
                        liveNewsLoaded = true;
                        lastNewsFetchMs = parsed.ts;
                    }
                    return true;
                }
            } catch (e) {}
        }
        return false;
    }

    function resetLock() {
        pressCount = 0;
        unlocking = false;
        timeString = Qt.formatTime(new Date(), settings.timeFormat === "12hr" ? "h:mm AP" : "hh:mm");
        tryLoadCachedSharedNews();
        var nowMs = Date.now();
        if (!liveNewsLoaded || topNewsModel.count === 0 || (nowMs - lastNewsFetchMs > 300000)) {
            loadTopNews();
        }
    }

    function decodeEntities(str) {
        if (!str) return "";
        return String(str)
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, "\"")
            .replace(/&#39;|&apos;/g, "\x27")
            .replace(/&nbsp;/g, " ");
    }

    function applyFallbackNews() {
        var loc = getLocationCountry();
        topNewsModel.clear();
        for (var i = 0; i < fallbackTopNews.length; i++) {
            var fb = fallbackTopNews[i];
            topNewsModel.append({
                title: (i === 0 ? (loc + " · ") : "") + fb.title,
                image: fb.image,
                rawImage: fb.rawImage,
                accent: fb.accent
            });
        }
    }

    function xhrGetNewsWithTimeout(url, timeoutMs, onDone) {
        var xhr = new XMLHttpRequest();
        var settled = false;
        var tObj = Qt.createQmlObject('import QtQuick 2.12; Timer { interval: ' + (timeoutMs || 4500) + '; repeat: false; running: true }', suspendRoot, "sbNewsTimeout_" + Math.floor(Math.random() * 100000));
        function finish(ok, txt) {
            if (settled) return;
            settled = true;
            if (tObj) { try { tObj.stop(); tObj.destroy(); } catch (e) {} }
            onDone(ok, txt);
        }
        if (tObj) {
            tObj.triggered.connect(function() {
                if (!settled) {
                    try { xhr.abort(); } catch (e) {}
                    finish(false, "");
                }
            });
        }
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== XMLHttpRequest.DONE || settled) return;
            finish(xhr.status >= 200 && xhr.status < 400 && !!xhr.responseText, xhr.responseText || "");
        };
        xhr.onerror = function() { finish(false, ""); };
        xhr.open("GET", url);
        try { xhr.setRequestHeader("Accept", "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"); } catch (eH) {}
        xhr.send();
    }

    function fetchTopNewsUrls(urls, idx, genId) {
        if (genId !== fetchGeneration) return;
        if (idx >= urls.length) {
            isFetchingNews = false;
            if (topNewsModel.count === 0) applyFallbackNews();
            return;
        }
        xhrGetNewsWithTimeout(urls[idx], 4500, function(ok, xml) {
            if (genId !== fetchGeneration) return;
            if (ok && xml) {
                var itemRe = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
                var match;
                var parsed = [];
                while ((match = itemRe.exec(xml)) !== null && parsed.length < 3) {
                    var blk = match[0];
                    var tm = blk.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i);
                    var title = tm ? decodeEntities(tm[1]).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
                    if (!title) continue;
                    var im = blk.match(/<News:Image>([^<]+)<\/News:Image>/i)
                          || blk.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i)
                          || blk.match(/<enclosure[^>]+url=["']([^"']+)["']/i)
                          || blk.match(/<img[^>]+src=["']([^"']+)["']/i);
                    var rawImg = (im && im[1]) ? decodeEntities(im[1]).trim() : "";
                    if (/spacer|1x1|pixel|blank\.png|favicon|logo/i.test(rawImg)) rawImg = "";
                    var safeImg = rawImg ? toSafeNewsImg(rawImg) : fallbackTopNews[parsed.length].image;
                    parsed.push({
                        title: title,
                        image: safeImg,
                        rawImage: rawImg || fallbackTopNews[parsed.length].image,
                        accent: fallbackTopNews[parsed.length].accent
                    });
                }
                if (parsed.length >= 2) {
                    while (parsed.length < 3) parsed.push(fallbackTopNews[parsed.length]);
                    applyParsedNews(parsed, true);
                    isFetchingNews = false;
                    if (typeof api !== "undefined" && api.memory) {
                        try {
                            var locSaveKey = getLocationCountry().toLowerCase();
                            api.memory.set("SLEEP_LOC_NEWS_CACHE::" + locSaveKey, JSON.stringify({ ts: Date.now(), items: parsed.slice(0, 3) }));
                        } catch (eSave) {}
                    }
                    return;
                }
            }
            fetchTopNewsUrls(urls, idx + 1, genId);
        });
    }

    function loadTopNews() {
        if (isFetchingNews) return;
        var hadCached = tryLoadCachedSharedNews();
        if (!hadCached && topNewsModel.count === 0) applyFallbackNews();
        isFetchingNews = true;
        fetchGeneration += 1;
        fetchTopNewsUrls(buildLocationNewsUrls(getLocationCountry()), 0, fetchGeneration);
    }

    function triggerAdvancePress() {
        if (unlocking) return;
        pressCount = Math.min(requiredPresses, pressCount + 1);
        pressFeedback.restart();
        if (typeof triggerHaptic === "function") triggerHaptic("toggle");
        if (pressCount >= requiredPresses) {
            unlocking = true;
            selectSfx.play();
            unlockTimer.restart();
        } else {
            navSound.play();
        }
    }

    Component.onCompleted: {
        loadTopNews();
    }

    onVisibleChanged: {
        if (visible) {
            resetLock();
        }
    }

    Timer {
        interval: 30000
        running: suspendRoot.visible
        repeat: true
        triggeredOnStart: true
        onTriggered: suspendRoot.timeString = Qt.formatTime(new Date(), settings.timeFormat === "12hr" ? "h:mm AP" : "hh:mm")
    }

    Timer {
        id: kenBurnsCycleTimer
        interval: 6500
        running: suspendRoot.visible && topNewsModel.count > 0
        repeat: true
        onTriggered: {
            suspendRoot.kenBurnsIdx = (suspendRoot.kenBurnsIdx + 1) % Math.max(1, topNewsModel.count);
        }
    }

    Timer {
        id: unlockTimer
        interval: 170
        repeat: false
        onTriggered: {
            suspendRoot.pressCount = 0;
            suspendRoot.unlocking = false;
            if (typeof restoreAfterSleep === "function") restoreAfterSleep();
            else showHomeScreen();
        }
    }

    // KEN BURNS TOP-3 HEADLINE NEWS FROSTED GLASS BACKGROUND LAYER
    Item {
        id: kbBackdropContainer
        anchors.fill: parent
        clip: true
        z: 0

        Image {
            id: kbBgSrc
            anchors.centerIn: parent
            width: parent.width
            height: parent.height
            property string activeImg: {
                if (topNewsModel.count > 0) {
                    var it = topNewsModel.get(suspendRoot.kenBurnsIdx % topNewsModel.count);
                    if (it && it.image) return it.image;
                }
                return "../assets/images/news_fallback.jpg";
            }
            source: activeImg
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
            cache: true
            visible: false
            onStatusChanged: {
                if (status === Image.Error && source !== "../assets/images/news_fallback.jpg") {
                    source = "../assets/images/news_fallback.jpg";
                }
            }
        }

        Item {
            id: kbMotionWrap
            anchors.fill: parent
            scale: 1.06
            SequentialAnimation on scale {
                running: suspendRoot.visible
                loops: Animation.Infinite
                NumberAnimation { from: 1.02; to: 1.15; duration: 6400; easing.type: Easing.InOutSine }
                NumberAnimation { from: 1.15; to: 1.02; duration: 6400; easing.type: Easing.InOutSine }
            }
            SequentialAnimation on x {
                running: suspendRoot.visible
                loops: Animation.Infinite
                NumberAnimation { from: -16; to: 16; duration: 9200; easing.type: Easing.InOutSine }
                NumberAnimation { from: 16; to: -16; duration: 9200; easing.type: Easing.InOutSine }
            }
            FastBlur {
                anchors.fill: parent
                source: kbBgSrc
                radius: 34
                transparentBorder: false
            }
        }

        Rectangle {
            anchors.fill: parent
            color: suspendRoot.isDarkLock ? "#6607080B" : "#40EBEBEB"
        }
    }

    // LEFT DARK SIDEBAR: "- / +" + "Nintendo Switchboard" + 3 Top News Cards (Frosted Translucent)
    Rectangle {
        id: switchboardSidebar
        anchors { top: parent.top; bottom: parent.bottom; left: parent.left }
        width: Math.round(parent.width * 0.275)
        color: suspendRoot.isDarkLock ? "#D9111216" : "#DC191A1E"
        z: 1
        Rectangle {
            visible: suspendRoot.isDarkLock
            anchors { top: parent.top; bottom: parent.bottom; right: parent.right }
            width: 1
            color: "#22242C"
        }

        // Top "- / +" + "Nintendo Switchboard" Header
        Item {
            id: sbHeader
            anchors { top: parent.top; left: parent.left; right: parent.right }
            height: Math.round(parent.height * 0.22)

            Column {
                anchors.centerIn: parent
                spacing: vpx(6)

                Row {
                    anchors.horizontalCenter: parent.horizontalCenter
                    spacing: vpx(10)

                    Rectangle {
                        width: vpx(26); height: vpx(7); radius: vpx(1)
                        color: "#FFFFFF"
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Text {
                        text: "/"
                        color: "#52525B"
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.056)
                        font.weight: Font.Light
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Item {
                        width: vpx(26); height: vpx(26)
                        anchors.verticalCenter: parent.verticalCenter
                        Rectangle { anchors.centerIn: parent; width: vpx(26); height: vpx(7); color: "#FFFFFF" }
                        Rectangle { anchors.centerIn: parent; width: vpx(7); height: vpx(26); color: "#FFFFFF" }
                    }
                }

                Text {
                    anchors.horizontalCenter: parent.horizontalCenter
                    text: "Nintendo Switchboard"
                    color: "#F3F4F6"
                    font.family: titleFont.name
                    font.pixelSize: Math.round(screenheight * 0.025)
                    font.weight: Font.Normal
                }
            }
        }

        // 3 Top News Cards
        Column {
            anchors {
                top: sbHeader.bottom
                bottom: parent.bottom
                left: parent.left
                right: parent.right
                leftMargin: Math.round(switchboardSidebar.width * 0.13)
                rightMargin: Math.round(switchboardSidebar.width * 0.13)
                bottomMargin: Math.round(parent.height * 0.05)
            }
            spacing: Math.round(parent.height * 0.022)

            Repeater {
                model: topNewsModel
                delegate: Item {
                    width: parent.width
                    height: Math.floor((parent.height - Math.round(suspendRoot.height * 0.044)) / 3)

                    Rectangle {
                        anchors.fill: parent
                        radius: vpx(4)
                        color: "#2C2E36"
                        clip: true

                        Rectangle {
                            anchors.fill: parent
                            gradient: Gradient {
                                GradientStop { position: 0.0; color: model.accent || "#E60012" }
                                GradientStop { position: 1.0; color: "#111827" }
                            }
                        }

                        Image {
                            id: sbNewsImg
                            anchors.fill: parent
                            property int retryStage: 0
                            property string baseSource: model.image || "../assets/images/news_fallback.jpg"
                            onBaseSourceChanged: {
                                retryStage = 0;
                                source = baseSource;
                            }
                            source: baseSource
                            fillMode: Image.PreserveAspectCrop
                            asynchronous: true
                            cache: true
                            visible: status === Image.Ready
                            onStatusChanged: {
                                if (status === Image.Error) {
                                    if (retryStage === 0 && model.rawImage && model.rawImage !== source) {
                                        retryStage = 1;
                                        source = model.rawImage;
                                    } else if (retryStage <= 1 && source !== "../assets/images/news_fallback.jpg") {
                                        retryStage = 2;
                                        source = "../assets/images/news_fallback.jpg";
                                    }
                                }
                            }
                        }

                        Rectangle {
                            anchors.fill: parent
                            gradient: Gradient {
                                GradientStop { position: 0.0; color: "#10000000" }
                                GradientStop { position: 0.45; color: "#45000000" }
                                GradientStop { position: 1.0; color: "#DD000000" }
                            }
                        }

                        Text {
                            anchors {
                                left: parent.left
                                right: parent.right
                                bottom: parent.bottom
                                leftMargin: vpx(10)
                                rightMargin: vpx(10)
                                bottomMargin: vpx(8)
                            }
                            text: model.title
                            color: "#FFFFFF"
                            font.family: titleFont.name
                            font.pixelSize: Math.round(screenheight * 0.020)
                            font.bold: true
                            wrapMode: Text.WordWrap
                            maximumLineCount: 2
                            elide: Text.ElideRight
                            lineHeight: 1.15
                        }
                    }
                }
            }
        }
    }

    // RIGHT LOCK PANEL (Translucent Frosted Overlay over Ken Burns Headline News)
    Rectangle {
        id: lockPanel
        anchors { top: parent.top; bottom: parent.bottom; left: switchboardSidebar.right; right: parent.right }
        color: suspendRoot.lockBg
        z: 1

        // Top-Right Flat Status Bar (shows %, Battery, Charging, Wi-Fi when enabled or battery <= 20% / charging)
        Row {
            anchors {
                top: parent.top
                right: parent.right
                topMargin: Math.round(screenheight * 0.0472)
                rightMargin: vpx(44)
            }
            spacing: vpx(12)

            property int battPct: isNaN(api.device.batteryPercent) ? 100 : Math.round(api.device.batteryPercent > 1 ? api.device.batteryPercent : api.device.batteryPercent * 100)
            property bool battCharging: Boolean(api.device.batteryCharging)
            property bool battAlert: !battCharging && !isNaN(api.device.batteryPercent) && battPct <= 20

            Text {
                text: suspendRoot.timeString
                color: suspendRoot.lockInk
                font.family: titleFont.name
                font.weight: Font.Normal
                font.pixelSize: Math.round(screenheight * 0.036 * fontScale)
                anchors.verticalCenter: parent.verticalCenter
            }

            Image {
                width: Math.round(screenheight * 0.036)
                height: width
                anchors.verticalCenter: parent.verticalCenter
                fillMode: Image.PreserveAspectFit
                source: "../assets/images/navigation/wifi.svg"
                sourceSize.width: 64
                sourceSize.height: 64
                visible: settings.showWifi === "Yes"
                layer.enabled: true
                layer.effect: ColorOverlay {
                    color: suspendRoot.lockInk
                    antialiasing: true
                }
            }

            Row {
                spacing: vpx(6)
                anchors.verticalCenter: parent.verticalCenter
                visible: !isNaN(api.device.batteryPercent)

                Text {
                    text: parent.parent.battPct + "%"
                    color: parent.parent.battAlert ? "#F87171" : (parent.parent.battCharging ? "#34D399" : suspendRoot.lockInk)
                    font.family: titleFont.name
                    font.weight: parent.parent.battAlert ? Font.Bold : Font.Normal
                    font.pixelSize: Math.round(screenheight * 0.036 * fontScale)
                    anchors.verticalCenter: parent.verticalCenter
                    visible: settings.batteryPercentSetting === "Yes" || parent.parent.battCharging || parent.parent.battAlert
                }

                BatteryIcon {
                    width: Math.round(screenheight * 0.0433)
                    height: width / 1.5
                    anchors.verticalCenter: parent.verticalCenter
                    level: parent.parent.battPct
                    layer.enabled: true
                    layer.effect: ColorOverlay {
                        color: parent.parent.battAlert ? "#F87171" : (parent.parent.battCharging ? "#34D399" : suspendRoot.lockInk)
                        antialiasing: true
                    }
                }

                Image {
                    height: Math.round(screenheight * 0.032)
                    width: height * 0.7
                    anchors.verticalCenter: parent.verticalCenter
                    fillMode: Image.PreserveAspectFit
                    source: "../assets/images/charging.svg"
                    sourceSize.width: 64
                    sourceSize.height: 64
                    smooth: true
                    visible: parent.parent.battCharging
                    layer.enabled: true
                    layer.effect: ColorOverlay {
                        color: "#34D399"
                        antialiasing: true
                    }
                }
            }
        }

        // Center HOME Menu Icon + "HOME Menu" + 3 Progressive Dots
        Column {
            anchors.centerIn: parent
            anchors.verticalCenterOffset: -vpx(16)
            spacing: vpx(18)

            // Large Circular Outline HOME Button
            Rectangle {
                id: homeCircleBtn
                width: Math.round(screenheight * 0.195)
                height: width
                radius: width / 2
                color: "transparent"
                border.width: Math.max(3, Math.round(screenheight * 0.0085))
                border.color: suspendRoot.lockInk
                anchors.horizontalCenter: parent.horizontalCenter

                // Crisp Vector HOME House Icon (SVG Image + ColorOverlay for Dark/Light HUD)
                Image {
                    id: homeGlyphIcon
                    anchors.centerIn: parent
                    width: Math.round(parent.width * 0.56)
                    height: width
                    source: "../assets/images/navigation/ns2_switchboard_home.svg"
                    fillMode: Image.PreserveAspectFit
                    smooth: true
                    sourceSize: Qt.size(128, 128)
                    layer.enabled: true
                    layer.effect: ColorOverlay {
                        color: suspendRoot.lockInk
                        antialiasing: true
                    }
                }
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                text: "HOME Menu"
                color: suspendRoot.lockInk
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.029)
                font.weight: Font.Normal
            }

            // 3 Dots appearing progressively below HOME logo as user presses A (1..3)
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: vpx(16)
                height: vpx(18)

                Repeater {
                    model: suspendRoot.requiredPresses
                    delegate: Rectangle {
                        property bool lit: index < suspendRoot.pressCount
                        width: vpx(14)
                        height: vpx(14)
                        radius: width / 2
                        color: suspendRoot.lockDotColor
                        anchors.verticalCenter: parent.verticalCenter
                        opacity: lit ? 1.0 : 0.0
                        scale: lit ? 1.0 : 0.35

                        Behavior on opacity { NumberAnimation { duration: 130 } }
                        Behavior on scale { NumberAnimation { duration: 170; easing.type: Easing.OutBack } }
                    }
                }
            }
        }

        // Bottom Center "(A) Start"
        Row {
            anchors {
                bottom: parent.bottom
                horizontalCenter: parent.horizontalCenter
                bottomMargin: Math.round(screenheight * 0.095)
            }
            spacing: vpx(12)

            Rectangle {
                width: Math.round(screenheight * 0.052)
                height: width
                radius: width / 2
                color: suspendRoot.lockABadgeBg
                anchors.verticalCenter: parent.verticalCenter

                Text {
                    anchors.centerIn: parent
                    text: "A"
                    color: suspendRoot.lockABadgeInk
                    font.family: titleFont.name
                    font.pixelSize: Math.round(screenheight * 0.028)
                    font.bold: true
                }
            }

            Text {
                text: tr("Start")
                color: suspendRoot.lockInk
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.044)
                font.weight: Font.Normal
                anchors.verticalCenter: parent.verticalCenter
            }
        }

        MouseArea {
            anchors.fill: parent
            onClicked: suspendRoot.triggerAdvancePress()
        }
    }

    SequentialAnimation {
        id: pressFeedback
        NumberAnimation {
            target: homeCircleBtn
            property: "scale"
            to: 0.91
            duration: 70
        }
        NumberAnimation {
            target: homeCircleBtn
            property: "scale"
            to: 1.0
            duration: 140
            easing.type: Easing.OutBack
        }
    }

    Keys.onBackPressed: {
        event.accepted = true;
        suspendRoot.pressCount = 0;
        suspendRoot.unlocking = false;
        if (typeof restoreAfterSleep === "function") restoreAfterSleep();
        else showHomeScreen();
    }

    Keys.onPressed: {
        if (event.isAutoRepeat) {
            event.accepted = true;
            return;
        }
        if (api.keys.isAccept(event) || event.key === Qt.Key_Return || event.key === Qt.Key_Enter || event.key === Qt.Key_Space) {
            event.accepted = true;
            suspendRoot.triggerAdvancePress();
        } else if (api.keys.isCancel(event) || event.key === Qt.Key_B || event.key === Qt.Key_Backspace) {
            event.accepted = true;
            suspendRoot.pressCount = 0;
        }
    }
}
