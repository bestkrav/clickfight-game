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
  Pencil,
  Image as ImageIcon,
  Phone,
  Copy,
  Sliders,
  Film,
  Layers,
  Download,
  HardDriveUpload,
  Database,
  Archive,
  Music,
  Palette,
  Sparkles,
} from 'lucide-react';
import { api } from '../api.js';
import { sfx } from '../soundEffects.js';
import { saveClientBackup } from '../localBackup.js';
import { applyThemeHue, applyThemeId, saveLocalThemeId } from '../themeHue.js';
import { CUSTOM_IMAGE_THEME_LIST, getCustomImageTheme } from '../customThemes.js';
import { isVideoAsset, BrandLogo } from './BrandingMedia.jsx';
import PolygonHighlightEditor from './PolygonHighlightEditor.jsx';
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
    question: '',
    choice1Polygon: [],
    choice2Polygon: [],
  };
}

function CleanMediaSlot({
  label,
  hint,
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
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-bold text-white/85 block">{label}</span>
          {hint && <span className="text-[11px] text-white/45 block">{hint}</span>}
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="הסר"
            className="text-white/40 hover:text-rose-400 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {value ? (
        <div className="group relative aspect-video w-full rounded-xl overflow-hidden bg-black/60 ring-1 ring-white/10">
          <div
            className={`w-full h-full flex items-center justify-center ${
              previewChecker ? 'alpha-checker p-3' : ''
            }`}
          >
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

          <label className="cursor-pointer absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/75 hover:bg-black/95 text-[11px] font-bold text-white backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity ring-1 ring-white/15">
            החלף
            <input
              type="file"
              accept={accept}
              onChange={handleFile}
              data-testid={testId}
              className="hidden"
            />
          </label>
        </div>
      ) : (
        <label className="cursor-pointer aspect-video w-full rounded-xl bg-white/[0.03] hover:bg-white/[0.06] ring-1 ring-inset ring-white/10 hover:ring-[#22d3ee]/45 flex flex-col items-center justify-center gap-2 transition-all">
          <Upload className="w-5 h-5 text-white/45" />
          <span className="text-xs font-medium text-white/60">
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
          <div className="h-full bg-[#22d3ee] transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <div className="text-xs text-rose-400">{error}</div>}
    </div>
  );
}

