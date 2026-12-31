import React, { useState } from "react";
import { MAX_MEMBERS, NAME_MAX, createGroup, errorText } from "../../utils/groupsApi";
import PeoplePicker from "./PeoplePicker";
import styles from "./MessagesPanel.module.css";

/** Name the group, pick people, create it. */
const NewGroup = ({ userId, onCreated, onCancel }) => {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const ready = name.trim() && selected.length && !saving;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError(null);
    try {
      const group = await createGroup(name.trim(), selected);
      onCreated(group);
    } catch (err) {
      setError(errorText(err, "Couldn't start the group. Try again."));
      setSaving(false);
    }
  };

  return (
    <form className={styles.groupForm} onSubmit={submit}>
      <div className={styles.chatHeader}>
        <button type="button" className={styles.backButton} onClick={onCancel}>
          Back
        </button>
        <span className={styles.chatUsername}>New group</span>
      </div>
      <label className={styles.formLabel}>
        Group name
        <input
          className={styles.messageInput}
          value={name}
          maxLength={NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          placeholder="Late night listening"
        />
      </label>
      <PeoplePicker userId={userId} max={MAX_MEMBERS - 1} selected={selected} onChange={setSelected} />
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <button className={styles.sendButton} type="submit" disabled={!ready}>
        {saving ? "Starting…" : "Start group"}
      </button>
    </form>
  );
};

export default NewGroup;
