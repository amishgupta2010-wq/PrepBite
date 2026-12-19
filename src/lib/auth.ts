/**
 * PrepBite Client-Side Auth Utility
 * 
 * Manages user registration, login, and session via localStorage.
 * Passwords are hashed with SHA-256 via Web Crypto API.
 * Supports "Remember Me" (localStorage vs sessionStorage).
 */

export interface PrepBiteUser {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  gender: 'male' | 'female' | 'other';
  createdAt: string;
  onboardingCompleted?: boolean;
  hasSeenTutorial?: boolean;
}

export interface AuthResult {
  success: boolean;
  error?: string;
  user?: PrepBiteUser;
}

const USERS_KEY = 'prepbite-users';
const SESSION_KEY = 'prepbite-session';

// ── Hashing ──

async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + 'prepbite-salt-2024');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ── Registered Accounts Registry & 14-Day Reverse Trial ──

export const TRIAL_DAYS = 14;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;

export interface RegisteredAccount {
  email: string;
  tier: 'free' | 'pro';
  hasCompletedOnboarding: boolean;
  hasSeenTutorial: boolean;
  questionAnswers?: Record<string, any>;
  trialStartDate?: number;
  trialExpiresAt?: number;
  hasSeenGracefulDowngradeModal?: boolean;
}

export function getRegistry(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem('prepbite_registered_accounts');
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function saveRegistry(accounts: RegisteredAccount[]) {
  localStorage.setItem('prepbite_registered_accounts', JSON.stringify(accounts));
}

export function findAccount(email: string): RegisteredAccount | undefined {
  return getRegistry().find(a => a.email.toLowerCase() === email.toLowerCase());
}

export function markOnboardingComplete(email: string) {
  const accounts = getRegistry();
  const existing = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
  const now = Date.now();
  if (existing) {
    existing.hasCompletedOnboarding = true;
    if (!existing.trialStartDate) {
      existing.trialStartDate = now;
      existing.trialExpiresAt = now + TRIAL_DURATION_MS;
      existing.hasSeenGracefulDowngradeModal = false;
    }
  } else {
    accounts.push({
      email: email.toLowerCase(),
      tier: 'free',
      hasCompletedOnboarding: true,
      hasSeenTutorial: false,
      trialStartDate: now,
      trialExpiresAt: now + TRIAL_DURATION_MS,
      hasSeenGracefulDowngradeModal: false,
    });
  }
  saveRegistry(accounts);
}

export function markTutorialSeen(email: string) {
  const accounts = getRegistry();
  const existing = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    existing.hasSeenTutorial = true;
    saveRegistry(accounts);
  }
}

export function markGracefulDowngradeSeen(email: string) {
  const accounts = getRegistry();
  const existing = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    existing.hasSeenGracefulDowngradeModal = true;
    saveRegistry(accounts);
  }
  try {
    localStorage.setItem('prepbite_downgrade_modal_seen', 'true');
  } catch {}
}

// ── User Storage ──

export function getUsers(): PrepBiteUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function getUserByEmail(email: string): PrepBiteUser | undefined {
  const users = getUsers();
  return users.find(u => u.email.toLowerCase() === email.toLowerCase().trim());
}

