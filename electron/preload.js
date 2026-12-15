const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  version: ipcRenderer.sendSync('version'),
  focus: () => ipcRenderer.send('focus'),
  devtools: () => ipcRenderer.send('devtools'),
  badge: (n, png) => ipcRenderer.send('badge', n, png),
  // 자동 업데이트: 새 버전을 다 받으면 알려 주고, 사용자가 누르면 재시작해 설치
  onUpdate: (fn) => ipcRenderer.on('update', (e, info) => fn(info)),
  checkUpdate: () => ipcRenderer.send('update-check'),
  installUpdate: () => ipcRenderer.send('update-install')
});
