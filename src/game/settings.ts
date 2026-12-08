export type QualityLevel = 'low' | 'medium' | 'high';
export type TargetFps = 30 | 45 | 60 | 90 | 120 | 144;

export const FPS_OPTIONS: readonly TargetFps[] = [30, 45, 60, 90, 120, 144] as const;

export interface GameSettings {
  quality: QualityLevel;
  targetFps: TargetFps;
  hdrEnabled: boolean;
  freezeScenery: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  quality: 'high',
  targetFps: 60,
  hdrEnabled: true,
  freezeScenery: false,
};

const STORAGE_KEY = 'aetherknight_settings_v1';

export function loadGameSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const quality: QualityLevel =
      parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
        ? parsed.quality
        : DEFAULT_GAME_SETTINGS.quality;
    const targetFps: TargetFps = FPS_OPTIONS.includes(parsed.targetFps as TargetFps)
      ? (parsed.targetFps as TargetFps)
      : DEFAULT_GAME_SETTINGS.targetFps;
    return {
      quality,
      targetFps,
      hdrEnabled: typeof parsed.hdrEnabled === 'boolean' ? parsed.hdrEnabled : DEFAULT_GAME_SETTINGS.hdrEnabled,
      freezeScenery:
        typeof parsed.freezeScenery === 'boolean' ? parsed.freezeScenery : DEFAULT_GAME_SETTINGS.freezeScenery,
    };
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
