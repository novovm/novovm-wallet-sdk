import {
  AoemCapabilityMap,
  AoemProofProvider,
  KycMode,
  LocalZkProofType,
  LocalDataProtectResult,
  LocalDataProtectionPolicy,
  LocalDataRecoverResult,
  LocalDataSeal,
  UserChangePasswordInput,
  UserProfile,
  UserRegisterInput,
  UserUpdateProfileInput,
  ZkProofBundle
} from "./types";

interface LocalRecord {
  cipherText: string;
  nonce: string;
  seal: LocalDataSeal;
  policy: LocalDataProtectionPolicy;
}

interface UserRecord {
  profile: UserProfile;
  passwordHash: string;
  saltB64: string;
  policy: LocalDataProtectionPolicy;
  data: Map<string, LocalRecord>;
}

interface UserRecordSnapshot {
  profile: UserProfile;
  passwordHash: string;
  saltB64: string;
  policy: LocalDataProtectionPolicy;
  data: Array<[string, LocalRecord]>;
}

interface LocalSecuritySnapshot {
  version: "v1";
  nextUserSeq: number;
  users: Array<[string, UserRecordSnapshot]>;
}

export interface SimpleKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class LocalSecurityManager {
  private users = new Map<string, UserRecord>();
  private nextUserSeq = 0;
  private aoemProofProvider?: AoemProofProvider;

  constructor(input?: { aoemProofProvider?: AoemProofProvider }) {
    this.aoemProofProvider = input?.aoemProofProvider;
  }

  setAoemProofProvider(provider?: AoemProofProvider): void {
    this.aoemProofProvider = provider;
  }

  async getAoemCapabilities(): Promise<AoemCapabilityMap | undefined> {
    if (!this.aoemProofProvider?.getCapabilities) {
      return undefined;
    }
    return this.aoemProofProvider.getCapabilities();
  }

  async registerUser(input: UserRegisterInput): Promise<UserProfile> {
    if (!input.password || input.password.length < 8) {
      throw new Error("password must be at least 8 chars");
    }
    this.nextUserSeq += 1;
    const userId = `usr_${Date.now()}_${this.nextUserSeq}`;
    const salt = randomBytes(16);
    const passwordHash = await hashPassword(input.password, salt);
    const kycMode: KycMode = input.kycMode ?? "none";
    const profile: UserProfile = {
      userId,
      ucaId: input.ucaId,
      username: input.username,
      displayName: input.displayName,
      email: input.email,
      phone: input.phone,
      locale: input.locale,
      kycMode,
      kycStatus: kycMode === "none" ? "none" : "pending",
      updatedAt: new Date().toISOString()
    };
    this.users.set(userId, {
      profile,
      passwordHash,
      saltB64: bytesToBase64(salt),
      policy: defaultPolicy(),
      data: new Map<string, LocalRecord>()
    });
    return profile;
  }

  getUserProfile(userId: string): UserProfile | undefined {
    return this.users.get(userId)?.profile;
  }

  findUserProfileByUca(ucaId: string): UserProfile | undefined {
    for (const rec of this.users.values()) {
      if (rec.profile.ucaId === ucaId) {
        return rec.profile;
      }
    }
    return undefined;
  }

