"use client";

import Image from "next/image";
import { useState } from "react";
import type { Publication } from "@/data/publications";

export function PublicationItem({ publication }: { publication: Publication }) {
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
            title="Open full-size poster"
          >
            <Image
              src={publication.poster}
              alt={publication.posterAlt}
              width={848}
              height={364}
              unoptimized
            />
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
              {link.label}
            </a>
          ))}
          <button
            type="button"
            aria-expanded={abstractOpen}
            aria-controls={abstractId}
            className={`pub-btn${abstractOpen ? " active" : ""}`}
            onClick={() => setAbstractOpen(!abstractOpen)}
          >
            Abstract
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
