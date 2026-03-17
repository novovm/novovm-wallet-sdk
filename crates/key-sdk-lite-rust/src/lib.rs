#![forbid(unsafe_code)]

use anyhow::{bail, Context, Result};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiteAssetRef {
    pub domain: String,
    pub chain: String,
    pub standard: String,
    pub asset_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignIntentV1 {
    pub version: String,
    pub intent_id: String,
    pub domain: String,
    pub chain: String,
    pub uca_id: Option<String>,
    pub from: Option<String>,
    pub to: String,
    pub amount: String,
    pub asset: LiteAssetRef,
    pub nonce: String,
    pub payload_hash: String,
    pub policy_hash: String,
    pub challenge: String,
    pub expires_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignResultV1 {
    pub version: String,
    pub intent_id: String,
    pub algorithm: String,
    pub signature: String,
    pub pubkey_hint: Option<String>,
    pub device_id: Option<String>,
    pub attestation: Option<String>,
    pub signed_at_ms: u64,
}

pub trait KeyLiteSigner {
    fn verify_intent(&self, intent: &SignIntentV1, now_ms: u64) -> Result<()>;
    fn render_review(&self, intent: &SignIntentV1) -> Vec<String>;
    fn sign_intent(&self, intent: &SignIntentV1) -> Result<SignResultV1>;
}

pub fn verify_sign_intent_v1(intent: &SignIntentV1, now_ms: u64) -> Result<()> {
    if intent.payload_hash.is_empty() || intent.challenge.is_empty() {
        bail!("INVALID_PAYLOAD");
    }
    if intent.expires_at_ms <= now_ms {
        bail!("INTENT_EXPIRED");
    }
    Ok(())
}

pub fn default_review_lines(intent: &SignIntentV1) -> Vec<String> {
    vec![
        format!("domain: {}", intent.domain),
        format!("chain: {}", intent.chain),
        format!("to: {}", intent.to),
        format!("amount: {}", intent.amount),
        format!("asset: {}:{}", intent.asset.standard, intent.asset.asset_id),
        format!("nonce: {}", intent.nonce),
    ]
}

pub struct StatelessLiteSigner<F>
where
    F: Fn(&SignIntentV1) -> Result<SignResultV1> + Send + Sync,
{
    sign_fn: F,
}

impl<F> StatelessLiteSigner<F>
where
    F: Fn(&SignIntentV1) -> Result<SignResultV1> + Send + Sync,
{
    pub fn new(sign_fn: F) -> Self {
        Self { sign_fn }
    }
}

impl<F> KeyLiteSigner for StatelessLiteSigner<F>
where
    F: Fn(&SignIntentV1) -> Result<SignResultV1> + Send + Sync,
{
    fn verify_intent(&self, intent: &SignIntentV1, now_ms: u64) -> Result<()> {
        verify_sign_intent_v1(intent, now_ms)
    }

    fn render_review(&self, intent: &SignIntentV1) -> Vec<String> {
        default_review_lines(intent)
    }

    fn sign_intent(&self, intent: &SignIntentV1) -> Result<SignResultV1> {
        (self.sign_fn)(intent)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignShardFrameV1 {
    pub version: String,
    pub frame_type: String,
    pub session_id: String,
    pub intent_id: String,
    pub index: usize,
    pub total: usize,
    pub payload: String,
    pub frame_hash: String,
}

pub fn encode_sign_intent_frames(
    intent: &SignIntentV1,
    session_id: &str,
    max_payload_chars: usize,
) -> Result<Vec<String>> {
    encode_sharded_json(
        "sign_intent_v1",
        &intent.intent_id,
        session_id,
        intent,
        max_payload_chars,
    )
}

pub fn decode_sign_intent_from_frames(frames: &[String]) -> Result<SignIntentV1> {
    decode_sharded_json("sign_intent_v1", frames)
}

pub fn encode_sign_result_frames(
    sign_result: &SignResultV1,
    session_id: &str,
    max_payload_chars: usize,
) -> Result<Vec<String>> {
    encode_sharded_json(
        "sign_result_v1",
        &sign_result.intent_id,
        session_id,
        sign_result,
        max_payload_chars,
    )
}

pub fn decode_sign_result_from_frames(frames: &[String]) -> Result<SignResultV1> {
    decode_sharded_json("sign_result_v1", frames)
}

fn encode_sharded_json<T: Serialize>(
    frame_type: &str,
    intent_id: &str,
    session_id: &str,
    payload: &T,
    max_payload_chars: usize,
) -> Result<Vec<String>> {
    let payload_json =
        serde_json::to_string(payload).context("serialize payload for sharded frame failed")?;
    let chunks = split_payload_chars(
        &payload_json,
        normalize_max_payload_chars(max_payload_chars),
    );
    let total = chunks.len();
    let mut frames = Vec::with_capacity(total);
    for (index, chunk) in chunks.into_iter().enumerate() {
        let frame_hash = build_frame_hash(frame_type, session_id, intent_id, index, total, &chunk);
        let frame = SignShardFrameV1 {
            version: "1".to_string(),
            frame_type: frame_type.to_string(),
            session_id: session_id.to_string(),
            intent_id: intent_id.to_string(),
            index,
            total,
            payload: chunk,
            frame_hash,
        };
        frames.push(serde_json::to_string(&frame).context("serialize shard frame json failed")?);
    }
    Ok(frames)
}

fn decode_sharded_json<T: DeserializeOwned>(expected_type: &str, frames: &[String]) -> Result<T> {
    if frames.is_empty() {
        bail!("EMPTY_FRAMES");
    }
    let parsed: Vec<SignShardFrameV1> = frames
        .iter()
        .map(|x| serde_json::from_str::<SignShardFrameV1>(x).context("decode frame failed"))
        .collect::<Result<Vec<_>>>()?;

    let first = parsed.first().context("EMPTY_FRAMES")?;
    if first.frame_type != expected_type {
        bail!("FRAME_TYPE_MISMATCH");
    }
    let total = first.total;
    let first_session_id = first.session_id.clone();
    let first_intent_id = first.intent_id.clone();
    if total == 0 {
        bail!("INVALID_TOTAL");
    }
    let mut merged: Vec<Option<String>> = vec![None; total];

    for frame in parsed {
        if frame.frame_type != expected_type {
            bail!("FRAME_TYPE_MISMATCH");
        }
        if frame.session_id != first_session_id
            || frame.intent_id != first_intent_id
            || frame.total != total
        {
            bail!("FRAME_META_MISMATCH");
        }
        if frame.index >= total {
            bail!("FRAME_INDEX_OUT_OF_RANGE");
        }
        let expected_hash = build_frame_hash(
            &frame.frame_type,
            &frame.session_id,
            &frame.intent_id,
            frame.index,
            frame.total,
            &frame.payload,
        );
        if frame.frame_hash != expected_hash {
            bail!("FRAME_HASH_MISMATCH");
        }
        merged[frame.index] = Some(frame.payload);
    }

    let payload = merged
        .into_iter()
        .enumerate()
        .map(|(i, item)| item.with_context(|| format!("MISSING_FRAME_{}", i)))
        .collect::<Result<Vec<String>>>()?
        .join("");
    let out =
        serde_json::from_str::<T>(&payload).context("decode merged sharded payload failed")?;
    Ok(out)
}

fn normalize_max_payload_chars(max_payload_chars: usize) -> usize {
    max_payload_chars.max(64)
}

fn split_payload_chars(payload: &str, max_payload_chars: usize) -> Vec<String> {
    let chars: Vec<char> = payload.chars().collect();
    if chars.is_empty() {
        return vec![String::new()];
    }
    let mut chunks = Vec::new();
    let mut start = 0usize;
    while start < chars.len() {
        let end = (start + max_payload_chars).min(chars.len());
        chunks.push(chars[start..end].iter().collect::<String>());
        start = end;
    }
    chunks
}

fn build_frame_hash(
    frame_type: &str,
    session_id: &str,
    intent_id: &str,
    index: usize,
    total: usize,
    payload: &str,
) -> String {
    fnv1a64_hex(&format!(
        "{}|{}|{}|{}|{}|{}",
        frame_type, session_id, intent_id, index, total, payload
    ))
}

fn fnv1a64_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in input.as_bytes() {
        hash ^= u64::from(*b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum UsbSessionState {
    Init,
    RequestReady,
    RequestSent,
    ReplyReceived,
    Verified,
    Done,
    Failed,
    Timeout,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsbSessionRequestV1 {
    pub version: String,
    pub session_id: String,
    pub intent_id: String,
    pub challenge: String,
    pub intent: SignIntentV1,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsbSessionReplyV1 {
    pub version: String,
    pub session_id: String,
    pub intent_id: String,
    pub challenge_echo: String,
    pub sign_result: SignResultV1,
}

#[derive(Debug, Clone)]
pub struct UsbSignSession {
    intent: SignIntentV1,
    session_id: String,
    timeout_ms: u64,
    created_at_ms: u64,
    state: UsbSessionState,
}

impl UsbSignSession {
    pub fn new(intent: SignIntentV1, session_id: String, timeout_ms: u64) -> Self {
        Self {
            intent,
            session_id,
            timeout_ms: timeout_ms.max(1),
            created_at_ms: now_ms(),
            state: UsbSessionState::Init,
        }
    }

    pub fn state(&self) -> UsbSessionState {
        self.state.clone()
    }

    pub fn session_id(&self) -> &str {
        &self.session_id
    }

    pub fn build_request(&mut self) -> UsbSessionRequestV1 {
        self.state = UsbSessionState::RequestReady;
        self.state = UsbSessionState::RequestSent;
        UsbSessionRequestV1 {
            version: "1".to_string(),
            session_id: self.session_id.clone(),
            intent_id: self.intent.intent_id.clone(),
            challenge: self.intent.challenge.clone(),
            intent: self.intent.clone(),
        }
    }

    pub fn consume_reply(&mut self, reply: UsbSessionReplyV1, now_ms: u64) -> Result<SignResultV1> {
        self.check_timeout(now_ms)?;
        self.state = UsbSessionState::ReplyReceived;
        if reply.session_id != self.session_id {
            self.state = UsbSessionState::Failed;
            bail!("USB_SESSION_ID_MISMATCH");
        }
        if reply.intent_id != self.intent.intent_id {
            self.state = UsbSessionState::Failed;
            bail!("USB_INTENT_ID_MISMATCH");
        }
        if reply.challenge_echo != self.intent.challenge {
            self.state = UsbSessionState::Failed;
            bail!("USB_CHALLENGE_ECHO_MISMATCH");
        }
        if reply.sign_result.intent_id != self.intent.intent_id {
            self.state = UsbSessionState::Failed;
            bail!("USB_SIGN_RESULT_INTENT_ID_MISMATCH");
        }
        self.state = UsbSessionState::Verified;
        self.state = UsbSessionState::Done;
        Ok(reply.sign_result)
    }

    fn check_timeout(&mut self, now_ms: u64) -> Result<()> {
        if now_ms > self.created_at_ms.saturating_add(self.timeout_ms) {
            self.state = UsbSessionState::Timeout;
            bail!("USB_SESSION_TIMEOUT");
        }
        Ok(())
    }
}

pub trait QrFramesBridge {
    fn show_request_frames(&self, frames: &[String]) -> Result<()>;
    fn poll_response_frames(&self, timeout_ms: u64) -> Result<Vec<String>>;
}

pub trait UsbSessionBridge {
    fn exchange_packet(&self, request_packet: &str, timeout_ms: u64) -> Result<String>;
}

pub struct PollingQrFramesBridge<FS, FP>
where
    FS: Fn(&str, usize, usize) -> Result<()>,
    FP: Fn(u64) -> Result<Option<String>>,
{
    show_frame: FS,
    poll_frame: FP,
    poll_interval_ms: u64,
}

impl<FS, FP> PollingQrFramesBridge<FS, FP>
where
    FS: Fn(&str, usize, usize) -> Result<()>,
    FP: Fn(u64) -> Result<Option<String>>,
{
    pub fn new(show_frame: FS, poll_frame: FP, poll_interval_ms: u64) -> Self {
        Self {
            show_frame,
            poll_frame,
            poll_interval_ms: poll_interval_ms.max(1),
        }
    }
}

impl<FS, FP> QrFramesBridge for PollingQrFramesBridge<FS, FP>
where
    FS: Fn(&str, usize, usize) -> Result<()>,
    FP: Fn(u64) -> Result<Option<String>>,
{
    fn show_request_frames(&self, frames: &[String]) -> Result<()> {
        let total = frames.len();
        if total == 0 {
            bail!("EMPTY_REQUEST_FRAMES");
        }
        for (index, frame) in frames.iter().enumerate() {
            (self.show_frame)(frame, index, total)?;
        }
        Ok(())
    }

    fn poll_response_frames(&self, timeout_ms: u64) -> Result<Vec<String>> {
        let timeout_ms = timeout_ms.max(1);
        let start = now_ms();
        let mut frame_map: HashMap<usize, String> = HashMap::new();
        let mut expected_total: Option<usize> = None;

        loop {
            let now = now_ms();
            if now > start.saturating_add(timeout_ms) {
                bail!("QR_RESPONSE_TIMEOUT");
            }

            let remaining_ms = start.saturating_add(timeout_ms).saturating_sub(now).max(1);
            if let Some(raw_frame) = (self.poll_frame)(remaining_ms)? {
                let frame: SignShardFrameV1 =
                    serde_json::from_str(&raw_frame).context("decode qr response frame failed")?;
                if frame.frame_type != "sign_result_v1" {
                    std::thread::sleep(Duration::from_millis(self.poll_interval_ms));
                    continue;
                }
                let expected_hash = build_frame_hash(
                    &frame.frame_type,
                    &frame.session_id,
                    &frame.intent_id,
                    frame.index,
                    frame.total,
                    &frame.payload,
                );
                if frame.frame_hash != expected_hash {
                    bail!("QR_FRAME_HASH_MISMATCH");
                }
                if frame.index >= frame.total {
                    bail!("QR_FRAME_INDEX_OUT_OF_RANGE");
                }

                match expected_total {
                    None => expected_total = Some(frame.total),
                    Some(total) if total != frame.total => bail!("QR_FRAME_TOTAL_MISMATCH"),
                    _ => {}
                }

                frame_map.insert(frame.index, raw_frame);

                if let Some(total) = expected_total {
                    if frame_map.len() == total {
                        let mut ordered = Vec::with_capacity(total);
                        for i in 0..total {
                            let frame_raw = frame_map
                                .remove(&i)
                                .with_context(|| format!("MISSING_QR_FRAME_{}", i))?;
                            ordered.push(frame_raw);
                        }
                        return Ok(ordered);
                    }
                }
            }

            std::thread::sleep(Duration::from_millis(self.poll_interval_ms));
        }
    }
}

pub trait UsbPacketTransport {
    fn exchange_json(&self, request_packet: &str, timeout_ms: u64) -> Result<String>;
}

pub struct UsbByteSessionBridge<T>
where
    T: UsbPacketTransport,
{
    transport: T,
}

impl<T> UsbByteSessionBridge<T>
where
    T: UsbPacketTransport,
{
    pub fn new(transport: T) -> Self {
        Self { transport }
    }
}

impl<T> UsbSessionBridge for UsbByteSessionBridge<T>
where
    T: UsbPacketTransport,
{
    fn exchange_packet(&self, request_packet: &str, timeout_ms: u64) -> Result<String> {
        self.transport.exchange_json(request_packet, timeout_ms)
    }
}

pub trait SerialLineIo {
    fn write_line(&self, line: &str) -> Result<()>;
    fn read_line(&self, timeout_ms: u64) -> Result<String>;
}

pub struct WebSerialLineTransport<T>
where
    T: SerialLineIo,
{
    io: T,
}

impl<T> WebSerialLineTransport<T>
where
    T: SerialLineIo,
{
    pub fn new(io: T) -> Self {
        Self { io }
    }
}

impl<T> UsbPacketTransport for WebSerialLineTransport<T>
where
    T: SerialLineIo,
{
    fn exchange_json(&self, request_packet: &str, timeout_ms: u64) -> Result<String> {
        self.io.write_line(request_packet)?;
        self.io.read_line(timeout_ms)
    }
}

pub trait HidPacketIo {
    fn write_packet(&self, payload: &[u8]) -> Result<()>;
    fn read_packet(&self, timeout_ms: u64) -> Result<Vec<u8>>;
}

pub struct WebHidPacketTransport<T>
where
    T: HidPacketIo,
{
    io: T,
}

impl<T> WebHidPacketTransport<T>
where
    T: HidPacketIo,
{
    pub fn new(io: T) -> Self {
        Self { io }
    }
}

impl<T> UsbPacketTransport for WebHidPacketTransport<T>
where
    T: HidPacketIo,
{
    fn exchange_json(&self, request_packet: &str, timeout_ms: u64) -> Result<String> {
        self.io.write_packet(request_packet.as_bytes())?;
        let out = self.io.read_packet(timeout_ms)?;
        let text = String::from_utf8(out).context("decode hid packet utf8 failed")?;
        Ok(text)
    }
}

pub fn sign_intent_via_airgap_qr_shards<B: QrFramesBridge>(
    bridge: &B,
    intent: &SignIntentV1,
    max_payload_chars: usize,
    timeout_ms: u64,
) -> Result<SignResultV1> {
    verify_sign_intent_v1(intent, now_ms())?;
    let session_id = default_session_id("qr", &intent.intent_id);
    let request_frames = encode_sign_intent_frames(intent, &session_id, max_payload_chars)?;
    bridge.show_request_frames(&request_frames)?;
    let response_frames = bridge.poll_response_frames(timeout_ms.max(1))?;
    let sign_result = decode_sign_result_from_frames(&response_frames)?;
    if sign_result.intent_id != intent.intent_id {
        bail!("SIGN_RESULT_INTENT_ID_MISMATCH");
    }
    Ok(sign_result)
}

pub fn sign_intent_via_usb_session<B: UsbSessionBridge>(
    bridge: &B,
    intent: &SignIntentV1,
    timeout_ms: u64,
) -> Result<SignResultV1> {
    let now = now_ms();
    verify_sign_intent_v1(intent, now)?;
    let mut session = UsbSignSession::new(
        intent.clone(),
        default_session_id("usb", &intent.intent_id),
        timeout_ms,
    );
    let request = session.build_request();
    let request_packet =
        serde_json::to_string(&request).context("serialize usb request packet failed")?;
    let response_packet = bridge.exchange_packet(&request_packet, timeout_ms.max(1))?;
    let response: UsbSessionReplyV1 =
        serde_json::from_str(&response_packet).context("decode usb response packet failed")?;
    session.consume_reply(response, now_ms())
}

fn default_session_id(prefix: &str, intent_id: &str) -> String {
    let now = now_ms();
    let hash = fnv1a64_hex(&format!("{}|{}|{}", prefix, intent_id, now));
    format!("{}_{}", prefix, hash)
}

fn now_ms() -> u64 {
    u64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_else(|_| Duration::from_millis(0))
            .as_millis(),
    )
    .unwrap_or(u64::MAX)
}
