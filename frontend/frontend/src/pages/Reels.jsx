import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addReelComment,
  countReelView,
  createReel,
  deleteReel,
  getReelComments,
  getReels,
  shareReel,
  toggleReelLike,
  updateReel,
  uploadReelVideo,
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
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  X,
  Upload,
  Video,
} from "lucide-react";
import "./Reels.css";

import { SERVER_URL } from "../config";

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
  { id: 14, name: "Chinese" },
];

const EMPTY_DRAFT = {
  title: "",
  description: "",
  video_url: "",
  thumbnail_url: "",
  language_id: "1",
  file: null,
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.detail || error?.message || fallback;

const isDirectVideo = (url = "") =>
  typeof url === "string" &&
  /\.(mp4|webm|ogg|mov|m4v)(\?.*)?(#.*)?$/i.test(url.trim());

// Turn public Instagram Reel, post, and reels links into Instagram embed URLs.
const getInstagramEmbedUrl = (url = "") => {
  try {
    const parsed = new URL(url.trim());
    const hostname = parsed.hostname.toLowerCase();
    const allowedHosts = [
      "instagram.com",
      "www.instagram.com",
      "m.instagram.com",
    ];

    if (!allowedHosts.includes(hostname)) return null;

    const match = parsed.pathname.match(
      /^\/(reel|reels|p)\/([A-Za-z0-9_-]+)\/?$/i
    );
    if (!match) return null;

    const type = match[1].toLowerCase() === "reels"
      ? "reel"
      : match[1].toLowerCase();

    return `https://www.instagram.com/${type}/${match[2]}/embed/`;
  } catch {
    return null;
  }
};

// Resolve API-relative uploaded media paths against the FastAPI server.
const resolveMediaUrl = (url) => {
  if (!url || typeof url !== "string") return "";

  const cleanUrl = url.trim();
  if (/^(https?:)?\/\//i.test(cleanUrl)) return cleanUrl;
  if (/^(blob:|data:)/i.test(cleanUrl)) return cleanUrl;
  if (cleanUrl.startsWith("/")) return `${SERVER_URL}${cleanUrl}`;

  return cleanUrl;
};

function Reels({ user, token, globalLanguage = "" }) {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("all");
  const [likedReels, setLikedReels] = useState({});
  const [comments, setComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [activeComments, setActiveComments] = useState(null);
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState({});
  const [modalMode, setModalMode] = useState(null);
  const [editingReel, setEditingReel] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [playingReels, setPlayingReels] = useState({});

  const feedRef = useRef(null);
  const videoRefs = useRef(new Map());
  const viewedRef = useRef(new Set());

  const effectiveLanguage = globalLanguage || selectedLanguage;

  const filteredReels = useMemo(
    () =>
      reels.filter(
        (reel) =>
          effectiveLanguage === "all" ||
          Number(reel.language_id) === Number(effectiveLanguage)
      ),
    [reels, effectiveLanguage]
  );

  const loadReels = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getReels();
      const list = Array.isArray(data)
        ? data
        : data?.reels || data?.items || [];

      setReels(list);
      setLikedReels((previous) => {
        const next = { ...previous };
        list.forEach((reel) => {
          if (typeof next[reel.id] === "undefined") {
            next[reel.id] = Boolean(reel.is_liked);
          }
        });
        return next;
      });
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load reels. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReels();
  }, [loadReels]);

  const updateBusy = (key, value) => {
    setBusy((previous) => ({ ...previous, [key]: value }));
  };

  const handleView = useCallback(async (reelId) => {
    if (viewedRef.current.has(reelId)) return;

    viewedRef.current.add(reelId);
    try {
      const result = await countReelView(reelId);
      setReels((previous) =>
        previous.map((item) =>
          item.id === reelId ? { ...item, views: result.views } : item
        )
      );
    } catch {
      viewedRef.current.delete(reelId);
    }
  }, []);

  // Play the most visible native video and pause all other native videos.
  // Instagram iframes are cross-origin and cannot be controlled by this observer.
  useEffect(() => {
    const root = feedRef.current;
    if (!root || filteredReels.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter(
            (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.65
          )
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visibleEntries.length === 0) {
          videoRefs.current.forEach((video) => video?.pause());
          return;
        }

        const selectedCard = visibleEntries[0].target;
        const nextId = Number(selectedCard.dataset.reelId);
        handleView(nextId);

        videoRefs.current.forEach((video, reelId) => {
          if (!video) return;

          if (Number(reelId) === nextId) {
            video.muted = muted;
            const playRequest = video.play();
            if (playRequest?.catch) playRequest.catch(() => {});
          } else {
            video.pause();
          }
        });
      },
      {
        root,
        threshold: [0, 0.25, 0.5, 0.65, 0.8, 1],
      }
    );

    root.querySelectorAll(".reel-card").forEach((card) => observer.observe(card));

    return () => {
      observer.disconnect();
      videoRefs.current.forEach((video) => video?.pause());
    };
  }, [filteredReels, muted, handleView]);

  const handleLike = async (reel) => {
    if (!token) {
      setError("Please log in to like reels.");
      return;
    }

    updateBusy(`like-${reel.id}`, true);
    try {
      const result = await toggleReelLike(reel.id, token);
      setLikedReels((previous) => ({
        ...previous,
        [reel.id]: Boolean(result.liked),
      }));
      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? {
                ...item,
                is_liked: Boolean(result.liked),
                likes_count: Math.max(
                  0,
                  Number(item.likes_count || 0) + (result.liked ? 1 : -1)
                ),
              }
            : item
        )
      );
    } catch (err) {
      setError(getErrorMessage(err, "Unable to update like."));
    } finally {
      updateBusy(`like-${reel.id}`, false);
    }
  };

  const openComments = async (reel) => {
    setActiveComments(reel);
    try {
      const data = await getReelComments(reel.id);
      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : [],
      }));
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load comments."));
    }
  };

  const handleComment = async (reel) => {
    const commentText = (commentInputs[reel.id] || "").trim();
    if (!commentText) return;

    if (!token) {
      setError("Please log in to comment.");
      return;
    }

    updateBusy(`comment-${reel.id}`, true);
    try {
      await addReelComment(reel.id, commentText, token);
      setCommentInputs((previous) => ({ ...previous, [reel.id]: "" }));

      const data = await getReelComments(reel.id);
      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : [],
      }));

      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? { ...item, comments_count: Number(item.comments_count || 0) + 1 }
            : item
        )
      );
    } catch (err) {
      setError(getErrorMessage(err, "Unable to add comment."));
    } finally {
      updateBusy(`comment-${reel.id}`, false);
    }
  };

  const handleShare = async (reel) => {
    if (!token) {
      setError("Please log in to share reels.");
      return;
    }

    try {
      await shareReel(reel.id, token);
      const shareUrl = `${window.location.origin}/?reel=${reel.id}`;

      if (navigator.share) {
        await navigator.share({
          title: reel.title,
          text: reel.description || "Watch this reel on Echoes Of The Net",
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice("Reel link copied to clipboard.");
      } else {
        window.prompt("Copy this reel link:", shareUrl);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(getErrorMessage(err, "Unable to share reel."));
      }
    }
  };

  const togglePlayback = (reelId) => {
    const video = videoRefs.current.get(reelId);
    if (!video) return;

    if (video.paused) {
      video.muted = muted;
      const playRequest = video.play();
      if (playRequest?.catch) playRequest.catch(() => {});
    } else {
      video.pause();
    }
  };

  const openCreateModal = () => {
    if (!token) {
      setError("Please log in to create a reel.");
      return;
    }
    setEditingReel(null);
    setDraft(EMPTY_DRAFT);
    setModalMode("create");
  };

  const openEditModal = (reel) => {
    setEditingReel(reel);
    setDraft({
      title: reel.title || "",
      description: reel.description || "",
      video_url: reel.video_url || "",
      thumbnail_url: reel.thumbnail_url || "",
      language_id: reel.language_id ? String(reel.language_id) : "",
      file: null,
    });
    setModalMode("edit");
  };

  const closeEditor = () => {
    if (saving) return;
    setModalMode(null);
    setEditingReel(null);
    setDraft(EMPTY_DRAFT);
  };

  const handleSaveReel = async (event) => {
    event.preventDefault();

    if (!token) {
      setError("Please log in to manage reels.");
      return;
    }

    const title = draft.title.trim();
    if (!title) {
      setError("Please enter a reel title.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const languageId = draft.language_id ? Number(draft.language_id) : null;

      if (modalMode === "edit" && editingReel) {
        const payload = {
          title,
          description: draft.description.trim(),
          video_url: draft.video_url.trim(),
          thumbnail_url: draft.thumbnail_url.trim() || null,
          language_id: languageId,
        };
        await updateReel(editingReel.id, payload, token);
        setNotice("Reel updated successfully.");
      } else if (draft.file) {
        const formData = new FormData();
        formData.append("file", draft.file);
        formData.append("title", title);
        formData.append("description", draft.description.trim());
        if (languageId) formData.append("language_id", String(languageId));
        if (draft.thumbnail_url.trim()) {
          formData.append("thumbnail_url", draft.thumbnail_url.trim());
        }
        await uploadReelVideo(formData, token);
        setNotice("Reel uploaded successfully.");
      } else {
        if (!draft.video_url.trim()) {
          setError("Choose a video file or enter a direct video URL.");
          return;
        }

        await createReel(
          {
            title,
            description: draft.description.trim(),
            video_url: draft.video_url.trim(),
            thumbnail_url: draft.thumbnail_url.trim() || null,
            language_id: languageId,
          },
          token
        );
        setNotice("Reel created successfully.");
      }

      setModalMode(null);
      setEditingReel(null);
      setDraft(EMPTY_DRAFT);
      await loadReels();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to save reel."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReel = async (reel) => {
    if (!token) {
      setError("Please log in to delete reels.");
      return;
    }

    const confirmed = window.confirm(
      `Delete "${reel.title || "this reel"}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    updateBusy(`delete-${reel.id}`, true);
    try {
      await deleteReel(reel.id, token);
      setReels((previous) => previous.filter((item) => item.id !== reel.id));
      viewedRef.current.delete(reel.id);
      setNotice("Reel deleted successfully.");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to delete reel."));
    } finally {
      updateBusy(`delete-${reel.id}`, false);
    }
  };

  const canManageReel = (reel) =>
    Number(reel.user_id) === Number(user?.id) ||
    String(user?.role || "").toLowerCase() === "admin";

  const closeComments = () => setActiveComments(null);

  return (
    <section className="reels-page">
      <div className="reels-heading">
        <div>
          <span className="reels-eyebrow">EON SHORT CONTENT</span>
          <h1>Reels</h1>
          <p>Discover stories from around the world.</p>
        </div>

        <div className="reels-heading-actions">
          <button
            type="button"
            className="reels-refresh"
            onClick={loadReels}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "reels-refresh-spin" : ""}
            />
            Refresh
          </button>
          <button
            type="button"
            className="reels-create"
            onClick={openCreateModal}
          >
            <Plus size={18} />
            Create Reel
          </button>
        </div>
      </div>

      <div className="reels-language-bar" aria-label="Filter reels by language">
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
              String(selectedLanguage) === String(language.id) ? "selected" : ""
            }`}
            onClick={() => setSelectedLanguage(String(language.id))}
          >
            {language.name}
          </button>
        ))}
      </div>

      {globalLanguage && (
        <p className="reels-filter-note">
          Showing reels for your selected app language. Change the global language
          to see another selection.
        </p>
      )}

      {error && (
        <div className="reels-message reels-message-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setError("")}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {notice && (
        <div className="reels-message reels-message-success" role="status">
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setNotice("")}
          >
            <X size={17} />
          </button>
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
          {token && (
            <button
              type="button"
              className="reels-create"
              onClick={openCreateModal}
            >
              <Plus size={18} />
              Create the first reel
            </button>
          )}
        </div>
      ) : (
        <div className="reels-feed" ref={feedRef}>
          {filteredReels.map((reel) => {
            const isLiked = Boolean(
              typeof likedReels[reel.id] === "undefined"
                ? reel.is_liked
                : likedReels[reel.id]
            );
            const isOwner = canManageReel(reel);
            const directVideo = isDirectVideo(reel.video_url);
            const instagramEmbedUrl = getInstagramEmbedUrl(reel.video_url);

            return (
              <article
                className="reel-card"
                key={reel.id}
                data-reel-id={reel.id}
              >
                <div className="reel-video-area">
                  {directVideo ? (
                    <video
                      ref={(element) => {
                        if (element) videoRefs.current.set(reel.id, element);
                        else videoRefs.current.delete(reel.id);
                      }}
                      src={resolveMediaUrl(reel.video_url)}
                      poster={
                        reel.thumbnail_url
                          ? resolveMediaUrl(reel.thumbnail_url)
                          : undefined
                      }
                      playsInline
                      loop
                      muted={muted}
                      preload="metadata"
                      onClick={() => togglePlayback(reel.id)}
                      onPlay={() =>
                        setPlayingReels((previous) => ({
                          ...previous,
                          [reel.id]: true,
                        }))
                      }
                      onPause={() =>
                        setPlayingReels((previous) => ({
                          ...previous,
                          [reel.id]: false,
                        }))
                      }
                      onError={() =>
                        setError(
                          `Unable to play "${
                            reel.title || "this reel"
                          }". Check its video URL.`
                        )
                      }
                      aria-label={reel.title || "Reel video"}
                    />
                  ) : instagramEmbedUrl ? (
                    <div
                      className="reel-instagram-embed"
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        overflow: "hidden",
                        background: "#000",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <iframe
                        src={instagramEmbedUrl}
                        title={`Instagram Reel - ${reel.title || "Instagram video"}`}
                        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        style={{
                          display: "block",
                          width: "100%",
                          height: "100%",
                          minHeight: "500px",
                          border: 0,
                          background: "#000",
                        }}
                      />
                    </div>
                  ) : (
                    <div className="reel-external-video">
                      {reel.thumbnail_url && (
                        <img
                          src={resolveMediaUrl(reel.thumbnail_url)}
                          alt={reel.title || "Reel thumbnail"}
                        />
                      )}
                      <div className="reel-external-overlay">
                        <Play size={40} />
                        <h3>{reel.title || "External Video"}</h3>
                        <p>This link needs an external video player.</p>
                        <a
                          href={reel.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open Original Video
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="reel-video-shade" style={{ pointerEvents: "none" }} />

                  <div className="reel-video-top">
                    <span>EON REELS</span>
                    <div className="reel-video-top-actions">
                      {isOwner && (
                        <>
                          <button
                            type="button"
                            aria-label="Edit reel"
                            title="Edit reel"
                            onClick={() => openEditModal(reel)}
                          >
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete reel"
                            title="Delete reel"
                            disabled={!!busy[`delete-${reel.id}`]}
                            onClick={() => handleDeleteReel(reel)}
                          >
                            <Trash2 size={17} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setMuted((previous) => !previous)}
                        aria-label={muted ? "Unmute videos" : "Mute videos"}
                        title={muted ? "Unmute videos" : "Mute videos"}
                      >
                        {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
                      </button>
                    </div>
                  </div>

                  {directVideo && !playingReels[reel.id] && (
                    <button
                      type="button"
                      className="reel-play-overlay"
                      aria-label="Play reel"
                      onClick={() => togglePlayback(reel.id)}
                    >
                      <Play size={30} fill="currentColor" />
                    </button>
                  )}

                  <div className="reel-video-info">
                    <h3>{reel.title || "Untitled Reel"}</h3>
                    {reel.description && <p>{reel.description}</p>}
                    <span>@{reel.username || user?.username || "creator"}</span>
                  </div>

                  <div className="reel-actions">
                    <button
                      type="button"
                      className={isLiked ? "liked" : ""}
                      onClick={() => handleLike(reel)}
                      disabled={!!busy[`like-${reel.id}`]}
                      aria-label={isLiked ? "Unlike reel" : "Like reel"}
                    >
                      <Heart fill={isLiked ? "currentColor" : "none"} />
                      <span>{Number(reel.likes_count || 0)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openComments(reel)}
                      aria-label="View comments"
                    >
                      <MessageCircle />
                      <span>{Number(reel.comments_count || 0)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShare(reel)}
                      aria-label="Share reel"
                    >
                      <Share2 />
                      <span>Share</span>
                    </button>

                    <div
                      className="reel-views"
                      aria-label={`${Number(reel.views || 0)} views`}
                    >
                      <Eye />
                      <span>{Number(reel.views || 0)}</span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeComments && (
        <div className="reel-modal-backdrop" onClick={closeComments}>
          <section
            className="reel-comments-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reel-comments-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="reels-eyebrow">COMMUNITY</span>
                <h2 id="reel-comments-title">Comments</h2>
              </div>
              <button
                type="button"
                aria-label="Close comments"
                onClick={closeComments}
              >
                <X />
              </button>
            </header>

            <div className="reel-comments-list">
              {(comments[activeComments.id] || []).length === 0 ? (
                <p className="reel-no-comments">No comments yet. Be the first!</p>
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
                placeholder={token ? "Write a comment..." : "Log in to comment"}
                value={commentInputs[activeComments.id] || ""}
                onChange={(event) =>
                  setCommentInputs((previous) => ({
                    ...previous,
                    [activeComments.id]: event.target.value,
                  }))
                }
                disabled={!token || !!busy[`comment-${activeComments.id}`]}
              />
              <button
                type="submit"
                disabled={
                  !token ||
                  !String(commentInputs[activeComments.id] || "").trim() ||
                  !!busy[`comment-${activeComments.id}`]
                }
                aria-label="Send comment"
              >
                <Send size={18} />
              </button>
            </form>
          </section>
        </div>
      )}

      {modalMode && (
        <div className="reel-modal-backdrop" onClick={closeEditor}>
          <section
            className="reel-editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reel-editor-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="reels-eyebrow">ECHOES OF THE NET</span>
                <h2 id="reel-editor-title">
                  {modalMode === "edit" ? "Edit Reel" : "Create a Reel"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close editor"
                onClick={closeEditor}
              >
                <X />
              </button>
            </header>

            <form className="reel-editor-form" onSubmit={handleSaveReel}>
              <label>
                Reel title
                <input
                  value={draft.title}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      title: event.target.value,
                    }))
                  }
                  maxLength={255}
                  required
                  placeholder="Enter a title"
                />
              </label>

              <label>
                Description
                <textarea
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  rows={3}
                  placeholder="Tell viewers about your reel"
                />
              </label>

              <label>
                Language
                <select
                  value={draft.language_id}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      language_id: event.target.value,
                    }))
                  }
                >
                  <option value="">Not specified</option>
                  {LANGUAGES.map((language) => (
                    <option key={language.id} value={language.id}>
                      {language.name}
                    </option>
                  ))}
                </select>
              </label>

              {modalMode === "create" && (
                <label className="reel-file-picker">
                  <span>
                    <Upload size={18} /> Choose video file (optional)
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-m4v"
                    onChange={(event) =>
                      setDraft((previous) => ({
                        ...previous,
                        file: event.target.files?.[0] || null,
                      }))
                    }
                  />
                  {draft.file && (
                    <small>
                      <Video size={14} /> {draft.file.name}
                    </small>
                  )}
                  <small>Maximum upload size: 500 MB.</small>
                </label>
              )}

              <label>
                {modalMode === "edit"
                  ? "Video URL"
                  : "Video URL (when not uploading a file)"}
                <input
                  type="text"
                  value={draft.video_url}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      video_url: event.target.value,
                    }))
                  }
                  placeholder="https://example.com/video.mp4"
                  required={modalMode === "edit" || !draft.file}
                />
              </label>

              <label>
                Thumbnail URL (optional)
                <input
                  type="text"
                  value={draft.thumbnail_url}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      thumbnail_url: event.target.value,
                    }))
                  }
                  placeholder="https://example.com/thumbnail.jpg"
                />
              </label>

              <div className="reel-editor-actions">
                <button
                  type="button"
                  className="reel-secondary-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="reels-create" disabled={saving}>
                  {saving ? (
                    <LoaderCircle size={17} className="reels-spinner" />
                  ) : modalMode === "edit" ? (
                    <Pencil size={17} />
                  ) : (
                    <Plus size={18} />
                  )}
                  {saving
                    ? "Saving..."
                    : modalMode === "edit"
                      ? "Save Changes"
                      : "Publish Reel"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default Reels;
