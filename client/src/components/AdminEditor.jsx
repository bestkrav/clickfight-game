import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  Plus,
  Trash2,
  Upload,
  X,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Check,
} from 'lucide-react';
import { api } from '../api.js';
import { isVideoAsset, BrandLogo } from './BrandingMedia.jsx';
import {
  DEFAULT_VIDEO_DISPLAY,
  getVideoDisplayStyle,
  saveLocalVideoDisplay,
} from '../videoDisplay.js';

function makeEmptyScene(index) {
  return {
    id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: `סצנה ${index + 1}`,
    mainVideo: '',
    timerDuration: 15,
    mode: 'direct_failure', // 'direct_failure' (Mode A) | 'short_long' (Mode B)
    choice1Label: 'אפשרות 1',
    choice2Label: 'אפשרות 2',
    correctChoice: 1,
    failureVideo: '',
    choice1Video: '',
    choice2Video: '',
  };
}

function CleanMediaSlot({
  label,
  value,
  onChange,
  onDurationLoaded,
  accept = 'video/*',
  previewChecker = false,
  objectFit = 'cover',
  testId,
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    setProgress(0);
    try {
      const res = await api.uploadVideo(file, setProgress);
      onChange(res.url);
    } catch (err) {
      setError(err.message || 'שגיאה בהעלאה');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const isVid = isVideoAsset(value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-white/75">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="הסר"
            className="text-white/40 hover:text-rose-400 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {value ? (
        <div className="group relative aspect-video w-full rounded-xl overflow-hidden bg-black/60">
          <div className={`w-full h-full flex items-center justify-center ${previewChecker ? 'alpha-checker p-3' : ''}`}>
            {isVid ? (
              <video
                key={value}
                src={value}
                controls={!previewChecker}
                autoPlay={previewChecker}
                loop={previewChecker}
                muted={previewChecker}
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    onDurationLoaded?.(dur);
                  }
                }}
                className={`w-full h-full ${objectFit === 'contain' ? 'object-contain' : 'object-cover'}`}
              />
            ) : (
              <img
                src={value}
                alt={label}
                className={`w-full h-full ${objectFit === 'contain' ? 'object-contain' : 'object-cover'}`}
              />
            )}
          </div>

          <label className="cursor-pointer absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/70 hover:bg-black/90 text-[11px] font-bold text-white backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity">
            החלף
            <input type="file" accept={accept} onChange={handleFile} data-testid={testId} className="hidden" />
          </label>
        </div>
      ) : (
        <label className="cursor-pointer aspect-video w-full rounded-xl bg-white/[0.03] hover:bg-white/[0.06] ring-1 ring-inset ring-white/10 hover:ring-white/25 flex flex-col items-center justify-center gap-2 transition-all">
          <Upload className="w-5 h-5 text-white/45" />
          <span className="text-xs font-medium text-white/55">
            {uploading ? `${progress}%` : 'העלאת קובץ'}
          </span>
          <input
            type="file"
            accept={accept}
            onChange={handleFile}
            disabled={uploading}
            data-testid={testId}
            className="hidden"
          />
        </label>
      )}

      {uploading && (
        <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-white transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <div className="text-xs text-rose-400">{error}</div>}
    </div>
  );
}

function TimelineNode({ label, videoUrl, active, onClick, dots = [], testId }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={`group shrink-0 w-40 sm:w-44 text-right focus:outline-none transition-transform duration-300 hover:scale-105 ${
        active ? 'scale-[1.04]' : 'opacity-80 hover:opacity-100'
      }`}
    >
      <div
        className={`relative aspect-video w-full rounded-xl overflow-hidden bg-white/[0.05] transition-all ${
          active
            ? 'ring-2 ring-white shadow-[0_12px_36px_rgba(255,255,255,0.14)]'
            : 'ring-1 ring-white/10 group-hover:ring-white/30'
        }`}
      >
        {videoUrl ? (
          <video
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-white/[0.06] to-transparent" />
        )}
        {dots.length > 0 && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-black/60 backdrop-blur-md px-1.5 py-1 rounded-full">
            {dots.map((color, i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
            ))}
          </div>
        )}
      </div>
      <div
        className={`mt-2 px-0.5 text-xs font-bold truncate transition-colors ${
          active ? 'text-white' : 'text-white/60 group-hover:text-white/90'
        }`}
      >
        {label}
      </div>
    </button>
  );
}

