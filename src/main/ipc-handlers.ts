/**
 * IPC Handlers - 主进程 IPC 处理器
 *
 * 【百合原版完整功能】
 *
 * 1. 店铺管理
 * 2. 登录态管理
 * 3. 美团 API 代理
 * 4. 饿了么 API 代理
 * 5. 京东 API 代理
 * 6. 通用 HTTP 代理
 */

import { ipcMain, BrowserWindow, webContents as electronWebContents } from 'electron';
import * as path from 'path';
import { sessionManager, PlatformType, PLATFORM_CONFIG } from './session-manager';
import { storeManager } from './store-manager';
import { fetchMeituanStatistics, fetchMeituanShopInfo } from './api/meituan';
import { fetchElemeStatistics, fetchElemeEvaluation, fetchElemeShopInfo, generateElemeSign } from './api/eleme';
import { fetchJDApi, fetchJDShopInfo, openJDMealCard, getJDMealCardScript } from './api/jd';
import { getUserAgent } from '../shared/fingerprint';

// 活跃的窗口
const storeWindows: Map<string, BrowserWindow> = new Map();

// User-Agent（按运行平台自适应）
const REAL_USER_AGENT = getUserAgent();

/**
 * 注册所有 IPC 处理器
 */
export function registerIPCHandlers(): void {
  console.log('[IPC] 注册 IPC 处理器...');

  // ============ 店铺管理 ============

  ipcMain.handle('store:list', async () => {
    try {
      await storeManager.init();
      return { success: true, data: storeManager.getAllStores() };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('store:create', async (_event, data: {
    name: string;
    platform: PlatformType;
  }) => {
    try {
      await storeManager.init();
      const store = await storeManager.createStore(data.name, data.platform);
      return { success: true, data: store };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('store:delete', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const result = await storeManager.deleteStore(storeId);
      return { success: result };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('store:refresh', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const store = await storeManager.refreshStoreStatus(storeId);
      return { success: true, data: store };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('store:refresh-all', async () => {
    try {
      await storeManager.init();
      const stores = await storeManager.refreshAllStoresStatus();
      return { success: true, data: stores };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 登录态管理 ============

  /**
   * 【百合原版】获取 webview 的 Cookie
   */
  ipcMain.handle('get-webview-cookies-by-id', async (_event, webviewId: number) => {
    try {
      console.log('[IPC] 获取 webview Cookie, ID:', webviewId);

      const allWebContents = electronWebContents.getAllWebContents();
      const targetWebContents = allWebContents.find((wc) => wc.id === webviewId);

      if (!targetWebContents) {
        return { success: false, error: '未找到对应的 webview' };
      }

      const ses = targetWebContents.session;
      const cookies = await ses.cookies.get({});
      const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');

      return {
        success: true,
        cookieString,
        cookies,
        count: cookies.length
      };
    } catch (error: any) {
      console.error('[IPC] 获取 Cookie 失败:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * 保存登录态
   */
  ipcMain.handle('auth:save', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const result = await storeManager.saveStoreAuth(storeId);
      return { success: result };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 清除登录态
   */
  ipcMain.handle('auth:clear', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const result = await storeManager.clearStoreAuth(storeId);
      return { success: result };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 获取店铺 Cookie 字符串
   */
  ipcMain.handle('get-store-cookie-string', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const cookieString = await storeManager.getStoreCookieString(storeId);
      return { success: true, data: cookieString };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 店铺后台窗口 ============

  /**
   * 【百合原版】打开店铺后台窗口
   */
  ipcMain.handle('open-store-window', async (_event, data: {
    storeId: string;
    url?: string;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      if (store.status !== 'active') {
        return { success: false, error: '店铺未登录，请先登录' };
      }

      // 如果已有窗口，先关闭
      if (storeWindows.has(store.id)) {
        const existingWindow = storeWindows.get(store.id);
        if (existingWindow && !existingWindow.isDestroyed()) {
          existingWindow.close();
        }
      }

      const config = PLATFORM_CONFIG[store.platform];
      const targetUrl = data.url || config.loginUrl;

      // 创建窗口
      const window = new BrowserWindow({
        width: 1400,
        height: 1000,
        title: `${store.name} - ${config.name}`,
        webPreferences: {
          partition: store.partition,
          preload: path.join(__dirname, '../preload/store.js'),
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: false,
          devTools: true
        }
      });

      // 注入反检测脚本
      window.webContents.on('did-finish-load', () => {
        sessionManager.injectStealthScript(window.webContents);

        // 京东餐卡特殊处理
        if (store.platform === 'jd') {
          window.webContents.executeJavaScript(getJDMealCardScript());
        }
      });

      // 加载页面
      window.loadURL(targetUrl);

      // 记录窗口
      storeWindows.set(store.id, window);

      window.on('closed', () => {
        storeWindows.delete(store.id);
      });

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 【京东专用】打开京东餐卡页面
   */
  ipcMain.handle('open-jd-mealcard', async (_event, data: {
    storeId: string;
    url: string;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store || store.platform !== 'jd') {
        return { success: false, error: '店铺不存在或不是京东店铺' };
      }

      // 复制 Cookie
      await openJDMealCard(store.partition, store.id, data.url);

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 美团 API 代理 ============

  /**
   * 【百合原版】获取美团统计数据
   */
  ipcMain.handle('fetch-mt-statistics', async (_event, data: {
    storeId: string;
    shopId: string;
    dataDate: string;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      const result = await fetchMeituanStatistics(
        store.partition,
        data.shopId,
        data.dataDate
      );

      return result;
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 获取美团店铺信息
   */
  ipcMain.handle('fetch-mt-shop-info', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchMeituanShopInfo(store.partition);
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 饿了么 API 代理 ============

  /**
   * 【百合原版】获取饿了么统计数据
   */
  ipcMain.handle('fetch-eleme-statistics', async (_event, data: {
    storeId: string;
    shopId: string;
    token: string;
    requestBody: any;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchElemeStatistics(
        store.partition,
        data.shopId,
        data.token,
        data.requestBody
      );
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 【百合原版】获取饿了么评价数据
   */
  ipcMain.handle('fetch-eleme-evaluation', async (_event, data: {
    storeId: string;
    shopId: string;
    token: string;
    requestBody: any;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchElemeEvaluation(
        store.partition,
        data.shopId,
        data.token,
        data.requestBody
      );
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 获取饿了么店铺信息
   */
  ipcMain.handle('fetch-eleme-shop-info', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchElemeShopInfo(store.partition);
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 【百合原版】生成饿了么签名
   */
  ipcMain.handle('generate-eleme-sign', async () => {
    try {
      return await generateElemeSign();
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 京东 API 代理 ============

  /**
   * 【百合原版】京东 API 请求
   */
  ipcMain.handle('fetch-jd-api', async (_event, data: {
    storeId: string;
    url: string;
    requestData?: any;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchJDApi(store.partition, data.url, data.requestData);
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * 获取京东店铺信息
   */
  ipcMain.handle('fetch-jd-shop-info', async (_event, storeId: string) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      return await fetchJDShopInfo(store.partition);
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 通用 HTTP 代理 ============

  /**
   * 【百合原版】通用 HTTP 请求代理
   */
  ipcMain.handle('fetch-api', async (_event, data: {
    storeId: string;
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
  }) => {
    try {
      await storeManager.init();
      const store = storeManager.getStore(data.storeId);

      if (!store) {
        return { success: false, error: '店铺不存在' };
      }

      const cookieString = await sessionManager.getCookieString(store.partition);

      const headers: Record<string, string> = {
        'User-Agent': REAL_USER_AGENT,
        'Cookie': cookieString,
        ...data.headers
      };

      const fetchOptions: RequestInit = {
        method: data.method || 'GET',
        headers
      };

      if (data.body && (data.method === 'POST' || data.method === 'PUT' || data.method === 'PATCH')) {
        fetchOptions.body = typeof data.body === 'string' ? data.body : JSON.stringify(data.body);
      }

      const response = await fetch(data.url, fetchOptions);

      const contentType = response.headers.get('content-type');
      let responseData;

      if (contentType && contentType.includes('application/json')) {
        responseData = await response.json();
      } else {
        responseData = await response.text();
      }

      return {
        success: true,
        status: response.status,
        statusText: response.statusText,
        data: responseData,
        headers: Object.fromEntries(response.headers.entries())
      };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // ============ 统计 ============

  ipcMain.handle('stats:get', async () => {
    try {
      await storeManager.init();
      return { success: true, data: storeManager.getStats() };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  console.log('[IPC] IPC 处理器注册完成');
}

/**
 * 清理所有窗口
 */
export function cleanupWindows(): void {
  storeWindows.forEach((window) => {
    if (!window.isDestroyed()) {
      window.close();
    }
  });
  storeWindows.clear();
}
