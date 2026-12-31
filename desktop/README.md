# 桌面版（Electron 便携 exe）

把根目录的 `麻将教学.html` 套进一扇没有地址栏、没有菜单的原生窗口，双击 exe 即可用，不需要装任何东西、不需要联网。

## 下载

Release 里的 `MahjongTeacher-1.0.0-portable.exe`（约 71 MB，Windows x64）：

1. 双击运行即可，是绿色便携版，不用安装、不写注册表（每次启动会解压到临时目录，首次启动约 1–2 秒）。
2. 没有代码签名，Windows SmartScreen 会提示「Windows 已保护你的电脑」——点「更多信息」→「仍要运行」。
3. 少数杀软会把未签名的 NSIS 自解压包报成可疑，加白名单即可。

## 自己构建

```powershell
cd desktop
npm install                       # 国内建议：npm i --registry=https://registry.npmmirror.com
npm run build                     # 会先把 ../麻将教学.html 同步成 app/index.html，再打包
```

国内网络下 `electron` 和 `electron-builder` 的二进制要从镜像拉，构建前设置：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
```

产物在 `dist/MahjongTeacher-1.0.0-portable.exe`。

## 结构

```
main.js                Electron 主进程：开一扇 1280×900 的窗口，loadFile app/index.html
app/index.html         构建时从 ../麻将教学.html 复制的页面（不入库）
build/icon.ico         应用图标（多尺寸 PNG 帧）
build/icon-src.png     图标原图
build/make-icon.ps1    PNG → ICO 的生成脚本
```

改页面只改根目录的 `麻将教学.html`（由 `build.mjs` 生成），桌面版下次构建会自动同步。
