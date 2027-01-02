
import axios from "axios";
import { API_BASE_URL } from "../config";



const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json"
  }
});

// ==============================
// AUTHORIZATION HELPER
// ==============================

export const trackWebsitePageView = async (payload) => {
  const response = await api.post("/analytics/track", payload);
  return response.data;
};

export const getAdminUsersOverview = async (token) => {
  const response = await api.get("/admin/users/overview", authConfig(token));
  return response.data;
};

export const getWebsiteVisitors = async (days, token) => {
  const response = await api.get("/admin/analytics/visitors", {
    params: { days },
    ...authConfig(token)
  });
  return response.data;
};

export const getWebsiteAnalytics = async (days, token) => {
  const response = await api.get("/admin/analytics/overview", {
    params: { days },
    ...authConfig(token)
  });
  return response.data;
};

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
// PHASE 14 - CREATE FULL-LENGTH MOVIE
// ==============================

export const createMovie = async (movieData, token) => {
  const response = await api.post(
    "/movies/",
    movieData,
    authConfig(token)
  );

  return response.data;
};

// ==============================
// PHASE 14 - DELETE MOVIE (ADMIN)
// ==============================

export const deleteMovie = async (movieId, token) => {
  const response = await api.delete(
    `/movies/${movieId}`,
    authConfig(token)
  );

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



// ========================================
// PHASE 7 - NOTIFICATIONS
// ========================================

// Get all notifications
export const getNotifications = async (token) => {
  const response = await api.get(
    "/notifications/",
    authConfig(token)
  );
  return response.data;
};

// Get unread notification count
export const getUnreadNotificationCount = async (token) => {
  const response = await api.get(
    "/notifications/unread-count",
    authConfig(token)
  );
  return response.data;
};

// Mark notification as read
export const markNotificationAsRead = async (
  notificationId,
  token
) => {
  const response = await api.patch(
    `/notifications/${notificationId}/read`,
    {},
    authConfig(token)
  );
  return response.data;
};

// Mark all notifications as read
export const markAllNotificationsAsRead = async (token) => {
  const response = await api.patch(
    "/notifications/read-all",
    {},
    authConfig(token)
  );
  return response.data;
};

// Delete notification
export const deleteNotification = async (
  notificationId,
  token
) => {
  const response = await api.delete(
    `/notifications/${notificationId}`,
    authConfig(token)
  );
  return response.data;
};
// ========================================
// PHASE 7 - REELS API
// ========================================

// Get all reels
export const getReels = async () => {
  const response = await api.get("/reels/");
  return response.data;
};

// Create a new reel
export const createReel = async (reelData, token) => {
  const response = await api.post(
    "/reels/",
    reelData,
    authConfig(token)
  );
  return response.data;
};
// Update an existing reel
export const updateReel = async (reelId, reelData, token) => {
  const response = await api.put(
    `/reels/${reelId}`,
    reelData,
    authConfig(token)
  );

  return response.data;
};

// Delete an existing reel
export const deleteReel = async (reelId, token) => {
  const response = await api.delete(
    `/reels/${reelId}`,
    authConfig(token)
  );

  return response.data;
};

// Like / Unlike a reel
export const toggleReelLike = async (reelId, token) => {
  const response = await api.post(
    `/reels/${reelId}/like`,
    {},
    authConfig(token)
  );
  return response.data;
};

// Get reel comments
export const getReelComments = async (reelId) => {
  const response = await api.get(
    `/reels/${reelId}/comments`
  );
  return response.data;
};

// Add a comment
export const addReelComment = async (
  reelId,
  commentText,
  token
) => {
  const response = await api.post(
    `/reels/${reelId}/comments`,
    { comment_text: commentText },
    authConfig(token)
  );
  return response.data;
};

// Share a reel
export const shareReel = async (reelId, token) => {
  const response = await api.post(
    `/reels/${reelId}/share`,
    {},
    authConfig(token)
  );
  return response.data;
};

// Count reel view
export const countReelView = async (reelId) => {
  const response = await api.post(
    `/reels/${reelId}/view`
  );
  return response.data;
};

// ========================================
// PHASE 11 - VIDEO STORAGE UPLOAD APIs
// ========================================

// Upload Movie Video (Admin only)
export const uploadMovieVideo = async (
  movieId,
  formData,
  token,
  onUploadProgress
) => {
  const response = await api.post(
    `/movies/${movieId}/upload`,
    formData,
    {
      headers: {
        ...authConfig(token).headers,
        "Content-Type": "multipart/form-data"
      },
      onUploadProgress
    }
  );

  return response.data;
};

// Upload Episode Video (Admin only)
export const uploadEpisodeVideo = async (
  episodeId,
  formData,
  token,
  onUploadProgress
) => {
  const response = await api.post(
    `/episodes/${episodeId}/upload`,
    formData,
    {
      headers: {
        ...authConfig(token).headers,
        "Content-Type": "multipart/form-data"
      },
      onUploadProgress
    }
  );

  return response.data;
};

// Upload Reel Video
export const uploadReelVideo = async (
  formData,
  token,
  onUploadProgress
) => {
  const response = await api.post(
    "/reels/upload",
    formData,
    {
      headers: {
        ...authConfig(token).headers,
        "Content-Type": "multipart/form-data"
      },
      onUploadProgress
    }
  );

  return response.data;
};
// Replace an existing Reel video
export const replaceReelVideo = async (
  reelId,
  formData,
  token,
  onUploadProgress
) => {
  const response = await api.put(
    `/reels/${reelId}/upload`,
    formData,
    {
      headers: {
        ...authConfig(token).headers,
        "Content-Type": "multipart/form-data",
      },
      onUploadProgress,
    }
  );

  return response.data;
};

// ========================================
// PHASE 8 - SHORT VIDEOS API
// ========================================

// Get all short videos
export const getShortVideos = async () => {
  const response = await api.get("/short-videos/");
  return response.data;
};

// Create a short video
export const createShortVideo = async (videoData, token) => {
  const response = await api.post(
    "/short-videos/",
    videoData,
    authConfig(token)
  );
  return response.data;
};
// Automatically import YouTube video with title and thumbnail
export const importYouTubeShortVideo = async (videoData, token) => {
  const response = await api.post(
    "/short-videos/import-youtube",
    videoData,
    authConfig(token)
  );

  return response.data;
};

// Count short video views
export const countShortVideoView = async (videoId) => {
  const response = await api.post(
    `/short-videos/${videoId}/view`
  );
  return response.data;
};

// ========================================
// PHASE 8 - UPLOAD SHORT VIDEO FILE
// ========================================

export const uploadShortVideo = async (formData, token) => {
  const response = await api.post(
    "/short-videos/upload",
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data"
      }
    }
  );

  return response.data;
};

