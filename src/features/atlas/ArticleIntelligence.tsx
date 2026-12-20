import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, BrainCircuit, Network, Sparkles } from 'lucide-react';

type Article = {
  slug: string;
  title: string;
  description: string;
  body?: string;
  tagList: string[];
  author: { username: string };
};

type Concept = { label: string; key: string; weight: number };
type Props = { article: Article; related: Article[]; onOpenArticle: (slug: string) => void };

const STOP_WORDS = new Set(`about after again against all also another any are because been before being between both but can could did does doing down during each few first for from further had has have having here how into its itself just more most much must need not now off once only other our out over own same should some such than that the their them then there these they this those through too under until very was were what when where which while who why will with would your you article articles read reading using use used make made many much`.split(' '));

function cleanText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_>#~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function analyzeArticle(article: Article) {
  const plainText = cleanText(`${article.title}. ${article.description}. ${article.body ?? ''}`);
  const sentences = (plainText.match(/[^.!?]+[.!?]?/g) ?? []).map((sentence) => sentence.trim()).filter(Boolean);
  const counts = new Map<string, number>();
  for (const word of plainText.toLocaleLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []) {
    if (!STOP_WORDS.has(word) && !/^\d+$/.test(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const concepts: Concept[] = [];
  const seen = new Set<string>();
  for (const tag of article.tagList) {
    const key = tag.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    if (key && !seen.has(key)) { seen.add(key); concepts.push({ key, label: tag, weight: (counts.get(key) ?? 0) + 2 }); }
  }
  for (const [key, weight] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    if (seen.has(key)) continue;
    seen.add(key);
    concepts.push({ key, label: key, weight });
    if (concepts.length >= 8) break;
  }
  const scored = sentences.map((text, index) => {
    const normalized = text.toLocaleLowerCase();
    const score = concepts.reduce((total, concept) => total + (normalized.includes(concept.key) ? concept.weight : 0), 0);
    return { text, index, score };
  }).filter((item) => item.text.length > 35);
  const ranked = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  const summary = ranked.filter((item) => item.score > 0).slice(0, 3).sort((a, b) => a.index - b.index).map((item) => item.text);
  const insights = ranked.filter((item) => item.score > 0).slice(0, 4).map((item) => item.text);
  const fallbackSummary = summary.length ? summary : sentences.slice(0, 2);
  return { concepts: concepts.slice(0, 8), summary: fallbackSummary, insights };
}

export default function ArticleIntelligence({ article, related, onOpenArticle }: Props) {
  const analysis = useMemo(() => analyzeArticle(article), [article]);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [article.slug]);
  const nodes = analysis.concepts;
  const positioned = nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(nodes.length, 1) - Math.PI / 2;
    return { ...node, x: 50 + Math.cos(angle) * 35, y: 50 + Math.sin(angle) * 34 };
  });
  const mentions = (item: Article, key: string) => {
    const tagMatch = item.tagList.some((tag) => tag.toLocaleLowerCase().replace(/[^a-z0-9]/g, '') === key);
    if (tagMatch) return true;
    const text = `${item.title} ${item.description}`.toLocaleLowerCase();
    if (key.length < 3) return new RegExp(`(^|[^a-z0-9])${key}([^a-z0-9]|$)`).test(text);
    return text.replace(/[^a-z0-9]/g, '').includes(key) || new RegExp(`(^|[^a-z0-9])${key}([^a-z0-9]|$)`).test(text);
  };
  const suggestions = related.map((item) => ({
    item,
    score: nodes.reduce((score, concept) => score + (mentions(item, concept.key) ? 1 : 0), 0),
  })).filter(({ item, score }) => selected ? score > 0 && mentions(item, selected) : score > 0)
    .sort((a, b) => b.score - a.score || b.item.tagList.length - a.item.tagList.length).slice(0, 3);
  const selectedLabel = nodes.find((node) => node.key === selected)?.label;

  return <aside className="atlas-panel" aria-label="Atlas Article Intelligence">
    <div className="atlas-heading"><div className="atlas-mark"><BrainCircuit size={18} /></div><div><h2>Atlas Intelligence</h2><span>Local analysis · no AI service configured</span></div></div>
    <section className="atlas-section"><h3><Sparkles size={15} /> Summary</h3><p>{analysis.summary.join(' ') || 'There is not enough article text to create a summary.'}</p></section>
    <section className="atlas-section"><h3>Key insights</h3>{analysis.insights.length ? <ul className="insight-list">{analysis.insights.map((insight, index) => <li key={`${index}-${insight}`}>{insight}</li>)}</ul> : <p>There is not enough article text to extract insights.</p>}</section>
    <section className="atlas-section"><h3><Network size={15} /> Knowledge graph</h3><p className="atlas-help">Select a concept to explore related reading.</p>
      <div className="knowledge-graph" role="group" aria-label="Interactive article concept graph">
        <svg className="graph-edges" viewBox="0 0 100 100" aria-hidden="true">{positioned.map((node) => <line key={node.key} x1="50" y1="50" x2={node.x} y2={node.y} className={selected === node.key ? 'edge active-edge' : 'edge'} />)}{positioned.slice(1).map((node, index) => <line key={`cross-${node.key}`} x1={positioned[index].x} y1={positioned[index].y} x2={node.x} y2={node.y} className={selected === node.key || selected === positioned[index].key ? 'edge active-edge' : 'edge faint-edge'} />)}</svg>
        <span className="graph-center" title={article.title}>Article</span>
        {positioned.map((node) => <button type="button" key={node.key} className={`graph-node${selected === node.key ? ' selected-node' : ''}`} style={{ left: `${node.x}%`, top: `${node.y}%` }} aria-pressed={selected === node.key} onClick={() => setSelected((current) => current === node.key ? null : node.key)}>{node.label}</button>)}
      </div>
      {selectedLabel && <div className="selected-concept"><span>Exploring <strong>{selectedLabel}</strong></span><button onClick={() => setSelected(null)}>Show all</button></div>}
    </section>
    <section className="atlas-section atlas-reading"><h3>Related reading{selectedLabel ? ` · ${selectedLabel}` : ''}</h3>{suggestions.length ? suggestions.map(({ item }) => <button className="related-item" key={item.slug} onClick={() => onOpenArticle(item.slug)}><strong>{item.title}</strong><span>by {item.author.username}</span><small>{item.tagList.slice(0, 3).join(' · ')}</small><ArrowUpRight size={14} className="related-arrow" /></button>) : <p className="atlas-help">No related articles match {selectedLabel ? `“${selectedLabel}”` : 'the current article'} in the available results.</p>}</section>
  </aside>;
}
