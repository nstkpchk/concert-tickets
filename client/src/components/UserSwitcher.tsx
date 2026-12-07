import type { User, UserName } from "../lib/chain";
import { shortAddress } from "../lib/format";

interface Props {
  users: User[];
  actor: UserName;
  onChange: (name: UserName) => void;
}

/** "Acting as" – every transaction is sent and signed as the selected user. */
export default function UserSwitcher({ users, actor, onChange }: Props) {
  return (
    <div className="switcher" role="radiogroup" aria-label="Acting as">
      <span className="muted">Acting as</span>
      {users.map((u) => (
        <button
          key={u.name}
          role="radio"
          aria-checked={u.name === actor}
          className={u.name === actor ? "user active" : "user"}
          onClick={() => onChange(u.name)}
          title={u.address}
        >
          <strong>{u.name}</strong>
          <small>{shortAddress(u.address)}</small>
        </button>
      ))}
    </div>
  );
}
