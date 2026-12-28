import { createTeachingBoard } from './ai-board.js?v=teaching-next'
import { boardExamples } from './ai-board-examples.js?v=step-diagrams'
import { isNextTeachingStep } from './board-plan.js?v=teaching-next'
import { renderMath } from './math-render.js'

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const toolbar = document.getElementById("toolbar");
const canvasFrame = document.getElementById("canvasFrame");
const canvasGuide = document.getElementById("canvasGuide");
const aiLayer = document.getElementById("aiAnnotationLayer");
const zoomLevel = document.getElementById("zoomLevel");
const teachingBoard = createTeachingBoard({
  overlay: aiLayer,
  controls: document.getElementById("aiBoardControls"),
  captureAnchor: captureTeachingAnchor,
  worldToScreen,
  getZoom: () => viewport.zoom,
  canMoveBody: () => activeTool === "select",
  getStudentBounds: studentBounds,
  onStepChange: canAdvance => {
    sendToParent({ type: "socrates.board.teaching-progress", canAdvance });
    updateTeachingNextButton();
  },
  canRequestNext: () => hasTeachingContinuation(),
  isStepBusy: () => analysisPending || currentVoiceState === "listening",
  onRequestNext: continueTeaching,
  onAdvance: text => {
    if (text) {
      if (currentPanel === analysisPanel) setAnalysisResult(text);
      sendToParent({ type: "socrates.board.teaching-step-shown", text });
    }
    showStatus("已顯示下一步。");
  },
  onClear: clearTeachingContinuation
});
const penWidth = document.getElementById("penWidth");
const smoothToggleBtn = document.getElementById("smoothToggleBtn");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const deleteSelectedBtn = document.getElementById("deleteSelectedBtn");
const clearBtn = document.getElementById("clearBtn");
const exportPngBtn = document.getElementById("exportPngBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const importJsonBtn = document.getElementById("importJsonBtn");
const importJsonInput = document.getElementById("importJsonInput");
const statusBox = document.getElementById("status");
const searchHint = document.getElementById("searchHint");
const stickyEditor = document.getElementById("stickyEditor");
const historyBtn = document.getElementById("historyBtn");
const historyPanel = document.getElementById("historyPanel");
const historyClose = document.getElementById("historyClose");
const historyList = document.getElementById("historyList");
const analyzeBtn = document.getElementById("analyzeBtn");
const analysisPanel = document.getElementById("analysisPanel");
const analysisClose = document.getElementById("analysisClose");
const analysisPrompt = document.getElementById("analysisPrompt");
const analysisResult = document.getElementById("analysisResult");
const teachingNextBtn = document.getElementById("teachingNextBtn");
const analysisModel = document.getElementById("analysisModel");
const searchBtn = document.getElementById("searchBtn");
const searchPanel = document.getElementById("searchPanel");
const searchClose = document.getElementById("searchClose");
const searchPrompt = document.getElementById("searchPrompt");
const searchSubmit = document.getElementById("searchSubmit");
const searchStatus = document.getElementById("searchStatus");
const searchItems = document.getElementById("searchItems");
const searchQueryLabel = document.getElementById("searchQueryLabel");
const lessonBtn = document.getElementById("lessonBtn");
const lessonPanel = document.getElementById("lessonPanel");
const lessonClose = document.getElementById("lessonClose");
const lessonFileInput = document.getElementById("lessonFileInput");
const lessonFiles = document.getElementById("lessonFiles");
const lessonStatus = document.getElementById("lessonStatus");
const lessonGenerateBtn = document.getElementById("lessonGenerateBtn");
const lessonStartBtn = document.getElementById("lessonStartBtn");
const lessonEndBtn = document.getElementById("lessonEndBtn");
const lessonClearBtn = document.getElementById("lessonClearBtn");
const lessonTopics = document.getElementById("lessonTopics");
const lessonEvaluation = document.getElementById("lessonEvaluation");
const teacherGuideBtn = document.getElementById("teacherGuideBtn");
const teacherGuidePanel = document.getElementById("teacherGuidePanel");
const teacherGuideClose = document.getElementById("teacherGuideClose");
const teacherGuideCustom = document.getElementById("teacherGuideCustom");
const teacherGuidePreview = document.getElementById("teacherGuidePreview");
const teacherGuideSaveBtn = document.getElementById("teacherGuideSaveBtn");
const clearConversationBtn = document.getElementById("clearConversationBtn");
const conversationMode = document.getElementById("conversationMode");
const workspace = document.getElementById("workspace");
const sidebar = document.getElementById("boardSidebar");
const sidebarTitle = document.getElementById("sidebarTitle");
const showCaptionsBtn = document.getElementById("showCaptionsBtn");
const showAnalysisBtn = document.getElementById("showAnalysisBtn");
const connectionBadge = document.getElementById("boardConnection");
const connectionNote = document.getElementById("connectionNote");
const questionEmpty = document.getElementById("questionEmpty");
const liveLabel = document.getElementById("liveLabel");
const liveText = document.getElementById("liveText");
const voiceStatus = document.getElementById("voiceStatus");
const interruptMode = document.getElementById("interruptMode");
const voiceToggleButton = document.getElementById("voiceToggleButton");
const voiceQuestionButton = document.getElementById("voiceQuestionButton");
const questionLayer = document.getElementById("questionLayer");
const questionLayerLabel = document.getElementById("questionLayerLabel");
const questionLayerText = document.getElementById("questionLayerText");
const questionLayerSummary = document.getElementById("questionLayerSummary");
const questionLayerItems = document.getElementById("questionLayerItems");
const questionLayerOptions = document.getElementById("questionLayerOptions");
const questionLayerClose = document.getElementById("questionLayerClose");
const questionPrevious = document.getElementById("questionPrevious");
const questionNext = document.getElementById("questionNext");

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
const GRID_SIZE = 50;
const MIN_POINT_DISTANCE = 1.5;
const STROKE_ERASER_TOLERANCE = 8;
const boardPalette = getComputedStyle(document.documentElement);
const boardSelectionColor = boardPalette.getPropertyValue("--board-selection").trim();
const boardSelectionFill = boardPalette.getPropertyValue("--board-selection-fill").trim();
const boardGridColor = boardPalette.getPropertyValue("--board-grid").trim();
const boardGridAxisColor = boardPalette.getPropertyValue("--board-grid-axis").trim();
const DEFAULT_STICKY_COLOR = "#fef08a";
const DEFAULT_STICKY_SIZE = 200;
const MIN_STICKY_SIZE = 60;
const MAX_STICKY_SIZE = 800;
const STICKY_CONTROL_SIZE = 22;
const STICKY_CONTROL_GAP = 4;
const STICKY_RESIZE_HANDLE_SIZE = 16;
const AUTOSAVE_KEY = "infinite-whiteboard.autosave.v1";
const AUTOSAVE_DELAY = 250;
const PINCH_ZOOM_DEADZONE = 0.015;
const DEFAULT_STROKE_COLOR = "#1b2722";
const DEFAULT_STROKE_WIDTH = 4;
const SHAPE_TOOLS = new Set(["line", "rect", "circle", "ellipse"]);

const viewport = {
  x: 0,
  y: 0,
  zoom: 1
};

let strokes = [];
let undoStack = [];
let redoStack = [];
let activeTool = "pen";
let strokeWidth = DEFAULT_STROKE_WIDTH;
let strokeColor = DEFAULT_STROKE_COLOR;
let stickyColor = DEFAULT_STICKY_COLOR;
let smoothStrokes = true;
let activePointers = new Map();
let drawingPointerId = null;
let strokeErasePointerId = null;
let selectionPointerId = null;
let selectedStrokeIds = new Set();
let selectionStartWorld = null;
let selectionOriginals = [];
let selectionMarquee = null;
let selectionMoved = false;
let stickyResizePointerId = null;
let stickyResizeNoteId = null;
let stickyResizeStartWorld = null;
let stickyResizeOriginalNote = null;
let stickyResizeChanged = false;
let editingStickyId = null;
let editingStickyOriginal = null;
let erasedStrokeIds = new Set();
let currentStroke = null;
let previewShape = null;
let isSpacePressed = false;
let isPanning = false;
let panPointerId = null;
let lastPanPoint = null;
let pinchState = null;
let statusTimer = 0;
let autosaveTimer = 0;
let analysisRequestId = "";
const viewportSnapshots = new Map();
let conversationSnapshot = null;
let analysisReplyReceived = false;
let analysisPending = false;
let currentVoiceState = "idle";
let currentVoiceDetail = "";
let pendingSpokenStep = false;
let redrawQueued = false;
let layerDirty = true;
let layerCanvas = document.createElement("canvas");
let layerCtx = layerCanvas.getContext("2d");
let currentConversationMode = "guided";
let parentConnected = false;
let parentSupportsAnalysisDictation = false;
let parentHasApiKey = false;
let parentCanContinueTeaching = false;
let parentAnalysisSupported = false;
let parentSearchConfigured = false;

function cssWidth() {
  return canvasFrame.getBoundingClientRect().width;
}

function cssHeight() {
  return canvasFrame.getBoundingClientRect().height;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function newId(prefix) {
  if (crypto && crypto.randomUUID) {
    return prefix + "-" + crypto.randomUUID();
  }
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function screenToWorld(screenX, screenY) {
  return {
    x: (screenX - cssWidth() / 2) / viewport.zoom + viewport.x,
    y: (screenY - cssHeight() / 2) / viewport.zoom + viewport.y
  };
}

function worldToScreen(worldX, worldY) {
  return {
    x: (worldX - viewport.x) * viewport.zoom + cssWidth() / 2,
    y: (worldY - viewport.y) * viewport.zoom + cssHeight() / 2
  };
}

function captureTeachingAnchor() {
  return { ...viewport, width: cssWidth(), height: cssHeight() };
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, cssWidth());
  const height = Math.max(1, cssHeight());

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  markLayerDirty();
  resizeLayer();
  redraw();
}

function markLayerDirty() {
  layerDirty = true;
}

function requestRedraw() {
  if (redrawQueued) return;

  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    redraw();
  });
}

function resizeLayer() {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, cssWidth());
  const height = Math.max(1, cssHeight());

  if (layerCanvas.width !== Math.round(width * dpr) || layerCanvas.height !== Math.round(height * dpr)) {
    layerCanvas.width = Math.round(width * dpr);
    layerCanvas.height = Math.round(height * dpr);
    markLayerDirty();
  }
  layerCtx.setTransform(layerCanvas.width / width, 0, 0, layerCanvas.height / height, 0, 0);
}

function clearCanvas() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth(), cssHeight());
}

