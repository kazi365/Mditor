# Markdown Writer

跨平台 Markdown 桌面编辑器（Tauri + React + TypeScript）。

阶段 1 目标：稳定的桌面骨架与真实本地文件能力（新建、打开、编辑、预览、保存、另存为、未保存提示、最近文件、主题设置）。

## 技术栈

- **桌面壳**：Tauri 2
- **后端**：Rust（文件 IO、设置、最近文件）
- **前端**：Vite + React + TypeScript
- **编辑器**：CodeMirror 6
- **预览**：marked + DOMPurify（本地依赖，无 CDN）

## 当前功能

- 新建 / 打开 / 保存 / 另存为 / 关闭文档
- 文档标题内联重命名（未保存改建议名；已保存真实改磁盘文件名）
- 未保存修改检测与关闭前提示
- CodeMirror Markdown 源码编辑 + GFM 预览
- 自定义右键菜单（编辑器 / 预览 / 最近文件 / 标题）；生产环境无“检查元素”
- 浅色 / 深色 / 跟随系统主题
- 设置持久化到应用配置目录
- 最近文件列表（重命名后路径同步）
- 原生菜单与跨平台快捷键（含 F2 重命名）
- 基础外部文件修改检测
- 简体中文 / English

## 开发环境要求

- Node.js 18+
- Rust 稳定版（推荐 1.77+）
- Windows：WebView2
- macOS：Xcode Command Line Tools

## 安装依赖

```bash
npm install
```

## 开发启动

```bash
npm run tauri dev
```

仅前端（无桌面能力）：

```bash
npm run dev
```

## 测试

前端：

```bash
npm run typecheck
npm test
```

Rust：

```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## 桌面构建

```bash
npm run tauri build
```

Windows 默认产出 NSIS 安装包（`src-tauri/target/release/bundle/nsis/`）以及可执行文件（`src-tauri/target/release/markdown-writer.exe`）。

macOS：

```bash
npm run tauri build
# 产物位于 src-tauri/target/release/bundle/macos 与 dmg（如已启用）
```

> 若需要 MSI，可将 `src-tauri/tauri.conf.json` 中 `bundle.targets` 改为包含 `"msi"`，并确保本机可下载 WiX Toolset。

## 项目目录

```
src/                 前端应用
src-tauri/           Rust / Tauri 后端
legacy/              旧版单文件 HTML 参考（不再作为运行入口）
```

## 已知限制（阶段 1）

- 尚未提供 Typora 式所见即所得主编辑
- 未内置 KaTeX / Mermaid
- 未实现网页转 Markdown、PDF/PNG/Word 导出
- 大纲仅为简易标题列表
- 图片仍按 Markdown 链接/路径处理，未做资源目录自动落盘

## 下一阶段计划

- Typora 风格单栏编辑（Milkdown / ProseMirror）
- 块级实时渲染、大纲跳转
- 图片拖放与剪贴板粘贴到 `assets`
- 源码与所见即所得切换
- 专注模式 / 打字机模式
