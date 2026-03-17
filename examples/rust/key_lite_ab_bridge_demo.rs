use anyhow::{Context, Result};
use novovm_key_sdk_lite_rust::{
    encode_sign_result_frames, sign_intent_via_airgap_qr_shards, sign_intent_via_usb_session,
    HidPacketIo, PollingQrFramesBridge, SerialLineIo, SignIntentV1, SignResultV1, SignShardFrameV1,
    UsbSessionReplyV1, UsbSessionRequestV1, UsbSessionState, WebHidPacketTransport,
    WebSerialLineTransport, UsbByteSessionBridge,
};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

fn main() -> Result<()> {
    let intent = demo_intent();

    // A-mode: QR shards + polling bridge
    let qr_queue: Arc<Mutex<VecDeque<String>>> = Arc::new(Mutex::new(VecDeque::new()));
    let q_queue = qr_queue.clone();
    let qr_bridge = PollingQrFramesBridge::new(
        move |frame, idx, total| {
            println!("[A-mode][show] frame {}/{}", idx + 1, total);
            if idx == 0 {
                let first: SignShardFrameV1 = serde_json::from_str(frame)
                    .context("decode first qr request frame failed")?;
                let signed = SignResultV1 {
                    version: "1".to_string(),
                    intent_id: first.intent_id.clone(),
                    algorithm: "secp256k1".to_string(),
                    signature: "demo_qr_signature".to_string(),
                    pubkey_hint: Some("demo_pubkey".to_string()),
                    device_id: Some("mock_qr_key".to_string()),
                    attestation: None,
                    signed_at_ms: now_ms(),
                };
                let frames = encode_sign_result_frames(&signed, &first.session_id, 96)?;
                let mut queue = q_queue.lock().map_err(|_| anyhow::anyhow!("poisoned qr queue"))?;
                queue.extend(frames);
            }
            Ok(())
        },
        {
            let q = qr_queue.clone();
            move |_remaining_ms| {
                let mut queue = q.lock().map_err(|_| anyhow::anyhow!("poisoned qr queue"))?;
                Ok(queue.pop_front())
            }
        },
        10,
    );
    let qr_signed = sign_intent_via_airgap_qr_shards(&qr_bridge, &intent, 96, 10_000)?;
    println!(
        "[A-mode] signed intent_id={} algo={} sig={}",
        qr_signed.intent_id, qr_signed.algorithm, qr_signed.signature
    );

    // B-mode: USB session + serial line transport
    let serial_transport = WebSerialLineTransport::new(MockSerialLineIo::default());
    let usb_serial_bridge = UsbByteSessionBridge::new(serial_transport);
    let usb_serial_signed = sign_intent_via_usb_session(&usb_serial_bridge, &intent, 10_000)?;
    println!(
        "[B-mode][serial] signed intent_id={} algo={} sig={}",
        usb_serial_signed.intent_id, usb_serial_signed.algorithm, usb_serial_signed.signature
    );

    // B-mode: USB session + HID packet transport
    let hid_transport = WebHidPacketTransport::new(MockHidPacketIo::default());
    let usb_hid_bridge = UsbByteSessionBridge::new(hid_transport);
    let usb_hid_signed = sign_intent_via_usb_session(&usb_hid_bridge, &intent, 10_000)?;
    println!(
        "[B-mode][hid] signed intent_id={} algo={} sig={}",
        usb_hid_signed.intent_id, usb_hid_signed.algorithm, usb_hid_signed.signature
    );

    println!(
        "[B-mode] session terminal states include {:?}/{:?}/{:?}",
        UsbSessionState::Done,
        UsbSessionState::Failed,
        UsbSessionState::Timeout
    );
    Ok(())
}

#[derive(Default)]
struct MockSerialLineIo {
    reply_line: Mutex<Option<String>>,
}

impl SerialLineIo for MockSerialLineIo {
    fn write_line(&self, line: &str) -> Result<()> {
        let req: UsbSessionRequestV1 =
            serde_json::from_str(line).context("decode serial request packet failed")?;
        let reply = UsbSessionReplyV1 {
            version: "1".to_string(),
            session_id: req.session_id,
            intent_id: req.intent_id.clone(),
            challenge_echo: req.challenge,
            sign_result: SignResultV1 {
                version: "1".to_string(),
                intent_id: req.intent_id,
                algorithm: "secp256k1".to_string(),
                signature: "demo_usb_serial_signature".to_string(),
                pubkey_hint: Some("demo_pubkey".to_string()),
                device_id: Some("mock_usb_serial_key".to_string()),
                attestation: None,
                signed_at_ms: now_ms(),
            },
        };
        let reply_packet =
            serde_json::to_string(&reply).context("encode serial reply packet failed")?;
        let mut slot = self
            .reply_line
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned serial reply slot"))?;
        *slot = Some(reply_packet);
        Ok(())
    }

    fn read_line(&self, _timeout_ms: u64) -> Result<String> {
        let mut slot = self
            .reply_line
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned serial reply slot"))?;
        slot.take().context("missing serial reply")
    }
}

#[derive(Default)]
struct MockHidPacketIo {
    reply_packet: Mutex<Option<Vec<u8>>>,
}

impl HidPacketIo for MockHidPacketIo {
    fn write_packet(&self, payload: &[u8]) -> Result<()> {
        let request_packet = std::str::from_utf8(payload).context("decode hid request utf8 failed")?;
        let req: UsbSessionRequestV1 =
            serde_json::from_str(request_packet).context("decode hid request packet failed")?;
        let reply = UsbSessionReplyV1 {
            version: "1".to_string(),
            session_id: req.session_id,
            intent_id: req.intent_id.clone(),
            challenge_echo: req.challenge,
            sign_result: SignResultV1 {
                version: "1".to_string(),
                intent_id: req.intent_id,
                algorithm: "secp256k1".to_string(),
                signature: "demo_usb_hid_signature".to_string(),
                pubkey_hint: Some("demo_pubkey".to_string()),
                device_id: Some("mock_usb_hid_key".to_string()),
                attestation: None,
                signed_at_ms: now_ms(),
            },
        };
        let reply_packet =
            serde_json::to_vec(&reply).context("encode hid reply packet failed")?;
        let mut slot = self
            .reply_packet
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned hid reply slot"))?;
        *slot = Some(reply_packet);
        Ok(())
    }

    fn read_packet(&self, _timeout_ms: u64) -> Result<Vec<u8>> {
        let mut slot = self
            .reply_packet
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned hid reply slot"))?;
        slot.take().context("missing hid reply packet")
    }
}

fn demo_intent() -> SignIntentV1 {
    SignIntentV1 {
        version: "1".to_string(),
        intent_id: "demo_intent_001".to_string(),
        domain: "novovm_mainnet".to_string(),
        chain: "novovm".to_string(),
        uca_id: Some("uca_demo".to_string()),
        from: Some("novovm_sender_demo".to_string()),
        to: "novovm_receiver_demo".to_string(),
        amount: "1".to_string(),
        asset: novovm_key_sdk_lite_rust::LiteAssetRef {
            domain: "novovm_mainnet".to_string(),
            chain: "novovm".to_string(),
            standard: "native".to_string(),
            asset_id: "NOVO".to_string(),
        },
        nonce: "0x0".to_string(),
        payload_hash: "0x1234".to_string(),
        policy_hash: "0x5678".to_string(),
        challenge: "challenge_demo".to_string(),
        expires_at_ms: now_ms() + 60_000,
    }
}

fn now_ms() -> u64 {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    u64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_else(|_| Duration::from_millis(0))
            .as_millis(),
    )
    .unwrap_or(u64::MAX)
}

