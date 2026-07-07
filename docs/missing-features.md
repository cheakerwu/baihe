# V2 未实现的百合核心技术

## 已实现 ✅

| 技术 | 说明 |
|------|------|
| Webview + Partition | 核心架构 |
| 主进程 Cookie 操作 | session.cookies |
| Cookie 复制 | 跨 partition |
| 反检测基础 | webdriver、Chrome 对象 |
| IPC 通信 | get-webview-cookies-by-id |
| 窗口 Partition 共享 | 新窗口继承父 partition |

## 未实现 ❌

### 1. **Webview Preload 脚本**（重要）

百合有专门的 `webview.js` preload 脚本，注入到 webview 中：

```javascript
// 百合的 webview preload 功能：
// 1. 检测 localStorage/sessionStorage 可用性
// 2. 写入非无痕模式标记
// 3. 拦截 window.open
// 4. 创建京东餐卡 webview
// 5. 暴露 Cookie 获取函数
// 6. 完整的反检测注入
```

**V2 缺失**：没有专门的 webview preload 脚本

---

### 2. **京东餐卡 Webview 嵌入**（重要）

百合专门处理京东的 `mealCardConsole` 页面：

```javascript
// 拦截 window.open
window.open = function(url) {
  if (url.includes('mealCardConsole')) {
    // 创建 webview 嵌入，而不是打开新窗口
    createMealCardWebview(url, partition);
    return null;
  }
};
```

**V2 缺失**：没有京东餐卡的特殊处理

---

### 3. **美团团购特殊处理**（重要）

百合对美团团购页面有特殊处理：

```javascript
// 检测 ecom.meituan.com
if (window.location.href.includes('ecom.meituan.com')) {
  // 监听 hash 变化
  // 设置 localStorage
  // 处理 IM iframe
}
```

**V2 缺失**：没有美团团购的特殊逻辑

---

### 4. **饿了么签名生成**（重要）

百合有专门的 `eleme-sign.js` 子进程：

```javascript
// 子进程生成签名
const elemeSignProcess = child_process.fork('eleme-sign.js');

// 通过 IPC 获取签名
ipcMain.handle('generate-eleme-sign', async () => {
  const result = await getSignFromProcess();
  return result.bx_et;
});
```

**V2 缺失**：没有饿了么签名生成

---

### 5. **美团签名 (mtgsig)**

百合集成了 `mtgsig-4.1.1.js` 用于美团 API 签名：

```javascript
// 美团 API 请求需要签名
const mtgsig = require('./mtgsig-4.1.1.js');
```

**V2 缺失**：没有美团签名

---

### 6. **完整的 API 代理**

百合有针对各平台的专用 API 代理：

```javascript
// 美团统计 API
ipcMain.handle('fetch-mt-statistics', async (_event, data) => {
  // 复杂的多接口聚合
  // - 经营总览
  // - 流量转化
  // - 营销数据
  // - 服务数据
  // - 评价分数
  // - 门店评分
  // - 推广数据
});

// 饿了么统计 API
ipcMain.handle('fetch-eleme-statistics', async (_event, data) => {
  // 饿了么特有的 API
});

// 京东 API
ipcMain.handle('fetch-jd-api', async (_event, url, cookie, data) => {
  // 京东特有的 API
});
```

**V2 缺失**：只有通用的 fetch-api，没有平台专用 API

---

### 7. **IM iframe 处理**

百合处理饿了么的即时通讯 iframe：

```javascript
// 首页显示 IM，其他页面隐藏
function toggleIm() {
  const im = document.getElementById('J-imframe');
  if (im) {
    im.style.display = isHomePage() ? '' : 'none';
  }
}
```

**V2 缺失**：没有 IM 处理

---

### 8. **证书处理**

百合有自定义证书：

```javascript
const CERT_PATH = getResourcePath('rootCA.crt');
// 忽略证书错误
app.commandLine.appendSwitch('ignore-certificate-errors');
```

**V2 缺失**：没有证书管理

---

### 9. **localStorage/SessionStorage 标记**

百合写入多个标记防止被识别为无痕模式：

```javascript
localStorage.setItem('__not_incognito__', 'true');
localStorage.setItem('__has_local_storage__', 'true');
localStorage.setItem('session_persistence', 'enabled');
sessionStorage.setItem('__not_incognito_session__', 'true');
```

**V2 缺失**：没有无痕模式标记

---

### 10. **IndexedDB 检测**

百合测试 IndexedDB 可用性：

```javascript
const testRequest = indexedDB.open('__webview_idb_test__', 1);
testRequest.onupgradeneeded = () => {
  const db = testRequest.result;
  db.createObjectStore('test');
};
```

**V2 缺失**：没有 IndexedDB 检测

---

## 实现优先级

### P0（必须实现）

1. **Webview Preload 脚本** - 核心功能
2. **无痕模式标记** - 防止检测
3. **localStorage 检测** - 确保存储可用

### P1（重要）

4. **京东餐卡 Webview** - 京东平台必需
5. **美团团购处理** - 美团平台必需
6. **平台专用 API** - 数据采集必需

### P2（可选）

7. **饿了么签名** - 饿了么平台
8. **美团签名** - 美团平台
9. **IM iframe 处理** - 用户体验
10. **证书管理** - 特殊环境

---

## 快速补充方案

### 1. 创建 Webview Preload

```typescript
// src/preload/webview.ts
import { contextBridge, ipcRenderer } from 'electron';

// 无痕模式标记
localStorage.setItem('__not_incognito__', 'true');
localStorage.setItem('__has_local_storage__', 'true');

// 拦截 window.open
const originalOpen = window.open;
window.open = function(url, ...args) {
  if (typeof url === 'string' && url.includes('mealCardConsole')) {
    // 创建 webview 嵌入
    return null;
  }
  return originalOpen.call(window, url, ...args);
};

// 暴露 Cookie 获取函数
contextBridge.exposeInMainWorld('__electronAPI', {
  getCookies: () => ipcRenderer.invoke('get-webview-cookies')
});
```

### 2. 配置 webview 使用 preload

```vue
<webview
  :src="loginUrl"
  :partition="partition"
  :preload="webviewPreloadPath"
  allowpopups
></webview>
```
