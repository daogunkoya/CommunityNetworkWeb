import { api } from './api';
import { 
  AuthType, 
  LoginCredentials, 
  RegisterData, 
  AuthUser, 
  SocialAuthData,
  SocialAuthError,
} from '@/types/auth';
import { getBrowserInfo } from '@/utils/mobileSafari';
import { logNetworkDiagnostics } from '@/utils/networkUtils';
import { ERROR_CONFIG } from '@/utils/errorConfig';

export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    user: AuthUser;
    token: string;
  };
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    user: AuthUser;
    token: string | {
      accessToken: string;
      tokenType: string;
      expiresIn: number;
    };
  };
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data: {
    user: AuthUser;
    token: string | {
      accessToken: string;
      tokenType: string;
      expiresIn: number;
    } | null;
    requires_verification?: boolean;
  };
  requires_verification?: boolean;
}

/** Reads the access token from the login and Google sign-in payloads without changing their shape. */
export function accessTokenFrom(token: unknown): string {
  if (typeof token === 'string' && token.trim() && token !== 'undefined' && token !== 'null') return token;
  if (token && typeof token === 'object' && 'accessToken' in token) {
    const value = (token as { accessToken?: unknown }).accessToken;
    if (typeof value === 'string' && value.trim()) return value;
  }
  throw new Error('Sign-in did not return an access token');
}

export type LogoutScope = 'current' | 'others' | 'all';

export const authService = {
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      // Run network diagnostics first
      const diagnostics = logNetworkDiagnostics();
      
      // Log browser info for debugging
      const browserInfo = getBrowserInfo();
      
      const response = await api.post('/login', credentials);
      
      // Log successful response
      
      return response.data;
    } catch (error: any) {
      
      // Run diagnostics again to show current network state
      logNetworkDiagnostics();
      
      throw new Error(error.response?.data?.message || 'Unable to sign in. Check your email and password and try again.');
    }
  },

  async register(data: RegisterData): Promise<RegisterResponse> {
    try {
      const response = await api.post('/registration/register', data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Registration failed');
    }
  },

  async socialAuth(data: SocialAuthData): Promise<AuthResponse> {
    try {
      const credentials: Record<string, unknown> = {
        access_token: data.token,
        provider_id: data.userData.id,
        profile: {
          email: data.userData.email,
          first_name: data.userData.name.split(' ')[0],
          last_name: data.userData.name.split(' ').slice(1).join(' '),
        },
      };
      if (data.dateOfBirth) {
        credentials.date_of_birth = data.dateOfBirth;
      }
      const response = await api.post('/auth', {
        auth_type: 2,
        credentials,
      });
      
      // Log the response to help debug structure
      
      return response.data;
    } catch (error: any) {
      const payload = error.response?.data;
      throw new SocialAuthError(payload?.message || 'Social authentication failed', {
        requiresDateOfBirth: Boolean(payload?.requires_date_of_birth),
        status: error.response?.status,
      });
    }
  },

  /**
   * current: POST /logout revokes only this device's access token.
   * others: POST /logout/others revokes every other session.
   * all: POST /logout/all revokes every session.
   * A 401 or a missing token means this device is already signed out, so the local session is cleared.
   * A network error or a 5xx leaves the local session in place.
   */
  async logout(scope: LogoutScope = 'current'): Promise<void> {
    const path = scope === 'all' ? '/logout/all' : scope === 'others' ? '/logout/others' : '/logout';
    if (scope !== 'others' && !this.getStoredToken()) {
      this.clearStoredAuth();
      return;
    }
    try {
      await api.post(path, { scope });
    } catch (error: any) {
      const status = error?.response?.status;
      if (scope !== 'others' && status === 401) {
        this.clearStoredAuth();
        return;
      }
      throw new Error(scope === 'others'
        ? 'Other sessions were not ended'
        : 'This device is still signed in because the server did not revoke the session.');
    }
    if (scope !== 'others') this.clearStoredAuth();
  },

  signOutOnThisDevice(): void {
    this.clearStoredAuth();
  },

  // Personal access tokens are not refreshed. POST /auth/refresh is not implemented.

  // Helper methods for authentication
  getStoredUser(): AuthUser | null {
    try {
      const userStr = localStorage.getItem('user');
      return userStr ? JSON.parse(userStr) : null;
    } catch (error) {
      return null;
    }
  },

  setStoredUser(user: AuthUser): void {
    try {
      localStorage.setItem('user', JSON.stringify(user));
    } catch (error) {
    }
  },

  getStoredToken(): string | null {
    return localStorage.getItem('auth_token');
  },

  setStoredToken(token: string): void {
    try {
      localStorage.setItem('auth_token', token);
    } catch (error) {
    }
  },

  isAuthenticated(): boolean {
    const token = this.getStoredToken();
    return !!token;
  },

  clearStoredAuth(): void {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user');
    localStorage.removeItem('auth_user');
  }
};
