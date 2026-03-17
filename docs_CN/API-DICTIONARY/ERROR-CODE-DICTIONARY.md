# ERROR-CODE-DICTIONARY

- 目的：提供统一错误码语义、触发场景、处理建议。

| 错误码 | 含义 | 触发场景 | 处理建议 |
|---|---|---|---|
| INVALID_PARAMS | 入参校验失败 | 缺少必填字段、字段类型错误、字段值不在可选范围 | 对照方法页入参字段字典与 FIELD-DICTIONARY 修正参数 |
| UNSUPPORTED_CONNECTOR | 外链 connector 不支持 | connector 不是 evm/btc/solana/ton/tron | 改用受支持 connector，并检查拼写 |
| UNSUPPORTED_DOMAIN | domain 不支持 | domain 不是 novovm_mainnet/evm_plugin/external_chain | 按字段字典修正 domain |
| INSUFFICIENT_BALANCE | 余额不足 | 转账金额+手续费超出可用余额 | 先查询余额，降低 amount 或补充余额 |
| SIGNATURE_INVALID | 签名无效 | 签名内容与待签名载荷不一致，或签名器返回格式错误 | 重新构建并签名，校验 signIntentId/unsignedPayload 一致 |
| NONCE_TOO_LOW | nonce 过低 | EVM 广播交易的 nonce 小于链上预期 | 重新读取 nonce 后重签并重发 |
| REPLACEMENT_UNDERPRICED | 替换交易费率不足 | 同 nonce 交易替换时，费率提升不满足网络策略 | 提高 maxFeePerGas / maxPriorityFeePerGas 后重发 |
| MAX_FEE_BELOW_BASE_FEE | maxFee 低于 base fee | EIP-1559 交易参数不满足当前区块费率 | 提高 maxFeePerGas 并重签 |
| POLICY_REJECTED | 策略门禁拒绝 | UCA 策略（白名单/额度/域链约束）判定不通过 | 调整策略或更换目标地址/金额后重试 |
| LOCAL_MODE_PASSWORD_REQUIRED | 本地模式缺少密码 | 本地密钥/隐私接口未传 password | 补充 password 或切换远端模式 |
| KEY_NOT_FOUND | 密钥不存在 | keyId 错误或密钥已删除 | 先调用 walletListKeys/walletGetKeyMeta 确认 keyId |
| UCA_NOT_FOUND | UCA 不存在 | ucaId 未创建或已删除 | 先创建 UCA 或检查 ucaId |
| PERSONA_NOT_FOUND | Persona 不存在 | 地址映射未绑定或已解绑 | 先 walletBindPersona，再执行交易 |
| PERSONA_ALREADY_BOUND | Persona 已绑定到其他 UCA | 同一 persona 重复绑定 | 先解绑旧绑定，再绑定新 UCA |
| USER_NOT_FOUND | 用户不存在 | userId 不存在或未注册 | 先注册或确认 userId |
| KYC_CONSENT_REQUIRED | 缺少 KYC 同意 | 接口要求 consent=true 但未提供 | 补充 consent 或改用无需 KYC 的流程 |
| LOCAL_DATA_NOT_FOUND | 本地数据不存在 | dataId 对应的本地密文/seal 不存在 | 先检查 dataId 或重新执行 protect 流程 |
| ZK_PROOF_INVALID | ZK 证明无效 | proofBundle 与 challenge/dataId 不匹配 | 重新生成证明并校验 challenge 一致 |
| UPDATE_POLICY_REJECTED | 升级策略拒绝 | channel/major/pinnedVersion 不满足策略 | 调整升级策略或选择兼容版本 |
| PACKAGE_NOT_FOUND | 升级包不存在 | packageNames 或离线包路径错误 | 检查 packageNames 与 offlineBundlePath |
| ROLLBACK_NOT_AVAILABLE | 回滚不可用 | 当前版本没有可回滚快照 | 先执行可回滚升级流程再尝试回滚 |
| RPC_TIMEOUT | RPC 超时 | 远端节点响应超时或网络不稳定 | 重试、切换节点或提高超时 |
| CIRCUIT_OPEN | 熔断开启 | 短时间连续失败达到阈值 | 等待熔断窗口结束或切换后端 |
| UPSTREAM_RPC_ERROR | 上游 RPC 错误 | 节点返回业务错误（含链上拒绝） | 查看 error.message 并按链规则修正交易参数 |
| INTERNAL_ERROR | 内部错误 | 未知异常或未分类错误 | 保留请求/错误上下文并重试；必要时升级 SDK |