"use client";

import Image from "next/image";
import { useState } from "react";
import { Play } from "lucide-react";

import { getYouTubeEmbedUrl } from "@/lib/youtube";
import TrailerModal from "./TrailerModal";
import {
  canOptimizeImage,
  getTrailerEmbedUrl,
  getTrailerVideoSrc,
} from "@/modules/events/submissions/lib/submissions";

type Film = {
  posterUrl?: string;
  title?: string;
  directors?: string[];
  year?: string;
  genre?: string;
  // Not yet returned by the submissions API — falls back to a placeholder
  // until the API response includes this field.
  duration?: string;
  cast?: string[];
  description?: string;
  trailerUrl?: string;
  trailerVideoUrl?: string;
};

type MoviesCardProps = {
  film: Film;
};

const GENRE_PLACEHOLDER = "Genre TBA";
const DURATION_PLACEHOLDER = "Duration TBA";
const DESCRIPTION_PLACEHOLDER = "Synopsis coming soon.";
const FALLBACK_POSTER = "/fallbacks/no-poster.svg";

const MoviesCard = ({ film }: MoviesCardProps) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [isTrailerOpen, setIsTrailerOpen] = useState(false);
  const posterSrc = !imageFailed && film.posterUrl ? film.posterUrl : FALLBACK_POSTER;

  const directors = Array.isArray(film.directors) ? film.directors : [];
  const cast = Array.isArray(film.cast) ? film.cast : [];
  const title = film.title || "Untitled";
  const embedUrl = getTrailerEmbedUrl(film.trailerUrl);
  const videoUrl = getTrailerVideoSrc(film.trailerVideoUrl);

  const handleImageLoad = () => {
    setImageLoaded(true);
  };

  // Through state, not `currentTarget.src`: React owns next/image's src and
  // would put the broken URL back on the next render. A failing fallback
  // can't loop — it sets the same state again.
  const handleImageError = () => {
    setImageFailed(true);
    setImageLoaded(true);
  };

  const openTrailer = (e: React.MouseEvent | React.KeyboardEvent) => {
    // This trigger sits inside the card's own <Link>/<button> wrapper
    // (rendered by the parent page) that navigates to the synopsis page,
    // so this must stop the click from bubbling into that navigation.
    e.preventDefault();
    e.stopPropagation();
    setIsTrailerOpen(true);
  };

  return (
    <>
      <div
        className="group relative mx-auto w-full max-w-[340px] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 text-left shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-yellow-500/40 hover:shadow-2xl hover:shadow-yellow-500/10"
        style={{ aspectRatio: "2/3" }}
      >
        {!imageLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-800">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-white/20 border-t-white" />
          </div>
        )}

        {/* next/image, not <img>: CMS posters are uploaded at full size (up to
            ~2.5 MB, 2160×2880) and this card is never wider than 340px. The
            wrapper keeps the old 1px overhang, which `fill`'s inline inset:0
            would otherwise override. */}
        <div className="absolute -inset-px">
          <Image
            src={posterSrc}
            alt={`${title} poster`}
            fill
            sizes="340px"
            unoptimized={!canOptimizeImage(posterSrc)}
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            onLoad={handleImageLoad}
            onError={handleImageError}
            style={{ opacity: imageLoaded ? 1 : 0 }}
          />
        </div>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/80 via-55% to-transparent" />

        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-yellow-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-black">
              IFFA
            </span>
            {film.year && (
              <span className="text-xs font-medium text-white/80">
                {film.year} Selection
              </span>
            )}
          </div>

          <div>
            <h3 className="line-clamp-2 text-sm font-bold leading-tight text-white sm:text-base">
              {title}
            </h3>
            {directors.length > 0 && (
              <p className="mt-1 truncate text-xs text-white/60">
                {directors.join(", ")}
              </p>
            )}
          </div>

          <p className="text-xs text-white/70">
            {film.genre ?? GENRE_PLACEHOLDER} ·{" "}
            {film.duration ?? DURATION_PLACEHOLDER}
          </p>

          {cast.length > 0 && (
            <p className="truncate text-xs text-white/70">
              {cast.join(", ")}
            </p>
          )}

          <p className="line-clamp-2 text-xs leading-relaxed text-white/60">
            {film.description ?? DESCRIPTION_PLACEHOLDER}
          </p>

          <span
            role="button"
            tabIndex={0}
            onClick={openTrailer}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") openTrailer(e);
            }}
            className="mt-1 inline-flex w-fit self-center md:self-start cursor-pointer items-center gap-1.5 rounded-full border border-yellow-500 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wide text-yellow-500 transition-all duration-300 hover:scale-105 hover:bg-yellow-500 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            <Play className="h-3 w-3 fill-current" />
            Watch Trailer
          </span>
        </div>
      </div>

      <TrailerModal
        isOpen={isTrailerOpen}
        onClose={() => setIsTrailerOpen(false)}
        embedUrl={embedUrl}
        videoUrl={videoUrl}
        sourceUrl={film.trailerUrl}
        title={title}
      />
    </>
  );
};

export default MoviesCard;
