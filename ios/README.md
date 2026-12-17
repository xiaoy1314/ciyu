# 词宇 iOS 工程（Capacitor）

本目录是用 Capacitor 6 生成的 iOS 原生壳工程，网页部分已内嵌在 `www/`（构建前执行 `npx cap copy ios` 会复制到 `ios/App/App/public/`），断网也能使用核心背单词功能。

## 在 macOS 上构建
1. 安装 Xcode 15+ 与 CocoaPods。
2. 终端进入本目录：
   ```bash
   cd ios/App
   pod install
   open App.xcworkspace
   ```
3. 在 Xcode 中选中 `App` target → Signing & Capabilities，选择你的 Apple 开发者 Team，把 Bundle Identifier 改成你自己的（默认 `com.ciyu.app`）。
4. 连接 iPhone 运行，或 Archive 生成 IPA / 上传 TestFlight。
5. 如需修改网页内容，替换 `www/` 后执行 `npx cap copy ios` 重新同步即可。

## 说明
- 应用名：词宇；Bundle ID：com.ciyu.app；图标：水墨「词宇」。
- 如果不打算上 App Store，也可以直接用 iPhone Safari 打开线上地址后选择「添加到主屏幕」，效果与原生 App 接近，且无需签名。
