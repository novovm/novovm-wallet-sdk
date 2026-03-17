import { getAoemBridgeFromGlobal } from "./aoem_provider";
import { CoreUpgradePolicy, UpgradeChannel } from "./types";

export interface UpdateManifestArtifactV1 {
  platform: string;
  url: string;
  sha256: string;
  size_bytes: number;
}

export interface UpdateManifestCompatV1 {
  abi?: string;
  requires?: string[];
}

export interface UpdateManifestPackageV1 {
  name: string;
  version: string;
  semver_level: "patch" | "minor" | "major";
  artifacts: UpdateManifestArtifactV1[];
  compat?: UpdateManifestCompatV1;
}

export interface UpdateManifestV1 {
  schema_version: "1" | string;
  channel: UpgradeChannel | string;
  released_at: string;
  min_updater_version: string;
  packages: UpdateManifestPackageV1[];
  rollback?: {
    previous_manifest_url?: string;
  };
}

export interface UpdateRuntimeSnapshot {
  updaterVersion: string;
  currentVersions: Record<string, string>;
  supportedMethods: string[];
  abi: string;
  platform: string;
}

export interface PrepareOfflineUpdatePlanInput {
  manifestJson: string | Uint8Array;
  manifestSig: string | Uint8Array;
  manifestSigEncoding?: "base64" | "hex";
  manifestPublicKey?: string;
  runtime: UpdateRuntimeSnapshot;
  policy: CoreUpgradePolicy;
  artifactsB64: Record<string, string>;
  signatureVerifier?: (input: {
    manifestBytes: Uint8Array;
    signatureBytes: Uint8Array;
    signatureEncoding: "base64" | "hex";
    publicKey?: string;
    manifest: UpdateManifestV1;
  }) => Promise<boolean> | boolean;
}

export interface PreparedPackageUpdate {
  name: string;
  fromVersion?: string;
  toVersion: string;
  semverLevel: "patch" | "minor" | "major";
  platform: string;
  artifactKey: string;
  artifactSha256: string;
  artifactSizeBytes: number;
  artifactPayloadB64: string;
}

export interface PreparedOfflineUpdatePlan {
  schemaVersion: "1";
  channel: string;
  preparedAtUnixMs: number;
  rollbackPreviousManifestUrl?: string;
  packages: PreparedPackageUpdate[];
  warnings: string[];
}

export interface UpdateActivationHooks {
  captureSnapshot: () => Promise<unknown> | unknown;
  activatePackage: (
    pkg: PreparedPackageUpdate,
    artifactBytes: Uint8Array
  ) => Promise<void> | void;
  rollbackToSnapshot: (snapshot: unknown) => Promise<void> | void;
}

export interface OfflineUpdateExecutionResult {
  applied: boolean;
  appliedPackages: string[];
  rollbackTriggered: boolean;
  error?: string;
}

