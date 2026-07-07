<template>
  <div class="store-list">
    <div class="header">
      <h2>店铺管理</h2>
      <div class="actions">
        <el-button type="primary" @click="showCreateDialog = true">
          <el-icon><Plus /></el-icon>
          添加店铺
        </el-button>
        <el-button @click="handleRefreshAll" :loading="loading">
          <el-icon><Refresh /></el-icon>
          刷新全部
        </el-button>
      </div>
    </div>

    <!-- 统计信息 -->
    <div class="stats" v-if="stores.length > 0">
      <el-tag type="info">总计: {{ stores.length }}</el-tag>
      <el-tag type="success">已登录: {{ activeStores.length }}</el-tag>
      <el-tag type="warning">未登录: {{ expiredStores.length }}</el-tag>
    </div>

    <!-- 店铺列表 -->
    <div class="store-grid" v-loading="loading">
      <el-empty v-if="stores.length === 0" description="暂无店铺，点击上方按钮添加" />

      <el-card
        v-for="store in stores"
        :key="store.id"
        class="store-card"
        :class="{ 'is-active': store.status === 'active' }"
      >
        <template #header>
          <div class="card-header">
            <div class="store-info">
              <el-tag
                :color="getPlatformColor(store.platform)"
                effect="dark"
                size="small"
              >
                {{ getPlatformLabel(store.platform) }}
              </el-tag>
              <span class="store-name">{{ store.name }}</span>
            </div>
            <el-dropdown @command="(cmd: string) => handleCommand(cmd, store)">
              <el-button link>
                <el-icon><MoreFilled /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="auth">
                    <el-icon><Key /></el-icon>
                    登录授权
                  </el-dropdown-item>
                  <el-dropdown-item command="open" :disabled="store.status !== 'active'">
                    <el-icon><Monitor /></el-icon>
                    打开后台
                  </el-dropdown-item>
                  <el-dropdown-item command="copy-cookie" :disabled="store.status !== 'active'">
                    <el-icon><CopyDocument /></el-icon>
                    复制 Cookie
                  </el-dropdown-item>
                  <el-dropdown-item command="clear" :disabled="store.status !== 'active'">
                    <el-icon><Delete /></el-icon>
                    清除登录态
                  </el-dropdown-item>
                  <el-dropdown-item command="delete" divided>
                    <el-icon><Delete /></el-icon>
                    删除店铺
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </template>

        <div class="card-content">
          <div class="status-row">
            <span class="label">状态:</span>
            <el-tag :type="store.status === 'active' ? 'success' : 'warning'" size="small">
              {{ store.status === 'active' ? '已登录' : '未登录' }}
            </el-tag>
          </div>

          <div class="status-row">
            <span class="label">Cookie:</span>
            <span class="value">{{ store.cookieCount }} 个</span>
          </div>

          <div class="status-row" v-if="store.lastLoginAt">
            <span class="label">最后登录:</span>
            <span class="value">{{ formatDate(store.lastLoginAt) }}</span>
          </div>
        </div>

        <template #footer>
          <div class="card-footer">
            <el-button
              v-if="store.status !== 'active'"
              type="primary"
              size="small"
              @click="handleAuth(store)"
            >
              登录授权
            </el-button>
            <el-button
              v-else
              type="success"
              size="small"
              @click="handleOpen(store)"
            >
              打开后台
            </el-button>
            <el-button
              size="small"
              @click="handleRefresh(store.id)"
            >
              刷新
            </el-button>
          </div>
        </template>
      </el-card>
    </div>

    <!-- 创建店铺对话框 -->
    <el-dialog
      v-model="showCreateDialog"
      title="添加店铺"
      width="500px"
    >
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="店铺名称">
          <el-input v-model="createForm.name" placeholder="请输入店铺名称" />
        </el-form-item>
        <el-form-item label="平台">
          <el-select v-model="createForm.platform" placeholder="请选择平台">
            <el-option
              v-for="option in PLATFORM_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" @click="handleCreate" :loading="loading">
          确定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Plus,
  Refresh,
  MoreFilled,
  Key,
  Monitor,
  Delete,
  CopyDocument
} from '@element-plus/icons-vue';
import { useStoreStore, PLATFORM_OPTIONS } from '../stores/store';

