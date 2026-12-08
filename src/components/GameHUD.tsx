import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Moon,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { AtmosphereMode, CameraPreset, HudSnapshot } from '../game/GameEngine';
import type { WeaponMode } from '../game/character';
import {
  FPS_OPTIONS,
  type GameSettings,
  type QualityLevel,
} from '../game/settings';
import type { SkillSlot } from '../game/skills';

interface GameHUDProps {
  hud: HudSnapshot;
  cameraPreset: CameraPreset;
  atmosphere: AtmosphereMode;
  armorEquipped: boolean;
  muted: boolean;
  isFullscreen: boolean;
  entryPromptOpen: boolean;
  settings: GameSettings;
  onSettingsChange: (next: GameSettings) => void;
  onEnterLandscapeFullscreen: () => void;
  onDismissEntryPrompt: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onPunch: () => void;
  onJump: () => void;
  onSlide: () => void;
  onToggleTransform: () => void;
  onSkillTrigger: (slot: SkillSlot) => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onZoomStep: (delta: number) => void;
  onSetZoom: (mult: number) => void;
  onToggleFullscreen: () => void;
  onAtmosphereChange: (mode: AtmosphereMode) => void;
  onToggleArmor: () => void;
  onWeaponModeChange: (mode: WeaponMode) => void;
  onToggleMute: () => void;
  onResetPosition: () => void;
  onRespawn: () => void;
}

const BowIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 19C5 11.2 10.2 5 18 5" />
    <path d="M5 19L18 5" opacity="0.65" />
    <path d="M4 20L19 5" />
    <path d="M15 5H19V9" />
    <path d="M3.5 17.5L6.5 20.5" />
  </svg>
);

const KnightCrestIcon: React.FC<{ className?: string; divine?: boolean }> = ({ className, divine }) => (
  <svg viewBox="0 0 32 36" fill="none" className={className} aria-hidden="true">
    <path
      d="M16 2L29 6.5V16.5C29 24.5 23.4 30.8 16 34C8.6 30.8 3 24.5 3 16.5V6.5L16 2Z"
      fill={divine ? 'url(#crestDivine)' : 'url(#crestGold)'}
      stroke={divine ? '#BAE6FD' : '#E6B86A'}
      strokeWidth="2"
    />
    <path d="M16 7V28M9 14H23" stroke={divine ? '#E0F2FE' : '#FDE68A'} strokeWidth="2.2" strokeLinecap="round" />
    <defs>
      <linearGradient id="crestGold" x1="16" y1="2" x2="16" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#991B1B" />
        <stop offset="100%" stopColor="#3B0808" />
      </linearGradient>
      <linearGradient id="crestDivine" x1="16" y1="2" x2="16" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0369A1" />
        <stop offset="100%" stopColor="#0C1F38" />
      </linearGradient>
    </defs>
  </svg>
);

const SKILL_ICON_PRELOAD_LIST = [
  'normal_sword',
  'normal_bow',
  'seraph_sword',
  'seraph_bow',
].flatMap((kit) => [1, 2, 3, 4].map((slot) => `/ui/skills/${kit}_${slot}.webp`));

