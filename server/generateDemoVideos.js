import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_DIR = path.resolve(__dirname, '..', 'uploads', 'demo');

fs.mkdirSync(DEMO_DIR, { recursive: true });

// Locate ffmpeg executable on Windows or PATH
function findFfmpeg() {
  const candidates = [
    'ffmpeg',
    'C:\\Users\\avikr\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.1-full_build\\bin\\ffmpeg.exe',
    'C:\\Program Files (x86)\\Common Files\\AutoPod\\ffmpeg\\bin\\ffmpeg.exe',
  ];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next
    }
  }
  throw new Error('ffmpeg not found in PATH or standard install directories');
}

const FFMPEG = findFfmpeg();

const CLIPS = [
  {
    file: 'prologue.mp4',
    duration: 6,
    bg: '0x080b18',
    accent: '0xfacc15',
    accent2: '0x00f0ff',
    title: 'CLICKFIGHT // OPERATION MIDNIGHT',
    subtitle: 'PROLOGUE TRAILER - GET READY',
    freq: 140,
  },
  {
    file: 'winner.mp4',
    duration: 8,
    bg: '0x120e02',
    accent: '0xfacc15',
    accent2: '0x22c55e',
    title: 'MISSION PASSED // CHAMPIONS',
    subtitle: 'HELICOPTER EXTRACTION COMPLETE',
    freq: 330,
  },
  // Scene 1
  {
    file: 's1-action.mp4',
    duration: 6,
    bg: '0x071526',
    accent: '0x0ea5e9',
    accent2: '0x38bdf8',
    title: 'SCENE 01 // CENTRAL BANK ENTRY',
    subtitle: 'ACTION SEQUENCE - APPROACHING TARGET',
    freq: 180,
  },
  {
    file: 's1-idle.mp4',
    duration: 3.5,
    bg: '0x0b1120',
    accent: '0xf59e0b',
    accent2: '0x00f0ff',
    title: 'SCENE 01 // DECISION POINT',
    subtitle: 'IDLE LOOP - CAST YOUR VOTES',
    freq: 110,
    isLoop: true,
  },
  {
    file: 's1-choice1-correct.mp4',
    duration: 4,
    bg: '0x052018',
    accent: '0x10b981',
    accent2: '0x34d399',
    title: 'FAST PATH // VENTILATION SHAFT',
    subtitle: 'SILENT ENTRY SUCCESSFUL',
    freq: 260,
  },
  {
    file: 's1-choice2-failure.mp4',
    duration: 4.5,
    bg: '0x26060b',
    accent: '0xef4444',
    accent2: '0xf97316',
    title: 'ALARM TRIGGERED // BREACH PENALTY',
    subtitle: 'AUTO-RECOVERING TO NEXT PHASE',
    freq: 95,
  },
  // Scene 2
  {
    file: 's2-action.mp4',
    duration: 6,
    bg: '0x180928',
    accent: '0xc026d3',
    accent2: '0xec4899',
    title: 'SCENE 02 // LASER SECURITY HALL',
    subtitle: 'ACTION SEQUENCE - SENSORS ACTIVE',
    freq: 200,
  },
  {
    file: 's2-idle.mp4',
    duration: 3.5,
    bg: '0x130b24',
    accent: '0xa855f7',
    accent2: '0xfacc15',
    title: 'SCENE 02 // LASER GRID STANDBY',
    subtitle: 'IDLE LOOP - CHOOSE YOUR ROUTE',
    freq: 120,
    isLoop: true,
  },
  {
    file: 's2-choice1-longer.mp4',
    duration: 7.5,
    bg: '0x241605',
    accent: '0xf59e0b',
    accent2: '0xfbbf24',
    title: 'LONGER PATH // DARK BASEMENT DETOUR',
    subtitle: 'SLOW ROUTE - WATCH THE CLOCK',
    freq: 155,
  },
  {
    file: 's2-choice2-correct.mp4',
    duration: 3.5,
    bg: '0x042026',
    accent: '0x06b6d4',
    accent2: '0x22d3ee',
    title: 'FAST PATH // LIVE CODE BYPASS',
    subtitle: 'LASERS DISABLED - FULL SPEED',
    freq: 290,
  },
  // Scene 3
  {
    file: 's3-action.mp4',
    duration: 6,
    bg: '0x0b132b',
    accent: '0xf97316',
    accent2: '0xfacc15',
    title: 'SCENE 03 // ROOFTOP EXTRACTION',
    subtitle: 'FINAL CHASE - CHOPPER INBOUND',
    freq: 220,
  },
  {
    file: 's3-idle.mp4',
    duration: 3.5,
    bg: '0x0f172a',
    accent: '0xef4444',
    accent2: '0xfacc15',
    title: 'FINAL DECISION // ROOFTOP EDGE',
    subtitle: 'IDLE LOOP - MAKE THE FINAL CALL',
    freq: 130,
    isLoop: true,
  },
  {
    file: 's3-choice1-correct.mp4',
    duration: 4,
    bg: '0x062417',
    accent: '0x22c55e',
    accent2: '0xfacc15',
    title: 'EXTRACTION SUCCESS // AIRBORNE',
    subtitle: 'HEADING TO VICTORY SCREEN',
    freq: 350,
  },
  {
    file: 's3-choice2-failure.mp4',
    duration: 4.5,
    bg: '0x290707',
    accent: '0xdc2626',
    accent2: '0xf59e0b',
    title: 'AMBUSHED IN ALLEY // CHECKPOINT',
    subtitle: 'REGROUPING AUTOMATICALLY',
    freq: 90,
  },
];

