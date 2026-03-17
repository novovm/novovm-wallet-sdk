import {
  KeyAlgorithm,
  KeyBackupPackage,
  KeyGenerateInput,
  KeyImportInput,
  KeyOrigin,
  KeyQuery,
  KeyStorageMode,
  LocalDataProtectionPolicy,
  ManagedKeyMeta,
  PersonaKeyProfile,
  SecretEncoding,
  WalletDomainOrExternal
} from "./types";

interface KeyRecord {
  meta: ManagedKeyMeta;
  cipherText: string;
  nonce: string;
  saltB64: string;
  policy: LocalDataProtectionPolicy;
}

interface KeyRecordSnapshot {
  meta: ManagedKeyMeta;
  cipherText: string;
  nonce: string;
  saltB64: string;
  policy: LocalDataProtectionPolicy;
}

interface KeyManagerSnapshot {
  version: "v1";
  nextSeq: number;
  keys: Array<[string, KeyRecordSnapshot]>;
}

export interface KeySnapshotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class KeyManager {
  private nextSeq = 0;
  private keys = new Map<string, KeyRecord>();

  async generateKey(input: KeyGenerateInput & {
    password: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<ManagedKeyMeta> {
    ensurePassword(input.password);
    const algorithm = resolveAlgorithm(input.algorithm, input.domain);
    const secret = randomBytes(secretLengthByAlgorithm(algorithm));
    return this.addKeyFromSecret({
      input,
      password: input.password,
      secret,
      origin: "generated",
      policyOverride: input.policyOverride
    });
  }

  async importKey(input: KeyImportInput & {
    password: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<ManagedKeyMeta> {
    ensurePassword(input.password);
    const secret = decodeSecretMaterial(input.secretMaterial, input.secretEncoding);
    if (secret.byteLength < 16) {
      throw new Error("secret material too short");
    }
    return this.addKeyFromSecret({
      input,
      password: input.password,
      secret,
      origin: "imported",
      policyOverride: input.policyOverride,
      publicHint: sanitizeOptional(input.publicHint),
      addressHint: sanitizeOptional(input.addressHint)
    });
  }

  getKeyMeta(keyId: string): ManagedKeyMeta | undefined {
    const rec = this.keys.get(normalizeKeyId(keyId));
    return rec ? cloneMeta(rec.meta) : undefined;
  }

  listKeys(query?: KeyQuery): ManagedKeyMeta[] {
    const domain = query?.domain;
    const chainNamespace = query?.chainNamespace?.trim().toLowerCase();
    const chainId = query?.chainId?.trim().toLowerCase();
    const algorithm = query?.algorithm;
    return Array.from(this.keys.values())
      .map((x) => x.meta)
      .filter((x) => (query?.ucaId ? x.ucaId === query.ucaId : true))
      .filter((x) => (domain ? x.domain === domain : true))
      .filter((x) => (chainNamespace ? x.chainNamespace === chainNamespace : true))
      .filter((x) => (chainId ? x.chainId.toLowerCase() === chainId : true))
      .filter((x) => (algorithm ? x.algorithm === algorithm : true))
      .map((x) => cloneMeta(x))
      .sort((a, b) => a.keyId.localeCompare(b.keyId));
  }

  setDefaultKey(keyId: string): ManagedKeyMeta {
    const target = this.requireKey(keyId);
    for (const rec of this.keys.values()) {
      const sameScope =
        rec.meta.ucaId === target.meta.ucaId &&
        rec.meta.domain === target.meta.domain &&
        rec.meta.chainNamespace === target.meta.chainNamespace &&
        rec.meta.chainId === target.meta.chainId;
      if (sameScope) {
        rec.meta.isDefault = rec.meta.keyId === target.meta.keyId;
        rec.meta.updatedAt = new Date().toISOString();
      }
    }
    return cloneMeta(this.requireKey(keyId).meta);
  }

  deleteKey(keyId: string): { removed: boolean } {
    const normalized = normalizeKeyId(keyId);
    const existing = this.keys.get(normalized);
    if (!existing) {
      return { removed: false };
    }
    this.keys.delete(normalized);
    if (existing.meta.isDefault) {
      const fallback = this.findFallback(existing.meta);
      if (fallback) {
        fallback.meta.isDefault = true;
        fallback.meta.updatedAt = new Date().toISOString();
      }
    }
    return { removed: true };
  }

  async rotateKey(input: {
    keyId: string;
    password: string;
    keepOld?: boolean;
    newLabel?: string;
    setDefault?: boolean;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<{ oldKeyId: string; newKey: ManagedKeyMeta }> {
    const old = this.requireKey(input.keyId);
    const newKey = await this.generateKey({
      password: input.password,
      policyOverride: input.policyOverride,
      ucaId: old.meta.ucaId,
      domain: old.meta.domain,
      chainNamespace: old.meta.chainNamespace,
      chainId: old.meta.chainId,
      algorithm: old.meta.algorithm,
      keyProfile: old.meta.keyProfile,
      storageMode: old.meta.storageMode,
      setDefault: input.setDefault ?? true,
      label: sanitizeOptional(input.newLabel) ?? old.meta.label,
      tags: old.meta.tags
    });
    if (!(input.keepOld ?? false)) {
      this.deleteKey(old.meta.keyId);
    }
    return { oldKeyId: old.meta.keyId, newKey };
  }

  async exportEncryptedBackup(input: {
    keyId: string;
    password: string;
    exportPassword: string;
  }): Promise<KeyBackupPackage> {
    ensurePassword(input.password);
    ensurePassword(input.exportPassword);
    const rec = this.requireKey(input.keyId);
    const secret = await this.decryptSecret(rec, input.password);
    const backupSalt = randomBytes(16);
    const backupPolicy = defaultKeyPolicy();
    const backupKey = await deriveAesKey(input.exportPassword, backupSalt, backupPolicy);
    const backupNonce = randomBytes(12);
    const backupCipher = await getCrypto().subtle.encrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(backupNonce),
        additionalData: toArrayBuffer(new TextEncoder().encode(rec.meta.keyId))
      },
      backupKey,
      toArrayBuffer(secret)
    );
    return {
      version: "v1",
      exportedAt: new Date().toISOString(),
      keyMeta: cloneMeta(rec.meta),
      cipherText: bytesToBase64(new Uint8Array(backupCipher)),
      nonce: bytesToBase64(backupNonce),
      saltB64: bytesToBase64(backupSalt)
    };
  }

  async importEncryptedBackup(input: {
    backup: KeyBackupPackage;
    exportPassword: string;
    storePassword: string;
    setDefault?: boolean;
    labelOverride?: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<ManagedKeyMeta> {
    ensurePassword(input.exportPassword);
    ensurePassword(input.storePassword);
    const backup = input.backup;
    if (backup.version !== "v1") {
      throw new Error(`unsupported backup version: ${backup.version}`);
    }
    const backupSalt = base64ToBytes(backup.saltB64);
    const backupPolicy = defaultKeyPolicy();
    const backupKey = await deriveAesKey(input.exportPassword, backupSalt, backupPolicy);
    const plain = await getCrypto().subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(base64ToBytes(backup.nonce)),
        additionalData: toArrayBuffer(new TextEncoder().encode(backup.keyMeta.keyId))
      },
      backupKey,
      toArrayBuffer(base64ToBytes(backup.cipherText))
    );
    const secret = new Uint8Array(plain);
    return this.addKeyFromSecret({
      input: {
        ucaId: backup.keyMeta.ucaId,
        domain: backup.keyMeta.domain,
        chainNamespace: backup.keyMeta.chainNamespace,
        chainId: backup.keyMeta.chainId,
        algorithm: backup.keyMeta.algorithm,
        keyProfile: backup.keyMeta.keyProfile,
        label: sanitizeOptional(input.labelOverride) ?? backup.keyMeta.label,
        setDefault: input.setDefault ?? backup.keyMeta.isDefault,
        tags: backup.keyMeta.tags,
        storageMode: backup.keyMeta.storageMode,
        extra: backup.keyMeta.extra
      },
      password: input.storePassword,
      secret,
      origin: "imported",
      policyOverride: input.policyOverride,
      publicHint: backup.keyMeta.publicHint,
      addressHint: backup.keyMeta.addressHint
    });
  }

  async revealSecret(input: {
    keyId: string;
    password: string;
    format?: "hex" | "base64";
  }): Promise<string> {
    const rec = this.requireKey(input.keyId);
    const secret = await this.decryptSecret(rec, input.password);
    if (input.format === "hex") {
      return toHex(secret);
    }
    return bytesToBase64(secret);
  }

  exportSnapshot(): string {
    const snapshot: KeyManagerSnapshot = {
      version: "v1",
      nextSeq: this.nextSeq,
      keys: Array.from(this.keys.entries(), ([id, rec]) => [
        id,
        {
          meta: cloneMeta(rec.meta),
          cipherText: rec.cipherText,
          nonce: rec.nonce,
          saltB64: rec.saltB64,
          policy: clonePolicy(rec.policy)
        }
      ])
    };
    return JSON.stringify(snapshot);
  }

  static importSnapshot(snapshotJson: string): KeyManager {
    const parsed = JSON.parse(snapshotJson) as KeyManagerSnapshot;
    if (parsed.version !== "v1") {
      throw new Error(`unsupported snapshot version: ${String((parsed as { version?: unknown }).version)}`);
    }
    const out = new KeyManager();
    out.nextSeq = parsed.nextSeq;
    for (const [id, rec] of parsed.keys) {
      out.keys.set(id, {
        meta: cloneMeta(rec.meta),
        cipherText: rec.cipherText,
        nonce: rec.nonce,
        saltB64: rec.saltB64,
        policy: clonePolicy(rec.policy)
      });
    }
    return out;
  }

  saveToStorage(storage: KeySnapshotStorage, key: string): void {
    storage.setItem(key, this.exportSnapshot());
  }

  static loadFromStorage(storage: KeySnapshotStorage, key: string): KeyManager {
    const raw = storage.getItem(key);
    if (!raw) {
      return new KeyManager();
    }
    return KeyManager.importSnapshot(raw);
  }

  private async addKeyFromSecret(input: {
    input: Omit<KeyImportInput, "secretMaterial" | "secretEncoding"> | KeyGenerateInput;
    password: string;
    secret: Uint8Array;
    origin: KeyOrigin;
    policyOverride?: LocalDataProtectionPolicy;
    publicHint?: string;
    addressHint?: string;
  }): Promise<ManagedKeyMeta> {
    this.nextSeq += 1;
    const now = new Date().toISOString();
    const domain = input.input.domain;
    const chainNamespace = resolveChainNamespace(domain, input.input.chainNamespace);
    const chainId = sanitizeOptional(input.input.chainId) ?? defaultChainId(domain, chainNamespace);
    const algorithm = resolveAlgorithm(input.input.algorithm, domain);
    const keyProfile: PersonaKeyProfile = input.input.keyProfile ?? "classic";
    const storageMode: KeyStorageMode = input.input.storageMode ?? "device_local";
    const keyId = `key_${Date.now()}_${this.nextSeq}`;
    const policy = clonePolicy(input.policyOverride ?? defaultKeyPolicy());
    const salt = randomBytes(16);
    const aesKey = await deriveAesKey(input.password, salt, policy);
    const nonce = randomBytes(12);
    const cipher = await getCrypto().subtle.encrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(nonce),
        additionalData: toArrayBuffer(new TextEncoder().encode(keyId))
      },
      aesKey,
      toArrayBuffer(input.secret)
    );

    const derivedHash = await sha256Hex(input.secret);
    const meta: ManagedKeyMeta = {
      keyId,
      ucaId: sanitizeOptional(input.input.ucaId),
      domain,
      chainNamespace,
      chainId,
      algorithm,
      keyProfile,
      origin: input.origin,
      storageMode,
      label: sanitizeOptional(input.input.label),
      tags: dedupeTags(input.input.tags),
      isDefault: false,
      publicHint: sanitizeOptional(input.publicHint) ?? `pkh_${derivedHash.slice(0, 24)}`,
      addressHint:
        sanitizeOptional(input.addressHint) ??
        deriveAddressHint(domain, chainNamespace, derivedHash),
      extra: cloneMetadata(input.input.extra),
      createdAt: now,
      updatedAt: now
    };

    const rec: KeyRecord = {
      meta,
      cipherText: bytesToBase64(new Uint8Array(cipher)),
      nonce: bytesToBase64(nonce),
      saltB64: bytesToBase64(salt),
      policy
    };
    this.keys.set(keyId, rec);

    const setDefault = input.input.setDefault ?? !this.hasDefault(meta);
    if (setDefault) {
      this.setDefaultKey(keyId);
    }
    return cloneMeta(this.requireKey(keyId).meta);
  }

  private hasDefault(meta: ManagedKeyMeta): boolean {
    for (const rec of this.keys.values()) {
      if (
        rec.meta.ucaId === meta.ucaId &&
        rec.meta.domain === meta.domain &&
        rec.meta.chainNamespace === meta.chainNamespace &&
        rec.meta.chainId === meta.chainId &&
        rec.meta.isDefault
      ) {
        return true;
      }
    }
    return false;
  }

  private findFallback(meta: ManagedKeyMeta): KeyRecord | undefined {
    for (const rec of this.keys.values()) {
      if (
        rec.meta.ucaId === meta.ucaId &&
        rec.meta.domain === meta.domain &&
        rec.meta.chainNamespace === meta.chainNamespace &&
        rec.meta.chainId === meta.chainId
      ) {
        return rec;
      }
    }
    return undefined;
  }

  private requireKey(keyId: string): KeyRecord {
    const normalized = normalizeKeyId(keyId);
    const rec = this.keys.get(normalized);
    if (!rec) {
      throw new Error(`key not found: ${normalized}`);
    }
    return rec;
  }

  private async decryptSecret(rec: KeyRecord, password: string): Promise<Uint8Array> {
    ensurePassword(password);
    const aesKey = await deriveAesKey(password, base64ToBytes(rec.saltB64), rec.policy);
    const plain = await getCrypto().subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(base64ToBytes(rec.nonce)),
        additionalData: toArrayBuffer(new TextEncoder().encode(rec.meta.keyId))
      },
      aesKey,
      toArrayBuffer(base64ToBytes(rec.cipherText))
    );
    return new Uint8Array(plain);
  }
}

