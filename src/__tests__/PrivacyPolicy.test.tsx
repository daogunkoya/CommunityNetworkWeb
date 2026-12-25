import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');

it('aligns the privacy policy with the services the apps actually use', () => {
  render(<MemoryRouter><PrivacyPolicy /></MemoryRouter>);
  expect(screen.getByText('Last updated: December 23, 2026')).toBeInTheDocument();
  expect(screen.getAllByText(/children under 13/i).length).toBeGreaterThan(0);
  expect(screen.getByText(/required to create an account, including a new Google account/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'https://matchgrinder.com/delete-account' })).toHaveAttribute('href', '/delete-account');
  expect(screen.getByText(/cancelled and kept/i)).toBeInTheDocument();
  expect(screen.getByText(/does not define a separate retention period/i)).toBeInTheDocument();
  expect(screen.getByText(/new Google sign-up require a date of birth of at least 13/i)).toBeInTheDocument();
  expect(screen.queryByText(/under the age of 10/i)).not.toBeInTheDocument();
  expect(screen.getAllByText(/Google Identity Services/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Sign in with Apple/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Expo push notifications/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Google Maps/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Lindy/i).length).toBeGreaterThan(0);
  expect(screen.getByText(/auth_token/i)).toBeInTheDocument();
  expect(screen.queryByText(/Supabase/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Cookies and similar tracking technologies/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Log files and analytics data/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Payment processors/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Analytics and performance monitoring/i)).not.toBeInTheDocument();
});

it('keeps the terms minimum age at 13 and finds no Supabase client in web source', () => {
  const terms = readFileSync(resolve(root, 'src/pages/TermsOfService.tsx'), 'utf8');
  expect(terms).toContain('at least 13 years old');
  expect(terms).not.toContain('at least 10 years old');
  const webSources = [
    'src/pages/PrivacyPolicy.tsx',
    'src/services/api.ts',
    'src/services/auth.ts',
    'src/components/auth/GoogleAuthButton.tsx',
    'src/lib/lindy.ts',
    'src/services/address.ts',
  ].map(path => readFileSync(resolve(root, path), 'utf8')).join('\n');
  expect(webSources).not.toMatch(/supabase/i);
  expect(readFileSync(resolve(root, 'src/components/auth/GoogleAuthButton.tsx'), 'utf8')).toContain('https://accounts.google.com/gsi/client');
  expect(readFileSync(resolve(root, 'src/lib/lindy.ts'), 'utf8')).toContain('lindyEmbed.js');
  expect(readFileSync(resolve(root, 'src/services/auth.ts'), 'utf8')).toContain("localStorage.setItem('auth_token'");
});
