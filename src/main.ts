import { invoke } from "@tauri-apps/api/core";
import logoWhiteUrl from "./assets/logo_white_500.png";
import {
  LayoutSpec,
  PipCorner,
  RenderOptions,
  StyleMode,
  computeLayoutSpec,
  renderBeRealComposite,
} from "./berealRenderer";

type Side = "a" | "b";
type ExportFormat = "jpeg" | "png";

interface AppState {
  imageA: HTMLImageElement | null;
  imageB: HTMLImageElement | null;
  watermarkImage: HTMLImageElement | null;
  primaryOnBackground: boolean; // true: A面が背景・B面が小窓, false: B面が背景・A面が小窓
  options: RenderOptions;
  format: ExportFormat;
  lastSpec: LayoutSpec | null;
}

const state: AppState = {
  imageA: null,
  imageB: null,
  watermarkImage: null,
  primaryOnBackground: true,
  options: {
    aspectMode: "3:4",
    styleMode: "classic",
    roundBackground: true,
    pipCorner: "top-left",
    showWatermark: false,
  },
  format: "jpeg",
  lastSpec: null,
};

const canvas = document.getElementById("preview-canvas") as HTMLCanvasElement;
const emptyOverlay = document.getElementById("empty-overlay") as HTMLDivElement;
const statusBar = document.getElementById("status-bar") as HTMLDivElement;
const btnSwap = document.getElementById("btn-swap") as HTMLButtonElement;
const btnExport = document.getElementById("btn-export") as HTMLButtonElement;
const chkBgRound = document.getElementById("chk-bg-round") as HTMLInputElement;
const chkWatermark = document.getElementById("chk-watermark") as HTMLInputElement;

// 本家ロゴ画像 (logo_white_500.png) をプリロード
const wmImg = new Image();
wmImg.onload = () => {
  state.watermarkImage = wmImg;
  if (state.options.showWatermark) updateView();
};
wmImg.src = logoWhiteUrl;

function setStatus(msg: string, isError = false): void {
  statusBar.textContent = msg;
  statusBar.classList.toggle("error", isError);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`画像の読み込みに失敗しました: ${file.name}`));
    };
    img.src = url;
  });
}

async function handleFileSelect(side: Side, file: File): Promise<void> {
  try {
    const img = await loadImageFromFile(file);
    const readerUrl = await new Promise<string>((res) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.readAsDataURL(file);
    });

    const thumb = document.getElementById(`thumb-${side}`) as HTMLImageElement;
    const placeholder = document.getElementById(`placeholder-${side}`) as HTMLElement;
    const nameEl = document.getElementById(`name-${side}`) as HTMLElement;

    thumb.src = readerUrl;
    thumb.classList.remove("hidden");
    placeholder.classList.add("hidden");
    nameEl.textContent = file.name;

    if (side === "a") {
      state.imageA = img;
    } else {
      state.imageB = img;
    }

    setStatus(`${side === "a" ? "A面" : "B面"}を読み込みました (${img.naturalWidth}×${img.naturalHeight})`);
    updateView();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), true);
  }
}

function setupDropZone(side: Side): void {
  const input = document.getElementById(`file-${side}`) as HTMLInputElement;
  const dropZone = document.getElementById(`drop-${side}`) as HTMLLabelElement;

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void handleFileSelect(side, file);
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleFileSelect(side, file);
  });
}

function setupSegmented<T extends string>(
  containerId: string,
  onChange: (val: T) => void,
): (val: T) => void {
  const el = document.getElementById(containerId) as HTMLElement;
  const buttons = Array.from(el.querySelectorAll("button"));

  const setActive = (val: T) => {
    for (const b of buttons) {
      b.classList.toggle("active", b.dataset.val === val);
    }
  };

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const val = btn.dataset.val as T;
      setActive(val);
      onChange(val);
    });
  }

  return setActive;
}

