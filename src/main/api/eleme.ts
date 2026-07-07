/**
 * 饿了么 API 代理
 *
 * 【百合原版功能】
 *
 * 1. 饿了么统计 API
 * 2. 饿了么评价 API
 * 3. 饿了么签名生成
 */

import { sessionManager } from '../session-manager';

// User-Agent
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * 【百合原版】获取饿了么统计数据
 */
export async function fetchElemeStatistics(
  partition: string,
  shopId: string,
  token: string,
  requestBody: any
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const headers = {
      'accept': '*/*',
      'accept-language': 'zh-CN',
      'content-type': 'application/json',
      'origin': 'https://melody-stats-next.ele.me',
      'priority': 'u=1, i',
      'referer': 'https://melody-stats-next.ele.me/new/',
      'sec-ch-ua': '"Not:A-Brand";v="99", "Chromium";v="142"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'cross-site',
      'sec-fetch-storage-access': 'active',
      'token': `${token}=${shopId}`,
      'user-agent': USER_AGENT
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(
        'https://melody-stats-next.ele.me/api/statistics',
        {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
          signal: controller.signal
        }
      );
      clearTimeout(timeoutId);
      const result = await response.json();
      return { success: true, data: result };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 【百合原版】获取饿了么评价数据
 */
export async function fetchElemeEvaluation(
  partition: string,
  shopId: string,
  token: string,
  requestBody: any
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const headers = {
      'accept': '*/*',
      'accept-language': 'zh-CN',
      'content-type': 'application/json',
      'origin': 'https://melody-stats-next.ele.me',
      'priority': 'u=1, i',
      'referer': 'https://melody-stats-next.ele.me/new/',
      'sec-ch-ua': '"Not_A Brand";v="99", "Chromium";v="142"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'cross-site',
      'sec-fetch-storage-access': 'active',
      'token': `${token}=${shopId}`,
      'user-agent': USER_AGENT
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(
        'https://melody-stats-next.ele.me/api/evaluation',
        {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
          signal: controller.signal
        }
      );
      clearTimeout(timeoutId);
      const result = await response.json();
      return { success: true, data: result };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 【百合原版】获取饿了么店铺信息
 */
export async function fetchElemeShopInfo(
  partition: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cookie = await sessionManager.getCookieString(partition);

    const headers = {
      'accept': 'application/json, text/plain, */*',
      'cookie': cookie,
      'user-agent': USER_AGENT
    };

    const response = await fetch(
      'https://melody.shop.ele.me/api/shop/info',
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
 * 【百合原版】生成饿了么签名
 *
 * 注意：实际的签名生成需要专门的子进程
 * 这里提供接口框架，具体实现需要根据饿了么的签名算法
 */
export async function generateElemeSign(): Promise<{
  success: boolean;
  bx_et?: string;
  error?: string;
}> {
  try {
    // TODO: 实际实现需要调用签名子进程
    // const result = await getSignFromProcess();
    // if (result.success && result.bx_et) {
    //   return { success: true, bx_et: result.bx_et };
    // }

    console.warn('[Eleme API] 签名生成未实现');
    return { success: false, error: '签名生成未实现' };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