export async function prepareOfflineUpdatePlan(
  input: PrepareOfflineUpdatePlanInput
): Promise<PreparedOfflineUpdatePlan> {
  const manifestBytes = toManifestBytes(input.manifestJson);
  const manifest = parseManifest(manifestBytes);
  if (manifest.schema_version !== "1") {
    throw new Error(`unsupported manifest schema_version: ${manifest.schema_version}`);
  }
  if (input.policy.channel && manifest.channel !== input.policy.channel) {
    throw new Error(
      `manifest channel mismatch: expected=${input.policy.channel}, got=${manifest.channel}`
    );
  }
  const sigEncoding = input.manifestSigEncoding ?? "base64";
  const signatureBytes = decodeSignature(input.manifestSig, sigEncoding);
  const verified = await verifyManifestSignature({
    manifest,
    manifestBytes,
    signatureBytes,
    signatureEncoding: sigEncoding,
    publicKey: input.manifestPublicKey,
    customVerifier: input.signatureVerifier
  });
  if (!verified) {
    throw new Error("manifest signature verification failed");
  }

  const warnings: string[] = [];
  const prepared: PreparedPackageUpdate[] = [];
  for (const pkg of manifest.packages) {
    const fromVersion = input.runtime.currentVersions[pkg.name];
    if (fromVersion && fromVersion === pkg.version) {
      continue;
    }
    if (input.policy.pinnedVersion && pkg.version !== input.policy.pinnedVersion) {
      warnings.push(
        `skip package ${pkg.name}@${pkg.version}: pinnedVersion=${input.policy.pinnedVersion}`
      );
      continue;
    }
    if (!input.policy.allowMajorUpgrade && pkg.semver_level === "major") {
      throw new Error(`major upgrade rejected by policy: ${pkg.name}@${pkg.version}`);
    }
    if (
      !input.policy.allowMajorUpgrade &&
      fromVersion &&
      isMajorUpgrade(fromVersion, pkg.version)
    ) {
      throw new Error(
        `major version jump rejected by policy: ${pkg.name} ${fromVersion} -> ${pkg.version}`
      );
    }
    enforceCompat(pkg, input.runtime);

    const artifact = pickArtifact(pkg, input.runtime.platform);
    const artifactKey = makeArtifactKey(pkg.name, pkg.version, artifact.platform);
    const artifactPayloadB64 = input.artifactsB64[artifactKey];
    if (!artifactPayloadB64) {
      throw new Error(`missing artifact payload for key: ${artifactKey}`);
    }
    const artifactBytes = base64ToBytes(artifactPayloadB64);
    if (artifact.size_bytes > 0 && artifactBytes.byteLength !== artifact.size_bytes) {
      throw new Error(
        `artifact size mismatch for ${artifactKey}: expected=${artifact.size_bytes}, actual=${artifactBytes.byteLength}`
      );
    }
    const actualSha256 = await sha256Hex(artifactBytes);
    if (normalizeHex(actualSha256) !== normalizeHex(artifact.sha256)) {
      throw new Error(
        `artifact sha256 mismatch for ${artifactKey}: expected=${artifact.sha256}, actual=${actualSha256}`
      );
    }

    prepared.push({
      name: pkg.name,
      fromVersion,
      toVersion: pkg.version,
      semverLevel: pkg.semver_level,
      platform: artifact.platform,
      artifactKey,
      artifactSha256: artifact.sha256,
      artifactSizeBytes: artifact.size_bytes,
      artifactPayloadB64
    });
  }

  return {
    schemaVersion: "1",
    channel: String(manifest.channel),
    preparedAtUnixMs: Date.now(),
    rollbackPreviousManifestUrl: manifest.rollback?.previous_manifest_url,
    packages: prepared,
    warnings
  };
}

