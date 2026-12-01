import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  HelpCircle,
  ImagePlus,
  Loader2,
  Minus,
  Pencil,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Type,
  UserPlus,
  Users,
  Vibrate,
  Volume2,
} from 'lucide-react';
import type {
  AdaptivePalette,
  AlbumPhotoItem,
  GameItem,
  PlayActivityEntry,
  SkylineConfig,
  ThemeAppearanceMode,
  UserProfile,
} from '../types/skyline';
import { HUD_THEME_SWATCHES } from '../utils/artworkPalette';
import { buildSkylineConfigQueryString } from '../utils/skylineConfigQuery';
import { DEFAULT_SKYLINE_CONFIG, type Switch2LayoutMetrics } from '../utils/rp5Layout';
import { playUiSound } from '../utils/uiSounds';
import { vibrateSoftBump, vibrateSoftToggle } from '../utils/haptics';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { UiKitAvatar } from './UiKitAvatar';
import { BottomControllerGlyph } from './BottomControllerGlyph';

export type ProfileSettingsTab =
  | 'profile'
  | 'friends'
  | 'customize'
  | 'hud'
  | 'storage'
  | 'userSettings'
  | 'about';

interface ProfileSettingsViewProps {
  initialTab?: ProfileSettingsTab;
  activeUser: UserProfile;
  users: UserProfile[];
  games: GameItem[];
  playActivityLog?: PlayActivityEntry[];
  config: SkylineConfig;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  onUpdateConfig: (next: SkylineConfig) => void;
  onRenameUser: (userId: string, nextName: string) => void;
  onSelectUser: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
  onLoadAlbumPhotos: (photos: AlbumPhotoItem[], folderLabel: string) => void;
  onApplyAlbumDirectory?: (dirPath: string) => void;
  onBulkScrapeSystem?: (platform: string) => Promise<{ updated: number; total: number }>;
  onOpenUserSelect: () => void;
  onSelectGame: (idx: number) => void;
  onClose: () => void;
}

const TAB_ORDER: ProfileSettingsTab[] = [
  'profile',
  'friends',
  'customize',
  'hud',
  'storage',
  'userSettings',
  'about',
];

const DOWNLOADS_STORAGE_KEY = 'skyline2_netflix_downloads_v1';

interface OfflineDownloadSummary {
  id: string;
  title: string;
  sizeLabel?: string;
  savedPath?: string;
}

function readOfflineDownloads(): OfflineDownloadSummary[] {
  try {
    const raw = localStorage.getItem(DOWNLOADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineDownloadSummary[]) : [];
  } catch {
    return [];
  }
}

const SETTINGS_NAV_STATE_KEY = 'skyline2_settings_nav_state_v1';

interface SavedSettingsNavState {
  activeTab?: ProfileSettingsTab;
  contentRowIdx?: number;
  focusZone?: 'sidebar' | 'content';
}

function loadSettingsNavState(): SavedSettingsNavState {
  try {
    const raw = sessionStorage.getItem(SETTINGS_NAV_STATE_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as SavedSettingsNavState) || {};
  } catch {
    return {};
  }
}

