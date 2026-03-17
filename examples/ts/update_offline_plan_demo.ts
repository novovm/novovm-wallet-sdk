import { createHash } from "crypto";
import {
  executeOfflineUpdatePlan,
  prepareOfflineUpdatePlan,
  PreparedPackageUpdate
} from "../../packages/sdk-ts/src/update_engine";

function sha256Hex(input: Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

function buildArtifactKey(name: string, version: string, platform: string): string {
  return `${name}@${version}@${platform}`;
}

async function main(): Promise<void> {
  const platform = "win-x64";
  const artifactPayload = new TextEncoder().encode("novovm-wallet-sdk-demo-artifact");
  const artifactSha = sha256Hex(artifactPayload);
  const manifest = {
    schema_version: "1",
    channel: "stable",
    released_at: "2026-03-17T00:00:00Z",
    min_updater_version: "1.0.0",
    packages: [
      {
        name: "wallet-sdk-ts",
        version: "0.1.1",
        semver_level: "patch",
        artifacts: [
          {
            platform,
            url: "https://example.invalid/wallet-sdk-ts-0.1.1.tgz",
            sha256: artifactSha,
            size_bytes: artifactPayload.byteLength
          }
        ],
        compat: {
          abi: "v1",
          requires: ["novovm_getMethodDomain", "novovm_getSurfaceMap"]
        }
      }
    ],
    rollback: {
      previous_manifest_url: "https://example.invalid/manifest-prev.json"
    }
  };
  const manifestJson = JSON.stringify(manifest);

  const plan = await prepareOfflineUpdatePlan({
    manifestJson,
    manifestSig: bytesToBase64(new Uint8Array([1, 2, 3])), // demo only
    manifestSigEncoding: "base64",
    runtime: {
      updaterVersion: "1.0.0",
      currentVersions: { "wallet-sdk-ts": "1.0.0" },
      supportedMethods: ["novovm_getMethodDomain", "novovm_getSurfaceMap"],
      abi: "v1",
      platform
    },
    policy: {
      autoUpgradeEnabled: true,
      channel: "stable",
      allowMajorUpgrade: false,
      offlineBundleOnly: true
    },
    artifactsB64: {
      [buildArtifactKey("wallet-sdk-ts", "0.1.1", platform)]: bytesToBase64(artifactPayload)
    },
    signatureVerifier: async () => true // demo: replace with real verifier
  });

  const result = await executeOfflineUpdatePlan(plan, {
    captureSnapshot: async () => ({ activeVersion: "1.0.0" }),
    activatePackage: async (pkg: PreparedPackageUpdate) => {
      process.stdout.write(`activate ${pkg.name}@${pkg.toVersion}\n`);
    },
    rollbackToSnapshot: async (snapshot) => {
      process.stdout.write(`rollback to snapshot ${JSON.stringify(snapshot)}\n`);
    }
  });

  process.stdout.write(JSON.stringify({ plan, result }, null, 2) + "\n");
}

main().catch((err) => {
  process.stderr.write(String(err?.stack ?? err) + "\n");
  process.exitCode = 1;
});

