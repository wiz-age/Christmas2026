import { CAMERA_PRESETS, GreetingData, buildShareUrl } from '../config/sceneConfig';
import { ControlMode } from '../systems/PlayerController';

export interface UIHandlers {
  onEnterScene: () => void;
  onSelectPreset: (presetId: string) => void;
  onStartFreeWalk: () => void;
  onToggleMute: () => boolean;
  onUpdateGreeting: (greeting: GreetingData) => void;
  onExportPostcard: () => Promise<string>;
  onVirtualJoystick: (x: number, y: number) => void;
}

export interface UIController {
  hideSplash: () => void;
  setActiveState: (mode: ControlMode, presetId: string | null) => void;
  showToast: (text: string) => void;
  openCardModal: () => void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createUI(
  root: HTMLElement,
  initialGreeting: GreetingData,
  isMobile: boolean,
  hideUI: boolean,
  handlers: UIHandlers
): UIController {
  let currentGreeting = { ...initialGreeting };

  root.innerHTML = `
    <!-- Cinematic Intro Splash -->
    <div id="splash-overlay" class="splash-overlay">
      <div class="splash-card">
        <div class="splash-eyebrow">✦ NORDIC AURORA · CHRISTMAS 2026 ✦</div>
        <h1 class="splash-title">極光雪夜 · 聖誕木屋</h1>
        <div class="splash-greeting-preview">
          <div class="preview-to" id="splash-to">To · ${escapeHtml(currentGreeting.to)}</div>
          <p class="preview-msg" id="splash-msg">${escapeHtml(currentGreeting.msg).replace(/\n/g, '<br/>')}</p>
          <div class="preview-from" id="splash-from">— ${escapeHtml(currentGreeting.from)}</div>
        </div>
        <button id="btn-enter" class="btn-primary-glow">
          <span>推門踏雪 · 開啟聲景</span>
        </button>
        <p class="splash-hint">${
          isMobile
            ? '切換電影機位 · 搖桿踩雪 · 點擊賀卡特寫'
            : 'WASD / 方向鍵踩雪漫步 · 鼠標拖拽環顧 · 點擊燈牌或壁爐賀卡特寫'
        }</p>
      </div>
    </div>

    <!-- Main In-Scene HUD -->
    <div id="hud" class="hud hidden">
      <div class="hud-top">
        <div class="brand-pill">
          <span class="dot-glow"></span>
          <span class="brand-text" id="hud-recipient">給 ${escapeHtml(currentGreeting.to)} 的極光雪夜</span>
        </div>
        <div class="hud-actions">
          <button id="btn-walk-toggle" class="icon-pill" title="自由踩雪漫步">
            <svg class="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 4v4l3 3"/><circle cx="13" cy="4" r="1.5" fill="currentColor"/><path d="M9 12l2-3 3 2-1 5-3 4"/><path d="M15 15l3 5"/></svg>
            <span class="pill-label">踩雪漫步</span>
          </button>
          <button id="btn-sound" class="icon-pill" title="開關壁爐與雪夜聲景">
            <span id="sound-icon" class="sound-icon">♪</span>
            <span class="pill-label" id="sound-label">聲景開</span>
          </button>
          <button id="btn-compose" class="icon-pill accent-pill" title="寫一張 3D 聖誕賀卡送朋友">
            <span>✦</span> <span class="pill-label">寫賀卡送朋友</span>
          </button>
        </div>
      </div>

      <!-- Camera Tour Presets Bar -->
      <div class="hud-bottom">
        <div class="preset-bar" id="preset-bar">
          ${CAMERA_PRESETS.map(
            (p) =>
              `<button class="preset-btn" data-preset="${p.id}">${escapeHtml(p.label)}</button>`
          ).join('')}
        </div>
        <div class="controls-tip" id="controls-tip">
          ${isMobile ? '滑動屏幕環顧 · 拖拽左下搖桿踩雪' : 'WASD 踩雪留腳印 · 鼠標拖拽環顧 · 點擊聖誕燈牌/賀卡特寫'}
        </div>
      </div>

      <!-- Mobile Virtual Joystick -->
      <div id="joystick-zone" class="joystick-zone ${isMobile ? '' : 'desktop-hidden'}">
        <div class="joystick-base">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
      </div>
    </div>

    <!-- Custom Greeting Card & Postcard Generator Modal -->
    <div id="card-modal" class="modal-backdrop hidden">
      <div class="modal-panel">
        <div class="modal-header">
          <h2>定製你的專屬 3D 聖誕賀卡</h2>
          <button id="btn-close-modal" class="btn-close" aria-label="關閉">✕</button>
        </div>
        <p class="modal-sub">修改後，雪夜裡的<strong>聖誕樹發光燈牌</strong>與<strong>壁爐燙金賀卡</strong>會實時同步更新。</p>
        <div class="form-group">
          <label for="input-to">收件人（To）</label>
          <input id="input-to" type="text" maxlength="16" value="${escapeHtml(currentGreeting.to)}" placeholder="例如：小明 / 最好的朋友" />
        </div>
        <div class="form-group">
          <label for="input-msg">聖誕祝福語（最多 60 字，支持換行）</label>
          <textarea id="input-msg" rows="3" maxlength="60" placeholder="寫下你想掛在聖誕樹燈牌上的話...">${escapeHtml(currentGreeting.msg)}</textarea>
        </div>
        <div class="form-group">
          <label for="input-from">署名（From）</label>
          <input id="input-from" type="text" maxlength="16" value="${escapeHtml(currentGreeting.from)}" placeholder="例如：老金" />
        </div>
        <div class="modal-btn-row">
          <button id="btn-apply-live" class="btn-secondary">掛到聖誕樹上</button>
          <button id="btn-copy-link" class="btn-primary-glow compact">復制專屬賀卡鏈接</button>
        </div>
        <button id="btn-export-postcard" class="btn-postcard">
          📸 生成帶二維碼的聖誕明信片海報（適合發朋友圈）
        </button>
        <div id="postcard-preview-wrap" class="postcard-preview-wrap hidden">
          <img id="postcard-preview-img" alt="聖誕明信片預覽" />
          <a id="postcard-download-link" class="btn-primary-glow compact" download="christmas-aurora-postcard.png">保存明信片圖片</a>
        </div>
      </div>
    </div>

    <!-- Toast Notification -->
    <div id="toast" class="toast hidden"></div>
  `;

  if (hideUI) {
    root.style.display = 'none';
  }

  const splash = root.querySelector('#splash-overlay') as HTMLElement;
  const hud = root.querySelector('#hud') as HTMLElement;
  const btnEnter = root.querySelector('#btn-enter') as HTMLButtonElement;
  const btnWalk = root.querySelector('#btn-walk-toggle') as HTMLButtonElement;
  const btnSound = root.querySelector('#btn-sound') as HTMLButtonElement;
  const soundIcon = root.querySelector('#sound-icon') as HTMLElement;
  const soundLabel = root.querySelector('#sound-label') as HTMLElement;
  const btnCompose = root.querySelector('#btn-compose') as HTMLButtonElement;
  const hudRecipient = root.querySelector('#hud-recipient') as HTMLElement;
  const presetBtns = Array.from(root.querySelectorAll('.preset-btn')) as HTMLButtonElement[];

  const modal = root.querySelector('#card-modal') as HTMLElement;
  const btnCloseModal = root.querySelector('#btn-close-modal') as HTMLButtonElement;
  const inputTo = root.querySelector('#input-to') as HTMLInputElement;
  const inputMsg = root.querySelector('#input-msg') as HTMLTextAreaElement;
  const inputFrom = root.querySelector('#input-from') as HTMLInputElement;
  const btnApplyLive = root.querySelector('#btn-apply-live') as HTMLButtonElement;
  const btnCopyLink = root.querySelector('#btn-copy-link') as HTMLButtonElement;
  const btnExportPostcard = root.querySelector('#btn-export-postcard') as HTMLButtonElement;
  const postcardWrap = root.querySelector('#postcard-preview-wrap') as HTMLElement;
  const postcardImg = root.querySelector('#postcard-preview-img') as HTMLImageElement;
  const postcardDownload = root.querySelector('#postcard-download-link') as HTMLAnchorElement;
  const toastEl = root.querySelector('#toast') as HTMLElement;

  let toastTimer: number | null = null;
  function showToast(text: string) {
    toastEl.textContent = text;
    toastEl.classList.remove('hidden');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2800);
  }

