import { useEffect, useState } from "react";
import {
  getAdminWebSeries,
  getAdminSeriesEpisodes,
  createAdminEpisode,
  updateAdminEpisode,
  deleteAdminEpisode,
} from "../services/api";
import "./AdminEpisodes.css";

const emptyForm = {
  season_number: "1",
  episode_number: "",
  title: "",
  description: "",
  video_url: "",
  duration_seconds: "",
};

function AdminEpisodes({ onBack }) {
  const [series, setSeries] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState("");
  const [episodes, setEpisodes] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const token =
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  const loadSeries = async () => {
    try {
      const items = await getAdminWebSeries(token);
      setSeries(items || []);

      if (items?.length) {
        setSelectedSeriesId((current) =>
          current || String(items[0].id)
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load Web Series."
      );
    }
  };

  const loadEpisodes = async (seriesId = selectedSeriesId) => {
    if (!seriesId) {
      setEpisodes([]);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const data = await getAdminSeriesEpisodes(seriesId, token);
      setEpisodes(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load episodes."
      );
      setEpisodes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) loadSeries();
    else setError("Please login again.");
  }, []);

  useEffect(() => {
    if (selectedSeriesId) {
      setForm(emptyForm);
      setEditingId(null);
      loadEpisodes(selectedSeriesId);
    } else {
      setEpisodes([]);
    }
  }, [selectedSeriesId]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();

    setMessage("");
    setError("");

    if (!selectedSeriesId) {
      setError("Please select a Web Series.");
      return;
    }

    if (!form.title.trim()) {
      setError("Episode title is required.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        series_id: Number(selectedSeriesId),
        season_number: Number(form.season_number),
        episode_number: Number(form.episode_number),
        title: form.title.trim(),
        description: form.description.trim() || null,
        video_url: form.video_url.trim() || null,
        duration_seconds: form.duration_seconds
          ? Number(form.duration_seconds)
          : null,
      };

      if (editingId) {
        await updateAdminEpisode(editingId, payload, token);
        setMessage("Episode updated successfully.");
      } else {
        await createAdminEpisode(payload, token);
        setMessage("Episode created successfully.");
      }

      resetForm();
      await loadEpisodes(selectedSeriesId);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to save episode."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (episode) => {
    setEditingId(episode.id);
    setForm({
      season_number: String(episode.season_number || 1),
      episode_number: String(episode.episode_number || ""),
      title: episode.title || "",
      description: episode.description || "",
      video_url: episode.video_url || "",
      duration_seconds:
        episode.duration_seconds == null
          ? ""
          : String(episode.duration_seconds),
    });

    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (episode) => {
    const confirmed = window.confirm(
      `Delete Episode ${episode.episode_number}: "${episode.title}"?`
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    try {
      await deleteAdminEpisode(episode.id, token);
      setMessage("Episode deleted successfully.");

      if (editingId === episode.id) resetForm();

      await loadEpisodes(selectedSeriesId);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to delete episode. Check whether related records prevent deletion."
      );
    }
  };

  const seasons = [...new Set(
    episodes.map((episode) => Number(episode.season_number || 1))
  )].sort((a, b) => a - b);

  if (!token) {
    return (
      <main className="admin-episodes-page">
        Please login again.
      </main>
    );
  }

  return (
    <main className="admin-episodes-page">
      <header className="admin-episodes-header">
        <div>
          <span>CONTENT MANAGEMENT</span>
          <h1>Episode Manager</h1>
          <p>Create, edit and organize Web Series episodes.</p>
        </div>

        <button type="button" onClick={onBack}>
          Back to Web Series
        </button>
      </header>

      {message && (
        <div className="episode-alert episode-success">
          {message}
        </div>
      )}

      {error && (
        <div className="episode-alert episode-error">
          {error}
        </div>
      )}

      <section className="episode-series-selector">
        <label htmlFor="episode-series">Select Web Series</label>
        <select
          id="episode-series"
          value={selectedSeriesId}
          onChange={(event) => setSelectedSeriesId(event.target.value)}
        >
          <option value="">Choose Web Series</option>
          {series.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} (ID: {item.id})
            </option>
          ))}
        </select>

        {!series.length && (
          <p>Create a Web Series before adding episodes.</p>
        )}
      </section>

      <section className="episode-form-card">
        <h2>{editingId ? "Edit Episode" : "Add New Episode"}</h2>
        <p className="episode-form-description">
          New Web Series episodes start in Season 1 by default.
        </p>

        <form onSubmit={handleSave}>
          <div className="episode-form-grid">
            <div>
              <label>Season Number *</label>
              <input
                type="number"
                min="1"
                required
                value={form.season_number}
                onChange={(event) =>
                  setForm({
                    ...form,
                    season_number: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>Episode Number *</label>
              <input
                type="number"
                min="1"
                required
                value={form.episode_number}
                onChange={(event) =>
                  setForm({
                    ...form,
                    episode_number: event.target.value,
                  })
                }
                placeholder="Example: 1"
              />
            </div>

            <div className="episode-field-wide">
              <label>Episode Title *</label>
              <input
                type="text"
                maxLength="255"
                required
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                placeholder="Enter episode title"
              />
            </div>

            <div className="episode-field-wide">
              <label>Description</label>
              <textarea
                rows="3"
                value={form.description}
                onChange={(event) =>
                  setForm({
                    ...form,
                    description: event.target.value,
                  })
                }
                placeholder="Enter episode description"
              />
            </div>

            <div className="episode-field-wide">
              <label>Video URL</label>
              <input
                type="url"
                value={form.video_url}
                onChange={(event) =>
                  setForm({
                    ...form,
                    video_url: event.target.value,
                  })
                }
                placeholder="https://example.com/episode.mp4"
              />
              <small>
                You can also upload a video later using its Episode ID
                in Video Storage Management.
              </small>
            </div>

            <div>
              <label>Duration (seconds)</label>
              <input
                type="number"
                min="0"
                value={form.duration_seconds}
                onChange={(event) =>
                  setForm({
                    ...form,
                    duration_seconds: event.target.value,
                  })
                }
                placeholder="Example: 1800"
              />
            </div>
          </div>

          <div className="episode-form-actions">
            <button
              type="submit"
              disabled={saving || !selectedSeriesId}
            >
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Episode"
                  : "Create Episode"}
            </button>

            {editingId && (
              <button
                type="button"
                className="episode-cancel-btn"
                onClick={resetForm}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="episode-list-section">
        <h2>Existing Episodes ({episodes.length})</h2>

        {loading ? (
          <p>Loading episodes...</p>
        ) : !selectedSeriesId ? (
          <p>Select a Web Series to view its episodes.</p>
        ) : episodes.length === 0 ? (
          <p>No episodes found. Add your first episode above.</p>
        ) : (
          seasons.map((season) => (
            <div className="episode-season-group" key={season}>
              <h3>Season {season}</h3>

              <div className="episode-table-wrap">
                <table className="episode-admin-table">
                  <thead>
                    <tr>
                      <th>Episode</th>
                      <th>Title</th>
                      <th>Duration</th>
                      <th>Video</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {episodes
                      .filter(
                        (episode) =>
                          Number(episode.season_number || 1) === season
                      )
                      .sort(
                        (a, b) =>
                          a.episode_number - b.episode_number
                      )
                      .map((episode) => (
                        <tr key={episode.id}>
                          <td>
                            {episode.episode_number}
                            <small>ID: {episode.id}</small>
                          </td>
                          <td>
                            <strong>{episode.title}</strong>
                            {episode.description && (
                              <small>{episode.description}</small>
                            )}
                          </td>
                          <td>
                            {episode.duration_seconds
                              ? `${Math.floor(
                                  episode.duration_seconds / 60
                                )} min`
                              : "Not set"}
                          </td>
                          <td>
                            {episode.video_url ? "Added" : "Not added"}
                          </td>
                          <td>
                            <div className="episode-row-actions">
                              <button
                                type="button"
                                onClick={() => handleEdit(episode)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="episode-delete-btn"
                                onClick={() => handleDelete(episode)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </section>
    </main>
  );
}

export default AdminEpisodes;