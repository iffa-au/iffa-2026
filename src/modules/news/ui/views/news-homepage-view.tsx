"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import EditorialPuzzle from "@/modules/news/ui/components/unified-layout";
import RecommendedNews from "@/modules/news/ui/components/recommended-news";
import NewsDiscovery from "@/modules/news/ui/components/news-discovery";
import type { FilmHighlight } from "@/modules/news/ui/components/film-spotlight";

// This component owns the REAL public news-page composition. Both /news and
// the local CMS preview use it, so we never maintain two parallel page designs.
export type NewsHomepageArticle = {
  id?: string;
  link: string;
  poster?: string;
  companyName: string;
  description: string;
  date: string;
  author?: string;
  featured?: boolean;
};

export const NEWS_HOMEPAGE_SLOTS = {
  featured: 3, // Lead story + 2 supporting features
  recent: 6, // Recent Releases + 2 More from IFFA + 3 In Brief
  spotlight: 3, // Main feature + 2 related stories
  recommended: 6, // Recommended Reads horizontal strip
  latest: 5, // Independent headlines rail; may repeat featured stories
} as const;

export type NewsSlotKey = keyof typeof NEWS_HOMEPAGE_SLOTS;
export type NewsHomepageConfig = {
  slots: Record<NewsSlotKey, string[]>;
  instagramReelUrl: string;
  showFilmSpotlight: boolean;
  // Layout choices are rendered by the ACTUAL public page, never a CMS copy.
  layouts?: Partial<Record<NewsSlotKey, string>>;
  cardOverrides?: Record<string, {headline?: string;showImage?:boolean;showCategory?:boolean;showDate?:boolean;cardStyle?:"standard"|"emphasis"|"compact"}>;
  allNewsLayout?: "feed" | "two-column";
};

const spotlightFilms: FilmHighlight[] = [
  {
    id: "film-1",
    title: "High Rollers",
    genre: "Action / Thriller",
    synopsis: "A high-stakes crime story about a master thief and the risks of one final challenge.",
  },
  {
    id: "film-2",
    title: "Dhurandhar The Revenge",
    genre: "Action",
    synopsis: "A story of identity, loyalty and a dangerous undercover mission.",
  },
];

