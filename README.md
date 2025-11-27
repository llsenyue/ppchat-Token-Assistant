# PPCHAT Token 桌面查询助手（Electron）

桌面悬浮插件，用于快速查看 `https://code.ppchat.vip` / `https://his.ppchat.vip` 的 Token 配额与今日用量。支持置顶悬浮窗、托盘入口、趋势图与自动刷新。

## 功能
- 主窗口：展示名称/套餐/到期时间、剩余额度、今日已用/新增、今日次数、今日 Opus/大 Token 请求数。
- 趋势图：近 24 小时按小时统计（自动分页抓取日志，最多缓存 2 万条，10 分钟内复用缓存）。
- 悬浮窗：显示剩余额度与百分比（颜色阈值 40%/20%/10%），可拖动，双击打开主窗口。
- 托盘图标：显示剩余百分比与额度（悬停可见），托盘菜单可显示/隐藏主窗与悬浮窗。
- 单实例：重复启动会聚焦已运行实例。

## 启动
```bash
npm install
npm start
```
首填 token 后点击“保存并刷新”，会自动保存（localStorage），默认自动刷新 60s，悬浮窗 30s。可在界面调整刷新间隔。

## 打包
- Windows 打包脚本（在 Windows PowerShell）：`.\pack.ps1`
- 手动命令：`npx electron-packager . ppchat-token --platform=win32 --arch=x64 --out=dist --overwrite --icon=icon.ico`
> 如果在 WSL 打 win 包需要 wine 以运行 rcedit；推荐在 Windows 本机打包。

## 悬浮窗 / 置顶说明
- 悬浮窗支持全域拖动、双击打开主窗口。
- 已使用较高置顶级别，但 Windows 仍可能被全屏或特殊窗口覆盖；可配合 PowerToys “Always on Top” 等系统工具强化置顶。

## 日志与趋势
- 首次刷新强制拉取；之后 10 分钟内复用缓存，最多保留 2 万条。
- 若发现小时用量缺失，可点击“保存并刷新”触发强制更新。

## 注意事项
- Token 保存在本地 localStorage，默认无内置 token。
- 托盘图标静态使用 `icon.ico`（蓝底 “PP”）。
- 已知安全告警：devDependencies 未做 `npm audit fix`，如有合规要求请自行审阅并修复。

## 清理与提交
- 打包产物在 `dist/` 目录；提交前可删除整个 `dist/`。
- 如在 WSL 删除受限，可在 Windows 侧直接删除 `dist` 目录。不要将个人 token/日志等私有数据提交到仓库。
