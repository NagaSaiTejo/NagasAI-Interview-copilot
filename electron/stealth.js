/**
 * stealth.js — Makes Electron windows invisible to screen capture tools.
 *
 * Primary:  Electron's built-in setContentProtection(true)
 *           → calls SetWindowDisplayAffinity(WDA_MONITOR) on Windows
 *           → window appears BLACK in any screen share / recording tool
 *
 * Enhanced: koffi FFI → SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE = 0x11)
 *           → window is COMPLETELY ABSENT from screen capture (not even black)
 *           → requires Windows 10 build 19041+ (May 2020 Update)
 *
 * Both approaches are documented Windows APIs. Same technique used by ParakeetAI.
 */

let stealthLib = null;
let SetWindowDisplayAffinity = null;
const WDA_EXCLUDEFROMCAPTURE = 0x00000011;

function loadKoffi() {
  if (stealthLib) return true;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    SetWindowDisplayAffinity = user32.func('bool __stdcall SetWindowDisplayAffinity(void* hWnd, uint32 dwAffinity)');
    stealthLib = koffi;
    return true;
  } catch (e) {
    console.warn('[Stealth] koffi not available, using basic content protection:', e.message);
    return false;
  }
}

function applyStealthMode(win) {
  if (!win || win.isDestroyed()) return;

  // ── Level 1: Built-in Electron (always works) ──────────────────────────────
  try {
    win.setContentProtection(true);
    console.log('[Stealth] Content protection enabled (WDA_MONITOR)');
  } catch (e) {
    console.error('[Stealth] setContentProtection failed:', e.message);
  }

  // ── Level 2: Enhanced via koffi (WDA_EXCLUDEFROMCAPTURE) ──────────────────
  if (loadKoffi()) {
    try {
      const hwndBuffer = win.getNativeWindowHandle();
      const result = SetWindowDisplayAffinity(hwndBuffer, WDA_EXCLUDEFROMCAPTURE);
      if (result) {
        console.log('[Stealth] Enhanced mode applied — window fully excluded from capture');
      } else {
        console.warn('[Stealth] SetWindowDisplayAffinity returned false (may need Win10 20H1+)');
      }
    } catch (e) {
      console.warn('[Stealth] Enhanced stealth failed:', e.message);
    }
  }
}

module.exports = { applyStealthMode };
