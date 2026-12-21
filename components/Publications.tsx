"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { publications } from "@/data/publications";
import { useLanguage } from "./Language";
import { Engraving } from "./Engraving";
import { PublicationItem } from "./PublicationItem";

const plates = publications.filter((entry) => entry.poster);

export function Publications() {
  const { language } = useLanguage();
  const zh = language === "zh";
  const reader = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState<number | null>(null);
  const item = page === null ? null : plates[page];

  useEffect(() => {
    if (item && !reader.current?.open) reader.current?.showModal();
  }, [item]);

  function turn(direction: number) {
    setPage((i) => i === null ? i : (i + direction + plates.length) % plates.length);
  }

  return (
    <section id="publications" aria-labelledby="publications-title">
      <h2 className="section-title" id="publications-title">
        <Engraving name="book" />
        <span lang="en">Selected Publications</span>
        {zh && <span lang="zh-CN">代表论文</span>}
      </h2>
      <div className="publication-list" lang="en">
        {publications.map((publication) => (
          <PublicationItem
            key={publication.id}
            publication={publication}
            onRead={() => setPage(plates.indexOf(publication))}
          />
        ))}
      </div>
      <dialog
        ref={reader}
        className="plate-reader"
        aria-label={zh ? "论文图册" : "Research posters"}
        onClose={() => setPage(null)}
        onClick={(e) => { if (e.target === e.currentTarget) reader.current?.close(); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") turn(-1);
          if (e.key === "ArrowRight") turn(1);
        }}
      >
        {item && page !== null && (
          <div className="plate-frame">
            <div className="reader-bar">
              <button type="button" aria-label={zh ? "上一张" : "Previous poster"} onClick={() => turn(-1)}>
                <Engraving name="arrow" />
              </button>
              <span aria-live="polite">{page + 1} / {plates.length}</span>
              <button type="button" aria-label={zh ? "下一张" : "Next poster"} onClick={() => turn(1)}>
                <Engraving name="arrow" />
              </button>
              <a href={item.poster} target="_blank" rel="noopener noreferrer">{zh ? "查看原图" : "Full size"} ↗</a>
              <button type="button" aria-label={zh ? "关闭图册" : "Close viewer"} onClick={() => reader.current?.close()}>
                <svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="1.6"><path d="M5 5L19 19M19 5L5 19"/></svg>
              </button>
            </div>
            <Image className="plate" key={item.id} alt={item.posterAlt} src={item.poster}
              width={848} height={364} lang="en" unoptimized />
          </div>
        )}
      </dialog>
    </section>
  );
}
