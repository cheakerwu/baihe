/**
 * Stealth 模块 - 反检测注入
 *
 * 【百合原版功能】
 *
 * 完整的浏览器指纹伪装，包括：
 * 1. navigator 属性修改
 * 2. Chrome 对象模拟
 * 3. 插件/MimeType 模拟
 * 4. WebGL 渲染器修改
 * 5. 屏幕信息修改
 * 6. 电池/网络 API 模拟
 * 7. 时区修改
 * 8. Function.toString 修改
 */

import { getFingerprint } from '../shared/fingerprint';

export function injectStealth() {
  const win = window as any;

  // 平台自适应指纹（Windows/macOS 自动切换伪装值）
  const fp = getFingerprint();

  console.log('[Stealth] ========== 开始注入反检测脚本 ==========');

  // ============ 1. localStorage 检测 ============

  try {
    const testKey = '__localStorage_available__';
    const testValue = Date.now().toString();
    win.localStorage.setItem(testKey, testValue);
    const readValue = win.localStorage.getItem(testKey);
    win.localStorage.removeItem(testKey);

    if (readValue === testValue) {
      console.log('[Stealth] ✅ localStorage 完全可用');
    } else {
      console.error('[Stealth] ❌ localStorage 读写不一致');
    }
  } catch (e) {
    console.error('[Stealth] ❌ localStorage 不可用:', e);

    try {
      Object.defineProperty(win, 'localStorage', {
        value: win.localStorage,
        writable: false,
        configurable: false
      });
      console.log('[Stealth] 尝试重新定义 localStorage');
    } catch (e2) {
      console.error('[Stealth] 重新定义失败:', e2);
    }
  }

  // 写入非无痕标记
  try {
    win.localStorage.setItem('__not_incognito__', 'true');
  } catch (e) {
    console.error('[Stealth] 无法写入非无痕标记:', e);
  }

  // ============ 2. navigator 属性修改 ============

  // 2.1 隐藏 webdriver 标志
  Object.defineProperty(navigator, 'webdriver', {
    get: () => undefined,
    configurable: true
  });

  // 2.2 设置语言
  Object.defineProperty(navigator, 'languages', {
    get: () => ['zh-CN', 'zh', 'en-US', 'en'],
    configurable: true
  });
  Object.defineProperty(navigator, 'language', {
    get: () => 'zh-CN',
    configurable: true
  });

  // 2.3 设置硬件信息
  Object.defineProperty(navigator, 'hardwareConcurrency', {
    get: () => fp.hardwareConcurrency,
    configurable: true
  });
  Object.defineProperty(navigator, 'deviceMemory', {
    get: () => fp.deviceMemory,
    configurable: true
  });

  // 2.4 设置平台信息（随运行平台自适应）
  Object.defineProperty(navigator, 'platform', {
    get: () => fp.platform,
    configurable: true
  });
  Object.defineProperty(navigator, 'vendor', {
    get: () => fp.vendor,
    configurable: true
  });
  Object.defineProperty(navigator, 'product', {
    get: () => 'Gecko',
    configurable: true
  });
  Object.defineProperty(navigator, 'productSub', {
    get: () => '20030107',
    configurable: true
  });
  Object.defineProperty(navigator, 'vendorSub', {
    get: () => '',
    configurable: true
  });

  // 2.5 设置其他属性
  Object.defineProperty(navigator, 'cookieEnabled', {
    get: () => true,
    configurable: true
  });
  Object.defineProperty(navigator, 'doNotTrack', {
    get: () => null,
    configurable: true
  });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    get: () => 0,
    configurable: true
  });

  // ============ 3. Chrome 对象模拟 ============

  if (!win.chrome) {
    const mockChrome = {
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

    Object.defineProperty(win, 'chrome', {
      writable: false,
      enumerable: true,
      configurable: false,
      value: mockChrome
    });
  }

  // ============ 4. 插件模拟 ============

  const pluginData = [
    { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
    { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
    { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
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

  // ============ 5. MimeType 模拟 ============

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

  // ============ 6. WebGL 渲染器修改 ============

  try {
    const getParameter = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function(parameter) {
      if (parameter === 37445) return fp.webglVendor;
      if (parameter === 37446) return fp.webglRenderer;
      return getParameter.apply(this, [parameter]);
    };
  } catch {}

  try {
    const getParameter2 = win.WebGL2RenderingContext?.prototype?.getParameter;
    if (getParameter2) {
      win.WebGL2RenderingContext.prototype.getParameter = function(parameter: number) {
        if (parameter === 37445) return fp.webglVendor;
        if (parameter === 37446) return fp.webglRenderer;
        return getParameter2.apply(this, [parameter]);
      };
    }
  } catch {}

  // ============ 7. 屏幕信息修改 ============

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

  // ============ 8. Permissions API 修改 ============

  try {
    const originalQuery = win.navigator.permissions.query;
    win.navigator.permissions.query = (parameters: any) => {
      if (parameters.name === 'notifications') {
        return Promise.resolve({ state: 'denied' });
      }
      return originalQuery(parameters);
    };
  } catch {}

  // ============ 9. 网络连接模拟 ============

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

  // ============ 10. 电池 API 模拟 ============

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

  // ============ 11. external 对象模拟 ============

  try {
    Object.defineProperty(win, 'external', {
      get: () => ({
        AddSearchProvider: () => {},
        IsSearchProviderInstalled: () => 0
      }),
      configurable: true
    });
  } catch {}

  // ============ 12. 时区修改 ============

  try {
    Date.prototype.getTimezoneOffset = function() {
      return fp.timezoneOffset; // UTC+8
    };
  } catch {}

  // ============ 13. 屏幕方向模拟 ============

  try {
    if (!win.screen.orientation) {
      Object.defineProperty(win.screen, 'orientation', {
        get: () => ({
          type: 'landscape-primary',
          angle: 0,
          lock: () => {},
          unlock: () => {}
        }),
        configurable: true
      });
    }
  } catch {}

  // ============ 14. Function.toString 修改 ============

  try {
    const originalToString = Function.prototype.toString;
    Function.prototype.toString = function() {
      if (this === Function.prototype.toString) {
        return 'function toString() { [native code] }';
      }
      return originalToString.apply(this, []);
    };
  } catch {}

  // ============ 15. Canvas 指纹修改 ============

  try {
    const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function(type) {
      const context = this.getContext('2d');
      if (context && type === 'image/png') {
        const imageData = context.getImageData(0, 0, this.width, this.height);
        // 添加微小的随机噪点
        for (let i = 0; i < imageData.data.length; i += 4) {
          if (Math.random() < 0.001) {
            imageData.data[i] = Math.min(255, imageData.data[i] + 1);
          }
        }
        context.putImageData(imageData, 0, 0);
      }
      return originalToDataURL.apply(this, [type]);
    };
  } catch {}

  // ============ 16. AudioContext 修改 ============

  try {
    const audioContext = new (win.AudioContext || win.webkitAudioContext)();
    const originalCreateAnalyser = audioContext.constructor.prototype.createAnalyser;
    if (originalCreateAnalyser) {
      audioContext.constructor.prototype.createAnalyser = function() {
        const analyser = originalCreateAnalyser.apply(this, []);
        const originalFftSize = Object.getOwnPropertyDescriptor(analyser, 'fftSize');
        if (originalFftSize) {
          Object.defineProperty(analyser, 'fftSize', {
            get: () => 2048,
            ...originalFftSize
          });
        }
        return analyser;
      };
    }
  } catch {}

  // ============ 17. 清理检测痕迹 ============

  try {
    delete (navigator as any).webdriver;
    delete win.chrome?.runtime?.onMessage;
    delete win.chrome?.runtime?.onConnect;

    const originalDefineProperty = Object.defineProperty;
    (Object as any).defineProperty = function(obj: any, prop: string, descriptor: any) {
      if (obj === navigator && prop === 'webdriver') {
        return originalDefineProperty.call(this, obj, prop, {
          get: () => undefined,
          configurable: true
        });
      }
      return originalDefineProperty.call(this, obj, prop, descriptor);
    };
  } catch {}

  // ============ 18. 存储可用性测试 ============

  try {
    const testKey = '__storage_test__';
    localStorage.setItem(testKey, '1');
    localStorage.removeItem(testKey);
    console.log('[Stealth] ✅ localStorage 可写');
  } catch (e) {
    console.error('[Stealth] ❌ localStorage 不可写:', e);
  }

  try {
    const testKey = '__session_test__';
    sessionStorage.setItem(testKey, '1');
    sessionStorage.removeItem(testKey);
    console.log('[Stealth] ✅ sessionStorage 可写');
  } catch (e) {
    console.error('[Stealth] ❌ sessionStorage 不可写:', e);
  }

  // ============ 19. Storage 原型修改 ============

  try {
    const originalGetItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key: string) {
      return originalGetItem.call(this, key);
    };

    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key: string, value: string) {
      try {
        return originalSetItem.call(this, key, value);
      } catch (e) {
        console.warn('[Stealth] localStorage.setItem 失败:', key, e);
        throw e;
      }
    };
  } catch (e) {
    console.warn('[Stealth] Storage 原型修改失败:', e);
  }

  console.log('[Stealth] ✅ 反指纹注入完成');
}
