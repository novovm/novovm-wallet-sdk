import {
  PersonaBindInput,
  PersonaBinding,
  PersonaKeyProfile,
  PersonaRef,
  UcaCreateInput,
  UcaProfile,
  UcaUpdateInput,
  WalletDomainOrExternal
} from "./types";

export interface AccountSnapshotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface UcaRecord {
  profile: UcaProfile;
}

interface AccountSnapshot {
  version: "v1";
  nextUcaSeq: number;
  ucas: Array<[string, UcaRecord]>;
  personas: Array<[string, PersonaBinding]>;
}

export class AccountManager {
  private nextUcaSeq = 0;
  private ucas = new Map<string, UcaRecord>();
  private personas = new Map<string, PersonaBinding>();

  createUca(input?: UcaCreateInput): UcaProfile {
    this.nextUcaSeq += 1;
    const now = new Date().toISOString();
    const ucaId = sanitizeUcaId(input?.ucaId) ?? `uca_${Date.now()}_${this.nextUcaSeq}`;
    if (this.ucas.has(ucaId)) {
      throw new Error(`uca already exists: ${ucaId}`);
    }
    const profile: UcaProfile = {
      ucaId,
      displayName: sanitizeOptional(input?.displayName),
      locale: sanitizeOptional(input?.locale),
      tags: dedupeTags(input?.tags),
      metadata: cloneMetadata(input?.metadata),
      createdAt: now,
      updatedAt: now
    };
    this.ucas.set(ucaId, { profile });
    return cloneUcaProfile(profile);
  }

  getUca(ucaId: string): UcaProfile | undefined {
    const rec = this.requireUcaOptional(ucaId);
    return rec ? cloneUcaProfile(rec.profile) : undefined;
  }

  listUcas(): UcaProfile[] {
    return Array.from(this.ucas.values(), (x) => cloneUcaProfile(x.profile)).sort((a, b) => a.ucaId.localeCompare(b.ucaId));
  }

  updateUca(input: UcaUpdateInput): UcaProfile {
    const rec = this.requireUca(input.ucaId);
    if (input.displayName !== undefined) {
      rec.profile.displayName = sanitizeOptional(input.displayName);
    }
    if (input.locale !== undefined) {
      rec.profile.locale = sanitizeOptional(input.locale);
    }
    if (input.tags !== undefined) {
      rec.profile.tags = dedupeTags(input.tags);
    }
    if (input.metadata !== undefined) {
      rec.profile.metadata = cloneMetadata(input.metadata);
    }
    rec.profile.updatedAt = new Date().toISOString();
    return cloneUcaProfile(rec.profile);
  }

  deleteUca(ucaId: string): { removed: boolean; removedPersonaCount: number } {
    if (!this.ucas.delete(ucaId)) {
      return { removed: false, removedPersonaCount: 0 };
    }
    let removedPersonaCount = 0;
    for (const [personaId, persona] of this.personas.entries()) {
      if (persona.ucaId === ucaId) {
        this.personas.delete(personaId);
        removedPersonaCount += 1;
      }
    }
    return { removed: true, removedPersonaCount };
  }

  bindPersona(input: PersonaBindInput): PersonaBinding {
    const uca = this.requireUca(input.ucaId);
    const chainNamespace = resolveChainNamespace(input.domain, input.chainNamespace);
    const chainId = ensureRequired("chainId", input.chainId);
    const normalizedAddress = normalizeAddress(input.domain, chainNamespace, input.address);
    const personaId = toPersonaId(input.domain, chainNamespace, chainId, normalizedAddress);
    const now = new Date().toISOString();

    const existing = this.personas.get(personaId);
    if (existing && existing.ucaId !== input.ucaId) {
      throw new Error(
        `persona already bound to another uca: persona=${personaId}, uca=${existing.ucaId}`
      );
    }

    const profile = normalizeKeyProfile(input.keyProfile);
    const binding: PersonaBinding = existing
      ? {
          ...existing,
          keyProfile: profile,
          label: sanitizeOptional(input.label) ?? existing.label,
          extra: input.extra !== undefined ? cloneMetadata(input.extra) : existing.extra,
          updatedAt: now
        }
      : {
          personaId,
          ucaId: input.ucaId,
          domain: input.domain,
          chainNamespace,
          chainId,
          address: normalizedAddress,
          keyProfile: profile,
          label: sanitizeOptional(input.label),
          isDefault: false,
          extra: cloneMetadata(input.extra),
          createdAt: now,
          updatedAt: now
        };

    this.personas.set(personaId, binding);
    if (input.setDefault || !this.hasDefaultPersonaInScope(input.ucaId, input.domain, chainNamespace, chainId)) {
      this.setDefaultPersona(personaId);
    }
    uca.profile.updatedAt = now;
    return clonePersonaBinding(this.requirePersona(personaId));
  }

