// src/components/Rooms/Room.jsx — Live room page (audio + video)
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  LiveKitRoom,
  useParticipants,
  useLocalParticipant,
  useDataChannel,
  useTracks,
  AudioTrack,
  VideoTrack,
} from "@livekit/components-react";
import { Track, DataPacket_Kind } from "livekit-client";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./Room.module.css";
import ModerationMenu from "../Moderation/ModerationMenu";
import { isBlocked, participantUserId, useBlockedUserIds } from "./roomSafety";
import { REACTION_TYPE, useRoomReactions } from "./roomReactions";
import { ReactionBar, ReactionLayer } from "./ReactionControls";
import EmojiPicker from "./EmojiPicker";
import { fetchEmotes, splitEmotes } from "../../utils/emotes";

const LIVEKIT_URL = import.meta.env.VITE_LIVEKIT_URL || "wss://placeholder.livekit.cloud";

// ─── Data message types ──────────────────────────────────────────────────────
const MSG = {
  RAISE_HAND:    "raise_hand",
  LOWER_HAND:    "lower_hand",
  CHAT:          "chat",
  HAND_APPROVED: "hand_approved",
  HAND_DENIED:   "hand_denied",
  REACTION:      REACTION_TYPE,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function parseMeta(metaStr) {
  try { return JSON.parse(metaStr || "{}"); } catch { return {}; }
}

function getRole(participant) {
  return parseMeta(participant?.metadata)?.role || "listener";
}

// ─── Individual speaker audio track ──────────────────────────────────────────
function ParticipantAudio({ participant }) {
  const tracks = useTracks(
    [{ source: Track.Source.Microphone, withPlaceholder: false }],
    { participant }
  );
  return tracks.map((t) => <AudioTrack key={t.publication.trackSid} trackRef={t} />);
}

// ─── Report / block menu for someone else in the room ────────────────────────
function PersonMenu({ participant, name, onBlocked, className }) {
  const userId = participantUserId(participant);
  if (!userId) return null;
  return (
    <ModerationMenu
      className={className}
      reportLabel="Report"
      reportTarget={{ type: "user", id: userId, preview: `@${name}` }}
      userId={userId}
      username={name}
      onBlocked={() => onBlocked(userId)}
    />
  );
}

// ─── Speaker video tile (large, with fallback avatar) ────────────────────────
function SpeakerVideoTile({ participant, isLocalHost, roomId, onPromote, handsUp, videoTrack, isMe, onBlocked }) {
  const role = getRole(participant);
  const meta = parseMeta(participant?.metadata);
  const isSpeaking = participant?.isSpeaking;
  const name = participant?.name || `User ${meta.userId}`;
  const hasHandUp = handsUp.has(participant?.identity);

  return (
    <div className={`${styles.videoTile} ${isSpeaking ? styles.videoTileSpeaking : ""}`}>
      {/* Video feed or avatar fallback */}
      {videoTrack ? (
        <VideoTrack trackRef={videoTrack} className={styles.videoFeed} />
      ) : (
        <div className={styles.videoAvatarFallback}>
          <div className={styles.videoAvatar}>{name[0]?.toUpperCase()}</div>
        </div>
      )}

      {/* Info overlay at bottom */}
      <div className={styles.videoOverlay}>
        <span className={styles.videoName}>{name}</span>
        <span className={`${styles.videoRoleBadge} ${styles[role]}`}>{role}</span>
        {hasHandUp && <span className={styles.handIcon}>✋</span>}
      </div>

      {!isMe && (
        <PersonMenu participant={participant} name={name} onBlocked={onBlocked} className={styles.tileMenu} />
      )}

      {/* Host controls */}
      {isLocalHost && role === "listener" && !hasHandUp && (
        <button className={styles.inviteBtn} onClick={() => onPromote(participant.identity)}>
          Invite to speak
        </button>
      )}
      {isLocalHost && hasHandUp && (
        <button className={styles.approveBtn} onClick={() => onPromote(participant.identity)}>
          Approve ✋
        </button>
      )}
    </div>
  );
}

// ─── Listener tile (small, audio only) ───────────────────────────────────────
function ListenerTile({ participant, isLocalHost, onPromote, handsUp, isMe, onBlocked }) {
  const role = getRole(participant);
  const meta = parseMeta(participant?.metadata);
  const name = participant?.name || `User ${meta.userId}`;
  const hasHandUp = handsUp.has(participant?.identity);

  return (
    <div className={`${styles.participantTile} ${participant?.isSpeaking ? styles.speaking : ""}`}>
      <div className={styles.avatar}>{name[0]?.toUpperCase()}</div>
      <span className={styles.participantName}>{name}</span>
      <span className={`${styles.roleBadge} ${styles[role]}`}>{role}</span>
      {hasHandUp && <span className={styles.handIcon}>✋</span>}
      {!isMe && <PersonMenu participant={participant} name={name} onBlocked={onBlocked} />}
      {isLocalHost && role === "listener" && !hasHandUp && (
        <button className={styles.promoteBtn} onClick={() => onPromote(participant.identity)}>
          Invite to speak
        </button>
      )}
      {isLocalHost && hasHandUp && (
        <div className={styles.handActions}>
          <button className={styles.approveBtn} onClick={() => onPromote(participant.identity)}>
            Approve
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main inner room UI ───────────────────────────────────────────────────────
function RoomInner({ room, currentUser, onEnd }) {
  const navigate = useNavigate();
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const [muted, setMuted] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [chat, setChat] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [handsUp, setHandsUp] = useState(new Set());
  const [myHandUp, setMyHandUp] = useState(false);
  const chatEndRef = useRef(null);
  const chatInputRef = useRef(null);
  // Blocked people are left out of the stage, audience, audio and chat.
  const [blockedIds, addBlocked] = useBlockedUserIds();
  const blockedRef = useRef(blockedIds);
  blockedRef.current = blockedIds;

  const myRole = getRole(localParticipant);
  const isHost = myRole === "host";
  const isSpeaker = myRole === "speaker" || myRole === "host";

  // Story 62b: the host's custom emotes. Who may send them is in the
  // server-signed room metadata ("emotes": true for the host and fans with
  // the host in their Top 20); emotes from anyone else aren't shown.
  const [hostEmotes, setHostEmotes] = useState([]);
  useEffect(() => {
    let active = true;
    fetchEmotes(room.host_artist_id)
      .then((list) => active && setHostEmotes(list))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [room.host_artist_id]);
  const emotesByCode = useMemo(() => new Map(hostEmotes.map((e) => [e.code, e])), [hostEmotes]);
  const canEmote = parseMeta(localParticipant?.metadata).emotes === true;

  // Get all camera tracks and build identity → trackRef map
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }]);
  const videoTrackMap = useMemo(() => {
    const map = new Map();
    cameraTracks.forEach((t) => {
      if (t.participant?.identity) map.set(t.participant.identity, t);
    });
    return map;
  }, [cameraTracks]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat]);

  // Reactions go out lossy: a dropped one doesn't matter, and they shouldn't
  // queue up behind (or hold up) chat.
  const sendData = useCallback((payload, { lossy = false } = {}) => {
    if (!localParticipant) return;
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    localParticipant.publishData(encoded, lossy ? DataPacket_Kind.LOSSY : DataPacket_Kind.RELIABLE);
  }, [localParticipant]);

  const sendReaction = useCallback((payload) => sendData(payload, { lossy: true }), [sendData]);
  const { reactions, react, reactEmote, receive: receiveReaction } = useRoomReactions(sendReaction, {
    emotesByCode,
    canEmote,
  });

  // Handle incoming data messages
  const handleDataReceived = useCallback((msg) => {
    try {
      const { type, payload } = JSON.parse(new TextDecoder().decode(msg.payload));
      const senderIdentity = msg.from?.identity;
      if (isBlocked(senderIdentity, blockedRef.current)) return;
      const senderMayEmote = parseMeta(msg.from?.metadata).emotes === true;
      if (type === MSG.CHAT) {
        setChat((prev) => [
          ...prev,
          { from: payload.username, text: payload.text, ts: Date.now(), identity: senderIdentity, mayEmote: senderMayEmote },
        ]);
      } else if (type === MSG.RAISE_HAND) {
        setHandsUp((prev) => new Set([...prev, msg.from?.identity]));
      } else if (type === MSG.LOWER_HAND) {
        setHandsUp((prev) => { const s = new Set(prev); s.delete(msg.from?.identity); return s; });
      } else if (type === MSG.HAND_APPROVED) {
        setMyHandUp(false);
      } else if (type === MSG.REACTION) {
        receiveReaction(senderIdentity, payload, senderMayEmote);
      }
    } catch { /* ignore malformed messages */ }
  }, [receiveReaction]);

  useDataChannel(handleDataReceived);

  const toggleMute = () => {
    if (!localParticipant) return;
    localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  };

  const toggleCamera = () => {
    if (!localParticipant) return;
    localParticipant.setCameraEnabled(!camOn);
    setCamOn(!camOn);
  };

  const handleRaiseHand = () => {
    const next = !myHandUp;
    setMyHandUp(next);
    sendData({ type: next ? MSG.RAISE_HAND : MSG.LOWER_HAND });
  };

  const handlePromote = async (identity) => {
    try {
      await axiosInstance.post(`/rooms/${room.room_id}/promote/${identity}`);
      setHandsUp((prev) => { const s = new Set(prev); s.delete(identity); return s; });
      sendData({ type: MSG.HAND_APPROVED, payload: { identity } });
    } catch (err) {
      console.error("Promote failed:", err);
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    sendData({ type: MSG.CHAT, payload: { username: currentUser.username, text } });
    setChat((prev) => [...prev, { from: currentUser.username, text, ts: Date.now(), isMe: true, mayEmote: canEmote }]);
    setChatInput("");
  };

  // Puts the emoji where the cursor is, then hands focus back to the box.
  const insertEmoji = (emoji) => {
    const el = chatInputRef.current;
    const start = el?.selectionStart ?? chatInput.length;
    const end = el?.selectionEnd ?? chatInput.length;
    const next = (chatInput.slice(0, start) + emoji + chatInput.slice(end)).slice(0, 300);
    setChatInput(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const caret = Math.min(start + emoji.length, next.length);
      el.setSelectionRange(caret, caret);
    });
  };

  const handleEndOrLeave = async () => {
    if (isHost) {
      if (!window.confirm("End the room for everyone?")) return;
      try { await axiosInstance.post(`/rooms/${room.room_id}/end`); } catch { /* ignore */ }
    }
    onEnd();
    navigate("/rooms");
  };

  // Partition participants
  const myIdentity = localParticipant?.identity;
  const visible = participants.filter((p) => p.identity === myIdentity || !isBlocked(p, blockedIds));
  const speakers  = visible.filter((p) => ["host", "speaker"].includes(getRole(p)));
  const listeners = visible.filter((p) => getRole(p) === "listener");
  const visibleChat = chat.filter((m) => m.isMe || !isBlocked(m.identity, blockedIds));
  const handleBlocked = (userId) => {
    addBlocked(userId);
    setHandsUp((prev) => {
      const s = new Set(prev);
      s.delete(String(userId));
      return s;
    });
  };

  return (
    <div className={styles.roomLayout}>
      {/* Per person rather than RoomAudioRenderer, so a blocked person
          isn't heard either. */}
      {visible
        .filter((p) => p.identity !== myIdentity)
        .map((p) => (
          <ParticipantAudio key={`audio-${p.identity}`} participant={p} />
        ))}

      {/* ── Left panel ── */}
      <div className={styles.leftPanel}>
        <div className={styles.roomInfo}>
          <div className={styles.liveChip}><span className={styles.liveDot} />LIVE</div>
          <h2 className={styles.roomTitle}>{room.title}</h2>
          {room.description && <p className={styles.roomDesc}>{room.description}</p>}
          <p className={styles.hostLine}>Hosted by {room.host_username}</p>
        </div>

        {/* Speakers — video grid */}
        <div className={styles.participantsSection}>
          <h3 className={styles.sectionLabel}>On stage ({speakers.length})</h3>
          <div className={styles.videoGrid}>
            {speakers.map((p) => (
              <SpeakerVideoTile
                key={p.identity}
                participant={p}
                isLocalHost={isHost}
                roomId={room.room_id}
                onPromote={handlePromote}
                handsUp={handsUp}
                videoTrack={videoTrackMap.get(p.identity) || null}
                isMe={p.identity === myIdentity}
                onBlocked={handleBlocked}
              />
            ))}
          </div>

          {/* Listeners — small tiles */}
          {listeners.length > 0 && (
            <>
              <h3 className={styles.sectionLabel}>Audience ({listeners.length})</h3>
              <div className={styles.listenerGrid}>
                {listeners.map((p) => (
                  <ListenerTile
                    key={p.identity}
                    participant={p}
                    isLocalHost={isHost}
                    onPromote={handlePromote}
                    handsUp={handsUp}
                    isMe={p.identity === myIdentity}
                    onBlocked={handleBlocked}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className={styles.reactionArea}>
        <ReactionLayer reactions={reactions} />
      </div>

      {/* ── Right panel (chat) ── */}
      <div className={styles.rightPanel}>
        <div className={styles.chatHeader}>Room Chat</div>
        <div className={styles.chatMessages}>
          {visibleChat.length === 0 ? (
            <p className={styles.noChat}>No messages yet.</p>
          ) : (
            visibleChat.map((msg, i) => (
              <div key={i} className={`${styles.chatMsg} ${msg.isMe ? styles.chatMine : ""}`}>
                <span className={styles.chatFrom}>{msg.from}</span>
                <span className={styles.chatText}>
                  {(msg.mayEmote ? splitEmotes(msg.text, emotesByCode) : [msg.text]).map((part, j) =>
                    typeof part === "string" ? (
                      <React.Fragment key={j}>{part}</React.Fragment>
                    ) : (
                      <img
                        key={j}
                        src={part.emote.image_url}
                        alt={`:${part.emote.code}:`}
                        title={`:${part.emote.code}:`}
                        className={styles.chatEmote}
                      />
                    )
                  )}
                </span>
                {!msg.isMe && msg.identity && (
                  <PersonMenu
                    participant={msg.identity}
                    name={msg.from}
                    onBlocked={handleBlocked}
                    className={styles.chatMenu}
                  />
                )}
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>
        <form className={styles.chatForm} onSubmit={handleSendChat}>
          <EmojiPicker
            onPick={insertEmoji}
            emotes={hostEmotes}
            emotesLocked={!canEmote}
            lockedNote={`Add ${room.host_username || "the host"}'s artist page to your Top 20 to use these.`}
          />
          <input
            ref={chatInputRef}
            aria-label="Chat message"
            className={styles.chatInput}
            type="text"
            placeholder="Send a message..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={300}
          />
          <button type="submit" className={styles.chatSendBtn} disabled={!chatInput.trim()}>
            Send
          </button>
        </form>
      </div>

      {/* ── Controls bar ── */}
      <div className={styles.controlsBar}>
        {isSpeaker && (
          <>
            <button
              className={`${styles.controlBtn} ${muted ? styles.mutedBtn : styles.unmutedBtn}`}
              onClick={toggleMute}
            >
              {muted ? "🎤 Unmute" : "🔇 Mute"}
            </button>
            <button
              className={`${styles.controlBtn} ${camOn ? styles.camOnBtn : styles.camOffBtn}`}
              onClick={toggleCamera}
            >
              {camOn ? "📹 Camera On" : "📷 Camera Off"}
            </button>
          </>
        )}
        {!isSpeaker && (
          <button
            className={`${styles.controlBtn} ${myHandUp ? styles.handActiveBtn : styles.handBtn}`}
            onClick={handleRaiseHand}
          >
            {myHandUp ? "✋ Lower hand" : "✋ Raise hand"}
          </button>
        )}
        <ReactionBar onReact={react} emotes={canEmote ? hostEmotes : []} onReactEmote={reactEmote} />
        <button className={styles.leaveBtn} onClick={handleEndOrLeave}>
          {isHost ? "End Room" : "Leave"}
        </button>
      </div>
    </div>
  );
}

// ─── Room page — fetches token then connects ──────────────────────────────────
function Room() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [token, setToken]       = useState(location.state?.token || null);
  const [room, setRoom]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const roomRes = await axiosInstance.get(`/rooms/${id}`);
        setRoom(roomRes.data);
        if (!token) {
          const tokenRes = await axiosInstance.post(`/rooms/${id}/token`);
          setToken(tokenRes.data.token);
        }
      } catch (err) {
        const msg = err.response?.status === 410
          ? "This room has ended."
          : err.response?.data?.message || "Failed to join room.";
        setError(msg);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className={styles.centerState}>Joining room...</div>;

  if (error) {
    return (
      <div className={styles.centerState}>
        <p className={styles.errorText}>{error}</p>
        <button className={styles.backBtn} onClick={() => navigate("/rooms")}>Back to Rooms</button>
      </div>
    );
  }

  return (
    <LiveKitRoom
      serverUrl={LIVEKIT_URL}
      token={token}
      connect={true}
      audio={true}
      video={true}
      onConnected={() => setConnected(true)}
      onDisconnected={() => navigate("/rooms")}
      className={styles.lkRoom}
    >
      {connected && room && (
        <RoomInner room={room} currentUser={user} onEnd={() => {}} />
      )}
      {!connected && <div className={styles.centerState}>Connecting...</div>}
    </LiveKitRoom>
  );
}

export default Room;
