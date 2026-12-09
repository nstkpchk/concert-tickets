import { useState } from "react";
import { HOLDER_NAMES, storageKeyOf, type HolderName, type StoredKey } from "../lib/keystore";

interface Props {
  storedKeys: StoredKey[];
  unlocked: HolderName[];
  busy: boolean;
  progress: string;
  error: string | null;
  onCreate: (password: string) => void;
  onUnlock: (password: string) => void;
  onWipe: () => void;
}

/** R7 / T7: shows where the holders' private keys are kept and in what state they are. */
export default function KeysPanel(p: Props) {
  const [password, setPassword] = useState("");
  const exists = p.storedKeys.length === HOLDER_NAMES.length;

  return (
    <section className="card">
      <h2>User keys (R7)</h2>
      <p className="muted">
        Each holder's key is generated in this browser and stored only here, as a password-encrypted JSON keystore
        (scrypt + AES). There is no server and no database, the password is not stored, and the decrypted key exists
        only in this tab. Only signatures leave the browser – never the key.
      </p>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (exists) p.onUnlock(password);
          else p.onCreate(password);
          setPassword("");
        }}
      >
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={exists ? "Keystore password" : "Choose a keystore password"}
          autoComplete="off"
        />
        <button disabled={p.busy || password.length === 0}>{exists ? "Unlock keys" : "Create keys"}</button>
        {p.storedKeys.length > 0 && (
          <button type="button" className="secondary" onClick={p.onWipe} disabled={p.busy}>
            Forget keys
          </button>
        )}
      </form>

      {p.progress && <p className="muted small">{p.progress}</p>}
      {p.error && <p className="error">{p.error}</p>}

      <table>
        <thead>
          <tr>
            <th>Holder</th>
            <th>Address</th>
            <th>Private key</th>
            <th>Stored at</th>
          </tr>
        </thead>
        <tbody>
          {HOLDER_NAMES.map((name) => {
            const key = p.storedKeys.find((k) => k.name === name);
            return (
              <tr key={name}>
                <td>
                  <strong>{name}</strong>
                </td>
                <td>{key ? <code>{key.address}</code> : <span className="muted">no key yet</span>}</td>
                <td>{key ? (p.unlocked.includes(name) ? "unlocked in this tab" : "encrypted") : "–"}</td>
                <td className="small">{key ? <code>localStorage["{storageKeyOf(name)}"]</code> : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
