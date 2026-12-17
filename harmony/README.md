# 词宇 鸿蒙版工程（HarmonyOS NEXT / Stage 模型）

- 网页应用已完整内置在 `entry/src/main/resources/rawfile/www/`，包含四六级/专四专八词库、词典、图标与离线资源。
- 外壳使用系统 Web 组件加载本地资源，联网时支持发音、在线词典补充与图片 OCR；已申请网络权限。

## 构建方法（需要 HarmonyOS NEXT 设备）
1. 用 DevEco Studio 5.0 及以上打开本目录，等待工程同步（hvigor 会自动补全依赖）。
2. 打开 `File → Project Structure → Signing Configs`，勾选自动签名（需登录华为开发者账号）。
3. 连接 HarmonyOS NEXT 手机，运行 `entry` 模块即可安装；或 Build → Build Hap(s) 生成 `.hap` 包。
4. 修改网页后，替换 `entry/src/main/resources/rawfile/www/` 内文件重新构建即可。

## 其它鸿蒙版本
- **HarmonyOS 4 及更早（兼容安卓应用）**：可直接安装同目录的 `词宇-v1.3.5.apk`，功能与安卓版一致。
- **不想签名打包**：在鸿蒙浏览器中打开线上地址并「添加到桌面」即可作为桌面快捷应用使用：  
  https://a332809cbef0151c7.app.workbuddy.host/?sharecode=C4YAKUYK7I