function drawGrid() {
  const width = cssWidth();
  const height = cssHeight();
  const step = [GRID_SIZE, 100, 250, 500].find(size => size * viewport.zoom >= 30) ?? 500;
  const cell = step * viewport.zoom;
  const origin = worldToScreen(0, 0);
  const offset = (value) => (value % cell + cell) % cell;

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = boardGridColor;
  ctx.beginPath();

  for (let x = offset(origin.x); x <= width; x += cell) {
    ctx.moveTo(Math.floor(x) + 0.5, 0);
    ctx.lineTo(Math.floor(x) + 0.5, height);
  }
  for (let y = offset(origin.y); y <= height; y += cell) {
    ctx.moveTo(0, Math.floor(y) + 0.5);
    ctx.lineTo(width, Math.floor(y) + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = boardGridAxisColor;
  ctx.beginPath();
  ctx.moveTo(Math.round(origin.x) + 0.5, 0);
  ctx.lineTo(Math.round(origin.x) + 0.5, height);
  ctx.moveTo(0, Math.round(origin.y) + 0.5);
  ctx.lineTo(width, Math.round(origin.y) + 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawAllStrokes() {
  resizeLayer();

  if (layerDirty) {
    layerCtx.save();
    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, layerCanvas.width, layerCanvas.height);
    layerCtx.restore();

    for (const stroke of strokes) {
      drawStroke(layerCtx, stroke);
    }

    layerDirty = false;
  }

  ctx.drawImage(layerCanvas, 0, 0, cssWidth(), cssHeight());
}

function drawStroke(targetCtx, stroke) {
  if (!stroke || !stroke.type) return;

  if (stroke.type === "freehand" || stroke.type === "eraser") {
    drawFreehand(targetCtx, stroke);
    return;
  }

  if (stroke.type === "sticky") {
    drawStickyNote(targetCtx, stroke);
    return;
  }

  if (stroke.start && stroke.end) {
    drawShape(targetCtx, stroke);
  }
}

function drawFreehand(targetCtx, stroke) {
  if (!stroke.points || stroke.points.length === 0) return;

  targetCtx.save();
  targetCtx.globalCompositeOperation = stroke.type === "eraser" ? "destination-out" : "source-over";
  targetCtx.strokeStyle = stroke.color || "#000000";
  targetCtx.lineWidth = Math.max(1, (stroke.width || 1) * viewport.zoom);
  targetCtx.lineCap = "round";
  targetCtx.lineJoin = "round";
  targetCtx.beginPath();

  const first = worldToScreen(stroke.points[0].x, stroke.points[0].y);
  targetCtx.moveTo(first.x, first.y);

  if (stroke.points.length === 1) {
    targetCtx.lineTo(first.x + 0.01, first.y + 0.01);
  } else if (smoothStrokes && stroke.points.length > 2) {
    for (let i = 1; i < stroke.points.length - 1; i += 1) {
      const current = worldToScreen(stroke.points[i].x, stroke.points[i].y);
      const next = worldToScreen(stroke.points[i + 1].x, stroke.points[i + 1].y);
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      targetCtx.quadraticCurveTo(current.x, current.y, midX, midY);
    }

    const last = worldToScreen(stroke.points[stroke.points.length - 1].x, stroke.points[stroke.points.length - 1].y);
    targetCtx.lineTo(last.x, last.y);
  } else {
    for (let i = 1; i < stroke.points.length; i += 1) {
      const point = worldToScreen(stroke.points[i].x, stroke.points[i].y);
      targetCtx.lineTo(point.x, point.y);
    }
  }

  targetCtx.stroke();
  targetCtx.restore();
}

function drawShape(targetCtx, stroke) {
  const start = worldToScreen(stroke.start.x, stroke.start.y);
  const end = worldToScreen(stroke.end.x, stroke.end.y);
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);

  targetCtx.save();
  targetCtx.globalCompositeOperation = "source-over";
  targetCtx.strokeStyle = stroke.color || "#000000";
  targetCtx.lineWidth = Math.max(1, (stroke.width || 1) * viewport.zoom);
  targetCtx.lineCap = "round";
  targetCtx.lineJoin = "round";
  targetCtx.beginPath();

  if (stroke.type === "line") {
    targetCtx.moveTo(start.x, start.y);
    targetCtx.lineTo(end.x, end.y);
  } else if (stroke.type === "rect") {
    targetCtx.rect(left, top, width, height);
  } else if (stroke.type === "circle") {
    const side = Math.min(width, height);
    const centerX = start.x + Math.sign(end.x - start.x || 1) * side / 2;
    const centerY = start.y + Math.sign(end.y - start.y || 1) * side / 2;
    targetCtx.arc(centerX, centerY, side / 2, 0, Math.PI * 2);
  } else if (stroke.type === "ellipse") {
    targetCtx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  }

  targetCtx.stroke();
  targetCtx.restore();
}

function drawStickyNote(targetCtx, note) {
  if (!isValidStickyNote(note)) return;

  const topLeft = worldToScreen(note.x, note.y);
  const width = Math.max(1, note.noteWidth * viewport.zoom);
  const height = Math.max(1, note.noteHeight * viewport.zoom);
  const radius = Math.min(8, Math.max(3, 6 * viewport.zoom));

  targetCtx.save();
  targetCtx.globalCompositeOperation = "source-over";
  targetCtx.shadowColor = "rgba(33, 44, 62, 0.18)";
  targetCtx.shadowBlur = Math.min(18, 10 * viewport.zoom);
  targetCtx.shadowOffsetY = Math.min(8, 4 * viewport.zoom);
  targetCtx.fillStyle = note.color || "#fef08a";
  targetCtx.strokeStyle = "rgba(115, 88, 15, 0.22)";
  targetCtx.lineWidth = 1;
  targetCtx.beginPath();

  if (typeof targetCtx.roundRect === "function") {
    targetCtx.roundRect(topLeft.x, topLeft.y, width, height, radius);
  } else {
    targetCtx.rect(topLeft.x, topLeft.y, width, height);
  }

  targetCtx.fill();
  targetCtx.shadowColor = "transparent";
  targetCtx.stroke();

  drawStickyText(targetCtx, note, topLeft, width, height);
  drawStickyControls(targetCtx, note, topLeft, width, height);

  targetCtx.restore();
}

function drawStickyText(targetCtx, note, topLeft, width, height) {
  if (editingStickyId === note.id) return;

  const text = note.text || "";
  const padding = Math.max(8, 10 * viewport.zoom);
  const controlsHeight = STICKY_CONTROL_SIZE + STICKY_CONTROL_GAP;
  const left = topLeft.x + padding;
  const top = topLeft.y + controlsHeight + padding * 0.45;
  const maxWidth = width - padding * 2;
  const maxHeight = height - controlsHeight - padding * 1.6;

  targetCtx.save();
  targetCtx.fillStyle = "rgba(23, 32, 51, 0.82)";
  targetCtx.font = Math.max(11, 15 * viewport.zoom) + "px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  targetCtx.textBaseline = "top";

  if (text.trim()) {
    const lines = wrapText(targetCtx, text, maxWidth);
    const lineHeight = Math.max(15, 20 * viewport.zoom);
    for (let i = 0; i < lines.length; i += 1) {
      const y = top + i * lineHeight;
      if (y + lineHeight > top + maxHeight) break;
      targetCtx.fillText(lines[i], left, y);
    }
  } else if (selectedStrokeIds.has(note.id)) {
    targetCtx.fillStyle = "rgba(23, 32, 51, 0.34)";
    targetCtx.fillText("點編輯輸入文字", left, top);
  }

  targetCtx.restore();
}

function wrapText(targetCtx, text, maxWidth) {
  const result = [];
  const paragraphs = text.split(/\n/);

  for (const paragraph of paragraphs) {
    let line = "";
    const chars = Array.from(paragraph);
    for (const char of chars) {
      const testLine = line + char;
      if (line && targetCtx.measureText(testLine).width > maxWidth) {
        result.push(line);
        line = char;
      } else {
        line = testLine;
      }
    }
    result.push(line);
  }

  return result;
}

function drawStickyControls(targetCtx, note, topLeft, width, height) {
  const controls = getStickyControlRects(note);

  for (const control of controls.buttons) {
    const isConfirm = control.action === "confirm";
    const isDisabled = isConfirm && editingStickyId !== note.id;
    targetCtx.save();
    targetCtx.fillStyle = isDisabled ? "rgba(255, 255, 255, 0.5)" : "rgba(255, 255, 255, 0.9)";
    targetCtx.strokeStyle = isDisabled ? "rgba(23, 32, 51, 0.12)" : "rgba(23, 32, 51, 0.24)";
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    if (typeof targetCtx.roundRect === "function") {
      targetCtx.roundRect(control.x, control.y, control.size, control.size, 5);
    } else {
      targetCtx.rect(control.x, control.y, control.size, control.size);
    }
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.fillStyle = isDisabled ? "rgba(23, 32, 51, 0.3)" : control.color;
    targetCtx.font = "bold 14px ui-sans-serif, system-ui, sans-serif";
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillText(control.label, control.x + control.size / 2, control.y + control.size / 2 + 0.5);
    targetCtx.restore();
  }

  targetCtx.save();
  targetCtx.fillStyle = "rgba(255, 255, 255, 0.58)";
  targetCtx.strokeStyle = "rgba(23, 32, 51, 0.24)";
  targetCtx.lineWidth = 1;
  targetCtx.beginPath();
  targetCtx.moveTo(topLeft.x + width, topLeft.y + height - STICKY_RESIZE_HANDLE_SIZE);
  targetCtx.lineTo(topLeft.x + width, topLeft.y + height);
  targetCtx.lineTo(topLeft.x + width - STICKY_RESIZE_HANDLE_SIZE, topLeft.y + height);
  targetCtx.closePath();
  targetCtx.fill();
  targetCtx.stroke();
  targetCtx.restore();
}

function getStickyControlRects(note) {
  const topLeft = worldToScreen(note.x, note.y);
  const width = note.noteWidth * viewport.zoom;
  const height = note.noteHeight * viewport.zoom;
  const size = STICKY_CONTROL_SIZE;
  const gap = STICKY_CONTROL_GAP;
  const top = topLeft.y + gap;
  const right = topLeft.x + width - gap;
  const actions = [
    { action: "confirm", label: "✓", color: "#15803d" },
    { action: "edit", label: "✎", color: boardSelectionColor },
    { action: "delete", label: "×", color: "#b42318" }
  ];

  return {
    buttons: actions.map((item, index) => ({
      ...item,
      x: right - size * (index + 1) - gap * index,
      y: top,
      size
    })),
    resize: {
      x: topLeft.x + width - STICKY_RESIZE_HANDLE_SIZE,
      y: topLeft.y + height - STICKY_RESIZE_HANDLE_SIZE,
      size: STICKY_RESIZE_HANDLE_SIZE
    }
  };
}

function findStickyControlAt(screenPoint) {
  for (let i = strokes.length - 1; i >= 0; i -= 1) {
    const note = strokes[i];
    if (note.type !== "sticky" || !isValidStickyNote(note)) continue;

    const controls = getStickyControlRects(note);
    for (const button of controls.buttons) {
      if (isScreenPointInRect(screenPoint, button)) {
        return {
          note,
          index: i,
          action: button.action
        };
      }
    }

    if (isScreenPointInRect(screenPoint, controls.resize)) {
      return {
        note,
        index: i,
        action: "resize"
      };
    }
  }

  return null;
}

function isScreenPointInRect(point, rect) {
  return point.x >= rect.x
    && point.x <= rect.x + rect.size
    && point.y >= rect.y
    && point.y <= rect.y + rect.size;
}

function drawPreviewShape() {
  if (!previewShape) return;

  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.setLineDash([8, 6]);
  drawStroke(ctx, previewShape);
  ctx.restore();
}

function selectionBounds() {
  let bounds = null;
  for (const stroke of strokes) {
    if (!selectedStrokeIds.has(stroke.id)) continue;
    const box = getStrokeBounds(stroke);
    if (!box) continue;
    const pad = (stroke.width || 0) / 2 + 6 / viewport.zoom;
    if (!bounds) bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    bounds.minX = Math.min(bounds.minX, box.minX - pad);
    bounds.minY = Math.min(bounds.minY, box.minY - pad);
    bounds.maxX = Math.max(bounds.maxX, box.maxX + pad);
    bounds.maxY = Math.max(bounds.maxY, box.maxY + pad);
  }
  return bounds;
}

function insideSelection(world) {
  if (!selectedStrokeIds.size) return false;
  const bounds = selectionBounds();
  return bounds && world.x >= bounds.minX && world.x <= bounds.maxX &&
    world.y >= bounds.minY && world.y <= bounds.maxY;
}

function drawSelectionBox() {
  if (activeTool !== "select") return;
  const bounds = selectionMarquee || (selectedStrokeIds.size && selectionBounds());
  if (!bounds) return;
  const corner = worldToScreen(bounds.minX, bounds.minY);
  const end = worldToScreen(bounds.maxX, bounds.maxY);
  const width = end.x - corner.x;
  const height = end.y - corner.y;
  ctx.save();
  if (selectionMarquee) {
    ctx.fillStyle = boardSelectionFill;
    ctx.fillRect(corner.x, corner.y, width, height);
  }
  ctx.strokeStyle = boardSelectionColor;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(corner.x, corner.y, width, height);
  ctx.restore();
}

function redraw() {
  canvasGuide.hidden = Boolean(strokes.length || currentStroke || previewShape);
  clearCanvas();
  drawGrid();
  drawAllStrokes();
  drawStroke(ctx, currentStroke);
  drawPreviewShape();
  drawSelectionBox();
  updateStickyEditorPosition();
  teachingBoard.refresh();
}

function setTool(tool) {
  if (selectionPointerId !== null) cancelSelection();
  canvas.classList.remove("selection-move");
  activeTool = tool;
  canvas.dataset.tool = tool;
  canvasFrame.dataset.tool = tool;
  for (const button of toolbar.querySelectorAll("[data-tool]")) {
    button.classList.toggle("active", button.dataset.tool === tool);
    button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
  }
  updatePanCursor();
  requestRedraw();
}

function updatePanCursor() {
  canvas.classList.toggle("panning", activeTool === "pan" || isSpacePressed);
}

function updateActiveSwatch() {
  const selectedColor = strokeColor.toLowerCase();
  for (const swatch of toolbar.querySelectorAll("[data-color]")) {
    const active = swatch.dataset.color.toLowerCase() === selectedColor;
    swatch.classList.toggle("active", active);
    swatch.setAttribute("aria-pressed", String(active));
  }
}

function updateActiveStickySwatch() {
  const selectedColor = stickyColor.toLowerCase();
  for (const swatch of toolbar.querySelectorAll("[data-sticky-color]")) {
    swatch.classList.toggle("active", swatch.dataset.stickyColor.toLowerCase() === selectedColor);
  }
}

function getSavedBoardData() {
  return {
    version: "1.0",
    savedAt: new Date().toISOString(),
    viewport: {
      x: viewport.x,
      y: viewport.y,
      zoom: viewport.zoom
    },
    settings: {
      color: strokeColor,
      width: strokeWidth,
      stickyColor,
      smoothStrokes
    },
    strokes
  };
}

function getAnalysisMetadata() {
  const typeCounts = {};
  for (const stroke of strokes) {
    typeCounts[stroke.type] = (typeCounts[stroke.type] || 0) + 1;
  }
  return {
    viewport: { x: Number(viewport.x.toFixed(1)), y: Number(viewport.y.toFixed(1)), zoom: Number(viewport.zoom.toFixed(3)) },
    objectCount: strokes.length,
    objectTypes: typeCounts
  };
}

function captureBoardImage() {
  resizeCanvas();
  const maxDimension = 1280;
  const sourceWidth = canvas.width;
  const sourceHeight = canvas.height;
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  const snapshot = document.createElement("canvas");
  snapshot.width = Math.max(1, Math.round(sourceWidth * scale));
  snapshot.height = Math.max(1, Math.round(sourceHeight * scale));
  const snapshotContext = snapshot.getContext("2d");
  snapshotContext.fillStyle = "#ffffff";
  snapshotContext.fillRect(0, 0, snapshot.width, snapshot.height);
  snapshotContext.drawImage(canvas, 0, 0, snapshot.width, snapshot.height);
  return new Promise((resolve, reject) => {
    snapshot.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("無法擷取白板畫面。"));
    }, "image/png");
  });
}

const sidebarPanels = new Map([
  [historyPanel, "字幕與 AI 對話"], [analysisPanel, "AI 白板分析"],
  [searchPanel, "網路搜尋"], [lessonPanel, "課程講義"], [teacherGuidePanel, "教師指引"]
]);
let currentPanel = historyPanel;

function setSidebarOpen(open) {
  sidebar.hidden = !open;
  workspace.dataset.sidebarOpen = String(open);
  historyBtn.setAttribute("aria-expanded", String(open));
}

function showSidebarPanel(panel) {
  currentPanel = panel;
  for (const item of sidebarPanels.keys()) item.hidden = item !== panel;
  sidebarTitle.textContent = sidebarPanels.get(panel);
  showCaptionsBtn.hidden = panel === historyPanel;
  showAnalysisBtn.hidden = panel === analysisPanel;
  setSidebarOpen(true);
  if (panel === historyPanel) restoreHistoryScroll();
}

function closeSidebarPanel() {
  showSidebarPanel(historyPanel);
  historyList.focus();
}

function setParentConnection(connected) {
  parentConnected = connected;
  connectionBadge.dataset.connected = String(connected);
  connectionBadge.textContent = connected ? "已連線主頁" : "未連線主頁";
  connectionNote.hidden = connected;
  teachingBoard.updateControls();
  updateTeachingNextButton();
}

function requireMainPage(feature) {
  if (parentConnected && window.opener && !window.opener.closed) return true;
  setParentConnection(false);
  showStatus("請從主頁開啟白板，即可使用" + feature + "。");
  return false;
}

function setAnalysisResult(text, state = "") {
  renderMath(analysisResult, text);
  analysisResult.className = `analysis-result ${state}`.trim();
}

function setAnalysisPending(pending) {
  analysisPending = pending;
  analyzeBtn.querySelector("span").textContent = pending ? "分析中…" : "AI 分析白板";
  updateVoiceControls(currentVoiceState, currentVoiceDetail);
}

function hasTeachingContinuation() {
  return parentConnected && parentHasApiKey && parentAnalysisSupported &&
    parentCanContinueTeaching && currentConversationMode !== "general";
}