  async updateUserProfile(input: UserUpdateProfileInput): Promise<UserProfile> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    if (input.displayName !== undefined) {
      rec.profile.displayName = input.displayName;
    }
    if (input.email !== undefined) {
      rec.profile.email = input.email;
    }
    if (input.phone !== undefined) {
      rec.profile.phone = input.phone;
    }
    if (input.avatarUrl !== undefined) {
      rec.profile.avatarUrl = input.avatarUrl;
    }
    if (input.locale !== undefined) {
      rec.profile.locale = input.locale;
    }
    rec.profile.updatedAt = new Date().toISOString();
    return rec.profile;
  }

  async setKycPreference(input: {
    userId: string;
    kycMode: KycMode;
    consent?: boolean;
  }): Promise<{ updated: boolean; profile: UserProfile }> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    rec.profile.kycMode = input.kycMode;
    rec.profile.kycStatus = input.kycMode === "none" ? "none" : "pending";
    rec.profile.updatedAt = new Date().toISOString();
    return { updated: true, profile: rec.profile };
  }

  async changePassword(input: UserChangePasswordInput): Promise<{ updated: boolean }> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    if (input.newPassword.length < 8) {
      throw new Error("new password must be at least 8 chars");
    }
    const saltBytes = base64ToBytes(rec.saltB64);
    const ok = await verifyPassword(input.oldPassword, saltBytes, rec.passwordHash);
    if (!ok) {
      throw new Error("old password mismatch");
    }
    const oldPolicy = rec.policy;
    const oldKey = await deriveAesKey(input.oldPassword, saltBytes, oldPolicy);

    const newSalt = randomBytes(16);
    const newPolicy = rec.policy;
    const newHash = await hashPassword(input.newPassword, newSalt);
    const newKey = await deriveAesKey(input.newPassword, newSalt, newPolicy);

    if (input.reencryptLocalData ?? true) {
      const reencrypted = new Map<string, LocalRecord>();
      for (const [dataId, item] of rec.data.entries()) {
        const plain = await decryptWithKey(oldKey, dataId, item.cipherText, item.nonce);
        const protectedData = await encryptWithKey(
          newKey,
          rec.profile.userId,
          dataId,
          plain,
          item.policy.mode
        );
        reencrypted.set(dataId, {
          cipherText: protectedData.cipherText,
          nonce: protectedData.nonce,
          seal: protectedData.seal,
          policy: item.policy
        });
      }
      rec.data = reencrypted;
    }

    rec.passwordHash = newHash;
    rec.saltB64 = bytesToBase64(newSalt);
    rec.profile.updatedAt = new Date().toISOString();
    return { updated: true };
  }

  getLocalDataProtectionPolicy(userId: string): LocalDataProtectionPolicy {
    const rec = this.users.get(userId);
    if (!rec) {
      throw new Error("user not found");
    }
    return rec.policy;
  }

  setLocalDataProtectionPolicy(userId: string, policy: LocalDataProtectionPolicy): { updated: boolean } {
    const rec = this.users.get(userId);
    if (!rec) {
      throw new Error("user not found");
    }
    rec.policy = policy;
    rec.profile.updatedAt = new Date().toISOString();
    return { updated: true };
  }

  async protectLocalData(input: {
    userId: string;
    password: string;
    dataId: string;
    plainText: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<LocalDataProtectResult> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    const saltBytes = base64ToBytes(rec.saltB64);
    const ok = await verifyPassword(input.password, saltBytes, rec.passwordHash);
    if (!ok) {
      throw new Error("password mismatch");
    }
    const policy = input.policyOverride ?? rec.policy;
    const key = await deriveAesKey(input.password, saltBytes, policy);
    const enc = await encryptWithKey(
      key,
      rec.profile.userId,
      input.dataId,
      input.plainText,
      policy.mode
    );
    rec.data.set(input.dataId, {
      cipherText: enc.cipherText,
      nonce: enc.nonce,
      seal: enc.seal,
      policy
    });
    return {
      dataId: input.dataId,
      cipherText: enc.cipherText,
      nonce: enc.nonce,
      tag: undefined,
      seal: enc.seal
    };
  }

  async recoverLocalData(input: {
    userId: string;
    password: string;
    dataId: string;
  }): Promise<LocalDataRecoverResult> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    const item = rec.data.get(input.dataId);
    if (!item) {
      throw new Error("data not found");
    }
    const saltBytes = base64ToBytes(rec.saltB64);
    const ok = await verifyPassword(input.password, saltBytes, rec.passwordHash);
    if (!ok) {
      throw new Error("password mismatch");
    }
    const key = await deriveAesKey(input.password, saltBytes, item.policy);
    const plain = await decryptWithKey(key, input.dataId, item.cipherText, item.nonce);
    return { dataId: input.dataId, plainText: plain };
  }

  getLocalDataSeal(input: { userId: string; dataId: string }): LocalDataSeal {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    const item = rec.data.get(input.dataId);
    if (!item) {
      throw new Error("data not found");
    }
    return item.seal;
  }

  async generateLocalDataZkProof(input: {
    userId: string;
    dataId: string;
    challenge: string;
    proofType?: LocalZkProofType;
  }): Promise<ZkProofBundle> {
    const rec = this.users.get(input.userId);
    if (!rec) {
      throw new Error("user not found");
    }
    const seal = this.getLocalDataSeal({ userId: input.userId, dataId: input.dataId });
    const proofType = resolveProofType(input.proofType, rec.policy.zkProofType);
    const commitment = seal.commitment ?? seal.cipherHash;
    const publicInputsHash = await sha256Hex(input.challenge);

    if (rec.policy.aoemPreferred !== false) {
      const aoemBundle = await this.tryGenerateAoemProof({
        proofType,
        userId: input.userId,
        dataId: input.dataId,
        challenge: input.challenge,
        commitment,
        publicInputsHash
      });
      if (aoemBundle) {
        return aoemBundle;
      }
    }

    const proof = await sha256Base64(
      `novovm_local_zk_stub|${input.userId}|${input.dataId}|${input.challenge}|${commitment}|${proofType}`
    );
    return {
      proofType,
      proof,
      publicInputsHash
    };
  }

  async verifyLocalDataZkProof(input: {
    userId: string;
    dataId: string;
    challenge: string;
    proofBundle: ZkProofBundle;
  }): Promise<{ valid: boolean }> {
    const aoemVerified = await this.tryVerifyAoemProof(input.proofBundle);
    if (typeof aoemVerified === "boolean") {
      return { valid: aoemVerified };
    }
    const expected = await this.generateLocalDataZkProof({
      userId: input.userId,
      dataId: input.dataId,
      challenge: input.challenge,
      proofType: normalizeProofType(input.proofBundle.proofType) ?? "bulletproof"
    });
    return { valid: expected.proof === input.proofBundle.proof };
  }

  private async tryGenerateAoemProof(input: {
    proofType: LocalZkProofType;
    userId: string;
    dataId: string;
    challenge: string;
    commitment: string;
    publicInputsHash: string;
  }): Promise<ZkProofBundle | null> {
    if (!this.aoemProofProvider) {
      return null;
    }
    if (this.aoemProofProvider.getCapabilities) {
      const caps = await this.aoemProofProvider.getCapabilities();
      if (!caps[input.proofType]) {
        return null;
      }
    }
    const bundle = await this.aoemProofProvider.generateProof(input);
    return bundle ?? null;
  }

  private async tryVerifyAoemProof(proofBundle: ZkProofBundle): Promise<boolean | null> {
    if (!this.aoemProofProvider?.verifyProof) {
      return null;
    }
    const isAoemBundle =
      proofBundle.proofType === "aoem_bulletproof_v1" ||
      proofBundle.proofType === "aoem_ringct_v1" ||
      proofBundle.proofType === "aoem_groth16_v1";
    if (!isAoemBundle) {
      return null;
    }
    const out = await this.aoemProofProvider.verifyProof(proofBundle);
    return typeof out === "boolean" ? out : null;
  }

  exportSnapshot(): string {
    const snapshot: LocalSecuritySnapshot = {
      version: "v1",
      nextUserSeq: this.nextUserSeq,
      users: Array.from(this.users.entries()).map(([userId, rec]) => [
        userId,
        {
          profile: rec.profile,
          passwordHash: rec.passwordHash,
          saltB64: rec.saltB64,
          policy: rec.policy,
          data: Array.from(rec.data.entries())
        }
      ])
    };
    return JSON.stringify(snapshot);
  }

  static importSnapshot(snapshotJson: string): LocalSecurityManager {
    const parsed = JSON.parse(snapshotJson) as LocalSecuritySnapshot;
    if (parsed.version !== "v1") {
      throw new Error(`unsupported snapshot version: ${String(parsed.version)}`);
    }
    const mgr = new LocalSecurityManager();
    mgr.nextUserSeq = parsed.nextUserSeq;
    for (const [userId, rec] of parsed.users) {
      mgr.users.set(userId, {
        profile: rec.profile,
        passwordHash: rec.passwordHash,
        saltB64: rec.saltB64,
        policy: rec.policy,
        data: new Map(rec.data)
      });
    }
    return mgr;
  }

  saveToStorage(storage: SimpleKeyValueStorage, key: string): void {
    storage.setItem(key, this.exportSnapshot());
  }

  static loadFromStorage(storage: SimpleKeyValueStorage, key: string): LocalSecurityManager {
    const raw = storage.getItem(key);
    if (!raw) {
      return new LocalSecurityManager();
    }
    return LocalSecurityManager.importSnapshot(raw);
  }
}

