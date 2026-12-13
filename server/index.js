import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient } from 'socket.io-client';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { Readable } from 'stream';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const archiverMod = require('archiver');
const unzipper = require('unzipper');

function createZipArchive() {
  if (typeof archiverMod === 'function') {
    return archiverMod('zip', { store: true });
  }
  if (typeof archiverMod?.ZipArchive === 'function') {
    return new archiverMod.ZipArchive({ store: true });
  }
  throw new Error('Unsupported archiver export shape');
}
import {
  ROOT_DIR,
  UPLOADS_DIR,
  ensureDirectories,
  loadStories,
  getStoryById,
  createStory,
  updateStory,
  deleteStory,
  loadSettings,
  saveSettings,
  initStore,
  getStorageInfo,
  exportBackup,
  importBackup,
  collectLocalMediaForZip,
  isUsingReleaseCdn,
  toPublicMediaUrl,
  mapStoryMediaUrls,
  mapSettingsMediaUrls,
} from './store.js';
import { GameManager } from './gameManager.js';

ensureDirectories();

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

const gameManager = new GameManager();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Same-origin stream proxy for GitHub Releases video assets so client fetch() can cache them
// into in-memory Blob URLs without cross-origin CORS restrictions (strictly allowlisted to this repo's releases).
const ALLOWED_RELEASE_PREFIX = 'https://github.com/bestkrav/clickfight-game/releases/download/';
app.get('/api/video-blob', async (req, res) => {
  const targetUrl = String(req.query?.url || '').trim();
  if (!targetUrl.startsWith(ALLOWED_RELEASE_PREFIX)) {
    return res.status(400).json({ error: 'URL not in allowed release assets scope' });
  }
  const controller = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    const upstream = await fetch(targetUrl, {
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).end();
    }
    const contentLength = upstream.headers.get('content-length');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(err?.name === 'AbortError' ? 499 : 502).end();
    }
  }
});

// On Render (or USE_GITHUB_RELEASES=true), redirect any /uploads/* video request present in the GitHub Release straight to the CDN
app.use('/uploads', (req, res, next) => {
  if (isUsingReleaseCdn()) {
    const publicUrl = toPublicMediaUrl(`/uploads${req.path}`);
    if (publicUrl && publicUrl.startsWith('http')) {
      return res.redirect(302, publicUrl);
    }
  }
  return next();
});

// Serve local uploaded videos with instant byte-range support
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    acceptRanges: true,
    etag: true,
    maxAge: '1h',
  })
);

// Multer local disk storage for video uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirectories();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.mp4') || '.mp4';
    const base = path
      .basename(file.originalname || 'video', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}-${base || 'clip'}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB for high-res local projector videos
  },
});

// Disk-backed multer for full .zip backups (keeps RAM low even for large multi-video archives)
const zipUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, os.tmpdir()),
    filename: (_req, _file, cb) =>
      cb(null, `clickfight-backup-${Date.now()}-${Math.round(Math.random() * 1e6)}.zip`),
  }),
  limits: {
    fileSize: 1500 * 1024 * 1024, // 1.5GB max zip backup
  },
});

// ========================
// Health Check & Backup / Restore API
// ========================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'clickfight-server',
    storage: getStorageInfo(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/backup', (_req, res) => {
  res.json({
    ...exportBackup(),
    storage: getStorageInfo(),
  });
});

app.post('/api/backup/import', async (req, res) => {
  try {
    const { stories, settings } = await importBackup(req.body || {});
    const publicStories = stories.map((s) => mapStoryMediaUrls(s, toPublicMediaUrl));
    const publicSettings = mapSettingsMediaUrls(settings, toPublicMediaUrl);
    io.emit('stories:update', publicStories);
    io.emit('settings:update', publicSettings);
    res.json({
      ok: true,
      stories: publicStories,
      settings: publicSettings,
      storage: getStorageInfo(),
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'Invalid backup payload' });
  }
});

