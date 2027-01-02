
import React, { useEffect, useMemo, useState } from "react";
import {
  Music2,
  RefreshCw,
  Search,
  Upload,
  Link as LinkIcon,
  Play,
  Headphones,
  Trash2,
} from "lucide-react";

import {
  getMusic,
  getMovieFilters,
  uploadMusic,
  addMusicByUrl,
   searchJamendoCatalog,
     deleteMusic,
} from "../services/api";

import { SERVER_URL } from "../config";
import "./Music.css";

const CATEGORIES = [
  { value: "", label: "All Categories" },
  { value: "movie", label: "Movie Songs" },
  { value: "folk", label: "Folk Songs" },
  { value: "devotional", label: "Devotional Songs" },
  { value: "background", label: "Background Music" },
  { value: "independent", label: "Independent Songs" },
  { value: "other", label: "Other" },
];
const JAMENDO_LANGUAGES = [
  { value: "", label: "All Languages" },
  { value: "te", label: "Telugu" },
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "ta", label: "Tamil" },
  { value: "ml", label: "Malayalam" },
  { value: "kn", label: "Kannada" },
  { value: "bn", label: "Bengali" },
  { value: "mr", label: "Marathi" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "ko", label: "Korean" },
  { value: "ja", label: "Japanese" },
  { value: "ar", label: "Arabic" },
  { value: "zh", label: "Chinese" },
];

export default function Music({ token }) {
  const [music, setMusic] = useState([]);
  const [languages, setLanguages] = useState([]);

  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [musicType, setMusicType] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [method, setMethod] = useState("url");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogLanguage, setCatalogLanguage] = useState("");
const [catalogResults, setCatalogResults] = useState([]);
const [catalogLoading, setCatalogLoading] = useState(false);
const [catalogError, setCatalogError] = useState("");
const [selectedCatalogTrack, setSelectedCatalogTrack] = useState("");
const [deletingId, setDeletingId] = useState(null);
// YouTube Music
const [youtubeQuery, setYoutubeQuery] = useState("");
const [youtubeLanguage, setYoutubeLanguage] = useState("te");
const [youtubeResults, setYoutubeResults] = useState([]);
const [youtubeLoading, setYoutubeLoading] = useState(false);
const [youtubeError, setYoutubeError] = useState("");
const [playingYoutube, setPlayingYoutube] = useState(null);

