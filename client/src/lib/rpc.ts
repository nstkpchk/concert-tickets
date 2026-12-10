// R12: one ethers provider over several RPC endpoints of the same chain.
// Every request goes to the active endpoint; if it cannot be reached, the request is retried on the
// next one, which becomes active. A JSON-RPC error answer (e.g. a contract revert) is not an outage.
import { JsonRpcProvider, Network, type JsonRpcPayload, type JsonRpcResult } from "ethers";

export class FailoverProvider extends JsonRpcProvider {
  /** index of the endpoint in use */
  active = 0;
  /** T12: endpoints the client treats as down ("RPC 1 off" in the UI) */
  disabled = new Set<number>();

  constructor(
    readonly urls: string[],
    chainId: number,
  ) {
    const network = Network.from(chainId);
    super(urls[0], network, { staticNetwork: network, batchMaxCount: 1, cacheTimeout: -1, pollingInterval: 1000 });
  }

  override async _send(payload: JsonRpcPayload | JsonRpcPayload[]): Promise<JsonRpcResult[]> {
    for (let k = 0; k < this.urls.length; k++) {
      const i = (this.active + k) % this.urls.length;
      if (this.disabled.has(i)) continue;
      try {
        const res = await fetch(this.urls[i], {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8_000),
        });
        if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
        // 400 / 413: the endpoint refused this request (e.g. too many blocks in eth_getLogs) - an answer, not an outage
        const json = res.ok
          ? await res.json()
          : { jsonrpc: "2.0", id: (payload as JsonRpcPayload).id, error: { code: -32000, message: `HTTP ${res.status}` } };
        this.active = i;
        return Array.isArray(json) ? json : [json];
      } catch {
        // unreachable - try the next endpoint
      }
    }
    throw new Error("All RPC endpoints are unreachable");
  }
}
