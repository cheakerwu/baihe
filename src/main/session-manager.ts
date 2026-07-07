/**
 * SessionManager - 核心会话管理器
 *
 * 【百合原版核心思路】
 *
 * 1. Partition 隔离：每个店铺使用独立的 Electron Session
 * 2. Cookie 自动共享：同一 partition 的窗口自动共享 Cookie
 * 3. 主进程操作：所有 Cookie 操作在主进程完成
 *
 * 【关键流程】
 *
 *   webview (partition: persist:shop-auth)
 *        │
 *        │ 用户登录
 *        ▼
 *   Cookie 自动存储到 persist:shop-auth
 *        │
 *        │ 主进程提取
 *        ▼
 *   复制到 persist:store-{id}
 *        │
 *        │ 打开店铺后台
 *        ▼
 *   新窗口 (partition: persist:store-{id})
 *   Cookie 自动生效！
 */

import { session, BrowserWindow, Session, WebContents } from 'electron';
import * as path from 'path';
import { getUserAgent, buildStealthScript } from '../shared/fingerprint';

// ============ 类型定义 ============

export type PlatformType = 'meituan' | 'meituan_flash' | 'eleme' | 'jd';

export interface PlatformConfig {
  name: string;
  loginUrl: string;
  domains: string[];  // 该平台的 Cookie 域名
}

export interface CookieData {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  expirationDate?: number;
}

// ============ 平台配置 ============

export const PLATFORM_CONFIG: Record<PlatformType, PlatformConfig> = {
  meituan: {
    name: '美团外卖',
    loginUrl: 'https://e.waimai.meituan.com/',
    domains: ['.meituan.com', 'e.waimai.meituan.com']
  },
  meituan_flash: {
    name: '美团闪购',
    loginUrl: 'https://waimaieapp.meituan.com/',
    domains: ['.meituan.com', 'waimaieapp.meituan.com']
  },
  eleme: {
    name: '饿了么',
    loginUrl: 'https://melody.shop.ele.me/',
    domains: ['.ele.me', 'melody.shop.ele.me']
  },
  jd: {
    name: '京东到家',
    loginUrl: 'https://store.jddj.com/',
    domains: ['.jddj.com', '.jd.com', 'store.jddj.com']
  }
};

// ============ 统一 User-Agent ============

// 按运行平台自适应（Windows → Win UA，macOS → Mac UA）
const REAL_USER_AGENT = getUserAgent();

// ============ SessionManager 类 ============

export class SessionManager {
  /**
   * 【核心】获取 Session
   *
   * Electron 的 Session 通过 partition 名称隔离
   * 同一个 partition 的所有窗口/webview 共享 Cookie
   */
  getSession(partition: string): Session {
    return session.fromPartition(partition);
  }

  /**
   * 【核心】生成 partition 名称
   *
   * persist: 前缀确保数据持久化
   * 每个店铺有唯一的 partition
   */
  generatePartition(storeId: string): string {
    return `persist:store-${storeId}`;
  }

  /**
   * 获取登录用的 partition
   *
   * 所有店铺共用一个登录 partition
   * 登录完成后，再复制到各自的 partition
   */
  getLoginPartition(): string {
    return 'persist:shop-auth';
  }

