
import { useEffect, useState } from "react";
import {
  Users,
  Film,
  Tv,
  Clapperboard,
  Video,
  Activity,
  RefreshCw,
  ShieldCheck,
  Upload
} from "lucide-react";

import {
  getAdminDashboard,
  uploadMovieVideo,
  uploadEpisodeVideo,
  uploadReelVideo
} from "../services/api";

import "./AdminDashboard.css";

const MAX_VIDEO_SIZE = 500 * 1024 * 1024;

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [movieId, setMovieId] = useState("");
  const [episodeId, setEpisodeId] = useState("");
  const [reelTitle, setReelTitle] = useState("");
  const [reelDescription, setReelDescription] = useState("");
  const [languageId, setLanguageId] = useState("1");

  const [movieFile, setMovieFile] = useState(null);
  const [episodeFile, setEpisodeFile] = useState(null);
  const [reelFile, setReelFile] = useState(null);

  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadError, setUploadError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");

    try {
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("token");

      if (!token) {
        throw new Error("Please login again.");
      }

      const data = await getAdminDashboard(token);
      setDashboard(data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.message ||
        "Unable to load admin dashboard."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const getToken = () =>
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  const validateFile = (file) => {
    if (!file) {
      setUploadError("Please select a video file.");
      return false;
    }

    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      setUploadError("Only MP4, WebM and MOV videos are supported.");
      return false;
    }

    if (file.size > MAX_VIDEO_SIZE) {
      setUploadError("Maximum video size is 500 MB.");
      return false;
    }

    return true;
  };

  const startProgress = (event) => {
    if (event.total) {
      setProgress(
        Math.round((event.loaded * 100) / event.total)
      );
    }
  };

  const handleUpload = async (type, event) => {
    event.preventDefault();

    setUploadMessage("");
    setUploadError("");
    setProgress(0);

    const token = getToken();

    if (!token) {
      setUploadError("Please login again.");
      return;
    }

    let file;
    let formData = new FormData();

    if (type === "movie") {
      file = movieFile;

      if (!movieId || Number(movieId) <= 0) {
        setUploadError("Enter a valid Movie ID.");
        return;
      }
    }

    if (type === "episode") {
      file = episodeFile;

      if (!episodeId || Number(episodeId) <= 0) {
        setUploadError("Enter a valid Episode ID.");
        return;
      }
    }

    if (type === "reel") {
      file = reelFile;

      if (!reelTitle.trim()) {
        setUploadError("Enter a Reel title.");
        return;
      }

      formData.append("title", reelTitle.trim());
      formData.append("description", reelDescription);
      formData.append("language_id", languageId);
    }

    if (!validateFile(file)) return;

    formData.append("file", file);

    setBusy(type);

    try {
      let result;

      if (type === "movie") {
        result = await uploadMovieVideo(
          Number(movieId),
          formData,
          token,
          startProgress
        );
      } else if (type === "episode") {
        result = await uploadEpisodeVideo(
          Number(episodeId),
          formData,
          token,
          startProgress
        );
      } else {
        result = await uploadReelVideo(
          formData,
          token,
          startProgress
        );
      }

      setUploadMessage(
        result.message || "Video uploaded successfully!"
      );

      if (type === "movie") {
        setMovieFile(null);
        setMovieId("");
      }

      if (type === "episode") {
        setEpisodeFile(null);
        setEpisodeId("");
      }

      if (type === "reel") {
        setReelFile(null);
        setReelTitle("");
        setReelDescription("");
      }

      setProgress(100);

      event.target.reset();
    } catch (err) {
      setUploadError(
        err.response?.data?.detail ||
        "Video upload failed. Please try again."
      );
    } finally {
      setBusy("");
    }
  };

  const stats = dashboard?.statistics;

  const cards = [
    { title: "Total Users", value: stats?.total_users, icon: Users },
    { title: "Active Users", value: stats?.active_users, icon: Activity },
    { title: "Total Movies", value: stats?.total_movies, icon: Film },
    { title: "Published Movies", value: stats?.published_movies, icon: Film },
    { title: "Web Series", value: stats?.total_web_series, icon: Tv },
    { title: "Published Series", value: stats?.published_web_series, icon: Tv },
    { title: "Total Episodes", value: stats?.total_episodes, icon: Video },
    { title: "Total Reels", value: stats?.total_reels, icon: Clapperboard },
    { title: "Short Videos", value: stats?.total_short_videos, icon: Video }
  ];

  return (
    <section className="admin-dashboard">
      <div className="admin-header">
        <div>
          <span className="admin-label">ECHOES OF THE NET</span>
          <h1>Admin Dashboard</h1>
          <p>Manage and monitor your streaming platform.</p>
        </div>

        <button
          className="admin-refresh-btn"
          onClick={loadDashboard}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="admin-message">Loading dashboard...</div>
      ) : error ? (
        <div className="admin-error">
          {error}
          <button onClick={loadDashboard}>Try Again</button>
        </div>
      ) : (
        <>
          <div className="admin-welcome">
            <ShieldCheck size={25} />
            <div>
              <h2>Welcome, {dashboard?.admin?.username}</h2>
              <p>{dashboard?.admin?.email}</p>
            </div>
          </div>

          <h2 className="admin-section-title">Platform Statistics</h2>

          <div className="admin-stats-grid">
            {cards.map((card) => {
              const Icon = card.icon;

              return (
                <div className="admin-stat-card" key={card.title}>
                  <div className="admin-stat-icon">
                    <Icon size={23} />
                  </div>
                  <div>
                    <p>{card.title}</p>
                    <h2>{card.value ?? 0}</h2>
                  </div>
                </div>
              );
            })}
          </div>

          <h2 className="admin-section-title">
            Video Storage Management
          </h2>

          {uploadMessage && (
            <div className="storage-success">{uploadMessage}</div>
          )}

          {uploadError && (
            <div className="storage-error">{uploadError}</div>
          )}

          <div className="storage-upload-grid">

            <form
              className="storage-upload-card"
              onSubmit={(e) => handleUpload("movie", e)}
            >
              <Film size={25} />
              <h3>Upload Movie Video</h3>

              <label>Movie ID</label>
              <input
                type="number"
                min="1"
                value={movieId}
                onChange={(e) => setMovieId(e.target.value)}
                placeholder="Enter Movie ID"
                required
              />

              <label>Select Movie Video</label>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setMovieFile(e.target.files?.[0] || null)}
                required
              />

              <button type="submit" disabled={!!busy}>
                <Upload size={16} />
                {busy === "movie" ? "Uploading..." : "Upload Movie"}
              </button>
            </form>

            <form
              className="storage-upload-card"
              onSubmit={(e) => handleUpload("episode", e)}
            >
              <Tv size={25} />
              <h3>Upload Episode Video</h3>

              <label>Episode ID</label>
              <input
                type="number"
                min="1"
                value={episodeId}
                onChange={(e) => setEpisodeId(e.target.value)}
                placeholder="Enter Episode ID"
                required
              />

              <label>Select Episode Video</label>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setEpisodeFile(e.target.files?.[0] || null)}
                required
              />

              <button type="submit" disabled={!!busy}>
                <Upload size={16} />
                {busy === "episode" ? "Uploading..." : "Upload Episode"}
              </button>
            </form>

            <form
              className="storage-upload-card"
              onSubmit={(e) => handleUpload("reel", e)}
            >
              <Clapperboard size={25} />
              <h3>Upload Reel Video</h3>

              <label>Reel Title</label>
              <input
                type="text"
                value={reelTitle}
                onChange={(e) => setReelTitle(e.target.value)}
                placeholder="Enter Reel Title"
                required
              />

              <label>Description</label>
              <textarea
                value={reelDescription}
                onChange={(e) => setReelDescription(e.target.value)}
                placeholder="Enter description"
              />

              <label>Language ID</label>
              <select
                value={languageId}
                onChange={(e) => setLanguageId(e.target.value)}
              >
                <option value="1">Telugu</option>
                <option value="2">English</option>
                <option value="3">Hindi</option>
                <option value="4">Tamil</option>
                <option value="5">Malayalam</option>
                <option value="6">Kannada</option>
                <option value="7">Bengali</option>
                <option value="8">Marathi</option>
                <option value="9">Spanish</option>
                <option value="10">French</option>
                <option value="11">Korean</option>
                <option value="12">Japanese</option>
                <option value="13">Arabic</option>
                <option value="14">Chinese</option>
              </select>

              <label>Select Reel Video</label>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setReelFile(e.target.files?.[0] || null)}
                required
              />

              <button type="submit" disabled={!!busy}>
                <Upload size={16} />
                {busy === "reel" ? "Uploading..." : "Upload Reel"}
              </button>
            </form>
          </div>

          {busy && (
            <div className="storage-progress">
              <p>Uploading {busy} video: {progress}%</p>
              <progress value={progress} max="100" />
            </div>
          )}

          <p className="storage-note">
            Supported formats: MP4, WebM, MOV. Maximum file size: 500 MB.
          </p>
        </>
      )}
    </section>
  );
}

export default AdminDashboard;