// Delete a short video
export const deleteShortVideo = async (videoId, token) => {
  const response = await api.delete(
    `/short-videos/${videoId}`,
    authConfig(token)
  );

  return response.data;
};




export const addPhotoFromUrl = async (imageUrl, token) => {
  const response = await api.post(
    "/photos/from-url",
    { image_url: imageUrl },
    authConfig(token)
  );

  return response.data;
};

export const generateGeminiPhoto = async (prompt, token) => {
  const response = await api.post(
    "/photos/generate-ai",
    { prompt },
    authConfig(token)
  );

  return response.data;
};
// Get all published photos.
export const getPhotos = async (token = null) => {
  const response = await api.get(
    "/photos/",
    token ? authConfig(token) : {}
  );

  return response.data;
};

// Get photos uploaded by the logged-in user.
export const getMyPhotos = async (token) => {
  const response = await api.get(
    "/photos/mine",
    authConfig(token)
  );

  return response.data;
};

// Admin: Get photos uploaded by all users.
export const getAllPhotosAdmin = async (token) => {
  const response = await api.get(
    "/photos/users/all",
    authConfig(token)
  );

  return response.data;
};

// Upload a photo
export const uploadPhoto = async (formData, token) => {
  const response = await api.post(
    "/photos/upload",
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return response.data;
};

// Update photo details
export const updatePhoto = async (photoId, formData, token) => {
  const response = await api.put(
    `/photos/${photoId}`,
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return response.data;
};

// Replace uploaded image
export const replacePhotoImage = async (
  photoId,
  formData,
  token
) => {
  const response = await api.put(
    `/photos/${photoId}/image`,
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return response.data;
};

// Admin: Publish or unpublish a photo
export const publishPhoto = async (
  photoId,
  isPublished,
  token
) => {
  const formData = new FormData();
  formData.append("is_published", String(isPublished));

  const response = await api.patch(
    `/photos/${photoId}/publish`,
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return response.data;
};

// Delete own photo or any photo as admin
export const deletePhoto = async (photoId, token) => {
  const response = await api.delete(
    `/photos/${photoId}`,
    authConfig(token)
  );
  return response.data;
};

// Photo albums
export const getPhotoAlbums = async (token) => {
  const response = await api.get(
    "/photo-albums/",
    authConfig(token)
  );
  return response.data;
};




// ========================================
// PHASE 8 - MUSIC API
// ========================================

export const getMusic = async (
  languageId = "",
  musicType = "",
  category = ""
) => {
  const response = await api.get("/music/", {
    params: {
      language_id: languageId || undefined,
      music_type: musicType || undefined,
      category: category || undefined,
    },
  });

  return response.data;
};

// Upload music file

export const uploadMusic = async (formData, token) => {
  const response = await api.post(
    "/music/upload",
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": undefined,
      },
    }
  );

  return response.data;
};


// Add music using direct audio URL
export const addMusicByUrl = async (musicData, token) => {
  const response = await api.post(
    "/music/add-url",
    musicData,
    {
      ...authConfig(token),
      headers: {
        ...authConfig(token).headers,
        "Content-Type": "application/json",
      },
    }
  );

  return response.data;
};

export const searchJamendoCatalog = async (
  query,
  limit = 10,
  languageCode = ""
) => {
  const response = await api.get("/music/catalog/search", {
    params: {
      q: query,
      limit,
      ...(languageCode ? { language_code: languageCode } : {}),
    },
  });

  return response.data;
};
// Delete music
export const deleteMusic = async (musicId, token) => {
  const response = await api.delete(
    `/music/${musicId}`,
    authConfig(token)
  );

  return response.data;
};


 // ==============================
// LANGUAGES API - PHASE 9
// ==============================

export const getLanguages = async () => {
  const response = await api.get("/languages/");
  return response.data;
};

// ==============================
// SUBTITLES API - PHASE 9
// ==============================

export const getSubtitles = async (contentType, contentId) => {
  const response = await api.get("/subtitles/", {
    params: {
      content_type: contentType,
      content_id: contentId,
    },
  });

  return response.data;
};
// ========================================
// PHASE 10 - ADMIN DASHBOARD API
// ========================================

export const getAdminDashboard = async (token) => {
  const response = await api.get(
    "/admin/dashboard",
    authConfig(token)
  );

  return response.data;
};

// ========================================
// PHASE 13 - AUTOMATIC MOVIE SYNC API
// ========================================

export const getMovieSyncSettings = async (token) => {
  const response = await api.get(
    "/admin/movie-sync/settings",
    authConfig(token)
  );

  return response.data;
};

export const updateMovieSyncSettings = async (settings, token) => {
  const response = await api.put(
    "/admin/movie-sync/settings",
    settings,
    authConfig(token)
  );

  return response.data;
};

export const runMovieSync = async (token) => {
  const response = await api.post(
    "/admin/movie-sync/run",
    {},
    authConfig(token)
  );

  return response.data;
};

// ========================================
// PHASE 11.2 - ADMIN WEB SERIES MANAGEMENT
// ========================================

export const getAdminWebSeries = async (token) => {
  const response = await api.get(
    "/admin/web-series",
    authConfig(token)
  );
  return response.data;
};

export const getAdminWebSeriesDetails = async (seriesId, token) => {
  const response = await api.get(
    `/admin/web-series/${seriesId}`,
    authConfig(token)
  );
  return response.data;
};

export const createAdminWebSeries = async (data, token) => {
  const response = await api.post(
    "/admin/web-series",
    data,
    authConfig(token)
  );
  return response.data;
};

export const updateAdminWebSeries = async (seriesId, data, token) => {
  const response = await api.put(
    `/admin/web-series/${seriesId}`,
    data,
    authConfig(token)
  );
  return response.data;
};

export const deleteAdminWebSeries = async (seriesId, token) => {
  const response = await api.delete(
    `/admin/web-series/${seriesId}`,
    authConfig(token)
  );
  return response.data;
};

export const uploadAdminWebSeriesPoster = async (
  seriesId,
  file,
  token
) => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post(
    `/admin/web-series/${seriesId}/poster`,
    formData,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data",
      },
    }
  );

  return response.data;
};
// ========================================
// PHASE 11.2 - ADMIN EPISODE MANAGEMENT
// ========================================

