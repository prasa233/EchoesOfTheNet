
import { useEffect, useRef, useState } from "react";

import {
  Play,
  Info,
  Star,
  Clock,
  PlayCircle,
  X,
  Search,
  Bookmark,
  Trash2,
  Sparkles,
  RefreshCw,
  Tv
} from "lucide-react";

import Navbar from "../components/Navbar";



import {
  getMovies,
  getWebSeries,
  getMovieDetails,
  searchMovies,
  getMovieFilters,
  filterMovies,
  submitMovieRating,
  submitMovieReview,
  getMovieRatings,
  getMovieReviews,
  addToWatchlist,
  getMyWatchlist,
  removeFromWatchlist,
  saveWatchProgress,
  getWatchHistory,
  getContinueWatching,
  deleteWatchHistory,
  getMovieRecommendations,
  getTrendingMovies,
  getPopularTeluguMovies,
  getWebSeriesDetails,
  getWebSeriesSeasons,
  getWebSeriesEpisodes,
  getEpisodeDetails,
  saveEpisodeProgress,
  getEpisodeProgress,
    getSubtitles,
    trackWebsitePageView
} from "../services/api";

import "./Home.css";
import Notifications from "./Notifications";
import ContentFeedback from "../components/ContentFeedback";
import ShortVideos from "./ShortVideos"; 
import AdminDashboard from "./AdminDashboard";
import Photos from "./Photos";
import Music from "./Music";
import { API_BASE_URL, SERVER_URL } from "../config";
import Reels from "./Reels";
import AdminWebSeries from "./AdminWebSeries";
import AdminEpisodes from "./AdminEpisodes";
// ==================================================
// HELPERS
// ==================================================

function getArrayResponse(data) {
  if (Array.isArray(data)) return data;

  const keys = [
    "movies",
    "results",
    "items",
    "history",
    "continue_watching",
    "watchlist",
    "recommendations",
    "trending_movies",
    "trending",
    "popular_telugu_movies",
    "popular_telugu",
    "episodes",
    "seasons",
    "data"
  ];

  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }

  return [];
}

function formatMovie(movie) {
  return {
    ...movie,
    year: movie.release_year || movie.year,
    genre: movie.genre || "EON Original",
    contentType: "ORIGINAL MOVIE"
  };
}
function getYouTubeEmbedUrl(url) {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    let videoId = "";

    if (parsed.hostname.includes("youtu.be")) {
      videoId = parsed.pathname.split("/").filter(Boolean)[0];
    } else if (
      parsed.hostname.includes("youtube.com") ||
      parsed.hostname.includes("youtube-nocookie.com")
    ) {
      videoId =
        parsed.searchParams.get("v") ||
        parsed.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ||
        "";
    }

    return videoId
      ? `https://www.youtube-nocookie.com/embed/${videoId}`
      : null;
  } catch {
    return null;
  }
}

function formatTime(seconds = 0) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remaining = value % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(
      remaining
    ).padStart(2, "0")}`;
  }

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

function normalizeHistoryItem(item) {
  if (!item) return null;

  const movie = item.movie || item;
  const movieId = item.movie_id || movie.id;

  if (!movie || !movieId) return null;

  return {
    ...item,
    movie,
    movie_id: Number(movieId),
    progress_seconds: Number(item.progress_seconds || 0)
  };
}

function MovieCard({
  movie,
  onMoreInfo,
  onAddToList,
  onPlay,
  isSaved,
  canWatchlist = true
}) {
  const posterStyle = movie.poster_url
    ? {
        backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.95), rgba(0,0,0,0.1)), url("${movie.poster_url}")`,
        backgroundSize: "cover",
        backgroundPosition: "center"
      }
    : {};

  return (
    <article className="movie-card">
      <div
        className={`movie-poster ${movie.color || "poster-blue"}`}
        style={posterStyle}
      >
        <span className="poster-brand">EON ORIGINAL</span>

        <div className="poster-content">
          <span className="poster-subtitle">
            {movie.contentType || "ORIGINAL MOVIE"}
          </span>

          <h3>{movie.title || "Untitled"}</h3>

          <span className="poster-genre">
            {movie.genre || "EON ORIGINAL"}
          </span>
        </div>

        <button
          type="button"
          className="poster-info-btn"
          onClick={() => onMoreInfo(movie)}
          aria-label={`More information about ${movie.title || "movie"}`}
        >
          <Info size={19} />
        </button>
      </div>

      <div className="movie-details">
        <h3>{movie.title || "Untitled"}</h3>

        <div className="movie-meta">
          <span>{movie.year || movie.release_year || "New Release"}</span>

          {movie.average_rating > 0 && (
            <span className="rating">
              <Star size={13} fill="currentColor" />
              {Number(movie.average_rating).toFixed(1)}
            </span>
          )}
        </div>

        <p>{movie.genre || "EON Original"}</p>

        {movie.video_url && onPlay && (
          <button
            type="button"
            className="movie-card-play-button"
            onClick={() => onPlay(movie)}
            aria-label={`Play ${movie.title || "movie"}`}
          >
            <Play size={16} fill="currentColor" />
            <span>Watch Now</span>
          </button>
        )}

        {canWatchlist && (
          <button
            type="button"
            className={`watchlist-btn ${isSaved ? "saved" : ""}`}
            onClick={() => onAddToList(movie)}
            disabled={isSaved}
          >
            <Bookmark
              size={16}
              fill={isSaved ? "currentColor" : "none"}
            />
            {isSaved ? "Added to My List" : "Add to My List"}
          </button>
        )}
      </div>
    </article>
  );
}

// ==================================================
// MAIN HOME
// ==================================================