  /**
   * 【核心】配置 Session
   *
   * 设置 User-Agent、证书验证等
   */
  configureSession(ses: Session): void {
    // 设置真实的 User-Agent
    ses.setUserAgent(REAL_USER_AGENT);

    // 禁用证书验证（某些平台需要）
    ses.setCertificateVerifyProc((_request, callback) => {
      callback(0);
    });

    // 请求拦截器
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      // 确保有 Referer
      if (!details.requestHeaders['Referer']) {
        try {
          const url = new URL(details.url);
          details.requestHeaders['Referer'] = `${url.protocol}//${url.host}/`;
        } catch {}
      }
      callback({ cancel: false, requestHeaders: details.requestHeaders });
    });
  }

  /**
   * 【核心】获取指定 partition 的 Cookie
   *
   * 主进程可以直接访问任意 partition 的 Cookie
   * 这是百合实现多店铺管理的基础
   */
  async getCookies(partition: string): Promise<CookieData[]> {
    const ses = this.getSession(partition);
    const cookies = await ses.cookies.get({});

    return cookies.map(c => ({
      name: c.name,
      value: c.value,
      domain: c.domain || '',
      path: c.path || '/',
      secure: c.secure || false,
      httpOnly: c.httpOnly || false,
      expirationDate: c.expirationDate
    }));
  }

  /**
   * 获取 Cookie 字符串（用于 API 请求）
   */
  async getCookieString(partition: string): Promise<string> {
    const cookies = await this.getCookies(partition);
    return cookies.map(c => `${c.name}=${c.value}`).join('; ');
  }

  /**
   * 【核心】设置 Cookie
   *
   * 将 Cookie 写入指定 partition
   */
  async setCookies(partition: string, cookies: CookieData[]): Promise<void> {
    const ses = this.getSession(partition);

    for (const cookie of cookies) {
      try {
        await ses.cookies.set({
          url: `https://${cookie.domain}${cookie.path}`,
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          expirationDate: cookie.expirationDate
        });
      } catch (error) {
        console.warn(`[SessionManager] 设置 Cookie 失败: ${cookie.name}`, error);
      }
    }
  }

  /**
   * 【核心】复制 Cookie 到另一个 partition
   *
   * 百合的关键设计：
   * 1. 用户在 webview (persist:shop-auth) 中登录
   * 2. 登录完成后，Cookie 复制到店铺 partition (persist:store-xxx)
   * 3. 打开店铺后台时，使用店铺 partition，Cookie 自动生效
   */
  async copyCookies(
    sourcePartition: string,
    targetPartition: string,
    domainFilter?: string[]
  ): Promise<number> {
    const sourceCookies = await this.getCookies(sourcePartition);

    // 过滤指定域名的 Cookie
    let cookiesToCopy = sourceCookies;
    if (domainFilter && domainFilter.length > 0) {
      cookiesToCopy = sourceCookies.filter(c =>
        domainFilter.some(d => c.domain.includes(d))
      );
    }

    await this.setCookies(targetPartition, cookiesToCopy);

    console.log(`[SessionManager] 复制了 ${cookiesToCopy.length} 个 Cookie`);
    console.log(`  从: ${sourcePartition}`);
    console.log(`  到: ${targetPartition}`);

    return cookiesToCopy.length;
  }

  /**
   * 【京东专用】跨域 Cookie 复制
   *
   * 京东到家需要将 Cookie 从 store.jddj.com 复制到 trade.m.jd.com
   */
  async copyCookiesForJD(partition: string, targetUrl: string): Promise<void> {
    const ses = this.getSession(partition);
    const cookies = await ses.cookies.get({});

    const urlObj = new URL(targetUrl);
    const targetDomain = urlObj.hostname;

    for (const cookie of cookies) {
      const cookieDomain = cookie.domain;

      // 只复制京东相关的 Cookie
      if (
        cookieDomain &&
        (cookieDomain.includes('.jddj.com') ||
          cookieDomain.includes('.jd.com') ||
          cookieDomain.includes('store.jddj.com'))
      ) {
        try {
          // 构建新的域名
          const domainParts = targetDomain.split('.');
          const newDomain = domainParts.length >= 2
            ? '.' + domainParts.slice(-2).join('.')
            : targetDomain;

          await ses.cookies.set({
            name: cookie.name,
            value: cookie.value,
            url: targetUrl,
            domain: newDomain,
            path: cookie.path || '/',
            secure: cookie.secure,
            httpOnly: cookie.httpOnly
          });
        } catch (error) {
          console.warn(`[SessionManager] 京东 Cookie 复制失败: ${cookie.name}`, error);
        }
      }
    }
  }

  /**
   * 清除指定 partition 的所有数据
   */
  async clearSession(partition: string): Promise<void> {
    const ses = this.getSession(partition);

    await ses.clearStorageData({
      storages: ['cookies', 'localstorage', 'indexdb', 'websql', 'cachestorage']
    });

    // 强制删除剩余 Cookie
    const remainingCookies = await ses.cookies.get({});
    for (const cookie of remainingCookies) {
      try {
        const url = cookie.domain
          ? `https://${cookie.domain}${cookie.path}`
          : 'https://example.com';
        await ses.cookies.remove(url, cookie.name);
      } catch {}
    }

    console.log(`[SessionManager] 已清除 partition: ${partition}`);
  }

  /**
   * 获取 Session 统计信息
   */
  async getSessionStats(partition: string): Promise<{
    cookieCount: number;
    domains: string[];
  }> {
    const cookies = await this.getCookies(partition);
    const domains = [...new Set(cookies.map(c => c.domain))];

    return {
      cookieCount: cookies.length,
      domains
    };
  }

  /**
   * 【反检测】注入 stealth 脚本到 WebContents
   */
  injectStealthScript(webContents: WebContents): void {
    // 使用平台自适应指纹脚本（Windows/macOS 自动切换伪装值）
    const script = buildStealthScript();
    webContents.executeJavaScript(script).catch(() => {});
  }
}

// 导出单例
export const sessionManager = new SessionManager();