export const getAdminSeriesEpisodes = async (seriesId, token) => {
  const response = await api.get(
    `/admin/web-series/${seriesId}/episodes`,
    authConfig(token)
  );
  return response.data;
};

export const createAdminEpisode = async (data, token) => {
  const response = await api.post(
    "/admin/episodes",
    data,
    authConfig(token)
  );
  return response.data;
};

export const updateAdminEpisode = async (episodeId, data, token) => {
  const response = await api.put(
    `/admin/episodes/${episodeId}`,
    data,
    authConfig(token)
  );
  return response.data;
};

export const deleteAdminEpisode = async (episodeId, token) => {
  const response = await api.delete(
    `/admin/episodes/${episodeId}`,
    authConfig(token)
  );
  return response.data;
};

// ==============================
// DEFAULT EXPORT
// ==============================

export default api;


// ========================================
// SHARED REVIEWS AND COMMENTS
// ========================================
export const getContentFeedback = async (contentType, contentId) => {
  const response = await api.get("/feedback/", {
    params: { content_type: contentType, content_id: contentId }
  });
  return response.data;
};

export const createContentFeedback = async (payload, token) => {
  const response = await api.post("/feedback/", payload, authConfig(token));
  return response.data;
};

export const updateContentFeedback = async (feedbackId, payload, token) => {
  const response = await api.put(`/feedback/${feedbackId}`, payload, authConfig(token));
  return response.data;
};

export const deleteContentFeedback = async (feedbackId, token) => {
  const response = await api.delete(`/feedback/${feedbackId}`, authConfig(token));
  return response.data;
};

export const getAllContentFeedbackAdmin = async (token, contentType = "") => {
  const response = await api.get("/feedback/admin/all", {
    params: contentType ? { content_type: contentType } : {},
    ...authConfig(token)
  });
  return response.data;
};
