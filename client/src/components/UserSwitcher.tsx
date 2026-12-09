import type { Identity, UserName } from "../lib/chain";
import { shortAddress } from "../lib/format";

interface Props {
  identities: Identity[];
  actor: UserName;
  onChange: (name: UserName) => void;
}

/** "Acting as" – whose key authorizes the operations (R7: not who sends the transaction). */
export default function UserSwitcher({ identities, actor, onChange }: Props) {
  return (
    <div className="switcher" role="radiogroup" aria-label="Acting as">
      <span className="muted">Acting as</span>
      {identities.map((i) => (
        <button
          key={i.name}
          role="radio"
          aria-checked={i.name === actor}
          className={i.name === actor ? "user active" : "user"}
          onClick={() => onChange(i.name)}
          title={i.address || "no key in this browser yet"}
        >
          <strong>{i.name}</strong>
          <small>
            {i.address ? shortAddress(i.address) : "no key"}
            {i.address && !i.unlocked && " · locked"}
          </small>
        </button>
      ))}
    </div>
  );
}