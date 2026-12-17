# 词宇 Ciyu

> 一个解决书本背诵单词不便的小 app · 水墨风英语背单词应用 · Web / Android / iOS / HarmonyOS NEXT

词宇是一款纯前端实现的英语背单词应用：内置四六级、专四专八词库，支持自建单词本、图片 OCR 识词、自定义背景与柔和的主题切换。所有学习数据保存在本机浏览器（localStorage），按账号隔离，不依赖后端服务。

## 功能特性

- **词库与学习**：内置 CET-4 / CET-6 / 专四 / 专八词库，支持自建单词本、自定义分组、认识 / 模糊 / 不认识三档反馈与学习统计；
- **发音**：在线 TTS 与浏览器语音合成自动降级；
- **OCR 识词**：上传单词书照片自动识别提取单词，缩略图可点击全屏预览（共享元素放大转场）；
- **自定义背景**：上传本地图片作为应用背景，全页面 `cover` 适配并延伸到状态栏，系统状态栏颜色自动跟随背景主色；
- **界面交互**：液态玻璃（Liquid Glass）视觉风格、浅色 / 深色主题、页面推入转场（新页面自右滑入 350ms，旧页面同时后退 90px 并压暗 25%）；
- **离线可用**：Service Worker 缓存应用外壳，核心功能断网可用。

## 目录结构

```
.
├── web/        网页端静态站（无需构建，直接起 HTTP 服务即可运行）
├── android/    Android 原生壳工程（WebView 封装）
├── ios/        iOS 工程（Capacitor 6）
└── harmony/    鸿蒙 NEXT 工程（Stage 模型）
```

## 快速开始（网页端）

```bash
cd web
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

## 各端构建

### Android

- 依赖：JDK 8+、Android SDK（build-tools 34.0.0、platform android-34）；
- 工程通过 `aapt2 / d8 / zipalign / apksigner` 手动构建，不依赖 Gradle；
- 仓库**不包含签名密钥**（`ciyu.jks`），请使用自己的证书签名打包；
- 版本号：`android/app/src/main/AndroidManifest.xml` 中的 `android:versionCode` / `android:versionName`。

### iOS

见 [ios/README.md](ios/README.md)。

### HarmonyOS NEXT

见 [harmony/README.md](harmony/README.md)。

## 版本号维护

| 位置 | 字段 |
| --- | --- |
| `web/app.js` | `APP_VERSION_CODE` / `APP_VERSION_NAME` |
| `web/version.js` / `web/version.json` | `versionCode` / `versionName` |
| `web/app.html` | 下载页展示的版本号 |
| `web/sw.js` | `CACHE_NAME` 缓存版本 |
| `android/app/src/main/AndroidManifest.xml` | `android:versionCode` / `android:versionName` |
| `harmony/AppScope/app.json5` | `versionCode` / `versionName` |
| `ios/ios/App/App.xcodeproj/project.pbxproj` | `MARKETING_VERSION` |

## 注意事项

- 网页端改动后，需同步到三端内嵌的 www 目录：
  - `android/app/src/main/assets/www/`
  - `ios/www/`
  - `harmony/entry/src/main/resources/rawfile/www/`
- 仓库不包含签名密钥与 APK / HAP / IPA 等构建产物（已在 `.gitignore` 中排除）。
