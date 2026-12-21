import Link from "next/link";

export function SiteNav({ page, ragActive = false }: { page: "home" | "explore" | "methodology"; ragActive?: boolean }) {
  return <header className={page === "home" ? "site-nav hero-nav" : "site-nav shell-nav"}>
    <Link href="/" className="wordmark" aria-current={page === "home" ? "page" : undefined}>indusseer.</Link>
    <nav aria-label="Main navigation">
      <Link href="/explore?by=role" aria-current={page === "explore" && !ragActive ? "page" : undefined}>Explore</Link>
      <Link href="/explore?by=role&panel=rag" aria-current={ragActive ? "page" : undefined}>Ask GraphRAG</Link>
      <Link href="/methodology" aria-current={page === "methodology" ? "page" : undefined}>Methodology</Link>
    </nav>
  </header>;
}

export function SiteFooter() {
  return <footer className="site-footer content">
    <div><Link href="/" className="wordmark">indusseer.</Link>
      <p>A knowledge explorer using the ITS Informatics curriculum.</p></div>
    <nav aria-label="Footer navigation">
      <Link href="/explore?by=role">Explore</Link>
      <Link href="/explore?by=role&panel=rag">Ask GraphRAG</Link>
      <Link href="/methodology">Methodology</Link>
      <Link href="/methodology#sources">Sources</Link>
    </nav>
  </footer>;
}
