import { api } from './api';
import { accessTokenFrom, authService } from './auth';
import type { AuthUser } from '@/types/auth';

export interface Profile extends AuthUser { location?: string; phone?: string; bio?: string; full_name?: string; }
export type UpdateProfileData = ProfileData;

export interface ProfileData {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  bio?: string;
  date_of_birth?: string;
  gender?: string;
  location?: string;
  radius?: number;
  main_goal?: string;
  interests?: string[];
  skill_levels?: Array<{
    game_type_id: number;
    skill_level: string;
  }>;
  profile_picture?: File;
}

export interface ProfileResponse {
  success: boolean;
  data: {
    user: any;
    message?: string;
  };
}

function profileFrom(payload: any): Profile {
  const data = payload?.data ?? payload;
  return data?.user ?? data;
}

function rememberRotatedToken(payload: any) {
  const token = payload?.data?.token ?? payload?.token;
  if (!token) return;
  try {
    authService.setStoredToken(accessTokenFrom(token));
  } catch {
    // The profile response did not include a replacement token.
  }
}

function sameSubmittedValue(saved: unknown, submitted: unknown) {
  if (saved === submitted) return true;
  const empty = (value: unknown) => value == null || value === '';
  return empty(saved) && empty(submitted);
}

function submittedFieldsSaved(profile: Profile, data: ProfileData): boolean {
  return (Object.keys(data) as Array<keyof ProfileData>).every(field => {
    if (field === 'profile_picture' || data[field] === undefined) return true;
    return sameSubmittedValue(profile?.[field as keyof Profile], data[field]);
  });
}

function postProfile(data: ProfileData) {
  if (data.profile_picture instanceof File) {
    const formData = new FormData();
    Object.entries(data).forEach(([key, value]) => {
      if (value === undefined || value === null || key === 'profile_picture') return;
      formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    });
    formData.append('profile_picture', data.profile_picture);
    return api.post('/profile', formData);
  }
  const body = Object.fromEntries(Object.entries(data).filter(([key, value]) => key !== 'profile_picture' && value !== undefined));
  return api.post('/profile', body);
}

export const profileService = {
  async getProfile(): Promise<Profile> {
    try {
      const response = await api.get('/profile');
      
      // Check if response is successful
      if (response.data?.success === false) {
        throw new Error(response.data?.message || 'Failed to fetch profile');
      }
      
      return response.data.data || response.data;
    } catch (error: any) {
      // Re-throw with more context if it's an auth error
      if (error.response?.status === 401) {
        const authError = new Error('Unauthorized: Please log in again');
        (authError as any).response = error.response;
        throw authError;
      }
      
      // Re-throw with original message if available
      if (error.response?.data?.message) {
        throw new Error(error.response.data.message);
      }
      
      throw new Error(error.message || 'Failed to fetch profile');
    }
  },

  async updateProfile(data: ProfileData): Promise<Profile> {
    const picture = data.profile_picture instanceof File;
    const accept = (response: { status: number; data: any }) => {
      if (response.status < 200 || response.status >= 300) throw new Error('Failed to update profile');
      rememberRotatedToken(response.data);
      const profile = profileFrom(response.data);
      if (!picture && !submittedFieldsSaved(profile, data)) {
        throw new Error('Profile save was not confirmed');
      }
      return profile;
    };
    try {
      return accept(await postProfile(data));
    } catch (error: any) {
      if (picture || error?.response?.status !== 401) {
        throw new Error(error.response?.data?.message || error.message || 'Failed to update profile');
      }
      try {
        return accept(await postProfile(data));
      } catch (retryError: any) {
        throw new Error(retryError.response?.data?.message || retryError.message || 'Failed to update profile');
      }
    }
  },

  async changePassword(data: {
    current_password: string;
    password: string;
    password_confirmation: string;
    logout_other_sessions: boolean;
  }): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post('/profile/password', data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to change password');
    }
  },

  async deleteAccount(): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.delete('/profile');
      authService.clearStoredAuth();
      try {
        await api.post('/logout/all', { scope: 'all' });
      } catch {
        // The API revokes every session when the account is deleted. A follow-up
        // logout can 401 because that token is already gone. Local credentials are
        // already cleared, so this client does not keep using them.
      }
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to delete account');
    }
  },

  // Interest Management Methods
  async getInterests(): Promise<any[]> {
    try {
      const response = await api.get('/profile/interests');
      // Ensure we always return an array
      const interests = response?.data?.data || response?.data || [];
      return Array.isArray(interests) ? interests : [];
    } catch (error: any) {
      // Return empty array instead of throwing to prevent crashes
      console.error('Failed to fetch interests:', error);
      return [];
    }
  },

  async updateInterests(interests: Array<{game_type_id: number, skill_level: number}>): Promise<any> {
    try {
      const response = await api.post('/profile/interests', { interests });
      return response.data;
    } catch (error: any) {
      throw new Error('Failed to update interests');
    }
  }
};