export default function NewsHomepageView({
  articles,
  config,
  preview = false,
}: {
  articles: NewsHomepageArticle[];
  config?: NewsHomepageConfig;
  preview?: boolean;
}) {
  const newsTitleRef = useRef<HTMLHeadingElement>(null);
  const ordered = [
    ...articles.filter(a => a.featured === true),
    ...articles.filter(a => a.featured !== true),
  ];

  // The legacy public JSON has no IDs; the CMS sends IDs for explicit slots.
  const byId = new Map(articles.map(a => [a.id ?? a.link, a]));

  
const assigned = (key: NewsSlotKey): NewsHomepageArticle[] =>
  (config?.slots[key] ?? []).map(
    (id, index): NewsHomepageArticle | undefined => {


      const article = byId.get(id);
      if (!article) return undefined;
      const override = config?.cardOverrides?.[`${key}:${index}`];
      return {
        ...article,
        // Slot-specific links let the preview identify exactly which card was clicked,
        // even when Latest Headlines repeats a featured article.
        link: preview ? `#preview-${key}-${index}` : article.link,
        description: override?.headline?.trim() || article.description,
        poster: override?.showImage === false ? "" : article.poster,
        companyName: override?.showCategory === false ? "" : article.companyName,
        date: override?.showDate === false ? "" : article.date,
      };
    }).filter((a): a is NewsHomepageArticle => Boolean(a));

  const featuredStories = config ? assigned("featured") : ordered.slice(0, 3);
  const recentStories = config ? assigned("recent") : ordered.slice(3, 9);
  const spotlightStories = config ? assigned("spotlight") : ordered.slice(9, 12);
  const recommendedStories = config ? assigned("recommended") : ordered.slice(12, 18);
  const latestStories = config
    ? assigned("latest")
    : [...articles].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, 5);

  const highlighted = new Set([
    ...featuredStories, ...recentStories, ...spotlightStories, ...recommendedStories,
  ].map(a => a.id ?? a.link));
  const allNewsStories = articles.filter(a => !highlighted.has(a.id ?? a.link));

  // Conservative typography variants that apply to the actual public cards,
  // not a separate CMS-only approximation. Escape the href for CSS selectors.
  const cardStyles = Object.entries(config?.cardOverrides ?? {}).map(([slot, entry]) => {
    const match = /^(featured|recent|spotlight|latest|recommended):([0-5])$/.exec(slot);
    if (!match || !entry?.cardStyle || entry.cardStyle === "standard") return "";
    const key = match[1] as NewsSlotKey;
    const index = Number(match[2]);
    const article = byId.get(config?.slots[key]?.[index] ?? "");
    if (!article) return "";
    const href = preview ? `#preview-${key}-${index}` : article.link;
    const selector = `.news-page a[href="${href.replace(/\\/g,"\\\\").replace(/"/g,'\\"').replace(/[\r\n\f]/g, "")}"]`;
    if (entry.cardStyle === "emphasis") return `${selector} h2, ${selector} h3, ${selector} h4 {font-weight:800!important;letter-spacing:-.025em!important;line-height:1.16!important;}`;
    if (entry.cardStyle === "compact") return `${selector} h2, ${selector} h3, ${selector} h4 {font-weight:400!important;letter-spacing:0!important;line-height:1.3!important;}`;
    return "";
  }).join("\n");

  useGSAP(() => {
    if (preview) return;
    if (newsTitleRef.current) {
      gsap.from(newsTitleRef.current, { y: -30, opacity: 0, duration: 0.6 });
    }
    gsap.from(".editorial-row", {
      opacity: 0, y: 30, stagger: 0.2, duration: 0.8, ease: "power2.out",
    });
  }, [preview]);

  return (
    <main className="news-page min-h-screen bg-white text-[#171717]"
      data-featured-layout={config?.layouts?.featured || "editorial"}
      data-recent-layout={config?.layouts?.recent || "standard"}
      data-spotlight-layout={config?.layouts?.spotlight || "photo-right"}
      data-latest-layout={config?.layouts?.latest || "headlines"}
      data-recommended-layout={config?.layouts?.recommended || "strip"}
      data-all-news-layout={config?.allNewsLayout || "feed"}>
      {/* These guarded variants restyle the public components themselves. Both
          /news and /news-preview use this exact rendering implementation. */}
      <style>{`
        ${cardStyles}
        @media (min-width: 1024px) {
          .news-page[data-featured-layout="cinematic"] section[aria-label="News highlights"] > div > div:first-child > div:first-child {
            grid-template-columns:minmax(0,2.3fr) minmax(0,0.85fr);
          }
          .news-page[data-featured-layout="balanced"] section[aria-label="News highlights"] > div > div:first-child > div:first-child {
            grid-template-columns:minmax(0,1fr) minmax(0,1fr);
          }
          .news-page[data-featured-layout="cinematic"] section[aria-label="News highlights"] a.group.relative.block {height:520px;}
          .news-page[data-featured-layout="balanced"] section[aria-label="News highlights"] a.group.relative.block {height:360px;}
          .news-page[data-spotlight-layout="photo-left"] section[aria-labelledby="featured-stories-heading"] > div.grid {
            direction:rtl;
          }
          .news-page[data-spotlight-layout="photo-left"] section[aria-labelledby="featured-stories-heading"] > div.grid > * {
            direction:ltr;
          }
          .news-page[data-spotlight-layout="photo-focus"] section[aria-labelledby="featured-stories-heading"] > div.grid {
            grid-template-columns:minmax(0,.7fr) minmax(0,2fr);
          }
        }
        .news-page[data-recent-layout="image-led"] section[aria-label="News highlights"] .border-t.pt-5 > a.grid {
          display:block;
        }
        .news-page[data-recent-layout="image-led"] section[aria-label="News highlights"] .border-t.pt-5 > a.grid > div:first-child {
          width:100%; margin-bottom:12px; max-height:250px;
        }
        .news-page[data-recent-layout="compact"] section[aria-label="News highlights"] .border-t.pt-5 > a.grid {
          grid-template-columns:minmax(0,26%) minmax(0,1fr);
        }
        .news-page[data-recent-layout="compact"] section[aria-label="News highlights"] .border-t.pt-5 > a.grid h3 {
          font-size:0.93rem; line-height:1.25;
        }
        .news-page[data-latest-layout="compact"] aside[aria-label="Latest news and social media"] ol li {padding-top:6px;padding-bottom:6px;}
        .news-page[data-latest-layout="compact"] aside[aria-label="Latest news and social media"] ol h3 {font-size:13px;line-height:1.35;}
        .news-page[data-latest-layout="prominent"] aside[aria-label="Latest news and social media"] ol li {padding-top:18px;padding-bottom:18px;}
        .news-page[data-latest-layout="prominent"] aside[aria-label="Latest news and social media"] ol h3 {font-size:18px;line-height:1.45;}
        .news-page[data-recommended-layout="grid"] section[aria-label="Recommended Reads"] > div.overflow-x-auto,
        .news-page[data-recommended-layout="text-first"] section[aria-label="Recommended Reads"] > div.overflow-x-auto {overflow-x:visible;}
        .news-page[data-recommended-layout="grid"] section[aria-label="Recommended Reads"] > div.overflow-x-auto > div.grid,
        .news-page[data-recommended-layout="text-first"] section[aria-label="Recommended Reads"] > div.overflow-x-auto > div.grid {
          min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px 0;
        }
        .news-page[data-recommended-layout="text-first"] section[aria-label="Recommended Reads"] article a > div:first-child {
          display:none;
        }
        .news-page[data-recommended-layout="text-first"] section[aria-label="Recommended Reads"] article {
          border-top:2px solid #987539;padding-top:12px;
        }
        .news-page[data-all-news-layout="two-column"] section[aria-labelledby="all-news-heading"] > div.flex {
          display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;
        }
        .news-page[data-all-news-layout="two-column"] section[aria-labelledby="all-news-heading"] article a {display:block;}
        .news-page[data-all-news-layout="two-column"] section[aria-labelledby="all-news-heading"] article a > div:first-child {margin-bottom:12px;}
      `}</style>
      <div className="mx-auto max-w-[1440px] px-6 pb-24 pt-14">
        <header className="mb-7 border-b border-[#e0e0e0] pb-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#987539]">The IFFA Journal</span>
            <span className="hidden text-[10px] uppercase tracking-[0.18em] text-[#8d887f] sm:block">Film / Culture / Stories</span>
          </div>
          <div className="mt-8 text-center">
            <h1 ref={newsTitleRef} className="news-page-title font-serif text-4xl font-normal leading-none tracking-tight text-[#171717] md:text-6xl">Latest News</h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[#77716a] md:text-base">Stories, perspectives and conversations from the world of film.</p>
          </div>
        </header>
        <EditorialPuzzle
          featured={featuredStories}
          recent={recentStories}
          latest={latestStories}
          spotlight={spotlightStories}
          instagramReelUrl={config?.instagramReelUrl ?? ""}
        />
        <RecommendedNews stories={recommendedStories} variant="strip" title="Recommended Reads" />
        <NewsDiscovery
          stories={allNewsStories}
          films={spotlightFilms}
          showFilms={config?.showFilmSpotlight ?? true}
        />
      </div>
    </main>
  );
}
