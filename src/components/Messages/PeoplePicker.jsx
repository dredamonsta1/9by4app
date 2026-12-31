import React, { useEffect, useState } from "react";
import { fetchMutuals } from "../../utils/groupsApi";
import styles from "./MessagesPanel.module.css";

/**
 * Checkboxes for the people you follow who follow you back, minus anyone
 * already in the group. `max` is how many more can join.
 */
const PeoplePicker = ({ userId, exclude = [], max, selected, onChange }) => {
  const [people, setPeople] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetchMutuals(userId)
      .then((list) => live && setPeople(list))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [userId]);

  if (failed) return <p className={styles.emptyState}>Couldn't load the people you follow.</p>;
  if (!people) return <p className={styles.emptyState}>Loading…</p>;

  const choices = people.filter((p) => !exclude.includes(p.user_id));
  if (!choices.length) {
    return (
      <p className={styles.emptyState}>
        {people.length
          ? "Everyone you can add is already here."
          : "You can add people you follow who follow you back. Nobody yet."}
      </p>
    );
  }

  const toggle = (id) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <fieldset className={styles.picker}>
      <legend className={styles.pickerLegend}>
        People you follow who follow you back ({selected.length}/{max})
      </legend>
      {choices.map((p) => {
        const on = selected.includes(p.user_id);
        return (
          <label key={p.user_id} className={styles.pickerRow}>
            <input
              type="checkbox"
              checked={on}
              disabled={!on && selected.length >= max}
              onChange={() => toggle(p.user_id)}
            />
            <span className={styles.convAvatarSmall} aria-hidden="true">
              {p.username[0]?.toUpperCase()}
            </span>
            {p.username}
          </label>
        );
      })}
    </fieldset>
  );
};

export default PeoplePicker;
