"use client";

import Image from "next/image";
import { useState } from "react";
import type { Publication } from "@/data/publications";

export function PublicationItem({ publication, onRead }: { publication: Publication; onRead: () => void }) {
  const [abstractOpen, setAbstractOpen] = useState(false);
  const hasThumb = publication.thumbnail.length > 0;
  const abstractId = `${publication.id}-abstract`;

  return (
    <article
      id={publication.id}
      className={`publication-card${hasThumb ? "" : " no-thumb"}`}
    >
      {hasThumb ? (
        <img
          className="publication-thumb"
          src={publication.thumbnail}
          alt=""
        />
      ) : null}
      <div className="publication-body">
        <h3 className="publication-title">
          {publication.links[0] ? (
            <a
              href={publication.links[0].href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {publication.title}
            </a>
          ) : (
            publication.title
          )}
        </h3>
        {publication.poster.length > 0 ? (
          <a
            href={publication.poster}
            className="publication-poster"
            target="_blank"
            rel="noopener noreferrer"
            title="View poster"
            aria-haspopup="dialog"
            onClick={(event) => {
              if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
              event.preventDefault();
              onRead();
            }}
          >
            <Image
              src={publication.poster}
              alt={publication.posterAlt}
              width={848}
              height={364}
              unoptimized
            />
            <span className="magnifier" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="10" cy="10" r="7"/><path d="M15 15L22 22M6 10H14M10 6V14"/>
              </svg>
            </span>
          </a>
        ) : null}
        {publication.highlight.length > 0 ? (
          <p className="publication-highlight">{publication.highlight}</p>
        ) : null}
        <div className="publication-meta">
          <p className="publication-venue">{publication.venue}</p>
          {publication.advisors.length > 0 ? (
            <p className="publication-advisors">
              {publication.advisors.length === 1 ? "Advisor" : "Advisors"}:{" "}
              {publication.advisors.join(", ")}
            </p>
          ) : null}
        </div>
        <div className="publication-actions">
          {publication.links.map((link) => (
            <a
              key={link.label}
              className="pub-btn"
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {link.label} <span aria-hidden="true">↗</span>
            </a>
          ))}
          <button
            type="button"
            aria-expanded={abstractOpen}
            aria-controls={abstractId}
            className={`pub-btn${abstractOpen ? " active" : ""}`}
            onClick={() => setAbstractOpen(!abstractOpen)}
          >
            Abstract <span aria-hidden="true">{abstractOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div
          id={abstractId}
          className="publication-abstract"
          hidden={!abstractOpen}
        >
          <ul>
            {publication.abstract.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}
