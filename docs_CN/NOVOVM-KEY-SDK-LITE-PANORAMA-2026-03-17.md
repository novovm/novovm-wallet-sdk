# NOVOVM Key SDK Lite 全景（2026-03-17）

## 1. 定位
- `key-sdk-lite` 是硬件 Key 端最小能力层。
- 与 `wallet-sdk` 关系：同一协议（`SignIntentV1`），不同职责边界。

## 2. 职责边界
- `wallet-sdk`：构建交易、路由域、获取报价、广播交易。
- `key-sdk-lite`：校验 intent、展示确认信息、签名并回传签名结果。
- `key-sdk-lite` 默认离线运行；不依赖任何网络服务。

## 3. 模式支持
- A：离线扫码（air-gap）
- B：USB-C 直连
- C：本机签名由 wallet-sdk 本地签名器实现；`key-sdk-lite-ts` 的 `signer_router` 仍保留 `local` 模式以统一上层调用形状。

## 4. 统一接口
- `verifyIntent(intent)`
- `renderReview(intent)`
- `signIntent(intent)`
- `sign(intent, mode)`（router 统一入口，支持 `airgap_qr/usb_c/local`）
- `encode/decode SignIntentV1/SignResultV1`（QR 帧与 JSON 通道辅助）
- `encodeSignIntentFrames/decodeSignIntentFromFrames`（A 模式分片帧）
- `encodeSignResultFrames/decodeSignResultFromFrames`（A 模式分片回传）
- `UsbSignSession`（B 模式会话状态机，含 timeout/校验）

## 4.1 A 模式（扫码分片帧）
- 当前实现已支持将 `SignIntentV1/SignResultV1` 按 `maxPayloadChars` 分片。
- 每帧包含：`sessionId/intendId/index/total/frameHash`，用于重组校验。
- 目标是保证低端设备摄像头场景下也能稳定传输大 payload。

## 4.2 B 模式（USB 会话状态机）
- 当前实现状态：`init -> request_ready -> request_sent -> reply_received -> verified -> done`。
- 失败态：`timeout/failed`，并回传会话级错误。
- 会话强校验 `sessionId + intentId`，防串包和跨请求污染。
- 已补 `challengeEcho` 握手字段，支持请求-回包一致性校验。

## 4.3 设备桥接层（可联调）
- 已新增 `PollingQrFramesBridge`：用于 A 模式的“展示请求帧 + 轮询扫码回传帧”闭环。
- 已新增 `UsbByteSessionBridge`：用于 B 模式的“字节流收发 -> USB 会话桥”闭环。
- 已新增硬件适配器：`WebSerialLineTransport`、`WebHidPacketTransport`。
- 设计目标：先统一 SDK 驱动面，再按厂商接具体摄像头/串口/HID 实现，避免重复改协议层。

## 5. 统一收益
- 降低硬件端攻击面与审计复杂度。
- A/B 模式共用数据模型，减少协议分叉。
- 保证主网域与插件域都走同一签名入口。

## 6. 部署形态
- Desktop：动态库/静态库接入。
- Android：`AAR + native .so`。
- iOS：`XCFramework`。
- 要求：同一设备签名输入输出协议不变（`SignIntentV1/SignResultV1`）。

## 7. 当前接线状态（Wallet SDK）
- TS 已完成：`createTransferSignerFromKeyLite(...)` 可直接接 `walletTransferWithSigner(...)`。
- Rust 已完成：
  - `wallet_transfer_with_key_lite_signer(...)`
  - `wallet_transfer_with_key_lite_signer_and_status(...)`
  - `sign_transfer_request_with_key_lite(...)`
  - `wallet_transfer_with_airgap_qr_bridge_and_status(...)`
  - `wallet_transfer_with_usb_session_bridge_and_status(...)`
- 含义：`key-sdk-lite` 在 TS/Rust 两侧都已可直连一站式交易闭环（`build -> sign -> submit -> track`），后续仅需替换真实硬件驱动实现，不需要改协议层。

## 8. Rust A/B 模式最小能力（已落地）
- A 模式（扫码分片）：
  - `encode_sign_intent_frames(...)`
  - `decode_sign_intent_from_frames(...)`
  - `encode_sign_result_frames(...)`
  - `decode_sign_result_from_frames(...)`
  - `sign_intent_via_airgap_qr_shards(...)`
- B 模式（USB 会话）：
  - `UsbSignSession`（`init/request_sent/reply_received/verified/done/failed/timeout`）
  - `sign_intent_via_usb_session(...)`
  - 校验：`session_id + intent_id + challenge_echo`
- 桥接抽象：
  - `QrFramesBridge`
  - `UsbSessionBridge`
- 设备桥接实现（Rust，已落）：
  - `PollingQrFramesBridge`（轮询扫码回传帧）
  - `UsbByteSessionBridge`（字节流桥接 USB 会话）
- 传输适配器（Rust，已落）：
  - `WebSerialLineTransport`（行协议串口）
  - `WebHidPacketTransport`（包协议 HID）