// Full Backup (.zip) Export: packages backup.json + all local uploaded media files in STORE mode (zero CPU/RAM bloat)
app.get('/api/backup/zip', (_req, res) => {
  try {
    const backup = exportBackup();
    const localMediaFiles = collectLocalMediaForZip(backup);
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="clickfight-full-backup-${dateStr}.zip"`
    );

    const archive = createZipArchive();
    archive.on('error', (err) => {
      console.error('[Backup ZIP] Export error:', err);
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: 'Failed to build ZIP backup' });
      } else {
        res.end();
      }
    });

    archive.pipe(res);
    archive.append(JSON.stringify(backup, null, 2), { name: 'backup.json' });

    for (const file of localMediaFiles) {
      archive.file(file.absPath, { name: file.zipEntryName });
    }

    archive.finalize();
  } catch (err) {
    console.error('[Backup ZIP] Unexpected export error:', err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: err.message || 'Failed to export ZIP backup' });
    }
  }
});

// Full Backup (.zip) Import: restores all local uploaded videos/images into UPLOADS_DIR + restores backup.json
app.post('/api/backup/import-zip', zipUpload.single('backup'), async (req, res) => {
  const tmpZipPath = req.file?.path;
  if (!tmpZipPath) {
    return res.status(400).json({ ok: false, error: 'לא נבחר קובץ ZIP לשחזור' });
  }

  try {
    ensureDirectories();
    const directory = await unzipper.Open.file(tmpZipPath);
    let backupPayload = null;
    let restoredMediaCount = 0;
    const uploadsRoot = path.resolve(UPLOADS_DIR);

    for (const entry of directory.files) {
      if (entry.type === 'Directory') continue;
      const cleanName = String(entry.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (!cleanName || cleanName.includes('..')) continue;

      if (cleanName === 'backup.json') {
        const buf = await entry.buffer();
        backupPayload = JSON.parse(buf.toString('utf-8'));
      } else if (cleanName.startsWith('uploads/')) {
        const rel = cleanName.slice('uploads/'.length);
        if (!rel || rel.includes('..')) continue;
        const targetPath = path.resolve(uploadsRoot, rel);
        if (!targetPath.startsWith(uploadsRoot + path.sep) && targetPath !== uploadsRoot) {
          continue;
        }
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        await new Promise((resolve, reject) => {
          const out = fs.createWriteStream(targetPath);
          entry.stream().on('error', reject).pipe(out).on('finish', resolve).on('error', reject);
        });
        restoredMediaCount += 1;
      }
    }

    if (!backupPayload) {
      return res.status(400).json({ ok: false, error: 'קובץ ה-ZIP אינו מכיל backup.json תקין' });
    }

    const { stories, settings } = await importBackup(backupPayload);
    const publicStories = stories.map((s) => mapStoryMediaUrls(s, toPublicMediaUrl));
    const publicSettings = mapSettingsMediaUrls(settings, toPublicMediaUrl);
    io.emit('stories:update', publicStories);
    io.emit('settings:update', publicSettings);

    res.json({
      ok: true,
      stories: publicStories,
      settings: publicSettings,
      restoredMediaCount,
      storage: getStorageInfo(),
    });
  } catch (err) {
    console.error('[Backup ZIP] Import error:', err);
    res.status(400).json({ ok: false, error: err.message || 'שגיאה בשחזור קובץ ה-ZIP' });
  } finally {
    try {
      if (fs.existsSync(tmpZipPath)) fs.unlinkSync(tmpZipPath);
    } catch {}
  }
});

// ========================
// Settings API
// ========================
app.get('/api/settings', (_req, res) => {
  res.json(mapSettingsMediaUrls(loadSettings(), toPublicMediaUrl));
});

app.put('/api/settings', (req, res) => {
  const updated = mapSettingsMediaUrls(saveSettings(req.body || {}), toPublicMediaUrl);
  io.emit('settings:update', updated);
  res.json(updated);
});

// ========================
// Stories CRUD API
// ========================
app.get('/api/stories', (_req, res) => {
  res.json(loadStories().map((s) => mapStoryMediaUrls(s, toPublicMediaUrl)));
});

app.get('/api/stories/:id', (req, res) => {
  const story = getStoryById(req.params.id);
  if (!story) return res.status(404).json({ error: 'Story not found' });
  res.json(mapStoryMediaUrls(story, toPublicMediaUrl));
});

app.post('/api/stories', (req, res) => {
  const created = mapStoryMediaUrls(createStory(req.body || {}), toPublicMediaUrl);
  io.emit('stories:update', loadStories().map((s) => mapStoryMediaUrls(s, toPublicMediaUrl)));
  res.status(201).json(created);
});

app.put('/api/stories/:id', (req, res) => {
  const updated = updateStory(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Story not found' });
  const mapped = mapStoryMediaUrls(updated, toPublicMediaUrl);
  io.emit('stories:update', loadStories().map((s) => mapStoryMediaUrls(s, toPublicMediaUrl)));
  res.json(mapped);
});

app.delete('/api/stories/:id', (req, res) => {
  const deleted = deleteStory(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Story not found' });
  io.emit('stories:update', loadStories().map((s) => mapStoryMediaUrls(s, toPublicMediaUrl)));
  res.json({ ok: true });
});

// ========================
// Local Video Upload API
// ========================
app.post('/api/upload', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file uploaded' });
  }
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({
    ok: true,
    url,
    filename: req.file.filename,
    originalName: req.file.originalname,
    size: req.file.size,
  });
});

// ========================
// Telephony / IVR Webhook Endpoints
// ========================
function handleIvrJoin(req, res) {
  const callerId = req.body?.callerId || req.body?.phone || req.query?.callerId || req.query?.ApiPhone;
  const result = gameManager.joinCaller(callerId);

  io.emit('lobby:update', result.lobby);
  if (result.event) {
    io.emit('ivr:event', result.event);
  }

  res.json({
    ok: true,
    callerId: result.callerId,
    team: result.team,
    teamName: result.teamNameHe,
    alreadyJoined: result.alreadyJoined,
    counts: result.lobby,
  });
}

app.post('/api/ivr/join', handleIvrJoin);
app.get('/api/ivr/join', handleIvrJoin);

function handleIvrVote(req, res) {
  const callerId = req.body?.callerId || req.body?.phone || req.query?.callerId || req.query?.ApiPhone;
  const choice = req.body?.choice ?? req.query?.choice ?? req.query?.digit;
  const forceTeam = req.body?.team || req.query?.team || null;

  const result = gameManager.recordVote({ callerId, choice, forceTeam });
  if (result.error) {
    return res.status(400).json({ ok: false, error: result.error });
  }

  if (result.joinedNow) {
    io.emit('lobby:update', result.lobby);
  }
  io.emit('votes:update', result.votes);
  if (result.event) {
    io.emit('ivr:event', result.event);
  }

  res.json({
    ok: true,
    callerId: result.callerId,
    team: result.team,
    teamName: result.teamNameHe,
    choice: result.choice,
    votes: result.votes,
  });
}

app.post('/api/ivr/vote', handleIvrVote);
app.get('/api/ivr/vote', handleIvrVote);

// ========================
// Yemot HaMashiach (ימות המשיח) Real Phone IVR Endpoint
// Supports both GET and POST (type=api in ext.ini)
// ========================
function formatLogTime() {
  return new Date().toTimeString().slice(0, 8);
}

function sendYemotText(res, text, metaLabel) {
  console.log(`[YEMOT ${formatLogTime()}] ↳ RESPONSE (${metaLabel}): ${text}`);
  res.set('Content-Type', 'text/plain; charset=utf-8');
  return res.status(200).send(text);
}

function handleYemot(req, res) {
  const params = { ...(req.query || {}), ...(req.body || {}) };
  const apiPhone = String(params.ApiPhone || params.phone || params.callerId || '').trim();
  const apiCallId = String(params.ApiCallId || params.callId || '').trim();
  const hangupRaw = String(params.hangup || params.ApiHangup || '').trim().toLowerCase();
  const isHangup = hangupRaw === 'yes' || hangupRaw === 'true' || hangupRaw === '1';

  const callerId = apiPhone || apiCallId || `yemot-${Date.now()}`;
  const sessionKey = apiCallId || callerId;

  console.log(
    `\n[YEMOT ${formatLogTime()}] 📞 ${req.method} /api/yemot | Phone: ${apiPhone || 'N/A'} | CallId: ${apiCallId || 'N/A'} | Params: ${JSON.stringify(params)}`
  );

  // 1. Handle Hangup cleanly (remove caller from active lobby)
  if (isHangup) {
    const removed = gameManager.removeCaller(callerId, apiCallId);
    if (removed.removed) {
      io.emit('lobby:update', removed.lobby);
      if (removed.event) io.emit('ivr:event', removed.event);
    }
    console.log(
      `[YEMOT ${formatLogTime()}] 📴 HANGUP | Phone: ${apiPhone || callerId} | Removed: ${removed.removed} | Lobby: Click=${removed.lobby.click}, Fight=${removed.lobby.fight}`
    );
    return sendYemotText(res, 'ok', 'hangup');
  }

  // Retrieve or initialize Yemot call session
  let session = gameManager.yemotSessions.get(sessionKey);
  const existingTeam = session?.team || gameManager.getCallerTeam(callerId);
  const isReturningDial = !session && Boolean(existingTeam);

  if (!session) {
    session = {
      callId: apiCallId,
      phone: apiPhone,
      team: existingTeam || null,
      voteStep: 1,
    };
    gameManager.yemotSessions.set(sessionKey, session);
  } else if (!session.team && existingTeam) {
    session.team = existingTeam;
  }

  // If a caller who is already assigned to a team re-dials on a new CallId with no vote key yet
  if (isReturningDial && !params.v1 && !params.vote && !params.choice && !params.digit && !params.key) {
    const teamHe = session.team === 'click' ? 'קליק' : 'פייט';
    console.log(
      `[YEMOT ${formatLogTime()}] 🔁 RETURNING CALLER | Phone: ${apiPhone || callerId} | Team: ${teamHe} (${session.team})`
    );
    const welcomeBackPrompt = `read=t-ברוכים השבים לקבוצת ${teamHe}.t-בזמן ההצבעה הקישו 1 או 2.t-לבדיקת הקבוצה שלכם הקישו 9=v1,yes,1,1,60,No,no,no,,1.2.9.0,1,Ok`;
    return sendYemotText(res, welcomeBackPrompt, 'returning-caller-wait-vote');
  }

  // 2. Automatic Balanced Team Assignment (Always keeps |Click - Fight| <= 1, even under simultaneous bursts)
  if (!session.team) {
    const joined = gameManager.joinCaller(callerId);
    session.team = joined.team;
    session.voteStep = 1;
    gameManager.yemotSessions.set(sessionKey, session);

    io.emit('lobby:update', joined.lobby);
    if (joined.event) io.emit('ivr:event', joined.event);

    console.log(
      `[YEMOT ${formatLogTime()}] 👥 AUTO TEAM JOIN | Phone: ${apiPhone || callerId} -> ${joined.teamNameHe} (${joined.team}) | Lobby: Click=${joined.lobby.click}, Fight=${joined.lobby.fight}`
    );

    const prompt = `read=t-ברוכים הבאים לקליקפייט.t-שויכתם לקבוצת ${joined.teamNameHe}.t-בזמן ההצבעה הקישו 1 או 2.t-לבדיקת הקבוצה שלכם הקישו 9=v1,yes,1,1,60,No,no,no,,1.2.9.0,1,Ok`;
    return sendYemotText(res, prompt, 'auto-team-joined-wait-vote');
  }

  // 3. Active Gameplay Voting Phase (Real-time DTMF key presses -> Screen4SplitGame)
  const expectedVoteKey = `v${session.voteStep}`;
  const rawVote = String(
    params[expectedVoteKey] ?? params.vote ?? params.choice ?? params.digit ?? params.key ?? ''
  ).trim();

  // Advance variable name so Yemot always waits cleanly for the next DTMF press
  session.voteStep += 1;
  const nextVoteKey = `v${session.voteStep}`;
  gameManager.yemotSessions.set(sessionKey, session);

  // Team reminder key (9, 0, or *) so callers can always verify which team they belong to mid-game
  if (rawVote === '9' || rawVote === '0' || rawVote === '*') {
    const teamHe = session.team === 'click' ? 'קליק' : 'פייט';
    console.log(
      `[YEMOT ${formatLogTime()}] ℹ️  TEAM CHECK | Phone: ${apiPhone || callerId} | Team: ${teamHe} (${session.team})`
    );
    const teamReminderPrompt = `read=t-אתם בקבוצת ${teamHe}.t-המשיכו להצביע 1 או 2=${nextVoteKey},yes,1,1,60,No,no,no,,1.2.9.0,1,Ok`;
    return sendYemotText(res, teamReminderPrompt, 'team-reminder');
  }

  if (rawVote === '1' || rawVote === '2') {
    const choiceNum = Number(rawVote);
    const voted = gameManager.recordVote({
      callerId,
      choice: choiceNum,
      forceTeam: session.team,
    });

    if (voted.ok) {
      if (voted.joinedNow) io.emit('lobby:update', voted.lobby);
      io.emit('votes:update', voted.votes);
      if (voted.event) io.emit('ivr:event', voted.event);

      const teamStats = voted.votes[session.team];
      console.log(
        `[YEMOT ${formatLogTime()}] 🗳️  LIVE VOTE | Phone: ${apiPhone || callerId} | Team: ${voted.teamNameHe} (${session.team}) | Key: ${choiceNum} | Round Tally: C1=${teamStats.choice1} (${teamStats.pct1}%), C2=${teamStats.choice2} (${teamStats.pct2}%)`
      );
    }

    const confirmPrompt = `read=t-בחירה ${choiceNum} נקלטה=${nextVoteKey},yes,1,1,60,No,no,no,,1.2.9.0,1,Ok`;
    return sendYemotText(res, confirmPrompt, 'vote-recorded');
  }

  // Quiet timeout / keep-alive while watching video (ReadNone=Ok -> s-1 silence then wait 60s)
  console.log(
    `[YEMOT ${formatLogTime()}] ⏳ KEEP-ALIVE | Phone: ${apiPhone || callerId} | Team: ${session.team} | Raw: "${rawVote || 'None'}" | Next key: ${nextVoteKey}`
  );
  const keepAlivePrompt = `read=s-1=${nextVoteKey},yes,1,1,60,No,no,no,,1.2.9.0,1,Ok`;
  return sendYemotText(res, keepAlivePrompt, 'keep-alive');
}

app.get('/api/yemot', handleYemot);
app.post('/api/yemot', handleYemot);

// ========================
// Session & Simulator Controls
// ========================
app.get('/api/session', (_req, res) => {
  res.json(gameManager.getFullState());
});

app.post('/api/session/reset', (_req, res) => {
  gameManager.resetSession();
  const state = gameManager.getFullState();
  io.emit('session:state', state);
  relaySocket?.emit('session:reset');
  res.json({ ok: true, ...state });
});

app.post('/api/session/reset-team-votes', (req, res) => {
  const { team } = req.body || {};
  const votes = gameManager.resetTeamVotes(team);
  if (!votes) return res.status(400).json({ ok: false, error: 'Invalid team' });
  io.emit('votes:update', votes);
  res.json({ ok: true, votes });
});

app.post('/api/simulator/vote', (req, res) => {
  const { team, choice, count = 1 } = req.body || {};
  const times = Math.max(1, Math.min(25, Number(count) || 1));
  let lastResult = null;
  for (let i = 0; i < times; i++) {
    lastResult = gameManager.recordVote({
      callerId: `sim-${team}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      choice,
      forceTeam: team,
    });
    if (lastResult.error) {
      return res.status(400).json({ ok: false, error: lastResult.error });
    }
  }
  io.emit('votes:update', lastResult.votes);
  if (lastResult.event) {
    io.emit('ivr:event', lastResult.event);
  }
  res.json({ ok: true, votes: lastResult.votes });
});

