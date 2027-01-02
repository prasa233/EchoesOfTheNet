import React, { useEffect, useState } from "react";
import { createContentFeedback, deleteContentFeedback, getContentFeedback, updateContentFeedback } from "../services/api";

export default function ContentFeedback({ contentType, contentId, token }) {
  const [items, setItems] = useState([]);
  const [kind, setKind] = useState("review");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try { setItems(await getContentFeedback(contentType, contentId)); }
    catch (err) { setError(err?.response?.data?.detail || "Unable to load reviews and comments."); }
  };
  useEffect(() => { load(); }, [contentType, contentId]);

  const submit = async (event) => {
    event.preventDefault();
    if (!token) { setError("Please log in to post a review or comment."); return; }
    if (!body.trim()) { setError("Please enter your message."); return; }
    setBusy(true); setError("");
    try {
      if (editing) await updateContentFeedback(editing.id, { body: body.trim(), rating: editing.kind === "review" ? rating : null }, token);
      else await createContentFeedback({ content_type: contentType, content_id: Number(contentId), kind, rating: kind === "review" ? rating : null, body: body.trim() }, token);
      setBody(""); setEditing(null); await load();
    } catch (err) { setError(err?.response?.data?.detail || "Unable to save feedback."); }
    finally { setBusy(false); }
  };

  const remove = async (item) => {
    if (!token || !window.confirm("Delete this post?")) return;
    try { await deleteContentFeedback(item.id, token); await load(); }
    catch (err) { setError(err?.response?.data?.detail || "Unable to delete feedback."); }
  };

  return <section className="content-feedback" style={{ marginTop: 24, padding: 18, borderRadius: 14, background: "#141421", color: "#fff" }}>
    <h3 style={{ marginTop: 0 }}>Reviews &amp; Comments</h3>
    <form onSubmit={submit} style={{ display: "grid", gap: 10, marginBottom: 18 }}>
      <select value={editing ? editing.kind : kind} disabled={!!editing} onChange={e => setKind(e.target.value)} style={{ padding: 10 }}>
        <option value="review">Write a review</option><option value="comment">Write a comment</option>
      </select>
      {(editing ? editing.kind : kind) === "review" && <label>Rating: <select value={rating} onChange={e => setRating(Number(e.target.value))}>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} ★</option>)}</select></label>}
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={5000} rows={3} placeholder="Share your thoughts..." required style={{ padding: 12, borderRadius: 8 }} />
      {error && <p role="alert" style={{ color: "#ff8295" }}>{error}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button disabled={busy} type="submit">{busy ? "Saving..." : editing ? "Save changes" : "Post"}</button>
        {editing && <button type="button" onClick={() => { setEditing(null); setBody(""); }}>Cancel</button>}
      </div>
    </form>
    {items.map(item => <article key={item.id} style={{ padding: "12px 0", borderTop: "1px solid #343447" }}>
      <strong>{item.username}</strong> <small>{item.kind === "review" ? " • " + "★".repeat(item.rating || 0) : " • Comment"}</small>
      <p style={{ whiteSpace: "pre-wrap" }}>{item.body}</p>
      {token && <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => { setEditing(item); setBody(item.body); setRating(item.rating || 5); }}>Edit</button>
        <button type="button" onClick={() => remove(item)}>Delete</button>
      </div>}
    </article>)}
    {!items.length && <p>No reviews or comments yet. Be the first to share your thoughts.</p>}
  </section>;
}
