import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Keyboard, Plus, X } from 'lucide-react';
import { UI_KIT_AVATARS } from '../data/profiles';
import type { AdaptivePalette, UiKitCharacterId, UserProfile } from '../types/skyline';
import type { Switch2LayoutMetrics } from '../utils/rp5Layout';
import { UiKitAvatar } from './UiKitAvatar';
import { SwitchPdfIcon } from './SwitchPdfIcons';
import { BottomControllerGlyph } from './BottomControllerGlyph';
import { SwitchKeyboardModal } from './SwitchKeyboardModal';
import {
  vibrateHoldEdit,
  vibrateOverlayOpen,
  vibrateSoftBump,
  vibrateSoftToggle,
} from '../utils/haptics';

interface UserSelectOverlayProps {
  isOpen: boolean;
  title?: string;
  mandatoryCreateMode?: boolean;
  users: UserProfile[];
  activeUserId: string;
  palette: AdaptivePalette;
  metrics: Switch2LayoutMetrics;
  onSelectUser: (userId: string) => void;
  onAddUser: (name: string, characterId: UiKitCharacterId) => void;
  onDeleteUser: (userId: string) => void;
  onClose: () => void;
}

export function UserSelectOverlay({
  isOpen,
  title = '¿Quién está jugando?',
  mandatoryCreateMode = false,
  users,
  activeUserId,
  palette,
  metrics,
  onSelectUser,
  onAddUser,
  onDeleteUser,
  onClose,
}: UserSelectOverlayProps) {
  const [rendered, setRendered] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const [creating, setCreating] = useState(mandatoryCreateMode);
  const [showDeleteX, setShowDeleteX] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [createFocusZone, setCreateFocusZone] = useState<'avatar' | 'name' | 'save'>('avatar');
  const [focusedIdx, setFocusedIdx] = useState(() => {
    const idx = users.findIndex((u) => u.id === activeUserId);
    return idx >= 0 ? idx : 0;
  });

  const [newName, setNewName] = useState('');
  const [newCharId, setNewCharId] = useState<UiKitCharacterId>('mario');
  const holdTimerRef = useRef<number | null>(null);
  const heldLongRef = useRef(false);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      setCreating(mandatoryCreateMode);
      setKeyboardOpen(false);
      setCreateFocusZone('avatar');
      setShowDeleteX(false);
      if (mandatoryCreateMode) {
        setNewName('');
        setNewCharId('mario');
      }
      const idx = users.findIndex((u) => u.id === activeUserId);
      setFocusedIdx(idx >= 0 ? idx : 0);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      clearHoldTimer();
      setShowDeleteX(false);
      setKeyboardOpen(false);
      setCreating(false);
      setVisible(false);
      const timer = window.setTimeout(() => setRendered(false), 200);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mandatoryCreateMode]);

  const cycleCreateAvatar = (dir: -1 | 1) => {
    vibrateSoftToggle();
    const curIdx = UI_KIT_AVATARS.findIndex((a) => a.id === newCharId);
    const safeIdx = curIdx >= 0 ? curIdx : 0;
    const nextIdx = (safeIdx + dir + UI_KIT_AVATARS.length) % UI_KIT_AVATARS.length;
    setNewCharId(UI_KIT_AVATARS[nextIdx].id);
  };

  const submitCreateUser = () => {
    vibrateSoftBump();
    const fallbackLabel = UI_KIT_AVATARS.find((a) => a.id === newCharId)?.label || 'Player';
    const trimmed = newName.trim() || fallbackLabel;
    onAddUser(trimmed, newCharId);
    setNewName('');
    setKeyboardOpen(false);
    setCreating(false);
  };

  // Keyboard / Controller support inside User Select overlay
  useEffect(() => {
    if (!isOpen || keyboardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'));
      if (isTextInput) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          target?.blur();
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'Escape' || e.key === 'Backspace' || lower === 'b') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (mandatoryCreateMode) {
          // Cannot be skipped on first-time setup
          return;
        }
        vibrateSoftBump();
        if (creating) setCreating(false);
        else if (showDeleteX) setShowDeleteX(false);
        else onClose();
        return;
      }

      if (creating) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          if (createFocusZone === 'avatar') cycleCreateAvatar(-1);
          else if (createFocusZone === 'save') {
            vibrateSoftToggle();
            setCreateFocusZone('name');
          }
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          if (createFocusZone === 'avatar') cycleCreateAvatar(1);
          else if (createFocusZone === 'name') {
            vibrateSoftToggle();
            setCreateFocusZone('save');
          }
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (createFocusZone === 'avatar') setCreateFocusZone('name');
          else if (createFocusZone === 'name') setCreateFocusZone('save');
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          vibrateSoftToggle();
          if (createFocusZone === 'save' || createFocusZone === 'name') setCreateFocusZone('avatar');
          return;
        }
        if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
          e.preventDefault();
          e.stopPropagation();
          if (createFocusZone === 'avatar') {
            vibrateOverlayOpen();
            setCreateFocusZone('name');
            setKeyboardOpen(true);
          } else if (createFocusZone === 'name') {
            vibrateOverlayOpen();
            setKeyboardOpen(true);
          } else {
            submitCreateUser();
          }
          return;
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedIdx((prev) => (prev > 0 ? prev - 1 : users.length));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftToggle();
        setFocusedIdx((prev) => (prev < users.length ? prev + 1 : 0));
      } else if (e.key === 'Enter' || e.key === ' ' || lower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftBump();
        if (focusedIdx === users.length) {
          setCreating(true);
          setCreateFocusZone('avatar');
        } else if (users[focusedIdx]) {
          if (showDeleteX && users.length > 1) {
            onDeleteUser(users[focusedIdx].id);
          } else {
            onSelectUser(users[focusedIdx].id);
          }
        }
      } else if (
        (e.key === 'Delete' || e.key === '-' || e.key.toLowerCase() === 'x') &&
        users.length > 1
      ) {
        e.preventDefault();
        e.stopPropagation();
        vibrateSoftBump();
        setShowDeleteX((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, keyboardOpen, creating, createFocusZone, mandatoryCreateMode, showDeleteX, focusedIdx, users, newCharId, newName]);

  if (!rendered) return null;

  const h = metrics.viewportHeight;
  const cardWidth = Math.max(88, Math.round(h * 0.165));
  const plusSize = Math.max(40, Math.round(h * 0.068));
  const sheetPadX = Math.max(24, Math.round(metrics.screenMargin * 0.95));
  const circleAvatarSize = Math.max(84, Math.round(h * 0.145));
  const selectedCharMeta = UI_KIT_AVATARS.find((a) => a.id === newCharId) ?? UI_KIT_AVATARS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mandatoryCreateMode ? 'Create First User' : title}
      data-testid="user-select-overlay"
      className="absolute inset-0 z-50 flex flex-col justify-end overflow-hidden"
    >
      {/* Lightweight GPU-composited scrim (cannot skip when mandatoryCreateMode) */}
      <div
        onClick={() => {
          if (!mandatoryCreateMode) onClose();
        }}
        className="absolute inset-0 bg-black/65"
        style={{
          opacity: visible ? 1 : 0,
          transition: 'opacity 160ms ease-out',
          willChange: 'opacity',
        }}
      />

      {/* Fast Sliding Flat Bottom Sheet */}
      <div
        className="relative z-10 w-full flex flex-col justify-between"
        style={{
          height: creating ? '64%' : '50%',
          backgroundColor: palette.overlaySheetBg,
          color: palette.overlayText,
          transform: visible ? 'translate3d(0, 0%, 0)' : 'translate3d(0, 100%, 0)',
          transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), height 180ms ease-out',
          willChange: 'transform',
          borderTop: `1px solid ${palette.overlayDivider}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Row: title + hairline divider */}
        <div style={{ paddingLeft: `${sheetPadX}px`, paddingRight: `${sheetPadX}px` }}>
          <div
            className="flex items-center justify-between"
            style={{
              paddingTop: `${Math.max(14, Math.round(h * 0.025))}px`,
              paddingBottom: `${Math.max(12, Math.round(h * 0.02))}px`,
            }}
          >
            <h2
              data-testid="user-select-title"
              className="font-ud-bold tracking-tight"
              style={{ fontSize: `${Math.max(22, Math.round(h * 0.044))}px` }}
            >
              {mandatoryCreateMode
                ? 'Create Your First User'
                : creating
                  ? 'Create a new user.'
                  : title}
            </h2>
            {creating && !mandatoryCreateMode && (
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="font-ud-regular text-xs cursor-pointer hover:opacity-80"
                style={{ color: palette.overlayMuted }}
              >
                Cancel
              </button>
            )}
          </div>
          <div className="w-full h-px" style={{ backgroundColor: palette.overlayDivider }} />
        </div>

        {/* Middle Content: User Cards OR Centered Profile Circle + Name Input Below */}
        <div
          className="flex-1 flex items-center justify-center min-h-0"
          style={{ paddingLeft: `${sheetPadX}px`, paddingRight: `${sheetPadX}px` }}
        >
          {!creating ? (
            <div className="flex items-center justify-center gap-6">
              {users.map((user, idx) => {
                const isSelected = focusedIdx === idx;
                const isActive = user.id === activeUserId;
                return (
                  <div
                    key={user.id}
                    className="relative"
                    onMouseEnter={() => setFocusedIdx(idx)}
                  >
                    <button
                      type="button"
                      data-testid={`user-card-${user.id}`}
                      aria-label={`Select user ${user.name}${isActive ? ' (Active)' : ''}`}
                      onPointerDown={() => {
                        heldLongRef.current = false;
                        clearHoldTimer();
                        if (users.length > 1) {
                          holdTimerRef.current = window.setTimeout(() => {
                            heldLongRef.current = true;
                            vibrateHoldEdit();
                            setShowDeleteX(true);
                          }, 420);
                        }
                      }}
                      onPointerUp={() => clearHoldTimer()}
                      onPointerCancel={() => clearHoldTimer()}
                      onPointerLeave={() => clearHoldTimer()}
                      onClick={() => {
                        if (heldLongRef.current) {
                          heldLongRef.current = false;
                          return;
                        }
                        if (showDeleteX) {
                          vibrateSoftToggle();
                          setShowDeleteX(false);
                          return;
                        }
                        vibrateSoftBump();
                        onSelectUser(user.id);
                      }}
                      className="relative flex flex-col overflow-hidden cursor-pointer focus:outline-none transition-transform duration-150 active:scale-95"
                      style={{
                        width: `${cardWidth}px`,
                        backgroundColor: palette.overlayCardBg,
                        borderRadius: '4px',
                        border: isSelected
                          ? `4px solid ${palette.borderPrimary}`
                          : `1px solid ${palette.overlayDivider}`,
                        transform: isSelected ? 'scale(1.03)' : 'scale(1)',
                      }}
                    >
                      <UiKitAvatar
                        characterId={user.characterId}
                        size={cardWidth}
                        roundedClass="rounded-none"
                        alt={user.name}
                      />
                      <div
                        className="w-full py-1.5 px-2 text-center truncate font-ud-regular"
                        style={{
                          fontSize: `${Math.max(12, Math.round(h * 0.023))}px`,
                          color: palette.overlayText,
                        }}
                      >
                        {user.name}
                      </div>
                    </button>

                    {showDeleteX && users.length > 1 && (
                      <button
                        type="button"
                        data-testid={`delete-user-${user.id}`}
                        aria-label={`Delete user ${user.name}`}
                        title={`Delete ${user.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          vibrateSoftBump();
                          onDeleteUser(user.id);
                        }}
                        className="absolute -top-2.5 -right-2.5 z-20 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-md cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                        style={{
                          backgroundColor: '#E60012',
                          border: '2px solid #FFFFFF',
                        }}
                      >
                        <X className="w-4 h-4" strokeWidth={3} />
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Add (+) User Circle Button */}
              <button
                type="button"
                data-testid="add-user-button"
                aria-label="Add new user"
                onMouseEnter={() => setFocusedIdx(users.length)}
                onClick={() => {
                  vibrateOverlayOpen();
                  setCreating(true);
                  setCreateFocusZone('avatar');
                }}
                className="flex items-center justify-center rounded-full cursor-pointer transition-all duration-150 hover:scale-105 active:scale-95 focus:outline-none"
                style={{
                  width: `${plusSize}px`,
                  height: `${plusSize}px`,
                  backgroundColor:
                    focusedIdx === users.length ? palette.overlayCardBg : 'transparent',
                  border: `2px solid ${
                    focusedIdx === users.length ? palette.borderPrimary : palette.overlayMuted
                  }`,
                  color:
                    focusedIdx === users.length ? palette.borderPrimary : palette.overlayMuted,
                }}
              >
                <Plus
                  style={{
                    width: `${Math.round(plusSize * 0.52)}px`,
                    height: `${Math.round(plusSize * 0.52)}px`,
                  }}
                  strokeWidth={2.5}
                />
              </button>
            </div>
          ) : (
            <div
              data-testid="create-user-centered-form"
              className="flex flex-col items-center justify-center gap-4 w-full max-w-md py-2"
            >
              {/* Centered Profile Circle to Select Character */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    aria-label="Previous character"
                    onClick={() => {
                      setCreateFocusZone('avatar');
                      cycleCreateAvatar(-1);
                    }}
                    className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition hover:scale-105 active:scale-95"
                    style={{
                      backgroundColor: palette.overlayCardBg,
                      border: `1.5px solid ${palette.overlayDivider}`,
                      color: palette.overlayText,
                    }}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    data-testid="create-user-avatar-circle"
                    aria-label={`Selected character ${selectedCharMeta.label}. Tap to cycle`}
                    onClick={() => {
                      setCreateFocusZone('avatar');
                      cycleCreateAvatar(1);
                    }}
                    className="rounded-full p-1 cursor-pointer transition-transform duration-150 hover:scale-105 focus:outline-none"
                    style={{
                      border:
                        createFocusZone === 'avatar'
                          ? `4px solid ${palette.borderPrimary}`
                          : `2px solid ${palette.overlayDivider}`,
                      boxShadow:
                        createFocusZone === 'avatar'
                          ? `0 0 0 3px ${palette.borderPrimary}40`
                          : 'none',
                    }}
                  >
                    <UiKitAvatar
                      characterId={newCharId}
                      size={circleAvatarSize}
                      roundedClass="rounded-full"
                      alt={selectedCharMeta.label}
                    />
                  </button>

                  <button
                    type="button"
                    aria-label="Next character"
                    onClick={() => {
                      setCreateFocusZone('avatar');
                      cycleCreateAvatar(1);
                    }}
                    className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition hover:scale-105 active:scale-95"
                    style={{
                      backgroundColor: palette.overlayCardBg,
                      border: `1.5px solid ${palette.overlayDivider}`,
                      color: palette.overlayText,
                    }}
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Small character dots + name */}
                <div className="flex items-center gap-2 mt-1">
                  {UI_KIT_AVATARS.map((av) => {
                    const active = av.id === newCharId;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        aria-label={`Select ${av.label}`}
                        onClick={() => {
                          vibrateSoftToggle();
                          setCreateFocusZone('avatar');
                          setNewCharId(av.id);
                        }}
                        className="rounded-full transition-all cursor-pointer focus:outline-none"
                        style={{
                          width: active ? '22px' : '8px',
                          height: '8px',
                          backgroundColor: active ? palette.borderPrimary : palette.overlayMuted,
                          opacity: active ? 1 : 0.45,
                        }}
                      />
                    );
                  })}
                </div>
                <span className="text-xs font-ud-medium" style={{ color: palette.overlayMuted }}>
                  {selectedCharMeta.label}
                </span>
              </div>

              {/* Down Below: Name Input (Opens SwitchKeyboardModal) + Save */}
              <div className="flex items-center justify-center gap-2.5 w-full">
                <button
                  type="button"
                  data-testid="create-user-name-trigger"
                  onClick={() => {
                    vibrateOverlayOpen();
                    setCreateFocusZone('name');
                    setKeyboardOpen(true);
                  }}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-sm font-ud-medium cursor-pointer focus:outline-none min-w-[210px] flex-1 max-w-[260px]"
                  style={{
                    backgroundColor: palette.overlayCardBg,
                    color: newName.trim() ? palette.overlayText : palette.overlayMuted,
                    border:
                      createFocusZone === 'name'
                        ? `2.5px solid ${palette.borderPrimary}`
                        : `1.5px solid ${palette.overlayDivider}`,
                  }}
                >
                  <span className="truncate">{newName.trim() || 'Enter user name...'}</span>
                  <Keyboard className="w-4 h-4 shrink-0 opacity-75" />
                </button>

                <button
                  type="button"
                  data-testid="create-user-save-btn"
                  onClick={() => {
                    setCreateFocusZone('save');
                    submitCreateUser();
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-ud-bold text-white cursor-pointer focus:outline-none hover:opacity-90 shrink-0"
                  style={{
                    backgroundColor: palette.borderPrimary,
                    outline:
                      createFocusZone === 'save' ? '2.5px solid #FFFFFF' : '2.5px solid transparent',
                    outlineOffset: '2px',
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Footer Row */}
        <div style={{ paddingLeft: `${sheetPadX}px`, paddingRight: `${sheetPadX}px` }}>
          <div className="w-full h-px" style={{ backgroundColor: palette.overlayDivider }} />
          <div
            className="flex items-center justify-between"
            style={{
              height: `${Math.max(40, Math.round(h * 0.085))}px`,
            }}
          >
            <BottomControllerGlyph size={metrics.helpIconSize} color={palette.overlayText} />

            <div className="flex items-center gap-6">
              {!mandatoryCreateMode && (
                <button
                  type="button"
                  onClick={() => {
                    if (creating) setCreating(false);
                    else onClose();
                  }}
                  className="flex items-center gap-2 cursor-pointer hover:opacity-75"
                >
                  <SwitchPdfIcon
                    button="B"
                    size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                    fillColor={palette.overlayText}
                    cutoutColor={palette.overlaySheetBg}
                  />
                  <span
                    className="font-ud-regular"
                    style={{ fontSize: `${metrics.helpFontSize}px`, color: palette.overlayText }}
                  >
                    Back
                  </span>
                </button>
              )}

              {!creating ? (
                <button
                  type="button"
                  onClick={() => {
                    if (focusedIdx === users.length) {
                      setCreating(true);
                      setCreateFocusZone('avatar');
                    } else if (users[focusedIdx]) {
                      onSelectUser(users[focusedIdx].id);
                    }
                  }}
                  className="flex items-center gap-2 cursor-pointer hover:opacity-75"
                >
                  <SwitchPdfIcon
                    button="A"
                    size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                    fillColor={palette.overlayText}
                    cutoutColor={palette.overlaySheetBg}
                  />
                  <span
                    className="font-ud-regular"
                    style={{ fontSize: `${metrics.helpFontSize}px`, color: palette.overlayText }}
                  >
                    OK
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (createFocusZone === 'save') submitCreateUser();
                    else setKeyboardOpen(true);
                  }}
                  className="flex items-center gap-2 cursor-pointer hover:opacity-75"
                >
                  <SwitchPdfIcon
                    button="A"
                    size={Math.max(20, Math.round(metrics.helpIconSize * 0.65))}
                    fillColor={palette.overlayText}
                    cutoutColor={palette.overlaySheetBg}
                  />
                  <span
                    className="font-ud-regular"
                    style={{ fontSize: `${metrics.helpFontSize}px`, color: palette.overlayText }}
                  >
                    {createFocusZone === 'save' ? 'Finish' : 'Enter Name'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Built-In Switch On-Screen Keyboard for User Name */}
      {keyboardOpen && (
        <SwitchKeyboardModal
          title="Enter User Name"
          initialValue={newName}
          palette={palette}
          metrics={metrics}
          onConfirm={(val) => {
            setNewName(val.slice(0, 14));
            setKeyboardOpen(false);
            setCreateFocusZone('save');
          }}
          onClose={() => setKeyboardOpen(false)}
        />
      )}
    </div>
  );
}
