const { contextBridge, ipcRenderer } = require('electron');

// 向渲染层暴露有限的 API，避免直接使用 Node 能力
contextBridge.exposeInMainWorld('electronAPI', {
  toggleAlwaysOnTop: (flag) => ipcRenderer.invoke('toggle-always-on-top', flag),
  toggleVisibility: () => ipcRenderer.invoke('toggle-visibility'),
  showMain: () => ipcRenderer.invoke('show-main'),
  updateTrayPercent: (pct, remain) => ipcRenderer.invoke('update-tray-percent', pct, remain)
});
