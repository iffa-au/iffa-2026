"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { createPortal } from "react-dom";
import { Heart, Play, X } from "lucide-react";

import {
  getInstagramPostUrl,
  isInstagramEmbed,
} from "@/modules/events/submissions/lib/submissions";
import { IFFA_SOCIAL_LINKS } from "@/modules/shared/data/social-links";

type TrailerModalProps = {
  isOpen: boolean;
  onClose: () => void;
  embedUrl: string | null;
  /**
   * A video file in IFFA's own storage. Wins over `embedUrl`: it plays in the
   * site's own player, starting on open, with no third-party UI over it.
   */
  videoUrl?: string | null;
  /**
   * The trailer link as stored in the CMS. When it is an Instagram post, the
   * popup offers "Like on Instagram", which opens that post: a website cannot
   * like or follow on a visitor's behalf, so this is as close as it gets.
   */
  sourceUrl?: string | null;
  title: string;
  showFooter?: boolean;
  squareCorners?: boolean;
};


/** Mounted only while the dialog is open and its browser tab is visible.
 * Unloading on unmount stops MP4, native Safari HLS and hls.js traffic.
 */
function CloudFrontModalVideo({
  src, title, onOrientation,
}: {
  src: string;
  title: string;
  onOrientation: (portrait: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let hls: Hls | null = null;
    // Do not lock out retries when the first play request runs before the
    // media has loaded (common on mobile Safari and with direct MP4).
    const play = () => {
      if (cancelled) return;
      video.play().catch(() => {});
    };
    video.addEventListener("loadeddata",play);
    const hlsUrl = /\.m3u8(?:$|[?#])/i.test(src);
    if (!hlsUrl) {
      video.src = src;
      video.load();
    } else {
      void import("hls.js").then(({default:HlsPlayer}) => {
        if (cancelled) return;
        if (!HlsPlayer.isSupported()) {
          if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = src;
            video.load();
            play();
          }
          return;
        }
        const player = new HlsPlayer({autoStartLoad:false, maxBufferLength:8,maxMaxBufferLength:15});
        hls = player;
        player.loadSource(src);
        player.attachMedia(video);
        player.once(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (!cancelled) {
            player.startLoad();
            play();
          }
        });
      }).catch(() => {
        if (!cancelled && video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = src;
          video.load();
          play();
        }
      });
    }
    return () => {
      cancelled = true;
      video.removeEventListener("loadeddata",play);
      hls?.stopLoad();
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);
  return <video ref={videoRef} title={`${title} trailer`}
    className="h-full w-full bg-black object-contain" controls autoPlay playsInline preload="none"
    onLoadedMetadata={(event) => {
      const {videoWidth,videoHeight} = event.currentTarget;
      onOrientation(videoHeight > videoWidth);
    }}/>
}

const FOLLOW_LINKS = IFFA_SOCIAL_LINKS.filter((link) => link.followable);

const EXIT_ANIMATION_MS = 200;

/**
 * Instagram's /embed page, measured: a 54px header (avatar, handle, "Original
 * audio", View profile), the media at the iframe's full width in the post's own
 * shape (4:5 portrait, 16:9 landscape, square…), a 44px "View more on
 * Instagram" row, then 109px of like/comment/share icons and a comment box.
 *
 * The iframe is cross-origin, so none of it can be styled. It sits in a
 * clipping box that ends right after the "View more" row instead. The media's
 * height differs per post, so the box is sized from the MEASURE message the
 * embed posts to its parent with its full height (the same one Instagram's
 * embed.js uses to size its own iframes): visible = full height - 109px. Until
 * that arrives, a 4:5 reel is assumed.
 * ponytail: tied to Instagram's current layout; if they change these sizes the
 * crop drifts — re-measure on instagram.com/reel/<code>/embed.
 */
const IG_CHROME_PX = 54 + 44;
const IG_BELOW_CTA_PX = 109;
const IG_FALLBACK_HEIGHT = `calc(125% + ${IG_CHROME_PX}px)`;

type InstagramMeasure = { embedUrl: string; height: number; landscape: boolean };

const TrailerModal = ({ isOpen, onClose, embedUrl, videoUrl, sourceUrl, title, showFooter = true, squareCorners = false }: TrailerModalProps) => {
  const [isMounted, setIsMounted] = useState(false);
  // Known only once the file's metadata loads; Instagram reels are 9:16.
  const [videoIsPortrait, setVideoIsPortrait] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const instagramFrameRef = useRef<HTMLIFrameElement>(null);
  const [instagramMeasure, setInstagramMeasure] = useState<InstagramMeasure | null>(null);
  const instagramEmbed = !videoUrl && isInstagramEmbed(embedUrl);


useEffect(() => {
  const sync = () => setTabVisible(document.visibilityState === "visible");
  const hide = () => setTabVisible(false);
  sync();
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("pagehide",hide);
  window.addEventListener("pageshow",sync);
  return () => {
    document.removeEventListener("visibilitychange",sync);
    window.removeEventListener("pagehide",hide);
    window.removeEventListener("pageshow",sync);
  };
}, []);

// Do not retain video/iframe elements during the closing animation.
const shouldLoadMedia = isOpen && tabVisible;

  // Keyed to the embed it measured, so a modal reused for another film never
  // sizes itself from the previous reel.
  const igMeasure = instagramMeasure?.embedUrl === embedUrl ? instagramMeasure : null;

  useEffect(() => {
    if (!instagramEmbed || !embedUrl) return;

    const handleMessage = (e: MessageEvent) => {
      const frame = instagramFrameRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      try {
        const message = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        const height = Number(message?.details?.height);
        if (message?.type !== "MEASURE" || !(height > IG_CHROME_PX)) return;
        const mediaHeight = height - IG_CHROME_PX;
        setInstagramMeasure({
          embedUrl,
          height,
          landscape: mediaHeight < frame.offsetWidth,
        });
      } catch {
        // Not one of Instagram's JSON messages.
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [instagramEmbed, embedUrl]);

  // Mount immediately, then flip to visible a frame later so the
  // opacity/scale transition actually has something to animate from.
  useEffect(() => {
    if (!isOpen) return;

    setIsMounted(true);
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => setIsVisible(true))
    );
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  // On close, play the exit transition before unmounting.
  useEffect(() => {
    if (isOpen || !isMounted) return;

    setIsVisible(false);
    const timeout = window.setTimeout(() => setIsMounted(false), EXIT_ANIMATION_MS);
    return () => window.clearTimeout(timeout);
  }, [isOpen, isMounted]);

  useEffect(() => {
    if (!isMounted) return;

    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMounted, onClose]);

  useEffect(() => {
    if (isVisible) closeButtonRef.current?.focus();
  }, [isVisible]);

  if (!isMounted || typeof document === "undefined") return null;

  const portrait = videoUrl ? videoIsPortrait : isInstagramEmbed(embedUrl);
  const instagramPostUrl = getInstagramPostUrl(sourceUrl);

  // On an Instagram embed the card's top-right corner is Instagram's "View
  // profile" button, so the close button moves out to the corner of the screen.
  const closeButton = (
    <button
      ref={closeButtonRef}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      aria-label="Close trailer"
      className={`absolute ${
        instagramEmbed ? "right-4 top-4" : "right-3 top-3"
      } z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-yellow-500 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400`}
    >
      <X className="h-4 w-4" />
    </button>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} trailer`}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm transition-opacity duration-200 ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      {instagramEmbed && closeButton}
      {/* Original version kept for reference:
      <div
        className={`relative w-full max-w-3xl overflow-hidden rounded-xl border border-white/10 bg-zinc-950 shadow-2xl transition-all duration-200 ${
      */}
      {/* New version: narrower for a portrait Instagram embed. */}
      <div
        className={`relative w-full ${
          instagramEmbed && !igMeasure?.landscape
            ? "max-w-[min(400px,58vh)]"
            : portrait && !igMeasure?.landscape
              ? "max-w-[400px]"
              : "max-w-3xl"
        } overflow-hidden ${squareCorners ? "rounded-sm" : "rounded-xl"} border border-white/10 bg-zinc-950 shadow-2xl transition-all duration-200 ${
          isVisible ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {!instagramEmbed && closeButton}

        {/* Original version kept for reference:
        <div className="aspect-video w-full bg-black">
        */}
        {/* New version: Instagram's player is portrait and carries its own
            header and caption, so it gets a tall box capped to the screen. */}
        <div
          className={
            instagramEmbed
              ? "w-full bg-black"
              : portrait
                ? "h-[min(80vh,720px)] w-full bg-black"
                : "aspect-video w-full bg-black"
          }
        >
          {!shouldLoadMedia ? (
            <div className="h-full w-full bg-black" />
          ) : videoUrl ? (
            <CloudFrontModalVideo src={videoUrl} title={title} onOrientation={setVideoIsPortrait} />
          ) : shouldLoadMedia && instagramEmbed && embedUrl ? (
            <div
              className="relative w-full overflow-hidden bg-white"
              style={
                igMeasure
                  ? { height: igMeasure.height }
                  : { paddingTop: IG_FALLBACK_HEIGHT }
              }
            >
              <iframe
                ref={instagramFrameRef}
                src={embedUrl}
                title={`${title} trailer`}
                className="absolute inset-x-0 top-0 w-full"
                style={{ height: igMeasure ? igMeasure.height : "calc(100% + 400px)" }}
                scrolling="no"
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          ) : shouldLoadMedia && embedUrl ? (
            <iframe
              src={embedUrl}
              title={`${title} trailer`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/50">
              <Play className="h-10 w-10" />
              <p className="text-sm">Trailer coming soon.</p>
            </div>
          )}
        </div>

        {showFooter && (
          <>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <h3 className="text-base font-bold text-white">{title}</h3>
            {instagramPostUrl && (
              <a
                href={instagramPostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-yellow-500 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-yellow-500 transition-colors hover:bg-yellow-500 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
              >
                <Heart className="h-3.5 w-3.5" />
                Like on Instagram
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 px-4 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">
              Follow IFFA
            </span>
            <div className="flex items-center gap-2">
              {FOLLOW_LINKS.map(({ icon: Icon, href, label }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Follow IFFA on ${label}`}
                  title={`Follow IFFA on ${label}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-yellow-500 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
          </>
          )}
        
        </div>
      </div>,
      document.body
  );
};

export default TrailerModal;
