import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const save = vi.fn(async () => ({ saved: true }));
let native = true;

const addListener = vi.fn(async () => ({ remove: async () => undefined }));
vi.mock('@capacitor/app', () => ({
  App: { addListener, exitApp: vi.fn() }
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native },
  registerPlugin: () => ({ save })
}));

describe('phone app download bridge', () => {
  beforeEach(() => {
    vi.resetModules();
    save.mockClear();
    native = true;
    if (!('createObjectURL' in URL)) {
      Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => undefined });
    }
  });

  afterEach(() => {
    document.documentElement.classList.remove('fz-native');
  });

  it('does nothing in the browser', async () => {
    native = false;
    const { installNativeBridge } = await import('../../src/native/app-bridge');
    const before = HTMLAnchorElement.prototype.click;
    installNativeBridge();
    expect(HTMLAnchorElement.prototype.click).toBe(before);
    expect(document.documentElement.classList.contains('fz-native')).toBe(false);
  });

  it('sends a tool download to the native save screen, even after the URL is revoked', async () => {
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:fizzbox/${++n}`);
    URL.revokeObjectURL = vi.fn();
    const { installNativeBridge } = await import('../../src/native/app-bridge');
    installNativeBridge();
    expect(document.documentElement.classList.contains('fz-native')).toBe(true);

    const blob = new Blob(['hello'], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'notes.txt';
    anchor.click();
    URL.revokeObjectURL(url);

    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({ data: btoa('hello'), filename: 'notes.txt', mimeType: 'text/plain' });
  });

  it('leaves ordinary links alone', async () => {
    const { installNativeBridge } = await import('../../src/native/app-bridge');
    installNativeBridge();
    const anchor = document.createElement('a');
    anchor.href = '#/pdf/';
    anchor.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('back button closes a dialog, goes back a page, and leaves the app from home', async () => {
    const { handleBackButton } = await import('../../src/native/app-bridge');
    const exit = vi.fn();

    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    const cancelled = vi.fn();
    dialog.addEventListener('cancel', cancelled);
    document.body.appendChild(dialog);
    handleBackButton(exit);
    expect(cancelled).toHaveBeenCalledTimes(1);
    dialog.remove();

    window.location.hash = '#/';
    handleBackButton(exit);
    expect(exit).toHaveBeenCalledTimes(1);

    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    window.location.hash = '#/pdf/';
    handleBackButton(exit);
    expect(back).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });
});
