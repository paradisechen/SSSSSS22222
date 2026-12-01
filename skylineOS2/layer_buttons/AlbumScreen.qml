// skylineOS 2 — AlbumScreen.qml (Full-Screen Switch 2 Album + Screenshots Lightbox + Direct Storage Browser)
import QtQuick 2.12

FocusScope {
    id: albumRoot
    anchors.fill: parent

    property int selectedIndex: 0
    property int lightboxIndex: -1
    property string folderLabel: (api.memory.has("Photos Directory") && api.memory.get("Photos Directory") !== "") ? String(api.memory.get("Photos Directory")) : (api.memory.has("Gallery Folder Label") && api.memory.get("Gallery Folder Label") !== "" ? String(api.memory.get("Gallery Folder Label")) : "/storage/emulated/0/Pictures")
    property var folderModelObj: null
    property var candidateFolders: [
        "/storage/emulated/0/Pictures/Screenshots",
        "/storage/emulated/0/DCIM/Screenshots",
        "/storage/emulated/0/DCIM/Camera",
        "/storage/emulated/0/Pictures",
        "/storage/emulated/0/Download",
        "/storage/emulated/0/DCIM",
        "/storage/emulated/0"
    ]
    property int probeIdx: 0
    property bool userPickedFolder: false
    property bool isDarkPage: (settings.appearanceMode === "Dark") || (settings.appearanceMode === "Auto" && settings.darkMode === "Yes")
    property color pageBg: isDarkPage ? "#1A1C21" : "#EFEFEF"
    property color cardBg: isDarkPage ? "#252830" : "#FFFFFF"
    property color textMain: isDarkPage ? "#F3F4F6" : "#1F2329"
    property color textMuted: isDarkPage ? "#9CA3AF" : "#5E6570"
    property color dividerColor: isDarkPage ? "#383B44" : "#C8C8C8"

    ListModel { id: photosModel }

    function isParentFolderAvailable() {
        var clean = String(folderLabel || "").replace(/\/+$/, "");
        return clean.lastIndexOf("/") > 0 && clean !== "/storage/emulated/0" && clean !== "/";
    }

    function navigateUpFolder() {
        var clean = String(folderLabel || "").replace(/\/+$/, "");
        var slash = clean.lastIndexOf("/");
        if (slash > 0) {
            userPickedFolder = true;
            folderLabel = clean.slice(0, slash);
            initFolderModel();
        }
    }

    function openFolderPath(pathStr, markManual) {
        if (markManual) userPickedFolder = true;
        folderLabel = String(pathStr || "/storage/emulated/0/Pictures");
        initFolderModel();
    }

    function appendGameScreenshotsFallback() {
        for (var i = 0; i < api.allGames.count; i++) {
            var g = api.allGames.get(i);
            var shots = g.assets ? g.assets.screenshots : null;
            if (shots && shots.length > 0) {
                for (var s = 0; s < Math.min(shots.length, 2); s++) {
                    if (shots[s] && shots[s] !== "") photosModel.append({ title: g.title, url: shots[s], isDir: false, filePath: "" });
                }
            } else if (g.assets && g.assets.background && g.assets.background !== "") {
                photosModel.append({ title: g.title, url: g.assets.background, isDir: false, filePath: "" });
            }
        }
    }

    function syncFolderModel() {
        // Wait while FolderListModel status === 2 (Loading)
        if (folderModelObj && folderModelObj.status === 2) {
            return;
        }
        photosModel.clear();
        var addedFiles = 0;
        var addedDirs = 0;
        if (folderModelObj && folderModelObj.count > 0) {
            for (var k = 0; k < folderModelObj.count && (addedFiles + addedDirs) < 160; k++) {
                var fUrl = "";
                var fName = "";
                var fPath = "";
                var isDir = false;
                try {
                    isDir = Boolean(folderModelObj.get(k, "fileIsDir"));
                    fUrl = String(folderModelObj.get(k, "fileURL") || folderModelObj.get(k, "fileUrl") || "");
                    fName = String(folderModelObj.get(k, "fileName") || "");
                    fPath = String(folderModelObj.get(k, "filePath") || "");
                } catch (e) {}
                if (fUrl === "" && fPath !== "") {
                    fUrl = (fPath.indexOf("/") === 0 ? "file://" + fPath : "file:///" + fPath);
                }
                if (fName === "" && fPath !== "") {
                    var segs = fPath.split("/");
                    fName = segs[segs.length - 1] || "Photo";
                }
                if (isDir) {
                    if (fName !== "." && fName !== ".." && fName.charAt(0) !== ".") {
                        var dirDest = fPath !== "" ? fPath : fUrl.replace(/^file:\/\//, "");
                        photosModel.append({ title: fName, url: "../assets/images/navigation/ns2_album.svg", isDir: true, filePath: dirDest });
                        addedDirs++;
                    }
                } else if (fUrl !== "") {
                    photosModel.append({ title: fName || "Photo", url: fUrl, isDir: false, filePath: fPath });
                    addedFiles++;
                }
            }
        }
        if (addedFiles === 0 && addedDirs === 0) {
            if (!userPickedFolder && probeIdx < candidateFolders.length) {
                var nextDir = candidateFolders[probeIdx];
                probeIdx += 1;
                if (nextDir !== folderLabel) {
                    folderLabel = nextDir;
                    initFolderModel();
                    return;
                }
            }
            if (!userPickedFolder) {
                appendGameScreenshotsFallback();
            }
        }
        selectedIndex = 0;
        lightboxIndex = -1;
    }

    function normalizedFolderUrl(rawPath) {
        var p = String(rawPath || "").trim();
        if (p === "") p = "/storage/emulated/0/Pictures";
        if (p.indexOf("file://") === 0) return p;
        if (p.indexOf("/") !== 0) p = "/" + p;
        return "file://" + p;
    }

    function initFolderModel() {
        var targetUrl = normalizedFolderUrl(folderLabel);
        if (folderModelObj) {
            try {
                if (String(folderModelObj.folder || "") === targetUrl && folderModelObj.status !== 2) {
                    syncFolderModel();
                } else {
                    photosModel.clear();
                    folderModelObj.folder = targetUrl;
                }
            } catch (e) {}
            return;
        }
        var filterStr = '["*.png","*.jpg","*.jpeg","*.webp","*.gif","*.bmp","*.heic"]';
        var candidates = [
            'import QtQuick 2.12; import Qt.labs.folderlistmodel 2.12; FolderListModel { showDirs: true; showFiles: true; showDirsFirst: true; showDotAndDotDot: false; caseSensitive: false; nameFilters: ' + filterStr + ' }',
            'import QtQuick 2.12; import Qt.labs.folderlistmodel 2.1; FolderListModel { showDirs: true; showFiles: true; showDirsFirst: true; showDotAndDotDot: false; caseSensitive: false; nameFilters: ' + filterStr + ' }',
            'import QtQuick 2.12; import Qt.labs.folderlistmodel 2.0; FolderListModel { showDirs: true; showFiles: true; showDirsFirst: true; showDotAndDotDot: false; nameFilters: ' + filterStr + ' }'
        ];
        for (var c = 0; c < candidates.length; c++) {
            try {
                var obj = Qt.createQmlObject(candidates[c], albumRoot, "albumFolderModel_" + c);
                if (obj) {
                    folderModelObj = obj;
                    obj.folder = targetUrl;
                    return;
                }
            } catch (err) {}
        }
        if (!userPickedFolder) appendGameScreenshotsFallback();
    }

    Connections {
        target: albumRoot.folderModelObj
        ignoreUnknownSignals: true
        onCountChanged: {
            if (albumRoot.folderModelObj && albumRoot.folderModelObj.status !== 2) albumRoot.syncFolderModel();
        }
        onStatusChanged: {
            if (albumRoot.folderModelObj && albumRoot.folderModelObj.status !== 2) albumRoot.syncFolderModel();
        }
    }

    function openItemAt(idx) {
        if (idx < 0 || idx >= photosModel.count) return;
        var it = photosModel.get(idx);
        if (it && it.isDir && it.filePath) {
            navSound.play();
            openFolderPath(it.filePath, true);
        } else {
            selectSfx.play();
            lightboxIndex = idx;
        }
    }

    function scanScreenshots() {
        probeIdx = 0;
        userPickedFolder = false;
        folderLabel = (api.memory.has("Photos Directory") && api.memory.get("Photos Directory") !== "") ? String(api.memory.get("Photos Directory")) : (api.memory.has("Gallery Folder Label") && api.memory.get("Gallery Folder Label") !== "" ? String(api.memory.get("Gallery Folder Label")) : "/storage/emulated/0/Pictures");
        initFolderModel();
    }

    onVisibleChanged: { if (visible) { scanScreenshots(); albumRoot.forceActiveFocus(); } }

    Keys.onLeftPressed: { if (photosModel.count === 0) return; navSound.play(); if (lightboxIndex >= 0) lightboxIndex = (lightboxIndex - 1 + photosModel.count) % photosModel.count; else selectedIndex = (selectedIndex - 1 + photosModel.count) % photosModel.count; }
    Keys.onRightPressed: { if (photosModel.count === 0) return; navSound.play(); if (lightboxIndex >= 0) lightboxIndex = (lightboxIndex + 1) % photosModel.count; else selectedIndex = (selectedIndex + 1) % photosModel.count; }
    Keys.onUpPressed: { if (lightboxIndex >= 0 || photosModel.count === 0) return; navSound.play(); selectedIndex = Math.max(0, selectedIndex - 4); }
    Keys.onDownPressed: { if (lightboxIndex >= 0 || photosModel.count === 0) return; navSound.play(); selectedIndex = Math.min(photosModel.count - 1, selectedIndex + 4); }
    Keys.onBackPressed: { event.accepted = true; backSfx.play(); lightboxIndex = -1; showHomeScreen(); }
    Keys.onEscapePressed: { event.accepted = true; backSfx.play(); if (lightboxIndex >= 0) lightboxIndex = -1; else showHomeScreen(); }
    Keys.onReleased: {
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function")
            root.handleGlobalSleepCombo(event.key, false, event.isAutoRepeat);
    }

    Keys.onPressed: {
        if (typeof root !== "undefined" && typeof root.handleGlobalSleepCombo === "function" && root.handleGlobalSleepCombo(event.key, true, event.isAutoRepeat)) { event.accepted = true; return; }
        if (api.keys.isAccept(event) && !event.isAutoRepeat) {
            event.accepted = true;
            if (lightboxIndex < 0 && photosModel.count > 0) {
                openItemAt(selectedIndex);
            }
        } else if ((api.keys.isCancel(event) || event.key === Qt.Key_Escape || event.key === Qt.Key_B || event.key === Qt.Key_Backspace) && !event.isAutoRepeat) {
            event.accepted = true; backSfx.play();
            if (lightboxIndex >= 0) lightboxIndex = -1; else showHomeScreen();
        }
    }

    Rectangle { anchors.fill: parent; color: albumRoot.pageBg }

    Item {
        id: albumHeader
        anchors { top: parent.top; left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
        height: Math.round(screenheight * 0.112)
        Row {
            anchors { left: parent.left; verticalCenter: parent.verticalCenter } spacing: vpx(12)
            Image { width: vpx(28); height: vpx(28); source: "../assets/images/navigation/ns2_album.svg"; fillMode: Image.PreserveAspectFit; smooth: true; anchors.verticalCenter: parent.verticalCenter }
            Column {
                anchors.verticalCenter: parent.verticalCenter
                Text { text: tr("Album"); color: albumRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.035); font.bold: true }
                Text { text: albumRoot.folderLabel; color: albumRoot.textMuted; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.017) }
            }
        }
        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: albumRoot.dividerColor }
    }

    Row {
        id: albumFolderStrip
        visible: albumRoot.lightboxIndex < 0
        anchors { top: albumHeader.bottom; topMargin: vpx(10); left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
        height: vpx(34)
        spacing: vpx(8)
        Rectangle {
            visible: albumRoot.isParentFolderAvailable()
            width: vpx(68); height: vpx(30); radius: vpx(8); color: albumRoot.cardBg; border.width: 1; border.color: albumRoot.dividerColor
            Text { anchors.centerIn: parent; text: ".. Up"; color: albumRoot.textMain; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: true }
            MouseArea { anchors.fill: parent; onClicked: { navSound.play(); albumRoot.navigateUpFolder(); } }
        }
        Repeater {
            model: [
                { label: "Storage", dir: "/storage/emulated/0" },
                { label: "Screenshots", dir: "/storage/emulated/0/Pictures/Screenshots" },
                { label: "Camera", dir: "/storage/emulated/0/DCIM/Camera" },
                { label: "Pictures", dir: "/storage/emulated/0/Pictures" },
                { label: "Downloads", dir: "/storage/emulated/0/Download" },
                { label: "DCIM", dir: "/storage/emulated/0/DCIM" }
            ]
            delegate: Rectangle {
                property bool cur: albumRoot.folderLabel === modelData.dir
                width: fTxt.implicitWidth + vpx(22); height: vpx(30); radius: vpx(8)
                color: cur ? "#215FE5" : albumRoot.cardBg
                border.width: 1; border.color: cur ? "#215FE5" : albumRoot.dividerColor
                Text { id: fTxt; anchors.centerIn: parent; text: tr(modelData.label); color: cur ? "#FFFFFF" : albumRoot.textMain; font.family: titleFont.name; font.pixelSize: vpx(13); font.bold: cur }
                MouseArea { anchors.fill: parent; onClicked: { navSound.play(); albumRoot.openFolderPath(modelData.dir, true); } }
            }
        }
    }

    Item {
        anchors { top: albumFolderStrip.visible ? albumFolderStrip.bottom : albumHeader.bottom; bottom: albumFooter.top; left: parent.left; right: parent.right; margins: vpx(20) }
        Item {
            visible: albumRoot.lightboxIndex >= 0 && albumRoot.lightboxIndex < photosModel.count
            anchors.fill: parent
            Image {
                anchors { top: parent.top; bottom: shotCaption.top; bottomMargin: vpx(10); left: parent.left; right: parent.right }
                source: (albumRoot.lightboxIndex >= 0 && albumRoot.lightboxIndex < photosModel.count) ? photosModel.get(albumRoot.lightboxIndex).url : ""
                fillMode: Image.PreserveAspectFit; smooth: true; asynchronous: true
            }
            Text {
                id: shotCaption; anchors { bottom: parent.bottom; horizontalCenter: parent.horizontalCenter }
                text: (albumRoot.lightboxIndex >= 0 && albumRoot.lightboxIndex < photosModel.count) ? photosModel.get(albumRoot.lightboxIndex).title : ""
                color: albumRoot.textMuted; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.022)
            }
        }
        Text {
            visible: photosModel.count === 0; anchors.centerIn: parent; width: parent.width * 0.7; wrapMode: Text.WordWrap; horizontalAlignment: Text.AlignHCenter
            text: tr("No images found in this folder. Pick another folder above or browse Storage.")
            color: albumRoot.textMuted; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.023)
        }
        GridView {
            visible: albumRoot.lightboxIndex < 0 && photosModel.count > 0; anchors.fill: parent
            cellWidth: Math.floor(width / 4); cellHeight: Math.round(cellWidth * 0.62); clip: true
            model: photosModel; currentIndex: albumRoot.selectedIndex
            delegate: Item {
                width: GridView.view.cellWidth; height: GridView.view.cellHeight
                Rectangle {
                    anchors.fill: parent; anchors.margins: vpx(6); radius: vpx(10); color: albumRoot.cardBg
                    border.width: albumRoot.selectedIndex === index ? vpx(3) : 1; border.color: albumRoot.selectedIndex === index ? "#215FE5" : albumRoot.dividerColor
                    clip: true
                    Image {
                        anchors.fill: parent
                        anchors.margins: model.isDir ? vpx(26) : 0
                        source: url
                        fillMode: model.isDir ? Image.PreserveAspectFit : Image.PreserveAspectCrop
                        smooth: true; asynchronous: true
                    }
                    Rectangle { anchors { bottom: parent.bottom; left: parent.left; right: parent.right } height: vpx(24); color: "#99000000"
                        Text { anchors { verticalCenter: parent.verticalCenter; left: parent.left; right: parent.right; leftMargin: vpx(8); rightMargin: vpx(8) } text: model.isDir ? ("[Folder] " + title) : title; color: "#FFFFFF"; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.016); elide: Text.ElideRight }
                    }
                    MouseArea { anchors.fill: parent; onClicked: { albumRoot.selectedIndex = index; albumRoot.openItemAt(index); } }
                }
            }
        }
    }

    Item {
        id: albumFooter
        anchors { bottom: parent.bottom; left: parent.left; right: parent.right; leftMargin: screenmargin; rightMargin: screenmargin }
        height: Math.round(screenheight * 0.088)
        Rectangle { anchors.top: parent.top; width: parent.width; height: 1; color: albumRoot.dividerColor }
        Image { anchors { left: parent.left; verticalCenter: parent.verticalCenter } width: vpx(36); height: vpx(26); source: "../assets/images/navigation/ns2_controller_glyph.svg"; fillMode: Image.PreserveAspectFit; smooth: true }
        Row {
            anchors { right: parent.right; verticalCenter: parent.verticalCenter } spacing: vpx(8)
            Rectangle { width: vpx(26); height: vpx(26); radius: width / 2; color: albumRoot.textMain; anchors.verticalCenter: parent.verticalCenter
                Text { anchors.centerIn: parent; text: "B"; color: albumRoot.pageBg; font.family: titleFont.name; font.pixelSize: vpx(14); font.bold: true }
            }
            Text { text: tr("Back"); color: albumRoot.textMain; font.family: titleFont.name; font.pixelSize: Math.round(screenheight * 0.023); anchors.verticalCenter: parent.verticalCenter }
            MouseArea { anchors.fill: parent; onClicked: { backSfx.play(); if (albumRoot.lightboxIndex >= 0) albumRoot.lightboxIndex = -1; else showHomeScreen(); } }
        }
    }
}