function updateSpecReadout(spec: LayoutSpec): void {
  const isNew = state.options.styleMode === "new";
  (document.getElementById("spec-res") as HTMLElement).textContent =
    `${spec.canvasWidth} × ${spec.canvasHeight} px`;
  (document.getElementById("spec-pip") as HTMLElement).textContent =
    `${spec.pipRect.width.toFixed(1)} × ${spec.pipRect.height.toFixed(1)} px (${Math.round(spec.pipWidthRatio * 100)}%)`;
  (document.getElementById("spec-margin") as HTMLElement).textContent =
    `${spec.pipMargin.toFixed(1)} px (${isNew ? "20dp" : "16dp"}×2.75)`;
  (document.getElementById("spec-pip-radius") as HTMLElement).textContent =
    `${spec.pipRadius.toFixed(1)} px`;
  (document.getElementById("spec-bg-radius") as HTMLElement).textContent =
    state.options.roundBackground
      ? `${spec.bgRadius.toFixed(1)} px (${isNew ? "30dp" : "24dp"}×2.75)`
      : "0 px (無効)";
  (document.getElementById("spec-border") as HTMLElement).textContent =
    `${spec.pipStrokeWidth.toFixed(1)} px / ${isNew ? "White 20% + Shadow" : "#000000"}`;
}

function resolveBgAndPip(): { bg: HTMLImageElement | null; pip: HTMLImageElement | null } {
  const { imageA, imageB, primaryOnBackground } = state;
  if (!imageA && !imageB) return { bg: null, pip: null };
  if (imageA && !imageB) return { bg: imageA, pip: null };
  if (!imageA && imageB) return { bg: imageB, pip: null };

  return primaryOnBackground
    ? { bg: imageA, pip: imageB }
    : { bg: imageB, pip: imageA };
}

function updateView(): void {
  const { bg, pip } = resolveBgAndPip();
  const hasAny = bg !== null;
  emptyOverlay.classList.toggle("hidden", hasAny);
  btnExport.disabled = !hasAny;

  const spec = hasAny
    ? renderBeRealComposite(canvas, bg, pip, state.options, state.watermarkImage)
    : computeLayoutSpec(state.options);

  if (!hasAny) {
    canvas.width = spec.canvasWidth;
    canvas.height = spec.canvasHeight;
    canvas.getContext("2d")?.clearRect(0, 0, spec.canvasWidth, spec.canvasHeight);
  }

  state.lastSpec = spec;
  updateSpecReadout(spec);
}

const setPrimarySegment = setupSegmented<"a" | "b">("seg-primary", (val) => {
  state.primaryOnBackground = val === "a";
  updateView();
});

const setStyleSegment = setupSegmented<StyleMode>("seg-style", (val) => {
  state.options.styleMode = val;
  updateView();
});

const setCornerSegment = setupSegmented<PipCorner>("seg-corner", (val) => {
  state.options.pipCorner = val;
  updateView();
});

const setFormatSegment = setupSegmented<ExportFormat>("seg-format", (val) => {
  state.format = val;
});

chkBgRound.addEventListener("change", () => {
  state.options.roundBackground = chkBgRound.checked;
  updateView();
});

chkWatermark.addEventListener("change", () => {
  state.options.showWatermark = chkWatermark.checked;
  updateView();
});

function toggleSwap(): void {
  state.primaryOnBackground = !state.primaryOnBackground;
  setPrimarySegment(state.primaryOnBackground ? "a" : "b");
  updateView();
}

btnSwap.addEventListener("click", toggleSwap);

// キャンバス上の小窓クリックで A/B面 をスワップ
canvas.addEventListener("click", (e) => {
  if (!state.imageA || !state.imageB || !state.lastSpec) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const cx = (e.clientX - rect.left) * scaleX;
  const cy = (e.clientY - rect.top) * scaleY;

  const p = state.lastSpec.pipRect;
  if (cx >= p.x && cx <= p.x + p.width && cy >= p.y && cy <= p.y + p.height) {
    toggleSwap();
    setStatus(
      state.primaryOnBackground
        ? "表示切替: A面が背景 / B面が小窓"
        : "表示切替: B面が背景 / A面が小窓",
    );
  }
});

function formatTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function exportImage(): Promise<void> {
  const { bg, pip } = resolveBgAndPip();
  if (!bg) return;

  try {
    setStatus("エクスポート画像を生成中...");

    // 最新のオプションでオフスクリーンキャンバスにレンダリング
    const outCanvas = document.createElement("canvas");
    renderBeRealComposite(outCanvas, bg, pip, state.options, state.watermarkImage);

    const isPng = state.format === "png";
    const mime = isPng ? "image/png" : "image/jpeg";
    const ext = isPng ? "png" : "jpg";
    // e04.smali 1589行目準拠: JPEG quality = 100 (1.0)
    const dataUrl = outCanvas.toDataURL(mime, 1.0);
    const base64 = dataUrl.split(",")[1];
    const filename = `bereal-${formatTimestamp()}.${ext}`;

    // Tauri環境か判定
    const isTauri = "__TAURI_INTERNALS__" in window;
    if (isTauri) {
      const savedPath = await invoke<string | null>("save_exported_image", {
        defaultFilename: filename,
        base64Data: base64,
        format: state.format,
      });
      if (savedPath) {
        setStatus(`保存完了: ${savedPath}`);
      } else {
        setStatus("保存がキャンセルされました");
      }
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = filename;
      a.click();
      setStatus(`ダウンロード開始: ${filename}`);
    }
  } catch (err) {
    setStatus(`エクスポート失敗: ${err instanceof Error ? err.message : String(err)}`, true);
  }
}

