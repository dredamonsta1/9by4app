import { useEffect, useState } from "react";
import axiosInstance from "../utils/axiosInstance";

// Story 48: is signup open to anyone right now, and how many of the open
// spots are left? GET /auth/signup-status.
//
// Until it answers (or if it fails), behave as invite-only, today's rule,
// so nobody is told signup is open when it isn't.

const CLOSED = { loading: true, open: false, inviteRequired: true, remaining: null, cap: null };

export function useSignupStatus() {
  const [status, setStatus] = useState(CLOSED);

  useEffect(() => {
    let active = true;
    axiosInstance
      .get("/auth/signup-status")
      .then(({ data }) => {
        if (!active) return;
        setStatus({
          loading: false,
          open: data?.mode === "open",
          inviteRequired: data?.invite_required !== false,
          remaining: typeof data?.remaining === "number" ? data.remaining : null,
          cap: typeof data?.cap === "number" ? data.cap : null,
        });
      })
      .catch(() => active && setStatus({ ...CLOSED, loading: false }));
    return () => {
      active = false;
    };
  }, []);

  return status;
}

/** "143 of 200 spots left" */
export function spotsLeftText({ remaining, cap }) {
  if (remaining == null || cap == null) return null;
  if (remaining === 1) return `Last spot of ${cap} left`;
  return `${remaining} of ${cap} spots left`;
}
