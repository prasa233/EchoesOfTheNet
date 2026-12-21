
import { useEffect, useRef, useState } from "react";
import {
  getShortVideos,
  createShortVideo,
  uploadShortVideo,
  countShortVideoView
} from "../services/api";
import {
  Upload,
  Link as LinkIcon,
  RefreshCw,
  Volume2,
  VolumeX,
  Eye,
  Play,
  Clapperboard
} from "lucide-react";
import "./ShortVideos.css";

const API_ORIGIN = "http://127.0.0.1:8000";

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

function getVideoSource(url = "") {
  const value = url.trim();

  if (/youtube\.com|youtu\.be/i.test(value)) {
    let videoId = "";

    try {
      const parsed = new URL(value);
      videoId =
        parsed.searchParams.get("v") ||
        parsed.pathname.match(/(?:shorts|embed)\/([^/?]+)/)?.[1] ||
        parsed.pathname.split("/").filter(Boolean).pop();
    } catch {
      return { type: "link", url: value };
    }

    if (videoId) {
      return {
        type: "youtube",
        url: `https://www.youtube.com/embed/${videoId}`
      };
    }
  }

  if (/instagram\.com/i.test(value)) {
    const match = value.match(/instagram\.com\/(reel|reels|p)\/([^/?]+)/i);

    if (match) {
      return {
        type: "instagram",
        url: `https://www.instagram.com/${match[1]}/${match[2]}/embed`
      };
    }
  }

  if (/^https?:\/\//i.test(value) &&
      /\.(mp4|webm|mov)(\?.*)?$/i.test(value)) {
    return { type: "video", url: value };
  }

  if (value.startsWith("/uploads/")) {
    return { type: "video", url: `${API_ORIGIN}${value}` };
  }

  if (/^https?:\/\//i.test(value)) {
    return { type: "link", url: value };
  }

  return { type: "link", url: "" };
}

function ShortVideos({ user, token, globalLanguage = "" }) {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("all");
  const [mode, setMode] = useState("upload");
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const viewedRef = useRef(new Set());

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [languageId, setLanguageId] = useState("1");
  const [file, setFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState("");

  const loadVideos = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getShortVideos();
      setVideos(Array.isArray(data) ? data : data?.videos || data?.items || []);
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

  const effectiveLanguage = globalLanguage || selectedLanguage;

const filteredVideos = videos.filter((video) =>
  effectiveLanguage === "all" ||
  Number(video.language_id) === Number(effectiveLanguage)
);

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setLanguageId("1");
    setFile(null);
    setVideoUrl("");

    const input = document.getElementById("short-video-file");
    if (input) input.value = "";
  };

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

  const handleUrlSubmit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!token) {
      setError("Please login before adding a video.");
      return;
    }

    if (!title.trim() || !videoUrl.trim()) {
      setError("Please enter both title and video URL.");
      return;
    }

    const source = getVideoSource(videoUrl);

    if (!["youtube", "instagram", "video"].includes(source.type)) {
      setError("Please enter a valid YouTube, Instagram or direct video URL.");
      return;
    }

    setBusy(true);

    try {
      await createShortVideo(
        {
          title: title.trim(),
          description,
          video_url: videoUrl.trim(),
          language_id: Number(languageId)
        },
        token
      );

      setMessage("Video link added successfully!");
      resetForm();
      await loadVideos();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to add video link. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleView = async (videoId) => {
    if (viewedRef.current.has(videoId)) return;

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

  const renderPlayer = (video) => {
    const source = getVideoSource(video.video_url);

    if (source.type === "youtube") {
      return (
        <iframe
          src={`${source.url}?playsinline=1&rel=0`}
          title={video.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      );
    }

    if (source.type === "instagram") {
      return (
        <iframe
          src={source.url}
          title={video.title}
          allowFullScreen
          loading="lazy"
        />
      );
    }

    if (source.type === "video") {
      return (
        <video
          src={source.url}
          controls
          playsInline
          muted={muted}
          preload="metadata"
          onPlay={() => handleView(video.id)}
        />
      );
    }

    return (
      <div className="short-video-external">
        <LinkIcon size={38} />
        <p>This video cannot be embedded.</p>
        {source.url && (
          <a href={source.url} target="_blank" rel="noreferrer">
            Open video
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="short-videos-page">
      <div className="short-videos-header">
        <div>
          <h1><Clapperboard size={28} /> Short Videos</h1>
          <p>Watch and share short videos from every language.</p>
        </div>

        <button
          className="short-refresh-btn"
          onClick={loadVideos}
          disabled={loading}
        >
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      <section className="short-upload-panel">
        <h2>Add a Short Video</h2>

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

        <form onSubmit={mode === "upload" ? handleUpload : handleUrlSubmit}>
          <input
            type="text"
            placeholder="Video title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={255}
            required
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
              <option key={language.id} value={language.id}>
                {language.name}
              </option>
            ))}
          </select>

          {mode === "upload" ? (
            <input
              id="short-video-file"
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          ) : (
            <input
              type="url"
              placeholder="Paste YouTube Shorts or Instagram Reel URL"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              required
            />
          )}

          <button type="submit" disabled={busy}>
            {busy ? "Please wait..." : mode === "upload" ? "Upload Video" : "Add Video Link"}
          </button>
        </form>

        {message && <p className="short-success">{message}</p>}
        {error && <p className="short-error">{error}</p>}
      </section>

      <section className="short-language-section">
        <h3>Filter by Language</h3>

        <div className="short-language-list">
          <button
            className={selectedLanguage === "all" ? "active" : ""}
            onClick={() => setSelectedLanguage("all")}
          >
            All Languages
          </button>

          {LANGUAGES.map((language) => (
            <button
              key={language.id}
              className={
                Number(selectedLanguage) === language.id ? "active" : ""
              }
              onClick={() => setSelectedLanguage(String(language.id))}
            >
              {language.name}
            </button>
          ))}
        </div>
      </section>

      <section className="short-feed">
        {loading ? (
          <div className="short-state">Loading short videos...</div>
        ) : error && videos.length === 0 ? (
          <div className="short-state short-error">{error}</div>
        ) : filteredVideos.length === 0 ? (
          <div className="short-state">No short videos found for this language.</div>
        ) : (
          filteredVideos.map((video) => (
            <article className="short-video-card" key={video.id}>
              <div className="short-video-player">
                {renderPlayer(video)}
              </div>

              <div className="short-video-details">
                <h3>{video.title}</h3>
                <p>{video.description}</p>

                <div className="short-video-meta">
                  <span>@{video.username || "Creator"}</span>
                  <span><Eye size={15} /> {video.views || 0} views</span>
                  <span>
                    {LANGUAGES.find(
                      (language) => language.id === Number(video.language_id)
                    )?.name || "Other"}
                  </span>
                </div>
              </div>

              <button
                className="short-mute-btn"
                onClick={() => setMuted((previous) => !previous)}
                title={muted ? "Unmute videos" : "Mute videos"}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

export default ShortVideos;
