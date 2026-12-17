import { api } from './api';
import { 
  AuthType, 
  LoginCredentials, 
  RegisterData, 
  AuthUser, 
  SocialAuthData 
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
    };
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
      const response = await api.post('/auth', {
        auth_type: 2,
        credentials: {
          access_token: data.token,
          provider_id: data.userData.id,
          profile: {
            email: data.userData.email,
            first_name: data.userData.name.split(' ')[0],
            last_name: data.userData.name.split(' ').slice(1).join(' '),
          }
        }
      });
      
      // Log the response to help debug structure
      
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Social authentication failed');
    }
  },

  /**
   * current: this device only (POST /logout/current).
   * others: every session except this one (POST /logout/others).
   * all: every session, including this one (POST /logout/all).
   * The legacy POST /logout deletes every token, so this client does not call it.
   */
  async logout(scope: LogoutScope = 'current'): Promise<void> {
    const path = scope === 'all' ? '/logout/all' : scope === 'others' ? '/logout/others' : '/logout/current';
    try {
      await api.post(path, { scope });
    } finally {
      if (scope !== 'others') this.clearStoredAuth();
    }
  },

  async refreshToken(): Promise<{ token: string }> {
    try {
      const response = await api.post('/auth/refresh');
      return response.data;
    } catch (error: any) {
      throw new Error('Token refresh failed');
    }
  },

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
