import React, { useEffect, useState } from "react";
import { validateUsername } from "../../utils/username";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setCredentials } from "../../store/authSlice";
import { redeemPendingStan } from "../../redux/actions/profileListActions";
import axiosInstance from "../../utils/axiosInstance";
import { useSignupStatus, spotsLeftText } from "../../hooks/useSignupStatus";
import { readInvite, clearInvite, saveSuggestedArtist } from "../../utils/invite";
import styles from "../../AuthLayout.module.css";
import stanboxLogo from "../../assets/stanbox-logo.svg";

const RESEND_COOLDOWN_SECONDS = 30;

// Join StanBox (Story 48). While signup is open, an email code and a
// username are all it takes, and a countdown shows the open spots left.
// When it's invite-only, an invite code is required as before.
function Signup({ signupStatus }) {
  const fetchedStatus = useSignupStatus();
  const status = signupStatus ?? fetchedStatus;
  const inviteRequired = status.inviteRequired;
  const spotsLeft = status.open ? spotsLeftText(status) : null;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // Step 1 details that ride through to verify.
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [username, setUsername] = useState("");
  // Story 48 round 2: an invite link remembered from /i/CODE fills the code
  // and says who invited you. A code in the URL (an approval email) wins.
  const [invite] = useState(() => readInvite());
  const [inviteCode, setInviteCode] = useState(searchParams.get("code") || invite?.code || "");

  const [step, setStep] = useState("details"); // 'details' | 'code'
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [message, setMessage] = useState({ text: "", type: "" });
  const [resendCooldown, setResendCooldown] = useState(0);
  const [suggestions, setSuggestions] = useState([]);
  // Is the username free? Checked as they type, so a taken name shows up
  // before the emailed code, not after.
  const [nameCheck, setNameCheck] = useState({ status: "idle", message: "", suggestions: [] });
  // The name was taken by the time they entered the code. The server kept
  // the code, so they pick another name here and finish with it.
  const [lateClash, setLateClash] = useState(false);

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get("/auth/username-suggestions?count=4")
      .then((res) => {
        if (!cancelled) setSuggestions(res.data?.suggestions ?? []);
      })
      // Silent: suggestions are a nicety, and a broken one must never stop
      // somebody signing up. The field works fine empty.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const name = username.trim();
    if (!name || validateUsername(name)) {
      setNameCheck({ status: "idle", message: "", suggestions: [] });
      return undefined;
    }
    setNameCheck((c) => ({ ...c, status: "checking" }));
    let active = true;
    const t = setTimeout(() => {
      axiosInstance
        .get("/auth/username-available", { params: { name } })
        .then(({ data }) => {
          if (!active) return;
          // Anything but a clear yes/no is "unknown": never block on it.
          if (typeof data?.available !== "boolean") {
            setNameCheck({ status: "idle", message: "", suggestions: [] });
            return;
          }
          setNameCheck(
            data.available
              ? { status: "available", message: "", suggestions: [] }
              : { status: "taken", message: data.message || "That username is taken.", suggestions: data.suggestions ?? [] }
          );
        })
        // A failed check never blocks signup; the server checks again.
        .catch(() => active && setNameCheck({ status: "idle", message: "", suggestions: [] }));
    }, 350);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [username]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const normalizedEmail = () => email.trim().toLowerCase();

  const sendCode = async (silent = false) => {
    setMessage({ text: "", type: "" });
    setSending(true);
    try {
      await axiosInstance.post("/auth/send-code", { email: normalizedEmail() });
      setStep("code");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      if (!silent) {
        setMessage({
          text: "We sent a 6-digit code to your email.",
          type: "success",
        });
      } else {
        setMessage({
          text: "Code resent. Check your inbox.",
          type: "success",
        });
      }
    } catch (err) {
      setMessage({
        text: err.response?.data?.message || "Failed to send code.",
        type: "error",
      });
    } finally {
      setSending(false);
    }
  };

  const handleSendCode = async (e) => {
    e.preventDefault();
    if (!email.trim() || !username.trim() || (inviteRequired && !inviteCode.trim())) {
      setMessage({ text: "All fields are required.", type: "error" });
      return;
    }
    // Checked here rather than left to the server, which only sees the
    // username after the code is verified. Without this the user types
    // `admin`, waits for an email, enters a six-digit code, and only then
    // learns it was rejected — then starts over.
    const problem = validateUsername(username);
    if (problem) {
      setMessage({ text: problem, type: "error" });
      return;
    }
    if (nameCheck.status === "taken") {
      setMessage({ text: nameCheck.message, type: "error" });
      return;
    }
    await sendCode(false);
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || sending) return;
    await sendCode(true);
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setMessage({ text: "", type: "" });
    if (!/^\d{6}$/.test(code.trim())) {
      setMessage({
        text: "Enter the 6-digit code from your email.",
        type: "error",
      });
      return;
    }
    setVerifying(true);
    try {
      const res = await axiosInstance.post("/auth/verify-code", {
        email: normalizedEmail(),
        code: code.trim(),
        username: username.trim(),
        ...(inviteCode.trim() ? { invite_code: inviteCode.trim().toUpperCase() } : {}),
      });
      const { token, user, suggested_artist_id: suggestedId } = res.data;
      clearInvite();
      // Joined through an artist's link: /welcome suggests that artist first.
      if (suggestedId && invite?.artist_id === suggestedId) {
        saveSuggestedArtist({ artist_id: suggestedId, artist_name: invite.artist_name, image_url: invite.artist_image_url });
      }
      localStorage.setItem("token", token);
      dispatch(setCredentials({ user, token }));
      // Credit the artist this user was trying to stan before the auth wall
      // stopped them, if any. Never blocks or fails the login.
      await dispatch(redeemPendingStan());
      // A new account has no artists by definition, so it always starts
      // on the welcome flow. 13 of 24 existing users never added one, and
      // landing on "/" is why.
      navigate("/welcome");
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.reason === "username_taken") {
        // Someone took it meanwhile. Keep the code; just ask for another name.
        setLateClash(true);
        setMessage({ text: "That username was just taken. Pick another and finish with the same code.", type: "error" });
        return;
      }
      setMessage({
        text:
          err.response?.data?.message ||
          (inviteRequired
            ? "Could not activate your account. Check your invite + code."
            : "Could not activate your account. Check your code."),
        type: "error",
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        <img src={stanboxLogo} alt="StanBox" className={styles.authLogo} />
        <h1 className={styles.title}>
          {step === "details" ? "Join StanBox" : "Confirm your email"}
        </h1>
        <p className={styles.subtitle}>
          {step === "details"
            ? "Build your Top 20 and shape the rankings. We'll email you a 6-digit code to finish."
            : `We sent a 6-digit code to ${email}. Enter it below to finish.`}
        </p>
        {step === "details" && invite?.inviter_username && (
          <p className={styles.inviteBanner} role="status">
            {invite.artist_name
              ? `${invite.artist_name} invited you to StanBox.`
              : `${invite.inviter_username} invited you to StanBox.`}
          </p>
        )}
        {step === "details" && spotsLeft && (
          <p className={styles.spotsLeft} role="status">
            {spotsLeft}. StanBox goes invite-only when they're gone.
          </p>
        )}

        {message.text && (
          <div
            className={
              message.type === "success" ? styles.successBox : styles.errorBox
            }
          >
            {message.text}
          </div>
        )}

        {step === "details" ? (
          <form onSubmit={handleSendCode}>
            <div className={styles.formGroup}>
              <label>Email Address</label>
              <input
                type="email"
                className={styles.input}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={!!searchParams.get("email")}
                placeholder="email@example.com"
                autoComplete="email"
                required
                disabled={sending}
                autoFocus
              />
            </div>

            {inviteRequired && (
              <div className={styles.formGroup}>
                <label htmlFor="invite-code">Invite Code</label>
                <input
                  id="invite-code"
                  type="text"
                  className={styles.input}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="ENTER-CODE"
                  required
                  readOnly={!!searchParams.get("code")}
                  disabled={sending}
                />
              </div>
            )}

            <div className={styles.formGroup}>
              <label>Choose Username</label>
              <input
                type="text"
                className={styles.input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                autoComplete="username"
                required
                disabled={sending}
              />
              {nameCheck.status === "available" && (
                <p className={styles.nameOk} role="status">✓ {username.trim()} is available</p>
              )}
              {nameCheck.status === "taken" && (
                <div className={styles.suggestions} role="status">
                  <span className={styles.nameTaken}>{nameCheck.message}</span>
                  {nameCheck.suggestions.length > 0 && <span className={styles.suggestionsLabel}>Try:</span>}
                  {nameCheck.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={styles.suggestionChip}
                      onClick={() => {
                        setUsername(s);
                        setMessage({ text: "", type: "" });
                      }}
                      disabled={sending}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {suggestions.length > 0 && nameCheck.status !== "taken" && (
                <div className={styles.suggestions}>
                  <span className={styles.suggestionsLabel}>Need one?</span>
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={styles.suggestionChip}
                      onClick={() => {
                        setUsername(s);
                        // Clear a stale rejection so the field doesn't still
                        // show an error about the name they just replaced.
                        setMessage({ text: "", type: "" });
                      }}
                      disabled={sending}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className={styles.submitBtn}
              disabled={
                sending ||
                !email.trim() ||
                !username.trim() ||
                nameCheck.status === "taken" ||
                (inviteRequired && !inviteCode.trim())
              }
            >
              {sending ? "Sending code…" : "Send code"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify}>
            {lateClash && (
              <div className={styles.formGroup}>
                <label htmlFor="new-username">New username</label>
                <input
                  id="new-username"
                  type="text"
                  className={styles.input}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  disabled={verifying}
                />
                {nameCheck.status === "available" && (
                  <p className={styles.nameOk} role="status">✓ {username.trim()} is available</p>
                )}
                {nameCheck.status === "taken" && nameCheck.suggestions.length > 0 && (
                  <div className={styles.suggestions}>
                    <span className={styles.suggestionsLabel}>Try:</span>
                    {nameCheck.suggestions.map((s) => (
                      <button key={s} type="button" className={styles.suggestionChip} onClick={() => setUsername(s)} disabled={verifying}>
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className={styles.formGroup}>
              <label htmlFor="code">Sign-up code</label>
              <input
                id="code"
                className={styles.input}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                maxLength={6}
                required
                autoFocus
                disabled={verifying}
              />
            </div>
            <button
              type="submit"
              className={styles.submitBtn}
              disabled={verifying || code.length !== 6 || (lateClash && (nameCheck.status === "taken" || !username.trim()))}
            >
              {verifying ? "Activating…" : "Activate account"}
            </button>

            <div
              style={{
                marginTop: "0.85rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.4rem",
                alignItems: "center",
              }}
            >
              <button
                type="button"
                onClick={handleResend}
                disabled={resendCooldown > 0 || sending || verifying}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#b3b3b3",
                  cursor: resendCooldown > 0 ? "default" : "pointer",
                  fontSize: "0.85rem",
                  padding: 0,
                }}
              >
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : "Resend code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("details");
                  setCode("");
                  setMessage({ text: "", type: "" });
                }}
                disabled={verifying || sending}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#888",
                  cursor: "pointer",
                  fontSize: "0.82rem",
                  padding: 0,
                }}
              >
                Edit your details
              </button>
            </div>
          </form>
        )}

        <div className={styles.authFooter}>
          <p>
            Already have an account? <Link to="/login">Sign In</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Signup;
