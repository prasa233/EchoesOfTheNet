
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
  Upload,
  Clock,
  Save,
  Play,
  Trash2
} from "lucide-react";

import {
  getAdminDashboard,
  uploadMovieVideo,
  uploadEpisodeVideo,
  uploadReelVideo,
  getMovieSyncSettings,
  updateMovieSyncSettings,
  runMovieSync,
  getMovieFilters,
  createMovie,
  deleteMovie,
  getWebsiteAnalytics,
  getWebsiteVisitors,
  getAdminUsersOverview,
  deleteAdminUser
} from "../services/api";

import "./AdminDashboard.css";
const MAX_VIDEO_SIZE = 500 * 1024 * 1024; // 500 MB
const MAX_MOVIE_VIDEO_SIZE = 20 * 1024 * 1024 * 1024; // 20 GB

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [visitorAccounts, setVisitorAccounts] = useState([]);
  const [visitorAccountsLoading, setVisitorAccountsLoading] = useState(false);
  const [visitorAccountsError, setVisitorAccountsError] = useState("");
  const [platformUsers, setPlatformUsers] = useState(null);
  const [platformUsersLoading, setPlatformUsersLoading] = useState(false);
  const [platformUsersError, setPlatformUsersError] = useState("");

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
  // PHASE 13 - MOVIE AUTO SYNC
const [syncSettings, setSyncSettings] = useState(null);
const [syncInterval, setSyncInterval] = useState(1);
const [syncEnabled, setSyncEnabled] = useState(false);
const [syncLoading, setSyncLoading] = useState(false);
const [syncSaving, setSyncSaving] = useState(false);
const [syncRunning, setSyncRunning] = useState(false);
const [syncMessage, setSyncMessage] = useState("");
const [syncError, setSyncError] = useState("");
const [deleteMovieId, setDeleteMovieId] = useState("");
// PHASE 14 - MOVIE CREATION
const [movieFilters, setMovieFilters] = useState({
  languages: [],
  categories: []
});

const [newMovie, setNewMovie] = useState({
  title: "",
  description: "",
  poster_url: "",
  video_url: "",
  release_year: "",
  language_id: "",
  category_id: "",
  is_published: false
});

