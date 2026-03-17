# NOVOVM Key SDK Lite Panorama (2026-03-17)

## 1. Positioning
- `key-sdk-lite` is the minimal capability layer for hardware keys.
- Relationship with `wallet-sdk`: same protocol (`SignIntentV1`), different responsibility boundary.

## 2. Responsibility Boundary
- `wallet-sdk`: build tx, route domain, quote, and broadcast.
- `key-sdk-lite`: verify intent, render review, sign, and return signature result.
- `key-sdk-lite` runs offline by default and does not depend on network services.

## 3. Mode Support
- A: air-gap QR
- B: USB-C direct
- C: local signing (implemented in wallet-sdk local signer; key-sdk-lite keeps `local` mode in router for unified API shape)

## 4. Unified Interfaces
- `verifyIntent(intent)`
- `renderReview(intent)`
- `signIntent(intent)`
- `sign(intent, mode)` for `airgap_qr/usb_c/local`
- QR and JSON encode/decode for `SignIntentV1` and `SignResultV1`
- `UsbSignSession` for B-mode session state (with timeout and validation)

## 5. A Mode (Fragmented QR Frames)
- Supports fragmenting `SignIntentV1/SignResultV1` by `maxPayloadChars`.
- Per-frame metadata:
  - `sessionId`
  - `intentId`
  - `index`
  - `total`
  - `frameHash`
- Target: stable transfer for large payloads on low-end camera devices.

## 6. B Mode (USB Session State Machine)
- State flow:
  - `init -> request_ready -> request_sent -> reply_received -> verified -> done`
- Error states:
  - `timeout`
  - `failed`
- Strong validation:
  - `sessionId + intentId`
  - optional `challengeEcho`

## 7. Device Bridge Layer
- `PollingQrFramesBridge` for A-mode request/response frame loop.
- `UsbByteSessionBridge` for B-mode byte-stream bridge.
- Hardware adapters:
  - `WebSerialLineTransport`
  - `WebHidPacketTransport`

## 8. Deployment Shapes
- Desktop: dynamic or static library integration
- Android: `AAR + native .so`
- iOS: `XCFramework`
- Requirement: stable protocol I/O (`SignIntentV1/SignResultV1`) across platforms.

## 9. Current Wiring Status
- TS:
  - `createTransferSignerFromKeyLite(...)` can plug into `walletTransferWithSigner(...)`.
- Rust:
  - `wallet_transfer_with_key_lite_signer(...)`
  - `wallet_transfer_with_key_lite_signer_and_status(...)`
  - `wallet_transfer_with_airgap_qr_bridge_and_status(...)`
  - `wallet_transfer_with_usb_session_bridge_and_status(...)`

Result: one-call transfer path (`build -> sign -> submit -> track`) is already wired in both TS and Rust.
