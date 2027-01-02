import React, { useEffect, useState } from "react";
import { getAllContentFeedbackAdmin, updateContentFeedback, deleteContentFeedback } from "../services/api";

export default function AdminFeedback({ token }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = async () => { setLoading(true); setError(""); try { setRows(await getAllContentFeedbackAdmin(token, filter)); } catch (e) { setError(e?.response?.data?.detail || "Unable to load feedback."); } finally { setLoading(false); } };
  useEffect(() => { load(); }, [filter]);
  const moderate = async (row) => { const body = window.prompt("Edit feedback text:", row.body); if (body === null) return; try { await updateContentFeedback(row.id, { body, rating: row.rating, is_hidden: row.is_hidden }, token); await load(); } catch (e) { setError(e?.response?.data?.detail || "Unable to edit feedback."); } };
  const toggleHidden = async (row) => { try { await updateContentFeedback(row.id, { body: row.body, rating: row.rating, is_hidden: !row.is_hidden }, token); await load(); } catch (e) { setError(e?.response?.data?.detail || "Unable to change visibility."); } };
  const remove = async (row) => { if (!window.confirm("Permanently delete this review/comment?")) return; try { await deleteContentFeedback(row.id, token); await load(); } catch (e) { setError(e?.response?.data?.detail || "Unable to delete feedback."); } };
  return <section className="admin-feedback-section" style={{ marginTop: 28 }}>
    <h2 className="admin-section-title">Reviews &amp; Comments Moderation</h2>
    <p>Review, edit, hide, or delete community feedback across all six content areas.</p>
    <select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter feedback by content type">
      <option value="">All content types</option>{["movie","web_series","reel","short_video","music","photo"].map(x => <option key={x} value={x}>{x.replace("_"," ")}</option>)}
    </select>
    {error && <p className="admin-error">{error}</p>}
    {loading ? <p>Loading feedback...</p> : rows.length === 0 ? <p>No reviews or comments found.</p> : rows.map(row => <article key={row.id} style={{ padding: 14, marginTop: 10, border: "1px solid #39394b", borderRadius: 10 }}>
      <strong>{row.username}</strong> · {row.content_type} #{row.content_id} · {row.kind} {row.rating ? "· " + row.rating + "/5 ★" : ""} · {row.is_hidden ? "Hidden" : "Public"}
      <p style={{ whiteSpace: "pre-wrap" }}>{row.body}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={() => moderate(row)}>Edit</button>
        <button type="button" onClick={() => toggleHidden(row)}>{row.is_hidden ? "Unhide" : "Hide"}</button>
        <button type="button" onClick={() => remove(row)}>Delete</button>
      </div>
    </article>)}
  </section>;
}