/**
 * Store Store (Pinia) - 店铺状态管理
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

// 类型定义
interface StoreInfo {
  id: string;
  name: string;
  platform: string;
  partition: string;
  cookieCount: number;
  lastLoginAt: string | null;
  status: 'active' | 'expired' | 'unknown';
}

// 平台配置
export const PLATFORM_OPTIONS = [
  { value: 'meituan', label: '美团外卖', color: '#FFD100' },
  { value: 'meituan_flash', label: '美团闪购', color: '#FFD100' },
  { value: 'eleme', label: '饿了么', color: '#0097FF' },
  { value: 'jd', label: '京东到家', color: '#E1251B' }
];

export const useStoreStore = defineStore('store', () => {
  // 状态
  const stores = ref<StoreInfo[]>([]);
  const loading = ref(false);

  // 计算属性
  const activeStores = computed(() =>
    stores.value.filter(s => s.status === 'active')
  );

  const expiredStores = computed(() =>
    stores.value.filter(s => s.status === 'expired')
  );

  // 获取平台标签
  const getPlatformLabel = (platform: string): string => {
    return PLATFORM_OPTIONS.find(p => p.value === platform)?.label || platform;
  };

  // 获取平台颜色
  const getPlatformColor = (platform: string): string => {
    return PLATFORM_OPTIONS.find(p => p.value === platform)?.color || '#909399';
  };

  // 操作
  async function fetchStores() {
    loading.value = true;
    try {
      const result = await window.api.store.list();
      if (result.success) {
        stores.value = result.data;
      }
    } catch (error) {
      console.error('获取店铺列表失败:', error);
    } finally {
      loading.value = false;
    }
  }

  async function createStore(data: { name: string; platform: string }) {
    loading.value = true;
    try {
      const result = await window.api.store.create(data);
      if (result.success) {
        await fetchStores();
        return result.data;
      }
      return null;
    } catch (error) {
      console.error('创建店铺失败:', error);
      return null;
    } finally {
      loading.value = false;
    }
  }

  async function deleteStore(storeId: string) {
    loading.value = true;
    try {
      const result = await window.api.store.delete(storeId);
      if (result.success) {
        await fetchStores();
        return true;
      }
      return false;
    } catch (error) {
      console.error('删除店铺失败:', error);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function refreshStore(storeId: string) {
    try {
      const result = await window.api.store.refresh(storeId);
      if (result.success) {
        const index = stores.value.findIndex(s => s.id === storeId);
        if (index !== -1) {
          stores.value[index] = result.data;
        }
      }
    } catch (error) {
      console.error('刷新店铺状态失败:', error);
    }
  }

  async function refreshAllStores() {
    loading.value = true;
    try {
      const result = await window.api.store.refreshAll();
      if (result.success) {
        stores.value = result.data;
      }
    } catch (error) {
      console.error('刷新所有店铺状态失败:', error);
    } finally {
      loading.value = false;
    }
  }

  async function startAuth(storeId: string) {
    // 在新版本中，这个函数会跳转到登录页面
    // 实际的登录逻辑在 AuthPage.vue 中
    return true;
  }

  async function saveAuth(storeId: string) {
    try {
      const result = await window.api.saveAuth(storeId);
      if (result.success) {
        await refreshStore(storeId);
      }
      return result.success;
    } catch (error) {
      console.error('保存授权失败:', error);
      return false;
    }
  }

  async function clearAuth(storeId: string) {
    try {
      const result = await window.api.clearAuth(storeId);
      if (result.success) {
        await refreshStore(storeId);
      }
      return result.success;
    } catch (error) {
      console.error('清除授权失败:', error);
      return false;
    }
  }

  async function openStore(storeId: string, url?: string) {
    try {
      const result = await window.api.store.open({ storeId, url });
      return result.success;
    } catch (error) {
      console.error('打开店铺失败:', error);
      return false;
    }
  }

  return {
    // 状态
    stores,
    loading,

    // 计算属性
    activeStores,
    expiredStores,

    // 方法
    getPlatformLabel,
    getPlatformColor,
    fetchStores,
    createStore,
    deleteStore,
    refreshStore,
    refreshAllStores,
    startAuth,
    saveAuth,
    clearAuth,
    openStore
  };
});
