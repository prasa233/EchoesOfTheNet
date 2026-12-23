
import React, { useEffect, useState } from "react";
import { Music2, RefreshCw, Play } from "lucide-react";
import { getMusic, getMovieFilters } from "../services/api";
import "./Music.css";

import { SERVER_URL } from "../config";

export default function Music() {
  const [music, setMusic] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [musicType, setMusicType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadLanguages();
  }, []);

  useEffect(() => {
    loadMusic();
  }, [selectedLanguage, musicType]);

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
      const data = await getMusic(selectedLanguage, musicType);
      setMusic(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Music loading error:", err);
      setError(err.response?.data?.detail || "Unable to load music.");
    } finally {
      setLoading(false);
    }
  };

  const getAudioUrl = (url) =>
    url?.startsWith("http") ? url : `${SERVER_URL}${url || ""}`;

  return (
    <section className="music-page content-section">
      <div className="music-heading">
        <div>
          <span className="section-label">YOUR AUDIO COLLECTION</span>
          <h2><Music2 size={25} /> Music Library</h2>
          <p>Listen to songs and background music.</p>
        </div>

        <button onClick={loadMusic} disabled={loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <div className="music-filters">
        <label>
          Language
          <select
            value={selectedLanguage}
            onChange={(event) => setSelectedLanguage(event.target.value)}
          >
            <option value="">All Languages</option>
            {languages.map((language) => (
              <option key={language.id} value={String(language.id)}>
                {language.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Music Type
          <select
            value={musicType}
            onChange={(event) => setMusicType(event.target.value)}
          >
            <option value="">All Music</option>
            <option value="song">Songs</option>
            <option value="background">Background Music</option>
          </select>
        </label>
      </div>

      {loading ? (
        <p className="music-message">Loading music...</p>
      ) : error ? (
        <p className="music-error">{error}</p>
      ) : music.length === 0 ? (
        <div className="music-empty">
          <Music2 size={48} />
          <h3>No Music Available</h3>
          <p>Music matching your filters will appear here.</p>
        </div>
      ) : (
        <div className="music-list">
          {music.map((track) => (
            <article className="music-card" key={track.id}>
              <div className="music-track-icon">
                <Play size={22} />
              </div>

              <div className="music-track-info">
                <h3>{track.title}</h3>
                <p>
                  {track.artist || "Unknown Artist"} ·{" "}
                  {track.music_type || "Music"}.{" "}
                </p>

                <audio controls preload="none">
                  <source
                    src={getAudioUrl(track.audio_url)}
                  />
                  Your browser does not support audio playback.
                </audio>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