  unbindPersona(ref: PersonaRef): { removed: boolean } {
    const personaId = this.resolvePersonaId(ref);
    const existing = this.personas.get(personaId);
    if (!existing) {
      return { removed: false };
    }
    this.personas.delete(personaId);
    if (existing.isDefault) {
      const fallback = this.findFallbackPersona(existing);
      if (fallback) {
        fallback.isDefault = true;
        fallback.updatedAt = new Date().toISOString();
      }
    }
    const rec = this.requireUcaOptional(existing.ucaId);
    if (rec) {
      rec.profile.updatedAt = new Date().toISOString();
    }
    return { removed: true };
  }

  setDefaultPersonaByRef(ref: PersonaRef): PersonaBinding {
    const personaId = this.resolvePersonaId(ref);
    return this.setDefaultPersona(personaId);
  }

  getPersona(ref: PersonaRef): PersonaBinding | undefined {
    const personaId = this.resolvePersonaId(ref);
    const persona = this.personas.get(personaId);
    return persona ? clonePersonaBinding(persona) : undefined;
  }

  listPersonas(input?: {
    ucaId?: string;
    domain?: WalletDomainOrExternal;
    chainNamespace?: string;
    chainId?: string;
  }): PersonaBinding[] {
    const domain = input?.domain;
    const chainNamespace = input?.chainNamespace?.trim().toLowerCase();
    const chainId = input?.chainId?.trim().toLowerCase();
    return Array.from(this.personas.values())
      .filter((p) => (input?.ucaId ? p.ucaId === input.ucaId : true))
      .filter((p) => (domain ? p.domain === domain : true))
      .filter((p) => (chainNamespace ? p.chainNamespace === chainNamespace : true))
      .filter((p) => (chainId ? p.chainId.toLowerCase() === chainId : true))
      .map((p) => clonePersonaBinding(p))
      .sort((a, b) => a.personaId.localeCompare(b.personaId));
  }

  resolveUcaByPersona(ref: PersonaRef): UcaProfile | undefined {
    const personaId = this.resolvePersonaId(ref);
    const binding = this.personas.get(personaId);
    if (!binding) {
      return undefined;
    }
    return cloneUcaProfile(this.requireUca(binding.ucaId).profile);
  }

  exportSnapshot(): string {
    const snapshot: AccountSnapshot = {
      version: "v1",
      nextUcaSeq: this.nextUcaSeq,
      ucas: Array.from(this.ucas.entries(), ([id, rec]) => [id, { profile: cloneUcaProfile(rec.profile) }]),
      personas: Array.from(this.personas.entries(), ([id, rec]) => [id, clonePersonaBinding(rec)])
    };
    return JSON.stringify(snapshot);
  }

  static importSnapshot(snapshotJson: string): AccountManager {
    const parsed = JSON.parse(snapshotJson) as AccountSnapshot;
    if (parsed.version !== "v1") {
      throw new Error(`unsupported snapshot version: ${String((parsed as { version?: unknown }).version)}`);
    }
    const out = new AccountManager();
    out.nextUcaSeq = parsed.nextUcaSeq;
    for (const [id, rec] of parsed.ucas) {
      out.ucas.set(id, { profile: cloneUcaProfile(rec.profile) });
    }
    for (const [id, rec] of parsed.personas) {
      out.personas.set(id, clonePersonaBinding(rec));
    }
    return out;
  }

  saveToStorage(storage: AccountSnapshotStorage, key: string): void {
    storage.setItem(key, this.exportSnapshot());
  }

  static loadFromStorage(storage: AccountSnapshotStorage, key: string): AccountManager {
    const raw = storage.getItem(key);
    if (!raw) {
      return new AccountManager();
    }
    return AccountManager.importSnapshot(raw);
  }

