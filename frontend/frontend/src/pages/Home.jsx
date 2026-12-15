

import { useEffect, useState } from "react";

import {
  Play,
  Info,
  Star,
  Clock,
  PlayCircle,
  X,
  Search
} from "lucide-react";

import Navbar from "../components/Navbar";

import {
  getMovies,
  getWebSeries,
  getMovieDetails,
  searchMovies,
  getMovieFilters,
  filterMovies
} from "../services/api";

import "./Home.css";

// Continue Watching sample data
const watching = [
  {
    id: 10,
    title: "Dark Horizon",
    progress: 65,
    duration: "42 min left",
    color: "poster-blue"
  },
  {
    id: 11,
    title: "The Silent Code",
    progress: 35,
    duration: "28 min left",
    color: "poster-purple"
  },
  {
    id: 12,
    title: "Wild Escape",
    progress: 80,
    duration: "15 min left",
    color: "poster-green"
  }
];

// Convert API responses into arrays
function getArrayResponse(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.movies)) return data.movies;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

// Format movie data received from backend
function formatMovie(movie) {
  return {
    ...movie,
    year: movie.release_year || movie.year,
    genre: movie.genre || "EON Original",
    contentType: "ORIGINAL MOVIE"
  };
}

// Movie and Series Card
function MovieCard({ movie, onMoreInfo }) {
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

          {movie.rating && (
            <span className="rating">
              <Star size={13} fill="currentColor" />
              {movie.rating}
            </span>
          )}
        </div>

        <p>{movie.genre || "EON Original"}</p>
      </div>
    </article>
  );
}