// Find a clean sans-serif font on Windows for ffmpeg drawtext
const FONT_PATH = 'C\\:/Windows/Fonts/arialbd.ttf';

function generateClip(clip) {
  const outPath = path.join(DEMO_DIR, clip.file);
  const w = 960;
  const h = 540;
  const fps = 24;
  const dur = clip.duration;

  // Dynamic moving cinema radar lines + pulsing border + progress bar + HUD text
  const vf = [
    `drawgrid=w=64:h=64:t=1:c=white@0.07`,
    // Animated vertical sweeping scanner bar
    `drawbox=x='mod(t*260,w)':y=0:w=8:h=ih:color=${clip.accent}@0.28:t=fill`,
    // Animated secondary horizontal scanline
    `drawbox=x=0:y='mod(t*140,h)':w=iw:h=4:color=${clip.accent2}@0.25:t=fill`,
    // Cinematic top & bottom bars
    `drawbox=x=0:y=0:w=iw:h=46:color=black@0.65:t=fill`,
    `drawbox=x=0:y=ih-46:w=iw:h=46:color=black@0.65:t=fill`,
    // Center HUD frame
    `drawbox=x=80:y=160:w=${w - 160}:h=220:color=black@0.45:t=fill`,
    `drawbox=x=80:y=160:w=${w - 160}:h=220:color=${clip.accent}@0.85:t=3`,
    // Animated clip progress bar along the bottom cinema bar
    `drawbox=x=0:y=ih-8:w='(t/${dur})*iw':h=8:color=${clip.accent}@0.95:t=fill`,
    // Title & subtitle
    `drawtext=fontfile='${FONT_PATH}':text='${clip.title}':fontcolor=white:fontsize=34:x=(w-text_w)/2:y=215:shadowcolor=black:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='${clip.subtitle}':fontcolor=${clip.accent}:fontsize=22:x=(w-text_w)/2:y=280:shadowcolor=black:shadowx=2:shadowy=2`,
    // Live running timecode in top-left
    `drawtext=fontfile='${FONT_PATH}':text='TIME %{pts\\:hms}':fontcolor=white@0.85:fontsize=18:x=24:y=14`,
    `drawtext=fontfile='${FONT_PATH}':text='${clip.isLoop ? 'SEAMLESS LOOP' : 'CLICKFIGHT DEMO CLIP'}':fontcolor=${clip.accent2}:fontsize=18:x=w-text_w-24:y=14`,
  ].join(',');

  // Subtle ambient synth audio so video playback feels alive (user can mute in UI)
  const af = `volume=0.08,afade=t=in:st=0:d=0.25,afade=t=out:st=${Math.max(0.2, dur - 0.3)}:d=0.25`;

  const args = [
    '-y',
    '-f', 'lavfi',
    '-i', `color=c=${clip.bg}:s=${w}x${h}:r=${fps}:d=${dur}`,
    '-f', 'lavfi',
    '-i', `sine=frequency=${clip.freq}:duration=${dur}`,
    '-vf', vf,
    '-af', af,
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-c:a', 'aac',
    '-b:a', '96k',
    '-shortest',
    outPath,
  ];

  execFileSync(FFMPEG, args, { stdio: 'pipe' });
  console.log(`Generated ${clip.file} (${dur}s)`);
}

console.log(`Using ffmpeg: ${FFMPEG}`);
for (const clip of CLIPS) {
  generateClip(clip);
}
console.log(`All ${CLIPS.length} demo videos generated in ${DEMO_DIR}`);
