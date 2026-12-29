/** What the Windows version adds to the page (desktop/preload.cjs). In a browser there is none of it. */
export interface DesktopBridge {
  readonly version: string;
  getSave(key: string): Promise<string | null>; putSave(key: string, text: string): Promise<boolean>; deleteSave(key: string): Promise<boolean>;
  /** Without an argument it only answers. */
  fullscreen(on?: boolean): Promise<boolean>; onFullscreen(f: (on: boolean) => void): void;
  /** Settings that the window needs before it opens. Missing in the shell of older versions. */ prefs(change?: { vsync: boolean }): Promise<{ vsync: boolean }>;
  openSaveFolder(): Promise<void>; quit(): Promise<void>;
  /** Runs before the window closes; the window waits for it, but not for longer than four seconds. */
  onClosing(f: () => Promise<void> | void): void; log(text: string): Promise<void>;
}
export const desktop = (): DesktopBridge | undefined => (globalThis as { dustOath?: DesktopBridge }).dustOath;