function resolveAlgorithm(input: KeyAlgorithm | undefined, domain: WalletDomainOrExternal | undefined): KeyAlgorithm {
  if (input) {
    return input;
  }
  if (domain === "evm_plugin" || domain === "external_chain") {
    return "secp256k1";
  }
  return "ed25519";
}

function secretLengthByAlgorithm(algorithm: KeyAlgorithm): number {
  if (algorithm === "mldsa") {
    return 64;
  }
  return 32;
}

function resolveChainNamespace(domain: WalletDomainOrExternal | undefined, raw?: string): string {
  const v = sanitizeOptional(raw);
  if (v) {
    return v.toLowerCase();
  }
  if (domain === "evm_plugin") {
    return "eip155";
  }
  if (domain === "novovm_mainnet") {
    return "novovm";
  }
  return "external";
}

function defaultChainId(domain: WalletDomainOrExternal | undefined, chainNamespace: string): string {
  if (domain === "evm_plugin" || chainNamespace === "eip155") {
    return "1";
  }
  if (domain === "novovm_mainnet" || chainNamespace === "novovm") {
    return "mainnet";
  }
  return "default";
}

function deriveAddressHint(
  domain: WalletDomainOrExternal | undefined,
  chainNamespace: string,
  derivedHashHex: string
): string {
  if (domain === "evm_plugin" || chainNamespace === "eip155") {
    return `0x${derivedHashHex.slice(0, 40)}`;
  }
  return `${chainNamespace}_${derivedHashHex.slice(0, 32)}`;
}

