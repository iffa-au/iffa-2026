"use client";

import newsData from "@/modules/news/data/newsData.json";
import NewsHomepageView from "./news-homepage-view";

// Public page continues using the existing JSON data until the backend is ready.
// Only the rendering is shared with the local preview; publishing is untouched.
export default function NewsPage() {
  return <NewsHomepageView articles={newsData} />;
}
