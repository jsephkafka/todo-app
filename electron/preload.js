const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  focus: () => ipcRenderer.send('focus'),
  devtools: () => ipcRenderer.send('devtools')
});