function Home({ user, onLogout }) {
    const isAdmin =
    user?.role?.toLowerCase() === "admin" ||
    user?.is_admin === true;
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [playerMovie, setPlayerMovie] = useState(null);
  // Phase 9 - Movie Subtitles
const [movieSubtitles, setMovieSubtitles] = useState([]);
const [movieSubtitleLoading, setMovieSubtitleLoading] = useState(false);

// Phase 9 - Episode Subtitles
const [episodeSubtitles, setEpisodeSubtitles] = useState([]);
const [episodeSubtitleLoading, setEpisodeSubtitleLoading] = useState(false);

  // Phase 6 Web Series state
  const [selectedSeries, setSelectedSeries] = useState(null);
  const [seriesSeasons, setSeriesSeasons] = useState([]);
  const [seriesEpisodes, setSeriesEpisodes] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [episodeLoading, setEpisodeLoading] = useState(false);
  const [selectedEpisode, setSelectedEpisode] = useState(null);
  const [playerEpisode, setPlayerEpisode] = useState(null);
  const [episodeSavedProgress, setEpisodeSavedProgress] = useState(0);
  const [episodeSaving, setEpisodeSaving] = useState(false);

  const [notice, setNotice] = useState("");
  const [apiError, setApiError] = useState("");

  const [movies, setMovies] = useState([]);
  const [series, setSeries] = useState([]);
  const [activeSeriesSlide, setActiveSeriesSlide] = useState(0);
  const [recommendations, setRecommendations] = useState([]);
  const [trendingMovies, setTrendingMovies] = useState([]);
  const [popularTeluguMovies, setPopularTeluguMovies] = useState([]);
  const [discoverLoading, setDiscoverLoading] = useState(true);
  const [discoverError, setDiscoverError] = useState("");

  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [recommendationLoading, setRecommendationLoading] =
    useState(false);

  const [searchText, setSearchText] = useState("");
  const [selectedYear, setSelectedYear] = useState("");

  const [categories, setCategories] = useState([]);
  const [languages, setLanguages] = useState([]);

  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("");
  // Phase 9 - Global Language
const [globalLanguage, setGlobalLanguage] = useState("");

  // Ratings and reviews
  const [selectedRating, setSelectedRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [ratingsData, setRatingsData] = useState(null);
  const [reviewsData, setReviewsData] = useState([]);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Navigation and My List
  const [activePage, setActivePage] = useState("Home");
  const lastTrackedPageRef = useRef("");

  useEffect(() => {
    const normalizedPage = activePage === "Movies"
      ? "movies"
      : activePage === "Home"
        ? "home"
        : null;

    const pageName = selectedMovie?.id ? "movie_detail" : normalizedPage;
    if (!pageName) return;

    const trackingKey = `${pageName}:${selectedMovie?.id || ""}`;
    if (lastTrackedPageRef.current === trackingKey) return;
    lastTrackedPageRef.current = trackingKey;

    let visitorId = localStorage.getItem("eon_analytics_visitor_id");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("eon_analytics_visitor_id", visitorId);
    }

    trackWebsitePageView({
      visitor_id: visitorId,
      page_name: pageName,
      page_path: window.location.pathname,
      movie_id: selectedMovie?.id || null,
      is_authenticated: Boolean(user?.id),
      user_id: user?.id || null
    }).catch((error) => {
      console.warn("Website analytics tracking failed:", error.message);
    });
  }, [activePage, selectedMovie?.id, user?.id]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [watchlist, setWatchlist] = useState([]);
  const [watchlistLoading, setWatchlistLoading] = useState(false);
  const [watchlistBusy, setWatchlistBusy] = useState(false);

  // Watch History
  const [watchHistory, setWatchHistory] = useState([]);
  const [continueWatching, setContinueWatching] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);

  // Movie player
  const videoRef = useRef(null);
  const lastProgressSaveRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const pendingProgressRef = useRef(null);

  // Episode player
  const episodeVideoRef = useRef(null);
  const episodeSaveInFlightRef = useRef(false);
  const episodePendingProgressRef = useRef(null);
  const episodeLastSaveRef = useRef(0);

  const getAuthToken = () =>
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

const getYouTubeVideoId = (url) => {
  if (!url) return null;

  try {
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname.replace("www.", "");

    if (host === "youtu.be") {
      return parsedUrl.pathname.split("/").filter(Boolean)[0] || null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      if (parsedUrl.pathname === "/watch") {
        return parsedUrl.searchParams.get("v");
      }

      const match = parsedUrl.pathname.match(
        /^\/(embed|shorts|live)\/([^/?]+)/
      );

      return match ? match[2] : null;
    }
  } catch {
    return null;
  }

  return null;
};

  // ==================================================
  // NOTIFICATION UNREAD COUNT
  // ==================================================

  useEffect(() => {
    const fetchUnreadCount = async () => {
      const token = getAuthToken();

      if (!token) {
        setUnreadNotificationCount(0);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/notifications/unread-count`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        if (!response.ok) return;

        const data = await response.json();

        setUnreadNotificationCount(
          Number(data?.unread_count || 0)
        );
      } catch (error) {
        console.error("Unread notification count error:", error);
      }
    };

    fetchUnreadCount();

    const interval = window.setInterval(fetchUnreadCount, 30000);

    return () => window.clearInterval(interval);
  }, []);


  // ==================================================
  // LOAD MOVIES, SERIES AND FILTERS
  // ==================================================

  useEffect(() => {
    let active = true;

    const fetchContent = async () => {
      setLoading(true);
      setApiError("");

      try {
        const results = await Promise.allSettled([
          getMovies(),
          getWebSeries(),
          getMovieFilters()
        ]);

        if (!active) return;

        // Movies
        if (results[0].status === "fulfilled") {
          const movieData = getArrayResponse(results[0].value)
            .map(formatMovie);

          setMovies(movieData);
        } else {
          console.error("Movies API error:", results[0].reason);
          setMovies([]);
          setApiError("Unable to load movies from the server.");
        }

        // Web Series
        if (results[1].status === "fulfilled") {
          setSeries(
            getArrayResponse(results[1].value).map((item) => ({
              ...item,
              year: item.release_year || item.year,
              genre: item.genre || "Web Series",
              contentType: "ORIGINAL SERIES"
            }))
          );
        } else {
          console.error("Series API error:", results[1].reason);
          setSeries([]);
        }

        // Categories and Languages
        if (results[2].status === "fulfilled") {
          const data = results[2].value || {};

          setCategories(
            Array.isArray(data.categories) ? data.categories : []
          );

          setLanguages(
            Array.isArray(data.languages) ? data.languages : []
          );
        } else {
          console.error("Filter options error:", results[2].reason);
        }

      } catch (error) {
        console.error("Content loading error:", error);
        if (active) {
          setApiError("Unable to load content.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchContent();

    return () => {
      active = false;
    };
  }, []);







  // ==================================================
  // TRENDING AND POPULAR TELUGU MOVIES - PHASE 5
  // ==================================================

  const loadDiscoverMovies = async () => {
    setDiscoverLoading(true);
    setDiscoverError("");

    const [trendingResult, teluguResult] = await Promise.allSettled([
      getTrendingMovies(),
      getPopularTeluguMovies()
    ]);

    if (trendingResult.status === "fulfilled") {
      setTrendingMovies(
        getArrayResponse(trendingResult.value).map(formatMovie)
      );
    } else {
      console.error("Trending movies API error:", trendingResult.reason);
      setTrendingMovies([]);
      setDiscoverError("Unable to load one or more discovery sections.");
    }

    if (teluguResult.status === "fulfilled") {
      setPopularTeluguMovies(
        getArrayResponse(teluguResult.value).map(formatMovie)
      );
    } else {
      console.error("Popular Telugu movies API error:", teluguResult.reason);
      setPopularTeluguMovies([]);
      setDiscoverError("Unable to load one or more discovery sections.");
    }

    setDiscoverLoading(false);
  };

  useEffect(() => {
    loadDiscoverMovies();
  }, []);

  // ==================================================
  // RECOMMENDATIONS - PHASE 5
  // ==================================================

  const loadRecommendations = async () => {
    const token = getAuthToken();

    if (!token) {
      setRecommendations([]);
      return;
    }

    setRecommendationLoading(true);

    try {
      const response = await getMovieRecommendations(token, 20);

      setRecommendations(
        getArrayResponse(response).map((movie) => ({
          ...formatMovie(movie),
          recommendation_reason:
            movie.recommendation_reason || "Recommended for you",
          average_rating: Number(movie.average_rating || 0),
          total_ratings: Number(movie.total_ratings || 0)
        }))
      );
    } catch (error) {
      console.error(
        "Recommendations loading error:",
        error.response?.data || error
      );

      setRecommendations([]);
    } finally {
      setRecommendationLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
  }, []);

  // ==================================================
  // MY LIST
  // ==================================================

  const loadWatchlist = async () => {
    const token = getAuthToken();

    if (!token) {
      setWatchlist([]);
      return;
    }

    setWatchlistLoading(true);

    try {
      const response = await getMyWatchlist(token);
      setWatchlist(getArrayResponse(response));
    } catch (error) {
      console.error("Watchlist loading error:", error);
      setNotice(error.response?.data?.detail || "Unable to load My List.");
    } finally {
      setWatchlistLoading(false);
    }
  };

  useEffect(() => {
    loadWatchlist();
  }, []);

  const isMovieSaved = (movieId) =>
    watchlist.some(
      (item) =>
        Number(item.movie_id || item.movie?.id || item.id) ===
        Number(movieId)
    );

  const handleAddToList = async (movie) => {
    const token = getAuthToken();

    if (!token) {
      setNotice("Please login to add movies to My List.");
      return;
    }

    if (!movie?.id) {
      setNotice("Movie ID not found.");
      return;
    }

    if (isMovieSaved(movie.id)) {
      setNotice("This movie is already in My List.");
      return;
    }

    setWatchlistBusy(true);
    setNotice("");

    try {
      await addToWatchlist(movie.id, token);
      await loadWatchlist();
      setNotice("Movie added to My List successfully!");
    } catch (error) {
      console.error("Add watchlist error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to add movie to My List."
      );
    } finally {
      setWatchlistBusy(false);
    }
  };

  const handleRemoveFromList = async (movieId) => {
    const token = getAuthToken();

    if (!token) {
      setNotice("Please login again.");
      return;
    }

    setWatchlistBusy(true);

    try {
      await removeFromWatchlist(movieId, token);

      setWatchlist((current) =>
        current.filter(
          (item) =>
            Number(item.movie_id || item.movie?.id || item.id) !==
            Number(movieId)
        )
      );

      setNotice("Movie removed from My List.");
    } catch (error) {
      console.error("Remove watchlist error:", error);
      setNotice(error.response?.data?.detail || "Unable to remove movie.");
    } finally {
      setWatchlistBusy(false);
    }
  };

  // ==================================================
  // WATCH HISTORY
  // ==================================================

  const loadWatchHistory = async () => {
    const token = getAuthToken();

    if (!token) {
      setWatchHistory([]);
      setContinueWatching([]);
      return;
    }

    setHistoryLoading(true);

    try {
      const [historyResponse, continueResponse] = await Promise.all([
        getWatchHistory(token),
        getContinueWatching(token)
      ]);

      setWatchHistory(
        getArrayResponse(historyResponse)
          .map(normalizeHistoryItem)
          .filter(Boolean)
      );

      setContinueWatching(
        getArrayResponse(continueResponse)
          .map(normalizeHistoryItem)
          .filter(Boolean)
      );
    } catch (error) {
      console.error("Watch History loading error:", error);
      setNotice(
        error.response?.data?.detail || "Unable to load Watch History."
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadWatchHistory();
  }, []);

  // ==================================================
  // NAVIGATION
  // ==================================================

  const handleNavigate = (section) => {
  setActivePage(section);
  setNotice("");

  if (section === "My List") {
    loadWatchlist();
    return;
  }

  if (
    section === "Notifications" ||
    section === "Admin Dashboard" ||
    section === "Profile"
  ) {
    return;
  }

  if (section === "Home") {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }


if (
  section === "Notifications" ||
  section === "Admin Dashboard" ||
  section === "Web Series Manager" ||
  section === "Episode Manager" ||
  section === "Profile"
) {
  return;
}

  const sectionIds = {
    Movies: "movies",
    "Web Series": "series",
    Reels: "continue-watching",
    "Continue Watching": "continue-watching",
    "Watch History": "watch-history",
    Search: "search",
    "Recommended For You": "recommendations",
    "Trending Movies": "trending-movies",
    "Popular Telugu Movies": "popular-telugu"
  };

  const id = sectionIds[section];

  if (id) {
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({
        behavior: "smooth"
      });
    }, 0);
  }
};

  // ==================================================
  // SEARCH AND FILTERS
  // ==================================================

  const handleSearch = async (event) => {
    event?.preventDefault();

    setSearchLoading(true);
    setApiError("");
    setNotice("");

    try {
      const response = await searchMovies(
        searchText.trim(),
        selectedYear
      );

      const results = getArrayResponse(response).filter(
        (movie) => movie && typeof movie === "object"
      );

      setMovies(results.map(formatMovie));

      if (!results.length) {
        setNotice("No movies found. Try another title or year.");
      }
    } catch (error) {
      console.error("Search error:", error);
      setApiError(
        error.response?.data?.detail ||
          "Unable to search movies. Please try again."
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const handleResetSearch = async () => {
    setSearchText("");
    setSelectedYear("");
    setSelectedCategory("");
    setSelectedLanguage("");
    setNotice("");
    setApiError("");
    setSearchLoading(true);

    try {
      const response = await getMovies();
      setMovies(getArrayResponse(response).map(formatMovie));
    } catch (error) {
      console.error("Reset movies error:", error);
      setApiError("Unable to reload movies.");
    } finally {
      setSearchLoading(false);
    }
  };

  const handleFilter = async () => {
    setLoading(true);
    setApiError("");
    setNotice("");

    try {
      const response = await filterMovies(
        selectedCategory,
        selectedLanguage
      );

      const results = getArrayResponse(response);
      setMovies(results.map(formatMovie));

      if (!results.length) {
        setNotice("No movies found for the selected filters.");
      }
    } catch (error) {
      console.error("Filter error:", error);
      setApiError("Unable to filter movies. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getCategoryName = (categoryId) => {
    const category = categories.find(
      (item) => String(item.id) === String(categoryId)
    );

    return category?.name || "EON Original";
  };
  const getLanguageName = (languageId) => {
  const language = languages.find(
    (item) => String(item.id) === String(languageId)
  );

  return language?.name || "Unknown";
};


  // Phase 9 - Global Web Series Language Filter
  const filteredSeries = series.filter((item) =>
    !globalLanguage ||
    Number(item.language_id) === Number(globalLanguage)
  );
  useEffect(() => {
  if (filteredSeries.length <= 1) {
    setActiveSeriesSlide(0);
    return;
  }

  const timer = window.setInterval(() => {
    setActiveSeriesSlide((current) =>
      (current + 1) % filteredSeries.length
    );
  }, 5000);

  return () => window.clearInterval(timer);
}, [filteredSeries.length, globalLanguage]);
const featuredSeries =
  filteredSeries[activeSeriesSlide] || filteredSeries[0];




  // ==================================================
  // RATINGS AND REVIEWS
  // ==================================================

  const loadMovieFeedback = async (movieId) => {
    try {
      const [ratings, reviews] = await Promise.all([
        getMovieRatings(movieId),
        getMovieReviews(movieId)
      ]);

      setRatingsData(ratings);
      setReviewsData(Array.isArray(reviews?.reviews) ? reviews.reviews : []);
    } catch (error) {
      console.error("Feedback loading error:", error);
      setRatingsData(null);
      setReviewsData([]);
    }
  };

  const handleMoreInfo = async (movie) => {
    if (!movie || typeof movie !== "object") {
      setNotice("Invalid movie information.");
      return;
    }

    setSelectedMovie(movie);
    setNotice("");
    setRatingsData(null);
    setReviewsData([]);
    setSelectedRating(5);
    setReviewText("");

    if (!movie.id) return;

    setDetailLoading(true);

    try {
      const response = await getMovieDetails(movie.id);
      const details = response || {};

      setSelectedMovie((current) => {
        if (!current || current.id !== movie.id) return current;

        return {
          ...current,
          ...details,
          year: details.release_year ?? current.year ?? "N/A",
          contentType: "ORIGINAL MOVIE"
        };
      });

      await loadMovieFeedback(movie.id);
    } catch (error) {
      console.error("Movie details error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to load movie details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitRating = async () => {
    const token = getAuthToken();

    if (!token || !selectedMovie?.id) {
      setNotice("Please login again.");
      return;
    }

    setRatingSubmitting(true);

    try {
      await submitMovieRating(
        selectedMovie.id,
        selectedRating,
        token
      );

      setNotice("Rating submitted successfully!");
      await loadMovieFeedback(selectedMovie.id);
      await loadRecommendations();
    } catch (error) {
      console.error("Rating submission error:", error);
      setNotice(error.response?.data?.detail || "Unable to submit rating.");
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleSubmitReview = async () => {
    const token = getAuthToken();

    if (!token || !selectedMovie?.id) {
      setNotice("Please login again.");
      return;
    }

    if (reviewText.trim().length < 3) {
      setNotice("Review must contain at least 3 characters.");
      return;
    }

    setReviewSubmitting(true);

    try {
      await submitMovieReview(
        selectedMovie.id,
        reviewText.trim(),
        token
      );

      setReviewText("");
      setNotice("Review submitted successfully!");
      await loadMovieFeedback(selectedMovie.id);
    } catch (error) {
      console.error("Review submission error:", error);
      setNotice(error.response?.data?.detail || "Unable to submit review.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // ==================================================
  // MOVIE VIDEO PLAYER AND RESUME PLAYBACK
  // ==================================================

  const getSavedPosition = (movieId) => {
    const entry = watchHistory.find(
      (item) => Number(item.movie_id) === Number(movieId)
    );

    return Number(entry?.progress_seconds || 0);
  };

  const handlePlay = (movie) => {
    if (!movie?.id) {
      setNotice("Movie ID not found.");
      return;
    }

    if (!movie.video_url) {
      setNotice("Video URL is not available for this movie.");
      return;
    }

    lastProgressSaveRef.current = getSavedPosition(movie.id);
    pendingProgressRef.current = null;

    setPlayerMovie(movie);
    setNotice("");
    loadMovieSubtitles(movie.id);
  };
  const loadEpisodeSubtitles = async (episodeId) => {
  setEpisodeSubtitleLoading(true);
  setEpisodeSubtitles([]);

  try {
    const data = await getSubtitles("episode", episodeId);
    setEpisodeSubtitles(Array.isArray(data) ? data : []);
  } catch (error) {
    console.error("Episode subtitles loading error:", error);
    setEpisodeSubtitles([]);
  } finally {
    setEpisodeSubtitleLoading(false);
  }
};
  const loadMovieSubtitles = async (movieId) => {
  setMovieSubtitleLoading(true);
  setMovieSubtitles([]);

  try {
    const data = await getSubtitles("movie", movieId);
    setMovieSubtitles(Array.isArray(data) ? data : []);
  } catch (error) {
    console.error("Movie subtitles loading error:", error);
    setMovieSubtitles([]);
  } finally {
    setMovieSubtitleLoading(false);
  }
};

  const saveCurrentProgress = async (seconds) => {
    const token = getAuthToken();

    if (!token || !playerMovie?.id) return;

    const currentTime = Math.floor(Number(seconds) || 0);

    if (currentTime <= 0) return;

    pendingProgressRef.current = currentTime;

    if (saveInFlightRef.current) return;

    saveInFlightRef.current = true;

    try {
      while (pendingProgressRef.current !== null) {
        const position = pendingProgressRef.current;
        pendingProgressRef.current = null;

        await saveWatchProgress(
          playerMovie.id,
          position,
          token
        );

        lastProgressSaveRef.current = position;

        const updatedEntry = normalizeHistoryItem({
          ...playerMovie,
          progress_seconds: position
        });

        setWatchHistory((current) => {
          const exists = current.some(
            (item) => Number(item.movie_id) === Number(playerMovie.id)
          );

          return exists
            ? current.map((item) =>
                Number(item.movie_id) === Number(playerMovie.id)
                  ? updatedEntry
                  : item
              )
            : [updatedEntry, ...current];
        });

        setContinueWatching((current) => {
          const exists = current.some(
            (item) => Number(item.movie_id) === Number(playerMovie.id)
          );

          return exists
            ? current.map((item) =>
                Number(item.movie_id) === Number(playerMovie.id)
                  ? updatedEntry
                  : item
              )
            : [updatedEntry, ...current];
        });
      }
    } catch (error) {
      pendingProgressRef.current = null;
      console.error("Saving progress failed:", error);
    } finally {
      saveInFlightRef.current = false;
    }
  };

  const handleVideoLoaded = () => {
    const video = videoRef.current;

    if (!video || !playerMovie) return;

    const savedPosition = getSavedPosition(playerMovie.id);

    if (
      savedPosition > 0 &&
      Number.isFinite(video.duration) &&
      savedPosition < video.duration - 5
    ) {
      video.currentTime = savedPosition;
    }
  };

  const handleVideoTimeUpdate = () => {
    const video = videoRef.current;

    if (!video || !playerMovie) return;

    const currentTime = Math.floor(video.currentTime);

    if (currentTime - lastProgressSaveRef.current >= 10) {
      saveCurrentProgress(currentTime);
    }
  };

  const handleVideoPause = () => {
    const video = videoRef.current;

    if (!video || !playerMovie) return;

    const currentTime = Math.floor(video.currentTime);

    if (currentTime > 0) {
      saveCurrentProgress(currentTime);
    }
  };

  const closePlayer = async () => {
    const video = videoRef.current;

    if (video && playerMovie) {
      const currentTime = Math.floor(video.currentTime);

      if (currentTime > 0) {
        await saveCurrentProgress(currentTime);
      }

      if (!video.paused) {
        video.pause();
      }
    }

    setPlayerMovie(null);
    pendingProgressRef.current = null;
  };

  // ==================================================
  // PHASE 6 - WEB SERIES DETAILS
  // ==================================================

  const handleSeriesMoreInfo = async (item) => {
    if (!item?.id) {
      setNotice("Web Series ID not found.");
      return;
    }

    setSelectedSeries({
      ...item,
      contentType: "ORIGINAL SERIES"
    });

    setSeriesSeasons([]);
    setSeriesEpisodes([]);
    setSelectedSeason(1);
    setSelectedEpisode(null);
    setSeriesLoading(true);
    setNotice("");

    try {
      const [detailsResponse, seasonsResponse] = await Promise.all([
        getWebSeriesDetails(item.id),
        getWebSeriesSeasons(item.id)
      ]);

      const details = detailsResponse || {};
      const seasons = getArrayResponse(seasonsResponse);

      setSelectedSeries((current) => ({
        ...current,
        ...details,
        contentType: "ORIGINAL SERIES"
      }));

      setSeriesSeasons(seasons);

      if (seasons.length > 0) {
        const firstSeason = Number(seasons[0].season_number || 1);
        setSelectedSeason(firstSeason);

        const episodesResponse = await getWebSeriesEpisodes(
          item.id,
          firstSeason
        );

        setSeriesEpisodes(getArrayResponse(episodesResponse));
      }
    } catch (error) {
      console.error("Web Series details error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to load Web Series details."
      );
    } finally {
      setSeriesLoading(false);
    }
  };

  // ==================================================
  // PHASE 6 - LOAD SEASON EPISODES
  // ==================================================

  const handleSeasonChange = async (seasonNumber) => {
    if (!selectedSeries?.id) return;

    setSelectedSeason(Number(seasonNumber));
    setSeriesEpisodes([]);
    setSelectedEpisode(null);
    setEpisodeLoading(true);

    try {
      const response = await getWebSeriesEpisodes(
        selectedSeries.id,
        Number(seasonNumber)
      );

      setSeriesEpisodes(getArrayResponse(response));
    } catch (error) {
      console.error("Season episodes error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to load episodes for this season."
      );
    } finally {
      setEpisodeLoading(false);
    }
  };

  // ==================================================
  // PHASE 6 - EPISODE DETAILS AND PROGRESS
  // ==================================================

  const handleEpisodeDetails = async (episode) => {
    if (!episode?.id) {
      setNotice("Episode ID not found.");
      return;
    }

    setEpisodeLoading(true);
    setSelectedEpisode(null);

    try {
      const [detailsResponse, progressResponse] = await Promise.all([
        getEpisodeDetails(episode.id),
        getEpisodeProgress(episode.id, getAuthToken())
      ]);

      const details = detailsResponse || {};
      const progress = progressResponse || {};

      setSelectedEpisode({
        ...episode,
        ...details
      });

      setEpisodeSavedProgress(
        Number(progress.progress_seconds || 0)
      );
    } catch (error) {
      console.error("Episode details error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to load episode details."
      );
    } finally {
      setEpisodeLoading(false);
    }
  };

  // ==================================================
  // PHASE 6 - SAVE EPISODE PROGRESS
  // ==================================================

  const saveCurrentEpisodeProgress = async (seconds) => {
    const token = getAuthToken();

    if (!token || !playerEpisode?.id) return;

    const currentTime = Math.floor(Number(seconds) || 0);

    if (currentTime <= 0) return;

    episodePendingProgressRef.current = currentTime;

    if (episodeSaveInFlightRef.current) return;

    episodeSaveInFlightRef.current = true;
    setEpisodeSaving(true);

    try {
      while (episodePendingProgressRef.current !== null) {
        const position = episodePendingProgressRef.current;
        episodePendingProgressRef.current = null;

        await saveEpisodeProgress(
          playerEpisode.id,
          position,
          token
        );

        episodeLastSaveRef.current = position;
        setEpisodeSavedProgress(position);
      }
    } catch (error) {
      episodePendingProgressRef.current = null;
      console.error("Episode progress save error:", error);
    } finally {
      episodeSaveInFlightRef.current = false;
      setEpisodeSaving(false);
    }
  };

  // ==================================================
  // PHASE 6 - PLAY EPISODE
  // ==================================================

  const handlePlayEpisode = async (episode) => {
    if (!episode?.id) {
      setNotice("Episode ID not found.");
      return;
    }

    setEpisodeLoading(true);

    try {
      const [detailsResponse, progressResponse] = await Promise.all([
        getEpisodeDetails(episode.id),
        getEpisodeProgress(episode.id, getAuthToken())
      ]);

      const details = detailsResponse || {};
      const progress = progressResponse || {};

      const fullEpisode = {
        ...episode,
        ...details
      };

      setSelectedEpisode(fullEpisode);

      const savedPosition = Number(progress.progress_seconds || 0);

      setEpisodeSavedProgress(savedPosition);
      episodeLastSaveRef.current = savedPosition;
      episodePendingProgressRef.current = null;

      setPlayerEpisode(fullEpisode);
      loadEpisodeSubtitles(episode.id);
    } catch (error) {
      console.error("Play episode error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to open this episode."
      );
    } finally {
      setEpisodeLoading(false);
    }
  };

  const handleEpisodeVideoLoaded = () => {
    const video = episodeVideoRef.current;

    if (!video || !playerEpisode) return;

    const savedPosition = episodeSavedProgress;

    if (
      savedPosition > 0 &&
      Number.isFinite(video.duration) &&
      savedPosition < video.duration - 5
    ) {
      video.currentTime = savedPosition;
    }
  };

  const handleEpisodeTimeUpdate = () => {
    const video = episodeVideoRef.current;

    if (!video || !playerEpisode) return;

    const currentTime = Math.floor(video.currentTime);

    if (currentTime - episodeLastSaveRef.current >= 10) {
      saveCurrentEpisodeProgress(currentTime);
    }
  };

  const handleEpisodePause = () => {
    const video = episodeVideoRef.current;

    if (!video || !playerEpisode) return;

    const currentTime = Math.floor(video.currentTime);

    if (currentTime > 0) {
      saveCurrentEpisodeProgress(currentTime);
    }
  };

  const closeEpisodePlayer = async () => {
    const video = episodeVideoRef.current;

    if (video && playerEpisode) {
      const currentTime = Math.floor(video.currentTime);

      if (currentTime > 0) {
        await saveCurrentEpisodeProgress(currentTime);
      }

      if (!video.paused) {
        video.pause();
      }
    }

    setPlayerEpisode(null);
    episodePendingProgressRef.current = null;
  };

  const closeSeriesDetails = () => {
    setSelectedSeries(null);
    setSeriesSeasons([]);
    setSeriesEpisodes([]);
    setSelectedEpisode(null);
  };

  // ==================================================
  // DELETE WATCH HISTORY
  // ==================================================

  const handleDeleteHistory = async (movieId) => {
    const token = getAuthToken();

    if (!token) {
      setNotice("Please login again.");
      return;
    }

    setHistoryBusy(true);

    try {
      await deleteWatchHistory(movieId, token);

      setWatchHistory((current) =>
        current.filter(
          (item) => Number(item.movie_id) !== Number(movieId)
        )
      );

      setContinueWatching((current) =>
        current.filter(
          (item) => Number(item.movie_id) !== Number(movieId)
        )
      );

      setNotice("Movie removed from Watch History.");
    } catch (error) {
      console.error("Delete history error:", error);
      setNotice(
        error.response?.data?.detail ||
          "Unable to delete watch history."
      );
    } finally {
      setHistoryBusy(false);
    }
  };

  const closeDetails = () => {
    setSelectedMovie(null);
    setDetailLoading(false);
    setRatingsData(null);
    setReviewsData([]);
  };
  const youtubeVideoId = getYouTubeVideoId(playerMovie?.video_url);

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <div className="ott-home">
      <Navbar
  user={user}
  onLogout={onLogout}
  onNavigate={handleNavigate}
  activePage={activePage}
  unreadNotificationCount={unreadNotificationCount}
  languages={languages}
  globalLanguage={globalLanguage}
  onLanguageChange={setGlobalLanguage}
/>

<main>
  {activePage === "Episode Manager" ? (
  user?.role?.toLowerCase() === "admin" ? (
    <AdminEpisodes
      onBack={() => handleNavigate("Web Series Manager")}
    />
  ) : (
    <section className="content-section">
      <h2>Access Denied</h2>
      <p>Admin access is required to manage episodes.</p>
    </section>
  )
) : activePage === "Web Series Manager" ? (

  user?.role?.toLowerCase() === "admin" ? (
    <AdminWebSeries
  onBack={() => handleNavigate("Admin Dashboard")}
  onManageEpisodes={() => handleNavigate("Episode Manager")}
/>


  ) : (
    <section className="content-section">
      <h2>Access Denied</h2>
      <p>Admin access is required to manage Web Series.</p>
    </section>
  )
) : activePage === "Admin Dashboard" ? (

    user?.role?.toLowerCase() === "admin" ? (
      <AdminDashboard />
    ) : (
      <section className="content-section">
        <h2>Access Denied</h2>
        <p>Admin access is required to view this page.</p>
      </section>
    )
  ) : activePage === "Photos" ? (
    <Photos user={user} />
  ) : activePage === "Music" ? (
    <Music token={getAuthToken()} />
  
  ) : activePage === "Short Videos" ? (
    <ShortVideos
      user={user}
      token={getAuthToken()}
      globalLanguage={globalLanguage}
    />
  ) : activePage === "Reels" ? (
    <Reels
      user={user}
      token={getAuthToken()}
      globalLanguage={globalLanguage}
    />
  ) : activePage === "Notifications" ? (
    <Notifications />
  ) : activePage === "My List" ? (


          <section className="content-section my-list-page">
            <div className="section-heading">
              <div>
                <span className="section-label">
                  YOUR PERSONAL COLLECTION
                </span>
                <h2>My List</h2>
              </div>

              <span className="section-count">
                {watchlist.length} Saved Movies
              </span>
            </div>

            {watchlistLoading ? (
              <p>Loading your saved movies...</p>
            ) : watchlist.length === 0 ? (
              <div className="empty-watchlist">
                <Bookmark size={48} />
                <h3>Your List is Empty</h3>
                <p>
                  Save your favourite movies and watch them anytime.
                </p>

                <button
                  className="play-button"
                  onClick={() => handleNavigate("Movies")}
                >
                  Explore Movies
                </button>
              </div>
            ) : (
              <div className="movie-grid">
                {watchlist.map((entry) => {
                  const movie = entry.movie || entry;
                  const movieId = entry.movie_id || movie.id;

                  return (
                    <article
                      className="movie-card"
                      key={entry.watchlist_id || entry.id || movieId}
                    >
                      <div
                        className="movie-poster poster-blue"
                        style={
                          movie.poster_url
                            ? {
                                backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.95), rgba(0,0,0,0.1)), url("${movie.poster_url}")`,
                                backgroundSize: "cover",
                                backgroundPosition: "center"
                              }
                            : {}
                        }
                      >
                        <span className="poster-brand">EON ORIGINAL</span>
                        <div className="poster-content">
                          <span className="poster-subtitle">SAVED MOVIE</span>
                          <h3>{movie.title || "Untitled"}</h3>
                        </div>
                      </div>

                      <div className="movie-details">
                        <h3>{movie.title || "Untitled"}</h3>

                        <div className="movie-meta">
                          <span>{movie.release_year || "New Release"}</span>
                        </div>

                        <button
                          type="button"
                          className="watchlist-btn remove"
                          disabled={watchlistBusy}
                          onClick={() => handleRemoveFromList(movieId)}
                        >
                          <X size={16} />
                          Remove from My List
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* HERO */}

            <section className="hero-banner" id="home">
              <div className="hero-new-year-backgrounds" aria-hidden="true">
                <div className="hero-new-year-background hero-new-year-background-one" />
                <div className="hero-new-year-background hero-new-year-background-two" />
                <div className="hero-new-year-background hero-new-year-background-three" />
              </div>
              <div className="hero-overlay">
                <div className="hero-content">
                  <span className="hero-tag">
                    <Star size={14} fill="currentColor" />
                    EON ORIGINAL
                  </span>

                  <p className="hero-category">
                    ORIGINAL MOVIE • 2026
                  </p>

                  <h1>
                    BEYOND THE
                    <br />
                    UNKNOWN
                  </h1>

                  <div className="hero-meta">
                    <span>2026</span>
                    <span>2h 15m</span>
                    <span>Action • Adventure • Sci-Fi</span>
                    <span className="hero-rating">
                      <Star size={14} fill="currentColor" />
                      9.2
                    </span>
                  </div>

                  <p className="hero-description">
                    Enter a world beyond imagination. One unexpected
                    discovery will change the future of humanity forever.
                  </p>

                  <div className="hero-buttons">
                    <button
                      className="play-button"
                      onClick={() =>
                        setNotice(
                          "Add a published movie with a video URL to play it here."
                        )
                      }
                    >
                      <Play size={19} fill="currentColor" />
                      Play Now
                    </button>

                    <button
                      className="info-button"
                      onClick={() =>
                        handleMoreInfo({
                          title: "Beyond the Unknown",
                          genre: "Action • Adventure • Sci-Fi",
                          rating: "9.2",
                          description:
                            "An epic science-fiction adventure.",
                          year: "2026",
                          contentType: "ORIGINAL MOVIE"
                        })
                      }
                    >
                      <Info size={19} />
                      More Info
                    </button>
                  </div>
                </div>
              </div>
            </section>
            {isAdmin && (
  <button
    type="button"
    className={`nav-link ${
      activePage === "Web Series Manager" ? "active" : ""
    }`}
    onClick={() => handleNavigation("Web Series Manager")}
  >
    <Tv
      className="nav-item-icon"
      size={19}
      strokeWidth={2.2}
    />
    <span className="nav-item-text">
      Web Series Manager
    </span>
  </button>
)}

            {/* NOTICES */}

            {notice && (
              <div className="home-notice">
                <span>{notice}</span>
                <button onClick={() => setNotice("")}>
                  <X size={16} />
                </button>
              </div>
            )}

            {apiError && (
              <div className="home-notice">
                <span>{apiError}</span>
                <button onClick={() => setApiError("")}>
                  <X size={16} />
                </button>
              </div>
            )}

            {/* TRENDING MOVIES */}

            <section className="content-section" id="trending-movies">
              <div className="section-heading">
                <div>
                  <span className="section-label">WHAT'S HOT RIGHT NOW</span>
                  <h2>Trending Movies</h2>
                </div>
                <span className="section-count">
                  {trendingMovies.length} Titles
                </span>
              </div>

              {discoverLoading ? (
                <p>Loading trending movies...</p>
              ) : trendingMovies.length === 0 ? (
                <p>No trending movies available right now.</p>
              ) : (
                <div className="movie-grid">
                  {trendingMovies.map((movie) => (
                    <MovieCard
                      key={`trending-${movie.id}`}
                      movie={{
                        ...movie,
                        genre: getCategoryName(movie.category_id)
                      }}
                      onMoreInfo={handleMoreInfo}
                      onAddToList={handleAddToList}
                      isSaved={isMovieSaved(movie.id)}
                      onPlay={handlePlay}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* POPULAR TELUGU MOVIES */}

            <section className="content-section" id="popular-telugu">
              <div className="section-heading">
                <div>
                  <span className="section-label">TELUGU COLLECTION</span>
                  <h2>Popular Telugu Movies</h2>
                </div>
                <span className="section-count">
                  {popularTeluguMovies.length} Titles
                </span>
              </div>

              {discoverLoading ? (
                <p>Loading popular Telugu movies...</p>
              ) : popularTeluguMovies.length === 0 ? (
                <p>No popular Telugu movies available right now.</p>
              ) : (
                <div className="movie-grid">
                  {popularTeluguMovies.map((movie) => (
                    <MovieCard
                      key={`telugu-${movie.id}`}
                      movie={{
                        ...movie,
                        genre: getCategoryName(movie.category_id)
                      }}
                      onMoreInfo={handleMoreInfo}
                      onAddToList={handleAddToList}
                      isSaved={isMovieSaved(movie.id)}
                      onPlay={handlePlay}
                    />
                  ))}
                </div>
              )}
            </section>

            {discoverError && (
              <div className="home-notice">
                <span>{discoverError}</span>
                <button
                  type="button"
                  onClick={loadDiscoverMovies}
                  disabled={discoverLoading}
                >
                  Retry
                </button>
              </div>
            )}

            {/* RECOMMENDATIONS */}

            <section
              className="content-section recommendations-section"
              id="recommendations"
            >
              <div className="section-heading">
                <div>
                  <span className="section-label">
                    <Sparkles size={14} />
                    PERSONALIZED FOR YOU
                  </span>
                  <h2>Recommended For You</h2>
                </div>

                <button
                  type="button"
                  className="info-button"
                  onClick={loadRecommendations}
                  disabled={recommendationLoading}
                >
                  <RefreshCw size={15} />
                  {recommendationLoading ? "Loading..." : "Refresh"}
                </button>
              </div>

              {recommendationLoading ? (
                <p>Finding movies you may enjoy...</p>
              ) : recommendations.length === 0 ? (
                <div className="empty-watchlist">
                  <Sparkles size={40} />
                  <h3>No recommendations available yet</h3>
                  <p>
                    Watch or rate some movies to help us personalize
                    your recommendations.
                  </p>
                </div>
              ) : (
                <div className="movie-grid">
                  {recommendations.map((movie) => (
                    <div key={movie.id}>
                      <MovieCard
                        movie={{
                          ...movie,
                          genre: getCategoryName(movie.category_id)
                        }}
                        onMoreInfo={handleMoreInfo}
                        onAddToList={handleAddToList}
                        isSaved={isMovieSaved(movie.id)}
                      onPlay={handlePlay}
                      />

                      <div className="recommendation-reason">
                        <Sparkles size={13} />
                        <span>{movie.recommendation_reason}</span>

                        {movie.average_rating > 0 && (
                          <span>
                            <Star size={12} fill="currentColor" />
                            {movie.average_rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* SEARCH */}

            <section className="content-section" id="search">
              <div className="section-heading">
                <div>
                  <span className="section-label">FIND YOUR NEXT WATCH</span>
                  <h2>Search Movies</h2>
                </div>
              </div>

              <form className="movie-search" onSubmit={handleSearch}>
                <div className="search-input">
                  <Search size={18} />
                  <input
                    type="text"
                    placeholder="Search movies by title..."
                    value={searchText}
                    onChange={(event) =>
                      setSearchText(event.target.value)
                    }
                  />
                </div>

                <select
                  value={selectedYear}
                  onChange={(event) =>
                    setSelectedYear(event.target.value)
                  }
                >
                  <option value="">All Years</option>
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024</option>
                </select>

                <button type="submit" disabled={searchLoading}>
                  <Search size={16} />
                  {searchLoading ? "Searching..." : "Search"}
                </button>

                <button
                  type="button"
                  onClick={handleResetSearch}
                  disabled={searchLoading}
                >
                  Reset
                </button>
              </form>
            </section>

            {/* ALL MOVIES */}

            <section className="content-section" id="movies">
              <div className="section-heading">
                <div>
                  <span className="section-label">DISCOVER</span>
                  <h2>All Movies</h2>
                </div>

                <span className="section-count">
                  {movies.length} Titles
                </span>
              </div>

              <div className="movie-filters">
                <select
                  value={selectedCategory}
                  onChange={(event) =>
                    setSelectedCategory(event.target.value)
                  }
                >
                  <option value="">All Genres</option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedLanguage}
                  onChange={(event) =>
                    setSelectedLanguage(event.target.value)
                  }
                >
                  <option value="">All Languages</option>

                  {languages.map((language) => (
                    <option key={language.id} value={language.id}>
                      {language.name}
                    </option>
                  ))}
                </select>

                <button onClick={handleFilter} disabled={loading}>
                  Apply Filters
                </button>
              </div>

              {loading || searchLoading ? (
                <p>Loading movies...</p>
              ) : movies.length === 0 ? (
                <p>No published movies available yet.</p>
              ) : (
                <div className="movie-grid">
                  {movies.map((movie) => (
                    <MovieCard
                      key={movie.id}
                      movie={{
                        ...movie,
                        genre: getCategoryName(movie.category_id)
                      }}
                      onMoreInfo={handleMoreInfo}
                      onAddToList={handleAddToList}
                      isSaved={isMovieSaved(movie.id)}
                      onPlay={handlePlay}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* WEB SERIES - PHASE 6 */}

            <section className="content-section" id="series">
              <div className="section-heading">
                <div>
                  <span className="section-label">EXPLORE</span>
                  <h2>Popular Web Series</h2>
                </div>

                <span className="section-count">
                  {filteredSeries.length} Titles
                </span>
              </div>
              {!loading && featuredSeries && (
  <div className="web-series-carousel">
    <button
      type="button"
      className="series-slide-arrow prev"
      aria-label="Previous series"
      onClick={() =>
        setActiveSeriesSlide((current) =>
          (current - 1 + filteredSeries.length) % filteredSeries.length
        )
      }
    >
      ‹
    </button>

    <button
      type="button"
      className="series-slide-feature"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(5,5,12,.96), rgba(5,5,12,.55), rgba(5,5,12,.12)), url("${featuredSeries.poster_url || ""}")`
      }}
      onClick={() => handleSeriesMoreInfo(featuredSeries)}
    >
      <div className="series-slide-copy">
        <span className="section-label">EON ORIGINAL SERIES</span>
        <h2>{featuredSeries.title}</h2>
        <p>{featuredSeries.description || "Discover this exciting web series."}</p>
        <span className="series-slide-cta">Explore Series →</span>
      </div>
    </button>

    <button
      type="button"
      className="series-slide-arrow next"
      aria-label="Next series"
      onClick={() =>
        setActiveSeriesSlide((current) =>
          (current + 1) % filteredSeries.length
        )
      }
    >
      ›
    </button>

    <div className="series-slide-dots">
      {filteredSeries.map((item, index) => (
        <button
          key={item.id}
          type="button"
          aria-label={`Show ${item.title}`}
          className={index === activeSeriesSlide ? "active" : ""}
          onClick={() => setActiveSeriesSlide(index)}
        />
      ))}
    </div>
  </div>
)}

              {loading ? (
                <p>Loading web series...</p>
               ) : filteredSeries.length === 0 ? (
                <p>No published web series available yet.</p>
              ) : (
                <div className="movie-grid">
                  {filteredSeries.map((item) => (
                    <MovieCard
                      key={item.id}
                      movie={item}
                      onMoreInfo={handleSeriesMoreInfo}
                      canWatchlist={false}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* CONTINUE WATCHING - MOVIES */}

            <section
              className="content-section"
              id="continue-watching"
            >
              <div className="section-heading">
                <div>
                  <span className="section-label">
                    PICK UP WHERE YOU LEFT
                  </span>
                  <h2>Continue Watching</h2>
                </div>

                <span className="section-count">
                  {continueWatching.length} Titles
                </span>
              </div>

              {historyLoading ? (
                <p>Loading Continue Watching...</p>
              ) : continueWatching.length === 0 ? (
                <p>
                  No watch progress yet. Play a movie to see it here.
                </p>
              ) : (
                <div className="watching-grid">
                  {continueWatching.map((entry) => {
                    const movie = entry.movie;
                    const seconds = entry.progress_seconds;

                    return (
                      <article
                        className="watching-card"
                        key={entry.movie_id}
                      >
                        <button
                          type="button"
                          className="watching-poster poster-blue"
                          style={
                            movie.poster_url
                              ? {
                                  backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.1)), url("${movie.poster_url}")`,
                                  backgroundSize: "cover",
                                  backgroundPosition: "center"
                                }
                              : {}
                          }
                          onClick={() => handlePlay(movie)}
                          aria-label={`Resume ${movie.title}`}
                        >
                          <PlayCircle size={43} />
                        </button>

                        <div className="watching-details">
                          <h3>{movie.title || "Untitled"}</h3>
                          <p>Last watched at {formatTime(seconds)}</p>

                          <div className="watching-meta">
                            <span>
                              <Clock size={12} />
                              {formatTime(seconds)} watched
                            </span>

                            <button
                              type="button"
                              disabled={historyBusy}
                              onClick={() =>
                                handleDeleteHistory(entry.movie_id)
                              }
                              title="Remove from Watch History"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>

                          <button
                            type="button"
                            className="play-button"
                            onClick={() => handlePlay(movie)}
                          >
                            <Play size={15} fill="currentColor" />
                            Resume Watching
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* WATCH HISTORY */}

            <section className="content-section" id="watch-history">
              <div className="section-heading">
                <div>
                  <span className="section-label">YOUR ACTIVITY</span>
                  <h2>Watch History</h2>
                </div>

                <span className="section-count">
                  {watchHistory.length} Movies
                </span>
              </div>

              {historyLoading ? (
                <p>Loading Watch History...</p>
              ) : watchHistory.length === 0 ? (
                <p>Your watch history is empty.</p>
              ) : (
                <div className="watching-grid">
                  {watchHistory.map((entry) => {
                    const movie = entry.movie;

                    return (
                      <article
                        className="watching-card"
                        key={entry.movie_id}
                      >
                        <div className="watching-details">
                          <h3>{movie.title || "Untitled"}</h3>

                          <p>
                            Watched: {formatTime(entry.progress_seconds)}
                          </p>

                          <div className="watching-meta">
                            <button
                              type="button"
                              className="play-button"
                              onClick={() => handlePlay(movie)}
                            >
                              <Play size={15} fill="currentColor" />
                              Resume
                            </button>

                            <button
                              type="button"
                              disabled={historyBusy}
                              onClick={() =>
                                handleDeleteHistory(entry.movie_id)
                              }
                            >
                              <Trash2 size={15} />
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* NEW YEAR 2027 CELEBRATION */}
            <section className="new-year-celebration" aria-label="Happy New Year 2027 celebration">
              <div className="new-year-backgrounds" aria-hidden="true">
                <div className="new-year-background new-year-background-one" />
                <div className="new-year-background new-year-background-two" />
                <div className="new-year-background new-year-background-three" />
              </div>
              <div className="new-year-celebration-content">
                <span className="new-year-kicker">ECHOES OF THE NET WISHES YOU</span>
                <h2>HAPPY NEW YEAR <span>2027</span></h2>
                <p>One World. Infinite Stories. A year full of new beginnings.</p>
              </div>
              <div className="new-year-marquee" aria-label="Happy New Year 2027">
                <div className="new-year-marquee-track" aria-hidden="true">
                  <span>✦ HAPPY NEW YEAR 2027 ✦ WISHING YOU JOY, SUCCESS &amp; HAPPINESS ✦&nbsp;</span>
                  <span>✦ HAPPY NEW YEAR 2027 ✦ WISHING YOU JOY, SUCCESS &amp; HAPPINESS ✦&nbsp;</span>
                </div>
              </div>
            </section>

            {/* FOOTER */}

            <footer className="ott-footer">
              <h2>
                ECHOES <span>OF THE NET</span>
              </h2>

              <p>One World. Infinite Stories.</p>
              <p>© 2026 Echoes Of The Net. All rights reserved.</p>
            </footer>
          </>
        )}
      </main>

{/* MOVIE VIDEO PLAYER */}

{playerMovie && (
  <div
    className="movie-modal-backdrop"
    onClick={closePlayer}
  >
    <div
      className="movie-modal video-player-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        className="modal-close"
        onClick={closePlayer}
        aria-label="Close video player"
      >
        <X size={22} />
      </button>

      <h2>{playerMovie.title}</h2>

      {youtubeVideoId ? (
        <iframe
          key={youtubeVideoId}
          src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&playsinline=1&rel=0`}
          title={playerMovie.title || "Movie Player"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          style={{
            width: "100%",
            height: "65vh",
            minHeight: "300px",
            background: "#000",
            border: "none",
            borderRadius: "10px"
          }}
        />
      ) : (
        <video
          ref={videoRef}
          key={playerMovie.video_url}
          src={
            playerMovie.video_url?.startsWith("http")
              ? playerMovie.video_url
              : `${SERVER_URL}${playerMovie.video_url}`
          }
          controls
          autoPlay
           muted
          playsInline
          style={{
            width: "100%",
            maxHeight: "65vh",
            background: "#000",
            borderRadius: "10px"
          }}
          onLoadedMetadata={handleVideoLoaded}
          onTimeUpdate={handleVideoTimeUpdate}
          onPause={handleVideoPause}
          onError={() => {
            setNotice(
              "Unable to play this video. Please check the video URL or uploaded file."
            );
          }}
        >
          {movieSubtitles.map((subtitle, index) => (
            <track
              key={subtitle.id || index}
              kind="subtitles"
              src={subtitle.file_url || subtitle.subtitle_url}
              srcLang={subtitle.language_code || "en"}
              label={subtitle.language_name || "Subtitles"}
              default={index === 0}
            />
          ))}

          Your browser does not support HTML video.
        </video>
      )}

      <p>
        {youtubeVideoId
          ? "Playing through YouTube. Playback progress tracking is not available for embedded YouTube videos."
          : "Your playback position is saved automatically while watching. Pause or close the player to save your latest position."}
      </p>
    </div>
  </div>
)}





      {/* PHASE 6 - EPISODE VIDEO PLAYER */}

      {playerEpisode && (
        <div
          className="movie-modal-backdrop"
          onClick={closeEpisodePlayer}
        >
          <div
            className="movie-modal video-player-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={closeEpisodePlayer}
              aria-label="Close episode player"
            >
              <X size={22} />
            </button>

            <span className="section-label">EON ORIGINAL SERIES</span>
            <h2>{playerEpisode.title}</h2>

            {playerEpisode.video_url ? (
              <video
             ref={episodeVideoRef}
src={
  playerEpisode.video_url?.startsWith("http")
    ? playerEpisode.video_url
    : `${SERVER_URL}${playerEpisode.video_url}`
}
            crossOrigin="anonymous"

               controls
                autoPlay
                playsInline
                style={{
                  width: "100%",
                  maxHeight: "65vh",
                  background: "#000",
                  borderRadius: "10px"
                }}
                onLoadedMetadata={handleEpisodeVideoLoaded}
                onTimeUpdate={handleEpisodeTimeUpdate}
                onPause={handleEpisodePause}
              >
                Your browser does not support HTML video.
              </video>
            ) : (
              <div className="empty-watchlist">
                <PlayCircle size={48} />
                <h3>Episode Video Not Available</h3>
                <p>
                  This episode does not have a video URL yet.
                  Add a valid video URL to the episode in the database
                  to enable playback.
                </p>
              </div>
            )}

            <p>
              Saved progress: {formatTime(episodeSavedProgress)}
            </p>

            {episodeSaving && <p>Saving episode progress...</p>}
          </div>
        </div>
      )}

      {/* MOVIE DETAILS */}

      {selectedMovie && (
        <div
          className="movie-modal-backdrop"
          onClick={closeDetails}
        >
          <div
            className="movie-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={closeDetails}
              aria-label="Close movie details"
            >
              <X size={22} />
            </button>

            {selectedMovie.poster_url && (
              <div
                className="modal-poster"
                style={{
                  backgroundImage: `linear-gradient(to top, #111 0%, transparent 100%), url("${selectedMovie.poster_url}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center"
                }}
              />
            )}

            <span className="section-label">EON CONTENT</span>
            <h2>{selectedMovie.title || "Untitled"}</h2>

            <p className="modal-meta">
              ORIGINAL MOVIE •{" "}
              {selectedMovie.release_year ||
                selectedMovie.year ||
                "Year not available"}
            </p>

            {detailLoading ? (
              <p>Loading movie details...</p>
            ) : (
              <>
                <p className="modal-description">
                  {selectedMovie.description || "No description available."}
                </p>

                <p>
                  <strong>Release Year:</strong>{" "}
                  {selectedMovie.release_year || selectedMovie.year || "N/A"}
                </p>

                <p>
                  <strong>Genre:</strong>{" "}
                  {getCategoryName(selectedMovie.category_id)}
                </p>

                <p>
                  <strong>Language:</strong>{" "}
                  {getLanguageName(selectedMovie.language_id)}
                </p>

                <p>
                  <strong>Movie ID:</strong> {selectedMovie.id || "N/A"}
                </p>
              </>
            )}

            {selectedMovie.id && (
              <div className="movie-feedback">
                <h3>Movie Ratings & Reviews</h3>

                <div className="rating-summary">
                  <Star size={20} fill="currentColor" />

                  <strong>
                    {ratingsData?.average_rating != null
                      ? Number(ratingsData.average_rating).toFixed(1)
                      : "0.0"}
                  </strong>

                  <span>
                    ({ratingsData?.total_ratings || 0} ratings)
                  </span>
                </div>

                <h4>Rate this Movie</h4>

                <div className="star-selector">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => setSelectedRating(star)}
                      aria-label={`Rate ${star} stars`}
                      style={{
                        color:
                          star <= selectedRating ? "#f5b50a" : "#777",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer"
                      }}
                    >
                      <Star
                        size={28}
                        fill={
                          star <= selectedRating
                            ? "currentColor"
                            : "none"
                        }
                      />
                    </button>
                  ))}
                </div>

                <button
                  className="play-button"
                  onClick={handleSubmitRating}
                  disabled={ratingSubmitting}
                >
                  {ratingSubmitting ? "Submitting..." : "Submit Rating"}
                </button>

                <h4>Write a Review</h4>

                <textarea
                  value={reviewText}
                  onChange={(event) => setReviewText(event.target.value)}
                  placeholder="Share your thoughts about this movie..."
                  maxLength={2000}
                  rows={4}
                />

                <button
                  className="play-button"
                  onClick={handleSubmitReview}
                  disabled={reviewSubmitting}
                >
                  {reviewSubmitting ? "Submitting..." : "Submit Review"}
                </button>

                <h4>Customer Reviews</h4>

                {reviewsData.length === 0 ? (
                  <p>No reviews yet. Be the first to review!</p>
                ) : (
                  reviewsData.map((review) => (
                    <div className="movie-review" key={review.id}>
                      <strong>User #{review.user_id}</strong>
                      <p>{review.review_text}</p>

                      {review.created_at && (
                        <small>
                          {new Date(review.created_at).toLocaleDateString()}
                        </small>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {selectedMovie.id && <ContentFeedback contentType="movie" contentId={selectedMovie.id} token={localStorage.getItem("access_token") || localStorage.getItem("token")} />}

            {notice && <p className="error-message">{notice}</p>}

            {selectedMovie.video_url && (
              <button
                className="play-button"
                onClick={() => {
                  const movieToPlay = selectedMovie;
                  closeDetails();
                  handlePlay(movieToPlay);
                }}
              >
                <Play size={17} fill="currentColor" />
                Play Now
              </button>
            )}
          </div>
        </div>
      )}

      {/* PHASE 6 - WEB SERIES DETAILS */}

      {selectedSeries && (
        <div
          className="movie-modal-backdrop"
          onClick={closeSeriesDetails}
        >
          <div
            className="movie-modal series-details-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={closeSeriesDetails}
              aria-label="Close series details"
            >
              <X size={22} />
            </button>

            {selectedSeries.poster_url && (
              <div
                className="modal-poster"
                style={{
                  backgroundImage: `linear-gradient(to top, #111 0%, transparent 100%), url("${selectedSeries.poster_url}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center"
                }}
              />
            )}

            <span className="section-label">EON ORIGINAL SERIES</span>
            <h2>{selectedSeries.title || "Untitled Series"}</h2>

            {seriesLoading ? (
              <p>Loading series details...</p>
            ) : (
              <>
                <p className="modal-description">
                  {selectedSeries.description || "No description available."}
                </p>
                {/* Official Web Series Website */}
{selectedSeries.website_url && (
  <div className="series-external-links">
    <a
      href={selectedSeries.website_url}
      target="_blank"
      rel="noopener noreferrer"
      className="info-button"
    >
      Visit Official Website
    </a>
  </div>
)}

{/* Direct Web Series Video Player */}
{selectedSeries.video_url && (
  <div className="series-direct-player">
    <h3>Watch Full Series</h3>

    {getYouTubeEmbedUrl(selectedSeries.video_url) ? (
      <iframe
        className="series-video-player"
        src={getYouTubeEmbedUrl(selectedSeries.video_url)}
        title={`${selectedSeries.title} video`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    ) : (
      <video
      controls
     autoPlay
     muted
     playsInline
     preload="metadata"
     className="series-video-player"
>

        <source src={selectedSeries.video_url} />
        Your browser does not support this video.
      </video>
    )}
  </div>
)}

                <p>
                  <strong>Release Year:</strong>{" "}
                  {selectedSeries.release_year ||
                    selectedSeries.year ||
                    "N/A"}
                </p>

                <p>
                  <strong>Total Episodes:</strong>{" "}
                  {selectedSeries.total_episodes ??
                    seriesSeasons.reduce(
                      (total, season) =>
                        total + Number(season.episode_count || 0),
                      0
                    )}
                </p>

                <div className="series-season-list">
                  <h3>Seasons</h3>

                  {seriesSeasons.length === 0 ? (
                    <p>No seasons available.</p>
                  ) : (
                    <div className="season-buttons">
                      {seriesSeasons.map((season) => (
                        <button
                          type="button"
                          key={season.season_number}
                          className={
                            Number(selectedSeason) ===
                            Number(season.season_number)
                              ? "play-button"
                              : "info-button"
                          }
                          onClick={() =>
                            handleSeasonChange(season.season_number)
                          }
                        >
                          Season {season.season_number}
                          {" "}({season.episode_count} Episodes)
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="series-episode-list">
                  <h3>
                    Season {selectedSeason} Episodes
                  </h3>

                  {episodeLoading ? (
                    <p>Loading episodes...</p>
                  ) : seriesEpisodes.length === 0 ? (
                    <p>No episodes available in this season.</p>
                  ) : (
                    <div className="episode-list">
                      {seriesEpisodes.map((episode) => (
                        <article
                          className="movie-review episode-card"
                          key={episode.id}
                        >
                          <div>
                            <strong>
                              Episode {episode.episode_number}:{" "}
                              {episode.title}
                            </strong>

                            <p>
                              {episode.description ||
                                "No episode description available."}
                            </p>

                            <small>
                              Duration:{" "}
                              {formatTime(episode.duration_seconds || 0)}
                            </small>
                          </div>

                          <div className="episode-actions">
                            <button
                              type="button"
                              className="info-button"
                              onClick={() =>
                                handleEpisodeDetails(episode)
                              }
                            >
                              <Info size={15} />
                              Details
                            </button>

                            <button
                              type="button"
                              className="play-button"
                              onClick={() =>
                                handlePlayEpisode(episode)
                              }
                            >
                              <Play size={15} fill="currentColor" />
                              Play
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {selectedEpisode && (
                  <div className="episode-detail-panel">
                    <h3>{selectedEpisode.title}</h3>

                    <p>
                      {selectedEpisode.description ||
                        "No episode description available."}
                    </p>

                    <p>
                      <strong>Episode:</strong>{" "}
                      {selectedEpisode.episode_number}
                    </p>

                    <p>
                      <strong>Duration:</strong>{" "}
                      {formatTime(selectedEpisode.duration_seconds || 0)}
                    </p>

                    <p>
                      <strong>Saved Progress:</strong>{" "}
                      {formatTime(episodeSavedProgress)}
                    </p>

                    {!selectedEpisode.video_url && (
                      <p>
                        Video URL is not available for this episode yet.
                      </p>
                    )}

                    <button
                      type="button"
                      className="play-button"
                      onClick={() =>
                        handlePlayEpisode(selectedEpisode)
                      }
                      disabled={episodeLoading}
                    >
                      <Play size={15} fill="currentColor" />
                      {episodeLoading ? "Loading..." : "Play Episode"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Home;
