/**
 * 京东 API 代理
 *
 * 【百合原版功能】
 *
 * 1. 京东到家 API
 * 2. 京东餐卡特殊处理
 * 3. 跨域 Cookie 复制
 */

import { session, BrowserWindow } from 'electron';
import { sessionManager } from '../session-manager';

// User-Agent
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * 【百合原版】京东 API 请求代理
 */
export async function fetchJDApi(
  partition: string,
  url: string,
  data?: any
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cookieString = await sessionManager.getCookieString(partition);

    const headers = {
      'accept': 'application/json, text/plain, */*',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'origin': 'https://store.jddj.com',
      'referer': 'https://store.jddj.com/',
      'user-agent': USER_AGENT,
      'cookie': cookieString,
      'x-requested-with': 'XMLHttpRequest',
      'x-rp-client': 'h5_1.0.0',
      'x-referer-page': 'https://store.jddj.com/storeSeparate/storeSet',
      'dsm-platform': 'pc'
    };

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: data
    });

    const result = await response.json();
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 【百合原版】打开京东餐卡页面
 *
 * 京东餐卡页面需要特殊处理：
 * 1. 复制 Cookie 到 trade.m.jd.com
 * 2. 创建 webview 嵌入
 */
export async function openJDMealCard(
  partition: string,
  storeId: string,
  url: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const ses = session.fromPartition(partition);

    // 获取所有 Cookie
    const cookies = await ses.cookies.get({});

    // 复制 Cookie 到目标域名
    const urlObj = new URL(url);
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
            url: url,
            domain: newDomain,
            path: cookie.path || '/',
            secure: cookie.secure,
            httpOnly: cookie.httpOnly
          });
        } catch (error) {
          console.warn(`[JD API] Cookie 复制失败: ${cookie.name}`, error);
        }
      }
    }

    console.log(`[JD API] Cookie 已复制到 ${targetDomain}`);
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 【百合原版】获取京东店铺信息
 */
export async function fetchJDShopInfo(
  partition: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cookieString = await sessionManager.getCookieString(partition);

    const headers = {
      'accept': 'application/json, text/plain, */*',
      'cookie': cookieString,
      'user-agent': USER_AGENT,
      'x-requested-with': 'XMLHttpRequest'
    };

    const response = await fetch(
      'https://store.jddj.com/api/shop/info',
      {
        method: 'GET',
        headers
      }
    );

    const result = await response.json();
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 【百合原版】处理京东餐卡 webview
 *
 * 在渲染进程中拦截 window.open
 * 当检测到 mealCardConsole 时，使用 webview 嵌入
 */
export function getJDMealCardScript(): string {
  return `
    // 拦截 window.open
    const originalOpen = window.open;
    window.open = function(url, target, features) {
      if (!url) return originalOpen.call(window, url, target, features);

      const urlStr = typeof url === 'string' ? url : url.toString();
      console.log('[JD] 拦截到 window.open:', urlStr);

      // 京东餐卡页面特殊处理
      if (urlStr.includes('trade.m.jd.com/mealCardConsole') || urlStr.includes('mealCardConsole')) {
        console.log('[JD] 🎯 检测到 mealCardConsole，使用webview嵌入');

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
  `;
}
