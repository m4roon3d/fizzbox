// "Share to fizzbox." on Android. Does nothing in the browser.
// ShareTargetPlugin.java copies shared files into the app's private cache; here we read them back
// through Capacitor's local file server and hand them to the app as ordinary File objects.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from './app-bridge';
import { dispatchShared } from '../state/shared-files';

interface SharedFileInfo {
  path: string;
  name: string;
  mimeType: string;
  size: number;
}

interface SharedPayload {
  files?: SharedFileInfo[];
  text?: string;
  error?: string;
}

interface ShareTargetPlugin {
  takePending(): Promise<SharedPayload>;
  addListener(event: 'shared', cb: (data: SharedPayload) => void): Promise<PluginListenerHandle>;
}

const ShareTarget = registerPlugin<ShareTargetPlugin>('ShareTarget');

async function toFiles(payload: SharedPayload): Promise<File[]> {
  const files: File[] = [];
  for (const info of payload.files ?? []) {
    const res = await fetch(Capacitor.convertFileSrc(`file://${info.path}`));
    if (!res.ok) continue;
    const blob = await res.blob();
    files.push(new File([blob], info.name, { type: info.mimeType || blob.type }));
  }
  return files;
}

async function deliver(payload: SharedPayload): Promise<void> {
  if (!payload || (!payload.files?.length && !payload.text && !payload.error)) return;
  try {
    const files = await toFiles(payload);
    dispatchShared({ files, text: payload.text, error: payload.error === 'too_large' ? 'too_large' : payload.error ? 'unreadable' : undefined });
  } catch {
    dispatchShared({ files: [], error: 'unreadable' });
  }
}

let installed = false;

export function installShareTarget(): void {
  if (installed || !isNativeApp()) return;
  installed = true;
  void ShareTarget.addListener('shared', (data) => void deliver(data));
  void ShareTarget.takePending().then(deliver).catch(() => undefined);
}
