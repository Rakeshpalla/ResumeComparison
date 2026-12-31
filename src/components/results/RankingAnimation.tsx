"use client";

import { useState } from "react";
import s from "./RankingAnimation.module.css";

const line = "h-2 rounded-full bg-sand-dark";
const TICKS = [
  { cls: s.tick1, partly: false, width: "w-full" },
  { cls: s.tick2, partly: false, width: "w-3/4" },
  { cls: s.tick3, partly: true, width: "w-5/6" }
];
const ROWS = [
  { cls: s.first, face: "bg-mint", bar: "bg-brand", score: "w-[90%]", name: "w-3/4" },
  { cls: s.second, face: "bg-warn-soft", bar: "bg-warn-bar", score: "w-[58%]", name: "w-full" },
  { cls: s.third, face: "bg-bad-soft", bar: "bg-coral", score: "w-[28%]", name: "w-2/3" }
];

function Marked({ cls, width }: { cls: string; width: string }) {
  return (
    <div className={`relative py-1.5 ${width}`}>
      <div className={`absolute inset-0 rounded-[3px_8px_4px_7px] bg-mark ${s.mark} ${cls}`} />
      <div className="relative mx-1.5 h-2 rounded-full bg-pine/70" />
    </div>
  );
}

/** Shows how a ranking is made. It has no names or numbers, so it can't be taken for real results. */
export function RankingAnimation() {
  const [paused, setPaused] = useState(false);
  return (
    <div className={`overflow-hidden rounded-3xl bg-pine p-5 md:p-7 ${s.scene} ${paused ? s.paused : ""}`}>
      <div aria-hidden="true" className="relative mx-auto h-[392px] max-w-[460px]">
        <div className="absolute left-[7%] top-4 h-[270px] w-[58%] rotate-[5deg] rounded-md bg-pine-line" />
        <div className="absolute left-[5%] top-3 h-[270px] w-[58%] rotate-[1.5deg] rounded-md bg-mint" />
        <div className={`absolute left-[3%] top-2 h-[270px] w-[58%] rounded-md bg-white p-5 ${s.sheet}`}>
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 rounded-full bg-peach" />
            <div className="flex-1 space-y-2">
              <div className="h-2.5 w-4/5 rounded-full bg-pine" />
              <div className={`${line} w-1/2`} />
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            <Marked cls={s.mark1} width="w-11/12" />
            <div className={`${line} w-full`} />
            <div className={`${line} w-2/3`} />
            <Marked cls={s.mark2} width="w-3/4" />
            <div className={`${line} w-11/12`} />
            <Marked cls={s.mark3} width="w-5/6" />
          </div>
        </div>

        <div className="absolute right-0 top-12 w-[43%] space-y-4 rounded-xl bg-white p-4 shadow-medium">
          {TICKS.map((t) => (
            <div key={t.cls} className="flex items-center gap-2.5">
              <span className="h-6 w-6 shrink-0 rounded-full bg-sand">
                <svg viewBox="0 0 24 24" className={`h-6 w-6 ${t.cls}`}>
                  <circle cx="12" cy="12" r="12" className={t.partly ? "fill-warn-bar" : "fill-brand"} />
                  <path d={t.partly ? "M7 12h10" : "M7 12.5l3.4 3.4L17 9"} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="flex-1"><span className={`block ${line} ${t.width}`} /></span>
            </div>
          ))}
        </div>

        <div className="absolute bottom-0 right-0 w-[86%] rounded-xl bg-white px-4 py-3 shadow-medium">
          <div className="relative h-[132px]">
            {ROWS.map((r, i) => (
              <span key={i} className="absolute left-0 flex h-11 items-center text-sm font-bold text-pine" style={{ top: i * 44 }}>{i + 1}</span>
            ))}
            {ROWS.map((r) => (
              <div key={r.cls} className={`absolute left-6 right-0 top-0 flex h-11 items-center gap-3 bg-white ${r.cls}`}>
                <span className={`h-8 w-8 shrink-0 rounded-full ${r.face}`} />
                <span className="w-1/4"><span className={`block h-2 rounded-full bg-pine/70 ${r.name}`} /></span>
                <span className="h-3 flex-1 overflow-hidden rounded-full bg-sand">
                  <span className={`block h-full rounded-full ${r.bar} ${r.score} ${s.fill}`} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-5 flex max-w-[460px] items-center justify-between gap-4">
        <div>
          <p className="text-sm text-mint">How your ranking is made</p>
          <div aria-hidden="true" className="mt-0.5 grid text-lg font-bold leading-snug text-white [&>p]:col-start-1 [&>p]:row-start-1">
            <p className={s.say1}>Finding the evidence</p>
            <p className={s.say2}>Scoring each resume</p>
            <p className={s.say3}>Strongest match first</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "Play animation" : "Pause animation"}
          className="min-h-[44px] shrink-0 rounded-[10px] px-3 font-bold text-white underline underline-offset-4 hover:bg-pine-light focus-visible:outline-white motion-reduce:hidden"
        >
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </div>
  );
}
