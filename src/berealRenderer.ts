/**
 * BeReal Android v3.89.0 (vg1.smali / method b & xg8.smali) の忠実な再現レンダラー
 */

export type AspectMode = "3:4" | "9:16";
export type StyleMode = "classic" | "new";
export type PipCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface RenderOptions {
  aspectMode: AspectMode;      // vg1.b p6: false = 1080x1440 (3:4), true = 1080x1920 (9:16)
  styleMode: StyleMode;        // vg1.b p5: false = classic (30%), true = new (34%)
  roundBackground: boolean;    // vg1.b p3: 背景の角丸クリップ有無
  pipCorner: PipCorner;        // 小窓位置 (本家デフォルトは top-left)
  showWatermark: boolean;      // a46.b / oh6.c / w36: BeReal. ロゴ透かし (画面下部中央)
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutSpec {
  canvasWidth: number;
  canvasHeight: number;
  bgRadius: number;
  pipWidthRatio: number;
  pipRect: Rect;
  pipMargin: number;
  pipRadius: number;
  pipStrokeWidth: number;
  pipStrokeColor: string;
  pipShadowBlur: number;
}

// APK vg1.b 定数 (0x44870000 = 1080.0f, 0x40300000 = 2.75f, 0x3f400000 = 0.75f)
export const BASE_WIDTH = 1080;
export const DENSITY_SCALE = 2.75;
export const ASPECT_3_4 = 0.75;

export function computeLayoutSpec(options: RenderOptions): LayoutSpec {
  const is916 = options.aspectMode === "9:16";
  const isNew = options.styleMode === "new";

  const canvasWidth = BASE_WIDTH;
  const canvasHeight = is916 ? 1920 : 1440; // 0x438 x 0x780 / 0x5a0

  // 背景角丸: isNew ? 30 * 2.75 (82.5px) : 24 * 2.75 (66.0px)
  const bgRadius = options.roundBackground
    ? (isNew ? 30 : 24) * DENSITY_SCALE
    : 0;

  // 小窓幅比率: isNew ? 0.34f : 0.30f
  const pipWidthRatio = isNew ? 0.34 : 0.3;
  const pipWidth = BASE_WIDTH * pipWidthRatio;
  const pipHeight = pipWidth / ASPECT_3_4;

  // 小窓マージン・角丸: isNew ? 20.0f * 2.75 (55.0px) : 16.0f * 2.75 (44.0px)
  const pipMargin = (isNew ? 20 : 16) * DENSITY_SCALE;
  const pipRadius = (isNew ? 20 : 16) * DENSITY_SCALE;

  let pipX = pipMargin;
  let pipY = pipMargin;
  if (options.pipCorner === "top-right" || options.pipCorner === "bottom-right") {
    pipX = canvasWidth - pipMargin - pipWidth;
  }
  if (options.pipCorner === "bottom-left" || options.pipCorner === "bottom-right") {
    pipY = canvasHeight - pipMargin - pipHeight;
  }

  // 枠線: 5.5f (0x40b00000)
  const pipStrokeWidth = 5.5;
  // 枠線色: isNew ? White 20% : Black 100%
  const pipStrokeColor = isNew ? "rgba(255, 255, 255, 0.2)" : "#000000";
  // シャドウ: isNew ? 30.0f (0x41f00000) : 0
  const pipShadowBlur = isNew ? 30 : 0;

  return {
    canvasWidth,
    canvasHeight,
    bgRadius,
    pipWidthRatio,
    pipRect: { x: pipX, y: pipY, width: pipWidth, height: pipHeight },
    pipMargin,
    pipRadius,
    pipStrokeWidth,
    pipStrokeColor,
    pipShadowBlur,
  };
}

function addRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
  }
  ctx.closePath();
}

/**
 * APK vg1.b 1046〜1355行目のセンタークロップ描画矩形計算を再現
 */
function computeCoverRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  forceHeightFit: boolean,
): Rect {
  const srcAspect = srcH === 0 ? ASPECT_3_4 : srcW / srcH;
  const dstAspect = dstW / dstH;

  if (forceHeightFit || srcAspect > dstAspect) {
    const scale = dstH / srcH;
    const scaledW = srcW * scale;
    const excess = scaledW - dstW;
    return {
      x: -excess / 2,
      y: 0,
      width: scaledW,
      height: dstH,
    };
  }

  if (srcAspect === dstAspect) {
    return { x: 0, y: 0, width: dstW, height: dstH };
  }

  const scale = dstW / srcW;
  const scaledH = srcH * scale;
  const excess = scaledH - dstH;
  return {
    x: 0,
    y: -excess / 2,
    width: dstW,
    height: scaledH,
  };
}

/**
 * 2枚の画像を指定された BeReal 本家仕様で Canvas に描画する
 */
