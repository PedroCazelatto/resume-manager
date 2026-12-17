// The app's own writes to a profile's files, told to whoever pushes the list of resumes (F53).
// Kept on globalThis, like the run registry, so hot reload doesn't split the listeners.

type Listener = (slug: string) => void;

const server = globalThis as typeof globalThis & { resumeFileListeners?: Set<Listener> };
const listeners = (server.resumeFileListeners ??= new Set<Listener>());

/** Tells the listeners that the app wrote a file of this profile. */
export function filesChanged(slug: string): void {
  for (const listener of listeners) listener(slug);
}

/** Calls `listener` with a profile's slug each time the app writes that profile's files; returns how to stop. */
export function onFilesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
