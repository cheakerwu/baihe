/**
 * Webview Preload 脚本
 *
 * 【百合原版功能】
 *
 * 1. 检测 localStorage/sessionStorage 可用性
 * 2. 写入非无痕模式标记
 * 3. 拦截 window.open
 * 4. 创建京东餐卡 webview
 * 5. 暴露 Cookie 获取函数
 * 6. 完整的反检测注入
 */

import { getFingerprint } from '../shared/fingerprint';

(() => {
  const win = window as any;

  // 平台自适应指纹（Windows/macOS 自动切换伪装值）
  const fp = getFingerprint();

  // ============ 1. 存储可用性检测 ============

  console.log('[Webview Preload] ========== 开始执行 ==========');

  // 检测 localStorage
  try {
    const testKey = '__webview_storage_test__';
    const testValue = 'test_' + Date.now();
    win.localStorage.setItem(testKey, testValue);
    const readValue = win.localStorage.getItem(testKey);
    win.localStorage.removeItem(testKey);

    if (readValue === testValue) {
      console.log('[Webview Preload] ✅ localStorage 完全可用');
    } else {
      console.error('[Webview Preload] ❌ localStorage 读写不一致');
    }
  } catch (e) {
    console.error('[Webview Preload] ❌ localStorage 不可用:', e);
  }

  // ============ 2. 写入非无痕模式标记 ============

  try {
    win.localStorage.setItem('__not_incognito__', 'true');
    win.localStorage.setItem('__has_local_storage__', 'true');
    win.localStorage.setItem('session_persistence', 'enabled');
    console.log('[Webview Preload] ✅ 已写入多个非无痕标记');
  } catch (e) {
    console.error('[Webview Preload] ❌ 无法写入非无痕标记:', e);
  }

  // 检测 sessionStorage
  try {
    const testKey = '__session_test__';
    sessionStorage.setItem(testKey, 'test');
    sessionStorage.removeItem(testKey);
    console.log('[Webview Preload] sessionStorage 可用');
    sessionStorage.setItem('__not_incognito_session__', 'true');
  } catch (e) {
    console.error('[Webview Preload] sessionStorage 不可用:', e);
  }

  // 检测 IndexedDB
  try {
    const testRequest = indexedDB.open('__webview_idb_test__', 1);
    testRequest.onupgradeneeded = () => {
      const db = testRequest.result;
      if (db) {
        db.createObjectStore('test');
        console.log('[Webview Preload] ✅ IndexedDB 可用');
        db.close();
      }
    };
    testRequest.onsuccess = () => {
      const db = testRequest.result;
      if (db) {
        db.close();
      }
    };
    testRequest.onerror = () => {
      console.error('[Webview Preload] ❌ IndexedDB 不可用');
    };
  } catch (e) {
    console.error('[Webview Preload] IndexedDB 测试失败:', e);
  }

  // ============ 3. 拦截 window.open ============

  const originalOpen = win.open;

  /**
   * 创建京东餐卡 webview
   *
   * 【百合原版】京东餐卡页面需要特殊处理
   * 使用 webview 嵌入而不是打开新窗口
   */
  function createMealCardIframe(url: string, partition?: string) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => createMealCardIframe(url, partition));
      return;
    }

    console.log('[Webview Preload] 创建mealCard webview:', url, 'partition:', partition);

    let webview = document.getElementById('mealcard-webview') as any;

    if (!webview) {
      webview = document.createElement('webview');
      webview.id = 'mealcard-webview';
      webview.style.cssText = `
        position: fixed !important;
        top: 0 !important;
        left: 200px !important;
        right: 0 !important;
        bottom: 0 !important;
        width: auto !important;
        height: auto !important;
        border: none !important;
        z-index: 99999 !important;
        background: white !important;
      `.replace(/\s+/g, ' ');

      if (partition) {
        webview.partition = partition;
        console.log('[Webview Preload] webview partition已设置:', partition);
      }

      webview.allowpopups = 'true';
      document.body.appendChild(webview);
      console.log('[Webview Preload] webview已创建并添加到页面');
    }

    webview.src = url;
    console.log('[Webview Preload] webview src已设置:', url);
  }

  // 拦截 window.open
  win.open = function(url: string | URL, target?: string, features?: string) {
    const urlStr = typeof url === 'string' ? url : url.toString();
    console.log('[Webview Preload] 拦截到 window.open:', urlStr);

    // 【核心】京东餐卡页面特殊处理
    if (urlStr.includes('trade.m.jd.com/mealCardConsole') || urlStr.includes('mealCardConsole')) {
      console.log('[Webview Preload] 🎯 检测到 mealCardConsole，使用webview嵌入');
      createMealCardIframe(urlStr);
      return null;
    }

    return originalOpen.call(win, url, target, features);
  };

  // 暴露函数到 window 对象
  win.__createMealCardIframe = createMealCardIframe;

  // ============ 4. Cookie 获取函数 ============

  try {
    // 暴露 Cookie 获取函数（供渲染进程使用）
    const getAllCookies = async () => {
      try {
        // 通过 IPC 获取 Cookie
        if (win.electronAPI) {
          return await win.electronAPI.getCookies();
        }
        return {};
      } catch (error) {
        console.error('[Webview] 获取 cookie 失败:', error);
        return {};
      }
    };

    const getCookieString = async () => {
      const cookieDict = await getAllCookies();
      return Object.entries(cookieDict)
        .map(([key, value]) => `${key}=${value}`)
        .join('; ');
    };

    win.__getAllCookies = getAllCookies;
    win.__getCookieString = getCookieString;

    // 清理 Node.js 相关对象（安全考虑）
    delete win.electron;
    delete win.module;
    delete win.process;
    delete win.__dirname;
    delete win.__filename;
    delete win.global;
    delete win.Buffer;
  } catch (err) {
    console.error('[Webview Preload] Cookie 函数暴露失败:', err);
  }

  // ============ 5. 反检测注入 ============

  try {
    // 5.1 隐藏 webdriver 标志
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
      configurable: true
    });

    // 5.2 设置语言
    Object.defineProperty(navigator, 'languages', {
      get: () => ['zh-CN', 'zh', 'en-US', 'en'],
      configurable: true
    });
    Object.defineProperty(navigator, 'language', {
      get: () => 'zh-CN',
      configurable: true
    });

    // 5.3 设置硬件信息
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      get: () => fp.hardwareConcurrency,
      configurable: true
    });
    Object.defineProperty(navigator, 'deviceMemory', {
      get: () => fp.deviceMemory,
      configurable: true
    });

    // 5.3.1 平台信息（随运行平台自适应）
    Object.defineProperty(navigator, 'platform', {
      get: () => fp.platform,
      configurable: true
    });
    Object.defineProperty(navigator, 'vendor', {
      get: () => fp.vendor,
      configurable: true
    });

    // 5.4 模拟插件
    const pluginData = [
      {
        name: 'Chrome PDF Plugin',
        description: 'Portable Document Format',
        filename: 'internal-pdf-viewer'
      },
      {
        name: 'Chrome PDF Viewer',
        description: 'Portable Document Format',
        filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai'
      },
      {
        name: 'Native Client',
        description: 'Native Client Executable',
        filename: 'internal-nacl-plugin'
      }
    ];

    const makePluginArray = () => {
      const arr = pluginData.map((p) => ({
        ...p,
        length: 1,
        description: p.description || ''
      })) as any;
      arr.length = pluginData.length;
      arr.refresh = () => {};
      arr.item = (i: number) => arr[i];
      arr.namedItem = (name: string) => arr.find((p: any) => p.name === name);
      return arr;
    };

    Object.defineProperty(navigator, 'plugins', {
      get: () => makePluginArray(),
      configurable: true
    });

    // 5.5 模拟 MimeType
    const makeMimeTypeArray = () => {
      const mimeTypes = [
        { type: 'application/pdf', suffixes: 'pdf', description: 'Portable Document Format', enabledPlugin: pluginData[0] },
        { type: 'text/pdf', suffixes: 'pdf', description: 'Portable Document Format', enabledPlugin: pluginData[1] }
      ] as any;
      const arr = mimeTypes;
      arr.length = mimeTypes.length;
      arr.item = (i: number) => arr[i];
      arr.namedItem = (type: string) => arr.find((m: any) => m.type === type);
      return arr;
    };

    Object.defineProperty(navigator, 'mimeTypes', {
      get: () => makeMimeTypeArray(),
      configurable: true
    });

    // 5.6 模拟 Chrome 对象
    if (!win.chrome) {
      win.chrome = {
        app: {
          isInstalled: false,
          InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
          RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }
        },
        runtime: {
          OnInstalledReason: { CHROME_UPDATE: 'chrome_update', INSTALL: 'install', UPDATE: 'update' },
          OnRestartRequiredReason: { APP_UPDATE: 'app_update', OS_UPDATE: 'os_update', PERIODIC: 'periodic' },
          PlatformOs: { MAC: 'mac', WIN: 'win', ANDROID: 'android', CROS: 'cros', LINUX: 'linux', OPENBSD: 'openbsd' },
          connect: () => {},
          sendMessage: () => {}
        },
        loadTimes: () => ({
          getLoadTime: () => Date.now() / 1000,
          getStartLoadTime: () => Date.now() / 1000,
          commitLoadTime: () => Date.now() / 1000,
          finishDocumentLoadTime: () => Date.now() / 1000,
          finishLoadTime: () => Date.now() / 1000,
          firstPaintAfterLoadTime: () => 0,
          requestTime: () => Date.now() / 1000,
          startLoadTime: () => Date.now() / 1000,
          wasFetchedViaSpdy: () => false,
          wasNpnNegotiated: () => false,
          npnNegotiatedProtocol: () => '',
          wasAlternateProtocolAvailable: () => false,
          connectionInfo: () => 'unknown'
        }),
        csi: () => ({
          startE: Date.now(),
          onloadT: Date.now(),
          pageT: Date.now(),
          tran: 15
        })
      };
    }

    // 5.7 修改 WebGL 渲染器
    try {
      const getParameter = WebGLRenderingContext.prototype.getParameter;
      WebGLRenderingContext.prototype.getParameter = function(parameter) {
        if (parameter === 37445) return fp.webglVendor;
        if (parameter === 37446) return fp.webglRenderer;
        return getParameter.apply(this, [parameter]);
      };
    } catch {}

    try {
      const getParameter2 = (win as any).WebGL2RenderingContext?.prototype?.getParameter;
      if (getParameter2) {
        (win as any).WebGL2RenderingContext.prototype.getParameter = function(parameter: number) {
          if (parameter === 37445) return fp.webglVendor;
          if (parameter === 37446) return fp.webglRenderer;
          return getParameter2.apply(this, [parameter]);
        };
      }
    } catch {}

    // 5.8 修改 permissions API
    const originalQuery = win.navigator.permissions.query;
    win.navigator.permissions.query = (parameters: any) => {
      if (parameters.name === 'notifications') {
        return Promise.resolve({ state: 'denied' });
      }
      return originalQuery.call(win.navigator.permissions, parameters);
    };

    // 5.9 模拟网络连接
    try {
      const connection = {
        effectiveType: '4g',
        rtt: 50,
        downlink: 10,
        saveData: false,
        addEventListener: () => {},
        removeEventListener: () => {}
      };
      Object.defineProperty(navigator, 'connection', {
        get: () => connection,
        configurable: true
      });
    } catch {}

    // 5.10 模拟电池 API
    try {
      Object.defineProperty(navigator, 'getBattery', {
        get: () => () => Promise.resolve({
          charging: true,
          chargingTime: 0,
          dischargingTime: Infinity,
          level: 1,
          addEventListener: () => {},
          removeEventListener: () => {}
        }),
        configurable: true
      });
    } catch {}

    // 5.11 模拟 external 对象
    try {
      Object.defineProperty(win, 'external', {
        get: () => ({
          AddSearchProvider: () => {},
          IsSearchProviderInstalled: () => 0
        }),
        configurable: true
      });
    } catch {}

    // 5.12 修改屏幕信息
    try {
      const originalScreen = win.screen;
      Object.defineProperty(win, 'screen', {
        get: () => ({
          ...originalScreen,
          availWidth: originalScreen?.width || 1920,
          availHeight: (originalScreen?.height || 1080) - 40,
          colorDepth: 24,
          pixelDepth: 24
        }),
        configurable: true
      });
    } catch {}

    // 5.13 修改 Function.toString
    try {
      const originalToString = Function.prototype.toString;
      Function.prototype.toString = function() {
        if (this === Function.prototype.toString) {
          return 'function toString() { [native code] }';
        }
        return originalToString.apply(this, []);
      };
    } catch {}

    console.log('[Webview Preload] ✅ 反检测注入完成');
  } catch (err) {
    console.error('[Webview Preload] 反检测注入失败:', err);
  }

  console.log('[Webview Preload] ========== 执行完成 ==========');
})();
