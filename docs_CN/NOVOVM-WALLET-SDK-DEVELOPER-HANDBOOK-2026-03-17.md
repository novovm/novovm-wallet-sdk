# NOVOVM Wallet SDK 开发者手册（2026-03-17）

## 1. 定位
- 本 SDK 同时服务：
  - `[NOVOVM-MAINNET]` 主网原生能力
  - `[EVM-PLUGIN]` 插件兼容能力
  - `external_chain` 外链工具层（BTC/Solana/TON/TRON/EVM 外链）
- 原则：主网与插件并存，不是二选一。
- 独立性口径：
  - 本 SDK 是独立客户端库，可直接装在手机/桌面/服务端应用里。
  - 不强依赖本地 `superVM` 进程。
  - 默认本地完成加密/签名/证明；联网仅用于查询/广播/RPC。

### 1.1 API 对照入口（建议先看）
- 方法/入参/回参按分类速查：
  - `NOVOVM-WALLET-SDK-API-REFERENCE-2026-03-17.md`

## 2. 最快上手

### 2.1 安装与构建
```bash
cd packages/sdk-ts
npm install
npm run build
```

### 2.2 初始化客户端
```ts
import { WalletSdkClient } from "@novovm/wallet-sdk";

const hostRuntime = {
  async handleJsonRpc(payload) {
    // 替换成你的宿主 runtime 适配器（任意实现均可）。
    // 这里只是示例，不代表必须依赖 superVM 进程。
    return yourRuntime.handleJsonRpc(payload);
  }
};

const client = new WalletSdkClient({
  rpcTransport: {
    async send(payload) {
      // 进程内直连：直接调用宿主 runtime，不走 HTTP
      return hostRuntime.handleJsonRpc(payload);
    }
  }
});
```

### 2.3 可选：远端 RPC 模式
```ts
const client = new WalletSdkClient({
  endpoint: "http://127.0.0.1:9899"
});
```

### 2.4 域探测（强烈建议先做）
```ts
const surface = await client.getSurfaceMap();
const domain = await client.getMethodDomain("eth_getBalance");
```

## 3. 三类接入模式

### 3.1 远端 RPC 模式
- 使用 `endpoint` 调用 `wallet_* / eth_* / web300*`。
- 适合标准服务端部署。

### 3.2 本地优先模式（推荐）
- 注入本地管理器后自动走离线执行：
  - `accountManager`：UCA/Persona
  - `keyManager`：本地密钥生命周期
  - `localSecurityManager`：用户身份与本地隐私/ZK
- 远端 `endpoint` 不是必填；仅在你需要跨进程/跨机 RPC 时再配置。

```ts
import { WalletSdkClient, AccountManager, KeyManager } from "@novovm/wallet-sdk";

const client = new WalletSdkClient({
  rpcTransport: {
    async send(payload) {
      return hostRuntime.handleJsonRpc(payload);
    }
  },
  accountManager: new AccountManager(),
  keyManager: new KeyManager()
});
```

### 3.3 外链工具模式（external_chain）
- 通过 `externalRouter` 将 `walletExt*` 本地路由到外链 connector。
- 当前 connector：`evm/btc/solana/ton/tron`。

## 4. 核心交易流程（一步到位接口）

### 4.1 UCA 一调用交易（主网 / EVM）
- 自动执行：`UCA -> 默认 Persona -> 默认 Key -> build/sign/submit/track`

```ts
await client.walletNovovmTransferByUca({
  ucaId: "uca_001",
  standard: "native",
  assetId: "NOVO",
  to: "novovm_receiver",
  amount: "1000000",
  password: "Password_123",
  waitForFinal: true
});
```

```ts
await client.walletEvmTransferByUca({
  ucaId: "uca_001",
  standard: "erc20",
  assetId: "USDT",
  to: "0x2222....",
  amount: "1000000",
  password: "Password_123",
  waitForFinal: true
});
```

### 4.2 Key Lite 一调用交易
- 适合硬件 Key A/B/C 通道签名后的统一提交。

```ts
await client.walletTransferWithKeyLiteSigner({
  transfer,
  liteSigner,
  signerMode: "airgap_qr",
  waitForFinal: true
});
```

## 5. 进度与状态（给 DApp UI）
- 进度回调：`onProgress`
- 状态回调：`onStatus`
- 统一状态：`canonicalStatus`

建议 UI 只消费：
- `mapProgressEventToUiState(...)`
- `mapRawTxStatusToCanonical(...)`

## 6. UCA 交易策略（本地门禁）
- 可注入 `ucaTransferPolicyResolver`，在签名前强制执行。
- 支持：
  - `allowedDomains`
  - `allowedChains`
  - `allowlistTo / denylistTo`
  - `maxAmountPerTxByAsset`

```ts
client.setUcaTransferPolicyResolver((ucaId) => ({
  allowedDomains: ["evm_plugin"],
  allowedChains: ["1"],
  allowlistTo: ["0x2222...."],
  maxAmountPerTxByAsset: { USDT: "5000000" }
}));
```

## 7. 隐私与密码学口径
- 默认本地执行加密/签名/证明。
- AOEM 优先，不可用自动回退本地存根（不走默认远程签名）。
- 本地敏感字段不进远程 RPC 路径（例如密钥口令）。

## 8. 自动升级（用户侧）
- 已提供离线升级执行器（TS/Rust）：
  - `manifest 签名校验`
  - `artifact hash 校验`
  - `compat 校验`
  - `失败回滚`

## 9. 常见示例入口
- `examples/ts/quickstart.ts`
- `examples/ts/local_account_key_client_demo.ts`
- `examples/ts/wallet_transfer_by_uca_demo.ts`
- `examples/ts/wallet_transfer_key_lite_one_call_demo.ts`
- `examples/ts/uca_transfer_policy_demo.ts`
- `examples/ts/external_asset_router_demo.ts`

## 10. 生产建议（极简）
- 默认走 `call(...)` 静默快路径，避免性能开销。
- 仅在 UI 场景使用 `callWithProgress(...)`。
- 强制做域探测与策略门禁，避免跨域误签。
