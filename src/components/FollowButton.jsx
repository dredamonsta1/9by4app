import React, { useEffect, useState } from "react";
import axiosInstance from "../utils/axiosInstance";

// `initialIsFollowing` usually arrives after the first render (the page loads
// who you follow), so the button follows the prop when it changes rather
// than freezing whatever it was on mount. `pending` = not known yet: the
// button waits instead of claiming "Follow" for someone you already follow.
const FollowButton = ({ targetUserId, initialIsFollowing = false, pending = false, onChange }) => {
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setIsFollowing(initialIsFollowing);
  }, [initialIsFollowing]);

  const handleToggleFollow = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      console.error("Follow error: No auth token found.");
      return;
    }

    setLoading(true);

    const endpoint = isFollowing ? "unfollow" : "follow";
    const method = isFollowing ? "delete" : "post";

    try {
      await axiosInstance[method](`/users/${targetUserId}/${endpoint}`);
      setIsFollowing(!isFollowing);
      onChange?.(!isFollowing);
    } catch (error) {
      const message = error.response?.data?.message || error.message;
      console.error("Follow error:", message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleToggleFollow}
      disabled={loading || pending}
      style={{
        padding: "8px 16px",
        backgroundColor: isFollowing ? "#ccc" : "#007bff",
        color: isFollowing ? "black" : "white",
        border: "none",
        borderRadius: "4px",
        cursor: loading || pending ? "not-allowed" : "pointer",
        fontWeight: "bold",
        marginLeft: "10px",
      }}
    >
      {loading || pending ? "..." : isFollowing ? "Unfollow" : "Follow"}
    </button>
  );
};

export default FollowButton;
