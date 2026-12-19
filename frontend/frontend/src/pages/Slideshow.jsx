
import React, { useEffect, useState } from "react";
import "./Slideshow.css";

import {
  getPhotos,
  getPhotoAlbums,
  getMusic,
  createSlideshow,
} from "../services/api";

const SERVER_URL = "http://127.0.0.1:8000";

const Slideshow = () => {
  const [photos, setPhotos] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [music, setMusic] = useState([]);

  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [selectedMusic, setSelectedMusic] = useState("");
  const [selectedAlbum, setSelectedAlbum] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [musicType, setMusicType] = useState("");

  const [title, setTitle] = useState("My Slideshow");
  const [secondsPerPhoto, setSecondsPerPhoto] = useState(3);

  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const token =
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        const [photoData, albumData, musicData] =
          await Promise.all([
            getPhotos(token),
            getPhotoAlbums(token),
            getMusic(),
          ]);

        setPhotos(Array.isArray(photoData) ? photoData : []);
        setAlbums(Array.isArray(albumData) ? albumData : []);
        setMusic(Array.isArray(musicData) ? musicData : []);
      } catch (err) {
        console.error("Slideshow loading error:", err);

        setError(
          err.response?.data?.detail ||
          "Unable to load photos, albums or music."
        );
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [token]);

  const togglePhoto = (photoId) => {
    setSelectedPhotos((previous) => {
      if (previous.includes(photoId)) {
        return previous.filter((id) => id !== photoId);
      }

      if (previous.length >= 100) {
        setError("You can select a maximum of 100 photos.");
        return previous;
      }

      setError("");
      return [...previous, photoId];
    });

    setResult(null);
  };

  const handleCreate = async () => {
    setError("");

    if (!token) {
      setError("Please login again. Authentication token is missing.");
      return;
    }

    if (selectedPhotos.length < 2) {
      setError("Please select at least 2 photos.");
      return;
    }

    if (!selectedMusic) {
      setError("Please select background music.");
      return;
    }

    if (!title.trim()) {
      setError("Please enter a slideshow title.");
      return;
    }

    setCreating(true);

    try {
      const photoIds = selectedPhotos.map((photo) =>
        typeof photo === "object" ? photo.id : photo
      );

      const musicId =
        typeof selectedMusic === "object"
          ? selectedMusic.id
          : selectedMusic;

      console.log("Photo IDs:", photoIds);
      console.log("Music ID:", musicId);
      console.log("Token exists:", !!token);

      const response = await createSlideshow(
        photoIds,
        musicId,
        title.trim(),
        secondsPerPhoto,
        token
      );

      console.log("Slideshow Created:", response);

      setResult(response);
      setError("");

    } catch (err) {
      console.error("Slideshow creation error:", err);
      console.log(
  "422 Details:",
  JSON.stringify(err.response?.data?.detail, null, 2)
);

      const detail = err.response?.data?.detail;

      console.error("Backend Response:", err.response?.data);
      console.error("Status Code:", err.response?.status);

      if (Array.isArray(detail)) {
        setError(
          detail
            .map((item) => item.msg || JSON.stringify(item))
            .join(", ")
        );
      } else if (typeof detail === "string") {
        setError(detail);
      } else {
        setError(
          "Unable to create slideshow. Please try again."
        );
      }
    } finally {
      setCreating(false);
    }
  };

  const filteredPhotos = photos.filter(
    (photo) =>
      !selectedAlbum ||
      String(photo.album_id) === String(selectedAlbum)
  );

  const filteredMusic = music.filter((track) => {
    const languageMatch =
      !selectedLanguage ||
      String(track.language_id) === String(selectedLanguage);

    const typeMatch =
      !musicType || track.music_type === musicType;

    return languageMatch && typeMatch;
  });

  const languages = [
    ...new Map(
      music
        .filter((track) => track.language_id)
        .map((track) => [
          track.language_id,
          {
            id: track.language_id,
            name:
              track.language_name ||
              `Language ${track.language_id}`,
          },
        ])
    ).values(),
  ];

  const getMediaUrl = (url) => {
    if (!url) return "";

    return url.startsWith("http")
      ? url
      : `${SERVER_URL}${url}`;
  };

  return (
    <div className="slideshow-page">
      <h1>Create Photo Slideshow</h1>
      <p>Select your photos and background music.</p>

      {error && (
        <div className="slideshow-error">
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading your photos and music...</p>
      ) : (
        <>
          <section className="slideshow-section">
            <h2>1. Select Photos</h2>

            <p>
              Selected: {selectedPhotos.length} / 100
              {" "} (Minimum 2 photos)
            </p>

            <label>Filter by Album</label>

            <select
              value={selectedAlbum}
              onChange={(e) =>
                setSelectedAlbum(e.target.value)
              }
            >
              <option value="">All Photos</option>

              {albums.map((album) => (
                <option key={album.id} value={album.id}>
                  {album.name}
                </option>
              ))}
            </select>

            {filteredPhotos.length === 0 ? (
              <p>
                No photos available. Please upload photos first.
              </p>
            ) : (
              <div className="photo-grid">
                {filteredPhotos.map((photo) => {
                  const isSelected =
                    selectedPhotos.includes(photo.id);

                  return (
                    <div
                      key={photo.id}
                      className={`photo-card ${
                        isSelected ? "selected" : ""
                      }`}
                      onClick={() => togglePhoto(photo.id)}
                    >
                      <img
                        src={getMediaUrl(photo.image_url)}
                        alt={photo.title}
                      />

                      <label>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            togglePhoto(photo.id)
                          }
                          onClick={(e) =>
                            e.stopPropagation()
                          }
                        />

                        {photo.title}
                      </label>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="slideshow-section">
            <h2>2. Select Background Music</h2>

            <div className="slideshow-filters">
              <select
                value={selectedLanguage}
                onChange={(e) =>
                  setSelectedLanguage(e.target.value)
                }
              >
                <option value="">All Languages</option>

                {languages.map((language) => (
                  <option
                    key={language.id}
                    value={language.id}
                  >
                    {language.name}
                  </option>
                ))}
              </select>

              <select
                value={musicType}
                onChange={(e) =>
                  setMusicType(e.target.value)
                }
              >
                <option value="">All Music</option>
                <option value="song">Songs</option>
                <option value="background">
                  Background Music
                </option>
              </select>
            </div>

            {filteredMusic.length === 0 ? (
              <p>No music available for this filter.</p>
            ) : (
              <div className="music-list">
                {filteredMusic.map((track) => (
                  <div
                    key={track.id}
                    className={`music-card ${
                      String(selectedMusic) ===
                      String(track.id)
                        ? "selected"
                        : ""
                    }`}
                  >
                    <label>
                      <input
                        type="radio"
                        name="backgroundMusic"
                        value={track.id}
                        checked={
                          String(selectedMusic) ===
                          String(track.id)
                        }
                        onChange={() =>
                          setSelectedMusic(String(track.id))
                        }
                      />

                      <span>
                        <strong>{track.title}</strong>

                        <small>
                          {track.artist || "Unknown Artist"}
                        </small>
                      </span>
                    </label>

                    {track.audio_url && (
                      <audio
                        controls
                        preload="none"
                        src={getMediaUrl(track.audio_url)}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="slideshow-section">
            <h2>3. Slideshow Settings</h2>

            <label>Slideshow Title</label>

            <input
              type="text"
              value={title}
              onChange={(e) =>
                setTitle(e.target.value)
              }
              placeholder="Enter slideshow title"
            />

            <label>Seconds Per Photo</label>

            <select
              value={secondsPerPhoto}
              onChange={(e) =>
                setSecondsPerPhoto(Number(e.target.value))
              }
            >
              {[1, 2, 3, 4, 5, 6, 8, 10, 15].map(
                (seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} seconds
                  </option>
                )
              )}
            </select>

            <p>
              Total duration:{" "}
              {selectedPhotos.length * secondsPerPhoto} seconds
            </p>

            <button
              onClick={handleCreate}
              disabled={
                creating || selectedPhotos.length < 2
              }
            >
              {creating
                ? "Creating Slideshow..."
                : "Create Slideshow"}
            </button>
          </section>

          {result && (
            <section className="slideshow-section slideshow-result">
              <h2>Slideshow Created Successfully!</h2>

              <p>{result.title}</p>

              <video
                controls
                playsInline
                src={getMediaUrl(result.video_url)}
              />

              <p>
                Duration: {result.duration_seconds} seconds
              </p>

              <a
                href={getMediaUrl(result.video_url)}
                target="_blank"
                rel="noreferrer"
              >
                Open Slideshow Video
              </a>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Slideshow;