const router = useRouter();
const storeStore = useStoreStore();
const {
  stores,
  loading,
  activeStores,
  expiredStores,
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
} = storeStore;

const showCreateDialog = ref(false);
const createForm = ref({
  name: '',
  platform: ''
});

// 格式化日期
const formatDate = (dateStr: string): string => {
  return new Date(dateStr).toLocaleString('zh-CN');
};

// 处理创建
const handleCreate = async () => {
  if (!createForm.value.name || !createForm.value.platform) {
    ElMessage.warning('请填写完整信息');
    return;
  }

  const result = await createStore(createForm.value);
  if (result) {
    ElMessage.success('创建成功');
    showCreateDialog.value = false;
    createForm.value = { name: '', platform: '' };
  } else {
    ElMessage.error('创建失败');
  }
};

// 处理刷新
const handleRefresh = async (storeId: string) => {
  await refreshStore(storeId);
};

const handleRefreshAll = async () => {
  await refreshAllStores();
  ElMessage.success('刷新完成');
};

// 处理登录授权
const handleAuth = (store: any) => {
  // 跳转到登录页面
  router.push({
    name: 'auth',
    params: { storeId: store.id },
    query: { platform: store.platform }
  });
};

// 处理打开后台
const handleOpen = async (store: any) => {
  const result = await openStore(store.id);
  if (!result) {
    ElMessage.error('打开失败');
  }
};

// 复制 Cookie
const handleCopyCookie = async (store: any) => {
  try {
    const result = await window.api.getStoreCookieString(store.id);
    if (result.success && result.data) {
      await navigator.clipboard.writeText(result.data);
      ElMessage.success('Cookie 已复制到剪贴板');
    } else {
      ElMessage.warning('未获取到 Cookie');
    }
  } catch (error) {
    ElMessage.error('复制失败');
  }
};

// 处理清除登录态
const handleClear = async (store: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要清除 "${store.name}" 的登录态吗？`,
      '确认',
      { type: 'warning' }
    );

    const result = await clearAuth(store.id);
    if (result) {
      ElMessage.success('清除成功');
    }
  } catch {
    // 用户取消
  }
};

// 处理删除店铺
const handleDelete = async (store: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除店铺 "${store.name}" 吗？`,
      '确认删除',
      { type: 'error' }
    );

    const result = await deleteStore(store.id);
    if (result) {
      ElMessage.success('删除成功');
    }
  } catch {
    // 用户取消
  }
};

// 处理下拉菜单命令
const handleCommand = (command: string, store: any) => {
  switch (command) {
    case 'auth':
      handleAuth(store);
      break;
    case 'open':
      handleOpen(store);
      break;
    case 'copy-cookie':
      handleCopyCookie(store);
      break;
    case 'clear':
      handleClear(store);
      break;
    case 'delete':
      handleDelete(store);
      break;
  }
};

onMounted(() => {
  fetchStores();
});
</script>

<style scoped>
.store-list {
  padding: 20px;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.header h2 {
  margin: 0;
}

.actions {
  display: flex;
  gap: 10px;
}

.stats {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
}

.store-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 20px;
}

.store-card {
  transition: all 0.3s;
}

.store-card.is-active {
  border-color: #67c23a;
  box-shadow: 0 2px 12px rgba(103, 194, 58, 0.2);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.store-info {
  display: flex;
  align-items: center;
  gap: 10px;
}

.store-name {
  font-weight: bold;
  font-size: 16px;
}

.card-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.label {
  color: #909399;
  min-width: 80px;
}

.value {
  color: #303133;
}

.card-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
