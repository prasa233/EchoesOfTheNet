
import { useEffect, useRef, useState } from "react";

import {
  getShortVideos,
  createShortVideo,
  uploadShortVideo,
  countShortVideoView,
  importYouTubeShortVideo,
  deleteShortVideo,
} from "../services/api";

import {
  Upload,
  Link as LinkIcon,
  RefreshCw,
  Volume2,
  VolumeX,
  Eye,
  Clapperboard,
  Trash2,
} from "lucide-react";

import "./ShortVideos.css";
import ContentFeedback from "../components/ContentFeedback";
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

// Detect video source
function getVideoSource(url = "") {
  const value = String(url || "").trim();

  if (!value) {
    return { type: "link", url: "" };
  }

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();

    // YouTube
    const isYouTube = [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "music.youtube.com",
      "youtu.be",
      "www.youtu.be",
    ].includes(host);

    if (isYouTube) {
      let videoId = "";

      if (host.includes("youtu.be")) {
        videoId =
          parsed.pathname.split("/").filter(Boolean)[0] || "";
      } else {
        videoId =
          parsed.searchParams.get("v") ||
          parsed.pathname.match(
            /^\/(?:shorts|embed)\/([^/?]+)/
          )?.[1] ||
          "";
      }

      if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return {
          type: "youtube",
          url: `https://www.youtube.com/embed/${videoId}`,
        };
      }
    }

    // Instagram
    if (
      [
        "instagram.com",
        "www.instagram.com",
        "m.instagram.com",
      ].includes(host)
    ) {
      const match = parsed.pathname.match(
        /^\/(reel|reels|p)\/([^/?]+)/
      );

      if (match) {
        return {
          type: "instagram",
          url: `https://www.instagram.com/${match[1]}/${match[2]}/embed/`,
        };
      }
    }
  } catch {
    // Continue checking direct video URLs.
  }

 // Direct video URL (including Supabase Storage URLs)
if (
  /^https?:\/\//i.test(value) &&
  (
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(value) ||
    value.includes("/storage/v1/object/public/")
  )
) {
  return { type: "video", url: value };
}

  // Local uploaded video
  if (value.startsWith("/uploads/")) {
    return {
      type: "video",
      url: `${SERVER_URL}${value}`,
    };
  }

  if (/^https?:\/\//i.test(value)) {
    return { type: "link", url: value };
  }

  return { type: "link", url: "" };
}

function ShortVideos({ token, globalLanguage = "" }) {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("all");
  const [mode, setMode] = useState("upload");
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const viewedRef = useRef(new Set());
  const shortVideoObserverRef = useRef(null);

  // Form states
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [languageId, setLanguageId] = useState("1");
  const [file, setFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState("");

  // Load videos
  const loadVideos = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getShortVideos();

      setVideos(
        Array.isArray(data)
          ? data
          : data?.videos || data?.items || []
      );
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load short videos. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVideos();
  }, []);

  // Language filtering
  const effectiveLanguage = globalLanguage || selectedLanguage;

  const filteredVideos = videos.filter(
    (video) =>
      effectiveLanguage === "all" ||
      Number(video.language_id) === Number(effectiveLanguage)
  );
  // Automatically play only the visible direct video