export function ProfileSettingsView({
  initialTab,
  activeUser,
  users,
  games,
  playActivityLog = [],
  config,
  palette,
  metrics,
  onUpdateConfig,
  onRenameUser,
  onSelectUser,
  onDeleteUser,
  onLoadAlbumPhotos,
  onApplyAlbumDirectory,
  onBulkScrapeSystem,
  onOpenUserSelect,
  onSelectGame,
  onClose,
}: ProfileSettingsViewProps) {
  const initialSaved = useRef<SavedSettingsNavState>(loadSettingsNavState()).current;
  const [activeTab, setActiveTab] = useState<ProfileSettingsTab>(
    initialTab || initialSaved.activeTab || 'profile'
  );
  const [focusZone, setFocusZone] = useState<'sidebar' | 'content'>(
    initialSaved.focusZone || 'sidebar'
  );
  const [contentRowIdx, setContentRowIdx] = useState(
    !initialTab && typeof initialSaved.contentRowIdx === 'number' && initialSaved.contentRowIdx >= 0
      ? initialSaved.contentRowIdx
      : 0
  );
  const [editingControl, setEditingControl] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(activeUser.name);
  const [albumDirDraft, setAlbumDirDraft] = useState(config.albumFolderLabel);
  const [downloadsDirDraft, setDownloadsDirDraft] = useState(
    config.downloadsLocation || '/storage/emulated/0/Download/ParadiseTV'
  );
  const [sdCardInserted, setSdCardInserted] = useState(false);
  const [movedToSdGb, setMovedToSdGb] = useState(0);
  const [showManageSoftware, setShowManageSoftware] = useState(false);
  const [offlineDownloads, setOfflineDownloads] = useState<OfflineDownloadSummary[]>(readOfflineDownloads);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [showActivityHelp, setShowActivityHelp] = useState(false);
  const [downloadingTheme, setDownloadingTheme] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [installedThemeVersion] = useState<string>(() => {
    try {
      return localStorage.getItem('skyline3_installed_theme_version_v1') || '3.1.0';
    } catch {
      return '3.1.0';
    }
  });
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'downloading' | 'ready' | 'error'>('idle');
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [updateNote, setUpdateNote] = useState<string>('');
  const [scrapePlatform, setScrapePlatform] = useState<string>('all');
  const [scrapingArtwork, setScrapingArtwork] = useState(false);
  const [scrapeResultText, setScrapeResultText] = useState<string | null>(null);

  const albumFolderInputRef = useRef<HTMLInputElement>(null);
  const albumFilesInputRef = useRef<HTMLInputElement>(null);
  const prevInitialTabRef = useRef(initialTab);

  useEffect(() => {
    if (prevInitialTabRef.current !== initialTab && initialTab) {
      prevInitialTabRef.current = initialTab;
      setActiveTab(initialTab);
      setContentRowIdx(0);
      setEditingControl(false);
      setEditingName(false);
      setShowManageSoftware(false);
    }
  }, [initialTab]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        SETTINGS_NAV_STATE_KEY,
        JSON.stringify({ activeTab, contentRowIdx, focusZone })
      );
    } catch {
      // ignore session storage errors
    }
  }, [activeTab, contentRowIdx, focusZone]);

  useEffect(() => {
    if (activeTab === 'storage') {
      setOfflineDownloads(readOfflineDownloads());
    }
  }, [activeTab]);

  useEffect(() => {
    setDraftName(activeUser.name);
  }, [activeUser.name]);

  useEffect(() => {
    setAlbumDirDraft(config.albumFolderLabel);
  }, [config.albumFolderLabel]);

  useEffect(() => {
    setDownloadsDirDraft(config.downloadsLocation || '/storage/emulated/0/Download/ParadiseTV');
  }, [config.downloadsLocation]);

  const activityCount = Math.min(5, games.length);

  // Scroll focused right-pane control into view cleanly
  useEffect(() => {
    if (focusZone !== 'content') return;
    const el = document.querySelector(`[data-settings-row="${activeTab}-${contentRowIdx}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeTab, contentRowIdx, focusZone]);

  // Complete 2D D-Pad Navigation inside Settings (Sidebar + All Right-Pane Controls)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        Boolean(target) &&
        ((target!.tagName === 'INPUT' &&
          !['range', 'checkbox', 'radio', 'button', 'submit'].includes(
            (target as HTMLInputElement).type
          )) ||
          target!.tagName === 'TEXTAREA');

      if (isTextInput) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          target?.blur();
          if (editingName) setEditingName(false);
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (target && (target.tagName === 'SELECT' || target.tagName === 'INPUT')) {
          target.blur();
        }
        if (showManageSoftware) {
          playUiSound('back', config.uiSoundsEnabled);
          setShowManageSoftware(false);
        } else if (editingName) {
          playUiSound('back', config.uiSoundsEnabled);
          setEditingName(false);
        } else {
          setEditingControl(false);
          onClose();
        }
        return;
      }

      if (focusZone === 'sidebar') {
        const curIdx = TAB_ORDER.indexOf(activeTab);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          playUiSound('tick', config.uiSoundsEnabled);
          vibrateSoftToggle();
          const next = TAB_ORDER[(curIdx + 1) % TAB_ORDER.length];
          setActiveTab(next);
          setContentRowIdx(0);
          setEditingControl(false);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          playUiSound('tick', config.uiSoundsEnabled);
          vibrateSoftToggle();
          const prev = TAB_ORDER[(curIdx - 1 + TAB_ORDER.length) % TAB_ORDER.length];
          setActiveTab(prev);
          setContentRowIdx(0);
          setEditingControl(false);
        } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          playUiSound('confirm', config.uiSoundsEnabled);
          vibrateSoftBump();
          setFocusZone('content');
          setContentRowIdx(0);
          setEditingControl(false);
        }
        return;
      }

      const isNumericSliderRow =
        (activeTab === 'customize' && contentRowIdx >= 4 && contentRowIdx <= 11) ||
        (activeTab === 'userSettings' && contentRowIdx === 0);

      if (editingControl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Inside right pane content zone (all 7 tabs supported)
      const rowCounts: Record<ProfileSettingsTab, number> = {
        profile: 2 + activityCount, // 0: Edit Name, 1: Activity Help, 2..N: Play Activity games
        friends: 1, // 0: Friend Code Panel
        customize: 12, // 0: Reset, 1: UI Sounds, 2: Haptic Feedback, 3: Game Bg, 4..11: Sliders
        hud: 10, // 0..7: 4x2 swatches, 8: Artwork Color Sync, 9: Appearance Polarity
        storage: 5, // 0: Memory cards, 1: Move Data, 2: Quick Delete, 3: Manage Software, 4: Save Data
        userSettings: 14, // 0..12 existing + 13: Software Update
        about: 3, // 0: GitHub link, 1: Download ZIP, 2: Software Update
      };
      const maxRows = rowCounts[activeTab] ?? 1;

      if (activeTab === 'hud' && contentRowIdx < 8) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          const next = contentRowIdx + 4 < 8 ? contentRowIdx + 4 : 8;
          setContentRowIdx(next);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (contentRowIdx >= 4) setContentRowIdx(contentRowIdx - 4);
          else setContentRowIdx(9);
          return;
        }
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        playUiSound('tick', config.uiSoundsEnabled);
        vibrateSoftToggle();
        setContentRowIdx((r) => (r + 1 < maxRows ? r + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        playUiSound('tick', config.uiSoundsEnabled);
        vibrateSoftToggle();
        setContentRowIdx((r) => (r - 1 >= 0 ? r - 1 : maxRows - 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
        const dir = e.key === 'ArrowLeft' ? -1 : 1;

        if (activeTab === 'profile') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowLeft') {
            vibrateSoftToggle();
            setFocusZone('sidebar');
          } else if (e.key === 'Enter') {
            vibrateSoftBump();
            if (contentRowIdx === 0) setEditingName(true);
            else if (contentRowIdx === 1) setShowActivityHelp((v) => !v);
            else {
              const sorted = [...games].sort((a, b) => (b.lastPlayedSeq ?? 0) - (a.lastPlayedSeq ?? 0));
              const picked = sorted[contentRowIdx - 2];
              const origIdx = picked ? games.findIndex((g) => g.id === picked.id) : -1;
              if (origIdx >= 0) {
                onSelectGame(origIdx);
                onClose();
              }
            }
          }
        } else if (activeTab === 'friends') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowLeft') {
            vibrateSoftToggle();
            setFocusZone('sidebar');
          }
        } else if (activeTab === 'customize') {
          e.preventDefault();
          e.stopPropagation();
          if (isNumericSliderRow && e.key === 'Enter') {
            playUiSound('confirm', config.uiSoundsEnabled);
            vibrateSoftBump();
            setEditingControl((v) => !v);
            return;
          }
          if (isNumericSliderRow && !editingControl && e.key === 'ArrowLeft') {
            vibrateSoftToggle();
            setFocusZone('sidebar');
            return;
          }
          const stepMul5 = (val: number, min: number, max: number) =>
            Math.max(min, Math.min(max, Math.round(val / 5) * 5 + dir * 5));

          if (contentRowIdx === 0) {
            if (e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else if (e.key === 'Enter') {
              vibrateSoftBump();
              onUpdateConfig(DEFAULT_SKYLINE_CONFIG);
            }
          } else if (contentRowIdx === 1) {
            if (e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else {
              vibrateSoftToggle();
              onUpdateConfig({ ...config, uiSoundsEnabled: !config.uiSoundsEnabled });
            }
          } else if (contentRowIdx === 2) {
            if (e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else {
              const nextHaptics = config.hapticsEnabled === false;
              onUpdateConfig({ ...config, hapticsEnabled: nextHaptics });
              if (nextHaptics) vibrateSoftBump();
            }
          } else if (contentRowIdx === 3) {
            if (e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else {
              vibrateSoftToggle();
              onUpdateConfig({ ...config, enableBackgroundArt: !config.enableBackgroundArt });
            }
          } else if (contentRowIdx === 4) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, backgroundDimPct: stepMul5(config.backgroundDimPct, 0, 100) });
          } else if (contentRowIdx === 5) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, backgroundBlurPct: stepMul5(config.backgroundBlurPct ?? 25, 0, 100) });
          } else if (contentRowIdx === 6) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, cardSizePct: stepMul5(config.cardSizePct, 25, 45) });
          } else if (contentRowIdx === 7) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, allSoftwareSizePct: stepMul5(config.allSoftwareSizePct, 75, 130) });
          } else if (contentRowIdx === 8) {
            vibrateSoftToggle();
            const pct = stepMul5(Math.round(config.cardSpacingRatio * 100), 5, 25);
            onUpdateConfig({ ...config, cardSpacingRatio: Number((pct / 100).toFixed(3)) });
          } else if (contentRowIdx === 9) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, borderThicknessPx720: stepMul5(config.borderThicknessPx720, 5, 15) });
          } else if (contentRowIdx === 10) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, dockHeightPct: stepMul5(config.dockHeightPct, 10, 20) });
          } else if (contentRowIdx === 11) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, systemFontScalePct: stepMul5(config.systemFontScalePct || 100, 85, 135) });
          }
        } else if (activeTab === 'hud') {
          e.preventDefault();
          e.stopPropagation();
          if (contentRowIdx < 8) {
            if (e.key === 'ArrowLeft' && contentRowIdx % 4 === 0) {
              vibrateSoftToggle();
              setFocusZone('sidebar');
              return;
            }
            vibrateSoftToggle();
            const nextSwatchIdx = Math.max(0, Math.min(7, contentRowIdx + (e.key === 'Enter' ? 0 : dir)));
            setContentRowIdx(nextSwatchIdx);
            const sw = HUD_THEME_SWATCHES[nextSwatchIdx];
            if (sw) onUpdateConfig({ ...config, hudThemeId: sw.id });
          } else if (contentRowIdx === 8) {
            if (e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else {
              vibrateSoftToggle();
              onUpdateConfig({ ...config, adaptiveColors: !config.adaptiveColors });
            }
          } else if (contentRowIdx === 9) {
            vibrateSoftToggle();
            const modes: ThemeAppearanceMode[] = ['auto', 'light', 'dark'];
            const nextM = modes[(modes.indexOf(config.appearanceMode) + (dir === -1 ? 2 : 1)) % 3];
            onUpdateConfig({ ...config, appearanceMode: nextM });
          }
        } else if (activeTab === 'storage') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowLeft') {
            vibrateSoftToggle();
            setFocusZone('sidebar');
          } else if (e.key === 'Enter') {
            vibrateSoftBump();
            (document.querySelector(`[data-settings-row="storage-${contentRowIdx}"]`) as HTMLElement | null)?.click();
          }
        } else if (activeTab === 'userSettings') {
          e.preventDefault();
          e.stopPropagation();
          if (contentRowIdx === 0) {
            if (e.key === 'Enter') {
              playUiSound('confirm', config.uiSoundsEnabled);
              vibrateSoftBump();
              setEditingControl((v) => !v);
            } else if (!editingControl && e.key === 'ArrowLeft') {
              vibrateSoftToggle();
              setFocusZone('sidebar');
            } else {
              vibrateSoftToggle();
              onUpdateConfig({
                ...config,
                brightnessPct: Math.max(35, Math.min(100, Math.round(config.brightnessPct / 5) * 5 + dir * 5)),
              });
            }
          } else if (contentRowIdx === 1) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, browserMode: config.browserMode === 'in-app' ? 'chrome' : 'in-app' });
          } else if (contentRowIdx === 2) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') { vibrateSoftBump(); albumFolderInputRef.current?.click(); }
          } else if (contentRowIdx === 3) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') { vibrateSoftBump(); albumFilesInputRef.current?.click(); }
          } else if (contentRowIdx === 4) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') {
              vibrateSoftBump();
              (document.querySelector('[data-testid="settings-apply-album-dir"]') as HTMLElement | null)?.click();
            }
          } else if (contentRowIdx === 5) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') {
              vibrateSoftBump();
              (document.querySelector('[data-testid="settings-apply-downloads-dir"]') as HTMLElement | null)?.click();
            }
          } else if (contentRowIdx === 6) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') { vibrateSoftBump(); onOpenUserSelect(); }
          } else if (contentRowIdx === 7) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else { vibrateSoftToggle(); onUpdateConfig({ ...config, showBatteryPercent: !config.showBatteryPercent }); }
          } else if (contentRowIdx === 8) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else {
              vibrateSoftToggle();
              onUpdateConfig({ ...config, timeFormat: config.timeFormat === '12hr' ? '24hr' : '12hr' });
            }
          } else if (contentRowIdx === 9) {
            vibrateSoftToggle();
            onUpdateConfig({ ...config, rp5FrameMode: config.rp5FrameMode === 'fit-16-9' ? 'fill' : 'fit-16-9' });
          } else if (contentRowIdx === 10) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') {
              vibrateSoftBump();
              (document.querySelector('[data-testid="btn-download-pegasus-theme"]') as HTMLElement | null)?.click();
            }
          } else if (contentRowIdx === 11) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') {
              vibrateSoftBump();
              (document.querySelector('[data-testid="btn-scrape-system-artwork"]') as HTMLElement | null)?.click();
            }
          } else if (contentRowIdx === 12) {
            vibrateSoftToggle();
            const intervals: (0 | 10 | 30 | 60)[] = [0, 10, 30, 60];
            const curVal = (config.autoSleepSeconds ?? 30) as 0 | 10 | 30 | 60;
            const curIdx = Math.max(0, intervals.indexOf(curVal));
            const nextVal = intervals[(curIdx + (e.key === 'ArrowLeft' ? intervals.length - 1 : 1)) % intervals.length];
            onUpdateConfig({ ...config, autoSleepSeconds: nextVal });
          } else if (contentRowIdx === 13) {
            if (e.key === 'ArrowLeft') { vibrateSoftToggle(); setFocusZone('sidebar'); }
            else if (e.key === 'Enter') {
              vibrateSoftBump();
              (document.querySelector('[data-testid="btn-software-update"]') as HTMLElement | null)?.click();
            }
          }
        } else if (activeTab === 'about') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowLeft') {
            vibrateSoftToggle();
            setFocusZone('sidebar');
          } else if (e.key === 'Enter') {
            vibrateSoftBump();
            if (contentRowIdx === 0) {
              window.open('https://github.com/RBertoCases/skylineOS', '_blank', 'noopener,noreferrer');
            } else if (contentRowIdx === 1) {
              (document.querySelector('[data-testid="btn-about-download-pegasus"]') as HTMLElement | null)?.click();
            } else {
              (document.querySelector('[data-testid="btn-software-update"]') as HTMLElement | null)?.click();
            }
          }
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeTab, activityCount, config, contentRowIdx, editingControl, editingName, focusZone, games, onClose, onOpenUserSelect, onSelectGame, onUpdateConfig, showManageSoftware]);

  const isDarkPage =
    config.appearanceMode === 'dark' || (config.appearanceMode === 'auto' && palette.isDark);
  const selectedHudSwatch = HUD_THEME_SWATCHES.find((s) => s.id === config.hudThemeId);
  const accentColor =
    config.hudThemeId !== 'auto' && selectedHudSwatch
      ? selectedHudSwatch.hex
      : isDarkPage
        ? '#38BDF8'
        : '#0B6BE8';

  const pageBg = isDarkPage ? '#1A1C21' : '#EFEFEF';
  const sidebarBg = isDarkPage ? '#22252C' : '#EAEAEA';
  const textMain = isDarkPage ? '#F3F4F6' : '#2C2C2C';
  const textMuted = isDarkPage ? '#9CA3AF' : '#6B7280';
  const dividerColor = isDarkPage ? 'rgba(255,255,255,0.12)' : '#C8C8C8';
  const focusCyanBorder = accentColor;

  const h = metrics.viewportHeight;
  const fontScale = (config.systemFontScalePct || 100) / 100;
  const padX = Math.max(24, Math.round(metrics.screenMargin * 0.9));
  const sortedActivityGames = [...games].sort(
    (a, b) => (b.lastPlayedSeq ?? 0) - (a.lastPlayedSeq ?? 0)
  );
  const currentGame = sortedActivityGames[0] ?? games[0] ?? null;

  const formatPlayActivityLine = (g: GameItem) => {
    const totalMins = Math.max(0, Math.round((g.playTimeHours || 0) * 60));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const dur = totalMins === 0 ? '0m' : hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    return `${dur} played · ${g.lastPlayedAt || 'Not played yet'}`;
  };

  const uniquePlatforms = Array.from(new Set(games.map((g) => g.platform).filter(Boolean)));

  const handleRunBulkScrape = async () => {
    if (!onBulkScrapeSystem || scrapingArtwork) return;
    setScrapingArtwork(true);
    setScrapeResultText(null);
    try {
      const res = await onBulkScrapeSystem(scrapePlatform);
      setScrapeResultText(`Scraped ${res.updated} of ${res.total} titles (artwork & trailers)`);
      playUiSound('confirm', config.uiSoundsEnabled);
    } catch {
      setScrapeResultText('Scrape failed to complete. Check network and retry.');
      playUiSound('error', config.uiSoundsEnabled);
    } finally {
      setScrapingArtwork(false);
    }
  };

  const downloadHref = `/api/download/pegasus-theme.zip?${buildSkylineConfigQueryString(config)}`;

  // Replace or configure this external URL when the theme update download link is ready
  const THEME_UPDATE_SOURCE_URL = '';

  const handleSoftwareUpdateAction = async () => {
    if (updateStatus === 'downloading') return;
    if (updateStatus === 'ready') {
      playUiSound('confirm', config.uiSoundsEnabled);
      try {
        localStorage.setItem('skyline3_installed_theme_version_v1', '3.1.0');
        localStorage.setItem('skyline3_theme_updated_at_v1', String(Date.now()));
      } catch {
        // ignore
      }
      window.location.reload();
      return;
    }

    setUpdateStatus('downloading');
    setUpdateProgress(5);
    setUpdateNote('Connecting to theme update package...');
    try {
      const customSource = (() => {
        try {
          return localStorage.getItem('skyline3_theme_update_url_v1') || '';
        } catch {
          return '';
        }
      })();
      const targetUrl =
        customSource.trim() ||
        THEME_UPDATE_SOURCE_URL.trim() ||
        `${downloadHref}&_update=1&_t=${Date.now()}`;

      const response = await fetch(targetUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const contentLength = Number(response.headers.get('content-length') || 0);
      const reader = response.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const pct =
              contentLength > 0
                ? Math.min(95, Math.max(12, Math.round((received / contentLength) * 95)))
                : Math.min(92, 20 + chunks.length * 14);
            setUpdateProgress(pct);
            setUpdateNote(`Downloading latest theme (${Math.round(received / 1024)} KB)...`);
          }
        }
      } else {
        await response.blob();
        setUpdateProgress(85);
      }

      // Smooth visual finish to 100%
      await new Promise((r) => window.setTimeout(r, 220));
      setUpdateProgress(100);
      setUpdateStatus('ready');
      setUpdateNote('Latest theme downloaded. Restart to apply the newest files.');
      playUiSound('confirm', config.uiSoundsEnabled);
    } catch (err) {
      setUpdateStatus('error');
      setUpdateProgress(0);
      setUpdateNote(
        err instanceof Error ? `Update failed: ${err.message}` : 'Failed to download theme update.'
      );
      playUiSound('error', config.uiSoundsEnabled);
    }
  };

  const handleDownloadThemeZip = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (downloadingTheme) return;
    setDownloadingTheme(true);
    setDownloadError(null);
    setDownloadSuccess(false);
    try {
      const freshUrl = `${downloadHref}&_t=${Date.now()}`;
      const response = await fetch(freshUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('zip') && !contentType.includes('octet-stream')) {
        throw new Error('Invalid theme archive response');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'skylineos2-pegasus-theme.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      playUiSound('confirm', config.uiSoundsEnabled);
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2600);
    } catch (err) {
      playUiSound('error', config.uiSoundsEnabled);
      setDownloadError(
        err instanceof Error ? `Download failed: ${err.message}` : 'Failed to download theme ZIP'
      );
    } finally {
      setDownloadingTheme(false);
    }
  };

  const handleAlbumFileChange = (e: React.ChangeEvent<HTMLInputElement>, isFolderPick: boolean) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const loaded: AlbumPhotoItem[] = files.slice(0, 60).map((file, idx) => ({
      id: `local-${Date.now()}-${idx}`,
      name: file.name,
      url: URL.createObjectURL(file),
      addedAt: 'Synced from Folder',
    }));

    let nextLabel = config.albumFolderLabel;
    if (isFolderPick) {
      const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
      const topDir = rel?.split('/')[0];
      if (topDir) nextLabel = `/storage/emulated/0/${topDir}`;
    } else {
      nextLabel = `${files.length} Local Photo${files.length === 1 ? '' : 's'} Selected`;
    }

    onLoadAlbumPhotos(loaded, nextLabel);
    e.target.value = '';
  };

  const navItems: {
    id: ProfileSettingsTab;
    label: string;
    subtitle?: string;
    dividerAfter?: boolean;
  }[] = [
    { id: 'profile', label: 'Profile', dividerAfter: true },
    { id: 'friends', label: 'Friend List' },
    { id: 'customize', label: 'Customize' },
    { id: 'hud', label: 'HUD' },
    { id: 'storage', label: 'Storage', dividerAfter: true },
    { id: 'userSettings', label: 'User Settings' },
    { id: 'about', label: 'About' },
  ];

  // Larger Settings typography for handheld legibility on RP5
  const sidebarFontPx = Math.round(Math.max(24, h * 0.044) * fontScale);
  const optionFontPx = Math.round(Math.max(20, h * 0.036) * fontScale);
  const valueFontPx = Math.round(Math.max(17, h * 0.03) * fontScale);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activeUser.name}’s Settings`}
      data-testid="profile-settings-view"
      className="animate-ns2-fade absolute inset-0 z-40 flex flex-col overflow-hidden select-none"
      style={{ backgroundColor: pageBg, color: textMain }}
    >
      {/* Top Header Row */}
      <div style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}>
        <div
          className="flex items-center justify-between"
          style={{ height: `${Math.max(54, Math.round(h * 0.12))}px` }}
        >
          <div className="flex items-center gap-3.5">
            <UiKitAvatar
              characterId={activeUser.characterId}
              size={Math.max(36, Math.round(h * 0.072))}
              roundedClass="rounded-full"
              alt={activeUser.name}
            />
            <h1
              data-testid="settings-header-title"
              className="font-ud-medium tracking-tight"
              style={{ fontSize: `${Math.round(Math.max(24, h * 0.046) * fontScale)}px` }}
            >
              {activeUser.name}&rsquo;s Settings
            </h1>
          </div>
        </div>
        <div className="w-full h-px" style={{ backgroundColor: dividerColor }} />
      </div>

      {/* Main Split Section (Zero outer container border on sidebar) */}
      <div className="flex-1 flex min-h-0">
        <aside
          className="flex flex-col shrink-0 overflow-y-auto no-scrollbar"
          style={{
            width: '30.5%',
            backgroundColor: sidebarBg,
            paddingLeft: `${padX}px`,
            paddingRight: `${Math.max(16, Math.round(padX * 0.6))}px`,
            paddingTop: `${Math.max(14, Math.round(h * 0.03))}px`,
          }}
        >
          <div className="space-y-1.5">
            {navItems.map((item) => {
              const isSelected = activeTab === item.id;
              const sidebarFocused = focusZone === 'sidebar';
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    data-testid={`profile-tab-${item.id}`}
                    onClick={() => {
                      playUiSound('tick', config.uiSoundsEnabled);
                      vibrateSoftToggle();
                      setActiveTab(item.id);
                      setFocusZone('sidebar');
                      setContentRowIdx(0);
                      setEditingControl(false);
                      setEditingName(false);
                      setShowManageSoftware(false);
                    }}
                    className="relative w-full text-left px-4 py-2.5 cursor-pointer focus:outline-none transition-colors"
                    style={{
                      backgroundColor: isSelected && sidebarFocused
                        ? isDarkPage
                          ? '#2C303A'
                          : '#FFFFFF'
                        : 'transparent',
                      border: isSelected
                        ? `3px solid ${focusCyanBorder}`
                        : '3px solid transparent',
                    }}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1.5 top-2 bottom-2 w-[3.5px]"
                        style={{ backgroundColor: accentColor }}
                      />
                    )}
                    <div
                      className="pl-2 leading-snug font-ud-thin"
                      style={{
                        fontSize: `${sidebarFontPx}px`,
                        color: isSelected ? accentColor : textMain,
                      }}
                    >
                      {item.label}
                    </div>
                  </button>

                  {item.dividerAfter && (
                    <div
                      className="my-2 w-full h-px"
                      style={{ backgroundColor: dividerColor }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        <section
          data-scroll-container="true"
          className="flex-1 overflow-y-auto no-scrollbar"
          style={{
            paddingLeft: `${Math.max(28, Math.round(padX * 1.15))}px`,
            paddingRight: `${Math.max(28, Math.round(padX * 1.15))}px`,
            paddingTop: `${Math.max(18, Math.round(h * 0.036))}px`,
            paddingBottom: `${Math.max(16, Math.round(h * 0.03))}px`,
          }}
        >
          {/* TAB 1: Profile */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="flex items-start gap-7">
                <div className="shrink-0 overflow-hidden">
                  <UiKitAvatar
                    characterId={activeUser.characterId}
                    size={Math.max(118, Math.round(h * 0.255))}
                    roundedClass="rounded-none"
                    alt={activeUser.name}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  <div className="flex items-center justify-between py-2.5 px-1">
                    {editingName ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = draftName.trim();
                          if (trimmed) onRenameUser(activeUser.id, trimmed);
                          setEditingName(false);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onBlur={() => window.getSelection()?.removeAllRanges()}
                          maxLength={14}
                          autoFocus
                          className="px-2 py-0.5 text-sm font-ud-regular rounded focus:outline-none select-text"
                          style={{
                            border: `2px solid ${focusCyanBorder}`,
                            backgroundColor: isDarkPage ? '#2C303A' : '#FFFFFF',
                            color: textMain,
                          }}
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded text-xs font-ud-medium text-white cursor-pointer"
                          style={{ backgroundColor: accentColor }}
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <>
                        <span
                          className="font-ud-semibold"
                          style={{ fontSize: `${Math.round(Math.max(19, h * 0.04) * fontScale)}px` }}
                        >
                          {activeUser.name}
                        </span>
                        <button
                          type="button"
                          data-settings-row="profile-0"
                          aria-label="Edit user name"
                          onClick={() => setEditingName(true)}
                          className="p-1.5 rounded hover:bg-black/5 cursor-pointer focus:outline-none"
                          style={{
                            color: textMuted,
                            border:
                              focusZone === 'content' && contentRowIdx === 0
                                ? `2.5px solid ${accentColor}`
                                : '2.5px solid transparent',
                          }}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>

                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  {currentGame && (
                    <div className="flex items-center gap-3.5 py-2.5 px-1">
                      <img
                        src={currentGame.coverUrl}
                        alt={currentGame.title}
                        referrerPolicy="no-referrer"
                        className="w-13 h-13 object-cover shrink-0 rounded-sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-xs"
                            style={{ backgroundColor: '#2ED573' }}
                          />
                          <span
                            className="font-ud-bold"
                            style={{
                              color: '#2ED573',
                              fontSize: `${Math.round(Math.max(13, h * 0.025) * fontScale)}px`,
                            }}
                          >
                            Online · Last Played
                          </span>
                        </div>
                        <div
                          className="font-ud-semibold truncate mt-0.5"
                          style={{ fontSize: `${Math.round(Math.max(15, h * 0.03) * fontScale)}px` }}
                        >
                          {currentGame.title}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  <div
                    className="py-2.5 px-1 font-ud-regular"
                    style={{ fontSize: `${Math.round(Math.max(14, h * 0.027) * fontScale)}px` }}
                  >
                    <span style={{ color: textMuted }}>Friend Code: </span>
                    <span className="font-ud-semibold tabular-nums">
                      {activeUser.friendCode || 'SW-1234-5678-9012'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Play Activity */}
              <div>
                <div className="flex items-center justify-between pb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-1 h-4"
                      style={{ backgroundColor: isDarkPage ? '#94A3B8' : '#4A4E57' }}
                    />
                    <h2
                      className="font-ud-medium"
                      style={{ fontSize: `${optionFontPx}px` }}
                    >
                      Play Activity
                    </h2>
                  </div>
                  <button
                    type="button"
                    data-settings-row="profile-1"
                    aria-label="Play Activity Info"
                    onClick={() => setShowActivityHelp((v) => !v)}
                    className="p-1 rounded cursor-pointer hover:opacity-75 focus:outline-none"
                    style={{
                      color: textMuted,
                      border:
                        focusZone === 'content' && contentRowIdx === 1
                          ? `2.5px solid ${accentColor}`
                          : '2.5px solid transparent',
                    }}
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>

                {showActivityHelp && (
                  <div
                    className="mb-2 px-3 py-1.5 text-xs font-ud-regular"
                    style={{ backgroundColor: sidebarBg, color: textMuted }}
                  >
                    Play hours track games launched through SkyLine 3 on this Retroid Pocket 5.
                  </div>
                )}

                <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                <div data-testid="profile-play-activity">
                  {sortedActivityGames.slice(0, 5).map((g, idx) => {
                    const rowFocused = focusZone === 'content' && contentRowIdx === idx + 2;
                    const origIdx = games.findIndex((item) => item.id === g.id);
                    return (
                      <div key={g.id}>
                        <button
                          type="button"
                          data-settings-row={`profile-${idx + 2}`}
                          onClick={() => {
                            onSelectGame(origIdx >= 0 ? origIdx : idx);
                            onClose();
                          }}
                          className="w-full flex items-center gap-4 py-2.5 px-2 rounded text-left cursor-pointer hover:bg-black/5 transition-colors focus:outline-none"
                          style={{
                            border: rowFocused
                              ? `2.5px solid ${accentColor}`
                              : '2.5px solid transparent',
                          }}
                        >
                          <img
                            src={g.coverUrl}
                            alt={g.title}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 object-cover shrink-0 rounded-sm"
                          />
                          <div className="min-w-0">
                            <div
                              className="font-ud-medium truncate"
                              style={{ fontSize: `${optionFontPx}px` }}
                            >
                              {g.title}
                            </div>
                            <div
                              className="font-ud-regular mt-0.5"
                              style={{
                                fontSize: `${Math.round(Math.max(15, h * 0.025) * fontScale)}px`,
                                color: accentColor,
                              }}
                            >
                              {formatPlayActivityLine(g)}
                            </div>
                          </div>
                        </button>
                        <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
                      </div>
                    );
                  })}
                </div>

                {/* Recent Play Sessions (Real elapsed session tracking) */}
                <div className="pt-4">
                  <div className="flex items-center gap-2 pb-2">
                    <Clock className="w-4 h-4 opacity-80" />
                    <h3 className="font-ud-medium" style={{ fontSize: `${Math.max(16, optionFontPx - 2)}px` }}>
                      Latest Played Games &amp; Sessions
                    </h3>
                  </div>
                  <div className="h-px w-full mb-2" style={{ backgroundColor: dividerColor }} />
                  {playActivityLog.length === 0 ? (
                    <p className="text-xs font-ud-regular py-2 opacity-75" style={{ color: textMuted }}>
                      Launch any game to track exact start-to-return session minutes here.
                    </p>
                  ) : (
                    <div data-testid="profile-session-log" className="space-y-1.5">
                      {playActivityLog.slice(0, 6).map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg"
                          style={{ backgroundColor: sidebarBg }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={entry.coverUrl}
                              alt={entry.title}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 object-cover rounded shrink-0"
                            />
                            <UiKitAvatar characterId={entry.characterId} size={24} roundedClass="rounded-full" alt={entry.playerName} />
                            <div className="min-w-0">
                              <div className="text-sm font-ud-semibold truncate">{entry.title}</div>
                              <div className="text-[11px] font-ud-regular truncate" style={{ color: textMuted }}>
                                {entry.playerName} · {entry.platform} · {new Date(entry.endedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                          </div>
                          <span
                            className="text-xs font-ud-bold tabular-nums shrink-0 px-2.5 py-1 rounded-md"
                            style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
                          >
                            +{entry.durationMinutes}m
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Friend List */}
          {activeTab === 'friends' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-1">
                <span className="w-1 h-4" style={{ backgroundColor: accentColor }} />
                <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx + 2}px` }}>Friend List</h2>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
              <div
                data-settings-row="friends-0"
                className="py-12 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-xl"
                style={{
                  backgroundColor: sidebarBg,
                  border:
                    focusZone === 'content' && contentRowIdx === 0
                      ? `2.5px solid ${accentColor}`
                      : `1px solid ${dividerColor}`,
                }}
              >
                <Users className="w-10 h-10 opacity-50" />
                <div className="font-ud-bold" style={{ fontSize: `${optionFontPx + 2}px` }}>No Friends Added Yet</div>
                <p
                  className="font-ud-regular max-w-md leading-relaxed"
                  style={{ color: textMuted, fontSize: `${Math.round(14 * fontScale)}px` }}
                >
                  Share your Friend Code ({activeUser.friendCode || 'SW-1234-5678-9012'}) or send requests from GameChat to see real friends here.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: Customize (Home, All Software Size, & System Font Size) */}
          {activeTab === 'customize' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4" style={{ backgroundColor: accentColor }} />
                  <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx + 2}px` }}>
                    Customize Home &amp; All Software
                  </h2>
                </div>
                <button
                  type="button"
                  data-settings-row="customize-0"
                  onClick={() => {
                    vibrateSoftBump();
                    onUpdateConfig(DEFAULT_SKYLINE_CONFIG);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded text-sm font-ud-medium cursor-pointer hover:opacity-80 focus:outline-none"
                  style={{
                    color: accentColor,
                    border:
                      focusZone === 'content' && contentRowIdx === 0
                        ? `2.5px solid ${accentColor}`
                        : '2.5px solid transparent',
                  }}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 1: UI Sounds */}
              <div
                data-settings-row="customize-1"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 1 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 opacity-75" />
                  <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>UI Sounds</span>
                </div>
                <button
                  type="button"
                  data-testid="toggle-ui-sounds"
                  onClick={() => {
                    vibrateSoftToggle();
                    const next = !config.uiSoundsEnabled;
                    onUpdateConfig({ ...config, uiSoundsEnabled: next });
                    if (next) playUiSound('confirm', true);
                  }}
                  className="px-4 py-1.5 rounded-full text-sm font-ud-semibold cursor-pointer min-w-[82px]"
                  style={{
                    backgroundColor: config.uiSoundsEnabled ? accentColor : sidebarBg,
                    color: config.uiSoundsEnabled ? '#FFFFFF' : textMain,
                  }}
                >
                  {config.uiSoundsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 2: Haptic Feedback */}
              <div
                data-settings-row="customize-2"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 2 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="flex items-center gap-2">
                  <Vibrate className="w-4 h-4 opacity-75" />
                  <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Haptic Feedback</span>
                </div>
                <button
                  type="button"
                  data-testid="toggle-haptics"
                  onClick={() => {
                    const next = config.hapticsEnabled === false;
                    onUpdateConfig({ ...config, hapticsEnabled: next });
                    playUiSound('tick', config.uiSoundsEnabled);
                    if (next && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                      try { navigator.vibrate([12]); } catch { /* ignore */ }
                    }
                  }}
                  className="px-4 py-1.5 rounded-full text-sm font-ud-semibold cursor-pointer min-w-[82px]"
                  style={{
                    backgroundColor: config.hapticsEnabled !== false ? accentColor : sidebarBg,
                    color: config.hapticsEnabled !== false ? '#FFFFFF' : textMain,
                  }}
                >
                  {config.hapticsEnabled !== false ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 3: Game Background */}
              <div
                data-settings-row="customize-3"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 3 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Game Background</span>
                <button
                  type="button"
                  data-testid="toggle-game-bg"
                  onClick={() => {
                    vibrateSoftToggle();
                    onUpdateConfig({ ...config, enableBackgroundArt: !config.enableBackgroundArt });
                  }}
                  className="px-4 py-1.5 rounded-full text-sm font-ud-semibold cursor-pointer min-w-[82px]"
                  style={{
                    backgroundColor: config.enableBackgroundArt ? accentColor : sidebarBg,
                    color: config.enableBackgroundArt ? '#FFFFFF' : textMain,
                  }}
                >
                  {config.enableBackgroundArt ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Rows 4..11 Step-5 Controls (< > + Slider + A Edit Lock) */}
              {[
                {
                  id: 'bg-opacity',
                  rowIdx: 4,
                  label: 'Background Transparency',
                  value: `${config.backgroundDimPct}%`,
                  min: 0,
                  max: 100,
                  step: 5,
                  cur: config.backgroundDimPct,
                  disabled: !config.enableBackgroundArt,
                  onChange: (v: number) => onUpdateConfig({ ...config, backgroundDimPct: v }),
                },
                {
                  id: 'bg-blur',
                  rowIdx: 5,
                  label: 'Background Blur',
                  value: `${config.backgroundBlurPct ?? 25}%`,
                  min: 0,
                  max: 100,
                  step: 5,
                  cur: config.backgroundBlurPct ?? 25,
                  disabled: !config.enableBackgroundArt,
                  onChange: (v: number) => onUpdateConfig({ ...config, backgroundBlurPct: v }),
                },
                {
                  id: 'cover-size',
                  rowIdx: 6,
                  label: 'Home Cover Size',
                  value: `${config.cardSizePct}%`,
                  min: 25,
                  max: 45,
                  step: 5,
                  cur: config.cardSizePct,
                  disabled: false,
                  onChange: (v: number) => onUpdateConfig({ ...config, cardSizePct: v }),
                },
                {
                  id: 'allsoft-size',
                  rowIdx: 7,
                  label: 'All Software Size',
                  value: `${config.allSoftwareSizePct}%`,
                  min: 75,
                  max: 130,
                  step: 5,
                  cur: config.allSoftwareSizePct,
                  disabled: false,
                  onChange: (v: number) => onUpdateConfig({ ...config, allSoftwareSizePct: v }),
                },
                {
                  id: 'cover-spacing',
                  rowIdx: 8,
                  label: 'Cover Spacing',
                  value: `${Math.round(config.cardSpacingRatio * 100)}%`,
                  min: 5,
                  max: 25,
                  step: 5,
                  cur: Math.round(config.cardSpacingRatio * 100),
                  disabled: false,
                  onChange: (v: number) =>
                    onUpdateConfig({ ...config, cardSpacingRatio: Number((v / 100).toFixed(3)) }),
                },
                {
                  id: 'border-width',
                  rowIdx: 9,
                  label: 'Border Width',
                  value: `${config.borderThicknessPx720}px`,
                  min: 5,
                  max: 15,
                  step: 5,
                  cur: config.borderThicknessPx720,
                  disabled: false,
                  onChange: (v: number) => onUpdateConfig({ ...config, borderThicknessPx720: v }),
                },
                {
                  id: 'dock-scale',
                  rowIdx: 10,
                  label: 'Dock Size',
                  value: `${Math.round(config.dockHeightPct)}%`,
                  min: 10,
                  max: 20,
                  step: 5,
                  cur: Math.round(config.dockHeightPct),
                  disabled: false,
                  onChange: (v: number) => onUpdateConfig({ ...config, dockHeightPct: v }),
                },
                {
                  id: 'system-font',
                  rowIdx: 11,
                  label: 'System Font Size',
                  value: `${config.systemFontScalePct || 100}%`,
                  min: 85,
                  max: 135,
                  step: 5,
                  cur: config.systemFontScalePct || 100,
                  disabled: false,
                  onChange: (v: number) => onUpdateConfig({ ...config, systemFontScalePct: v }),
                },
              ].map((row) => {
                const isRowFocused = focusZone === 'content' && contentRowIdx === row.rowIdx;
                const isEditing = isRowFocused && editingControl;
                return (
                  <div key={row.id}>
                    <div
                      data-settings-row={`customize-${row.rowIdx}`}
                      data-editing={isEditing ? 'true' : 'false'}
                      className="flex items-center justify-between gap-4 py-3 px-2.5 rounded transition-colors"
                      style={{
                        backgroundColor: isEditing ? (isDarkPage ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)') : 'transparent',
                        border: isEditing
                          ? `3px solid ${accentColor}`
                          : isRowFocused
                            ? `2.5px solid ${accentColor}`
                            : '2.5px solid transparent',
                      }}
                    >
                      <span className="font-ud-semibold shrink-0 flex items-center gap-2" style={{ fontSize: `${optionFontPx}px` }}>
                        {row.id === 'system-font' && <Type className="w-5 h-5 opacity-75" />}
                        <span>{row.label}</span>
                        {isEditing && (
                          <span
                            data-testid="settings-editing-badge"
                            className="px-2 py-0.5 rounded text-xs font-ud-bold text-white"
                            style={{ backgroundColor: accentColor }}
                          >
                            Adjusting (◄ ► / A done)
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2.5 w-80 max-w-[54%]">
                        <button
                          type="button"
                          data-testid={`step-dec-${row.id}`}
                          aria-label={`Decrease ${row.label}`}
                          disabled={row.disabled}
                          onClick={() => {
                            vibrateSoftToggle();
                            const next = Math.max(row.min, Math.min(row.max, Math.round(row.cur / 5) * 5 - row.step));
                            row.onChange(next);
                          }}
                          className="w-8 h-8 rounded flex items-center justify-center font-ud-bold cursor-pointer disabled:opacity-40 shrink-0"
                          style={{
                            backgroundColor: isEditing ? accentColor : sidebarBg,
                            color: isEditing ? '#FFFFFF' : textMain,
                            border: `1px solid ${dividerColor}`,
                            fontSize: `${valueFontPx}px`,
                          }}
                        >
                          &lt;
                        </button>
                        <input
                          type="range"
                          aria-label={row.label}
                          data-testid={`slider-${row.id}`}
                          min={row.min}
                          max={row.max}
                          step={row.step}
                          disabled={row.disabled}
                          value={row.cur}
                          onChange={(e) => {
                            vibrateSoftToggle();
                            row.onChange(Number(e.target.value));
                          }}
                          className="flex-1 cursor-pointer disabled:opacity-40"
                          style={{ accentColor }}
                        />
                        <span
                          data-testid={`val-${row.id}`}
                          className="font-mono-tabular font-ud-bold w-16 text-center shrink-0"
                          style={{ color: accentColor, fontSize: `${valueFontPx}px` }}
                        >
                          {row.value}
                        </span>
                        <button
                          type="button"
                          data-testid={`step-inc-${row.id}`}
                          aria-label={`Increase ${row.label}`}
                          disabled={row.disabled}
                          onClick={() => {
                            vibrateSoftToggle();
                            const next = Math.max(row.min, Math.min(row.max, Math.round(row.cur / 5) * 5 + row.step));
                            row.onChange(next);
                          }}
                          className="w-8 h-8 rounded flex items-center justify-center font-ud-bold cursor-pointer disabled:opacity-40 shrink-0"
                          style={{
                            backgroundColor: isEditing ? accentColor : sidebarBg,
                            color: isEditing ? '#FFFFFF' : textMain,
                            border: `1px solid ${dividerColor}`,
                            fontSize: `${valueFontPx}px`,
                          }}
                        >
                          &gt;
                        </button>
                      </div>
                    </div>
                    <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 4: HUD (Bigger strictly round circle swatches; White text in dark mode, Black text in light mode) */}
          {activeTab === 'hud' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-1">
                <span className="w-1 h-4" style={{ backgroundColor: accentColor }} />
                <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx + 2}px` }}>
                  HUD &amp; Sidebar Colors
                </h2>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div className="space-y-3">
                <div className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>
                  Theme Accent Color
                </div>
                <div
                  data-testid="hud-color-grid"
                  className="grid grid-cols-4 gap-x-6 gap-y-5 py-2"
                >
                  {HUD_THEME_SWATCHES.map((swatch, idx) => {
                    const selected = config.hudThemeId === swatch.id;
                    const focused = focusZone === 'content' && contentRowIdx === idx;
                    const swatchLabelColor = isDarkPage ? '#FFFFFF' : '#111111';
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        data-settings-row={`hud-${idx}`}
                        data-testid={`hud-swatch-${swatch.id}`}
                        onClick={() => {
                          playUiSound('tick', config.uiSoundsEnabled);
                          vibrateSoftToggle();
                          onUpdateConfig({ ...config, hudThemeId: swatch.id });
                        }}
                        className="flex flex-col items-center gap-2 p-1.5 rounded-lg cursor-pointer focus:outline-none"
                        style={{
                          border: focused ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                        }}
                      >
                        <span
                          className="w-16 h-16 aspect-square shrink-0 rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-105"
                          style={{
                            backgroundColor: swatch.hex,
                            outline: selected ? `3.5px solid ${swatch.hex}` : 'none',
                            outlineOffset: '3.5px',
                          }}
                        >
                          {selected && <Check className="w-6 h-6 text-white" strokeWidth={3} />}
                        </span>
                        <span
                          className={`text-sm leading-tight ${selected ? 'font-ud-bold' : 'font-ud-semibold'}`}
                          style={{
                            color: swatchLabelColor,
                            fontSize: `${Math.round(Math.max(14, h * 0.023) * fontScale)}px`,
                          }}
                        >
                          {swatch.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="hud-8"
                className="flex items-center justify-between py-2 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 8 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Artwork Color Sync</span>
                <button
                  type="button"
                  onClick={() => {
                    vibrateSoftToggle();
                    onUpdateConfig({ ...config, adaptiveColors: !config.adaptiveColors });
                  }}
                  className="px-4 py-1.5 rounded-full text-sm font-ud-medium cursor-pointer"
                  style={{
                    backgroundColor: config.adaptiveColors ? accentColor : sidebarBg,
                    color: config.adaptiveColors ? '#FFFFFF' : textMain,
                  }}
                >
                  {config.adaptiveColors ? 'Active' : 'Static'}
                </button>
              </div>

              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="hud-9"
                className="flex items-center justify-between py-2 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 9 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Appearance Polarity</span>
                <div className="flex gap-2">
                  {(['auto', 'light', 'dark'] as ThemeAppearanceMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`appearance-${mode}`}
                      onClick={() => {
                        vibrateSoftToggle();
                        onUpdateConfig({ ...config, appearanceMode: mode });
                      }}
                      className="px-4 py-1.5 rounded-full text-sm font-ud-medium capitalize cursor-pointer"
                      style={{
                        backgroundColor: config.appearanceMode === mode ? accentColor : sidebarBg,
                        color: config.appearanceMode === mode ? '#FFFFFF' : textMain,
                      }}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4.5: Storage (Switch 2 Data Management layout matching reference) */}
          {activeTab === 'storage' && (() => {
            const totalSystemGb = 256;
            const rawSoftwareGb = Math.max(0, games.length * 4.2 + offlineDownloads.length * 1.4 - movedToSdGb);
            const saveGb = Math.max(1.2, +(games.length * 0.18 + playActivityLog.length * 0.05).toFixed(1));
            const albumGb = 2.4;
            const otherGb = 18.0;
            const usedSystemGb = Math.min(totalSystemGb - 1, rawSoftwareGb + saveGb + albumGb + otherGb);
            const freeSystemGb = Math.max(0, totalSystemGb - usedSystemGb);

            const sdTotalGb = 512;
            const sdUsedGb = sdCardInserted ? movedToSdGb : 0;
            const sdFreeGb = Math.max(0, sdTotalGb - sdUsedGb);

            const swPct = (rawSoftwareGb / totalSystemGb) * 100;
            const savePct = (saveGb / totalSystemGb) * 100;
            const albumPct = (albumGb / totalSystemGb) * 100;
            const otherPct = (otherGb / totalSystemGb) * 100;

            return (
              <div data-testid="settings-storage-content" className="space-y-5">
                {/* Top 2-Column Storage Cards: System Memory + microSD Express Card */}
                <div
                  data-settings-row="storage-0"
                  onClick={() => {
                    playUiSound('tick', config.uiSoundsEnabled);
                    setSdCardInserted((v) => !v);
                    setStorageNotice(
                      !sdCardInserted
                        ? 'microSD Express Card (512 GB) mounted'
                        : 'microSD Express Card safely unmounted'
                    );
                  }}
                  className="grid grid-cols-2 gap-4 cursor-pointer"
                >
                  {/* System Memory Card */}
                  <div
                    className="rounded-md p-3.5 transition-colors"
                    style={{
                      backgroundColor: isDarkPage ? '#242730' : '#FFFFFF',
                      border:
                        focusZone === 'content' && contentRowIdx === 0
                          ? `3px solid #E60012`
                          : `3px solid ${accentColor}`,
                    }}
                  >
                    <div
                      className="font-ud-semibold mb-2"
                      style={{ fontSize: `${Math.round(Math.max(15, h * 0.028) * fontScale)}px` }}
                    >
                      System Memory
                    </div>
                    <div
                      className="w-full h-3 rounded-full overflow-hidden flex mb-2.5"
                      style={{
                        backgroundColor: isDarkPage ? '#181A20' : '#E5E7EB',
                        border: `1.5px solid ${dividerColor}`,
                      }}
                    >
                      <div style={{ width: `${swPct}%`, backgroundColor: '#1D4ED8' }} />
                      <div style={{ width: `${savePct}%`, backgroundColor: '#7DD3FC' }} />
                      <div style={{ width: `${albumPct}%`, backgroundColor: '#DC2626' }} />
                      <div style={{ width: `${otherPct}%`, backgroundColor: '#6B7280' }} />
                    </div>
                    <div
                      className="flex items-center justify-between font-ud-medium"
                      style={{ fontSize: `${Math.round(Math.max(14, h * 0.025) * fontScale)}px` }}
                    >
                      <span style={{ color: textMuted }}>Free Space</span>
                      <span className="font-mono-tabular font-ud-bold" style={{ color: textMain }}>
                        {freeSystemGb.toFixed(1)} GB
                      </span>
                    </div>
                  </div>

                  {/* microSD Express Card */}
                  <div
                    className={`rounded-md p-3.5 transition-opacity ${
                      sdCardInserted ? 'opacity-100' : 'opacity-55'
                    }`}
                    style={{
                      backgroundColor: isDarkPage ? '#242730' : '#F3F4F6',
                      border: `1.5px solid ${sdCardInserted ? accentColor : dividerColor}`,
                    }}
                  >
                    <div
                      className="font-ud-semibold mb-2 flex items-center justify-between"
                      style={{ fontSize: `${Math.round(Math.max(15, h * 0.028) * fontScale)}px` }}
                    >
                      <span>microSD Express Card</span>
                      <HardDrive className="w-4 h-4 opacity-60" />
                    </div>
                    <div
                      className="w-full h-3 rounded-full overflow-hidden flex mb-2.5"
                      style={{
                        backgroundColor: isDarkPage ? '#181A20' : '#E5E7EB',
                        border: `1.5px solid ${dividerColor}`,
                      }}
                    >
                      {sdCardInserted && (
                        <div
                          style={{
                            width: `${Math.min(100, (sdUsedGb / sdTotalGb) * 100)}%`,
                            backgroundColor: '#1D4ED8',
                          }}
                        />
                      )}
                    </div>
                    <div
                      className="flex items-center justify-between font-ud-medium"
                      style={{ fontSize: `${Math.round(Math.max(14, h * 0.025) * fontScale)}px` }}
                    >
                      <span style={{ color: textMuted }}>
                        {sdCardInserted ? 'Free Space' : 'Not Inserted'}
                      </span>
                      {sdCardInserted && (
                        <span className="font-mono-tabular font-ud-bold" style={{ color: textMain }}>
                          {sdFreeGb.toFixed(1)} GB
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Color Legend Row (Square Swatches Matching Reference) */}
                <div
                  className="flex flex-wrap items-center gap-5 px-1 font-ud-medium"
                  style={{ fontSize: `${Math.round(Math.max(13, h * 0.022) * fontScale)}px` }}
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-[2px] inline-block" style={{ backgroundColor: '#1D4ED8' }} />
                    <span>Software Data</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-[2px] inline-block" style={{ backgroundColor: '#7DD3FC' }} />
                    <span>Save Data</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-[2px] inline-block" style={{ backgroundColor: '#DC2626' }} />
                    <span>Album Data</span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-3 rounded-[2px] inline-block" style={{ backgroundColor: '#6B7280' }} />
                    <span>Other</span>
                  </span>
                </div>

                {storageNotice && (
                  <div
                    className="px-3.5 py-2 rounded-md text-xs font-ud-semibold"
                    style={{ backgroundColor: `${accentColor}22`, color: accentColor }}
                  >
                    {storageNotice}
                  </div>
                )}

                {/* | Software Data Section */}
                <div>
                  <div className="flex items-center gap-2 pb-2">
                    <span
                      className="w-[3.5px] h-4"
                      style={{ backgroundColor: isDarkPage ? '#94A3B8' : '#4A4E57' }}
                    />
                    <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>
                      Software Data
                    </h2>
                  </div>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  <button
                    type="button"
                    data-settings-row="storage-1"
                    onClick={() => {
                      playUiSound('confirm', config.uiSoundsEnabled);
                      if (!sdCardInserted) {
                        setSdCardInserted(true);
                        setMovedToSdGb(Math.min(48, +(rawSoftwareGb * 0.5).toFixed(1)));
                        setStorageNotice('Inserted virtual microSD Express Card & moved 50% of software data.');
                      } else if (movedToSdGb > 0) {
                        setMovedToSdGb(0);
                        setStorageNotice('Moved software data back to System Memory.');
                      } else {
                        setMovedToSdGb(Math.min(48, +(rawSoftwareGb * 0.5).toFixed(1)));
                        setStorageNotice('Moved software data to microSD Express Card.');
                      }
                    }}
                    className="w-full flex items-center justify-between py-3 px-2.5 text-left cursor-pointer hover:bg-black/5 focus:outline-none"
                    style={{
                      fontSize: `${optionFontPx}px`,
                      border: focusZone === 'content' && contentRowIdx === 1 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                    }}
                  >
                    <span className="font-ud-medium">Move System / microSD Express Card Data</span>
                    <span className="text-xs font-ud-regular" style={{ color: textMuted }}>
                      {movedToSdGb > 0 ? `${movedToSdGb.toFixed(1)} GB on microSD` : 'System Memory'}
                    </span>
                  </button>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  <button
                    type="button"
                    data-settings-row="storage-2"
                    onClick={() => {
                      playUiSound('tick', config.uiSoundsEnabled);
                      const count = offlineDownloads.length;
                      localStorage.removeItem(DOWNLOADS_STORAGE_KEY);
                      setOfflineDownloads([]);
                      setStorageNotice(
                        count > 0
                          ? `Quick Delete removed ${count} cached ParadiseTV offline download(s) (${(count * 1.4).toFixed(1)} GB freed).`
                          : 'Quick Delete complete — no temporary offline media files to clear.'
                      );
                    }}
                    className="w-full flex items-center justify-between py-3 px-2.5 text-left cursor-pointer hover:bg-black/5 focus:outline-none"
                    style={{
                      fontSize: `${optionFontPx}px`,
                      border: focusZone === 'content' && contentRowIdx === 2 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                    }}
                  >
                    <span className="font-ud-medium">Quick Delete</span>
                    <span className="text-xs font-ud-regular" style={{ color: textMuted }}>
                      {offlineDownloads.length} Offline Media Item{offlineDownloads.length === 1 ? '' : 's'}
                    </span>
                  </button>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  <button
                    type="button"
                    data-settings-row="storage-3"
                    onClick={() => {
                      playUiSound('tick', config.uiSoundsEnabled);
                      setShowManageSoftware((v) => !v);
                    }}
                    className="w-full flex items-center justify-between py-3 px-2.5 text-left cursor-pointer hover:bg-black/5 focus:outline-none"
                    style={{
                      fontSize: `${optionFontPx}px`,
                      border: focusZone === 'content' && contentRowIdx === 3 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                    }}
                  >
                    <span className="font-ud-medium">Manage Software</span>
                    <span className="text-xs font-ud-regular" style={{ color: textMuted }}>
                      {games.length} Games · {offlineDownloads.length} Downloads {showManageSoftware ? '▲' : '▼'}
                    </span>
                  </button>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

                  {showManageSoftware && (
                    <div className="py-2.5 px-2 space-y-1.5" style={{ backgroundColor: sidebarBg }}>
                      {offlineDownloads.map((dl) => (
                        <div
                          key={dl.id}
                          className="flex items-center justify-between px-3 py-2 rounded"
                          style={{ backgroundColor: pageBg, border: `1px solid ${dividerColor}` }}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-ud-semibold truncate">{dl.title}</div>
                            <div className="text-[11px] font-ud-regular truncate" style={{ color: textMuted }}>
                              {dl.savedPath || config.downloadsLocation} · {dl.sizeLabel || '1.4 GB'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = offlineDownloads.filter((item) => item.id !== dl.id);
                              localStorage.setItem(DOWNLOADS_STORAGE_KEY, JSON.stringify(next));
                              setOfflineDownloads(next);
                              setStorageNotice(`Deleted "${dl.title}" from ${config.downloadsLocation}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-ud-bold text-white cursor-pointer"
                            style={{ backgroundColor: '#DC2626' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      ))}
                      {games.slice(0, 6).map((g) => (
                        <div
                          key={g.id}
                          className="flex items-center justify-between px-3 py-1.5 rounded"
                          style={{ backgroundColor: pageBg, border: `1px solid ${dividerColor}` }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={g.coverUrl} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded object-cover shrink-0" />
                            <span className="text-sm font-ud-medium truncate">{g.title}</span>
                          </div>
                          <span className="text-xs font-mono-tabular shrink-0" style={{ color: textMuted }}>
                            4.2 GB
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* | Save Data Section */}
                <div>
                  <div className="flex items-center gap-2 pb-2">
                    <span
                      className="w-[3.5px] h-4"
                      style={{ backgroundColor: isDarkPage ? '#94A3B8' : '#4A4E57' }}
                    />
                    <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>
                      Save Data
                    </h2>
                  </div>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
                  <div
                    data-settings-row="storage-4"
                    className="flex items-center justify-between py-3 px-2.5"
                    style={{
                      fontSize: `${optionFontPx}px`,
                      border: focusZone === 'content' && contentRowIdx === 4 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                    }}
                  >
                    <span className="font-ud-medium">Delete Save Data</span>
                    <span className="text-xs font-mono-tabular" style={{ color: textMuted }}>
                      {saveGb.toFixed(1)} GB ({games.length} Titles)
                    </span>
                  </div>
                  <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
                </div>
              </div>
            );
          })()}

          {/* TAB 5: User Settings */}
          {activeTab === 'userSettings' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 pb-1">
                <span className="w-1 h-4" style={{ backgroundColor: accentColor }} />
                <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx + 2}px` }}>
                  User &amp; System Settings
                </h2>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="userSettings-0"
                data-editing={focusZone === 'content' && contentRowIdx === 0 && editingControl ? 'true' : 'false'}
                className="flex items-center justify-between gap-4 py-3 px-2.5 rounded"
                style={{
                  backgroundColor:
                    focusZone === 'content' && contentRowIdx === 0 && editingControl
                      ? isDarkPage
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(0,0,0,0.05)'
                      : 'transparent',
                  border:
                    focusZone === 'content' && contentRowIdx === 0
                      ? `${editingControl ? '3px' : '2.5px'} solid ${accentColor}`
                      : '2.5px solid transparent',
                }}
              >
                <div className="flex items-center gap-2 shrink-0">
                  <Sun className="w-5 h-5 opacity-75" />
                  <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Brightness</span>
                </div>
                <div className="flex items-center gap-2.5 w-80 max-w-[54%]">
                  <button
                    type="button"
                    data-testid="step-dec-brightness"
                    aria-label="Decrease Brightness"
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        brightnessPct: Math.max(35, Math.min(100, Math.round(config.brightnessPct / 5) * 5 - 5)),
                      })
                    }
                    className="w-8 h-8 rounded flex items-center justify-center font-ud-bold cursor-pointer shrink-0"
                    style={{ backgroundColor: sidebarBg, color: textMain, border: `1px solid ${dividerColor}`, fontSize: `${valueFontPx}px` }}
                  >
                    &lt;
                  </button>
                  <input
                    type="range"
                    aria-label="Brightness"
                    data-testid="slider-brightness"
                    min={35}
                    max={100}
                    step={5}
                    value={config.brightnessPct}
                    onChange={(e) =>
                      onUpdateConfig({ ...config, brightnessPct: Number(e.target.value) })
                    }
                    className="flex-1 cursor-pointer"
                    style={{ accentColor }}
                  />
                  <span
                    data-testid="val-brightness"
                    className="font-mono-tabular font-ud-bold w-14 text-center shrink-0"
                    style={{ color: accentColor, fontSize: `${valueFontPx}px` }}
                  >
                    {config.brightnessPct}%
                  </span>
                  <button
                    type="button"
                    data-testid="step-inc-brightness"
                    aria-label="Increase Brightness"
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        brightnessPct: Math.max(35, Math.min(100, Math.round(config.brightnessPct / 5) * 5 + 5)),
                      })
                    }
                    className="w-8 h-8 rounded flex items-center justify-center font-ud-bold cursor-pointer shrink-0"
                    style={{ backgroundColor: sidebarBg, color: textMain, border: `1px solid ${dividerColor}`, fontSize: `${valueFontPx}px` }}
                  >
                    &gt;
                  </button>
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="userSettings-1"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 1 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 opacity-75" />
                  <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Internet Browser Mode</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-testid="browser-mode-in-app"
                    onClick={() => onUpdateConfig({ ...config, browserMode: 'in-app' })}
                    className="px-4 py-1.5 rounded-lg text-sm font-ud-medium cursor-pointer"
                    style={{
                      backgroundColor: config.browserMode === 'in-app' ? accentColor : sidebarBg,
                      color: config.browserMode === 'in-app' ? '#FFFFFF' : textMain,
                    }}
                  >
                    In-App Browser
                  </button>
                  <button
                    type="button"
                    data-testid="browser-mode-chrome"
                    onClick={() => onUpdateConfig({ ...config, browserMode: 'chrome' })}
                    className="px-4 py-1.5 rounded-lg text-sm font-ud-medium cursor-pointer"
                    style={{
                      backgroundColor: config.browserMode === 'chrome' ? accentColor : sidebarBg,
                      color: config.browserMode === 'chrome' ? '#FFFFFF' : textMain,
                    }}
                  >
                    Open in Chrome
                  </button>
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Photos Directory */}
              <div className="space-y-2 py-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Photos Directory</div>
                    <div
                      data-testid="settings-album-location-label"
                      className="font-ud-regular text-sm truncate mt-0.5"
                      style={{ color: textMuted }}
                    >
                      {config.albumFolderLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-settings-row="userSettings-2"
                      data-testid="settings-select-album-folder"
                      onClick={() => albumFolderInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-ud-medium text-white cursor-pointer focus:outline-none"
                      style={{
                        backgroundColor: accentColor,
                        outline: focusZone === 'content' && contentRowIdx === 2 ? `2.5px solid #FFFFFF` : 'none',
                        outlineOffset: '2px',
                      }}
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span>Select Folder</span>
                    </button>
                    <button
                      type="button"
                      data-settings-row="userSettings-3"
                      onClick={() => albumFilesInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-ud-medium cursor-pointer focus:outline-none"
                      style={{
                        backgroundColor: sidebarBg,
                        color: textMain,
                        border: focusZone === 'content' && contentRowIdx === 3 ? `2.5px solid ${accentColor}` : `1px solid ${dividerColor}`,
                      }}
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Pick Photos</span>
                    </button>
                    <input
                      ref={albumFolderInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      webkitdirectory=""
                      onChange={(e) => handleAlbumFileChange(e, true)}
                      className="hidden"
                    />
                    <input
                      ref={albumFilesInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={(e) => handleAlbumFileChange(e, false)}
                      className="hidden"
                    />
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (onApplyAlbumDirectory) {
                      onApplyAlbumDirectory(albumDirDraft);
                    } else {
                      onUpdateConfig({
                        ...config,
                        albumFolderLabel: albumDirDraft.trim() || '/storage/emulated/0/Pictures',
                      });
                    }
                    (document.activeElement as HTMLElement | null)?.blur?.();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    aria-label="Photos Directory Path"
                    data-testid="settings-album-dir-input"
                    value={albumDirDraft}
                    onChange={(e) => setAlbumDirDraft(e.target.value)}
                    onBlur={() => window.getSelection()?.removeAllRanges()}
                    placeholder="/storage/emulated/0/Pictures"
                    className="flex-1 px-3 py-1.5 rounded-lg text-sm font-mono-tabular focus:outline-none select-text"
                    style={{
                      backgroundColor: sidebarBg,
                      color: textMain,
                      border: `1px solid ${dividerColor}`,
                    }}
                  />
                  <button
                    type="submit"
                    data-settings-row="userSettings-4"
                    data-testid="settings-apply-album-dir"
                    className="px-3.5 py-1.5 rounded-lg text-sm font-ud-semibold text-white cursor-pointer focus:outline-none"
                    style={{
                      backgroundColor: accentColor,
                      outline: focusZone === 'content' && contentRowIdx === 4 ? `2.5px solid #FFFFFF` : 'none',
                      outlineOffset: '2px',
                    }}
                  >
                    Set Root
                  </button>
                </form>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Offline Downloads Location (ParadiseTV / Netflix) */}
              <div className="space-y-2 py-2.5">
                <div className="min-w-0">
                  <div className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>
                    Downloads Location
                  </div>
                  <div
                    data-testid="settings-downloads-location-label"
                    className="font-ud-regular text-sm truncate mt-0.5"
                    style={{ color: textMuted }}
                  >
                    {config.downloadsLocation || '/storage/emulated/0/Download/ParadiseTV'}
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned =
                      downloadsDirDraft.trim() || '/storage/emulated/0/Download/ParadiseTV';
                    onUpdateConfig({ ...config, downloadsLocation: cleaned });
                    playUiSound('confirm', config.uiSoundsEnabled);
                    (document.activeElement as HTMLElement | null)?.blur?.();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    aria-label="Downloads Location Path"
                    data-testid="settings-downloads-dir-input"
                    value={downloadsDirDraft}
                    onChange={(e) => setDownloadsDirDraft(e.target.value)}
                    onBlur={() => window.getSelection()?.removeAllRanges()}
                    placeholder="/storage/emulated/0/Download/ParadiseTV"
                    className="flex-1 px-3 py-1.5 rounded-lg text-sm font-mono-tabular focus:outline-none select-text"
                    style={{
                      backgroundColor: sidebarBg,
                      color: textMain,
                      border: `1px solid ${dividerColor}`,
                    }}
                  />
                  <button
                    type="submit"
                    data-settings-row="userSettings-5"
                    data-testid="settings-apply-downloads-dir"
                    className="px-3.5 py-1.5 rounded-lg text-sm font-ud-semibold text-white cursor-pointer focus:outline-none"
                    style={{
                      backgroundColor: accentColor,
                      outline: focusZone === 'content' && contentRowIdx === 5 ? `2.5px solid #FFFFFF` : 'none',
                      outlineOffset: '2px',
                    }}
                  >
                    Apply Path
                  </button>
                </form>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div className="space-y-2.5 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Users &amp; Profiles</span>
                  <button
                    type="button"
                    data-settings-row="userSettings-6"
                    onClick={onOpenUserSelect}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-ud-medium text-white cursor-pointer hover:opacity-90 focus:outline-none"
                    style={{
                      backgroundColor: accentColor,
                      outline: focusZone === 'content' && contentRowIdx === 6 ? `2.5px solid #FFFFFF` : 'none',
                      outlineOffset: '2px',
                    }}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Switch or Add (+) User</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {users.map((u) => {
                    const isCur = u.id === activeUser.id;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2.5 p-2 rounded-lg"
                        style={{
                          backgroundColor: sidebarBg,
                          border: isCur ? `2px solid ${accentColor}` : `1px solid ${dividerColor}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectUser(u.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <UiKitAvatar characterId={u.characterId} size={36} roundedClass="rounded-md" alt={u.name} />
                          <div className="min-w-0">
                            <div className="font-ud-semibold text-sm truncate">{u.name}</div>
                            <div className="text-xs font-ud-regular" style={{ color: isCur ? accentColor : textMuted }}>
                              {isCur ? 'Active Profile' : 'Tap to Switch'}
                            </div>
                          </div>
                        </button>
                        {users.length > 1 && (
                          <button
                            type="button"
                            data-testid={`settings-delete-user-${u.id}`}
                            aria-label={`Delete user ${u.name}`}
                            onClick={() => onDeleteUser(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-ud-bold text-white cursor-pointer hover:opacity-90 shrink-0"
                            style={{ backgroundColor: '#E60012' }}
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={3} />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="userSettings-7"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 7 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Battery Percentage</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ ...config, showBatteryPercent: !config.showBatteryPercent })
                  }
                  className="px-4 py-2 rounded-lg text-sm font-ud-medium cursor-pointer min-w-[104px]"
                  style={{ backgroundColor: sidebarBg, border: `1px solid ${dividerColor}` }}
                >
                  {config.showBatteryPercent ? 'Show' : 'Hide'}
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="userSettings-8"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 8 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Clock Format</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      ...config,
                      timeFormat: config.timeFormat === '12hr' ? '24hr' : '12hr',
                    })
                  }
                  className="px-4 py-2 rounded-lg text-sm font-ud-medium cursor-pointer min-w-[104px]"
                  style={{ backgroundColor: sidebarBg, border: `1px solid ${dividerColor}` }}
                >
                  {config.timeFormat.toUpperCase()}
                </button>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              <div
                data-settings-row="userSettings-9"
                className="flex items-center justify-between py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 9 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>Screen Aspect Ratio</span>
                <div className="flex gap-2">
                  {(['fit-16-9', 'fill'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateConfig({ ...config, rp5FrameMode: mode })}
                      className="px-4 py-2 rounded-lg text-sm font-ud-medium cursor-pointer"
                      style={{
                        backgroundColor: config.rp5FrameMode === mode ? accentColor : sidebarBg,
                        color: config.rp5FrameMode === mode ? '#FFFFFF' : textMain,
                      }}
                    >
                      {mode === 'fit-16-9' ? 'RP5 16:9 Exact' : 'Fill Browser'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Pegasus Theme Package */}
              <div
                data-settings-row="userSettings-10"
                className="flex items-center justify-between gap-4 py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 10 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="min-w-0">
                  <span className="font-ud-semibold block" style={{ fontSize: `${optionFontPx}px` }}>
                    Pegasus Theme (SkyLine 3)
                  </span>
                  <span className="font-ud-regular text-sm block opacity-85" style={{ color: textMuted }}>
                    skylineos2-pegasus-theme.zip · Switch 2 layout + Direct Boot (Eden / PS2 / GC)
                  </span>
                  {downloadError && (
                    <span className="font-ud-medium text-sm block mt-1" style={{ color: '#EF4444' }}>
                      {downloadError}
                    </span>
                  )}
                </div>
                <a
                  href={downloadHref}
                  download="skylineos2-pegasus-theme.zip"
                  onClick={handleDownloadThemeZip}
                  data-testid="btn-download-pegasus-theme"
                  aria-busy={downloadingTheme}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-ud-semibold text-white shrink-0 cursor-pointer hover:opacity-90 shadow-sm"
                  style={{ backgroundColor: accentColor }}
                >
                  {downloadSuccess ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  <span>
                    {downloadingTheme
                      ? 'Preparing ZIP...'
                      : downloadSuccess
                        ? 'Downloaded!'
                        : 'Download Theme (.zip)'}
                  </span>
                </a>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 11: Scrape Artwork & Trailers by System */}
              <div
                data-settings-row="userSettings-11"
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 11 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 opacity-80" />
                    <span className="font-ud-semibold" style={{ fontSize: `${optionFontPx}px` }}>
                      Scrape System Artwork &amp; Videos
                    </span>
                  </div>
                  <span className="font-ud-regular text-sm block opacity-85" style={{ color: scrapeResultText ? accentColor : textMuted }}>
                    {scrapeResultText || 'Fetch covers, backgrounds & YouTube trailers per console system'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="System to scrape"
                    data-testid="select-scrape-system"
                    value={scrapePlatform}
                    onChange={(e) => setScrapePlatform(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm font-ud-medium cursor-pointer focus:outline-none"
                    style={{
                      backgroundColor: sidebarBg,
                      color: textMain,
                      border: `1px solid ${dividerColor}`,
                    }}
                  >
                    <option value="all">All Systems ({games.length})</option>
                    {uniquePlatforms.map((plat) => (
                      <option key={plat} value={plat}>
                        {plat} ({games.filter((g) => g.platform === plat).length})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="btn-scrape-system-artwork"
                    disabled={scrapingArtwork || !onBulkScrapeSystem}
                    onClick={handleRunBulkScrape}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-ud-semibold text-white cursor-pointer hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: accentColor }}
                  >
                    {scrapingArtwork ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{scrapingArtwork ? 'Scraping...' : 'Scrape Artwork'}</span>
                  </button>
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 12: Auto-Sleep (Home Screen Inactivity) */}
              <div
                data-settings-row="userSettings-12"
                className="flex items-center justify-between gap-4 py-2.5 px-2 rounded"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 12 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="min-w-0">
                  <span className="font-ud-semibold block" style={{ fontSize: `${optionFontPx}px` }}>
                    Auto-Sleep (Home Inactivity)
                  </span>
                  <span className="font-ud-regular text-sm block opacity-85" style={{ color: textMuted }}>
                    Locks automatically after inactivity on the Home Screen only
                  </span>
                </div>
                <div className="flex gap-2 shrink-0">
                  {([
                    { value: 0, label: 'Off' },
                    { value: 10, label: '10 sec' },
                    { value: 30, label: '30 sec' },
                    { value: 60, label: '60 sec' },
                  ] as const).map((opt) => {
                    const activeOpt = (config.autoSleepSeconds ?? 30) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`btn-auto-sleep-${opt.value}`}
                        onClick={() => {
                          vibrateSoftToggle();
                          onUpdateConfig({ ...config, autoSleepSeconds: opt.value });
                        }}
                        className="px-3.5 py-2 rounded-lg text-sm font-ud-medium cursor-pointer"
                        style={{
                          backgroundColor: activeOpt ? accentColor : sidebarBg,
                          color: activeOpt ? '#FFFFFF' : textMain,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Row 13: Software Update + Blue Progress Bar Below */}
              <div
                data-settings-row="userSettings-13"
                className="py-3 px-2 rounded space-y-2.5"
                style={{
                  border: focusZone === 'content' && contentRowIdx === 13 ? `2.5px solid ${accentColor}` : '2.5px solid transparent',
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="font-ud-semibold block" style={{ fontSize: `${optionFontPx}px` }}>
                      Software Update
                    </span>
                    <span
                      className="font-ud-regular text-sm block opacity-85"
                      style={{ color: updateStatus === 'error' ? '#EF4444' : textMuted }}
                    >
                      {updateNote || `Current Version: ${installedThemeVersion} · Download latest theme`}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="btn-software-update"
                    onClick={handleSoftwareUpdateAction}
                    disabled={updateStatus === 'downloading'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-ud-semibold text-white shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-65"
                    style={{
                      backgroundColor: updateStatus === 'ready' ? '#16A34A' : '#0084FF',
                    }}
                  >
                    {updateStatus === 'downloading' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : updateStatus === 'ready' ? (
                      <RotateCcw className="w-4 h-4" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>
                      {updateStatus === 'downloading'
                        ? `Downloading ${updateProgress}%`
                        : updateStatus === 'ready'
                          ? 'Restart to Update'
                          : 'Software Update'}
                    </span>
                  </button>
                </div>

                {/* Blue Progress Bar Below Software Update */}
                <div
                  role="progressbar"
                  aria-label="Software update download progress"
                  aria-valuenow={updateProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  data-testid="software-update-progress-bar"
                  className="w-full h-2.5 rounded-full overflow-hidden"
                  style={{
                    backgroundColor: isDarkPage ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                  }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${updateProgress}%`,
                      background: 'linear-gradient(90deg, #0066FF 0%, #00A3FF 100%)',
                    }}
                  />
                </div>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />
            </div>
          )}

          {/* TAB 6: About SkyLine 3 (Nintendo Switch System Style Formatting) */}
          {activeTab === 'about' && (
            <div className="space-y-4" data-testid="settings-about-content">
              <div className="flex items-center gap-2 pb-1">
                <span className="w-1 h-4" style={{ backgroundColor: accentColor }} />
                <h2 className="font-ud-semibold" style={{ fontSize: `${optionFontPx + 2}px` }}>
                  About SkyLine 3
                </h2>
              </div>
              <div className="h-px w-full" style={{ backgroundColor: dividerColor }} />

              {/* Switch System Summary Header Card */}
              <div
                className="rounded-xl px-5 py-4 flex items-center justify-between gap-4"
                style={{
                  backgroundColor: isDarkPage ? '#2C303A' : '#FFFFFF',
                  border: `1px solid ${dividerColor}`,
                }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: accentColor }}
                    aria-hidden="true"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-5 rounded-sm bg-white block" />
                      <span className="w-2.5 h-5 rounded-sm bg-white/75 block" />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="font-ud-bold leading-tight truncate" style={{ fontSize: `${optionFontPx + 3}px` }}>
                      SkyLine 3
                    </p>
                    <p className="font-ud-regular text-xs mt-0.5 truncate" style={{ color: textMuted }}>
                      Current System Version: {installedThemeVersion} · Switch 2 Edition
                    </p>
                  </div>
                </div>
                <span
                  className="px-3 py-1 rounded-full text-xs font-ud-bold shrink-0"
                  style={{
                    backgroundColor: 'rgba(34, 197, 94, 0.14)',
                    color: '#22C55E',
                    border: '1px solid rgba(34, 197, 94, 0.45)',
                  }}
                >
                  Perfected 2026
                </span>
              </div>

              {/* Switch-Style Hairline Key/Value Specification Rows */}
              <div style={{ fontSize: `${optionFontPx}px` }}>
                <div
                  className="flex items-center justify-between py-3 border-b"
                  style={{ borderColor: dividerColor }}
                >
                  <span className="font-ud-semibold">Designer</span>
                  <span className="font-ud-regular" style={{ color: textMuted }}>
                    Chen.Paradise
                  </span>
                </div>

                <div
                  className="flex items-center justify-between py-3 border-b"
                  style={{ borderColor: dividerColor }}
                >
                  <span className="font-ud-semibold">Hardware Profile</span>
                  <span className="font-ud-regular" style={{ color: textMuted }}>
                    Retroid Pocket 5 · 16:9 1080p
                  </span>
                </div>

                <div
                  className="flex items-center justify-between py-3 border-b"
                  style={{ borderColor: dividerColor }}
                >
                  <span className="font-ud-semibold">Origin</span>
                  <span className="font-ud-regular" style={{ color: textMuted }}>
                    Hecho con ❤️ en Santurce, PR
                  </span>
                </div>

                <div
                  className="flex items-center justify-between py-3 border-b"
                  style={{ borderColor: dividerColor }}
                >
                  <span className="font-ud-semibold">License Notice</span>
                  <span className="font-ud-regular" style={{ color: textMuted }}>
                    2026 · For Educational Purposes Only
                  </span>
                </div>

                <a
                  data-settings-row="about-0"
                  href="https://github.com/RBertoCases/skylineOS"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3.5 px-2.5 rounded-lg border-b transition-colors cursor-pointer"
                  style={{
                    borderColor: dividerColor,
                    backgroundColor:
                      focusZone === 'content' && contentRowIdx === 0 ? isDarkPage ? '#2C303A' : '#FFFFFF' : 'transparent',
                    outline:
                      focusZone === 'content' && contentRowIdx === 0
                        ? `2.5px solid ${accentColor}`
                        : 'none',
                  }}
                >
                  <span className="font-ud-semibold">Base Repository</span>
                  <span className="font-ud-semibold text-sm" style={{ color: accentColor }}>
                    github.com/RBertoCases/skylineOS ›
                  </span>
                </a>

                <div
                  className="flex items-center justify-between py-3.5 px-2.5 rounded-lg border-b"
                  style={{
                    borderColor: dividerColor,
                    backgroundColor:
                      focusZone === 'content' && contentRowIdx === 1 ? isDarkPage ? '#2C303A' : '#FFFFFF' : 'transparent',
                    outline:
                      focusZone === 'content' && contentRowIdx === 1
                        ? `2.5px solid ${accentColor}`
                        : 'none',
                  }}
                >
                  <span className="font-ud-semibold">Pegasus Theme Package</span>
                  <a
                    data-settings-row="about-1"
                    href={downloadHref}
                    download="skylineos2-pegasus-theme.zip"
                    onClick={handleDownloadThemeZip}
                    data-testid="btn-about-download-pegasus"
                    aria-busy={downloadingTheme}
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-ud-bold text-white cursor-pointer hover:opacity-90 focus:outline-none"
                    style={{ backgroundColor: accentColor }}
                  >
                    {downloadSuccess ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>
                      {downloadingTheme
                        ? 'Preparing ZIP...'
                        : downloadSuccess
                          ? 'Downloaded!'
                          : 'Download SkyLine 3 (.zip)'}
                    </span>
                  </a>
                </div>
                {downloadError && (
                  <p className="font-ud-medium text-xs pt-2" style={{ color: '#EF4444' }}>
                    {downloadError}
                  </p>
                )}

                {/* Software Update Row + Blue Progress Bar Below */}
                <div
                  data-settings-row="about-2"
                  className="py-3.5 px-2.5 rounded-lg border-b space-y-2.5"
                  style={{
                    borderColor: dividerColor,
                    backgroundColor:
                      focusZone === 'content' && contentRowIdx === 2 ? isDarkPage ? '#2C303A' : '#FFFFFF' : 'transparent',
                    outline:
                      focusZone === 'content' && contentRowIdx === 2
                        ? `2.5px solid ${accentColor}`
                        : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <span className="font-ud-semibold block">Software Update</span>
                      <span
                        className="font-ud-regular text-xs block mt-0.5"
                        style={{ color: updateStatus === 'error' ? '#EF4444' : textMuted }}
                      >
                        {updateNote || `Version ${installedThemeVersion} · Ready to download latest theme`}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="btn-about-software-update"
                      onClick={handleSoftwareUpdateAction}
                      disabled={updateStatus === 'downloading'}
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-ud-bold text-white cursor-pointer hover:opacity-90 disabled:opacity-65 shrink-0"
                      style={{
                        backgroundColor: updateStatus === 'ready' ? '#16A34A' : '#0084FF',
                      }}
                    >
                      {updateStatus === 'downloading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : updateStatus === 'ready' ? (
                        <RotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {updateStatus === 'downloading'
                          ? `Downloading ${updateProgress}%`
                          : updateStatus === 'ready'
                            ? 'Restart to Update'
                            : 'Software Update'}
                      </span>
                    </button>
                  </div>

                  <div
                    role="progressbar"
                    aria-label="Software update progress"
                    aria-valuenow={updateProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="w-full h-2.5 rounded-full overflow-hidden"
                    style={{
                      backgroundColor: isDarkPage ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300 ease-out"
                      style={{
                        width: `${updateProgress}%`,
                        background: 'linear-gradient(90deg, #0066FF 0%, #00A3FF 100%)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Sticky Footer Bar */}
      <footer style={{ paddingLeft: `${padX}px`, paddingRight: `${padX}px` }}>
        <div className="w-full h-px" style={{ backgroundColor: dividerColor }} />
        <div
          className="flex items-center justify-between"
          style={{ height: `${Math.max(40, Math.round(h * 0.088))}px` }}
        >
          <BottomControllerGlyph size={metrics.helpIconSize} color={textMain} />

          <div className="flex items-center gap-6">
            <button
              type="button"
              data-testid="profile-back-button"
              onClick={() => {
                vibrateSoftToggle();
                if (showManageSoftware) {
                  setShowManageSoftware(false);
                } else if (editingName) {
                  setEditingName(false);
                } else {
                  setEditingControl(false);
                  onClose();
                }
              }}
              className="flex items-center gap-2 cursor-pointer hover:opacity-75"
            >
              <SwitchPdfIcon
                button="B"
                size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                fillColor={textMain}
                cutoutColor={pageBg}
              />
              <span
                className="font-ud-regular"
                style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
              >
                Back
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                vibrateSoftBump();
                setFocusZone((z) => (z === 'sidebar' ? 'content' : 'sidebar'));
              }}
              className="flex items-center gap-2 cursor-pointer hover:opacity-75"
            >
              <SwitchPdfIcon
                button="A"
                size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                fillColor={textMain}
                cutoutColor={pageBg}
              />
              <span
                className="font-ud-regular"
                style={{ fontSize: `${metrics.helpFontSize}px`, color: textMain }}
              >
                OK
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
