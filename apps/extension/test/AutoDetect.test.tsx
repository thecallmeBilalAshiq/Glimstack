import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO } from '../src/lib/auto.ts';

// Fake chrome.permissions: the mode is on exactly while the optional permissions are granted.
let granted = false;
let userAccepts = true;
const permissions = {
  contains: vi.fn(async () => granted),
  request: vi.fn(async () => {
    granted = userAccepts;
    return granted;
  }),
  remove: vi.fn(async () => {
    granted = false;
    return true;
  }),
};
vi.mock('wxt/browser', () => ({
  browser: {
    get permissions() {
      return permissions;
    },
  },
}));
const { AutoDetect } = await import('../src/entrypoints/popup/AutoDetect.tsx');

afterEach(cleanup);
beforeEach(() => {
  granted = false;
  userAccepts = true;
  vi.clearAllMocks();
});

const box = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /Detect automatically/ });

describe('AutoDetect toggle', () => {
  it('is off by default', async () => {
    render(<AutoDetect />);
    await waitFor(() => expect(box().disabled).toBe(false));
    expect(box().checked).toBe(false);
    expect(permissions.contains).toHaveBeenCalledWith(AUTO);
  });

  it('on asks Chrome for the optional permissions; off removes them', async () => {
    render(<AutoDetect />);
    await waitFor(() => expect(box().disabled).toBe(false));
    fireEvent.click(box());
    await waitFor(() => expect(box().checked).toBe(true));
    expect(permissions.request).toHaveBeenCalledWith({
      permissions: ['webRequest', 'cookies'],
      origins: ['<all_urls>'],
    });
    fireEvent.click(box());
    await waitFor(() => expect(box().checked).toBe(false));
    expect(permissions.remove).toHaveBeenCalledWith(AUTO);
    expect(granted).toBe(false);
  });

  it('stays off when the user declines the prompt', async () => {
    userAccepts = false;
    render(<AutoDetect />);
    await waitFor(() => expect(box().disabled).toBe(false));
    fireEvent.click(box());
    await waitFor(() => expect(permissions.request).toHaveBeenCalled());
    expect(box().checked).toBe(false);
  });

  it('shows on when the permissions are already granted', async () => {
    granted = true;
    render(<AutoDetect />);
    await waitFor(() => expect(box().checked).toBe(true));
  });
});
