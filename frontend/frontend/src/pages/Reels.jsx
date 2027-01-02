
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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
  replaceReelVideo,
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
  ExternalLink,
} from "lucide-react";

import "./Reels.css";
import ContentFeedback from "../components/ContentFeedback";
import { SERVER_URL } from "../config";

/* -----------------------------------------
   LANGUAGES
----------------------------------------- */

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
  error?.response?.data?.detail ||
  error?.message ||
  fallback;

/* -----------------------------------------
   MEDIA URL RESOLVER
----------------------------------------- */

const resolveMediaUrl = (url) => {
  if (!url || typeof url !== "string") return "";

  const cleanUrl = url.trim();

  if (/^(https?:)?\/\//i.test(cleanUrl)) {
    return cleanUrl;
  }

  if (/^(blob:|data:)/i.test(cleanUrl)) {
    return cleanUrl;
  }

  if (cleanUrl.startsWith("/")) {
    return `${SERVER_URL}${cleanUrl}`;
  }

  if (
    cleanUrl.startsWith("uploads/") ||
    cleanUrl.startsWith("static/")
  ) {
    return `${SERVER_URL}/${cleanUrl}`;
  }

  return cleanUrl;
};

/* -----------------------------------------
   VIDEO PROVIDER DETECTION

   Supported:
   - Instagram
   - YouTube
   - Vimeo
   - Dailymotion
   - Direct MP4/video URLs
   - Backend uploaded video paths
----------------------------------------- */

const getVideoPlayer = (url) => {
  if (!url || typeof url !== "string") {
    return {
      type: "unsupported",
      url: "",
    };
  }

  const cleanUrl = url.trim();

  // Backend relative video paths
  if (
    cleanUrl.startsWith("/uploads/") ||
    cleanUrl.startsWith("uploads/")
  ) {
    return {
      type: "direct",
      url: resolveMediaUrl(cleanUrl),
    };
  }

  // Blob and data URLs
  if (/^(blob:|data:)/i.test(cleanUrl)) {
    return {
      type: "direct",
      url: cleanUrl,
    };
  }

  try {
    const parsed = new URL(cleanUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    /* Instagram */

    if (
      host === "instagram.com" ||
      host.endsWith(".instagram.com")
    ) {
      const match = path.match(
        /^\/(reel|reels|p)\/([A-Za-z0-9_-]+)\/?/
      );

      if (!match) {
        return {
          type: "unsupported",
          url: cleanUrl,
        };
      }

      const postType =
        match[1].toLowerCase() === "reels"
          ? "reel"
          : match[1].toLowerCase();

      return {
        type: "instagram",
        url: `https://www.instagram.com/${postType}/${match[2]}/embed/`,
      };
    }

    /* YouTube */

    if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtu.be"
    ) {
      let videoId = "";

      if (host === "youtu.be") {
        videoId = path.split("/").filter(Boolean)[0] || "";
      } else if (path.startsWith("/shorts/")) {
        videoId = path.split("/")[2] || "";
      } else if (path.startsWith("/embed/")) {
        videoId = path.split("/")[2] || "";
      } else {
        videoId = parsed.searchParams.get("v") || "";
      }

      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return {
          type: "unsupported",
          url: cleanUrl,
        };
      }

      return {
        type: "youtube",
        url: `https://www.youtube.com/embed/${videoId}?playsinline=1&rel=0`,
      };
    }

    /* Vimeo */

    if (
      host === "vimeo.com" ||
      host === "www.vimeo.com" ||
      host === "player.vimeo.com"
    ) {
      const match = path.match(/\/(?:video\/)?(\d+)/);

      if (!match) {
        return {
          type: "unsupported",
          url: cleanUrl,
        };
      }

      return {
        type: "vimeo",
        url: `https://player.vimeo.com/video/${match[1]}`,
      };
    }

    /* Dailymotion */

    if (
      host === "dailymotion.com" ||
      host === "www.dailymotion.com" ||
      host === "dai.ly"
    ) {
      const match =
        path.match(/\/video\/([A-Za-z0-9]+)/) ||
        path.match(/^\/([A-Za-z0-9]+)/);

      if (!match) {
        return {
          type: "unsupported",
          url: cleanUrl,
        };
      }

      return {
        type: "dailymotion",
        url: `https://www.dailymotion.com/embed/video/${match[1]}`,
      };
    }

    /* Other HTTP/HTTPS URLs */

    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:"
    ) {
      return {
        type: "direct",
        url: cleanUrl,
      };
    }

    return {
      type: "unsupported",
      url: cleanUrl,
    };
  } catch {
    return {
      type: "unsupported",
      url: cleanUrl,
    };
  }
};

