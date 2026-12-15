
import axios from "axios";

const API_BASE_URL = "http://127.0.0.1:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Get all published movies
export const getMovies = async () => {
  const response = await api.get("/movies/");
  return response.data;
};

// Get movie details
export const getMovieDetails = async (movieId) => {
  const response = await api.get(`/movies/${movieId}`);
  return response.data;
};

// Get all published web series
export const getWebSeries = async () => {
  const response = await api.get("/web-series/");
  return response.data;
};


export const searchMovies = async (title = "", year = "") => {
  const params = {};

  if (title.trim()) {
    params.title = title.trim();
  }

  if (year && !Number.isNaN(Number(year))) {
    params.year = Number(year);
  }

  const response = await api.get("/movies/search", {
    params
  });

  return response.data;
};

// Get available languages and categories
export const getMovieFilters = async () => {
  const response = await api.get("/movie-filters/");
  return response.data;
};

// Filter movies
export const filterMovies = async (categoryId = "", languageId = "") => {
  const response = await api.get("/movies/filter/", {
    params: {
      category_id: categoryId || undefined,
      language_id: languageId || undefined
    }
  });

  return response.data;
};


export default api;