function decodeSecretMaterial(material: string, encoding?: SecretEncoding): Uint8Array {
  if (!material || material.trim().length === 0) {
    throw new Error("secret material required");
  }
  const selected = encoding ?? "hex";
  if (selected === "hex") {
    return hexToBytes(material.trim());
  }
  if (selected === "base64") {
    return base64ToBytes(material.trim());
  }
  return new TextEncoder().encode(material);
}

function ensurePassword(password: string): void {
  if (!password || password.length < 8) {
    throw new Error("password must be at least 8 chars");
  }
}

function normalizeKeyId(keyId: string): string {
  const x = keyId.trim();
  if (!x) {
    throw new Error("keyId required");
  }
  return x;
}

function defaultKeyPolicy(): LocalDataProtectionPolicy {
  return {
    mode: "aead",
    kdf: {
      algorithm: "argon2id",
      memoryKb: 65536,
      timeCost: 3,
      parallelism: 1
    },
    deviceBinding: true,
    aoemPreferred: true,
    zkProofType: "none"
  };
}

function clonePolicy(policy: LocalDataProtectionPolicy): LocalDataProtectionPolicy {
  return JSON.parse(JSON.stringify(policy)) as LocalDataProtectionPolicy;
}

function cloneMeta(meta: ManagedKeyMeta): ManagedKeyMeta {
  return JSON.parse(JSON.stringify(meta)) as ManagedKeyMeta;
}

