/**
 * 平台自适应指纹模块
 *
 * 【目的】
 * 让反检测伪装值随运行平台自动切换：
 * - Windows 上呈现 Windows 指纹
 * - macOS 上呈现 macOS 指纹
 *
 * 这样避免「Mac 机器伪装成 Win32 + NVIDIA」这种自相矛盾的指纹被风控识别。
 *
 * 【使用】
 * - 主进程 / preload 都可 import（本文件零 electron 依赖，纯数据 + 字符串）
 * - 默认按 process.platform 判断，也可显式传入平台
 */

export type OSPlatform = 'win' | 'mac';

export interface Fingerprint {
  userAgent: string;
  platform: string;        // navigator.platform
  vendor: string;          // navigator.vendor
  webglVendor: string;     // WebGL UNMASKED_VENDOR_WEBGL (37445)
  webglRenderer: string;   // WebGL UNMASKED_RENDERER_WEBGL (37446)
  hardwareConcurrency: number;
  deviceMemory: number;
  timezoneOffset: number;  // getTimezoneOffset() 返回值，-480 = UTC+8
}

/**
 * 将 Node 的 process.platform 归一化为本模块的平台标识
 */
export function resolvePlatform(nodePlatform: string = process.platform): OSPlatform {
  return nodePlatform === 'darwin' ? 'mac' : 'win';
}

/**
 * 各平台的指纹配置
 *
 * 说明：
 * - vendor 在 Chrome 内核下统一是 'Google Inc.'（Mac/Win 一致）
 * - timezoneOffset 统一 -480（中国区 UTC+8），与地域相关而非系统相关，故不随平台切换
 */
const FINGERPRINTS: Record<OSPlatform, Fingerprint> = {
  win: {
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    platform: 'Win32',
    vendor: 'Google Inc.',
    webglVendor: 'Google Inc. (NVIDIA)',
    webglRenderer:
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    timezoneOffset: -480
  },
  mac: {
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    platform: 'MacIntel',
    vendor: 'Google Inc.',
    webglVendor: 'Google Inc. (Apple)',
    webglRenderer:
      'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    timezoneOffset: -480
  }
};

/**
 * 获取当前（或指定）平台的完整指纹配置
 */
export function getFingerprint(platform?: OSPlatform): Fingerprint {
  return FINGERPRINTS[platform || resolvePlatform()];
}

/**
 * 获取当前（或指定）平台的 User-Agent
 */
export function getUserAgent(platform?: OSPlatform): string {
  return getFingerprint(platform).userAgent;
}

/**
 * 生成可注入到页面的反检测脚本
 *
 * 【与 preload/stealth.ts 的关系】
 * - 本函数供主进程 webContents.executeJavaScript 注入到「主世界」
 *   （contextIsolation: true 时，preload 里改 navigator 不影响页面主世界，
 *    真正对页面生效的是 executeJavaScript 这一份）
 * - 所有平台相关的值都从指纹配置注入，随平台自动切换
 */
export function buildStealthScript(platform?: OSPlatform): string {
  const fp = getFingerprint(platform);

  // 用 JSON.stringify 安全地把值嵌入脚本，避免引号/转义问题
  return `
    (function() {
      // 1. 隐藏 webdriver 标志
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined, configurable: true });
      try { delete navigator.webdriver; } catch (e) {}

      // 2. 语言
      Object.defineProperty(navigator, 'languages', { get: () => ['zh-CN', 'zh', 'en-US', 'en'], configurable: true });
      Object.defineProperty(navigator, 'language', { get: () => 'zh-CN', configurable: true });

      // 3. 硬件信息
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => ${fp.hardwareConcurrency}, configurable: true });
      Object.defineProperty(navigator, 'deviceMemory', { get: () => ${fp.deviceMemory}, configurable: true });

      // 4. 平台信息（随运行平台自适应）
      Object.defineProperty(navigator, 'platform', { get: () => ${JSON.stringify(fp.platform)}, configurable: true });
      Object.defineProperty(navigator, 'vendor', { get: () => ${JSON.stringify(fp.vendor)}, configurable: true });

      // 5. Chrome 对象
      if (!window.chrome) {
        window.chrome = {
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
          csi: () => ({ startE: Date.now(), onloadT: Date.now(), pageT: Date.now(), tran: 15 })
        };
      }

      // 6. 插件
      const pluginData = [
        { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
        { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
        { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' }
      ];
      Object.defineProperty(navigator, 'plugins', {
        get: () => {
          const arr = pluginData.map(p => ({ ...p, length: 1 }));
          arr.length = pluginData.length;
          arr.refresh = () => {};
          arr.item = (i) => arr[i];
          arr.namedItem = (name) => arr.find(p => p.name === name);
          return arr;
        },
        configurable: true
      });

      // 7. WebGL 渲染器（随运行平台自适应）
      try {
        const webglVendor = ${JSON.stringify(fp.webglVendor)};
        const webglRenderer = ${JSON.stringify(fp.webglRenderer)};
        const getParameter = WebGLRenderingContext.prototype.getParameter;
        WebGLRenderingContext.prototype.getParameter = function(parameter) {
          if (parameter === 37445) return webglVendor;
          if (parameter === 37446) return webglRenderer;
          return getParameter.apply(this, [parameter]);
        };
        if (window.WebGL2RenderingContext) {
          const getParameter2 = WebGL2RenderingContext.prototype.getParameter;
          WebGL2RenderingContext.prototype.getParameter = function(parameter) {
            if (parameter === 37445) return webglVendor;
            if (parameter === 37446) return webglRenderer;
            return getParameter2.apply(this, [parameter]);
          };
        }
      } catch (e) {}

      // 8. 时区
      try { Date.prototype.getTimezoneOffset = function() { return ${fp.timezoneOffset}; }; } catch (e) {}

      // 9. 电池信息
      try {
        Object.defineProperty(navigator, 'getBattery', {
          get: () => () => Promise.resolve({ charging: true, chargingTime: 0, dischargingTime: Infinity, level: 1 }),
          configurable: true
        });
      } catch (e) {}

      // 10. 连接信息
      try {
        Object.defineProperty(navigator, 'connection', {
          get: () => ({ effectiveType: '4g', rtt: 50, downlink: 10, saveData: false }),
          configurable: true
        });
      } catch (e) {}

      console.log('[Stealth] ✅ 反检测脚本注入完成 (platform=${platform || resolvePlatform()})');
    })();
  `;
}
