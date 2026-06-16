import { describe, it, expect } from 'vitest';
import { classifyProfileResponse } from '../server/classify.js';

describe('classifyProfileResponse', () => {
  it('returns unavailable for 404 status', () => {
    const result = classifyProfileResponse(404, '<html><body>Not found</body></html>', 'testuser');
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('404');
  });

  it('returns unknown for login wall with retryable', () => {
    const html = '<html><head><title>Login • Instagram</title></head></html>';
    const result = classifyProfileResponse(200, html, 'testuser');
    expect(result.status).toBe('unknown');
    expect(result.reason).toBe('login_wall');
    expect(result.retryable).toBe(true);
  });

  it('returns unavailable for profile-unavailable text (removed from in-app counts)', () => {
    const html = '<html><body>Profile isn\'t available</body></html>';
    const result = classifyProfileResponse(200, html, 'deleted_user');
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('profile_unavailable_text');
  });

  it('returns unavailable for generic title without profile signals (export ghost follows)', () => {
    const html = '<html><head><title>Instagram</title></head></html>';
    const result = classifyProfileResponse(200, html, 'someuser');
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('empty_profile_shell');
  });

  it('returns unavailable for sorry-this-page (common removed-profile page)', () => {
    const html = '<html><body>Sorry, this page isn\'t available</body></html>';
    const result = classifyProfileResponse(200, html, 'testuser');
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('generic_error');
  });

  it('returns active when username appears in title', () => {
    const html = '<html><head><title>Test User (@testuser) • Instagram</title></head></html>';
    const result = classifyProfileResponse(200, html, 'testuser');
    expect(result.status).toBe('active');
  });

  it('returns active for normal profile page', () => {
    const html = '<html><head><title>Jane Doe (@janedoe) • Instagram photos and videos</title></head></html>';
    const result = classifyProfileResponse(200, html, 'janedoe');
    expect(result.status).toBe('active');
  });

  it('defaults to unknown when HTML has no confident profile signal', () => {
    const html = '<html><head><title>Welcome</title></head><body></body></html>';
    const result = classifyProfileResponse(200, html, 'someuser');
    expect(result.status).toBe('unknown');
    expect(result.reason).toBe('no_confident_signal');
    expect(result.retryable).toBe(true);
  });

  it('defaults to unknown when title is empty', () => {
    const html = '<html><head></head><body>ok</body></html>';
    const result = classifyProfileResponse(200, html, 'anyone');
    expect(result.status).toBe('unknown');
    expect(result.reason).toBe('no_confident_signal');
  });

  it('returns active when og:title contains (@username)', () => {
    const html =
      '<html><head><meta property="og:title" content="Name (@oguser) • Instagram" /></head></html>';
    const result = classifyProfileResponse(200, html, 'oguser');
    expect(result.status).toBe('active');
    expect(result.reason).toBe('og_title');
  });

  it('returns active when embedded JSON has username and edge_followed_by', () => {
    const html =
      '<html><head><title>Instagram</title></head><body>' +
      '"edge_followed_by":{"count":1},"username":"jsonuser"' +
      '</body></html>';
    const result = classifyProfileResponse(200, html, 'jsonuser');
    expect(result.status).toBe('active');
    expect(result.reason).toBe('embedded_json');
  });

  it('returns unavailable for disabled-account style copy', () => {
    const html = '<html><body>This Account Has Been Disabled</body></html>';
    const result = classifyProfileResponse(200, html, 'gone');
    expect(result.status).toBe('unavailable');
    expect(result.reason).toBe('profile_unavailable_text');
  });

  it('treats accounts/login in finalUrl as login_wall retryable', () => {
    const html = '<html><head><title>Instagram</title></head><body>hi</body></html>';
    const result = classifyProfileResponse(200, html, 'x', {
      finalUrl: 'https://www.instagram.com/accounts/login/?next=/x/',
    });
    expect(result.status).toBe('unknown');
    expect(result.reason).toBe('login_wall');
    expect(result.retryable).toBe(true);
  });
});
