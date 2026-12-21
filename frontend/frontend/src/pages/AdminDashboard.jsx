
import { useEffect, useState } from "react";
import {
  Users,
  Film,
  Tv,
  Clapperboard,
  Video,
  Activity,
  RefreshCw,
  ShieldCheck
} from "lucide-react";

import { getAdminDashboard } from "../services/api";
import "./AdminDashboard.css";

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("access_token");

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

  const stats = dashboard?.statistics;

  const cards = [
    {
      title: "Total Users",
      value: stats?.total_users,
      icon: Users
    },
    {
      title: "Active Users",
      value: stats?.active_users,
      icon: Activity
    },
    {
      title: "Total Movies",
      value: stats?.total_movies,
      icon: Film
    },
    {
      title: "Published Movies",
      value: stats?.published_movies,
      icon: Film
    },
    {
      title: "Web Series",
      value: stats?.total_web_series,
      icon: Tv
    },
    {
      title: "Published Series",
      value: stats?.published_web_series,
      icon: Tv
    },
    {
      title: "Total Episodes",
      value: stats?.total_episodes,
      icon: Video
    },
    {
      title: "Total Reels",
      value: stats?.total_reels,
      icon: Clapperboard
    },
    {
      title: "Short Videos",
      value: stats?.total_short_videos,
      icon: Video
    }
  ];

  return (
    <section className="admin-dashboard">
      <div className="admin-header">
        <div>
          <span className="admin-label">
            ECHOES OF THE NET
          </span>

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
        <div className="admin-message">
          Loading dashboard...
        </div>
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
              <h2>
                Welcome, {dashboard?.admin?.username}
              </h2>
              <p>{dashboard?.admin?.email}</p>
            </div>
          </div>

          <h2 className="admin-section-title">
            Platform Statistics
          </h2>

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
        </>
      )}
    </section>
  );
}

export default AdminDashboard;
