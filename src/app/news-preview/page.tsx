"use client";

import { useEffect, useRef, useState } from "react";
import newsData from "@/modules/news/data/newsData.json";
import NewsHomepageView, {
  type NewsHomepageArticle,
  type NewsHomepageConfig,
} from "@/modules/news/ui/views/news-homepage-view";

type PreviewPayload = {
  kind: "IFFA_NEWS_PREVIEW_DATA";
  version: 1;
  mode?: "cms" | "website";
  articles: NewsHomepageArticle[];
  config: NewsHomepageConfig;
};

// This catalogue is sent to the CMS editor for local-only comparison editing.
// It does NOT update the real JSON file or public news route.
const orderedPublic = [
  ...newsData.filter(article => article.featured === true),
  ...newsData.filter(article => article.featured !== true),
];
const publicArticles: NewsHomepageArticle[] = newsData.map(article => ({...article, id: article.link}));
const publicConfig: NewsHomepageConfig = {
  slots: {
    featured: orderedPublic.slice(0, 3).map(a => a.link),
    recent: orderedPublic.slice(3, 9).map(a => a.link),
    spotlight: orderedPublic.slice(9, 12).map(a => a.link),
    recommended: orderedPublic.slice(12, 18).map(a => a.link),
    latest: [...newsData].sort((a,b) => (Date.parse(b.date)||0)-(Date.parse(a.date)||0)).slice(0,5).map(a => a.link),
  },
  instagramReelUrl: "",
  showFilmSpotlight: true,
  layouts: {}, cardOverrides: {}, allNewsLayout: "feed",
};

// Development-only preview. Neither published content nor stored drafts are
// changed here. This route must never accept messages from arbitrary origins.
export default function NewsPreviewPage() {
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const currentPayload = useRef<PreviewPayload | null>(null);
  const [isLocalPreview, setIsLocalPreview] = useState(false);

  useEffect(() => {
    const local = process.env.NODE_ENV === "development" &&
      ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
      new URLSearchParams(window.location.search).get("preview") === "1";
    setIsLocalPreview(local);
    if (!local) return;

    const cmsOrigin = process.env.NEXT_PUBLIC_CMS_PREVIEW_ORIGIN || "http://localhost:3000";
    const allowCms = (origin: string) => origin === cmsOrigin;

    function onMessage(event: MessageEvent<unknown>) {
      if (!allowCms(event.origin) || event.source !== window.parent) return;
      const data = event.data as Partial<PreviewPayload> | null;
      if (!data || data.kind !== "IFFA_NEWS_PREVIEW_DATA" || data.version !== 1 ||
          !Array.isArray(data.articles) || data.articles.length > 500 || !data.config ||
          !data.config.slots || typeof data.config.slots !== "object") return;
      // Only structured text and image URLs are rendered. No HTML injection.
      if (!data.articles.every(a => a && typeof a.link === "string" &&
          typeof a.description === "string" && typeof a.companyName === "string" &&
          typeof a.date === "string")) return;
      const keys = ["featured", "recent", "spotlight", "recommended", "latest"] as const;
      const slots = data.config.slots;
      if (!keys.every(key => {
        const ids = slots[key];
        return Array.isArray(ids) && ids.length <= 6 &&
          ids.every((id: unknown) => typeof id === "string");
      })) return;
      currentPayload.current = data as PreviewPayload;
      setPayload(data as PreviewPayload);
    }

    function blockPreviewNavigation(event: MouseEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest("a")) event.preventDefault();
    }

    function editPreviewCard(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href^="#preview-"]');
      if (!anchor) return;
      const match = /^#preview-(featured|recent|spotlight|recommended|latest)-([0-5])$/.exec(anchor.getAttribute("href") || "");
      if (!match) return;
      const slot = match[1];
      const index = Number(match[2]);
      // Unique slot links distinguish repeated stories in headlines versus features.
      if (!currentPayload.current?.config.slots[slot as keyof NewsHomepageConfig["slots"]]?.[index]) return;
      event.preventDefault();
      window.parent.postMessage({kind:"IFFA_NEWS_PREVIEW_EDIT",slot,index},cmsOrigin);
    }

    const sendHeight = () => {
      if (window.parent !== window) {
        const height = Math.ceil(document.documentElement.scrollHeight);
        window.parent.postMessage({ kind: "IFFA_NEWS_PREVIEW_HEIGHT", height }, cmsOrigin);
      }
    };
    const observer = new ResizeObserver(sendHeight);
    observer.observe(document.documentElement);
    observer.observe(document.body);
    window.addEventListener("message", onMessage);
    document.addEventListener("click", blockPreviewNavigation, true);
    document.addEventListener("dblclick", editPreviewCard, true);
    window.addEventListener("load", sendHeight);
    window.parent.postMessage({ kind: "IFFA_NEWS_PREVIEW_READY" }, cmsOrigin);
    window.parent.postMessage({
      kind: "IFFA_NEWS_PREVIEW_CATALOG",
      articles: publicArticles.map(a => ({
        id: a.id || a.link, title: a.description, category: a.companyName || "News",
        image: a.poster || "", summary: "", author: a.author || "",
        date: a.date, status: "published" as const,
      })),
      config: publicConfig,
    }, cmsOrigin);
    sendHeight();

    return () => {
      observer.disconnect();
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", blockPreviewNavigation, true);
      document.removeEventListener("dblclick", editPreviewCard, true);
      window.removeEventListener("load", sendHeight);
    };
  }, []);

  if (!isLocalPreview) {
    return <div className="p-10 text-sm">Preview is available in local development only.</div>;
  }
  return <>
    <style>{`
      .news-page a[href^="#preview-"] { cursor: pointer; }
      .news-page a[href^="#preview-"]:hover { outline: 2px solid rgba(178,143,69,0.7); outline-offset: 3px; }
    `}</style>
    <NewsHomepageView
      articles={payload?.mode === "website" ? publicArticles : (payload?.articles ?? newsData)}
      config={payload?.config}
      preview
    />
  </>;
}
