import { useEffect, useState, type FormEvent } from 'react';
import { Heart, ChevronLeft, ChevronRight, Rss, LoaderCircle, RefreshCw } from 'lucide-react';
import ArticleIntelligence from './features/atlas/ArticleIntelligence';

type Article = {
  slug: string;
  title: string;
  description: string;
  tagList: string[];
  createdAt: string;
  favoritesCount: number;
  favorited: boolean;
  body?: string;
  author: { username: string; image: string | null };
};

const API = 'https://api.realworld.show/api';

function App() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagsStatus, setTagsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [tag, setTag] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [authorFilter, setAuthorFilter] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [articleSlug, setArticleSlug] = useState(() => window.location.pathname.match(/^\/article\/([^/]+)/)?.[1] ?? '');
  const [detail, setDetail] = useState<Article | null>(null);
  const [detailStatus, setDetailStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [related, setRelated] = useState<Article[]>([]);

  useEffect(() => {
    const syncRoute = () => setArticleSlug(window.location.pathname.match(/^\/article\/([^/]+)/)?.[1] ?? '');
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    if (!articleSlug) { setDetail(null); return; }
    const controller = new AbortController();
    setDetail(null);
    setRelated([]);
    setDetailStatus('loading');
    fetch(`${API}/articles/${encodeURIComponent(articleSlug)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Article request failed (${response.status}).`);
        return response.json();
      })
      .then((data: { article: Article }) => {
        setDetail(data.article);
        setDetailStatus('ready');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setDetailStatus('error');
      });
    return () => controller.abort();
  }, [articleSlug]);

  useEffect(() => {
    if (!detail) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: '50', offset: '0' });
    fetch(`${API}/articles?${params}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Related articles unavailable.')))
      .then((data: { articles: Article[] }) => {
        const currentTags = new Set(detail.tagList.map((value) => value.toLowerCase()));
        const suggestions = data.articles
          .filter((item) => item.slug !== detail.slug)
          .map((item) => ({ item, overlap: item.tagList.filter((value) => currentTags.has(value.toLowerCase())).length }))
          .filter(({ overlap }) => overlap > 0)
          .sort((a, b) => b.overlap - a.overlap || b.item.favoritesCount - a.item.favoritesCount)
          .slice(0, 3)
          .map(({ item }) => item);
        setRelated(suggestions);
      })
      .catch(() => setRelated([]));
    return () => controller.abort();
  }, [detail]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    const params = new URLSearchParams({ limit: searchTerm ? '100' : '5', offset: searchTerm ? '0' : String(page * 5) });
    if (tag) params.set('tag', tag);
    if (authorFilter) params.set('author', authorFilter);

    const loadFeed = async () => {
      try {
        const firstResponse = await fetch(`${API}/articles?${params}`, { signal: controller.signal });
        if (!firstResponse.ok) throw new Error(`Article request failed (${firstResponse.status}).`);
        const firstData: { articles: Article[]; articlesCount: number } = await firstResponse.json();
        if (!searchTerm) {
          setArticles(firstData.articles);
          setCount(firstData.articlesCount);
          setStatus('ready');
          return;
        }

        // RealWorld has no keyword parameter. Walk its paginated, server-filtered results,
        // then apply keyword matching to each public article's title, description, author, and tags.
        const allArticles = [...firstData.articles];
        for (let offset = allArticles.length; offset < firstData.articlesCount; offset += 100) {
          const nextParams = new URLSearchParams(params);
          nextParams.set('offset', String(offset));
          const response = await fetch(`${API}/articles?${nextParams}`, { signal: controller.signal });
          if (!response.ok) throw new Error(`Article request failed (${response.status}).`);
          const data: { articles: Article[] } = await response.json();
          if (!data.articles.length) break;
          allArticles.push(...data.articles);
        }
        const keyword = searchTerm.toLocaleLowerCase();
        const matches = allArticles.filter((item) => [item.title, item.description, item.author.username, ...item.tagList]
          .some((value) => value.toLocaleLowerCase().includes(keyword)));
        setCount(matches.length);
        setArticles(matches.slice(page * 5, page * 5 + 5));
        setStatus('ready');
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setStatus('error');
      }
    };
    void loadFeed();

    return () => controller.abort();
  }, [page, tag, authorFilter, searchTerm, retryKey]);

  useEffect(() => {
    const controller = new AbortController();
    setTagsStatus('loading');
    fetch(`${API}/tags`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Tag request failed (${response.status}).`);
        return response.json();
      })
      .then((data: { tags: string[] }) => {
        setTags(data.tags.slice(0, 15));
        setTagsStatus('ready');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setTagsStatus('error');
      });
    return () => controller.abort();
  }, [retryKey]);

  const toggleTag = (value: string) => {
    setTag((current) => (current === value ? '' : value));
    setPage(0);
  };

  const clearFilters = () => {
    setTag('');
    setSearchInput('');
    setSearchTerm('');
    setAuthorInput('');
    setAuthorFilter('');
    setPage(0);
  };

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
    setAuthorFilter(authorInput.trim());
    setPage(0);
  };

  const openArticle = (slug: string) => {
    window.history.pushState({}, '', `/article/${encodeURIComponent(slug)}`);
    setArticleSlug(slug);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goHome = () => {
    window.history.pushState({}, '', '/');
    setArticleSlug('');
    clearFilters();
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return <>
    <header className="nav"><div className="nav-inner">
      <a className="brand" href="/" onClick={(event) => { event.preventDefault(); goHome(); }}>conduit</a>
      <nav><a className="active" href="/" onClick={(event) => { event.preventDefault(); goHome(); }}>Home</a><span className="nav-disabled" title="Authentication is not implemented yet">Sign in</span><span className="nav-disabled" title="Authentication is not implemented yet">Sign up</span></nav>
    </div></header>
    {articleSlug ? <>
      {detailStatus === 'loading' && <main><div className="state" role="status"><LoaderCircle className="spin" /> Loading article…</div></main>}
      {detailStatus === 'error' && <main><div className="state error" role="alert">Could not load this article. It may have been removed or the API may be unavailable.<button className="retry" onClick={() => { setArticleSlug(''); goHome(); }}>Return to feed</button></div></main>}
      {detailStatus === 'ready' && detail && <>
        <section className="detail-hero"><div className="detail-inner"><h1>{detail.title}</h1><div className="detail-meta"><div className="avatar">{detail.author.username.slice(0, 1).toUpperCase()}</div><div><div className="username">{detail.author.username}</div><time>{new Date(detail.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</time></div><span className="detail-favorites"><Heart size={15} fill={detail.favorited ? 'currentColor' : 'none'} /> {detail.favoritesCount} favorites</span></div></div></section>
        <main className="detail-layout"><article className="detail-content"><div className="article-body">{detail.body || 'This article has no body text.'}</div><div className="detail-tags">{detail.tagList.map((articleTag) => <button className="tag" key={articleTag} onClick={() => { goHome(); toggleTag(articleTag); }}>{articleTag}</button>)}</div><div className="detail-author"><div className="avatar">{detail.author.username.slice(0, 1).toUpperCase()}</div><div><strong>{detail.author.username}</strong><time>{new Date(detail.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</time></div></div></article>
          <ArticleIntelligence article={detail} related={related} onOpenArticle={openArticle} />
        </main>
      </>}
    </> : <>
    <main><section className="hero"><h1>conduit</h1><p>A place to share your knowledge.</p></section>
      <div className="layout"><section className="feed">
        <div className="tabs"><button className={!tag && !searchTerm && !authorFilter ? 'tab selected' : 'tab'} onClick={clearFilters}>Global Feed</button>{tag && <button className="tab selected" onClick={() => toggleTag(tag)}>#{tag}</button>}{authorFilter && <span className="filter-label">Author: {authorFilter}</span>}{searchTerm && <span className="filter-label">Search: {searchTerm}</span>}</div>
        <form className="feed-filters" onSubmit={applyFilters}>
          <label><span>Search articles</span><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Title, description, author, or tag" /></label>
          <label><span>Author</span><input value={authorInput} onChange={(event) => setAuthorInput(event.target.value)} placeholder="Username" /></label>
          <button type="submit">Search</button>
          {(searchTerm || authorFilter || tag) && <button type="button" className="clear-filters" onClick={clearFilters}>Clear</button>}
        </form>
        {status === 'loading' && <div className="state" role="status"><LoaderCircle className="spin" /> Loading articles…</div>}
        {status === 'error' && <div className="state error" role="alert">Could not load articles. Check your connection and try again.<button className="retry" onClick={() => setRetryKey((key) => key + 1)}><RefreshCw size={15} /> Retry</button></div>}
        {status === 'ready' && articles.length === 0 && <div className="state">No articles found{searchTerm ? ` for “${searchTerm}”` : tag ? ` for #${tag}` : authorFilter ? ` by ${authorFilter}` : ''}.</div>}
        {status === 'ready' && articles.map((article) => <article className="article" key={article.slug}>
          <div className="article-top"><div className="author"><div className="avatar">{article.author.username.slice(0, 1).toUpperCase()}</div><div><div className="username">{article.author.username}</div><time>{new Date(article.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</time></div></div>
            <span className="favorite" aria-label={`${article.favoritesCount} favorites; signing in is required to change this`} title="Sign in to favorite articles"><Heart size={15} fill={article.favorited ? 'currentColor' : 'none'} /> {article.favoritesCount}</span>
          </div>
          <h2><button className="article-title" onClick={() => openArticle(article.slug)}>{article.title}</button></h2><p className="description">{article.description}</p>
          <div className="article-bottom"><button className="read read-button" onClick={() => openArticle(article.slug)}>Read more…</button><div className="chips">{article.tagList.map((articleTag) => <button key={articleTag} onClick={() => toggleTag(articleTag)}>{articleTag}</button>)}</div></div>
        </article>)}
        {status === 'ready' && count > 0 && <div className="pagination" aria-label="Article pages">
          <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button>
          {Array.from({ length: Math.ceil(count / 5) }, (_, index) => <button aria-current={page === index ? 'page' : undefined} className={page === index ? 'current' : ''} key={index} onClick={() => setPage(index)}>{index + 1}</button>)}
          <button aria-label="Next page" disabled={(page + 1) * 5 >= count} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button>
        </div>}
      </section>
      <aside><h3><Rss size={15} /> Popular Tags</h3>{tagsStatus === 'loading' && <p className="tag-state">Loading tags…</p>}{tagsStatus === 'error' && <p className="tag-state" role="alert">Could not load tags.</p>}{tagsStatus === 'ready' && <div className="tag-cloud">{tags.map((popularTag) => <button className={tag === popularTag ? 'tag active-tag' : 'tag'} key={popularTag} onClick={() => toggleTag(popularTag)}>{popularTag}</button>)}</div>}</aside>
      </div>
    </main><footer><div><strong>conduit</strong><span>A simple app built with React + TypeScript.</span></div></footer>
    </>}
  </>;
}

export default App;