export function renderBeRealComposite(
  canvas: HTMLCanvasElement,
  bgImage: HTMLImageElement | null,
  pipImage: HTMLImageElement | null,
  options: RenderOptions,
  watermarkImage: HTMLImageElement | null = null,
): LayoutSpec {
  const spec = computeLayoutSpec(options);
  if (canvas.width !== spec.canvasWidth) canvas.width = spec.canvasWidth;
  if (canvas.height !== spec.canvasHeight) canvas.height = spec.canvasHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) return spec;

  ctx.clearRect(0, 0, spec.canvasWidth, spec.canvasHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const is916 = options.aspectMode === "9:16";

  // 1. 背景画像の描画 (vg1.b 1396〜1481行目)
  if (bgImage) {
    ctx.save();
    if (options.roundBackground && spec.bgRadius > 0) {
      addRoundRectPath(ctx, 0, 0, spec.canvasWidth, spec.canvasHeight, spec.bgRadius);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(0, 0, spec.canvasWidth, spec.canvasHeight);
      ctx.clip();
    }

    const bgDrawRect = computeCoverRect(
      bgImage.naturalWidth || bgImage.width,
      bgImage.naturalHeight || bgImage.height,
      spec.canvasWidth,
      spec.canvasHeight,
      is916,
    );
    ctx.drawImage(
      bgImage,
      bgDrawRect.x,
      bgDrawRect.y,
      bgDrawRect.width,
      bgDrawRect.height,
    );
    ctx.restore();
  }

  // 2. 小窓 (PiP) の描画 (vg1.b 1485〜1735行目)
  if (pipImage) {
    const { x, y, width, height } = spec.pipRect;

    ctx.save();
    ctx.translate(x, y);

    // 2a. 新UIモード時のドロップシャドウ (vg1.b 1522〜1571行目: Paint.setColor(0) + setShadowLayer(30f, 0, 0, BLACK))
    // 本体ストロークを画面外に逃がし、純粋なシャドウのみを描画する
    if (spec.pipShadowBlur > 0) {
      ctx.save();
      const offscreenOffset = 10000;
      ctx.translate(-offscreenOffset, 0);
      ctx.shadowColor = "rgba(0, 0, 0, 1)";
      ctx.shadowBlur = spec.pipShadowBlur;
      ctx.shadowOffsetX = offscreenOffset;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = "rgba(0, 0, 0, 1)";
      ctx.lineWidth = spec.pipStrokeWidth;
      addRoundRectPath(ctx, 0, 0, width, height, spec.pipRadius);
      ctx.stroke();
      ctx.restore();
    }

    // 2b. 小窓画像の角丸クリップ描画 (vg1.b 1584〜1653行目)
    ctx.save();
    addRoundRectPath(ctx, 0, 0, width, height, spec.pipRadius);
    ctx.clip();

    const srcW = pipImage.naturalWidth || pipImage.width;
    const srcH = pipImage.naturalHeight || pipImage.height;
    // APK 710〜783行目準拠 (3:4縦長は上下均等トリミング、横長画像はcoverで安全にフィット)
    const pipDrawRect = computeCoverRect(srcW, srcH, width, height, false);
    ctx.drawImage(
      pipImage,
      pipDrawRect.x,
      pipDrawRect.y,
      pipDrawRect.width,
      pipDrawRect.height,
    );
    ctx.restore();

    // 2c. 小窓枠線 (vg1.b 1657〜1726行目)
    ctx.strokeStyle = spec.pipStrokeColor;
    ctx.lineWidth = spec.pipStrokeWidth;
    addRoundRectPath(ctx, 0, 0, width, height, spec.pipRadius);
    ctx.stroke();

    ctx.restore();
  }

  // 3. BeReal. ウォーターマークロゴ (a46.b / oh6.c / w36 準拠)
  // 540dp * 2.0 = 1080px 基準で高さ 16dp*2=32px、下端余白 12dp*2=24px、alpha 0.5 + SCREEN合成
  if (options.showWatermark && watermarkImage && (watermarkImage.naturalWidth || watermarkImage.width) > 0) {
    const logoScale = 2.0; // a46.b: 540.0f -> 1080px
    const logoHeight = 16.0 * logoScale; // 32.0px
    const bottomMargin = 12.0 * logoScale; // 24.0px
    const wmW = watermarkImage.naturalWidth || watermarkImage.width;
    const wmH = watermarkImage.naturalHeight || watermarkImage.height;
    const logoWidth = (wmW * logoHeight) / wmH;
    const logoX = (spec.canvasWidth - logoWidth) / 2;
    const logoY = spec.canvasHeight - bottomMargin - logoHeight;

    ctx.save();
    if (options.roundBackground && spec.bgRadius > 0) {
      addRoundRectPath(ctx, 0, 0, spec.canvasWidth, spec.canvasHeight, spec.bgRadius);
      ctx.clip();
    }
    ctx.globalAlpha = 127.5 / 255; // w36.smali L132: 0.5f
    ctx.globalCompositeOperation = "screen"; // w36.smali L192: PorterDuff.Mode.SCREEN
    ctx.drawImage(watermarkImage, logoX, logoY, logoWidth, logoHeight);
    ctx.restore();
  }

  return spec;
}
