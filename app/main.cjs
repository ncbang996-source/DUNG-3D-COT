// Phần mềm "Dựng cột 3D": cửa sổ, kho cột, hộp thoại. Giao diện nằm ở giao_dien/ (dựng từ web/).
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, Menu, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { Kho } = require('./kho.cjs');

const GD = path.join(__dirname, 'giao_dien'), DIA_CHI = 'app://cot/';
if (process.env.DUNG_COT_DATA) app.setPath('userData', process.env.DUNG_COT_DATA);      // cho kiểm thử tự động
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
for (const s of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability']) app.commandLine.appendSwitch(s);   // không gọi mạng
app.setAppUserModelId('vn.dungcot3d.app');

const cfgFile = () => path.join(app.getPath('userData'), 'cau_hinh.json');
let cfg = {}, kho = null, win = null, dongDuoc = false, choMo = null;
const luuCfg = () => { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); };
const fileTu = (argv) => argv.slice(1).find((a) => /\.cot$/i.test(a) && fs.existsSync(a)) || null;

async function nhanTuNgoai(p) {                    // nhấn đúp file .cot trong Windows
  try { const f = await kho.nhan(p); win.webContents.send('mo-file', f); } catch (e) { dialog.showErrorBox('Không mở được file cột', e.message); }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = fileTu(argv); if (f) nhanTuNgoai(f);
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { cfg = {}; }
    kho = new Kho(process.env.DUNG_COT_KHO || cfg.thuMuc || path.join(app.getPath('documents'), 'Dung cot 3D'));
    protocol.handle('app', (req) => {
      const u = new URL(req.url), p = path.normalize(path.join(GD, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
      if (u.host !== 'cot' || !p.startsWith(GD + path.sep)) return new Response('', { status: 404 });
      return net.fetch(pathToFileURL(p).toString());
    });
    choMo = fileTu(process.argv);
    moCuaSo();
  });
  app.on('window-all-closed', () => app.quit());
}

function moCuaSo() {
  const kt = cfg.cuaSo || { width: 1400, height: 900 };
  win = new BrowserWindow({ width: kt.width, height: kt.height, minWidth: 900, minHeight: 600, show: false, title: 'Dựng cột 3D', backgroundColor: '#f4f5f7',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  if (kt.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.webContents.session.setSpellCheckerEnabled(false);
  if (process.platform !== 'darwin') win.webContents.session.setSpellCheckerLanguages([]);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(DIA_CHI)) e.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); if (i.type === 'keyDown' && i.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  win.webContents.on('render-process-gone', () => { dongDuoc = true; dialog.showErrorBox('Dựng cột 3D', 'Phần hiển thị bị dừng đột ngột. Mở lại phần mềm; các sửa đổi đã tự lưu vẫn còn.'); app.quit(); });
  win.on('close', (e) => {                       // chờ lưu xong mới đóng
    const max = win.isMaximized(); cfg.cuaSo = { ...(max ? kt : win.getBounds()), max }; luuCfg();
    if (dongDuoc) return;
    e.preventDefault(); win.webContents.send('sap-dong');
  });
  win.loadURL(DIA_CHI);
}

const H = (ten, fn) => ipcMain.handle(ten, async (e, ...a) => {
  if (!e.senderFrame || !e.senderFrame.url.startsWith(DIA_CHI)) return { loi: 'Yêu cầu không hợp lệ.' };
  try { return { kq: await fn(...a) }; } catch (err) {
    const m = { ENOENT: 'Không tìm thấy file, có thể đã bị xóa hoặc đổi tên.', EACCES: 'Không có quyền ghi vào thư mục này.', EPERM: 'File đang được phần mềm khác giữ hoặc không có quyền.', ENOSPC: 'Ổ đĩa đã đầy.' };
    return { loi: m[err.code] || err.message };
  }
});
H('ds', async () => ({ thuMuc: kho.dir, cot: await kho.ds() }));
H('mo', (f) => kho.mo(f));
H('ghi', (f, t, luc) => kho.ghi(f, t, luc));
H('tao', (ten, t) => kho.tao(ten, t));
H('doiTen', (f, ten) => kho.doiTen(f, ten));
H('nhanBan', (f) => kho.nhanBan(f));
H('xoa', (f) => shell.trashItem(kho.duong(f)));                 // vào Thùng rác, khôi phục được
H('hienThuMuc', (f) => { if (f) shell.showItemInFolder(kho.duong(f)); else { fs.mkdirSync(kho.dir, { recursive: true }); return shell.openPath(kho.dir); } });
H('nhan', async (ds) => {
  let P = ds;
  if (!P) { const r = await dialog.showOpenDialog(win, { title: 'Nhận file cột', properties: ['openFile', 'multiSelections'], filters: [{ name: 'File cột', extensions: ['cot', 'json'] }] }); if (r.canceled) return []; P = r.filePaths; }
  const out = [], loi = [];
  for (const p of P) try { out.push(await kho.nhan(p)); } catch (e) { loi.push(`${path.basename(p)}: ${e.message}`); }
  if (loi.length) dialog.showMessageBoxSync(win, { type: 'warning', title: 'Dựng cột 3D', message: 'Có file không nhận được', detail: loi.join('\n') });
  return out;
});
H('gui', async (f) => {
  const r = await dialog.showSaveDialog(win, { title: 'Lưu bản để gửi', defaultPath: path.join(app.getPath('desktop'), path.basename(f)), filters: [{ name: 'File cột', extensions: ['cot'] }] });
  if (r.canceled) return null;
  await fs.promises.copyFile(kho.duong(f), r.filePath); shell.showItemInFolder(r.filePath); return r.filePath;
});
H('chonThuMuc', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Thư mục chứa các cột', defaultPath: kho.dir, properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled) return null;
  cfg.thuMuc = r.filePaths[0]; luuCfg(); kho = new Kho(cfg.thuMuc); return kho.dir;
});
H('sanSang', () => { const f = choMo; choMo = null; if (f) nhanTuNgoai(f); return app.getVersion(); });
H('dong', () => { dongDuoc = true; win.close(); });
ipcMain.on('hoi', (e, t, chiBao) => {
  e.returnValue = dialog.showMessageBoxSync(win, { type: chiBao ? 'info' : 'question', title: 'Dựng cột 3D', message: String(t), buttons: chiBao ? ['Đóng'] : ['Đồng ý', 'Hủy'], defaultId: 0, cancelId: chiBao ? 0 : 1, noLink: true }) === 0;
});
