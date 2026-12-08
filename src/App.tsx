import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import {
  type AtmosphereMode,
  type CameraPreset,
  FantasyGameEngine,
  type HudSnapshot,
} from './game/GameEngine';
import type { WeaponMode } from './game/character';
import {
  type GameSettings,
  loadGameSettings,
  saveGameSettings,
} from './game/settings';
import type { SkillSlot } from './game/skills';

export default function App() {
  const rootRef = useRef<HTMLElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FantasyGameEngine | null>(null);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('standard');
  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>('day');
  const [armorEquipped, setArmorEquipped] = useState(true);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [entryPromptOpen, setEntryPromptOpen] = useState(true);
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [hud, setHud] = useState<HudSnapshot>({
    locomotion: 'idle',
    speedMps: 0,
    manaHits: 0,
    monstersSlain: 0,
    playerHp: 100,
    playerMaxHp: 100,
    playerLevel: 1,
    playerExp: 0,
    playerExpToNext: 100,
    playerAtk: 25,
    playerDef: 11,
    levelUpFlash: false,
    zoomMultiplier: 1.0,
    boss: {
      alive: true,
      name: 'Abyssal Archfiend',
      level: 10,
      hp: 1850,
      maxHp: 1850,
      nextSpawnSec: 300,
      distanceM: 46,
    },
    damagePopups: [],
    hurtFlash: 0,
    comboStep: 0,
    weaponMode: 'sword',
    isAirborne: false,
    isSliding: false,
    isPlunging: false,
    isTransformed: false,
    isTransforming: false,
    isDead: false,
    canRespawn: false,
    coords: { x: 0, z: 12 },
    skillKit: 'normal_sword',
    skillCooldowns: [0, 0, 0, 0],
    skillMaxCooldowns: [2.4, 3.2, 4.0, 5.2],
    activeSkillActive: false,
  });

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new FantasyGameEngine(mount, (snap) => {
      setHud(snap);
    });
    engine.applySettings(loadGameSettings());
    engineRef.current = engine;

    const onFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (fsActive) {
        setEntryPromptOpen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);

    // Attempt immediate landscape fullscreen on launch (succeeds in PWA/permissive contexts)
    const tryImmediateFullscreen = async () => {
      const target = rootRef.current;
      if (!target || document.fullscreenElement) return;
      try {
        await target.requestFullscreen?.();
        const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        await orient?.lock?.('landscape').catch(() => {});
        setEntryPromptOpen(false);
      } catch {
        // Browser requires a user gesture; keep 1-tap landscape fullscreen entry prompt ready
      }
    };
    void tryImmediateFullscreen();

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveGameSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleJoystickMove = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickInput(x, y);
  }, []);

  const handlePunch = useCallback(() => {
    engineRef.current?.triggerAttack();
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleSlide = useCallback(() => {
    engineRef.current?.triggerSlide();
  }, []);

  const handleToggleTransform = useCallback(() => {
    engineRef.current?.triggerTransform();
  }, []);

  const handleSkillTrigger = useCallback((slot: SkillSlot) => {
    engineRef.current?.triggerSkill(slot);
  }, []);

  const handleCameraPresetChange = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleZoomStep = useCallback((delta: number) => {
    engineRef.current?.adjustZoomMultiplier(delta);
  }, []);

  const handleSetZoom = useCallback((mult: number) => {
    engineRef.current?.setZoomMultiplier(mult);
  }, []);

  const enterLandscapeFullscreen = useCallback(async () => {
    setEntryPromptOpen(false);
    const target = rootRef.current;
    if (!target) return;
    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen?.();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframe
    }
    try {
      const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
      await orient?.lock?.('landscape');
    } catch {
      // Orientation lock unsupported on iOS Safari / desktop browsers
    }
  }, []);

  const dismissEntryPrompt = useCallback(() => {
    setEntryPromptOpen(false);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const target = rootRef.current;
    if (!target) return;
    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen?.();
        const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        await orient?.lock?.('landscape').catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframe
    }
  }, []);

  const handleAtmosphereChange = useCallback((mode: AtmosphereMode) => {
    setAtmosphere(mode);
    engineRef.current?.setAtmosphere(mode);
  }, []);

  const handleToggleArmor = useCallback(() => {
    setArmorEquipped((prev) => {
      const next = !prev;
      engineRef.current?.setArmorEquipped(next);
      return next;
    });
  }, []);

  const handleWeaponModeChange = useCallback((mode: WeaponMode) => {
    engineRef.current?.setWeaponMode(mode);
    setHud((prev) => ({
      ...prev,
      weaponMode: mode,
      skillKit: `${prev.isTransformed ? 'seraph_' : 'normal_'}${mode}` as HudSnapshot['skillKit'],
    }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (engineRef.current) {
        engineRef.current.sound.muted = next;
      }
      return next;
    });
  }, []);

  const handleRespawn = useCallback(() => {
    engineRef.current?.respawnPlayer();
  }, []);

  const handleResetPosition = useCallback(() => {
    setCameraPreset('standard');
    engineRef.current?.resetCharacterPosition();
  }, []);

  return (
    <main ref={rootRef} className="fixed inset-0 h-[100dvh] w-screen overflow-hidden bg-[#090b10]">
      <div
        ref={canvasMountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="3D Arena"
      />
      <GameHUD
        hud={hud}
        cameraPreset={cameraPreset}
        atmosphere={atmosphere}
        armorEquipped={armorEquipped}
        muted={muted}
        isFullscreen={isFullscreen}
        entryPromptOpen={entryPromptOpen}
        settings={settings}
        onSettingsChange={handleSettingsChange}
        onEnterLandscapeFullscreen={enterLandscapeFullscreen}
        onDismissEntryPrompt={dismissEntryPrompt}
        onJoystickMove={handleJoystickMove}
        onPunch={handlePunch}
        onJump={handleJump}
        onSlide={handleSlide}
        onToggleTransform={handleToggleTransform}
        onSkillTrigger={handleSkillTrigger}
        onRespawn={handleRespawn}
        onCameraPresetChange={handleCameraPresetChange}
        onZoomStep={handleZoomStep}
        onSetZoom={handleSetZoom}
        onToggleFullscreen={handleToggleFullscreen}
        onAtmosphereChange={handleAtmosphereChange}
        onToggleArmor={handleToggleArmor}
        onWeaponModeChange={handleWeaponModeChange}
        onToggleMute={handleToggleMute}
        onResetPosition={handleResetPosition}
      />
    </main>
  );
}
