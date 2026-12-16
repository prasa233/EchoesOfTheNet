
import axios from "axios";

const API_BASE_URL = "http://127.0.0.1:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json"
  }
});

// ==============================
// AUTHORIZATION HELPER
// ==============================

const authConfig = (token) => ({
  headers: {
    Authorization: `Bearer ${token}`
  }
});

// ==============================
// MOVIES
// ==============================

export const getMovies = async () => {
  const response = await api.get("/movies/");
  return response.data;
};

export const getMovieDetails = async (movieId) => {
  const response = await api.get(`/movies/${movieId}`);
  return response.data;
};
// ==============================
// PHASE 5 - TRENDING MOVIES
// ==============================

export const getTrendingMovies = async () => {
  const response = await api.get("/movies/trending");
  return response.data;
};

// ==============================
// PHASE 5 - POPULAR TELUGU MOVIES
// ==============================

export const getPopularTeluguMovies = async () => {
  const response = await api.get("/movies/popular-telugu");
  return response.data;
};

// ==============================
// WEB SERIES
// ==============================

export const getWebSeries = async () => {
  const response = await api.get("/web-series/");
  return response.data;
};

// ==============================
// SEARCH
// ==============================

export const searchMovies = async (title = "", year = "") => {
  const response = await api.get("/movies/search", {
    params: {
      title,
      year: year || undefined
    }
  });

  return response.data;
};

// ==============================
// FILTER OPTIONS
// ==============================

export const getMovieFilters = async () => {
  const response = await api.get("/movie-filters/");
  return response.data;
};

// ==============================
// FILTER MOVIES
// ==============================

export const filterMovies = async (
  categoryId = "",
  languageId = ""
) => {
  const response = await api.get("/movies/filter/", {
    params: {
      category_id: categoryId || undefined,
      language_id: languageId || undefined
    }
  });

  return response.data;
};

// ==============================
// MOVIE RATINGS
// ==============================

export const submitMovieRating = async (movieId, rating, token) => {
  const response = await api.post(
    `/movies/${movieId}/rating`,
    { rating },
    authConfig(token)
  );

  return response.data;
};

export const getMovieRatings = async (movieId) => {
  const response = await api.get(`/movies/${movieId}/ratings`);
  return response.data;
};

// ==============================
// MOVIE REVIEWS
// ==============================

export const submitMovieReview = async (
  movieId,
  reviewText,
  token
) => {
  const response = await api.post(
    `/movies/${movieId}/review`,
    { review_text: reviewText },
    authConfig(token)
  );

  return response.data;
};

export const getMovieReviews = async (movieId) => {
  const response = await api.get(`/movies/${movieId}/reviews`);
  return response.data;
};

// ==============================
// WATCHLIST / MY LIST
// ==============================

// Add movie to My List
export const addToWatchlist = async (movieId, token) => {
  const response = await api.post(
    `/watchlist/${movieId}`,
    {},
    authConfig(token)
  );

  return response.data;
};

// Get user's My List
export const getMyWatchlist = async (token) => {
  const response = await api.get(
    "/watchlist/",
    authConfig(token)
  );

  return response.data;
};

// Remove movie from My List
export const removeFromWatchlist = async (movieId, token) => {
  const response = await api.delete(
    `/watchlist/${movieId}`,
    authConfig(token)
  );

  return response.data;
};
// ========================================
// WATCH HISTORY
// ========================================

// Save or update movie progress
export const saveWatchProgress = async (
  movieId,
  progressSeconds,
  token
) =>
  (
    await api.post(
      "/watch-history/",
      {
        movie_id: movieId,
        progress_seconds: progressSeconds
      },
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    )
  ).data;


// Get complete watch history
export const getWatchHistory = async (token) =>
  (
    await api.get("/watch-history/", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  ).data;


// Get Continue Watching movies
export const getContinueWatching = async (token) =>
  (
    await api.get("/watch-history/continue-watching", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  ).data;


// Delete watch history
export const deleteWatchHistory = async (
  movieId,
  token
) =>
  (
    await api.delete(`/watch-history/${movieId}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  ).data;

export const getMovieRecommendations = async (token, limit = 20) =>
  (
    await api.get("/recommendations/movies/", {
      params: { limit },
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  ).data;

// ========================================
// PHASE 6 - WEB SERIES DETAILS
// ========================================

export const getWebSeriesDetails = async (seriesId) => {
  const response = await api.get(`/web-series/${seriesId}`);
  return response.data;
};

// ========================================
// PHASE 6 - WEB SERIES SEASONS
// ========================================

export const getWebSeriesSeasons = async (seriesId) => {
  const response = await api.get(
    `/web-series/${seriesId}/seasons`
  );
  return response.data;
};

// ========================================
// PHASE 6 - SEASON EPISODES
// ========================================

export const getWebSeriesEpisodes = async (
  seriesId,
  seasonNumber = ""
) => {
  const response = await api.get(
    `/web-series/${seriesId}/episodes`,
    {
      params: {
        season_number: seasonNumber || undefined
      }
    }
  );

  return response.data;
};

// ========================================
// PHASE 6 - EPISODE DETAILS
// ========================================

export const getEpisodeDetails = async (episodeId) => {
  const response = await api.get(`/episodes/${episodeId}`);
  return response.data;
};

// ========================================
// PHASE 6 - SAVE EPISODE PROGRESS
// ========================================

export const saveEpisodeProgress = async (
  episodeId,
  progressSeconds,
  token
) => {
  const response = await api.post(
    `/episodes/${episodeId}/progress`,
    {
      episode_id: Number(episodeId),
      progress_seconds: Math.floor(Number(progressSeconds))
    },
    authConfig(token)
  );

  return response.data;
};

// ========================================
// PHASE 6 - GET EPISODE PROGRESS
// ========================================

export const getEpisodeProgress = async (
  episodeId,
  token
) => {
  const response = await api.get(
    `/episodes/${episodeId}/progress`,
    authConfig(token)
  );

  return response.data;
};


// ==============================
// DEFAULT EXPORT
// ==============================

export default api;
