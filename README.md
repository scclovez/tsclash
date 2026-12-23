# tsclash

面向 Windows 优先的 **Electron + React + TypeScript** 全流量代理桌面客户端，内置 `mihomo` (Clash.Meta) 内核，专为彻底解决电脑端 **「IP 检测成功但 Google AI（Gemini / AI Studio / API）不可用」** 的代理痛点而设计。

## 为什么电脑端 FlClash 会出现 Google AI 失效？

同一份订阅在手机或局域网共享代理下正常，但在电脑端直连使用常遇到 4 类叠加问题：

1. **IPv6 直连泄漏**：本地 ISP 分配了公网 IPv6，浏览器优先走直连 IPv6 访问 Google，导致被识别为国内/受限地区。
2. **QUIC (UDP 443) 异常或绕过**：Chrome / Edge 默认优先走 HTTP/3 QUIC，部分代理链或节点下 UDP 转发异常。
3. **DNS / Sniffer 未接管**：桌面应用、终端或 IDE 按纯 IP 发起请求时，域名分流规则无法命中。
4. **节点地区受限**：自动选择命中了香港、澳门等不支持 Google AI 的地区，或 Google 账号域名与 AI 域名走了不同出口节点。

## 核心能力

- **Google AI 强接管覆写合成 (`ConfigMerger`)**：不修改原订阅文件，运行时自动注入：
  - 置顶 `🤖 Google AI` 专属策略组（默认自动过滤香港/澳门/中国内地/俄罗斯及提示节点）
  - 全量 Google 核心域名统一归口，保证账号、Cookie 与地区校验一致
  - `AND,((NETWORK,UDP),(DST-PORT,443)),REJECT` 阻断 QUIC，强制降级至稳定 TCP 隧道
  - `fake-ip` DNS + `respect-rules` + TLS/HTTP/QUIC `sniffer` 嗅探
  - 关闭内核 IPv6 防直连泄漏（可分项开关）
  - 未检测到 `geosite.dat` 时自动降级为中国域名列表，避免内核报错崩溃
- **Google AI 全链路体检中心**：一键检测内核、系统代理/TUN、出口 IPv4 与地区、直连 IPv6 泄漏、防泄漏策略以及 Gemini Web / AI Studio / Gemini API 真实连通性，并提供一键修复按钮。
- **零干扰节点解锁检测**：注入仅监听 `127.0.0.1` 的隐藏探测端口与 `__tsclash_probe__` 策略组，按需批量检测节点解锁状态时**完全不打断你当前的正常连接**。
- **Windows 双模式全流量接管**：
  - 系统代理自动写入注册表并调用 WinINet `InternetSetOptionW` 立即生效，退出时自动安全还原。
  - TUN 虚拟网卡支持一次性 UAC 注册计划任务 `TsClashMihomoElevated`，后续免弹窗切换，通过 stop-file 看门狗安全退出无权限拒绝报错。
- **完整 6 模块桌面客户端 + 系统托盘**：仪表盘、节点代理、订阅管理、Google AI 体检中心、实时连接与日志、设置。

## 快速开始

### 1. 安装依赖

```powershell
pnpm install
```

### 2. 准备 `mihomo` 内核与 Geo 数据

自动从 GitHub Releases 拉取最新版 `mihomo-windows-amd64-compatible` 与 `geoip.metadb` / `geosite.dat` 到 `resources/core/`：

```powershell
pnpm core:setup
```

可选参数与环境变量：
- 复用本地已有内核：`pnpm core:setup -- --from "C:\path\to\mihomo.exe"`
- 使用镜像：`GITHUB_MIRROR="https://your-mirror" pnpm core:setup`
- 使用代理：`HTTPS_PROXY="http://127.0.0.1:7890" pnpm core:setup`

> 也可以启动应用后，在「设置 → mihomo 内核与 Windows TUN 提权」中直接选择本地 `mihomo.exe` 文件。

### 3. 启动开发模式

```powershell
pnpm dev
```

### 4. 校验、测试与构建

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm dist:win   # 打包 Windows NSIS 安装包与便携版
```

## Windows TUN 免弹窗提权说明

Electron 主界面默认以普通用户权限运行。开启 **TUN 虚拟网卡** 时需要管理员权限创建 WinTUN 适配器：
- 首次开启可直接响应一次 UAC 弹窗；
- 或前往「设置」点击 **安装免弹窗提权任务**，一次性授权注册 `TsClashMihomoElevated` 计划任务（`RunLevel Highest`），此后在界面或托盘中切换 TUN 无需重复弹出 UAC。

## 目录结构

```text
src/
  shared/      共享类型、默认规则、IPC 契约
  main/
    core/      config-merger、mihomo-client、stream-hub、core-manager
    platform/  PlatformAdapter 接口与 Windows 实现（系统代理、TUN 提权任务）
    profile/   订阅拉取、解析与校验
    diagnostics/ Google AI 体检与零干扰节点解锁检测
  preload/     contextBridge 安全暴露 window.tsclash
  renderer/    React + Tailwind 6 模块桌面 UI
scripts/       内核拉取脚本与图标生成脚本
tests/         Vitest 单元测试
```
