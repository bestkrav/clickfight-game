import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Check, Undo2, Trash2, Play, Pause } from 'lucide-react';

const CHOICE_STYLES = {
  1: {
    name: 'אפשרות 1',
    color: '#FACC15',
    glow: 'rgba(250, 204, 21, 0.85)',
    badgeBg: 'bg-[#FACC15] text-[#09061a]',
    pillActive: 'bg-[#FACC15] text-[#09061a] shadow-[0_0_18px_rgba(250,204,21,0.55)]',
    pillIdle: 'bg-[#FACC15]/12 text-[#FEF08A] ring-1 ring-[#FACC15]/40 hover:bg-[#FACC15]/22',
  },
  2: {
    name: 'אפשרות 2',
    color: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.85)',
    badgeBg: 'bg-[#22D3EE] text-[#09061a]',
    pillActive: 'bg-[#22D3EE] text-[#09061a] shadow-[0_0_18px_rgba(34,211,238,0.55)]',
    pillIdle: 'bg-[#22D3EE]/12 text-[#A5F3FC] ring-1 ring-[#22D3EE]/40 hover:bg-[#22D3EE]/22',
  },
};

function pointsToSvgString(points) {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

function getCentroid(points) {
  if (!points || points.length === 0) return null;
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export default function PolygonHighlightEditor({
  videoUrl,
  timerDuration = 15,
  choice1Polygon = [],
  choice2Polygon = [],
  choice1Label = 'אפשרות 1',
  choice2Label = 'אפשרות 2',
  onChangePolygon,
}) {
  const videoRef = useRef(null);
  const frameRef = useRef(null);

  const [drawingChoice, setDrawingChoice] = useState(null); // null | 1 | 2
  const [cursorPt, setCursorPt] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoAspect, setVideoAspect] = useState(16 / 9);

  // Reset active drawing mode when switching scenes/videos
  useEffect(() => {
    setDrawingChoice(null);
    setCursorPt(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [videoUrl]);

  if (!videoUrl) return null;

  const activePoints = drawingChoice === 1 ? choice1Polygon : drawingChoice === 2 ? choice2Polygon : [];

  const getRelativePctPoint = (e) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)) * 100) / 100;
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)) * 100) / 100;
    return { x, y };
  };

  const handleCanvasClick = (e) => {
    if (!drawingChoice) return;
    const pt = getRelativePctPoint(e);
    if (!pt) return;

    // Clicking back near the first vertex with >= 3 points closes & finishes the polygon
    if (activePoints.length >= 3) {
      const first = activePoints[0];
      const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
      if (dist <= 3.5) {
        setDrawingChoice(null);
        setCursorPt(null);
        return;
      }
    }

    onChangePolygon(drawingChoice, [...activePoints, pt]);
  };

  const handleCanvasMouseMove = (e) => {
    if (!drawingChoice) return;
    setCursorPt(getRelativePctPoint(e));
  };

  const handleUndo = () => {
    if (!drawingChoice || activePoints.length === 0) return;
    onChangePolygon(drawingChoice, activePoints.slice(0, -1));
  };

  const handleClear = (choiceNum) => {
    onChangePolygon(choiceNum, []);
    if (drawingChoice === choiceNum) {
      setCursorPt(null);
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (e) => {
    const nextTime = Number(e.target.value);
    const v = videoRef.current;
    if (v && Number.isFinite(nextTime)) {
      v.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const renderPolygonLayer = (choiceNum, points) => {
    if (!points || points.length === 0) return null;
    const style = CHOICE_STYLES[choiceNum];
    const isActivelyDrawing = drawingChoice === choiceNum;
    const isClosed = !isActivelyDrawing && points.length >= 3;
    const centroid = points.length >= 3 ? getCentroid(points) : null;

    return (
      <g key={choiceNum}>
        {/* Closed or Preview Filled Polygon */}
        {points.length >= 3 && (
          <polygon
            points={pointsToSvgString(points)}
            fill={style.color}
            fillOpacity={isActivelyDrawing ? 0.2 : 0.28}
            stroke={style.color}
            strokeWidth={isActivelyDrawing ? 2.5 : 3}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={isClosed ? 'animate-polygon-pulse' : ''}
            style={{ filter: `drop-shadow(0 0 8px ${style.glow})` }}
          />
        )}

        {/* Open polyline while placing first 2 points */}
        {points.length === 2 && (
          <polyline
            points={pointsToSvgString(points)}
            fill="none"
            stroke={style.color}
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Rubber-band preview line to cursor while actively drawing */}
        {isActivelyDrawing && cursorPt && points.length > 0 && (
          <line
            x1={points[points.length - 1].x}
            y1={points[points.length - 1].y}
            x2={cursorPt.x}
            y2={cursorPt.y}
            stroke={style.color}
            strokeWidth={2}
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
            opacity={0.85}
          />
        )}

        {/* Vertex markers while drawing */}
        {isActivelyDrawing &&
          points.map((pt, idx) => {
            const isCloseAnchor = idx === 0 && points.length >= 3;
            return (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r={isCloseAnchor ? 1.55 : 1.05}
                fill={isCloseAnchor ? '#FFFFFF' : style.color}
                stroke="#09061a"
                strokeWidth={0.45}
              />
            );
          })}

        {/* Centroid Choice Number Tag (when >= 3 points) */}
        {centroid && (
          <g transform={`translate(${centroid.x}, ${centroid.y})`}>
            <circle r="2.7" fill="#09061a" fillOpacity="0.82" stroke={style.color} strokeWidth="0.6" />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill={style.color}
              fontSize="3.1"
              fontWeight="900"
            >
              {choiceNum}
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div
      data-testid="polygon-highlight-editor"
      className="rounded-2xl bg-white/[0.03] ring-1 ring-white/10 p-4 sm:p-5 space-y-4"
    >
      {/* Header + Choice Drawing Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-display font-bold text-white flex items-center gap-2">
            <PenTool className="w-4 h-4 text-[#FACC15]" />
            <span>הדגשת אובייקטים על הווידאו (סימון צורה חופשית — פוליגון)</span>
          </h4>
          <p className="text-[11px] text-white/55 mt-0.5">
            {drawingChoice
              ? `מצב ציור פעיל עבור אפשרות ${drawingChoice}: הקליקו סביב האובייקט בווידאו ליצירת נקודות, ולחצו "סגור צורה / סיום" בסיום.`
              : 'בחרו אפשרות 1 (צהוב ניאון) או 2 (תכלת ניאון) והקליקו סביב האובייקט בפריים ההצבעה כדי שיאיר בזמן אמת.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[1, 2].map((num) => {
            const pts = num === 1 ? choice1Polygon : choice2Polygon;
            const style = CHOICE_STYLES[num];
            const isActive = drawingChoice === num;
            const label = num === 1 ? choice1Label || 'אפשרות 1' : choice2Label || 'אפשרות 2';

            return (
              <div key={num} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid={`polygon-draw-choice-${num}`}
                  onClick={() => {
                    setDrawingChoice((cur) => (cur === num ? null : num));
                    setCursorPt(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-display font-bold transition-all ${
                    isActive ? style.pillActive : style.pillIdle
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: isActive ? '#09061a' : style.color }}
                  />
                  <span className="max-w-[120px] truncate">
                    {num}: {label}
                  </span>
                  <span className="text-[10px] opacity-80 font-hud">
                    ({pts.length})
                  </span>
                </button>

                {pts.length > 0 && !isActive && (
                  <button
                    type="button"
                    onClick={() => handleClear(num)}
                    aria-label={`נקה אפשרות ${num}`}
                    title={`נקה צורה ${num}`}
                    data-testid={`polygon-clear-choice-${num}`}
                    className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-white/45 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Drawing Toolbar (Close Shape / Undo / Clear) */}
      {drawingChoice && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-black/45 ring-1 ring-white/12">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span
              className="w-2.5 h-2.5 rounded-full animate-pulse"
              style={{ backgroundColor: CHOICE_STYLES[drawingChoice].color }}
            />
            <span style={{ color: CHOICE_STYLES[drawingChoice].color }}>
              מצייר אפשרות {drawingChoice} • {activePoints.length} נקודות
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={activePoints.length === 0}
              data-testid="polygon-undo-btn"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-bold text-white/85 disabled:opacity-35 transition-all"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>בטל נקודה</span>
            </button>

            <button
              type="button"
              onClick={() => handleClear(drawingChoice)}
              disabled={activePoints.length === 0}
              data-testid="polygon-clear-btn"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-xs font-bold text-rose-200 disabled:opacity-35 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>נקה</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawingChoice(null);
                setCursorPt(null);
              }}
              data-testid="polygon-finish-btn"
              className="inline-flex items-center gap-1 px-3.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-xs font-display font-black text-[#09061a] transition-all"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
              <span>סגור צורה / סיום</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive Video Frame + SVG Polygon Overlay (matched 1:1 to video natural aspect ratio) */}
      <div className="w-full flex justify-center bg-black/50 rounded-xl p-1">
        <div
          ref={frameRef}
          onClick={handleCanvasClick}
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={() => setCursorPt(null)}
          data-testid="polygon-video-canvas"
          style={{ aspectRatio: String(videoAspect) }}
          className={`relative w-full max-h-[420px] rounded-xl overflow-hidden bg-black ring-1 transition-all select-none ${
            drawingChoice === 1
              ? 'ring-2 ring-[#FACC15] cursor-crosshair'
              : drawingChoice === 2
              ? 'ring-2 ring-[#22D3EE] cursor-crosshair'
              : 'ring-white/15'
          }`}
        >
          <video
            ref={videoRef}
            key={videoUrl}
            src={videoUrl}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setVideoAspect(v.videoWidth / v.videoHeight);
              }
              if (Number.isFinite(v.duration) && v.duration > 0) {
                setDuration(v.duration);
                // Automatically jump to the voting window frame so the admin sees the choice objects immediately
                const decisionFrame = Math.max(0, v.duration - Math.min(timerDuration, v.duration) + 0.4);
                try {
                  v.currentTime = decisionFrame;
                  setCurrentTime(decisionFrame);
                } catch {}
              }
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setIsPlaying(false)}
            className="w-full h-full object-fill pointer-events-none"
          />

          {/* Lightweight SVG Polygon Mask Layer (viewBox 0..100%) */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            data-testid="polygon-editor-svg"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            {renderPolygonLayer(1, choice1Polygon)}
            {renderPolygonLayer(2, choice2Polygon)}
          </svg>
        </div>
      </div>

      {/* Clean Frame Scrubber Controls (so admin can pick exact frame without interfering with polygon clicks) */}
      <div dir="ltr" className="flex items-center gap-3 px-1">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'השהה' : 'נגן'}
          className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-all"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />}
        </button>

        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(currentTime, duration || 1)}
          onChange={handleSeek}
          className="flex-1 accent-[#FACC15] cursor-pointer"
        />

        <span className="text-[11px] font-hud tabular-nums text-white/65 min-w-[72px] text-right">
          {currentTime.toFixed(1)}s / {(duration || 0).toFixed(1)}s
        </span>
      </div>
    </div>
  );
}
