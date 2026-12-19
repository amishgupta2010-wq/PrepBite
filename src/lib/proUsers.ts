/**
 * Pro Users & Reverse Trial Utility
 *
 * Implements the 14-day Reverse Trial system:
 * 1. Zero Upfront Friction: No credit card required.
 * 2. Immediate VIP Access: Automatic 14-day full Pro access upon signup/login.
 * 3. Graceful Downgrade: On Day 15, silently reverts to Free tier unless upgraded.
 *    Triggers the "Graceful Downgrade" modal once.
 */

export const TRIAL_DAYS = 14;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;

export interface TrialStatus {
  isPro: boolean;
  isTrial: boolean;
  isPaidPro: boolean;
  daysRemaining: number;
  trialExpired: boolean;
  needsGracefulDowngradeModal: boolean;
}

/**
 * Retrieves comprehensive trial and Pro status for a user.
 */
export function getTrialStatus(email?: string | null): TrialStatus {
  const fallback: TrialStatus = {
    isPro: false,
    isTrial: false,
    isPaidPro: false,
    daysRemaining: 0,
    trialExpired: false,
    needsGracefulDowngradeModal: false,
  };

  if (typeof window === 'undefined' || !email) return fallback;

  const normalized = email.toLowerCase().trim();

  try {
    const raw = localStorage.getItem('prepbite_registered_accounts');
    if (!raw) return fallback;
    const accounts = JSON.parse(raw);
    if (!Array.isArray(accounts)) return fallback;

    let acc = accounts.find((a: any) => a.email?.toLowerCase().trim() === normalized);
    if (!acc) return fallback;

    // 1. Paid Pro Member (Monthly, Annual, or Lifetime)
    if (acc.tier === 'pro') {
      return {
        isPro: true,
        isTrial: false,
        isPaidPro: true,
        daysRemaining: 0,
        trialExpired: false,
        needsGracefulDowngradeModal: false,
      };
    }

    // 2. Reverse Trial
    const now = Date.now();
    // Initialize trial dates if missing for an existing account
    if (!acc.trialStartDate) {
      acc.trialStartDate = now;
      acc.trialExpiresAt = now + TRIAL_DURATION_MS;
      acc.hasSeenGracefulDowngradeModal = false;
      try {
        localStorage.setItem('prepbite_registered_accounts', JSON.stringify(accounts));
      } catch {}
    }

    const expiresAt = acc.trialExpiresAt || (acc.trialStartDate + TRIAL_DURATION_MS);

    if (now < expiresAt) {
      // Trial is ACTIVE (Days 1 - 14)
      const msLeft = expiresAt - now;
      const daysLeft = Math.max(1, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
      return {
        isPro: true,
        isTrial: true,
        isPaidPro: false,
        daysRemaining: daysLeft,
        trialExpired: false,
        needsGracefulDowngradeModal: false,
      };
    } else {
      // Trial has EXPIRED (Day 15+)
      const hasSeenModal = acc.hasSeenGracefulDowngradeModal === true;
      return {
        isPro: false,
        isTrial: false,
        isPaidPro: false,
        daysRemaining: 0,
        trialExpired: true,
        needsGracefulDowngradeModal: !hasSeenModal,
      };
    }
  } catch {
    return fallback;
  }
}

/**
 * Checks if an email currently has Pro access (paid OR active trial).
 * Syncs 'prepbite-is-pro' and 'prepbite-is-trial' in localStorage.
 */
export function checkAndActivatePro(email?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  if (!email) {
    localStorage.removeItem('prepbite-is-pro');
    localStorage.removeItem('prepbite-is-trial');
    localStorage.removeItem('prepbite-trial-days-left');
    return false;
  }

  const status = getTrialStatus(email);

  if (status.isPro) {
    localStorage.setItem('prepbite-is-pro', 'true');
    if (status.isTrial) {
      localStorage.setItem('prepbite-is-trial', 'true');
      localStorage.setItem('prepbite-trial-days-left', status.daysRemaining.toString());
    } else {
      localStorage.removeItem('prepbite-is-trial');
      localStorage.removeItem('prepbite-trial-days-left');
    }
    return true;
  }

  // Gracefully downgraded / free tier
  localStorage.removeItem('prepbite-is-pro');
  localStorage.removeItem('prepbite-is-trial');
  localStorage.removeItem('prepbite-trial-days-left');
  return false;
}

/**
 * Checks if the currently active logged-in user has Pro access.
 */
export function isProUser(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const rawSession = localStorage.getItem('prepbite-session');
    let email: string | null = null;
    if (rawSession) {
      const session = JSON.parse(rawSession);
      if (session?.email) email = session.email;
    }
    if (!email) {
      const ob = localStorage.getItem('prepbite-onboarding');
      if (ob) email = JSON.parse(ob)?.email;
    }
    if (email) {
      return checkAndActivatePro(email);
    }
  } catch {}

  localStorage.removeItem('prepbite-is-pro');
  localStorage.removeItem('prepbite-is-trial');
  return false;
}