function normalizeProofType(raw?: string): LocalZkProofType | null {
  if (!raw) {
    return null;
  }
  const v = raw.toLowerCase();
  if (v === "bulletproof" || v === "aoem_bulletproof_v1") {
    return "bulletproof";
  }
  if (v === "ringct" || v === "aoem_ringct_v1") {
    return "ringct";
  }
  if (v === "groth16" || v === "aoem_groth16_v1") {
    return "groth16";
  }
  return null;
}

function resolveProofType(
  requestType: LocalZkProofType | undefined,
  policyType: LocalDataProtectionPolicy["zkProofType"]
): LocalZkProofType {
  if (requestType) {
    return requestType;
  }
  const fromPolicy = normalizeProofType(policyType);
  return fromPolicy ?? "bulletproof";
}

function defaultPolicy(): LocalDataProtectionPolicy {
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

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const raw = concatBytes(salt, new TextEncoder().encode(password));
  const digest = await getCrypto().subtle.digest("SHA-256", toArrayBuffer(raw));
  return bytesToBase64(new Uint8Array(digest));
}

async function verifyPassword(password: string, salt: Uint8Array, expectedHash: string): Promise<boolean> {
  const now = await hashPassword(password, salt);
  return now === expectedHash;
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

async function encryptWithKey(
  key: CryptoKey,
  userId: string,
  dataId: string,
  plainText: string,
  mode: LocalDataProtectionPolicy["mode"]
): Promise<{ cipherText: string; nonce: string; seal: LocalDataSeal }> {
  const nonce = randomBytes(12);
  const cipher = await getCrypto().subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(nonce),
      additionalData: toArrayBuffer(new TextEncoder().encode(dataId))
    },
    key,
    toArrayBuffer(new TextEncoder().encode(plainText))
  );
  const cipherBytes = new Uint8Array(cipher);
  const cipherText = bytesToBase64(cipherBytes);
  const cipherHash = await sha256Hex(cipherBytes);

  const commitment =
    mode === "aead"
      ? undefined
      : await sha256Hex(`novovm_local_commitment|${userId}|${dataId}|${cipherHash}`);

  return {
    cipherText,
    nonce: bytesToBase64(nonce),
    seal: {
      dataId,
      commitment,
      cipherHash,
      policyVersion: "v1"
    }
  };
}

async function decryptWithKey(
  key: CryptoKey,
  dataId: string,
  cipherText: string,
  nonce: string
): Promise<string> {
  const plain = await getCrypto().subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(base64ToBytes(nonce)),
      additionalData: toArrayBuffer(new TextEncoder().encode(dataId))
    },
    key,
    toArrayBuffer(base64ToBytes(cipherText))
  );
  return new TextDecoder().decode(new Uint8Array(plain));
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const digest = await getCrypto().subtle.digest("SHA-256", toArrayBuffer(bytes));
  return toHex(new Uint8Array(digest));
}

async function sha256Base64(input: string): Promise<string> {
  const digest = await getCrypto()
    .subtle
    .digest("SHA-256", toArrayBuffer(new TextEncoder().encode(input)));
  return bytesToBase64(new Uint8Array(digest));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(bytes.byteLength);
  out.set(bytes);
  return out.buffer;
}

function toHex(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) {
    s += b.toString(16).padStart(2, "0");
  }
  return s;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let bin = "";
    for (const b of bytes) {
      bin += String.fromCharCode(b);
    }
    return btoa(bin);
  }
  const maybeBuffer = (globalThis as { Buffer?: { from: (src: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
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
