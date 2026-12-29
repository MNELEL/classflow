import { base44 } from '@/api/base44Client';

// PIN lock utilities — PIN hash is stored server-side only (TeacherSecurity entity).
// The client never sees the hash; all verification goes through the pinSecurity
// backend function.
//
// pin_enabled is cached in localStorage for synchronous isLocked() checks on
// app load. The unlock state is held in module memory only (see below), so the
// app re-locks on a fresh page load but stays unlocked during navigation.
export const PIN_ENABLED_KEY = 'classflow_pin_enabled';

// The unlock state is intentionally NOT stored in web storage: a flag that can
// be written from the browser console would dismiss the PIN screen without the
// PIN. Module scope survives in-app (SPA) navigation and dies on reload.
let unlockedThisSession = false;

export function isPinEnabledCached() {
  return localStorage.getItem(PIN_ENABLED_KEY) === '1';
}

export function isLocked() {
  return isPinEnabledCached() && !unlockedThisSession;
}

export function unlock() {
  unlockedThisSession = true;
}

export function lockNow() {
  unlockedThisSession = false;
  window.dispatchEvent(new Event('pin-lock-changed'));
}

// ── Server-side operations (via backend function) ──

// Returns true/false when the server confirms current PIN status, or null
// if the check itself failed (network error, server error) — callers that
// care about the difference between "confirmed disabled" and "couldn't
// verify" (see App.jsx's pinStatusUnknown gate) should check for null
// explicitly rather than treating a failed check as a definite answer.
export async function refreshPinStatus() {
  try {
    const res = await base44.functions.invoke('pinSecurity', { action: 'get_status' });
    const enabled = !!res.data?.pin_enabled;
    const prev = localStorage.getItem(PIN_ENABLED_KEY);
    localStorage.setItem(PIN_ENABLED_KEY, enabled ? '1' : '0');
    if (prev !== (enabled ? '1' : '0')) {
      window.dispatchEvent(new Event('pin-lock-changed'));
    }
    return enabled;
  } catch {
    return null;
  }
}

export async function setPin(pin) {
  const res = await base44.functions.invoke('pinSecurity', { action: 'set_pin', pin });
  if (res.data?.success) {
    localStorage.setItem(PIN_ENABLED_KEY, '1');
    unlockedThisSession = true;
    window.dispatchEvent(new Event('pin-lock-changed'));
    return true;
  }
  throw new Error(res.data?.error || 'שגיאה בהגדרת קוד');
}

export async function verifyPin(pin) {
  try {
    const res = await base44.functions.invoke('pinSecurity', { action: 'verify_pin', pin });
    return { valid: res.data?.valid === true };
  } catch (err) {
    // functions.invoke throws on non-2xx — a 429 lockout response lands here
    // with the JSON body on err.response.data.
    const data = err?.response?.data;
    if (data?.locked) {
      return { valid: false, locked: true, retryAfterSeconds: data.retry_after_seconds };
    }
    return { valid: false };
  }
}

export async function disablePin(pin) {
  const res = await base44.functions.invoke('pinSecurity', { action: 'disable_pin', pin });
  if (res.data?.success) {
    localStorage.setItem(PIN_ENABLED_KEY, '0');
    unlockedThisSession = false;
    window.dispatchEvent(new Event('pin-lock-changed'));
    return true;
  }
  return false;
}