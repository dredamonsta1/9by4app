import React from "react";
import { useSignupStatus } from "../../hooks/useSignupStatus";
import Signup from "../Signup/Signup";
import Waitlist from "../Waitlist/Waitlist";

// /signup (Story 48): while signup is open, the Join StanBox form; when it's
// invite-only, today's waitlist page (round 2 replaces that with "make your
// own list").
export default function JoinGate() {
  const status = useSignupStatus();
  if (status.loading) return null;
  return status.open ? <Signup signupStatus={status} /> : <Waitlist />;
}