function saveUsers(users: PrepBiteUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// ── Registration ──

export async function registerUser(
  username: string,
  email: string,
  password: string,
  gender: 'male' | 'female' | 'other',
  isOAuth: boolean = false
): Promise<AuthResult> {
  const users = getUsers();
  const normalizedEmail = email.toLowerCase().trim();
  let normalizedUsername = username.trim();

  // If OAuth user already exists, return them immediately
  const existingByEmail = users.find(u => u.email.toLowerCase() === normalizedEmail);
  if (existingByEmail) {
    if (isOAuth) {
      return { success: true, user: existingByEmail };
    }
    return { success: false, error: 'Email already in use.' };
  }

  // Handle OAuth username adjustments
  if (isOAuth) {
    if (normalizedUsername.length < 2) {
      normalizedUsername = (normalizedEmail.split('@')[0] || 'User').slice(0, 30);
      if (normalizedUsername.length < 2) normalizedUsername = 'User_' + Math.floor(1000 + Math.random() * 9000);
    }
    // Make username unique if already taken
    let candidate = normalizedUsername;
    let counter = 1;
    while (users.some(u => u.username.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${normalizedUsername.slice(0, 24)}_${counter++}`;
    }
    normalizedUsername = candidate;
  } else {
    // Validate credentials
    if (normalizedUsername.length < 2) return { success: false, error: 'Username must be at least 2 characters.' };
    if (normalizedUsername.length > 30) return { success: false, error: 'Username must be 30 characters or less.' };
    if (users.some(u => u.username.toLowerCase() === normalizedUsername.toLowerCase())) {
      return { success: false, error: 'Username already exists.' };
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return { success: false, error: 'Please enter a valid email address.' };
  if (!isOAuth && password.length < 8) return { success: false, error: 'Password must be at least 8 characters.' };

  const passwordHash = isOAuth ? '' : await hashPassword(password);
  const newUser: PrepBiteUser = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2),
    username: normalizedUsername,
    email: normalizedEmail,
    passwordHash,
    gender,
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  saveUsers(users);

  return { success: true, user: newUser };
}

// ── Login ──

export async function loginUser(
  identifier: string,  // email OR username
  password: string,
  rememberMe: boolean = false
): Promise<AuthResult> {
  const users = getUsers();
  const normalizedId = identifier.trim().toLowerCase();
  const passwordHash = await hashPassword(password);

  const user = users.find(u =>
    (u.email.toLowerCase() === normalizedId || u.username.toLowerCase() === normalizedId) &&
    u.passwordHash === passwordHash
  );

  if (!user) {
    return { success: false, error: 'Invalid email/username or password.' };
  }

  // Store session
  const sessionData = JSON.stringify({
    userId: user.id,
    username: user.username,
    email: user.email,
    gender: user.gender,
  });

  if (rememberMe) {
    localStorage.setItem(SESSION_KEY, sessionData);
  } else {
    sessionStorage.setItem(SESSION_KEY, sessionData);
  }
  // Also set a flag so we can detect the session type
  localStorage.setItem('prepbite-remember-me', rememberMe ? 'true' : 'false');

  return { success: true, user };
}

// ── Session Management ──

export interface SessionData {
  userId: string;
  username: string;
  email: string;
  gender: 'male' | 'female' | 'other';
  onboardingCompleted?: boolean;
  hasSeenTutorial?: boolean;
}

export function getSession(): SessionData | null {
  if (typeof window === 'undefined') return null;
  try {
    // Check localStorage first (remember me), then sessionStorage
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

export function isLoggedIn(): boolean {
  return getSession() !== null;
}

export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('prepbite-remember-me');
}

export function deleteAccount(explicitEmail?: string) {
  const session = getSession();
  const targetEmail = (explicitEmail || session?.email || '').toLowerCase().trim();

  // Remove from users list
  const users = getUsers();
  const filtered = users.filter(u => {
    if (session?.userId && u.id === session.userId) return false;
    if (targetEmail && u.email.toLowerCase().trim() === targetEmail) return false;
    return true;
  });
  saveUsers(filtered);

  // Remove from registered accounts registry so re-registering makes them a completely new user
  if (targetEmail) {
    try {
      const raw = localStorage.getItem('prepbite_registered_accounts');
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const updatedAccounts = accounts.filter(
            (a: any) => a.email?.toLowerCase().trim() !== targetEmail
          );
          localStorage.setItem('prepbite_registered_accounts', JSON.stringify(updatedAccounts));
        }
      }
    } catch {}
  }

  // Clear all PrepBite user data EXCEPT reviews (reviews are permanent)
  const PRESERVE = new Set(['prepbite_reviews', 'prepbite_registered_accounts']);
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('prepbite-') && !PRESERVE.has(key)) keysToRemove.push(key);
  }
  keysToRemove.forEach(k => localStorage.removeItem(k));
  localStorage.removeItem('prepbite-is-pro');
  localStorage.removeItem('prepbite-onboarding');
  localStorage.removeItem('prepbite-session');
  localStorage.removeItem('prepbite-remember-me');
  localStorage.removeItem('prepbite-tutorial-done');
  sessionStorage.removeItem(SESSION_KEY);
}
