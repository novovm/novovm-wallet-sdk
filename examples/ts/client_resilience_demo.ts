import { WalletSdkClient } from "../../packages/sdk-ts/src";

async function main() {
  const endpoint = process.env.NOVOVM_RPC || "http://127.0.0.1:9899";
  const client = new WalletSdkClient({
    endpoint,
    retryPolicy: {
      maxAttempts: 3,
      baseDelayMs: 200,
      maxDelayMs: 1200
    },
    circuitBreakerPolicy: {
      failureThreshold: 3,
      openMs: 5000
    }
  });

  try {
    const chainId = await client.ethChainId();
    console.log("ethChainId=", chainId);
  } catch (err) {
    console.error("ethChainId failed:", err);
  }

  // Demonstrate circuit open behavior by calling an endpoint that may fail repeatedly.
  const badClient = new WalletSdkClient({
    endpoint: "http://127.0.0.1:1",
    retryPolicy: { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 300 },
    circuitBreakerPolicy: { failureThreshold: 2, openMs: 3000 }
  });
  for (let i = 0; i < 4; i += 1) {
    try {
      await badClient.ethChainId();
    } catch (err) {
      console.log(`attempt=${i + 1}`, String(err));
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
