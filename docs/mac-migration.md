# Mac 迁移说明

## 结论

**可以迁移。** Electron 天生跨平台，核心的登录态管理架构（Session/Partition、Cookie、IPC、webview）在 macOS 上与 Windows 完全一致。本次改造解决了两类平台相关问题：

1. **指纹穿帮** —— 反检测伪装值原本写死为 Windows，Mac 上运行会矛盾
2. **Mac 平台习惯** —— 缺应用菜单会导致复制粘贴/退出等快捷键失效

---

## 本次改动清单

### 1. 平台自适应指纹（核心）

新增 `src/shared/fingerprint.ts`：按 `process.platform` 自动切换伪装值。

| 指纹项 | Windows | macOS |
|--------|---------|-------|
| User-Agent | `Windows NT 10.0` | `Macintosh; Intel Mac OS X 10_15_7` |
| `navigator.platform` | `Win32` | `MacIntel` |
| WebGL Vendor | `Google Inc. (NVIDIA)` | `Google Inc. (Apple)` |
| WebGL Renderer | `NVIDIA GeForce RTX 3060 ... D3D11` | `ANGLE Metal Renderer: Apple M1` |
| `navigator.vendor` | `Google Inc.`（两端一致） | `Google Inc.` |
| 时区偏移 | `-480`（UTC+8，地域相关，不随平台变） | `-480` |

改用共享指纹的文件：
- `src/main/session-manager.ts` —— UA + `injectStealthScript`（现调用 `buildStealthScript()`）
- `src/main/ipc-handlers.ts` —— 代理请求的 UA
- `src/main/index.ts` —— webview 的 `setUserAgent`
- `src/preload/stealth.ts` —— platform / vendor / WebGL / 时区 / 硬件
- `src/preload/webview.ts` —— 同上，并补齐了原先缺失的 platform / vendor 伪装

> 关键点：Mac 上机器伪装成「Win32 + NVIDIA」比不伪装更可疑，因为风控会校验 UA / platform / WebGL 三者是否自洽。现在三者随平台一致。

### 2. Mac 平台习惯适配

新增 `src/main/menu.ts`，在 `initApp()` 中 `setupAppMenu()` 调用：
- macOS 首个「应用名」菜单：关于 / 隐藏 / 退出（Cmd+Q）
- 编辑菜单：撤销/重做/剪切/复制/粘贴/全选 —— **Mac 上这些快捷键依赖菜单 role 才生效**
- 窗口菜单：最小化 / 缩放 / 置顶

已有的正确处理（无需改）：
- `window-all-closed` 中 `process.platform !== 'darwin'` 才 quit（Mac 关窗不退出）✅
- `activate` 事件重建窗口（Mac 点 Dock 图标）✅

### 3. 构建配置修正

- `tsconfig.main.json`：`rootDir` 改为 `src`，`outDir` 改为 `dist`，include 增加 `src/shared/**`
- 输出结构：`dist/main/*`、`dist/preload/*`、`dist/shared/*`（与 package.json 的 `main` 及相对 preload 路径对齐）
- 顺带修复了迁移前就存在的 4 处类型错误（`WebContents` 用作值、`session.partition` 类型、Cookie 可选字段、`delete navigator.webdriver`）

验证：`tsc` 零错误，`vite build` 成功。

---

## 尚未做的（Mac 打包）

本次未包含 `electron-builder` 的 mac 打包配置。若要出 `.dmg` / `.app`，需补 `package.json` 的 `build.mac`：

```jsonc
"build": {
  "appId": "com.yourcompany.store-manager",
  "mac": {
    "target": ["dmg", "zip"],
    "category": "public.app-category.business",
    "icon": "build/icon.icns",
    "hardenedRuntime": true,           // 公证必需
    "entitlements": "build/entitlements.mac.plist",
    "entitlementsInherit": "build/entitlements.mac.plist"
  },
  "dmg": { "title": "多店铺登录态管理器" }
}
```

注意事项：
1. **需在 macOS 上构建** —— 签名、公证（notarization）、生成 `.icns` 都依赖 macOS 工具链。Windows 上只能出未签名的包。
2. **签名与公证** —— 未签名的 `.app` 在用户 Mac 上会被 Gatekeeper 拦截。正式分发需 Apple Developer 账号（$99/年）做 codesign + notarize。
3. **图标** —— 需准备 `.icns`（Mac）与 `.ico`（Win）两套。
4. **架构** —— Apple Silicon（arm64）与 Intel（x64）建议出 universal 包，或分别构建。

---

## 平台差异速查

| 项目 | Windows | macOS | 是否已处理 |
|------|---------|-------|-----------|
| Session/Partition/Cookie | ✅ | ✅ | 架构天然跨平台 |
| 数据目录 | `%APPDATA%` | `~/Library/Application Support` | `app.getPath` 自动 |
| 路径分隔符 | `\` | `/` | `path.join` 自动 |
| 反检测指纹 | Win 指纹 | Mac 指纹 | ✅ 本次改造 |
| 应用菜单/快捷键 | 默认可用 | 需显式菜单 | ✅ 本次改造 |
| 关窗行为 | 退出 | 保留在 Dock | ✅ 原有代码正确 |
| 打包 | electron-builder win | electron-builder mac | ⚠️ 待补配置 |
