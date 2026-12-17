/// <reference types="vite/client" />
/// <reference types="vitest/globals" />
/// <reference types="@testing-library/jest-dom" />

export {};

declare module 'axios' {
  interface AxiosRequestConfig {
    skipAuthReset?: boolean;
  }
}
