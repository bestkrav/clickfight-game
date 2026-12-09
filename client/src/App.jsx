import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api, socket } from './api.js';
import {
  DEFAULT_VIDEO_DISPLAY,
  loadLocalVideoDisplay,
  saveLocalVideoDisplay,
} from './videoDisplay.js';
import SplashLoading from './components/SplashLoading.jsx';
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

export default function App() {
  // Screens: 'menu' -> 'stories' -> 'prologue' -> 'lobby' -> 'game' (4 + 5 Winner) | 'admin'
  const [showSplash, setShowSplash] = useState(true);
  const [screen, setScreen] = useState('menu');
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [stories, setStories] = useState([]);
  const [selectedStoryId, setSelectedStoryId] = useState(null);
  const [settings, setSettings] = useState(() => ({
    phoneNumber: '077-800-5590',
    ivrPrompt: '',
    defaultVoteDuration: 15,
    teamIntroDuration: 4,
    customLogoUrl: '',
    customBackgroundUrl: '',
    duckingVolume: 0.35,
    clickVolume: 1.0,
    fightVolume: 1.0,
    ...DEFAULT_VIDEO_DISPLAY,
    ...(loadLocalVideoDisplay() || {}),
  }));
  const [lobby, setLobby] = useState({ click: 0, fight: 0, total: 0 });
  const [votes, setVotes] = useState(INITIAL_VOTES);

  const transitionTimerRef = useRef(null);
  const selectedStory = stories.find((s) => s.id === selectedStoryId) || stories[0] || null;

  useEffect(() => {
    let mounted = true;
    Promise.all([api.getStories(), api.getSettings(), api.getSession()])
      .then(([storiesData, settingsData, sessionData]) => {
        if (!mounted) return;
        setStories(storiesData);
        if (storiesData[0]) setSelectedStoryId(storiesData[0].id);
        const localDisplay = loadLocalVideoDisplay();
        setSettings((prev) => ({
          ...prev,
          ...settingsData,
          ...(localDisplay || {}),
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
    const onStoriesUpdate = (nextStories) => setStories(nextStories);
    const onSettingsUpdate = (nextSettings) => setSettings((prev) => ({ ...prev, ...nextSettings }));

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
    };
  }, []);

  // Smooth Fade + Subtle Scale Screen Transition (~0.5s ease-out)
  const transitionTo = useCallback((nextScreen, beforeSwitch) => {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    setIsTransitioning(true);
    transitionTimerRef.current = setTimeout(() => {
      beforeSwitch?.();
      setScreen(nextScreen);
      requestAnimationFrame(() => {
        setIsTransitioning(false);
      });
    }, 240);
  }, []);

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
      const isCtrlShiftF = (e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'f' || e.code === 'KeyF');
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

      if (!isEditable && !e.ctrlKey && !e.metaKey && !e.altKey && (key === 'f' || key === 'כ' || e.code === 'KeyF')) {
        e.preventDefault();
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleFullscreen]);

  const handleOpenStories = useCallback(() => {
    transitionTo('stories');
  }, [transitionTo]);

  const handleSelectStory = useCallback(
    (story) => {
      transitionTo('prologue', () => {
        setSelectedStoryId(story.id);
      });
    },
    [transitionTo]
  );

  const handlePrologueComplete = useCallback(() => {
    transitionTo('lobby');
  }, [transitionTo]);

  const handleStartGame = useCallback(() => {
    transitionTo('game', () => {
      socket.emit('team:resetVotes', { team: 'click' });
      socket.emit('team:resetVotes', { team: 'fight' });
    });
  }, [transitionTo]);

  const handleResetSession = useCallback(() => {
    api.resetSession().catch(console.error);
  }, []);

  const handleBackToMenu = useCallback(() => {
    transitionTo('menu');
  }, [transitionTo]);

  const handleOpenAdmin = useCallback(() => {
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
        onStoriesChanged={setStories}
        onSettingsChanged={(next) => {
          saveLocalVideoDisplay(next);
          setSettings((prev) => ({ ...prev, ...next }));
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
        onBack={handleOpenStories}
        onComplete={handlePrologueComplete}
      />
    );
  } else if (screen === 'lobby' && selectedStory) {
    content = (
      <Screen2Lobby
        story={selectedStory}
        settings={settings}
        lobby={lobby}
        onBack={handleOpenStories}
        onStartGame={handleStartGame}
        onResetSession={handleResetSession}
      />
    );
  } else if (screen === 'game' && selectedStory) {
    content = (
      <Screen4SplitGame
        story={selectedStory}
        settings={settings}
        votes={votes}
        onVideoDisplayChange={handleVideoDisplayUpdate}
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
    <div className="min-h-screen bg-[#0e0a26] overflow-x-hidden">
      {/* Smooth Fade + Subtle Scale View Wrapper (~0.5s ease-out) */}
      <div
        key={screen}
        className={`min-h-screen transition-all duration-500 ease-out will-change-transform ${
          isTransitioning
            ? 'opacity-0 scale-[0.985] pointer-events-none'
            : 'opacity-100 scale-100 animate-page-enter'
        }`}
      >
        {content}
      </div>

      {/* Initial Splash / Loading Screen preloads critical UI assets & fades out smoothly over MainMenu */}
      {showSplash && (
        <SplashLoading
          customLogoUrl={settings.customLogoUrl}
          customBackgroundUrl={settings.customBackgroundUrl}
          onComplete={() => setShowSplash(false)}
        />
      )}
    </div>
  );
}
