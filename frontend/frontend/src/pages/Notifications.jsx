
import { useCallback, useEffect, useState } from "react";

import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  RefreshCw,
  Film,
  Star,
  MessageSquare,
  Info,
  AlertCircle,
  Clock,
  Inbox,
  LoaderCircle,
  X
} from "lucide-react";

import "./Notifications.css";

import { API_BASE_URL } from "../config";
const API_BASE = `${API_BASE_URL}/notifications`;

const getToken = () =>
  localStorage.getItem("access_token") ||
  localStorage.getItem("token");

const notificationIcons = {
  movie: Film,
  rating: Star,
  review: MessageSquare,
  system: Info,
  general: Bell,
  alert: AlertCircle
};

const notificationColors = {
  movie: "movie",
  rating: "rating",
  review: "review",
  system: "system",
  general: "general",
  alert: "alert"
};

function getRelativeTime(dateValue) {
  if (!dateValue) return "Recently";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return "Recently";

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000)
  );

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;

  return date.toLocaleDateString();
}

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [toast, setToast] = useState(null);
  const [actionId, setActionId] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const apiRequest = async (endpoint = "", options = {}) => {
    const token = getToken();

    if (!token) {
      throw new Error("Please login again. Authentication token not found.");
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers
      }
    });

    if (response.status === 401) {
      throw new Error("Session expired. Please login again.");
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || "Something went wrong.");
    }

    if (response.status === 204) return null;

    return response.json();
  };

  const fetchNotifications = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const [items, countData] = await Promise.all([
        apiRequest("/"),
        apiRequest("/unread-count")
      ]);

      setNotifications(Array.isArray(items) ? items : []);
      setUnreadCount(Number(countData?.unread_count || 0));
    } catch (error) {
      showToast(error.message || "Unable to load notifications.", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    const interval = window.setInterval(() => {
      fetchNotifications(false);
    }, 30000);

    return () => window.clearInterval(interval);
  }, [fetchNotifications]);

  const markAsRead = async (id) => {
    try {
      setActionId(id);

      await apiRequest(`/${id}/read`, { method: "PATCH" });

      setNotifications((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, is_read: true } : item
        )
      );

      setUnreadCount((count) => Math.max(0, count - 1));
      showToast("Notification marked as read.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setActionId(null);
    }
  };

  const markAllAsRead = async () => {
    try {
      setActionId("all");

      await apiRequest("/read-all", { method: "PATCH" });

      setNotifications((previous) =>
        previous.map((item) => ({ ...item, is_read: true }))
      );

      setUnreadCount(0);
      showToast("All notifications marked as read.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setActionId(null);
    }
  };

  const deleteNotification = async (id) => {
    try {
      setActionId(id);

      const target = notifications.find((item) => item.id === id);

      await apiRequest(`/${id}`, { method: "DELETE" });

      setNotifications((previous) =>
        previous.filter((item) => item.id !== id)
      );

      if (target && !target.is_read) {
        setUnreadCount((count) => Math.max(0, count - 1));
      }

      showToast("Notification deleted.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setActionId(null);
    }
  };

  const filteredNotifications = notifications.filter((item) => {
    if (filter === "unread") return !item.is_read;
    if (filter === "read") return item.is_read;
    return true;
  });

  const unreadNotifications = notifications.filter(
    (item) => !item.is_read
  ).length;

  return (
    <main className="notifications-page">
      <div className="notifications-container">

        <header className="notifications-header">
          <div className="notifications-heading">
            <div className="notifications-title-icon">
              <Bell size={26} />

              {unreadCount > 0 && (
                <span className="notification-count">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </div>

            <div>
              <span className="notifications-eyebrow">
                STAY UPDATED
              </span>

              <h1>Notifications</h1>

              <p>
                All your updates, messages and activity in one place.
              </p>
            </div>
          </div>

          <button
            className="notification-refresh"
            onClick={() => fetchNotifications(false)}
            disabled={refreshing}
            type="button"
          >
            <RefreshCw
              size={17}
              className={refreshing ? "spin" : ""}
            />
            Refresh
          </button>
        </header>

        <section className="notification-stats">

          <div className="notification-stat-card">
            <div className="stat-icon total">
              <Inbox size={21} />
            </div>

            <div>
              <span>Total Notifications</span>
              <strong>{notifications.length}</strong>
            </div>
          </div>

          <div className="notification-stat-card">
            <div className="stat-icon unread">
              <Bell size={21} />
            </div>

            <div>
              <span>Unread</span>
              <strong>{unreadNotifications}</strong>
            </div>
          </div>

          <div className="notification-stat-card">
            <div className="stat-icon read">
              <CheckCheck size={21} />
            </div>

            <div>
              <span>Read</span>
              <strong>
                {notifications.length - unreadNotifications}
              </strong>
            </div>
          </div>

        </section>

        <section className="notifications-panel">

          <div className="notifications-toolbar">
            <div>
              <h2>Your Activity</h2>
              <p>Manage your latest notifications.</p>
            </div>

            <button
              className="mark-all-btn"
              type="button"
              onClick={markAllAsRead}
              disabled={
                unreadNotifications === 0 ||
                actionId === "all"
              }
            >
              {actionId === "all" ? (
                <LoaderCircle size={16} className="spin" />
              ) : (
                <CheckCheck size={16} />
              )}

              Mark all as read
            </button>
          </div>

          <div className="notification-filters">

            {[
              { key: "all", label: "All", count: notifications.length },
              { key: "unread", label: "Unread", count: unreadNotifications },
              {
                key: "read",
                label: "Read",
                count: notifications.length - unreadNotifications
              }
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={`notification-filter ${
                  filter === item.key ? "active" : ""
                }`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
                <span>{item.count}</span>
              </button>
            ))}

          </div>

          {loading ? (
            <div className="notifications-loading">
              <LoaderCircle size={36} className="spin" />
              <p>Loading your notifications...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="notifications-empty">

              <div className="empty-bell">
                <Inbox size={42} />
              </div>

              <h3>
                {filter === "unread"
                  ? "You're all caught up!"
                  : filter === "read"
                  ? "No read notifications"
                  : "No notifications yet"}
              </h3>

              <p>
                {filter === "unread"
                  ? "You don't have any unread notifications."
                  : "Your latest updates will appear here."}
              </p>

              <button
                type="button"
                onClick={() => setFilter("all")}
                className="empty-reset-btn"
              >
                View all notifications
              </button>

            </div>
          ) : (
            <div className="notifications-list">

              {filteredNotifications.map((item) => {
                const type = String(
                  item.notification_type || "general"
                ).toLowerCase();

                const Icon = notificationIcons[type] || Bell;
                const color = notificationColors[type] || "general";

                return (
                  <article
                    key={item.id}
                    className={`notification-item ${
                      !item.is_read ? "unread-item" : ""
                    }`}
                  >

                    <div className={`notification-type-icon ${color}`}>
                      <Icon size={21} />
                    </div>

                    <div className="notification-content">

                      <div className="notification-item-heading">
                        <h3>{item.title}</h3>

                        {!item.is_read && (
                          <span className="unread-dot" />
                        )}
                      </div>

                      <p>{item.message}</p>

                      <span className="notification-time">
                        <Clock size={13} />
                        {getRelativeTime(item.created_at)}
                      </span>

                    </div>

                    <div className="notification-actions">

                      {!item.is_read && (
                        <button
                          type="button"
                          className="notification-action read-action"
                          title="Mark as read"
                          aria-label="Mark as read"
                          disabled={actionId === item.id}
                          onClick={() => markAsRead(item.id)}
                        >
                          {actionId === item.id ? (
                            <LoaderCircle
                              size={17}
                              className="spin"
                            />
                          ) : (
                            <Check size={18} />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        className="notification-action delete-action"
                        title="Delete notification"
                        aria-label="Delete notification"
                        disabled={actionId === item.id}
                        onClick={() => deleteNotification(item.id)}
                      >
                        <Trash2 size={17} />
                      </button>

                    </div>

                  </article>
                );
              })}

            </div>
          )}

        </section>

        <footer className="notifications-footer">
          <Info size={15} />
          <span>
            Your notifications are private and visible only to your account.
          </span>
        </footer>

      </div>

      {toast && (
        <div className={`notification-toast ${toast.type}`}>

          {toast.type === "success" ? (
            <CheckCheck size={19} />
          ) : (
            <AlertCircle size={19} />
          )}

          <span>{toast.message}</span>

          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Close notification"
          >
            <X size={16} />
          </button>

        </div>
      )}

    </main>
  );
}
