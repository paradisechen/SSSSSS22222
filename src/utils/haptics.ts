/**
 * Tactile device vibration helpers for handhelds / Android WebView / mobile browsers.
 * Soft and quick tactile pulses (toggles & gentle bumps).
 * Respects user Settings -> Haptic Feedback On/Off toggle and silently no-ops when unavailable.
 */

let hapticsEnabledState = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabledState = Boolean(enabled);
  if (!hapticsEnabledState) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore vibration permission / sandbox restrictions
    }
  }
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabledState;
}

function firePattern(pattern: number | number[]): void {
  if (!hapticsEnabledState) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration permission / sandbox restrictions
  }
}

/** Ultra-soft quick toggle click for tabs, sidebars, settings navigation & toggles */
export function vibrateSoftToggle(): void {
  firePattern([8]);
}

/** Soft quick tactile bump for sidebar focus switches & overlay actions */
export function vibrateSoftBump(): void {
  firePattern([11]);
}

/** Soft quick confirmation tap when entering a top-level section (eShop, NSO, News, Netflix, Album, Settings, Game Page) */
export function vibrateSectionOpen(): void {
  firePattern([12]);
}

/** Soft quick bump when launching a game/app or cassette animation starts */
export function vibrateAppLaunch(): void {
  firePattern([16]);
}

/** Soft double-pulse when hold-to-edit triggers or a modal dialog opens */
export function vibrateOverlayOpen(): void {
  firePattern([14, 14, 9]);
}

/** Small crisp bump when hold-to-edit / context menu activates */
export function vibrateHoldEdit(): void {
  firePattern([12]);
}
