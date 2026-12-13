import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api, socket } from './api.js';
import { sfx } from './soundEffects.js';
import { applyThemeHue, applyThemeId, loadLocalThemeId, saveLocalThemeId } from './themeHue.js';
import {
  DEFAULT_VIDEO_DISPLAY,
  loadLocalVideoDisplay,
  saveLocalVideoDisplay,
} from './videoDisplay.js';
import {
  loadClientBackup,
  saveClientBackup,
  isFactoryDefaultStories,
} from './localBackup.js';
import {
  collectStoryVideoUrls,
  preloadStoryVideos,
  isStoryPreloaded,
  revokeStoryVideos,
  getVideoBlobMap,
} from './storyPreloader.js';
import SplashLoading from './components/SplashLoading.jsx';
import TransitionLoader, {
  isImageAssetUrl,
  preloadAndDecodeImage,
  ensureLobbyFontsReady,
} from './components/TransitionLoader.jsx';
import MainMenu from './components/MainMenu.jsx';
import Screen1Home from './components/Screen1Home.jsx';
import Screen3Prologue from './components/Screen3Prologue.jsx';
import Screen2Lobby from './components/Screen2Lobby.jsx';
import Screen4SplitGame from './components/Screen4SplitGame.jsx';
import AdminEditor from './components/AdminEditor.jsx';

const INITIAL_VOTES = {
  click: { choice1: 0, choice2: 0, total: 0, pct1: 50, pct2: 50, round: 1 },
  fight: { choice1: 0, choice2: 0, total: 0, pct1: 50, pct2: 50, round: 1 },
};

const ASSET_GATED_SCREENS = new Set(['stories', 'lobby', 'prologue', 'game']);

