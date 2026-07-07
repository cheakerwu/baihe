/**
 * Store Window Preload 脚本
 *
 * 【百合原版功能】
 *
 * 1. 注入反检测脚本
 * 2. 创建京东餐卡 webview
 * 3. 拦截 window.open
 * 4. 美团团购特殊处理
 */

import { injectStealth } from './stealth';

console.log('[Store Preload] ========== Store Preload 脚本开始执行 ==========');

// ============ 1. 注入反检测脚本 ============

try {
  injectStealth();
  console.log('[Store Preload] 反指纹注入完成');
} catch (error) {
  console.error('[Store Preload] 反指纹注入失败:', error);
}

// ============ 2. 创建京东餐卡 webview ============

/**
 * 【百合原版】创建京东餐卡 webview
 *
 * 京东餐卡页面需要特殊处理：
 * 1. 使用 webview 嵌入
 * 2. 保持 partition 一致
 */
function createMealCardWebview(url: string, partition?: string) {
  console.log('[Store Preload] 创建mealCard webview:', url, 'partition:', partition);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => createMealCardWebview(url, partition));
    return;
  }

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
      console.log('[Store Preload] webview partition已设置:', partition);
    }

    webview.allowpopups = 'true';
    document.body.appendChild(webview);
    console.log('[Store Preload] webview已创建并添加到页面');
  }

  webview.src = url;
  console.log('[Store Preload] webview src已设置:', url);
}

console.log('[Store Preload] createMealCardWebview 函数已定义');

// ============ 3. 拦截 window.open ============

const originalOpen = window.open;

window.open = function(url?: string | URL, target?: string, features?: string) {
  if (!url) return originalOpen.call(window, url, target, features);

  const urlStr = typeof url === 'string' ? url : url.toString();
  console.log('[Store Preload] 拦截到 window.open:', urlStr);

  // 【核心】京东餐卡页面特殊处理
  if (urlStr.includes('trade.m.jd.com/mealCardConsole') || urlStr.includes('mealCardConsole')) {
    console.log('[Store Preload] 🎯 检测到 mealCardConsole，使用webview嵌入');
    return null;
  }

  return originalOpen.call(window, url, target, features);
};

console.log('[Store Preload] window.open拦截已设置');

// ============ 4. 美团团购特殊处理 ============

/**
 * 【百合原版】美团团购页面特殊处理
 *
 * 检测 ecom.meituan.com 页面：
 * 1. 监听 hash 变化
 * 2. 记录 localStorage 信息
 * 3. 处理页面导航
 */
if (window.location.href.includes('ecom.meituan.com')) {
  console.log('[Store Preload] 检测到美团团购页面');

  window.addEventListener('load', () => {
    console.log('[Store Preload] 美团团购页面加载完成');

    try {
      const localStorageKeys = Object.keys(localStorage);
      console.log('[Store Preload] localStorage keys:', localStorageKeys);
      console.log('[Store Preload] document.cookie:', document.cookie);
    } catch (error) {
      console.error('[Store Preload] 读取localStorage失败:', error);
    }

    // 监听 hash 变化
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function(...args) {
      originalPushState.apply(this, args);
      console.log('[Store Preload] hash变化 (pushState):', window.location.hash);
    };

    history.replaceState = function(...args) {
      originalReplaceState.apply(this, args);
      console.log('[Store Preload] hash变化 (replaceState):', window.location.hash);
    };

    window.addEventListener('hashchange', () => {
      console.log('[Store Preload] hash变化事件:', window.location.hash);
    });
  });
}

// ============ 5. 暴露函数到 window 对象 ============

(window as any).createMealCardWebview = createMealCardWebview;
console.log('[Store Preload] createMealCardWebview 已暴露到window对象');

console.log('[Store Preload] ========== 执行完成 ==========');
