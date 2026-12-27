import React from "react";
import { useSearchParams } from "react-router-dom";
import { useSignupStatus } from "../../hooks/useSignupStatus";
import { readInvite } from "../../utils/invite";
import Signup from "../Signup/Signup";
import GuestListBuilder from "../GuestList/GuestListBuilder";

// /signup (Story 48): while signup is open, the Join StanBox form. When it's
// invite-only: the form if you arrived with an invite, otherwise "go ahead
// and make your own list" (the secret waitlist).
export default function JoinGate() {
  const status = useSignupStatus();
  const [params] = useSearchParams();
  if (status.loading) return null;
  const hasInvite = !!params.get("code") || !!readInvite()?.code;
  if (status.open || hasInvite) return <Signup signupStatus={status} />;
  return <GuestListBuilder />;
}
