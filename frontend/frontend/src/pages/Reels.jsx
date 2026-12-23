
import { useEffect, useRef, useState } from "react";
import {
  getReels,
  toggleReelLike,
  getReelComments,
  addReelComment,
  shareReel,
  countReelView
} from "../services/api";
import {
  Heart,
  MessageCircle,
  Share2,
  Eye,
  Send,
  Volume2,
  VolumeX,
  Play,
  LoaderCircle,
  RefreshCw
} from "lucide-react";
import "./Reels.css";

const LANGUAGES = [
  { id: 1, name: "Telugu" },
  { id: 2, name: "English" },
  { id: 3, name: "Hindi" },
  { id: 4, name: "Tamil" },
  { id: 5, name: "Malayalam" },
  { id: 6, name: "Kannada" },
  { id: 7, name: "Bengali" },
  { id: 8, name: "Marathi" },
  { id: 9, name: "Spanish" },
  { id: 10, name: "French" },
  { id: 11, name: "Korean" },
  { id: 12, name: "Japanese" },
  { id: 13, name: "Arabic" },
  { id: 14, name: "Chinese" }
];
function Reels({ user, token, globalLanguage = "" }) {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("all");
  const [likedReels, setLikedReels] = useState({});
  const [comments, setComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [activeComments, setActiveComments] = useState(null);
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState({});
  const viewedRef = useRef(new Set());

  const loadReels = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getReels();
      const list = Array.isArray(data)
        ? data
        : data?.reels || data?.items || [];

      setReels(list);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load reels. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReels();
  }, []);
  console.log("Selected Language:", selectedLanguage);
console.log("Reel Language IDs:", reels.map((reel) => ({
  id: reel.id,
  language_id: reel.language_id
})));

  const effectiveLanguage = globalLanguage || selectedLanguage;

const filteredReels = reels.filter((reel) =>
  effectiveLanguage === "all" ||
  Number(reel.language_id) === Number(effectiveLanguage)
);
  console.log("Selected Language:", selectedLanguage);
