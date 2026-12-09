// R7: the holders' private keys live on the user's side.
//
// Each key is generated in the browser and stored only there, as a password-encrypted JSON
// keystore (scrypt + AES) under localStorage["concert-tickets/keystore/<name>"]. The app has no
// server and no database, the password is never stored, and the decrypted key exists only in the
// memory of the open tab. Only signatures ever leave the browser - never the key.
import { Wallet, decryptKeystoreJson, encryptKeystoreJson, getAddress } from "ethers";

export const HOLDER_NAMES = ["Alice", "Bob", "Charlie"] as const;
export type HolderName = (typeof HOLDER_NAMES)[number];

export const storageKeyOf = (name: HolderName): string => `concert-tickets/keystore/${name}`;

/** scrypt work factor; ethers' default (2^17) takes several seconds per key in the browser. */
const SCRYPT_N = 1 << 14;

export interface StoredKey {
  name: HolderName;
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

/** Generates a key for every holder and stores it encrypted. Returns the unlocked wallets. */
export async function createKeys(
  password: string,
  onProgress?: (message: string) => void,
): Promise<{ stored: StoredKey[]; vault: Vault }> {
  const vault: Vault = {};
  for (const name of HOLDER_NAMES) {
    onProgress?.(`Generating and encrypting ${name}'s key…`);
    const wallet = Wallet.createRandom();
    const keystore = await encryptKeystoreJson(
      { address: wallet.address, privateKey: wallet.privateKey },
      password,
      { scrypt: { N: SCRYPT_N } },
    );
    localStorage.setItem(storageKeyOf(name), keystore);
    vault[name] = new Wallet(wallet.privateKey);
  }
  return { stored: listStoredKeys(), vault };
}

/** Decrypts the stored keystores into in-memory wallets. Nothing is written back. */
export async function unlockKeys(password: string, onProgress?: (message: string) => void): Promise<Vault> {
  const vault: Vault = {};
  for (const { name } of listStoredKeys()) {
    onProgress?.(`Unlocking ${name}…`);
    const json = localStorage.getItem(storageKeyOf(name))!;
    const account = await decryptKeystoreJson(json, password);
    vault[name] = new Wallet(account.privateKey);
  }
  if (Object.keys(vault).length === 0) throw new Error("No keys in this browser yet – create them first.");
  return vault;
}

/** Removes the keys from this browser (clean state before the presentation). */
export function wipeKeys(): void {
  for (const name of HOLDER_NAMES) localStorage.removeItem(storageKeyOf(name));
}
