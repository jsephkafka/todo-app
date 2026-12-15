// Todo — 데스크탑 앱 (Electron). 화면은 web/ 폴더의 웹앱을 그대로 씁니다.
const { app, BrowserWindow, Tray, Menu, shell, ipcMain, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// 이름을 '할 일' → 'Todo'로 바꿔도 로그인·저장된 작업이 그대로 있도록 예전 데이터 폴더를 계속 씀
app.setPath('userData', path.join(app.getPath('appData'), '할 일'));
app.setAppUserModelId('com.jsephkafka.todo');   // Windows 알림에 앱 이름 표시
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, tray = null, quitting = false;

function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 380, minHeight: 500,
    title: 'Todo', backgroundColor: '#f7f6f3', show: false, autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '..', 'web', 'index.html'));
  win.once('ready-to-show', () => win.show());

  // 외부 링크는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });

  // 닫기 버튼 → 트레이로 숨김 (알림을 계속 받기 위해)
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}

/* ---------- 자동 업데이트 (GitHub Releases) ----------
   켤 때와 6시간마다 새 버전을 확인 → 뒤에서 내려받음 → 다 받으면 화면에 '재시작' 안내.
   재시작을 누르지 않아도 앱을 종료할 때 자동으로 설치됨. */
let update = { state: 'idle', version: null, manual: false };
function sendUpdate() { if (win && !win.isDestroyed()) win.webContents.send('update', { state: update.state, version: update.version, manual: update.manual }); }
function setupUpdates() {
  if (!app.isPackaged) return;   // 개발 실행(npm start)에서는 끔
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (i) => { update.state = 'downloading'; update.version = i.version; if (update.manual) sendUpdate(); });
  autoUpdater.on('update-not-available', () => { update.state = 'latest'; sendUpdate(); update.manual = false; });
  autoUpdater.on('update-downloaded', (i) => { update.state = 'ready'; update.version = i.version; sendUpdate(); refreshTrayMenu(); });
  autoUpdater.on('error', (err) => { const m = update.manual; update.state = 'error'; if (m) sendUpdate(); update.manual = false; update.state = 'idle'; console.warn('업데이트 확인 실패', err && err.message); });
  const check = () => { if (update.state !== 'ready' && update.state !== 'downloading') autoUpdater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 8000);
  setInterval(check, 6 * 3600e3);
  ipcMain.on('update-check', () => {
    if (update.state === 'ready' || update.state === 'downloading') { update.manual = true; return sendUpdate(); }
    update.manual = true; update.state = 'checking'; sendUpdate();
    autoUpdater.checkForUpdates().catch(() => {});
  });
  ipcMain.on('update-install', installUpdate);
  win.webContents.on('did-finish-load', () => { if (update.state === 'ready') sendUpdate(); });
}
function installUpdate() {
  if (update.state !== 'ready') return;
  quitting = true;
  autoUpdater.quitAndInstall(true, true);   // 조용히 설치하고 다시 실행
}

let badge = { n: 0, png: null };
function applyBadge() {
  if (!win || win.isDestroyed()) return;
  const n = badge.n;
  const img = n > 0 && badge.png ? nativeImage.createFromDataURL(badge.png) : null;
  win.setOverlayIcon(img && !img.isEmpty() ? img : null, n > 0 ? '오늘 남은 일 ' + n + '개' : '');
  tray && tray.setToolTip(n > 0 ? 'Todo · 오늘 남은 일 ' + n + '개' : 'Todo');
}

function showWin() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.setToolTip('Todo');
  refreshTrayMenu();
  tray.on('click', showWin);
}
function refreshTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    update.state === 'ready' ? { label: '새 버전 ' + update.version + ' 설치하고 재시작', click: installUpdate } : null,
    { label: '열기', click: showWin },
    { label: '작업 추가  (Ctrl+Alt+T)', click: quickAdd },
    { type: 'separator' },
    { label: 'Windows 시작 시 실행', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: (m) => app.setLoginItemSettings({ openAtLogin: m.checked, args: ['--hidden'] }) },
    { type: 'separator' },
    { label: '업데이트 확인  (현재 ' + app.getVersion() + ')', enabled: app.isPackaged, click: () => { showWin(); ipcMain.emit('update-check'); } },
    { label: '종료', click: () => { quitting = true; app.quit(); } }
  ].filter(Boolean)));
}

function quickAdd() {
  showWin();
  win.webContents.executeJavaScript("(function(){var a=document.querySelector('[data-k=\"add\"]');if(a)a.focus();})()").catch(() => {});
}

app.on('second-instance', showWin);
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  createTray();
  setupUpdates();
  if (process.argv.includes('--hidden')) win.once('ready-to-show', () => win.hide());
  globalShortcut.register('CommandOrControl+Alt+T', quickAdd);
  ipcMain.on('focus', showWin);
  ipcMain.on('version', (e) => { e.returnValue = app.getVersion(); });
  ipcMain.on('devtools', () => win.webContents.toggleDevTools());
  // 작업표시줄 아이콘 배지: 오늘 남은 일 개수 (0이면 지움)
  // 창이 아직 안 보일 때(시작 직후, 트레이에 숨김) 붙인 배지는 Windows가 버리므로
  // 마지막 값을 기억해 두었다가 창이 보일 때마다 다시 붙임
  ipcMain.on('badge', (e, n, png) => { badge = { n, png }; applyBadge(); });
  win.on('show', () => { applyBadge(); setTimeout(applyBadge, 300); });
  win.on('restore', applyBadge);
});
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
