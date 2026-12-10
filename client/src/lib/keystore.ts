// R7: the holders' private keys live on the user's side.
//
// Each user's key is generated in the browser and stored only there, as a JSON keystore encrypted
// with that user's own password (scrypt + AES) under localStorage["concert-tickets/keystore/<name>"].
// The app has no server and no database, the password is never stored, and the decrypted key exists
// only in the memory of the tab where that user signed in. Only signatures ever leave the browser.
import { Wallet, decryptKeystoreJson, encryptKeystoreJson, getAddress } from "ethers";

export const HOLDER_NAMES = ["Alice", "Bob", "Charlie"] as const;
export type HolderName = (typeof HOLDER_NAMES)[number];

export const storageKeyOf = (name: HolderName): string => `concert-tickets/keystore/${name}`;

/** scrypt work factor; ethers' default (2^17) takes several seconds per key in the browser. */
const SCRYPT_N = 1 << 14;

export interface StoredKey {
  name: HolderName;
  /** the keystore keeps the address in plain text - every tab can read it, only the key is encrypted */
  address: string;
}

export type Vault = Partial<Record<HolderName, Wallet>>;

function readStoredKey(name: HolderName): StoredKey | null {
  const json = localStorage.getItem(storageKeyOf(name));
  if (!json) return null;
  try {
    const address = (JSON.parse(json) as { address: string }).address;
    return { name, address: getAddress(address.startsWith("0x") ? address : `0x${address}`) };
  } catch {
    return null;
  }
}

export function listStoredKeys(): StoredKey[] {
  return HOLDER_NAMES.map(readStoredKey).filter((k): k is StoredKey => k !== null);
}

/** "Create user": a new key for one holder, stored encrypted with that holder's password. */
export async function createKey(name: HolderName, password: string): Promise<void> {
  if (readStoredKey(name)) throw new Error(`${name} already exists in this browser.`);
  const wallet = Wallet.createRandom();
  const keystore = await encryptKeystoreJson(
    { address: wallet.address, privateKey: wallet.privateKey },
    password,
    { scrypt: { N: SCRYPT_N } },
  );
  localStorage.setItem(storageKeyOf(name), keystore);
}

/** "Sign in": decrypts one holder's key into memory. Throws on a wrong password. */
export async function unlockKey(name: HolderName, password: string): Promise<Wallet> {
  const json = localStorage.getItem(storageKeyOf(name));
  if (!json) throw new Error(`No key for ${name} in this browser – create the user in the organizer tab first.`);
  try {
    return new Wallet((await decryptKeystoreJson(json, password)).privateKey);
  } catch {
    throw new Error("Wrong password.");
  }
}

/** Removes the keys from this browser (clean state before the presentation). */
export function wipeKeys(): void {
  for (const name of HOLDER_NAMES) localStorage.removeItem(storageKeyOf(name));
}
