
import { useEffect, useState } from "react";

import {
  getAdminWebSeries,
  getAdminWebSeriesDetails,
  createAdminWebSeries,
  updateAdminWebSeries,
  deleteAdminWebSeries,
  uploadAdminWebSeriesPoster,
  getMovieFilters,
} from "../services/api";
import { SERVER_URL } from "../config";
import "./AdminWebSeries.css";

const emptyForm = {
  title: "",
  description: "",
  poster_url: "",
  website_url: "",
  video_url: "",
  language_id: "",
  category_id: "",
  is_published: false,
};

function AdminWebSeries({ onBack, onManageEpisodes }) {
  const [series, setSeries] = useState([]);
  const [filters, setFilters] = useState({
    languages: [],
    categories: [],
  });
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [posterFile, setPosterFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const token = localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  const loadData = async () => {
    setLoading(true);
    try {
      const [items, filterData] = await Promise.all([
        getAdminWebSeries(token),
        getMovieFilters(),
      ]);
      setSeries(items);
      setFilters({
        languages: filterData.languages || [],
        categories: filterData.categories || [],
      });
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to load Web Series.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setPosterFile(null);
  };

  const editSeries = async (id) => {
    setError("");
    setMessage("");
    try {
      const item = await getAdminWebSeriesDetails(id, token);
     setForm({
  title: item.title || "",
  description: item.description || "",
  poster_url: item.poster_url || "",
  website_url: item.website_url || "",
  video_url: item.video_url || "",
  language_id: String(item.language_id || ""),
  category_id: String(item.category_id || ""),
  is_published: Boolean(item.is_published),
});
      setEditingId(id);
      setPosterFile(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to load series.");
    }
  };

  const saveSeries = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        language_id: Number(form.language_id),
        category_id: Number(form.category_id),
        poster_url: form.poster_url.trim(),
        website_url: form.website_url.trim(),
        video_url: form.video_url.trim(),
      };

      let saved;
      if (editingId) {
        saved = await updateAdminWebSeries(editingId, payload, token);
      } else {
        saved = await createAdminWebSeries(payload, token);
      }

      if (posterFile) {
        await uploadAdminWebSeriesPoster(saved.id, posterFile, token);
      }

      setMessage(editingId
        ? "Web Series updated successfully."
        : "Web Series created successfully."
      );

      resetForm();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to save Web Series.");
    } finally {
      setSaving(false);
    }
  };

  const removeSeries = async (id, title) => {
    if (!window.confirm(`Delete "${title}" and its episodes?`)) return;

    setError("");
    setMessage("");
    try {
      await deleteAdminWebSeries(id, token);
      setMessage("Web Series deleted successfully.");
      if (editingId === id) resetForm();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to delete Web Series.");
    }
  };

   const imageUrl = (url) => {
  if (!url) return "";

  const cleanUrl = url.trim();

  if (/^(https?:)?\/\//i.test(cleanUrl)) {
    return cleanUrl;
  }

  return `${SERVER_URL}${cleanUrl.startsWith("/") ? "" : "/"}${cleanUrl}`;
};

  if (!token) {
    return <div className="admin-series-page">Please login again.</div>;
  }

  return (
    <main className="admin-series-page">
      <header className="admin-series-header">
        <div>
          <h1>Web Series Management</h1>
          <p>Manage series, posters, languages and publishing.</p>
        </div>
        <div className="series-header-actions">
  <button
    type="button"
    onClick={onManageEpisodes}
  >
    Manage Episodes
  </button>

  <button
    type="button"
    onClick={onBack}
  >
    Back to Dashboard
  </button>
</div>
      </header>

      {message && <p className="series-success">{message}</p>}
      {error && <p className="series-error">{error}</p>}

      <form className="series-admin-form" onSubmit={saveSeries}>
        <h2>{editingId ? "Edit Web Series" : "Add New Web Series"}</h2>

        <label>Series Title *</label>
        <input
          required
          maxLength={255}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Enter series title"
        />

        <label>Description</label>
        <textarea
          rows="4"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Enter description"
        />

        <div className="series-form-grid">
          <div>
            <label>Language *</label>
            <select
              required
              value={form.language_id}
              onChange={(e) => setForm({ ...form, language_id: e.target.value })}
            >
              <option value="">Select Language</option>
              {filters.languages.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label>Genre *</label>
            <select
              required
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            >
              <option value="">Select Genre</option>
              {filters.categories.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
        </div>

        <label>Poster Image URL (Optional)</label>
        <input
          type="url"
          value={form.poster_url}
          onChange={(e) => setForm({ ...form, poster_url: e.target.value })}
          placeholder="https://example.com/series-poster.jpg"
        />
        <p className="series-form-hint">
          Paste an image URL to use your own poster. Leave blank for automatic free poster lookup and cinematic fallback.
        </p>
        <label>Official Website URL</label>
<input
  type="url"
  value={form.website_url}
  onChange={(e) => setForm({ ...form, website_url: e.target.value })}
  placeholder="https://example.com/official-series"
/>

<label>Direct Video URL</label>
<input
  type="url"
  value={form.video_url}
  onChange={(e) => setForm({ ...form, video_url: e.target.value })}
  placeholder="https://example.com/video.mp4"
/>
<p className="series-form-hint">
  Enter a direct video link, such as an MP4 URL. Leave blank if the series
  uses season and episode videos.
</p>

        <label>Or Upload Poster (JPG, PNG, WebP; max 10 MB)</label>
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={(e) => setPosterFile(e.target.files?.[0] || null)}
        />

        {(posterFile || form.poster_url) && (
          <img
            className="series-poster-preview"
            src={posterFile ? URL.createObjectURL(posterFile) : imageUrl(form.poster_url)}
            alt="Series poster preview"
          />
        )}

        <label className="series-publish-option">
          <input
            type="checkbox"
            checked={form.is_published}
            onChange={(e) => setForm({
              ...form,
              is_published: e.target.checked,
            })}
          />
          Publish this Web Series
        </label>

        <div className="series-form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : editingId ? "Update Series" : "Create Series"}
          </button>
          {editingId && (
            <button type="button" className="series-cancel" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <section className="series-admin-list">
        <h2>Existing Web Series ({series.length})</h2>

        {loading ? (
          <p>Loading Web Series...</p>
        ) : series.length === 0 ? (
          <p>No Web Series found.</p>
        ) : (
          <div className="series-admin-grid">
            {series.map((item) => (
              <article className="series-admin-card" key={item.id}>
                {item.poster_url ? (
                  <img src={imageUrl(item.poster_url)} alt={item.title} />
                ) : (
                  <div className="series-no-poster">No Poster</div>
                )}

                <div className="series-admin-card-content">
                  <h3>{item.title}</h3>
                  <p>Series ID: {item.id}</p>
                  <span className={item.is_published ? "published" : "unpublished"}>
                    {item.is_published ? "Published" : "Unpublished"}
                  </span>

                  <div className="series-card-actions">
                    <button type="button" onClick={() => editSeries(item.id)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="series-delete"
                      onClick={() => removeSeries(item.id, item.title)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default AdminWebSeries;