useEffect(() => {
  const videoElements = document.querySelectorAll(
    ".short-video-player video[data-short-video-id]"
  );

  const visibilityMap = new Map();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        visibilityMap.set(
          entry.target,
          entry.isIntersecting ? entry.intersectionRatio : 0
        );
      });

      const activeVideo = [...visibilityMap.entries()]
        .filter(
          ([video, ratio]) =>
            video.isConnected && ratio >= 0.6
        )
        .sort((a, b) => b[1] - a[1])[0]?.[0];

      videoElements.forEach((video) => {
        if (video === activeVideo) {
          video.muted = muted;

          const playPromise = video.play();

          if (playPromise?.catch) {
            playPromise.catch(() => {
              // Browser may require the user to press Play.
            });
          }
        } else {
          video.pause();
        }
      });
    },
    {
      threshold: [0, 0.25, 0.5, 0.6, 0.8, 1],
    }
  );

  shortVideoObserverRef.current = observer;

  videoElements.forEach((video) => {
    visibilityMap.set(video, 0);
    observer.observe(video);
  });

  return () => {
    observer.disconnect();
    shortVideoObserverRef.current = null;

    videoElements.forEach((video) => {
      video.pause();
    });

    visibilityMap.clear();
  };
}, [videos, effectiveLanguage, muted]);

  // Reset form
  const resetForm = () => {
    setTitle("");
    setDescription("");
    setLanguageId("1");
    setFile(null);
    setVideoUrl("");

    const input = document.getElementById("short-video-file");

    if (input) {
      input.value = "";
    }
  };

  // Upload video from device
  const handleUpload = async (event) => {
    event.preventDefault();

    setMessage("");
    setError("");

    if (!token) {
      setError("Please login before uploading a video.");
      return;
    }

    if (!title.trim()) {
      setError("Please enter a video title.");
      return;
    }

    if (!file) {
      setError("Please select a video file.");
      return;
    }

    const formData = new FormData();

    formData.append("title", title.trim());
    formData.append("description", description);
    formData.append("language_id", languageId);
    formData.append("file", file);

    setBusy(true);

    try {
      await uploadShortVideo(formData, token);

      setMessage("Video uploaded successfully!");

      resetForm();
      await loadVideos();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Video upload failed. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  // Add YouTube, Instagram or direct video URL
  const handleUrlSubmit = async (event) => {
    event.preventDefault();

    setMessage("");
    setError("");

    if (!token) {
      setError("Please login before adding a video.");
      return;
    }

    if (!videoUrl.trim()) {
      setError("Please enter a video URL.");
      return;
    }

    const source = getVideoSource(videoUrl);

    if (!["youtube", "instagram", "video"].includes(source.type)) {
      setError(
        "Please enter a valid YouTube, Instagram or direct video URL."
      );
      return;
    }

    if (source.type !== "youtube" && !title.trim()) {
      setError("Please enter a video title.");
      return;
    }

    setBusy(true);

    try {
      if (source.type === "youtube") {
        await importYouTubeShortVideo(
          {
            video_url: videoUrl.trim(),
            language_id: Number(languageId),
          },
          token
        );

        setMessage(
          "YouTube video imported successfully! Title and thumbnail added automatically."
        );
      } else {
        await createShortVideo(
          {
            title: title.trim(),
            description,
            video_url: videoUrl.trim(),
            language_id: Number(languageId),
          },
          token
        );

        setMessage("Video link added successfully!");
      }

      resetForm();
      await loadVideos();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to add video. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  // Count video views
  const handleView = async (videoId) => {
    if (viewedRef.current.has(videoId)) {
      return;
    }

    viewedRef.current.add(videoId);

    try {
      const result = await countShortVideoView(videoId);

      setVideos((previous) =>
        previous.map((video) =>
          video.id === videoId
            ? { ...video, views: result.views }
            : video
        )
      );
    } catch {
      viewedRef.current.delete(videoId);
    }
  };

  // Delete short video
  const handleDeleteVideo = async (video) => {
    if (!token) {
      setError("Please login to delete a video.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${video.title || "this video"}"?`
    );

    if (!confirmed) return;

    setDeletingId(video.id);
    setError("");
    setMessage("");

    try {
      await deleteShortVideo(video.id, token);

      setVideos((previous) =>
        previous.filter((item) => item.id !== video.id)
      );

      setMessage("Short video deleted successfully!");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete this video."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Render video player
  const renderPlayer = (video) => {
    const source = getVideoSource(video.video_url);

    // YouTube player
    if (source.type === "youtube") {
      return (
        <iframe
          src={`${source.url}?playsinline=1&rel=0`}
          title={video.title || "YouTube Short"}
          width="100%"
          height="100%"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    // Instagram player
    if (source.type === "instagram") {
      return (
        <iframe
          src={source.url}
          title={video.title || "Instagram Reel"}
          width="100%"
          height="100%"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    // Direct or uploaded video player
    if (source.type === "video") {
      return (
        <video
         data-short-video-id={video.id}
         src={source.url}
         controls
         playsInline
         muted={muted}
         loop
         preload="metadata"
         onPlay={() => handleView(video.id)}
/>

      );
    }

    // Unsupported video link
    return (
      <div className="short-video-external">
        <LinkIcon size={38} />
        <p>This video cannot be embedded.</p>

        {source.url && (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
          >
            Open video
          </a>
        )}
      </div>
    );
  };

  // Main page
  return (
    <div className="short-videos-page">
      {/* Header */}
      <div className="short-videos-header">
        <div>
          <h1>
            <Clapperboard size={28} /> Short Videos
          </h1>
          <p>Watch and share short videos from every language.</p>
        </div>

        <button
          className="short-refresh-btn"
          type="button"
          onClick={loadVideos}
          disabled={loading}
        >
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      {/* Upload Panel */}
      <section className="short-upload-panel">
        <h2>Add a Short Video</h2>

        {/* Mode Tabs */}
        <div className="short-mode-tabs">
          <button
            className={mode === "upload" ? "active" : ""}
            onClick={() => setMode("upload")}
            type="button"
          >
            <Upload size={16} /> Upload from Device
          </button>

          <button
            className={mode === "link" ? "active" : ""}
            onClick={() => setMode("link")}
            type="button"
          >
            <LinkIcon size={16} /> YouTube / Instagram URL
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={
            mode === "upload" ? handleUpload : handleUrlSubmit
          }
        >
          <input
            type="text"
            placeholder={
              mode === "link" &&
              getVideoSource(videoUrl).type === "youtube"
                ? "Video title (fetched automatically for YouTube)"
                : "Video title"
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={255}
            required={
              mode === "upload" ||
              (mode === "link" &&
                getVideoSource(videoUrl).type !== "youtube")
            }
          />

          <textarea
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />

          <select
            value={languageId}
            onChange={(e) => setLanguageId(e.target.value)}
          >
            {LANGUAGES.map((language) => (
              <option
                key={language.id}
                value={String(language.id)}
              >
                {language.name}
              </option>
            ))}
          </select>

          {mode === "upload" ? (
            <input
              key="device-upload"
              id="short-video-file"
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
              onChange={(e) =>
                setFile(e.target.files?.[0] || null)
              }
              required
            />
          ) : (
            <input
              key="video-url"
              type="url"
              placeholder="Paste YouTube Shorts or Instagram Reel URL"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              required
            />
          )}

          <button type="submit" disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "upload"
                ? "Upload Video"
                : "Add Video Link"}
          </button>
        </form>

        {message && (
          <p className="short-success">{message}</p>
        )}

        {error && (
          <p className="short-error">{error}</p>
        )}
      </section>

      {/* Language Filter */}
      <section className="short-language-section">
        <h3>Filter by Language</h3>

        <div className="short-language-list">
          <button
            className={
              selectedLanguage === "all" ? "active" : ""
            }
            onClick={() => setSelectedLanguage("all")}
            type="button"
          >
            All Languages
          </button>

          {LANGUAGES.map((language) => (
            <button
              key={language.id}
              className={
                Number(selectedLanguage) === language.id
                  ? "active"
                  : ""
              }
              onClick={() =>
                setSelectedLanguage(String(language.id))
              }
              type="button"
            >
              {language.name}
            </button>
          ))}
        </div>
      </section>

      {/* Video Feed */}
      <section className="short-feed">
        {loading ? (
          <div className="short-state">
            Loading short videos...
          </div>
        ) : error && videos.length === 0 ? (
          <div className="short-state short-error">
            {error}
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="short-state">
            No short videos found for this language.
          </div>
        ) : (
          filteredVideos.map((video) => (
            <article
              className="short-video-card"
              key={video.id}
            >
              <div className="short-video-player">
                {renderPlayer(video)}
              </div>

              <div className="short-video-details">
                <h3>{video.title || "Untitled Video"}</h3>

                <p>{video.description || ""}</p>

                <div className="short-video-meta">
                  <span>
                    @{video.username || "Creator"}
                  </span>

                  <span>
                    <Eye size={15} /> {video.views || 0} views
                  </span>

                  <span>
                    {LANGUAGES.find(
                      (language) =>
                        language.id === Number(video.language_id)
                    )?.name || "Other"}
                  </span>
                </div>
              </div>

              <ContentFeedback contentType="short_video" contentId={video.id} token={token} />
              <button
                className="short-mute-btn"
                type="button"
                onClick={() =>
                  setMuted((previous) => !previous)
                }
                title={
                  muted ? "Unmute videos" : "Mute videos"
                }
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>

              {/* Delete Button */}
              {token && (
                <button
                  className="short-delete-btn"
                  type="button"
                  onClick={() => handleDeleteVideo(video)}
                  disabled={deletingId === video.id}
                  title="Delete short video"
                >
                  <Trash2 size={18} />
                  {deletingId === video.id
                    ? "Deleting..."
                    : "Delete"}
                </button>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export default ShortVideos;