/**
 * Marks the Graceful Downgrade Modal as viewed/dismissed so it does not reappear.
 */
export function markGracefulDowngradeSeen(email?: string | null): void {
  if (typeof window === 'undefined' || !email) return;
  const normalized = email.toLowerCase().trim();

  try {
    const raw = localStorage.getItem('prepbite_registered_accounts');
    if (raw) {
      const accounts = JSON.parse(raw);
      if (Array.isArray(accounts)) {
        const acc = accounts.find((a: any) => a.email?.toLowerCase().trim() === normalized);
        if (acc) {
          acc.hasSeenGracefulDowngradeModal = true;
          localStorage.setItem('prepbite_registered_accounts', JSON.stringify(accounts));
        }
      }
    }
    localStorage.setItem('prepbite_downgrade_modal_seen', 'true');
  } catch {}
}

/**
 * Development / Testing helper: Simulate trial expiration for an email.
 * Sets trialExpiresAt to past and resets modal flag so the Graceful Downgrade Modal will show immediately.
 */
export function simulateTrialExpired(email?: string | null): void {
  if (typeof window === 'undefined' || !email) return;
  const normalized = email.toLowerCase().trim();

  try {
    const raw = localStorage.getItem('prepbite_registered_accounts');
    if (raw) {
      const accounts = JSON.parse(raw);
      if (Array.isArray(accounts)) {
        const acc = accounts.find((a: any) => a.email?.toLowerCase().trim() === normalized);
        if (acc) {
          acc.tier = 'free';
          acc.trialStartDate = Date.now() - (15 * 24 * 60 * 60 * 1000);
          acc.trialExpiresAt = Date.now() - 1000;
          acc.hasSeenGracefulDowngradeModal = false;
          localStorage.setItem('prepbite_registered_accounts', JSON.stringify(accounts));
        }
      }
    }
    localStorage.removeItem('prepbite-is-pro');
    localStorage.removeItem('prepbite-is-trial');
    localStorage.removeItem('prepbite_downgrade_modal_seen');
  } catch {}
}

/**
 * Development / Testing helper: Reset 14-day trial from now.
 */
export function resetTrial(email?: string | null): void {
  if (typeof window === 'undefined' || !email) return;
  const normalized = email.toLowerCase().trim();

  try {
    const raw = localStorage.getItem('prepbite_registered_accounts');
    if (raw) {
      const accounts = JSON.parse(raw);
      if (Array.isArray(accounts)) {
        const acc = accounts.find((a: any) => a.email?.toLowerCase().trim() === normalized);
        if (acc) {
          acc.tier = 'free';
          acc.trialStartDate = Date.now();
          acc.trialExpiresAt = Date.now() + TRIAL_DURATION_MS;
          acc.hasSeenGracefulDowngradeModal = false;
          localStorage.setItem('prepbite_registered_accounts', JSON.stringify(accounts));
        }
      }
    }
  } catch {}
}
