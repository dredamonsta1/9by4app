import React, { useCallback, useEffect, useState } from "react";
import {
  MAX_MEMBERS, NAME_MAX, addMembers, errorText, fetchGroup, removeMember, renameGroup, setMuted,
} from "../../utils/groupsApi";
import PeoplePicker from "./PeoplePicker";
import styles from "./MessagesPanel.module.css";

/**
 * Members, mute and leave for everyone; rename, add and remove for the owner.
 * `onLeft` runs after you leave (or the group is gone).
 */
const GroupDetails = ({ groupId, userId, onBack, onChanged, onLeft }) => {
  const [group, setGroup] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const load = useCallback(async () => {
    try {
      const g = await fetchGroup(groupId);
      setGroup(g);
      setName(g.name);
    } catch (err) {
      setError(errorText(err, "Couldn't load the group."));
    }
  }, [groupId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn, fallback) => {
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      onChanged();
      return result;
    } catch (err) {
      setError(errorText(err, fallback));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!group) {
    return (
      <div className={styles.chatView}>
        <div className={styles.chatHeader}>
          <button className={styles.backButton} onClick={onBack}>
            Back
          </button>
        </div>
        <p className={styles.emptyState}>{error || "Loading…"}</p>
      </div>
    );
  }

  const isOwner = group.owner_id === userId;
  const room = MAX_MEMBERS - group.members.length;

  const saveName = async (e) => {
    e.preventDefault();
    const g = await act(() => renameGroup(group.id, name.trim()), "Couldn't rename the group.");
    if (g) setGroup(g);
  };

  const add = async () => {
    const g = await act(() => addMembers(group.id, picked), "Couldn't add them.");
    if (g) {
      setGroup(g);
      setPicked([]);
      setAdding(false);
    }
  };

  const remove = async (member) => {
    if (await act(() => removeMember(group.id, member.user_id), "Couldn't remove them.")) load();
  };

  // Two clicks, so nobody leaves by accident.
  const leave = async () => {
    if (!confirmLeave) return setConfirmLeave(true);
    if (await act(() => removeMember(group.id, userId), "Couldn't leave the group.")) onLeft();
  };

  const toggleMute = async () => {
    const r = await act(() => setMuted(group.id, !group.muted), "Couldn't change that.");
    if (r) setGroup({ ...group, muted: r.muted });
  };

  return (
    <div className={styles.chatView}>
      <div className={styles.chatHeader}>
        <button className={styles.backButton} onClick={onBack}>
          Back
        </button>
        <span className={styles.chatUsername}>Details</span>
      </div>
      <div className={styles.groupForm}>
        {isOwner ? (
          <form onSubmit={saveName} className={styles.renameRow}>
            <label className={styles.formLabel}>
              Group name
              <input
                className={styles.messageInput}
                value={name}
                maxLength={NAME_MAX}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button
              className={styles.sendButton}
              type="submit"
              disabled={busy || !name.trim() || name.trim() === group.name}
            >
              Save
            </button>
          </form>
        ) : (
          <h3 className={styles.groupName}>{group.name}</h3>
        )}

        <h4 className={styles.sectionLabel}>
          {group.members.length} {group.members.length === 1 ? "person" : "people"}
        </h4>
        <ul className={styles.memberList}>
          {group.members.map((m) => (
            <li key={m.user_id} className={styles.memberRow}>
              <span className={styles.convAvatarSmall} aria-hidden="true">
                {m.username[0]?.toUpperCase()}
              </span>
              <span className={styles.memberName}>
                {m.username}
                {m.user_id === userId && " (you)"}
                {m.user_id === group.owner_id && <span className={styles.ownerTag}> owner</span>}
              </span>
              {isOwner && m.user_id !== userId && (
                <button className={styles.textButton} disabled={busy} onClick={() => remove(m)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>

        {isOwner && room > 0 && !adding && (
          <button className={styles.newGroupBtn} onClick={() => setAdding(true)}>
            + Add people
          </button>
        )}
        {isOwner && adding && (
          <>
            <PeoplePicker
              userId={userId}
              exclude={group.members.map((m) => m.user_id)}
              max={room}
              selected={picked}
              onChange={setPicked}
            />
            <button className={styles.sendButton} disabled={busy || !picked.length} onClick={add}>
              Add {picked.length || ""}
            </button>
          </>
        )}

        {error && (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        )}

        <div className={styles.detailActions}>
          <button className={styles.textButton} disabled={busy} onClick={toggleMute}>
            {group.muted ? "Unmute notifications" : "Mute notifications"}
          </button>
          <button className={`${styles.textButton} ${styles.dangerText}`} disabled={busy} onClick={leave}>
            {confirmLeave ? "Click again to leave" : "Leave group"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default GroupDetails;
