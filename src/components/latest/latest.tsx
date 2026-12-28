import "./latest.css";
import { useEffect, useRef, useState } from "react";
import { launches } from "@/constants";
import { LaunchCover } from "@/types";

const Cover = ({ kind }: { kind: LaunchCover }) => {
  if (kind === "shoegaze") {
    return (
      <div className="lt-cover lt-shoegaze" aria-hidden="true">
        <span>shoegaze</span>
      </div>
    );
  }

  if (kind === "back-to-it") {
    return (
      <div className="lt-cover lt-it" aria-hidden="true">
        <small>Month 1 · Week 1</small>
        <b>Day 1</b>
        <i />
      </div>
    );
  }

  return (
    <div className="lt-cover lt-python" aria-hidden="true">
      <pre>
        <em>def</em> greet(name):{"\n"}
        {"    "}<em>return</em> <q>f"Hello, {"{name}"}"</q>{"\n\n"}
        <s>&gt;&gt;&gt;</s> greet(<q>"you"</q>){"\n"}
        <q>'Hello, you'</q>
      </pre>
    </div>
  );
};

export const Latest = () => {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const update = () => {
    const el = track.current;
    if (!el) return;
    setEdge({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8,
    });
  };

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const move = (direction: 1 | -1) => {
    const el = track.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * card.offsetWidth, behavior: calm ? "auto" : "smooth" });
  };

  return (
    <section className="lt" aria-labelledby="latest-title">
      <div className="lt-head">
        <h2 id="latest-title" className="mx-h2">Latest stuff</h2>
        <div className="lt-arrows">
          <button type="button" aria-label="Previous" disabled={edge.start} onClick={() => move(-1)}>←</button>
          <button type="button" aria-label="Next" disabled={edge.end} onClick={() => move(1)}>→</button>
        </div>
      </div>
      <div className="lt-track" ref={track} onScroll={update}>
        {launches.map((l) => (
          <a key={l.link} href={l.link} className="lt-card">
            <Cover kind={l.cover} />
            <div className="lt-body">
              <h3>{l.title}</h3>
              <p>{l.description}</p>
              <div className="lt-foot">
                <span>{l.tech}</span>
                <span className="lt-open">Open ↗</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
};
