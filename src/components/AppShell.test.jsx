import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AppShell } from './AppShell.jsx';

describe('AppShell footer', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders help links with external GitHub URLs', () => {
    render(<AppShell>content</AppShell>);

    const exportHelp = screen.getByRole('link', { name: 'Export help' });
    expect(exportHelp).toHaveAttribute(
      'href',
      'https://accountscenter.instagram.com/info_and_permissions/dyi/',
    );
    expect(exportHelp).toHaveAttribute('target', '_blank');
    expect(exportHelp).toHaveAttribute('rel', 'noopener noreferrer');

    expect(screen.getByRole('link', { name: 'Backend setup' })).toHaveAttribute(
      'href',
      'https://github.com/jaydenstab/InstagramChecker/blob/main/BACKEND_SETUP.md',
    );
    expect(screen.getByRole('link', { name: 'README' })).toHaveAttribute(
      'href',
      'https://github.com/jaydenstab/InstagramChecker/blob/main/README.md',
    );
    expect(screen.getByRole('link', { name: 'Architecture' })).toHaveAttribute(
      'href',
      'https://github.com/jaydenstab/InstagramChecker/blob/main/ARCHITECTURE.md',
    );
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/jaydenstab/InstagramChecker',
    );
  });
});