const OrnateModalFrame: React.FC<{
  title: string;
  headingId?: string;
  onClose?: () => void;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}> = ({ title, headingId, onClose, className = '', bodyClassName = '', children }) => (
  <div
    className={`relative flex max-h-[92dvh] flex-col select-none drop-shadow-[0_18px_36px_rgba(0,0,0,0.92)] ${className}`}
  >
    {/* Top Ornate Cap with Banner Title & Top-Right X Rosette */}
    <div className="relative aspect-[1265/232] w-full shrink-0">
      <img
        src="/ui/modal-top.webp"
        alt=""
        draggable={false}
        className="pointer-events-none block h-full w-full select-none object-fill"
      />
      <div className="pointer-events-none absolute left-[31%] top-[44.5%] flex h-[22%] w-[38%] items-center justify-center px-2">
        <h2
          id={headingId}
          className="font-display truncate text-center text-[clamp(11px,1.65vw,17px)] font-extrabold tracking-wider text-stone-900 drop-shadow-[0_1px_0_rgba(255,248,225,0.65)]"
        >
          {title}
        </h2>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่าง"
          className="tactile-hud-btn absolute left-[91.2%] top-[29.5%] h-[38%] w-[7.2%] rounded-full transition-colors hover:bg-amber-300/20 hover:ring-2 hover:ring-amber-300/60 focus-visible:outline-2 focus-visible:outline-amber-300"
        />
      )}
    </div>

    {/* Stretchable Middle Parchment Interior */}
    <div
      className={`relative -mt-px min-h-0 flex-1 overflow-y-auto px-[7.5%] pb-2 pt-1 text-amber-100 ${bodyClassName}`}
      style={{
        backgroundImage: "url('/ui/modal-mid.webp')",
        backgroundSize: '100% 100%',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {children}
    </div>

    {/* Bottom Ornate Cap with Lions, Ruby Fleur-de-lis & Chains */}
    <div className="pointer-events-none relative -mt-px aspect-[1265/123] w-full shrink-0">
      <img
        src="/ui/modal-bot.webp"
        alt=""
        draggable={false}
        className="block h-full w-full select-none object-fill"
      />
    </div>
  </div>
);

function formatCountdown(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.max(0, totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const QUALITY_OPTIONS: ReadonlyArray<{ id: QualityLevel; label: string }> = [
  { id: 'low', label: 'ต่ำ' },
  { id: 'medium', label: 'กลาง' },
  { id: 'high', label: 'สูง' },
];

const SKILL_SLOT_LEFT_PCT: Record<SkillSlot, string> = {
  1: '7.51%',
  2: '30.92%',
  3: '54.19%',
  4: '77.60%',
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  atmosphere,
  armorEquipped,
  muted,
  isFullscreen,
  entryPromptOpen,
  settings,
  onSettingsChange,
  onEnterLandscapeFullscreen,
  onDismissEntryPrompt,
  onJoystickMove,
  onPunch,
  onJump,
  onSlide,
  onToggleTransform,
  onSkillTrigger,
  onZoomStep,
  onSetZoom,
  onToggleFullscreen,
  onAtmosphereChange,
  onToggleArmor,
  onWeaponModeChange,
  onToggleMute,
  onResetPosition,
  onRespawn,
}) => {
  const [joystickActive, setJoystickActive] = useState(false);
  const [attackPressed, setAttackPressed] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [slidePressed, setSlidePressed] = useState(false);
  const [transformPressed, setTransformPressed] = useState(false);
  const [pressedSkill, setPressedSkill] = useState<SkillSlot | null>(null);
  const [trailHpPct, setTrailHpPct] = useState(100);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const joystickRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLImageElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const hpPct = Math.max(0, Math.min(100, (hud.playerHp / Math.max(1, hud.playerMaxHp)) * 100));
  const expPct = Math.max(0, Math.min(100, (hud.playerExp / Math.max(1, hud.playerExpToNext)) * 100));
  const bossHpPct = Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100));

  useEffect(() => {
    for (const src of SKILL_ICON_PRELOAD_LIST) {
      const img = new Image();
      img.src = src;
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setTrailHpPct(hpPct), 240);
    return () => window.clearTimeout(t);
  }, [hpPct]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen]);

  const applyKnobTransform = useCallback((dx: number, dy: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0)`;
    }
  }, []);

  const updateStickFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = joystickRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const maxRadius = Math.max(24, rect.width * 0.285);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      applyKnobTransform(dx, dy);
      onJoystickMove(dx / maxRadius, dy / maxRadius);
    },
    [applyKnobTransform, onJoystickMove],
  );

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    activePointerId.current = e.pointerId;
    setJoystickActive(true);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== activePointerId.current) return;
    e.stopPropagation();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== activePointerId.current) return;
    e.stopPropagation();
    activePointerId.current = null;
    setJoystickActive(false);
    applyKnobTransform(0, 0);
    onJoystickMove(0, 0);
  };

  const cycleZoomStep = () => {
    const z = hud.zoomMultiplier;
    if (z < 0.8) onSetZoom(1.0);
    else if (z < 1.7) onSetZoom(2.0);
    else if (z < 2.8) onSetZoom(3.0);
    else if (z < 4.5) onSetZoom(5.0);
    else onSetZoom(0.6);
  };

  const isBow = hud.weaponMode === 'bow';
  const isDivine = hud.isTransformed || hud.isTransforming;
  const isCriticalHp = hpPct <= 28;
  const skillSlots: SkillSlot[] = [1, 2, 3, 4];

  return (
    <div
      className="hud-safe-pad pointer-events-none fixed inset-0 z-10 flex flex-col justify-between"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Floating Combat Damage Numbers */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {hud.damagePopups.map((p) => (
          <span
            key={p.id}
            className={`dmg-popup font-display absolute font-extrabold tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
              p.isPlayerHurt
                ? 'text-sm text-rose-400 sm:text-base'
                : p.isCrit
                  ? 'text-base text-amber-300 sm:text-xl'
                  : 'text-xs text-amber-50 sm:text-sm'
            }`}
            style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}
          >
            {p.isCrit && !p.isPlayerHurt ? `CRIT -${p.amount}!` : `-${p.amount}`}
          </span>
        ))}
      </div>

      {/* Subtle Crimson Damage Vignette */}
      {(hud.hurtFlash > 0.02 || hud.isDead) && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 transition-opacity duration-300"
          style={{
            opacity: hud.isDead ? 0.62 : hud.hurtFlash * 0.45,
            boxShadow: 'inset 0 0 110px 32px rgba(153, 27, 27, 0.92)',
          }}
        />
      )}

      {/* Immediate Landscape Fullscreen Entry Prompt */}
      {entryPromptOpen && !isFullscreen && !hud.isDead && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="entry-heading"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <OrnateModalFrame
            title="AETHERKNIGHT"
            headingId="entry-heading"
            onClose={onDismissEntryPrompt}
            className="w-[min(92vw,440px)]"
            bodyClassName="text-center"
          >
            <div className="mx-auto mb-1.5 flex h-10 w-10 items-center justify-center">
              <KnightCrestIcon className="h-10 w-8 drop-shadow" divine={isDivine} />
            </div>
            <p className="text-xs font-semibold text-amber-100/90 sm:text-sm">
              แตะเพื่อเข้าสู่โหมดเต็มจอแนวนอนและเริ่มการผจญภัย
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onEnterLandscapeFullscreen}
                className="knight-btn inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-amber-200/85 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 px-5 py-2 text-xs font-extrabold text-stone-950 shadow-lg sm:text-sm"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                <span>เข้าเล่นเต็มจอแนวนอน</span>
              </button>
              <button
                type="button"
                onClick={onDismissEntryPrompt}
                className="knight-btn inline-flex min-h-[40px] items-center justify-center whitespace-nowrap rounded-lg border border-amber-500/40 bg-black/45 px-4 py-2 text-xs font-semibold text-amber-200 hover:border-amber-300"
              >
                เล่นต่อเลย
              </button>
            </div>
          </OrnateModalFrame>
        </div>
      )}

      {/* Fallen Knight Respawn Overlay */}
      {hud.isDead && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="respawn-heading"
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-3"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className={`transition-all duration-300 ${
              hud.canRespawn ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
            }`}
          >
            <OrnateModalFrame
              title="FALLEN · สิ้นพลัง"
              headingId="respawn-heading"
              className="w-[min(92vw,420px)]"
              bodyClassName="text-center"
            >
              <div className="mx-auto mb-1.5 flex h-10 w-10 items-center justify-center">
                <KnightCrestIcon className="h-10 w-8 drop-shadow" divine={isDivine} />
              </div>
              <p className="text-xs font-semibold text-amber-100/90 sm:text-sm">
                อัศวินล้มลงในสมรภูมิ — พร้อมฟื้นคืนพลังอีกครั้ง
              </p>
              <button
                type="button"
                onClick={onRespawn}
                className="knight-btn mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-amber-200/80 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 px-6 py-2 text-sm font-extrabold text-stone-950 shadow-lg"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>เกิดใหม่</span>
              </button>
            </OrnateModalFrame>
          </div>
        </div>
      )}

      {/* Settings Backdrop & Centered Ornate Modal */}
      {settingsOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-2 sm:p-4"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              setSettingsOpen(false);
            }
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="settings-heading" className="w-[min(95vw,540px)]">
            <OrnateModalFrame
              title="ตั้งค่าเกม"
              headingId="settings-heading"
              onClose={() => setSettingsOpen(false)}
              className="w-full"
            >
              <div className="grid grid-cols-1 gap-3 landscape:grid-cols-2 sm:grid-cols-2">
                {/* Left Column: Camera, Quick Toggles & Quality */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-200">มุมกล้อง (ซูม ×5)</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onZoomStep(-0.5)}
                        aria-label="ซูมเข้า"
                        className="knight-btn flex h-8 w-8 items-center justify-center rounded border border-amber-500/35 bg-black/45 text-amber-200 hover:border-amber-300"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={cycleZoomStep}
                        aria-label="ระดับซูม"
                        className="knight-btn flex h-8 min-w-[3rem] items-center justify-center rounded border border-amber-500/45 bg-black/55 px-2 text-[11px] font-bold text-amber-200 tabular-nums hover:border-amber-300"
                      >
                        <span className="font-display">{hud.zoomMultiplier.toFixed(1)}×</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onZoomStep(0.5)}
                        aria-label="ซูมออก"
                        className="knight-btn flex h-8 w-8 items-center justify-center rounded border border-amber-500/35 bg-black/45 text-amber-200 hover:border-amber-300"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    <button
                      type="button"
                      onClick={() => onAtmosphereChange(atmosphere === 'day' ? 'twilight' : 'day')}
                      className={`knight-btn flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[10px] font-semibold ${
                        atmosphere === 'twilight'
                          ? 'border-sky-300/70 bg-sky-500/20 text-sky-200'
                          : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {atmosphere === 'day' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      <span>{atmosphere === 'day' ? 'กลางวัน' : 'พลบค่ำ'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleArmor}
                      aria-pressed={armorEquipped}
                      className={`knight-btn flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[10px] font-semibold ${
                        armorEquipped
                          ? 'border-amber-300/75 bg-amber-400/20 text-amber-100'
                          : 'border-amber-500/25 bg-black/40 text-stone-400'
                      }`}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>เกราะ</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-pressed={!muted}
                      className={`knight-btn flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[10px] font-semibold ${
                        !muted
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                          : 'border-amber-500/25 bg-black/40 text-stone-400'
                      }`}
                    >
                      {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      <span>{muted ? 'ปิดเสียง' : 'เสียง'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onResetPosition}
                      className="knight-btn flex flex-col items-center justify-center gap-0.5 rounded-md border border-amber-500/35 bg-black/45 py-1.5 text-[10px] font-semibold text-amber-200 hover:border-amber-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>รีเซ็ต</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleFullscreen}
                      className={`knight-btn flex flex-col items-center justify-center gap-0.5 rounded-md border py-1.5 text-[10px] font-semibold ${
                        isFullscreen
                          ? 'border-amber-300/75 bg-amber-400/20 text-amber-100'
                          : 'border-amber-500/35 bg-black/45 text-amber-200'
                      }`}
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      <span>เต็มจอ</span>
                    </button>
                  </div>

                  {/* Quality (Effects & Grass) */}
                  <div className="border-t border-amber-500/25 pt-2">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-amber-200">คุณภาพของเกม</span>
                      <span className="text-[10px] text-amber-200/70">ต่ำปิดหญ้า · เอฟเฟค</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {QUALITY_OPTIONS.map((opt) => {
                        const active = settings.quality === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onSettingsChange({ ...settings, quality: opt.id })}
                            aria-pressed={active}
                            className={`knight-btn rounded-md border py-1.5 text-xs font-bold ${
                              active
                                ? 'border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-stone-950 shadow'
                                : 'border-amber-500/35 bg-black/45 text-amber-200/85 hover:border-amber-300/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Column: Target FPS + Performance Toggles */}
                <div className="space-y-2.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-amber-200">เฟรมเรทของเกม</span>
                      <span className="font-display text-[10px] font-bold text-amber-300 tabular-nums">
                        {settings.targetFps} FPS
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {FPS_OPTIONS.map((fps) => {
                        const active = settings.targetFps === fps;
                        return (
                          <button
                            key={fps}
                            type="button"
                            onClick={() => onSettingsChange({ ...settings, targetFps: fps })}
                            aria-pressed={active}
                            className={`font-display knight-btn rounded-md border py-1 text-xs font-bold tabular-nums ${
                              active
                                ? 'border-sky-200 bg-gradient-to-b from-sky-300 via-cyan-400 to-sky-600 text-stone-950 shadow'
                                : 'border-amber-500/35 bg-black/45 text-amber-200/85 hover:border-sky-300/70'
                            }`}
                          >
                            {fps}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-amber-500/25 pt-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!settings.hdrEnabled}
                      onClick={() => onSettingsChange({ ...settings, hdrEnabled: !settings.hdrEnabled })}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-black/40 px-2.5 py-1.5 text-left hover:border-amber-400/60"
                    >
                      <div>
                        <div className="text-xs font-bold text-amber-100">ปิด HDR</div>
                        <div className="text-[10px] text-amber-200/70">ลดภาระแสง Bloom</div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                          !settings.hdrEnabled
                            ? 'border-emerald-300 bg-emerald-500/80'
                            : 'border-amber-500/40 bg-stone-800'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                            !settings.hdrEnabled ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.freezeScenery}
                      onClick={() => onSettingsChange({ ...settings, freezeScenery: !settings.freezeScenery })}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-black/40 px-2.5 py-1.5 text-left hover:border-amber-400/60"
                    >
                      <div>
                        <div className="text-xs font-bold text-amber-100">ปิดการเคลื่อนไหวของฉาก</div>
                        <div className="text-[10px] text-amber-200/70">หยุดหญ้า ต้นไม้ เมฆ</div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                          settings.freezeScenery
                            ? 'border-emerald-300 bg-emerald-500/80'
                            : 'border-amber-500/40 bg-stone-800'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                            settings.freezeScenery ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </OrnateModalFrame>
          </div>
        </div>
      )}

      {/* TOP BAR (Adapts seamlessly between Portrait 2-row and Landscape 1-row!) */}
      <div className="relative z-30 flex w-full flex-wrap items-start justify-between gap-x-2 gap-y-1">
        {/* Top-Left: Compact Ornate Knight Status Frame */}
        <div
          className={`pointer-events-auto relative order-1 shrink-0 select-none ${
            isDivine ? 'drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]' : 'drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]'
          } portrait:w-[min(45vw,166px)] landscape:w-[clamp(138px,17vw,216px)]`}
        >
          <div className="relative aspect-[726/387] w-full">
            <img
              src="/ui/player-frame.webp"
              alt=""
              draggable={false}
              className="pointer-events-none block h-full w-full select-none object-contain"
            />

            {/* Level Crest Badge (Bottom-Left Shield) */}
            <div className="pointer-events-none absolute left-[4.1%] top-[65.5%] flex h-[19%] w-[12.2%] items-center justify-center">
              <span className="font-display text-[clamp(6.5px,0.82vw,9.5px)] font-extrabold leading-none text-amber-50 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                Lv.{hud.playerLevel}
              </span>
            </div>

            {/* Royal Banner Title */}
            <div className="pointer-events-none absolute left-[53.2%] top-[12%] flex h-[20%] w-[28.5%] items-center justify-center">
              <span
                className={`font-display text-[clamp(7px,0.88vw,10.5px)] font-extrabold tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                  isDivine ? 'text-sky-200' : 'text-amber-100'
                }`}
              >
                {isDivine ? 'SERAPH' : 'KNIGHT'}
              </span>
            </div>

            {/* HP Bar Track (Ruby Heart Row) */}
            <div className="pointer-events-none absolute left-[49.6%] top-[46.1%] h-[6.3%] w-[41.3%] overflow-hidden rounded-[2px]">
              <div
                className="absolute inset-y-0 left-0 w-full origin-left bg-amber-300/80 transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${trailHpPct / 100})` }}
              />
              <div
                className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
                style={{
                  transform: `scaleX(${hpPct / 100})`,
                  background: isCriticalHp
                    ? 'linear-gradient(180deg, #fb7185 0%, #dc2626 55%, #7f1d1d 100%)'
                    : isDivine
                      ? 'linear-gradient(180deg, #7dd3fc 0%, #0284c7 55%, #0c4a6e 100%)'
                      : 'linear-gradient(180deg, #ef4444 0%, #b91c1c 58%, #6b1111 100%)',
                }}
              />
              <span className="absolute inset-0 flex items-center justify-center text-[clamp(6px,0.72vw,8.5px)] font-extrabold leading-none text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                {hud.playerHp}/{hud.playerMaxHp}
              </span>
            </div>

            {/* EXP Bar Track (Sapphire Gem Row) */}
            <div className="pointer-events-none absolute left-[49.6%] top-[59.0%] h-[6.3%] w-[41.3%] overflow-hidden rounded-[2px]">
              <div
                className="relative h-full w-full origin-left transition-transform duration-200 ease-out"
                style={{
                  transform: `scaleX(${expPct / 100})`,
                  background: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 55%, #1e3a8a 100%)',
                }}
              />
              <span className="absolute inset-0 flex items-center justify-center text-[clamp(5.5px,0.68vw,8px)] font-bold leading-none text-sky-50 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                {hud.playerExp}/{hud.playerExpToNext}
              </span>
            </div>

            {/* 4 Mini Stat Slots: ATK / DEF / Kills / Mana Crystals */}
            <div
              title="พลังโจมตี (ATK)"
              className="pointer-events-none absolute left-[46.4%] top-[72.8%] flex h-[11.4%] w-[6.9%] items-center justify-center"
            >
              <span className="text-[clamp(6px,0.7vw,8.5px)] font-extrabold leading-none text-amber-100 tabular-nums">
                {hud.playerAtk}
              </span>
            </div>
            <div
              title="พลังป้องกัน (DEF)"
              className="pointer-events-none absolute left-[59.9%] top-[72.8%] flex h-[11.4%] w-[6.8%] items-center justify-center"
            >
              <span className="text-[clamp(6px,0.7vw,8.5px)] font-extrabold leading-none text-sky-100 tabular-nums">
                {hud.playerDef}
              </span>
            </div>
            <div
              title="สังหารมอนสเตอร์"
              className="pointer-events-none absolute left-[73.1%] top-[72.8%] flex h-[11.4%] w-[6.9%] items-center justify-center"
            >
              <span className="text-[clamp(6px,0.7vw,8.5px)] font-extrabold leading-none text-rose-200 tabular-nums">
                {hud.monstersSlain}
              </span>
            </div>
            <div
              title="คริสตัลมานา"
              className="pointer-events-none absolute left-[86.6%] top-[72.8%] flex h-[11.4%] w-[6.9%] items-center justify-center"
            >
              <span className="text-[clamp(6px,0.7vw,8.5px)] font-extrabold leading-none text-cyan-200 tabular-nums">
                {hud.manaHits}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Center / Row-2 Portrait: Ornate Demon Boss Frame + Level-Up Flash */}
        <div className="flex flex-col items-center gap-1 portrait:order-3 portrait:basis-full landscape:order-2 landscape:flex-1 landscape:items-end landscape:pr-3">
          <div className="pointer-events-auto relative select-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.78)] portrait:w-[min(64vw,244px)] landscape:w-[clamp(190px,24vw,320px)]">
            <div className="relative aspect-[670/197] w-full">
              <img
                src="/ui/boss-frame.webp"
                alt=""
                draggable={false}
                className="pointer-events-none block h-full w-full select-none object-contain"
              />

              {/* Boss HP Fill */}
              <div className="pointer-events-none absolute left-[25.5%] top-[24.8%] h-[35%] w-[64.5%] overflow-hidden rounded-r-md">
                <div
                  className="h-full w-full origin-left transition-transform duration-150 ease-out"
                  style={{
                    transform: `scaleX(${hud.boss.alive ? bossHpPct / 100 : 0})`,
                    background: 'linear-gradient(180deg, #f87171 0%, #dc2626 48%, #7f1d1d 100%)',
                  }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[clamp(8px,1vw,11px)] font-extrabold leading-none text-amber-50 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
                  {hud.boss.alive ? `${hud.boss.hp}/${hud.boss.maxHp}` : 'DEFEATED'}
                </span>
              </div>

              {/* Boss Parchment Scroll Label */}
              <div className="pointer-events-none absolute left-[25.5%] top-[64%] flex h-[23%] w-[44.5%] items-center justify-center px-1">
                <span className="font-display truncate text-[clamp(7.5px,0.95vw,11px)] font-extrabold tracking-tight text-stone-900 tabular-nums">
                  {hud.boss.alive
                    ? `BOSS Lv.${hud.boss.level} · ${hud.boss.distanceM}m`
                    : `BOSS Lv.10 · ${formatCountdown(hud.boss.nextSpawnSec)}`}
                </span>
              </div>
            </div>
          </div>

          {hud.levelUpFlash && (
            <OrnateModalFrame
              title={`LEVEL UP · Lv.${hud.playerLevel}`}
              className="pointer-events-none w-[min(78vw,300px)]"
              bodyClassName="py-1 text-center"
            >
              <span className="font-display text-[11px] font-bold tracking-wide text-amber-200 tabular-nums">
                ATK {hud.playerAtk} · DEF {hud.playerDef} · HP {hud.playerMaxHp}
              </span>
            </OrnateModalFrame>
          )}
        </div>

        {/* Top-Right: Ornate Brass Gear Settings Button */}
        <div
          className="pointer-events-auto relative order-2 shrink-0 landscape:order-3"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              setSettingsOpen((prev) => !prev);
            }}
            aria-label="ตั้งค่าเกม"
            aria-expanded={settingsOpen}
            className="tactile-hud-btn relative flex h-11 w-11 items-center justify-center rounded-full p-1 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)] landscape:h-10 landscape:w-10 landscape:sm:h-12 landscape:sm:w-12"
          >
            <img
              src="/ui/gear-btn.webp"
              alt=""
              draggable={false}
              className={`h-full w-full select-none object-contain transition-transform duration-300 ${
                settingsOpen ? 'rotate-90 brightness-125' : 'hover:brightness-110'
              }`}
            />
          </button>
        </div>
      </div>

      {/* BOTTOM HUD (Portrait & Landscape Unified Reference Layout — Zero Overlap!) */}
      <div className="relative z-20 flex w-full items-end justify-between gap-2">
        {/* Bottom-Left: Ornate Astrolabe Compass Joystick */}
        <div className="pointer-events-auto flex shrink-0 items-end pb-0.5">
          <div
            ref={joystickRef}
            onPointerDown={handleJoystickDown}
            onPointerMove={handleJoystickMove}
            onPointerUp={handleJoystickUp}
            onPointerCancel={handleJoystickUp}
            role="slider"
            aria-label="จอยสติ๊ก"
            aria-valuenow={joystickActive ? 1 : 0}
            className={`relative aspect-[380/375] touch-none select-none drop-shadow-[0_8px_18px_rgba(0,0,0,0.85)] portrait:w-[104px] portrait:min-[400px]:w-[116px] landscape:w-[clamp(94px,13.8vw,148px)] ${
              isDivine ? 'drop-shadow-[0_0_16px_rgba(56,189,248,0.45)]' : ''
            }`}
          >
            <img
              src="/ui/joystick-base.webp"
              alt=""
              draggable={false}
              className="pointer-events-none block h-full w-full select-none object-contain"
            />
            <img
              ref={knobRef}
              src="/ui/joystick-knob.webp"
              alt=""
              draggable={false}
              className={`pointer-events-none absolute left-1/2 top-1/2 w-[40.5%] select-none object-contain will-change-transform ${
                joystickActive
                  ? 'brightness-115 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)]'
                  : 'transition-transform duration-150 ease-out drop-shadow-[0_3px_6px_rgba(0,0,0,0.8)]'
              }`}
              style={{ transform: 'translate3d(-50%, -50%, 0)' }}
            />
          </div>
        </div>

        {/* Bottom-Right: Scroll Tabs + 4-Slot Gothic Skill Rack + Slide / Jump / Attack Shield */}
        <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-1 landscape:gap-1.5">
          {/* Row 1: Parchment Scroll Tabs (แปลงร่าง R | ดาบโล่/ดาบคู่ | ธนู/ธนูเทพ) */}
          <div className="flex items-center gap-1 landscape:gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setTransformPressed(true);
                onToggleTransform();
              }}
              onPointerUp={() => setTransformPressed(false)}
              onPointerLeave={() => setTransformPressed(false)}
              onPointerCancel={() => setTransformPressed(false)}
              aria-pressed={hud.isTransformed}
              aria-label="แปลงร่าง"
              className={`tactile-hud-btn relative flex h-7 items-center justify-center whitespace-nowrap px-3 text-[10.5px] font-extrabold text-stone-950 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)] landscape:h-8 landscape:px-3.5 landscape:sm:h-9 landscape:sm:text-xs ${
                isDivine
                  ? 'brightness-110 drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                  : 'hover:brightness-105'
              }`}
              style={{ transform: transformPressed ? 'scale(0.92)' : 'scale(1)' }}
            >
              <img
                src="/ui/scroll-tab.webp"
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
              />
              <span className="relative z-10 flex items-center gap-1">
                <Sparkles className={`h-3 w-3 ${isDivine ? 'text-sky-700' : 'text-amber-800'}`} aria-hidden="true" />
                <span>{hud.isTransformed ? 'คืนร่าง' : 'แปลงร่าง'}</span>
                <span className="font-display rounded bg-stone-900/15 px-1 text-[9px] font-bold">R</span>
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onWeaponModeChange('sword');
              }}
              aria-pressed={!isBow}
              aria-label="ดาบ"
              className={`tactile-hud-btn relative flex h-7 items-center justify-center whitespace-nowrap px-2.5 text-[10.5px] font-extrabold drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)] landscape:h-8 landscape:px-3 landscape:sm:h-9 landscape:sm:text-xs ${
                !isBow
                  ? 'text-stone-950 brightness-110 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                  : 'text-stone-800/80 opacity-80 brightness-90 hover:opacity-100'
              }`}
            >
              <img
                src="/ui/scroll-tab.webp"
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
              />
              <span className="relative z-10 flex items-center gap-1">
                <Swords className="h-3 w-3 text-amber-900" aria-hidden="true" />
                <span>{isDivine ? 'ดาบคู่' : 'ดาบโล่'}</span>
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onWeaponModeChange('bow');
              }}
              aria-pressed={isBow}
              aria-label="ธนู"
              className={`tactile-hud-btn relative flex h-7 items-center justify-center whitespace-nowrap px-2.5 text-[10.5px] font-extrabold drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)] landscape:h-8 landscape:px-3 landscape:sm:h-9 landscape:sm:text-xs ${
                isBow
                  ? 'text-stone-950 brightness-110 drop-shadow-[0_0_8px_rgba(45,212,191,0.75)]'
                  : 'text-stone-800/80 opacity-80 brightness-90 hover:opacity-100'
              }`}
            >
              <img
                src="/ui/scroll-tab.webp"
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
              />
              <span className="relative z-10 flex items-center gap-1">
                <BowIcon className="h-3 w-3 text-teal-900" />
                <span>{isDivine ? 'ธนูเทพ' : 'ธนู'}</span>
              </span>
            </button>
          </div>

          {/* Row 2: 4-Slot Ornate Gothic Skill Rack */}
          <div
            className={`relative aspect-[692/204] select-none portrait:w-[208px] portrait:min-[400px]:w-[228px] landscape:w-[clamp(195px,26.5vw,316px)] ${
              isDivine
                ? 'drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                : 'drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]'
            }`}
          >
            <img
              src="/ui/skills-rack.webp"
              alt=""
              draggable={false}
              className="pointer-events-none block h-full w-full select-none object-contain"
            />

            {skillSlots.map((slot) => {
              const cd = hud.skillCooldowns[slot - 1] ?? 0;
              const maxCd = Math.max(0.1, hud.skillMaxCooldowns[slot - 1] ?? 1);
              const onCd = cd > 0.05;
              const cdRatio = Math.min(1, Math.max(0, cd / maxCd));
              const isPressed = pressedSkill === slot;

              return (
                <button
                  key={slot}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPressedSkill(slot);
                    onSkillTrigger(slot);
                  }}
                  onPointerUp={() => setPressedSkill(null)}
                  onPointerLeave={() => setPressedSkill(null)}
                  onPointerCancel={() => setPressedSkill(null)}
                  aria-label={`Skill ${slot}`}
                  className="tactile-hud-btn absolute top-[22%] h-[59%] w-[15%] rounded-[2px] focus-visible:outline-2 focus-visible:outline-amber-300"
                  style={{
                    left: SKILL_SLOT_LEFT_PCT[slot],
                    transform: isPressed ? 'scale(0.88)' : 'scale(1)',
                  }}
                >
                  {/* Expanded touch hitbox so fast multi-finger taps never miss */}
                  <span aria-hidden="true" className="absolute -inset-1.5" />

                  {/* Inner Skill Painting + Cooldown Wipe */}
                  <span className="pointer-events-none relative block h-full w-full overflow-hidden rounded-[2px]">
                    <img
                      src={`/ui/skills/${hud.skillKit}_${slot}.webp`}
                      alt=""
                      draggable={false}
                      className={`block h-full w-full select-none object-cover transition-[filter] duration-150 ${
                        onCd ? 'brightness-40 saturate-50' : 'brightness-105'
                      }`}
                    />
                    {onCd && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 origin-bottom bg-black/65"
                          style={{ transform: `scaleY(${cdRatio})` }}
                        />
                        <span className="font-display absolute inset-0 z-10 flex items-center justify-center text-[clamp(10px,1.35vw,14px)] font-extrabold tabular-nums text-sky-100 drop-shadow-[0_1px_3px_rgba(0,0,0,1)]">
                          {cd.toFixed(1)}
                        </span>
                      </>
                    )}
                  </span>

                  {/* Slot Key Number */}
                  <span
                    aria-hidden="true"
                    className={`font-display pointer-events-none absolute -bottom-1 -right-1 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[8px] font-bold leading-none landscape:sm:h-4 landscape:sm:w-4 landscape:sm:text-[9px] ${
                      isDivine
                        ? 'border-sky-200 bg-sky-950 text-sky-200'
                        : 'border-amber-300 bg-stone-950 text-amber-200'
                    }`}
                  >
                    {slot}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Row 3: Slide Boot | Jump Winged Boot | Crossed-Swords Shield Attack */}
          <div className="flex items-end gap-1.5 landscape:gap-2">
            {/* Slide */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSlidePressed(true);
                onSlide();
              }}
              onPointerUp={() => setSlidePressed(false)}
              onPointerLeave={() => setSlidePressed(false)}
              onPointerCancel={() => setSlidePressed(false)}
              aria-label="สไลด์"
              className={`tactile-hud-btn relative aspect-[167/169] w-12 shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] landscape:w-[clamp(44px,5.6vw,64px)] ${
                hud.isSliding ? 'brightness-125 drop-shadow-[0_0_12px_rgba(52,211,153,0.7)]' : ''
              }`}
              style={{ transform: slidePressed ? 'scale(0.89)' : 'scale(1)' }}
            >
              <img
                src="/ui/btn-slide.webp"
                alt=""
                draggable={false}
                className="pointer-events-none block h-full w-full select-none object-contain"
              />
              <span
                aria-hidden="true"
                className="font-display pointer-events-none absolute -bottom-0.5 right-0 rounded-full border border-amber-300/80 bg-stone-950/95 px-1 text-[8px] font-extrabold text-amber-200"
              >
                C
              </span>
            </button>

            {/* Jump */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setJumpPressed(true);
                onJump();
              }}
              onPointerUp={() => setJumpPressed(false)}
              onPointerLeave={() => setJumpPressed(false)}
              onPointerCancel={() => setJumpPressed(false)}
              aria-label="กระโดด"
              className={`tactile-hud-btn relative aspect-square w-12 shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] landscape:w-[clamp(44px,5.6vw,64px)] ${
                hud.isAirborne || hud.isPlunging
                  ? 'brightness-125 drop-shadow-[0_0_12px_rgba(103,232,249,0.75)]'
                  : ''
              }`}
              style={{ transform: jumpPressed ? 'scale(0.89)' : 'scale(1)' }}
            >
              <img
                src="/ui/btn-jump.webp"
                alt=""
                draggable={false}
                className="pointer-events-none block h-full w-full select-none object-contain"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-amber-300/75 bg-stone-950/95 px-1 text-[7.5px] font-bold text-amber-100"
              >
                กระโดด
              </span>
            </button>

            {/* Primary Attack Medallion */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setAttackPressed(true);
                onPunch();
              }}
              onPointerUp={() => setAttackPressed(false)}
              onPointerLeave={() => setAttackPressed(false)}
              onPointerCancel={() => setAttackPressed(false)}
              aria-label={isBow ? 'ยิง' : armorEquipped || isDivine ? 'ฟัน' : 'ต่อย'}
              className={`tactile-hud-btn relative aspect-[257/245] w-[68px] shrink-0 drop-shadow-[0_8px_16px_rgba(0,0,0,0.88)] landscape:w-[clamp(62px,8.2vw,96px)] ${
                isDivine
                  ? 'drop-shadow-[0_0_16px_rgba(56,189,248,0.8)]'
                  : hud.isPlunging
                    ? 'drop-shadow-[0_0_14px_rgba(103,232,249,0.8)]'
                    : ''
              }`}
              style={{ transform: attackPressed ? 'scale(0.90)' : 'scale(1)' }}
            >
              <img
                src="/ui/btn-attack.webp"
                alt=""
                draggable={false}
                className="pointer-events-none block h-full w-full select-none object-contain"
              />

              {/* Swap center medallion crest cleanly when Bow is equipped */}
              {isBow && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 flex h-[48%] w-[48%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-teal-300/75 bg-radial from-teal-950 via-stone-950 to-stone-950 shadow-inner"
                >
                  <BowIcon className="h-[62%] w-[62%] text-teal-200 drop-shadow-[0_0_6px_rgba(45,212,191,0.75)]" />
                </span>
              )}

              {/* Combo Step Diamonds (Sword Mode) */}
              {!isBow && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[8%] left-1/2 flex -translate-x-1/2 items-center gap-1"
                >
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 w-1.5 rotate-45 transition-colors duration-150 ${
                        hud.comboStep === step
                          ? isDivine
                            ? 'bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.95)]'
                            : 'bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.95)]'
                          : 'bg-amber-200/25'
                      }`}
                    />
                  ))}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
