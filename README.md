# 多店铺登录态管理器 V2

基于百合原版架构实现的多店铺登录态管理器。

## 与 V1 的核心区别

| 特性 | V1 (错误实现) | V2 (正确实现) |
|------|--------------|--------------|
| 登录方式 | 独立窗口登录 | `<webview>` 内嵌登录 |
| Cookie 传递 | 手动 IPC 传递 | Partition 自动共享 |
| Cookie 操作 | 渲染进程操作 | 主进程操作 |
| 反检测 | 简单实现 | 完整 stealth 注入 |

## 核心技术架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        渲染进程 (Vue 3)                         │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐  │
│   │                  <webview> 标签                          │  │
│   │   partition="persist:shop-auth"                          │  │
│   │                                                          │  │
│   │   ┌─────────────────────────────────────────────────┐   │  │
│   │   │              平台登录页面                         │   │  │
│   │   │   (美团/饿了么/京东)                              │   │  │
│   │   │                                                  │   │  │
│   │   │   用户登录 → Cookie 自动存储到 partition         │   │  │
│   │   └─────────────────────────────────────────────────┘   │  │
│   └─────────────────────────────────────────────────────────┘  │
│                              │                                  │
│                              │ IPC: get-webview-cookies-by-id  │
│                              ▼                                  │
├─────────────────────────────────────────────────────────────────┤
│                        主进程 (Electron)                        │
│                                                                 │
│   ┌─────────────────────────────────────────────────────────┐  │
│   │              session.fromPartition(partition)            │  │
│   │                                                          │  │
│   │   // 主进程直接访问 Cookie                              │  │
│   │   const cookies = await ses.cookies.get({});            │  │
│   └─────────────────────────────────────────────────────────┘  │
│                              │                                  │
│                              │ Cookie 复制                      │
│                              ▼                                  │
│   ┌─────────────────────────────────────────────────────────┐  │
│   │              persist:store-{id}                          │  │
│   │   // 店铺独立的 partition                               │  │
│   │   // 打开后台时 Cookie 自动生效                         │  │
│   └─────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## 核心实现要点

### 1. Webview + Partition（最核心）

```vue
<!-- 登录页面使用 webview -->
<webview
  :src="loginUrl"
  partition="persist:shop-auth"
  allowpopups
></webview>
```

### 2. 主进程访问 Cookie

```typescript
// 通过 webview ID 获取 Cookie
ipcMain.handle('get-webview-cookies-by-id', async (_event, webviewId) => {
  const allWebContents = WebContents.getAllWebContents();
  const target = allWebContents.find(wc => wc.id === webviewId);

  const cookies = await target.session.cookies.get({});
  return { cookies, count: cookies.length };
});
```

### 3. Cookie 复制到店铺 Partition

```typescript
// 保存登录态：从登录 partition 复制到店铺 partition
async saveStoreAuth(storeId: string) {
  const loginPartition = 'persist:shop-auth';
  const storePartition = `persist:store-${storeId}`;

  // 复制 Cookie
  await sessionManager.copyCookies(loginPartition, storePartition);
}
```

### 4. 打开店铺后台（Cookie 自动生效）

```typescript
// 使用店铺的 partition 创建窗口
const window = new BrowserWindow({
  webPreferences: {
    partition: store.partition  // Cookie 自动生效！
  }
});

window.loadURL('https://store.example.com');
```

### 5. 反检测脚本注入

```typescript
// 注入到 webview
contents.on('dom-ready', () => {
  contents.executeJavaScript(`
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined
    });
    // ... 更多反检测代码
  `);
});
```

## 项目结构

```
store-manager-v2/
├── src/
│   ├── main/                        # 主进程
│   │   ├── index.ts                 # 入口 + webview 监听
│   │   ├── session-manager.ts       # Session/Cookie 管理
│   │   ├── store-manager.ts         # 店铺数据管理
│   │   └── ipc-handlers.ts          # IPC 处理器
│   ├── preload/
│   │   └── index.ts                 # contextBridge API
│   └── renderer/
│       ├── components/
│       │   ├── StoreList.vue        # 店铺列表
│       │   └── AuthPage.vue         # 登录页面 (webview)
│       ├── stores/
│       │   └── store.ts             # Pinia 状态
│       ├── router/
│       │   └── index.ts             # 路由
│       ├── App.vue
│       ├── main.ts
│       └── index.html
├── docs/
│   └── core-techniques.md           # 核心技术详解
├── package.json
├── tsconfig.json
├── tsconfig.main.json
└── vite.config.ts
```

## 快速开始

```bash
cd store-manager-v2
npm install
npm run dev
```

## 关键 IPC 通道

| 通道 | 方向 | 说明 |
|------|------|------|
| `get-webview-cookies-by-id` | 渲染→主 | 获取 webview 的 Cookie |
| `auth:save` | 渲染→主 | 保存登录态（复制 Cookie） |
| `auth:clear` | 渲染→主 | 清除登录态 |
| `open-store-window` | 渲染→主 | 打开店铺后台 |
| `fetch-api` | 渲染→主 | 代理 API 请求 |

## 扩展建议

### 1. Cookie 导入/导出

```typescript
// 导出
const cookies = await sessionManager.getCookies(store.partition);
fs.writeFileSync('cookies.json', JSON.stringify(cookies));

// 导入
const cookies = JSON.parse(fs.readFileSync('cookies.json', 'utf-8'));
await sessionManager.setCookies(store.partition, cookies);
```

### 2. 多账号管理

```typescript
// 每个账号使用不同的登录 partition
const loginPartition = `persist:auth-${accountId}`;
```

### 3. 定时刷新

```typescript
// 定时检查 Cookie 是否过期
setInterval(async () => {
  const stats = await sessionManager.getSessionStats(store.partition);
  if (stats.cookieCount === 0) {
    // 通知用户重新登录
  }
}, 60 * 60 * 1000); // 每小时检查一次