function dedupeTags(tags?: string[]): string[] | undefined {
  if (!tags) {
    return undefined;
  }
  const out = Array.from(
    new Set(
      tags
        .map((x) => x.trim())
        .filter((x) => x.length > 0)
    )
  );
  return out.length > 0 ? out : undefined;
}

function sanitizeOptional(v?: string): string | undefined {
  if (v === undefined) {
    return undefined;
  }
  const out = v.trim();
  return out.length > 0 ? out : undefined;
}

function cloneMetadata(input?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!input) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
}

function getCrypto(): Crypto {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c || !c.subtle) {
    throw new Error("WebCrypto unavailable in runtime");
  }
  return c;
}

function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  getCrypto().getRandomValues(out);
  return out;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  policy: LocalDataProtectionPolicy
): Promise<CryptoKey> {
  const baseKey = await getCrypto().subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const iterations = Math.max(120_000, (policy.kdf.timeCost ?? 3) * 120_000);
  return getCrypto().subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: toArrayBuffer(salt),
      iterations
    },
    baseKey,
    {
      name: "AES-GCM",
      length: 256
    },
    false,
    ["encrypt", "decrypt"]
  );
}

async function sha256Hex(input: Uint8Array | string): Promise<string> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const digest = await getCrypto().subtle.digest("SHA-256", toArrayBuffer(bytes));
  return toHex(new Uint8Array(digest));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(bytes.byteLength);
  out.set(bytes);
  return out.buffer;
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(v: string): Uint8Array {
  const cleaned = v.startsWith("0x") ? v.slice(2) : v;
  if (cleaned.length === 0 || cleaned.length % 2 !== 0) {
    throw new Error("invalid hex");
  }
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    const n = Number.parseInt(cleaned.slice(i, i + 2), 16);
    if (Number.isNaN(n)) {
      throw new Error("invalid hex");
    }
    out[i / 2] = n;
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
    Buffer?: {
      from: (src: Uint8Array) => { toString: (enc: string) => string };
    };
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
