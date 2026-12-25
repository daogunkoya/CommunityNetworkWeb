import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import LandingPage from '@/pages/LandingPage';
import { useAuth } from '@/hooks/useAuth';
import { MatchGrinderLogo } from '@/components/MatchGrinderLogo';

vi.mock('@/hooks/useAuth');

const root = resolve(__dirname, '../..');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const robots = readFileSync(resolve(root, 'public/robots.txt'), 'utf8');
const sitemap = readFileSync(resolve(root, 'public/sitemap.xml'), 'utf8');

it('publishes the requested title, description, canonical URL, and social tags', () => {
  expect(html).toContain('<title>MatchGrinder – Find Local Sports Players, Games & Tournaments</title>');
  expect(html).toContain('Find local players, join pickup games and sports tournaments near you. Tennis, football, basketball, badminton and more. Free on iPhone and on the web.');
  expect(html).toContain('<link rel="canonical" href="https://matchgrinder.com/" />');
  expect(html).toContain('property="og:url" content="https://matchgrinder.com/"');
  expect(html).toContain('property="og:site_name" content="MatchGrinder"');
  expect(html).toContain('property="og:image" content="https://matchgrinder.com/og-image.png"');
  expect(html).toContain('name="twitter:title"');
  expect(html).toContain('name="twitter:description"');
  expect(html).toContain('name="twitter:image" content="https://matchgrinder.com/og-image.png"');
  expect(html).toContain('"@type": "Organization"');
  expect(html).toContain('https://matchgrinder.com/matchgrinder-logo-512.png');
  expect(html).toContain('href="/apple-touch-icon.png"');
  expect(html).toContain('"@type": "SoftwareApplication"');
  expect(html).not.toContain('lindyEmbed.js');
  const lindy = readFileSync(resolve(root, 'src/lib/lindy.ts'), 'utf8');
  expect(lindy.match(/lindyEmbed\.js/g)?.length).toBe(1);
});

it('lists the public indexable routes in the sitemap and robots file', () => {
  for (const path of ['/', '/privacy', '/terms', '/eula', '/contact']) {
    expect(sitemap).toContain(`https://matchgrinder.com${path === '/' ? '/' : path}`);
  }
  expect(sitemap).not.toContain('https://matchgrinder.com/signin');
  expect(sitemap).not.toContain('https://matchgrinder.com/register');
  expect(sitemap).toContain('https://matchgrinder.com/delete-account');
  expect(robots).toContain('Sitemap: https://matchgrinder.com/sitemap.xml');
});

it('renders one landing H1 and crawlable navigation links', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(<MemoryRouter><LandingPage /></MemoryRouter>);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Find local sports players, games and tournaments near you');
  expect(screen.getAllByRole('link', { name: 'Sign In' }).every(link => link.getAttribute('href') === '/signin')).toBe(true);
  expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute('href', '/register');
  expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
  expect(screen.getByRole('link', { name: 'iPhone App Store' })).toHaveAttribute('href', 'https://apps.apple.com/gb/app/matchgrinder/id6758661262');
  expect(screen.getByText('© 2026 MatchGrinder. All rights reserved.')).toBeInTheDocument();
});

it('renders the logo name as plain text', () => {
  const { container } = render(<MatchGrinderLogo />);
  expect(container.querySelector('h1')).toBeNull();
  expect(screen.getByText('MatchGrinder')).toBeInTheDocument();
});
