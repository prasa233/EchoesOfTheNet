

import React, { useEffect, useRef, useState } from "react";
import {
  Images,
  RefreshCw,
  Upload,
  Trash2,
  ImagePlus,
  X,
  Eye,
  EyeOff,
  Link as LinkIcon,
  Sparkles,
  Image as ImageIcon,
  User,
  LibraryBig
} from "lucide-react";

import {
  getPhotos,
  getMyPhotos,
  getAllPhotosAdmin,
  uploadPhoto,
  addPhotoFromUrl,
  generateGeminiPhoto,
  replacePhotoImage,
  publishPhoto,
  deletePhoto,
  importFreeLibraryPhotos
} from "../services/api";

import { SERVER_URL } from "../config";
import "./Photos.css";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const ALLOWED_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp"
];

export default function Photos({ user }) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [uploadFile, setUploadFile] = useState(null);
  const [imageUrl, setImageUrl] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryImporting, setLibraryImporting] = useState(false);

  const [replacementPhotoId, setReplacementPhotoId] = useState(null);

  const uploadInputRef = useRef(null);
  const replacementInputRef = useRef(null);

  const token =
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  const isAdmin =
    user?.role?.toLowerCase() === "admin" ||
    user?.is_admin === true;

  const getImageUrl = (url) => {
    if (!url) return "";

    if (/^https?:\/\//i.test(url)) {
      return url;
    }

    return `${SERVER_URL}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  const getErrorMessage = (err, fallback) =>
    err.response?.data?.detail ||
    err.message ||
    fallback;

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  const validateImageFile = (file) => {
    if (!file) {
      return "Please select an image.";
    }

    const extension = file.name
      .substring(file.name.lastIndexOf("."))
      .toLowerCase();

    if (
      !ALLOWED_TYPES.includes(file.type) &&
      !ALLOWED_EXTENSIONS.includes(extension)
    ) {
      return "Only JPG, JPEG, PNG and WEBP images are allowed.";
    }

    if (file.size > MAX_FILE_SIZE) {
      return "Image size must not exceed 10 MB.";
    }

    return "";
  };

  // Load community photos and the current user's photos.
  const loadPhotos = async () => {
    setLoading(true);
    setError("");

    try {
      let photoData = [];

      if (isAdmin) {
        const adminPhotos = await getAllPhotosAdmin(token);

        photoData = Array.isArray(adminPhotos)
          ? adminPhotos
          : [];
      } else {
        const [publicPhotos, ownPhotos] = await Promise.all([
          getPhotos(token),
          getMyPhotos(token)
        ]);

        const publicList = Array.isArray(publicPhotos)
          ? publicPhotos
          : [];

        const ownList = Array.isArray(ownPhotos)
          ? ownPhotos
          : [];

        const photoMap = new Map();

        publicList.forEach((photo) => {
          photoMap.set(photo.id, photo);
        });

        ownList.forEach((photo) => {
          photoMap.set(photo.id, photo);
        });

        photoData = Array.from(photoMap.values());
      }

      photoData.sort((a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
      );

      setPhotos(photoData);
    } catch (err) {
      console.error("Unable to load photos:", err);

      setError(
        getErrorMessage(err, "Unable to load photos. Please try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhotos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role, user?.is_admin]);

  // Reset local upload input.
  const resetUploadForm = () => {
    setUploadFile(null);

    if (uploadInputRef.current) {
      uploadInputRef.current.value = "";
    }
  };

  // Upload a local photo.
  const handleUpload = async (event) => {
    event.preventDefault();
    clearMessages();

    const validationError = validateImageFile(uploadFile);

    if (validationError) {
      setError(validationError);
      return;
    }

    const formData = new FormData();
    formData.append("file", uploadFile);

    setSaving(true);

    try {
      await uploadPhoto(formData, token);

      resetUploadForm();
      setSuccess("Photo uploaded successfully.");

      await loadPhotos();
    } catch (err) {
      console.error("Photo upload error:", err);

      setError(
        getErrorMessage(err, "Unable to upload photo.")
      );
    } finally {
      setSaving(false);
    }
  };

  // Add an image using a direct HTTPS URL.
  const handleAddFromUrl = async (event) => {
    event.preventDefault();
    clearMessages();

    const trimmedUrl = imageUrl.trim();

    if (!trimmedUrl) {
      setError("Please enter an image URL.");
      return;
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(trimmedUrl);
    } catch {
      setError("Please enter a valid image URL.");
      return;
    }

    if (parsedUrl.protocol !== "https:") {
      setError("Please use a secure HTTPS image URL.");
      return;
    }

    setSaving(true);

    try {
      await addPhotoFromUrl(trimmedUrl, token);

      setImageUrl("");
      setSuccess("Photo added successfully from the URL.");

      await loadPhotos();
    } catch (err) {
      console.error("Add photo URL error:", err);

      setError(
        getErrorMessage(err, "Unable to add photo from URL.")
      );
    } finally {
      setSaving(false);
    }
  };

  // Generate an image using Gemini AI.
  const handleGenerateAI = async (event) => {
    event.preventDefault();
    clearMessages();

    const prompt = aiPrompt.trim();

    if (!prompt) {
      setError("Please enter a description for the AI image.");
      return;
    }

    if (prompt.length < 5) {
      setError("Please enter a more detailed image description.");
      return;
    }

    setSaving(true);

    try {
      await generateGeminiPhoto(prompt, token);

      setAiPrompt("");
      setSuccess("AI image generated successfully.");

      await loadPhotos();
    } catch (err) {
      console.error("Gemini image generation error:", err);

      const status = err.response?.status;

      if (status === 429 || status === 503) {
        setError(
          "Free AI image generation quota is currently unavailable. " +
          "Please try again after the quota resets. " +
          "You can still upload photos or add image URLs."
        );
      } else {
        setError(
          getErrorMessage(err, "Unable to generate the image.")
        );
      }
    } finally {
      setSaving(false);
    }
  };

  // Import and immediately publish free-to-reuse Wikimedia images.
  const handleImportFreeLibrary = async (event) => {
    event.preventDefault();
    clearMessages();
    const query = libraryQuery.trim();
    if (query.length < 2) {
      setError("Enter at least 2 characters to search the free image library.");
      return;
    }
    setLibraryImporting(true);
    try {
      const result = await importFreeLibraryPhotos(query, token, 4);
      setSuccess(result.message || "Free images imported and published.");
      setLibraryQuery("");
      await loadPhotos();
    } catch (err) {
      console.error("Free image library import error:", err);
      setError(getErrorMessage(err, "Unable to import free images."));
    } finally {
      setLibraryImporting(false);
    }
  };

  // Check whether the user can manage a particular photo.
  const canManagePhoto = (photo) =>
    isAdmin || Number(photo.user_id) === Number(user?.id);

  // Open the hidden input to replace a photo.
  const openReplacementPicker = (photoId) => {
    setReplacementPhotoId(photoId);

    if (replacementInputRef.current) {
      replacementInputRef.current.value = "";
      replacementInputRef.current.click();
    }
  };

  // Replace an existing photo image.
  const handleReplaceImage = async (event) => {
    const file = event.target.files?.[0];
    const photoId = replacementPhotoId;

    if (!file || !photoId) return;

    clearMessages();

    const validationError = validateImageFile(file);

    if (validationError) {
      setError(validationError);
      event.target.value = "";
      setReplacementPhotoId(null);
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setSaving(true);

    try {
      await replacePhotoImage(photoId, formData, token);

      setSuccess("Photo image replaced successfully.");

      await loadPhotos();
    } catch (err) {
      console.error("Photo replacement error:", err);

      setError(
        getErrorMessage(err, "Unable to replace photo.")
      );
    } finally {
      setSaving(false);
      setReplacementPhotoId(null);
      event.target.value = "";
    }
  };

  // Delete an owned photo or any photo as an admin.
  const handleDelete = async (photo) => {
    if (!canManagePhoto(photo)) {
      setError("You are not allowed to delete this photo.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this photo?"
    );

    if (!confirmed) return;

    setSaving(true);
    clearMessages();

    try {
      await deletePhoto(photo.id, token);

      setPhotos((previous) =>
        previous.filter((item) => item.id !== photo.id)
      );

      setSuccess("Photo deleted successfully.");
    } catch (err) {
      console.error("Photo deletion error:", err);

      setError(
        getErrorMessage(err, "Unable to delete photo.")
      );
    } finally {
      setSaving(false);
    }
  };

  // Publish or unpublish a photo. Admin only.
  const handlePublishing = async (photo) => {
    if (!isAdmin) return;

    setSaving(true);
    clearMessages();

    try {
      await publishPhoto(
        photo.id,
        !photo.is_published,
        token
      );

      setSuccess(
        photo.is_published
          ? "Photo unpublished successfully."
          : "Photo published successfully."
      );

      await loadPhotos();
    } catch (err) {
      console.error("Photo publishing error:", err);

      setError(
        getErrorMessage(err, "Unable to update publishing status.")
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="photos-page content-section">
      <div className="photos-heading">
        <div>
          <span className="photos-section-label">
            {isAdmin ? "ADMIN PHOTO MANAGEMENT" : "PHOTO COMMUNITY"}
          </span>

          <h2>
            <Images size={27} />
            {isAdmin ? "Manage Photos" : "Explore Photos"}
          </h2>

          <p>
            Share your favourite moments and explore photos published by
            the community.
          </p>
        </div>

        <button
          type="button"
          className="photos-refresh-button"
          onClick={loadPhotos}
          disabled={loading || saving}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="photos-alert photos-alert-error" role="alert">
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="photos-alert photos-alert-success" role="status">
          <span>{success}</span>

          <button
            type="button"
            onClick={() => setSuccess("")}
            aria-label="Dismiss success message"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* Photo creation options */}
      <div className="photos-create-section">
        <div className="photos-create-heading">
          <div className="photos-create-icon">
            <ImagePlus size={22} />
          </div>

          <div>
            <h3>Add New Photos</h3>
            <p>Choose how you want to add a photo to your collection.</p>
          </div>
        </div>

        <div className="photos-create-grid">
          {/* Local upload */}
          <div className="photos-create-card">
            <div className="photos-create-card-icon">
              <Upload size={22} />
            </div>

            <h4>Upload from Device</h4>
            <p>
              Select an image from your computer or mobile device.
            </p>

            <form onSubmit={handleUpload}>
              <label className="photos-file-picker">
                <ImageIcon size={17} />
                <span>
                  {uploadFile ? uploadFile.name : "Choose an image"}
                </span>

                <input
                  ref={uploadInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(event) =>
                    setUploadFile(event.target.files?.[0] || null)
                  }
                />
              </label>

              <span className="photos-file-hint">
                JPG, JPEG, PNG or WEBP · Maximum 10 MB
              </span>

              <button
                className="photos-primary-button"
                type="submit"
                disabled={saving || !uploadFile}
              >
                <Upload size={16} />
                {saving ? "Please wait..." : "Upload Photo"}
              </button>
            </form>
          </div>

          {/* Direct image URL */}
          <div className="photos-create-card">
            <div className="photos-create-card-icon">
              <LinkIcon size={22} />
            </div>

            <h4>Add from Image URL</h4>
            <p>
              Add an image hosted on a website using its direct image URL.
            </p>

            <form onSubmit={handleAddFromUrl}>
              <label
                className="photos-field-label"
                htmlFor="photo-image-url"
              >
                Image URL
              </label>

              <input
                id="photo-image-url"
                className="photos-text-input"
                type="url"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="https://example.com/photo.jpg"
              />

              <span className="photos-file-hint">
                HTTPS direct image link required. Google Photos sharing
                pages may not be direct image URLs.
              </span>

              <button
                className="photos-primary-button"
                type="submit"
                disabled={saving || !imageUrl.trim()}
              >
                <LinkIcon size={16} />
                {saving ? "Please wait..." : "Add from URL"}
              </button>
            </form>
          </div>

          {/* Free image library */}
          <div className="photos-create-card photos-library-card">
            <div className="photos-create-card-icon">
              <LibraryBig size={22} />
            </div>
            <h4>Free Image Library</h4>
            <p>
              Find public-domain and CC0 images and automatically add them
              to Photos as published images.
            </p>
            <form onSubmit={handleImportFreeLibrary}>
              <label className="photos-field-label" htmlFor="photo-library-query">
                Search images
              </label>
              <input
                id="photo-library-query"
                className="photos-text-input"
                type="search"
                value={libraryQuery}
                onChange={(event) => setLibraryQuery(event.target.value)}
                placeholder="Example: Lord Ganesha, nature, festivals"
                maxLength={100}
              />
              <span className="photos-file-hint">
                Imports up to 4 images per search. Only CC0/public-domain files are accepted.
              </span>
              <button
                className="photos-primary-button"
                type="submit"
                disabled={saving || libraryImporting || libraryQuery.trim().length < 2}
              >
                <LibraryBig size={16} />
                {libraryImporting ? "Importing..." : "Search & Auto Publish"}
              </button>
            </form>
          </div>

          {/* Gemini AI */}
          <div className="photos-create-card photos-ai-card">
            <div className="photos-create-card-icon">
              <Sparkles size={22} />
            </div>

            <h4>Generate with Gemini AI</h4>
            <p>
              Describe an image and let Gemini AI create it for your gallery.
            </p>

            <form onSubmit={handleGenerateAI}>
              <label
                className="photos-field-label"
                htmlFor="photo-ai-prompt"
              >
                Image description
              </label>

              <textarea
                id="photo-ai-prompt"
                className="photos-text-input photos-prompt-input"
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                placeholder="Example: A beautiful sunset over a peaceful beach..."
                rows={3}
              />

              <span className="photos-file-hint">
                Free Gemini image-generation quota must be available.
              </span>

              <button
                className="photos-primary-button photos-ai-button"
                type="submit"
                disabled={saving || !aiPrompt.trim()}
              >
                <Sparkles size={16} />
                {saving ? "Generating..." : "Generate Image"}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Hidden image replacement input */}
      <input
        ref={replacementInputRef}
        className="photos-hidden-input"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleReplaceImage}
      />

      {/* Photo library */}
      <div className="photos-library-section">
        <div className="photos-library-heading">
          <div>
            <span className="photos-section-label">
              YOUR COLLECTION
            </span>

            <h3>
              {isAdmin ? "All User Photos" : "Community Photo Library"}
            </h3>

            <p>
              {photos.length} {photos.length === 1 ? "photo" : "photos"}
              {" "}available
            </p>
          </div>
        </div>

        {loading ? (
          <div className="photos-message">
            <RefreshCw size={22} className="photos-loading-icon" />
            <p>Loading photos...</p>
          </div>
        ) : photos.length === 0 ? (
          <div className="photos-empty">
            <Images size={50} />
            <h3>No Photos Available</h3>
            <p>
              Be the first to add a photo to the collection.
            </p>
          </div>
        ) : (
          <div className="photos-grid">
            {photos.map((photo) => (
              <article className="photos-card" key={photo.id}>
                <div className="photos-image-wrap">
                  <img
                    src={getImageUrl(photo.image_url)}
                    alt="Community photo"
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.classList.add(
                        "photos-image-error"
                      );
                    }}
                  />

                  <span
                    className={`photos-status ${
                      photo.is_published
                        ? "published"
                        : "unpublished"
                    }`}
                  >
                    {photo.is_published
                      ? "Published"
                      : "Unpublished"}
                  </span>
                </div>

                <div className="photos-card-info">
                  <div className="photos-card-owner">
                    <User size={14} />

                    <span>
                      {Number(photo.user_id) === Number(user?.id)
                        ? "Uploaded by you"
                        : isAdmin
                          ? `User ID: ${photo.user_id}`
                          : "Community photo"}
                    </span>
                  </div>

                  <div className="photos-card-actions">
                    {canManagePhoto(photo) && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            openReplacementPicker(photo.id)
                          }
                          disabled={saving}
                          title="Replace image"
                        >
                          <ImagePlus size={15} />
                          Replace
                        </button>

                        <button
                          type="button"
                          className="photos-delete-button"
                          onClick={() => handleDelete(photo)}
                          disabled={saving}
                          title="Delete photo"
                        >
                          <Trash2 size={15} />
                          Delete
                        </button>
                      </>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        className="photos-publish-button"
                        onClick={() => handlePublishing(photo)}
                        disabled={saving}
                      >
                        {photo.is_published ? (
                          <>
                            <EyeOff size={15} />
                            Unpublish
                          </>
                        ) : (
                          <>
                            <Eye size={15} />
                            Publish
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
