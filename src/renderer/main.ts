import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';

import App from './App.vue';
import router from './router';

// 类型声明
declare global {
  interface Window {
    api: {
      store: {
        list: () => Promise<any>;
        create: (data: any) => Promise<any>;
        delete: (storeId: string) => Promise<any>;
        refresh: (storeId: string) => Promise<any>;
        refreshAll: () => Promise<any>;
        open: (data: any) => Promise<any>;
      };
      getWebviewCookies: (webviewId: number) => Promise<any>;
      saveAuth: (storeId: string) => Promise<any>;
      clearAuth: (storeId: string) => Promise<any>;
      getStoreCookieString: (storeId: string) => Promise<any>;
      fetchApi: (data: any) => Promise<any>;
      stats: {
        get: () => Promise<any>;
      };
    };
  }
}

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);
app.use(ElementPlus);

app.mount('#app');
