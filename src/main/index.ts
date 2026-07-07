/**
 * 主进程入口
 *
 * 【百合原版核心架构】
 *
 * 1. 主窗口使用 webviewTag: true 启用 webview 支持
 * 2. 所有 Cookie 操作在主进程完成
 * 3. 通过 IPC 与渲染进程通信
 * 4. webview preload 脚本注入
 */

import { app, BrowserWindow, ipcMain, session } from 'electron';
import * as path from 'path';
import { registerIPCHandlers, cleanupWindows } from './ipc-handlers';
import { storeManager } from './store-manager';
import { sessionManager } from './session-manager';
import { getUserAgent } from '../shared/fingerprint';
import { setupAppMenu } from './menu';

let mainWindow: BrowserWindow | null = null;

/**
 * 创建主窗口
 *
 * 【百合原版关键配置】
 * - webviewTag: true  启用 <webview> 标签支持
 * - nodeIntegration: true  主窗口可以使用 Node.js
 * - contextIsolation: false  关闭上下文隔离（便于使用 require）
 */
function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    show: false,
    title: '多店铺登录态管理器',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      // 【百合原版】启用 webview 标签
      webviewTag: true,
      // 主窗口可以使用 Node
      nodeIntegration: true,
      contextIsolation: false,
      // 禁用 web 安全策略
      webSecurity: false,
      // 开发环境启用 DevTools
      devTools: true
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  // 【百合原版】监听 webview 创建事件
  setupWebviewListener();

  // 开发环境加载开发服务器
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * 【百合原版核心】监听 webview 创建事件
 *
 * 这是百合实现多店铺管理的核心机制：
 * 1. 监听所有 WebContents 创建事件
 * 2. 识别 webview 类型的 WebContents
 * 3. 对 webview 进行配置（User-Agent、反检测等）
 * 4. 处理 webview 中的新窗口请求，确保 partition 一致
 * 5. 注入 webview preload 脚本
 */
function setupWebviewListener(): void {
  // 获取 webview preload 脚本路径
  const webviewPreloadPath = path.join(__dirname, '../preload/webview.js');

  app.on('web-contents-created', (_event, contents) => {
    const contentType = contents.getType();
    console.log('[Main] 创建 WebContents, 类型:', contentType, 'URL:', contents.getURL());

    if (contentType === 'webview') {
      console.log('[Main] ✅ 检测到 webview');

      // 设置 User-Agent（按运行平台自适应）
      contents.setUserAgent(getUserAgent());

      // 【百合原版】为 webview 设置 preload 脚本
      // 注意：preload 脚本需要在 webview 创建时通过 webPreferences 设置
      // 这里我们通过 executeJavaScript 注入关键功能
      contents.on('dom-ready', () => {
        // 注入反检测脚本
        sessionManager.injectStealthScript(contents);

        // 注入存储可用性检测和非无痕标记
        contents.executeJavaScript(`
          // 写入非无痕模式标记
          try {
            localStorage.setItem('__not_incognito__', 'true');
            localStorage.setItem('__has_local_storage__', 'true');
            localStorage.setItem('session_persistence', 'enabled');
            sessionStorage.setItem('__not_incognito_session__', 'true');
            console.log('[Injected] ✅ 已写入非无痕标记');
          } catch (e) {
            console.error('[Injected] ❌ 写入标记失败:', e);
          }

          // 拦截 window.open（京东餐卡处理）
          const originalOpen = window.open;
          window.open = function(url, target, features) {
            if (!url) return originalOpen.call(window, url, target, features);
            const urlStr = typeof url === 'string' ? url : url.toString();
            console.log('[Injected] 拦截到 window.open:', urlStr);

            if (urlStr.includes('trade.m.jd.com/mealCardConsole') || urlStr.includes('mealCardConsole')) {
              console.log('[Injected] 🎯 检测到 mealCardConsole，使用webview嵌入');

              // 创建 webview
              let webview = document.getElementById('mealcard-webview');
              if (!webview) {
                webview = document.createElement('webview');
                webview.id = 'mealcard-webview';
                webview.style.cssText = 'position:fixed!important;top:0!important;left:200px!important;right:0!important;bottom:0!important;width:auto!important;height:auto!important;border:none!important;z-index:99999!important;background:white!important;';
                webview.allowpopups = 'true';
                document.body.appendChild(webview);
              }
              webview.src = urlStr;
              return null;
            }

            return originalOpen.call(window, url, target, features);
          };
          console.log('[Injected] ✅ window.open 拦截已设置');
        `);
      });

      // 【核心】处理 webview 中的新窗口请求
      contents.setWindowOpenHandler((details) => {
        const url = details.url;
        console.log('[Main] ========== Webview 请求打开新窗口 ==========');
        console.log('[Main] URL:', url);
        console.log('[Main] ======================================');

        // 获取父 webview 的 partition
        const parentPartition = (contents.session as any).partition || '';
        console.log('[Main] 父 webview partition:', parentPartition);

        // 【核心】允许打开新窗口，使用相同的 partition
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            webPreferences: {
              partition: parentPartition,  // 保持 partition 一致
              nodeIntegration: false,
              contextIsolation: true,
              webSecurity: false
            }
          }
        };
      });

      // 监听新窗口创建事件
      contents.on('did-create-window', (window, details) => {
        console.log('[Main] 新窗口已创建:', details.url);

        // 注入反检测脚本到新窗口
        window.webContents.on('dom-ready', () => {
          sessionManager.injectStealthScript(window.webContents);
        });
      });
    }
  });
}

/**
 * 应用初始化
 */
async function initApp(): Promise<void> {
  // 设置应用菜单（macOS 必需，提供复制粘贴/退出等快捷键）
  setupAppMenu();

  // 初始化店铺管理器
  await storeManager.init();

  // 注册 IPC 处理器
  registerIPCHandlers();

  // 创建主窗口
  createMainWindow();
}

// 应用就绪
app.whenReady().then(initApp);

// 所有窗口关闭
app.on('window-all-closed', () => {
  cleanupWindows();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 激活
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

// 退出前清理
app.on('before-quit', () => {
  cleanupWindows();
});