function updateTeachingNextButton() {
  teachingNextBtn.hidden = !teachingBoard.canAdvance() && !hasTeachingContinuation() && !analysisPending;
  teachingNextBtn.disabled = analysisPending || currentVoiceState === "listening";
  teachingNextBtn.textContent = analysisPending ? "正在準備下一步…" : "繼續下一步 →";
}

function continueTeaching() {
  if (analysisPending || currentVoiceState === "listening") return;
  if (teachingBoard.advance()) return;
  if (hasTeachingContinuation()) void requestBoardAnalysis("下一步");
}

function clearTeachingContinuation() {
  parentCanContinueTeaching = false;
  sendToParent({ type: "socrates.board.teaching-clear" });
  teachingBoard.updateControls();
  updateTeachingNextButton();
}

let activeQuestionId = "";
const QUESTION_HISTORY_KEY = "socrates.board.question-history.v1";
let questionHistory = loadQuestionHistory();
let questionHistoryIndex = questionHistory.length ? questionHistory.length - 1 : -1;
let searchRequestId = "";
let searchPending = false;
let searchItemsData = [];

function loadQuestionHistory() {
  try {
    const value = JSON.parse(window.localStorage.getItem(QUESTION_HISTORY_KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) => item && item.questionId && (item.text || item.summary || item.items?.length)).map((item) => ({
      questionId: String(item.questionId),
      text: String(item.text || ""),
      options: Array.isArray(item.options) ? item.options : [],
      summary: String(item.summary || ""),
      items: Array.isArray(item.items) ? item.items.map((row) => String(row || "").trim()).filter(Boolean).slice(0, 8) : [],
      phase: String(item.phase || ""),
      askContinue: item.askContinue === true,
    })).slice(-100) : [];
  } catch { return []; }
}

function saveQuestionHistory() {
  try { window.localStorage.setItem(QUESTION_HISTORY_KEY, JSON.stringify(questionHistory.slice(-100))); } catch { /* ignore private mode */ }
}
let lessonApi = null;
let lessonSession = null;
let lessonPending = false;
let lessonRequestId = "";
const TEACHER_GUIDE_DRAFT_KEY = "socrates.lesson.teacher-guide.draft.v1";

const lessonApiPromise = import("./lesson.js").then((api) => {
  lessonApi = api;
  lessonSession = api.loadLessonSession();
  renderLessonSession();
  return api;
}).catch((error) => {
  setLessonStatus(error instanceof Error ? error.message : "無法載入講義模組。", "error");
  throw error;
});

function setLessonStatus(text, state = "") {
  lessonStatus.textContent = text;
  lessonStatus.className = `lesson-status ${state}`.trim();
}