function TimelineNode({ label, videoUrl, imageUrl, active, onClick, dots = [], testId }) {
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
            ? 'ring-2 ring-[#22d3ee] shadow-[0_12px_36px_rgba(34,211,238,0.22)]'
            : 'ring-1 ring-white/10 group-hover:ring-white/30'
        }`}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={label} className="w-full h-full object-cover" />
        ) : videoUrl ? (
          <video
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-white/[0.06] to-transparent flex items-center justify-center">
            <ImageIcon className="w-5 h-5 text-white/25" />
          </div>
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

const SETTINGS_TABS = [
  { id: 'edit', label: 'עריכה', testId: 'admin-stories-tab' },
  { id: 'graphics', label: 'גרפיקה', testId: 'admin-branding-tab' },
  { id: 'video', label: 'וידאו', testId: 'admin-display-tab' },
  { id: 'telephony', label: 'טלפוניה', testId: 'admin-telephony-tab' },
  { id: 'advanced', label: 'מתקדם', testId: 'admin-advanced-tab' },
];

export default function AdminEditor({
  stories,
  settings,
  onClose,
  onStoriesChanged,
  onSettingsChanged,
}) {
  const [activeTab, setActiveTab] = useState('edit'); // 'edit' | 'graphics' | 'video' | 'telephony' | 'advanced'
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [activeNode, setActiveNode] = useState('images'); // 'images' | 'prologue' | { type: 'scene', index } | 'winner'
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  // LIVE theme hue & themeId preview: applies instantly while editing (no need to press save).
  // On leaving the editor, App re-applies the last SAVED values.
  const savedHueRef = React.useRef(Number(settings?.themeHueShift || 0));
  const savedThemeRef = React.useRef(settings?.themeId || 'classic');
  savedHueRef.current = Number(settings?.themeHueShift || 0);
  savedThemeRef.current = settings?.themeId || 'classic';
  useEffect(() => {
    applyThemeHue(settingsDraft?.themeHueShift);
  }, [settingsDraft?.themeHueShift]);
  useEffect(() => {
    applyThemeId(settingsDraft?.themeId || 'classic');
  }, [settingsDraft?.themeId]);
  useEffect(() => {
    return () => {
      applyThemeHue(savedHueRef.current);
      applyThemeId(savedThemeRef.current);
    };
  }, []);
  const [videoDurations, setVideoDurations] = useState({});
  const [storageInfo, setStorageInfo] = useState(null);
  const [importingBackup, setImportingBackup] = useState(false);
  const [importingZipProgress, setImportingZipProgress] = useState(null);

  const handleExportFullZip = () => {
    const a = document.createElement('a');
    a.href = '/api/backup/zip';
    a.download = `clickfight-full-backup-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('מוריד גיבוי מלא (ZIP)...');
  };

  const handleImportFullZip = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingBackup(true);
    setImportingZipProgress(0);
    try {
      const res = await api.importBackupZip(file, setImportingZipProgress);
      if (Array.isArray(res.stories)) {
        onStoriesChanged(res.stories);
      }
      if (res.settings) {
        setSettingsDraft(res.settings);
        saveLocalVideoDisplay(res.settings);
        onSettingsChanged(res.settings);
      }
      saveClientBackup({ stories: res.stories, settings: res.settings });
      setDraft(null);
      setSelectedId(null);
      const mediaCount = Number(res.restoredMediaCount) || 0;
      showToast(
        mediaCount > 0
          ? `הגיבוי המלא שוחזר! (${mediaCount} קבצי מדיה)`
          : 'הגיבוי המלא שוחזר בהצלחה!'
      );
    } catch (err) {
      showToast(err.message || 'שגיאה בשחזור גיבוי ZIP');
    } finally {
      setImportingBackup(false);
      setImportingZipProgress(null);
    }
  };

  useEffect(() => {
    api
      .getHealth()
      .then((res) => {
        if (res?.storage) setStorageInfo(res.storage);
      })
      .catch(() => {});
  }, []);

  const handleExportBackup = async () => {
    try {
      const data = await api.exportBackup();
      const payload = {
        version: data.version || 1,
        exportedAt: data.exportedAt || new Date().toISOString(),
        stories: data.stories || stories,
        settings: data.settings || settingsDraft,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `clickfight-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('הגיבוי הורד למחשב');
    } catch (err) {
      showToast(err.message || 'שגיאה בייצוא גיבוי');
    }
  };

  const handleImportBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingBackup(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importBackup(parsed);
      if (Array.isArray(res.stories)) {
        onStoriesChanged(res.stories);
      }
      if (res.settings) {
        setSettingsDraft(res.settings);
        saveLocalVideoDisplay(res.settings);
        onSettingsChanged(res.settings);
      }
      saveClientBackup({ stories: res.stories, settings: res.settings });
      setDraft(null);
      setSelectedId(null);
      showToast('הגיבוי שוחזר בהצלחה!');
    } catch (err) {
      showToast(err.message || 'קובץ גיבוי לא תקין');
    } finally {
      setImportingBackup(false);
    }
  };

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
    setActiveNode('images');
  };

  const handleCreateNewStory = () => {
    setActiveTab('edit');
    setIsNew(true);
    setSelectedId(null);
    setDraft({
      title: 'סיפור חדש',
      defaultVoteDuration: Number(settingsDraft.defaultVoteDuration ?? 15),
      coverImageUrl: '',
      lobbyImageUrl: '',
      prologueVideoUrl: '',
      winnerVideoUrl: '',
      finalVictoryVideo: '',
      scenes: [makeEmptyScene(0)],
    });
    setActiveNode('images');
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
    if (nextPayload.themeId) saveLocalThemeId(nextPayload.themeId);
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

  const yemotEndpointUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/yemot` : '/api/yemot';

  const handleCopyYemotUrl = () => {
    navigator.clipboard?.writeText(yemotEndpointUrl).then(() => showToast('הכתובת הועתקה'));
  };

  const activeCustomTheme = getCustomImageTheme(settingsDraft?.themeId);

  return (
    <div
      data-testid="screen-admin"
      className="relative min-h-screen studio-canvas-bg text-white flex flex-col"
    >
      {activeCustomTheme && (
        <img
          src={activeCustomTheme.assets.admin}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-25 z-0"
        />
      )}
      {/* Seamless Blended Header & Tab Bar (no contrasting strip background) */}
      <header className="sticky top-0 z-30 h-20 px-6 sm:px-10 flex items-center justify-between bg-transparent backdrop-blur-md">
        <button
          type="button"
          onClick={onClose}
          data-no-click-sfx="true"
          aria-label="חזרה"
          data-testid="admin-back-btn"
          className="w-10 h-10 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowRight className="w-5 h-5" strokeWidth={1.9} />
        </button>

        {/* Seamless 5-Tab Navigation Pill */}
        <div
          data-testid="admin-tab-bar"
          className="flex flex-wrap items-center justify-center gap-1 p-1 rounded-full bg-white/[0.04] ring-1 ring-white/[0.08]"
        >
          {SETTINGS_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                data-testid={tab.testId}
                className={`px-4 sm:px-5 py-1.5 rounded-full text-xs sm:text-sm font-display font-bold tracking-wide transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#22d3ee] to-[#c084fc] text-[#09061a] shadow-[0_0_20px_rgba(34,211,238,0.35)]'
                    : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 min-w-[88px] justify-end">
          {toast && (
            <span className="text-xs font-bold text-[#22d3ee] animate-fade-in">{toast}</span>
          )}

          {activeTab === 'edit' && draft && (
            <button
              type="button"
              onClick={handleSaveStory}
              disabled={saving}
              data-testid="admin-save-story-btn"
              className="px-5 py-2 rounded-full bg-white hover:bg-white/90 text-[#06070C] text-xs sm:text-sm font-display font-bold transition-all disabled:opacity-50"
            >
              {saving ? '...' : 'שמור'}
            </button>
          )}

          {activeTab !== 'edit' && (
            <button
              type="button"
              onClick={() => persistSettingsPatch({})}
              disabled={savingSettings}
              data-testid={`admin-save-${activeTab}-btn`}
              className="px-5 py-2 rounded-full bg-white hover:bg-white/90 text-[#06070C] text-xs sm:text-sm font-display font-bold transition-all disabled:opacity-50"
            >
              {savingSettings ? '...' : 'שמור'}
            </button>
          )}
        </div>
      </header>

      {/* ===================== TAB: וידאו (VIDEO DISPLAY & SCALE) ===================== */}
      {activeTab === 'video' ? (
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-8 space-y-8 animate-fade-in">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white/75 tracking-wide">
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

          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
              <span className="text-sm font-display font-bold text-white">התאמת מסגרת (Fit Mode)</span>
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

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-white/85">גודל וידאו (Scale)</span>
                <span
                  data-testid="display-scale-value"
                  dir="ltr"
                  className="tabular-nums font-hud font-bold text-white"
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-white/85">מיקום אנכי (Y Offset)</span>
                  <span
                    data-testid="display-y-value"
                    dir="ltr"
                    className="tabular-nums font-hud font-bold text-white"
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
                    className="tabular-nums font-hud font-bold text-white"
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
                  className="w-full accent-[#c084fc] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </main>
      ) : activeTab === 'graphics' ? (
        /* ===================== TAB: גרפיקה (PURE GRAPHICS & BRANDING) ===================== */
        <main className="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-8 space-y-10 animate-fade-in">
          <div className="relative aspect-[21/9] w-full rounded-2xl overflow-hidden bg-black/50 ring-1 ring-white/15 flex items-center justify-center">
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
              <div className="absolute inset-0 arena-bg-image" />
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
              label="לוגו מונפש / מותאם"
              hint="MP4, WebM Alpha, GIF, PNG, WebP"
              accept="video/mp4,video/webm,image/gif,image/png,image/webp,image/svg+xml"
              previewChecker={true}
              objectFit="contain"
              testId="branding-logo-input"
              value={settingsDraft.customLogoUrl || ''}
              onChange={(url) => persistSettingsPatch({ customLogoUrl: url })}
            />

            <CleanMediaSlot
              label="רקע ראשי כללי למערכת"
              hint="תמונה או וידאו לופ למסך הבית והסיפורים"
              accept="image/*,video/mp4,video/webm"
              objectFit="cover"
              testId="branding-bg-input"
              value={settingsDraft.customBackgroundUrl || ''}
              onChange={(url) => persistSettingsPatch({ customBackgroundUrl: url })}
            />
          </div>
        </main>
      ) : activeTab === 'telephony' ? (
        /* ===================== TAB: טלפוניה (DEDICATED PHONE & YEMOT SETTINGS) ===================== */
        <main className="flex-1 max-w-4xl w-full mx-auto px-6 sm:px-10 py-8 space-y-7 animate-fade-in">
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl bg-[#22d3ee]/15 ring-1 ring-[#22d3ee]/35 flex items-center justify-center text-[#22d3ee]">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-white">הגדרות קו טלפון ומסך לובי</h2>
                <p className="text-xs text-white/55">
                  כל הפרמטרים הטלפוניים המוצגים לקהל ומחוברים למערכת ימות המשיח
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-white/80">
                  מספר טלפון לתצוגה בלובי
                </label>
                <input
                  dir="ltr"
                  type="text"
                  data-testid="telephony-phone-input"
                  value={settingsDraft.phoneNumber || ''}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, phoneNumber: e.target.value })
                  }
                  placeholder="077-800-5590"
                  className="w-full px-4 py-3.5 rounded-xl bg-white/[0.05] ring-1 ring-white/12 focus:ring-[#22d3ee]/60 outline-none text-xl font-hud font-bold text-white text-center tracking-widest transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-white/80">
                  כתובת API לחיבור ימות המשיח (ext.ini)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    dir="ltr"
                    type="text"
                    readOnly
                    value={yemotEndpointUrl}
                    className="flex-1 px-3.5 py-3.5 rounded-xl bg-black/35 ring-1 ring-white/10 text-xs font-mono text-[#67e8f9] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyYemotUrl}
                    title="העתק כתובת"
                    className="p-3.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white/80 hover:text-white transition-all"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-white/80">
                הנחיית קהל / טקסט הסבר טלפוני (IVR)
              </label>
              <textarea
                rows={3}
                data-testid="telephony-prompt-input"
                value={settingsDraft.ivrPrompt || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, ivrPrompt: e.target.value })}
                placeholder="חייגו עכשיו מהנייד שלכם כדי להיכנס לקבוצה, והקישו 1 או 2 בזמן ההצבעה!"
                className="w-full px-4 py-3 rounded-xl bg-white/[0.04] ring-1 ring-white/12 focus:ring-[#c084fc]/60 outline-none text-sm text-white placeholder:text-white/30 transition-all resize-none"
              />
            </div>

            <div
              dir="ltr"
              className="rounded-xl bg-black/40 ring-1 ring-white/[0.08] p-4 text-xs font-mono text-white/70 space-y-1"
            >
              <div className="text-[11px] text-[#c084fc] font-bold uppercase tracking-wider mb-1.5">
                Yemot HaMashiach ext.ini snippet
              </div>
              <div>type=api</div>
              <div>api_link={yemotEndpointUrl}</div>
              <div>api_add_0=ApiPhone</div>
            </div>
          </div>
        </main>
      ) : activeTab === 'advanced' ? (
        /* ===================== TAB: מתקדם (BACKUP & CLOUD + AUDIO VOLUMES + TEAM INTRO DURATION) ===================== */
        <main className="flex-1 max-w-4xl w-full mx-auto px-6 sm:px-10 py-8 space-y-7 animate-fade-in">
          {/* Backup / Restore & Persistent Storage Status Card */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/35 flex items-center justify-center text-emerald-300">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-display font-bold text-white">
                    גיבוי, שחזור ואחסון ענן
                  </h2>
                  <p className="text-xs text-white/55">
                    ייצוא ושחזור מיידי של כל הסיפורים וההגדרות בקובץ JSON אחד + גיבוי אוטומטי בדפדפן
                  </p>
                </div>
              </div>

              {storageInfo && (
                <span
                  data-testid="storage-status-badge"
                  className={`px-3 py-1 rounded-full text-[11px] font-display font-bold ${
                    storageInfo.persistent
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                      : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35'
                  }`}
                >
                  {storageInfo.persistent
                    ? `אחסון ענן קבוע פעיל (${storageInfo.backend})`
                    : 'אחסון מקומי + גיבוי דפדפן'}
                </span>
              )}
            </div>

            <div className="space-y-3">
              {/* Full Media ZIP Backup / Restore (Stories + Settings + All Local Uploaded Videos & Images) */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExportFullZip}
                  data-testid="export-backup-zip-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#22d3ee] to-[#c084fc] text-[#09061a] font-display font-bold text-xs sm:text-sm hover:scale-[1.02] active:scale-95 transition-all shadow-[0_0_20px_rgba(34,211,238,0.28)]"
                >
                  <Archive className="w-4 h-4" strokeWidth={2.4} />
                  <span>ייצא גיבוי מלא (ZIP כולל סרטונים)</span>
                </button>

                <label
                  data-testid="import-backup-zip-btn"
                  className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 ring-1 ring-emerald-400/40 text-emerald-200 font-display font-bold text-xs sm:text-sm transition-all"
                >
                  <HardDriveUpload className="w-4 h-4 text-emerald-300" strokeWidth={2.2} />
                  <span>
                    {importingZipProgress !== null
                      ? `משחזר ZIP... ${importingZipProgress}%`
                      : 'ייבא גיבוי מלא (ZIP)'}
                  </span>
                  <input
                    type="file"
                    accept=".zip,application/zip,application/x-zip-compressed"
                    disabled={importingBackup}
                    onChange={handleImportFullZip}
                    data-testid="import-backup-zip-input"
                    className="hidden"
                  />
                </label>
              </div>

              {/* Lightweight JSON-only Backup / Restore (Metadata & External CDN URLs) */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  data-testid="export-backup-btn"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 ring-1 ring-white/12 text-white/85 font-display font-bold text-xs transition-all"
                >
                  <Download className="w-3.5 h-3.5 text-[#67e8f9]" strokeWidth={2.2} />
                  <span>ייצא גיבוי (JSON)</span>
                </button>

                <label
                  data-testid="import-backup-btn"
                  className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 ring-1 ring-white/12 text-white/85 font-display font-bold text-xs transition-all"
                >
                  <HardDriveUpload className="w-3.5 h-3.5 text-[#c084fc]" strokeWidth={2.2} />
                  <span>{importingBackup && importingZipProgress === null ? 'משחזר...' : 'ייבא גיבוי (JSON)'}</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    disabled={importingBackup}
                    onChange={handleImportBackupFile}
                    data-testid="import-backup-input"
                    className="hidden"
                  />
                </label>
              </div>

              {importingZipProgress !== null && (
                <div className="w-full max-w-md h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#22d3ee] to-emerald-400 transition-all duration-200"
                    style={{ width: `${importingZipProgress}%` }}
                  />
                </div>
              )}
            </div>

            {!storageInfo?.persistent && (
              <p className="text-[11px] text-white/50 leading-relaxed">
                לשמירה קבועה בענן בין עדכוני Render ללא תלות בדפדפן, ניתן להגדיר ב-Render משתני סביבה של{' '}
                <span dir="ltr" className="font-mono text-[#67e8f9]">
                  UPSTASH_REDIS_REST_URL
                </span>{' '}
                +{' '}
                <span dir="ltr" className="font-mono text-[#67e8f9]">
                  UPSTASH_REDIS_REST_TOKEN
                </span>{' '}
                או{' '}
                <span dir="ltr" className="font-mono text-[#c084fc]">
                  SUPABASE_URL
                </span>{' '}
                +{' '}
                <span dir="ltr" className="font-mono text-[#c084fc]">
                  SUPABASE_SERVICE_ROLE_KEY
                </span>
                .
              </p>
            )}
          </div>

          {/* Gameplay Team-Side Intro Duration */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl bg-[#c084fc]/15 ring-1 ring-[#c084fc]/35 flex items-center justify-center text-[#c084fc]">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-white">הגדרות משחק ותצוגת פתיחה</h2>
                <p className="text-xs text-white/55">
                  שליטה במשך כתוביות הפתיחה לצדדי הקבוצות (&quot;קליק&quot; / &quot;פייט&quot;) ובברירת המחדל להצבעה
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-white/90">
                  משך הצגת כיתוב הפתיחה &quot;קליק&quot; / &quot;פייט&quot; בתחילת המשחק (בשניות)
                </span>
                <span
                  dir="ltr"
                  data-testid="advanced-intro-duration-value"
                  className="tabular-nums font-hud font-bold text-[#22d3ee]"
                >
                  {Number(settingsDraft.teamIntroDuration ?? 4)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={0.5}
                data-testid="advanced-slider-intro-duration"
                value={Number(settingsDraft.teamIntroDuration ?? 4)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    teamIntroDuration: Number(e.target.value),
                  })
                }
                className="w-full accent-[#22d3ee] cursor-pointer"
              />
              <p className="text-[11px] text-white/45">
                הגדרה ל-0 שניות תבטל את כיתוב הפתיחה בצדי המסך.
              </p>
            </div>

            <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-sm font-semibold text-white/90 block">
                  משך טיימר הצבעה ברירת מחדל לסצנות חדשות (בשניות)
                </span>
                <span className="text-[11px] text-white/45">
                  ניתן לשנות בנפרד בכל סצנה בתוך עורך הסיפור
                </span>
              </div>
              <input
                dir="ltr"
                type="number"
                min={3}
                max={90}
                data-testid="advanced-default-vote-duration"
                value={Number(settingsDraft.defaultVoteDuration ?? 15)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    defaultVoteDuration: Math.max(1, Number(e.target.value) || 15),
                  })
                }
                className="w-24 px-3 py-2 rounded-xl bg-white/[0.06] ring-1 ring-white/15 text-center font-hud font-bold text-white outline-none focus:ring-[#22d3ee]/60"
              />
            </div>

            {/* Delayed Victory Fullscreen Expansion (seconds into ending video before expanding & showing victory overlay) */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-white/90">
                  השהיית הגדלת מסך המנצח בסצנה האחרונה (שניות מתוך סרטון הסיום)
                </span>
                <span
                  dir="ltr"
                  data-testid="advanced-victory-expand-delay-value"
                  className="tabular-nums font-hud font-bold text-[#c084fc]"
                >
                  {Number(settingsDraft.victoryExpandDelaySec ?? 0)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={0.5}
                data-testid="advanced-slider-victory-expand-delay"
                value={Number(settingsDraft.victoryExpandDelaySec ?? 0)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    victoryExpandDelaySec: Number(e.target.value),
                  })
                }
                className="w-full accent-[#c084fc] cursor-pointer"
              />
              <p className="text-[11px] text-white/45">
                כשקבוצה מנצחת בסצנה האחרונה, המסך של הקבוצה השנייה יישאר פתוח למשך זמן זה מתוך סרטון הסיום, ורק לאחריו מסך המנצחים יגדל למלוא המסך ויפעיל את אנימציית ואודיו הניצחון. (0 = מיידי).
              </p>
            </div>
          </div>

          {/* Theme Selector Banner & Global Hue Customizer */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl bg-[#22d3ee]/15 ring-1 ring-[#22d3ee]/35 flex items-center justify-center text-[#22d3ee]">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-white">בחירת ערכת נושא וגווני תוכנה</h2>
                <p className="text-xs text-white/55">
                  בחרו בין ערכות הנושא של המשחק והתאימו את גווני הצבעים של כל הממשק בזמן אמת
                </p>
              </div>
            </div>

            {/* Theme Selector Banner (3 Themes: Classic | Neon-Arcade Kinetic | 3D Neon Glass) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="theme-selector-banner">
              <button
                type="button"
                onClick={() => persistSettingsPatch({ themeId: 'classic' }, 'ערכת הנושא "קלאסי" הופעלה')}
                className={`text-right p-4 rounded-xl transition-all border ${
                  (settingsDraft.themeId || 'classic') === 'classic'
                    ? 'bg-gradient-to-br from-[#22d3ee]/20 to-[#c084fc]/20 border-[#22d3ee] shadow-[0_0_24px_rgba(34,211,238,0.22)]'
                    : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-display font-bold text-white">
                    ערכת נושא 1 — קלאסי
                  </span>
                  {(settingsDraft.themeId || 'classic') === 'classic' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#22d3ee] text-[#09061a]">
                      פעילה
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/55">
                  הערכה המקורית של המשחק — סייבר ארנה סגול-נייבי, ציאן ומג&apos;נטה.
                </p>
              </button>

              <button
                type="button"
                onClick={() => persistSettingsPatch({ themeId: 'theme2' }, 'ערכת הנושא "Neon-Arcade" הופעלה')}
                className={`text-right p-4 rounded-xl transition-all border ${
                  settingsDraft.themeId === 'theme2'
                    ? 'bg-gradient-to-br from-[#b81dff]/25 to-[#ffe600]/20 border-[#ffe600] shadow-[0_0_24px_rgba(255,230,0,0.3)]'
                    : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-display font-bold text-white">
                    ערכת נושא 2 — Neon-Arcade
                  </span>
                  {settingsDraft.themeId === 'theme2' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ffe600] text-black">
                      פעילה
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/55">
                  עיצוב Kinetic מלוכסן בסגנון Asphalt Unite — צהוב CTA, ליים ושחור-לבן.
                </p>
              </button>

              <button
                type="button"
                onClick={() => persistSettingsPatch({ themeId: '3d-glass' }, 'ערכת הנושא "3D Neon Glass" הופעלה')}
                className={`text-right p-4 rounded-xl transition-all border ${
                  settingsDraft.themeId === '3d-glass'
                    ? 'bg-gradient-to-br from-[#22d3ee]/25 via-[#a855f7]/20 to-[#facc15]/15 border-white/75 shadow-[0_0_26px_rgba(168,85,247,0.35)]'
                    : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-display font-bold text-white">
                    ערכת נושא 3 — 3D Neon Glass
                  </span>
                  {settingsDraft.themeId === '3d-glass' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#05060d]">
                      פעילה
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/55">
                  תלת-ממד זכוכיתי — זכוכית חלבית עם עומק, הברקות ספקולריות וטלמטריית ניאון.
                </p>
              </button>
            </div>

            {/* Custom Image-Based Themes Row (custom-1, custom-2, custom-3) */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-display font-bold text-[#67e8f9]">
                  ערכות נושא מבוססות תמונות מקוריות (לחיצה אחת להפעלה)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="custom-image-themes-grid">
                {CUSTOM_IMAGE_THEME_LIST.map((ct) => {
                  const isActive = settingsDraft.themeId === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      data-testid={`select-theme-${ct.id}`}
                      onClick={() => persistSettingsPatch({ themeId: ct.id }, `ערכת הנושא "${ct.name}" הופעלה`)}
                      className={`group text-right rounded-xl overflow-hidden transition-all border flex flex-col ${
                        isActive
                          ? 'bg-white/[0.08] border-[#22d3ee] shadow-[0_0_26px_rgba(34,211,238,0.35)] ring-1 ring-[#22d3ee]/60'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07] hover:border-white/30'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-black">
                        <img
                          src={ct.assets.home}
                          alt={ct.name}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        {isActive && (
                          <span
                            className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-lg"
                            style={{ backgroundColor: ct.badgeBg, color: ct.badgeText }}
                          >
                            פעילה
                          </span>
                        )}
                      </div>
                      <div className="p-3.5 space-y-1">
                        <div className="text-sm font-display font-bold text-white">{ct.name}</div>
                        <p className="text-[11px] text-white/55 leading-snug">{ct.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Global Hue Shift Customizer */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="text-white/90">שינוי גווני התוכנה (Hue Shift)</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSettingsDraft({ ...settingsDraft, themeHueShift: 0 })}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white/80 transition-all"
                  >
                    איפוס (0°)
                  </button>
                  <span dir="ltr" className="tabular-nums font-hud font-bold text-[#22d3ee]">
                    {Number(settingsDraft.themeHueShift ?? 0)}°
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                data-testid="advanced-slider-hue-shift"
                value={Number(settingsDraft.themeHueShift ?? 0)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    themeHueShift: Number(e.target.value),
                  })
                }
                className="w-full accent-[#22d3ee] cursor-pointer"
              />
            </div>
          </div>

          {/* Continuous Gameplay Background Audio + Victory Audio (with Crossfade) */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 ring-1 ring-amber-400/35 flex items-center justify-center text-amber-300">
                <Music className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold text-white">ערוצי אודיו רציפים (משחק + ניצחון)</h2>
                <p className="text-xs text-white/55">
                  פסקול רקע רציף המתנגן במקביל לסרטונים בזמן המשחק, ועובר בפייד חלק לאודיו הניצחון
                </p>
              </div>
            </div>

            {/* Gameplay Continuous Audio */}
            <div className="space-y-3 pb-5 border-b border-white/[0.07]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#67e8f9]">
                  אודיו רקע למהלך המשחק (מתנגן בלופ רציף במקביל לסרטונים)
                </span>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22d3ee]/15 hover:bg-[#22d3ee]/25 text-xs font-bold text-[#67e8f9] ring-1 ring-[#22d3ee]/35 transition-all">
                    <Upload className="w-3.5 h-3.5" />
                    <span>העלה אודיו</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const res = await api.uploadMedia(file);
                          if (res?.url) {
                            setSettingsDraft((prev) => ({ ...prev, gameplayAudioUrl: res.url }));
                            showToast('אודיו המשחק הועלה — לחצו שמור כדי להחיל');
                          }
                        } catch (err) {
                          console.error('Upload gameplay audio failed:', err);
                          showToast('העלאת האודיו נכשלה');
                        }
                      }}
                    />
                  </label>
                  {settingsDraft.gameplayAudioUrl && (
                    <button
                      type="button"
                      onClick={() => setSettingsDraft({ ...settingsDraft, gameplayAudioUrl: '' })}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300"
                    >
                      הסר
                    </button>
                  )}
                </div>
              </div>
              <input
                dir="ltr"
                type="text"
                placeholder="קישור או נתיב אודיו (MP3 / WAV / OGG)..."
                value={settingsDraft.gameplayAudioUrl || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, gameplayAudioUrl: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] ring-1 ring-white/10 text-xs text-white/85 outline-none focus:ring-[#22d3ee]/60"
              />
              {settingsDraft.gameplayAudioUrl && (
                <audio
                  controls
                  src={settingsDraft.gameplayAudioUrl}
                  data-testid="gameplay-audio-preview"
                  className="w-full h-9"
                />
              )}
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-white/75">עוצמת אודיו מהלך המשחק</span>
                <span dir="ltr" className="tabular-nums font-hud font-bold text-white">
                  {Math.round((settingsDraft.gameplayAudioVolume ?? 0.45) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round((settingsDraft.gameplayAudioVolume ?? 0.45) * 100)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    gameplayAudioVolume: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[#22d3ee] cursor-pointer"
              />
            </div>

            {/* Victory Screen Audio (Crossfades from Gameplay Audio) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#FDE047]">
                  אודיו למסך הניצחון (נכנס בפייד חלק מול האודיו הקודם)
                </span>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FACC15]/15 hover:bg-[#FACC15]/25 text-xs font-bold text-[#FDE047] ring-1 ring-[#FACC15]/35 transition-all">
                    <Upload className="w-3.5 h-3.5" />
                    <span>העלה אודיו</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const res = await api.uploadMedia(file);
                          if (res?.url) {
                            setSettingsDraft((prev) => ({ ...prev, victoryAudioUrl: res.url }));
                            showToast('אודיו הניצחון הועלה — לחצו שמור כדי להחיל');
                          }
                        } catch (err) {
                          console.error('Upload victory audio failed:', err);
                          showToast('העלאת האודיו נכשלה');
                        }
                      }}
                    />
                  </label>
                  {settingsDraft.victoryAudioUrl && (
                    <button
                      type="button"
                      onClick={() => setSettingsDraft({ ...settingsDraft, victoryAudioUrl: '' })}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300"
                    >
                      הסר
                    </button>
                  )}
                </div>
              </div>
              <input
                dir="ltr"
                type="text"
                placeholder="קישור או נתיב אודיו ניצחון (MP3 / WAV / OGG)..."
                value={settingsDraft.victoryAudioUrl || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, victoryAudioUrl: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-white/[0.05] ring-1 ring-white/10 text-xs text-white/85 outline-none focus:ring-[#FACC15]/60"
              />
              {settingsDraft.victoryAudioUrl && (
                <audio
                  controls
                  src={settingsDraft.victoryAudioUrl}
                  data-testid="victory-audio-preview"
                  className="w-full h-9"
                />
              )}
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-white/75">עוצמת אודיו מסך הניצחון</span>
                <span dir="ltr" className="tabular-nums font-hud font-bold text-white">
                  {Math.round((settingsDraft.victoryAudioVolume ?? 0.8) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round((settingsDraft.victoryAudioVolume ?? 0.8) * 100)}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    victoryAudioVolume: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-[#FACC15] cursor-pointer"
              />
            </div>
          </div>

          {/* Smart Audio Focus Volume Sliders + Electronic Gaming SFX Volume */}
          <div className="soft-glass rounded-2xl p-6 sm:p-8 space-y-6">
            <h3 className="text-base font-display font-bold text-white pb-3 border-b border-white/[0.08]">
              עוצמות שמע, אפקטים קוליים (SFX) ומיקסר חכם
            </h3>

            {/* Global Electronic SFX Volume */}
            <div className="space-y-2 pb-4 border-b border-white/[0.07]">
              <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold">
                <span className="text-[#67e8f9]">עוצמת אפקטים קוליים (SFX) — כפתורים, לובי והצבעות</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-no-click-sfx="true"
                    data-testid="admin-test-sfx-btn"
                    onClick={() => {
                      sfx.setVolume(settingsDraft.sfxVolume ?? 0.75);
                      sfx.promptAppear();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#22d3ee]/15 hover:bg-[#22d3ee]/30 text-[11px] font-display font-bold text-[#67e8f9] ring-1 ring-[#22d3ee]/35 transition-all"
                  >
                    בדוק צליל
                  </button>
                  <span
                    dir="ltr"
                    data-testid="admin-sfx-volume-value"
                    className="tabular-nums font-hud font-bold text-white min-w-[42px] text-left"
                  >
                    {Math.round((settingsDraft.sfxVolume ?? 0.75) * 100)}%
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                data-testid="admin-slider-sfx-vol"
                value={Math.round((settingsDraft.sfxVolume ?? 0.75) * 100)}
                onChange={(e) => {
                  const nextVol = Number(e.target.value) / 100;
                  sfx.setVolume(nextVol);
                  setSettingsDraft({
                    ...settingsDraft,
                    sfxVolume: nextVol,
                  });
                }}
                className="w-full accent-[#22D3EE] cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
                <span className="text-white/85">ווליום רקע לקבוצה שבפיגור (Ducking)</span>
                <span dir="ltr" className="tabular-nums font-hud font-bold text-white">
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
                <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
                  <span className="text-[#22D3EE]">עוצמת שמע קליק (שמאל)</span>
                  <span dir="ltr" className="tabular-nums font-hud font-bold text-white">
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
                <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
                  <span className="text-[#c084fc]">עוצמת שמע פייט (ימין)</span>
                  <span dir="ltr" className="tabular-nums font-hud font-bold text-white">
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
        </main>
      ) : !draft ? (
        /* ===================== TAB: עריכה — STORY EDITOR SQUARE CARDS GRID ===================== */
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 sm:px-10 py-8 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#22d3ee]/15 ring-1 ring-[#22d3ee]/35 flex items-center justify-center text-[#22d3ee]">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-wide">
                  סטודיו עריכת סיפורים
                </h2>
                <p className="text-xs text-white/50">
                  בחרו כרטיסיית סיפור לעריכת תמונות, סרטונים, סצנות ומסלולי הצבעה
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateNewStory}
              data-testid="admin-new-story-btn"
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#22d3ee] to-[#c084fc] text-[#09061a] font-display font-bold text-xs sm:text-sm hover:scale-[1.03] transition-transform shadow-[0_0_24px_rgba(34,211,238,0.28)]"
            >
              <Plus className="w-4 h-4" strokeWidth={2.6} />
              <span>סיפור חדש</span>
            </button>
          </div>

          {/* Square Editor Cards Grid (visually distinct from player Stories selection screen) */}
          <div
            data-testid="admin-story-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {stories.map((story) => {
              const thumbImage = story.coverImageUrl || '';
              const thumbVideo =
                story.prologueVideoUrl ||
                story.scenes?.[0]?.mainVideo ||
                story.scenes?.[0]?.actionVideoUrl ||
                '';
              const sceneCount = (story.scenes || []).length;

              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => openStoryForEdit(story)}
                  data-testid={`admin-story-item-${story.id}`}
                  className="group relative aspect-square rounded-2xl soft-glass p-4 flex flex-col justify-between text-right overflow-hidden ring-1 ring-white/12 hover:ring-[#22d3ee]/60 hover:-translate-y-1 transition-all duration-300 shadow-[0_16px_42px_rgba(6,4,22,0.55)]"
                >
                  {/* Technical Editor Corner Brackets */}
                  <span className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#22d3ee]/50 group-hover:border-[#22d3ee] transition-colors" />
                  <span className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#c084fc]/50 group-hover:border-[#c084fc] transition-colors" />

                  {/* Top Editor Badge Bar */}
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#22d3ee]/12 ring-1 ring-[#22d3ee]/30 text-[11px] font-display font-bold text-[#67e8f9]">
                      <Pencil className="w-3 h-3" />
                      <span>עורך</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] text-[11px] font-hud text-white/70">
                      <Film className="w-3 h-3 text-[#c084fc]" />
                      <span>{sceneCount} סצנות</span>
                    </span>
                  </div>

                  {/* Center Media Preview Window */}
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black/50 ring-1 ring-white/10 my-3">
                    {thumbImage ? (
                      <img
                        src={thumbImage}
                        alt={story.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : thumbVideo ? (
                      <video
                        src={thumbVideo}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full studio-canvas-bg flex items-center justify-center text-white/25">
                        <Film className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          story.coverImageUrl
                            ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                            : 'bg-black/60 text-white/45'
                        }`}
                      >
                        שער {story.coverImageUrl ? '✓' : '—'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          story.lobbyImageUrl
                            ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                            : 'bg-black/60 text-white/45'
                        }`}
                      >
                        לובי {story.lobbyImageUrl ? '✓' : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Title + Action Hint */}
                  <div className="w-full flex items-center justify-between gap-2 pt-1 border-t border-white/[0.08]">
                    <span className="text-base sm:text-lg font-display font-bold text-white/95 group-hover:text-white truncate">
                      {story.title}
                    </span>
                    <span className="shrink-0 w-7 h-7 rounded-lg bg-white/[0.06] group-hover:bg-[#22d3ee] text-white/60 group-hover:text-[#09061a] flex items-center justify-center transition-all">
                      <ChevronLeft className="w-4 h-4" />
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Add New Story Square Card */}
            <button
              type="button"
              onClick={handleCreateNewStory}
              className="group aspect-square rounded-2xl border-2 border-dashed border-white/15 hover:border-[#22d3ee]/60 bg-white/[0.02] hover:bg-white/[0.05] p-6 flex flex-col items-center justify-center gap-3 transition-all"
            >
              <div className="w-14 h-14 rounded-2xl bg-white/[0.06] group-hover:bg-[#22d3ee]/20 ring-1 ring-white/15 group-hover:ring-[#22d3ee]/50 flex items-center justify-center text-white/70 group-hover:text-[#22d3ee] transition-all">
                <Plus className="w-7 h-7" />
              </div>
              <span className="text-base font-display font-bold text-white/75 group-hover:text-white">
                יצירת סיפור חדש
              </span>
            </button>
          </div>
        </main>
      ) : (
        /* ===================== TAB: עריכה — STORY WORKSPACE + TIMELINE ===================== */
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 sm:px-10 py-6 flex flex-col justify-between gap-7 animate-fade-in">
          {/* Top Story Title Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-[220px]">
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveNode('images')}
                data-testid="story-images-shortcut-btn"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-display font-bold transition-all ${
                  activeNode === 'images'
                    ? 'bg-[#22d3ee] text-[#09061a]'
                    : 'bg-white/[0.06] text-white/80 hover:bg-white/15'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>תמונות הסיפור</span>
              </button>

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
          </div>

          {/* Focused Node Editor Panel */}
          <section className="flex-1 soft-glass rounded-2xl p-6 sm:p-8">
            {activeNode === 'images' && (
              <div className="space-y-6">
                <div className="pb-4 border-b border-white/[0.08]">
                  <h3 className="text-lg font-display font-bold text-white">תמונות הסיפור</h3>
                  <p className="text-xs text-white/55 mt-1">
                    העלאת תמונת שער למסך בחירת הסיפורים ותמונת רקע ייעודית למסך ההתחברות הטלפוני (לובי)
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <CleanMediaSlot
                    label="תמונת שער (Cover Image)"
                    hint="מוצגת בכרטיסיית הסיפור במסך בחירת הסיפורים"
                    accept="image/*"
                    objectFit="cover"
                    testId="story-cover-image-input"
                    value={draft.coverImageUrl || ''}
                    onChange={(url) => setDraft({ ...draft, coverImageUrl: url })}
                  />

                  <CleanMediaSlot
                    label="תמונת מסך טלפון / לובי (Lobby Image)"
                    hint="מוצגת כרקע במסך הצגת המספר וההתחברות הטלפונית"
                    accept="image/*"
                    objectFit="cover"
                    testId="story-lobby-image-input"
                    value={draft.lobbyImageUrl || ''}
                    onChange={(url) => setDraft({ ...draft, lobbyImageUrl: url })}
                  />
                </div>
              </div>
            )}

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
                    label="סרטון ניצחון סופי (אופציונלי)"
                    hint="מתנגן עם קונפטי ושם הקבוצה המנצחת ודועך בעדינות 5 שניות לפני סיומו"
                    value={draft.finalVictoryVideo || ''}
                    testId="story-final-victory-video-input"
                    onChange={(url) => setDraft({ ...draft, finalVictoryVideo: url })}
                  />
                </div>
              </div>
            )}

            {selectedScene && (
              <div className="space-y-7">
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
                        className="w-12 bg-transparent text-center font-hud font-bold text-white outline-none"
                      />
                    </div>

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

                {/* Optional Per-Scene Voting Question Input */}
                <div className="max-w-2xl rounded-xl bg-white/[0.03] ring-1 ring-white/10 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`scene-question-${selectedScene.id || selectedSceneIdx}`}
                      className="text-xs font-display font-bold text-[#FEF08A]"
                    >
                      שאלת ההצבעה על המסך (אופציונלי)
                    </label>
                    <span className="text-[11px] text-white/45">
                      מופיעה בענק ל-3.8 שניות בתחילת ההצבעה ונעלמת אוטומטית
                    </span>
                  </div>
                  <input
                    id={`scene-question-${selectedScene.id || selectedSceneIdx}`}
                    type="text"
                    data-testid="scene-question-input"
                    value={selectedScene.question || ''}
                    onChange={(e) =>
                      updateScene(selectedSceneIdx, {
                        ...selectedScene,
                        question: e.target.value,
                      })
                    }
                    placeholder="לדוגמה: לאן לפנות? / מה עושים עכשיו?"
                    className="w-full px-4 py-2.5 rounded-xl bg-black/35 ring-1 ring-white/12 focus:ring-[#FACC15]/70 outline-none text-base font-display font-bold text-white placeholder:text-white/30 transition-all"
                  />
                </div>

                {/* Visual Choice SVG Polygon Highlight Editor (Choice 1 = Neon Yellow, Choice 2 = Neon Cyan) */}
                {selectedScene.mainVideo && (
                  <PolygonHighlightEditor
                    videoUrl={selectedScene.mainVideo}
                    timerDuration={selectedScene.timerDuration ?? 15}
                    choice1Polygon={selectedScene.choice1Polygon || []}
                    choice2Polygon={selectedScene.choice2Polygon || []}
                    choice1Label={selectedScene.choice1Label}
                    choice2Label={selectedScene.choice2Label}
                    onChangePolygon={(choiceNum, nextPts) =>
                      updateScene(selectedSceneIdx, {
                        ...selectedScene,
                        [choiceNum === 1 ? 'choice1Polygon' : 'choice2Polygon']: nextPts,
                      })
                    }
                  />
                )}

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
                                <span className="w-7 h-7 rounded-lg bg-white text-[#06070C] font-hud font-black text-xs flex items-center justify-center shrink-0">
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
                              <span className="w-7 h-7 rounded-lg bg-white text-[#06070C] font-hud font-black text-xs flex items-center justify-center shrink-0">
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
                label="תמונות (שער ולובי)"
                imageUrl={draft.coverImageUrl || draft.lobbyImageUrl}
                active={activeNode === 'images'}
                onClick={() => setActiveNode('images')}
                testId="timeline-node-images"
              />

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
        className="pointer-events-none fixed bottom-3.5 left-5 z-20 select-none text-[11px] font-hud font-medium tracking-wider text-white/30 whitespace-pre"
      >
        ClickFight 2.0  Beekrav©
      </footer>
    </div>
  );
}