export default function AdminEditor({
  stories,
  settings,
  onClose,
  onStoriesChanged,
  onSettingsChanged,
}) {
  const [activeTab, setActiveTab] = useState('stories'); // 'stories' | 'branding'
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [activeNode, setActiveNode] = useState('prologue');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [videoDurations, setVideoDurations] = useState({});

  const recordVideoDuration = (url, dur) => {
    if (!url || !Number.isFinite(dur) || dur <= 0) return;
    setVideoDurations((prev) =>
      prev[url] && Math.abs(prev[url] - dur) < 0.01 ? prev : { ...prev, [url]: dur }
    );
  };

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const openStoryForEdit = (story) => {
    setIsNew(false);
    setSelectedId(story.id);
    setDraft(JSON.parse(JSON.stringify(story)));
    setActiveNode('prologue');
  };

  const handleCreateNewStory = () => {
    setActiveTab('stories');
    setIsNew(true);
    setSelectedId(null);
    setDraft({
      title: 'סיפור חדש',
      defaultVoteDuration: 15,
      prologueVideoUrl: '',
      winnerVideoUrl: '',
      finalVictoryVideo: '',
      scenes: [makeEmptyScene(0)],
    });
    setActiveNode('prologue');
  };

  const handleSaveStory = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      let saved;
      if (isNew || !draft.id) {
        saved = await api.createStory(draft);
        setIsNew(false);
        setSelectedId(saved.id);
      } else {
        saved = await api.updateStory(draft.id, draft);
      }
      const latest = await api.getStories();
      onStoriesChanged(latest);
      setDraft(JSON.parse(JSON.stringify(saved)));
      showToast('נשמר');
    } catch (err) {
      showToast(err.message || 'שגיאה');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStory = async () => {
    if (!draft?.id || isNew) return;
    if (stories.length <= 1) {
      showToast('חייב להישאר לפחות סיפור אחד');
      return;
    }
    try {
      await api.deleteStory(draft.id);
      const latest = await api.getStories();
      onStoriesChanged(latest);
      setDraft(null);
      setSelectedId(null);
      showToast('נמחק');
    } catch (err) {
      showToast(err.message || 'שגיאה');
    }
  };

  const persistSettingsPatch = async (patch, message = 'נשמר') => {
    const nextPayload = { ...settingsDraft, ...patch };
    setSettingsDraft(nextPayload);
    saveLocalVideoDisplay(nextPayload);
    setSavingSettings(true);
    try {
      const updated = await api.updateSettings(nextPayload);
      onSettingsChanged(updated);
      showToast(message);
    } catch (err) {
      showToast(err.message || 'שגיאה');
    } finally {
      setSavingSettings(false);
    }
  };

  const updateDisplayField = (patch) => {
    const next = { ...settingsDraft, ...patch };
    setSettingsDraft(next);
    saveLocalVideoDisplay(next);
    onSettingsChanged(next);
  };

  const previewSampleVideo =
    stories[0]?.scenes?.[0]?.mainVideo ||
    stories[0]?.prologueVideoUrl ||
    '/uploads/demo/s1-action.mp4';

  const updateScene = (idx, updater) => {
    setDraft((prev) => {
      const scenes = [...(prev.scenes || [])];
      scenes[idx] = typeof updater === 'function' ? updater(scenes[idx]) : updater;
      return { ...prev, scenes };
    });
  };

  const addScene = () => {
    if (!draft) return;
    const nextIndex = (draft.scenes || []).length;
    setDraft((prev) => ({
      ...prev,
      scenes: [...(prev.scenes || []), makeEmptyScene(nextIndex)],
    }));
    setActiveNode({ type: 'scene', index: nextIndex });
  };

  const removeScene = (idx) => {
    setDraft((prev) => ({
      ...prev,
      scenes: (prev.scenes || []).filter((_, i) => i !== idx),
    }));
    setActiveNode('prologue');
  };

  const moveScene = (idx, dir) => {
    const target = idx + dir;
    if (!draft || target < 0 || target >= (draft.scenes || []).length) return;
    setDraft((prev) => {
      const scenes = [...(prev.scenes || [])];
      [scenes[idx], scenes[target]] = [scenes[target], scenes[idx]];
      return { ...prev, scenes };
    });
    setActiveNode({ type: 'scene', index: target });
  };

  const selectedSceneIdx =
    typeof activeNode === 'object' && activeNode?.type === 'scene' ? activeNode.index : -1;
  const selectedScene =
    selectedSceneIdx >= 0 && draft?.scenes?.[selectedSceneIdx]
      ? draft.scenes[selectedSceneIdx]
      : null;

  const sceneMode = selectedScene?.mode === 'short_long' ? 'short_long' : 'direct_failure';
  const correctChoice = Number(selectedScene?.correctChoice) === 2 ? 2 : 1;
  const wrongChoice = correctChoice === 1 ? 2 : 1;

  return (
    <div
      data-testid="screen-admin"
      className="min-h-screen studio-canvas-bg text-white flex flex-col"
    >
      {/* Clean Minimal Header */}
      <header className="sticky top-0 z-30 h-16 px-6 sm:px-10 flex items-center justify-between bg-[#120b2e]/80 backdrop-blur-2xl border-b border-[#c084fc]/15">
        <button
          type="button"
          onClick={onClose}
          aria-label="חזרה"
          data-testid="admin-back-btn"
          className="w-10 h-10 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
        </button>

        <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.05]">
          <button
            type="button"
            onClick={() => setActiveTab('stories')}
            data-testid="admin-stories-tab"
            className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'stories'
                ? 'bg-white text-[#06070C]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            סיפורים
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('branding')}
            data-testid="admin-branding-tab"
            className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'branding'
                ? 'bg-white text-[#06070C]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            מיתוג במה
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('display')}
            data-testid="admin-display-tab"
            className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all ${
              activeTab === 'display'
                ? 'bg-white text-[#06070C]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            גודל ומיקום וידאו
          </button>
        </div>

        <div className="flex items-center gap-3 min-w-[80px] justify-end">
          {toast && (
            <span className="text-xs font-semibold text-emerald-400 animate-fade-in">
              {toast}
            </span>
          )}

          {activeTab === 'stories' && draft && (
            <button
              type="button"
              onClick={handleSaveStory}
              disabled={saving}
              data-testid="admin-save-story-btn"
              className="px-5 py-2 rounded-full bg-white hover:bg-white/90 text-[#06070C] text-xs sm:text-sm font-bold transition-all disabled:opacity-50"
            >
              {saving ? '...' : 'שמור'}
            </button>
          )}

          {(activeTab === 'branding' || activeTab === 'display') && (
            <button
              type="button"
              onClick={() => persistSettingsPatch({})}
              disabled={savingSettings}
              data-testid={
                activeTab === 'display' ? 'admin-save-display-btn' : 'admin-save-branding-btn'
              }
              className="px-5 py-2 rounded-full bg-white hover:bg-white/90 text-[#06070C] text-xs sm:text-sm font-bold transition-all disabled:opacity-50"
            >
              {savingSettings ? '...' : 'שמור'}
            </button>
          )}
        </div>
      </header>

      {/* ===================== TAB 0: VIDEO DISPLAY & SCALE (גודל ומיקום וידאו) ===================== */}
      {activeTab === 'display' ? (
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-10 space-y-8 animate-fade-in">
          {/* Live Split-Screen Black-Background Preview */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/70">
                תצוגה מקדימה (מסך מפוצל על רקע שחור #000000)
              </span>
              <button
                type="button"
                data-testid="display-reset-btn"
                onClick={() => persistSettingsPatch({ ...DEFAULT_VIDEO_DISPLAY }, 'אופס לברירת מחדל')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 text-xs font-bold text-white/80 hover:text-white transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>איפוס לברירת מחדל</span>
              </button>
            </div>

            <div
              dir="ltr"
              className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black ring-1 ring-white/15 flex"
            >
              {/* Left Half Preview (Fight) */}
              <div className="relative w-1/2 h-full bg-black overflow-hidden">
                <video
                  src={previewSampleVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={getVideoDisplayStyle(settingsDraft)}
                  className="w-full h-full"
                />
              </div>
              <div className="w-[1px] bg-white/20 shrink-0" />
              {/* Right Half Preview (Click) */}
              <div className="relative w-1/2 h-full bg-black overflow-hidden">
                <video
                  src={previewSampleVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={getVideoDisplayStyle(settingsDraft)}
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>

          {/* Video Display Sliders & Fit Mode Toggle */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-7">
            {/* Fit Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
              <span className="text-sm font-bold text-white">התאמת מסגרת (Fit Mode)</span>
              <div className="flex items-center p-1 rounded-full bg-white/[0.05] text-xs font-bold">
                <button
                  type="button"
                  data-testid="display-fit-contain"
                  onClick={() => updateDisplayField({ videoFitMode: 'contain' })}
                  className={`px-4 py-1.5 rounded-full transition-all ${
                    settingsDraft.videoFitMode === 'contain'
                      ? 'bg-white text-[#06070C]'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Contain (שמור על פסים שחורים)
                </button>
                <button
                  type="button"
                  data-testid="display-fit-cover"
                  onClick={() => updateDisplayField({ videoFitMode: 'cover' })}
                  className={`px-4 py-1.5 rounded-full transition-all ${
                    (settingsDraft.videoFitMode || 'cover') === 'cover'
                      ? 'bg-white text-[#06070C]'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Cover (מלא מסך)
                </button>
              </div>
            </div>

            {/* Scale Slider (50% - 150%) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-white/85">גודל וידאו (Scale)</span>
                <span
                  data-testid="display-scale-value"
                  dir="ltr"
                  className="tabular-nums font-bold text-white"
                >
                  {Math.round(Number(settingsDraft.videoScale ?? 100))}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={1}
                data-testid="display-slider-scale"
                value={Math.round(Number(settingsDraft.videoScale ?? 100))}
                onChange={(e) => updateDisplayField({ videoScale: Number(e.target.value) })}
                className="w-full accent-white cursor-pointer"
              />
            </div>

            {/* Y & X Offset Sliders (-200px to 200px) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-white/85">מיקום אנכי (Y Offset)</span>
                  <span
                    data-testid="display-y-value"
                    dir="ltr"
                    className="tabular-nums font-bold text-white"
                  >
                    {Math.round(Number(settingsDraft.videoOffsetY ?? 0))}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-200}
                  max={200}
                  step={1}
                  data-testid="display-slider-y"
                  value={Math.round(Number(settingsDraft.videoOffsetY ?? 0))}
                  onChange={(e) => updateDisplayField({ videoOffsetY: Number(e.target.value) })}
                  className="w-full accent-[#22D3EE] cursor-pointer"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-white/85">מיקום אופקי (X Offset)</span>
                  <span
                    data-testid="display-x-value"
                    dir="ltr"
                    className="tabular-nums font-bold text-white"
                  >
                    {Math.round(Number(settingsDraft.videoOffsetX ?? 0))}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-200}
                  max={200}
                  step={1}
                  data-testid="display-slider-x"
                  value={Math.round(Number(settingsDraft.videoOffsetX ?? 0))}
                  onChange={(e) => updateDisplayField({ videoOffsetX: Number(e.target.value) })}
                  className="w-full accent-[#F43F5E] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </main>
      ) : activeTab === 'branding' ? (
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-10 space-y-10 animate-fade-in">
          <div className="relative aspect-[21/9] w-full rounded-2xl overflow-hidden bg-black/50 ring-1 ring-white/10 flex items-center justify-center">
            {settingsDraft.customBackgroundUrl ? (
              <>
                {isVideoAsset(settingsDraft.customBackgroundUrl) ? (
                  <video
                    key={settingsDraft.customBackgroundUrl}
                    src={settingsDraft.customBackgroundUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={settingsDraft.customBackgroundUrl}
                    alt="רקע"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80" />
              </>
            ) : (
              <div className="absolute inset-0 studio-canvas-bg" />
            )}

            <div className="relative z-10 scale-[0.55] sm:scale-[0.7] pointer-events-none">
              <BrandLogo customLogoUrl={settingsDraft.customLogoUrl} size="hero" />
            </div>

            {(settingsDraft.customLogoUrl || settingsDraft.customBackgroundUrl) && (
              <button
                type="button"
                onClick={() =>
                  persistSettingsPatch({ customLogoUrl: '', customBackgroundUrl: '' }, 'אופס')
                }
                title="אפס לברירת מחדל"
                className="absolute top-3 left-3 z-20 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white/75 hover:text-white backdrop-blur-md transition-all"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <CleanMediaSlot
              label="לוגו מונפש / מותאם (MP4, WebM Alpha, GIF, PNG)"
              accept="video/mp4,video/webm,image/gif,image/png,image/webp,image/svg+xml"
              previewChecker={true}
              objectFit="contain"
              testId="branding-logo-input"
              value={settingsDraft.customLogoUrl || ''}
              onChange={(url) => persistSettingsPatch({ customLogoUrl: url })}
            />

            <CleanMediaSlot
              label="רקע למסך הבית והלובי (תמונה או וידאו)"
              accept="image/*,video/mp4,video/webm"
              objectFit="cover"
              testId="branding-bg-input"
              value={settingsDraft.customBackgroundUrl || ''}
              onChange={(url) => persistSettingsPatch({ customBackgroundUrl: url })}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8 pt-2 items-start">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-white/70">מספר טלפון ללובי</label>
              <input
                dir="ltr"
                type="text"
                value={settingsDraft.phoneNumber || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, phoneNumber: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-white/[0.04] ring-1 ring-white/10 focus:ring-white/35 outline-none text-lg font-bold text-white text-center tracking-wider transition-all"
              />
            </div>

            {/* Smart Audio Focus Volume Sliders */}
            <div className="soft-glass rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-white/80">ווליום רקע לקבוצה שבפיגור (Ducking)</span>
                  <span className="tabular-nums font-bold text-white">
                    {Math.round((settingsDraft.duckingVolume ?? 0.35) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  data-testid="admin-slider-ducking"
                  value={Math.round((settingsDraft.duckingVolume ?? 0.35) * 100)}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      duckingVolume: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full accent-white cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#22D3EE]">עוצמת שמע קליק (שמאל)</span>
                    <span className="tabular-nums font-bold text-white">
                      {Math.round((settingsDraft.clickVolume ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    data-testid="admin-slider-click-vol"
                    value={Math.round((settingsDraft.clickVolume ?? 1.0) * 100)}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        clickVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#22D3EE] cursor-pointer"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#c084fc]">עוצמת שמע פייט (ימין)</span>
                    <span className="tabular-nums font-bold text-white">
                      {Math.round((settingsDraft.fightVolume ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    data-testid="admin-slider-fight-vol"
                    value={Math.round((settingsDraft.fightVolume ?? 1.0) * 100)}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        fightVolume: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#c084fc] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        </main>
      ) : !draft ? (
        /* ===================== TAB 2A: STORY LIST ===================== */
        <main className="flex-1 max-w-4xl w-full mx-auto px-6 sm:px-10 py-12 animate-fade-in">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-display font-bold text-white">סיפורים</h2>
            <button
              type="button"
              onClick={handleCreateNewStory}
              aria-label="סיפור חדש"
              data-testid="admin-new-story-btn"
              className="w-10 h-10 rounded-full bg-white text-[#06070C] hover:scale-105 flex items-center justify-center transition-transform"
            >
              <Plus className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </div>

          <div className="divide-y divide-white/[0.07]">
            {stories.map((story) => (
              <button
                key={story.id}
                type="button"
                onClick={() => openStoryForEdit(story)}
                data-testid={`admin-story-item-${story.id}`}
                className="group w-full py-5 px-3 flex items-center justify-between text-right hover:bg-white/[0.03] rounded-xl transition-colors"
              >
                <span className="text-xl font-bold text-white/85 group-hover:text-white transition-colors">
                  {story.title}
                </span>
                <ChevronLeft className="w-5 h-5 text-white/30 group-hover:text-white group-hover:-translate-x-1 transition-all" />
              </button>
            ))}
          </div>
        </main>
      ) : (
        /* ===================== TAB 2B: STORY WORKSPACE + HORIZONTAL TIMELINE ===================== */
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 sm:px-10 py-8 flex flex-col justify-between gap-8 animate-fade-in">
          {/* Top Story Title Row */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1">
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setSelectedId(null);
                }}
                aria-label="כל הסיפורים"
                className="p-2 rounded-full text-white/45 hover:text-white hover:bg-white/10 transition-all"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={draft.title || ''}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="שם הסיפור"
                data-testid="admin-story-title-input"
                className="flex-1 bg-transparent text-2xl sm:text-3xl font-display font-black text-white placeholder:text-white/25 outline-none"
              />
            </div>

            {!isNew && stories.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteStory}
                aria-label="מחק סיפור"
                className="p-2.5 rounded-full text-white/40 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Focused Node Editor Panel */}
          <section className="flex-1 soft-glass rounded-2xl p-6 sm:p-8">
            {activeNode === 'prologue' && (
              <div className="max-w-lg mx-auto space-y-4">
                <h3 className="text-lg font-display font-bold text-white">פרולוג</h3>
                <CleanMediaSlot
                  label="סרטון פרולוג"
                  value={draft.prologueVideoUrl || ''}
                  onChange={(url) => setDraft({ ...draft, prologueVideoUrl: url })}
                />
              </div>
            )}

            {activeNode === 'winner' && (
              <div className="max-w-xl mx-auto space-y-7">
                <div className="space-y-4">
                  <h3 className="text-lg font-display font-bold text-white">סרטון סיום</h3>
                  <CleanMediaSlot
                    label="סרטון סיום"
                    value={draft.winnerVideoUrl || ''}
                    testId="story-winner-video-input"
                    onChange={(url) => setDraft({ ...draft, winnerVideoUrl: url })}
                  />
                </div>

                <div className="pt-5 border-t border-white/[0.08] space-y-4">
                  <CleanMediaSlot
                    label="סרטון ניצחון סופי (אופציונלי - מתנגן בלופ עם קונפטי ושם הקבוצה המנצחת)"
                    value={draft.finalVictoryVideo || ''}
                    testId="story-final-victory-video-input"
                    onChange={(url) => setDraft({ ...draft, finalVictoryVideo: url })}
                  />
                </div>
              </div>
            )}

            {selectedScene && (
              <div className="space-y-7">
                {/* Scene Header: Title | Mode Toggle | Timer Duration | Reorder & Delete */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
                  <input
                    type="text"
                    value={selectedScene.title || ''}
                    onChange={(e) =>
                      updateScene(selectedSceneIdx, { ...selectedScene, title: e.target.value })
                    }
                    className="bg-transparent text-xl font-display font-bold text-white outline-none min-w-[200px] flex-1"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    {/* Mode A vs. Mode B Toggle */}
                    <div className="flex items-center p-1 rounded-full bg-white/[0.05] text-xs font-bold">
                      <button
                        type="button"
                        data-testid="mode-direct-failure-btn"
                        onClick={() =>
                          updateScene(selectedSceneIdx, {
                            ...selectedScene,
                            mode: 'direct_failure',
                          })
                        }
                        className={`px-3.5 py-1 rounded-full transition-all ${
                          sceneMode === 'direct_failure'
                            ? 'bg-white text-[#06070C]'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        מעבר ישיר / כישלון
                      </button>
                      <button
                        type="button"
                        data-testid="mode-short-long-btn"
                        onClick={() =>
                          updateScene(selectedSceneIdx, {
                            ...selectedScene,
                            mode: 'short_long',
                          })
                        }
                        className={`px-3.5 py-1 rounded-full transition-all ${
                          sceneMode === 'short_long'
                            ? 'bg-white text-[#06070C]'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        מסלול קצר / ארוך
                      </button>
                    </div>

                    {/* Timer Duration (seconds before end of mainVideo) */}
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.05] text-xs">
                      <span className="text-white/55">טיימר (שנ׳)</span>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        data-testid="scene-timer-input"
                        value={selectedScene.timerDuration ?? 15}
                        onChange={(e) =>
                          updateScene(selectedSceneIdx, {
                            ...selectedScene,
                            timerDuration: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-12 bg-transparent text-center font-bold text-white outline-none"
                      />
                    </div>

                    {/* Reorder & Delete Icons */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveScene(selectedSceneIdx, -1)}
                        disabled={selectedSceneIdx === 0}
                        aria-label="הזז ימינה"
                        className="p-2 rounded-full hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-25"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveScene(selectedSceneIdx, 1)}
                        disabled={selectedSceneIdx === (draft.scenes || []).length - 1}
                        aria-label="הזז שמאלה"
                        className="p-2 rounded-full hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-25"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeScene(selectedSceneIdx)}
                        aria-label="מחק סצנה"
                        className="p-2 rounded-full hover:bg-rose-500/15 text-white/45 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Single Main Video Upload (No Idle Loop!) */}
                <div className="max-w-xl">
                  <CleanMediaSlot
                    label="סרטון ראשי (הטיימר וההצבעה מופיעים אוטומטית לפני סיום הסרטון)"
                    value={selectedScene.mainVideo || ''}
                    testId="scene-main-video-input"
                    onChange={(url) =>
                      updateScene(selectedSceneIdx, { ...selectedScene, mainVideo: url })
                    }
                  />
                </div>

                {/* MODE A: Direct vs. Failure Penalty */}
                {sceneMode === 'direct_failure' ? (
                  <div className="space-y-6 pt-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {[1, 2].map((num) => {
                        const isCorrect = correctChoice === num;
                        const labelKey = num === 1 ? 'choice1Label' : 'choice2Label';
                        return (
                          <div
                            key={num}
                            className={`rounded-xl p-5 space-y-3 transition-all ${
                              isCorrect
                                ? 'bg-emerald-500/[0.08] ring-1 ring-emerald-400/40'
                                : 'bg-rose-500/[0.06] ring-1 ring-rose-400/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 flex-1">
                                <span className="w-7 h-7 rounded-full bg-white text-[#06070C] font-display font-black text-xs flex items-center justify-center shrink-0">
                                  {num}
                                </span>
                                <input
                                  type="text"
                                  value={selectedScene[labelKey] || ''}
                                  onChange={(e) =>
                                    updateScene(selectedSceneIdx, {
                                      ...selectedScene,
                                      [labelKey]: e.target.value,
                                    })
                                  }
                                  placeholder={`אפשרות ${num}`}
                                  className="flex-1 bg-transparent text-sm font-bold text-white outline-none border-b border-white/10 focus:border-white/40 pb-1"
                                />
                              </div>

                              <button
                                type="button"
                                data-testid={`mark-correct-${num}`}
                                onClick={() =>
                                  updateScene(selectedSceneIdx, {
                                    ...selectedScene,
                                    correctChoice: num,
                                  })
                                }
                                className={`flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                                  isCorrect
                                    ? 'bg-emerald-400 text-[#06070C]'
                                    : 'bg-rose-500/20 hover:bg-white/15 text-rose-200'
                                }`}
                              >
                                {isCorrect && <Check className="w-3 h-3" strokeWidth={3} />}
                                <span>{isCorrect ? 'נכון • מעבר ישיר' : 'כישלון'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Single Failure Video Upload Only */}
                    <div className="max-w-xl">
                      <CleanMediaSlot
                        label={`סרטון כישלון (מתנגן אם אפשרות ${wrongChoice} מנצחת, ואז ממשיך לסצנה הבאה)`}
                        value={selectedScene.failureVideo || ''}
                        testId="scene-failure-video-input"
                        onChange={(url) =>
                          updateScene(selectedSceneIdx, { ...selectedScene, failureVideo: url })
                        }
                      />
                    </div>
                  </div>
                ) : (
                  /* MODE B: Short vs. Long Path (Two Intermediate Outcome Videos with Auto Duration Detection) */
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                    {[1, 2].map((num) => {
                      const labelKey = num === 1 ? 'choice1Label' : 'choice2Label';
                      const videoKey = num === 1 ? 'choice1Video' : 'choice2Video';
                      const thisUrl = selectedScene[videoKey] || '';
                      const d1 = selectedScene.choice1Video
                        ? videoDurations[selectedScene.choice1Video]
                        : undefined;
                      const d2 = selectedScene.choice2Video
                        ? videoDurations[selectedScene.choice2Video]
                        : undefined;
                      const thisDur = thisUrl ? videoDurations[thisUrl] : undefined;
                      const bothLoaded = Number.isFinite(d1) && Number.isFinite(d2);

                      let pathBadge = null;
                      if (bothLoaded) {
                        if (Math.abs(d1 - d2) < 0.05) {
                          pathBadge = {
                            text: 'זהה באורך',
                            cls: 'bg-white/10 text-white/80 ring-1 ring-white/20',
                          };
                        } else {
                          const isShorter = num === 1 ? d1 < d2 : d2 < d1;
                          pathBadge = isShorter
                            ? {
                                text: '⚡ מסלול קצר',
                                cls: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40',
                              }
                            : {
                                text: '🐢 מסלול ארוך',
                                cls: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40',
                              };
                        }
                      }

                      const formattedDur = Number.isFinite(thisDur)
                        ? `${thisDur.toFixed(1).replace(/\.0$/, '')} שנ׳`
                        : null;

                      return (
                        <div key={num} className="rounded-xl bg-white/[0.03] p-5 space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <span className="w-7 h-7 rounded-full bg-white text-[#06070C] font-display font-black text-xs flex items-center justify-center shrink-0">
                                {num}
                              </span>
                              <input
                                type="text"
                                value={selectedScene[labelKey] || ''}
                                onChange={(e) =>
                                  updateScene(selectedSceneIdx, {
                                    ...selectedScene,
                                    [labelKey]: e.target.value,
                                  })
                                }
                                placeholder={`אפשרות ${num}`}
                                className="flex-1 min-w-0 bg-transparent text-sm font-bold text-white outline-none border-b border-white/10 focus:border-white/40 pb-1"
                              />
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {formattedDur && (
                                <span
                                  data-testid={`path-duration-${num}`}
                                  className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[11px] font-bold text-white/75 tabular-nums"
                                >
                                  {formattedDur}
                                </span>
                              )}
                              {pathBadge && (
                                <span
                                  data-testid={`path-badge-${num}`}
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pathBadge.cls}`}
                                >
                                  {pathBadge.text}
                                </span>
                              )}
                            </div>
                          </div>

                          <CleanMediaSlot
                            label={`סרטון מסלול ${num}`}
                            value={thisUrl}
                            testId={`scene-choice${num}-video-input`}
                            onDurationLoaded={(dur) => recordVideoDuration(thisUrl, dur)}
                            onChange={(url) =>
                              updateScene(selectedSceneIdx, {
                                ...selectedScene,
                                [videoKey]: url,
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* ===================== HORIZONTAL SCROLLABLE TIMELINE ===================== */}
          <section data-testid="horizontal-timeline" className="pt-2">
            <div className="flex items-center gap-4 overflow-x-auto pb-4 pt-2 px-1">
              <TimelineNode
                label="פרולוג"
                videoUrl={draft.prologueVideoUrl}
                active={activeNode === 'prologue'}
                onClick={() => setActiveNode('prologue')}
                testId="timeline-node-prologue"
              />

              {(draft.scenes || []).map((sc, idx) => {
                const isShortLong = sc.mode === 'short_long';
                const dots = isShortLong
                  ? ['#22D3EE', '#FBBF24']
                  : Number(sc.correctChoice) === 2
                  ? ['#F43F5E', '#10B981']
                  : ['#10B981', '#F43F5E'];

                return (
                  <TimelineNode
                    key={sc.id || idx}
                    label={sc.title || `סצנה ${idx + 1}`}
                    videoUrl={sc.mainVideo || sc.actionVideoUrl}
                    active={selectedSceneIdx === idx}
                    dots={dots}
                    onClick={() => setActiveNode({ type: 'scene', index: idx })}
                    testId={`timeline-node-scene-${idx}`}
                  />
                );
              })}

              <button
                type="button"
                onClick={addScene}
                aria-label="הוסף סצנה"
                data-testid="admin-add-scene-btn"
                className="shrink-0 w-12 h-12 -mt-6 rounded-full bg-white/[0.06] hover:bg-white text-white/75 hover:text-[#06070C] flex items-center justify-center transition-all hover:scale-110"
              >
                <Plus className="w-5 h-5" strokeWidth={2.2} />
              </button>

              <TimelineNode
                label="סרטון סיום"
                videoUrl={draft.winnerVideoUrl}
                active={activeNode === 'winner'}
                onClick={() => setActiveNode('winner')}
                testId="timeline-node-winner"
              />
            </div>
          </section>
        </main>
      )}

      {/* Subtle Version Footer (Bottom-Left) */}
      <footer
        dir="ltr"
        data-testid="version-footer"
        className="pointer-events-none fixed bottom-3.5 left-5 z-20 select-none text-[11px] font-medium tracking-wide text-white/30 whitespace-pre"
      >
        ClickFight 1.1  Beekrav©
      </footer>
    </div>
  );
}
