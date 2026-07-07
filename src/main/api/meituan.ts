/**
 * 美团 API 代理
 *
 * 【百合原版功能】
 *
 * 1. 美团统计 API（多接口聚合）
 * 2. 美团评价 API
 * 3. 美团推广 API
 */

import { sessionManager } from '../session-manager';

// User-Agent
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0';

// 美团 API 基础配置
const MT_BASE_QUERY = 'ignoreSetRouterProxy=true&yodaReady=h5&csecplatform=4&csecversion=4.2.0';
const MT_TIMEOUT = 15000;

/**
 * 从 Cookie 中提取值
 */
function getCookieValue(cookie: string, key: string): string {
  const pairs = cookie.split(';');
  for (const pair of pairs) {
    const [k, v] = pair.split('=');
    if (k.trim() === key) return v.trim();
  }
  return '';
}

/**
 * 【百合原版】获取美团统计数据
 *
 * 聚合多个接口的数据：
 * 1. 经营总览
 * 2. 流量转化
 * 3. 营销数据
 * 4. 服务数据
 * 5. 评价分数
 * 6. 门店评分
 * 7. 推广数据
 */
export async function fetchMeituanStatistics(
  partition: string,
  shopId: string,
  dataDate: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cookie = await sessionManager.getCookieString(partition);
    const acctId = getCookieValue(cookie, 'acctId');
    const token = getCookieValue(cookie, 'token');

    if (!token || !acctId) {
      return { success: false, error: 'cookie中未找到token或acctId' };
    }

    // POST 请求头
    const postHeaders = {
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6',
      'connection': 'keep-alive',
      'content-type': 'application/x-www-form-urlencoded',
      'origin': 'https://waimaieapp.meituan.com',
      'referer': 'https://waimaieapp.meituan.com/igate/bizdata/home',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'user-agent': USER_AGENT,
      'sec-ch-ua': '"Not(A:Brand";v="8", "Chromium";v="144", "Microsoft Edge";v="144"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'cookie': cookie
    };

    // GET 请求头
    const getHeaders = {
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6',
      'connection': 'keep-alive',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'user-agent': USER_AGENT,
      'sec-ch-ua': '"Not(A:Brand";v="8", "Chromium";v="144", "Microsoft Edge";v="144"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'cookie': cookie
    };

    // POST 表单请求
    const postForm = async (url: string, body: string) => {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), MT_TIMEOUT);
      try {
        const resp = await fetch(url + '?' + MT_BASE_QUERY, {
          method: 'POST',
          headers: { ...postHeaders },
          body,
          signal: controller.signal
        });
        clearTimeout(tid);
        const text = await resp.text();
        try {
          return JSON.parse(text);
        } catch {
          return { code: -1, message: '响应非JSON, status=' + resp.status };
        }
      } finally {
        clearTimeout(tid);
      }
    };

    // POST FormData 请求
    const postFormData = async (url: string, formData: FormData) => {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), MT_TIMEOUT);
      try {
        const { 'content-type': _, ...headersWithoutCt } = postHeaders;
        const resp = await fetch(url + '?' + MT_BASE_QUERY, {
          method: 'POST',
          headers: headersWithoutCt,
          body: formData,
          signal: controller.signal
        });
        clearTimeout(tid);
        const text = await resp.text();
        try {
          return JSON.parse(text);
        } catch {
          return { code: -1, message: '响应非JSON, status=' + resp.status };
        }
      } finally {
        clearTimeout(tid);
      }
    };

    // GET 请求
    const doGet = async (url: string, params: string) => {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), MT_TIMEOUT);
      try {
        const resp = await fetch(url + '?' + params + '&' + MT_BASE_QUERY, {
          method: 'GET',
          headers: { ...getHeaders },
          signal: controller.signal
        });
        clearTimeout(tid);
        const text = await resp.text();
        try {
          return JSON.parse(text);
        } catch {
          return { code: -1, message: '响应非JSON, status=' + resp.status };
        }
      } finally {
        clearTimeout(tid);
      }
    };

    const resultData: any = {};

    // 1. 经营总览
    {
      const url = 'https://waimaieapp.meituan.com/gw/bizdata/renew/business/overview/panel';
      const formData = new FormData();
      formData.append('token', token);
      formData.append('wmPoiId', shopId);
      formData.append('acctId', acctId);
      formData.append('appType', '3');
      formData.append('durationType', '1');
      formData.append('beginDate', dataDate);
      formData.append('endDate', dataDate);
      formData.append('bizLineType', '0');
      formData.append('compareType', '0');
      formData.append('circleType', '0');
      formData.append('poiType', '3');
      formData.append('bizSceneType', 'better');
      formData.append('scene', 'biz');
      formData.append('sourcePage', 'overview');
      const json = await postFormData(url, formData);
      if (json.code !== 0) return { success: false, error: '经营总览接口返回code=' + json.code };
      resultData.businessOverview = json.data;
    }

    // 2. 流量转化
    {
      const url = 'https://waimaieapp.meituan.com/gw/bizdata/renew/overview/history/flow/convert';
      const body = 'token=' + token + '&wmPoiId=' + shopId + '&acctId=' + acctId + '&appType=3&bizSceneType=better&bizLineType=0&durationType=1&beginDate=' + dataDate + '&endDate=' + dataDate + '&scene=biz&poiType=3';
      const json = await postForm(url, body);
      if (json.code !== 0) return { success: false, error: '流量转化接口返回code=' + json.code };
      resultData.flowConvert = json.data;
    }

    // 3. 营销数据
    {
      const url = 'https://waimaieapp.meituan.com/gw/bizdata/renew/overview/history/marketing/panel';
      const body = 'token=' + token + '&wmPoiId=' + shopId + '&acctId=' + acctId + '&appType=3&bizSceneType=better&durationType=1&beginDate=' + dataDate + '&endDate=' + dataDate + '&scene=biz&poiType=3';
      const json = await postForm(url, body);
      if (json.code !== 0) return { success: false, error: '营销数据接口返回code=' + json.code };
      resultData.marketing = json.data;
    }

    // 4. 服务数据
    {
      const url = 'https://waimaieapp.meituan.com/gw/bizdata/renew/overview/history/service/panel';
      const body = 'token=' + token + '&wmPoiId=' + shopId + '&acctId=' + acctId + '&appType=3&bizSceneType=better&durationType=1&beginDate=' + dataDate + '&endDate=' + dataDate + '&scene=biz&poiType=3';
      const json = await postForm(url, body);
      if (json.code !== 0) return { success: false, error: '服务数据接口返回code=' + json.code };
      resultData.service = json.data;
    }

    // 5. 评价分数
    {
      const url = 'https://waimaieapp.meituan.com/gw/customer/comment/scores/detail';
      const body = 'acctId=' + acctId + '&wmPoiId=' + shopId + '&token=' + token + '&appType=3';
      const json = await postForm(url, body);
      if (json.code !== 0) return { success: false, error: '评价分数接口返回code=' + json.code };
      resultData.commentScores = json.data;
    }

    // 6. 门店评分
    {
      const url = 'https://waimaieapp.meituan.com/gw/customer/comment/poi/scores';
      const params = 'acctId=' + acctId + '&wmPoiId=' + shopId + '&token=' + token + '&appType=3';
      const json = await doGet(url, params);
      if (json.code !== 0) return { success: false, error: '门店评分接口返回code=' + json.code };
      if (json.data) {
        resultData.poiScores = {
          poiScoreNew: json.data.poiScoreNew,
          qualityScore: json.data.qualityScore,
          serviceScore: json.data.serviceScore
        };
      }
    }

    // 7. 推广数据
    {
      const url = 'https://waimaieapp.meituan.com/ad/v4/general/management/summary';
      const params = 'acctId=' + acctId + '&wmPoiId=' + shopId + '&token=' + token + '&platform=0&date=1&platformType=3&pageFlag=jyfx';
      const json = await doGet(url, params);
      if (json.code !== 0) return { success: false, error: '推广数据接口返回code=' + json.code };
      if (json.data && json.data.selfTotal) {
        resultData.promotionData = json.data.selfTotal;
      }
    }

    return { success: true, data: resultData };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * 获取美团店铺信息
 */
export async function fetchMeituanShopInfo(
  partition: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cookie = await sessionManager.getCookieString(partition);

    const headers = {
      'Accept': 'application/json, text/plain, */*',
      'Referer': 'https://waimaie.meituan.com/new_fe/business_gw',
      'User-Agent': USER_AGENT,
      'Cookie': cookie
    };

    const response = await fetch('https://waimaie.meituan.com/api/shop/info', {
      method: 'GET',
      headers
    });

    const result = await response.json();
    return { success: true, data: result };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
