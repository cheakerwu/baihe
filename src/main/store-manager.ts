/**
 * StoreManager - 店铺数据管理
 *
 * 【职责】
 * 1. 店铺数据的本地持久化 (stores.json)
 * 2. 店铺 CRUD 操作
 * 3. 登录态状态管理
 */

import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import { sessionManager, PlatformType } from './session-manager';
import { v4 as uuidv4 } from 'uuid';

// ============ 数据接口 ============

export interface StoreInfo {
  id: string;
  name: string;
  platform: PlatformType;
  partition: string;          // 该店铺的 partition
  cookieCount: number;        // Cookie 数量
  lastLoginAt: string | null; // 最后登录时间
  status: 'active' | 'expired' | 'unknown';
}

// ============ 数据文件路径 ============

const getStoreDataPath = () => {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'stores.json');
};

// ============ StoreManager 类 ============

export class StoreManager {
  private stores: Map<string, StoreInfo> = new Map();
  private initialized = false;

  /**
   * 初始化，加载本地数据
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    try {
      const dataPath = getStoreDataPath();
      if (fs.existsSync(dataPath)) {
        const data = fs.readFileSync(dataPath, 'utf-8');
        const storesArray: StoreInfo[] = JSON.parse(data);
        storesArray.forEach(store => {
          this.stores.set(store.id, store);
        });
        console.log(`[StoreManager] 加载了 ${this.stores.size} 个店铺`);
      }
    } catch (error) {
      console.error('[StoreManager] 加载数据失败:', error);
    }

    this.initialized = true;
  }

  /**
   * 保存数据到本地
   */
  private async save(): Promise<void> {
    try {
      const dataPath = getStoreDataPath();
      const storesArray = Array.from(this.stores.values());
      fs.writeFileSync(dataPath, JSON.stringify(storesArray, null, 2), 'utf-8');
    } catch (error) {
      console.error('[StoreManager] 保存数据失败:', error);
    }
  }

  /**
   * 创建新店铺
   */
  async createStore(
    name: string,
    platform: PlatformType
  ): Promise<StoreInfo> {
    const id = uuidv4();
    const partition = sessionManager.generatePartition(id);

    const store: StoreInfo = {
      id,
      name,
      platform,
      partition,
      cookieCount: 0,
      lastLoginAt: null,
      status: 'unknown'
    };

    this.stores.set(id, store);
    await this.save();

    console.log(`[StoreManager] 创建店铺: ${name} (${platform})`);
    return store;
  }

  /**
   * 获取店铺信息
   */
  getStore(id: string): StoreInfo | undefined {
    return this.stores.get(id);
  }

  /**
   * 获取所有店铺
   */
  getAllStores(): StoreInfo[] {
    return Array.from(this.stores.values());
  }

  /**
   * 更新店铺信息
   */
  async updateStore(id: string, updates: Partial<StoreInfo>): Promise<StoreInfo | null> {
    const store = this.stores.get(id);
    if (!store) return null;

    const updatedStore = { ...store, ...updates };
    this.stores.set(id, updatedStore);
    await this.save();

    return updatedStore;
  }

  /**
   * 删除店铺
   */
  async deleteStore(id: string): Promise<boolean> {
    const store = this.stores.get(id);
    if (!store) return false;

    // 清除 Session 数据
    await sessionManager.clearSession(store.partition);

    // 删除店铺记录
    this.stores.delete(id);
    await this.save();

    console.log(`[StoreManager] 删除店铺: ${store.name}`);
    return true;
  }

  /**
   * 【核心】保存登录态
   *
   * 流程：
   * 1. 从登录 partition (persist:shop-auth) 获取 Cookie
   * 2. 复制到店铺 partition (persist:store-xxx)
   * 3. 更新店铺状态
   */
  async saveStoreAuth(id: string): Promise<boolean> {
    const store = this.stores.get(id);
    if (!store) return false;

    const loginPartition = sessionManager.getLoginPartition();

    // 获取平台配置
    const { PLATFORM_CONFIG } = await import('./session-manager');
    const platformConfig = PLATFORM_CONFIG[store.platform];

    // 复制 Cookie（只复制该平台相关的）
    const cookieCount = await sessionManager.copyCookies(
      loginPartition,
      store.partition,
      platformConfig.domains
    );

    if (cookieCount > 0) {
      await this.updateStore(id, {
        cookieCount,
        status: 'active',
        lastLoginAt: new Date().toISOString()
      });

      console.log(`[StoreManager] 保存登录态成功: ${store.name}, ${cookieCount} 个 Cookie`);
      return true;
    }

    console.log(`[StoreManager] 未获取到 Cookie: ${store.name}`);
    return false;
  }

  /**
   * 清除登录态
   */
  async clearStoreAuth(id: string): Promise<boolean> {
    const store = this.stores.get(id);
    if (!store) return false;

    await sessionManager.clearSession(store.partition);

    await this.updateStore(id, {
      cookieCount: 0,
      status: 'expired'
    });

    console.log(`[StoreManager] 清除登录态: ${store.name}`);
    return true;
  }

  /**
   * 刷新店铺状态
   */
  async refreshStoreStatus(id: string): Promise<StoreInfo | null> {
    const store = this.stores.get(id);
    if (!store) return null;

    const stats = await sessionManager.getSessionStats(store.partition);
    const status = stats.cookieCount > 0 ? 'active' : 'expired';

    return await this.updateStore(id, {
      cookieCount: stats.cookieCount,
      status
    });
  }

  /**
   * 刷新所有店铺状态
   */
  async refreshAllStoresStatus(): Promise<StoreInfo[]> {
    const results: StoreInfo[] = [];

    for (const store of this.stores.values()) {
      const updated = await this.refreshStoreStatus(store.id);
      if (updated) {
        results.push(updated);
      }
    }

    return results;
  }

  /**
   * 获取店铺的 Cookie 字符串
   */
  async getStoreCookieString(id: string): Promise<string | null> {
    const store = this.stores.get(id);
    if (!store) return null;

    return sessionManager.getCookieString(store.partition);
  }

  /**
   * 获取统计信息
   */
  getStats(): {
    total: number;
    active: number;
    expired: number;
    byPlatform: Record<string, number>;
  } {
    const stores = Array.from(this.stores.values());
    const byPlatform: Record<string, number> = {};

    stores.forEach(store => {
      byPlatform[store.platform] = (byPlatform[store.platform] || 0) + 1;
    });

    return {
      total: stores.length,
      active: stores.filter(s => s.status === 'active').length,
      expired: stores.filter(s => s.status === 'expired').length,
      byPlatform
    };
  }
}

// 导出单例
export const storeManager = new StoreManager();