function formatLessonBytes(value) {
  const size = Number(value || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function loadTeacherGuideDraft() {
  try {
    const value = JSON.parse(window.localStorage.getItem(TEACHER_GUIDE_DRAFT_KEY) || "null");
    return value && Array.isArray(value.teacherGuides) ? value : { teacherGuides: [], teacherGuideCustom: "" };
  } catch { return { teacherGuides: [], teacherGuideCustom: "" }; }
}

function saveTeacherGuideDraft(teacherGuides, teacherGuideCustom) {
  try { window.localStorage.setItem(TEACHER_GUIDE_DRAFT_KEY, JSON.stringify({ teacherGuides, teacherGuideCustom })); } catch { /* ignore private mode */ }
}

function renderLessonSession() {
  if (!lessonSession) {
    lessonFiles.replaceChildren();
    lessonTopics.replaceChildren();
    lessonEvaluation.replaceChildren();
    const emptyTopics = document.createElement("p"); emptyTopics.className = "lesson-empty"; emptyTopics.textContent = "上傳講義後由 LLM 決定主題數量。"; lessonTopics.append(emptyTopics);
    const emptyEvaluation = document.createElement("p"); emptyEvaluation.className = "lesson-empty"; emptyEvaluation.textContent = "討論結束後顯示各主題完整度。"; lessonEvaluation.append(emptyEvaluation);
    lessonStartBtn.disabled = true; lessonEndBtn.disabled = true; lessonGenerateBtn.disabled = false;
    renderTeacherGuide();
    return;
  }
  lessonFiles.replaceChildren();
  (lessonSession.files || []).forEach((file) => {
    const item = document.createElement("div"); item.className = "lesson-file";
    const details = document.createElement("span"); details.textContent = `${file.name}（${String(file.type || '').toUpperCase()}）`;
    const meta = document.createElement("small"); meta.textContent = `${file.pageCount || 1} 頁 · ${file.characterCount || 0} 字 · ${formatLessonBytes(file.size)}`; details.append(meta); item.append(details); lessonFiles.append(item);
  });
  lessonTopics.replaceChildren();
  if (!lessonSession.topics?.length) {
    const empty = document.createElement("p"); empty.className = "lesson-empty"; empty.textContent = "尚未產生提問主題。"; lessonTopics.append(empty);
  } else lessonSession.topics.forEach((topic) => {
    const item = document.createElement("div"); item.className = "lesson-topic"; item.dataset.status = topic.status || "unasked";
    const title = document.createElement("strong"); title.textContent = topic.title;
    const direction = document.createElement("small"); direction.textContent = `${topic.direction || "未指定引導方向"}${topic.sourceRefs?.length ? `\n來源：${topic.sourceRefs.join(", ")}` : ""}`;
    item.append(title, direction); lessonTopics.append(item);
  });
  lessonEvaluation.replaceChildren();
  if (!lessonSession.evaluation?.length) {
    const empty = document.createElement("p"); empty.className = "lesson-empty"; empty.textContent = "討論結束後顯示各主題完整度。"; lessonEvaluation.append(empty);
  } else lessonSession.evaluation.forEach((row) => {
    const item = document.createElement("div"); item.className = "lesson-evaluation-item";
    const title = document.createElement("strong"); title.textContent = `${row.title}｜${row.completeness === null ? "未觸及" : `${row.completeness}%`}`;
    const comment = document.createElement("small"); comment.textContent = row.completeness === null ? "" : `${row.comment || "未提供評論"}${row.evidence?.length ? `\n證據：${row.evidence.join("；")}` : ""}`;
    item.append(title, comment); lessonEvaluation.append(item);
  });
  const statusLabels = { ready: "講義已載入，請整理提問主題。", "topics-ready": "主題已完成，請開始討論。", discussion: "討論進行中；可隨時結束並評量。", evaluating: "正在評量各主題…", completed: "討論已完成，可重新開始或清除課堂。" };
  if (!lessonPending) setLessonStatus(statusLabels[lessonSession.status] || "講義已載入。", "");
  lessonStartBtn.disabled = !lessonSession.topics?.length || lessonSession.status === "discussion" || lessonSession.status === "evaluating";
  lessonEndBtn.disabled = lessonSession.status !== "discussion" || lessonPending;
  lessonGenerateBtn.disabled = lessonPending || !lessonSession.files?.length;
  renderTeacherGuide();
}

function renderTeacherGuide() {
  const draft = lessonSession || loadTeacherGuideDraft();
  const selected = new Set(Array.isArray(draft.teacherGuides) ? draft.teacherGuides : []);
  teacherGuidePanel.querySelectorAll("[data-guide]").forEach((input) => { input.checked = selected.has(input.dataset.guide); });
  teacherGuideCustom.value = String(draft.teacherGuideCustom || "");
  updateTeacherGuidePreview();
}

function updateTeacherGuidePreview() {
  const selected = [...teacherGuidePanel.querySelectorAll("[data-guide]:checked")].map((input) => input.dataset.guide);
  const lines = [...selected, teacherGuideCustom.value.trim()].filter(Boolean);
  teacherGuidePreview.textContent = lines.length ? `目前會送入 system prompt：\n${lines.map((line) => `• ${line}`).join("\n")}` : "尚未設定額外指引；將使用預設蘇格拉底模式。";
}

function saveTeacherGuide() {
  const guides = [...teacherGuidePanel.querySelectorAll("[data-guide]:checked")].map((input) => input.dataset.guide);
  const custom = teacherGuideCustom.value.trim();
  saveTeacherGuideDraft(guides, custom);
  if (lessonSession && lessonApi) lessonSession = lessonApi.saveLessonSession({ ...lessonSession, teacherGuides: guides, teacherGuideCustom: custom });
  renderTeacherGuide();
  setLessonStatus(lessonSession ? "教師指引已保存，下一次主題整理或提問會套用。" : "教師指引範本已保存；上傳講義後會套用。", "");
  if (lessonSession) sendToParent({ type: "socrates.board.lesson-guide-updated", sessionId: lessonSession.sessionId });
}

async function handleLessonFiles(event) {
  const files = [...(event.target.files || [])];
  if (!files.length) return;
  if (!requireMainPage("講義討論")) { lessonFileInput.value = ""; return; }
  lessonPending = true; setLessonStatus("正在讀取講義文字…", "pending"); renderLessonSession();
  try {
    const api = await lessonApiPromise;
    const parsed = [];
    for (const file of files) parsed.push(await api.extractLessonFile(file));
    const draft = loadTeacherGuideDraft();
    lessonSession = api.saveLessonSession(api.createLessonSession(parsed));
    lessonSession = api.saveLessonSession({ ...lessonSession, teacherGuides: draft.teacherGuides, teacherGuideCustom: draft.teacherGuideCustom });
    lessonPending = false; renderLessonSession(); setLessonStatus("講義已讀取，正在整理提問主題…", "pending");
    sendToParent({ type: "socrates.board.lesson-ready", sessionId: lessonSession.sessionId });
  } catch (error) {
    lessonPending = false; setLessonStatus(error instanceof Error ? error.message : "講義讀取失敗。", "error"); renderLessonSession();
  } finally { lessonFileInput.value = ""; }
}

function requestLessonTopics() {
  if (!requireMainPage("講義討論") || !lessonSession?.sessionId || lessonPending) return;
  lessonPending = true; lessonRequestId = `lesson-topics-${Date.now()}`; setLessonStatus("正在請 LLM 根據講義整理主題…", "pending"); renderLessonSession();
  if (!sendToParent({ type: "socrates.board.lesson-ready", sessionId: lessonSession.sessionId, requestId: lessonRequestId })) {
    lessonPending = false; setLessonStatus("主頁已關閉，無法整理講義主題。", "error"); renderLessonSession();
  }
}

function startLesson() {
  if (!requireMainPage("講義討論") || !lessonSession?.sessionId || !lessonSession.topics?.length) return;
  sendToParent({ type: "socrates.board.lesson-start", sessionId: lessonSession.sessionId });
}

function endLesson() {
  if (!requireMainPage("講義評量") || !lessonSession?.sessionId || lessonSession.status !== "discussion") return;
  if (!confirm("確定要結束講義討論並產生各主題評量嗎？")) return;
  lessonPending = true; setLessonStatus("正在結束討論並評量…", "pending"); renderLessonSession();
  sendToParent({ type: "socrates.board.lesson-end", sessionId: lessonSession.sessionId });
}

function clearLesson() {
  if (!confirm("確定要清除目前課堂、講義、主題與評量資料嗎？")) return;
  lessonApi?.clearLessonSession(); lessonSession = null; lessonPending = false; renderLessonSession(); setLessonStatus("本地課堂已清除。", ""); sendToParent({ type: "socrates.board.lesson-clear" });
}

function updateVoiceControls(state, detail = "") {
  currentVoiceState = state;
  currentVoiceDetail = detail;
  analyzeBtn.disabled = analysisPending || state === "listening";
  const labels = { listening: "聽取中", thinking: "思考中", speaking: "朗讀中", idle: "待命", "await-tap": "等待操作", error: "錯誤" };
  const voiceLabel = labels[state] || "待命";
  voiceStatus.textContent = analysisPending ? (state === "speaking" || state === "listening" ? `${voiceLabel}・分析白板中` : "分析白板中") : voiceLabel;
  voiceStatus.dataset.state = analysisPending ? "analyzing" : state;
  voiceStatus.title = analysisPending ? "AI 正在分析白板" : detail;
  const actions = { listening: "停止收音", speaking: "停止朗讀", thinking: "停止處理" };
  const stopping = Boolean(actions[state]);
  const action = actions[state] || "開始說話";
  voiceToggleButton.disabled = analysisPending && !stopping;
  voiceToggleButton.setAttribute("aria-pressed", String(state === "listening"));
  voiceToggleButton.setAttribute("aria-label", action);
  voiceToggleButton.title = action;
  voiceToggleButton.querySelector("span").textContent = action;
  voiceToggleButton.querySelector("use").setAttribute("href", stopping ? "#board-stop" : "#board-mic");
  voiceToggleButton.dataset.interruptible = String(stopping);
  liveLabel.textContent = voiceLabel;
  liveText.textContent = detail || (state === "idle" ? "開始說話後，這裡會顯示語音狀態。" : "");
  teachingBoard.updateControls();
  updateTeachingNextButton();
}

function showQuestionLayer(message) {
  const text = typeof message.text === "string" ? message.text.trim() : "";
  const summary = typeof message.summary === "string" ? message.summary.trim().slice(0, 800) : "";
  const items = Array.isArray(message.items) ? message.items.map((item) => String(item || "").trim().slice(0, 240)).filter(Boolean).slice(0, 8) : [];

  const questionId = String(message.questionId || `question-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const options = Array.isArray(message.options) ? message.options
    .map((option) => ({ label: String(option?.label || "").trim().slice(0, 4), text: String(option?.text || "").trim().slice(0, 240) }))
    .filter((option) => option.text).slice(0, 8) : [];
  if (!text && !summary && !items.length && !options.length) return;
  activeQuestionId = questionId;
  const existingIndex = questionHistory.findIndex((item) => item.questionId === questionId);
  if (existingIndex >= 0) questionHistoryIndex = existingIndex;
  else {
    questionHistory.push({ questionId, text, options, summary, items, phase: String(message.phase || ""), askContinue: message.askContinue === true });
    questionHistoryIndex = questionHistory.length - 1;
    saveQuestionHistory();
  }
  if (existingIndex >= 0 && options.length) {
    questionHistory[existingIndex].options = options;
    saveQuestionHistory();
  }
  if (existingIndex >= 0 && (summary || items.length || message.phase)) {
    questionHistory[existingIndex].summary = summary;
    questionHistory[existingIndex].items = items;
    questionHistory[existingIndex].phase = String(message.phase || "");
    questionHistory[existingIndex].askContinue = message.askContinue === true;
    saveQuestionHistory();
  }
  renderQuestionHistoryItem();
  questionLayer.hidden = false;
  questionEmpty.hidden = true;
}

function hideQuestionLayer(message = {}) {
  const questionId = String(message.questionId || "");
  if (questionId && activeQuestionId && questionId !== activeQuestionId) return;
  activeQuestionId = "";
  questionLayer.hidden = true;
  questionEmpty.hidden = false;
}

function renderQuestionHistoryItem() {
  const item = questionHistory[questionHistoryIndex];
  if (!item) {
    questionLayer.hidden = true;
    questionEmpty.hidden = false;
    questionLayerLabel.textContent = "AI訊息";
    renderMath(questionLayerText, "");
    questionLayerText.hidden = true;
    renderMath(questionLayerSummary, "");
    questionLayerSummary.hidden = true;
    questionLayerItems.replaceChildren();
    questionLayerItems.hidden = true;
    questionLayerOptions.replaceChildren();
    questionLayerOptions.hidden = true;
    questionPrevious.disabled = true;
    questionNext.disabled = true;
    voiceQuestionButton.disabled = true;
    return;
  }
  activeQuestionId = item.questionId;
  questionLayerLabel.textContent = `AI訊息｜第 ${questionHistoryIndex + 1} 則`;
  renderMath(questionLayerText, item.text);
  questionLayerText.hidden = !item.text;
  renderMath(questionLayerSummary, item.summary ? `目前整理：${item.summary}` : "");
  questionLayerSummary.hidden = !item.summary;
  questionLayerItems.replaceChildren();
  const items = Array.isArray(item.items) ? item.items : [];
  items.forEach((value) => {
    const row = document.createElement("li");
    renderMath(row, value);
    questionLayerItems.append(row);
  });
  questionLayerItems.hidden = items.length === 0;
  questionLayerOptions.replaceChildren();
  const options = Array.isArray(item.options) ? item.options : [];
  options.forEach((option) => {
    const row = document.createElement("li");
    row.className = "question-layer-option";
    const label = document.createElement("span");
    label.className = "question-layer-option-label";
    label.textContent = option.label ? `${option.label}.` : "•";
    const text = document.createElement("span");
    renderMath(text, option.text);
    row.append(label, text);
    questionLayerOptions.append(row);
  });
  questionLayerOptions.hidden = options.length === 0;
  questionPrevious.disabled = questionHistoryIndex <= 0;
  questionNext.disabled = questionHistoryIndex >= questionHistory.length - 1;
  voiceQuestionButton.disabled = false;
}

function showLatestQuestion() {
  if (!questionHistory.length) return;
  questionHistoryIndex = questionHistory.length - 1;
  renderQuestionHistoryItem();
  questionLayer.hidden = false;
  questionEmpty.hidden = true;
}

function clearQuestionHistory() {
  questionHistory = [];
  questionHistoryIndex = -1;
  activeQuestionId = "";
  saveQuestionHistory();
  renderQuestionHistoryItem();
}

function setSearchStatus(text, state = "") {
  searchStatus.textContent = text;
  searchStatus.className = `search-status ${state}`.trim();
}

function setSearchHint(text, visible = true) {
  searchHint.textContent = text;
  searchHint.hidden = !visible;
}

function renderSearchItems(items) {
  searchItems.replaceChildren();
  searchItemsData = Array.isArray(items) ? items : [];
  if (!searchItemsData.length) {
    setSearchStatus("沒有找到可整理的搜尋結果。", "");
    return;
  }
  searchItemsData.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "search-item";
    const select = document.createElement("button");
    select.type = "button";
    select.className = "search-item";
    select.setAttribute("aria-label", `選取搜尋結果：${item.title || `結果 ${index + 1}`}`);
    const title = document.createElement("span");
    title.className = "search-item-title";
    title.textContent = item.title || `搜尋結果 ${index + 1}`;
    const summary = document.createElement("p");
    summary.className = "search-item-summary";
    summary.textContent = item.summary || item.snippet || "沒有摘要。";
    const meta = document.createElement("div");
    meta.className = "search-item-meta";
    meta.textContent = `${item.sourceName || "未知來源"}${item.publishedAt ? ` · ${item.publishedAt}` : ""} · 信心：${item.confidence || "medium"}`;
    select.append(title, summary, meta);
    const points = Array.isArray(item.keyPoints) && item.keyPoints.length ? document.createElement("ul") : null;
    if (points) {
      points.className = "search-item-points";
      item.keyPoints.slice(0, 3).forEach((point) => { const li = document.createElement("li"); li.textContent = point; points.append(li); });
    }
    const source = document.createElement("a");
    source.className = "search-item-link";
    source.href = item.sourceUrl || "#";
    source.target = "_blank";
    source.rel = "noreferrer noopener";
    source.textContent = item.sourceUrl || "沒有來源網址";
    source.addEventListener("click", (event) => event.stopPropagation());
    select.addEventListener("click", () => {
      setSearchStatus("已選取結果，AI 正在根據這筆資料繼續對話…", "");
      sendToParent({ type: "socrates.board.search-item-selected", requestId: searchRequestId, item });
    });
    card.replaceChildren(select);
    if (points) card.append(points);
    card.append(source);
    searchItems.append(card);
  });
}

function requestSearch() {
  if (searchPending) return;
  if (!requireMainPage("網路搜尋")) {
    setSearchStatus("請從主頁開啟白板，以使用網路搜尋。", "error");
    return;
  }
  if (!parentSearchConfigured) {
    setSearchStatus("請先在主頁設定搜尋模型、Google 搜尋 API Key 與搜尋引擎 ID（CX）。", "error");
    return;
  }
  const prompt = searchPrompt.value.trim();
  if (!prompt) {
    setSearchStatus("請先輸入搜尋要求。", "error");
    searchPrompt.focus();
    return;
  }
  searchRequestId = `search-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  searchPending = true;
  searchItems.replaceChildren();
  setSearchHint("AI 正在搜尋網路，請稍候…");
  setSearchStatus("正在送出搜尋要求…", "pending");
  const sent = sendToParent({ type: "socrates.board.search-request", requestId: searchRequestId, prompt });
  if (!sent) {
    searchPending = false;
    setSearchStatus("主頁已關閉，無法執行搜尋。", "error");
  }
}

function sendToParent(message) {
  if (!window.opener || window.opener.closed) return false;
  const targetOrigin = window.location.origin === "null" ? "*" : window.location.origin;
  window.opener.postMessage(message, targetOrigin);
  return true;
}

async function sendConversationSnapshot(requestId) {
  conversationSnapshot = { requestId, anchor: null };
  if (!strokes.length) {
    sendToParent({ type: "socrates.board.snapshot-result", requestId });
    return;
  }
  try {
    confirmStickyEdit();
    const capture = captureBoardImage();
    const anchor = captureTeachingAnchor();
    const metadata = getAnalysisMetadata();
    conversationSnapshot = { requestId, anchor };
    const image = await capture;
    if (conversationSnapshot?.requestId === requestId) {
      sendToParent({ type: "socrates.board.snapshot-result", requestId, image, metadata });
    }
  } catch {
    if (conversationSnapshot?.requestId === requestId) {
      sendToParent({ type: "socrates.board.snapshot-result", requestId, error: "目前無法擷取白板畫面。" });
    }
  }
}

async function requestBoardAnalysis(promptOverride) {
  if (analysisPending || currentVoiceState === "listening") return;
  showSidebarPanel(analysisPanel);
  if (!requireMainPage("AI 白板分析")) {
    setAnalysisResult("請從主頁開啟白板，以使用 AI 白板分析。", "error");
    return;
  }
  const prompt = typeof promptOverride === "string" ? promptOverride : analysisPrompt.value.trim();
  if (isNextTeachingStep(prompt) && teachingBoard.advance()) {
    if (typeof promptOverride !== "string") analysisPrompt.value = "";
    return;
  }
  if (!parentHasApiKey || !parentAnalysisSupported) {
    setAnalysisResult(parentHasApiKey ? "請在主頁選擇支援影像輸入的白板模型。" : "請先在主頁設定 API Key。", "error");
    return;
  }

  const requestId = `board-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  analysisRequestId = requestId;
  analysisReplyReceived = false;
  setAnalysisPending(true);
  setAnalysisResult("正在擷取白板畫面並等待模型分析…", "pending");
  showStatus("正在送出白板分析…");

  try {
    confirmStickyEdit();
    redraw();
    const capture = captureBoardImage();
    viewportSnapshots.clear();
    viewportSnapshots.set(requestId, captureTeachingAnchor());
    const metadata = getAnalysisMetadata();
    const image = await capture;
    if (analysisRequestId !== requestId) return;
    const sent = sendToParent({
      type: "socrates.board.analysis-request",
      requestId,
      image,
      metadata,
      prompt
    });
    if (!sent) throw new Error("主頁已關閉，無法送出白板分析。");
  } catch (error) {
    if (analysisRequestId !== requestId) return;
    viewportSnapshots.delete(requestId);
    setAnalysisPending(false);
    setAnalysisResult(error instanceof Error ? error.message : "無法擷取白板畫面。", "error");
    showStatus("白板分析送出失敗。");
  }
}

let followHistory = true;
let historyScrollTop = 0;
let latestStudentMessageId = null;
let hasConversationSnapshot = false;
function restoreHistoryScroll() {
  if (historyList.clientHeight) historyList.scrollTop = followHistory ? historyList.scrollHeight : historyScrollTop;
}
historyList.addEventListener("scroll", () => {
  if (!historyList.clientHeight) return;
  historyScrollTop = historyList.scrollTop;
  followHistory = historyList.scrollHeight - historyScrollTop - historyList.clientHeight < 50;
});

function renderConversationHistory(entries) {
  historyList.replaceChildren();
  if (!entries.length) {
    followHistory = true;
    historyScrollTop = 0;
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "目前還沒有對話。";
    historyList.append(empty);
    return;
  }
  for (const entry of entries) {
    const article = document.createElement("article");
    article.className = `history-message ${["user", "assistant"].includes(entry.role) ? entry.role : "system"}`;
    const role = document.createElement("span");
    role.className = "history-role";
    role.textContent = entry.source === "mode-change" ? "模式切換" : entry.source === "board" ? "白板分析" : entry.source === "guided" ? "引導思考" : entry.role === "user" ? "學生" : "AI 導師";
    const text = document.createElement("p");
    if (entry.role === "assistant" || entry.source === "board") renderMath(text, entry.text);
    else text.textContent = String(entry.text || "");
    article.append(role, text);
    if (entry.role === "assistant") {
      const replay = document.createElement("button");
      replay.className = "history-replay";
      replay.type = "button";
      replay.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#board-reply"/></svg>朗讀這段';
      replay.setAttribute("aria-label", "使用目前角色的聲音朗讀這段 AI 回覆");
      replay.addEventListener("click", () => {
        if (!sendToParent({ type: "socrates.board.history-replay", id: entry.id })) showStatus("主頁已關閉，無法重新朗讀。");
      });
      article.append(replay);
    }
    historyList.append(article);
  }
  restoreHistoryScroll();
}

function syncConversationHistory(entries) {
  const latestStudent = entries.findLast(entry =>
    entry.role === "user" && entry.source !== "board" && entry.source !== "search-request"
  );
  const nextId = latestStudent?.id ?? null;
  const newStudentTurn = hasConversationSnapshot && nextId !== null && nextId !== latestStudentMessageId;
  latestStudentMessageId = nextId;
  hasConversationSnapshot = true;
  if (newStudentTurn && !sidebar.hidden && currentPanel !== historyPanel) showSidebarPanel(historyPanel);
  renderConversationHistory(entries);
}

function handleParentMessage(event) {
  if (!window.opener || event.source !== window.opener) return;
  if (window.location.origin !== "null" && event.origin !== window.location.origin) return;
  const message = event.data || {};
  if (message.type === "socrates.board.ready-ack") {
    setParentConnection(true);
    parentSupportsAnalysisDictation = message.analysisDictationSupported === true;
    interruptMode.checked = message.interruptMode === true;
    if (message.analysisInFlight && message.analysisRequestId && message.analysisRequestId !== analysisRequestId) {
      analysisRequestId = String(message.analysisRequestId);
      viewportSnapshots.clear();
      analysisReplyReceived = false;
      setAnalysisPending(true);
      setAnalysisResult("模型正在閱讀白板內容，請稍候…", "pending");
      if (currentPanel === historyPanel) showSidebarPanel(analysisPanel);
    }
    currentConversationMode = ["general", "guided", "socratic"].includes(message.mode) ? message.mode : "guided";
    teachingBoard.setMode(currentConversationMode);
    sendToParent({ type: "socrates.board.teaching-progress", canAdvance: teachingBoard.canAdvance() });
    updateModeButtons();
    const analysisSupported = message.analysisSupported !== false;
    parentHasApiKey = Boolean(message.hasApiKey);
    parentCanContinueTeaching = message.canContinueTeaching === true;
    parentAnalysisSupported = analysisSupported;
    parentSearchConfigured = message.searchConfigured !== false;
    analysisModel.textContent = message.hasApiKey ? `模型：${message.modelId || "已設定"}` : "主頁尚未設定 API Key";
    if (!message.hasApiKey) setAnalysisResult("請先回到主頁的設定面板輸入 API Key。", "error");
    else if (!analysisSupported) setAnalysisResult("請在主頁選擇支援影像輸入的白板模型。", "error");
    if (!message.searchConfigured) setSearchStatus("請先在主頁設定搜尋模型、Google 搜尋 API Key 與搜尋引擎 ID（CX）。", "error");
    teachingBoard.updateControls();
    updateTeachingNextButton();
    return;
  }
  if (message.type === "socrates.board.conversation-history") {
    syncConversationHistory(Array.isArray(message.entries) ? message.entries : []);
    return;
  }
  if (message.type === "socrates.board.clear-all") {
    clearAllLocalData();
    return;
  }
  if (message.type === "socrates.board.question-show") {
    showQuestionLayer(message);
    return;
  }
  if (message.type === "socrates.board.question-hide") {
    hideQuestionLayer(message);
    return;
  }
  if (message.type === "socrates.board.question-history-clear") {
    clearQuestionHistory();
    return;
  }
  if (message.type === "socrates.board.search-started") {
    if (typeof message.requestId !== "string" || !message.requestId) return;
    if (message.requestId !== searchRequestId) {
      searchRequestId = message.requestId;
      searchItems.replaceChildren();
      showSidebarPanel(searchPanel);
    }
    searchPending = true;
    searchSubmit.disabled = true;
    setSearchHint("AI 正在產生搜尋關鍵詞…");
    setSearchStatus("AI 正在產生搜尋關鍵詞…", "pending");
    return;
  }
  if (message.type === "socrates.board.search-query") {
    if (message.requestId !== searchRequestId) return;
    searchQueryLabel.textContent = `搜尋關鍵詞：${message.query || "（未提供）"}`;
    setSearchHint(`AI 正在搜尋：「${message.query || ""}」`);
    setSearchStatus("正在查詢網路結果…", "pending");
    return;
  }
  if (message.type === "socrates.board.search-organizing") {
    if (message.requestId !== searchRequestId) return;
    setSearchHint("AI 正在整理搜尋結果…");
    setSearchStatus(`已找到 ${message.count || 0} 筆結果，AI 正在整理…`, "pending");
    return;
  }
  if (message.type === "socrates.board.search-result") {
    if (message.requestId !== searchRequestId) return;
    searchPending = false;
    searchSubmit.disabled = false;
    searchQueryLabel.textContent = `搜尋關鍵詞：${message.query || "（未提供）"}`;
    setSearchHint(`已整理 ${Array.isArray(message.items) ? message.items.length : 0} 筆結果，請選擇一則繼續對話。`);
    setSearchStatus(`AI 已整理 ${Array.isArray(message.items) ? message.items.length : 0} 筆結果。點選卡片後，AI 會繼續對話。`, "");
    renderSearchItems(message.items);
    showStatus("AI 網路搜尋完成。");
    return;
  }
  if (message.type === "socrates.board.search-followup-started") {
    if (message.requestId !== searchRequestId) return;
    searchPending = true;
    searchSubmit.disabled = true;
    setSearchHint("💬 AI 正在根據你選取的搜尋結果回覆…");
    setSearchStatus("AI 正在根據選取的結果繼續對話…", "pending");
    return;
  }
  if (message.type === "socrates.board.search-followup-result") {
    if (message.requestId !== searchRequestId) return;
    searchPending = false;
    searchSubmit.disabled = false;
    setSearchHint("AI 已根據選取的搜尋結果完成回覆。");
    setSearchStatus(message.text || "AI 已完成後續回答。", "");
    showStatus("AI 已根據搜尋結果回覆。");
    return;
  }
  if (message.type === "socrates.board.search-error" || message.type === "socrates.board.search-followup-error") {
    if (message.requestId !== searchRequestId) return;
    searchPending = false;
    searchSubmit.disabled = false;
    setSearchHint("搜尋流程發生問題，請檢查設定後重試。");
    setSearchStatus(message.error || "搜尋失敗。", "error");
    showStatus("網路搜尋失敗。");
    return;
  }
  if (message.type === "socrates.board.lesson-topics-started") {
    lessonPending = true; lessonRequestId = String(message.requestId || ""); setLessonStatus("LLM 正在閱讀講義並整理提問主題…", "pending"); renderLessonSession(); return;
  }
  if (message.type === "socrates.board.lesson-topics-result") {
    if (message.requestId && lessonRequestId && message.requestId !== lessonRequestId) return;
    if (message.sessionId && lessonSession?.sessionId !== message.sessionId) return;
    lessonPending = false;
    if (lessonSession && Array.isArray(message.topics)) {
      lessonSession = lessonApi?.saveLessonSession({ ...lessonSession, topics: message.topics, status: "topics-ready", evaluation: null }) || lessonSession;
    }
    renderLessonSession(); setLessonStatus("主題已完成，請開始討論。", ""); showStatus("講義提問主題已完成。"); return;
  }
  if (message.type === "socrates.board.lesson-started") {
    lessonPending = false; if (lessonSession) lessonSession.status = "discussion"; renderLessonSession(); setLessonStatus("討論進行中；可按白板上的結束按鈕完成評量。", ""); showStatus("講義討論已開始。"); return;
  }
  if (message.type === "socrates.board.lesson-turn-result") {
    if (lessonSession && Array.isArray(message.topicIds)) {
      lessonSession.topics = lessonSession.topics.map((topic) => message.topicIds.includes(topic.id) ? { ...topic, status: "asked" } : topic);
      lessonApi?.saveLessonSession(lessonSession);
    }
    renderLessonSession(); return;
  }
  if (message.type === "socrates.board.lesson-evaluation-started") {
    lessonPending = true; setLessonStatus("正在評量各主題的完整度…", "pending"); renderLessonSession(); return;
  }
  if (message.type === "socrates.board.lesson-evaluation-result") {
    lessonPending = false;
    if (lessonSession && Array.isArray(message.evaluation)) lessonSession = lessonApi?.saveLessonSession({ ...lessonSession, status: "completed", evaluation: message.evaluation }) || lessonSession;
    renderLessonSession(); setLessonStatus("討論已完成；未被觸及的主題保持留白。", ""); showStatus("講義討論評量完成。"); return;
  }
  if (message.type === "socrates.board.lesson-error") {
    if (message.requestId && lessonRequestId && message.requestId !== lessonRequestId) return;
    lessonPending = false; setLessonStatus(message.error || "講義流程失敗。", "error"); renderLessonSession(); return;
  }
  if (message.type === "socrates.board.voice-state") {
    updateVoiceControls(String(message.state || "idle"), String(message.detail || ""));
    if (pendingSpokenStep && currentVoiceState !== "listening") {
      pendingSpokenStep = false;
      if (currentVoiceState === "await-tap") continueTeaching();
    }
    return;
  }
  if (message.type === "socrates.board.analysis-transcript") {
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (!text) return;
    if (isNextTeachingStep(text) && (teachingBoard.canAdvance() || hasTeachingContinuation())) {
      // The recognition completion message that follows re-enables analysis.
      pendingSpokenStep = true;
      return;
    }
    const draft = analysisPrompt.value.trimEnd();
    const combined = draft ? `${draft}\n${text}` : text;
    analysisPrompt.value = combined.slice(0, analysisPrompt.maxLength);
    showStatus(combined.length > analysisPrompt.maxLength
      ? "分析提示已達字數上限，請檢查提示詞。"
      : "語音已轉寫，請確認提示詞後按「AI 分析白板」。");
    return;
  }
  if (message.type === "socrates.board.teaching-next") {
    continueTeaching();
    return;
  }
  if (message.type === "socrates.board.teaching-context") {
    parentCanContinueTeaching = message.available === true;
    teachingBoard.updateControls();
    updateTeachingNextButton();
    return;
  }
  if (message.type === "socrates.board.interim-caption") {
    if (currentVoiceState === "listening") {
      liveLabel.textContent = typeof message.label === "string" && message.label ? message.label : "聽取中";
      liveText.textContent = typeof message.text === "string" && message.text ? message.text : currentVoiceDetail;
    }
    return;
  }
  if (message.type === "socrates.board.snapshot-request" && typeof message.requestId === "string") {
    void sendConversationSnapshot(message.requestId);
    return;
  }
  if (message.type === "socrates.board.draw-plan") {
    if (message.requestId && conversationSnapshot?.requestId !== message.requestId) return;
    const anchor = message.requestId ? conversationSnapshot.anchor : undefined;
    if (teachingBoard.show(message.boardPlan, anchor, { model: true })) showStatus("已顯示 AI 教學步驟。");
    return;
  }
  if (message.requestId !== analysisRequestId) return;
  if (message.type === "socrates.board.analysis-started") {
    analysisModel.textContent = `模型：${message.modelId || "分析中"}`;
    setAnalysisResult("模型正在閱讀白板內容，請稍候…", "pending");
  } else if (message.type === "socrates.board.analysis-result") {
    setAnalysisPending(false);
    analysisReplyReceived = true;
    setAnalysisResult(message.text || "模型沒有回傳分析內容。");
    const snapshot = viewportSnapshots.get(message.requestId);
    viewportSnapshots.delete(message.requestId);
    const drawn = message.boardPlan && (snapshot || message.boardPlan.mode !== "overlay") &&
      teachingBoard.show(message.boardPlan, snapshot, { append: message.appendStep === true, model: true });
    showStatus(drawn ? "AI 白板分析完成，已顯示教學步驟。" : "AI 白板分析完成，本次回覆只有文字。");
  } else if (message.type === "socrates.board.followup-queued") {
    setAnalysisPending(false);
    if (!analysisReplyReceived) setAnalysisResult(message.message || "白板分析完成，等待目前語音朗讀結束…", "pending");
    showStatus("已排入語音回覆。");
  } else if (message.type === "socrates.board.followup-started") {
    setAnalysisPending(false);
    if (!analysisReplyReceived) setAnalysisResult("正在根據白板分析產生語音回覆…", "pending");
  } else if (message.type === "socrates.board.followup-waiting-visibility") {
    setAnalysisPending(false);
    if (!analysisReplyReceived) setAnalysisResult(message.message || "請切回主頁繼續白板回覆。", "pending");
    showStatus("請切回主頁繼續白板回覆。");
  } else if (message.type === "socrates.board.followup-result") {
    setAnalysisPending(false);
    if (!analysisReplyReceived) setAnalysisResult(message.text || "語音回覆已開始。", "pending");
    showStatus("主頁正在朗讀白板回覆。");
  } else if (message.type === "socrates.board.followup-error") {
    setAnalysisPending(false);
    if (!analysisReplyReceived) setAnalysisResult(message.error || "無法產生白板語音回覆。", "error");
    showStatus("白板語音回覆失敗。");
  } else if (message.type === "socrates.board.analysis-error") {
    viewportSnapshots.delete(message.requestId);
    setAnalysisPending(false);
    setAnalysisResult(message.error || "白板分析失敗。", "error");
    showStatus("AI 白板分析失敗。");
  }
}

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveBoardToLocalStorage, AUTOSAVE_DELAY);
}

function saveBoardToLocalStorage() {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(getSavedBoardData()));
  } catch (error) {
    console.warn("無法自動儲存白板。", error);
  }
}

function resetBoardCanvas() {
  if (selectionPointerId !== null) cancelSelection();
  clearTimeout(autosaveTimer);
  strokes = [];
  undoStack = [];
  redoStack = [];
  selectedStrokeIds.clear();
  editingStickyId = null;
  editingStickyOriginal = null;
  stickyEditor.value = "";
  stickyEditor.style.display = "none";
  cancelDrawing();
  markLayerDirty();
  requestRedraw();
  updateUndoButton();
  try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore private mode */ }
}

function clearAllLocalData() {
  resetBoardCanvas();
  teachingBoard.clear();
  restoreViewport();
  viewportSnapshots.clear();
  conversationSnapshot = null;
  analysisReplyReceived = false;
  questionHistory = [];
  questionHistoryIndex = -1;
  activeQuestionId = "";
  try {
    localStorage.removeItem(QUESTION_HISTORY_KEY);
    localStorage.removeItem("socrates.lesson.session.v1");
    localStorage.removeItem(TEACHER_GUIDE_DRAFT_KEY);
  } catch { /* ignore private mode */ }
  renderQuestionHistoryItem();
  const sidebarWasOpen = !sidebar.hidden;
  showSidebarPanel(historyPanel);
  setSidebarOpen(sidebarWasOpen);
  syncConversationHistory([]);
  analysisRequestId = "";
  analysisPrompt.value = "";
  parentCanContinueTeaching = false;
  pendingSpokenStep = false;
  setAnalysisPending(false);
  setAnalysisResult("按下「AI 分析白板」後，會擷取目前白板畫面並送到模型。");
  searchItems.replaceChildren();
  searchItemsData = [];
  searchPending = false;
  searchRequestId = "";
  searchSubmit.disabled = false;
  searchPrompt.value = "";
  searchQueryLabel.textContent = "輸入問題，AI 會產生搜尋關鍵詞";
  setSearchStatus("尚未搜尋。");
  lessonRequestId = "";
  lessonSession = null;
  lessonPending = false;
  renderLessonSession();
  renderTeacherGuide();
  setLessonStatus("尚未載入講義。");
  setSearchHint("", false);
  showStatus("對話、AI 問題與白板內容已清除。API Key 保留。 ");
}

function loadBoardFromLocalStorage() {
  let savedText = "";
  try {
    savedText = localStorage.getItem(AUTOSAVE_KEY);
  } catch (error) {
    console.warn("無法讀取自動儲存白板。", error);
    return;
  }

  if (!savedText) return;

  try {
    const data = JSON.parse(savedText);
    if (!data || !Array.isArray(data.strokes)) return;

    strokes = data.strokes.filter((stroke) => stroke.type !== "sticky").filter(isValidStroke).map(cloneStroke);
    undoStack = [];
    redoStack = [];
    selectedStrokeIds.clear();

    restoreViewport(data.viewport);

    if (data.settings) {
      if ([2, 4, 8].includes(data.settings.width)) strokeWidth = data.settings.width;
      penWidth.value = String(strokeWidth);
      if ([DEFAULT_STROKE_COLOR, "#dc2626", "#1d4ed8", "#15803d"].includes(String(data.settings.color || "").toLowerCase())) {
        strokeColor = String(data.settings.color).toLowerCase();
      }

      if (typeof data.settings.stickyColor === "string" && /^#[0-9a-f]{6}$/i.test(data.settings.stickyColor)) {
        stickyColor = data.settings.stickyColor;
      }

      if (typeof data.settings.smoothStrokes === "boolean") {
        smoothStrokes = data.settings.smoothStrokes;
        smoothToggleBtn.classList.toggle("active", smoothStrokes);
        smoothToggleBtn.setAttribute("aria-pressed", String(smoothStrokes));
      }
    }

    updateUndoButton();
    updateActiveSwatch();
    updateActiveStickySwatch();
    markLayerDirty();
  } catch (error) {
    console.warn("自動儲存資料格式錯誤，已忽略。", error);
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function restoreViewport(saved) {
  viewport.x = Number.isFinite(saved?.x) ? saved.x : 0;
  viewport.y = Number.isFinite(saved?.y) ? saved.y : 0;
  viewport.zoom = Number.isFinite(saved?.zoom) ? clamp(saved.zoom, MIN_ZOOM, MAX_ZOOM) : 1;
  zoomLevel.textContent = Math.round(viewport.zoom * 100) + "%";
}

function updateViewport(next) {
  restoreViewport(next);
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
}

function zoomAt(screenX, screenY, newZoom) {
  if (![screenX, screenY, newZoom].every(Number.isFinite)) return;
  const zoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
  if (zoom === viewport.zoom) return;
  const anchor = screenToWorld(screenX, screenY);
  updateViewport({
    x: anchor.x - (screenX - cssWidth() / 2) / zoom,
    y: anchor.y - (screenY - cssHeight() / 2) / zoom,
    zoom
  });
}

function panBy(deltaX, deltaY) {
  if (![deltaX, deltaY].every(Number.isFinite) || (!deltaX && !deltaY)) return;
  updateViewport({ x: viewport.x - deltaX / viewport.zoom, y: viewport.y - deltaY / viewport.zoom, zoom: viewport.zoom });
}

function studentBounds() {
  return strokes.flatMap(stroke => {
    const bounds = getStrokeBounds(stroke);
    if (!bounds) return [];
    const pad = (stroke.width || 0) / 2;
    return [{ minX: bounds.minX - pad, minY: bounds.minY - pad, maxX: bounds.maxX + pad, maxY: bounds.maxY + pad }];
  });
}

function fitContents() {
  const bounds = [...studentBounds(), ...teachingBoard.bounds()];
  if (!bounds.length) { updateViewport(); return; }
  const combined = bounds.reduce((area, item) => ({
    minX: Math.min(area.minX, item.minX), minY: Math.min(area.minY, item.minY),
    maxX: Math.max(area.maxX, item.maxX), maxY: Math.max(area.maxY, item.maxY)
  }));
  const { minX, minY, maxX, maxY } = combined;
  const zoom = Math.min(1, Math.max(1, cssWidth() - 48) / Math.max(1, maxX - minX),
    Math.max(1, cssHeight() - 92) / Math.max(1, maxY - minY));
  updateViewport({ x: minX + (maxX - minX) / 2, y: minY + (maxY - minY) / 2, zoom });
}

function zoomFromCenter(factor) {
  zoomAt(cssWidth() / 2, cssHeight() / 2, viewport.zoom * factor);
}

document.getElementById("zoomOut").addEventListener("click", () => zoomFromCenter(1 / 1.25));
document.getElementById("zoomIn").addEventListener("click", () => zoomFromCenter(1.25));
zoomLevel.addEventListener("click", () => updateViewport());
document.getElementById("fitContents").addEventListener("click", fitContents);

function cancelDrawing() {
  drawingPointerId = null;
  strokeErasePointerId = null;
  cancelSelection();
  erasedStrokeIds.clear();
  currentStroke = null;
  previewShape = null;
}

function addStickyNote() {
  confirmStickyEdit();
  const center = screenToWorld(cssWidth() / 2, cssHeight() / 2);
  const note = {
    id: newId("sticky"),
    type: "sticky",
    color: stickyColor,
    x: center.x - DEFAULT_STICKY_SIZE / 2,
    y: center.y - DEFAULT_STICKY_SIZE / 2,
    noteWidth: DEFAULT_STICKY_SIZE,
    noteHeight: DEFAULT_STICKY_SIZE,
    text: ""
  };

  strokes.push(note);
  selectedStrokeIds = new Set([note.id]);
  setTool("select");
  markLayerDirty();
  pushUndoAction({
    type: "add",
    stroke: cloneStroke(note)
  });
  requestRedraw();
  scheduleAutosave();
  showStatus("已加入 200×200 便條。");
}

function handleStickyControl(event, control) {
  selectedStrokeIds = new Set([control.note.id]);
  updateUndoButton();

  if (control.action === "delete") {
    deleteStrokeAtIndex(control.index, "已刪除便條。");
    return true;
  }

  if (control.action === "edit") {
    startStickyEdit(control.note);
    return true;
  }

  if (control.action === "confirm") {
    if (editingStickyId === control.note.id) {
      confirmStickyEdit();
    } else {
      showStatus("這張便條尚未進入編輯。");
    }
    return true;
  }

  if (control.action === "resize") {
    beginStickyResize(event, control.note);
    return true;
  }

  return false;
}

function startStickyEdit(note) {
  if (!isValidStickyNote(note)) return;
  confirmStickyEdit();
  editingStickyId = note.id;
  editingStickyOriginal = cloneStroke(note);
  stickyEditor.value = note.text || "";
  stickyEditor.style.display = "block";
  updateStickyEditorPosition();
  stickyEditor.focus();
  stickyEditor.select();
  markLayerDirty();
  requestRedraw();
  showStatus("正在編輯便條。");
}

function confirmStickyEdit() {
  if (!editingStickyId) return;

  const note = findStrokeById(editingStickyId);
  if (note && note.type === "sticky") {
    const before = editingStickyOriginal ? cloneStroke(editingStickyOriginal) : cloneStroke(note);
    note.text = stickyEditor.value;
    const after = cloneStroke(note);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      pushUndoAction({
        type: "update",
        strokeId: note.id,
        before,
        after
      });
      scheduleAutosave();
    }
  }

  editingStickyId = null;
  editingStickyOriginal = null;
  stickyEditor.value = "";
  stickyEditor.style.display = "none";
  markLayerDirty();
  requestRedraw();
}

function updateStickyEditorPosition() {
  if (!editingStickyId) return;

  const note = findStrokeById(editingStickyId);
  if (!note || note.type !== "sticky") {
    stickyEditor.style.display = "none";
    editingStickyId = null;
    editingStickyOriginal = null;
    return;
  }

  const topLeft = worldToScreen(note.x, note.y);
  const width = note.noteWidth * viewport.zoom;
  const height = note.noteHeight * viewport.zoom;
  const padding = Math.max(6, 8 * viewport.zoom);
  const topOffset = STICKY_CONTROL_SIZE + STICKY_CONTROL_GAP * 2;
  stickyEditor.style.left = topLeft.x + padding + "px";
  stickyEditor.style.top = topLeft.y + topOffset + "px";
  stickyEditor.style.width = Math.max(48, width - padding * 2) + "px";
  stickyEditor.style.height = Math.max(32, height - topOffset - padding) + "px";
  stickyEditor.style.backgroundColor = note.color || "#fef08a";
  stickyEditor.style.fontSize = Math.max(11, 15 * viewport.zoom) + "px";
}

function beginStickyResize(event, note) {
  if (!isValidStickyNote(note)) return;
  confirmStickyEdit();
  stickyResizePointerId = event.pointerId;
  stickyResizeNoteId = note.id;
  stickyResizeStartWorld = screenToWorld(getCanvasPoint(event).x, getCanvasPoint(event).y);
  stickyResizeOriginalNote = cloneStroke(note);
  stickyResizeChanged = false;
  cancelDrawing();
  markLayerDirty();
  requestRedraw();
}

function continueStickyResize(event) {
  if (stickyResizePointerId !== event.pointerId || !stickyResizeNoteId || !stickyResizeOriginalNote) return;

  const point = getCanvasPoint(event);
  const world = screenToWorld(point.x, point.y);
  const note = findStrokeById(stickyResizeNoteId);
  if (!note || note.type !== "sticky") return;

  note.noteWidth = clamp(world.x - note.x, MIN_STICKY_SIZE, MAX_STICKY_SIZE);
  note.noteHeight = clamp(world.y - note.y, MIN_STICKY_SIZE, MAX_STICKY_SIZE);
  stickyResizeChanged = true;
  markLayerDirty();
  requestRedraw();
}

function endStickyResize(event) {
  if (stickyResizePointerId !== event.pointerId) return;

  const note = stickyResizeNoteId ? findStrokeById(stickyResizeNoteId) : null;
  if (stickyResizeChanged && note && stickyResizeOriginalNote) {
    pushUndoAction({
      type: "update",
      strokeId: note.id,
      before: stickyResizeOriginalNote,
      after: cloneStroke(note)
    });
    scheduleAutosave();
  }

  stickyResizePointerId = null;
  stickyResizeNoteId = null;
  stickyResizeStartWorld = null;
  stickyResizeOriginalNote = null;
  stickyResizeChanged = false;
  markLayerDirty();
  requestRedraw();
}

function beginSelection(event, world) {
  selectionPointerId = event.pointerId;
  selectionStartWorld = world;
  if (!insideSelection(world)) return;
  selectionOriginals = strokes.flatMap((stroke, index) =>
    selectedStrokeIds.has(stroke.id) ? [{ index, stroke }] : []
  );
  canvas.classList.add("selection-move");
}

function continueSelection(world, pointerId) {
  if (selectionPointerId !== pointerId) return;
  const dx = world.x - selectionStartWorld.x;
  const dy = world.y - selectionStartWorld.y;
  if (!selectionMoved && Math.hypot(dx, dy) < MIN_POINT_DISTANCE / viewport.zoom) return;
  selectionMoved = true;

  if (selectionOriginals.length) {
    for (const { index, stroke } of selectionOriginals) {
      const moved = cloneStroke(stroke);
      translateStroke(moved, dx, dy);
      strokes[index] = moved;
    }
    markLayerDirty();
  } else {
    selectionMarquee = {
      minX: Math.min(world.x, selectionStartWorld.x), maxX: Math.max(world.x, selectionStartWorld.x),
      minY: Math.min(world.y, selectionStartWorld.y), maxY: Math.max(world.y, selectionStartWorld.y)
    };
  }
  requestRedraw();
}

function endSelection(event) {
  if (selectionPointerId !== event.pointerId) return;
  if (event.type === "pointercancel") {
    cancelSelection();
    return;
  }

  const point = getCanvasPoint(event);
  const world = screenToWorld(point.x, point.y);
  continueSelection(world, event.pointerId);

  if (selectionOriginals.length && selectionMoved) {
    const entries = selectionOriginals.map(({ index, stroke }) => ({ index, stroke, after: strokes[index] }));
    pushUndoAction({ type: "move-selection", entries });
    scheduleAutosave();
  } else if (selectionMarquee) {
    const area = selectionMarquee;
    selectedStrokeIds = new Set(strokes.filter(stroke => {
      const bounds = getStrokeBounds(stroke);
      return bounds && bounds.minX >= area.minX && bounds.maxX <= area.maxX &&
        bounds.minY >= area.minY && bounds.maxY <= area.maxY;
    }).map(stroke => stroke.id));
  } else if (!selectionOriginals.length) {
    const hit = findStrokeAt(world);
    selectedStrokeIds = new Set(hit ? [hit.stroke.id] : []);
  }

  resetSelectionGesture();
  canvas.classList.toggle("selection-move", Boolean(insideSelection(world)));
  updateUndoButton();
  markLayerDirty();
  requestRedraw();
}

function resetSelectionGesture() {
  selectionPointerId = null;
  selectionStartWorld = null;
  selectionOriginals = [];
  selectionMarquee = null;
  selectionMoved = false;
  canvas.classList.remove("selection-move");
}

function cancelSelection() {
  if (selectionMoved) {
    for (const { index, stroke } of selectionOriginals) strokes[index] = stroke;
    markLayerDirty();
    requestRedraw();
  }
  resetSelectionGesture();
}

function pushUndoAction(action) {
  undoStack.push(action);
  redoStack = [];
  updateUndoButton();
}

function updateUndoButton() {
  undoBtn.disabled = undoStack.length === 0;
  redoBtn.disabled = redoStack.length === 0;
  deleteSelectedBtn.disabled = selectedStrokeIds.size === 0;
}

function findStrokeById(id) {
  return strokes.find((stroke) => stroke.id === id) || null;
}

function findStrokeIndexById(id) {
  return strokes.findIndex((stroke) => stroke.id === id);
}

function replaceStrokeById(id, stroke) {
  const index = findStrokeIndexById(id);
  if (index >= 0) {
    strokes[index] = stroke;
    return true;
  }
  return false;
}

function translateStroke(stroke, deltaX, deltaY) {
  if (!stroke) return;

  if (stroke.points) {
    for (const point of stroke.points) {
      point.x += deltaX;
      point.y += deltaY;
    }
  }

  if (stroke.start) {
    stroke.start.x += deltaX;
    stroke.start.y += deltaY;
  }

  if (stroke.end) {
    stroke.end.x += deltaX;
    stroke.end.y += deltaY;
  }

  if (stroke.type === "sticky") {
    stroke.x += deltaX;
    stroke.y += deltaY;
  }
}

function getStrokeBounds(stroke) {
  if (!stroke) return null;

  if (stroke.type === "sticky" && isValidStickyNote(stroke)) {
    return {
      minX: stroke.x,
      minY: stroke.y,
      maxX: stroke.x + stroke.noteWidth,
      maxY: stroke.y + stroke.noteHeight
    };
  }

  const points = [];
  if (stroke.points) for (const point of stroke.points) points.push(point);
  if (stroke.start) points.push(stroke.start);
  if (stroke.end) points.push(stroke.end);
  if (points.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }

  if (stroke.type === "circle" && stroke.start && stroke.end) {
    const width = Math.abs(stroke.end.x - stroke.start.x);
    const height = Math.abs(stroke.end.y - stroke.start.y);
    const side = Math.min(width, height);
    const circleEnd = {
      x: stroke.start.x + Math.sign(stroke.end.x - stroke.start.x || 1) * side,
      y: stroke.start.y + Math.sign(stroke.end.y - stroke.start.y || 1) * side
    };
    minX = Math.min(stroke.start.x, circleEnd.x);
    minY = Math.min(stroke.start.y, circleEnd.y);
    maxX = Math.max(stroke.start.x, circleEnd.x);
    maxY = Math.max(stroke.start.y, circleEnd.y);
  }

  return {
    minX,
    minY,
    maxX,
    maxY
  };
}

function commitStroke(stroke) {
  if (!stroke) return;

  if ((stroke.type === "freehand" || stroke.type === "eraser") && (!stroke.points || stroke.points.length < 1)) {
    return;
  }

  if (SHAPE_TOOLS.has(stroke.type) && (!stroke.start || !stroke.end)) {
    return;
  }

  if (stroke.type === "sticky") {
    if (!isValidStickyNote(stroke)) return;
    delete stroke.start;
    delete stroke.end;
  }

  strokes.push(stroke);
  markLayerDirty();
  pushUndoAction({
    type: "add",
    stroke
  });
  scheduleAutosave();
}

function undoLastAction() {
  if (selectionPointerId !== null) cancelSelection();
  const action = undoStack.pop();
  if (!action) {
    showStatus("沒有可以返回的動作。");
    updateUndoButton();
    return;
  }

  if (action.type === "add") {
    removeStrokeById(action.stroke.id);
    selectedStrokeIds.delete(action.stroke.id);
  } else if (action.type === "delete") {
    const insertAt = clamp(action.index, 0, strokes.length);
    strokes.splice(insertAt, 0, action.stroke);
    selectedStrokeIds = new Set([action.stroke.id]);
  } else if (action.type === "move-selection") {
    for (const { index, stroke } of action.entries) strokes[index] = cloneStroke(stroke);
    selectedStrokeIds = new Set(action.entries.map(({ stroke }) => stroke.id));
  } else if (action.type === "delete-selection") {
    for (const { index, stroke } of action.entries) strokes.splice(index, 0, stroke);
    selectedStrokeIds = new Set(action.entries.map(({ stroke }) => stroke.id));
  } else if (action.type === "move" || action.type === "update") {
    replaceStrokeById(action.strokeId, cloneStroke(action.before));
    selectedStrokeIds = new Set([action.strokeId]);
  } else if (action.type === "clear") {
    strokes = action.strokes.map(cloneStroke);
    selectedStrokeIds.clear();
  }

  redoStack.push(action);
  finishHistoryChange("已返回上一步。");
}

function redoLastAction() {
  if (selectionPointerId !== null) cancelSelection();
  const action = redoStack.pop();
  if (!action) return;

  if (action.type === "add") {
    strokes.push(cloneStroke(action.stroke));
  } else if (action.type === "delete") {
    removeStrokeById(action.stroke.id);
    selectedStrokeIds.delete(action.stroke.id);
  } else if (action.type === "move-selection") {
    for (const { index, after } of action.entries) strokes[index] = cloneStroke(after);
    selectedStrokeIds = new Set(action.entries.map(({ after }) => after.id));
  } else if (action.type === "delete-selection") {
    const deletedIds = new Set(action.entries.map(({ stroke }) => stroke.id));
    strokes = strokes.filter(stroke => !deletedIds.has(stroke.id));
    selectedStrokeIds.clear();
  } else if (action.type === "move" || action.type === "update") {
    replaceStrokeById(action.strokeId, cloneStroke(action.after));
    selectedStrokeIds = new Set([action.strokeId]);
  } else if (action.type === "clear") {
    strokes = [];
    selectedStrokeIds.clear();
  }

  undoStack.push(action);
  finishHistoryChange("已重做上一步。");
}

function finishHistoryChange(message) {
  cancelDrawing();
  if (editingStickyId && !findStrokeById(editingStickyId)) {
    editingStickyId = null;
    editingStickyOriginal = null;
    stickyEditor.style.display = "none";
  }
  markLayerDirty();
  requestRedraw();
  updateUndoButton();
  scheduleAutosave();
  showStatus(message);
}

function deleteSelectedStroke() {
  if (selectionPointerId !== null) cancelSelection();
  const entries = strokes.flatMap((stroke, index) =>
    selectedStrokeIds.has(stroke.id) ? [{ index, stroke }] : []
  );
  if (!entries.length) {
    showStatus("尚未選取任何物件。");
    return;
  }

  confirmStickyEdit();
  strokes = strokes.filter(stroke => !selectedStrokeIds.has(stroke.id));
  selectedStrokeIds.clear();
  pushUndoAction({ type: "delete-selection", entries });
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
  showStatus("已刪除所選物件。");
}

function deleteStrokeAtIndex(index, message) {
  if (index < 0 || index >= strokes.length) return;

  const removed = strokes[index];
  if (editingStickyId === removed.id) {
    editingStickyId = null;
    editingStickyOriginal = null;
    stickyEditor.value = "";
    stickyEditor.style.display = "none";
  }

  strokes.splice(index, 1);
  pushUndoAction({
    type: "delete",
    stroke: removed,
    index
  });
  selectedStrokeIds.clear();
  cancelDrawing();
  markLayerDirty();
  requestRedraw();
  updateUndoButton();
  scheduleAutosave();
  if (message) {
    showStatus(message);
  }
}

function removeStrokeById(id) {
  const index = findStrokeIndexById(id);
  if (index >= 0) {
    strokes.splice(index, 1);
  }
}

function eraseStrokeAt(world) {
  const hit = findStrokeAt(world);
  if (!hit || erasedStrokeIds.has(hit.stroke.id)) return false;

  strokes.splice(hit.index, 1);
  if (selectedStrokeIds.delete(hit.stroke.id)) updateUndoButton();
  if (editingStickyId === hit.stroke.id) {
    editingStickyId = null;
    editingStickyOriginal = null;
    stickyEditor.value = "";
    stickyEditor.style.display = "none";
  }
  erasedStrokeIds.add(hit.stroke.id);
  pushUndoAction({
    type: "delete",
    stroke: hit.stroke,
    index: hit.index
  });
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
  return true;
}

function findStrokeAt(world) {
  for (let i = strokes.length - 1; i >= 0; i -= 1) {
    const stroke = strokes[i];
    if (stroke.type === "eraser") continue;

    if (isStrokeHit(stroke, world)) {
      return {
        stroke,
        index: i
      };
    }
  }
  return null;
}

function isStrokeHit(stroke, world) {
  const tolerance = Math.max(STROKE_ERASER_TOLERANCE / viewport.zoom, (stroke.width || 1) / 2 + 3 / viewport.zoom);

  if (stroke.type === "freehand") {
    return isPointNearPolyline(world, stroke.points || [], tolerance);
  }

  if (stroke.type === "line") {
    return distanceToSegment(world, stroke.start, stroke.end) <= tolerance;
  }

  if (stroke.type === "rect") {
    return isPointNearRect(world, stroke.start, stroke.end, tolerance);
  }

  if (stroke.type === "circle") {
    return isPointNearCircle(world, stroke.start, stroke.end, tolerance);
  }

  if (stroke.type === "ellipse") {
    return isPointNearEllipse(world, stroke.start, stroke.end, tolerance);
  }

  if (stroke.type === "sticky") {
    return isPointInStickyNote(world, stroke);
  }

  return false;
}

function isPointInStickyNote(point, note) {
  return isValidStickyNote(note)
    && point.x >= note.x
    && point.x <= note.x + note.noteWidth
    && point.y >= note.y
    && point.y <= note.y + note.noteHeight;
}

function isPointNearPolyline(point, points, tolerance) {
  if (points.length === 0) return false;
  if (points.length === 1) return distance(point, points[0]) <= tolerance;

  for (let i = 1; i < points.length; i += 1) {
    if (distanceToSegment(point, points[i - 1], points[i]) <= tolerance) {
      return true;
    }
  }
  return false;
}

function distanceToSegment(point, start, end) {
  if (!isValidPoint(start) || !isValidPoint(end)) return Infinity;

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return distance(point, start);

  const t = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq, 0, 1);
  return distance(point, {
    x: start.x + dx * t,
    y: start.y + dy * t
  });
}

function isPointNearRect(point, start, end, tolerance) {
  if (!isValidPoint(start) || !isValidPoint(end)) return false;

  const left = Math.min(start.x, end.x);
  const right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const bottom = Math.max(start.y, end.y);
  const corners = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];

  return corners.some((corner, index) => distanceToSegment(point, corner, corners[(index + 1) % corners.length]) <= tolerance);
}

function isPointNearCircle(point, start, end, tolerance) {
  if (!isValidPoint(start) || !isValidPoint(end)) return false;

  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  const side = Math.min(width, height);
  if (side === 0) return distance(point, start) <= tolerance;

  const center = {
    x: start.x + Math.sign(end.x - start.x || 1) * side / 2,
    y: start.y + Math.sign(end.y - start.y || 1) * side / 2
  };

  return Math.abs(distance(point, center) - side / 2) <= tolerance;
}

function isPointNearEllipse(point, start, end, tolerance) {
  if (!isValidPoint(start) || !isValidPoint(end)) return false;

  const left = Math.min(start.x, end.x);
  const right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const bottom = Math.max(start.y, end.y);
  const rx = (right - left) / 2;
  const ry = (bottom - top) / 2;
  if (rx === 0 || ry === 0) {
    return distanceToSegment(point, start, end) <= tolerance;
  }

  const center = {
    x: left + rx,
    y: top + ry
  };
  const normalized = Math.hypot((point.x - center.x) / rx, (point.y - center.y) / ry);
  const averageRadius = (rx + ry) / 2;

  return Math.abs(normalized - 1) * averageRadius <= tolerance;
}

function beginDrawing(event) {
  confirmStickyEdit();
  const point = getCanvasPoint(event);
  const world = screenToWorld(point.x, point.y);
  drawingPointerId = event.pointerId;

  if (activeTool === "strokeEraser") {
    strokeErasePointerId = event.pointerId;
    erasedStrokeIds = new Set();
    eraseStrokeAt(world);
    return;
  }

  if (activeTool === "select") {
    beginSelection(event, world);
    return;
  }

  if (activeTool === "pen" || activeTool === "eraser") {
    currentStroke = {
      id: newId("stroke"),
      type: activeTool === "pen" ? "freehand" : "eraser",
      color: strokeColor,
      width: strokeWidth,
      points: [world]
    };
    requestRedraw();
    return;
  }

  if (SHAPE_TOOLS.has(activeTool)) {
    previewShape = {
      id: newId("stroke"),
      type: activeTool,
      color: strokeColor,
      width: strokeWidth,
      start: world,
      end: world
    };
    requestRedraw();
  }

}

function continueDrawing(event) {
  const coalesced = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
  const samples = coalesced.length > 0 ? coalesced : [event];

  for (const sample of samples) {
    continueDrawingPoint(sample, event.pointerId);
  }
}

function continueDrawingPoint(event, pointerId) {
  const point = getCanvasPoint(event);
  const world = screenToWorld(point.x, point.y);

  if (activeTool === "strokeEraser" && strokeErasePointerId === pointerId) {
    eraseStrokeAt(world);
    return;
  }

  if (activeTool === "select") {
    continueSelection(world, pointerId);
    return;
  }

  if (drawingPointerId !== pointerId) return;

  if (currentStroke) {
    const last = currentStroke.points[currentStroke.points.length - 1];
    if (distance(last, world) >= MIN_POINT_DISTANCE / viewport.zoom) {
      currentStroke.points.push(world);
      requestRedraw();
    }
    return;
  }

  if (previewShape) {
    previewShape.end = world;
    requestRedraw();
  }
}

function endDrawing(event) {
  if (activeTool === "strokeEraser" && strokeErasePointerId === event.pointerId) {
    strokeErasePointerId = null;
    erasedStrokeIds.clear();
    return;
  }

  if (activeTool === "select") {
    endSelection(event);
    return;
  }

  if (drawingPointerId !== event.pointerId) return;
  continueDrawing(event);

  if (currentStroke) {
    commitStroke(currentStroke);
  } else if (previewShape) {
    commitStroke(previewShape);
  }

  cancelDrawing();
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
}

function beginPan(event) {
  confirmStickyEdit();
  isPanning = true;
  panPointerId = event.pointerId;
  lastPanPoint = getCanvasPoint(event);
  canvas.classList.add("dragging-pan");
  cancelDrawing();
}

function continuePan(event) {
  if (!isPanning || panPointerId !== event.pointerId) return;

  const point = getCanvasPoint(event);
  panBy(point.x - lastPanPoint.x, point.y - lastPanPoint.y);
  lastPanPoint = point;
}

function endPan(event) {
  if (panPointerId !== event.pointerId) return;
  isPanning = false;
  panPointerId = null;
  lastPanPoint = null;
  canvas.classList.remove("dragging-pan");
}

function getPointerPair() {
  const pointers = Array.from(activePointers.values());
  if (pointers.length < 2) return null;
  return [pointers[0], pointers[1]];
}

function getPinchInfo(pair) {
  const center = {
    x: (pair[0].x + pair[1].x) / 2,
    y: (pair[0].y + pair[1].y) / 2
  };
  return {
    center,
    distance: distance(pair[0], pair[1])
  };
}

function beginPinch() {
  const pair = getPointerPair();
  if (!pair) return;

  cancelDrawing();
  if (isPanning) {
    isPanning = false;
    panPointerId = null;
    canvas.classList.remove("dragging-pan");
  }

  const info = getPinchInfo(pair);
  pinchState = {
    center: info.center,
    distance: Math.max(1, info.distance)
  };
}

function continuePinch() {
  const pair = getPointerPair();
  if (!pair || !pinchState) return;

  const info = getPinchInfo(pair);
  const oldCenter = pinchState.center;
  const rawScale = Math.max(1, info.distance) / pinchState.distance;
  const scale = Math.abs(rawScale - 1) < PINCH_ZOOM_DEADZONE ? 1 : rawScale;

  panBy(info.center.x - oldCenter.x, info.center.y - oldCenter.y);
  if (scale !== 1) {
    zoomAt(info.center.x, info.center.y, viewport.zoom * scale);
  }

  pinchState = {
    center: info.center,
    distance: Math.max(1, info.distance)
  };
}

function updateActivePointer(event) {
  activePointers.set(event.pointerId, getCanvasPoint(event));
}

function preventAppGesture(event) {
  if (isEditingTextInput(event.target)) return;
  if (event.target === canvas) {
    event.preventDefault();
  }
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.target !== canvas || (event.pointerType === "mouse" && ![0, 1].includes(event.button))) return;
  event.preventDefault();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  updateActivePointer(event);

  if (activePointers.size === 2) {
    beginPinch();
    return;
  }

  if (activePointers.size > 2) {
    cancelDrawing();
    return;
  }

  if (event.button === 1 || activeTool === "pan" || isSpacePressed) {
    beginPan(event);
    return;
  }

  const control = findStickyControlAt(getCanvasPoint(event));
  if (control && handleStickyControl(event, control)) {
    return;
  }

  if (event.pointerType === "mouse" && event.button !== 0) return;
  beginDrawing(event);
});

canvas.addEventListener("pointermove", (event) => {
  if (!activePointers.has(event.pointerId)) {
    if (activeTool === "select") {
      const point = getCanvasPoint(event);
      canvas.classList.toggle("selection-move", Boolean(insideSelection(screenToWorld(point.x, point.y))));
    }
    return;
  }
  event.preventDefault();
  updateActivePointer(event);

  if (activePointers.size >= 2) {
    continuePinch();
  } else if (stickyResizePointerId === event.pointerId) {
    continueStickyResize(event);
  } else if (isPanning) {
    continuePan(event);
  } else {
    continueDrawing(event);
  }
});

function finishPointer(event) {
  if (activePointers.has(event.pointerId)) {
    activePointers.delete(event.pointerId);
  }

  if (pinchState) {
    cancelDrawing();
    if (activePointers.size >= 2) beginPinch();
    else pinchState = null;
  } else if (stickyResizePointerId === event.pointerId) {
    endStickyResize(event);
  } else if (isPanning) {
    endPan(event);
  } else if (event.type === "pointercancel" && activeTool !== "select") {
    cancelDrawing();
    requestRedraw();
  } else {
    endDrawing(event);
  }

  if (canvas.hasPointerCapture && canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
}

canvas.addEventListener("pointerup", finishPointer);
canvas.addEventListener("pointercancel", finishPointer);
canvas.addEventListener("auxclick", (event) => {
  if (event.button === 1) event.preventDefault();
});
canvas.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "mouse" && event.buttons !== 0 && !canvas.hasPointerCapture(event.pointerId)) {
    finishPointer(event);
  }
});

canvasFrame.addEventListener("wheel", (event) => {
  if (event.target === stickyEditor) return;
  event.preventDefault();
  const point = getCanvasPoint(event);
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? cssHeight() : 1);
  zoomAt(point.x, point.y, viewport.zoom * Math.exp(clamp(-pixels * .002, -.45, .45)));
}, { passive: false });

document.addEventListener("contextmenu", preventAppGesture, { capture: true });
document.addEventListener("selectstart", preventAppGesture, { capture: true });
document.addEventListener("gesturestart", preventAppGesture, { passive: false });
document.addEventListener("gesturechange", preventAppGesture, { passive: false });
document.addEventListener("gestureend", preventAppGesture, { passive: false });

toolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-tool]");
  if (button) {
    setTool(button.dataset.tool);
    if (event.detail) canvas.focus({ preventScroll: true });
  }

  const swatch = event.target.closest("[data-color]");
  if (swatch) {
    strokeColor = swatch.dataset.color;
    updateActiveSwatch();
    scheduleAutosave();
  }

});

smoothToggleBtn.addEventListener("click", () => {
  smoothStrokes = !smoothStrokes;
  smoothToggleBtn.classList.toggle("active", smoothStrokes);
  smoothToggleBtn.setAttribute("aria-pressed", String(smoothStrokes));
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
  showStatus(smoothStrokes ? "筆跡平滑已開啟。" : "筆跡平滑已關閉。");
});

penWidth.addEventListener("change", () => {
  strokeWidth = Number(penWidth.value);
  scheduleAutosave();
});

undoBtn.addEventListener("click", undoLastAction);
redoBtn.addEventListener("click", redoLastAction);
deleteSelectedBtn.addEventListener("click", deleteSelectedStroke);

stickyEditor.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.code === "Enter") {
    event.preventDefault();
    confirmStickyEdit();
  }
});

clearBtn.addEventListener("click", () => {
  if (confirm("確定要清除整個白板嗎？")) {
    if (selectionPointerId !== null) cancelSelection();
    if (strokes.length > 0) {
      pushUndoAction({
        type: "clear",
        strokes: strokes.map(cloneStroke)
      });
    }
    strokes = [];
    selectedStrokeIds.clear();
    editingStickyId = null;
    editingStickyOriginal = null;
    stickyEditor.value = "";
    stickyEditor.style.display = "none";
    cancelDrawing();
    markLayerDirty();
    requestRedraw();
    updateUndoButton();
    scheduleAutosave();
    showStatus("白板已清除。");
  }
});

const moreMenu = document.getElementById("moreMenu");
moreMenu.querySelectorAll("[data-ai-example]").forEach(button => {
  button.addEventListener("click", () => {
    clearTeachingContinuation();
    teachingBoard.show(boardExamples[button.dataset.aiExample]);
    moreMenu.querySelector("summary").focus();
  });
});
document.addEventListener("click", (event) => {
  if (!moreMenu.contains(event.target) || event.target.closest(".more-items button")) moreMenu.open = false;
});
moreMenu.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !moreMenu.open) return;
  event.preventDefault();
  moreMenu.open = false;
  moreMenu.querySelector("summary").focus();
});

clearConversationBtn.addEventListener("click", () => {
  if (!confirm("確定要清除聊天記錄、AI 問題、講義課堂與整個白板嗎？API Key 會保留。")) return;
  // Clear the local AI-message history immediately, even while the parent page is processing the request.
  clearQuestionHistory();
  if (window.opener && !window.opener.closed) {
    sendToParent({ type: "socrates.board.clear-all-request" });
    showStatus("正在清除主頁與白板資料…");
  } else {
    clearAllLocalData();
  }
});

function updateModeButtons() {
  for (const button of conversationMode.querySelectorAll("[data-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === currentConversationMode));
  }
}

conversationMode.addEventListener("click", (event) => {
  const button = event.target.closest("[data-mode]");
  if (!button || button.dataset.mode === currentConversationMode) return;
  currentConversationMode = button.dataset.mode;
  teachingBoard.setMode(currentConversationMode);
  updateTeachingNextButton();
  updateModeButtons();
  if (!requireMainPage("同步對話模式")) return;
  sendToParent({ type: "socrates.board.mode-change", mode: currentConversationMode });
  showStatus(currentConversationMode === "general" ? "已切換一般模式。" : currentConversationMode === "guided" ? "已切換引導思考／釐清模式。" : "已切換蘇格拉底模式。 ");
});

exportPngBtn.addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "whiteboard.png";
  document.body.appendChild(link);
  link.click();
  link.remove();
  showStatus("已匯出 PNG。");
});

exportJsonBtn.addEventListener("click", exportJSON);

importJsonBtn.addEventListener("click", () => {
  importJsonInput.value = "";
  importJsonInput.click();
});

importJsonInput.addEventListener("change", async () => {
  const file = importJsonInput.files && importJsonInput.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    importJSON(data);
    showStatus("JSON 已匯入。");
  } catch (error) {
    alert("匯入失敗：這不是有效的 JSON 檔案。");
  }
});

historyBtn.addEventListener("click", () => {
  setSidebarOpen(sidebar.hidden);
  if (!sidebar.hidden && currentPanel === historyPanel) restoreHistoryScroll();
});
historyClose.addEventListener("click", () => {
  setSidebarOpen(false);
  historyBtn.focus();
});
showCaptionsBtn.addEventListener("click", closeSidebarPanel);
showAnalysisBtn.addEventListener("click", () => {
  showSidebarPanel(analysisPanel);
  analysisPrompt.focus();
});
analyzeBtn.addEventListener("click", () => void requestBoardAnalysis());
teachingNextBtn.addEventListener("click", continueTeaching);
analysisClose.addEventListener("click", closeSidebarPanel);
searchBtn.addEventListener("click", () => {
  showSidebarPanel(searchPanel);
  if (!requireMainPage("網路搜尋")) {
    setSearchStatus("請從主頁開啟白板，以使用網路搜尋。", "error");
  }
  searchPrompt.focus();
});
searchSubmit.addEventListener("click", requestSearch);
searchPrompt.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.code === "Enter") {
    event.preventDefault();
    requestSearch();
  }
});
searchClose.addEventListener("click", () => {
  closeSidebarPanel();
  if (!searchPending) setSearchHint("", false);
});
function openLessonPanel() {
  showSidebarPanel(lessonPanel);
  renderLessonSession();
  if (requireMainPage("講義討論")) lessonFileInput.focus();
  else setLessonStatus("請從主頁開啟白板，以整理講義並開始討論。", "error");
}
function openLinkedLesson() {
  if (location.hash !== "#lesson") return;
  history.replaceState(null, "", location.pathname + location.search);
  openLessonPanel();
}
lessonBtn.addEventListener("click", openLessonPanel);
window.addEventListener("hashchange", openLinkedLesson);
window.addEventListener("load", openLinkedLesson, { once: true });
lessonClose.addEventListener("click", closeSidebarPanel);
lessonFileInput.addEventListener("change", handleLessonFiles);
lessonGenerateBtn.addEventListener("click", requestLessonTopics);
lessonStartBtn.addEventListener("click", startLesson);
lessonEndBtn.addEventListener("click", endLesson);
lessonClearBtn.addEventListener("click", clearLesson);
teacherGuideBtn.addEventListener("click", () => {
  showSidebarPanel(teacherGuidePanel);
  renderTeacherGuide();
  teacherGuidePanel.querySelector("[data-guide]")?.focus();
});
teacherGuideClose.addEventListener("click", closeSidebarPanel);
teacherGuideSaveBtn.addEventListener("click", saveTeacherGuide);
teacherGuidePanel.addEventListener("change", updateTeacherGuidePreview);
teacherGuideCustom.addEventListener("input", updateTeacherGuidePreview);
interruptMode.addEventListener("change", () => {
  if (!sendToParent({ type: "socrates.board.interrupt-mode-change", enabled: interruptMode.checked })) {
    interruptMode.checked = !interruptMode.checked;
    showStatus("請從主頁開啟白板，才能設定打斷模式。");
  }
});
voiceToggleButton.addEventListener("click", () => {
  if (!requireMainPage("語音互動")) return;
  const interruptible = voiceToggleButton.dataset.interruptible === "true";
  if (interruptible) {
    sendToParent({ type: "socrates.board.voice-stop-request" });
    return;
  }
  showSidebarPanel(analysisPanel);
  if (!parentSupportsAnalysisDictation) {
    showStatus("請重新整理主頁，再從主頁開啟白板以使用語音填寫。");
    return;
  }
  if (sendToParent({ type: "socrates.board.voice-start-request", analysisPrompt: true })) {
    updateVoiceControls("listening", "正在啟動麥克風…");
  }
});
voiceQuestionButton.addEventListener("click", showLatestQuestion);
questionPrevious.addEventListener("click", () => {
  if (questionHistoryIndex <= 0) return;
  questionHistoryIndex -= 1;
  renderQuestionHistoryItem();
  questionLayer.hidden = false;
  questionEmpty.hidden = true;
});
questionNext.addEventListener("click", () => {
  if (questionHistoryIndex >= questionHistory.length - 1) return;
  questionHistoryIndex += 1;
  renderQuestionHistoryItem();
  questionLayer.hidden = false;
  questionEmpty.hidden = true;
});
updateVoiceControls("idle");
renderQuestionHistoryItem();
questionLayerClose.addEventListener("click", () => {
  questionLayer.hidden = true;
  questionEmpty.hidden = false;
});
window.addEventListener("message", handleParentMessage);
window.addEventListener("beforeunload", () => {
  sendToParent({ type: "socrates.board.closed" });
});

window.addEventListener("keydown", (event) => {
  if (isEditingTextInput(event.target)) return;
  if (event.code === "Space" && !event.target.closest?.("button, summary, a, [role=button]")) {
    event.preventDefault();
    isSpacePressed = true;
    updatePanCursor();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && ["0", "+", "=", "-"].includes(event.key)) {
    event.preventDefault();
    if (event.key === "0") updateViewport();
    else zoomFromCenter(event.key === "-" ? 1 / 1.25 : 1.25);
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.code === "KeyZ") {
    event.preventDefault();
    if (event.shiftKey) redoLastAction();
    else undoLastAction();
    return;
  }

  if (event.code === "Delete" || event.code === "Backspace") {
    event.preventDefault();
    deleteSelectedStroke();
    return;
  }

});

window.addEventListener("keyup", (event) => {
  if (event.code !== "Space") return;
  isSpacePressed = false;
  updatePanCursor();
});
window.addEventListener("blur", () => {
  isSpacePressed = false;
  updatePanCursor();
  if (panPointerId !== null) endPan({ pointerId: panPointerId });
  activePointers.clear();
  pinchState = null;
  cancelDrawing();
  requestRedraw();
});

new ResizeObserver(resizeCanvas).observe(canvasFrame);
window.addEventListener("resize", resizeCanvas);
window.addEventListener("pagehide", () => {
  confirmStickyEdit();
  saveBoardToLocalStorage();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    confirmStickyEdit();
    saveBoardToLocalStorage();
  }
});

function isEditingTextInput(target) {
  return target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);
}

function exportJSON() {
  const data = {
    version: "1.0",
    createdAt: new Date().toISOString(),
    viewport: {
      x: viewport.x,
      y: viewport.y,
      zoom: viewport.zoom
    },
    strokes
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "whiteboard.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showStatus("已匯出 JSON。");
}

function importJSON(data) {
  if (selectionPointerId !== null) cancelSelection();
  if (!data || !Array.isArray(data.strokes)) {
    alert("匯入失敗：JSON 格式不符合白板資料格式。");
    return;
  }

  strokes = data.strokes.filter((stroke) => stroke.type !== "sticky").filter(isValidStroke).map(cloneStroke);
  undoStack = [];
  redoStack = [];
  selectedStrokeIds.clear();
  editingStickyId = null;
  editingStickyOriginal = null;
  stickyEditor.value = "";
  stickyEditor.style.display = "none";
  updateUndoButton();

  restoreViewport(data.viewport);

  cancelDrawing();
  markLayerDirty();
  requestRedraw();
  scheduleAutosave();
}

function isValidPoint(point) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function isValidStroke(stroke) {
  if (!stroke || typeof stroke.type !== "string") return false;

  if (stroke.type === "freehand" || stroke.type === "eraser") {
    return Array.isArray(stroke.points) && stroke.points.every(isValidPoint);
  }

  if (SHAPE_TOOLS.has(stroke.type)) {
    return isValidPoint(stroke.start) && isValidPoint(stroke.end);
  }

  if (stroke.type === "sticky") {
    return isValidStickyNote(stroke);
  }

  return false;
}

function isValidStickyNote(note) {
  return note
    && Number.isFinite(note.x)
    && Number.isFinite(note.y)
    && Number.isFinite(note.noteWidth)
    && Number.isFinite(note.noteHeight)
    && note.noteWidth > 0
    && note.noteHeight > 0
    && (typeof note.color === "string" || typeof note.color === "undefined");
}

function cloneStroke(stroke) {
  return JSON.parse(JSON.stringify(stroke));
}

function showStatus(message) {
  clearTimeout(statusTimer);
  statusBox.textContent = message;
  statusBox.classList.add("visible");
  statusTimer = setTimeout(() => {
    statusBox.classList.remove("visible");
  }, 1800);
}

loadBoardFromLocalStorage();
teachingBoard.restore();
resizeCanvas();
setTool(activeTool);
updateActiveSwatch();
updateActiveStickySwatch();
updateUndoButton();
if (matchMedia("(max-width: 768px)").matches && currentPanel === historyPanel) setSidebarOpen(false);
sendToParent({ type: "socrates.board.ready", version: "1.0" });
if (window.opener) {
  const connectionTimer = setInterval(() => {
    if (!window.opener || window.opener.closed) {
      clearInterval(connectionTimer);
      setParentConnection(false);
      setAnalysisPending(false);
      updateVoiceControls("idle", "主頁已關閉，請重新從主頁開啟白板。");
    }
  }, 1500);
}
