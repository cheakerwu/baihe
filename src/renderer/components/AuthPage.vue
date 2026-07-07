<template>
  <div class="auth-page">
    <!-- 顶部工具栏 -->
    <div class="toolbar">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h2>{{ platformName }} - 登录授权</h2>
      <div class="toolbar-right">
        <el-tag :type="statusType" size="large">
          {{ statusText }}
        </el-tag>
        <el-button
          type="success"
          @click="handleSave"
          :loading="saving"
          :disabled="cookieCount === 0"
        >
          保存登录态 ({{ cookieCount }} 个 Cookie)
        </el-button>
      </div>
    </div>

    <!-- 提示信息 -->
    <el-alert
      title="请在下方页面中完成登录"
      description="登录成功后，点击右上角「保存登录态」按钮"
      type="info"
      show-icon
      :closable="false"
      style="margin-bottom: 10px;"
    />

    <!-- 【核心】Webview 登录区域 -->
    <div class="webview-container">
      <webview
        ref="webviewRef"
        :src="loginUrl"
        :partition="partition"
        class="webview"
        allowpopups
      ></webview>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowLeft } from '@element-plus/icons-vue';

const router = useRouter();
const route = useRoute();

// 路由参数
const storeId = computed(() => route.params.storeId as string);
const platform = computed(() => route.query.platform as string);

// 状态
const webviewRef = ref<any>(null);
const cookieCount = ref(0);
const saving = ref(false);
const statusType = ref<'info' | 'success' | 'warning'>('info');
const statusText = ref('等待登录...');

// 平台配置
const platformConfig: Record<string, { name: string; url: string }> = {
  meituan: { name: '美团外卖', url: 'https://e.waimai.meituan.com/' },
  meituan_flash: { name: '美团闪购', url: 'https://waimaieapp.meituan.com/' },
  eleme: { name: '饿了么', url: 'https://melody.shop.ele.me/' },
  jd: { name: '京东到家', url: 'https://store.jddj.com/' }
};

const platformName = computed(() =>
  platformConfig[platform.value]?.name || platform.value
);

const loginUrl = computed(() =>
  platformConfig[platform.value]?.url || ''
);

// 【核心】使用固定的登录 partition
const partition = 'persist:shop-auth';

// 定时检查 Cookie 的定时器
let checkTimer: number | null = null;

onMounted(() => {
  setupWebview();
});

onUnmounted(() => {
  if (checkTimer) {
    clearInterval(checkTimer);
  }
});

/**
 * 设置 Webview
 */
const setupWebview = () => {
  const webview = webviewRef.value;
  if (!webview) return;

  // 页面加载完成
  webview.addEventListener('did-finish-load', () => {
    console.log('[Auth] 页面加载完成');
    statusText.value = '等待登录...';
    statusType.value = 'info';

    // 2秒后检查 Cookie
    setTimeout(checkCookies, 2000);
  });

  // 页面导航
  webview.addEventListener('did-navigate', () => {
    console.log('[Auth] 页面导航');
    setTimeout(checkCookies, 1500);
  });

  webview.addEventListener('did-navigate-in-page', () => {
    console.log('[Auth] 页面内导航');
    setTimeout(checkCookies, 1500);
  });

  // 加载失败
  webview.addEventListener('did-fail-load', (e: any) => {
    if (e.errorCode !== -3) { // -3 是用户取消
      console.error('[Auth] 页面加载失败:', e);
      ElMessage.error('页面加载异常，请检查网络');
    }
  });

  // 【百合原版】监听 webview 创建新窗口的请求
  webview.addEventListener('new-window', (e: any) => {
    console.log('[Auth] webview 请求打开新窗口:', e.url);
    // 默认行为：在新窗口中打开
  });

  // 定时检查 Cookie（每 3 秒）
  checkTimer = window.setInterval(checkCookies, 3000);
};

/**
 * 【核心】检查 Cookie
 *
 * 通过 IPC 从主进程获取 webview 的 Cookie
 */
const checkCookies = async () => {
  try {
    const webview = webviewRef.value;
    if (!webview) return;

    // 获取 webview 的 WebContents ID
    const webviewId = webview.getWebContentsId();

    // 通过 IPC 获取 Cookie
    const result = await window.api.getWebviewCookies(webviewId);

    if (result.success) {
      cookieCount.value = result.count;

      if (result.count > 0) {
        statusType.value = 'success';
        statusText.value = `已获取 ${result.count} 个 Cookie`;
      } else {
        statusType.value = 'warning';
        statusText.value = '未检测到 Cookie';
      }
    }
  } catch (error) {
    console.error('[Auth] 检查 Cookie 失败:', error);
  }
};

/**
 * 【核心】保存登录态
 *
 * 将 Cookie 从登录 partition 复制到店铺 partition
 */
const handleSave = async () => {
  if (cookieCount.value === 0) {
    ElMessage.warning('未获取到有效的 Cookie，请先完成登录');
    return;
  }

  saving.value = true;
  try {
    // 通过 IPC 调用主进程保存登录态
    const result = await window.api.saveAuth(storeId.value);

    if (result.success) {
      ElMessage.success('登录态保存成功！');
      setTimeout(() => {
        router.back();
      }, 1000);
    } else {
      ElMessage.error('保存失败');
    }
  } catch (error) {
    console.error('[Auth] 保存失败:', error);
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

/**
 * 返回
 */
const goBack = () => {
  router.back();
};
</script>

<style scoped>
.auth-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f5f7fa;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 15px 20px;
  background: white;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.toolbar h2 {
  flex: 1;
  margin: 0;
  font-size: 18px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 15px;
}

.webview-container {
  flex: 1;
  margin: 10px;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
}

.webview {
  width: 100%;
  height: 100%;
  border: none;
}
</style>
