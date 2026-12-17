import { api } from './api';

export interface RegistrationData {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  date_of_birth: string;
  gender: string;
  location: string;
  radius: number;
  selectedSports: number[];
  skillLevels: Record<string, string>;
  mainGoal: string;
  authProvider: string;
}

export interface RegistrationResponse {
  success: boolean;
  message: string;
  data: {
    user: any;
    token: string | null;
    requires_verification?: boolean;
  };
}

export function registrationStartsSession(result: { token?: string | null; requires_verification?: boolean }): boolean {
  return Boolean(result.token) && result.requires_verification !== true;
}

export const registrationService = {
  async register(data: RegistrationData): Promise<{ user: any; token: string | null; requires_verification: boolean; message: string }> {
    try {
      const response = await api.post('/registration/register', data);

      if (response.status >= 400) {
        const error = new Error(response.data?.message || 'Registration failed') as Error & { response?: typeof response };
        error.response = response;
        throw error;
      }
      
      if (response.data && response.data.data) {
        const payload = response.data.data;
        return {
          user: payload.user,
          token: payload.token ?? null,
          requires_verification: Boolean(payload.requires_verification) || !payload.token,
          message: response.data.message || '',
        };
      } else if (response.data && response.data.success === false) {
        const errorMessage = response.data.message || 'Registration failed';
        if (response.data.errors) {
          const errorDetails = Object.entries(response.data.errors)
            .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`)
            .join('; ');
          throw new Error(`${errorMessage} - ${errorDetails}`);
        }
        throw new Error(errorMessage);
      } else {
        throw new Error('Unexpected API response structure during registration.');
      }
    } catch (error: any) {
      throw error;
    }
  },

  async getSports(): Promise<any[]> {
    try {
      const response = await api.get('/registration/sports');
      return response.data.data || [];
    } catch (error: any) {
      throw new Error('Failed to fetch sports');
    }
  },

  async searchFacilities(query: string, location?: string): Promise<any[]> {
    try {
      const params = new URLSearchParams({ query });
      if (location) {
        params.append('location', location);
      }
      
      const response = await api.get(`/facilities/search?${params.toString()}`);
      return response.data.data || [];
    } catch (error: any) {
      throw new Error('Failed to search facilities');
    }
  }
};
