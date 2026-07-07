/**
 * 应用菜单
 *
 * 【为什么需要】
 * macOS 上如果不设置应用菜单，很多标准快捷键会失效：
 * - Cmd+C / Cmd+V / Cmd+X / Cmd+A（复制粘贴）
 * - Cmd+Q（退出）
 * - Cmd+W（关闭窗口）
 * - Cmd+M（最小化）
 *
 * 因为在 Electron 中这些编辑快捷键依赖菜单的 role 才能触发原生行为。
 * Windows 上通常有默认菜单，Mac 上必须显式提供 App 菜单。
 */

import { app, Menu, MenuItemConstructorOptions } from 'electron';

export function setupAppMenu(): void {
  const isMac = process.platform === 'darwin';

  const template: MenuItemConstructorOptions[] = [];

  // macOS 首个菜单为「应用名」菜单，包含关于/退出等
  if (isMac) {
    template.push({
      label: app.name,
      submenu: [
        { role: 'about', label: `关于 ${app.name}` },
        { type: 'separator' },
        { role: 'hide', label: `隐藏 ${app.name}` },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: `退出 ${app.name}` }
      ]
    });
  }

  // 编辑菜单（提供复制/粘贴等快捷键，Mac 上尤为关键）
  template.push({
    label: '编辑',
    submenu: [
      { role: 'undo', label: '撤销' },
      { role: 'redo', label: '重做' },
      { type: 'separator' },
      { role: 'cut', label: '剪切' },
      { role: 'copy', label: '复制' },
      { role: 'paste', label: '粘贴' },
      { role: 'selectAll', label: '全选' }
    ]
  });

  // 窗口菜单
  template.push({
    label: '窗口',
    submenu: isMac
      ? [
          { role: 'minimize', label: '最小化' },
          { role: 'zoom', label: '缩放' },
          { type: 'separator' },
          { role: 'front', label: '全部置于顶层' }
        ]
      : [
          { role: 'minimize', label: '最小化' },
          { role: 'close', label: '关闭' }
        ]
  });

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