btnExport.addEventListener("click", () => void exportImage());

function parseBoolParam(val: string | null): boolean | null {
  if (val === null) return null;
  const lower = val.toLowerCase();
  if (lower === "1" || lower === "true" || lower === "yes") return true;
  if (lower === "0" || lower === "false" || lower === "no") return false;
  return null;
}

function loadImageWithSrc(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`画像の読み込みに失敗しました: ${src}`));
    img.src = src;
  });
}

async function loadImageFromUrlParam(rawUrl: string): Promise<HTMLImageElement> {
  const isHttp = rawUrl.startsWith("http://") || rawUrl.startsWith("https://");
  if (!isHttp) {
    return loadImageWithSrc(rawUrl);
  }
  try {
    return await loadImageWithSrc(rawUrl, "anonymous");
  } catch {
    // 外部サーバーがCORS未許可の場合、Vercelの /api/proxy 経由で取得する
    const proxyUrl = `/api/proxy?url=${encodeURIComponent(rawUrl)}`;
    return loadImageWithSrc(proxyUrl, "anonymous");
  }
}

function applyLoadedSide(side: Side, img: HTMLImageElement, label: string): void {
  const thumb = document.getElementById(`thumb-${side}`) as HTMLImageElement;
  const placeholder = document.getElementById(`placeholder-${side}`) as HTMLElement;
  const nameEl = document.getElementById(`name-${side}`) as HTMLElement;

  thumb.src = img.src;
  thumb.classList.remove("hidden");
  placeholder.classList.add("hidden");
  nameEl.textContent = label;

  if (side === "a") {
    state.imageA = img;
  } else {
    state.imageB = img;
  }
}

async function applyUrlParams(): Promise<void> {
  const params = new URLSearchParams(window.location.search);

  const swap = parseBoolParam(params.get("swap"));
  if (swap !== null) {
    state.primaryOnBackground = !swap;
    setPrimarySegment(state.primaryOnBackground ? "a" : "b");
  }

  const style = params.get("style");
  if (style === "classic" || style === "new") {
    state.options.styleMode = style;
    setStyleSegment(style);
  }

  const roundBg = parseBoolParam(params.get("roundBg"));
  if (roundBg !== null) {
    state.options.roundBackground = roundBg;
    chkBgRound.checked = roundBg;
  }

  const corner = params.get("corner");
  if (
    corner === "top-left" ||
    corner === "top-right" ||
    corner === "bottom-left" ||
    corner === "bottom-right"
  ) {
    state.options.pipCorner = corner;
    setCornerSegment(corner);
  }

  const watermark = parseBoolParam(params.get("watermark"));
  if (watermark !== null) {
    state.options.showWatermark = watermark;
    chkWatermark.checked = watermark;
  }

  const format = params.get("format");
  if (format === "jpeg" || format === "jpg" || format === "png") {
    const normalized: ExportFormat = format === "png" ? "png" : "jpeg";
    state.format = normalized;
    setFormatSegment(normalized);
  }

  if (params.get("view") === "clean") {
    document.body.classList.add("view-clean");
  }

  const urlA = params.get("a");
  const urlB = params.get("b");
  if (urlA || urlB) {
    setStatus("URLパラメータから画像を読み込み中...");
    const tasks: Promise<void>[] = [];
    if (urlA) {
      tasks.push(
        loadImageFromUrlParam(urlA).then((img) => {
          applyLoadedSide("a", img, "URL (A面)");
        }),
      );
    }
    if (urlB) {
      tasks.push(
        loadImageFromUrlParam(urlB).then((img) => {
          applyLoadedSide("b", img, "URL (B面)");
        }),
      );
    }
    try {
      await Promise.all(tasks);
      updateView();
      setStatus("URLパラメータの画像を合成しました");

      if (parseBoolParam(params.get("autoDownload")) === true) {
        await exportImage();
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), true);
    }
  }
}

setupDropZone("a");
setupDropZone("b");
updateView();
void applyUrlParams();