const [movieCreating, setMovieCreating] = useState(false);
const [movieCreateMessage, setMovieCreateMessage] = useState("");
const [movieCreateError, setMovieCreateError] = useState("");
  const loadPlatformUsers = async () => {
    setPlatformUsersLoading(true);
    setPlatformUsersError("");
    try {
      const token = localStorage.getItem("access_token") || localStorage.getItem("token");
      if (!token) throw new Error("Please login again.");
      const data = await getAdminUsersOverview(token);
      setPlatformUsers(data);
    } catch (err) {
      setPlatformUsersError(err.response?.data?.detail || err.message || "Unable to load platform users.");
    } finally {
      setPlatformUsersLoading(false);
    }
  };
  const [deletingUserId, setDeletingUserId] = useState(null);

  const handleDeleteUser = async (account) => {
    if (!account?.id) return;
    if (account.role === "admin") {
      setPlatformUsersError("Admin accounts cannot be deleted from this screen.");
      return;
    }
    const confirmed = window.confirm(
      `Permanently delete the account for ${account.username} (${account.email})? This also deletes their account-linked records and cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingUserId(account.id);
    setPlatformUsersError("");
    try {
      const token = getToken();
      if (!token) throw new Error("Please login again.");
      await deleteAdminUser(account.id, token);
      await Promise.all([loadPlatformUsers(), loadDashboard()]);
    } catch (err) {
      setPlatformUsersError(
        err.response?.data?.detail || err.message || "Unable to delete this user."
      );
    } finally {
      setDeletingUserId(null);
    }
  };

  const loadVisitorAccounts = async (days = analyticsDays) => {
    setVisitorAccountsLoading(true);
    setVisitorAccountsError("");
    try {
      const token = getToken();
      if (!token) throw new Error("Please login again.");
      const data = await getWebsiteVisitors(days, token);
      setVisitorAccounts(data.users || []);
    } catch (err) {
      setVisitorAccountsError(err.response?.data?.detail || err.message || "Unable to load visitor accounts.");
    } finally {
      setVisitorAccountsLoading(false);
    }
  };
  const loadAnalytics = async (days = analyticsDays) => {
    setAnalyticsLoading(true);
    setAnalyticsError("");
    try {
      const token = localStorage.getItem("access_token") || localStorage.getItem("token");
      if (!token) throw new Error("Please login again.");
      const data = await getWebsiteAnalytics(days, token);
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(err.response?.data?.detail || err.message || "Unable to load visitor analytics.");
    } finally {
      setAnalyticsLoading(false);
    }
  };
  // ========================================
  // LOAD MOVIE FILTER OPTIONS
  // ========================================

  const loadMovieFilters = async () => {
    try {
      const data = await getMovieFilters();

      setMovieFilters({
        languages: data.languages || [],
        categories: data.categories || []
      });
    } catch (err) {
      setMovieCreateError(
        err.response?.data?.detail ||
        "Unable to load languages and genres."
      );
    }
  };

  // ========================================
  // LOAD ADMIN DASHBOARD
  // ========================================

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
    loadPlatformUsers();
    loadAnalytics(30);
    loadVisitorAccounts(30);
    loadSyncSettings();
    loadMovieFilters();
  }, []);

  const getToken = () =>
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");
    
      const handleCreateMovie = async (event) => {
  event.preventDefault();

  setMovieCreateMessage("");
  setMovieCreateError("");

  const token = getToken();

  if (!token) {
    setMovieCreateError("Please login again.");
    return;
  }

  if (!newMovie.title.trim()) {
    setMovieCreateError("Movie title is required.");
    return;
  }

  if (!newMovie.language_id || !newMovie.category_id) {
    setMovieCreateError("Select language and genre.");
    return;
  }
if (movieFile && !validateFile(movieFile, MAX_MOVIE_VIDEO_SIZE)) {
    setMovieCreateError("Please select a valid video file.");
    return;
  }

  setMovieCreating(true);

  let createdMovieId = null;

  try {
    const payload = {
      ...newMovie,
      title: newMovie.title.trim(),
      release_year: newMovie.release_year
        ? Number(newMovie.release_year)
        : null,
      language_id: Number(newMovie.language_id),
      category_id: Number(newMovie.category_id)
    };

    // Save movie details and URL
    const result = await createMovie(payload, token);
    createdMovieId = result.movie.id;

    // Upload video when a file is selected
    if (movieFile) {
      const formData = new FormData();
      formData.append("file", movieFile);

      setBusy("movie");
      setProgress(0);

      await uploadMovieVideo(
        createdMovieId,
        formData,
        token,
        startProgress
      );
    }

    setMovieCreateMessage(
      `Movie created successfully! Movie ID: ${createdMovieId}`
    );

    setMovieFile(null);

    setNewMovie({
      title: "",
      description: "",
      video_url: "",
      release_year: "",
      language_id: "",
      category_id: "",
      is_published: false
    });

    await loadDashboard();

  } catch (err) {
    setMovieCreateError(
      createdMovieId
        ? `Movie ID ${createdMovieId} was created, but video upload may have failed. ${err.response?.data?.detail || ""}`
        : err.response?.data?.detail || "Unable to create movie."
    );
  } finally {
    setBusy("");
    setMovieCreating(false);
  }
};

const [movieDeleting, setMovieDeleting] = useState(false);
const [movieDeleteMessage, setMovieDeleteMessage] = useState("");
const [movieDeleteError, setMovieDeleteError] = useState("");

const handleDeleteMovie = async (event) => {
  event.preventDefault();

  setMovieDeleteMessage("");
  setMovieDeleteError("");

  const token = getToken();
  const id = Number(deleteMovieId);

  if (!token) {
    setMovieDeleteError("Please login again.");
    return;
  }

  if (!Number.isInteger(id) || id <= 0) {
    setMovieDeleteError("Enter a valid Movie ID.");
    return;
  }

  const confirmed = window.confirm(
    `Are you sure you want to permanently delete Movie ID ${id}? This action cannot be undone.`
  );

  if (!confirmed) return;

  setMovieDeleting(true);

  try {
    const result = await deleteMovie(id, token);

    setMovieDeleteMessage(
      result.message || "Movie deleted successfully!"
    );

    setDeleteMovieId("");
    await loadDashboard();
  } catch (err) {
    setMovieDeleteError(
      err.response?.data?.detail || "Unable to delete movie."
    );
  } finally {
    setMovieDeleting(false);
  }
};


  // ========================================
  // PHASE 13 - MOVIE AUTO SYNC FUNCTIONS
  // ========================================

  const loadSyncSettings = async () => {
    const token = getToken();

    if (!token) return;

    setSyncLoading(true);
    setSyncError("");

    try {
      const data = await getMovieSyncSettings(token);

      setSyncSettings(data);
      setSyncInterval(data.interval_hours);
      setSyncEnabled(data.is_enabled);
    } catch (err) {
      setSyncError(
        err.response?.data?.detail ||
        "Unable to load movie sync settings."
      );
    } finally {
      setSyncLoading(false);
    }
  };

  const handleSaveSyncSettings = async () => {
    const token = getToken();

    if (!token) {
      setSyncError("Please login again.");
      return;
    }

    setSyncSaving(true);
    setSyncMessage("");
    setSyncError("");

    try {
      await updateMovieSyncSettings(
        {
          interval_hours: Number(syncInterval),
          is_enabled: syncEnabled
        },
        token
      );

      setSyncMessage("Movie sync settings saved successfully!");
      await loadSyncSettings();
    } catch (err) {
      setSyncError(
        err.response?.data?.detail ||
        "Unable to save movie sync settings."
      );
    } finally {
      setSyncSaving(false);
    }
  };

  const handleRunMovieSync = async () => {
    const token = getToken();

    if (!token) {
      setSyncError("Please login again.");
      return;
    }

    setSyncRunning(true);
    setSyncMessage("");
    setSyncError("");

    try {
      const result = await runMovieSync(token);

      const imported = result.result?.free_movie_import?.imported ?? 0;
      setSyncMessage(
        result.message ||
        `Movie sync completed. ${imported} free public-domain movies published.`
      );

      await loadSyncSettings();
    } catch (err) {
      setSyncError(
        err.response?.data?.detail ||
        "Movie sync failed. Please try again."
      );
    } finally {
      setSyncRunning(false);
    }
  };


  const validateFile = (file, maxSize = MAX_VIDEO_SIZE) => {
  if (!file) {
    setUploadError("Please select a video file.");
    return false;
  }

  if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
    setUploadError("Only MP4, WebM and MOV videos are supported.");
    return false;
  }

  if (file.size > maxSize) {
    const limitGB = maxSize / (1024 * 1024 * 1024);

    setUploadError(
      maxSize === MAX_MOVIE_VIDEO_SIZE
        ? "Maximum movie video size is 20 GB."
        : "Maximum video size is 500 MB."
    );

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
    const maxSize =
  type === "movie" ? MAX_MOVIE_VIDEO_SIZE : MAX_VIDEO_SIZE;

if (!validateFile(file, maxSize)) return;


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

          <div className="admin-platform-user-summary">
            <div className="admin-platform-user-heading"><div><h3>Platform User Accounts</h3><p>Registered accounts and account activation status</p></div><button type="button" className="admin-refresh-btn" onClick={loadPlatformUsers} disabled={platformUsersLoading}><RefreshCw size={15} /> {platformUsersLoading ? "Loading..." : "Refresh Users"}</button></div>
            {platformUsersError && <div className="admin-error">{platformUsersError}</div>}
            <div className="admin-platform-user-cards">
              <div className="admin-platform-user-card"><span>Total Registered Users</span><strong>{platformUsers?.total_users ?? (platformUsersLoading ? "…" : dashboard?.statistics?.total_users ?? 0)}</strong></div>
              <div className="admin-platform-user-card"><span>Active Accounts</span><strong>{platformUsers?.active_users ?? (platformUsersLoading ? "…" : dashboard?.statistics?.active_users ?? 0)}</strong></div>
              <div className="admin-platform-user-card"><span>Inactive Accounts</span><strong>{platformUsers?.inactive_users ?? (platformUsersLoading ? "…" : 0)}</strong></div>
            </div>
            <div className="admin-analytics-table-wrap">
              <table className="admin-analytics-table admin-platform-users-table">
                <thead><tr><th>User Name</th><th>Email Address</th><th>Role</th><th>Account Status</th><th>Registered</th><th>Action</th></tr></thead>
                <tbody>{(platformUsers?.users || []).map((account) => <tr key={account.id}><td>{account.username}</td><td>{account.email}</td><td>{account.role}</td><td><span className={account.is_active ? "admin-account-status is-active" : "admin-account-status is-inactive"}>{account.is_active ? "Active" : "Inactive"}</span></td><td>{account.registered_at ? new Date(account.registered_at).toLocaleDateString() : "—"}</td><td>{account.role === "admin" ? <span className="admin-protected-label">Protected</span> : <button type="button" className="admin-delete-user-btn" onClick={() => handleDeleteUser(account)} disabled={deletingUserId === account.id}>{deletingUserId === account.id ? "Deleting..." : <><Trash2 size={14} /> Delete</>}</button>}</td></tr>)}
                  {!platformUsersLoading && (platformUsers?.users || []).length === 0 && <tr><td colSpan={6}>No registered accounts found.</td></tr>}
                  {platformUsersLoading && <tr><td colSpan={6}>Loading registered accounts...</td></tr>}</tbody>
              </table>
            </div>
          </div>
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
                    <h2 className="admin-section-title">Website Visitor Analytics</h2>
          <div className="admin-welcome" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <p>Visitor tracking begins after this update is deployed. Unique visitors are counted by anonymous browser ID.</p>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select value={analyticsDays} onChange={(event) => { const days = Number(event.target.value); setAnalyticsDays(days); loadAnalytics(days); loadVisitorAccounts(days); }} aria-label="Analytics date range">
                <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 365 days</option>
              </select>
              <button type="button" className="admin-refresh-btn" onClick={() => loadAnalytics()} disabled={analyticsLoading}><RefreshCw size={16} /> {analyticsLoading ? "Loading..." : "Refresh"}</button>
            </div>
          </div>
          {analyticsError && <div className="admin-error">{analyticsError}</div>}
          <div className="admin-stats-grid">
            {[
              ["Unique Visitors", analytics?.unique_visitors], ["Total Page Views", analytics?.total_page_views],
              ["Home Visitors", analytics?.home_unique_visitors], ["Home Page Views", analytics?.home_views],
              ["Movies Visitors", analytics?.movies_unique_visitors], ["Movies Page Views", analytics?.movies_views],
              ["Movie Detail Views", analytics?.movie_detail_views], ["Guest Visitors", analytics?.guest_visitors],
              ["Logged-in Visitors", analytics?.signed_in_visitors]
            ].map(([title, value]) => (
              <div className="admin-stat-card" key={title}><div className="admin-stat-icon"><Activity size={23} /></div><div><p>{title}</p><h2>{value ?? (analyticsLoading ? "…" : 0)}</h2></div></div>
            ))}
          </div>
          <h3 className="admin-section-title">Registered Users Who Visited</h3>
          <p className="admin-visitor-note">Account details are shown only for registered users whose browser has sent a tracked visit during the selected period. Guest visitors are not identified by name or email.</p>
          {visitorAccountsError && <div className="admin-error">{visitorAccountsError}</div>}
          <div className="admin-analytics-table-wrap">
            <table className="admin-analytics-table">
              <thead><tr><th>User Name</th><th>Email Address</th><th>Role</th><th>Last Visit</th><th>Page Views</th><th>Home</th><th>Movies</th></tr></thead>
              <tbody>
                {visitorAccounts.map((visitor) => (
                  <tr key={visitor.user_id}>
                    <td>{visitor.username}</td><td>{visitor.email}</td><td>{visitor.role}</td>
                    <td>{visitor.last_visit ? new Date(visitor.last_visit).toLocaleString() : "—"}</td>
                    <td>{visitor.page_views}</td><td>{visitor.home_views}</td><td>{visitor.movies_views}</td>
                  </tr>
                ))}
                {!visitorAccountsLoading && visitorAccounts.length === 0 && <tr><td colSpan={7}>No registered visitors tracked in this period yet.</td></tr>}
                {visitorAccountsLoading && <tr><td colSpan={7}>Loading registered visitors...</td></tr>}
              </tbody>
            </table>
          </div>
          <h3 className="admin-section-title">Daily Visitor Report</h3>
          <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
            <thead><tr><th style={{ textAlign: "left", padding: 10 }}>Date</th><th style={{ textAlign: "right", padding: 10 }}>Unique Visitors</th><th style={{ textAlign: "right", padding: 10 }}>Page Views</th><th style={{ textAlign: "right", padding: 10 }}>Home Views</th><th style={{ textAlign: "right", padding: 10 }}>Movies Views</th></tr></thead>
            <tbody>{(analytics?.daily || []).map((day) => <tr key={day.date}><td style={{ padding: 10 }}>{day.date}</td><td style={{ textAlign: "right", padding: 10 }}>{day.unique_visitors}</td><td style={{ textAlign: "right", padding: 10 }}>{day.page_views}</td><td style={{ textAlign: "right", padding: 10 }}>{day.home_views}</td><td style={{ textAlign: "right", padding: 10 }}>{day.movies_views}</td></tr>)}
              {!analyticsLoading && (analytics?.daily || []).length === 0 && <tr><td colSpan={5} style={{ padding: 14, textAlign: "center" }}>No tracked visits yet. Counts will appear after visitors use the updated app.</td></tr>}</tbody>
          </table></div>


          {/* ========================================
              PHASE 14 - ADD FULL-LENGTH MOVIE
          ======================================== */}

          <h2 className="admin-section-title">
            Add Full-Length Movie
          </h2>

          <div className="movie-create-card">
            <form onSubmit={handleCreateMovie}>
              <div className="movie-create-grid">

                <div className="movie-create-field">
                  <label>Movie Title *</label>
                  <input
                    type="text"
                    placeholder="Enter movie title"
                    value={newMovie.title}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        title: e.target.value
                      })
                    }
                    required
                  />
                </div>

                <div className="movie-create-field">
                  <label>Release Year</label>
                  <input
                    type="number"
                    min="1888"
                    max="2100"
                    placeholder="2026,2025,2024,2023"
                    value={newMovie.release_year}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        release_year: e.target.value
                      })
                    }
                  />
                </div>

                <div className="movie-create-field">
                  <label> All Language *</label>
                  <select
                    value={newMovie.language_id}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        language_id: e.target.value
                      })
                    }
                    required
                  >
                    <option value="">Select Language</option>
                    {movieFilters.languages.map((language) => (
                      <option key={language.id} value={language.id}>
                        {language.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="movie-create-field">
                  <label>Genre *</label>
                  <select
                    value={newMovie.category_id}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        category_id: e.target.value
                      })
                    }
                    required
                  >
                    <option value="">Select Genre</option>
                    {movieFilters.categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="movie-create-field full-width">
                  <label>Poster Image URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://example.com/movie-poster.jpg"
                    value={newMovie.poster_url}
                    onChange={(e) => setNewMovie({ ...newMovie, poster_url: e.target.value })}
                  />
                  <small>Paste an image URL to use your own poster. Leave blank for automatic free poster lookup and cinematic fallback.</small>
                </div>

                <div className="movie-create-field full-width">
                  <label>Full Movie Video URL</label>
                  <input
                    type="url"
                    placeholder="https://example.com/movie.mp4"
                    value={newMovie.video_url}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        video_url: e.target.value
                      })
                    }
                  />
                </div>

                <div className="movie-create-field full-width">
                  <label>Description</label>
                  <textarea
                    rows="4"
                    placeholder="Enter movie description"
                    value={newMovie.description}
                    onChange={(e) =>
                      setNewMovie({
                        ...newMovie,
                        description: e.target.value
                      })
                    }
                  />
                </div>

              </div>

              <label className="movie-publish-option">
                <input
                  type="checkbox"
                  checked={newMovie.is_published}
                  onChange={(e) =>
                    setNewMovie({
                      ...newMovie,
                      is_published: e.target.checked
                    })
                  }
                />
                Publish movie immediately
              </label>

              {movieCreateMessage && (
                <div className="storage-success">
                  {movieCreateMessage}
                </div>
              )}

              {movieCreateError && (
                <div className="storage-error">
                  {movieCreateError}
                </div>
              )}

              <button
                type="submit"
                className="movie-create-btn"
                disabled={movieCreating}
              >
                {movieCreating ? "Creating Movie..." : "Create Movie"}
              </button>
            </form>
          </div>

          {/* ========================================
              PHASE 13 - AUTOMATIC MOVIE SYNC UI
          ======================================== */}

          <h2 className="admin-section-title">
            Automatic Movie Sync
          </h2>

          <div className="movie-sync-card">
            <div className="movie-sync-header">
              <div>
                <h3>Free Movie Library Automation</h3>
                <p>
                  Discover verified CC0 and Public Domain films from Internet Archive,
                  add their posters and authorised playback links, and publish them automatically.
                  Existing OMDb-linked movie metadata refresh remains available too.
                </p>
              </div>

              <button
                type="button"
                className="sync-refresh-btn"
                onClick={loadSyncSettings}
                disabled={syncLoading}
              >
                <RefreshCw size={16} />
                Refresh
              </button>
            </div>

            {syncLoading && (
              <p className="sync-info">Loading sync settings...</p>
            )}

            {syncMessage && (
              <div className="storage-success">
                {syncMessage}
              </div>
            )}

            {syncError && (
              <div className="storage-error">
                {syncError}
              </div>
            )}

            <div className="sync-controls">
              <div className="sync-setting-row">
                <div>
                  <h4>Automatic Free Movie Publishing</h4>
                  <p>When enabled, new verified free films are imported and published on schedule.</p>
                </div>

                <label className="sync-toggle">
                  <input
                    type="checkbox"
                    checked={syncEnabled}
                    onChange={(e) => setSyncEnabled(e.target.checked)}
                    disabled={syncLoading || syncSaving}
                  />
                  <span className="sync-toggle-slider"></span>
                </label>
              </div>

              <div className="sync-setting-row">
                <div>
                  <h4>Import Interval</h4>
                  <p>Choose how often the app checks for additional eligible films.</p>
                </div>

                <select
                  value={syncInterval}
                  onChange={(e) => setSyncInterval(Number(e.target.value))}
                  disabled={syncLoading || syncSaving}
                >
                  <option value={1}>Every 1 Hour</option>
                  <option value={2}>Every 2 Hours</option>
                  <option value={3}>Every 3 Hours</option>
                </select>
              </div>
            </div>

            <div className="sync-info-grid">
              <div className="sync-info-card">
                <Clock size={20} />
                <span>Last Synced</span>
                <strong>
                  {syncSettings?.last_synced_at
                    ? new Date(syncSettings.last_synced_at).toLocaleString()
                    : "Not synced yet"}
                </strong>
              </div>

              <div className="sync-info-card">
                <RefreshCw size={20} />
                <span>Next Scheduled Sync</span>
                <strong>
                  {syncSettings?.next_sync_at
                    ? new Date(syncSettings.next_sync_at).toLocaleString()
                    : "Not scheduled"}
                </strong>
              </div>
            </div>

            <div className="sync-actions">
              <button
                type="button"
                className="sync-save-btn"
                onClick={handleSaveSyncSettings}
                disabled={syncSaving || syncLoading}
              >
                <Save size={17} />
                {syncSaving ? "Saving..." : "Save Settings"}
              </button>

              <button
                type="button"
                className="sync-run-btn"
                onClick={handleRunMovieSync}
                disabled={syncRunning || syncLoading}
              >
                <Play size={17} />
                {syncRunning ? "Importing..." : "Import Free Movies Now"}
              </button>
            </div>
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

  {/* UPLOAD MOVIE */}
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

  {/* DELETE MOVIE */}
  <form
    className="storage-upload-card"
    onSubmit={handleDeleteMovie}
  >
    <Film size={25} />
    <h3>Delete Movie</h3>

    <label>Movie ID</label>
    <input
      type="number"
      min="1"
      value={deleteMovieId}
      onChange={(e) => setDeleteMovieId(e.target.value)}
      placeholder="Enter Movie ID"
      required
    />

    {movieDeleteMessage && (
      <div className="storage-success">{movieDeleteMessage}</div>
    )}

    {movieDeleteError && (
      <div className="storage-error">{movieDeleteError}</div>
    )}

    <button
      type="submit"
      disabled={movieDeleting || !!busy}
      style={{ background: "#dc2626" }}
    >
      {movieDeleting ? "Deleting..." : "Delete Movie"}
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
