
import React, { useEffect, useState } from "react";
import { Images, RefreshCw } from "lucide-react";
import { getPhotos } from "../services/api";
import "./Photos.css";

import { SERVER_URL } from "../config";

export default function Photos() {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadPhotos();
  }, []);

  const loadPhotos = async () => {
    setLoading(true);
    setError("");

    try {
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("token");

      const data = await getPhotos(token);
      setPhotos(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Photos loading error:", err);
      setError(
        err.response?.data?.detail || "Unable to load photos."
      );
    } finally {
      setLoading(false);
    }
  };

  const getImageUrl = (url) =>
    url?.startsWith("http") ? url : `${SERVER_URL}${url || ""}`;

  return (
    <section className="photos-page content-section">
      <div className="photos-heading">
        <div>
          <span className="section-label">YOUR PHOTO COLLECTION</span>
          <h2><Images size={25} /> Photos</h2>
          <p>Explore your uploaded photo collection.</p>
        </div>

        <button onClick={loadPhotos} disabled={loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {loading ? (
        <p className="photos-message">Loading photos...</p>
      ) : error ? (
        <p className="photos-error">{error}</p>
      ) : photos.length === 0 ? (
        <div className="photos-empty">
          <Images size={48} />
          <h3>No Photos Available</h3>
          <p>Uploaded photos will appear here.</p>
        </div>
      ) : (
        <div className="photos-grid">
          {photos.map((photo) => (
            <article className="photos-card" key={photo.id}>
              <img
                src={getImageUrl(photo.image_url)}
                alt={photo.title || "Photo"}
                loading="lazy"
              />
              <div className="photos-card-info">
                <h3>{photo.title || "Untitled Photo"}</h3>
                {photo.description && <p>{photo.description}</p>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
