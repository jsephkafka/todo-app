const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  focus: () => ipcRenderer.send('focus'),
  devtools: () => ipcRenderer.send('devtools'),
  badge: (n, png) => ipcRenderer.send('badge', n, png)
});
