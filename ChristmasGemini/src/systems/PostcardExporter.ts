import QRCode from 'qrcode';
import { GreetingData, buildShareUrl } from '../config/sceneConfig';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const result: string[] = [];
  for (const para of text.split('\n')) {
    const tokens = para.match(/[A-Za-z0-9._-]+|\s+|./gu) ?? [];
    let line = '';
    for (const token of tokens) {
      const test = line + token;
      if (ctx.measureText(test).width > maxW && line.trim().length > 0) {
        result.push(line.trimEnd());
        line = token.trimStart();
        if (result.length >= maxLines) return result;
      } else {
        line = test;
      }
    }
    if (line.trim().length > 0) {
      result.push(line.trimEnd());
      if (result.length >= maxLines) return result;
    }
  }
  return result;
}

/**
 * Captures the live 3D WebGL frame and composes a festive Nordic Christmas
 * postcard PNG complete with recipient message and scannable QR link.
 */
export async function exportChristmasPostcard(
  webglCanvas: HTMLCanvasElement,
  renderFreshFrame: () => void,
  greeting: GreetingData
): Promise<string> {
  // Force a fresh render right before capture so the drawing buffer is crisp
  renderFreshFrame();

  const outW = 1080;
  const outH = 1440;
  const card = document.createElement('canvas');
  card.width = outW;
  card.height = outH;
  const ctx = card.getContext('2d')!;

  // 1. Deep winter night card backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, outH);
  bg.addColorStop(0, '#091529');
  bg.addColorStop(0.62, '#0e1f38');
  bg.addColorStop(1, '#121a2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, outW, outH);

  // Subtle gold outer frame
  ctx.strokeStyle = 'rgba(244, 207, 122, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, outW - 56, outH - 56);

  // 2. Cropped 3D scene hero window (rounded frame)
  const photoX = 56;
  const photoY = 58;
  const photoW = outW - 112;
  const photoH = 820;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 22);
  ctx.clip();

  // Center-cover crop from source WebGL canvas
  const srcW = webglCanvas.width;
  const srcH = webglCanvas.height;
  const srcAspect = srcW / srcH;
  const dstAspect = photoW / photoH;

  let sx = 0, sy = 0, sw = srcW, sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(webglCanvas, sx, sy, sw, sh, photoX, photoY, photoW, photoH);

  // Subtle vignette gradient at bottom of 3D snapshot
  const vig = ctx.createLinearGradient(0, photoY + photoH - 180, 0, photoY + photoH);
  vig.addColorStop(0, 'rgba(9, 21, 41, 0)');
  vig.addColorStop(1, 'rgba(9, 21, 41, 0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(photoX, photoY + photoH - 180, photoW, 180);
  ctx.restore();

  // Thin luminous frame around photo
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 22);
  ctx.stroke();

  // Small photo corner caption
  ctx.fillStyle = 'rgba(255, 238, 198, 0.88)';
  ctx.font = '500 24px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('✦ 极光雪夜 · 圣诞 3D 实景明信片', photoX + 26, photoY + photoH - 26);

  // 3. Greeting Typography Section
  const textX = 68;
  const textMaxW = 660;

  ctx.fillStyle = '#f5d27e';
  ctx.font = '700 44px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`To · ${greeting.to}`, textX, 962);

  ctx.fillStyle = '#eef4ff';
  ctx.font = '500 34px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const lines = wrapLines(ctx, greeting.msg, textMaxW, 4);
  let lineY = 1036;
  for (const line of lines) {
    ctx.fillText(line, textX, lineY);
    lineY += 54;
  }

  ctx.fillStyle = 'rgba(244, 207, 122, 0.9)';
  ctx.font = '500 28px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(`— ${greeting.from}`, textX, 1300);

  ctx.fillStyle = 'rgba(182, 206, 240, 0.65)';
  ctx.font = '400 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText('扫码走进你的专属 3D 圣诞雪夜，踩雪听壁炉声', textX, 1362);

  // 4. Real Scannable QR Code pointing to the personalized URL
  const shareUrl = buildShareUrl(greeting);
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, shareUrl, {
    width: 210,
    margin: 2,
    color: {
      dark: '#0a182d',
      light: '#f7f1e3',
    },
  });

  const qrBoxX = outW - 68 - 226;
  const qrBoxY = 1030;
  ctx.fillStyle = '#f7f1e3';
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, 226, 226, 16);
  ctx.fill();
  ctx.drawImage(qrCanvas, qrBoxX + 8, qrBoxY + 8, 210, 210);

  ctx.fillStyle = 'rgba(220, 232, 250, 0.78)';
  ctx.font = '400 21px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('微信扫码进入 3D 贺卡', qrBoxX + 113, qrBoxY + 266);

  return card.toDataURL('image/png');
}
