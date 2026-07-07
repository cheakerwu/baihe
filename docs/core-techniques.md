# 百合核心技术分析

## 核心架构（必须理解）

```
┌─────────────────────────────────────────────────────────────────────┐
│                          主窗口 (渲染进程)                           │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐  │
│   │                      Vue 应用                                │  │
│   │                                                              │  │
│   │   ┌─────────────────────────────────────────────────────┐   │  │
│   │   │              <webview> 标签                          │   │  │
│   │   │   partition="persist:shop-auth"                      │   │  │
│   │   │                                                      │   │  │
│   │   │   ┌─────────────────────────────────────────────┐   │   │  │
│   │   │   │         平台登录页面                          │   │   │  │
│   │   │   │   (美团/饿了么/京东)                          │   │   │  │
│   │   │   │                                              │   │   │  │
│   │   │   │   用户登录后，Cookie 自动存储到              │   │   │  │
│   │   │   │   persist:shop-auth 这个 partition           │   │   │  │
│   │   │   └─────────────────────────────────────────────┘   │   │  │
│   │   └─────────────────────────────────────────────────────┘   │  │
│   └─────────────────────────────────────────────────────────────┘  │
│                              │                                      │
│                              │ IPC                                  │
│                              ▼                                      │
├─────────────────────────────────────────────────────────────────────┤
│                          主进程 (Electron)                          │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐  │
│   │              session.fromPartition(partition)                │  │
│   │                                                              │  │
│   │   // 主进程可以直接访问任意 partition 的 Cookie             │  │
│   │   const ses = session.fromPartition("persist:shop-auth");   │  │
│   │   const cookies = await ses.cookies.get({});                │  │
│   └─────────────────────────────────────────────────────────────┘  │
│                              │                                      │
│                              ▼                                      │
│   ┌─────────────────────────────────────────────────────────────┐  │
│   │              打开店铺后台窗口                                │  │
│   │                                                              │  │
│   │   new BrowserWindow({                                       │  │
│   │     webPreferences: {                                       │  │
│   │       partition: "persist:store-xxx"  // 共享 partition!    │  │
│   │     }                                                       │  │
│   │   })                                                        │  │
│   │                                                              │  │
│   │   // Cookie 自动生效，无需手动注入                          │  │
│   └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## 核心技术点

### 1. Webview + Partition（最核心）

```vue
<!-- 渲染进程中使用 webview 标签 -->
<webview
  src="https://e.waimai.meituan.com/"
  partition="persist:shop-auth"
  allowpopups
></webview>
```

**关键点：**
- `partition` 是 Electron Session 的隔离单元
- `persist:` 前缀确保数据持久化
- 同一个 partition 的 Cookie 自动共享

### 2. 主进程访问 Cookie

```typescript
// 主进程可以通过 partition 名称访问任意 Session
const ses = session.fromPartition("persist:shop-auth");
const cookies = await ses.cookies.get({});

// 构建 Cookie 字符串
const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
```

### 3. 窗口共享 Partition

```typescript
// 打开店铺后台时，使用相同的 partition
const storeWindow = new BrowserWindow({
  webPreferences: {
    partition: "persist:store-xxx"  // 与 webview 相同的 partition
  }
});

// Cookie 自动生效！
storeWindow.loadURL("https://store.jddj.com/");
```

### 4. 跨域 Cookie 复制（京东场景）

```typescript
// 京东到家需要跨域传递 Cookie
// 从 store.jddj.com 复制到 trade.m.jd.com
const cookies = await ses.cookies.get({});
for (const cookie of cookies) {
  await ses.cookies.set({
    ...cookie,
    url: newUrl,
    domain: newDomain  // 修改域名
  });
}
```

### 5. 反检测脚本注入

```typescript
// 在 webview 的 preload 中注入
webview.addEventListener('dom-ready', () => {
  webview.executeJavaScript(`
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined
    });
    // ... 更多反检测代码
  `);
});
```

## 与我的实现的核心区别

| 我的实现 | 百合原版 | 说明 |
|---------|---------|------|
| 独立窗口登录 | `<webview>` 内嵌登录 | webview 更易管理 |
| 手动传递 Cookie | Partition 自动共享 | 核心差异！ |
| 渲染进程操作 Cookie | 主进程操作 Cookie | 安全性更高 |
| 简单的反检测 | 完整的 stealth 注入 | 需要补充 |

## 正确的实现思路

```
1. 添加店铺
   └── 生成唯一 partition: persist:store-{id}

2. 登录授权
   └── 在 <webview> 中加载登录页
   └── webview 使用 partition: persist:shop-auth
   └── 用户登录，Cookie 自动存储

3. 保存登录态
   └── 主进程通过 IPC 获取 Cookie
   └── 复制到店铺的 partition: persist:store-{id}

4. 打开店铺后台
   └── 新窗口使用 partition: persist:store-{id}
   └── Cookie 自动生效！
```