const getApiErrorMessage = (err, fallback) => {
  const detail = err?.response?.data?.detail;

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc)
          ? item.loc.join(" -> ")
          : "";

        return `${field ? `${field}: ` : ""}${item.msg || "Invalid value"}`;
      })
      .join("; ");
  }

  if (typeof detail === "string") {
    return detail;
  }

  if (detail && typeof detail === "object") {
    return detail.msg || JSON.stringify(detail);
  }

  return fallback;
};




  const [form, setForm] = useState({
    title: "",
    artist: "",
    description: "",
    language_id: "1",
    music_type: "song",
    category: "folk",
    audio_url: "",

  });

  const [audioFile, setAudioFile] = useState(null);

  useEffect(() => {
    loadLanguages();
  }, []);

  useEffect(() => {
    loadMusic();
  }, [selectedLanguage, musicType, category]);

  const loadLanguages = async () => {
    try {
      const data = await getMovieFilters();
      setLanguages(data?.languages || []);
    } catch (err) {
      console.error("Language loading error:", err);
    }
  };

  const loadMusic = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getMusic(
        selectedLanguage,
        musicType,
        category
      );

      setMusic(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
  getApiErrorMessage(err, "Unable to load music.")
);
    } finally {
      setLoading(false);
    }
  };

  const getAudioUrl = (url) => {
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith("/")) return `${SERVER_URL}${url}`;
    return `${SERVER_URL}/${url}`;
  };

  const filteredMusic = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return music;

    return music.filter((track) =>
      `${track.title || ""} ${track.artist || ""} ${
        track.description || ""
      }`
        .toLowerCase()
        .includes(term)
    );
  }, [music, search]);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "category" && value === "background"
        ? { music_type: "background" }
        : {}),
    }));
  };
  const searchOnlineMusic = async (event) => {
  event.preventDefault();

  const query = catalogQuery.trim();

  if (query.length < 2) {
    setCatalogError("Enter at least 2 characters to search.");
    return;
  }

  setCatalogLoading(true);
  setCatalogError("");
  setCatalogResults([]);

  try {
    const data = await searchJamendoCatalog(
  query,
  10,
  catalogLanguage
);
    setCatalogResults(data?.results || []);

    if (!data?.results?.length) {
      setCatalogError("No tracks found. Try another search.");
    }
  } catch (err) {
    setCatalogError(
      err.response?.data?.detail || "Unable to search Jamendo."
    );
  } finally {
    setCatalogLoading(false);
  }
};
// Search YouTube Music through our FastAPI backend
const searchYouTubeMusic = async (event) => {
  event.preventDefault();

  const query = youtubeQuery.trim();

  if (query.length < 2) {
    setYoutubeError("Enter at least 2 characters to search.");
    return;
  }

  setYoutubeLoading(true);
  setYoutubeError("");
  setYoutubeResults([]);
  setPlayingYoutube(null);

  try {
    const params = new URLSearchParams({
      q: query,
      limit: "10",
    });

    if (youtubeLanguage) {
      params.set("language_code", youtubeLanguage);
    }

    const response = await fetch(
      `${SERVER_URL}/api/music/youtube/search?${params.toString()}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data?.detail || "Unable to search YouTube Music."
      );
    }

    setYoutubeResults(data?.results || []);

    if (!data?.results?.length) {
      setYoutubeError("No videos found. Try another search.");
    }
  } catch (err) {
    setYoutubeError(
      err.message || "Unable to connect to YouTube Music."
    );
  } finally {
    setYoutubeLoading(false);
  }
};

const selectCatalogTrack = (track) => {
  setForm((previous) => ({
    ...previous,
    title: track.title || "",
    artist: track.artist || "",
      audio_url: "",
    description: [
      track.album ? `Album: ${track.album}` : "",
      track.license_url ? `Licence: ${track.license_url}` : "",
      track.external_url ? `Source: ${track.external_url}` : "",
    ]
      .filter(Boolean)
      .join(" | "),
  }));

  setMethod("url");
  setSelectedCatalogTrack(track.external_id);

  document
    .querySelector(".music-upload-panel")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const handleSubmit = async (event) => {
  event.preventDefault();

  setError("");
  setSuccess("");

  if (!token) {
    setError("Please log in before adding music.");
    return;
  }

  if (!form.language_id) {
    setError("Please select a language.");
    return;
  }

  if (method === "file" && !audioFile) {
    setError("Please select an audio file.");
    return;
  }

  if (method === "url" && !form.audio_url.trim()) {
    setError("Please enter a direct audio URL.");
    return;
  }

  const getTitleFromName = (name) => {
    const cleanName = name
      .split(/[\\/]/)
      .pop()
      .replace(/\.[^/.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();

    return cleanName || "Untitled Music";
  };

  setSubmitting(true);

  try {
    let result;

    if (method === "file") {
      const formData = new FormData();

      formData.append("title", getTitleFromName(audioFile.name));
      formData.append("language_id", String(form.language_id));
      formData.append("file", audioFile);

      result = await uploadMusic(formData, token);
    } else {
      const audioUrl = form.audio_url.trim();
      const urlName = audioUrl.split("/").pop().split("?")[0];

      result = await addMusicByUrl(
        {
          title: getTitleFromName(urlName),
          audio_url: audioUrl,
          language_id: Number(form.language_id),
        },
        token
      );
    }

    setSuccess(result?.message || "Music added successfully!");

   setForm((previous) => ({
  ...previous,
  audio_url: "",
  language_id: previous.language_id || "1",
}));
    setAudioFile(null);
    await loadMusic();
}
catch (err) {
  console.error("MUSIC UPLOAD ERROR:", {
    status: err.response?.status,
    data: err.response?.data,
    message: err.message,
  });

  setError(
    getApiErrorMessage(err, "Unable to add music. Please try again.")
  );
} finally {
  setSubmitting(false);
}
}
const handleDeleteMusic = async (track) => {
  if (!token) {
    setError("Please log in to delete music.");
    return;
  }

  const confirmed = window.confirm(
    `Are you sure you want to delete "${track.title}"?`
  );

  if (!confirmed) return;

  setDeletingId(track.id);
  setError("");
  setSuccess("");

  try {
    await deleteMusic(track.id, token);

    setSuccess("Music deleted successfully.");
    await loadMusic();
  } catch (err) {
    setError(
      getApiErrorMessage(err, "Unable to delete music.")
    );
  } finally {
    setDeletingId(null);
  }
};




       return (
    <section className="music-page content-section">
      <div className="music-heading">
        <div>
          <span className="section-label">
            YOUR AUDIO COLLECTION
          </span>

          <h2>
            <Music2 size={25} />
            Music Library
          </h2>

          <p>
            Discover songs, folk music and background tracks.
          </p>
        </div>

        <button
          className="music-refresh"
          onClick={loadMusic}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>
      {/* YOUTUBE MUSIC */}
<div className="youtube-music-panel">
  <div className="music-panel-heading">
    <div>
      <span className="section-label">YOUTUBE DISCOVERY</span>
      <h3>YouTube Music</h3>
      <p>Discover songs and play them using the official YouTube player.</p>
    </div>
    <Music2 size={27} />
  </div>

  <form
    className="catalog-search-form"
    onSubmit={searchYouTubeMusic}
  >
    <input
      type="search"
      value={youtubeQuery}
      onChange={(event) => setYoutubeQuery(event.target.value)}
      placeholder="Search Telugu songs, movie songs, artists..."
    />

    <select
      value={youtubeLanguage}
      onChange={(event) => setYoutubeLanguage(event.target.value)}
    >
      {JAMENDO_LANGUAGES.map((language) => (
        <option key={language.value} value={language.value}>
          {language.label}
        </option>
      ))}
    </select>

    <button type="submit" disabled={youtubeLoading}>
      <Search size={17} />
      {youtubeLoading ? "Searching..." : "Search"}
    </button>
  </form>

  {youtubeError && (
    <p className="music-error">{youtubeError}</p>
  )}

  {playingYoutube && (
    <div className="youtube-player">
      <div className="youtube-player-heading">
        <div>
          <h4>Now Playing</h4>
          <p>{playingYoutube.title}</p>
        </div>

        <button
          type="button"
          onClick={() => setPlayingYoutube(null)}
        >
          Close
        </button>
      </div>

      <div className="youtube-video-frame">
        <iframe
          key={playingYoutube.video_id}
          src={`${playingYoutube.embed_url}?autoplay=1&rel=0`}
          title={playingYoutube.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    </div>
  )}

  {youtubeResults.length > 0 && (
    <div className="youtube-results">
      {youtubeResults.map((track) => (
        <article
          className="youtube-track"
          key={track.video_id}
        >
          <img
            src={track.thumbnail}
            alt={track.title}
            loading="lazy"
          />

          <div className="youtube-track-info">
            <h4>{track.title}</h4>
            <p>{track.artist || "YouTube Creator"}</p>

            <button
              type="button"
              onClick={() => setPlayingYoutube(track)}
            >
              <Play size={16} />
              Play Song
            </button>

            <a
              href={track.external_url}
              target="_blank"
              rel="noreferrer"
            >
              Open on YouTube
            </a>
          </div>
        </article>
      ))}
    </div>
  )}

  <p className="catalog-attribution">
    Search and playback powered by YouTube.
  </p>
</div>
      {/* JAMENDO ONLINE CATALOGUE */}
<div className="music-catalog-panel">
  <div className="music-panel-heading">
    <div>
      <span className="section-label">ONLINE DISCOVERY</span>
      <h3>Jamendo Music Catalogue</h3>
      <p>Search independent music and preview available tracks.</p>
    </div>
    <Headphones size={26} />
  </div>
<form className="catalog-search-form" onSubmit={searchOnlineMusic}>
  <input
    type="search"
    value={catalogQuery}
    onChange={(event) => setCatalogQuery(event.target.value)}
    placeholder="Search song title or artist..."
  />

  <select
    value={catalogLanguage}
    onChange={(event) => setCatalogLanguage(event.target.value)}
  >
    {JAMENDO_LANGUAGES.map((language) => (
      <option key={language.value} value={language.value}>
        {language.label}
      </option>
    ))}
  </select>

  <button type="submit" disabled={catalogLoading}>
    <Search size={17} />
    {catalogLoading ? "Searching..." : "Search"}
  </button>

</form>

{catalogError && (
  <p className="music-error">{catalogError}</p>
)}

{catalogResults.length > 0 && (
  <div className="catalog-results">
    {catalogResults.map((track) => (
      <article className="catalog-track" key={track.external_id}>
        {track.artwork_url ? (
          <img
            src={track.artwork_url}
            alt={track.title}
            className="catalog-artwork"
          />
        ) : (
          <div className="catalog-artwork catalog-artwork-empty">
            <Music2 size={28} />
          </div>
        )}

        <div className="catalog-track-info">
          <h4>{track.title}</h4>
          <p>{track.artist || "Unknown Artist"}</p>

          <small>
            Language: {track.language_name || "Unknown"}
          </small>

          {track.album && <small>Album: {track.album}</small>}

          {track.duration_seconds > 0 && (
            <small>
              Duration: {Math.floor(track.duration_seconds / 60)}:
              {String(track.duration_seconds % 60).padStart(2, "0")}
            </small>
          )}

          {track.audio_url && (
            <audio controls preload="none" src={track.audio_url} />
          )}

          {track.license_url && (
            <a href={track.license_url} target="_blank" rel="noreferrer">
              View music licence
            </a>
          )}

          {track.external_url && (
            <a href={track.external_url} target="_blank" rel="noreferrer">
              View on Jamendo
            </a>
          )}

          <button
            type="button"
            className="catalog-select-button"
            disabled={!track.audio_url}
            onClick={() => selectCatalogTrack(track)}
          >
            {selectedCatalogTrack === track.external_id
              ? "Selected"
              : "Select This Track"}
          </button>
        </div>
      </article>
    ))}
  </div>
)}

<p className="catalog-attribution">
  Music catalogue powered by{" "}
  <a href="https://www.jamendo.com/" target="_blank" rel="noreferrer">
    Jamendo
  </a>.
  Please follow each track's licence and attribution requirements.
</p>
</div>
{/* ADD MUSIC */}
<form className="music-upload-panel" onSubmit={handleSubmit}>
  <div className="music-panel-heading">
    <div>
      <span className="section-label">CONTRIBUTE</span>
      <h3>Add Music</h3>
    </div>
    <Headphones size={25} />
  </div>

  <div className="music-full-width">
    <div className="music-method-tabs">
      <button
        type="button"
        className={method === "url" ? "active" : ""}
        onClick={() => setMethod("url")}
      >
        <LinkIcon size={16} />
        Music URL
      </button>

      <button
        type="button"
        className={method === "file" ? "active" : ""}
        onClick={() => setMethod("file")}
      >
        <Upload size={16} />
        Upload File
      </button>
    </div>

    {method === "url" ? (
      <label className="music-full-width">
        Audio URL
        <input
          key="music-url-input"
          type="url"
          name="audio_url"
          value={form.audio_url ?? ""}
          onChange={updateForm}
          placeholder="https://example.com/song.mp3"
          required
        />
      </label>
    ) : (
      <label className="music-full-width music-file-input">
        Choose Music File
        <input
          key="music-file-input"
          type="file"
          accept=".mp3,.wav,.aac,.m4a,.ogg,audio/*"
          onChange={(event) =>
            setAudioFile(event.target.files?.[0] || null)
          }
          required
        />
        <small>
          {audioFile
            ? `Selected: ${audioFile.name}`
            : "MP3, WAV, AAC, M4A or OGG (maximum 25 MB)."}
        </small>
      </label>
    )}
  </div>

  <div className="music-form-grid music-simple-form">
    <label>
      Language
      <select
        name="language_id"
        value={form.language_id ?? "1"}
        onChange={updateForm}
        required
      >
        {languages.map((language) => (
          <option key={language.id} value={language.id}>
            {language.name}
          </option>
        ))}
      </select>
    </label>
  </div>

  {error && <p className="music-error">{error}</p>}
  {success && <p className="music-success">{success}</p>}

  <button
    type="submit"
    className="music-submit"
    disabled={submitting}
  >
    {submitting ? "Adding Music..." : "Add to Music Library"}
  </button>
</form>





























      {/* MUSIC RESULTS */}
      {loading ? (
        <p className="music-message">Loading music...</p>
      ) : error && music.length === 0 ? (
        <p className="music-error">{error}</p>
      ) : filteredMusic.length === 0 ? (
        <div className="music-empty">
          <Music2 size={48} />
          <h3>No Music Available</h3>
          <p>Try changing your search or filters.</p>
        </div>
      ) : (
        <div className="music-list">
          {filteredMusic.map((track) => (
            <article className="music-card" key={track.id}>
              <div className="music-track-icon">
                <Play size={22} />
              </div>

              <div className="music-track-info">
                <h3>{track.title}</h3>

                <p>
                  {track.artist || "Unknown Artist"} ·{" "}
                  {track.category || track.music_type}
                </p>
                <small>
  Language: {track.language_name || "Unknown"}
</small>

                <audio
                  controls
                  preload="none"
                  src={getAudioUrl(track.audio_url)}
                >

                  Your browser does not support audio playback.
                </audio>
                <button
  type="button"
  className="music-delete-button"
  onClick={() => handleDeleteMusic(track)}
  disabled={deletingId === track.id}
>
  <Trash2 size={16} />
  {deletingId === track.id ? "Deleting..." : "Delete"}
</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
