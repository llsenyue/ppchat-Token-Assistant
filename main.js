const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const POSITION_STORE = path.join(app.getPath('userData'), 'window-pos.json');
const MINI_POSITION_STORE = path.join(app.getPath('userData'), 'mini-pos.json');
const ICON_PATH = path.join(__dirname, 'icon.ico');

// 生成动态托盘图标，显示百分比
function buildTrayIcon(percent = 0, remain = '') {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
    <defs>
      <linearGradient id="g" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0%" stop-color="#22c55e"/>
        <stop offset="100%" stop-color="#16a34a"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
    <rect x="8" y="28" width="48" height="10" rx="5" fill="#1e293b" stroke="#334155" stroke-width="1"/>
    <rect x="8" y="28" width="${0.48 * pct}" height="10" rx="5" fill="url(#g)"/>
    <text x="32" y="23" font-family="Arial, 'Noto Sans SC'" font-size="12" fill="#e2e8f0" text-anchor="middle">${pct}%</text>
  </svg>`;
  const data = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(data).resize({ width: 32, height: 32 });
}

let mainWindow;
let miniWindow;
let tray;
let cachedPosition = null;
let cachedMiniPosition = null;

function ensureMiniTop() {
  if (miniWindow) {
    miniWindow.setAlwaysOnTop(true, 'screen-saver');
    miniWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    miniWindow.moveTop();
  }
}

function loadPosition() {
  try {
    if (fs.existsSync(POSITION_STORE)) {
      const raw = fs.readFileSync(POSITION_STORE, 'utf-8');
      const pos = JSON.parse(raw);
      if (typeof pos.x === 'number' && typeof pos.y === 'number') {
        cachedPosition = pos;
      }
    }
  } catch (e) {
    // 忽略读取异常，使用默认
    cachedPosition = null;
  }

  try {
    if (fs.existsSync(MINI_POSITION_STORE)) {
      const raw = fs.readFileSync(MINI_POSITION_STORE, 'utf-8');
      const pos = JSON.parse(raw);
      if (typeof pos.x === 'number' && typeof pos.y === 'number') {
        cachedMiniPosition = pos;
      }
    }
  } catch (e) {
    cachedMiniPosition = null;
  }
}

function savePosition(win) {
  if (!win) return;
  const [x, y] = win.getPosition();
  const [width, height] = win.getSize();
  try {
    fs.writeFileSync(POSITION_STORE, JSON.stringify({ x, y, width, height }), 'utf-8');
  } catch (e) {
    // 忽略写入异常
  }
}

function saveMiniPosition(win) {
  if (!win) return;
  const [x, y] = win.getPosition();
  try {
    fs.writeFileSync(MINI_POSITION_STORE, JSON.stringify({ x, y }), 'utf-8');
  } catch (e) {
    // 忽略写入异常
  }
}

function createWindow() {
  const defaultSize = { width: 720, height: 520 };
  const winWidth = cachedPosition && cachedPosition.width ? cachedPosition.width : defaultSize.width;
  const winHeight = cachedPosition && cachedPosition.height ? cachedPosition.height : defaultSize.height;

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    minWidth: 680,
    minHeight: 480,
    frame: false,
    transparent: false,
    resizable: true,
    alwaysOnTop: true,
    movable: true,
    skipTaskbar: false,
    title: 'ppchat-Token 桌面查询助手',
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile('index.html');

  // 默认靠右下角一点出现，但保证不越界；若存在保存的位置则复用
  const { width, height } = require('electron').screen.getPrimaryDisplay().workAreaSize;
  let x = Math.max(12, width - winWidth - 20);
  let y = Math.max(12, height - winHeight - 40);
  if (cachedPosition && typeof cachedPosition.x === 'number' && typeof cachedPosition.y === 'number') {
    x = Math.max(0, Math.min(cachedPosition.x, width - 200));
    y = Math.max(0, Math.min(cachedPosition.y, height - 200));
  }
  mainWindow.setPosition(x, y);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 窗口移动后持久化位置
  mainWindow.on('move', () => savePosition(mainWindow));
  mainWindow.on('moved', () => savePosition(mainWindow));
  mainWindow.on('resize', () => savePosition(mainWindow));

  mainWindow.on('close', () => {
    if (miniWindow) {
      miniWindow.setAlwaysOnTop(true, 'floating');
      miniWindow.showInactive();
    }
  });
}

function createMiniWindow() {
  miniWindow = new BrowserWindow({
    width: 200,
    height: 60,
    minWidth: 180,
    minHeight: 50,
    frame: false,
    transparent: false,
    resizable: false,
    alwaysOnTop: true,
    movable: true,
    skipTaskbar: true,
    focusable: true,
    type: 'toolbar',
    title: 'ppchat-Token 余量',
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  miniWindow.loadFile('mini.html');

  const { width, height } = require('electron').screen.getPrimaryDisplay().workAreaSize;
  let x = Math.max(12, width - 260);
  let y = Math.max(12, 40);
  if (cachedMiniPosition && typeof cachedMiniPosition.x === 'number' && typeof cachedMiniPosition.y === 'number') {
    x = Math.max(0, Math.min(cachedMiniPosition.x, width - 200));
    y = Math.max(0, Math.min(cachedMiniPosition.y, height - 120));
  }
  miniWindow.setPosition(x, y);

  miniWindow.on('closed', () => {
    miniWindow = null;
  });

  miniWindow.on('move', () => saveMiniPosition(miniWindow));
  miniWindow.on('moved', () => saveMiniPosition(miniWindow));

  // 初始隐藏，主窗关闭或命令时再显示
  miniWindow.hide();

  ensureMiniTop();
  miniWindow.on('show', ensureMiniTop);
  miniWindow.on('focus', ensureMiniTop);
  miniWindow.on('blur', ensureMiniTop);

  // 定时重置置顶
  setInterval(() => ensureMiniTop(), 2000);
}

function toggleWindowVisibility() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
    if (miniWindow) {
      ensureMiniTop();
      miniWindow.showInactive();
    }
  } else {
    mainWindow.show();
    mainWindow.focus();
    if (miniWindow) miniWindow.hide();
  }
}

function createTray() {
  const baseIcon = nativeImage.createFromPath(ICON_PATH).resize({ width: 24, height: 24 });
  tray = new Tray(baseIcon);
  tray.setToolTip('PPCHAT Token 悬浮窗');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示/隐藏',
      click: () => toggleWindowVisibility()
    },
    {
      label: '保持置顶',
      type: 'checkbox',
      checked: true,
      click: (menuItem) => {
        if (mainWindow) {
          mainWindow.setAlwaysOnTop(menuItem.checked, 'floating');
        }
      }
    },
    {
      label: '显示/隐藏余量小窗',
      click: () => {
        if (!miniWindow) {
          createMiniWindow();
        } else if (miniWindow.isVisible()) {
          miniWindow.hide();
        } else {
          miniWindow.setAlwaysOnTop(true, 'floating');
          miniWindow.showInactive();
        }
      }
    },
    { type: 'separator' },
    { label: '退出', role: 'quit' }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => toggleWindowVisibility());
  tray.on('double-click', () => {
    if (!mainWindow) {
      createWindow();
    }
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
    if (miniWindow) miniWindow.hide();
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.ppchat.token-widget');
  loadPosition();
  createWindow();
  createMiniWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// 单实例锁
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
    if (miniWindow) {
      miniWindow.showInactive();
    }
  });
}

app.on('window-all-closed', () => {
  // 保留托盘常驻，只有显式退出时才退出
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC：允许渲染层切换置顶状态或隐藏窗口
ipcMain.handle('toggle-always-on-top', (_event, flag) => {
  if (!mainWindow) return false;
  mainWindow.setAlwaysOnTop(!!flag, 'floating');
  return mainWindow.isAlwaysOnTop();
});

ipcMain.handle('toggle-visibility', () => {
  toggleWindowVisibility();
  return mainWindow ? mainWindow.isVisible() : false;
});

ipcMain.handle('show-main', () => {
  if (!mainWindow) {
    createWindow();
  }
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
  if (miniWindow) miniWindow.hide();
  return true;
});

ipcMain.handle('update-tray-percent', (_event, pct, remain) => {
  if (tray) {
    tray.setToolTip(`剩余 ${remain} (${Math.round(pct)}%)`);
  }
  return true;
});