// ========================
// Permanent Render <-> Local PC Yemot Relay
// When running locally on the PC, connects to Render's permanent URL so Yemot HaMashiach
// phone calls & votes arrive instantaneously on the local PC without changing Yemot settings.
// ========================
let relaySocket = null;
if (process.env.RENDER !== 'true') {
  const relayUrl = process.env.YEMOT_RELAY_URL || 'https://clickfight-game.onrender.com';
  relaySocket = ioClient(relayUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
  });
  relaySocket.on('connect', () => {
    console.log(`[YEMOT RELAY] Connected to ${relayUrl} (id=${relaySocket.id})`);
  });
  relaySocket.on('connect_error', (err) => {
    console.warn(`[YEMOT RELAY] Waiting for ${relayUrl}: ${err.message}`);
  });
  relaySocket.on('session:state', (state) => {
    io.emit('session:state', state);
  });
  relaySocket.on('lobby:update', (lobby) => {
    io.emit('lobby:update', lobby);
  });
  relaySocket.on('votes:update', (votes) => {
    io.emit('votes:update', votes);
  });
  relaySocket.on('ivr:event', (evt) => {
    io.emit('ivr:event', evt);
  });
}

// ========================
// Socket.io Real-time Channel
// ========================
io.on('connection', (socket) => {
  socket.emit('session:state', gameManager.getFullState());

  socket.on('team:resetVotes', ({ team, sceneIndex } = {}) => {
    const votes = gameManager.resetTeamVotes(team, sceneIndex);
    if (votes) {
      io.emit('votes:update', votes);
    }
    relaySocket?.emit('team:resetVotes', { team, sceneIndex });
  });

  socket.on('team:closeVoting', ({ team } = {}) => {
    const votes = gameManager.closeTeamVoting(team);
    if (votes) {
      io.emit('votes:update', votes);
    }
    relaySocket?.emit('team:closeVoting', { team });
  });

  socket.on('simulator:vote', ({ team, choice }) => {
    const result = gameManager.recordVote({
      callerId: `sim-${team}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      choice,
      forceTeam: team,
    });
    if (!result.error) {
      io.emit('votes:update', result.votes);
      if (result.event) io.emit('ivr:event', result.event);
    }
  });

  socket.on('simulator:join', ({ count = 1 } = {}) => {
    const times = Math.max(1, Math.min(20, Number(count) || 1));
    let last;
    for (let i = 0; i < times; i++) {
      last = gameManager.joinCaller(`05${Math.floor(10000000 + Math.random() * 89999999)}`);
      if (last.event) io.emit('ivr:event', last.event);
    }
    if (last) {
      io.emit('lobby:update', last.lobby);
    }
  });

  socket.on('session:reset', () => {
    gameManager.resetSession();
    io.emit('session:state', gameManager.getFullState());
    relaySocket?.emit('session:reset');
  });
});

// Serve production frontend if built
const clientDist = path.join(ROOT_DIR, 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3001;
initStore()
  .catch((err) => console.error('[Store] initStore error:', err))
  .finally(() => {
    server.listen(PORT, () => {
      console.log(`ClickFight server listening on http://localhost:${PORT}`);
      console.log(`Serving local videos from: ${UPLOADS_DIR}`);
    });
  });
