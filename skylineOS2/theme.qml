// skylineOS v2
// Se un giorno mi leggerai, sappi che ti amo, Molly. Addio 24/05/2012 - 04/09/2026

import QtQuick 2.12
import QtQuick.Layouts 1.3
import SortFilterProxyModel 0.2
import QtMultimedia 5.9
import QtGraphicalEffects 1.0
import "qrc:/qmlutils" as PegasusUtils
import "utils.js" as Utils
import "translations.js" as Tr
import "layer_home"
import "layer_grid"
import "layer_settings"
import "layer_help"
import "layer_buttons"
import "layer_detail"
import "Lists"
import "layer_2ds"
import "global" as Global
import "resources" as Resources

FocusScope {
    id: root


    // Single-launch debounce lock to prevent duplicate am start intents in Pegasus
    property bool isLaunching: false
    property bool launchingNow: false
    Timer {
        id: launchDebounceTimer
        interval: 3500
        repeat: false
        onTriggered: {
            root.isLaunching = false;
            root.launchingNow = false;
        }
    }

    property var _hapticSectionFx: null
    property var _hapticBumpFx: null
    property var _hapticToggleFx: null
    property var _hapticLaunchFx: null

    function triggerHaptic(kind) {
        try {
            if (typeof settings !== "undefined" && settings && settings.hapticsEnabled === "No") return;
            var k = String(kind || "toggle");
            var fx = null;
            var dur = 10;
            var inten = 0.25;
            var fade = 5;
            if (k === "section") {
                fx = _hapticSectionFx;
                dur = 14; inten = 0.34; fade = 7;
            } else if (k === "bump") {
                fx = _hapticBumpFx;
                dur = 12; inten = 0.30; fade = 6;
            } else if (k === "launch") {
                fx = _hapticLaunchFx;
                dur = 16; inten = 0.40; fade = 8;
            } else {
                fx = _hapticToggleFx;
                dur = 10; inten = 0.25; fade = 5;
            }
            if (!fx) {
                fx = Qt.createQmlObject(
                    'import QtFeedback 5.0; HapticsEffect { attackIntensity: 0.0; attackTime: 0; intensity: ' + inten + '; duration: ' + dur + '; fadeTime: ' + fade + '; fadeIntensity: 0.0 }',
                    root,
                    "haptic_" + k
                );
                if (k === "section") _hapticSectionFx = fx;
                else if (k === "bump") _hapticBumpFx = fx;
                else if (k === "launch") _hapticLaunchFx = fx;
                else _hapticToggleFx = fx;
            }
            if (fx && typeof fx.start === "function") fx.start();
        } catch (eH) {}
    }

    function stopAllUiSfxExceptLaunch() {
        var sfxList = [navSound, toSoftware, fillList, backSfx, homeSfx, turnOnSfx, turnOffSfx, selectSfx, settingsSfx, menuNavSfx, borderSfx, storeSfx, detailSfx, feedSfx, browserSfx, backlogSfx, cloudSfx, albumSfx, filesSfx, standbySfx, allSoftSfx, userSfx, newUserSfx];
        for (var i = 0; i < sfxList.length; i++) {
            try {
                if (sfxList[i] && typeof sfxList[i].stop === "function") sfxList[i].stop();
            } catch (eSfx) {}
        }
    }

    function playCassetteLaunch() {
        stopAllUiSfxExceptLaunch();
        triggerHaptic("launch");
        if (typeof launchSfx !== "undefined" && launchSfx) launchSfx.play();
    }

    property bool lastSleepWasAuto: false
    property var autoSleepReturnState: null
    property real lastActivityMs: Date.now()
    readonly property bool shouldPauseAutoSleep: root.state !== "homescreen"
        || root.gameDetailOpen
        || root.launchingNow
        || root.isLaunching
        || (typeof homeScreen !== "undefined" && homeScreen && homeScreen.expandedPanelOpen)
        || (typeof userSelectOverlay !== "undefined" && userSelectOverlay && userSelectOverlay.isOpen)
        || (typeof gameEditOverlay !== "undefined" && gameEditOverlay && gameEditOverlay.isOpen)
        || (typeof globalSwitchKeyboard !== "undefined" && globalSwitchKeyboard && globalSwitchKeyboard.isOpen)
        || (typeof browserScreen !== "undefined" && browserScreen && browserScreen.fullscreenVideo)
        || (typeof infoScreen !== "undefined" && infoScreen && infoScreen.videoFullscreen)
        || (typeof storeScreen !== "undefined" && storeScreen && storeScreen.fullscreenVideo)

    function markUserActivity() {
        lastActivityMs = Date.now();
    }

    onStateChanged: markUserActivity()
    onGameDetailOpenChanged: markUserActivity()

    Timer {
        id: globalAutoSleepTimer
        interval: 1000
        repeat: true
        running: (settings.autoSleepSeconds || 0) > 0 && !root.shouldPauseAutoSleep
        onTriggered: {
            if ((Date.now() - root.lastActivityMs) >= ((settings.autoSleepSeconds || 30) * 1000)) {
                root.triggerAutoSleep();
            }
        }
    }

    property string liveClockText: Qt.formatTime(new Date(), (settings && settings.timeFormat === "12hr") ? "h:mm AP" : "hh:mm")
    readonly property int liveBatteryPct: (typeof api !== "undefined" && api.device && !isNaN(api.device.batteryPercent)) ? Math.round(api.device.batteryPercent > 1 ? api.device.batteryPercent : api.device.batteryPercent * 100) : 100
    property bool batteryOverlayRevealed: false
    property bool _lastBatteryCharging: (typeof api !== "undefined" && api.device) ? Boolean(api.device.batteryCharging) : false
    property int _lastBatteryZone: 0
    readonly property bool globalBatteryOverlayActive: root.state !== "suspendscreen" && typeof api !== "undefined" && api.device && root.batteryOverlayRevealed

    function revealBatteryOverlay() {
        batteryOverlayRevealed = true;
        globalBatteryRevealTimer.restart();
    }

    onLiveBatteryPctChanged: {
        var zone = (liveBatteryPct <= 10) ? 2 : (liveBatteryPct <= 20 ? 1 : 0);
        if (zone > 0 && zone !== _lastBatteryZone) {
            revealBatteryOverlay();
        }
        _lastBatteryZone = zone;
    }

    property string _lastChimeHourKey: ""

    Timer {
        id: globalBatteryRevealTimer
        interval: 3500
        repeat: false
        onTriggered: root.batteryOverlayRevealed = false
    }

    Timer {
        id: globalClockTimer
        interval: 10000
        repeat: true
        running: true
        triggeredOnStart: true
        onTriggered: {
            var now = new Date();
            root.liveClockText = Qt.formatTime(now, (settings && settings.timeFormat === "12hr") ? "h:mm AP" : "hh:mm");
            var chg = (typeof api !== "undefined" && api.device) ? Boolean(api.device.batteryCharging) : false;
            if (chg !== root._lastBatteryCharging) {
                root._lastBatteryCharging = chg;
                root.revealBatteryOverlay();
            }
            if (now.getMinutes() === 0) {
                var hk = now.getFullYear() + "-" + now.getMonth() + "-" + now.getDate() + "-" + now.getHours();
                if (root._lastChimeHourKey !== hk) {
                    root._lastChimeHourKey = hk;
                    if (root.state !== "homescreen") root.revealBatteryOverlay();
                }
            }
        }
    }

    // Load settings
    property var settings: {
        return {
            gameBackground: api.memory.has("Game Background") ? api.memory.get("Game Background") : "Screenshot",
            timeFormat: api.memory.has("Time Format") ? api.memory.get("Time Format") : "12hr",
            wordWrap: api.memory.has("Word Wrap on Titles") ? api.memory.get("Word Wrap on Titles") : "Yes",
            batteryPercentSetting: api.memory.has("Display Battery Percentage") ? api.memory.get("Display Battery Percentage") : "No",
            enableDropShadows: api.memory.has("Enable DropShadows") ? api.memory.get("Enable DropShadows") : "Yes",
            showWifi: api.memory.has("Display Wifi Icon") ? api.memory.get("Display Wifi Icon") : "Yes",
            username: api.memory.has("Username") ? api.memory.get("Username") : "",
            darkMode: api.memory.has("Dark Mode") ? api.memory.get("Dark Mode") : "Yes",
            homeCardSize: api.memory.has("Home Card Size") ? api.memory.get("Home Card Size") : "35",
            softCount: api.memory.has("Max games on Home Screen") ? parseInt(api.memory.get("Max games on Home Screen")) : 12,
            playBGM: api.memory.has("Background Music") ? api.memory.get("Background Music") : "No",
            showFeed: api.memory.has("Feed Button Show") ? api.memory.get("Feed Button Show") : "Yes",
            showStore: api.memory.has("Store Button Show") ? api.memory.get("Store Button Show") : "Yes",
            showGallery: api.memory.has("Gallery Button Show") ? api.memory.get("Gallery Button Show") : "Yes",
            showController: api.memory.has("Controller Button Show") ? api.memory.get("Controller Button Show") : "Yes",
            showSettings: api.memory.has("Settings Button Show") ? api.memory.get("Settings Button Show") : "Yes",
            showSuspend: api.memory.has("Suspend Button Show") ? api.memory.get("Suspend Button Show") : "Yes",
            bgTransparency: api.memory.has("Background Transparency") ? api.memory.get("Background Transparency") : "70",
            bgBlur: api.memory.has("Background Blur") ? parseInt(api.memory.get("Background Blur")) : 25,
            steamGridDBAPIKey: api.memory.has("SteamGridDB API Key") ? api.memory.get("SteamGridDB API Key") : "",
            RAWGKey: api.memory.has("RAWG API Key") ? api.memory.get("RAWG API Key") : "",
            multiUser: api.memory.has("Multi User") ? api.memory.get("Multi User") : "No",
            exophaseID: api.memory.has("Exophase User ID") ? api.memory.get("Exophase User ID") : "",
            uiSoundsEnabled: api.memory.has("UI Sounds") ? api.memory.get("UI Sounds") : "Yes",
            hapticsEnabled: api.memory.has("Haptic Feedback") ? api.memory.get("Haptic Feedback") : "Yes",
            appearanceMode: api.memory.has("Appearance Polarity") ? api.memory.get("Appearance Polarity") : "Dark",
            hudThemeId: api.memory.has("HUD Theme Accent") ? api.memory.get("HUD Theme Accent") : "Auto",
            browserMode: api.memory.has("Browser Mode") ? api.memory.get("Browser Mode") : "in-app",
            browserLink: (api.memory.has("Browser default link") && api.memory.get("Browser default link") !== "") ? api.memory.get("Browser default link") : "https://www.nintendo.com",
            borderGap720: api.memory.has("Border Gap") ? parseInt(api.memory.get("Border Gap")) : 7,
            borderThick720: api.memory.has("Border Width") ? parseInt(api.memory.get("Border Width")) : 6,
            cardSpacingRatio: api.memory.has("Cover Spacing") ? parseFloat(api.memory.get("Cover Spacing")) : 0.140,
            dockHeightPct: api.memory.has("Dock Size Pct") ? parseFloat(api.memory.get("Dock Size Pct")) : 13.3,
            activeCharacter: (api.memory.has("ns2_active_character") && api.memory.get("ns2_active_character") !== "") ? api.memory.get("ns2_active_character") : "mario",
            photosDirectory: (api.memory.has("Photos Directory") && api.memory.get("Photos Directory") !== "") ? api.memory.get("Photos Directory") : ((api.memory.has("Gallery Folder Label") && api.memory.get("Gallery Folder Label") !== "") ? api.memory.get("Gallery Folder Label") : "/storage/emulated/0/Pictures"),
            downloadsLocation: (api.memory.has("Downloads Location") && api.memory.get("Downloads Location") !== "") ? String(api.memory.get("Downloads Location")) : "/storage/emulated/0/Download/ParadiseTV",
            autoSleepSeconds: api.memory.has("Auto Sleep Seconds") ? parseInt(api.memory.get("Auto Sleep Seconds")) : 30,
            themeVersion: (api.memory.has("SKL3_INSTALLED_VERSION") && api.memory.get("SKL3_INSTALLED_VERSION") !== "") ? String(api.memory.get("SKL3_INSTALLED_VERSION")) : "3.1.0",
            themeUpdateUrl: (api.memory.has("Theme Update URL") && api.memory.get("Theme Update URL") !== "") ? String(api.memory.get("Theme Update URL")) : "",
            systemFontScale: api.memory.has("System Font Scale") ? parseInt(api.memory.get("System Font Scale")) : 90,
            allSoftCols: api.memory.has("All Software Columns") ? parseInt(api.memory.get("All Software Columns")) : 6,
            brightnessPct: api.memory.has("Brightness Pct") ? parseInt(api.memory.get("Brightness Pct")) : 100,
            artworkColorSync: api.memory.has("Artwork Color Sync") ? String(api.memory.get("Artwork Color Sync")) : "Active"
        };
    }

    // number of games that appear on the homescreen, not including the All Software button
    property int softCount: settings.softCount

    //Hidden apps
    property var hiddenApps: api.memory.has("HiddenApps") ? api.memory.get("HiddenApps") : []

    property int gameOverrideVersion: 0

    function getGameTitle(game) {
        if (!game) return "";
        var orig = String(game.title || "");
        var key = "CUSTOM_TITLE::" + orig;
        if (api.memory.has(key)) {
            var v = String(api.memory.get(key) || "").trim();
            if (v !== "") return v;
        }
        return orig;
    }

    function getGameCover(game) {
        if (!game) return "";
        var orig = String(game.title || "");
        var key = "CUSTOM_COVER::" + orig;
        if (api.memory.has(key)) {
            var v = String(api.memory.get(key) || "").trim();
            if (v !== "") return v;
        }
        if (!game.assets) return "";
        return game.assets.boxFront || game.assets.tile || game.assets.poster || game.assets.banner || game.assets.cartridge || "";
    }

    function getGameBg(game) {
        if (!game) return "";
        var orig = String(game.title || "");
        var key = "CUSTOM_BG::" + orig;
        if (api.memory.has(key)) {
            var v = String(api.memory.get(key) || "").trim();
            if (v !== "") return v;
        }
        if (!game.assets) return "";
        var shot = (game.assets.screenshots && game.assets.screenshots.length > 0) ? game.assets.screenshots[0] : "";
        return game.assets.background || shot || game.assets.banner || "";
    }

    function getGameConsole(game) {
        if (!game) return "";
        var orig = String(game.title || "");
        var key = "CUSTOM_CONSOLE::" + orig;
        if (api.memory.has(key)) {
            var v = String(api.memory.get(key) || "").trim();
            if (v !== "") return v;
        }
        return (game.collections && game.collections.count > 0) ? String(game.collections.get(0).name || "") : "";
    }

    function getGameYear(game) {
        if (!game) return "";
        var orig = String(game.title || "");
        var key = "CUSTOM_YEAR::" + orig;
        if (api.memory.has(key)) {
            var v = String(api.memory.get(key) || "").trim();
            if (v !== "") return v;
        }
        if (game.release) {
            var yr = new Date(game.release).getFullYear();
            if (!isNaN(yr) && yr > 1950) return String(yr);
        }
        return "";
    }

    function recordGamePlayer(game) {
        if (!game || !game.title) return;
        var uname = (pendingLauncherUser !== "") ? pendingLauncherUser : currentUsername();
        if (!uname || uname === "") uname = "Mario";
        var charId = api.memory.has("ns2_active_character") ? String(api.memory.get("ns2_active_character") || "mario") : "mario";
        var pKey = "GAME_PLAYERS::" + game.title;
        var list = [];
        if (api.memory.has(pKey)) {
            try {
                var parsed = JSON.parse(String(api.memory.get(pKey)));
                if (Array.isArray(parsed)) list = parsed;
            } catch (e) { list = []; }
        }
        var found = false;
        for (var i = 0; i < list.length; i++) {
            if (list[i] && list[i].name === uname) {
                list[i].charId = charId;
                found = true;
                break;
            }
        }
        if (!found) list.push({ name: uname, charId: charId });
        api.memory.set(pKey, JSON.stringify(list));
    }

    function markGameLaunched(game) {
        if (!game || !game.title) return;
        var title = String(game.title);
        var cover = getGameCover(game);
        var prevSeq = api.memory.has("PLAY_SEQ_COUNTER") ? parseInt(api.memory.get("PLAY_SEQ_COUNTER")) : 0;
        if (isNaN(prevSeq)) prevSeq = 0;
        var nextSeq = prevSeq + 1;
        api.memory.set("PLAY_SEQ_COUNTER", String(nextSeq));
        api.memory.set("PLAY_SEQ::" + title, String(nextSeq));
        api.memory.set("LAST_PLAYED_TITLE", title);
        api.memory.set("LAST_PLAYED_COVER", cover);
        api.memory.set("LAST_PLAYED_AT::" + title, "In session");
    }

    ListHomeRecent {
        id: listRecent
        max: 10
    }
    ListLastPlayed {
        id: listByLastPlayed
    }
    ListMostPlayed {
        id: listByMostPlayed
    }
    ListPublisher {
        id: listByPublisher
    }
    ListFavorites {
        id: listFavorites
    }
    ListAllGames {
        id: listByTitle
    }
    Resources.Music {
        id: music
    }

    property int currentCollection: api.memory.has('Last Collection') ? api.memory.get('Last Collection') : -1
    property int nextCollection: api.memory.has('Last Collection') ? api.memory.get('Last Collection') : -1
    property var currentGame
    property bool gameDetailOpen: false
    property real detailOriginX: 0
    property real detailOriginY: 0
    property real detailOriginWidth: 100
    property real detailOriginHeight: 100
    property var softwareList: [listByLastPlayed, listByMostPlayed, listByTitle, listByPublisher, listFavorites]
    property int sortByIndex: api.memory.has('sortIndex') ? api.memory.get('sortIndex') : 0
    property string searchtext
    property string softwareSearch: ""
    property bool wordWrap: (settings.wordWrap === "Yes") ? true : false
    property bool showPercent: (settings.batteryPercentSetting === "Yes") ? true : false
    property bool enableDropShadows: (settings.enableDropShadows === "Yes") ? true : false
    property bool playBGM: (settings.playBGM === "Yes") ? true : false
    property bool multiUserEnabled: (settings.multiUser === "Yes") ? true : false

    property string language: api.memory.has("Language") ? api.memory.get("Language") : "en"

    function tr(text, arg) {
        return Tr.translate(language, text, arg);
    }

    onNextCollectionChanged: {
        changeCollection();
    }

    function changeCollection() {
        if (nextCollection != currentCollection) {
            currentCollection = nextCollection;
            searchtext = "";
            //gameGrid.currentIndex = 0;
        }
    }

    property int collectionIndex: 0
    property int currentGameIndex: 0
    property int screenmargin: vpx(30)
    property real screenwidth: width
    property real screenheight: height
    property bool widescreen: ((height / width) < 0.7)
    property real helpbarheight: Math.round(screenheight * 0.1041) // Calculated manually based on mockup
    property bool darkThemeActive
    property real fontScale: (settings && settings.systemFontScale) ? Math.max(0.85, Math.min(1.35, settings.systemFontScale / 100.0)) : 1.0
    function refreshSettings() {
        language = api.memory.has("Language") ? api.memory.get("Language") : "en";
        settings = {
            gameBackground: api.memory.has("Game Background") ? api.memory.get("Game Background") : "Screenshot",
            timeFormat: api.memory.has("Time Format") ? api.memory.get("Time Format") : "12hr",
            wordWrap: api.memory.has("Word Wrap on Titles") ? api.memory.get("Word Wrap on Titles") : "Yes",
            batteryPercentSetting: api.memory.has("Display Battery Percentage") ? api.memory.get("Display Battery Percentage") : "No",
            enableDropShadows: api.memory.has("Enable DropShadows") ? api.memory.get("Enable DropShadows") : "Yes",
            showWifi: api.memory.has("Display Wifi Icon") ? api.memory.get("Display Wifi Icon") : "Yes",
            username: api.memory.has("Username") ? api.memory.get("Username") : "",
            darkMode: api.memory.has("Dark Mode") ? api.memory.get("Dark Mode") : "Yes",
            homeCardSize: api.memory.has("Home Card Size") ? api.memory.get("Home Card Size") : "35",
            softCount: api.memory.has("Max games on Home Screen") ? parseInt(api.memory.get("Max games on Home Screen")) : 12,
            playBGM: api.memory.has("Background Music") ? api.memory.get("Background Music") : "No",
            showFeed: api.memory.has("Feed Button Show") ? api.memory.get("Feed Button Show") : "Yes",
            showStore: api.memory.has("Store Button Show") ? api.memory.get("Store Button Show") : "Yes",
            showGallery: api.memory.has("Gallery Button Show") ? api.memory.get("Gallery Button Show") : "Yes",
            showController: api.memory.has("Controller Button Show") ? api.memory.get("Controller Button Show") : "Yes",
            showSettings: api.memory.has("Settings Button Show") ? api.memory.get("Settings Button Show") : "Yes",
            showSuspend: api.memory.has("Suspend Button Show") ? api.memory.get("Suspend Button Show") : "Yes",
            bgTransparency: api.memory.has("Background Transparency") ? api.memory.get("Background Transparency") : "70",
            bgBlur: api.memory.has("Background Blur") ? parseInt(api.memory.get("Background Blur")) : 25,
            steamGridDBAPIKey: api.memory.has("SteamGridDB API Key") ? api.memory.get("SteamGridDB API Key") : "",
            RAWGKey: api.memory.has("RAWG API Key") ? api.memory.get("RAWG API Key") : "",
            multiUser: api.memory.has("Multi User") ? api.memory.get("Multi User") : "No",
            exophaseID: api.memory.has("Exophase User ID") ? api.memory.get("Exophase User ID") : "",
            uiSoundsEnabled: api.memory.has("UI Sounds") ? api.memory.get("UI Sounds") : "Yes",
            hapticsEnabled: api.memory.has("Haptic Feedback") ? api.memory.get("Haptic Feedback") : "Yes",
            appearanceMode: api.memory.has("Appearance Polarity") ? api.memory.get("Appearance Polarity") : "Dark",
            hudThemeId: api.memory.has("HUD Theme Accent") ? api.memory.get("HUD Theme Accent") : "Auto",
            browserMode: api.memory.has("Browser Mode") ? api.memory.get("Browser Mode") : "in-app",
            browserLink: (api.memory.has("Browser default link") && api.memory.get("Browser default link") !== "") ? api.memory.get("Browser default link") : "https://www.nintendo.com",
            borderGap720: api.memory.has("Border Gap") ? parseInt(api.memory.get("Border Gap")) : 7,
            borderThick720: api.memory.has("Border Width") ? parseInt(api.memory.get("Border Width")) : 6,
            cardSpacingRatio: api.memory.has("Cover Spacing") ? parseFloat(api.memory.get("Cover Spacing")) : 0.140,
            dockHeightPct: api.memory.has("Dock Size Pct") ? parseFloat(api.memory.get("Dock Size Pct")) : 13.3,
            activeCharacter: (api.memory.has("ns2_active_character") && api.memory.get("ns2_active_character") !== "") ? api.memory.get("ns2_active_character") : "mario",
            photosDirectory: (api.memory.has("Photos Directory") && api.memory.get("Photos Directory") !== "") ? api.memory.get("Photos Directory") : ((api.memory.has("Gallery Folder Label") && api.memory.get("Gallery Folder Label") !== "") ? api.memory.get("Gallery Folder Label") : "/storage/emulated/0/Pictures"),
            downloadsLocation: (api.memory.has("Downloads Location") && api.memory.get("Downloads Location") !== "") ? String(api.memory.get("Downloads Location")) : "/storage/emulated/0/Download/ParadiseTV",
            autoSleepSeconds: api.memory.has("Auto Sleep Seconds") ? parseInt(api.memory.get("Auto Sleep Seconds")) : 30,
            themeVersion: (api.memory.has("SKL3_INSTALLED_VERSION") && api.memory.get("SKL3_INSTALLED_VERSION") !== "") ? String(api.memory.get("SKL3_INSTALLED_VERSION")) : "3.1.0",
            themeUpdateUrl: (api.memory.has("Theme Update URL") && api.memory.get("Theme Update URL") !== "") ? String(api.memory.get("Theme Update URL")) : "",
            systemFontScale: api.memory.has("System Font Scale") ? parseInt(api.memory.get("System Font Scale")) : 90,
            allSoftCols: api.memory.has("All Software Columns") ? parseInt(api.memory.get("All Software Columns")) : 6,
            brightnessPct: api.memory.has("Brightness Pct") ? parseInt(api.memory.get("Brightness Pct")) : 100,
            artworkColorSync: api.memory.has("Artwork Color Sync") ? String(api.memory.get("Artwork Color Sync")) : "Active"
        };
    }

    function showSoftwareScreen() {
        /*homeScreen.visible = false;
        softwareScreen.visible = true;*/
        refreshSettings();
        if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
        triggerHaptic("section");
        softwareScreen.focus = true;
        allSoftSfx.play();
    }

    function showSettingsScreen(tabIdx) {
        if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
        triggerHaptic("section");
        if (typeof tabIdx === "number")
            settingsScreen.openTab(tabIdx);
        settingsScreen.focus = true;
        settingsSfx.play();
    }

    function openUserSelect(title, cb) {
        triggerHaptic("bump");
        userSfx.play();
        userSelectOverlay.open(title || "¿Quién está jugando?", cb || null);
    }

    function openGameEdit(game, fromDetail) {
        if (!game) return;
        triggerHaptic("bump");
        selectSfx.play();
        gameEditOverlay.open(game, Boolean(fromDetail));
    }

    function showSatelliteProfileScreen(n) {
        triggerHaptic("section");
        settingsSfx.play();
        satelliteProfileScreen.open(n);
    }

    function showNewProfileScreen() {
        triggerHaptic("section");
        newUserSfx.play();
        newProfileScreen.open();
    }

    property bool _sleepMinusHeld: false
    property bool _sleepPlusHeld: false

    Timer {
        id: selectSleepTimer
        interval: 3000
        repeat: false
        onTriggered: {
            if (root.state !== "suspendscreen" && !globalSwitchKeyboard.isOpen) {
                root._sleepMinusHeld = false;
                showButtonScreen("suspend");
            }
        }
    }

    function openSwitchKeyboard(title, initialText, allowUrlKeys, maxLen, onCommit, onCancel) {
        globalSwitchKeyboard.open(title, initialText, allowUrlKeys, maxLen, onCommit, function() {
            if (onCancel) onCancel();
            restoreActiveScreenFocus();
        });
    }

    function restoreActiveScreenFocus() {
        if (root.launchingNow || root.state === "playgame" || root.state === "playsoftware") {
            return;
        }
        if (globalSwitchKeyboard.isOpen) {
            globalSwitchKeyboard.forceActiveFocus();
            return;
        }
        if (userSelectOverlay.isOpen) {
            userSelectOverlay.forceActiveFocus();
            return;
        }
        if (gameEditOverlay.isOpen) {
            gameEditOverlay.forceActiveFocus();
            return;
        }
        if (gameDetailOpen) {
            gameDetailScreen.forceActiveFocus();
            return;
        }
        if (softwareScreen.visible)
            softwareScreen.forceActiveFocus();
        else if (settingsScreen.visible)
            settingsScreen.forceActiveFocus();
        else if (storeScreen.visible)
            storeScreen.forceActiveFocus();
        else if (infoScreen.visible)
            infoScreen.forceActiveFocus();
        else if (browserScreen.visible)
            browserScreen.forceActiveFocus();
        else if (gameShareScreen.visible)
            gameShareScreen.forceActiveFocus();
        else if (chatScreen.visible)
            chatScreen.forceActiveFocus();
        else if (albumScreen.visible)
            albumScreen.forceActiveFocus();
        else if (backlogScreen.visible)
            backlogScreen.forceActiveFocus();
        else if (suspendScreen.visible)
            suspendScreen.forceActiveFocus();
        else if (homeScreen && typeof homeScreen.restoreLastFocus === "function")
            homeScreen.restoreLastFocus();
        else if (homeScreen && typeof homeScreen.focusCarousel === "function")
            homeScreen.focusCarousel();
        else
            homeScreen.forceActiveFocus();
    }

    function handleGlobalSleepCombo(key, isPressed, isRepeat) {
        var isSelect = (key === Qt.Key_Minus || key === Qt.Key_Underscore || key === Qt.Key_Select || key === Qt.Key_MediaPrevious);
        var isStart = (key === Qt.Key_Plus || key === Qt.Key_Equal || key === Qt.Key_Menu || key === Qt.Key_MediaNext);
        if (isSelect) {
            if (isPressed && !isRepeat) {
                _sleepMinusHeld = true;
                if (root.state !== "suspendscreen" && !selectSleepTimer.running)
                    selectSleepTimer.start();
            } else if (!isPressed && !isRepeat) {
                _sleepMinusHeld = false;
                selectSleepTimer.stop();
            }
        }
        if (isStart && !isRepeat) _sleepPlusHeld = isPressed;
        if (isPressed && _sleepMinusHeld && _sleepPlusHeld) {
            _sleepMinusHeld = false;
            _sleepPlusHeld = false;
            selectSleepTimer.stop();
            if (root.state !== "suspendscreen") {
                showButtonScreen("suspend");
            }
            return true;
        }
        return false;
    }

    property string browserReturnScreen: "homescreen"

    function openInThemeBrowser(url) {
        if (root.state === "storescreen" || root.state === "infoscreen" || root.state === "settingsscreen")
            browserReturnScreen = root.state;
        else
            browserReturnScreen = "homescreen";
        if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
        triggerHaptic("section");
        browserScreen.focus = true;
        browserSfx.play();
        if (url && url !== "")
            browserScreen.navigate(url, true);
    }

    function closeInThemeBrowser() {
        refreshSettings();
        if (browserReturnScreen === "storescreen") {
            storeScreen.focus = true;
            return;
        }
        if (browserReturnScreen === "infoscreen") {
            infoScreen.focus = true;
            return;
        }
        if (browserReturnScreen === "settingsscreen") {
            settingsScreen.focus = true;
            return;
        }
        showHomeScreen();
    }

    function showButtonScreen(menu) {
        if (menu !== "suspend") {
            if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
            triggerHaptic("section");
        }
        switch (menu) {
        case "nso":
            infoScreen.openSection("nso");
            infoScreen.focus = true;
            feedSfx.play();
            break;
        case "info":
            infoScreen.openSection("news");
            infoScreen.focus = true;
            feedSfx.play();
            break;
        case "chat":
            chatScreen.focus = true;
            feedSfx.play();
            break;
        case "store":
            storeScreen.focus = true;
            storeSfx.play();
            break;
        case "album":
            albumScreen.focus = true;
            albumSfx.play();
            break;
        case "gameshare":
            gameShareScreen.focus = true;
            selectSfx.play();
            break;
        case "browser":
            browserReturnScreen = "homescreen";
            browserScreen.goHome();
            browserScreen.focus = true;
            browserSfx.play();
            break;
        case "earthbrowser":
            browserSfx.play();
            Qt.openUrlExternally("https://www.google.com");
            break;
        case "backlog":
            backlogScreen.focus = true;
            backlogSfx.play();
            break;
        case "suspend":
            root.lastSleepWasAuto = false;
            root.autoSleepReturnState = null;
            if (typeof api !== "undefined" && api.memory) api.memory.set("EXPLICIT_SLEEP_LOCK", "1");
            lockToSleepMode(true);
            break;
        default:
            break;
        }
    }

    function triggerAutoSleep() {
        if (root.state === "suspendscreen" || root.shouldPauseAutoSleep) return;
        root.autoSleepReturnState = captureMultitaskPayload();
        root.lastSleepWasAuto = true;
        if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
        lockToSleepMode(true);
    }

    function restoreAfterSleep() {
        refreshSettings();
        markUserActivity();
        if (root.lastSleepWasAuto && root.autoSleepReturnState) {
            var saved = root.autoSleepReturnState;
            root.lastSleepWasAuto = false;
            root.autoSleepReturnState = null;
            if (restoreMultitaskState(saved)) return;
        }
        root.lastSleepWasAuto = false;
        root.autoSleepReturnState = null;
        showHomeScreen();
    }

    property bool deviceLockedPending: false

    function lockToSleepMode(playSfx) {
        gameDetailOpen = false;
        if (typeof infoScreen !== "undefined" && infoScreen) {
            if (infoScreen.videoFullscreen && typeof infoScreen.closeNewsVideoFullscreen === "function")
                infoScreen.closeNewsVideoFullscreen();
            infoScreen.readerOpen = false;
        }
        if (typeof browserScreen !== "undefined" && browserScreen) {
            if (browserScreen.fullscreenVideo && typeof browserScreen.destroyFullscreenPlayer === "function") {
                browserScreen.destroyFullscreenPlayer();
                browserScreen.fullscreenVideo = false;
            }
        }
        if (typeof userSelectOverlay !== "undefined" && userSelectOverlay && userSelectOverlay.isOpen && typeof userSelectOverlay.closeOverlay === "function")
            userSelectOverlay.closeOverlay();
        if (typeof gameEditOverlay !== "undefined" && gameEditOverlay && gameEditOverlay.isOpen && typeof gameEditOverlay.closeOverlay === "function")
            gameEditOverlay.closeOverlay();

        if (typeof suspendScreen.resetLock === "function") suspendScreen.resetLock();
        suspendScreen.visible = true;
        suspendScreen.opacity = 1;
        suspendScreen.focus = true;
        homeScreen.focus = false;
        root.state = "suspendscreen";
        Qt.callLater(function() { suspendScreen.forceActiveFocus(); });
        if (playSfx && typeof standbySfx !== "undefined") standbySfx.play();
    }

    function openGameDetail(originItem, game) {
        if (!originItem || !game)
            return;
        if (homeScreen) homeScreen.dockWasFocused = false;
        triggerHaptic("section");
        var pos = originItem.mapToItem(root, 0, 0);
        detailOriginX = pos.x;
        detailOriginY = pos.y;
        detailOriginWidth = originItem.width;
        detailOriginHeight = originItem.height;
        currentGame = game;
        gameDetailOpen = true;
        gameDetailScreen.forceActiveFocus();
        gameDetailScreen.currentGame = currentGame;
        detailSfx.play();
    }

    function closeGameDetail() {
        gameDetailOpen = false;
        backSfx.play();
        if (softwareScreen.visible) {
            softwareScreen.forceActiveFocus();
        } else {
            homeScreen.focus = true;
            if (homeScreen && typeof homeScreen.restoreLastFocus === "function")
                homeScreen.restoreLastFocus();
            else if (homeScreen && typeof homeScreen.focusCarousel === "function")
                homeScreen.focusCarousel();
            else
                homeScreen.forceActiveFocus();
        }
    }

    function showHomeScreen() {
        refreshSettings();
        if (typeof api !== "undefined" && api.memory) api.memory.unset("EXPLICIT_SLEEP_LOCK");
        softwareSearch = "";
        gameDetailOpen = false;
        root.launchingNow = false;
        launchIrisAnim.stop();
        launchIrisOverlay.irisProgress = 0.0;
        if (userSelectOverlay && userSelectOverlay.isOpen) userSelectOverlay.isOpen = false;
        if (gameEditOverlay && gameEditOverlay.isOpen) gameEditOverlay.isOpen = false;
        if (globalSwitchKeyboard && globalSwitchKeyboard.isOpen) globalSwitchKeyboard.isOpen = false;
        homeScreen.focus = true;
        homeSfx.play();
        Qt.callLater(function () {
            if (homeScreen && typeof homeScreen.restoreLastFocus === "function")
                homeScreen.restoreLastFocus();
            else if (homeScreen && typeof homeScreen.focusCarousel === "function")
                homeScreen.focusCarousel();
            else
                homeScreen.forceActiveFocus();
        });
    }

    property var pendingIrisCallback: null
    property var pendingLaunchTarget: null
    property string pendingLaunchAction: ""

    Timer {
        id: preLaunchAudioTimer
        interval: 380
        repeat: false
        onTriggered: {
            var act = root.pendingLaunchAction;
            var target = root.pendingLaunchTarget;
            root.pendingLaunchAction = "";
            root.pendingLaunchTarget = null;
            if (act === "detail") {
                launchGame(target);
            } else if (act === "playgame") {
                root.state = "playgame";
            } else if (act === "playsoftware") {
                root.state = "playsoftware";
            }
        }
    }

    function startIrisLaunch(onBlack) {
        pendingIrisCallback = onBlack || null;
        launchIrisOverlay.irisProgress = 0.0;
        launchIrisAnim.restart();
    }

    function playFromDetail(game) {
        var target = game || currentGame;
        requestProfile(function () {
            if (root.isLaunching) {
                console.log("[skylineOS2] playFromDetail ignored - launch already in progress");
                return;
            }
            root.launchingNow = true;
            playCassetteLaunch();
            startIrisLaunch(function () {
                launchGame(target);
            });
        }, true);
    }

    function playGame() {
        requestProfile(function () {
            if (root.isLaunching) {
                console.log("[skylineOS2] playGame ignored - launch already in progress");
                return;
            }
            root.launchingNow = true;
            if (root.state === "playgame")
                root.state = "homescreen";
            playCassetteLaunch();
            root.pendingLaunchTarget = null;
            root.pendingLaunchAction = "playgame";
            preLaunchAudioTimer.restart();
        }, true);
    }

    function playSoftware() {
        requestProfile(function () {
            if (root.isLaunching) {
                console.log("[skylineOS2] playSoftware ignored - launch already in progress");
                return;
            }
            root.launchingNow = true;
            if (root.state === "playsoftware")
                root.state = "softwarescreen";
            playCassetteLaunch();
            root.pendingLaunchTarget = null;
            root.pendingLaunchAction = "playsoftware";
            preLaunchAudioTimer.restart();
        }, true);
    }

    function pushToStackTimer(game) {
        if (game != null) {
            var uname = (pendingLauncherUser !== "") ? pendingLauncherUser : currentUsername();
            if (!uname || uname === "") uname = "Mario";
            var charId = api.memory.has("ns2_active_character") ? String(api.memory.get("ns2_active_character") || "mario") : "mario";
            api.memory.set("ACTIVE_GAME_RETURN", "1");
            api.memory.set("STACK_PENDING_SESSION", JSON.stringify({
                title: String(game.title || ""),
                cover: getGameCover(game),
                startMs: Date.now(),
                user: uname,
                charId: charId,
                coll: currentCollection
            }));
            api.memory.set("STACK_LEFT_APP", "0");
        }
    }

    function popToStackTimer() {
        var pendingRaw = api.memory.has("STACK_PENDING_SESSION") ? String(api.memory.get("STACK_PENDING_SESSION") || "") : "";
        var pending = null;
        if (pendingRaw !== "") {
            try { pending = JSON.parse(pendingRaw); } catch (ep) { pending = null; }
        }
        var last = (pending && pending.title) ? String(pending.title)
            : (api.memory.has("STACK_TIMER_TITLE") ? String(api.memory.get("STACK_TIMER_TITLE") || "")
            : (api.memory.has("LAST_STACK_ITEM") ? String(api.memory.get("LAST_STACK_ITEM") || "") : ""));
        if (last !== "") {
            var startMs = (pending && pending.startMs) ? parseInt(pending.startMs, 10)
                : (api.memory.has("STACK_TIMER_START_MS") ? parseInt(api.memory.get("STACK_TIMER_START_MS")) : 0);
            if (isNaN(startMs) || startMs <= 0) {
                var stArr = api.memory.get("STACK_TIMER");
                if (stArr && stArr.length > 1) startMs = parseInt(stArr[1]) * 1000;
            }
            var endMs = Date.now();
            var elapsed = startMs > 0 ? Math.max(0, Math.floor((endMs - startMs) / 1000)) : 0;
            if (elapsed >= 60 && elapsed < 86400) {
                var prevTime = api.memory.has(last) ? parseInt(api.memory.get(last)) : 0;
                if (isNaN(prevTime)) prevTime = 0;
                api.memory.set(last, String(prevTime + elapsed));
            }
            var cover = (pending && pending.cover) ? String(pending.cover)
                : (api.memory.has("STACK_TIMER_COVER") ? String(api.memory.get("STACK_TIMER_COVER") || "") : "");
            if (pending && pending.user) {
                api.memory.set("Launcher User", String(pending.user));
                var pKey = "GAME_PLAYERS::" + last;
                var plist = [];
                if (api.memory.has(pKey)) {
                    try {
                        var parsedP = JSON.parse(String(api.memory.get(pKey)));
                        if (Array.isArray(parsedP)) plist = parsedP;
                    } catch (eP) { plist = []; }
                }
                var foundP = false;
                for (var pi = 0; pi < plist.length; pi++) {
                    if (plist[pi] && plist[pi].name === pending.user) {
                        plist[pi].charId = pending.charId || "mario";
                        foundP = true;
                        break;
                    }
                }
                if (!foundP) plist.push({ name: pending.user, charId: pending.charId || "mario" });
                api.memory.set(pKey, JSON.stringify(plist));
            }
            var prevSeq = api.memory.has("PLAY_SEQ_COUNTER") ? parseInt(api.memory.get("PLAY_SEQ_COUNTER")) : 0;
            if (isNaN(prevSeq)) prevSeq = 0;
            var nextSeq = prevSeq + 1;
            api.memory.set("PLAY_SEQ_COUNTER", String(nextSeq));
            api.memory.set("PLAY_SEQ::" + last, String(nextSeq));
            api.memory.set("LAST_PLAYED_TITLE", last);
            api.memory.set("LAST_PLAYED_COVER", cover);
            if (pending && pending.coll !== undefined) api.memory.set("Last Collection", pending.coll);

            var nowDate = new Date();
            var hh = nowDate.getHours();
            var mm = nowDate.getMinutes();
            var ap = hh >= 12 ? "PM" : "AM";
            var h12 = hh % 12;
            if (h12 === 0) h12 = 12;
            var timeStr = h12 + ":" + (mm < 10 ? "0" + mm : mm) + " " + ap;
            var minsPlayed = Math.floor(elapsed / 60);
            api.memory.set("LAST_PLAYED_AT::" + last, minsPlayed > 0 ? ("Today " + timeStr + " · " + minsPlayed + "m") : ("Today " + timeStr));

            var rawSess = api.memory.has("LAST_PLAY_SESSIONS_JSON") ? String(api.memory.get("LAST_PLAY_SESSIONS_JSON")) : "[]";
            var sess = [];
            try {
                var parsedS = JSON.parse(rawSess);
                if (Array.isArray(parsedS)) sess = parsedS;
            } catch (e) { sess = []; }
            sess.unshift({
                title: last,
                cover: cover,
                startMs: startMs,
                endMs: endMs,
                durationSec: elapsed,
                whenText: timeStr
            });
            if (sess.length > 12) sess = sess.slice(0, 12);
            api.memory.set("LAST_PLAY_SESSIONS_JSON", JSON.stringify(sess));
            if (typeof settingsScreen !== "undefined" && settingsScreen && typeof settingsScreen.refreshPlayActivity === "function")
                settingsScreen.refreshPlayActivity();
        }

        api.memory.unset("STACK_PENDING_SESSION");
        api.memory.unset("STACK_TIMER_TITLE");
        api.memory.unset("STACK_TIMER_COVER");
        api.memory.unset("STACK_TIMER_START_MS");
        api.memory.unset("STACK_LEFT_APP");
        api.memory.unset("LAST_STACK_ITEM");
        api.memory.unset("STACK_TIMER");
    }

    function captureMultitaskPayload() {
        var curState = String(root.state || "homescreen");
        return {
            state: curState,
            gameDetailOpen: Boolean(root.gameDetailOpen),
            infoMode: (typeof infoScreen !== "undefined" && infoScreen) ? String(infoScreen.sectionMode || "nso") : "nso",
            infoCat: (typeof infoScreen !== "undefined" && infoScreen) ? parseInt(infoScreen.catIndex || 0, 10) : 0,
            browserTab: (typeof browserScreen !== "undefined" && browserScreen) ? String(browserScreen.activeTab || "forme") : "forme",
            browserPage: (typeof browserScreen !== "undefined" && browserScreen) ? parseInt(browserScreen.currentPage || 0, 10) : 0,
            storeSection: (typeof storeScreen !== "undefined" && storeScreen) ? String(storeScreen.activeSection || "highlights") : "highlights",
            storePage: (typeof storeScreen !== "undefined" && storeScreen) ? parseInt(storeScreen.currentPage || 0, 10) : 0,
            settingsTab: (typeof settingsScreen !== "undefined" && settingsScreen && settingsScreen.currentTab !== undefined) ? parseInt(settingsScreen.currentTab || 0, 10) : 0,
            ts: Date.now()
        };
    }

    function saveMultitaskState() {
        if (typeof api === "undefined" || !api.memory) return;
        try {
            var curState = String(root.state || "homescreen");
            if (curState === "suspendscreen") return;
            var payload = captureMultitaskPayload();
            api.memory.set("LAST_MULTITASK_STATE", JSON.stringify(payload));
        } catch (eM) {}
    }

    function restoreMultitaskState(saved) {
        if (!saved || !saved.state) return false;
        var st = String(saved.state);
        if (st === "suspendscreen") return false;
        root.deviceLockedPending = false;
        root.launchingNow = false;
        root.isLaunching = false;
        suspendScreen.visible = false;
        suspendScreen.opacity = 0;
        suspendScreen.focus = false;
        if (saved.gameDetailOpen && root.currentGame) {
            root.gameDetailOpen = true;
        }
        if (st === "softwarescreen") {
            softwareScreen.visible = true;
            softwareScreen.opacity = 1;
            softwareScreen.focus = true;
            root.state = "softwarescreen";
            Qt.callLater(function() { restoreActiveScreenFocus(); });
            return true;
        }
        if (st === "settingsscreen") {
            if (typeof saved.settingsTab === "number" && typeof settingsScreen.openTab === "function")
                settingsScreen.openTab(saved.settingsTab);
            settingsScreen.visible = true;
            settingsScreen.opacity = 1;
            settingsScreen.focus = true;
            root.state = "settingsscreen";
            Qt.callLater(function() { settingsScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "infoscreen") {
            infoScreen.openSection(saved.infoMode || "nso");
            infoScreen.visible = true;
            infoScreen.opacity = 1;
            infoScreen.focus = true;
            root.state = "infoscreen";
            if (typeof saved.infoCat === "number" && saved.infoCat > 0) {
                Qt.callLater(function() { infoScreen.loadCategory(saved.infoCat, false); });
            }
            Qt.callLater(function() { infoScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "storescreen") {
            if (saved.storeSection && storeScreen.activeSection !== undefined)
                storeScreen.activeSection = String(saved.storeSection);
            if (typeof saved.storePage === "number" && storeScreen.currentPage !== undefined)
                storeScreen.currentPage = saved.storePage;
            storeScreen.visible = true;
            storeScreen.opacity = 1;
            storeScreen.focus = true;
            root.state = "storescreen";
            Qt.callLater(function() { storeScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "browserscreen") {
            if (saved.browserTab && browserScreen.activeTab !== undefined)
                browserScreen.activeTab = String(saved.browserTab);
            if (typeof saved.browserPage === "number" && browserScreen.currentPage !== undefined)
                browserScreen.currentPage = saved.browserPage;
            browserScreen.visible = true;
            browserScreen.opacity = 1;
            browserScreen.focus = true;
            root.state = "browserscreen";
            Qt.callLater(function() { browserScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "albumscreen") {
            albumScreen.visible = true;
            albumScreen.opacity = 1;
            albumScreen.focus = true;
            root.state = "albumscreen";
            Qt.callLater(function() { albumScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "chatscreen") {
            chatScreen.visible = true;
            chatScreen.opacity = 1;
            chatScreen.focus = true;
            root.state = "chatscreen";
            Qt.callLater(function() { chatScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "gamesharescreen") {
            gameShareScreen.visible = true;
            gameShareScreen.opacity = 1;
            gameShareScreen.focus = true;
            root.state = "gamesharescreen";
            Qt.callLater(function() { gameShareScreen.forceActiveFocus(); });
            return true;
        }
        if (st === "backlogscreen") {
            backlogScreen.visible = true;
            backlogScreen.opacity = 1;
            backlogScreen.focus = true;
            root.state = "backlogscreen";
            Qt.callLater(function() { backlogScreen.forceActiveFocus(); });
            return true;
        }
        homeScreen.visible = true;
        homeScreen.opacity = 1;
        homeScreen.focus = true;
        root.state = "homescreen";
        Qt.callLater(function() { restoreActiveScreenFocus(); });
        return true;
    }

    Timer {
        id: inactiveSleepLockTimer
        interval: 1500
        repeat: false
        onTriggered: {
            root.saveMultitaskState();
            root.deviceLockedPending = false;
        }
    }

    Connections {
        target: Qt.application
        onStateChanged: {
            var hasLaunchSession = root.launchingNow
                || api.memory.get("ACTIVE_GAME_RETURN") === "1"
                || api.memory.has("STACK_PENDING_SESSION")
                || api.memory.has("STACK_TIMER_TITLE")
                || api.memory.has("LAST_STACK_ITEM");
            if (Qt.application.state === Qt.ApplicationSuspended || Qt.application.state === Qt.ApplicationHidden) {
                root.saveMultitaskState();
                if (hasLaunchSession) {
                    api.memory.set("STACK_LEFT_APP", "1");
                }
                inactiveSleepLockTimer.stop();
                root.deviceLockedPending = false;
            } else if (Qt.application.state === Qt.ApplicationInactive) {
                root.saveMultitaskState();
                if (hasLaunchSession) {
                    api.memory.set("STACK_LEFT_APP", "1");
                }
                root.deviceLockedPending = false;
            } else if (Qt.application.state === Qt.ApplicationActive) {
                inactiveSleepLockTimer.stop();
                launchIrisAnim.stop();
                launchIrisOverlay.irisProgress = 0.0;
                if (api.memory.get("STACK_LEFT_APP") === "1" || api.memory.get("ACTIVE_GAME_RETURN") === "1" || api.memory.has("STACK_PENDING_SESSION") || api.memory.has("STACK_TIMER_TITLE") || api.memory.has("LAST_STACK_ITEM")) {
                    var wasReturnedFromGame = (api.memory.get("STACK_LEFT_APP") === "1" || api.memory.get("ACTIVE_GAME_RETURN") === "1");
                    root.deviceLockedPending = false;
                    popToStackTimer();
                    api.memory.unset("ACTIVE_GAME_RETURN");
                    root.launchingNow = false;
                    root.isLaunching = false;
                    if (wasReturnedFromGame) {
                        suspendScreen.visible = false;
                        suspendScreen.opacity = 0;
                        suspendScreen.focus = false;
                        homeScreen.visible = true;
                        homeScreen.opacity = 1;
                        root.state = "homescreen";
                        showHomeScreen();
                    }
                } else {
                    root.deviceLockedPending = false;
                    Qt.callLater(restoreActiveScreenFocus);
                }
            }
        }
    }

    function toggleHideApp(title) {
        var list = hiddenApps;
        var idx = list.indexOf(title);
        if (idx >= 0)
            list.splice(idx, 1);
        else
            list.push(title);

        api.memory.set("HiddenApps", list);
        hiddenApps = list;
    }

    function isAppHidden(title) {
        for (var i = 0; i < hiddenApps.length; i++) {
            if (String(hiddenApps[i]).indexOf(title) >= 0)
                return true;
        }
        return false;
    }

    //Hide Popup
    Rectangle {
        id: hideConfirmPopup
        visible: false
        opacity: visible ? 1 : 0
        Behavior on opacity {
            NumberAnimation {
                duration: 150
            }
        }
        property string pendingTitle: ""
        property bool isReverse: false
        property var confirmAction: null
        property var returnFocusItem: null
        property string customTitle: ""
        property string customSubtitle: ""

        anchors.centerIn: parent
        z: 200

        width: vpx(420)
        height: vpx(200)
        radius: vpx(24)
        color: theme.button

        layer.enabled: true
        layer.effect: DropShadow {
            transparentBorder: true
            horizontalOffset: 0
            verticalOffset: vpx(6)
            radius: 20
            samples: 32
            color: "#60000000"
        }

        Column {
            anchors.centerIn: parent
            spacing: vpx(20)

            Text {
                text: hideConfirmPopup.customTitle !== "" ? hideConfirmPopup.customTitle : (hideConfirmPopup.isReverse ? tr("Show \"%1\" again?", hideConfirmPopup.pendingTitle) : tr("Hide \"%1\"?", hideConfirmPopup.pendingTitle))
                width: vpx(380)
                wrapMode: Text.WordWrap
                color: theme.text
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.028)
                font.bold: true
                horizontalAlignment: Text.AlignHCenter
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Text {
                text: hideConfirmPopup.customSubtitle !== "" ? hideConfirmPopup.customSubtitle : (hideConfirmPopup.isReverse ? "It will appear on the home screen again" : "It won't appear on the home screen anymore")
                width: vpx(380)
                wrapMode: Text.WordWrap
                color: theme.icon
                font.family: titleFont.name
                font.pixelSize: Math.round(screenheight * 0.020)
                horizontalAlignment: Text.AlignHCenter
                anchors.horizontalCenter: parent.horizontalCenter
            }

            Row {
                spacing: vpx(16)
                anchors.horizontalCenter: parent.horizontalCenter

                Rectangle {
                    width: vpx(130)
                    height: vpx(44)
                    radius: height / 2
                    color: theme.main
                    Text {
                        text: tr("Cancel  B")
                        color: theme.text
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.022)
                        anchors.centerIn: parent
                    }
                }

                Rectangle {
                    width: vpx(130)
                    height: vpx(44)
                    radius: height / 2
                    color: theme.accent
                    Text {
                        text: tr("A  Confirm")
                        color: "white"
                        font.family: titleFont.name
                        font.pixelSize: Math.round(screenheight * 0.022)
                        anchors.centerIn: parent
                    }
                }
            }
        }

        Keys.onPressed: {
            if (confirmAction) {
                event.accepted = true;
                if (api.keys.isAccept(event) && !event.isAutoRepeat) {
                    var act = confirmAction;
                    var target = returnFocusItem;
                    confirmAction = null;
                    returnFocusItem = null;
                    customTitle = "";
                    customSubtitle = "";
                    hideConfirmPopup.visible = false;
                    turnOffSfx.play();
                    act();
                    if (target)
                        target.forceActiveFocus();
                } else if (api.keys.isCancel(event) && !event.isAutoRepeat) {
                    var back = returnFocusItem;
                    confirmAction = null;
                    returnFocusItem = null;
                    customTitle = "";
                    customSubtitle = "";
                    backSfx.play();
                    hideConfirmPopup.visible = false;
                    if (back)
                        back.forceActiveFocus();
                }
                return;
            }
            if (api.keys.isAccept(event) && !event.isAutoRepeat) {
                event.accepted = true;
                toggleHideApp(pendingTitle);
                hideConfirmPopup.isReverse ? turnOnSfx.play() : turnOffSfx.play();
                hideConfirmPopup.visible = false;
                pendingTitle = "";
                if (softwareScreen.visible) {
                    softwareScreen.focus = true;
                } else {
                    homeScreen.focus = true;
                }
                if (api.memory.get("Show Hidden Apps") === "No")
                    softCount--;
            }
            if (api.keys.isCancel(event)) {
                event.accepted = true;
                backSfx.play();
                hideConfirmPopup.visible = false;
                pendingTitle = "";
                if (softwareScreen.visible)
                    softwareScreen.focus = true;
                else
                    homeScreen.focus = true;
            }
        }
    }

    function requestConfirm(title, subtitle, action, focusItem) {
        triggerHaptic("bump");
        hideConfirmPopup.customTitle = title;
        hideConfirmPopup.customSubtitle = subtitle;
        hideConfirmPopup.confirmAction = action;
        hideConfirmPopup.returnFocusItem = focusItem;
        hideConfirmPopup.visible = true;
        hideConfirmPopup.forceActiveFocus();
    }

    function requestHideApp(title) {
        triggerHaptic("bump");
        hideConfirmPopup.confirmAction = null;
        hideConfirmPopup.customTitle = "";
        hideConfirmPopup.customSubtitle = "";
        hideConfirmPopup.pendingTitle = title;
        hideConfirmPopup.isReverse = isAppHidden(title) && api.memory.get("Show Hidden Apps") === "Yes";
        hideConfirmPopup.visible = true;
        hideConfirmPopup.forceActiveFocus();
    }

    function registerLauncherUser() {
        api.memory.set("Launcher User", pendingLauncherUser !== "" ? pendingLauncherUser : currentUsername());
    }

    function currentUsername() {
        if (api.memory.get("RA_LoggedIn") === "Yes")
            return api.memory.get("RA_Username") || "";
        if (api.memory.has("Username") && api.memory.get("Username") !== "")
            return api.memory.get("Username");
        return "";
    }

    property string pendingLauncherUser: ""
    property var profileGateAction: null

    function requestProfile(action, suppressPickerConfirm) {
        pendingLauncherUser = "";
        if (api.memory.get("Multi User") === "Yes") {
            userSelectOverlay.open("Who is playing?", function(picked) {
                if (picked && picked.name) pendingLauncherUser = picked.name;
                if (action) action();
                if (!root.launchingNow) restoreFocusAfterProfile();
            }, Boolean(suppressPickerConfirm));
        } else {
            action();
        }
    }

    function restoreFocusAfterProfile() {
        Qt.callLater(function() {
            if (!root.launchingNow) restoreActiveScreenFocus();
        });
    }

    // Launch the current game from HomeBar immediately without synchronous disk stalls
    function launchGame(game) {
        if (root.isLaunching) {
            console.log("[skylineOS2] launchGame ignored - debounce active to prevent duplicate intent");
            return;
        }
        root.isLaunching = true;
        launchDebounceTimer.restart();

        var targetGame = game != null ? game : currentGame;
        pushToStackTimer(targetGame);
        if (targetGame != null)
            targetGame.launch();
    }

    // Launch current game from SoftwareScreen immediately without synchronous disk stalls
    function launchSoftware() {
        if (root.isLaunching) {
            console.log("[skylineOS2] launchSoftware ignored - debounce active to prevent duplicate intent");
            return;
        }
        root.isLaunching = true;
        launchDebounceTimer.restart();

        var targetGame = null;
        if (currentGame != null)
            targetGame = currentGame;
        else if (softwareList && softwareList[sortByIndex])
            targetGame = softwareList[sortByIndex].currentGame(currentGameIndex);
        if (targetGame != null) {
            pushToStackTimer(targetGame);
            targetGame.launch();
        }
    }

    // Theme settings
    FontLoader {
        id: titleFont
        source: "assets/fonts/Nintendo_Switch_UI_Font.ttf"
    }

    function resolveHudAccent(fallbackHex) {
        switch (settings.hudThemeId) {
        case "Mario Red": return "#E60012";
        case "Luigi Green": return "#00A651";
        case "Peach Pink": return "#FF5E99";
        case "Yoshi Green": return "#65C322";
        case "DK Amber": return "#E67E22";
        case "Bowser Gold": return "#D97706";
        case "Switch Cyan": return "#10AEBE";
        default: return fallbackHex;
        }
    }

    property var themeLight: {
        return {
            main: "#EBEBEB",
            secondary: "#2D2D2D",
            accent: resolveHudAccent(api.memory.has("Accent Light Mode") ? api.memory.get("Accent Light Mode") : "#10AEBE"),
            highlight: "white",
            text: "#2C2C2C",
            button: "white",
            icon: "#7e7e7e",
            press: "#7Fc0f0f3"
        };
    }

    property var themeDark: {
        return {
            main: "#2D2D2D",
            secondary: "#EBEBEB",
            accent: resolveHudAccent(api.memory.has("Accent Dark Mode") ? api.memory.get("Accent Dark Mode") : "#1d9bf3"),
            highlight: "black",
            text: "white",
            button: "#515151",
            icon: "white",
            press: "#591d9bf3"
        };
    }

    property var theme: (settings.appearanceMode === "Dark")
        ? themeDark
        : ((settings.appearanceMode === "Light")
            ? themeLight
            : (settings.darkMode === "Yes" ? themeDark : themeLight))

    // State settings
    states: [
        State {
            name: "homescreen"
            when: homeScreen.focus == true && !root.launchingNow
        },
        State {
            name: "softwarescreen"
            when: softwareScreen.focus == true && !root.launchingNow
        },
        State {
            name: "settingsscreen"
            when: settingsScreen.focus == true
        },
        State {
            name: "infoscreen"
            when: infoScreen.focus == true
        },
        State {
            name: "storescreen"
            when: storeScreen.focus == true
        },
        State {
            name: "browserscreen"
            when: browserScreen.focus == true
        },
        State {
            name: "backlogscreen"
            when: backlogScreen.focus == true
        },
        State {
            name: "gamesharescreen"
            when: gameShareScreen.focus == true
        },
        State {
            name: "chatscreen"
            when: chatScreen.focus == true
        },
        State {
            name: "albumscreen"
            when: albumScreen.focus == true
        },
        State {
            name: "suspendscreen"
            when: suspendScreen.focus == true
        },
        State {
            name: "playgame"
        },
        State {
            name: "playsoftware"
        }
    ]

    property int currentScreenID: -3

    transitions: [
        Transition {
            from: "homescreen"
            to: "softwarescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: softwareScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: softwareScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "settingsscreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: settingsScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: settingsScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "softwarescreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: softwareScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: softwareScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "settingsscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: settingsScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: settingsScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            to: "playgame"
            SequentialAnimation {
                PropertyAction { target: launchIrisOverlay; property: "irisProgress"; value: 0.0 }
                NumberAnimation {
                    target: launchIrisOverlay
                    property: "irisProgress"
                    from: 0.0
                    to: 1.0
                    duration: 380
                    easing.type: Easing.InOutCubic
                }
                ScriptAction {
                    script: launchGame(currentGame)
                }
            }
        },
        Transition {
            to: "playsoftware"
            SequentialAnimation {
                PropertyAction { target: launchIrisOverlay; property: "irisProgress"; value: 0.0 }
                NumberAnimation {
                    target: launchIrisOverlay
                    property: "irisProgress"
                    from: 0.0
                    to: 1.0
                    duration: 380
                    easing.type: Easing.InOutCubic
                }
                ScriptAction {
                    script: launchSoftware()
                }
            }
        },
        Transition {
            from: "homescreen"
            to: "infoscreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: infoScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: infoScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "storescreen"
            SequentialAnimation {
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: storeScreen; property: "visible"; value: true }
                PropertyAnimation { target: storeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "storescreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation { target: storeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: storeScreen; property: "visible"; value: false }
                PropertyAction { target: homeScreen; property: "visible"; value: true }
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "browserscreen"
            SequentialAnimation {
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: browserScreen; property: "visible"; value: true }
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "browserscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: browserScreen; property: "visible"; value: false }
                PropertyAction { target: homeScreen; property: "visible"; value: true }
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "storescreen"
            to: "browserscreen"
            SequentialAnimation {
                PropertyAnimation { target: storeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: storeScreen; property: "visible"; value: false }
                PropertyAction { target: browserScreen; property: "visible"; value: true }
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "browserscreen"
            to: "storescreen"
            SequentialAnimation {
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: browserScreen; property: "visible"; value: false }
                PropertyAction { target: storeScreen; property: "visible"; value: true }
                PropertyAnimation { target: storeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "infoscreen"
            to: "browserscreen"
            SequentialAnimation {
                PropertyAnimation { target: infoScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: infoScreen; property: "visible"; value: false }
                PropertyAction { target: browserScreen; property: "visible"; value: true }
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "browserscreen"
            to: "infoscreen"
            SequentialAnimation {
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: browserScreen; property: "visible"; value: false }
                PropertyAction { target: infoScreen; property: "visible"; value: true }
                PropertyAnimation { target: infoScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "settingsscreen"
            to: "browserscreen"
            SequentialAnimation {
                PropertyAnimation { target: settingsScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: settingsScreen; property: "visible"; value: false }
                PropertyAction { target: browserScreen; property: "visible"; value: true }
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "browserscreen"
            to: "settingsscreen"
            SequentialAnimation {
                PropertyAnimation { target: browserScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: browserScreen; property: "visible"; value: false }
                PropertyAction { target: settingsScreen; property: "visible"; value: true }
                PropertyAnimation { target: settingsScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "infoscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: infoScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: infoScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "backlogscreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: backlogScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: backlogScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "backlogscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: backlogScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: backlogScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "*"
            to: "suspendscreen"
            SequentialAnimation {
                PropertyAction { target: suspendScreen; property: "visible"; value: true }
                PropertyAnimation { target: suspendScreen; property: "opacity"; to: 1; duration: 220 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: softwareScreen; property: "visible"; value: false }
                PropertyAction { target: settingsScreen; property: "visible"; value: false }
                PropertyAction { target: storeScreen; property: "visible"; value: false }
                PropertyAction { target: infoScreen; property: "visible"; value: false }
                PropertyAction { target: browserScreen; property: "visible"; value: false }
                PropertyAction { target: albumScreen; property: "visible"; value: false }
                PropertyAction { target: gameShareScreen; property: "visible"; value: false }
                PropertyAction { target: chatScreen; property: "visible"; value: false }
                PropertyAction { target: backlogScreen; property: "visible"; value: false }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "gamesharescreen"
            SequentialAnimation {
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: gameShareScreen; property: "visible"; value: true }
                PropertyAnimation { target: gameShareScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "gamesharescreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation { target: gameShareScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: gameShareScreen; property: "visible"; value: false }
                PropertyAction { target: homeScreen; property: "visible"; value: true }
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "chatscreen"
            SequentialAnimation {
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: chatScreen; property: "visible"; value: true }
                PropertyAnimation { target: chatScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "chatscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation { target: chatScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: chatScreen; property: "visible"; value: false }
                PropertyAction { target: homeScreen; property: "visible"; value: true }
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "homescreen"
            to: "albumscreen"
            SequentialAnimation {
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: homeScreen; property: "visible"; value: false }
                PropertyAction { target: albumScreen; property: "visible"; value: true }
                PropertyAnimation { target: albumScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "albumscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation { target: albumScreen; property: "opacity"; to: 0; duration: 180 }
                PropertyAction { target: albumScreen; property: "visible"; value: false }
                PropertyAction { target: homeScreen; property: "visible"; value: true }
                PropertyAnimation { target: homeScreen; property: "opacity"; to: 1; duration: 180 }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: "suspendscreen"
            to: "homescreen"
            SequentialAnimation {
                PropertyAnimation {
                    target: suspendScreen
                    property: "opacity"
                    to: 0
                    duration: 200
                }
                PropertyAction {
                    target: suspendScreen
                    property: "visible"
                    value: false
                }
                PropertyAction {
                    target: homeScreen
                    property: "visible"
                    value: true
                }
                PropertyAnimation {
                    target: homeScreen
                    property: "opacity"
                    to: 1
                    duration: 200
                }
                ScriptAction { script: root.restoreActiveScreenFocus(); }
            }
        },
        Transition {
            from: ""
            to: "homescreen"
            ParallelAnimation {
                NumberAnimation {
                    target: homeScreen
                    property: "scale"
                    from: 1.2
                    to: 1.0
                    duration: 200
                    easing.type: Easing.OutQuad
                }
                NumberAnimation {
                    target: homeScreen
                    property: "opacity"
                    from: 0
                    to: 1
                    duration: 200
                }
            }
        }
    ]

    // Background
    Rectangle {
        id: background
        anchors {
            left: parent.left
            right: parent.right
            top: parent.top
            bottom: parent.bottom
        }
        color: theme.main
    }

    // Restore multitask state when returning to Pegasus without explicit sleep lock; otherwise show Lock Screen
    Component.onCompleted: {
        refreshSettings();
        var returningFromGame = (api.memory.get("ACTIVE_GAME_RETURN") === "1")
            || api.memory.has("STACK_PENDING_SESSION")
            || api.memory.has("STACK_TIMER_TITLE")
            || api.memory.has("LAST_STACK_ITEM");
        popToStackTimer();
        api.memory.unset("ACTIVE_GAME_RETURN");

        currentCollection = -1;
        api.memory.unset('Last Collection');

        var restoredMultitask = false;
        if (!returningFromGame && typeof api !== "undefined" && api.memory && api.memory.has("LAST_MULTITASK_STATE") && api.memory.get("EXPLICIT_SLEEP_LOCK") !== "1") {
            try {
                var parsedMt = JSON.parse(String(api.memory.get("LAST_MULTITASK_STATE") || ""));
                if (parsedMt && parsedMt.state && parsedMt.state !== "suspendscreen") {
                    restoredMultitask = restoreMultitaskState(parsedMt);
                }
            } catch (eMt) {}
        }

        if (returningFromGame) {
            root.deviceLockedPending = false;
            root.launchingNow = false;
            root.isLaunching = false;
            suspendScreen.visible = false;
            suspendScreen.opacity = 0;
            suspendScreen.focus = false;
            homeScreen.visible = true;
            homeScreen.opacity = 1;
            homeScreen.focus = true;
            root.state = "homescreen";
            Qt.callLater(function() { showHomeScreen(); });
        } else if (!restoredMultitask) {
            if (typeof suspendScreen.resetLock === "function") suspendScreen.resetLock();
            suspendScreen.visible = true;
            suspendScreen.opacity = 1;
            suspendScreen.focus = true;
            homeScreen.focus = false;
            root.state = "suspendscreen";
            Qt.callLater(function() { suspendScreen.forceActiveFocus(); });
        }
    }

    SecondScreenHome {
        id: secondScreenHome
    }

    // Home screen
    HomeScreen {
        id: homeScreen
        hiddenApps: root.hiddenApps
        suppressLocalStatusBar: root.globalBatteryOverlayActive
        focus: false
        visible: false
        opacity: 0
        anchors {
            left: parent.left
            right: parent.right
            top: parent.top
            bottom: parent.bottom
        }
    }

    SettingsScreen {
        id: settingsScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    InfoScreen {
        id: infoScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    StoreScreen {
        id: storeScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    BrowserScreen {
        id: browserScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    GameShareScreen {
        id: gameShareScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    ChatScreen {
        id: chatScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    AlbumScreen {
        id: albumScreen
        opacity: 0
        visible: false
        anchors.fill: parent
    }

    BacklogScreen {
        id: backlogScreen
        opacity: 0
        visible: false
        anchors {
            left: parent.left
            leftMargin: screenmargin
            right: parent.right
            rightMargin: screenmargin
            top: parent.top
            bottom: helpBar.top
        }
    }

    SuspendScreen {
        id: suspendScreen
        opacity: 1
        visible: true
        focus: true
        z: 900
        anchors.fill: parent
    }

    // All Software screen
    SoftwareScreen {
        id: softwareScreen
        opacity: 0
        visible: false
        anchors {
            left: parent.left// leftMargin: screenmargin
            right: parent.right// rightMargin: screenmargin
            top: parent.top
            bottom: parent.bottom
        }
    }

    //Changes Sort Option
    function cycleSort() {
        selectSfx.play();
        if (sortByIndex < softwareList.length - 1)
            sortByIndex++;
        else
            sortByIndex = 0;
        api.memory.set('sortIndex', sortByIndex);
    }

    Rectangle {
        id: gameDetailDim
        anchors.fill: parent
        color: "black"
        opacity: gameDetailOpen ? 0.6 : 0
        visible: opacity > 0
        z: 99
        Behavior on opacity {
            NumberAnimation {
                duration: 250
            }
        }
    }

    GameDetailScreen {
        id: gameDetailScreen
        currentGame: currentGame
        z: 100

        x: gameDetailOpen ? 0 : detailOriginX
        y: gameDetailOpen ? 0 : detailOriginY
        width: gameDetailOpen ? screenwidth : detailOriginWidth
        height: gameDetailOpen ? screenheight : detailOriginHeight
        radius: gameDetailOpen ? 0 : vpx(24)
        opacity: gameDetailOpen ? 1 : 0
        visible: opacity > 0.01

        Behavior on x {
            NumberAnimation {
                duration: 320
                easing.type: Easing.OutCubic
            }
        }
        Behavior on y {
            NumberAnimation {
                duration: 320
                easing.type: Easing.OutCubic
            }
        }
        Behavior on width {
            NumberAnimation {
                duration: 320
                easing.type: Easing.OutCubic
            }
        }
        Behavior on height {
            NumberAnimation {
                duration: 320
                easing.type: Easing.OutCubic
            }
        }
        Behavior on radius {
            NumberAnimation {
                duration: 320
                easing.type: Easing.OutCubic
            }
        }
        Behavior on opacity {
            NumberAnimation {
                duration: 220
            }
        }
    }

    NewProfileScreen {
        id: newProfileScreen
    }

    SatelliteProfileScreen {
        id: satelliteProfileScreen
        onConfirmRequested: requestConfirm(title, subtitle, action, focusItem)
    }

    ProfilePicker {
        id: profilePicker
        onChosen: {
            pendingLauncherUser = name;
            var act = profileGateAction;
            profileGateAction = null;
            restoreFocusAfterProfile();
            if (act)
                act();
        }
        onCancelled: {
            profileGateAction = null;
            restoreFocusAfterProfile();
        }
    }

    UserSelectOverlay {
        id: userSelectOverlay
        onClosed: restoreFocusAfterProfile()
    }

    GameEditOverlay {
        id: gameEditOverlay
        onClosed: restoreFocusAfterProfile()
    }

    Global.SwitchKeyboard {
        id: globalSwitchKeyboard
    }

    // Help bar
    Item {
        id: helpBar
        anchors {
            left: parent.left
            leftMargin: screenmargin
            right: parent.right
            rightMargin: screenmargin
            bottom: parent.bottom
        }
        height: helpbarheight

        opacity: (homeScreen.focus && !homeScreen.expandedPanelOpen && !gameDetailOpen && !userSelectOverlay.isOpen && !gameEditOverlay.isOpen) ? 1 : 0
        visible: opacity > 0
        Behavior on opacity {
            NumberAnimation {
                duration: 200
            }
        }

        Rectangle {

            anchors.fill: parent
            color: theme.main
            opacity: softwareScreen.focus ? 1 : 0
            Behavior on opacity {
                NumberAnimation {
                    duration: 200
                }
            }
        }

        Rectangle {
            anchors.left: parent.left
            anchors.right: parent.right
            height: 1
            opacity: homeScreen.focus ? 0 : 0.3
            color: theme.secondary
            Behavior on opacity {
                NumberAnimation {
                    duration: 200
                }
            }
        }

        ControllerHelp {
            id: controllerHelp
            width: parent.width
            height: parent.height
            anchors {
                bottom: parent.bottom
            }
            showBack: !homeScreen.focus
            showSleep: homeScreen.focus
            showCollControls: softwareScreen.focus
            showFav: softwareScreen.focus || homeScreen.focus
            showDetails: homeScreen.focus || softwareScreen.focus
        }
    }

    Timer {
        id: launchRecoveryTimer
        interval: 3500
        running: root.state === "playgame" || root.state === "playsoftware" || root.launchingNow
        repeat: false
        onTriggered: {
            root.launchingNow = false;
            root.isLaunching = false;
            launchIrisAnim.stop();
            launchIrisOverlay.irisProgress = 0.0;
            if (Qt.application.state === Qt.ApplicationActive && api.memory.get("STACK_LEFT_APP") !== "1") {
                api.memory.unset("ACTIVE_GAME_RETURN");
            }
            if (root.state === "playgame") {
                homeScreen.opacity = 1;
                root.state = "homescreen";
            } else if (root.state === "playsoftware") {
                softwareScreen.opacity = 1;
                root.state = "softwarescreen";
            }
        }
    }

    // Fluid Nintendo-Style Closing Black Circle Iris Overlay (merges smoothly into pitch black #000000 for Android app launch)
    Item {
        id: launchIrisOverlay
        anchors.fill: parent
        z: 9999
        property real irisProgress: 0.0
        property real maxRadius: Math.ceil(Math.sqrt(Math.max(1, root.width * root.width + root.height * root.height)) * 0.58)
        visible: irisProgress > 0.001

        Rectangle {
            id: irisRing
            anchors.centerIn: parent
            property real holeRadius: Math.max(0, (1.0 - launchIrisOverlay.irisProgress) * launchIrisOverlay.maxRadius)
            property real ringBorder: launchIrisOverlay.maxRadius + 24
            width: (holeRadius + ringBorder) * 2
            height: width
            radius: width / 2
            color: "transparent"
            border.width: ringBorder
            border.color: "#000000"
            antialiasing: true
        }

        Rectangle {
            anchors.fill: parent
            color: "#000000"
            opacity: launchIrisOverlay.irisProgress >= 0.96 ? 1.0 : 0.0
        }

        SequentialAnimation {
            id: launchIrisAnim
            NumberAnimation {
                target: launchIrisOverlay
                property: "irisProgress"
                from: 0.0
                to: 1.0
                duration: 380
                easing.type: Easing.InOutCubic
            }
            ScriptAction {
                script: {
                    var cb = root.pendingIrisCallback;
                    root.pendingIrisCallback = null;
                    if (cb) cb();
                }
            }
        }
    }

    Item {
        id: globalBatteryStatusOverlay
        opacity: root.globalBatteryOverlayActive ? 1.0 : 0.0
        visible: opacity > 0.01
        scale: root.globalBatteryOverlayActive ? 1.0 : 0.94
        z: 9500
        height: Math.round(screenheight * 0.072)
        width: globalStatusRow.implicitWidth + vpx(28)
        anchors {
            top: parent.top
            topMargin: root.globalBatteryOverlayActive ? Math.round(screenheight * 0.0472) : (Math.round(screenheight * 0.0472) - vpx(6))
            right: parent.right
            rightMargin: vpx(75)
        }
        Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.OutCubic } }
        Behavior on scale { NumberAnimation { duration: 600; easing.type: Easing.OutCubic } }
        Behavior on anchors.topMargin { NumberAnimation { duration: 600; easing.type: Easing.OutCubic } }

        property bool overVideo: (typeof browserScreen !== "undefined" && browserScreen && browserScreen.fullscreenVideo) || (typeof infoScreen !== "undefined" && infoScreen && infoScreen.videoFullscreen) || (typeof storeScreen !== "undefined" && storeScreen && storeScreen.fullscreenVideo)
        property bool isCriticalAlert: (!api.device.batteryCharging && root.liveBatteryPct <= 10)
        property bool isLowAlert: (!api.device.batteryCharging && root.liveBatteryPct <= 20)
        property color hudColor: overVideo ? "#FFFFFF" : ((root.state === "homescreen" && typeof homeScreen !== "undefined" && homeScreen) ? homeScreen.adaptiveHudTextColor : theme.text)
        property color battTint: isCriticalAlert ? "#EF4444" : (isLowAlert ? "#FACC15" : (Boolean(api.device.batteryCharging) ? "#34D399" : hudColor))

        onOverVideoChanged: {
            if (overVideo) root.revealBatteryOverlay();
        }

        Rectangle {
            anchors.fill: parent
            radius: vpx(16)
            color: "#42000000"
        }

        Row {
            id: globalStatusRow
            anchors.centerIn: parent
            spacing: vpx(11)
            layer.enabled: true
            layer.effect: DropShadow {
                verticalOffset: 2
                horizontalOffset: 0
                radius: 5
                samples: 11
                color: "#D9000000"
            }

            Text {
                text: root.liveClockText
                anchors.verticalCenter: parent.verticalCenter
                color: globalBatteryStatusOverlay.isCriticalAlert ? "#EF4444" : (globalBatteryStatusOverlay.isLowAlert ? "#FACC15" : globalBatteryStatusOverlay.hudColor)
                font.family: titleFont.name
                font.weight: Font.Normal
                font.pixelSize: Math.round(screenheight * 0.036 * fontScale)
            }

            Row {
                anchors.verticalCenter: parent.verticalCenter
                spacing: vpx(6)
                visible: typeof api !== "undefined" && api.device && !isNaN(api.device.batteryPercent)

                Text {
                    text: root.liveBatteryPct + "%"
                    anchors.verticalCenter: parent.verticalCenter
                    color: globalBatteryStatusOverlay.battTint
                    font.family: titleFont.name
                    font.weight: globalBatteryStatusOverlay.isLowAlert ? Font.Bold : Font.Normal
                    font.pixelSize: Math.round(screenheight * 0.036 * fontScale)
                }

                Item {
                    width: Math.round(screenheight * 0.0433)
                    height: Math.round(width / 1.5)
                    anchors.verticalCenter: parent.verticalCenter
                    Rectangle {
                        anchors.fill: parent
                        anchors.rightMargin: vpx(3)
                        radius: vpx(3)
                        color: "transparent"
                        border.width: vpx(2)
                        border.color: globalBatteryStatusOverlay.battTint
                        Rectangle {
                            anchors { left: parent.left; top: parent.top; bottom: parent.bottom; margins: vpx(3) }
                            width: Math.max(vpx(2), Math.round((parent.width - vpx(6)) * Math.max(0.08, Math.min(1.0, root.liveBatteryPct / 100.0))))
                            radius: vpx(1)
                            color: globalBatteryStatusOverlay.battTint
                        }
                    }
                    Rectangle {
                        width: vpx(3); height: Math.round(parent.height * 0.44); radius: vpx(1)
                        color: globalBatteryStatusOverlay.battTint
                        anchors { right: parent.right; verticalCenter: parent.verticalCenter }
                    }
                }

                Image {
                    height: Math.round(screenheight * 0.034)
                    width: height * 0.7
                    anchors.verticalCenter: parent.verticalCenter
                    fillMode: Image.PreserveAspectFit
                    source: "assets/images/charging.svg"
                    sourceSize.width: 64
                    sourceSize.height: 64
                    smooth: true
                    visible: Boolean(api.device.batteryCharging)
                    layer.enabled: true
                    layer.effect: ColorOverlay {
                        color: "#34D399"
                        antialiasing: true
                        cached: true
                    }
                }
            }

            Image {
                width: Math.round(screenheight * 0.038)
                height: width
                anchors.verticalCenter: parent.verticalCenter
                fillMode: Image.PreserveAspectFit
                source: "assets/images/navigation/wifi.svg"
                sourceSize.width: 64
                sourceSize.height: 64
                visible: (settings.showWifi === "Yes")
                layer.enabled: true
                layer.effect: ColorOverlay {
                    color: globalBatteryStatusOverlay.hudColor
                    antialiasing: true
                    cached: true
                }
            }
        }
    }

    Rectangle {
        id: brightnessDimOverlay
        z: 9998
        anchors.fill: parent
        color: "#000000"
        opacity: Math.max(0, Math.min(0.65, (100 - (settings.brightnessPct !== undefined ? settings.brightnessPct : 100)) / 100.0))
        visible: opacity > 0.01
    }

    SoundEffect {
        id: navSound
        source: "assets/audio/Klick.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: toSoftware
        source: "assets/audio/EnterBack.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: fillList
        source: "assets/audio/Select.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: backSfx
        source: "assets/audio/Nock.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: launchSfx
        source: "assets/audio/ns2-cassette-click.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: homeSfx
        source: "assets/audio/Home.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: turnOnSfx
        source: "assets/audio/Turn On.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: turnOffSfx
        source: "assets/audio/Turn Off.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: selectSfx
        source: "assets/audio/This One.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: settingsSfx
        source: "assets/audio/Settings.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: menuNavSfx
        source: "assets/audio/Tick.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: borderSfx
        source: "assets/audio/Border.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 0.25 : 0.0
    }

    SoundEffect {
        id: storeSfx
        source: "assets/audio/store.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
        onStatusChanged: console.log("SFX store status:", status, source)
        onPlayingChanged: console.log("SFX store playing:", playing)
    }

    SoundEffect {
        id: detailSfx
        source: "assets/audio/detail.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
        onStatusChanged: console.log("SFX detail status:", status, source)
        onPlayingChanged: console.log("SFX detail playing:", playing)
    }

    SoundEffect {
        id: feedSfx
        source: "assets/audio/Dada 3.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: browserSfx
        source: "assets/audio/Browser.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: backlogSfx
        source: "assets/audio/Backlog.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: cloudSfx
        source: "assets/audio/Jig 0.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: albumSfx
        source: "assets/audio/Album.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: filesSfx
        source: "assets/audio/File.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: standbySfx
        source: "assets/audio/Standby.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: allSoftSfx
        source: "assets/audio/Allsf.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: userSfx
        source: "assets/audio/User.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }

    SoundEffect {
        id: newUserSfx
        source: "assets/audio/NewUser.wav"
        volume: (settings.uiSoundsEnabled !== "No") ? 1.0 : 0.0
    }
}
