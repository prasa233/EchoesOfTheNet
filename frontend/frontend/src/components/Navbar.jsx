
import React, { useState } from "react";

import {
  Home,
  Film,
  Tv,
  Bookmark,
  Bell,
  Clapperboard,
  Video,
  Images,
  Music2,
  Languages,
  Search,
  User,
  Menu,
  X,
  LogOut,
  ShieldCheck
} from "lucide-react";

import "./Navbar.css";

export default function Navbar({
  user = null,
  onLogout,
  onNavigate,
  activePage = "Home",
  unreadNotificationCount = 0,
  languages = [],
  globalLanguage = "",
  onLanguageChange
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navigationItems = [
    { name: "Home", icon: Home, color: "#ff416c" },
    { name: "Movies", icon: Film, color: "#f97316" },
    { name: "Web Series", icon: Tv, color: "#8b5cf6" },
    { name: "Reels", icon: Clapperboard, color: "#a855f7" },
    { name: "Short Videos", icon: Video, color: "#38bdf8" },
    { name: "Slideshow", icon: Images, color: "#f59e0b" },
    { name: "Photos", icon: Images, color: "#ec4899" },
    { name: "Music", icon: Music2, color: "#14b8a6" },
    { name: "My List", icon: Bookmark, color: "#22c55e" },
    { name: "Notifications", icon: Bell, color: "#fb7185" },
    { name: "Search", icon: Search, color: "#facc15" }
  ];

  const handleNavigation = (page) => {
    setMenuOpen(false);
    onNavigate?.(page);
  };

  const handleLogout = () => {
    setMenuOpen(false);
    onLogout?.();
  };

  const userName =
    user?.name || user?.username || user?.email || "Guest";

  const isAdmin =
    user?.role?.toLowerCase() === "admin" ||
    user?.is_admin === true;

  return (
    <header className="ott-navbar">

      {/* BRAND */}
      <button
        type="button"
        className="nav-brand"
        onClick={() => handleNavigation("Home")}
      >
        <h2>
          ECHOES <span>OF THE NET</span>
        </h2>
      </button>

      {/* MOBILE MENU BUTTON */}
      <button
        type="button"
        className="mobile-menu-btn"
        onClick={() => setMenuOpen((previous) => !previous)}
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
      >
        {menuOpen ? <X size={27} /> : <Menu size={27} />}
      </button>

      {/* MENU PANEL */}
      <div className={`nav-menu-panel ${menuOpen ? "open" : ""}`}>

        {/* NAVIGATION */}
        <nav className="nav-links" aria-label="Main navigation">

          {navigationItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                key={item.name}
                className={`nav-link ${
                  activePage === item.name ? "active" : ""
                }`}
                style={{ "--icon-color": item.color }}
                onClick={() => handleNavigation(item.name)}
              >
                <Icon
                  className="nav-item-icon"
                  size={22}
                  strokeWidth={2.2}
                />

                <span className="nav-item-text">
                  {item.name}
                </span>

                {item.name === "Notifications" &&
                  unreadNotificationCount > 0 && (
                    <span className="nav-notification-badge">
                      {unreadNotificationCount > 99
                        ? "99+"
                        : unreadNotificationCount}
                    </span>
                  )}
              </button>
            );
          })}

          {isAdmin && (
            <>
              <button
                type="button"
                className={`nav-link ${
                  activePage === "Admin Dashboard" ? "active" : ""
                }`}
                onClick={() => handleNavigation("Admin Dashboard")}
              >
                <ShieldCheck className="nav-item-icon" size={22} />
                <span className="nav-item-text">Admin Panel</span>
              </button>

              <button
                type="button"
                className={`nav-link ${
                  activePage === "Web Series Manager" ? "active" : ""
                }`}
                onClick={() => handleNavigation("Web Series Manager")}
              >
                <Tv className="nav-item-icon" size={22} />
                <span className="nav-item-text">
                  Web Series Manager
                </span>
              </button>
            </>
          )}

        </nav>

        {/* RIGHT ACTIONS */}
        <div className="nav-actions">

          <div className="nav-language">
            <Languages size={22} />

            <select
              aria-label="Select language"
              value={globalLanguage}
              onChange={(event) =>
                onLanguageChange?.(event.target.value)
              }
            >
              <option value="">All Languages</option>

              {languages.map((language) => (
                <option
                  key={language.id}
                  value={String(language.id)}
                >
                  {language.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="nav-user"
            onClick={() => handleNavigation("Profile")}
          >
            <User size={22} />
            <span>{userName}</span>
          </button>

          {user && (
            <button
              type="button"
              className="logout-btn"
              onClick={handleLogout}
            >
              <LogOut size={20} />
              <span>Logout</span>
            </button>
          )}

        </div>
      </div>
    </header>
  );
}
