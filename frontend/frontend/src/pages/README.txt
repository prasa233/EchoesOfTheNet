Phase 7 Reels frontend replacement
=================================

Files:
- Reels.jsx -> frontend/frontend/src/pages/Reels.jsx
- Reels.css -> frontend/frontend/src/pages/Reels.css

Install:
1. Back up the existing Reels.jsx and Reels.css.
2. Replace them with the files in this package.
3. Confirm src/services/api.js exports:
   updateReel, deleteReel, uploadReelVideo,
   getReels, toggleReelLike, getReelComments,
   addReelComment, shareReel, countReelView.
4. Run npm run build from frontend/frontend.

Behavior included:
- Scroll snapping, viewport-driven muted autoplay and pause.
- One reel plays at a time; view count is sent once per reel per page session.
- Like/unlike, comments, sharing, language filtering.
- Create via direct video URL or file upload.
- Edit metadata/video URL and delete own reels (admin can manage any reel).
- Responsive layout and comments/editor modals.

Important backend integration note:
The current GET /api/reels/ response shown in the supplied output does not include
an is_liked field. The UI can use is_liked when the backend returns it, but
initial liked-state display cannot be accurate until the backend supplies the
current user's liked status. Like/unlike actions themselves call the existing
authenticated endpoint and update the UI.

Verification note:
The JSX passed syntax transpilation. This is not a substitute for running
npm run build in the full project and exercising the page in the browser.
