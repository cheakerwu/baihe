/**
 * Preload Script - 渲染进程预加载脚本
 *
 * 【百合原版功能】
 *
 * 1. 通过 contextBridge 暴露安全的 API 给渲染进程
 * 2. 提供 webview preload 路径
 * 3. 提供各平台 API 代理
 */

import { contextBridge, ipcRenderer } from 'electron';
import * as path from 'path';

// 获取 webview preload 脚本路径
const webviewPreloadPath = path.join(__dirname, 'webview.js');

// 定义 API 接口
const api = {
  // ============ 店铺管理 ============
  store: {
    list: () => ipcRenderer.invoke('store:list'),
    create: (data: { name: string; platform: string }) =>
      ipcRenderer.invoke('store:create', data),
    delete: (storeId: string) =>
      ipcRenderer.invoke('store:delete', storeId),
    refresh: (storeId: string) =>
      ipcRenderer.invoke('store:refresh', storeId),
    refreshAll: () =>
      ipcRenderer.invoke('store:refresh-all'),
    open: (data: { storeId: string; url?: string }) =>
      ipcRenderer.invoke('open-store-window', data)
  },

  // ============ Webview 相关 ============

  /**
   * 获取 webview preload 脚本路径
   */
  getWebviewPreloadPath: () => webviewPreloadPath,

  /**
   * 【核心】获取 webview 的 Cookie
   */
  getWebviewCookies: (webviewId: number) =>
    ipcRenderer.invoke('get-webview-cookies-by-id', webviewId),

  // ============ 登录态管理 ============

  /**
   * 【核心】保存登录态
   */
  saveAuth: (storeId: string) =>
    ipcRenderer.invoke('auth:save', storeId),

  /**
   * 清除登录态
   */
  clearAuth: (storeId: string) =>
    ipcRenderer.invoke('auth:clear', storeId),

  /**
   * 获取店铺的 Cookie 字符串
   */
  getStoreCookieString: (storeId: string) =>
    ipcRenderer.invoke('get-store-cookie-string', storeId),

  // ============ 美团 API ============

  /**
   * 【百合原版】获取美团统计数据
   */
  fetchMeituanStatistics: (data: {
    storeId: string;
    shopId: string;
    dataDate: string;
  }) => ipcRenderer.invoke('fetch-mt-statistics', data),

  /**
   * 获取美团店铺信息
   */
  fetchMeituanShopInfo: (storeId: string) =>
    ipcRenderer.invoke('fetch-mt-shop-info', storeId),

  // ============ 饿了么 API ============

  /**
   * 【百合原版】获取饿了么统计数据
   */
  fetchElemeStatistics: (data: {
    storeId: string;
    shopId: string;
    token: string;
    requestBody: any;
  }) => ipcRenderer.invoke('fetch-eleme-statistics', data),

  /**
   * 【百合原版】获取饿了么评价数据
   */
  fetchElemeEvaluation: (data: {
    storeId: string;
    shopId: string;
    token: string;
    requestBody: any;
  }) => ipcRenderer.invoke('fetch-eleme-evaluation', data),

  /**
   * 获取饿了么店铺信息
   */
  fetchElemeShopInfo: (storeId: string) =>
    ipcRenderer.invoke('fetch-eleme-shop-info', storeId),

  /**
   * 【百合原版】生成饿了么签名
   */
  generateElemeSign: () =>
    ipcRenderer.invoke('generate-eleme-sign'),

  // ============ 京东 API ============

  /**
   * 【百合原版】京东 API 请求
   */
  fetchJDApi: (data: {
    storeId: string;
    url: string;
    requestData?: any;
  }) => ipcRenderer.invoke('fetch-jd-api', data),

  /**
   * 获取京东店铺信息
   */
  fetchJDShopInfo: (storeId: string) =>
    ipcRenderer.invoke('fetch-jd-shop-info', storeId),

  /**
   * 【京东专用】打开京东餐卡页面
   */
  openJDMealCard: (data: {
    storeId: string;
    url: string;
  }) => ipcRenderer.invoke('open-jd-mealcard', data),

  // ============ 通用 HTTP 代理 ============

  /**
   * 【百合原版】通用 HTTP 请求代理
   */
  fetchApi: (data: {
    storeId: string;
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
  }) => ipcRenderer.invoke('fetch-api', data),

  // ============ 统计 ============
  stats: {
    get: () => ipcRenderer.invoke('stats:get')
  }
};

// 暴露 API 到渲染进程
contextBridge.exposeInMainWorld('api', api);

// 类型定义
export type ElectronAPI = typeof api;
