const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

/* 页面本身是纯静态单文件，桌面壳只负责给一扇没有地址栏、没有菜单的窗 */
function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#120c07',
    autoHideMenuBar: true,
    title: '广东一百张 · 麻将教学',
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
