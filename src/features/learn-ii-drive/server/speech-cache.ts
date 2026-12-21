/**
 * A small in-memory cache of synthesized coach lines. The scripted lines are fixed lesson text, so the same
 * words in the same voice never need a second trip to the speech provider. Held per server instance only;
 * entries are plain audio of approved lesson text (the welcome line includes the student's first name).
 */
type Clip = { bytes: ArrayBuffer; type: string };

const maxClips = 40;
const clips = new Map<string, Clip>();

export function cachedClip(key: string) {
  const clip = clips.get(key);
  if (clip) {
    // Re-insert so the least recently used entry is always the first one.
    clips.delete(key);
    clips.set(key, clip);
  }
  return clip ?? null;
}

export function rememberClip(key: string, clip: Clip) {
  clips.set(key, clip);
  if (clips.size > maxClips) clips.delete(clips.keys().next().value!);
}

export function clearClips() {
  clips.clear();
}