/* -----------------------------------------
   MULTIPART FORM DATA
----------------------------------------- */

const buildReelFormData = (draft, title, languageId) => {
  const formData = new FormData();

  if (draft.file) {
    formData.append("file", draft.file);
  }

  formData.append("title", title);

  formData.append(
    "description",
    draft.description.trim()
  );

  formData.append(
    "language_id",
    languageId ? String(languageId) : "0"
  );

  formData.append(
    "thumbnail_url",
    draft.thumbnail_url.trim()
  );

  return formData;
};

/* -----------------------------------------
   REELS COMPONENT
----------------------------------------- */

function Reels({
  user,
  token,
  globalLanguage = "",
}) {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedLanguage, setSelectedLanguage] =
    useState("all");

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
  const [failedVideos, setFailedVideos] = useState({});

  const feedRef = useRef(null);
  const videoRefs = useRef(new Map());
  const viewedRef = useRef(new Set());

  const effectiveLanguage =
    globalLanguage || selectedLanguage;

  /* -----------------------------------------
     FILTER REELS
  ----------------------------------------- */

  const filteredReels = useMemo(() => {
    return reels.filter((reel) => {
      return (
        effectiveLanguage === "all" ||
        Number(reel.language_id) ===
          Number(effectiveLanguage)
      );
    });
  }, [reels, effectiveLanguage]);

  /* -----------------------------------------
     BUSY STATE
  ----------------------------------------- */

  const updateBusy = (key, value) => {
    setBusy((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  /* -----------------------------------------
     LOAD REELS
  ----------------------------------------- */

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

      setFailedVideos({});
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to load reels. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReels();
  }, [loadReels]);

  /* -----------------------------------------
     COUNT VIEWS
  ----------------------------------------- */

  const handleView = useCallback(async (reelId) => {
    if (viewedRef.current.has(reelId)) return;

    viewedRef.current.add(reelId);

    try {
      const result = await countReelView(reelId);

      setReels((previous) =>
        previous.map((item) =>
          item.id === reelId
            ? {
                ...item,
                views:
                  result?.views ??
                  Number(item.views || 0) + 1,
              }
            : item
        )
      );
    } catch {
      viewedRef.current.delete(reelId);
    }
  }, []);

  /* -----------------------------------------
     AUTOMATIC DIRECT VIDEO PLAYBACK
  ----------------------------------------- */

  useEffect(() => {
    const root = feedRef.current;

    if (!root || filteredReels.length === 0) {
      return undefined;
    }

    const visibilityByCard = new Map();

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibilityByCard.set(
            entry.target,
            entry.isIntersecting
              ? entry.intersectionRatio
              : 0
          );
        });

        const mostVisible = [
          ...visibilityByCard.entries(),
        ]
          .filter(
            ([card, ratio]) =>
              card.isConnected && ratio >= 0.65
          )
          .sort((a, b) => b[1] - a[1])[0];

        if (!mostVisible) {
          videoRefs.current.forEach((video) => {
            video?.pause();
          });

          return;
        }

        const selectedCard = mostVisible[0];
        const nextId = Number(
          selectedCard.dataset.reelId
        );

        handleView(nextId);

        videoRefs.current.forEach((video, reelId) => {
          if (!video) return;

          if (Number(reelId) === nextId) {
            video.muted = muted;

            const playRequest = video.play();

            if (
              playRequest &&
              typeof playRequest.then === "function"
            ) {
              playRequest.catch((playError) => {
                if (
                  playError?.name !== "NotAllowedError" &&
                  playError?.name !== "AbortError"
                ) {
                  console.error(
                    "Automatic playback failed:",
                    playError
                  );
                }
              });
            }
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

    root.querySelectorAll(".reel-card").forEach(
      (card) => observer.observe(card)
    );

    return () => {
      observer.disconnect();
      visibilityByCard.clear();

      videoRefs.current.forEach((video) => {
        video?.pause();
      });
    };
  }, [filteredReels, muted, handleView]);

  /* -----------------------------------------
     LIKE / UNLIKE
  ----------------------------------------- */

  const handleLike = async (reel) => {
    if (!token) {
      setError("Please log in to like reels.");
      return;
    }

    updateBusy(`like-${reel.id}`, true);

    try {
      const result = await toggleReelLike(
        reel.id,
        token
      );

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
                  Number(item.likes_count || 0) +
                    (result.liked ? 1 : -1)
                ),
              }
            : item
        )
      );
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to update like.")
      );
    } finally {
      updateBusy(`like-${reel.id}`, false);
    }
  };

  /* -----------------------------------------
     COMMENTS
  ----------------------------------------- */

  const openComments = async (reel) => {
    setActiveComments(reel);

    try {
      const data = await getReelComments(reel.id);

      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : [],
      }));
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load comments.")
      );
    }
  };

  const handleComment = async (reel) => {
    const commentText = (
      commentInputs[reel.id] || ""
    ).trim();

    if (!commentText) return;

    if (!token) {
      setError("Please log in to comment.");
      return;
    }

    updateBusy(`comment-${reel.id}`, true);

    try {
      await addReelComment(
        reel.id,
        commentText,
        token
      );

      setCommentInputs((previous) => ({
        ...previous,
        [reel.id]: "",
      }));

      const data = await getReelComments(reel.id);

      setComments((previous) => ({
        ...previous,
        [reel.id]: Array.isArray(data) ? data : [],
      }));

      setReels((previous) =>
        previous.map((item) =>
          item.id === reel.id
            ? {
                ...item,
                comments_count:
                  Number(item.comments_count || 0) + 1,
              }
            : item
        )
      );
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to add comment.")
      );
    } finally {
      updateBusy(`comment-${reel.id}`, false);
    }
  };

  const closeComments = () => {
    setActiveComments(null);
  };

  /* -----------------------------------------
     SHARE
  ----------------------------------------- */

  const handleShare = async (reel) => {
    if (!token) {
      setError("Please log in to share reels.");
      return;
    }

    try {
      await shareReel(reel.id, token);

      const shareUrl =
        `${window.location.origin}/?reel=${reel.id}`;

      if (navigator.share) {
        await navigator.share({
          title: reel.title,
          text:
            reel.description ||
            "Watch this reel on Echoes Of The Net",
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice("Reel link copied to clipboard.");
      } else {
        window.prompt(
          "Copy this reel link:",
          shareUrl
        );
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(
          getErrorMessage(err, "Unable to share reel.")
        );
      }
    }
  };

  /* -----------------------------------------
     MANUAL PLAYBACK
  ----------------------------------------- */

  const togglePlayback = (reelId) => {
    const video = videoRefs.current.get(reelId);

    if (!video) return;

    if (video.paused) {
      video.muted = muted;

      const playRequest = video.play();

      if (playRequest?.catch) {
        playRequest.catch((playError) => {
          console.error(
            `Failed to play reel ${reelId}:`,
            playError
          );
        });
      }
    } else {
      video.pause();
    }
  };

  /* -----------------------------------------
     CREATE MODAL
  ----------------------------------------- */

  const openCreateModal = () => {
    if (!token) {
      setError("Please log in to create a reel.");
      return;
    }

    setEditingReel(null);
    setDraft({ ...EMPTY_DRAFT });
    setModalMode("create");
  };

  /* -----------------------------------------
     EDIT MODAL
  ----------------------------------------- */

  const openEditModal = (reel) => {
    setEditingReel(reel);

    setDraft({
      title: reel.title || "",
      description: reel.description || "",
      video_url: reel.video_url || "",
      thumbnail_url: reel.thumbnail_url || "",
      language_id: reel.language_id
        ? String(reel.language_id)
        : "",
      file: null,
    });

    setModalMode("edit");
  };

  const closeEditor = () => {
    if (saving) return;

    setModalMode(null);
    setEditingReel(null);
    setDraft({ ...EMPTY_DRAFT });
  };

  /* -----------------------------------------
     SAVE / CREATE / UPDATE / REPLACE
  ----------------------------------------- */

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

    if (!draft.file && !draft.video_url.trim()) {
      setError(
        "Choose a video file or enter a video URL."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const languageId = draft.language_id
        ? Number(draft.language_id)
        : null;

      const payload = {
        title,
        description: draft.description.trim(),
        video_url: draft.video_url.trim(),
        thumbnail_url:
          draft.thumbnail_url.trim() || null,
        language_id: languageId,
      };

      if (modalMode === "edit" && editingReel) {
        if (draft.file) {
          const formData = buildReelFormData(
            draft,
            title,
            languageId
          );

          await replaceReelVideo(
            editingReel.id,
            formData,
            token
          );

          setNotice(
            "Reel video replaced successfully."
          );
        } else {
          await updateReel(
            editingReel.id,
            payload,
            token
          );

          setNotice("Reel updated successfully.");
        }
      } else if (draft.file) {
        const formData = buildReelFormData(
          draft,
          title,
          languageId
        );

        await uploadReelVideo(formData, token);

        setNotice("Reel uploaded successfully.");
      } else {
        await createReel(payload, token);

        setNotice("Reel created successfully.");
      }

      setModalMode(null);
      setEditingReel(null);
      setDraft({ ...EMPTY_DRAFT });
      setFailedVideos({});

      await loadReels();
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to save reel.")
      );
    } finally {
      setSaving(false);
    }
  };

  /* -----------------------------------------
     DELETE REEL
  ----------------------------------------- */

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

      setReels((previous) =>
        previous.filter(
          (item) => item.id !== reel.id
        )
      );

      viewedRef.current.delete(reel.id);

      setNotice("Reel deleted successfully.");
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to delete reel.")
      );
    } finally {
      updateBusy(`delete-${reel.id}`, false);
    }
  };

  /* -----------------------------------------
     PERMISSIONS
  ----------------------------------------- */

  const canManageReel = (reel) =>
    Number(reel.user_id) === Number(user?.id) ||
    String(user?.role || "").toLowerCase() === "admin";

  /* -----------------------------------------
     RENDER
  ----------------------------------------- */

  return (
    <section className="reels-page">

      {/* HEADER */}

      <div className="reels-heading">
        <div>
          <span className="reels-eyebrow">
            EON SHORT CONTENT
          </span>

          <h1>Reels</h1>

          <p>
            Discover stories from around the world.
          </p>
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
              className={
                loading ? "reels-refresh-spin" : ""
              }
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

      {/* LANGUAGE FILTER */}

      <div
        className="reels-language-bar"
        aria-label="Filter reels by language"
      >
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
              String(selectedLanguage) ===
              String(language.id)
                ? "selected"
                : ""
            }`}
            onClick={() =>
              setSelectedLanguage(String(language.id))
            }
          >
            {language.name}
          </button>
        ))}
      </div>

      {globalLanguage && (
        <p className="reels-filter-note">
          Showing reels for your selected app language.
          Change the global language to see another selection.
        </p>
      )}

      {/* ERROR */}

      {error && (
        <div
          className="reels-message reels-message-error"
          role="alert"
        >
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

      {/* SUCCESS */}

      {notice && (
        <div
          className="reels-message reels-message-success"
          role="status"
        >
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

      {/* LOADING / EMPTY / FEED */}

      {loading ? (
        <div className="reels-loading">
          <LoaderCircle
            className="reels-spinner"
            size={35}
          />
          <p>Loading reels...</p>
        </div>
      ) : filteredReels.length === 0 ? (
        <div className="reels-empty">
          <Play size={42} />

          <h2>No Reels Found</h2>

          <p>
            There are no reels in this language yet.
          </p>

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
            const player = getVideoPlayer(reel.video_url);

            const isDirectVideo =
              player.type === "direct";

            const isEmbed = [
              "instagram",
              "youtube",
              "vimeo",
              "dailymotion",
            ].includes(player.type);

            const videoFailed = Boolean(
              failedVideos[reel.id]
            );

            return (
              <article
                className="reel-card"
                key={reel.id}
                data-reel-id={reel.id}
              >
                <div className="reel-video-area">

                  {/* DIRECT VIDEO */}

                  {isDirectVideo && !videoFailed ? (
                    <video
                      ref={(element) => {
                        if (element) {
                          videoRefs.current.set(
                            reel.id,
                            element
                          );
                        } else {
                          videoRefs.current.delete(
                            reel.id
                          );
                        }
                      }}
                      src={player.url}
                      poster={
                        reel.thumbnail_url
                          ? resolveMediaUrl(
                              reel.thumbnail_url
                            )
                          : undefined
                      }
                      playsInline
                      loop
                      muted={muted}
                      controls
                      preload="metadata"
                      onPlay={() => {
                        setPlayingReels((previous) => ({
                          ...previous,
                          [reel.id]: true,
                        }));
                      }}
                      onPause={() => {
                        setPlayingReels((previous) => ({
                          ...previous,
                          [reel.id]: false,
                        }));
                      }}
                      onError={(event) => {
                        const video = event.currentTarget;

                        console.error(
                          "REEL VIDEO PLAYBACK ERROR",
                          {
                            url: video.currentSrc,
                            errorCode: video.error?.code,
                            errorMessage:
                              video.error?.message,
                            networkState:
                              video.networkState,
                            readyState:
                              video.readyState,
                          }
                        );

                        setFailedVideos((previous) => ({
                          ...previous,
                          [reel.id]: true,
                        }));
                      }}
                    />

                  ) : isEmbed && !videoFailed ? (

                    /* INSTAGRAM / YOUTUBE / VIMEO / DAILYMOTION */

                    <div className="reel-instagram-embed">
                      <iframe
                        key={player.url}
                        src={player.url}
                        title={`${player.type} video - ${
                          reel.title || "Reel"
                        }`}
                        className="reel-embed-frame"
                        allow="autoplay; encrypted-media; picture-in-picture; web-share"
                        allowFullScreen
                        loading="eager"
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    </div>

                  ) : (

                    /* UNSUPPORTED OR FAILED VIDEO */

                    <div className="reel-external-video">

                      {reel.thumbnail_url && (
                        <img
                          src={resolveMediaUrl(
                            reel.thumbnail_url
                          )}
                          alt={
                            reel.title || "Reel thumbnail"
                          }
                        />
                      )}

                      <div className="reel-external-overlay">
                        <Play size={40} />

                        <h3>
                          {reel.title || "External Video"}
                        </h3>

                        <p>
                          {videoFailed
                            ? "This video could not be played in the browser."
                            : "This video URL is not supported."}
                        </p>

                        {reel.video_url && (
                          <a
                            href={reel.video_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={16} />
                            Open Original Video
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* VIDEO SHADE */}

                  <div
                    className="reel-video-shade"
                    style={{ pointerEvents: "none" }}
                  />

                  {/* TOP CONTROLS */}

                  <div className="reel-video-top">
                    <span>EON REELS</span>

                    <div className="reel-video-top-actions">

                      {isOwner && (
                        <>
                          <button
                            type="button"
                            aria-label="Edit reel"
                            title="Edit reel"
                            onClick={() =>
                              openEditModal(reel)
                            }
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            aria-label="Delete reel"
                            title="Delete reel"
                            disabled={
                              !!busy[`delete-${reel.id}`]
                            }
                            onClick={() =>
                              handleDeleteReel(reel)
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setMuted((previous) => !previous)
                        }
                        aria-label={
                          muted
                            ? "Unmute videos"
                            : "Mute videos"
                        }
                        title={
                          muted
                            ? "Unmute videos"
                            : "Mute videos"
                        }
                      >
                        {muted ? (
                          <VolumeX size={19} />
                        ) : (
                          <Volume2 size={19} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* PLAY OVERLAY FOR DIRECT VIDEO */}

                  {isDirectVideo &&
                    !videoFailed &&
                    !playingReels[reel.id] && (
                      <button
                        type="button"
                        className="reel-play-overlay"
                        aria-label="Play reel"
                        onClick={() =>
                          togglePlayback(reel.id)
                        }
                      >
                        <Play
                          size={30}
                          fill="currentColor"
                        />
                      </button>
                    )}

                  {/* REEL DETAILS */}

                  <div className="reel-video-info">
                    <h3>
                      {reel.title || "Untitled Reel"}
                    </h3>

                    {reel.description && (
                      <p>{reel.description}</p>
                    )}

                    <span>
                      @{reel.username ||
                        user?.username ||
                        "creator"}
                    </span>
                  </div>

                  {/* REEL ACTIONS */}

                  <div className="reel-actions">

                    <button
                      type="button"
                      className={isLiked ? "liked" : ""}
                      onClick={() => handleLike(reel)}
                      disabled={
                        !!busy[`like-${reel.id}`]
                      }
                      aria-label={
                        isLiked ? "Unlike reel" : "Like reel"
                      }
                    >
                      <Heart
                        fill={
                          isLiked ? "currentColor" : "none"
                        }
                      />

                      <span>
                        {Number(reel.likes_count || 0)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openComments(reel)}
                      aria-label="View comments"
                    >
                      <MessageCircle />

                      <span>
                        {Number(reel.comments_count || 0)}
                      </span>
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
                      aria-label={`${Number(
                        reel.views || 0
                      )} views`}
                    >
                      <Eye />

                      <span>
                        {Number(reel.views || 0)}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* -------------------------------------
          COMMENTS MODAL
      ------------------------------------- */}

      {activeComments && (
        <div
          className="reel-modal-backdrop"
          onClick={closeComments}
        >
          <section
            className="reel-comments-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reel-comments-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="reels-eyebrow">
                  COMMUNITY
                </span>

                <h2 id="reel-comments-title">
                  Comments
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close comments"
                onClick={closeComments}
              >
                <X />
              </button>
            </header>

            <ContentFeedback contentType="reel" contentId={activeComments.id} token={token} />
            <div className="reel-comments-list">
              {(comments[activeComments.id] || [])
                .length === 0 ? (
                <p className="reel-no-comments">
                  No comments yet. Be the first!
                </p>
              ) : (
                comments[activeComments.id].map(
                  (comment) => (
                    <div
                      className="reel-comment"
                      key={comment.id}
                    >
                      <strong>
                        @{comment.username || "user"}
                      </strong>

                      <p>{comment.comment_text}</p>
                    </div>
                  )
                )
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
                placeholder={
                  token
                    ? "Write a comment..."
                    : "Log in to comment"
                }
                value={
                  commentInputs[activeComments.id] || ""
                }
                onChange={(event) =>
                  setCommentInputs((previous) => ({
                    ...previous,
                    [activeComments.id]:
                      event.target.value,
                  }))
                }
                disabled={
                  !token ||
                  !!busy[
                    `comment-${activeComments.id}`
                  ]
                }
              />

              <button
                type="submit"
                disabled={
                  !token ||
                  !String(
                    commentInputs[activeComments.id] || ""
                  ).trim() ||
                  !!busy[
                    `comment-${activeComments.id}`
                  ]
                }
                aria-label="Send comment"
              >
                <Send size={18} />
              </button>
            </form>
          </section>
        </div>
      )}

      {/* -------------------------------------
          CREATE / EDIT MODAL
      ------------------------------------- */}

      {modalMode && (
        <div
          className="reel-modal-backdrop"
          onClick={closeEditor}
        >
          <section
            className="reel-editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reel-editor-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="reels-eyebrow">
                  ECHOES OF THE NET
                </span>

                <h2 id="reel-editor-title">
                  {modalMode === "edit"
                    ? "Edit Reel"
                    : "Create a Reel"}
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

            <form
              className="reel-editor-form"
              onSubmit={handleSaveReel}
            >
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
                  <option value="">
                    Not specified
                  </option>

                  {LANGUAGES.map((language) => (
                    <option
                      key={language.id}
                      value={language.id}
                    >
                      {language.name}
                    </option>
                  ))}
                </select>
              </label>

              {/* VIDEO UPLOAD */}

              <label className="reel-file-picker">
                <span>
                  <Upload size={18} />

                  {modalMode === "edit"
                    ? "Replace video file (optional)"
                    : "Choose video file (optional)"}
                </span>

                <input
                  type="file"
                  accept="video/*"
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      file:
                        event.target.files?.[0] || null,
                    }))
                  }
                />

                {draft.file && (
                  <small>
                    <Video size={14} />
                    {draft.file.name}
                  </small>
                )}

                <small>
                  Maximum upload size: 500 MB.
                </small>
              </label>

              {/* VIDEO URL */}

              <label>
                {modalMode === "edit"
                  ? "Video URL (leave unchanged to keep current URL)"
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
                  required={!draft.file}
                />
              </label>

              {/* THUMBNAIL */}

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

              {/* FORM BUTTONS */}

              <div className="reel-editor-actions">
                <button
                  type="button"
                  className="reel-secondary-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="reels-create"
                  disabled={saving}
                >
                  {saving ? (
                    <LoaderCircle
                      size={17}
                      className="reels-spinner"
                    />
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