console.table(reels.map((reel) => ({
  id: reel.id,
  language_id: reel.language_id
})));
console.log("Filtered Reels Count:", filteredReels.length);

  const updateBusy = (id, value) => {
    setBusy((previous) => ({ ...previous, [id]: value }));
  };

  const handleLike = async (reel) => {
    if (!token) {
      setError("Please login to like reels.");
      return;
    }

    updateBusy(reel.id, true);

    try {
      const result = await toggleReelLike(reel.id, token);

      setLikedReels((previous) => ({
        ...previous,
        [reel.id]: result.liked
      }));

      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? {
                ...item,
                likes_count: Math.max(
                  0,
                  Number(item.likes_count || 0) +
                    (result.liked ? 1 : -1)
                )
              }
            : item
        )
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to update like.");
    } finally {
      updateBusy(reel.id, false);
    }
  };

  const openComments = async (reel) => {
    setActiveComments(reel);

    try {
      const data = await getReelComments(reel.id);
      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : []
      }));
    } catch {
      setError("Unable to load comments.");
    }
  };

  const handleComment = async (reel) => {
    const commentText = (commentInputs[reel.id] || "").trim();

    if (!commentText) return;

    if (!token) {
      setError("Please login to comment.");
      return;
    }

    updateBusy(`comment-${reel.id}`, true);

    try {
      await addReelComment(reel.id, commentText, token);

      setCommentInputs((previous) => ({
        ...previous,
        [reel.id]: ""
      }));

      const data = await getReelComments(reel.id);

      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : []
      }));

      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? {
                ...item,
                comments_count: Number(item.comments_count || 0) + 1
              }
            : item
        )
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to add comment.");
    } finally {
      updateBusy(`comment-${reel.id}`, false);
    }
  };

  const handleShare = async (reel) => {
    if (!token) {
      setError("Please login to share reels.");
      return;
    }

    try {
      await shareReel(reel.id, token);

      const shareUrl = `${window.location.origin}/?reel=${reel.id}`;

      if (navigator.share) {
        await navigator.share({
          title: reel.title,
          text: reel.description || "Watch this reel on Echoes Of The Net",
          url: shareUrl
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setError("Reel link copied successfully!");
      } else {
        window.prompt("Copy this reel link:", shareUrl);
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setError("Unable to share reel.");
      }
    }
  };

  const handleView = async (reel) => {
    if (viewedRef.current.has(reel.id)) return;

    viewedRef.current.add(reel.id);

    try {
      const result = await countReelView(reel.id);

      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? { ...item, views: result.views }
            : item
        )
      );
    } catch {
      viewedRef.current.delete(reel.id);
    }
  };

  const isDirectVideo = (url = "") =>
    /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);

  return (
    <section className="reels-page">
      <div className="reels-heading">
        <div>
          <span className="reels-eyebrow">EON SHORT CONTENT</span>
          <h1>Reels</h1>
          <p>Discover stories from around the world.</p>
        </div>

        <button
          className="reels-refresh"
          onClick={loadReels}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

     {/* LANGUAGE FILTER */}
<div className="reels-language-bar">
  <button
    type="button"
    className={`reels-language-btn ${
      selectedLanguage === "all" ? "selected" : ""
    }`}
    onClick={() => setSelectedLanguage("all")}
  >
    All Languages
  </button>

  {LANGUAGES.map((language) => (
    <button
      type="button"
      key={language.id}
      className={`reels-language-btn ${
        String(selectedLanguage) === String(language.id)
          ? "selected"
          : ""
      }`}
      onClick={() => setSelectedLanguage(String(language.id))}
    >
      {language.name}
    </button>
  ))}
</div>

      {error && (
        <div className="reels-message" role="status">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {loading ? (
        <div className="reels-loading">
          <LoaderCircle className="reels-spinner" size={35} />
          <p>Loading reels...</p>
        </div>
      ) : filteredReels.length === 0 ? (
        <div className="reels-empty">
          <Play size={42} />
          <h2>No Reels Found</h2>
          <p>There are no reels in this language yet.</p>
        </div>
      ) : (
        <div className="reels-feed">
          {filteredReels.map((reel) => (
            <article className="reel-card" key={reel.id}>
              <div className="reel-video-area">
                {isDirectVideo(reel.video_url) ? (
                  <video
                    src={reel.video_url}
                    poster={reel.thumbnail_url || undefined}
                    controls
                    playsInline
                    muted={muted}
                    onPlay={() => handleView(reel)}
                  />
                ) : (
                  <div className="reel-external-video">
                    {reel.thumbnail_url && (
                      <img
                        src={reel.thumbnail_url}
                        alt={reel.title}
                      />
                    )}
                    <div className="reel-external-overlay">
                      <Play size={40} />
                      <h3>{reel.title}</h3>
                      <p>This video needs an external player.</p>
                      <a
                        href={reel.video_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open Original Video
                      </a>
                    </div>
                  </div>
                )}

                <div className="reel-video-top">
                  <span>EON REELS</span>
                  <button
                    onClick={() => setMuted(!muted)}
                    aria-label={muted ? "Unmute videos" : "Mute videos"}
                  >
                    {muted ? <VolumeX /> : <Volume2 />}
                  </button>
                </div>

                <div className="reel-video-info">
                  <h3>{reel.title || "Untitled Reel"}</h3>
                  <p>{reel.description || "Discover this reel."}</p>
                  <span>
                    @{reel.username || user?.username || "creator"}
                  </span>
                </div>

                <div className="reel-actions">
                  <button
                    className={likedReels[reel.id] ? "liked" : ""}
                    onClick={() => handleLike(reel)}
                    disabled={!!busy[reel.id]}
                  >
                    <Heart
                      fill={likedReels[reel.id] ? "currentColor" : "none"}
                    />
                    <span>{Number(reel.likes_count || 0)}</span>
                  </button>

                  <button onClick={() => openComments(reel)}>
                    <MessageCircle />
                    <span>{Number(reel.comments_count || 0)}</span>
                  </button>

                  <button onClick={() => handleShare(reel)}>
                    <Share2 />
                    <span>Share</span>
                  </button>

                  <div className="reel-views">
                    <Eye />
                    <span>{Number(reel.views || 0)}</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {activeComments && (
        <div
          className="reel-modal-backdrop"
          onClick={() => setActiveComments(null)}
        >
          <section
            className="reel-comments-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <h2>Comments</h2>
              <button onClick={() => setActiveComments(null)}>×</button>
            </header>

            <div className="reel-comments-list">
              {(comments[activeComments.id] || []).length === 0 ? (
                <p>No comments yet. Be the first!</p>
              ) : (
                comments[activeComments.id].map((comment) => (
                  <div className="reel-comment" key={comment.id}>
                    <strong>@{comment.username || "user"}</strong>
                    <p>{comment.comment_text}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleComment(activeComments);
              }}
              className="reel-comment-form"
            >
              <input
                type="text"
                maxLength={1000}
                placeholder="Write a comment..."
                value={commentInputs[activeComments.id] || ""}
                onChange={(event) =>
                  setCommentInputs((previous) => ({
                    ...previous,
                    [activeComments.id]: event.target.value
                  }))
                }
              />
              <button
                type="submit"
                disabled={!!busy[`comment-${activeComments.id}`]}
              >
                <Send size={18} />
              </button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default Reels;