export default function App() {
  // Screens: 'menu' -> 'stories' -> 'prologue' -> 'lobby' -> 'game' (4 + 5 Winner) | 'admin'
  const [showSplash, setShowSplash] = useState(true);
  const [screen, setScreen] = useState('menu');
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Reusable asset-gated transition loading screen state
  const [loader, setLoader] = useState({
    active: false,
    fadingOut: false,
    progress: 0,
    targetScreen: '',
    statusText: '',
  });
  const [videoBlobMap, setVideoBlobMap] = useState({});
  const [preloadedStoryId, setPreloadedStoryId] = useState(null);
  const preloadedStoryIdRef = useRef(null);
  preloadedStoryIdRef.current = preloadedStoryId;

  const [stories, setStories] = useState([]);
  const [selectedStoryId, setSelectedStoryId] = useState(null);
  const [settings, setSettings] = useState(() => ({
    phoneNumber: '077-800-5590',
    ivrPrompt: '',
    defaultVoteDuration: 15,
    teamIntroDuration: 4,
    sfxVolume: 0.75,
    customLogoUrl: '',
    customBackgroundUrl: '',
    duckingVolume: 0.35,
    clickVolume: 1.0,
    fightVolume: 1.0,
    gameplayAudioUrl: '',
    gameplayAudioVolume: 0.45,
    victoryAudioUrl: '',
    victoryAudioVolume: 0.8,
    victoryExpandDelaySec: 0,
    themeHueShift: 0,
    themeId: loadLocalThemeId() || 'classic',
    ...DEFAULT_VIDEO_DISPLAY,
    ...(loadLocalVideoDisplay() || {}),
  }));
  const [lobby, setLobby] = useState({ click: 0, fight: 0, total: 0 });
  const [votes, setVotes] = useState(INITIAL_VOTES);

  const transitionTimerRef = useRef(null);
  const loaderTimersRef = useRef([]);
  const transitionSeqRef = useRef(0);
  const mountedScreenReadyRef = useRef(null);

  const storiesRef = useRef(stories);
  const settingsRef = useRef(settings);
  const selectedStoryIdRef = useRef(selectedStoryId);
  storiesRef.current = stories;
  settingsRef.current = settings;
  selectedStoryIdRef.current = selectedStoryId;

  const selectedStory = stories.find((s) => s.id === selectedStoryId) || stories[0] || null;
  // Only hold playback for the INCOMING target screen (never for the departing screen, preventing Prologue frame-0 flash!)
  const holdMediaPlayback =
    loader.active && !loader.fadingOut && loader.targetScreen === screen;

  // Apply saved global theme hue & themeId (the Admin editor previews changes live on top of this)
  useEffect(() => {
    applyThemeHue(settings.themeHueShift);
  }, [settings.themeHueShift]);

  useEffect(() => {
    const nextTheme = settings.themeId || 'classic';
    applyThemeId(nextTheme);
    saveLocalThemeId(nextTheme);
  }, [settings.themeId]);

  // Sync global SFX volume from settings
  useEffect(() => {
    sfx.setVolume(settings.sfxVolume ?? 0.75);
  }, [settings.sfxVolume]);

  // Global delegated electronic UI SFX (crisp button clicks + subtle hover ticks across all screens)
  useEffect(() => {
    const INTERACTIVE_SELECTOR = 'button:not(:disabled), [role="button"], a[href]';
    let lastHoveredEl = null;

    const handleUnlock = () => sfx.unlock();

    const handleClick = (e) => {
      sfx.unlock();
      const target = e.target?.closest?.(INTERACTIVE_SELECTOR);
      if (!target || target.dataset?.noSfx === 'true' || target.dataset?.noClickSfx === 'true') {
        return;
      }
      sfx.click();
    };

    const handlePointerOver = (e) => {
      const target = e.target?.closest?.(INTERACTIVE_SELECTOR);
      if (!target) {
        lastHoveredEl = null;
        return;
      }
      if (target === lastHoveredEl) return;
      lastHoveredEl = target;
      if (target.dataset?.noSfx === 'true') return;
      sfx.hover();
    };

    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    document.addEventListener('click', handleClick, true);
    document.addEventListener('pointerover', handlePointerOver, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('pointerover', handlePointerOver);
    };
  }, []);

  const clearLoaderTimers = useCallback(() => {
    loaderTimersRef.current.forEach((id) => clearTimeout(id));
    loaderTimersRef.current = [];
  }, []);

  const scheduleLoaderTimer = useCallback((fn, ms) => {
    const id = setTimeout(() => {
      loaderTimersRef.current = loaderTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    loaderTimersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.getStories(),
      api.getSettings(),
      api.getSession(),
      api.getHealth().catch(() => null),
    ])
      .then(async ([storiesData, settingsData, sessionData, healthData]) => {
        if (!mounted) return;
        const localDisplay = loadLocalVideoDisplay();
        const clientBackup = loadClientBackup();
        const serverIsEphemeral = !healthData?.storage?.persistent;

        // Secondary client-side fallback: if an ephemeral Render deploy reset stories back to the
        // untouched factory demo while this browser has saved user stories in localStorage, restore automatically!
        let finalStories = storiesData;
        let finalSettings = {
          ...settingsData,
          ...(localDisplay || {}),
        };

        if (
          serverIsEphemeral &&
          isFactoryDefaultStories(storiesData) &&
          Array.isArray(clientBackup?.stories) &&
          clientBackup.stories.length > 0 &&
          !isFactoryDefaultStories(clientBackup.stories)
        ) {
          try {
            const restored = await api.importBackup({
              stories: clientBackup.stories,
              settings: clientBackup.settings
                ? { ...clientBackup.settings, ...(localDisplay || {}) }
                : finalSettings,
            });
            if (!mounted) return;
            finalStories = restored.stories || clientBackup.stories;
            finalSettings = {
              ...(restored.settings || finalSettings),
              ...(localDisplay || {}),
            };
          } catch {
            // Even if server sync fails, still display browser-mirrored stories cleanly
            finalStories = clientBackup.stories;
            if (clientBackup.settings) {
              finalSettings = { ...clientBackup.settings, ...(localDisplay || {}) };
            }
          }
        } else if (!isFactoryDefaultStories(storiesData)) {
          saveClientBackup({ stories: storiesData, settings: finalSettings });
        }

        setStories(finalStories);
        if (finalStories[0]) setSelectedStoryId(finalStories[0].id);
        setSettings((prev) => ({
          ...prev,
          ...finalSettings,
        }));
        if (sessionData.lobby) setLobby(sessionData.lobby);
        if (sessionData.votes) setVotes(sessionData.votes);
      })
      .catch((err) => console.error('Failed initial load:', err));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onSessionState = (state) => {
      if (state.lobby) setLobby(state.lobby);
      if (state.votes) setVotes(state.votes);
    };
    const onLobbyUpdate = (nextLobby) => setLobby(nextLobby);
    const onVotesUpdate = (nextVotes) => setVotes(nextVotes);
    const onStoriesUpdate = (nextStories) => {
      setStories(nextStories);
      saveClientBackup({ stories: nextStories });
    };
    const onSettingsUpdate = (nextSettings) => {
      setSettings((prev) => {
        const merged = { ...prev, ...nextSettings };
        saveClientBackup({ settings: merged });
        return merged;
      });
    };

    socket.on('session:state', onSessionState);
    socket.on('lobby:update', onLobbyUpdate);
    socket.on('votes:update', onVotesUpdate);
    socket.on('stories:update', onStoriesUpdate);
    socket.on('settings:update', onSettingsUpdate);

    return () => {
      socket.off('session:state', onSessionState);
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('votes:update', onVotesUpdate);
      socket.off('stories:update', onStoriesUpdate);
      socket.off('settings:update', onSettingsUpdate);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      clearLoaderTimers();
      revokeStoryVideos();
    };
  }, [clearLoaderTimers]);

  // Invoked by Screen3Prologue / Screen4SplitGame once their initial video(s) reach readyState >= 3 (canplay)
  const handleMountedScreenReady = useCallback(() => {
    const resolve = mountedScreenReadyRef.current;
    if (resolve) {
      mountedScreenReadyRef.current = null;
      resolve();
    }
  }, []);

  const handleMountedScreenProgress = useCallback((pct) => {
    setLoader((prev) =>
      prev.active && !prev.fadingOut
        ? { ...prev, progress: Math.max(prev.progress, Math.min(94, pct)) }
        : prev
    );
  }, []);

  // Unified transition controller:
  // - Major asset-heavy screens ('stories', 'lobby', 'prologue', 'game') show TransitionLoader
  //   and only reveal the target screen once its required images/fonts/videos are ready.
  // - Lightweight screens ('menu', 'admin') use the quick fade+scale transition.
  const transitionTo = useCallback(
    (nextScreen, beforeSwitch, options = {}) => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      clearLoaderTimers();
      mountedScreenReadyRef.current = null;
      const seq = ++transitionSeqRef.current;

      if (!ASSET_GATED_SCREENS.has(nextScreen)) {
        setLoader({ active: false, fadingOut: false, progress: 0, targetScreen: '', statusText: '' });
        setIsTransitioning(true);
        transitionTimerRef.current = setTimeout(() => {
          if (seq !== transitionSeqRef.current) return;
          beforeSwitch?.();
          setScreen(nextScreen);
          requestAnimationFrame(() => {
            setIsTransitioning(false);
          });
        }, 220);
        return;
      }

      // Show clean TransitionLoader immediately
      setIsTransitioning(false);
      setLoader({
        active: true,
        fadingOut: false,
        progress: 6,
        targetScreen: nextScreen,
        statusText: '',
      });

      const finishReveal = () => {
        if (seq !== transitionSeqRef.current) return;
        setLoader((prev) => ({ ...prev, progress: 100 }));
        scheduleLoaderTimer(() => {
          if (seq !== transitionSeqRef.current) return;
          // Flipping fadingOut=true releases holdMediaPlayback immediately so video starts at 0.00s as overlay lifts
          sfx.screenReveal();
          setLoader((prev) => ({ ...prev, fadingOut: true }));
        }, 120);
        scheduleLoaderTimer(() => {
          if (seq !== transitionSeqRef.current) return;
          setLoader({ active: false, fadingOut: false, progress: 0, targetScreen: '', statusText: '' });
        }, 560);
      };

      const bumpProgress = (targetPct) => {
        if (seq !== transitionSeqRef.current) return;
        setLoader((prev) =>
          prev.active && !prev.fadingOut
            ? { ...prev, progress: Math.max(prev.progress, Math.min(94, targetPct)) }
            : prev
        );
      };

      // Allow loader overlay to cover cleanly before mounting target screen underneath
      scheduleLoaderTimer(() => {
        if (seq !== transitionSeqRef.current) return;

        const currentStories = storiesRef.current;
        const currentSettings = settingsRef.current;
        const targetStory =
          options.story ||
          currentStories.find((s) => s.id === selectedStoryIdRef.current) ||
          currentStories[0] ||
          null;

        const minDisplayPromise = new Promise((r) => scheduleLoaderTimer(r, 320));

        // 1. STORIES SCREEN: preload & decode() all story coverImageUrl images before reveal
        if (nextScreen === 'stories') {
          beforeSwitch?.();
          setScreen('stories');

          const imageUrls = Array.from(
            new Set(
              [
                ...currentStories.map((s) => s.coverImageUrl),
                currentSettings.customBackgroundUrl,
                currentSettings.customLogoUrl,
              ].filter(isImageAssetUrl)
            )
          );

          if (imageUrls.length === 0) {
            bumpProgress(88);
            minDisplayPromise.then(finishReveal);
            return;
          }

          let doneCount = 0;
          const tasks = imageUrls.map((url) =>
            preloadAndDecodeImage(url, 3500).then(() => {
              doneCount += 1;
              bumpProgress(22 + Math.round((doneCount / imageUrls.length) * 70));
            })
          );

          Promise.race([
            Promise.all([Promise.all(tasks), minDisplayPromise]),
            new Promise((r) => scheduleLoaderTimer(r, 4000)),
          ]).then(finishReveal);
          return;
        }

        // 2. PHONE LOBBY SCREEN: preload & decode() lobbyImageUrl + ensure Orbitron/Karantina lobby fonts ready
        if (nextScreen === 'lobby') {
          beforeSwitch?.();
          setScreen('lobby');

          const imageUrls = Array.from(
            new Set(
              [
                targetStory?.lobbyImageUrl,
                !targetStory?.lobbyImageUrl ? currentSettings.customBackgroundUrl : '',
              ].filter(isImageAssetUrl)
            )
          );

          const totalSteps = imageUrls.length + 1; // +1 for lobby fonts
          let doneCount = 0;
          const stepDone = () => {
            doneCount += 1;
            bumpProgress(24 + Math.round((doneCount / totalSteps) * 68));
          };

          const imageTasks = imageUrls.map((url) =>
            preloadAndDecodeImage(url, 3500).then(stepDone)
          );
          const fontTask = ensureLobbyFontsReady(2500).then(stepDone);

          Promise.race([
            Promise.all([Promise.all([...imageTasks, fontTask]), minDisplayPromise]),
            new Promise((r) => scheduleLoaderTimer(r, 4000)),
          ]).then(finishReveal);
          return;
        }

        // 3. PROLOGUE / GAMEPLAY:
        //    First download ALL unique video URLs for this story into in-memory Blob URLs (2 at a time)
        //    showing real progress ("טוען סרטונים... X/Y"), then mount screen reading 100% from RAM!
        if (nextScreen === 'prologue' || nextScreen === 'game') {
          const totalVideos = collectStoryVideoUrls(targetStory).length;
          const needsFullPreload = totalVideos > 0 && !isStoryPreloaded(targetStory);

          const mountAndRevealFromRam = () => {
            if (seq !== transitionSeqRef.current) return;
            const videoReadyPromise = new Promise((resolve) => {
              mountedScreenReadyRef.current = resolve;
            });

            beforeSwitch?.();
            setScreen(nextScreen);
            bumpProgress(needsFullPreload ? 96 : 45);

            // Because videos are already cached as local RAM Blob URLs, readyState >= 3 arrives in milliseconds
            const maxWaitMs = nextScreen === 'game' ? 4500 : 3500;
            Promise.race([
              Promise.all([videoReadyPromise, minDisplayPromise]),
              new Promise((r) => scheduleLoaderTimer(r, maxWaitMs)),
            ]).then(() => {
              mountedScreenReadyRef.current = null;
              finishReveal();
            });
          };

          if (needsFullPreload) {
            // Only revoke old blobs when switching to a different storyId
            if (preloadedStoryIdRef.current && preloadedStoryIdRef.current !== targetStory?.id) {
              revokeStoryVideos();
              setVideoBlobMap({});
              setPreloadedStoryId(null);
            }

            setLoader((prev) => ({
              ...prev,
              progress: 8,
              statusText: `טוען סרטונים... 0/${totalVideos}`,
            }));

            preloadStoryVideos(targetStory, {
              concurrency: 2,
              onProgress: ({ loaded, total, pct }) => {
                if (seq !== transitionSeqRef.current) return;
                setLoader((prev) =>
                  prev.active && !prev.fadingOut
                    ? {
                        ...prev,
                        progress: Math.max(8, Math.min(95, Math.round(8 + pct * 0.87))),
                        statusText: `טוען סרטונים... ${loaded}/${total}`,
                      }
                    : prev
                );
              },
            }).then((nextBlobMap) => {
              if (seq !== transitionSeqRef.current) return;
              setVideoBlobMap(nextBlobMap);
              setPreloadedStoryId(targetStory?.id || null);
              mountAndRevealFromRam();
            });
          } else {
            // Same story already 100% cached in RAM — sync map & skip download completely!
            setVideoBlobMap({ ...getVideoBlobMap() });
            if (targetStory?.id) setPreloadedStoryId(targetStory.id);
            mountAndRevealFromRam();
          }
        }
      }, 140);
    },
    [clearLoaderTimers, scheduleLoaderTimer]
  );

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Global keyboard shortcut: F (outside text inputs) or Ctrl+Shift+F toggles fullscreen
  useEffect(() => {
    const onKeyDown = (e) => {
      const key = (e.key || '').toLowerCase();
      const isCtrlShiftF =
        (e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'f' || e.code === 'KeyF');
      if (isCtrlShiftF) {
        e.preventDefault();
        handleToggleFullscreen();
        return;
      }

      const target = e.target;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (
        !isEditable &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (key === 'f' || key === 'כ' || e.code === 'KeyF')
      ) {
        e.preventDefault();
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFullscreen]);

  // Keep the last story's videoBlobMap cached in RAM when navigating back to Menu, Stories, or Settings
  // so re-entering the same story is instant (blobs are only revoked when switching to a different storyId).
  const handleOpenStories = useCallback(() => {
    sfx.modalOpen();
    transitionTo('stories');
  }, [transitionTo]);

  const handleBackToStories = useCallback(() => {
    sfx.modalClose();
    transitionTo('stories');
  }, [transitionTo]);

  const handleSelectStory = useCallback(
    (story) => {
      sfx.modalOpen();
      transitionTo(
        'prologue',
        () => {
          setSelectedStoryId(story.id);
        },
        { story }
      );
    },
    [transitionTo]
  );

  const handlePrologueComplete = useCallback(() => {
    transitionTo('lobby');
  }, [transitionTo]);

  const handleStartGame = useCallback(() => {
    sfx.modalOpen();
    transitionTo('game', () => {
      socket.emit('team:resetVotes', { team: 'click' });
      socket.emit('team:resetVotes', { team: 'fight' });
    });
  }, [transitionTo]);

  const handleResetSession = useCallback(() => {
    api.resetSession().catch(console.error);
  }, []);

  const handlePlayAgain = useCallback(() => {
    // Cleanly reset votes & game progress and return to Lobby using the already-cached videoBlobMap (zero re-download)
    transitionTo('lobby', () => {
      setVotes(INITIAL_VOTES);
      socket.emit('team:resetVotes', { team: 'click', sceneIndex: 0 });
      socket.emit('team:resetVotes', { team: 'fight', sceneIndex: 0 });
    });
  }, [transitionTo]);

  const handleBackToMenu = useCallback(() => {
    sfx.modalClose();
    transitionTo('menu');
  }, [transitionTo]);

  const handleOpenAdmin = useCallback(() => {
    sfx.modalOpen();
    transitionTo('admin');
  }, [transitionTo]);

  const handleVideoDisplayUpdate = useCallback((patch, persistRemote = false) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveLocalVideoDisplay(next);
      if (persistRemote) {
        api
          .updateSettings({
            videoScale: next.videoScale,
            videoOffsetX: next.videoOffsetX,
            videoOffsetY: next.videoOffsetY,
            videoFitMode: next.videoFitMode,
          })
          .catch(() => {});
      }
      return next;
    });
  }, []);

  let content;
  if (screen === 'admin') {
    content = (
      <AdminEditor
        stories={stories}
        settings={settings}
        onClose={handleBackToMenu}
        onStoriesChanged={(nextStories) => {
          setStories(nextStories);
          saveClientBackup({ stories: nextStories });
        }}
        onSettingsChanged={(next) => {
          saveLocalVideoDisplay(next);
          setSettings((prev) => {
            const merged = { ...prev, ...next };
            saveClientBackup({ settings: merged });
            return merged;
          });
        }}
      />
    );
  } else if (screen === 'stories') {
    content = (
      <Screen1Home
        stories={stories}
        settings={settings}
        onBack={handleBackToMenu}
        onSelectStory={handleSelectStory}
      />
    );
  } else if (screen === 'prologue' && selectedStory) {
    content = (
      <Screen3Prologue
        story={selectedStory}
        settings={settings}
        videoBlobMap={videoBlobMap}
        holdPlayback={holdMediaPlayback}
        onReady={handleMountedScreenReady}
        onBack={handleBackToStories}
        onComplete={handlePrologueComplete}
      />
    );
  } else if (screen === 'lobby' && selectedStory) {
    content = (
      <Screen2Lobby
        story={selectedStory}
        settings={settings}
        lobby={lobby}
        onBack={handleBackToStories}
        onStartGame={handleStartGame}
        onResetSession={handleResetSession}
        onOpenAdmin={handleOpenAdmin}
        onToggleFullscreen={handleToggleFullscreen}
      />
    );
  } else if (screen === 'game' && selectedStory) {
    content = (
      <Screen4SplitGame
        story={selectedStory}
        settings={settings}
        votes={votes}
        videoBlobMap={videoBlobMap}
        holdPlayback={holdMediaPlayback}
        onReady={handleMountedScreenReady}
        onLoadProgress={handleMountedScreenProgress}
        onVideoDisplayChange={handleVideoDisplayUpdate}
        onPlayAgain={handlePlayAgain}
        onBackToHome={handleBackToMenu}
      />
    );
  } else {
    content = (
      <MainMenu
        settings={settings}
        onOpenStories={handleOpenStories}
        onOpenAdmin={handleOpenAdmin}
        onToggleFullscreen={handleToggleFullscreen}
      />
    );
  }

  return (
    <div
      data-theme={settings?.themeId || 'classic'}
      className="min-h-screen bg-[#0e0a26] overflow-x-hidden"
    >
      {/* Smooth View Wrapper */}
      <div
        key={screen}
        className={`min-h-screen transition-all duration-500 ease-out will-change-transform ${
          isTransitioning
            ? 'opacity-0 scale-[0.985] pointer-events-none'
            : 'opacity-100 scale-100'
        }`}
      >
        {content}
      </div>

      {/* Reusable Asset-Gated Screen Transition Loader (Matches SplashLoading 1:1) */}
      <TransitionLoader
        visible={loader.active}
        fadingOut={loader.fadingOut}
        progress={loader.progress}
        targetScreen={loader.targetScreen}
        statusText={loader.statusText}
        themeId={settings.themeId}
      />

      {/* Initial Splash / Loading Screen preloads critical UI assets & fades out smoothly over MainMenu */}
      {showSplash && (
        <SplashLoading
          customLogoUrl={settings.customLogoUrl}
          customBackgroundUrl={settings.customBackgroundUrl}
          themeId={settings.themeId}
          onComplete={() => {
            sfx.screenReveal();
            setShowSplash(false);
          }}
        />
      )}
    </div>
  );
}