export async function executeOfflineUpdatePlan(
  plan: PreparedOfflineUpdatePlan,
  hooks: UpdateActivationHooks
): Promise<OfflineUpdateExecutionResult> {
  const snapshot = await hooks.captureSnapshot();
  const appliedPackages: string[] = [];
  try {
    for (const pkg of plan.packages) {
      const artifactBytes = base64ToBytes(pkg.artifactPayloadB64);
      await hooks.activatePackage(pkg, artifactBytes);
      appliedPackages.push(`${pkg.name}@${pkg.toVersion}`);
    }
    return {
      applied: true,
      appliedPackages,
      rollbackTriggered: false
    };
  } catch (err) {
    await hooks.rollbackToSnapshot(snapshot);
    return {
      applied: false,
      appliedPackages,
      rollbackTriggered: true,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

function toManifestBytes(v: string | Uint8Array): Uint8Array {
  if (typeof v === "string") {
    return new TextEncoder().encode(v);
  }
  return v;
}

function parseManifest(bytes: Uint8Array): UpdateManifestV1 {
  const raw = new TextDecoder().decode(bytes);
  const x = JSON.parse(raw) as UpdateManifestV1;
  if (!Array.isArray(x.packages)) {
    throw new Error("invalid manifest: packages missing");
  }
  return x;
}

function decodeSignature(
  sig: string | Uint8Array,
  encoding: "base64" | "hex"
): Uint8Array {
  if (sig instanceof Uint8Array) {
    return sig;
  }
  if (encoding === "hex") {
    return hexToBytes(sig.trim());
  }
  return base64ToBytes(sig.trim());
}

async function verifyManifestSignature(input: {
  manifest: UpdateManifestV1;
  manifestBytes: Uint8Array;
  signatureBytes: Uint8Array;
  signatureEncoding: "base64" | "hex";
  publicKey?: string;
  customVerifier?: PrepareOfflineUpdatePlanInput["signatureVerifier"];
}): Promise<boolean> {
  if (input.customVerifier) {
    const ok = await input.customVerifier({
      manifestBytes: input.manifestBytes,
      signatureBytes: input.signatureBytes,
      signatureEncoding: input.signatureEncoding,
      publicKey: input.publicKey,
      manifest: input.manifest
    });
    if (ok) {
      return true;
    }
  }
  const bridge = getAoemBridgeFromGlobal();
  if (!bridge?.verifyDigest || !input.publicKey) {
    return false;
  }
  const signatureText =
    input.signatureEncoding === "hex"
      ? bytesToHex(input.signatureBytes)
      : bytesToBase64(input.signatureBytes);
  const out = await bridge.verifyDigest({
    algorithm: "ed25519",
    messageB64: bytesToBase64(input.manifestBytes),
    signature: signatureText,
    signatureEncoding: input.signatureEncoding,
    publicKey: input.publicKey,
    domain: "novovm_wallet_sdk_update",
    chainId: String(input.manifest.channel)
  });
  return out === true;
}

function pickArtifact(
  pkg: UpdateManifestPackageV1,
  platform: string
): UpdateManifestArtifactV1 {
  const hit = pkg.artifacts.find((x) => x.platform === platform);
  if (!hit) {
    throw new Error(`artifact not found for package=${pkg.name}, platform=${platform}`);
  }
  return hit;
}

function makeArtifactKey(name: string, version: string, platform: string): string {
  return `${name}@${version}@${platform}`;
}

function enforceCompat(pkg: UpdateManifestPackageV1, runtime: UpdateRuntimeSnapshot): void {
  if (!pkg.compat) {
    return;
  }
  if (pkg.compat.abi && pkg.compat.abi !== runtime.abi) {
    throw new Error(
      `compat abi mismatch for ${pkg.name}: expected=${pkg.compat.abi}, got=${runtime.abi}`
    );
  }
  const reqs = pkg.compat.requires ?? [];
  const methods = new Set(runtime.supportedMethods);
  for (const method of reqs) {
    if (!methods.has(method)) {
      throw new Error(`compat method missing for ${pkg.name}: ${method}`);
    }
  }
}

function isMajorUpgrade(fromVersion: string, toVersion: string): boolean {
  const a = parseSemver(fromVersion);
  const b = parseSemver(toVersion);
  if (!a || !b) {
    return false;
  }
  return b.major > a.major;
}

function parseSemver(v: string): { major: number; minor: number; patch: number } | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim());
  if (!m) {
    return null;
  }
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3])
  };
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.subtle) {
    const digest = await c.subtle.digest("SHA-256", toArrayBuffer(bytes));
    return bytesToHex(new Uint8Array(digest));
  }
  const req = (globalThis as { require?: (name: string) => unknown }).require;
  if (typeof req === "function") {
    const nodeCrypto = req("crypto") as {
      createHash: (alg: string) => {
        update: (data: Uint8Array) => unknown;
        digest: (enc: "hex") => string;
      };
    };
    const h = nodeCrypto.createHash("sha256");
    h.update(bytes);
    return h.digest("hex");
  }
  throw new Error("sha256 unavailable in runtime");
}

function normalizeHex(v: string): string {
  return v.trim().toLowerCase().replace(/^0x/, "");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer) {
    return bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    );
  }
  const out = new Uint8Array(bytes.byteLength);
  out.set(bytes);
  return out.buffer;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = normalizeHex(hex);
  if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2 !== 0) {
    throw new Error("invalid hex input");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let bin = "";
    for (const b of bytes) {
      bin += String.fromCharCode(b);
    }
    return btoa(bin);
  }
  const maybeBuffer = (globalThis as {
    Buffer?: { from: (src: Uint8Array) => { toString: (enc: string) => string } };
  }).Buffer;
  if (maybeBuffer) {
    return maybeBuffer.from(bytes).toString("base64");
  }
  throw new Error("base64 encode unavailable");
}

function base64ToBytes(v: string): Uint8Array {
  if (typeof atob === "function") {
    const bin = atob(v);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  const maybeBuffer = (globalThis as {
    Buffer?: { from: (src: string, enc: string) => { length: number; [idx: number]: number } };
  }).Buffer;
  if (maybeBuffer) {
    const buf = maybeBuffer.from(v, "base64");
    const out = new Uint8Array(buf.length);
    for (let i = 0; i < buf.length; i++) {
      out[i] = buf[i];
    }
    return out;
  }
  throw new Error("base64 decode unavailable");
}