// Main Home Component
function Home({ user, onLogout }) {
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [notice, setNotice] = useState("");

  const [movies, setMovies] = useState([]);
  const [series, setSeries] = useState([]);

  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const [apiError, setApiError] = useState("");

  const [searchText, setSearchText] = useState("");
  const [selectedYear, setSelectedYear] = useState("");

  const [categories, setCategories] = useState([]);
  const [languages, setLanguages] = useState([]);

  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("");

  // Load movies, series and filter options
  useEffect(() => {
    let active = true;

    const fetchContent = async () => {
      setLoading(true);
      setApiError("");

      const results = await Promise.allSettled([
        getMovies(),
        getWebSeries(),
        getMovieFilters()
      ]);

      if (!active) return;

      // Movies
      if (results[0].status === "fulfilled") {
        const movieData = getArrayResponse(results[0].value);
        setMovies(movieData.map(formatMovie));
      } else {
        console.error("Movies API error:", results[0].reason);
        setApiError("Unable to load movies from the server.");
      }

      // Web Series
      if (results[1].status === "fulfilled") {
        const seriesData = getArrayResponse(results[1].value);

        setSeries(
          seriesData.map((item) => ({
            ...item,
            year: item.release_year || item.year,
            genre: item.genre || "Web Series",
            contentType: "ORIGINAL SERIES"
          }))
        );
      } else {
        console.error("Web Series API error:", results[1].reason);
      }

      // Genre and Language options
      if (results[2].status === "fulfilled") {
        const filterData = results[2].value || {};

        setCategories(
          Array.isArray(filterData.categories)
            ? filterData.categories
            : []
        );

        setLanguages(
          Array.isArray(filterData.languages)
            ? filterData.languages
            : []
        );
      } else {
        console.error("Filter options error:", results[2].reason);
      }

      setLoading(false);
    };

    fetchContent();

    return () => {
      active = false;
    };
  }, []);

  // Navigate to page sections
  const handleNavigate = (section) => {
    document.getElementById(section)?.scrollIntoView({
      behavior: "smooth"
    });
  };

  // Search movies by title and year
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

    const searchResults = getArrayResponse(response).filter(
  (movie) => movie && typeof movie === "object"
);

      setMovies(searchResults.map(formatMovie));

      if (searchResults.length === 0) {
        setNotice("No movies found. Try another title or year.");
      }
    } catch (error) {
      console.error(
        "Search error:",
        error.response?.data || error.message
      );

      const detail = error.response?.data?.detail;

      setApiError(
        typeof detail === "string"
          ? detail
          : "Unable to search movies. Please try again."
      );
    } finally {
      setSearchLoading(false);
    }
  };

  // Reset search and filters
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
      const movieData = getArrayResponse(response);

      setMovies(movieData.map(formatMovie));
    } catch (error) {
      console.error("Reset movies error:", error);
      setApiError("Unable to reload movies.");
    } finally {
      setSearchLoading(false);
    }
  };

  // Filter movies by genre and language
  const handleFilter = async () => {
    setLoading(true);
    setApiError("");
    setNotice("");

    try {
      const response = await filterMovies(
        selectedCategory,
        selectedLanguage
      );

      const filteredMovies = getArrayResponse(response);

      setMovies(filteredMovies.map(formatMovie));

      if (filteredMovies.length === 0) {
        setNotice("No movies found for the selected filters.");
      }
    } catch (error) {
      console.error(
        "Filter error:",
        error.response?.data || error.message
      );

      setApiError("Unable to filter movies. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Get genre name from category ID
  const getCategoryName = (categoryId) => {
    const category = categories.find(
      (item) => String(item.id) === String(categoryId)
    );

    return category?.name || "EON Original";
  };

  // Get language name from language ID
  const getLanguageName = (languageId) => {
    const language = languages.find(
      (item) => String(item.id) === String(languageId)
    );

    return language?.name || "Not specified";
  };

  // Open movie or series details
 
const handleMoreInfo = async (movie) => {
  if (!movie || typeof movie !== "object") {
    console.error("Invalid movie data:", movie);
    setNotice("Invalid movie information.");
    return;
  }

  setSelectedMovie(movie);
  setNotice("");

  if (movie.contentType !== "ORIGINAL MOVIE" || !movie.id) {
    return;
  }

  setDetailLoading(true);

  try {
    const response = await getMovieDetails(movie.id);
    function formatMovies(data) {
  return getArrayResponse(data)
    .filter((movie) => movie && typeof movie === "object")
    .map((movie) => ({
      ...movie,
      year: movie.release_year ?? movie.year ?? "N/A",
      genre: movie.genre || "EON Original",
      contentType: "ORIGINAL MOVIE"
    }));
}

    // Protect against null API responses
    const details =
      response && typeof response === "object"
        ? response
        : {};

    setSelectedMovie((current) => {
      if (!current) return null;

      return {
        ...current,
        ...details,
        year:
          details.release_year ??
          current.year ??
          current.release_year ??
          "N/A",
        contentType: "ORIGINAL MOVIE"
      };
    });
  } catch (error) {
    console.error(
      "Movie details API failed:",
      error.response?.data || error.message
    );

    const detail = error.response?.data?.detail;

    setNotice(
      Array.isArray(detail)
        ? detail.map((item) => item.msg).join(", ")
        : typeof detail === "string"
          ? detail
          : "Unable to load movie details."
    );
  } finally {
    setDetailLoading(false);
  }
};

  // Close movie details
  const closeDetails = () => {
    setSelectedMovie(null);
    setDetailLoading(false);
    setNotice("");
  };

  // Play Movie
  const handlePlay = () => {
    setNotice("Video playback will be added in Phase 11.");
  };

  return (
    <div className="ott-home">
      <Navbar
        user={user}
        onLogout={onLogout}
        onNavigate={handleNavigate}
      />

      <main>
        {/* Hero Banner */}
        <section className="hero-banner" id="home">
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
                Enter a world beyond imagination. One
                unexpected discovery will change the
                future of humanity forever.
              </p>

              <div className="hero-buttons">
                <button
                  className="play-button"
                  onClick={handlePlay}
                >
                  <Play size={19} fill="currentColor" />
                  Play Now
                </button>

                <button
                  className="info-button"
                  onClick={() =>
                    setSelectedMovie({
                      title: "Beyond the Unknown",
                      genre: "Action • Adventure • Sci-Fi",
                      rating: "9.2",
                      description:
                        "An epic science-fiction adventure about a discovery that changes humanity's future.",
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

        {/* Movie Search */}
        <section className="content-section" id="search">
          <div className="section-heading">
            <div>
              <span className="section-label">
                FIND YOUR NEXT WATCH
              </span>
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

        {/* Notifications */}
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

        {/* Trending Movies and Filters */}
        <section className="content-section" id="movies">
          <div className="section-heading">
            <div>
              <span className="section-label">
                DISCOVER
              </span>
              <h2>Trending Movies</h2>
            </div>

            <span className="section-count">
              {movies.length} Titles
            </span>
          </div>

          {/* Genre and Language Filters */}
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

            <button
              onClick={handleFilter}
              disabled={loading}
            >
              Apply Filters
            </button>
          </div>

          {loading || searchLoading ? (
            <p>
              {searchLoading
                ? "Searching movies..."
                : "Loading movies..."}
            </p>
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
                />
              ))}
            </div>
          )}
        </section>

        {/* Web Series */}
        <section className="content-section" id="series">
          <div className="section-heading">
            <div>
              <span className="section-label">
                EXPLORE
              </span>
              <h2>Popular Web Series</h2>
            </div>

            <span className="section-count">
              {series.length} Titles
            </span>
          </div>

          {loading ? (
            <p>Loading web series...</p>
          ) : series.length === 0 ? (
            <p>No published web series available yet.</p>
          ) : (
            <div className="movie-grid">
              {series.map((item) => (
                <MovieCard
                  key={item.id}
                  movie={item}
                  onMoreInfo={handleMoreInfo}
                />
              ))}
            </div>
          )}
        </section>

        {/* Continue Watching */}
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
          </div>

          <div className="watching-grid">
            {watching.map((item) => (
              <article className="watching-card" key={item.id}>
                <div className={`watching-poster ${item.color}`}>
                  <PlayCircle size={43} />
                </div>

                <div className="watching-details">
                  <h3>{item.title}</h3>

                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>

                  <div className="watching-meta">
                    <span>
                      {item.progress}% completed
                    </span>

                    <span>
                      <Clock size={12} />
                      {item.duration}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="ott-footer">
          <h2>
            ECHOES <span>OF THE NET</span>
          </h2>

          <p>One World. Infinite Stories.</p>

          <p>
            © 2026 Echoes Of The Net. All rights reserved.
          </p>
        </footer>
      </main>

      {/* Movie Details Modal */}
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

            <span className="section-label">
              EON CONTENT
            </span>

            <h2>{selectedMovie.title || "Untitled"}</h2>

            <p className="modal-meta">
              {selectedMovie.contentType || "ORIGINAL MOVIE"}
              {" • "}
              {selectedMovie.release_year ||
                selectedMovie.year ||
                "Year not available"}
            </p>

            {detailLoading ? (
              <p>Loading movie details...</p>
            ) : (
              <>
                <p className="modal-description">
                  {selectedMovie.description ||
                    "No description available."}
                </p>

                <p>
                  <strong>Release Year:</strong>{" "}
                  {selectedMovie.release_year ||
                    selectedMovie.year ||
                    "N/A"}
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
                  <strong>Movie ID:</strong>{" "}
                  {selectedMovie.id || "N/A"}
                </p>
              </>
            )}

            {notice && (
              <p className="error-message">{notice}</p>
            )}

            <button
              className="play-button"
              onClick={handlePlay}
            >
              <Play size={17} fill="currentColor" />
              Play Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Home;