  function readFormGreeting(): GreetingData {
    return {
      to: inputTo.value.trim() || '遠方的朋友',
      msg: inputMsg.value.trim() || '聖誕快樂，願極光與溫暖常伴左右',
      from: inputFrom.value.trim() || '老金',
    };
  }

  function applyFormGreeting(syncUrl = true) {
    currentGreeting = readFormGreeting();
    handlers.onUpdateGreeting(currentGreeting);
    hudRecipient.textContent = `給 ${currentGreeting.to} 的極光雪夜`;
    if (syncUrl) {
      const shareUrl = buildShareUrl(currentGreeting);
      window.history.replaceState(null, '', shareUrl);
    }
  }

  function hideSplash() {
    splash.classList.add('fade-out');
    hud.classList.remove('hidden');
    window.setTimeout(() => {
      splash.style.display = 'none';
    }, 520);
  }

  btnEnter.addEventListener('click', () => {
    hideSplash();
    handlers.onEnterScene();
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.preset;
      if (id) handlers.onSelectPreset(id);
    });
  });

  btnWalk.addEventListener('click', () => {
    handlers.onStartFreeWalk();
    showToast('已進入自由踩雪模式：移動即可在雪地留下腳印');
  });

  btnSound.addEventListener('click', () => {
    const muted = handlers.onToggleMute();
    soundIcon.textContent = muted ? '✕' : '♪';
    soundLabel.textContent = muted ? '已靜音' : '聲景開';
  });

  btnCompose.addEventListener('click', () => {
    postcardWrap.classList.add('hidden');
    modal.classList.remove('hidden');
  });

  btnCloseModal.addEventListener('click', () => {
    modal.classList.add('hidden');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  // Real-time update as user types
  [inputTo, inputMsg, inputFrom].forEach((el) => {
    el.addEventListener('input', () => {
      applyFormGreeting(false);
    });
  });

  btnApplyLive.addEventListener('click', () => {
    applyFormGreeting(true);
    modal.classList.add('hidden');
    handlers.onSelectPreset('tree');
    showToast('祝福已掛上聖誕樹發光燈牌！');
  });

  btnCopyLink.addEventListener('click', async () => {
    applyFormGreeting(true);
    const shareUrl = buildShareUrl(currentGreeting);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('專屬 3D 賀卡鏈接已復制，快發給朋友吧！');
    } catch {
      window.prompt('復制下麵鏈接發給朋友：', shareUrl);
    }
  });

  btnExportPostcard.addEventListener('click', async () => {
    applyFormGreeting(true);
    btnExportPostcard.disabled = true;
    btnExportPostcard.textContent = '✨ 正在渲染高清明信片海報...';
    try {
      const dataUrl = await handlers.onExportPostcard();
      postcardImg.src = dataUrl;
      postcardDownload.href = dataUrl;
      postcardWrap.classList.remove('hidden');
      showToast('明信片已生成！長按圖片或點擊按鈕保存');
    } catch (err) {
      console.error(err);
      showToast('明信片生成失敗，請重試');
    } finally {
      btnExportPostcard.disabled = false;
      btnExportPostcard.textContent = '📸 重新生成帶二維碼的聖誕明信片海報';
    }
  });

  // Mobile Virtual Joystick interaction
  const joyZone = root.querySelector('#joystick-zone') as HTMLElement;
  const joyKnob = root.querySelector('#joystick-knob') as HTMLElement;
  let joyActiveId: number | null = null;
  let joyCenter = { x: 0, y: 0 };
  const joyMaxR = 38;

  joyZone.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    joyActiveId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    const rect = joyZone.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  });

  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyActiveId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  });

  const endJoy = (e: PointerEvent) => {
    if (e.pointerId !== joyActiveId) return;
    joyActiveId = null;
    joyKnob.style.transform = 'translate(0px, 0px)';
    handlers.onVirtualJoystick(0, 0);
  };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);

  function updateJoy(px: number, py: number) {
    let dx = px - joyCenter.x;
    let dy = py - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > joyMaxR) {
      dx = (dx / dist) * joyMaxR;
      dy = (dy / dist) * joyMaxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    handlers.onVirtualJoystick(dx / joyMaxR, -dy / joyMaxR);
  }

  function setActiveState(mode: ControlMode, presetId: string | null) {
    btnWalk.classList.toggle('active', mode === 'walk');
    presetBtns.forEach((b) => {
      b.classList.toggle('active', mode === 'preset' && b.dataset.preset === presetId);
    });
  }

  function openCardModal() {
    postcardWrap.classList.add('hidden');
    modal.classList.remove('hidden');
  }

  return { hideSplash, setActiveState, showToast, openCardModal };
}
