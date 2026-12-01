import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export interface BrowserLaunch {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly windowsHide: boolean;
}

const WINDOWS_BROWSER_RELATIVE_PATHS: ReadonlyArray<string> = [
  'Google\\Chrome\\Application\\chrome.exe',
  'Microsoft\\Edge\\Application\\msedge.exe',
  'Mozilla Firefox\\firefox.exe',
  'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
];

const BROWSER_SPAWN_OPTIONS = { detached: true, stdio: 'ignore' } as const;
const WINDOWS_BROWSER_SPAWN_OPTIONS = {
  detached: true,
  stdio: 'ignore',
  windowsHide: true,
} as const;

function findBrowserInRoots(
  relative: string,
  roots: ReadonlyArray<string>,
  fileExists: (filePath: string) => boolean
): string | null {
  for (const root of roots) {
    const candidate = path.join(root, relative);
    if (fileExists(candidate)) return candidate;
  }
  return null;
}

function findWindowsBrowser(
  fileExists?: (filePath: string) => boolean
): string | null {
  if (!fileExists) return null;
  const roots = [
    process.env.LOCALAPPDATA,
    process.env.PROGRAMFILES,
    process.env['PROGRAMFILES(X86)'],
  ].filter((root): root is string => Boolean(root));

  for (const relative of WINDOWS_BROWSER_RELATIVE_PATHS) {
    const match = findBrowserInRoots(relative, roots, fileExists);
    if (match) return match;
  }
  return null;
}

export function resolveBrowserLaunch(
  filePath: string,
  fileExists?: (filePath: string) => boolean
): BrowserLaunch {
  const abs = path.resolve(filePath);
  const fileUrl = pathToFileURL(abs).href;
  if (process.platform === 'win32') {
    const browser = findWindowsBrowser(fileExists);
    if (browser) return { command: browser, args: [fileUrl], windowsHide: true };
    return {
      command: 'cmd',
      args: ['/c', 'start', '', fileUrl],
      windowsHide: true,
    };
  }
  if (process.platform === 'darwin') {
    return { command: 'open', args: [fileUrl], windowsHide: false };
  }
  return { command: 'xdg-open', args: [fileUrl], windowsHide: false };
}

export function openInBrowser(
  filePath: string,
  fileExists?: (filePath: string) => boolean
): void {
  const launch = resolveBrowserLaunch(filePath, fileExists);
  const options = launch.windowsHide
    ? WINDOWS_BROWSER_SPAWN_OPTIONS
    : BROWSER_SPAWN_OPTIONS;
  spawn(launch.command, launch.args, options).unref();
}
