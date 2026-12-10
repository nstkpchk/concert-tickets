import { useState } from "react";
import { HOLDER_NAMES, storageKeyOf, type HolderName, type StoredKey } from "../lib/keystore";

interface Props {
  storedKeys: StoredKey[];
  /** null in the organizer tab; otherwise the user signed in in this tab */
  sessionUser: HolderName | null;
  busy: boolean;
  error: string | null;
  onCreate: (name: HolderName, password: string) => void;
  onWipe: () => void;
}

/** R7 / T7: where the holders' private keys are kept and in what state they are. */
export default function KeysPanel(p: Props) {
  const missing = HOLDER_NAMES.filter((n) => !p.storedKeys.some((k) => k.name === n));
  const [name, setName] = useState<HolderName | "">("");
  const [password, setPassword] = useState("");
  const newName = name && missing.includes(name) ? name : missing[0];

  return (
    <section className="card">
      <h2>User keys (R7)</h2>
      <p className="muted">
        Each user's key is generated in this browser and stored only here, encrypted with that user's own password
        (scrypt + AES). The password is not stored; the key is decrypted only in the tab where that user signs in.
        Only signatures leave the browser – never the key.
      </p>

      {p.sessionUser === null && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (newName) p.onCreate(newName, password);
            setPassword("");
          }}
        >
          <select value={newName ?? ""} onChange={(e) => setName(e.target.value as HolderName)} disabled={!newName}>
            {missing.length === 0 && <option value="">all users exist</option>}
            {missing.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password for this user"
            autoComplete="new-password"
          />
          <button disabled={p.busy || !newName || password.length === 0}>Create user</button>
          {p.storedKeys.length > 0 && (
            <button type="button" className="secondary" onClick={p.onWipe} disabled={p.busy}>
              Forget all users
            </button>
          )}
        </form>
      )}
      {p.error && <p className="error">{p.error}</p>}

      <table>
        <thead>
          <tr>
            <th>User</th>
            <th>Address</th>
            <th>Private key</th>
            <th>Stored at</th>
            {p.sessionUser === null && <th />}
          </tr>
        </thead>
        <tbody>
          {HOLDER_NAMES.map((n) => {
            const key = p.storedKeys.find((k) => k.name === n);
            return (
              <tr key={n}>
                <td>
                  <strong>{n}</strong>
                </td>
                <td>{key ? <code>{key.address}</code> : <span className="muted">no user yet</span>}</td>
                <td>{key ? (n === p.sessionUser ? "unlocked in this tab" : "encrypted") : "–"}</td>
                <td className="small">{key ? <code>localStorage["{storageKeyOf(n)}"]</code> : "–"}</td>
                {p.sessionUser === null && (
                  <td>
                    {key && (
                      // one tab = one user: the new tab asks for this user's password
                      <button type="button" onClick={() => window.open(`?user=${n}`, "_blank")}>
                        Act as {n}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** The first thing a user tab shows: the password that decrypts this user's key. */
export function SignIn(p: { name: HolderName; busy: boolean; error: string | null; onSignIn: (password: string) => void }) {
  const [password, setPassword] = useState("");
  return (
    <section className="card">
      <h2>Sign in as {p.name}</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          p.onSignIn(password);
          setPassword("");
        }}
      >
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`${p.name}'s password`}
          autoFocus
        />
        <button disabled={p.busy || password.length === 0}>Sign in</button>
      </form>
      {p.error && <p className="error">{p.error}</p>}
    </section>
  );
}
