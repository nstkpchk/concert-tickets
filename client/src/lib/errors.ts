// Turns an ethers error into a result the instructor can read: REJECTED (by the contract) or FAILED (anything else).
import { isError, type Interface } from "ethers";

export type Outcome = "SUCCESS" | "REJECTED" | "FAILED";

export interface DecodedError {
  outcome: Exclude<Outcome, "SUCCESS">;
  message: string;
}

/** Revert data can sit at different depths depending on the node / provider. */
function findRevertData(e: any): string | undefined {
  const candidates = [e?.data, e?.info?.error?.data, e?.error?.data, e?.info?.error?.data?.data, e?.error?.error?.data];
  return candidates.find((c) => typeof c === "string" && c.startsWith("0x") && c.length >= 10);
}

export function decodeError(e: unknown, iface: Interface, nameOf: (address: string) => string): DecodedError {
  const err = e as any;

  const data = findRevertData(err);
  if (data) {
    try {
      const parsed = iface.parseError(data);
      if (parsed) {
        const args = parsed.fragment.inputs.map((input, i) => {
          const value = parsed.args[i];
          const shown = input.type === "address" ? nameOf(value) : String(value);
          return `${input.name}=${shown}`;
        });
        return { outcome: "REJECTED", message: `${parsed.name}(${args.join(", ")})` };
      }
    } catch {
      // not one of our custom errors – fall through
    }
  }

  if (isError(err, "CALL_EXCEPTION")) {
    return { outcome: "REJECTED", message: err.reason ?? err.shortMessage };
  }
  return { outcome: "FAILED", message: err?.shortMessage ?? err?.message ?? String(e) };
}
