import React, { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import axiosInstance from "../../utils/axiosInstance";
import { saveInvite } from "../../utils/invite";
import styles from "../../AuthLayout.module.css";

// /i/:code (Story 48 round 2): remember the invite, then go to the join page,
// which says who invited you. A link that doesn't work still lands on the
// join page, just without the invite.
export default function InviteLanding() {
  const { code } = useParams();
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    axiosInstance
      .get(`/invites/${encodeURIComponent(code)}`)
      .then(({ data }) => {
        if (active) saveInvite({ code: code.toUpperCase(), ...data });
      })
      .catch(() => {})
      .finally(() => active && setDone(true));
    return () => {
      active = false;
    };
  }, [code]);

  if (done) return <Navigate to="/signup" replace />;
  return <div className={styles.authPage}><p className={styles.subtitle}>Opening your invite…</p></div>;
}