  private setDefaultPersona(personaId: string): PersonaBinding {
    const target = this.requirePersona(personaId);
    for (const item of this.personas.values()) {
      if (
        item.ucaId === target.ucaId &&
        item.domain === target.domain &&
        item.chainNamespace === target.chainNamespace &&
        item.chainId === target.chainId
      ) {
        item.isDefault = item.personaId === target.personaId;
        item.updatedAt = new Date().toISOString();
      }
    }
    return clonePersonaBinding(this.requirePersona(personaId));
  }

  private hasDefaultPersonaInScope(
    ucaId: string,
    domain: WalletDomainOrExternal,
    chainNamespace: string,
    chainId: string
  ): boolean {
    for (const item of this.personas.values()) {
      if (
        item.ucaId === ucaId &&
        item.domain === domain &&
        item.chainNamespace === chainNamespace &&
        item.chainId === chainId &&
        item.isDefault
      ) {
        return true;
      }
    }
    return false;
  }

  private findFallbackPersona(deleted: PersonaBinding): PersonaBinding | undefined {
    for (const item of this.personas.values()) {
      if (
        item.ucaId === deleted.ucaId &&
        item.domain === deleted.domain &&
        item.chainNamespace === deleted.chainNamespace &&
        item.chainId === deleted.chainId
      ) {
        return item;
      }
    }
    return undefined;
  }

  private resolvePersonaId(ref: PersonaRef): string {
    const chainNamespace = resolveChainNamespace(ref.domain, ref.chainNamespace);
    const chainId = ensureRequired("chainId", ref.chainId);
    const address = normalizeAddress(ref.domain, chainNamespace, ref.address);
    return toPersonaId(ref.domain, chainNamespace, chainId, address);
  }

  private requireUca(ucaId: string): UcaRecord {
    const id = sanitizeUcaId(ucaId);
    if (!id) {
      throw new Error("invalid ucaId");
    }
    const rec = this.ucas.get(id);
    if (!rec) {
      throw new Error(`uca not found: ${id}`);
    }
    return rec;
  }

  private requireUcaOptional(ucaId: string): UcaRecord | undefined {
    const id = sanitizeUcaId(ucaId);
    if (!id) {
      return undefined;
    }
    return this.ucas.get(id);
  }

  private requirePersona(personaId: string): PersonaBinding {
    const out = this.personas.get(personaId);
    if (!out) {
      throw new Error(`persona not found: ${personaId}`);
    }
    return out;
  }
}

function resolveChainNamespace(domain: WalletDomainOrExternal, raw?: string): string {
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

function normalizeAddress(domain: WalletDomainOrExternal, chainNamespace: string, address: string): string {
  const trimmed = ensureRequired("address", address);
  const shouldLowerCase = domain === "evm_plugin" || chainNamespace === "eip155";
  return shouldLowerCase ? trimmed.toLowerCase() : trimmed;
}

function normalizeKeyProfile(v?: PersonaKeyProfile): PersonaKeyProfile {
  return v ?? "classic";
}

function toPersonaId(
  domain: WalletDomainOrExternal,
  chainNamespace: string,
  chainId: string,
  address: string
): string {
  return `${domain}:${chainNamespace}:${chainId.toLowerCase()}:${address}`;
}

function sanitizeOptional(v?: string): string | undefined {
  if (v === undefined) {
    return undefined;
  }
  const x = v.trim();
  return x.length > 0 ? x : undefined;
}

function sanitizeUcaId(v?: string): string | undefined {
  const s = sanitizeOptional(v);
  if (!s) {
    return undefined;
  }
  return s.replace(/\s+/g, "_");
}

function ensureRequired(name: string, value: string): string {
  const out = sanitizeOptional(value);
  if (!out) {
    throw new Error(`${name} is required`);
  }
  return out;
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

function cloneMetadata(input?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!input) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
}

function cloneUcaProfile(input: UcaProfile): UcaProfile {
  return JSON.parse(JSON.stringify(input)) as UcaProfile;
}

function clonePersonaBinding(input: PersonaBinding): PersonaBinding {
  return JSON.parse(JSON.stringify(input)) as PersonaBinding;
}
